import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { StatusChip } from '../components/StatusChip';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { EventItem, RegistrationItem, NotificationItem, ClubItem } from '../types';
import { getEventCoverImage } from '../utils/eventImages';
import { formatTimeGreeting } from '../utils/greeting';

export const Home: React.FC = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadHomeData = async () => {
      try {
        const [evList, regList, notifList, clubList] = await Promise.all([
          dataService.getEvents(),
          dataService.getRegistrations({ userId: user?.id, userEmail: user?.email }),
          dataService.getNotifications(user?.id),
          dataService.getClubs(),
        ]);
        setEvents(evList.filter((e) => e.status === 'published'));
        setRegistrations(regList.filter((r) => r.status !== 'cancelled' && r.status !== 'rejected'));
        setNotifications(notifList);
        setClubs(clubList);
      } finally {
        setLoading(false);
      }
    };
    loadHomeData();
    const unsub = dataService.subscribe(loadHomeData, ['events', 'registrations', 'notifications']);
    return () => unsub();
  }, [user?.id, user?.email]);

  const paymentPendingRegs = registrations.filter((r) => r.status === 'payment_pending');
  const confirmedRegs = registrations.filter((r) => r.status === 'confirmed' || r.status === 'checked_in');
  const unreadNotifs = notifications.filter((n) => !n.read);
  const joinedClubCount = clubs.filter((c) => c.status === 'Active Member' || c.status === 'Following').length;
  const nextConfirmedReg = confirmedRegs[0] || null;
  const nextConfirmedEvent = nextConfirmedReg
    ? events.find((e) => e.id === nextConfirmedReg.event_id) || null
    : null;

  return (
    <AppLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {user?.faculty || 'Faculty of Computing & Engineering'}
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface m-0">
              {formatTimeGreeting(user?.name, 'Student')}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-sm shrink-0">
            <Link
              to="/my-qr"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md no-underline hover:bg-light-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
              <span>My QR Pass</span>
            </Link>
            <Link
              to="/events"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md no-underline hover:bg-light-primary-container transition-colors"
            >
              <span>Explore Events</span>
              <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
            </Link>
          </div>
        </header>

        {/* Payment Hold Alert (Highest Priority Action) */}
        {paymentPendingRegs.length > 0 && (
          <section className="bg-warning-container/50 border border-warning/40 rounded-md px-lg py-md flex flex-col sm:flex-row sm:items-center justify-between gap-md">
            <div className="flex items-start gap-sm text-on-warning-container">
              <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5">timer</span>
              <div>
                <h2 className="font-title text-title-sm m-0">
                  Payment pending for {paymentPendingRegs[0].event_title}
                </h2>
                <p className="font-body text-body-sm m-0 mt-0.5 opacity-90">
                  Ticket {paymentPendingRegs[0].reg_code} is on hold — finish payment before the seat timer expires.
                </p>
              </div>
            </div>
            <Link
              to={`/payments?reg=${paymentPendingRegs[0].reg_code}&event=${encodeURIComponent(paymentPendingRegs[0].event_title)}&amount=${paymentPendingRegs[0].fee}`}
              className="px-md py-xs rounded bg-warning text-on-warning font-label text-label-md no-underline shrink-0 self-start sm:self-center"
            >
              Complete payment →
            </Link>
          </section>
        )}

        {/* Compact Segmented Summary Bar (Replaces 4 Boxy KPI Cards) */}
        <section
          aria-label="Student summary"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant overflow-hidden"
        >
          <Link
            to="/my-registrations"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">My registrations</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {registrations.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              {confirmedRegs.length} confirmed
            </span>
          </Link>

          <Link
            to="/events"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Open events</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {events.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-primary">Browse →</span>
          </Link>

          <Link
            to="/clubs"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Clubs</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {joinedClubCount}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              of {clubs.length} societies
            </span>
          </Link>

          <Link
            to="/notifications"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Unread alerts</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {unreadNotifs.length}
              </span>
            </div>
            {unreadNotifs.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-light-primary shrink-0" aria-hidden="true" />
            )}
          </Link>
        </section>

        {/* Up Next Ticket Strip (Only when student has an active confirmed pass) */}
        {nextConfirmedReg && (
          <section
            aria-label="Next registered event"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-lg py-md flex flex-col sm:flex-row sm:items-center justify-between gap-md"
          >
            <div className="flex items-center gap-md min-w-0">
              <div className="w-10 h-10 rounded-md bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">confirmation_number</span>
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-sm flex-wrap">
                  <span className="font-label text-label-xs uppercase tracking-wider text-light-primary">
                    Up next
                  </span>
                  <span className="font-mono text-mono-xs text-light-on-surface-variant">
                    {nextConfirmedReg.reg_code}
                  </span>
                  <StatusChip
                    label={nextConfirmedReg.status === 'checked_in' ? 'Checked in' : 'Confirmed'}
                    status="confirmed"
                  />
                </div>
                <span className="font-title text-title-md text-light-on-surface truncate">
                  {nextConfirmedReg.event_title}
                </span>
                {nextConfirmedEvent && (
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    {nextConfirmedEvent.start_date} · {nextConfirmedEvent.time} · {nextConfirmedEvent.venue}
                  </span>
                )}
              </div>
            </div>
            <Link
              to="/my-qr"
              className="inline-flex items-center gap-xs px-md py-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface font-label text-label-md no-underline shrink-0 self-start sm:self-center transition-colors"
            >
              <span>Show QR pass</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </Link>
          </section>
        )}

        {/* Main 8/4 Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
          {/* Upcoming Events */}
          <section className="lg:col-span-8 flex flex-col gap-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                Upcoming events
              </h2>
              <Link to="/events" className="font-label text-label-md text-light-primary no-underline hover:underline">
                View all →
              </Link>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden h-64">
                    <div className="h-32 bg-light-surface-container-low" />
                    <div className="p-md flex flex-col gap-sm">
                      <div className="h-3 w-28 bg-light-surface-container-low rounded" />
                      <div className="h-4 w-3/4 bg-light-surface-container-low rounded" />
                      <div className="h-3 w-1/2 bg-light-surface-container-low rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
                {events.slice(0, 4).map((ev) => {
                  const userReg = registrations.find((r) => r.event_id === ev.id);
                  const pct = ev.capacity > 0 ? Math.min(100, Math.round((ev.registered / ev.capacity) * 100)) : 0;
                  return (
                    <article
                      key={ev.id}
                      className="bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-outline rounded-md overflow-hidden flex flex-col transition-colors"
                    >
                      <Link to={`/events/${ev.id}`} className="h-36 relative bg-light-surface-container-low overflow-hidden block">
                        <img
                          src={getEventCoverImage(ev)}
                          alt={ev.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              '/lnbti-campus-bg.jpg';
                          }}
                        />
                      </Link>
                      <div className="p-md flex flex-col gap-xs flex-1 justify-between">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-xs">
                            <span className="font-label text-label-sm text-light-on-surface-variant truncate">
                              {ev.club_name} · {ev.category}
                            </span>
                            {userReg && (
                              <StatusChip
                                label={userReg.status === 'checked_in' ? 'Checked in' : userReg.status.replace('_', ' ')}
                                status={userReg.status === 'checked_in' ? 'confirmed' : userReg.status}
                              />
                            )}
                          </div>
                          <Link to={`/events/${ev.id}`} className="no-underline">
                            <h3 className="font-title text-title-md text-light-on-surface hover:text-light-primary transition-colors m-0">
                              {ev.title}
                            </h3>
                          </Link>
                          <p className="font-body text-body-xs text-light-on-surface-variant m-0">
                            {ev.start_date} · {ev.venue}
                          </p>
                          {ev.capacity > 0 && (
                            <div className="flex items-center gap-sm pt-xs">
                              <div className="h-1 flex-1 bg-light-surface-container rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    ev.registered >= ev.capacity
                                      ? 'bg-light-error'
                                      : pct >= 80
                                      ? 'bg-warning'
                                      : 'bg-light-primary'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums shrink-0">
                                {ev.registered}/{ev.capacity}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-sm border-t border-light-outline-variant mt-sm">
                          <span className="font-mono text-mono-sm text-light-on-surface">
                            {ev.fee > 0 ? `LKR ${ev.fee.toLocaleString()}` : 'Free'}
                          </span>
                          <Link
                            to={`/events/${ev.id}`}
                            className="font-label text-label-md text-light-primary no-underline hover:underline"
                          >
                            {userReg ? 'View ticket →' : 'Details →'}
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Activity */}
          <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                Recent activity
              </h2>
              <Link to="/notifications" className="font-label text-label-md text-light-primary no-underline hover:underline">
                All
              </Link>
            </div>
            <div className="divide-y divide-light-outline-variant">
              {notifications.slice(0, 5).map((n) => (
                <Link
                  key={n.id}
                  to={n.link || '/notifications'}
                  onClick={() => {
                    if (!n.read) dataService.markNotificationRead(n.id);
                  }}
                  className="px-lg py-md flex flex-col gap-0.5 no-underline hover:bg-light-surface-container-low/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-xs">
                    <span className="font-title text-title-sm text-light-on-surface">
                      {n.title}
                    </span>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-light-primary shrink-0" />}
                  </div>
                  <p className="font-body text-body-xs text-light-on-surface-variant m-0 line-clamp-2">
                    {n.description}
                  </p>
                  <span className="font-label text-label-xs text-light-on-surface-variant/80 mt-0.5">
                    {n.timestamp}
                  </span>
                </Link>
              ))}
              {notifications.length === 0 && (
                <div className="p-lg text-center text-light-on-surface-variant font-body text-body-sm">
                  You're all caught up.
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
    </AppLayout>
  );
};

export default Home;
