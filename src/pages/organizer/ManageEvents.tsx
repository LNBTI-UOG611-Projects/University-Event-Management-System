import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { OrganizerLayout } from '../../components/OrganizerLayout';
import { StatusChip } from '../../components/StatusChip';
import { CardGridSkeleton } from '../../components/LoadingSkeleton';
import { useAuth } from '../../context/AuthContext';
import { EventItem } from '../../types';
import { dataService } from '../../services/dataService';
import { getEventCoverImage } from '../../utils/eventImages';

export const ManageEvents: React.FC = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [editCapacity, setEditCapacity] = useState('100');
  const [editFee, setEditFee] = useState('0');
  const [editVenue, setEditVenue] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [notice, setNotice] = useState('');

  const loadEvents = async () => {
    setLoading(true);
    try {
      // C1/C4 — management view shows all statuses but ONLY this club's events.
      const list = await dataService.getAllEventsForManagement();
      const cid = (user?.club_id || '').toLowerCase();
      const cname = (user?.club_name || '').toLowerCase();
      setEvents(
        list.filter((e) =>
          cid ? (e.club_id || '').toLowerCase() === cid : (e.club_name || '').toLowerCase() === cname
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [user?.club_id, user?.club_name]);

  useEffect(() => {
    if (!editingEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingEvent(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingEvent]);

  const handleToggleClose = async (ev: EventItem) => {
    if (ev.status === 'cancelled') return;
    const nextStatus = ev.status === 'published' ? 'closed' : 'published';
    await dataService.updateEvent(ev.id, { status: nextStatus });
    await loadEvents();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    setSavingEdit(true);
    setNotice('');
    try {
      // C4 — only operational fields may change post-publish. Title, date/time,
      // description and artwork stay frozen to the approved snapshot; to change
      // those, submit a new proposal revision.
      const ok = await dataService.updateEvent(editingEvent.id, {
        capacity: Number(editCapacity) || editingEvent.capacity,
        fee: Number(editFee) || 0,
        venue: editVenue.trim() || editingEvent.venue,
      });
      if (!ok) {
        setNotice('Update blocked: only capacity, fee and venue may change after publication. Content changes require a new proposal revision.');
        return;
      }
      setEditingEvent(null);
      await loadEvents();
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <OrganizerLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold">
              Manage Published Events
            </h1>
          </div>
          <div className="flex items-center gap-sm">
            <Link
              to="/organizer/attendance"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold no-underline hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-[18px]">qr_code_scanner</span>
              <span>QR Scanner Terminal</span>
            </Link>
            <Link
              to="/organizer/proposals"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold no-underline hover:bg-light-primary-container"
            >
              <span className="material-symbols-outlined text-[18px]">publish</span>
              <span>Publish Approved Proposal</span>
            </Link>
          </div>
        </header>

        {loading ? (
          <CardGridSkeleton count={6} columns={3} />
        ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
          {
            events.map((ev) => {
              const fillPct = ev.capacity > 0 ? Math.min(100, Math.round((ev.registered / ev.capacity) * 100)) : 0;
              return (
                <article
                  key={ev.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col"
                >
                  <div className="h-36 relative bg-light-surface-container-low overflow-hidden">
                    <img
                      src={getEventCoverImage(ev)}
                      alt={ev.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/lnbti-campus-bg.jpg';
                      }}
                    />
                  </div>

                  <div className="p-lg flex flex-col gap-md flex-1 justify-between">
                    <div className="flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-xs text-label-sm text-light-on-surface-variant">
                        <span className="font-mono text-mono-xs text-light-on-surface-variant">{ev.code} · {ev.start_date}</span>
                        <StatusChip
                          label={ev.status.charAt(0).toUpperCase() + ev.status.slice(1)}
                          status={ev.status}
                        />
                      </div>
                      <h2 className="font-title text-title-lg text-light-on-surface font-semibold m-0">
                        {ev.title}
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant m-0">
                        {ev.club_name} · {ev.venue}
                      </p>
                      <div className="flex items-center gap-xs flex-wrap pt-xs">
                        {ev.manual_approval && (
                          <span className="px-xs py-0.5 rounded bg-info-container text-on-info-container font-label text-label-sm">
                            Manual Approval
                          </span>
                        )}
                        <span className="px-xs py-0.5 rounded bg-light-surface-container-low text-light-on-surface font-mono text-label-sm">
                          {ev.fee > 0 ? `LKR ${ev.fee}` : 'Free'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-xs">
                      <div className="flex justify-between font-label text-label-sm">
                        <span className="text-light-on-surface-variant">Seat Occupancy</span>
                        <span className="font-semibold tabular-nums">
                          {ev.registered} / {ev.capacity} ({fillPct}%)
                        </span>
                      </div>
                      <div className="h-2 bg-light-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-light-primary transition-all" style={{ width: `${fillPct}%` }} />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-xs pt-sm border-t border-light-outline-variant">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(ev);
                          setEditCapacity(String(ev.capacity));
                          setEditFee(String(ev.fee));
                          setEditVenue(ev.venue);
                        }}
                        className="px-sm py-xs rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-sm font-medium cursor-pointer hover:bg-light-surface-container-low"
                      >
                        Edit Seats/Fee
                      </button>

                      {ev.status !== 'cancelled' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleClose(ev)}
                            className="px-sm py-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-sm font-medium cursor-pointer"
                          >
                            {ev.status === 'published' ? 'Close Regs' : 'Re-open Regs'}
                          </button>

                          <Link
                            to={`/organizer/events/${ev.id}/cancel`}
                            className="px-sm py-xs rounded bg-light-error-container text-light-on-error-container font-label text-label-sm font-semibold no-underline hover:opacity-90"
                          >
                            Cancel Event
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
        </section>
        )}

        {notice && (
          <p role="alert" className="font-body text-body-md text-light-on-error-container bg-light-error-container px-md py-sm rounded">
            {notice}
          </p>
        )}

        {editingEvent && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-md">
            <form
              onSubmit={handleSaveEdit}
              className="bg-light-surface-container-lowest rounded-lg max-w-md w-full p-lg border border-light-outline-variant shadow-xl flex flex-col gap-md"
            >
              <h2 className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                Update Edition · {editingEvent.code}
              </h2>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Seat Capacity</span>
                <input
                  type="number"
                  min={editingEvent.registered}
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Ticket Fee (LKR)</span>
                <input
                  type="number"
                  min={0}
                  value={editFee}
                  onChange={(e) => setEditFee(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Campus Venue</span>
                <input
                  type="text"
                  required
                  value={editVenue}
                  onChange={(e) => setEditVenue(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <div className="flex justify-end gap-sm pt-sm">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-md py-xs rounded border border-light-outline-variant bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-md py-xs rounded bg-light-primary text-light-on-primary font-semibold border-0 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </OrganizerLayout>
  );
};

export default ManageEvents;
