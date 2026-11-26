#!/usr/bin/env node
/**
 * Prints fresh secrets for the .env files:
 *   INTERNAL_JWT_SECRET  -> identity-service, lead-service, activity-service, api-gateway (same value)
 *   JWT_PRIVATE_KEY_B64  -> identity-service only
 *   JWT_PUBLIC_KEY_B64   -> identity-service and api-gateway
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

console.log('# identity-service, lead-service, activity-service, api-gateway');
console.log(`INTERNAL_JWT_SECRET=${randomBytes(48).toString('base64url')}`);
console.log('\n# identity-service only');
console.log(`JWT_PRIVATE_KEY_B64=${Buffer.from(privateKey).toString('base64')}`);
console.log('\n# identity-service and api-gateway');
console.log(`JWT_PUBLIC_KEY_B64=${Buffer.from(publicKey).toString('base64')}`);
