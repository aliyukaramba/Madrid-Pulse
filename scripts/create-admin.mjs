#!/usr/bin/env node
// Prints an SQL statement that creates (or replaces the password of) the admin user.
// The password is read from the ADMIN_PASSWORD environment variable so it never
// appears in shell history or process listings.
//
// Usage:
//   ADMIN_PASSWORD='use-a-long-passphrase' node scripts/create-admin.mjs owner@example.com
//   npx wrangler d1 execute madridpulse-db --remote --command "<printed SQL>"
//
// The hash format and iteration count must match src/auth.ts.

const ITERATIONS = 100_000;
const email = (process.argv[2] ?? '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';

if (!/^[^\s'"@]+@[^\s'"@]+\.[^\s'"@]+$/.test(email)) {
  console.error('Usage: ADMIN_PASSWORD=... node scripts/create-admin.mjs <email>');
  process.exit(1);
}
if (password.length < 12) {
  console.error('ADMIN_PASSWORD must be set and at least 12 characters.');
  process.exit(1);
}

const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);

const hash = `pbkdf2_sha256$${ITERATIONS}$${Buffer.from(salt).toString('base64url')}$${Buffer.from(bits).toString('base64url')}`;
const now = Date.now();
const id = crypto.randomUUID();

console.log(
  `INSERT INTO users (id, email, password_hash, role, created_at, updated_at) VALUES ` +
    `('${id}', '${email}', '${hash}', 'owner', ${now}, ${now}) ` +
    `ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash, ` +
    `failed_login_count = 0, locked_until = NULL, updated_at = excluded.updated_at;`,
);
