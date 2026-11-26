import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Params } from 'nestjs-pino';
import { REQUEST_ID_HEADER } from '../constants/limits';

const SAFE_ID = /^[A-Za-z0-9_-]{6,64}$/;

/** Reuses a well-formed incoming request ID (from the gateway) or creates one, and echoes it back. */
export function requestIdFor(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const id = typeof incoming === 'string' && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

/**
 * Structured JSON logs; every line carries service and request id. OpenTelemetry's pino
 * instrumentation adds trace_id / span_id to each line, so logs join up with traces.
 */
export function loggerParams(service: string, level: string, pretty: boolean): Params {
  return {
    pinoHttp: {
      level,
      base: { service },
      genReqId: requestIdFor,
      customAttributeKeys: { reqId: 'requestId' },
      customProps: (req) => {
        const actor = (req as IncomingMessage & { actor?: { userId: string } }).actor;
        return actor ? { userId: actor.userId } : {};
      },
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.password',
          '*.passwordHash',
          '*.token',
          '*.accessToken',
          '*.refreshToken',
          '*.phone',
          '*.email',
        ],
        censor: '[redacted]',
      },
      autoLogging: {
        ignore: (req) => /^\/(health|metrics)/.test(req.url ?? ''),
      },
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      transport: pretty
        ? { target: 'pino-pretty', options: { singleLine: true, translateTime: 'SYS:HH:MM:ss' } }
        : undefined,
    },
  };
}
