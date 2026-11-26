/**
 * OpenTelemetry bootstrap. Import this file FIRST in a service's entry point (before Nest,
 * express or mongoose load) so HTTP, Express and MongoDB calls are instrumented.
 *
 * - With OTEL_EXPORTER_OTLP_ENDPOINT set (e.g. a local Jaeger at http://localhost:4318),
 *   spans are exported over OTLP/HTTP.
 * - Without it, spans are still created, so traceId/spanId appear in every log line and
 *   W3C `traceparent` headers still flow between services.
 */
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

let sdk: NodeSDK | undefined;

export function startTracing(serviceName: string): void {
  if (sdk || process.env.OTEL_SDK_DISABLED === 'true') return;
  process.env.OTEL_SERVICE_NAME ??= serviceName;
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

  sdk = new NodeSDK({
    serviceName,
    traceExporter: endpoint
      ? new OTLPTraceExporter({ url: `${endpoint.replace(/\/$/, '')}/v1/traces` })
      : undefined,
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
        '@opentelemetry/instrumentation-dns': { enabled: false },
        '@opentelemetry/instrumentation-net': { enabled: false },
      }),
    ],
  });
  sdk.start();
}

/** Flushes pending spans; called from each service's shutdown hook. */
export async function stopTracing(): Promise<void> {
  await sdk?.shutdown().catch(() => undefined);
  sdk = undefined;
}
