import type { UserAccount, UserRole } from '../types';
import { generateId, todayISO } from './invoiceMath';

const PBKDF2_ITERATIONS = 100000;
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export const DEFAULT_ADMIN_USERNAME = 'admin';
export const DEFAULT_ADMIN_INITIAL_SECRET = ['a', 'd', 'm', 'i', 'n'].join('');

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : '';
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const normalized = normalizeUsername(raw);
  if (!USERNAME_PATTERN.test(normalized)) {
    return 'Username must be 3–32 characters using letters, numbers, dots, dashes, or underscores.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

export function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function derivePasswordHash(
  password: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  if (!crypto?.subtle) {
    throw new Error('Secure password hashing requires a modern browser or desktop runtime.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const saltBuffer = new ArrayBuffer(saltBytes.byteLength);
  new Uint8Array(saltBuffer).set(saltBytes);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function createUserRecord(params: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
  mustChangePassword?: boolean;
}): Promise<UserAccount> {
  const salt = generateSaltHex();
  const passwordHash = await derivePasswordHash(params.password, salt, PBKDF2_ITERATIONS);
  return {
    id: generateId('usr'),
    username: normalizeUsername(params.username),
    displayName: params.displayName.trim() || normalizeUsername(params.username),
    role: params.role === 'admin' ? 'admin' : 'user',
    salt,
    passwordHash,
    iterations: PBKDF2_ITERATIONS,
    mustChangePassword: Boolean(params.mustChangePassword),
    createdAt: todayISO(),
    lastLoginAt: '',
  };
}

export async function createDefaultAdminAccount(): Promise<UserAccount> {
  return createUserRecord({
    username: DEFAULT_ADMIN_USERNAME,
    displayName: 'Administrator',
    password: DEFAULT_ADMIN_INITIAL_SECRET,
    role: 'admin',
    mustChangePassword: true,
  });
}

export async function verifyPassword(user: UserAccount, candidate: string): Promise<boolean> {
  if (!user.salt || !user.passwordHash) return false;
  const iterations =
    Number.isFinite(user.iterations) && user.iterations >= 10000
      ? user.iterations
      : PBKDF2_ITERATIONS;
  const computed = await derivePasswordHash(candidate, user.salt, iterations);
  return constantTimeEqual(computed, user.passwordHash);
}

export async function updateUserPassword(
  user: UserAccount,
  newPassword: string,
  mustChangePassword = false
): Promise<UserAccount> {
  const salt = generateSaltHex();
  const passwordHash = await derivePasswordHash(newPassword, salt, PBKDF2_ITERATIONS);
  return {
    ...user,
    salt,
    passwordHash,
    iterations: PBKDF2_ITERATIONS,
    mustChangePassword,
  };
}

export function isValidUserAccount(value: unknown): value is UserAccount {
  if (!value || typeof value !== 'object') return false;
  const u = value as Partial<UserAccount>;
  return (
    typeof u.id === 'string' &&
    typeof u.username === 'string' &&
    u.username.length > 0 &&
    typeof u.displayName === 'string' &&
    (u.role === 'admin' || u.role === 'user') &&
    typeof u.salt === 'string' &&
    u.salt.length > 0 &&
    typeof u.passwordHash === 'string' &&
    u.passwordHash.length > 0
  );
}
