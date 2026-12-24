/**
 * Test-only in-memory Supabase client stub for Vitest unit tests.
 * Never imported by production application code.
 */
type Row = Record<string, unknown>;

export function createMockSupabase() {
  const tables = new Map<string, Row[]>();

  const getTable = (name: string): Row[] => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name)!;
  };

  const reset = () => {
    tables.clear();
  };

  const makeBuilder = (tableName: string) => {
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: Row | Row[] | null = null;
    const filters: Array<(row: Row) => boolean> = [];
    let limitCount: number | null = null;
    let singleMode = false;

    const matchOr = (expr: string) => (row: Row) => {
      const clauses = expr.split(',');
      return clauses.some((clause) => {
        const m = clause.trim().match(/^([^.]+)\.eq\.(.+)$/);
        if (!m) return false;
        return String(row[m[1]] ?? '') === m[2];
      });
    };

    const execute = async (): Promise<{ data: unknown; error: { code?: string; message: string } | null; status: number }> => {
      const rows = getTable(tableName);

      if (op === 'insert') {
        const items = Array.isArray(payload) ? payload : payload ? [payload] : [];
        // Enforce unique primary key on qr_nonces(nonce)
        if (tableName === 'qr_nonces') {
          for (const item of items) {
            if (rows.some((r) => r.nonce === item.nonce)) {
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' }, status: 409 };
            }
          }
        }
        const inserted = items.map((i) => structuredClone(i));
        rows.unshift(...inserted);
        return {
          data: singleMode ? inserted[0] ?? null : inserted,
          error: null,
          status: 201,
        };
      }

      if (op === 'upsert') {
        const items = Array.isArray(payload) ? payload : payload ? [payload] : [];
        for (const item of items) {
          const idx = rows.findIndex((r) => r.id !== undefined && r.id === item.id);
          if (idx >= 0) rows[idx] = { ...rows[idx], ...structuredClone(item) };
          else rows.unshift(structuredClone(item));
        }
        return { data: singleMode ? items[0] ?? null : items, error: null, status: 200 };
      }

      const matched = rows.filter((r) => filters.every((fn) => fn(r)));

      if (op === 'update') {
        const patch = (payload || {}) as Row;
        for (const row of matched) {
          Object.assign(row, structuredClone(patch));
        }
        return { data: singleMode ? matched[0] ?? null : matched, error: null, status: 200 };
      }

      if (op === 'delete') {
        const remaining = rows.filter((r) => !filters.every((fn) => fn(r)));
        tables.set(tableName, remaining);
        return { data: matched, error: null, status: 200 };
      }

      // select
      const cloned = matched.map((r) => structuredClone(r));
      const sliced = limitCount !== null ? cloned.slice(0, limitCount) : cloned;
      return {
        data: singleMode ? sliced[0] ?? null : sliced,
        error: null,
        status: 200,
      };
    };

    const builder = {
      select(_cols?: string) {
        return builder;
      },
      insert(rowsIn: Row | Row[]) {
        op = 'insert';
        payload = rowsIn;
        return builder;
      },
      update(patch: Row) {
        op = 'update';
        payload = patch;
        return builder;
      },
      upsert(rowsIn: Row | Row[]) {
        op = 'upsert';
        payload = rowsIn;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        const set = new Set(vals);
        filters.push((row) => set.has(row[col]));
        return builder;
      },
      or(expr: string) {
        filters.push(matchOr(expr));
        return builder;
      },
      order(_col: string, _opts?: { ascending?: boolean }) {
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      maybeSingle() {
        singleMode = true;
        return execute();
      },
      then(
        onFulfilled?: (v: { data: unknown; error: { code?: string; message: string } | null; status: number }) => unknown,
        onRejected?: (e: unknown) => unknown
      ) {
        return execute().then(onFulfilled, onRejected);
      },
    };

    return builder;
  };

  return {
    reset,
    from: (tableName: string) => makeBuilder(tableName),
    rpc: async () => ({ data: null, error: { message: 'RPC stubbed in unit test' } }),
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: { message: 'storage stubbed' } }),
        getPublicUrl: (p: string) => ({ data: { publicUrl: p } }),
      }),
    },
  };
}
