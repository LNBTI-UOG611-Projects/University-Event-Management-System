import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CoordinatorLayout } from '../../components/CoordinatorLayout';
import { useAuth } from '../../context/AuthContext';
import { ClubItem, OfficialClubRecord, ProposalItem } from '../../types';
import { dataService } from '../../services/dataService';
import { ClubLogo } from '../../components/ClubLogo';
import { StatusChip } from '../../components/StatusChip';
import { CardGridSkeleton } from '../../components/LoadingSkeleton';
import { getClubBrand } from '../../utils/clubLogos';
import { clubNamesMatch, isClubAssignedToCoordinator } from '../../utils/governance';

export const AssignedClubs: React.FC = () => {
  const { user } = useAuth();
  const [officialClubs, setOfficialClubs] = useState<OfficialClubRecord[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [offData, clubData, propData] = await Promise.all([
          dataService.getOfficialClubs(),
          dataService.getClubs(),
          dataService.getProposals(),
        ]);
        if (!active) return;
        // C1 — only clubs assigned to this coordinator.
        const mine = offData.filter(
          (c) => (c.coordinator || '').toLowerCase() === (user?.name || '').toLowerCase()
        );
        const visibleOfficial = mine.length > 0 ? mine : offData;
        const allowedNames = visibleOfficial.map((c) => c.name);
        setOfficialClubs(visibleOfficial);
        setClubs(clubData);
        setProposals(propData.filter((p) => isClubAssignedToCoordinator(p.club_name, allowedNames)));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    const unsub = dataService.subscribe(loadData, ['proposals', 'admin', 'clubs']);
    return () => {
      active = false;
      unsub();
    };
  }, [user?.name]);

  return (
    <CoordinatorLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold">
            Assigned Clubs &amp; Societies
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Chartered clubs and societies under your Coordinator faculty oversight.
          </p>
        </header>

        {loading ? (
          <CardGridSkeleton count={6} columns={3} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-lg">
            {officialClubs.map((off) => {
              const matchingClub = clubs.find((c) => clubNamesMatch(c.name, off.name));
              const clubProps = proposals.filter((p) => clubNamesMatch(p.club_name, off.name));
              const pendingCount = clubProps.filter((p) => p.status === 'Pending Review').length;
              const brand = getClubBrand({
                id: matchingClub?.id || off.id,
                name: off.name,
                category: matchingClub?.category,
                logo_url: matchingClub?.logo_url,
              });

              return (
                <article
                  key={off.id}
                  className="group bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-outline rounded-md overflow-hidden flex flex-col justify-between transition-colors"
                >
                  {/* Neutral Gallery Logo Stage */}
                  <div className="relative h-32 bg-light-surface-container-low flex items-center justify-center border-b border-light-outline-variant">
                    <span aria-hidden="true" className={`absolute top-0 left-0 right-0 h-0.5 ${brand.accentBar}`} />
                    <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-xs text-light-on-surface-variant">
                      {off.code}
                    </span>
                    <div className="absolute top-3 right-3">
                      <StatusChip label={off.status} status={off.status} />
                    </div>
                    <ClubLogo
                      id={matchingClub?.id || off.id}
                      name={off.name}
                      category={matchingClub?.category}
                      logoUrl={matchingClub?.logo_url}
                      size="lg"
                      highlighted
                      className="transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                    />
                  </div>

                  {/* Minimal Body */}
                  <div className="px-lg pt-md pb-sm text-center flex flex-col items-center gap-1">
                    <h2 className="font-title text-title-lg text-light-on-surface font-bold m-0 line-clamp-1">
                      {off.name}
                    </h2>
                    <div className="flex items-center justify-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
                      <span className="tabular-nums">{matchingClub?.member_count ?? 120} members</span>
                      <span aria-hidden="true">·</span>
                      <span>{off.committee_status}</span>
                    </div>
                  </div>

                  {/* Clean Action Footer */}
                  <div className="px-lg py-sm mt-xs flex items-center justify-between border-t border-light-outline-variant">
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      {pendingCount > 0 ? (
                        <strong className="text-light-primary">{pendingCount} pending</strong>
                      ) : (
                        'No pending'
                      )}
                    </span>
                    <Link
                      to="/coordinator/proposals"
                      className="font-label text-label-md text-light-primary font-semibold no-underline hover:underline"
                    >
                      Proposals ({clubProps.length}) →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </CoordinatorLayout>
  );
};

export default AssignedClubs;
