import { baseEnvShape, loadEnv } from './env';

describe('loadEnv', () => {
  const valid = { PORT: '3000', INTERNAL_JWT_SECRET: 'x'.repeat(48) };

  it('treats an empty optional value as not set', () => {
    const env = loadEnv(baseEnvShape, { ...valid, OTEL_EXPORTER_OTLP_ENDPOINT: '' });
    expect(env.OTEL_EXPORTER_OTLP_ENDPOINT).toBeUndefined();
  });

  it('accepts a valid optional URL', () => {
    const env = loadEnv(baseEnvShape, {
      ...valid,
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4318',
    });
    expect(env.OTEL_EXPORTER_OTLP_ENDPOINT).toBe('http://localhost:4318');
  });

  it('names every missing or malformed key', () => {
    expect(() =>
      loadEnv(baseEnvShape, { PORT: 'abc', OTEL_EXPORTER_OTLP_ENDPOINT: 'not a url' }),
    ).toThrow(/PORT[\s\S]*INTERNAL_JWT_SECRET[\s\S]*OTEL_EXPORTER_OTLP_ENDPOINT/);
  });
});
