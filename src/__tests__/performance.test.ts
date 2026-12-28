import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const insertedBatches: unknown[][] = [];
const mockProfiles = [
  { id: 'u-org-1', role: 'organizer', club_id: 'club-ieee', club_name: 'IEEE Student Branch', department: 'Engineering' },
  { id: 'u-com-1', role: 'committee', club_id: 'club-ieee', club_name: 'IEEE Student Branch', department: 'Engineering' },
  { id: 'u-org-2', role: 'organizer', club_id: 'club-other', club_name: 'Other Club', department: 'Business' },
  { id: 'u-adm-1', role: 'admin', department: 'Central Administration' },
  { id: 'u-adm-2', role: 'admin', department: 'Central Administration' },
];

vi.mock('../supabaseClient', () => {
  const from = (table: string) => {
    const chain = {
      select: () => chain,
      in: (_col: string, vals: string[]) => {
        if (table === 'profiles') {
          return Promise.resolve({
            data: mockProfiles.filter((p) => vals.includes(p.role)),
            error: null,
          });
        }
        return Promise.resolve({ data: [], error: null });
      },
      insert: (rows: unknown[]) => {
        if (table === 'notifications') {
          insertedBatches.push(rows);
        }
        return Promise.resolve({ data: rows, error: null });
      },
    };
    return chain;
  };
  return {
    isSupabaseConfigured: true,
    isLocalPreviewMode: false,
    supabase: { from },
  };
});

import { subscribe, emitChange, getActiveSubscribedTopics } from '../services/core';
import { adminService } from '../services/adminService';
import type { ProposalItem } from '../types';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('Phase 2 topic subscription and notification batching', () => {
  beforeEach(() => {
    insertedBatches.length = 0;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('tracks only active subscribed topics and isolates roles from admin', () => {
    expect(getActiveSubscribedTopics()).toEqual([]);

    const rolesSpy = vi.fn();
    const eventsSpy = vi.fn();
    const unsubRoles = subscribe(rolesSpy, ['roles']);
    const unsubEvents = subscribe(eventsSpy, ['events']);

    expect(new Set(getActiveSubscribedTopics())).toEqual(new Set(['roles', 'events']));

    emitChange('admin');
    expect(rolesSpy).not.toHaveBeenCalled();
    expect(eventsSpy).not.toHaveBeenCalled();

    emitChange('roles');
    expect(rolesSpy).toHaveBeenCalledTimes(1);
    expect(eventsSpy).not.toHaveBeenCalled();

    unsubRoles();
    expect(getActiveSubscribedTopics()).toEqual(['events']);

    unsubEvents();
    expect(getActiveSubscribedTopics()).toEqual([]);
  });

  it('batches notifyClubMembers into a single insert and single notifications emit', async () => {
    const notifListener = vi.fn();
    const unsub = subscribe(notifListener, ['notifications']);
    const proposal = {
      id: 'prop-test',
      code: 'PROP-999',
      club_id: 'club-ieee',
      club_name: 'IEEE Student Branch',
    } as ProposalItem;

    await adminService.notifyClubMembers(proposal, {
      title: 'Proposal Updated',
      description: 'Review remarks posted.',
      type: 'info',
      icon: 'rate_review',
    });

    unsub();
    expect(insertedBatches).toHaveLength(1);
    expect(insertedBatches[0]).toHaveLength(2);
    expect(notifListener).toHaveBeenCalledTimes(1);
  });

  it('batches notifyRoles into a single insert and single notifications emit', async () => {
    const notifListener = vi.fn();
    const unsub = subscribe(notifListener, ['notifications']);

    await adminService.notifyRoles(['admin'], {
      title: 'Support Request',
      description: 'Two admins notified in one batch.',
      type: 'warning',
      icon: 'support_agent',
    });

    unsub();
    expect(insertedBatches).toHaveLength(1);
    expect(insertedBatches[0]).toHaveLength(2);
    expect(notifListener).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 2 dynamic supabaseClient modes', () => {
  afterEach(() => {
    vi.doUnmock('../supabaseClient');
    vi.doUnmock('@supabase/supabase-js');
    vi.doUnmock('../lib/localSupabase');
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('lazily loads localSupabase in Demo Mode and supports query, auth, rpc, and safe early unsubscribe', async () => {
    vi.doUnmock('../supabaseClient');
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });

    const actualMod = await vi.importActual<typeof import('../supabaseClient')>('../supabaseClient');
    expect(actualMod.isSupabaseConfigured).toBe(false);
    expect(actualMod.isLocalPreviewMode).toBe(true);

    const earlySub = actualMod.supabase.auth.onAuthStateChange(() => {});
    earlySub.data.subscription.unsubscribe();

    const signInRes = await actualMod.supabase.auth.signInWithPassword({
      email: 'amila.d@university.edu',
      password: 'password123',
    });
    expect(signInRes.error).toBeNull();
    expect(signInRes.data.user?.email).toBe('amila.d@university.edu');

    const rolesRes = await actualMod.supabase.from('role_definitions').select('id').eq('is_system', true);
    expect(rolesRes.error).toBeNull();
    expect(Array.isArray(rolesRes.data)).toBe(true);
    expect((rolesRes.data as unknown[]).length).toBeGreaterThan(0);

    const rpcRes = await actualMod.supabase.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: 'Dean of Student Affairs',
      p_decision: 'Approved',
      p_remarks: 'Admin blocked test',
    });
    expect((rpcRes.data as { success: boolean }).success).toBe(false);
  });

  it('uses native createClient and never loads localSupabase when Supabase is configured', async () => {
    vi.doUnmock('../supabaseClient');
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon-key');

    const createClientSpy = vi.fn(() => ({ from: vi.fn(), auth: {} }));
    const localLoaderSpy = vi.fn();

    vi.doMock('@supabase/supabase-js', () => ({ createClient: createClientSpy }));
    vi.doMock('../lib/localSupabase', () => {
      localLoaderSpy();
      return { createLocalSupabaseClient: localLoaderSpy };
    });

    const mod = await vi.importActual<typeof import('../supabaseClient')>('../supabaseClient');
    expect(mod.isSupabaseConfigured).toBe(true);
    expect(mod.isLocalPreviewMode).toBe(false);
    expect(createClientSpy).toHaveBeenCalledWith('https://example.supabase.co', 'test-anon-key');
    expect(localLoaderSpy).not.toHaveBeenCalled();
  });
});
