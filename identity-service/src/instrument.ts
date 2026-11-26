// Loaded before anything else: environment first, then tracing, so HTTP/Express/MongoDB are instrumented.
import 'dotenv/config';
import { startTracing } from './common/tracing';

startTracing('identity-service');
