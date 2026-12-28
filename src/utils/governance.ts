/**
 * Governance kernel (C1/C2/C3/C7 fixes).
 *
 * Every state-changing governance function in dataService routes through here:
 *  - requireGovernanceActor: verifies the caller actually holds the claimed role
 *    and (for club-scoped roles) belongs to the proposal's club. Client-side
 *    guard only — true enforcement lives in Supabase RLS (see supabase_setup.sql).
 *  - notifyGovernance: fan-out a notification to the next actor(s) in the chain.
 *  - Transition validators: each mutation declares the from-statuses it accepts;
 *    anything else is rejected with an explicit error instead of silent mutation.
 */
import type {
  AuthorityDecision,
  ProposalItem,
} from '../types';

export type GovernanceRole =
  | 'organizer'
  | 'committee'
  | 'coordinator'
  | 'authority'
  | 'verification'
  | 'admin';

export interface GovernanceActor {
  name: string;
  role: GovernanceRole;
  club_id?: string;
  club_name?: string;
  department?: string;
}

export interface GuardResult {
  ok: boolean;
  error?: string;
}

/** Verify the claimed actor may touch this proposal. Never trust the button — check. */
export function requireGovernanceActor(
  actor: GovernanceActor | null | undefined,
  allowedRoles: GovernanceRole[],
  proposal?: Pick<ProposalItem, 'club_id' | 'club_name' | 'code'> | null,
): GuardResult {
  if (!actor || !actor.name) {
    return { ok: false, error: 'No verified session. Sign in before acting on governance records.' };
  }
  if (!allowedRoles.includes(actor.role)) {
    return {
      ok: false,
      error: `Role "${actor.role}" is not permitted to perform this governance action (requires ${allowedRoles.join(' / ')}).`,
    };
  }
  // Club-scoped roles (organizer/committee) may only touch their own club's proposals.
  if ((actor.role === 'organizer' || actor.role === 'committee') && proposal) {
    const actorClub = (actor.club_id || '').toLowerCase();
    const propClub = (proposal.club_id || '').toLowerCase();
    if (actorClub && propClub && actorClub !== propClub) {
      return {
        ok: false,
        error: `Cross-club action blocked: ${actor.name} (${actor.club_name || actorClub}) cannot act on ${proposal.code} which belongs to another club.`,
      };
    }
  }
  return { ok: true };
}

export const EXTERNAL_VERIFICATION_SEAT = 'External-Approval Verification Staff';

export function checkAuthoritySeatPermission(
  actor: Pick<GovernanceActor, 'role' | 'department'> | null | undefined,
  seat: string,
  assignedScopes: string[] = [],
): GuardResult {
  if (!actor) {
    return { ok: false, error: 'No verified session. Sign in before deciding an authority seat.' };
  }
  if (actor.role === 'admin') {
    return { ok: false, error: 'Central Admin cannot decide Higher Authority seats.' };
  }
  if (actor.role !== 'authority' && actor.role !== 'verification') {
    return { ok: false, error: 'Only Higher Authority or Verification Staff may decide this seat.' };
  }
  const seatTrimmed = (seat || '').trim();
  const seatNorm = seatTrimmed.toLowerCase();
  if (!seatNorm) {
    return { ok: false, error: 'Authority seat identity is required.' };
  }
  if (actor.role === 'verification') {
    if (seatNorm !== EXTERNAL_VERIFICATION_SEAT.toLowerCase()) {
      return {
        ok: false,
        error: 'Verification staff may only decide the External-Approval Verification Staff seat.',
      };
    }
    return { ok: true };
  }
  if (seatNorm === EXTERNAL_VERIFICATION_SEAT.toLowerCase()) {
    return {
      ok: false,
      error: 'Higher Authority users cannot decide the External-Approval Verification Staff seat.',
    };
  }
  const ownSeats = new Set<string>();
  const dept = (actor.department || '').trim().toLowerCase();
  if (dept) ownSeats.add(dept);
  for (const scope of assignedScopes) {
    for (const part of (scope || '').split(',')) {
      const token = part.trim().toLowerCase();
      if (token) ownSeats.add(token);
    }
  }
  if (!ownSeats.has(seatNorm)) {
    return {
      ok: false,
      error: `Seat "${seatTrimmed}" is not assigned to this authority user.`,
    };
  }
  return { ok: true };
}

const CLUB_STOP_WORDS = new Set([
  'university',
  'lnbti',
  'club',
  'clubs',
  'society',
  'societies',
  'council',
  'student',
  'students',
  'branch',
  'chapter',
  'of',
  'the',
  'and',
  'colombo',
]);

export function canonicalClubKey(name?: string): string {
  const raw = (name || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
  if (!raw) return '';
  const tokens = raw.split(/\s+/).filter((w) => w.length > 0 && !CLUB_STOP_WORDS.has(w));
  return tokens.length > 0 ? tokens.join(' ') : raw;
}

/**
 * Matches equivalent club names across `clubs` ("University Sports Council") and
 * `official_clubs` ("Sports Club") without permitting cross-club matches.
 */
export function clubNamesMatch(a?: string, b?: string): boolean {
  const left = (a || '').trim().toLowerCase();
  const right = (b || '').trim().toLowerCase();
  if (!left || !right) return false;
  if (left === right) return true;
  const keyA = canonicalClubKey(left);
  const keyB = canonicalClubKey(right);
  return Boolean(keyA && keyB && keyA === keyB);
}

export function isClubAssignedToCoordinator(
  clubName: string | undefined,
  assignedClubNames: string[]
): boolean {
  if (assignedClubNames.length === 0) return true;
  return assignedClubNames.some((assigned) => clubNamesMatch(assigned, clubName));
}

/** Coordinator may only review proposals from clubs assigned to them. */
export function coordinatorMayReview(
  coordinatorName: string,
  assignedClubNames: string[],
  proposal: Pick<ProposalItem, 'club_name' | 'code'>,
): GuardResult {
  if (assignedClubNames.length === 0) return { ok: true }; // unconfigured = legacy open queue
  const mine = isClubAssignedToCoordinator(proposal.club_name, assignedClubNames);
  if (!mine) {
    return {
      ok: false,
      error: `${coordinatorName} is not assigned to ${proposal.club_name}. Proposal ${proposal.code} was routed to its own faculty coordinator.`,
    };
  }
  return { ok: true };
}

/** From-status gate: reject transitions that skip the workflow. */
export function requireStatus(
  proposal: ProposalItem,
  allowed: Array<ProposalItem['status']>,
  action: string,
): GuardResult {
  if (!allowed.includes(proposal.status)) {
    return {
      ok: false,
      error: `Cannot ${action}: ${proposal.code} is "${proposal.status}". This action requires status ${allowed.map((s) => `"${s}"`).join(' or ')}.`,
    };
  }
  return { ok: true };
}

/** Normalize a routed-authority list: trim, de-dupe (case-insensitive), drop empties. */
export function normalizeAuthorities(input: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input || []) {
    const name = (raw || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/**
 * Resolve routed authority seats without falling into the JS empty-array trap
 * (`[] || authorities` evaluates to `[]` when Postgres defaults `authority_assignments` to `{}`).
 */
export function getAssignedAuthoritySeats(
  proposal: Pick<ProposalItem, 'authority_assignments' | 'authorities'> | null | undefined,
): string[] {
  if (!proposal) return [];
  const primary = normalizeAuthorities(proposal.authority_assignments || []);
  if (primary.length > 0) return primary;
  return normalizeAuthorities(proposal.authorities || []);
}

/** Unanimity check: every assigned seat must have an Approved decision on THIS revision. */
export function unanimityProgress(
  proposal: Pick<ProposalItem, 'authority_assignments' | 'authorities' | 'authority_decisions' | 'current_revision'>,
): { approved: number; required: number; complete: boolean; pending: string[] } {
  const required = getAssignedAuthoritySeats(proposal);
  const rev = proposal.current_revision || 1;
  const decisions = (proposal.authority_decisions || []).filter((d) => d.revision_number === rev);
  const approvedSeats = new Set(
    decisions.filter((d) => d.decision === 'Approved').map((d) => d.authority.toLowerCase()),
  );
  const pending = required.filter((a) => !approvedSeats.has(a.toLowerCase()));
  return {
    approved: required.length - pending.length,
    required: required.length,
    complete: required.length > 0 && pending.length === 0,
    pending,
  };
}

/** Record (or replace) this seat's decision on the current revision. */
export function recordAuthorityDecision(
  proposal: ProposalItem,
  seat: string,
  decision: AuthorityDecision,
): void {
  const rev = proposal.current_revision || 1;
  const rest = (proposal.authority_decisions || []).filter(
    (d) => !(d.revision_number === rev && d.authority.toLowerCase() === seat.toLowerCase()),
  );
  proposal.authority_decisions = [...rest, decision];
}

// --- Notification hub -------------------------------------------------------

export interface GovernanceNotice {
  title: string;
  description: string;
  link?: string;
  type: 'warning' | 'success' | 'error' | 'info' | 'secondary';
  icon: string;
}

const noticeListeners = new Set<(n: GovernanceNotice & { userId?: string }) => void>();

/** Pages/services subscribe to receive governance notices for specific users. */
export function subscribeGovernanceNotices(
  listener: (n: GovernanceNotice & { userId?: string }) => void,
): () => void {
  noticeListeners.add(listener);
  return () => {
    noticeListeners.delete(listener);
  };
}

/** Emit a governance notice. dataService persists it; listeners update live views. */
export function emitNotice(notice: GovernanceNotice & { userId?: string }): void {
  noticeListeners.forEach((l) => {
    try {
      l(notice);
    } catch {
      // listener errors must never break a governance transition
    }
  });
}

export function todayStamp(): string {
  return new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function nowStamp(): string {
  const d = new Date();
  return `${todayStamp()} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}
