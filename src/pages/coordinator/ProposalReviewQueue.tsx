import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CoordinatorLayout } from '../../components/CoordinatorLayout';
import { StatusChip } from '../../components/StatusChip';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import { ProposalItem } from '../../types';
import { getProposalDocuments } from '../../utils/documentUtils';
import { isClubAssignedToCoordinator } from '../../utils/governance';

export const ProposalReviewQueue: React.FC = () => {
  const { user } = useAuth();
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [assignedClubs, setAssignedClubs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'revision' | 'endorsed'>('pending');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchProposals = async () => {
      try {
        // C1 — coordinator sees only their assigned clubs' proposals.
        const [all, official] = await Promise.all([
          dataService.getProposals(),
          dataService.getOfficialClubs(),
        ]);
        if (!active) return;
        const mine = official
          .filter((c) => (c.coordinator || '').toLowerCase() === (user?.name || '').toLowerCase())
          .map((c) => c.name);
        setAssignedClubs(mine);
        setProposals(
          mine.length === 0
            ? all
            : all.filter((p) => isClubAssignedToCoordinator(p.club_name, mine)),
        );
      } catch (err) {
        console.warn('Error fetching review queue:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchProposals();
    const unsub = dataService.subscribe(fetchProposals, ['proposals', 'admin']);
    return () => {
      active = false;
      unsub();
    };
  }, [user?.name]);

  // C-clarity — Pending matches only actionable items (excludes revisions,
  // which live under their own tab; excludes terminal/forwarded states).
  const pendingList = proposals.filter((p) => p.status === 'Pending Review');
  const revisionList = proposals.filter((p) => p.status === 'Revision Requested');
  const endorsedList = proposals.filter(
    (p) => p.status === 'Higher Authority' || p.status === 'Approved & Published' || p.status === 'Endorsed' || p.status === 'Approved'
  );

  const currentTabList = () => {
    if (activeTab === 'pending') return pendingList;
    if (activeTab === 'revision') return revisionList;
    if (activeTab === 'endorsed') return endorsedList;
    return pendingList;
  };

  return (
    <CoordinatorLayout>
      <main className="flex-1 p-xl max-w-7xl w-full mx-auto flex flex-col gap-lg">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Proposal Review Queue
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {assignedClubs.length > 0
              ? `Proposals from your assigned clubs: ${assignedClubs.join(' · ')}.`
              : 'Proposals awaiting lecturer coordinator review.'}
          </p>
        </div>

        {/* Filter Tabs */}
        <div role="tablist" aria-label="Proposal review filters" className="flex flex-wrap items-center gap-sm border-b border-light-outline-variant pb-md">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pending'}
            onClick={() => setActiveTab('pending')}
            className={`px-md py-xs rounded-full cursor-pointer transition-colors ${
              activeTab === 'pending'
                ? 'bg-light-primary text-light-on-primary font-semibold'
                : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-label text-label-md">
              Pending Review ({pendingList.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'revision'}
            onClick={() => setActiveTab('revision')}
            className={`px-md py-xs rounded-full cursor-pointer transition-colors ${
              activeTab === 'revision'
                ? 'bg-light-primary text-light-on-primary font-semibold'
                : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-label text-label-md">
              Revision Requested ({revisionList.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'endorsed'}
            onClick={() => setActiveTab('endorsed')}
            className={`px-md py-xs rounded-full cursor-pointer transition-colors ${
              activeTab === 'endorsed'
                ? 'bg-light-primary text-light-on-primary font-semibold'
                : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-label text-label-md">
              Endorsed &amp; Escalated ({endorsedList.length})
            </span>
          </button>
        </div>

        {/* Proposals Table */}
        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : (
        <section aria-label="Proposals awaiting review" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    ID
                  </th>
                  <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Event &amp; Club
                  </th>
                  <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Date
                  </th>
                  <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Budget
                  </th>
                  <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="px-md py-md font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {currentTabList().map((prop) => (
                  <tr key={prop.id} className="hover:bg-light-surface-container-low/40 transition-colors">
                    <td className="px-md py-md font-mono text-mono-md text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {prop.code}
                    </td>
                    <td className="px-md py-md">
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface font-semibold whitespace-nowrap">
                          {prop.title}
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          {prop.club_name} {prop.comment ? `· ${prop.comment}` : ''}
                        </span>
                        <div className="flex items-center gap-xs mt-1">
                          <span className="inline-flex items-center gap-xs font-label text-label-xs text-light-on-surface-variant">
                            <span className="material-symbols-outlined text-[13px]">attachment</span>
                            <span>{getProposalDocuments(prop).length} {getProposalDocuments(prop).length === 1 ? 'file' : 'files'}</span>
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-md py-md font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                      {prop.event_date}
                    </td>
                    <td className="px-md py-md font-mono text-mono-md text-light-on-surface tabular-nums whitespace-nowrap">
                      LKR {prop.budget.toLocaleString()}
                    </td>
                    <td className="px-md py-md whitespace-nowrap">
                      <StatusChip
                        label={
                          prop.status === 'Pending Review'
                            ? 'Pending review'
                            : prop.status === 'Revision Requested'
                            ? 'Revision sent'
                            : 'Endorsed'
                        }
                        status={
                          prop.status === 'Pending Review'
                            ? 'info'
                            : prop.status === 'Revision Requested'
                            ? 'warning'
                            : 'confirmed'
                        }
                      />
                    </td>
                    <td className="px-md py-md text-right whitespace-nowrap">
                      <Link
                        to={`/coordinator/proposals/${prop.id}/review`}
                        className={`inline-flex items-center justify-center px-md py-xs rounded font-label text-label-md whitespace-nowrap no-underline transition-colors ${
                          prop.status === 'Pending Review'
                            ? 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                            : 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low'
                        }`}
                      >
                        {prop.status === 'Pending Review' ? 'Review' : 'View'}
                      </Link>
                    </td>
                  </tr>
                ))}

                {currentTabList().length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-lg py-xl text-center text-light-on-surface-variant font-body text-body-md">
                      No proposals found in this section.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        )}
      </main>
    </CoordinatorLayout>
  );
};

export default ProposalReviewQueue;
