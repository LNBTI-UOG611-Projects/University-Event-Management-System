import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { StatusChip } from '../components/StatusChip';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { EventItem, RegistrationItem, ClubItem } from '../types';
import { getEventCoverImage } from '../utils/eventImages';

export const EventExplorer: React.FC = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedClub, setSelectedClub] = useState<string>('all');
  const [feeFilter, setFeeFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [evs, regs, clubList] = await Promise.all([
          dataService.getEvents(),
          dataService.getRegistrations({ userId: user?.id, userEmail: user?.email }),
          dataService.getClubs(),
        ]);
        setEvents(evs);
        setClubs(clubList);
        // Strictly ignore cancelled/rejected records when showing "Registered"
        setRegistrations(regs.filter((r) => r.status !== 'cancelled' && r.status !== 'rejected'));
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [user?.id, user?.email]);

  const categories = ['All', 'Technical', 'Sports', 'Cultural', 'Academic', 'Community Service'];

  const filteredEvents = events.filter((ev) => {
    const q = debouncedSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      ev.title.toLowerCase().includes(q) ||
      ev.club_name.toLowerCase().includes(q) ||
      ev.venue.toLowerCase().includes(q);
    const matchCategory = selectedCategory === 'All' || ev.category === selectedCategory;
    const matchClub = selectedClub === 'all' || ev.club_name.toLowerCase() === selectedClub.toLowerCase();
    const matchFee =
      feeFilter === 'all' || (feeFilter === 'free' && ev.fee === 0) || (feeFilter === 'paid' && ev.fee > 0);
    const matchMonth = monthFilter === 'all' || ev.start_date.toLowerCase().includes(monthFilter.toLowerCase());
    return matchSearch && matchCategory && matchClub && matchFee && matchMonth;
  });

  return (
    <AppLayout>
      <main className="p-lg md:p-xl max-w-[1400px] w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold">
              Explore Campus Events
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Browse authority-approved student club events, workshops, tournaments, and community initiatives.
            </p>
          </div>
          <Link
            to="/calendar"
            className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold no-underline hover:bg-light-surface-container-low w-fit"
          >
            <span className="material-symbols-outlined text-[18px]">calendar_month</span>
            <span>Calendar View</span>
          </Link>
        </header>

        {/* Search & Filter Controls */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-md flex flex-col gap-md shadow-sm">
          <div className="flex flex-col md:flex-row gap-md">
            <div className="relative flex-1">
              <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                search
              </span>
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by event name, club, or venue..."
                className="w-full pl-10 pr-md py-sm rounded border border-light-outline bg-light-surface-container-lowest text-light-on-surface font-body text-body-md"
              />
            </div>

            <select
              value={feeFilter}
              onChange={(e) => setFeeFilter(e.target.value as 'all' | 'free' | 'paid')}
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
            >
              <option value="all">All Prices</option>
              <option value="free">Free Entry</option>
              <option value="paid">Paid Events</option>
            </select>

            <select
              value={selectedClub}
              onChange={(e) => setSelectedClub(e.target.value)}
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
            >
              <option value="all">All Clubs</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
            >
              <option value="all">All Dates</option>
              <option value="Nov">November 2026</option>
              <option value="Dec">December 2026</option>
              <option value="Jan">January 2027</option>
            </select>
          </div>

          <div className="flex items-center gap-xs flex-wrap">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-md py-xs rounded-full font-label text-label-md border cursor-pointer transition-colors ${
                  selectedCategory === cat
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {/* Events Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
            {[1, 2, 3, 4, 5, 6].map((sk) => (
              <div key={sk} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden animate-pulse flex flex-col h-80">
                <div className="h-44 bg-light-surface-container-low" />
                <div className="p-lg flex flex-col gap-sm flex-1 justify-between">
                  <div className="flex flex-col gap-xs">
                    <div className="h-4 w-28 bg-light-surface-container-low rounded" />
                    <div className="h-6 w-3/4 bg-light-surface-container-low rounded" />
                    <div className="h-4 w-full bg-light-surface-container-low rounded" />
                  </div>
                  <div className="h-10 bg-light-surface-container-low rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-xl text-center bg-light-surface-container-lowest rounded-md border border-light-outline-variant text-light-on-surface-variant flex flex-col items-center gap-sm">
            <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant">search_off</span>
            <p className="font-title text-title-md font-semibold text-light-on-surface m-0">No matching events found</p>
            <p className="font-body text-body-md m-0">Try adjusting your keyword, club selection, or category filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('All');
                setSelectedClub('all');
                setFeeFilter('all');
                setMonthFilter('all');
              }}
              className="mt-sm px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
            {filteredEvents.map((ev) => {
              const userReg = registrations.find((r) => r.event_id === ev.id);
              const seatsLeft = Math.max(0, ev.capacity - ev.registered);
              const fillPct = ev.capacity > 0 ? Math.min(100, Math.round((ev.registered / ev.capacity) * 100)) : 0;
              const isFull = seatsLeft === 0;
              const isClosingSoon = !isFull && fillPct >= 80;

              return (
                <article
                  key={ev.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden shadow-sm flex flex-col hover:border-light-primary/60 transition-colors"
                >
                  <div className="h-44 relative bg-slate-900 overflow-hidden">
                    <img
                      src={getEventCoverImage(ev)}
                      alt={ev.title}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = 'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=1200&q=80';
                      }}
                    />
                    <div className="absolute top-3 left-3 flex gap-xs flex-wrap">
                      <span className="px-sm py-0.5 rounded bg-black/60 text-white font-label text-label-sm backdrop-blur-sm">
                        {ev.category}
                      </span>
                      {isFull && (
                        <span className="px-sm py-0.5 rounded bg-red-600 text-white font-label text-label-sm font-bold backdrop-blur-sm">
                          CAPACITY FULL
                        </span>
                      )}
                      {isClosingSoon && (
                        <span className="px-sm py-0.5 rounded bg-amber-500 text-slate-950 font-label text-label-sm font-bold backdrop-blur-sm">
                          SELLING FAST
                        </span>
                      )}
                      {ev.status !== 'published' && (
                        <StatusChip label={ev.status.toUpperCase()} status={ev.status === 'cancelled' ? 'cancelled' : 'warning'} />
                      )}
                    </div>
                    {userReg && (
                      <div className="absolute top-3 right-3">
                        <StatusChip
                          label={userReg.status === 'checked_in' ? 'Checked In' : userReg.status.replace('_', ' ')}
                          status={userReg.status === 'checked_in' ? 'confirmed' : userReg.status}
                        />
                      </div>
                    )}
                  </div>

                  <div className="p-lg flex flex-col gap-md flex-1 justify-between">
                    <div className="flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-light-primary font-semibold">
                        {ev.club_name}
                      </span>
                      <h2 className="font-title text-title-lg text-light-on-surface font-bold m-0">
                        {ev.title}
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant m-0 line-clamp-2">
                        {ev.description}
                      </p>

                      <div className="flex flex-col gap-xs pt-xs text-label-sm text-light-on-surface-variant">
                        <div className="flex items-center gap-xs">
                          <span className="material-symbols-outlined text-[16px]">event</span>
                          <span>{ev.start_date} · {ev.time}</span>
                        </div>
                        <div className="flex items-center gap-xs">
                          <span className="material-symbols-outlined text-[16px]">location_on</span>
                          <span>{ev.venue}</span>
                        </div>
                      </div>

                      {/* Visual Capacity Bar */}
                      <div className="flex flex-col gap-1 pt-2">
                        <div className="flex justify-between items-center text-label-xs font-label">
                          <span className="text-light-on-surface-variant font-medium">Capacity Occupancy</span>
                          <span className={`font-semibold tabular-nums ${isFull ? 'text-light-error' : isClosingSoon ? 'text-warning' : 'text-light-primary'}`}>
                            {ev.registered} / {ev.capacity} ({fillPct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-light-surface-container rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isFull ? 'bg-light-error' : isClosingSoon ? 'bg-warning' : 'bg-light-primary'
                            }`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-md border-t border-light-outline-variant">
                      <div className="flex flex-col">
                        <span className="font-mono text-title-md font-bold text-light-on-surface">
                          {ev.fee > 0 ? `LKR ${ev.fee.toLocaleString()}` : 'Free'}
                        </span>
                        <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                          {seatsLeft > 0 ? `${seatsLeft} seats left` : 'Waitlist Available'}
                        </span>
                      </div>

                      <Link
                        to={`/events/${ev.id}`}
                        className={`px-md py-sm rounded font-label text-label-md font-semibold no-underline transition-colors ${
                          userReg
                            ? 'bg-light-surface-container text-light-primary border border-light-outline-variant hover:bg-light-surface-container-high'
                            : isFull
                            ? 'bg-light-surface-container-high text-light-on-surface hover:bg-light-surface-container'
                            : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                        }`}
                      >
                        {userReg ? 'View Registration' : isFull ? 'Join Waitlist' : 'View & Register'}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </AppLayout>
  );
};

export default EventExplorer;
