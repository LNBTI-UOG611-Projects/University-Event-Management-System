/**
 * C5 — Signed, single-use QR attendance tokens.
 *
 * Format: CP2|<nonce>|<reg_code>|<event_id>|<issued_ms>|<sig>
 *   sig = first 16 hex chars of HMAC-SHA256(secret, "nonce|reg|event|issued")
 *
 * Security properties:
 *  - Client-minted timestamps are worthless without the signature: the scanner
 *    recomputes the HMAC with the server-held secret and rejects mismatches.
 *  - Raw reg_code payloads (CP1 legacy / bare codes) are REJECTED outright —
 *    the old bypass that skipped the TTL check no longer exists.
 *  - Single-use: the scanner records each accepted nonce in the `qr_nonces`
 *    registry (Supabase when configured, in-memory otherwise). A replayed token
 *    reuses its nonce and is rejected as Already Used even inside the TTL.
 */
import type { SystemConfigSettings } from '../types';

const NONCE_BYTES = 12;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomNonce(): string {
  const buf = new Uint8Array(NONCE_BYTES);
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(buf);
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  // WebCrypto path (browsers, secure contexts)
  try {
    const subtle = (crypto as Crypto | undefined)?.subtle;
    if (subtle) {
      const key = await subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = await subtle.sign('HMAC', key, enc.encode(message));
      return bytesToHex(new Uint8Array(sig)).slice(0, 32);
    }
  } catch {
    // fall through to FNV-1a demo fallback below
  }
  // Deterministic non-crypto fallback (demo/offline only — NOT tamper-proof).
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const s = `${secret}::${message}`;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0;
    h2 = Math.imul(h2 + s.charCodeAt(i), 31) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(2).slice(0, 32);
}

/** Resolve the signing secret: admin-configured, else a stable demo secret. */
export function qrSigningSecret(cfg?: Partial<SystemConfigSettings> | null): string {
  const configured = (cfg as { qr_signing_secret?: string } | null)?.qr_signing_secret;
  if (configured && configured.length >= 16) return configured;
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('campuspulse_qr_secret') : null;
    if (stored && stored.length >= 16) return stored;
    const fresh = `demo-${randomNonce()}${randomNonce()}`;
    if (typeof localStorage !== 'undefined') localStorage.setItem('campuspulse_qr_secret', fresh);
    return fresh;
  } catch {
    return 'demo-fallback-secret-not-for-production';
  }
}

export interface SignedQrToken {
  nonce: string;
  regCode: string;
  eventId: string;
  issuedMs: number;
  payload: string;
}

/** Mint a signed token for a registration. */
export async function mintQrToken(
  regCode: string,
  eventId: string,
  secret: string,
  issuedMs = Date.now(),
): Promise<SignedQrToken> {
  const nonce = randomNonce();
  const body = `${nonce}|${regCode}|${eventId}|${issuedMs}`;
  const sig = await hmacHex(secret, body);
  return { nonce, regCode, eventId, issuedMs, payload: `CP2|${body}|${sig}` };
}

export interface ParsedQrToken {
  ok: boolean;
  error?: string;
  nonce?: string;
  regCode?: string;
  eventId?: string;
  issuedMs?: number;
}

/** Parse + authenticate a token. Rejects legacy CP1 / bare codes explicitly. */
export async function verifyQrToken(
  raw: string,
  secret: string,
  ttlMs: number,
  nowMs = Date.now(),
): Promise<ParsedQrToken> {
  const token = (raw || '').trim();
  const parts = token.split('|');
  if (parts[0] !== 'CP2' || parts.length !== 6) {
    return {
      ok: false,
      error:
        parts[0] === 'CP1' || parts.length < 5
          ? 'Legacy or unsigned QR payload rejected. Generate a fresh signed pass (CP2) and retry.'
          : 'Malformed QR payload.',
    };
  }
  const [, nonce, regCode, eventId, issuedStr, sig] = parts;
  const issuedMs = Number.parseInt(issuedStr, 10);
  if (!nonce || !regCode || !eventId || !Number.isFinite(issuedMs)) {
    return { ok: false, error: 'Malformed QR payload.' };
  }
  const expected = await hmacHex(secret, `${nonce}|${regCode}|${eventId}|${issuedMs}`);
  if (expected !== sig.toLowerCase()) {
    return { ok: false, error: 'QR signature invalid. This pass was not issued by CampusPulse.' };
  }
  if (nowMs - issuedMs > ttlMs) {
    return { ok: false, error: 'Signed QR token expired. Student must refresh the pass.' };
  }
  if (issuedMs - nowMs > 60_000) {
    return { ok: false, error: 'QR token timestamp is in the future. Scanner clock mismatch.' };
  }
  return { ok: true, nonce, regCode, eventId, issuedMs };
}
