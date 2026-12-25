import { createClient } from '@supabase/supabase-js';

type SupabaseClientInstance = ReturnType<typeof createClient<any>>;
type QueryOp = { method: string; args: unknown[] };

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith('https://') &&
  !supabaseUrl.includes('placeholder')
);

export const isLocalPreviewMode = !isSupabaseConfigured;

function createDeferredLocalClient(): SupabaseClientInstance {
  let clientPromise: Promise<SupabaseClientInstance> | null = null;
  let resolvedClient: SupabaseClientInstance | null = null;

  const getClient = (): Promise<SupabaseClientInstance> => {
    if (!clientPromise) {
      clientPromise = import('./lib/localSupabase').then((mod) => {
        resolvedClient = mod.createLocalSupabaseClient() as unknown as SupabaseClientInstance;
        return resolvedClient;
      });
    }
    return clientPromise;
  };

  const buildFrom = (table: string) => {
    const ops: QueryOp[] = [];
    let execution: Promise<unknown> | null = null;

    const run = (): Promise<unknown> => {
      if (!execution) {
        execution = getClient().then((client) => {
          let cursor: unknown = client.from(table);
          for (const op of ops) {
            const fn = (cursor as Record<string, unknown>)[op.method];
            if (typeof fn === 'function') {
              cursor = fn.apply(cursor, op.args);
            }
          }
          return cursor;
        });
      }
      return execution;
    };

    const base: Record<string, unknown> = {
      then: (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
        run().then(onFulfilled, onRejected),
      catch: (onRejected?: (e: unknown) => unknown) => run().catch(onRejected),
      finally: (onFinally?: () => void) => run().finally(onFinally),
    };

    const proxy: Record<string, unknown> = new Proxy(base, {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        if (typeof prop === 'symbol') return undefined;
        return (...args: unknown[]) => {
          ops.push({ method: prop, args });
          return proxy;
        };
      },
    });

    return proxy;
  };

  const channelMap = new WeakMap<object, Promise<unknown>>();

  const clientStub = {
    from: (table: string) => buildFrom(table),
    rpc: (fn: string, args?: Record<string, unknown>) =>
      getClient().then((c) => c.rpc(fn, args)),
    storage: {
      from: (bucket: string) => ({
        upload: (path: string, file: unknown, options?: unknown) =>
          getClient().then((c) =>
            (c.storage.from(bucket) as unknown as { upload: (...a: unknown[]) => Promise<unknown> }).upload(path, file, options)
          ),
        getPublicUrl: (path: string) =>
          resolvedClient
            ? resolvedClient.storage.from(bucket).getPublicUrl(path)
            : { data: { publicUrl: path } },
      }),
    },
    channel: (name: string) => {
      const pendingListeners: unknown[][] = [];
      let shouldSubscribe = false;
      let realChannel: { on: (...a: unknown[]) => unknown; subscribe: () => unknown } | null = null;
      const realPromise = getClient().then((c) => {
        const ch = c.channel(name) as unknown as { on: (...a: unknown[]) => unknown; subscribe: () => unknown };
        realChannel = ch;
        for (const args of pendingListeners) {
          ch.on(...args);
        }
        if (shouldSubscribe) {
          ch.subscribe();
        }
        return ch;
      });
      const stub = {
        on: (...args: unknown[]) => {
          if (realChannel) realChannel.on(...args);
          else pendingListeners.push(args);
          return stub;
        },
        subscribe: () => {
          shouldSubscribe = true;
          if (realChannel) realChannel.subscribe();
          return stub;
        },
      };
      channelMap.set(stub, realPromise);
      return stub;
    },
    removeChannel: (ch: object) => {
      const realPromise = channelMap.get(ch);
      if (!realPromise) return Promise.resolve('ok');
      return Promise.all([getClient(), realPromise]).then(([client, realCh]) =>
        (client as unknown as { removeChannel: (c: unknown) => Promise<unknown> }).removeChannel(realCh)
      );
    },
    auth: {
      getUser: () => getClient().then((c) => c.auth.getUser()),
      signInWithPassword: (creds: Parameters<SupabaseClientInstance['auth']['signInWithPassword']>[0]) =>
        getClient().then((c) => c.auth.signInWithPassword(creds)),
      signUp: (creds: Parameters<SupabaseClientInstance['auth']['signUp']>[0]) =>
        getClient().then((c) => c.auth.signUp(creds)),
      signOut: () => getClient().then((c) => c.auth.signOut()),
      resetPasswordForEmail: (email: string, options?: Parameters<SupabaseClientInstance['auth']['resetPasswordForEmail']>[1]) =>
        getClient().then((c) => c.auth.resetPasswordForEmail(email, options)),
      updateUser: (attributes: Parameters<SupabaseClientInstance['auth']['updateUser']>[0]) =>
        getClient().then((c) => c.auth.updateUser(attributes)),
      resend: (credentials: Parameters<SupabaseClientInstance['auth']['resend']>[0]) =>
        getClient().then((c) => c.auth.resend(credentials)),
      onAuthStateChange: (callback: Parameters<SupabaseClientInstance['auth']['onAuthStateChange']>[0]) => {
        let disposed = false;
        let innerUnsubscribe: (() => void) | null = null;
        const subscription = {
          id: `deferred-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          callback,
          unsubscribe: () => {
            disposed = true;
            innerUnsubscribe?.();
          },
        };
        void getClient().then((c) => {
          if (disposed) return;
          const res = c.auth.onAuthStateChange(callback);
          innerUnsubscribe = () => res.data.subscription.unsubscribe();
          if (disposed) {
            innerUnsubscribe();
          }
        });
        return { data: { subscription } };
      },
    },
  };

  return clientStub as unknown as SupabaseClientInstance;
}

export const supabase: SupabaseClientInstance = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createDeferredLocalClient();
