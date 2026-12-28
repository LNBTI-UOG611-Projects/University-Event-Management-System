import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AuthorityLayout } from '../../components/AuthorityLayout';
import { StatusChip } from '../../components/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import { ProposalItem, DecisionRecord } from '../../types';
import { getAssignedAuthoritySeats, unanimityProgress } from '../../utils/governance';
import { formatTimeGreeting } from '../../utils/greeting';

export const AuthorityDashboard: React.FC = () => {
  const { user } = useAuth();
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [props, decs] = await Promise.all([
          dataService.getProposals(),
          dataService.getAuthorityDecisionHistory(),
        ]);
        setProposals(props.filter((p) => p.status === 'Higher Authority'));
        setDecisions(decs);
      } catch (err) {
        console.error('Failed to load authority dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const myDept = (user?.department || '').toLowerCase();
  const pendingProposals = proposals.filter((p) => {
    if (p.status !== 'Higher Authority') return false;
    const progress = unanimityProgress(p);
    if (progress.complete) return false;
    if (!myDept) return true;
    const seats = getAssignedAuthoritySeats(p);
    if (seats.length === 0) return true;
    return seats.some((s) => s.toLowerCase().includes(myDept) || myDept.includes(s.toLowerCase()));
  });

  // 100% live counts from Supabase (no hardcoded baseline numbers)
  const approvedCount = decisions.filter((d) => d.outcome === 'Approved').length;
  const returnedCount = decisions.filter((d) => d.outcome === 'Returned').length;
  const rejectedCount = decisions.filter((d) => d.outcome === 'Rejected').length;

  return (
    <AuthorityLayout>
      <main className="flex-1 p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {user?.department || 'Higher University Authority'} · Gate 2 Sign-Off
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface m-0">
              {formatTimeGreeting(user?.name, 'Authority')}
            </h1>
          </div>
          <Link
            to="/authority/stages"
            className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors no-underline w-fit"
          >
            <span className="font-label text-label-md whitespace-nowrap">Approval stages</span>
            <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
          </Link>
        </header>

        {/* Live Data Segmented Strip */}
        <section
          aria-label="Authority decision summary"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant overflow-hidden"
        >
          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Awaiting your seat</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {pendingProposals.length}
              </span>
            </div>
            {pendingProposals.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-info shrink-0" aria-hidden="true" />
            )}
          </div>

          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Approved</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {approvedCount}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">Signed off</span>
          </div>

          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Returned</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {returnedCount}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">For revision</span>
          </div>

          <Link
            to="/authority/history"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Rejected</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {rejectedCount}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-primary">History →</span>
          </Link>
        </section>

        {/* Inbox-First 8/4 Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Actionable Sign-Off Inbox */}
          <section
            aria-label="Proposals awaiting authority decision"
            className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col"
          >
            <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between gap-md">
              <div className="flex items-center gap-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                  Awaiting your decision
                </h2>
                <span className="font-mono text-mono-xs px-2 py-0.5 rounded bg-light-surface-container-low text-light-on-surface-variant tabular-nums">
                  {pendingProposals.length}
                </span>
              </div>
              <Link
                to="/authority/stages"
                className="font-label text-label-md text-light-primary no-underline hover:underline whitespace-nowrap"
              >
                View all →
              </Link>
            </div>

            {loading ? (
              <div className="p-xl text-center text-light-on-surface-variant font-body text-body-sm">
                Loading assigned proposals...
              </div>
            ) : pendingProposals.length === 0 ? (
              <div className="p-xl text-center flex flex-col items-center gap-xs text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[28px] text-success">check_circle</span>
                <span className="font-title text-title-sm text-light-on-surface">All caught up</span>
                <span className="font-body text-body-sm">
                  No proposals currently require your seat's sign-off.
                </span>
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {pendingProposals.slice(0, 6).map((prop) => {
                  const pg = unanimityProgress(prop);
                  return (
                    <article
                      key={prop.id}
                      className="px-lg py-md flex flex-col sm:flex-row sm:items-center justify-between gap-md hover:bg-light-surface-container-low/40 transition-colors"
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-sm flex-wrap">
                          <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
                            {prop.code} · Rev #{prop.current_revision || 1}
                          </span>
                          <StatusChip
                            label={pg.required > 0 ? `${pg.approved}/${pg.required} seats approved` : 'Awaiting sign-off'}
                            status="info"
                          />
                        </div>
                        <h3 className="font-title text-title-md text-light-on-surface m-0">
                          {prop.title}
                        </h3>
                        <p className="font-body text-body-xs text-light-on-surface-variant m-0 tabular-nums">
                          {prop.club_name} · {prop.venue} · Budget LKR {prop.budget?.toLocaleString()}
                        </p>
                        <span className="font-label text-label-xs text-light-on-surface-variant">
                          Endorsed by {prop.coordinator_endorsement?.name || prop.coordinator_endorsement?.by || 'Faculty Coordinator'}
                        </span>
                      </div>

                      <Link
                        to={`/authority/stages/${prop.id}/sign-off`}
                        className="inline-flex items-center justify-center gap-xs px-md py-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors no-underline shrink-0 self-start sm:self-center"
                      >
                        <span className="font-label text-label-md whitespace-nowrap">Review &amp; sign off</span>
                        <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Decisions Log */}
          <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col">
            <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                Recent decisions
              </h2>
              <Link
                to="/authority/history"
                className="font-label text-label-md text-light-primary no-underline hover:underline"
              >
                All
              </Link>
            </div>
            <div className="divide-y divide-light-outline-variant">
              {decisions.length === 0 ? (
                <div className="p-lg text-center text-light-on-surface-variant font-body text-body-sm">
                  No recorded decisions yet.
                </div>
              ) : (
                decisions.slice(0, 5).map((d) => (
                  <div key={d.id} className="px-lg py-md flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-xs">
                      <span className="font-mono text-mono-xs text-light-on-surface-variant">{d.code}</span>
                      <StatusChip
                        label={d.outcome}
                        status={
                          d.outcome === 'Approved'
                            ? 'confirmed'
                            : d.outcome === 'Returned'
                            ? 'warning'
                            : 'rejected'
                        }
                      />
                    </div>
                    <span className="font-title text-title-sm text-light-on-surface">{d.event_title}</span>
                    <span className="font-body text-body-xs text-light-on-surface-variant">
                      {d.club_name} · {d.date}
                    </span>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </main>
    </AuthorityLayout>
  );
};

export default AuthorityDashboard;
