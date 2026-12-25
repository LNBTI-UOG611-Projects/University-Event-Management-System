/**
 * LIVE end-to-end proposal workflow check against the configured Supabase project.
 * Signs in as the real demo accounts (organizer → coordinator → authority) and drives
 * the app's own service layer (dataService) through every phase plus exception paths.
 *
 * Run with:  npm run test:e2e
 * NOT part of `npm test` (which uses the in-memory stub). Creates records titled "[E2E] ..."
 * and deletes them at the end where RLS allows.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { supabase } from '../src/supabaseClient';
import { dataService } from '../src/services/dataService';
import { clubNamesMatch, unanimityProgress } from '../src/utils/governance';
import type { ProposalItem } from '../src/types';

const PASSWORD = 'password123';
const ORGANIZER = { email: 'organizer@university.edu', actor: { name: 'Nethmi Perera', role: 'organizer' as const, club_id: 'club-sports', club_name: 'University Sports Council' } };
const ROBOTICS_OFFICER = { name: 'Kavindu Senaratne', role: 'organizer' as const, club_id: 'club-robotics', club_name: 'Robotics Society' };
const COORDINATOR = { email: 'kavinda.s@university.edu', actor: { name: 'Dr. Kavinda Silva', role: 'coordinator' as const, department: 'Faculty of Engineering' } };
const AUTHORITY = { email: 'maheshika.p@university.edu', actor: { name: 'Prof. Maheshika Perera', role: 'authority' as const, department: 'Dean of Student Affairs' } };

const DSA = 'Dean of Student Affairs';
const FACULTY_DEAN = 'Faculty Dean';

const createdProposalIds: string[] = [];
const profileIds: Record<string, string> = {};

async function signInAs(email: string): Promise<string> {
  await supabase.auth.signOut().catch(() => undefined);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  if (error || !data.user) throw new Error(`Sign-in failed for ${email}: ${error?.message}`);
  dataService.invalidateCache('all');
  const { data: prof } = await supabase.from('profiles').select('id').eq('email', email).maybeSingle();
  profileIds[email] = (prof?.id as string) || data.user.id;
  return profileIds[email];
}

async function fresh(id: string): Promise<ProposalItem> {
  dataService.invalidateCache('all');
  const p = await dataService.getProposalById(id);
  if (!p) throw new Error(`Proposal ${id} not readable`);
  return p;
}

async function submitAsOrganizer(label: string): Promise<ProposalItem> {
  // Mirror CreateEventProposal.tsx: store the chartered `official_clubs` name so coordinator RLS matches.
  const official = await dataService.getOfficialClubs();
  const charter = official.find((c) => clubNamesMatch(c.name, ORGANIZER.actor.club_name));
  const p = await dataService.createProposal({
    title: `[E2E] ${label} ${Date.now()}`,
    club_id: ORGANIZER.actor.club_id,
    club_name: charter?.name || ORGANIZER.actor.club_name,
    category: 'Sports & Athletics',
    event_date: '2026-12-30',
    time: '09:00 AM – 04:00 PM',
    venue: 'E2E Test Hall',
    capacity: 60,
    fee: 0,
    budget: 15000,
    status: 'Pending Review',
    stage: 2,
    stage_label: 'Submitted to Coordinator Review',
    description: 'Automated end-to-end workflow verification record.',
  });
  createdProposalIds.push(p.id);
  return p;
}

async function hasNotification(userId: string, link: string): Promise<boolean> {
  dataService.invalidateCache('all');
  const list = await dataService.getNotifications(userId);
  return list.some((n) => n.link === link);
}

describe.sequential('LIVE proposal workflow — all phases & exceptions', () => {
  let A: ProposalItem; // happy path → published
  let B: ProposalItem; // revision + authority return loop
  let C: ProposalItem; // coordinator reject + authority reject

  beforeAll(async () => {
    await signInAs(COORDINATOR.email);
    await signInAs(AUTHORITY.email);
    await signInAs(ORGANIZER.email);
  });

  // ---------------- PHASE 1: Club officer submission ----------------
  it('P1 organizer submits 3 proposals → Pending Review, rev #1', async () => {
    await signInAs(ORGANIZER.email);
    A = await submitAsOrganizer('Happy Path');
    B = await submitAsOrganizer('Revision Loop');
    C = await submitAsOrganizer('Rejection Paths');
    for (const p of [A, B, C]) {
      const f = await fresh(p.id);
      expect(f.status).toBe('Pending Review');
      expect(f.current_revision).toBe(1);
    }
  });

  it('P1 EXC: cross-club officer cannot revise another club proposal', async () => {
    const res = await dataService.reviseProposal(A.id, { title: 'Hijack' }, ROBOTICS_OFFICER);
    expect(res.success).toBe(false);
    expect(res.error || '').toMatch(/cross-club/i);
  });

  it('P1 EXC: cannot publish while Pending Review', async () => {
    const res = await dataService.publishApprovedProposal(A.id, ORGANIZER.actor);
    expect(res.success).toBe(false);
  });

  it('P1 pre-approval edit (Pending Review) creates rev #2 and stays Pending Review', async () => {
    const res = await dataService.reviseProposal(A.id, { title: `${A.title} (edited)`, comment: 'Fixed venue typo before review' }, ORGANIZER.actor);
    expect(res.success).toBe(true);
    const f = await fresh(A.id);
    expect(f.current_revision).toBe(2);
    expect(f.status).toBe('Pending Review');
    const revs = await dataService.getProposalRevisions(A.id);
    expect(revs.map((r) => r.revision_number)).toContain(2);
  });

  it('P1 coordinator receives a submission notification', async () => {
    await signInAs(COORDINATOR.email);
    expect(await hasNotification(profileIds[COORDINATOR.email], `/coordinator/proposals/${C.id}`)).toBe(true);
  });

  // ---------------- PHASE 2: Lecturer coordinator gate ----------------
  it('P2 EXC: endorse with zero seats is rejected', async () => {
    const ok = await dataService.endorseProposal(A.id, [], 'No seats chosen for this test', COORDINATOR.actor.name, COORDINATOR.actor);
    expect(ok).toBe(false);
    expect((await fresh(A.id)).status).toBe('Pending Review');
  });

  it('P2 EXC: coordinator cannot sign an authority seat', async () => {
    const res = await dataService.approveAuthorityStage(A.id, 'trying', DSA, COORDINATOR.actor as never);
    expect(res.success).toBe(false);
  });

  it('P2 endorse A → Higher Authority with 2 routed seats', async () => {
    const ok = await dataService.endorseProposal(A.id, [DSA, FACULTY_DEAN], 'Budget and venue verified (E2E)', COORDINATOR.actor.name, COORDINATOR.actor);
    expect(ok).toBe(true);
    const f = await fresh(A.id);
    expect(f.status).toBe('Higher Authority');
    expect(unanimityProgress(f).required).toBe(2);
  });

  it('P2 EXC: cannot endorse A twice (no longer Pending Review)', async () => {
    const ok = await dataService.endorseProposal(A.id, [DSA], 'Second endorse attempt', COORDINATOR.actor.name, COORDINATOR.actor);
    expect(ok).toBe(false);
  });

  it('P2 request revision on B → Revision Requested', async () => {
    const ok = await dataService.requestRevisionProposal(B.id, 'Please attach the updated budget sheet (E2E)', COORDINATOR.actor);
    expect(ok).toBe(true);
    expect((await fresh(B.id)).status).toBe('Revision Requested');
  });

  it('P2 reject C → Rejected', async () => {
    const ok = await dataService.rejectProposal(C.id, 'Event clashes with exam week (E2E)', COORDINATOR.actor);
    expect(ok).toBe(true);
    expect((await fresh(C.id)).status).toBe('Rejected');
  });

  it('P2 EXC: cannot reject or endorse an already Rejected proposal', async () => {
    expect(await dataService.rejectProposal(C.id, 'Reject again (E2E)', COORDINATOR.actor)).toBe(false);
    expect(await dataService.endorseProposal(C.id, [DSA], 'Endorse rejected (E2E)', COORDINATOR.actor.name, COORDINATOR.actor)).toBe(false);
  });

  it('P2 authority receives endorsement notification; officer receives reject + revision notices', async () => {
    await signInAs(AUTHORITY.email);
    expect(await hasNotification(profileIds[AUTHORITY.email], `/authority/stages/${A.id}`)).toBe(true);
    await signInAs(ORGANIZER.email);
    expect(await hasNotification(profileIds[ORGANIZER.email], `/organizer/proposals/${C.id}`)).toBe(true);
    expect(await hasNotification(profileIds[ORGANIZER.email], `/organizer/proposals/${B.id}`)).toBe(true);
  });

  it('P2 officer sees B/C in Revision Requested / Rejected (club-scoped list)', async () => {
    dataService.invalidateCache('all');
    const mine = await dataService.getProposalsScoped({ role: 'organizer', clubId: ORGANIZER.actor.club_id, clubName: ORGANIZER.actor.club_name });
    expect(mine.find((p) => p.id === B.id)?.status).toBe('Revision Requested');
    expect(mine.find((p) => p.id === C.id)?.status).toBe('Rejected');
  });

  // ---------------- PHASE 3: Higher authority sign-off ----------------
  it('P3 EXC: officer cannot revise or publish while Higher Authority', async () => {
    expect((await dataService.reviseProposal(A.id, { title: 'Sneaky' }, ORGANIZER.actor)).success).toBe(false);
    expect((await dataService.publishApprovedProposal(A.id, ORGANIZER.actor)).success).toBe(false);
  });

  it('P3 EXC: unassigned seat cannot approve', async () => {
    await signInAs(AUTHORITY.email);
    const res = await dataService.approveAuthorityStage(A.id, 'intruder seat', 'Registrar Office', AUTHORITY.actor);
    expect(res.success).toBe(false);
  });

  it('P3 EXC: authority cannot decide a Revision Requested proposal', async () => {
    const res = await dataService.approveAuthorityStage(B.id, 'too early', DSA, AUTHORITY.actor);
    expect(res.success).toBe(false);
  });

  it('P3 first seat approval → 1/2, still Higher Authority', async () => {
    const res = await dataService.approveAuthorityStage(A.id, 'DSA approves (E2E)', DSA, AUTHORITY.actor);
    expect(res.success).toBe(true);
    expect(res.complete).toBe(false);
    const f = await fresh(A.id);
    expect(f.status).toBe('Higher Authority');
    expect(unanimityProgress(f).approved).toBe(1);
  });

  it('P3 EXC: publish still blocked at 1/2', async () => {
    await signInAs(ORGANIZER.email);
    expect((await dataService.publishApprovedProposal(A.id, ORGANIZER.actor)).success).toBe(false);
  });

  it('P3 second seat approval → unanimous → Approved', async () => {
    await signInAs(AUTHORITY.email);
    const res = await dataService.approveAuthorityStage(A.id, 'Faculty Dean approves (E2E)', FACULTY_DEAN, AUTHORITY.actor);
    expect(res.success).toBe(true);
    expect(res.complete).toBe(true);
    expect((await fresh(A.id)).status).toBe('Approved');
  });

  // ---------------- PHASE 4: Publication ----------------
  it('P4 EXC: approved proposal can no longer be edited', async () => {
    await signInAs(ORGANIZER.email);
    expect((await dataService.reviseProposal(A.id, { title: 'Edit after approval' }, ORGANIZER.actor)).success).toBe(false);
  });

  it('P4 publish creates one live event; second publish is idempotent', async () => {
    const first = await dataService.publishApprovedProposal(A.id, ORGANIZER.actor);
    expect(first.success, first.error).toBe(true);
    const second = await dataService.publishApprovedProposal(A.id, ORGANIZER.actor);
    expect(second.success).toBe(true);
    expect(second.event?.id).toBe(first.event?.id);
    const f = await fresh(A.id);
    expect(f.status).toBe('Approved & Published');
  });

  // ---------------- Revision / return loop (B) ----------------
  it('B officer revises after Revision Requested → Pending Review rev #2', async () => {
    const res = await dataService.reviseProposal(B.id, { budget: 12000, comment: 'Updated budget attached (E2E)' }, ORGANIZER.actor);
    expect(res.success).toBe(true);
    const f = await fresh(B.id);
    expect(f.status).toBe('Pending Review');
    expect(f.current_revision).toBe(2);
  });

  it('B coordinator endorses rev #2 → authority returns it → Revision Requested', async () => {
    await signInAs(COORDINATOR.email);
    expect(await dataService.endorseProposal(B.id, [DSA], 'Rev 2 verified (E2E)', COORDINATOR.actor.name, COORDINATOR.actor)).toBe(true);
    await signInAs(AUTHORITY.email);
    expect(await dataService.returnAuthorityStage(B.id, 'Add safety officer details (E2E)', DSA, AUTHORITY.actor)).toBe(true);
    expect((await fresh(B.id)).status).toBe('Revision Requested');
  });

  it('B rev #3 resets seats & prior approvals; re-endorse + approve → Approved', async () => {
    await signInAs(ORGANIZER.email);
    expect((await dataService.reviseProposal(B.id, { comment: 'Safety officer added (E2E)' }, ORGANIZER.actor)).success).toBe(true);
    const afterRev = await fresh(B.id);
    expect(afterRev.current_revision).toBe(3);
    expect(unanimityProgress(afterRev).complete).toBe(false);
    expect(unanimityProgress(afterRev).required).toBe(0);

    await signInAs(COORDINATOR.email);
    expect(await dataService.endorseProposal(B.id, [DSA], 'Rev 3 verified (E2E)', COORDINATOR.actor.name, COORDINATOR.actor)).toBe(true);
    await signInAs(AUTHORITY.email);
    const res = await dataService.approveAuthorityStage(B.id, 'Approved rev 3 (E2E)', DSA, AUTHORITY.actor);
    expect(res.success).toBe(true);
    expect(res.complete).toBe(true);
    expect((await fresh(B.id)).status).toBe('Approved');
  });

  // ---------------- Rejection paths (C) ----------------
  it('C officer resubmits after coordinator rejection → Pending Review rev #2', async () => {
    await signInAs(ORGANIZER.email);
    const res = await dataService.reviseProposal(C.id, { event_date: '2027-01-15', comment: 'Moved after exams (E2E)' }, ORGANIZER.actor);
    expect(res.success).toBe(true);
    expect((await fresh(C.id)).status).toBe('Pending Review');
  });

  it('C EXC: authority rejection requires the Higher Authority stage, then rejects', async () => {
    await signInAs(AUTHORITY.email);
    expect(await dataService.rejectAuthorityStage(C.id, 'Too early (E2E)', DSA, AUTHORITY.actor)).toBe(false);
    await signInAs(COORDINATOR.email);
    expect(await dataService.endorseProposal(C.id, [DSA], 'Rev 2 verified (E2E)', COORDINATOR.actor.name, COORDINATOR.actor)).toBe(true);
    await signInAs(AUTHORITY.email);
    expect(await dataService.rejectAuthorityStage(C.id, 'Insufficient sponsorship evidence (E2E)', DSA, AUTHORITY.actor)).toBe(true);
    expect((await fresh(C.id)).status).toBe('Rejected');
  });

  afterAll(async () => {
    // Clean up as organizer (RLS: own-club proposals/events/verifications)
    try {
      await signInAs(ORGANIZER.email);
      if (createdProposalIds.length) {
        await supabase.from('events').delete().in('proposal_id', createdProposalIds);
        await supabase.from('external_verifications').delete().in('proposal_id', createdProposalIds);
        await supabase.from('proposals').delete().in('id', createdProposalIds);
      }
      for (const email of [ORGANIZER.email, COORDINATOR.email, AUTHORITY.email]) {
        await signInAs(email);
        await supabase.from('notifications').update({ read: true }).ilike('title', '%[E2E]%');
      }
      const { data: leftover } = await supabase.from('proposals').select('id').in('id', createdProposalIds);
      console.log(`[E2E cleanup] created=${createdProposalIds.length} remaining=${leftover?.length ?? 'n/a'}`);
    } finally {
      await supabase.auth.signOut().catch(() => undefined);
    }
  });
});
