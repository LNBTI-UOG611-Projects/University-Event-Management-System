import { supabase } from '../supabaseClient';
import {
  GovernanceActor,
  checkAuthoritySeatPermission,
  getAssignedAuthoritySeats,
  isClubAssignedToCoordinator,
  normalizeAuthorities,
  nowStamp,
  recordAuthorityDecision,
  requireGovernanceActor,
  requireStatus,
  todayStamp,
  unanimityProgress,
} from '../utils/governance';
import {
  ProposalItem,
  ProposalRevision,
  DecisionRecord,
  ExternalVerificationItem,
  CommitteeActionItem,
  EventItem,
} from '../types';
import { ensureSupabase, recordDbResult, cachedRead, emitChange } from './core';
import { adminService } from './adminService';
import { eventsService } from './eventsService';

type GovernanceRpcResult =
  | { handled: true; ok: boolean; data?: Record<string, unknown>; error?: string }
  | { handled: false };

/**
 * Invoke server-side SECURITY DEFINER governance RPCs (installed by supabase_governance_fix.sql).
 * Direct `proposals` UPDATEs are revoked by RLS for coordinator/authority/verification roles,
 * so live Supabase sessions MUST go through these RPCs. Falls back cleanly (`handled: false`)
 * when an RPC isn't installed (e.g. unit test stubs or older schemas).
 */
async function tryGovernanceRpc(
  fnName:
    | 'governance_endorse'
    | 'governance_coordinator_decide'
    | 'governance_authority_decide'
    | 'governance_publish',
  params: Record<string, unknown>
): Promise<GovernanceRpcResult> {
  if (typeof supabase.rpc !== 'function') return { handled: false };
  try {
    const { data, error } = await supabase.rpc(fnName, params);
    if (error) {
      const msg = (error.message || '').toLowerCase();
      if (
        error.code === 'PGRST202' ||
        error.code === '42883' ||
        msg.includes('could not find the function') ||
        msg.includes('does not exist') ||
        msg.includes('rpc stubbed')
      ) {
        return { handled: false };
      }
      recordDbResult(error, `rpc:${fnName}`);
      return { handled: true, ok: false, error: error.message || `Governance RPC ${fnName} failed.` };
    }

    recordDbResult(null, `rpc:${fnName}`);
    const payload = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (payload.success === false) {
      return {
        handled: true,
        ok: false,
        data: payload,
        error: typeof payload.error === 'string' ? payload.error : `Action rejected by ${fnName}.`,
      };
    }
    return { handled: true, ok: true, data: payload };
  } catch (e) {
    recordDbResult(e, `rpc:${fnName} exception`);
    return { handled: true, ok: false, error: 'Network error while executing governance RPC.' };
  }
}

export const governanceService = {
  // --- PROPOSALS & 3-ENTITY REVISIONS/PUBLICATION ---
  async getProposals(): Promise<ProposalItem[]> {
    if (!ensureSupabase('getProposals')) return [];
    return cachedRead('proposals:all', ['proposals'], async () => {
      try {
        const { data, error } = await supabase
          .from('proposals')
          .select('*')
          .order('created_at', { ascending: false });

        if (recordDbResult(error, 'getProposals') && data) {
          return data as ProposalItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getProposals exception');
      }
      return [];
    });
  },

  /**
   * C1 — club-scoped proposal reads. Organizer/committee callers only ever see
   * their own club's proposals. Coordinator callers only see their assigned clubs.
   */
  async getProposalsScoped(opts: {
    role: string;
    clubId?: string;
    clubName?: string;
    assignedClubNames?: string[];
  }): Promise<ProposalItem[]> {
    const all = await governanceService.getProposals();
    if (opts.role === 'organizer' || opts.role === 'committee') {
      const cid = (opts.clubId || '').toLowerCase();
      const cname = (opts.clubName || '').toLowerCase();
      if (!cid && !cname) return [];
      return all.filter((p) => {
        if (cid && (p.club_id || '').toLowerCase() === cid) return true;
        if (!cid && cname && (p.club_name || '').toLowerCase() === cname) return true;
        return false;
      });
    }
    if (opts.role === 'coordinator' && opts.assignedClubNames && opts.assignedClubNames.length > 0) {
      return all.filter((p) => isClubAssignedToCoordinator(p.club_name, opts.assignedClubNames!));
    }
    return all;
  },

  async getProposalById(idOrCode: string): Promise<ProposalItem | null> {
    if (!ensureSupabase('getProposalById')) return null;
    try {
      const { data, error } = await supabase
        .from('proposals')
        .select('*')
        .or(`id.eq.${idOrCode},code.eq.${idOrCode}`)
        .maybeSingle();

      if (recordDbResult(error, 'getProposalById') && data) {
        return data as ProposalItem;
      }
    } catch (e) {
      recordDbResult(e, 'getProposalById exception');
    }
    return null;
  },

  async getProposalRevisions(proposalId: string): Promise<ProposalRevision[]> {
    if (!ensureSupabase('getProposalRevisions')) return [];
    try {
      const { data, error } = await supabase
        .from('proposal_revisions')
        .select('*')
        .eq('proposal_id', proposalId)
        .order('revision_number', { ascending: false });
      if (recordDbResult(error, 'getProposalRevisions') && data) {
        return data as ProposalRevision[];
      }
    } catch (e) {
      recordDbResult(e, 'getProposalRevisions exception');
    }
    return [];
  },

  async createProposal(
    proposal: Omit<ProposalItem, 'id' | 'code' | 'submitted_at'>
  ): Promise<ProposalItem> {
    if (!ensureSupabase('createProposal')) {
      throw new Error('Cannot submit proposal: Supabase is not configured.');
    }

    const newId = `prop-${Date.now()}`;
    const newCode = `PROP-${Math.floor(1100 + Math.random() * 8900)}`;
    const submittedAt = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const newProposal: ProposalItem = {
      ...proposal,
      id: newId,
      code: newCode,
      submitted_at: submittedAt,
      current_revision: 1,
    };

    const initialRev: ProposalRevision = {
      id: `rev-${Date.now()}-1`,
      proposal_id: newId,
      revision_number: 1,
      title: newProposal.title,
      venue: newProposal.venue,
      event_date: newProposal.event_date,
      fee: newProposal.fee || 0,
      budget: newProposal.budget,
      capacity: newProposal.capacity,
      status: newProposal.status,
      submitted_at: submittedAt,
      reviewer_comment: newProposal.comment,
    };

    const { data, error } = await supabase
      .from('proposals')
      .insert([newProposal])
      .select()
      .maybeSingle();

    if (!recordDbResult(error, 'createProposal')) {
      throw new Error(error?.message || 'Failed to save proposal to Supabase.');
    }

    await supabase.from('proposal_revisions').insert([initialRev]);
    await adminService.notifyRoles(['coordinator'], {
      title: `New Proposal: ${newProposal.title}`,
      description: `${newProposal.club_name} submitted ${newProposal.code} for Gate 1 review.`,
      type: 'info',
      icon: 'rate_review',
      link: `/coordinator/proposals/${newProposal.id}`,
    });
    emitChange('proposals');
    return (data as ProposalItem) || newProposal;
  },

  async reviseProposal(
    id: string,
    updates: Partial<ProposalItem>,
    actor?: GovernanceActor
  ): Promise<{ success: boolean; proposal?: ProposalItem; error?: string }> {
    if (!ensureSupabase('reviseProposal')) {
      return { success: false, error: 'Supabase database is not configured or offline.' };
    }

    const target = await governanceService.getProposalById(id);
    if (!target) return { success: false, error: 'Proposal not found.' };

    if (actor) {
      const guard = requireGovernanceActor(actor, ['organizer', 'committee', 'admin'], target);
      if (!guard.ok) return { success: false, error: guard.error };
    }

    const statusGate = requireStatus(
      target,
      ['Draft', 'Revision Requested', 'Rejected', 'Pending Review'],
      'submit a new revision for'
    );
    if (!statusGate.ok) return { success: false, error: statusGate.error };

    const nextRevNum = (target.current_revision || 1) + 1;
    const submittedAt = todayStamp();

    const updatedFields: Partial<ProposalItem> = {
      ...updates,
      current_revision: nextRevNum,
      status: 'Pending Review',
      stage: 2,
      stage_label: `Stage 2: Lecturer Coordinator Review (Rev #${nextRevNum})`,
      submitted_at: submittedAt,
      authorities: [],
      authority_assignments: [],
      coordinator_endorsement: undefined,
    };

    const updatedProposal: ProposalItem = {
      ...target,
      ...updatedFields,
    };

    const revSnapshot: ProposalRevision = {
      id: `rev-${Date.now()}-${nextRevNum}`,
      proposal_id: target.id,
      revision_number: nextRevNum,
      title: updatedProposal.title,
      venue: updatedProposal.venue,
      event_date: updatedProposal.event_date,
      fee: updatedProposal.fee || 0,
      budget: updatedProposal.budget,
      capacity: updatedProposal.capacity,
      status: 'Pending Review',
      submitted_at: submittedAt,
      reviewer_comment: updates.comment || `Resubmitted Revision #${nextRevNum}`,
    };

    const { error } = await supabase
      .from('proposals')
      .update({
        title: updatedProposal.title,
        venue: updatedProposal.venue,
        event_date: updatedProposal.event_date,
        fee: updatedProposal.fee || 0,
        budget: updatedProposal.budget,
        capacity: updatedProposal.capacity,
        description: updatedProposal.description,
        image_url: updatedProposal.image_url,
        document_name: updatedProposal.document_name,
        document_url: updatedProposal.document_url,
        current_revision: nextRevNum,
        status: 'Pending Review',
        stage: 2,
        stage_label: updatedProposal.stage_label,
        authorities: [],
        authority_assignments: [],
        coordinator_endorsement: null,
        comment: updatedProposal.comment,
      })
      .eq('id', target.id);

    if (!recordDbResult(error, 'reviseProposal')) {
      return { success: false, error: error?.message || 'Failed to update proposal in Supabase.' };
    }

    await supabase.from('proposal_revisions').insert([revSnapshot]);
    await adminService.logAuditEvent(
      `Submitted Revision #${nextRevNum}: ${updatedProposal.title}`,
      target.code,
      actor?.name
    );
    await adminService.notifyRoles(['coordinator'], {
      title: `Proposal Revised (Rev #${nextRevNum}): ${updatedProposal.title}`,
      description: `${updatedProposal.club_name} resubmitted ${target.code} for Gate 1 review.`,
      type: 'info',
      icon: 'rate_review',
      link: `/coordinator/proposals/${target.id}`,
    });
    emitChange('proposals');
    return { success: true, proposal: updatedProposal };
  },

  async publishApprovedProposal(
    proposalId: string,
    actor?: GovernanceActor
  ): Promise<{ success: boolean; event?: EventItem; error?: string }> {
    if (!ensureSupabase('publishApprovedProposal')) {
      return { success: false, error: 'Supabase database is not configured or offline.' };
    }

    const prop = await governanceService.getProposalById(proposalId);
    if (!prop) return { success: false, error: 'Proposal not found.' };

    if (actor) {
      const guard = requireGovernanceActor(actor, ['organizer', 'committee', 'admin'], prop);
      if (!guard.ok) return { success: false, error: guard.error };
    }

    // C4 — Idempotency: if already published, return the existing live event without duplicating.
    if (prop.status === 'Approved & Published') {
      const { data: existingRows } = await supabase
        .from('events')
        .select('*')
        .eq('proposal_id', prop.id)
        .limit(1);
      const existing = existingRows?.[0] as EventItem | undefined;
      if (existing) return { success: true, event: existing };
    }

    if (prop.status !== 'Approved') {
      return {
        success: false,
        error: `Proposal ${prop.code} cannot be published while in "${prop.status}". All routed Higher Authorities must approve revision #${prop.current_revision || 1} first.`,
      };
    }

    const prog = unanimityProgress(prop);
    if (!prog.complete) {
      return {
        success: false,
        error: `Publication blocked: unanimity not reached on rev #${prop.current_revision || 1} (${prog.approved}/${prog.required} approved; awaiting ${prog.pending.join(', ') || 'authority routing'}).`,
      };
    }

    const mapCategory = (cat: string): EventItem['category'] => {
      const lower = (cat || '').toLowerCase();
      if (lower.includes('sport')) return 'Sports';
      if (lower.includes('tech')) return 'Technical';
      if (lower.includes('cultur')) return 'Cultural';
      if (lower.includes('communit')) return 'Community Service';
      return 'Academic';
    };

    const revNum = prop.current_revision || 1;
    const approvedSnapshot = {
      revision_number: revNum,
      title: prop.title,
      description: prop.description || prop.title,
      event_date: prop.event_date,
      time: prop.time || '09:00 AM – 05:00 PM',
      venue: prop.venue,
      capacity: prop.capacity || 200,
      fee: prop.fee || 0,
      budget: prop.budget || 0,
      image_url: prop.image_url,
    };

    let created: EventItem;
    try {
      created = await eventsService.createEvent({
        title: approvedSnapshot.title,
        club_name: prop.club_name,
        club_id: prop.club_id,
        category: mapCategory(prop.category),
        start_date: approvedSnapshot.event_date,
        time: approvedSnapshot.time,
        venue: approvedSnapshot.venue,
        fee: approvedSnapshot.fee,
        capacity: approvedSnapshot.capacity,
        registered: 0,
        eligibility: 'All Registered Undergraduates',
        status: 'published',
        description: approvedSnapshot.description,
        image_url: approvedSnapshot.image_url,
        manual_approval: Boolean(prop.require_manual_approval),
        refund_policy: prop.refund_policy || 'Standard University 48-hour refund window applies.',
        proposal_id: prop.id,
        revision_number: revNum,
      });
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to create live event in Supabase.',
      };
    }

    const { error: propErr } = await supabase
      .from('proposals')
      .update({
        status: 'Approved & Published',
        stage: 4,
        stage_label: 'Published on Explorer',
        published_revision: revNum,
        published_snapshot: approvedSnapshot,
      })
      .eq('id', prop.id);

    recordDbResult(propErr, 'publishApprovedProposal update proposal');

    await supabase.from('event_editions').insert([
      {
        id: `ed-${Date.now()}`,
        event_id: created.id,
        proposal_id: prop.id,
        revision_number: revNum,
        edition_number: 1,
        title: approvedSnapshot.title,
      },
    ]);

    await adminService.logAuditEvent(
      `Published Approved Event (${created.code} · rev #${revNum}): ${approvedSnapshot.title}`,
      prop.code,
      actor?.name
    );

    await adminService.notifyClubMembers(prop, {
      title: `Event Published: ${approvedSnapshot.title}`,
      description: `Rev #${revNum} is now live on the Student Event Explorer (${created.code}).`,
      type: 'success',
      icon: 'campaign',
      link: `/events/${created.id}`,
    });

    // Campus-wide broadcast so students immediately receive the newly published event notification
    await adminService.addNotification({
      title: `New Event: ${approvedSnapshot.title}`,
      description: `${prop.club_name} · ${approvedSnapshot.event_date} at ${approvedSnapshot.venue}`,
      timestamp: nowStamp(),
      read: false,
      type: 'success',
      icon: 'campaign',
      link: `/events/${created.id}`,
    });

    emitChange('proposals', 'events');
    return { success: true, event: created };
  },

  async endorseProposal(
    id: string,
    authorities: string[],
    comment: string,
    coordinatorName: string = 'Dr. Kavinda Silva',
    actor?: GovernanceActor
  ): Promise<boolean> {
    if (!ensureSupabase('endorseProposal')) return false;

    const target = await governanceService.getProposalById(id);
    if (!target) return false;

    if (actor) {
      const guard = requireGovernanceActor(actor, ['coordinator', 'admin'], target);
      if (!guard.ok) return false;
    }

    if (!requireStatus(target, ['Pending Review'], 'endorse').ok) return false;
    const seats = normalizeAuthorities(authorities);
    if (seats.length === 0) return false;

    const rev = target.current_revision || 1;
    const actorName = actor?.name || coordinatorName;
    const endorsement = { name: actorName, date: todayStamp(), comment };
    const nextEndorsements = [
      ...(target.coordinator_endorsements || []).filter((e) => e.revision_number !== rev),
      { revision_number: rev, name: actorName, date: endorsement.date, comment },
    ];
    const nextStageLabel = `Stage 3: awaiting ${seats.length} authorit${seats.length === 1 ? 'y' : 'ies'}`;

    // Prefer SECURITY DEFINER RPC (required when RLS revokes direct coordinator writes on proposals)
    const rpc = await tryGovernanceRpc('governance_endorse', {
      p_proposal_id: target.id,
      p_seats: seats,
      p_comment: comment,
    });

    if (rpc.handled) {
      if (!rpc.ok) {
        console.warn('[CampusPulse Governance] governance_endorse rejected:', rpc.error);
        return false;
      }
    } else {
      let { data: updatedRows, error } = await supabase
        .from('proposals')
        .update({
          status: 'Higher Authority',
          stage: 3,
          stage_label: nextStageLabel,
          authorities: seats,
          authority_assignments: seats,
          coordinator_endorsement: endorsement,
          coordinator_endorsements: nextEndorsements,
          comment,
        })
        .eq('id', target.id)
        .select('id');

      if (error && (error.code === 'PGRST204' || error.code === '42703')) {
        const retry = await supabase
          .from('proposals')
          .update({
            status: 'Higher Authority',
            stage: 3,
            stage_label: nextStageLabel,
            authorities: seats,
            coordinator_endorsement: endorsement,
            comment,
          })
          .eq('id', target.id)
          .select('id');
        error = retry.error;
        updatedRows = retry.data;
      }

      if (!recordDbResult(error, 'endorseProposal')) return false;
      if (!updatedRows || updatedRows.length === 0) {
        console.warn('[CampusPulse Governance] endorseProposal updated 0 rows (blocked by RLS).');
        return false;
      }

      await adminService.logAuditEvent(
        `Coordinator Endorsed & Routed: ${target.title || id}`,
        target.code || id,
        actorName
      );
    }

    if (seats.some((a) => a.toLowerCase().includes('external'))) {
      const { data: existingVer } = await supabase
        .from('external_verifications')
        .select('id')
        .eq('proposal_id', target.id)
        .limit(1);

      if (!existingVer || existingVer.length === 0) {
        const verItem: ExternalVerificationItem = {
          id: `ver-${Date.now()}`,
          proposal_id: target.id,
          proposal_code: target.code,
          event_title: target.title,
          club_name: target.club_name,
          document_name: target.document_name || 'External_Approval_Clearance.pdf',
          document_url: target.document_url || '',
          issuer: 'External Regulatory / Sponsor Body',
          reference_no: `EXT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          status: 'Pending Verification',
          submitted_at: todayStamp(),
        };
        await supabase.from('external_verifications').insert([verItem]);
      }
    }

    await adminService.notifyClubMembers(target, {
      title: `Endorsed: ${target.title}`,
      description: `${actorName} endorsed rev #${rev} and routed it to: ${seats.join(', ')}.`,
      type: 'info',
      icon: 'forward',
      link: `/organizer/proposals/${target.id}`,
    });
    await adminService.notifyRoles(
      ['authority'],
      {
        title: `Sign-Off Needed: ${target.title}`,
        description: `${target.club_name} (${target.code} · rev #${rev}) routed by ${actorName}.`,
        type: 'warning',
        icon: 'verified_user',
        link: `/authority/stages/${target.id}`,
      },
      { departments: seats }
    );
    if (seats.some((a) => a.toLowerCase().includes('external'))) {
      await adminService.notifyRoles(['verification'], {
        title: `Clearance Verification: ${target.title}`,
        description: `${target.club_name} (${target.code}) requires external approval verification.`,
        type: 'warning',
        icon: 'verified',
        link: '/verification',
      });
    }

    emitChange('proposals');
    return true;
  },

  async requestRevisionProposal(
    id: string,
    comment: string,
    actor?: GovernanceActor
  ): Promise<boolean> {
    if (!ensureSupabase('requestRevisionProposal')) return false;

    const target = await governanceService.getProposalById(id);
    if (!target) return false;
    if (actor) {
      const guard = requireGovernanceActor(
        actor,
        ['coordinator', 'authority', 'verification', 'admin'],
        target
      );
      if (!guard.ok) return false;
    }
    if (!requireStatus(target, ['Pending Review', 'Higher Authority'], 'request revision of').ok) {
      return false;
    }

    const rpc = await tryGovernanceRpc('governance_coordinator_decide', {
      p_proposal_id: target.id,
      p_decision: 'Revision Requested',
      p_comment: comment,
    });

    if (rpc.handled) {
      if (!rpc.ok) {
        console.warn('[CampusPulse Governance] governance_coordinator_decide (Revision) rejected:', rpc.error);
        return false;
      }
    } else {
      const { data: updatedRows, error } = await supabase
        .from('proposals')
        .update({
          status: 'Revision Requested',
          stage: 2,
          stage_label: 'Corrections Requested by Coordinator',
          comment,
        })
        .eq('id', target.id)
        .select('id');

      if (!recordDbResult(error, 'requestRevisionProposal')) return false;
      if (!updatedRows || updatedRows.length === 0) {
        console.warn('[CampusPulse Governance] requestRevisionProposal updated 0 rows (blocked by RLS — run supabase_coordinator_decisions_rpc.sql).');
        return false;
      }
    }

    await adminService.notifyClubMembers(target, {
      title: `Revision requested: ${target.title}`,
      description: `${actor?.name || 'Reviewer'} requested corrections on rev #${target.current_revision || 1}: ${comment}`,
      type: 'warning',
      icon: 'edit_note',
      link: `/organizer/proposals/${target.id}`,
    });

    emitChange('proposals');
    return true;
  },

  async rejectProposal(
    id: string,
    comment?: string,
    actor?: GovernanceActor
  ): Promise<boolean> {
    if (!ensureSupabase('rejectProposal')) return false;

    const target = await governanceService.getProposalById(id);
    if (!target) return false;
    if (actor) {
      const guard = requireGovernanceActor(actor, ['coordinator', 'admin'], target);
      if (!guard.ok) return false;
    }
    if (!requireStatus(target, ['Pending Review'], 'reject').ok) return false;

    const rpc = await tryGovernanceRpc('governance_coordinator_decide', {
      p_proposal_id: target.id,
      p_decision: 'Rejected',
      p_comment: comment || '',
    });

    if (rpc.handled) {
      if (!rpc.ok) {
        console.warn('[CampusPulse Governance] governance_coordinator_decide (Reject) rejected:', rpc.error);
        return false;
      }
    } else {
      const { data: updatedRows, error } = await supabase
        .from('proposals')
        .update({
          status: 'Rejected',
          stage: 2,
          stage_label: 'Rejected by Lecturer Coordinator',
          comment,
        })
        .eq('id', target.id)
        .select('id');

      if (!recordDbResult(error, 'rejectProposal')) return false;
      if (!updatedRows || updatedRows.length === 0) {
        console.warn('[CampusPulse Governance] rejectProposal updated 0 rows (blocked by RLS — run supabase_coordinator_decisions_rpc.sql).');
        return false;
      }
    }

    await adminService.notifyClubMembers(target, {
      title: `Rejected: ${target.title}`,
      description: `${actor?.name || 'Coordinator'} rejected rev #${target.current_revision || 1}${comment ? `: ${comment}` : ''}.`,
      type: 'error',
      icon: 'cancel',
      link: `/organizer/proposals/${target.id}`,
    });

    emitChange('proposals');
    return true;
  },

  // --- HIGHER UNIVERSITY AUTHORITY OPERATIONS ---
  async getAuthorityDecisionHistory(): Promise<DecisionRecord[]> {
    if (!ensureSupabase('getAuthorityDecisionHistory')) return [];
    return cachedRead('proposals:decisions', ['proposals'], async () => {
      try {
        const { data, error } = await supabase
          .from('authority_decisions')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getAuthorityDecisionHistory') && data) {
          return data as DecisionRecord[];
        }
      } catch (e) {
        recordDbResult(e, 'getAuthorityDecisionHistory exception');
      }
      return [];
    });
  },

  /**
   * C2/C3 — Record ONE Higher Authority seat's approval on the current revision.
   * Flips proposal to 'Approved' ONLY when ALL routed seats have approved this revision.
   */
  async approveAuthorityStage(
    id: string,
    remarks: string,
    seat?: string,
    actor?: GovernanceActor
  ): Promise<{ success: boolean; complete?: boolean; approved?: number; required?: number; error?: string }> {
    if (!ensureSupabase('approveAuthorityStage')) {
      return { success: false, error: 'Supabase database is not configured or offline.' };
    }

    const target = await governanceService.getProposalById(id);
    if (!target) return { success: false, error: 'Proposal not found.' };

    if (actor) {
      const guard = requireGovernanceActor(actor, ['authority', 'verification']);
      if (!guard.ok) return { success: false, error: guard.error };
    }

    const statusGate = requireStatus(target, ['Higher Authority'], 'approve');
    if (!statusGate.ok) return { success: false, error: statusGate.error };

    const assigned = getAssignedAuthoritySeats(target);
    const mySeat = (seat || actor?.department || '').trim();
    if (!mySeat) {
      return { success: false, error: 'Authority seat identity is required before signing off.' };
    }

    let matchedSeat = assigned.find((a) => a.toLowerCase() === mySeat.toLowerCase());
    if (!matchedSeat) {
      if (assigned.length === 0) {
        matchedSeat = mySeat;
        target.authority_assignments = [mySeat];
        target.authorities = [mySeat];
      } else {
        return {
          success: false,
          error: `Seat "${mySeat}" is not assigned to ${target.code} (routed seats: ${assigned.join(', ') || 'none'}).`,
        };
      }
    }

    if (actor) {
      let assignedScopes: string[] = [];
      if (actor.role === 'authority' && supabase.auth?.getUser) {
        try {
          const { data: authData } = await supabase.auth.getUser();
          const email = (authData?.user?.email || '').toLowerCase();
          const userId = authData?.user?.id || '';
          if (email || userId) {
            const { data: rows } = await supabase.from('role_assignments').select('user_id, email, scope, status');
            if (Array.isArray(rows)) {
              assignedScopes = (rows as Array<{ user_id?: string | null; email?: string; scope?: string; status?: string }>)
                .filter(
                  (r) =>
                    r.status === 'Active' &&
                    ((userId && r.user_id === userId) || (email && (r.email || '').toLowerCase() === email))
                )
                .map((r) => r.scope || '')
                .filter(Boolean);
            }
          }
        } catch {
          assignedScopes = [];
        }
      }
      const seatGuard = checkAuthoritySeatPermission(actor, matchedSeat, assignedScopes);
      if (!seatGuard.ok) return { success: false, error: seatGuard.error };
    }

    const effectiveRemarks = (remarks || '').trim() || 'Approved by authority seat.';
    const rev = target.current_revision || 1;
    recordAuthorityDecision(target, matchedSeat, {
      id: `adec-${Date.now()}`,
      proposal_id: target.id,
      revision_number: rev,
      authority: matchedSeat,
      decision: 'Approved',
      remarks: effectiveRemarks,
      decided_by: actor?.name || 'Higher Authority',
      decided_at: todayStamp(),
    });

    const progress = unanimityProgress(target);
    const nextStatus: ProposalItem['status'] = progress.complete ? 'Approved' : 'Higher Authority';
    const nextStage = progress.complete ? 4 : 3;
    const nextStageLabel = progress.complete
      ? `Approved · unanimous ${progress.approved}/${progress.required} · Ready for Officer Publication`
      : `Stage 3: awaiting ${progress.pending.length} more (${progress.approved}/${progress.required})`;

    const newDecision: DecisionRecord = {
      id: `dec-${Date.now()}`,
      code: target.code,
      event_title: target.title,
      club_name: target.club_name,
      date: todayStamp(),
      outcome: 'Approved',
      remarks: `${matchedSeat} (rev #${rev}, ${progress.approved}/${progress.required}): ${effectiveRemarks}`,
    };

    const resolvedSeats = getAssignedAuthoritySeats(target);

    // Prefer SECURITY DEFINER RPC (required when RLS revokes direct authority writes on proposals)
    const rpc = await tryGovernanceRpc('governance_authority_decide', {
      p_proposal_id: target.id,
      p_seat: matchedSeat,
      p_decision: 'Approved',
      p_remarks: effectiveRemarks,
    });

    let effectiveProgress = progress;
    if (rpc.handled) {
      if (!rpc.ok) {
        return { success: false, error: rpc.error || 'Authority approval rejected by governance rules.' };
      }
      if (rpc.data && typeof rpc.data.complete === 'boolean') {
        effectiveProgress = {
          approved: typeof rpc.data.approved === 'number' ? rpc.data.approved : progress.approved,
          required: typeof rpc.data.required === 'number' ? rpc.data.required : progress.required,
          complete: rpc.data.complete,
          pending: rpc.data.complete ? [] : progress.pending,
        };
      }
    } else {
      let { data: updatedRows, error } = await supabase
        .from('proposals')
        .update({
          status: nextStatus,
          stage: nextStage,
          stage_label: nextStageLabel,
          comment: progress.complete ? effectiveRemarks : target.comment,
          authorities: resolvedSeats,
          authority_assignments: resolvedSeats,
          authority_decisions: target.authority_decisions,
        })
        .eq('id', target.id)
        .select('id');

      // Graceful fallback if optional migration columns aren't present on an older Supabase schema
      if (error && (error.code === 'PGRST204' || error.code === '42703')) {
        const retry = await supabase
          .from('proposals')
          .update({
            status: nextStatus,
            stage: nextStage,
            stage_label: nextStageLabel,
            comment: progress.complete ? effectiveRemarks : target.comment,
            authorities: resolvedSeats,
          })
          .eq('id', target.id)
          .select('id');
        error = retry.error;
        updatedRows = retry.data;
      }

      if (!recordDbResult(error, 'approveAuthorityStage')) {
        return { success: false, error: error?.message || 'Failed to save authority decision to Supabase.' };
      }
      if (!updatedRows || updatedRows.length === 0) {
        return {
          success: false,
          error: 'Could not update proposal in Supabase (permission blocked by RLS policy).',
        };
      }
    }

    await supabase.from('authority_decisions').insert([newDecision]);

    await adminService.logAuditEvent(
      effectiveProgress.complete
        ? `Unanimous Authority Approval (${effectiveProgress.approved}/${effectiveProgress.required}) — ${matchedSeat}: ${target.title}`
        : `Authority Seat Approved (${effectiveProgress.approved}/${effectiveProgress.required}) — ${matchedSeat}: ${target.title}`,
      target.code,
      actor?.name
    );

    if (effectiveProgress.complete) {
      await adminService.notifyClubMembers(target, {
        title: `Approved — Ready to Publish: ${target.title}`,
        description: `All ${effectiveProgress.required} routed authorities approved rev #${rev}. You may now publish the event.`,
        type: 'success',
        icon: 'verified',
        link: `/organizer/proposals/${target.id}`,
      });
    } else {
      await adminService.notifyClubMembers(target, {
        title: `Authority approval (${effectiveProgress.approved}/${effectiveProgress.required}): ${target.title}`,
        description: `${matchedSeat} approved rev #${rev}. Still awaiting: ${effectiveProgress.pending.join(', ')}.`,
        type: 'info',
        icon: 'how_to_reg',
        link: `/organizer/proposals/${target.id}`,
      });
    }

    emitChange('proposals');
    return { success: true, ...effectiveProgress };
  },

  async returnAuthorityStage(
    id: string,
    remarks: string,
    seat?: string,
    actor?: GovernanceActor
  ): Promise<boolean> {
    if (!ensureSupabase('returnAuthorityStage')) return false;

    const target = await governanceService.getProposalById(id);
    if (!target) return false;
    if (actor) {
      const guard = requireGovernanceActor(actor, ['authority', 'verification']);
      if (!guard.ok) return false;
    }
    if (!requireStatus(target, ['Higher Authority'], 'return for revision').ok) return false;

    const rev = target.current_revision || 1;
    const mySeat = seat || getAssignedAuthoritySeats(target)[0] || actor?.department || 'Authority';
    if (actor) {
      let assignedScopes: string[] = [];
      if (actor.role === 'authority' && supabase.auth?.getUser) {
        try {
          const { data: authData } = await supabase.auth.getUser();
          const email = (authData?.user?.email || '').toLowerCase();
          const userId = authData?.user?.id || '';
          if (email || userId) {
            const { data: rows } = await supabase.from('role_assignments').select('user_id, email, scope, status');
            if (Array.isArray(rows)) {
              assignedScopes = (rows as Array<{ user_id?: string | null; email?: string; scope?: string; status?: string }>)
                .filter(
                  (r) =>
                    r.status === 'Active' &&
                    ((userId && r.user_id === userId) || (email && (r.email || '').toLowerCase() === email))
                )
                .map((r) => r.scope || '')
                .filter(Boolean);
            }
          }
        } catch {
          assignedScopes = [];
        }
      }
      if (!checkAuthoritySeatPermission(actor, mySeat, assignedScopes).ok) return false;
    }
    recordAuthorityDecision(target, mySeat, {
      id: `adec-${Date.now()}`,
      proposal_id: target.id,
      revision_number: rev,
      authority: mySeat,
      decision: 'Rejected',
      remarks,
      decided_by: actor?.name || 'Higher Authority',
      decided_at: todayStamp(),
    });

    const newDecision: DecisionRecord = {
      id: `dec-${Date.now()}`,
      code: target.code,
      event_title: target.title,
      club_name: target.club_name,
      date: todayStamp(),
      outcome: 'Returned',
      remarks: `${mySeat}: ${remarks}`,
    };

    const rpc = await tryGovernanceRpc('governance_authority_decide', {
      p_proposal_id: target.id,
      p_seat: mySeat,
      p_decision: 'Returned',
      p_remarks: remarks,
    });

    if (rpc.handled) {
      if (!rpc.ok) return false;
    } else {
      let { data: updatedRows, error } = await supabase
        .from('proposals')
        .update({
          status: 'Revision Requested',
          stage: 2,
          stage_label: 'Revision Requested by Authority',
          comment: remarks,
          authority_decisions: target.authority_decisions,
        })
        .eq('id', target.id)
        .select('id');

      if (error && (error.code === 'PGRST204' || error.code === '42703')) {
        const retry = await supabase
          .from('proposals')
          .update({
            status: 'Revision Requested',
            stage: 2,
            stage_label: 'Revision Requested by Authority',
            comment: remarks,
          })
          .eq('id', target.id)
          .select('id');
        error = retry.error;
        updatedRows = retry.data;
      }

      if (!recordDbResult(error, 'returnAuthorityStage')) return false;
      if (!updatedRows || updatedRows.length === 0) return false;
    }

    await supabase.from('authority_decisions').insert([newDecision]);
    await adminService.logAuditEvent(`Executive Stage 3 Returned: ${target.title}`, target.code, actor?.name);
    await adminService.notifyClubMembers(target, {
      title: `Returned for revision: ${target.title}`,
      description: `${mySeat} returned rev #${rev}: ${remarks}`,
      type: 'warning',
      icon: 'undo',
      link: `/organizer/proposals/${target.id}`,
    });

    emitChange('proposals');
    return true;
  },

  async rejectAuthorityStage(
    id: string,
    remarks: string,
    seat?: string,
    actor?: GovernanceActor
  ): Promise<boolean> {
    if (!ensureSupabase('rejectAuthorityStage')) return false;

    const target = await governanceService.getProposalById(id);
    if (!target) return false;
    if (actor) {
      const guard = requireGovernanceActor(actor, ['authority', 'verification']);
      if (!guard.ok) return false;
    }
    if (!requireStatus(target, ['Higher Authority'], 'reject').ok) return false;

    const rev = target.current_revision || 1;
    const mySeat = seat || getAssignedAuthoritySeats(target)[0] || actor?.department || 'Authority';
    if (actor) {
      let assignedScopes: string[] = [];
      if (actor.role === 'authority' && supabase.auth?.getUser) {
        try {
          const { data: authData } = await supabase.auth.getUser();
          const email = (authData?.user?.email || '').toLowerCase();
          const userId = authData?.user?.id || '';
          if (email || userId) {
            const { data: rows } = await supabase.from('role_assignments').select('user_id, email, scope, status');
            if (Array.isArray(rows)) {
              assignedScopes = (rows as Array<{ user_id?: string | null; email?: string; scope?: string; status?: string }>)
                .filter(
                  (r) =>
                    r.status === 'Active' &&
                    ((userId && r.user_id === userId) || (email && (r.email || '').toLowerCase() === email))
                )
                .map((r) => r.scope || '')
                .filter(Boolean);
            }
          }
        } catch {
          assignedScopes = [];
        }
      }
      if (!checkAuthoritySeatPermission(actor, mySeat, assignedScopes).ok) return false;
    }
    recordAuthorityDecision(target, mySeat, {
      id: `adec-${Date.now()}`,
      proposal_id: target.id,
      revision_number: rev,
      authority: mySeat,
      decision: 'Rejected',
      remarks,
      decided_by: actor?.name || 'Higher Authority',
      decided_at: todayStamp(),
    });

    const newDecision: DecisionRecord = {
      id: `dec-${Date.now()}`,
      code: target.code,
      event_title: target.title,
      club_name: target.club_name,
      date: todayStamp(),
      outcome: 'Rejected',
      remarks: `${mySeat}: ${remarks}`,
    };

    const rpc = await tryGovernanceRpc('governance_authority_decide', {
      p_proposal_id: target.id,
      p_seat: mySeat,
      p_decision: 'Rejected',
      p_remarks: remarks,
    });

    if (rpc.handled) {
      if (!rpc.ok) return false;
    } else {
      let { data: updatedRows, error } = await supabase
        .from('proposals')
        .update({
          status: 'Rejected',
          comment: remarks,
          authority_decisions: target.authority_decisions,
        })
        .eq('id', target.id)
        .select('id');

      if (error && (error.code === 'PGRST204' || error.code === '42703')) {
        const retry = await supabase
          .from('proposals')
          .update({
            status: 'Rejected',
            comment: remarks,
          })
          .eq('id', target.id)
          .select('id');
        error = retry.error;
        updatedRows = retry.data;
      }

      if (!recordDbResult(error, 'rejectAuthorityStage')) return false;
      if (!updatedRows || updatedRows.length === 0) return false;
    }

    await supabase.from('authority_decisions').insert([newDecision]);
    await adminService.logAuditEvent(`Executive Stage 3 Rejected: ${target.title}`, target.code, actor?.name);
    await adminService.notifyClubMembers(target, {
      title: `Rejected: ${target.title}`,
      description: `${mySeat} rejected rev #${rev}: ${remarks}. The club must submit a new revision to restart review.`,
      type: 'error',
      icon: 'cancel',
      link: `/organizer/proposals/${target.id}`,
    });

    emitChange('proposals');
    return true;
  },

  // --- EXTERNAL VERIFICATION STAFF (V01-V03) ---
  async getExternalVerifications(): Promise<ExternalVerificationItem[]> {
    if (!ensureSupabase('getExternalVerifications')) return [];
    return cachedRead('proposals:external_verifications', ['proposals'], async () => {
      try {
        const { data, error } = await supabase
          .from('external_verifications')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getExternalVerifications') && data) {
          return data as ExternalVerificationItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getExternalVerifications exception');
      }
      return [];
    });
  },

  async decideExternalVerification(
    id: string,
    status: 'Verified' | 'Flagged Invalid',
    note: string
  ): Promise<boolean> {
    if (!ensureSupabase('decideExternalVerification')) return false;
    try {
      const { data: item } = await supabase
        .from('external_verifications')
        .select('event_title, proposal_code')
        .eq('id', id)
        .maybeSingle();

      const { error } = await supabase
        .from('external_verifications')
        .update({ status, reviewer_note: note })
        .eq('id', id);

      if (!recordDbResult(error, 'decideExternalVerification')) return false;

      await adminService.logAuditEvent(
        `External Evidence ${status}: ${item?.event_title || id}`,
        item?.proposal_code || id
      );
      emitChange('proposals');
      return true;
    } catch (e) {
      recordDbResult(e, 'decideExternalVerification exception');
      return false;
    }
  },

  // --- CLUB COMMITTEE ADVISORY ACTIONS (SUPABASE ONLY) ---
  async getCommitteeActions(): Promise<CommitteeActionItem[]> {
    if (!ensureSupabase('getCommitteeActions')) return [];
    return cachedRead('proposals:committee_actions', ['proposals'], async () => {
      try {
        const { data, error } = await supabase.from('committee_actions').select('*');
        if (recordDbResult(error, 'getCommitteeActions') && data) {
          return data as CommitteeActionItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getCommitteeActions exception');
      }
      return [];
    });
  },

  async signCommitteeAction(actionId: string, actorName?: string): Promise<boolean> {
    if (!ensureSupabase('signCommitteeAction')) return false;
    const actions = await governanceService.getCommitteeActions();
    const action = actions.find((a) => a.id === actionId || a.code === actionId);
    if (!action) return false;

    try {
      const { error } = await supabase
        .from('committee_actions')
        .update({ my_status: 'Signed' })
        .eq('id', action.id);
      if (!recordDbResult(error, 'signCommitteeAction')) return false;

      await adminService.logAuditEvent(
        `Committee Advisory Review: ${action.item_title} (${action.code})`,
        action.code,
        actorName
      );
      emitChange('proposals');
      return true;
    } catch (e) {
      recordDbResult(e, 'signCommitteeAction exception');
      return false;
    }
  },

  async requestCommitteeActionChanges(
    actionId: string,
    note: string,
    actorName?: string
  ): Promise<boolean> {
    if (!ensureSupabase('requestCommitteeActionChanges')) return false;
    const actions = await governanceService.getCommitteeActions();
    const action = actions.find((a) => a.id === actionId || a.code === actionId);
    if (!action) return false;

    try {
      const { error } = await supabase
        .from('committee_actions')
        .update({ my_status: 'Rejected' })
        .eq('id', action.id);
      if (!recordDbResult(error, 'requestCommitteeActionChanges')) return false;

      await adminService.logAuditEvent(
        `Committee Internal Note: ${action.item_title}${note ? ` — ${note}` : ''}`,
        action.code,
        actorName
      );
      emitChange('proposals');
      return true;
    } catch (e) {
      recordDbResult(e, 'requestCommitteeActionChanges exception');
      return false;
    }
  },
};
