import { describe, it, expect, beforeEach } from 'vitest';
import { createLocalSupabaseClient } from '../lib/localSupabase';
import { checkAuthoritySeatPermission, EXTERNAL_VERIFICATION_SEAT } from '../utils/governance';

const STORAGE_KEY = 'campuspulse_local_db_v1';
const SESSION_KEY = 'campuspulse_local_auth_email';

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

function setupLocalClient() {
  const mem = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: mem,
    configurable: true,
    writable: true,
  });
  return createLocalSupabaseClient();
}

describe('checkAuthoritySeatPermission', () => {
  it('allows authority to decide only their own assigned seat', () => {
    const actor = { role: 'authority' as const, department: 'Dean of Student Affairs' };
    expect(checkAuthoritySeatPermission(actor, 'Dean of Student Affairs').ok).toBe(true);
    expect(checkAuthoritySeatPermission(actor, 'Faculty Dean').ok).toBe(false);
    expect(checkAuthoritySeatPermission(actor, 'Faculty Dean', ['Faculty Dean, Academic Board']).ok).toBe(true);
    expect(checkAuthoritySeatPermission(actor, EXTERNAL_VERIFICATION_SEAT).ok).toBe(false);
  });

  it('allows verification staff to decide only External-Approval Verification Staff seat', () => {
    const actor = { role: 'verification' as const, department: 'External Verification Unit' };
    expect(checkAuthoritySeatPermission(actor, EXTERNAL_VERIFICATION_SEAT).ok).toBe(true);
    expect(checkAuthoritySeatPermission(actor, 'Dean of Student Affairs').ok).toBe(false);
    expect(checkAuthoritySeatPermission(actor, 'Faculty Dean').ok).toBe(false);
  });

  it('blocks admin and non-authority roles from deciding seats', () => {
    expect(checkAuthoritySeatPermission({ role: 'admin', department: 'Dean of Student Affairs' }, 'Dean of Student Affairs').ok).toBe(false);
    expect(checkAuthoritySeatPermission({ role: 'admin' }, EXTERNAL_VERIFICATION_SEAT).ok).toBe(false);
    expect(checkAuthoritySeatPermission({ role: 'coordinator' }, 'Dean of Student Affairs').ok).toBe(false);
  });
});

describe('Demo Mode localSupabase governance_authority_decide parity', () => {
  let client: ReturnType<typeof createLocalSupabaseClient>;

  beforeEach(async () => {
    client = setupLocalClient();
    await client.auth.signInWithPassword({ email: 'amila.d@university.edu', password: 'password123' });
  });

  it('allows authority to approve their own seat and blocks other seats and external verification seat', async () => {
    await client.auth.signInWithPassword({ email: 'maheshika.p@university.edu', password: 'password123' });

    const ownRes = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: 'Dean of Student Affairs',
      p_decision: 'Approved',
      p_remarks: 'Approved by DSA',
    });
    expect((ownRes.data as { success: boolean; complete?: boolean }).success).toBe(true);
    expect((ownRes.data as { complete?: boolean }).complete).toBe(false);

    const otherSeat = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1094',
      p_seat: 'Faculty Dean',
      p_decision: 'Approved',
      p_remarks: 'Should be denied',
    });
    expect((otherSeat.data as { success: boolean; error?: string }).success).toBe(false);

    const extSeat = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: EXTERNAL_VERIFICATION_SEAT,
      p_decision: 'Approved',
      p_remarks: 'Should be denied',
    });
    expect((extSeat.data as { success: boolean }).success).toBe(false);
  });

  it('allows verification staff only on External-Approval Verification Staff seat', async () => {
    await client.auth.signInWithPassword({ email: 'rohan.v@university.edu', password: 'password123' });

    const wrongSeat = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: 'Dean of Student Affairs',
      p_decision: 'Approved',
      p_remarks: 'Should be denied',
    });
    expect((wrongSeat.data as { success: boolean }).success).toBe(false);

    const validSeat = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: EXTERNAL_VERIFICATION_SEAT,
      p_decision: 'Approved',
      p_remarks: 'External docs cleared',
    });
    expect((validSeat.data as { success: boolean }).success).toBe(true);
  });

  it('blocks admin from deciding any Higher Authority or verification seat', async () => {
    await client.auth.signInWithPassword({ email: 'amila.d@university.edu', password: 'password123' });

    const dsa = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: 'Dean of Student Affairs',
      p_decision: 'Approved',
      p_remarks: 'Admin attempt',
    });
    expect((dsa.data as { success: boolean; error?: string }).success).toBe(false);

    const ext = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: EXTERNAL_VERIFICATION_SEAT,
      p_decision: 'Approved',
      p_remarks: 'Admin attempt',
    });
    expect((ext.data as { success: boolean }).success).toBe(false);
  });
});

describe('Demo Mode custom roles and inactive role blocking parity', () => {
  let client: ReturnType<typeof createLocalSupabaseClient>;

  beforeEach(async () => {
    client = setupLocalClient();
    await client.auth.signInWithPassword({ email: 'amila.d@university.edu', password: 'password123' });
  });

  it('rejects custom roles using admin workspace, locked system role edits, and base_workspace changes', async () => {
    const adminAttempt = await client.from('role_definitions').insert([
      {
        id: 'custom-bad-admin',
        name: 'Shadow Admin',
        description: 'Should fail',
        base_workspace: 'admin',
        is_system: false,
        is_active: true,
      },
    ]);
    expect(adminAttempt.error).not.toBeNull();

    const sysUpdate = await client
      .from('role_definitions')
      .update({ name: 'Renamed Admin' })
      .eq('id', 'sys-admin');
    expect(sysUpdate.error).not.toBeNull();

    const sysDelete = await client.from('role_definitions').delete().eq('id', 'sys-student');
    expect(sysDelete.error).not.toBeNull();

    const createOk = await client.from('role_definitions').insert([
      {
        id: 'custom-advisor',
        name: 'Faculty Advisor',
        description: 'Reviews club proposals',
        base_workspace: 'coordinator',
        is_system: false,
        is_active: true,
      },
    ]);
    expect(createOk.error).toBeNull();

    const changeWs = await client
      .from('role_definitions')
      .update({ base_workspace: 'authority' })
      .eq('id', 'custom-advisor');
    expect(changeWs.error).not.toBeNull();
  });

  it('blocks non-admins from changing profiles.role or profiles.custom_role_id', async () => {
    await client.from('role_definitions').insert([
      {
        id: 'custom-coord',
        name: 'Department Reviewer',
        description: 'Reviews department events',
        base_workspace: 'coordinator',
        is_system: false,
        is_active: true,
      },
    ]);

    await client.auth.signInWithPassword({ email: 'nethmi.p@university.edu', password: 'password123' });

    const escalateRole = await client
      .from('profiles')
      .update({ role: 'admin' })
      .eq('id', '11111111-1111-4111-8111-000000000001');
    expect(escalateRole.error?.code).toBe('42501');

    const assignCustom = await client
      .from('profiles')
      .update({ role: 'coordinator', custom_role_id: 'custom-coord' })
      .eq('id', '11111111-1111-4111-8111-000000000001');
    expect(assignCustom.error?.code).toBe('42501');
  });

  it('blocks referenced role deletion and completely blocks access when custom role is inactive', async () => {
    await client.from('role_definitions').insert([
      {
        id: 'custom-temp',
        name: 'Temp Reviewer',
        description: 'Temporary coordinator access',
        base_workspace: 'coordinator',
        is_system: false,
        is_active: true,
      },
    ]);

    const assignRes = await client
      .from('profiles')
      .update({ role: 'coordinator', custom_role_id: 'custom-temp' })
      .eq('id', '11111111-1111-4111-8111-000000000001');
    expect(assignRes.error).toBeNull();

    const deleteReferenced = await client.from('role_definitions').delete().eq('id', 'custom-temp');
    expect(deleteReferenced.error).not.toBeNull();

    const deactivate = await client
      .from('role_definitions')
      .update({ is_active: false })
      .eq('id', 'custom-temp');
    expect(deactivate.error).toBeNull();

    localStorage.setItem(SESSION_KEY, 'nethmi.p@university.edu');

    const blockedRead = await client.from('events').select('*');
    expect(blockedRead.error?.code).toBe('42501');

    const blockedRpc = await client.rpc('register_student_for_event', {
      p_event_id: 'evt-1',
    });
    expect((blockedRpc.data as { success: boolean }).success).toBe(false);

    const blockedDecide = await client.rpc('governance_authority_decide', {
      p_proposal_id: 'prop-1084',
      p_seat: 'Dean of Student Affairs',
      p_decision: 'Approved',
      p_remarks: 'Inactive attempt',
    });
    expect((blockedDecide.data as { success: boolean }).success).toBe(false);

    expect(localStorage.getItem(STORAGE_KEY)).toBeTruthy();
  });
});
