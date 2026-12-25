import { supabase, isSupabaseConfigured, isLocalPreviewMode } from '../supabaseClient';
import { dbHealthBus } from '../context/DatabaseStatusContext';
import type { SystemConfigSettings } from '../types';

export type DataTopic =
  | 'events'
  | 'proposals'
  | 'registrations'
  | 'notifications'
  | 'clubs'
  | 'finance'
  | 'admin'
  | 'roles'
  | 'all';

export const DEFAULT_SYSTEM_CONFIG: SystemConfigSettings = {
  payment_hold_minutes: 10,
  qr_ttl_seconds: 30,
  refund_window_hours: 48,
  reward_tokens_per_event: 25,
  allow_external_registrations: false,
};

interface ErrorLike {
  code?: string;
  message?: string;
  status?: number;
  statusCode?: number;
  name?: string;
}

const SCHEMA_ERROR_CODES = new Set(['PGRST204', '42P01', '42703']);
const OUTAGE_HTTP_STATUSES = new Set([0, 500, 502, 503, 504, 540]);
const OUTAGE_MESSAGE_PATTERNS = [
  'failed to fetch',
  'fetch',
  'load failed',
  'networkerror',
  'network',
  'paused',
  'timeout',
  'timed out',
  'abort',
  'econnrefused',
  'err_name_not_resolved',
  'service unavailable',
  'bad gateway',
  'gateway timeout',
];

/**
 * Classifies whether a Supabase/network error indicates an unreachable, paused,
 * or uninitialized database (which switches the DB status indicator to offline).
 */
export function isConnectivityOrPauseError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as ErrorLike;

  if (err.code && SCHEMA_ERROR_CODES.has(err.code)) return true;

  const httpStatus = typeof err.status === 'number' ? err.status : err.statusCode;
  if (typeof httpStatus === 'number' && OUTAGE_HTTP_STATUSES.has(httpStatus)) return true;

  if (err.name === 'AbortError' || err.name === 'TypeError') return true;

  const msg = (err.message || '').toLowerCase();
  return OUTAGE_MESSAGE_PATTERNS.some((pattern) => msg.includes(pattern));
}

export function getErrorDetail(error: unknown): string {
  if (!error) return 'Unknown database error';
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && 'message' in error) {
    const msg = (error as ErrorLike).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return String(error);
}

export function ensureSupabase(context: string): boolean {
  if (!isSupabaseConfigured && !isLocalPreviewMode) {
    const msg = `${context}: Supabase is not configured (missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY).`;
    console.warn(`[CampusPulse DB] ${msg}`);
    dbHealthBus.emitOffline(msg);
    return false;
  }
  return true;
}

export function recordDbResult(error: unknown, context: string): boolean {
  if (error) {
    const detail = getErrorDetail(error);
    console.warn(`[CampusPulse DB] ${context}:`, detail);
    if (isConnectivityOrPauseError(error)) {
      dbHealthBus.emitOffline(`${context}: ${detail || 'Database paused or unreachable'}`);
    }
    return false;
  }
  dbHealthBus.emitLive();
  return true;
}

// --- TOPIC-SCOPED PUB/SUB ---
interface ListenerEntry {
  fn: () => void;
  topics: Set<DataTopic>;
}

const dataListeners = new Set<ListenerEntry>();

export function subscribe(listener: () => void, topics?: DataTopic[]): () => void {
  const entry: ListenerEntry = {
    fn: listener,
    topics: new Set(topics && topics.length > 0 ? topics : ['all']),
  };
  dataListeners.add(entry);
  return () => {
    dataListeners.delete(entry);
  };
}

export function getActiveSubscribedTopics(): DataTopic[] {
  const active = new Set<DataTopic>();
  dataListeners.forEach((entry) => {
    entry.topics.forEach((topic) => active.add(topic));
  });
  return Array.from(active);
}

// --- IN-FLIGHT DEDUPLICATION & SHORT-TTL READ CACHE ---
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  topics: DataTopic[];
}

const DEFAULT_READ_TTL_MS = 4000;
const readCache = new Map<string, CacheEntry<unknown>>();
const inFlightReads = new Map<string, Promise<unknown>>();

export async function cachedRead<T>(
  key: string,
  topics: DataTopic[],
  fetcher: () => Promise<T>,
  ttlMs: number = DEFAULT_READ_TTL_MS
): Promise<T> {
  const now = Date.now();
  const cached = readCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const pending = inFlightReads.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const promise = fetcher()
    .then((result) => {
      readCache.set(key, {
        value: result,
        expiresAt: Date.now() + ttlMs,
        topics,
      });
      return result;
    })
    .finally(() => {
      inFlightReads.delete(key);
    });

  inFlightReads.set(key, promise);
  return promise;
}

export function invalidateCache(...topics: DataTopic[]): void {
  if (topics.length === 0 || topics.includes('all')) {
    readCache.clear();
    return;
  }
  const topicSet = new Set(topics);
  for (const [key, entry] of readCache.entries()) {
    if (entry.topics.some((t) => topicSet.has(t))) {
      readCache.delete(key);
    }
  }
}

export function emitChange(...topics: DataTopic[]): void {
  const effectiveTopics: DataTopic[] = topics.length > 0 ? topics : ['all'];
  invalidateCache(...effectiveTopics);

  const isBroadcast = effectiveTopics.includes('all');
  const topicSet = new Set(effectiveTopics);

  dataListeners.forEach((entry) => {
    if (
      isBroadcast ||
      entry.topics.has('all') ||
      effectiveTopics.some((t) => entry.topics.has(t)) ||
      Array.from(entry.topics).some((t) => topicSet.has(t))
    ) {
      try {
        entry.fn();
      } catch (err) {
        console.warn('dataService listener error:', err);
      }
    }
  });
}

// --- SHARED HELPERS ---
export function nowStamp(): string {
  const d = new Date();
  const dateStr = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${dateStr} · ${timeStr}`;
}

export function normalizeSectionRoute(path: string): string {
  const clean = path.split('?')[0].toLowerCase();
  if (clean.startsWith('/payments')) return clean.replace('/payments', '/payment');
  if (clean.startsWith('/refunds')) return clean.replace('/refunds', '/refund-status');
  if (clean.startsWith('/coordinator/queue')) return clean.replace('/coordinator/queue', '/coordinator/proposals');
  if (clean.startsWith('/profile')) return clean.replace('/profile', '/my-profile');
  if (clean.startsWith('/admin/governance')) return clean.replace('/admin/governance', '/admin/config');
  return clean;
}

export const TRACKED_SECTION_PREFIXES = [
  '/events',
  '/payment',
  '/my-registrations',
  '/my-qr',
  '/refund-status',
  '/my-badges',
  '/my-memberships',
  '/clubs',
  '/organizer/proposals',
  '/organizer/events',
  '/organizer/registrations',
  '/organizer/attendance',
  '/organizer/refunds',
  '/organizer/members',
  '/coordinator/proposals',
  '/coordinator/clubs',
  '/authority/stages',
  '/authority/history',
  '/committee/actions',
  '/verification',
  '/admin/records',
  '/admin/roles',
  '/admin/merchants',
  '/admin/roster',
  '/admin/config',
  '/admin/governance',
  '/admin/audits',
];

export async function uploadAsset(
  file: File,
  folder: 'flyers' | 'documents' | 'club-logos' | 'badges' = 'flyers'
): Promise<{ url: string; name: string }> {
  const cleanName = `${folder}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  if (ensureSupabase('uploadAsset')) {
    try {
      const { data, error } = await supabase.storage
        .from('campuspulse-assets')
        .upload(cleanName, file, { upsert: true });
      if (!error && data) {
        const { data: pub } = supabase.storage.from('campuspulse-assets').getPublicUrl(data.path);
        return { url: pub.publicUrl, name: file.name };
      }
    } catch (e) {
      console.warn('Supabase Storage upload error (encoding inline for Supabase row):', e);
    }
  }

  // Inline data URL so the uploaded file can still be persisted inside the Supabase proposal row
  if (file.size <= 10 * 1024 * 1024) {
    try {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (dataUrl && dataUrl.length > 0) {
        return { url: dataUrl, name: file.name };
      }
    } catch {
      // fall through
    }
  }

  throw new Error(`Could not upload "${file.name}" to Supabase Storage.`);
}
