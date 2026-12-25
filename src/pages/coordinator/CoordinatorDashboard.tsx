import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CoordinatorLayout } from '../../components/CoordinatorLayout';
import { ClubLogo } from '../../components/ClubLogo';
import { StatusChip } from '../../components/StatusChip';
import { ProposalItem, OfficialClubRecord } from '../../types';
import { getProposalDocuments } from '../../utils/documentUtils';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { formatTimeGreeting } from '../../utils/greeting';
import { isClubAssignedToCoordinator } from '../../utils/governance';

export const CoordinatorDashboard: React.FC = () => {
  const { user } = useAuth();
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [officialClubs, setOfficialClubs] = useState<OfficialClubRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [propData, clubsData] = await Promise.all([
          dataService.getProposals(),
          dataService.getOfficialClubs(),
        ]);
        if (!active) return;
        const mine = clubsData
          .filter((c) => (c.coordinator || '').toLowerCase() === (user?.name || '').toLowerCase())
          .map((c) => c.name);
        setProposals(
          mine.length === 0
            ? propData
            : propData.filter((p) => isClubAssignedToCoordinator(p.club_name, mine))
        );
        setOfficialClubs(clubsData);
      } catch (err) {
        console.error('Error loading coordinator dashboard:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    const unsub = dataService.subscribe(loadData, ['proposals', 'admin']);
    return () => {
      active = false;
      unsub();
    };
  }, [user?.name]);

  const pendingReviews = proposals.filter((p) => p.status === 'Pending Review');
  const revisionRequested = proposals.filter((p) => p.status === 'Revision Requested');
  const endorsedProposals = proposals.filter(
    (p) =>
      p.status === 'Higher Authority' ||
      p.status === 'Endorsed' ||
      p.status === 'Approved' ||
      p.status === 'Approved & Published'
  );

  const facultyName = user?.name || 'Dr. Kavinda Silva';

  return (
    <CoordinatorLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Faculty Coordinator · Gate 1 Review
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface m-0">
              {formatTimeGreeting(facultyName, 'Coordinator')}
            </h1>
          </div>
          <Link
            to="/coordinator/clubs"
            className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md no-underline hover:bg-light-surface-container-low transition-colors w-fit"
          >
            <span>Assigned clubs</span>
            <span className="font-mono text-mono-xs text-light-on-surface-variant">
              {officialClubs.length}
            </span>
          </Link>
        </header>

        {/* Compact Segmented Summary Bar */}
        <section
          aria-label="Review queue summary"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant overflow-hidden"
        >
          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Pending review</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {pendingReviews.length}
              </span>
            </div>
            {pendingReviews.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-info shrink-0" aria-hidden="true" />
            )}
          </div>

          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Revisions requested</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {revisionRequested.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">With clubs</span>
          </div>

          <div className="px-lg py-md flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Routed forward</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {endorsedProposals.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">Gate 2</span>
          </div>

          <Link
            to="/coordinator/clubs"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Assigned clubs</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {officialClubs.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-primary">View →</span>
          </Link>
        </section>

        {/* Inbox-First Main Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Primary Review Inbox (8 cols) */}
          <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col">
            <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-sm">
                <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                  Awaiting your review
                </h2>
                <span className="font-mono text-mono-xs px-2 py-0.5 rounded bg-light-surface-container-low text-light-on-surface-variant tabular-nums">
                  {pendingReviews.length}
                </span>
              </div>
              <Link
                to="/coordinator/proposals"
                className="font-label text-label-md text-light-primary no-underline hover:underline"
              >
                All proposals →
              </Link>
            </div>

            <div className="divide-y divide-light-outline-variant">
              {loading ? (
                <div className="p-lg text-center text-light-on-surface-variant font-body text-body-sm">
                  Loading review queue...
                </div>
              ) : pendingReviews.length === 0 ? (
                <div className="p-xl text-center flex flex-col items-center gap-xs text-light-on-surface-variant">
                  <span className="material-symbols-outlined text-[28px] text-success">check_circle</span>
                  <span className="font-title text-title-sm text-light-on-surface">Inbox clear</span>
                  <span className="font-body text-body-sm">
                    No proposals are waiting for coordinator endorsement right now.
                  </span>
                </div>
              ) : (
                pendingReviews.map((prop) => {
                  const docCount = getProposalDocuments(prop).length;
                  return (
                    <div
                      key={prop.id}
                      className="px-lg py-md flex flex-col sm:flex-row sm:items-center justify-between gap-md hover:bg-light-surface-container-low/40 transition-colors"
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-sm flex-wrap">
                          <span className="font-mono text-mono-xs text-light-on-surface-variant">
                            {prop.code} · Rev #{prop.current_revision || 1}
                          </span>
                          <StatusChip label="Pending review" status="info" />
                          {docCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-label text-label-xs text-light-on-surface-variant">
                              <span className="material-symbols-outlined text-[14px]">attachment</span>
                              <span>{docCount} {docCount === 1 ? 'file' : 'files'}</span>
                            </span>
                          )}
                        </div>
                        <h3 className="font-title text-title-md text-light-on-surface m-0">
                          {prop.title}
                        </h3>
                        <p className="font-body text-body-xs text-light-on-surface-variant m-0">
                          {prop.club_name} · {prop.event_date} · Budget LKR {prop.budget.toLocaleString()}
                        </p>
                      </div>

                      <Link
                        to={`/coordinator/proposals/${prop.id}/review`}
                        className="inline-flex items-center justify-center gap-xs px-md py-xs rounded bg-light-primary text-light-on-primary font-label text-label-md no-underline hover:bg-light-primary-container shrink-0 self-start sm:self-center transition-colors"
                      >
                        <span>Review &amp; route</span>
                        <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                      </Link>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Assigned Clubs Sidebar (4 cols) */}
          <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col">
            <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                Assigned clubs
              </h2>
              <Link
                to="/coordinator/clubs"
                className="font-label text-label-md text-light-primary no-underline hover:underline"
              >
                Directory
              </Link>
            </div>
            <ul className="m-0 p-0 list-none divide-y divide-light-outline-variant">
              {officialClubs.map((club) => (
                <li key={club.id} className="px-lg py-sm flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm min-w-0">
                    <ClubLogo id={club.id} name={club.name} size="sm" />
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-title-sm text-light-on-surface truncate">
                        {club.name}
                      </span>
                      <span className="font-mono text-mono-xs text-light-on-surface-variant truncate">
                        {club.code} · {club.coordinator}
                      </span>
                    </div>
                  </div>
                  <StatusChip
                    label={club.status}
                    status={club.status === 'Active' ? 'active' : 'warning'}
                    className="shrink-0"
                  />
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </main>
    </CoordinatorLayout>
  );
};

export default CoordinatorDashboard;
