import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { ProposalItem, ProposalDocument, ProposalRevision } from '../../types';
import { DocumentViewerModal } from '../../components/DocumentViewerModal';
import { StatusChip } from '../../components/StatusChip';
import { ListSkeleton } from '../../components/LoadingSkeleton';
import { getProposalDocuments } from '../../utils/documentUtils';
import { getAssignedAuthoritySeats, unanimityProgress } from '../../utils/governance';

export const StageDecisionSignOff: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [proposal, setProposal] = useState<ProposalItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [remarks, setRemarks] = useState('');
  const [seat, setSeat] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeDocument, setActiveDocument] = useState<ProposalDocument | null>(null);
  const [revisions, setRevisions] = useState<ProposalRevision[]>([]);

  const refreshProposal = async (pid: string) => {
    const direct = await dataService.getProposalById(pid);
    const found =
      direct ||
      (await dataService.getProposals()).find((p) => p.id === pid || p.code === pid) ||
      null;
    setProposal(found);
    if (found) {
      const revs = await dataService.getProposalRevisions(found.id);
      setRevisions(revs);
    }
  };

  useEffect(() => {
    const fetchProposal = async () => {
      try {
        const targetId = id || '';
        if (!targetId) {
          const all = await dataService.getProposals();
          const found = all.find((p) => p.code === 'PROP-1084' || p.stage === 3) || all[0];
          setProposal(found || null);
          if (found) setRevisions(await dataService.getProposalRevisions(found.id));
        } else {
          await refreshProposal(targetId);
        }
      } catch (err) {
        console.error('Failed to load proposal for sign-off:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProposal();
  }, [id]);

  // Auto-select the user's matching pending seat (or the first pending seat) once the proposal loads
  useEffect(() => {
    if (!proposal) return;
    const rawSeats = getAssignedAuthoritySeats(proposal);
    const effectiveSeats =
      rawSeats.length > 0
        ? rawSeats
        : proposal.status === 'Higher Authority'
        ? [user?.department || 'Dean of Student Affairs']
        : [];
    if (effectiveSeats.length === 0) return;

    const rev = proposal.current_revision || 1;
    const approvedSet = new Set(
      (proposal.authority_decisions || [])
        .filter((d) => d.revision_number === rev && d.decision === 'Approved')
        .map((d) => d.authority.toLowerCase())
    );
    const dept = (user?.department || '').toLowerCase();
    const pendingSeats = effectiveSeats.filter((s) => !approvedSet.has(s.toLowerCase()));

    // Keep current selection if it's still valid and pending
    if (seat && pendingSeats.some((s) => s.toLowerCase() === seat.toLowerCase())) {
      return;
    }
    const matchedPending = dept
      ? pendingSeats.find((s) => s.toLowerCase().includes(dept) || dept.includes(s.toLowerCase()))
      : undefined;
    const matchedAny = dept
      ? effectiveSeats.find((s) => s.toLowerCase().includes(dept) || dept.includes(s.toLowerCase()))
      : undefined;
    setSeat(matchedPending || pendingSeats[0] || matchedAny || effectiveSeats[0] || '');
  }, [proposal, user?.department]);

  const handleDecision = async (action: 'approve' | 'return' | 'reject') => {
    if (!proposal) return;
    if ((action === 'return' || action === 'reject') && (!remarks || remarks.trim().length < 5)) {
      setStatusMessage({
        type: 'error',
        text: `Official feedback comments are strictly required when ${action === 'return' ? 'returning' : 'rejecting'} a proposal.`,
      });
      return;
    }
    if (action === 'approve' && (!seat || !assignedSeats.some((a) => a.toLowerCase() === seat.toLowerCase()))) {
      setStatusMessage({
        type: 'error',
        text: 'Select the authority seat you are signing for. Only seats the coordinator routed to this proposal can approve it.',
      });
      return;
    }

    setSubmitting(true);
    setStatusMessage(null);
    try {
      const actor = { name: user?.name || 'Authority', role: 'authority' as const, department: user?.department };
      if (action === 'approve') {
        const res = await dataService.approveAuthorityStage(proposal.id, remarks, seat, actor);
        if (!res.success) {
          setStatusMessage({ type: 'error', text: res.error || 'Approval blocked by workflow rules.' });
          setSubmitting(false);
          return;
        }
        // Refresh so the unanimity panel reflects the recorded seat immediately.
        await refreshProposal(proposal.id);
        const stillPending = res.complete
          ? []
          : assignedSeats.filter(
              (a) =>
                !(proposal.authority_decisions || []).some(
                  (d) =>
                    d.revision_number === (proposal.current_revision || 1) &&
                    d.decision === 'Approved' &&
                    d.authority.toLowerCase() === a.toLowerCase()
                ) && a.toLowerCase() !== seat.toLowerCase()
            );
        setStatusMessage({
          type: 'success',
          text: res.complete
            ? `Unanimous ${res.required}/${res.required} — proposal ${proposal.code} approved. The club may now publish.`
            : `Seat recorded (${res.approved}/${res.required}). Still pending: ${stillPending.join(', ') || '—'}.`,
        });
        if (!res.complete) {
          setRemarks('');
          setSubmitting(false);
          return;
        }
      } else if (action === 'return') {
        const ok = await dataService.returnAuthorityStage(proposal.id, remarks, seat || assignedSeats[0], actor);
        if (!ok) {
          setStatusMessage({ type: 'error', text: 'Return blocked by workflow rules.' });
          setSubmitting(false);
          return;
        }
        await refreshProposal(proposal.id);
        setStatusMessage({ type: 'success', text: `Proposal ${proposal.code} returned for revision.` });
      } else {
        const ok = await dataService.rejectAuthorityStage(proposal.id, remarks, seat || assignedSeats[0], actor);
        if (!ok) {
          setStatusMessage({ type: 'error', text: 'Rejection blocked by workflow rules.' });
          setSubmitting(false);
          return;
        }
        await refreshProposal(proposal.id);
        setStatusMessage({ type: 'success', text: `Proposal ${proposal.code} rejected.` });
      }
      setTimeout(() => {
        navigate('/authority/history');
      }, 1400);
    } catch (err) {
      console.error(`Failed to execute ${action} decision:`, err);
      setStatusMessage({ type: 'error', text: 'An error occurred while saving executive decision.' });
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="flex-1 p-xl max-w-7xl w-full mx-auto">
        <ListSkeleton rows={4} />
      </main>
    );
  }

  if (!proposal) {
    return (
      <main className="flex-1 p-xl max-w-7xl w-full mx-auto flex flex-col gap-md items-center justify-center">
        <h2 className="font-headline text-headline-sm text-light-on-surface">Proposal Not Found</h2>
        <Link
          to="/authority/stages"
          className="px-md py-sm bg-light-primary text-light-on-primary rounded font-label text-label-md"
        >
          Return to Approval Stages
        </Link>
      </main>
    );
  }

  // C2 — unanimity state for the CURRENT revision only.
  const awaitingAuthority = proposal.status === 'Higher Authority';
  const routedSeats = getAssignedAuthoritySeats(proposal);
  const assignedSeats =
    routedSeats.length > 0
      ? routedSeats
      : proposal.status === 'Higher Authority'
      ? [user?.department || 'Dean of Student Affairs']
      : [];
  const progress = unanimityProgress(proposal);
  const decidedSeats = new Set(
    (proposal.authority_decisions || [])
      .filter((d) => d.revision_number === (proposal.current_revision || 1) && d.decision === 'Approved')
      .map((d) => d.authority.toLowerCase())
  );
  const myDept = (user?.department || '').toLowerCase();
  const seatMatchesMe = (s: string) =>
    !myDept || s.toLowerCase().includes(myDept) || myDept.includes(s.toLowerCase());
  const canDecide = routedSeats.length === 0 || assignedSeats.some(seatMatchesMe);

  return (
    <div className="flex-1 flex flex-col">
      {/* Focused Task Flow Header */}
      <header className="h-16 bg-light-surface-container-lowest border-b border-light-outline-variant px-xl flex items-center justify-between gap-md sticky top-0 z-20">
        <div className="flex items-center gap-md">
          <Link
            to="/authority/stages"
            className="inline-flex items-center gap-xs text-light-primary hover:underline font-label text-label-lg whitespace-nowrap no-underline"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Approval Stages</span>
          </Link>
          <span className="text-light-outline-variant" aria-hidden="true">|</span>
          <span className="font-title text-title-md text-light-on-surface">
            Gate 2 · Higher Authority Sign-Off · Rev #{proposal.current_revision || 1}
          </span>
        </div>

        <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
          {proposal.code}
        </span>
      </header>

      <main className="flex-1 p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {proposal.status !== 'Higher Authority' && (
          <div className="p-md rounded border flex items-center gap-sm bg-warning-container/40 border-warning text-on-warning-container">
            <span className="material-symbols-outlined text-[20px]">info</span>
            <span className="font-body text-body-md">
              {proposal.status === 'Pending Review'
                ? 'This proposal is still in Pending Review. The Lecturer Coordinator must endorse and route it to Higher Authority seats before Executive Sign-Off unlocks.'
                : proposal.status === 'Approved' || proposal.status === 'Approved & Published'
                ? `This proposal is already "${proposal.status}" and no longer requires Higher Authority sign-off.`
                : `This proposal is currently "${proposal.status}" and is not awaiting Higher Authority sign-off.`}
            </span>
          </div>
        )}
        {proposal.status === 'Higher Authority' && routedSeats.length > 0 && !assignedSeats.some(seatMatchesMe) && (
          <div className="p-md rounded border flex items-center gap-sm bg-warning-container/40 border-warning text-on-warning-container">
            <span className="material-symbols-outlined text-[20px]">visibility</span>
            <span className="font-body text-body-md">
              Viewing only: none of the assigned seats ({assignedSeats.join(', ')}) matches your office
              {user?.department ? ` (${user.department})` : ''}. Decisions on unassigned seats are blocked.
            </span>
          </div>
        )}
        {statusMessage && (
          <div
            className={`p-md rounded border flex items-center gap-sm ${
              statusMessage.type === 'success'
                ? 'bg-success-container text-on-success-container border-success/30'
                : 'bg-light-error-container text-light-on-error-container border-light-error/30'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">
              {statusMessage.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span className="font-body text-body-md">{statusMessage.text}</span>
          </div>
        )}

        <div className="flex flex-col gap-xs">
          <div className="flex flex-wrap items-center gap-sm">
            <StatusChip label={proposal.status} status={proposal.status} />
            {assignedSeats.length > 0 && (
              <StatusChip label={assignedSeats.join(' · ')} status="info" />
            )}
            <span className="font-label text-label-md text-light-on-surface-variant">
              {proposal.club_name}
            </span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            {proposal.title}
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Left: Proposal & Prior Approvals (7 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-lg">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Proposal Overview
              </h2>
              <div className="grid grid-cols-2 gap-md">
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Proposed Date
                  </span>
                  <span className="font-body text-body-md text-light-on-surface tabular-nums">
                    {proposal.submitted_at || '12 Dec 2026'} · 07:30 AM – 05:30 PM
                  </span>
                </div>
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Venue
                  </span>
                  <span className="font-body text-body-md text-light-on-surface">
                    {proposal.venue}
                  </span>
                </div>
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Requested Budget
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface tabular-nums font-semibold">
                    LKR {proposal.budget?.toLocaleString()}
                  </span>
                </div>
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Expected Attendance
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                    {proposal.capacity} students
                  </span>
                </div>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant pt-sm border-t border-light-outline-variant">
                {proposal.description ||
                  'Annual inter-faculty track and field championship with medical standby unit, certified track marshals, and digital QR check-in for all athletes.'}
              </p>
            </section>

            {/* Attached Documents for Sign-off Review */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
              <div className="flex items-center justify-between gap-md flex-wrap">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface m-0 font-semibold">
                    Attached Documents &amp; Compliance Clearances
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-0.5">
                    Endorsed by Lecturer Coordinator for Higher Authority executive audit.
                  </p>
                </div>
                <span className="font-mono text-mono-sm font-semibold text-light-primary bg-light-primary-container/20 px-sm py-xs rounded-full">
                  {getProposalDocuments(proposal).length} Document{getProposalDocuments(proposal).length !== 1 ? 's' : ''}
                </span>
              </div>

              <div className="flex flex-col gap-sm">
                {getProposalDocuments(proposal).length === 0 ? (
                  <div className="p-md rounded-lg bg-light-surface-container-low/40 border border-dashed border-light-outline-variant text-center font-body text-body-sm text-light-on-surface-variant">
                    No supporting documents or flyers were attached to this proposal.
                  </div>
                ) : getProposalDocuments(proposal).map((doc) => (
                  <div
                    key={doc.id}
                    className="p-md rounded-lg bg-light-surface-container-low/40 border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-md"
                  >
                    <div className="flex items-start gap-md min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[22px]">
                          {doc.type === 'clearance'
                            ? 'verified_user'
                            : doc.type === 'flyer'
                            ? 'image'
                            : 'picture_as_pdf'}
                        </span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-xs flex-wrap">
                          <span className="font-title text-title-md font-semibold text-light-on-surface truncate">
                            {doc.name}
                          </span>
                          <span
                            className={`font-label text-label-xs px-xs py-0.5 rounded-full ${
                              doc.verified
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-info-container text-on-info-container'
                            }`}
                          >
                            {doc.verified ? 'Verified' : 'Attached'}
                          </span>
                        </div>
                        <div className="flex items-center gap-xs text-label-sm text-light-on-surface-variant flex-wrap mt-0.5">
                          <span>{doc.category_label || doc.type.toUpperCase()}</span>
                          <span>·</span>
                          <span>{doc.size || '350 KB'}</span>
                          <span>·</span>
                          <span>{doc.uploaded_at}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveDocument(doc)}
                      className="inline-flex items-center gap-xs px-md py-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm font-semibold cursor-pointer border-0 shrink-0 self-end sm:self-auto"
                    >
                      <span className="material-symbols-outlined text-[16px]">visibility</span>
                      <span>View Document</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Revision Snapshots & Prior Reviewer Feedback */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-light-on-surface m-0 font-semibold">
                  Revision History &amp; Prior Reviewer Feedback
                </h2>
                <span className="font-mono text-mono-xs font-semibold text-light-primary bg-light-primary-container/20 px-sm py-xs rounded-full">
                  Current Rev #{proposal.current_revision || 1}
                </span>
              </div>

              {proposal.coordinator_endorsement?.comment && (
                <div className="p-md rounded bg-info-container/30 border border-info-container/40 text-on-info-container text-body-sm flex flex-col gap-xs">
                  <span className="font-label text-label-xs uppercase font-bold text-light-primary">
                    Lecturer Coordinator Endorsement Remarks ({proposal.coordinator_endorsement.name})
                  </span>
                  <p className="m-0 italic">&quot;{proposal.coordinator_endorsement.comment}&quot;</p>
                </div>
              )}

              {revisions.length > 0 ? (
                <div className="flex flex-col gap-sm">
                  {revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-md rounded border border-light-outline-variant bg-light-surface-container-low/30 flex flex-col gap-xs text-body-sm"
                    >
                      <div className="flex items-center justify-between text-label-xs text-light-on-surface-variant">
                        <span className="font-mono font-bold text-light-primary">Revision #{rev.revision_number}</span>
                        <span>{rev.submitted_at}</span>
                      </div>
                      <div className="font-medium text-light-on-surface">{rev.title} · Budget: LKR {rev.budget.toLocaleString()} · Venue: {rev.venue}</div>
                      {rev.reviewer_comment && (
                        <div className="text-light-on-surface-variant italic bg-light-surface-container-lowest p-xs rounded border border-light-outline-variant/60">
                          Prior note: {rev.reviewer_comment}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-sm text-light-on-surface-variant m-0">
                  Initial revision submitted directly by a club officer.
                </p>
              )}
            </section>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Approval Chain Progress
              </h2>
              <ul className="divide-y divide-light-outline-variant">
                <li className="py-sm flex items-center justify-between gap-md">
                  <span className="font-body text-body-md text-light-on-surface">
                    1. {proposal.club_name} officer submission
                  </span>
                  <span className="font-label text-label-sm text-on-success-container bg-success-container px-sm py-xs rounded-full whitespace-nowrap">
                    Submitted
                  </span>
                </li>
                <li className="py-sm flex items-center justify-between gap-md">
                  <span className="font-body text-body-md text-light-on-surface">
                    2. {proposal.coordinator_endorsement?.name || proposal.coordinator_endorsement?.by || 'Lecturer Coordinator'} (Coordinator)
                  </span>
                  <span className="font-label text-label-sm text-on-success-container bg-success-container px-sm py-xs rounded-full whitespace-nowrap">
                    Endorsed · {proposal.coordinator_endorsement?.date || proposal.submitted_at}
                  </span>
                </li>
                {assignedSeats.map((a) => {
                  const done = decidedSeats.has(a.toLowerCase());
                  return (
                    <li key={a} className="py-sm flex items-center justify-between gap-md">
                      <span className={`font-body text-body-md ${done ? 'text-light-on-surface' : 'text-light-primary font-semibold'}`}>
                        3. {a}
                      </span>
                      <span className={`font-label text-label-sm px-sm py-xs rounded-full whitespace-nowrap ${done ? 'text-on-success-container bg-success-container' : 'text-on-info-container bg-info-container'}`}>
                        {done ? 'Approved' : 'Awaiting decision'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* Right: Authority Decision Form (5 cols) */}
          <aside className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-lg">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Executive Decision
            </h2>

            {!awaitingAuthority ? (
              <div className="p-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-sm">
                <div className="flex items-center gap-xs">
                  <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant">lock</span>
                  <span className="font-label text-label-md font-semibold text-light-on-surface">
                    {proposal.status === 'Pending Review'
                      ? 'Waiting for Lecturer Coordinator endorsement'
                      : `Sign-off closed · ${proposal.status}`}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant m-0">
                  {proposal.status === 'Pending Review'
                    ? 'This proposal has not been routed to any authority seats yet. Once the Lecturer Coordinator endorses it and selects the seats, your seat will appear here and the decision buttons will unlock.'
                    : 'This proposal is no longer awaiting a Higher Authority decision, so no seat can sign for it.'}
                </p>
                <span className="font-mono text-mono-xs text-light-on-surface-variant">
                  Current stage: {proposal.stage_label || `Stage ${proposal.stage}`}
                </span>
              </div>
            ) : (
            <>
            {/* C2 unanimity progress on the current revision */}
            <div className="p-md rounded bg-info-container/30 border border-info-container/40 flex flex-col gap-xs">
              <span className="font-label text-label-sm font-bold text-light-primary uppercase">
                Unanimity {progress.approved}/{progress.required} · Rev #{proposal.current_revision || 1}
              </span>
              <ul className="list-none p-0 m-0 flex flex-col gap-xs">
                {assignedSeats.map((a) => {
                  const done = decidedSeats.has(a.toLowerCase());
                  return (
                    <li key={a} className="flex items-center gap-xs font-body text-body-sm text-on-info-container">
                      <span className="material-symbols-outlined text-[16px]">
                        {done ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                      <span>{a}{done ? ' — approved' : ''}</span>
                    </li>
                  );
                })}
                {assignedSeats.length === 0 && (
                  <li className="font-body text-body-sm">No authority seats were assigned to this proposal.</li>
                )}
              </ul>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                Your signature counts for exactly one seat. The proposal approves only when every seat above has approved this revision.
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleDecision('approve');
              }}
              className="flex flex-col gap-md"
            >
              <div className="flex flex-col gap-xs">
                <label
                  htmlFor="authority-seat"
                  className="font-label text-label-md text-light-on-surface font-medium"
                >
                  Authority Seat You Are Signing For
                </label>
                <select
                  id="authority-seat"
                  value={seat}
                  onChange={(e) => setSeat(e.target.value)}
                  className="w-full px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20"
                  required
                >
                  <option value="">Select your seat…</option>
                  {assignedSeats.map((a) => (
                    <option key={a} value={a}>
                      {a}{decidedSeats.has(a.toLowerCase()) ? ' (already approved)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-xs">
                <label
                  htmlFor="authority-remarks"
                  className="font-label text-label-md text-light-on-surface font-medium"
                >
                  Official Remarks / Conditions
                </label>
                <textarea
                  id="authority-remarks"
                  rows={4}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20"
                  placeholder="Enter remarks or approval stipulations (required when returning or rejecting)..."
                />
              </div>

              {statusMessage && (
                <div
                  role="alert"
                  className={`p-sm rounded border flex items-center gap-xs text-body-sm ${
                    statusMessage.type === 'success'
                      ? 'bg-success-container text-on-success-container border-success/30'
                      : 'bg-light-error-container text-light-on-error-container border-light-error/30'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0">
                    {statusMessage.type === 'success' ? 'check_circle' : 'error'}
                  </span>
                  <span>{statusMessage.text}</span>
                </div>
              )}

              <div className="flex flex-col gap-sm pt-sm">
                <button
                  type="submit"
                  disabled={submitting || !canDecide || proposal.status !== 'Higher Authority' || !seat}
                  className="w-full py-sm px-md rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-lg font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Recording Decision...' : 'Approve Assigned Seat'}
                </button>
                <div className="grid grid-cols-2 gap-sm">
                  <button
                    type="button"
                    disabled={submitting || !canDecide || proposal.status !== 'Higher Authority'}
                    onClick={() => handleDecision('return')}
                    className="py-sm px-md rounded bg-warning-container text-on-warning-container hover:opacity-90 transition-colors duration-state-change font-label text-label-md font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Return for Revision
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !canDecide || proposal.status !== 'Higher Authority'}
                    onClick={() => handleDecision('reject')}
                    className="py-sm px-md rounded bg-light-surface-container-lowest text-light-error border border-light-outline-variant hover:bg-light-error-container transition-colors duration-state-change font-label text-label-md font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </form>
            </>
            )}
          </aside>
        </div>
      </main>

      {proposal && (
        <DocumentViewerModal
          isOpen={!!activeDocument}
          onClose={() => setActiveDocument(null)}
          document={activeDocument}
          proposalCode={proposal.code}
          proposalTitle={proposal.title}
          clubName={proposal.club_name}
          budget={proposal.budget}
          venue={proposal.venue}
          eventDate={proposal.event_date}
        />
      )}
    </div>
  );
};

export default StageDecisionSignOff;
