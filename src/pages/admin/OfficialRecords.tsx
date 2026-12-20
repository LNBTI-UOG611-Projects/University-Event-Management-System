import React, { useEffect, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { ClubItem, OfficialClubRecord } from '../../types';
import { dataService } from '../../services/dataService';
import { ClubLogo } from '../../components/ClubLogo';
import { ClubLogoPicker } from '../../components/ClubLogoPicker';
import { StatusChip } from '../../components/StatusChip';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import { clubNamesMatch } from '../../utils/governance';

function matchDirectoryClub(official: OfficialClubRecord, directory: ClubItem[]): ClubItem | undefined {
  const key = official.name.trim().toLowerCase();
  return directory.find(
    (c) =>
      clubNamesMatch(c.name, official.name) ||
      c.name.trim().toLowerCase() === key ||
      c.name.trim().toLowerCase().includes(key) ||
      key.includes(c.name.trim().toLowerCase())
  );
}

export const OfficialRecords: React.FC = () => {
  const [clubs, setClubs] = useState<OfficialClubRecord[]>([]);
  const [directoryClubs, setDirectoryClubs] = useState<ClubItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingClub, setEditingClub] = useState<OfficialClubRecord | null>(null);
  const [editingMatchedClubId, setEditingMatchedClubId] = useState<string | null>(null);
  const [editingOriginalLogoUrl, setEditingOriginalLogoUrl] = useState('');
  const [editingLogoUrl, setEditingLogoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [coordinator, setCoordinator] = useState('Dr. Kavinda Silva');
  const [newLogoUrl, setNewLogoUrl] = useState('');
  const [committeeStatus] = useState('Verified Quorum');
  const [statusVal] = useState<'Active' | 'Charter Pending'>('Active');

  const loadClubs = async () => {
    setLoading(true);
    try {
      const [officialList, dirList] = await Promise.all([
        dataService.getOfficialClubs(),
        dataService.getClubs(),
      ]);
      setClubs(officialList);
      setDirectoryClubs(dirList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClubs();
    return dataService.subscribe(() => {
      loadClubs();
    }, ['admin', 'clubs']);
  }, []);

  useEffect(() => {
    if (!showNewModal && !editingClub) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNewModal(false);
        setEditingClub(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNewModal, editingClub]);

  const openEditModal = (club: OfficialClubRecord) => {
    const matched = matchDirectoryClub(club, directoryClubs);
    const initialLogo = matched?.logo_url || '';
    setEditingClub({ ...club });
    setEditingMatchedClubId(matched?.id || null);
    setEditingOriginalLogoUrl(initialLogo);
    setEditingLogoUrl(initialLogo);
  };

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    setSaving(true);
    try {
      const trimmedCode = code.trim().toUpperCase();
      const trimmedName = name.trim();
      const trimmedCoord = coordinator.trim();
      await dataService.registerOfficialClub({
        code: trimmedCode,
        name: trimmedName,
        coordinator: trimmedCoord,
        committee_status: committeeStatus,
        status: statusVal,
      });

      // Also create/link the club directory entry & save its logo (if uploaded or chosen)
      const logoRes = await dataService.updateClubLogoByName(trimmedName, newLogoUrl || null, {
        coordinator: trimmedCoord,
      });

      setShowNewModal(false);
      setCode('');
      setName('');
      setNewLogoUrl('');
      if (newLogoUrl && logoRes.warning) {
        setFeedback({ tone: 'warning', text: `Registered ${trimmedCode}. ${logoRes.warning}` });
      } else {
        setFeedback({ tone: 'success', text: `Registered club charter ${trimmedCode}${newLogoUrl ? ' with custom logo' : ''}.` });
      }
      await loadClubs();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClub) return;
    setSaving(true);
    try {
      await dataService.updateOfficialClub(editingClub.id, {
        name: editingClub.name,
        coordinator: editingClub.coordinator,
        committee_status: editingClub.committee_status,
        status: editingClub.status,
      });

      const matched =
        (editingMatchedClubId ? directoryClubs.find((c) => c.id === editingMatchedClubId) : undefined) ||
        matchDirectoryClub(editingClub, directoryClubs);
      if (editingLogoUrl !== editingOriginalLogoUrl) {
        const logoRes = matched
          ? await dataService.updateClubProfile(matched.id, {
              logo_url: editingLogoUrl || null,
            })
          : await dataService.updateClubLogoByName(editingClub.name, editingLogoUrl || null, {
              coordinator: editingClub.coordinator,
            });
        if (!logoRes.ok) {
          setFeedback({ tone: 'error', text: logoRes.error || 'Record saved, but logo update failed.' });
        } else if (logoRes.warning) {
          setFeedback({ tone: 'warning', text: logoRes.warning });
        } else {
          setFeedback({ tone: 'success', text: `Updated ${editingClub.name} record and club logo.` });
        }
      } else {
        setFeedback({ tone: 'success', text: `Updated charter record for ${editingClub.name}.` });
      }

      setEditingClub(null);
      setEditingMatchedClubId(null);
      await loadClubs();
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async (id: string) => {
    await dataService.activateOfficialClub(id);
    setFeedback({ tone: 'success', text: 'Club charter activated.' });
    await loadClubs();
  };

  const editingMatchedDir = editingClub
    ? (editingMatchedClubId ? directoryClubs.find((c) => c.id === editingMatchedClubId) : undefined) ||
      matchDirectoryClub(editingClub, directoryClubs)
    : undefined;

  return (
    <AdminLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
              Chartered Clubs
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant m-0">
              Manage chartered societies, club logos, faculty coordinators, and pending charters.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Register Club Charter</span>
          </button>
        </header>

        {feedback && (
          <div
            role="status"
            className={`p-md rounded border flex items-center justify-between gap-md font-body text-body-md ${
              feedback.tone === 'error'
                ? 'bg-light-error-container/40 border-light-error text-light-on-error-container'
                : feedback.tone === 'warning'
                ? 'bg-warning-container/40 border-warning text-on-warning-container'
                : 'bg-success-container/30 border-success text-on-success-container'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="bg-transparent border-0 text-current cursor-pointer p-0 flex items-center"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low/50 text-light-on-surface-variant font-label text-label-sm">
                    <th className="px-md py-md">Code</th>
                    <th className="px-md py-md">Club name</th>
                    <th className="px-md py-md">Coordinator</th>
                    <th className="px-md py-md">Committee</th>
                    <th className="px-md py-md">Status</th>
                    <th className="px-md py-md text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {clubs.map((c) => {
                    const matched = matchDirectoryClub(c, directoryClubs);
                    return (
                      <tr key={c.id} className="hover:bg-light-surface-container-low/30">
                        <td className="px-md py-md font-mono text-mono-md text-light-primary font-semibold whitespace-nowrap">
                          {c.code}
                        </td>
                        <td className="px-md py-md font-title text-title-md text-light-on-surface font-medium">
                          <div className="flex items-center gap-sm">
                            <ClubLogo
                              id={matched?.id || c.id}
                              name={c.name}
                              category={matched?.category}
                              logoUrl={matched?.logo_url}
                              size="sm"
                              highlighted={false}
                            />
                            <span>{c.name}</span>
                          </div>
                        </td>
                        <td className="px-md py-md font-body text-body-md text-light-on-surface-variant">
                          {c.coordinator}
                        </td>
                        <td className="px-md py-md font-label text-label-md text-light-on-surface-variant">
                          {c.committee_status}
                        </td>
                        <td className="px-md py-md">
                          <StatusChip label={c.status} status={c.status} />
                        </td>
                        <td className="px-md py-md text-right whitespace-nowrap">
                          <div className="inline-flex gap-xs">
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="px-sm py-xs rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-sm font-semibold cursor-pointer hover:bg-light-surface-container-low"
                            >
                              Edit
                            </button>
                            {c.status === 'Charter Pending' && (
                              <button
                                type="button"
                                onClick={() => handleActivate(c.id)}
                                className="px-sm py-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm font-semibold border-0 cursor-pointer"
                              >
                                Activate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {showNewModal && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-md overflow-y-auto"
            onClick={() => setShowNewModal(false)}
          >
            <form
              onSubmit={handleCreateClub}
              onClick={(e) => e.stopPropagation()}
              className="bg-light-surface-container-lowest rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-lg border border-light-outline-variant shadow-xl flex flex-col gap-md my-auto"
            >
              <div className="flex items-center justify-between gap-sm">
                <h2 className="font-headline text-headline-sm font-semibold m-0">Register Official Club Charter</h2>
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  aria-label="Close modal"
                  className="bg-transparent border-0 text-light-on-surface-variant cursor-pointer p-1"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              <ClubLogoPicker
                clubName={name || 'New Club'}
                logoUrl={newLogoUrl}
                onChange={setNewLogoUrl}
              />

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Club Code</span>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Club Code (e.g., SOC-009)"
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Society Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Society Name"
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Assigned Coordinator</span>
                <input
                  type="text"
                  required
                  value={coordinator}
                  onChange={(e) => setCoordinator(e.target.value)}
                  placeholder="Assigned Faculty Coordinator"
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <div className="flex justify-end gap-sm pt-sm border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-md py-xs rounded border border-light-outline-variant bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-md py-xs rounded bg-light-primary text-light-on-primary font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Charter'}
                </button>
              </div>
            </form>
          </div>
        )}

        {editingClub && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-md overflow-y-auto"
            onClick={() => setEditingClub(null)}
          >
            <form
              onSubmit={handleSaveEdit}
              onClick={(e) => e.stopPropagation()}
              className="bg-light-surface-container-lowest rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-lg border border-light-outline-variant shadow-xl flex flex-col gap-md my-auto"
            >
              <div className="flex items-center justify-between gap-sm">
                <h2 className="font-headline text-headline-sm font-semibold m-0">
                  Edit Club &amp; Logo · {editingClub.code}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingClub(null)}
                  aria-label="Close modal"
                  className="bg-transparent border-0 text-light-on-surface-variant cursor-pointer p-1"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              <ClubLogoPicker
                clubId={editingMatchedDir?.id || editingClub.id}
                clubName={editingClub.name}
                category={editingMatchedDir?.category}
                logoUrl={editingLogoUrl}
                onChange={setEditingLogoUrl}
              />

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Society Name</span>
                <input
                  type="text"
                  required
                  value={editingClub.name}
                  onChange={(e) => setEditingClub({ ...editingClub, name: e.target.value })}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Assigned Coordinator</span>
                <input
                  type="text"
                  required
                  value={editingClub.coordinator}
                  onChange={(e) => setEditingClub({ ...editingClub, coordinator: e.target.value })}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Charter Status</span>
                <select
                  value={editingClub.status}
                  onChange={(e) =>
                    setEditingClub({ ...editingClub, status: e.target.value as 'Active' | 'Charter Pending' })
                  }
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                >
                  <option value="Active">Active</option>
                  <option value="Charter Pending">Charter Pending</option>
                </select>
              </label>
              <div className="flex justify-end gap-sm pt-sm border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setEditingClub(null)}
                  className="px-md py-xs rounded border border-light-outline-variant bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-md py-xs rounded bg-light-primary text-light-on-primary font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Update Record'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </AdminLayout>
  );
};

export default OfficialRecords;
