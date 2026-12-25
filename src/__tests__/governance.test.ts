/**
 * Governance negative tests (C1–C5 fixes) — run with: npm test
 *
 * Tests the Supabase-only service layer against a test-only Supabase client stub
 * to verify all five load-bearing governance rules:
 *  1. Cross-club actions are rejected (C1/C7)
 *  2. One authority approval does NOT approve the proposal (C2)
 *  3. Decisions bind to revisions; illegal transitions are rejected (C3)
 *  4. Publishing requires unanimity + is idempotent; content is frozen (C4)
 *  5. QR tokens are signed + single-use; legacy payloads rejected (C5)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../supabaseClient', async () => {
  const { createMockSupabase } = await import('./mockSupabase');
  const client = createMockSupabase();
  return {
    isSupabaseConfigured: true,
    supabase: client,
  };
});

import { supabase } from '../supabaseClient';
import { dataService } from '../services/dataService';
import { mintQrToken, verifyQrToken, qrSigningSecret } from '../utils/qrSigning';
import {
  getAssignedAuthoritySeats,
  unanimityProgress,
  requireGovernanceActor,
  clubNamesMatch,
  isClubAssignedToCoordinator,
} from '../utils/governance';
import type { ProposalItem } from '../types';

const ORGANIZER_SPORTS = { name: 'Nethmi Perera', role: 'organizer' as const, club_id: 'club-sports', club_name: 'Sports Club' };
const ORGANIZER_ROBOTICS = { name: 'Kavindu Senaratne', role: 'organizer' as const, club_id: 'club-robotics', club_name: 'Robotics Society' };
const COORDINATOR = { name: 'Dr. Kavinda Silva', role: 'coordinator' as const, department: 'Faculty of Engineering' };
const AUTHORITY = { name: 'Prof. Maheshika Perera', role: 'authority' as const, department: 'Dean of Student Affairs' };

async function freshProposal(
  clubId = 'club-sports',
  clubName = 'Sports Club',
  status: ProposalItem['status'] = 'Pending Review',
  stage: ProposalItem['stage'] = 2
): Promise<ProposalItem> {
  return dataService.createProposal({
    title: `Viva Test Event ${Date.now()}-${Math.random()}`,
    club_id: clubId,
    club_name: clubName,
    category: 'Sports',
    event_date: '20 Dec 2026',
    time: '09:00 AM',
    venue: 'Test Hall',
    capacity: 50,
    fee: 0,
    budget: 10000,
    status,
    stage,
    stage_label: status === 'Pending Review' ? 'Stage 2: Lecturer Coordinator Review' : 'Officer Draft',
  });
}

beforeEach(() => {
  (supabase as unknown as { reset: () => void }).reset();
  dataService.invalidateCache('all');
});

describe('C1/C7 — club scoping + actor guards', () => {
  it('rejects a cross-club revision attempt', async () => {
    const p = await freshProposal('club-sports', 'Sports Club', 'Revision Requested', 2);
    const res = await dataService.reviseProposal(p.id, { title: 'Hacked' }, ORGANIZER_ROBOTICS);
    expect(res.success).toBe(false);
    expect(res.error || '').toMatch(/cross-club/i);
  });

  it('rejects coordinator endorsement from the wrong role', async () => {
    const p = await freshProposal();
    const ok = await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs'],
      'note that is long enough',
      'Someone',
      ORGANIZER_SPORTS
    );
    expect(ok).toBe(false);
  });

  it('scope helper returns only the caller club', async () => {
    await freshProposal('club-sports', 'Sports Club');
    await freshProposal('club-robotics', 'Robotics Society');
    const mine = await dataService.getProposalsScoped({
      role: 'organizer',
      clubId: 'club-sports',
      clubName: 'Sports Club',
    });
    expect(mine.length).toBe(1);
    expect(mine.every((p) => (p.club_id || '').toLowerCase() === 'club-sports')).toBe(true);
  });

  it('requireGovernanceActor blocks wrong roles without a session', () => {
    expect(requireGovernanceActor(null, ['coordinator']).ok).toBe(false);
    expect(requireGovernanceActor({ name: 'X', role: 'verification' }, ['coordinator']).ok).toBe(false);
  });

  it('matches directory club names ("University Sports Council") with official charters ("Sports Club") without cross-club leakage', async () => {
    expect(clubNamesMatch('University Sports Council', 'Sports Club')).toBe(true);
    expect(clubNamesMatch('IEEE Student Branch', 'IEEE Club')).toBe(true);
    expect(clubNamesMatch('University Sports Council', 'Robotics Society')).toBe(false);

    await freshProposal('club-sports', 'University Sports Council');
    await freshProposal('club-drama', 'University Drama Society');

    const assigned = ['Sports Club', 'IEEE Student Branch', 'Robotics Society'];
    expect(isClubAssignedToCoordinator('University Sports Council', assigned)).toBe(true);
    expect(isClubAssignedToCoordinator('University Drama Society', assigned)).toBe(false);

    const coordVisible = await dataService.getProposalsScoped({
      role: 'coordinator',
      assignedClubNames: assigned,
    });
    expect(coordVisible.length).toBe(1);
    expect(coordVisible[0].club_name).toBe('University Sports Council');
  });
});

describe('C2/C3 — unanimity + version locks', () => {
  it('one seat approval does NOT flip the proposal to Approved', async () => {
    const p = await freshProposal();
    const endorsed = await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs', 'University Bursar / Finance Office'],
      'verified budget and venue for unanimity test',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    expect(endorsed).toBe(true);

    const res = await dataService.approveAuthorityStage(p.id, 'dean approves', 'Dean of Student Affairs', AUTHORITY);
    expect(res.success).toBe(true);
    expect(res.complete).toBe(false);
    expect(res.approved).toBe(1);
    expect(res.required).toBe(2);

    const after = (await dataService.getProposalById(p.id))!;
    expect(after.status).toBe('Higher Authority');
  });

  it('unanimity over the same revision flips to Approved', async () => {
    const p = await freshProposal();
    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs', 'University Bursar / Finance Office'],
      'verified budget and venue for unanimity test 2',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    await dataService.approveAuthorityStage(p.id, 'dean approves', 'Dean of Student Affairs', AUTHORITY);
    const res = await dataService.approveAuthorityStage(
      p.id,
      'bursar approves',
      'University Bursar / Finance Office',
      { name: 'Bursar', role: 'authority', department: 'University Bursar / Finance Office' }
    );
    expect(res.complete).toBe(true);
    const after = (await dataService.getProposalById(p.id))!;
    expect(after.status).toBe('Approved');
  });

  it('a seat not in the routed set cannot approve', async () => {
    const p = await freshProposal();
    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs'],
      'verified for seat test case',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    const res = await dataService.approveAuthorityStage(p.id, 'intruder', 'Registrar (unassigned)', AUTHORITY);
    expect(res.success).toBe(false);
  });

  it('resolves seats from authorities when authority_assignments is an empty array (Postgres default)', async () => {
    const legacyProposal: ProposalItem = {
      id: 'prop-legacy-seats',
      code: 'PROP-9001',
      title: 'Legacy Seeded Event',
      club_id: 'club-sports',
      club_name: 'University Sports Council',
      category: 'Sports',
      event_date: '20 Dec 2026',
      time: '09:00 AM',
      venue: 'Main Track',
      capacity: 100,
      fee: 0,
      budget: 50000,
      status: 'Higher Authority',
      stage: 3,
      submitted_at: '01 Dec 2026',
      current_revision: 1,
      authority_assignments: [],
      authorities: ['Dean of Student Affairs', 'Faculty Dean'],
    };

    expect(getAssignedAuthoritySeats(legacyProposal)).toEqual(['Dean of Student Affairs', 'Faculty Dean']);
    const prog = unanimityProgress(legacyProposal);
    expect(prog.required).toBe(2);
    expect(prog.pending).toEqual(['Dean of Student Affairs', 'Faculty Dean']);

    await supabase.from('proposals').insert([legacyProposal]);
    const res = await dataService.approveAuthorityStage(
      legacyProposal.id,
      'Approved by DSA',
      'Dean of Student Affairs',
      AUTHORITY
    );
    expect(res.success).toBe(true);
    expect(res.approved).toBe(1);
    expect(res.required).toBe(2);
    expect(res.complete).toBe(false);
  });

  it('revision from an approved proposal is rejected (C3)', async () => {
    const p = await freshProposal();
    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs'],
      'verified for revision test',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    await dataService.approveAuthorityStage(p.id, 'dean approves', 'Dean of Student Affairs', AUTHORITY);
    const res = await dataService.reviseProposal(p.id, { title: 'Sneaky edit' }, ORGANIZER_SPORTS);
    expect(res.success).toBe(false);
  });

  it('new revision voids prior unanimity (stale approvals never carry over)', async () => {
    const p = await freshProposal();
    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs', 'University Bursar / Finance Office'],
      'verified for stale approval test routine',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    await dataService.approveAuthorityStage(p.id, 'dean approves', 'Dean of Student Affairs', AUTHORITY);
    await dataService.returnAuthorityStage(p.id, 'fix the budget lines', 'Dean of Student Affairs', AUTHORITY);
    const rev = await dataService.reviseProposal(p.id, { title: 'Fixed budget' }, ORGANIZER_SPORTS);
    expect(rev.success).toBe(true);
    const after = (await dataService.getProposalById(p.id))!;
    expect(unanimityProgress(after).complete).toBe(false);
    const pub = await dataService.publishApprovedProposal(p.id, ORGANIZER_SPORTS);
    expect(pub.success).toBe(false);
  });
});

describe('C4 — publish pointer + idempotency + content freeze', () => {
  it('publish without unanimity is blocked', async () => {
    const p = await freshProposal();
    const pub = await dataService.publishApprovedProposal(p.id, ORGANIZER_SPORTS);
    expect(pub.success).toBe(false);
  });

  it('full flow publishes once; second publish returns the same event (no duplicate)', async () => {
    const p = await freshProposal();
    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs'],
      'verified for publish flow',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    await dataService.approveAuthorityStage(p.id, 'dean approves', 'Dean of Student Affairs', AUTHORITY);
    const first = await dataService.publishApprovedProposal(p.id, ORGANIZER_SPORTS);
    expect(first.success).toBe(true);
    const second = await dataService.publishApprovedProposal(p.id, ORGANIZER_SPORTS);
    expect(second.success).toBe(true);
    expect(second.event?.id).toBe(first.event?.id);
    const after = (await dataService.getProposalById(p.id))!;
    expect(after.published_revision).toBe(after.current_revision);
    expect(after.published_snapshot?.title).toBeTruthy();
  });

  it('updateEvent blocks frozen content fields on published events', async () => {
    const p = await freshProposal();
    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs'],
      'verified for freeze test',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    await dataService.approveAuthorityStage(p.id, 'dean approves', 'Dean of Student Affairs', AUTHORITY);
    const pub = await dataService.publishApprovedProposal(p.id, ORGANIZER_SPORTS);
    expect(pub.success).toBe(true);
    const blocked = await dataService.updateEvent(pub.event!.id, { title: 'Hijacked Title' });
    expect(blocked).toBe(false);
    const allowed = await dataService.updateEvent(pub.event!.id, { venue: 'Annex Hall' });
    expect(allowed).toBe(true);
  });
});

describe('C5 — signed single-use QR', () => {
  const secret = qrSigningSecret({ qr_ttl_seconds: 30 } as never);

  it('mints verifiable tokens and rejects tampered ones', async () => {
    const t = await mintQrToken('REG-1', 'evt-1', secret);
    const good = await verifyQrToken(t.payload, secret, 30_000);
    expect(good.ok).toBe(true);
    const bad = await verifyQrToken(
      t.payload.replace(/\|([0-9a-f]{32})$/, '|deadbeefdeadbeefdeadbeefdeadbeef'),
      secret,
      30_000
    );
    expect(bad.ok).toBe(false);
  });

  it('rejects legacy CP1 and bare codes outright', async () => {
    const legacy = await verifyQrToken(`CP1|REG-1|evt-1|${Date.now()}`, secret, 30_000);
    expect(legacy.ok).toBe(false);
    const bare = await verifyQrToken('REG-1', secret, 30_000);
    expect(bare.ok).toBe(false);
  });

  it('rejects expired tokens', async () => {
    const t = await mintQrToken('REG-1', 'evt-1', secret, Date.now() - 120_000);
    const res = await verifyQrToken(t.payload, secret, 30_000);
    expect(res.ok).toBe(false);
  });

  it('nonce registry is single-use via Supabase qr_nonces', async () => {
    const first = await dataService.claimQrNonce('test-nonce-xyz');
    const second = await dataService.claimQrNonce('test-nonce-xyz');
    expect(first).toBe(true);
    expect(second).toBe(false);
  });
});

describe('Live Notifications — Newly Published Events & Workflow Handoffs', () => {
  it('broadcasts a student-visible New Event notification when a proposal is published', async () => {
    const p = await freshProposal('club-sports', 'Sports Club', 'Pending Review', 2);
    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs'],
      'Endorsed for campus broadcast test',
      'Dr. Kavinda Silva',
      COORDINATOR
    );
    await dataService.approveAuthorityStage(p.id, 'Approved', 'Dean of Student Affairs', AUTHORITY);
    const pub = await dataService.publishApprovedProposal(p.id, ORGANIZER_SPORTS);
    expect(pub.success).toBe(true);

    const studentNotifs = await dataService.getNotifications('student-user-999');
    const newEventNotif = studentNotifs.find(
      (n) => n.link === `/events/${pub.event!.id}` && n.title.startsWith('New Event:')
    );
    expect(newEventNotif).toBeDefined();
    expect(newEventNotif?.read).toBe(false);
  });

  it('targets coordinator on submission and only routed authority seats on endorsement', async () => {
    await supabase.from('profiles').insert([
      { id: 'coord-1', email: 'coord@lnbti.lk', full_name: 'Dr. Kavinda Silva', role: 'coordinator' },
      {
        id: 'auth-dean',
        email: 'dean@lnbti.lk',
        full_name: 'Prof. Maheshika Perera',
        role: 'authority',
        department: 'Dean of Student Affairs',
      },
      {
        id: 'auth-fin',
        email: 'fin@lnbti.lk',
        full_name: 'Finance Director',
        role: 'authority',
        department: 'Finance Division',
      },
    ]);

    const p = await freshProposal('club-sports', 'Sports Club', 'Pending Review', 2);
    const coordNotifs = await dataService.getNotifications('coord-1');
    expect(coordNotifs.some((n) => n.link === `/coordinator/proposals/${p.id}`)).toBe(true);

    await dataService.endorseProposal(
      p.id,
      ['Dean of Student Affairs'],
      'Routed strictly to Dean',
      'Dr. Kavinda Silva',
      COORDINATOR
    );

    const deanNotifs = await dataService.getNotifications('auth-dean');
    const finNotifs = await dataService.getNotifications('auth-fin');
    expect(deanNotifs.some((n) => n.link === `/authority/stages/${p.id}`)).toBe(true);
    expect(finNotifs.some((n) => n.link === `/authority/stages/${p.id}`)).toBe(false);
  });
});
