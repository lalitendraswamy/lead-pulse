/** Integration tests: real HTTP through the Nest app against an in-memory MongoDB replica set. */
/** @type {import('jest').Config} */
module.exports = {
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }] },
  testEnvironment: 'node',
  rootDir: '.',
  testRegex: 'test/.*\\.int-spec\\.ts$',
  testTimeout: 60000,
};
