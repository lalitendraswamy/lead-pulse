import { Logger } from '@nestjs/common';
import { Histogram } from 'prom-client';
import { ServiceName } from '../constants/enums';
import { REQUEST_ID_HEADER } from '../constants/limits';
import { Actor, InternalTokenService } from '../auth/internal-auth';
import { AppException } from '../errors/app.exception';
import { ErrorBody, ErrorCode } from '../errors/error-codes';
import { metricsRegistry } from '../observability/metrics';

const downstreamDuration = new Histogram({
  name: 'downstream_request_duration_seconds',
  help: 'Duration of service-to-service HTTP calls',
  labelNames: ['target', 'route', 'outcome'],
  registers: [metricsRegistry],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 3],
});

export interface CallOptions {
  /** Route template used as a metric label, e.g. `/internal/users`. */
  route: string;
  actor?: Actor;
  requestId?: string;
  body?: unknown;
  query?: Record<string, string | undefined>;
}

/**
 * Typed HTTP client for `/internal` routes of another service.
 * - 3 s timeout on every call
 * - up to 2 retries with backoff, for GET only (writes are never blindly retried)
 * - 4xx errors from the callee keep their code (e.g. NOT_FOUND); timeouts and 5xx become
 *   UPSTREAM_UNAVAILABLE
 * - request ID and W3C trace context (via OpenTelemetry fetch instrumentation) are propagated
 */
export class InternalHttpClient {
  private readonly logger: Logger;

  constructor(
    private readonly target: ServiceName,
    private readonly baseUrl: string,
    private readonly tokens: InternalTokenService,
    private readonly timeoutMs = 3000,
    private readonly maxRetries = 2,
  ) {
    this.logger = new Logger(`HttpClient:${target}`);
  }

  get<T>(path: string, options: CallOptions): Promise<T> {
    return this.call<T>('GET', path, options);
  }

  post<T>(path: string, options: CallOptions): Promise<T> {
    return this.call<T>('POST', path, options);
  }

  private async call<T>(method: 'GET' | 'POST', path: string, options: CallOptions): Promise<T> {
    const url = new URL(path, this.baseUrl);
    for (const [k, v] of Object.entries(options.query ?? {})) {
      if (v !== undefined) url.searchParams.set(k, v);
    }
    const attempts = method === 'GET' ? this.maxRetries + 1 : 1;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      const end = downstreamDuration.startTimer({ target: this.target, route: options.route });
      try {
        const res = await fetch(url, {
          method,
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: {
            authorization: `Bearer ${this.tokens.sign(this.target, options.actor, options.requestId)}`,
            'content-type': 'application/json',
            ...(options.requestId ? { [REQUEST_ID_HEADER]: options.requestId } : {}),
          },
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
        });

        if (res.ok) {
          end({ outcome: 'ok' });
          return (res.status === 204 ? undefined : await res.json()) as T;
        }

        const body = (await res.json().catch(() => null)) as ErrorBody | null;
        if (res.status < 500 && body?.error?.code) {
          end({ outcome: 'client_error' });
          throw new AppException(body.error.code, body.error.message, body.error.details);
        }
        end({ outcome: 'server_error' });
        throw new Error(`${this.target} responded ${res.status}`);
      } catch (err) {
        if (err instanceof AppException && err.code !== ErrorCode.UPSTREAM_UNAVAILABLE) throw err;
        end({ outcome: 'unavailable' });
        this.logger.warn(
          { target: this.target, route: options.route, attempt, err: (err as Error).message },
          'Downstream call failed',
        );
        if (attempt < attempts) {
          await new Promise((r) => setTimeout(r, 200 * 2 ** (attempt - 1)));
          continue;
        }
        throw AppException.upstream(this.target);
      }
    }
    throw AppException.upstream(this.target);
  }
}
