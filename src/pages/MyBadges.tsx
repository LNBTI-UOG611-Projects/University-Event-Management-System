import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { StatusChip } from '../components/StatusChip';
import { CardGridSkeleton } from '../components/LoadingSkeleton';
import { BadgeEmblem } from '../components/BadgeEmblem';
import { ClubLogo } from '../components/ClubLogo';
import { getBadgeVisual } from '../utils/badgeVisuals';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { BadgeItem, ClubItem } from '../types';

type BadgeFilter = 'All' | 'Issued' | 'Requirements Pending' | 'Revoked';

export const MyBadges: React.FC = () => {
  const { user } = useAuth();
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [selectedBadge, setSelectedBadge] = useState<BadgeItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<BadgeFilter>('All');
  const [copiedCode, setCopiedCode] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([dataService.getBadges(user?.id), dataService.getClubs()]).then(([list, clubList]) => {
        if (!active) return;
        setBadges(list);
        setClubs(clubList);
        setLoading(false);
      });
    };
    load();
    const unsub = dataService.subscribe(load, ['clubs']);
    return () => {
      active = false;
      unsub();
    };
  }, [user?.id]);

  const resolveClubLogoUrl = (clubName: string): string | undefined => {
    const key = clubName.trim().toLowerCase();
    return clubs.find(
      (c) =>
        c.name.trim().toLowerCase() === key ||
        c.name.trim().toLowerCase().includes(key) ||
        key.includes(c.name.trim().toLowerCase())
    )?.logo_url;
  };

  useEffect(() => {
    if (!selectedBadge) {
      setCopiedCode(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedBadge(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBadge]);

  const counts = useMemo(() => {
    const issued = badges.filter((b) => b.status === 'Issued').length;
    const pending = badges.filter((b) => b.status === 'Requirements Pending').length;
    const revoked = badges.filter((b) => b.status === 'Revoked').length;
    return { total: badges.length, issued, pending, revoked };
  }, [badges]);

  const filteredBadges = useMemo(() => {
    if (statusFilter === 'All') return badges;
    return badges.filter((b) => b.status === statusFilter);
  }, [badges, statusFilter]);

  const filterOptions: Array<{ value: BadgeFilter; label: string }> = useMemo(() => {
    const opts: Array<{ value: BadgeFilter; label: string }> = [
      { value: 'All', label: `All (${counts.total})` },
      { value: 'Issued', label: `Earned (${counts.issued})` },
      { value: 'Requirements Pending', label: `In Progress (${counts.pending})` },
    ];
    if (counts.revoked > 0) {
      opts.push({ value: 'Revoked', label: `Revoked (${counts.revoked})` });
    }
    return opts;
  }, [counts]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  const selectedVisual = selectedBadge ? getBadgeVisual(selectedBadge) : null;

  return (
    <AppLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
              Badges &amp; Credentials
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant m-0">
              Co-curricular medallions earned through club memberships and verified event attendance.
            </p>
          </div>

          {!loading && badges.length > 0 && (
            <div className="flex flex-wrap items-center gap-xs">
              {filterOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`px-md py-xs rounded-full font-label text-label-md border cursor-pointer transition-colors ${
                    statusFilter === opt.value
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:border-light-outline'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </header>

        {loading ? (
          <CardGridSkeleton count={6} columns={3} />
        ) : filteredBadges.length === 0 ? (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-xl text-center flex flex-col items-center gap-sm">
            <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant">
              workspace_premium
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface font-semibold m-0">
              {badges.length === 0 ? 'No credentials earned yet' : 'No badges match this filter'}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant m-0 max-w-md">
              {badges.length === 0
                ? 'Join a chartered club or check in to a campus event with your QR pass to earn verified medallions.'
                : 'Switch back to all badges to view your full co-curricular collection.'}
            </p>
            {badges.length === 0 ? (
              <Link
                to="/events"
                className="mt-xs px-md py-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-md font-semibold no-underline"
              >
                Explore Events →
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setStatusFilter('All')}
                className="mt-xs px-md py-sm rounded-md bg-light-surface-container border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold cursor-pointer"
              >
                Show all badges
              </button>
            )}
          </section>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-lg">
            {filteredBadges.map((badge) => {
              const visual = getBadgeVisual(badge);
              const isIssued = badge.status === 'Issued';

              return (
                <article
                  key={badge.id}
                  className="group bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-outline rounded-md overflow-hidden flex flex-col justify-between transition-colors"
                >
                  {/* Gallery Medallion Display Stage */}
                  <div
                    role={isIssued ? 'button' : undefined}
                    tabIndex={isIssued ? 0 : undefined}
                    onClick={isIssued ? () => setSelectedBadge(badge) : undefined}
                    onKeyDown={
                      isIssued
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedBadge(badge);
                            }
                          }
                        : undefined
                    }
                    aria-label={isIssued ? `Inspect ${badge.name} certificate` : undefined}
                    className={`relative h-44 bg-light-surface-container-low flex items-center justify-center overflow-hidden border-b border-light-outline-variant ${
                      isIssued ? 'cursor-pointer' : ''
                    }`}
                  >
                    {/* Restrained top accent hairline */}
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 left-0 right-0 h-0.5 ${
                        isIssued ? visual.accentBar : 'bg-light-outline-variant'
                      }`}
                    />

                    {/* Subtle display-case vignette */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.55)_0%,transparent_68%)] dark:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.06)_0%,transparent_68%)]"
                    />

                    {/* Serial code & status */}
                    <span className="absolute top-3 left-3 font-mono text-mono-xs text-light-on-surface-variant">
                      {badge.code}
                    </span>
                    <div className="absolute top-3 right-3">
                      <StatusChip label={badge.status} status={badge.status} />
                    </div>

                    {/* Realistic Metallic Medallion */}
                    <BadgeEmblem
                      badge={badge}
                      size="xl"
                      className={`relative z-10 mt-3 ${
                        isIssued
                          ? 'transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:scale-[1.04]'
                          : ''
                      }`}
                    />
                  </div>

                  {/* Clean Credential Body */}
                  <div className="px-lg pt-md pb-md flex flex-col items-center text-center gap-xs flex-1">
                    <span className="font-label text-label-sm text-light-primary font-semibold">
                      {visual.tierLabel} · {badge.type}
                    </span>

                    <h2 className="font-title text-title-lg text-light-on-surface font-bold m-0 leading-snug">
                      {badge.name}
                    </h2>

                    {/* Issuing Club Identity with matching ClubLogo emblem */}
                    <div className="inline-flex items-center gap-1.5 mt-0.5 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant/80">
                      <ClubLogo
                        name={badge.club}
                        logoUrl={resolveClubLogoUrl(badge.club)}
                        size="sm"
                        highlighted={false}
                        className="!w-5 !h-5 !p-0.5 !rounded-sm !border-0 !bg-transparent"
                      />
                      <span className="font-label text-label-sm text-light-on-surface font-medium">
                        {badge.club}
                      </span>
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-xs line-clamp-2 max-w-xs">
                      {badge.description}
                    </p>

                    {badge.status === 'Revoked' && badge.revoke_reason && (
                      <p className="w-full mt-xs p-sm rounded bg-light-error-container/50 text-light-on-error-container font-label text-label-sm m-0 text-left">
                        Revoked: {badge.revoke_reason}
                      </p>
                    )}
                  </div>

                  {/* Clean Action Footer */}
                  <div className="px-lg py-sm border-t border-light-outline-variant flex items-center justify-between gap-sm">
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      {badge.date_issued
                        ? `Issued ${badge.date_issued}`
                        : badge.status === 'Revoked'
                        ? 'Credential revoked'
                        : 'Pending completion'}
                    </span>

                    {isIssued ? (
                      <button
                        type="button"
                        onClick={() => setSelectedBadge(badge)}
                        className="font-label text-label-md text-light-primary font-semibold bg-transparent border-0 cursor-pointer hover:underline p-0"
                      >
                        View certificate →
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant">
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          {badge.status === 'Revoked' ? 'block' : 'lock'}
                        </span>
                        {badge.status === 'Revoked' ? 'Invalid' : 'Locked'}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Realistic Institutional Digital Certificate Modal */}
        {selectedBadge && selectedVisual && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-md"
            onClick={() => setSelectedBadge(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="certificate-title"
          >
            <div
              className="bg-light-surface-container-lowest rounded-lg max-w-lg w-full border border-light-outline-variant shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Metallic Ribbon Accent */}
              <div className={`h-1 w-full ${selectedVisual.accentBar}`} aria-hidden="true" />

              <div className="p-md sm:p-lg">
                {/* Framed Certificate Sheet */}
                <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low/40 p-lg sm:p-xl flex flex-col items-center text-center gap-md">
                  {/* Institutional Crest Header */}
                  <div className="w-full flex items-center justify-between gap-sm pb-sm border-b border-light-outline-variant">
                    <div className="flex items-center gap-2">
                      <img
                        src="/lnbti-emblem.png"
                        alt="LNBTI emblem"
                        loading="lazy"
                        decoding="async"
                        className="w-7 h-7 object-contain"
                      />
                      <div className="text-left leading-tight">
                        <div className="font-headline text-label-md text-light-on-surface font-bold tracking-wide">
                          LNBTI CampusPulse
                        </div>
                        <div className="font-label text-label-sm text-light-on-surface-variant">
                          Official Co-Curricular Credential
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-mono-xs px-2 py-0.5 rounded bg-light-surface-container border border-light-outline-variant text-light-on-surface-variant">
                      {selectedBadge.code}
                    </span>
                  </div>

                  {/* Hero Medallion */}
                  <div className="py-xs flex flex-col items-center gap-xs">
                    <BadgeEmblem badge={selectedBadge} size="2xl" />
                    <span className="font-label text-label-sm text-light-primary font-semibold uppercase tracking-wider">
                      {selectedVisual.tierLabel}
                    </span>
                  </div>

                  {/* Award Title & Recipient */}
                  <div className="flex flex-col gap-1">
                    <h2
                      id="certificate-title"
                      className="font-headline text-headline-sm text-light-on-surface font-bold m-0"
                    >
                      {selectedBadge.name}
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant m-0">
                      {selectedBadge.description}
                    </p>
                  </div>

                  <div className="w-full py-sm px-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant">
                    <div className="font-label text-label-sm text-light-on-surface-variant">
                      Awarded to
                    </div>
                    <div className="font-title text-title-lg text-light-on-surface font-bold">
                      {user?.name || 'LNBTI Student'}
                    </div>
                    {user?.student_id && (
                      <div className="font-mono text-mono-xs text-light-on-surface-variant mt-0.5">
                        {user.student_id}
                        {user.faculty ? ` · ${user.faculty}` : ''}
                      </div>
                    )}
                  </div>

                  {/* Verification Metadata Grid */}
                  <dl className="w-full grid grid-cols-2 gap-sm text-left m-0 pt-xs">
                    <div className="p-sm rounded bg-light-surface-container-lowest border border-light-outline-variant/80">
                      <dt className="font-label text-label-sm text-light-on-surface-variant">
                        Issuing Society
                      </dt>
                      <dd className="m-0 mt-0.5 flex items-center gap-1.5 font-label text-label-md text-light-on-surface font-semibold">
                        <ClubLogo
                          name={selectedBadge.club}
                          logoUrl={resolveClubLogoUrl(selectedBadge.club)}
                          size="sm"
                          highlighted={false}
                          className="!w-5 !h-5 !p-0.5 !rounded-sm !border-0 !bg-transparent"
                        />
                        <span className="truncate">{selectedBadge.club}</span>
                      </dd>
                    </div>

                    <div className="p-sm rounded bg-light-surface-container-lowest border border-light-outline-variant/80">
                      <dt className="font-label text-label-sm text-light-on-surface-variant">
                        Date Issued
                      </dt>
                      <dd className="m-0 mt-0.5 font-label text-label-md text-light-on-surface font-semibold tabular-nums">
                        {selectedBadge.date_issued || 'Verified'}
                      </dd>
                    </div>

                    <div className="p-sm rounded bg-light-surface-container-lowest border border-light-outline-variant/80">
                      <dt className="font-label text-label-sm text-light-on-surface-variant">
                        Credential Type
                      </dt>
                      <dd className="m-0 mt-0.5 font-label text-label-md text-light-on-surface font-semibold">
                        {selectedBadge.type}
                      </dd>
                    </div>

                    <div className="p-sm rounded bg-light-surface-container-lowest border border-light-outline-variant/80">
                      <dt className="font-label text-label-sm text-light-on-surface-variant">
                        Verification
                      </dt>
                      <dd className="m-0 mt-0.5">
                        <StatusChip label={selectedBadge.status} status={selectedBadge.status} />
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Modal Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-sm pt-md print:hidden">
                  <div className="flex items-center gap-xs">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(selectedBadge.code)}
                      className="inline-flex items-center gap-1.5 px-md py-xs rounded-md bg-light-surface-container border border-light-outline-variant text-light-on-surface font-label text-label-sm font-semibold cursor-pointer hover:border-light-outline transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {copiedCode ? 'check' : 'content_copy'}
                      </span>
                      {copiedCode ? 'ID Copied' : 'Copy ID'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-md py-xs rounded-md bg-light-surface-container border border-light-outline-variant text-light-on-surface font-label text-label-sm font-semibold cursor-pointer hover:border-light-outline transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        print
                      </span>
                      Print
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedBadge(null)}
                    className="px-lg py-xs rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md font-semibold border-0 cursor-pointer transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </AppLayout>
  );
};

export default MyBadges;
