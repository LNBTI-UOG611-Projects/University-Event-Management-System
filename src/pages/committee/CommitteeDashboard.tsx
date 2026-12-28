import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CommitteeLayout } from '../../components/CommitteeLayout';
import { StatusChip } from '../../components/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import { ProposalItem } from '../../types';
import { formatTimeGreeting } from '../../utils/greeting';

/**
 * C1/C6 — Committee dashboard: overview of MY club's proposals by workflow
 * stage. No sign-off actions, no seat impersonation.
 */
const toChipStatus = (status: string): string => {
  if (status === 'Approved & Published' || status === 'Approved') return 'confirmed';
  if (status === 'Revision Requested') return 'warning';
  if (status === 'Rejected') return 'rejected';
  if (status === 'Higher Authority' || status === 'Pending Review') return 'info';
  return 'neutral';
};

export const CommitteeDashboard: React.FC = () => {
  const { user } = useAuth();
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const mine = await dataService.getProposalsScoped({
          role: 'committee',
          clubId: user?.club_id,
          clubName: user?.club_name,
        });
        setProposals(mine);
      } catch (err) {
        console.error('Failed to load committee dashboard:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
    const unsub = dataService.subscribe(loadData, ['proposals']);
    return () => unsub();
  }, [user?.club_id, user?.club_name]);

  const inReview = proposals.filter((p) => ['Pending Review', 'Higher Authority'].includes(p.status));
  const needsWork = proposals.filter((p) => ['Revision Requested', 'Rejected', 'Draft'].includes(p.status));
  const published = proposals.filter((p) => p.status === 'Approved' || p.status === 'Approved & Published');

  return (
    <CommitteeLayout>
      <main className="flex-1 p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {user?.club_name || 'Your club'} · Advisory Committee
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface m-0">
              {formatTimeGreeting(user?.name, 'Committee Member')}
            </h1>
          </div>
          <Link
            to="/committee/actions"
            className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors no-underline w-fit"
          >
            <span className="font-label text-label-md whitespace-nowrap">Club proposals</span>
            <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
          </Link>
        </header>

        {/* Compact Segmented Summary Bar */}
        <section
          aria-label="Club proposal summary"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant overflow-hidden"
        >
          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">In review</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {inReview.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              {inReview.length > 0 ? 'With reviewers' : 'Clear'}
            </span>
          </div>

          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Needs work</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {needsWork.length}
              </span>
            </div>
            {needsWork.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
            )}
          </div>

          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Approved / live</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {published.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">Ready or live</span>
          </div>

          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Total proposals</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {proposals.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">Advisory view</span>
          </div>
        </section>

        {/* Proposals Needing Officer Follow-Up */}
        <section
          aria-label="Club proposals needing attention"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden"
        >
          <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between gap-md">
            <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
              Needing officer follow-up
            </h2>
            <Link to="/committee/actions" className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap no-underline">
              All club proposals →
            </Link>
          </div>

          {loading ? (
            <div className="p-xl text-center text-light-on-surface-variant font-body text-body-sm">
              Loading club proposals...
            </div>
          ) : needsWork.length === 0 ? (
            <div className="p-xl text-center flex flex-col items-center gap-xs text-light-on-surface-variant">
              <span className="material-symbols-outlined text-[28px] text-success">check_circle</span>
              <span className="font-title text-title-sm text-light-on-surface">Nothing waiting on officers</span>
              <span className="font-body text-body-sm">
                No drafts, revision requests, or rejections on your club's record.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant">
              {needsWork.slice(0, 6).map((p) => (
                <article key={p.id} className="px-lg py-md flex flex-wrap items-center justify-between gap-md">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-sm flex-wrap">
                      <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
                        {p.code} · Rev #{p.current_revision || 1}
                      </span>
                      <StatusChip label={p.status} status={toChipStatus(p.status)} />
                    </div>
                    <h3 className="font-title text-title-md text-light-on-surface m-0">{p.title}</h3>
                    {p.comment && (
                      <p className="font-body text-body-xs text-light-on-surface-variant m-0">
                        Reviewer note: {p.comment}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </CommitteeLayout>
  );
};

export default CommitteeDashboard;
