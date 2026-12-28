import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { OrganizerLayout } from '../../components/OrganizerLayout';
import { StatusChip } from '../../components/StatusChip';
import { EventItem, ProposalItem, RegistrationItem, RefundRequestItem, ClubMemberItem } from '../../types';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { getEventCoverImage } from '../../utils/eventImages';
import { formatTimeGreeting } from '../../utils/greeting';

export const OrganizerDashboard: React.FC = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [refunds, setRefunds] = useState<RefundRequestItem[]>([]);
  const [members, setMembers] = useState<ClubMemberItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const cid = (user?.club_id || '').toLowerCase();
        const cname = (user?.club_name || '').toLowerCase();
        const inClub = <T extends { club_id?: string; club_name?: string }>(items: T[]): T[] =>
          items.filter((i) =>
            cid ? (i.club_id || '').toLowerCase() === cid : (i.club_name || '').toLowerCase() === cname
          );
        const [ev, pr, rg, rf, mb] = await Promise.all([
          dataService.getAllEventsForManagement(),
          dataService.getProposalsScoped({ role: 'organizer', clubId: user?.club_id, clubName: user?.club_name }),
          dataService.getRegistrations(),
          dataService.getRefundRequests(),
          dataService.getClubMembers(),
        ]);
        const myEvents = inClub(ev);
        const myEventIds = new Set(myEvents.map((e) => e.id));
        setEvents(myEvents);
        setProposals(pr);
        setRegistrations(rg.filter((r) => myEventIds.has(r.event_id)));
        setRefunds(inClub(rf));
        setMembers(mb.filter((m) => (cid && (m.club_id || '').toLowerCase() === cid) || (!cid && cname)));
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [user?.club_id, user?.club_name]);

  const activeEvents = events.filter((e) => e.status === 'published');
  const pendingProps = proposals.filter((p) => p.status !== 'Approved & Published' && p.status !== 'Rejected');
  const readyToPublish = proposals.filter((p) => p.status === 'Approved');
  const activeRegs = registrations.filter((r) => r.status !== 'cancelled' && r.status !== 'rejected');
  const pendingRefunds = refunds.filter((r) => r.status === 'Requested' || r.status === 'Under Review');
  const pendingMembers = members.filter((m) => m.status === 'Pending');

  const attentionCount = readyToPublish.length + pendingRefunds.length + pendingMembers.length;

  return (
    <OrganizerLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {user?.club_name || 'Club Workspace'}
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface m-0">
              {formatTimeGreeting(user?.name, 'Club Officer')}
            </h1>
          </div>
          <div className="flex items-center gap-sm flex-wrap">
            <Link
              to="/organizer/attendance"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md no-underline hover:bg-light-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">qr_code_scanner</span>
              <span>QR gate</span>
            </Link>
            <Link
              to="/organizer/proposals/new"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md no-underline hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>New proposal</span>
            </Link>
          </div>
        </header>

        {/* Action-First Attention Strip (Only shown when officer action is actually needed) */}
        {attentionCount > 0 && (
          <section
            aria-label="Items needing attention"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-lg py-md flex flex-wrap items-center justify-between gap-md"
          >
            <div className="flex items-center gap-sm">
              <span className="w-2 h-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
              <span className="font-title text-title-sm text-light-on-surface">Needs your attention</span>
            </div>
            <div className="flex flex-wrap items-center gap-md font-label text-label-md">
              {readyToPublish.length > 0 && (
                <Link
                  to={`/organizer/proposals/${readyToPublish[0].id}`}
                  className="text-success no-underline hover:underline"
                >
                  {readyToPublish.length} approved proposal ready to publish →
                </Link>
              )}
              {pendingRefunds.length > 0 && (
                <Link to="/organizer/refunds" className="text-light-primary no-underline hover:underline">
                  {pendingRefunds.length} refund request{pendingRefunds.length !== 1 ? 's' : ''} →
                </Link>
              )}
              {pendingMembers.length > 0 && (
                <Link to="/organizer/members" className="text-light-primary no-underline hover:underline">
                  {pendingMembers.length} member application{pendingMembers.length !== 1 ? 's' : ''} →
                </Link>
              )}
            </div>
          </section>
        )}

        {/* Unified Segmented Overview Strip */}
        <section
          aria-label="Club overview"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant overflow-hidden"
        >
          <Link
            to="/organizer/events"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Live events</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {activeEvents.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">Manage →</span>
          </Link>

          <Link
            to="/organizer/registrations"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Registrations</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {activeRegs.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">Roster →</span>
          </Link>

          <Link
            to="/organizer/proposals"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">In review</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {pendingProps.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">Proposals →</span>
          </Link>

          <Link
            to="/organizer/members"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Pending requests</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {pendingRefunds.length + pendingMembers.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              {pendingRefunds.length} refunds · {pendingMembers.length} joins
            </span>
          </Link>
        </section>

        {/* Main 7/5 Operational Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Live Events List */}
          <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                Active events
              </h2>
              <Link to="/organizer/events" className="font-label text-label-md text-light-primary no-underline hover:underline">
                Manage all →
              </Link>
            </div>

            <div className="divide-y divide-light-outline-variant">
              {loading ? (
                <div className="p-lg text-center text-light-on-surface-variant font-body text-body-sm">
                  Loading events...
                </div>
              ) : events.length === 0 ? (
                <div className="p-xl text-center text-light-on-surface-variant font-body text-body-sm">
                  No published events yet.
                </div>
              ) : (
                events.slice(0, 4).map((ev) => {
                  const pct = ev.capacity > 0 ? Math.min(100, Math.round((ev.registered / ev.capacity) * 100)) : 0;
                  return (
                    <div key={ev.id} className="px-lg py-md flex items-center justify-between gap-md hover:bg-light-surface-container-low/40 transition-colors">
                      <div className="flex items-center gap-md min-w-0">
                        <img
                          src={getEventCoverImage(ev)}
                          alt={ev.title}
                          loading="lazy"
                          decoding="async"
                          className="w-12 h-12 rounded object-cover shrink-0 bg-light-surface-container-low"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              '/lnbti-campus-bg.jpg';
                          }}
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-title-sm text-light-on-surface truncate">
                            {ev.title}
                          </span>
                          <span className="font-body text-body-xs text-light-on-surface-variant truncate">
                            {ev.start_date} · {ev.venue}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0 min-w-[92px]">
                        <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                          {ev.registered}/{ev.capacity}
                        </span>
                        <div className="h-1 w-20 bg-light-surface-container rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${pct >= 90 ? 'bg-warning' : 'bg-light-primary'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Proposal Pipeline */}
          <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                Proposals
              </h2>
              <Link to="/organizer/proposals" className="font-label text-label-md text-light-primary no-underline hover:underline">
                View all →
              </Link>
            </div>

            <div className="divide-y divide-light-outline-variant">
              {proposals.length === 0 && !loading ? (
                <div className="p-xl text-center text-light-on-surface-variant font-body text-body-sm">
                  No proposals submitted yet.
                </div>
              ) : (
                proposals.slice(0, 5).map((p) => {
                  const chipStatus =
                    p.status === 'Approved' || p.status === 'Approved & Published'
                      ? 'confirmed'
                      : p.status === 'Revision Requested'
                      ? 'warning'
                      : p.status === 'Rejected'
                      ? 'rejected'
                      : p.status === 'Pending Review' || p.status === 'Higher Authority'
                      ? 'info'
                      : 'neutral';
                  return (
                    <Link
                      key={p.id}
                      to={`/organizer/proposals/${p.id}`}
                      className="px-lg py-md flex items-center justify-between gap-md no-underline hover:bg-light-surface-container-low/40 transition-colors"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-mono text-mono-xs text-light-on-surface-variant">
                          {p.code} · Rev #{p.current_revision || 1}
                        </span>
                        <span className="font-title text-title-sm text-light-on-surface truncate">
                          {p.title}
                        </span>
                      </div>
                      <StatusChip label={p.status} status={chipStatus} className="shrink-0" />
                    </Link>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </main>
    </OrganizerLayout>
  );
};

export default OrganizerDashboard;
