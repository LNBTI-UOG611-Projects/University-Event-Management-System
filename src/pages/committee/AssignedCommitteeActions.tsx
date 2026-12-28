import React, { useState, useEffect } from 'react';
import { CommitteeLayout } from '../../components/CommitteeLayout';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import { ProposalItem } from '../../types';
import { getAssignedAuthoritySeats, unanimityProgress } from '../../utils/governance';

/**
 * C1/C6 — Committee "Club Proposals" tracker. Lists ONLY this club's proposals
 * with live workflow status. Committee seats no longer gate anything: this is a
 * read-only tracker, not a sign-off queue.
 */
const statusStyle = (status: string): string => {
  if (status === 'Approved & Published' || status === 'Approved')
    return 'bg-success-container text-on-success-container';
  if (status === 'Revision Requested') return 'bg-warning-container text-on-warning-container';
  if (status === 'Rejected') return 'bg-light-error-container text-light-on-error-container';
  if (status === 'Higher Authority' || status === 'Pending Review')
    return 'bg-info-container text-on-info-container';
  return 'bg-light-surface-container text-light-on-surface-variant';
};

export const AssignedCommitteeActions: React.FC = () => {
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
        console.error('Failed to load club proposals:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
    const unsub = dataService.subscribe(loadData, ['proposals']);
    return () => unsub();
  }, [user?.club_id, user?.club_name]);

  return (
    <CommitteeLayout>
      <main className="flex-1 p-xl max-w-7xl w-full mx-auto flex flex-col gap-lg">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Club Proposals
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {user?.club_name || 'Your club'} proposals and their live approval status.
            Committee review is advisory — any officer submission goes straight to the Lecturer Coordinator.
          </p>
        </div>

        <section
          aria-label="Club proposals tracker"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <th className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Ref / Rev
                  </th>
                  <th className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Proposal
                  </th>
                  <th className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Coordinator
                  </th>
                  <th className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Authorities
                  </th>
                  <th className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-md py-xl text-center text-light-on-surface-variant font-body">
                      Loading club proposals...
                    </td>
                  </tr>
                ) : proposals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-md py-xl text-center text-light-on-surface-variant font-body">
                      No proposals from your club yet. Officers submit via the Organizer workspace.
                    </td>
                  </tr>
                ) : (
                  proposals.map((p) => {
                    const seats = getAssignedAuthoritySeats(p);
                    const prog = unanimityProgress(p);
                    const progress = seats.length > 0 ? `${prog.approved}/${prog.required}` : null;
                    return (
                      <tr key={p.id} className="hover:bg-light-surface-container-low transition-colors duration-state-change">
                        <td className="px-md py-md whitespace-nowrap">
                          <div className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                            {p.code}
                          </div>
                          <div className="font-label text-label-sm text-light-on-surface-variant">
                            Rev #{p.current_revision || 1}
                          </div>
                        </td>
                        <td className="px-md py-md">
                          <div className="font-title text-title-md text-light-on-surface font-medium whitespace-nowrap">
                            {p.title}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            {p.event_date} · {p.venue}
                          </div>
                        </td>
                        <td className="px-md py-md font-body text-body-md text-light-on-surface whitespace-nowrap">
                          {p.coordinator_endorsement?.name || p.coordinator_endorsement?.by || '—'}
                        </td>
                        <td className="px-md py-md font-body text-body-sm text-light-on-surface-variant">
                          {seats.join(', ') || '—'}
                          {progress && (
                            <span className="font-mono text-mono-sm text-light-primary font-semibold"> ({progress})</span>
                          )}
                        </td>
                        <td className="px-md py-md whitespace-nowrap">
                          <span className={`inline-flex items-center gap-xs px-sm py-xs rounded-full whitespace-nowrap ${statusStyle(p.status)}`}>
                            <span className="font-label text-label-sm font-semibold">{p.status}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </CommitteeLayout>
  );
};

export default AssignedCommitteeActions;
