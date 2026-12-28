import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured, isLocalPreviewMode } from '../supabaseClient';

export type DatabaseStatusMode = 'checking' | 'live' | 'offline';

export interface TableCheckResult {
  tableName: string;
  status: 'ok' | 'error' | 'pending';
  count?: number;
  message?: string;
}

export interface DatabaseStatusContextType {
  status: DatabaseStatusMode;
  isLive: boolean;
  latencyMs: number | null;
  projectUrl: string;
  lastChecked: Date | null;
  reason: string;
  tableResults: TableCheckResult[];
  checkHealth: () => Promise<void>;
  reportOffline: (reason: string) => void;
  reportLiveSuccess: (tableName?: string) => void;
}

const DatabaseStatusContext = createContext<DatabaseStatusContextType | undefined>(undefined);

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const HEALTH_CHECK_TIMEOUT_MS = 6000;
const HEALTH_POLL_INTERVAL_MS = 60000;

type DbListener = (mode: 'live' | 'offline', reason?: string) => void;
const dbListeners = new Set<DbListener>();

export const dbHealthBus = {
  emitOffline(reason: string) {
    dbListeners.forEach((fn) => fn('offline', reason));
  },
  emitLive() {
    dbListeners.forEach((fn) => fn('live'));
  },
  subscribe(fn: DbListener) {
    dbListeners.add(fn);
    return () => {
      dbListeners.delete(fn);
    };
  },
};

const MONITORED_TABLES = [
  'events',
  'registrations',
  'clubs',
  'proposals',
  'payments',
  'notifications',
  'badges',
  'profiles',
];

function formatHealthError(status: number | undefined, rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (status === 540 || lower.includes('paused')) {
    return 'Supabase project is paused (HTTP 540). Resume it in the Supabase Dashboard.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Supabase gateway unavailable (HTTP ${status}). Database may be paused or restarting.`;
  }
  if (lower.includes('abort') || lower.includes('timeout')) {
    return `Supabase health probe timed out after ${HEALTH_CHECK_TIMEOUT_MS / 1000}s (database may be paused or offline).`;
  }
  return rawMessage || 'Connection or RLS error';
}

export const DatabaseStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<DatabaseStatusMode>('checking');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [reason, setReason] = useState<string>('Checking Supabase PostgreSQL connection...');
  const [tableResults, setTableResults] = useState<TableCheckResult[]>(
    MONITORED_TABLES.map((t) => ({ tableName: t, status: 'pending' }))
  );

  const statusRef = useRef<DatabaseStatusMode>('checking');
  const checkingRef = useRef<boolean>(false);

  const updateStatus = useCallback((next: DatabaseStatusMode) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const checkHealth = useCallback(async (opts?: { silent?: boolean }) => {
    if (checkingRef.current) return;
    checkingRef.current = true;

    if (!opts?.silent) {
      updateStatus('checking');
    }
    const start = performance.now();

    if (!isSupabaseConfigured && !isLocalPreviewMode) {
      updateStatus('offline');
      setLatencyMs(null);
      setLastChecked(new Date());
      setReason('Supabase credentials (VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY) are missing or invalid.');
      setTableResults(
        MONITORED_TABLES.map((t) => ({ tableName: t, status: 'error', message: 'Missing API keys' }))
      );
      checkingRef.current = false;
      return;
    }

    if (isLocalPreviewMode) {
      const checks = await Promise.all(
        MONITORED_TABLES.map((table) =>
          supabase.from(table).select('id', { count: 'exact', head: true })
        )
      );
      setLatencyMs(Math.max(1, Math.round(performance.now() - start)));
      setLastChecked(new Date());
      setReason('Local preview store active (configure VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY for live Supabase).');
      setTableResults(
        MONITORED_TABLES.map((tableName, idx) => ({
          tableName,
          status: 'ok',
          count: checks[idx]?.count ?? 0,
          message: 'Local preview',
        }))
      );
      updateStatus('live');
      checkingRef.current = false;
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      updateStatus('offline');
      setLatencyMs(null);
      setLastChecked(new Date());
      setReason('Browser is offline. Cannot reach Supabase PostgreSQL.');
      setTableResults(
        MONITORED_TABLES.map((t) => ({ tableName: t, status: 'error', message: 'Offline' }))
      );
      checkingRef.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);

    try {
      const checks = await Promise.allSettled(
        MONITORED_TABLES.map((table) =>
          supabase
            .from(table)
            .select('id', { count: 'exact', head: true })
            .abortSignal(controller.signal)
        )
      );

      const elapsed = Math.round(performance.now() - start);
      setLastChecked(new Date());

      const results: TableCheckResult[] = MONITORED_TABLES.map((tableName, idx) => {
        const res = checks[idx];
        if (res.status === 'fulfilled') {
          const { error, count, status: httpStatus } = res.value;
          const httpOk = httpStatus >= 200 && httpStatus < 300;
          if (!error && httpOk && count !== null) {
            return {
              tableName,
              status: 'ok',
              count,
              message: 'Accessible',
            };
          }
          const rawMsg = error?.message || (!httpOk ? `HTTP ${httpStatus}` : 'Empty count response');
          return {
            tableName,
            status: 'error',
            message: formatHealthError(httpStatus, rawMsg),
          };
        }
        const rejMsg =
          res.reason instanceof Error ? res.reason.message : String(res.reason || 'Connection error');
        return {
          tableName,
          status: 'error',
          message: formatHealthError(undefined, rejMsg),
        };
      });

      setTableResults(results);

      const coreEventsOk = results[0].status === 'ok' && results[2].status === 'ok';
      const failedCount = results.filter((r) => r.status === 'error').length;

      if (!coreEventsOk) {
        updateStatus('offline');
        setLatencyMs(null);
        setReason(
          `Supabase query failed (${results[0].message || results[2].message || 'Schema/network error'}). Check project status or run supabase_setup.sql.`
        );
      } else if (failedCount > 0) {
        updateStatus('live');
        setLatencyMs(elapsed);
        setReason(
          `Connected (${elapsed}ms). Public tables online; scoped/staff tables (${results
            .filter((r) => r.status === 'error')
            .map((r) => r.tableName)
            .join(', ')}) require authenticated sign-in or schema update.`
        );
      } else {
        updateStatus('live');
        setLatencyMs(elapsed);
        setReason(`Connected to Supabase PostgreSQL (${elapsed}ms latency). All ${MONITORED_TABLES.length} tables live.`);
      }
    } catch (err: unknown) {
      updateStatus('offline');
      setLatencyMs(null);
      setLastChecked(new Date());
      const msg = err instanceof Error ? err.message : 'Network error connecting to Supabase cloud endpoint.';
      setReason(formatHealthError(undefined, msg));
    } finally {
      window.clearTimeout(timer);
      checkingRef.current = false;
    }
  }, [updateStatus]);

  const reportOffline = useCallback(
    (offlineReason: string) => {
      updateStatus('offline');
      setLatencyMs(null);
      setLastChecked(new Date());
      setReason(offlineReason);
    },
    [updateStatus]
  );

  const reportLiveSuccess = useCallback(
    (_tableName?: string) => {
      if (statusRef.current === 'offline') {
        void checkHealth({ silent: true });
      }
    },
    [checkHealth]
  );

  useEffect(() => {
    void checkHealth();

    const unsub = dbHealthBus.subscribe((mode, msg) => {
      if (mode === 'offline' && msg) {
        updateStatus('offline');
        setLatencyMs(null);
        setLastChecked(new Date());
        setReason(msg);
      } else if (mode === 'live' && statusRef.current === 'offline') {
        void checkHealth({ silent: true });
      }
    });

    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void checkHealth({ silent: true });
      }
    }, HEALTH_POLL_INTERVAL_MS);

    const handleFocus = () => {
      void checkHealth({ silent: true });
    };
    const handleOnline = () => {
      void checkHealth({ silent: true });
    };
    const handleOffline = () => {
      updateStatus('offline');
      setLatencyMs(null);
      setLastChecked(new Date());
      setReason('Network connection lost. Supabase PostgreSQL is unreachable.');
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsub();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [checkHealth, updateStatus]);

  return (
    <DatabaseStatusContext.Provider
      value={{
        status,
        isLive: status === 'live',
        latencyMs,
        projectUrl: SUPABASE_URL || 'Not configured',
        lastChecked,
        reason,
        tableResults,
        checkHealth: () => checkHealth(),
        reportOffline,
        reportLiveSuccess,
      }}
    >
      {children}
    </DatabaseStatusContext.Provider>
  );
};

export const useDatabaseStatus = (): DatabaseStatusContextType => {
  const context = useContext(DatabaseStatusContext);
  if (!context) {
    throw new Error('useDatabaseStatus must be used within a DatabaseStatusProvider');
  }
  return context;
};
