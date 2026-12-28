import React, { useEffect, useState } from 'react';
import { OrganizerLayout } from '../../components/OrganizerLayout';
import { StatusChip } from '../../components/StatusChip';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import { ClubLogoPicker } from '../../components/ClubLogoPicker';
import { BadgeEmblem } from '../../components/BadgeEmblem';
import { BadgeEditorModal } from '../../components/BadgeEditorModal';
import { ConfirmModal } from '../../components/ConfirmModal';
import { useAuth } from '../../context/AuthContext';
import { BadgeItem, ClubMemberItem, ClubItem, ClubPostItem } from '../../types';
import { dataService } from '../../services/dataService';

export const ClubMembers: React.FC = () => {
  const { user } = useAuth();
  const [members, setMembers] = useState<ClubMemberItem[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [posts, setPosts] = useState<ClubPostItem[]>([]);
  const [clubBadges, setClubBadges] = useState<BadgeItem[]>([]);
  const [selectedClubId, setSelectedClubId] = useState(user?.club_id || 'club-sports');
  const [clubDescription, setClubDescription] = useState('');
  const [clubLogoUrl, setClubLogoUrl] = useState('');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postAudience, setPostAudience] = useState<'All Students' | 'Members Only'>('All Students');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'warning' | 'error'; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [loading, setLoading] = useState(true);

  const [badgeEditorOpen, setBadgeEditorOpen] = useState(false);
  const [editingBadge, setEditingBadge] = useState<BadgeItem | null>(null);
  const [badgeToRevoke, setBadgeToRevoke] = useState<BadgeItem | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [mList, cList, pList, bList] = await Promise.all([
        dataService.getClubMembers(),
        dataService.getClubs(),
        dataService.getClubPosts(false),
        dataService.getBadges(),
      ]);
      // C1 — lock the workspace to the officer's own club (no cross-club picker).
      const ownId = user?.club_id || selectedClubId;
      const own = cList.find((c) => c.id === ownId) || cList[0];
      const lockedId = own?.id || ownId;
      const lockedName = (own?.name || user?.club_name || '').trim().toLowerCase();

      setClubs(own ? [own] : cList);
      setMembers(mList.filter((m) => (m.club_id || '').toLowerCase() === (lockedId || '').toLowerCase()));
      setPosts(pList.filter((p) => (p.club_id || '').toLowerCase() === (lockedId || '').toLowerCase()));
      setClubBadges(
        bList.filter((b) => {
          const bClub = (b.club || '').trim().toLowerCase();
          return Boolean(lockedName && (bClub === lockedName || bClub.includes(lockedName) || lockedName.includes(bClub)));
        })
      );
      if (own) {
        setSelectedClubId(own.id);
        setClubDescription(own.description);
        setClubLogoUrl(own.logo_url || '');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return dataService.subscribe(() => {
      loadData();
    }, ['clubs']);
  }, [user?.club_id]);

  const ownClub = clubs[0];
  const ownClubName = ownClub?.name || user?.club_name || 'Your Club';

  const handleApproveMember = async (id: string) => {
    await dataService.approveClubMember(id);
    setFeedback({ tone: 'success', text: 'Member application approved and synced.' });
    await loadData();
  };

  const handleDeclineMember = async (id: string) => {
    await dataService.declineClubMember(id);
    setFeedback({ tone: 'success', text: 'Member application declined.' });
    await loadData();
  };

  const handleSaveClubProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await dataService.updateClubProfile(selectedClubId, {
        description: clubDescription,
        logo_url: clubLogoUrl || null,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error || 'Could not save club profile.' });
      } else if (res.warning) {
        setFeedback({ tone: 'warning', text: res.warning });
      } else {
        setFeedback({ tone: 'success', text: 'Club profile description and logo updated.' });
      }
      await loadData();
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postContent.trim()) return;
    await dataService.createClubPost({
      club_id: selectedClubId,
      club_name: ownClubName,
      title: postTitle.trim(),
      content: postContent.trim(),
      audience: postAudience,
    });
    setPostTitle('');
    setPostContent('');
    setFeedback({ tone: 'success', text: 'Club post published to student portal.' });
    await loadData();
  };

  const confirmRevokeBadge = async (reason?: string) => {
    if (!badgeToRevoke || !reason) return;
    await dataService.revokeBadge(badgeToRevoke.id, reason);
    setFeedback({ tone: 'success', text: `Revoked badge ${badgeToRevoke.code}.` });
    setBadgeToRevoke(null);
    await loadData();
  };

  const handleRestoreBadge = async (badge: BadgeItem) => {
    const res = await dataService.updateBadge(badge.id, {
      code: badge.code,
      name: badge.name,
      status: 'Issued',
    });
    if (res.ok) {
      setFeedback({ tone: 'success', text: `Restored badge ${badge.code} to Issued.` });
      await loadData();
    }
  };

  return (
    <OrganizerLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
              Club Membership, Branding &amp; Badges
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant m-0">
              Approve membership applications, customize your club logo and profile, manage club badges, and post updates.
            </p>
          </div>

          <span className="px-md py-sm rounded border border-light-outline bg-light-surface-container-low font-label text-label-md font-semibold w-fit">
            {ownClubName}
          </span>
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Left Column (7 cols): Member Directory + Club Badges */}
          <div className="lg:col-span-7 flex flex-col gap-lg">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
              <div className="px-lg py-md border-b border-light-outline-variant">
                <h2 className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                  Member Roster &amp; Pending Applications ({members.length})
                </h2>
              </div>

              {loading ? (
                <div className="p-md">
                  <TableSkeleton rows={5} columns={4} />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant bg-light-surface-container-low/30 text-light-on-surface-variant font-label text-label-sm">
                        <th className="px-md py-sm">Student</th>
                        <th className="px-md py-sm">Faculty &amp; Role</th>
                        <th className="px-md py-sm">Status</th>
                        <th className="px-md py-sm text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {members.map((m) => (
                        <tr key={m.id}>
                          <td className="px-md py-sm">
                            <div className="font-title text-title-md text-light-on-surface font-medium">{m.name}</div>
                            <div className="font-mono text-mono-sm text-light-on-surface-variant">{m.student_id}</div>
                          </td>
                          <td className="px-md py-sm font-body text-body-sm text-light-on-surface-variant">
                            {m.faculty} · {m.role}
                          </td>
                          <td className="px-md py-sm">
                            <StatusChip label={m.status} status={m.status} />
                          </td>
                          <td className="px-md py-sm text-right whitespace-nowrap">
                            {m.status === 'Pending' && (
                              <div className="inline-flex gap-xs">
                                <button
                                  type="button"
                                  onClick={() => handleApproveMember(m.id)}
                                  className="px-sm py-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm border-0 cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeclineMember(m.id)}
                                  className="px-sm py-xs rounded bg-light-error-container text-light-on-error-container font-label text-label-sm border-0 cursor-pointer"
                                >
                                  Decline
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Club-Scoped Badges Manager */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
              <div className="px-lg py-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-sm">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                    Club Badges &amp; Medallions ({clubBadges.length})
                  </h2>
                  <p className="font-body text-body-xs text-light-on-surface-variant m-0">
                    Issue or customize badges awarded under {ownClubName}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingBadge(null);
                    setBadgeEditorOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-md py-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm font-semibold border-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
                  <span>Issue Club Badge</span>
                </button>
              </div>

              <div className="divide-y divide-light-outline-variant">
                {clubBadges.length === 0 ? (
                  <div className="p-lg text-center font-body text-body-sm text-light-on-surface-variant">
                    No badges issued under {ownClubName} yet.
                  </div>
                ) : (
                  clubBadges.map((b) => (
                    <div key={b.id} className="p-md flex flex-col sm:flex-row sm:items-center justify-between gap-sm">
                      <div className="flex items-center gap-sm">
                        <BadgeEmblem badge={b} size="md" />
                        <div>
                          <span className="font-mono text-mono-xs text-light-primary">
                            {b.code} · {b.type}
                          </span>
                          <div className="font-title text-title-sm text-light-on-surface font-bold">{b.name}</div>
                          <div className="font-body text-body-xs text-light-on-surface-variant line-clamp-1">
                            {b.description}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-xs shrink-0">
                        <StatusChip label={b.status} status={b.status} />
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBadge(b);
                            setBadgeEditorOpen(true);
                          }}
                          className="px-sm py-1 rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-xs font-semibold cursor-pointer hover:bg-light-surface-container-low"
                        >
                          Edit
                        </button>
                        {b.status === 'Issued' && (
                          <button
                            type="button"
                            onClick={() => setBadgeToRevoke(b)}
                            className="px-sm py-1 rounded bg-warning-container text-on-warning-container font-label text-label-xs font-semibold border-0 cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                        {b.status === 'Revoked' && (
                          <button
                            type="button"
                            onClick={() => handleRestoreBadge(b)}
                            className="px-sm py-1 rounded bg-success-container text-on-success-container font-label text-label-xs font-semibold border-0 cursor-pointer"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Right Column (5 cols): Club Profile & Logo Editor + Publish Post */}
          <div className="lg:col-span-5 flex flex-col gap-lg">
            <form
              onSubmit={handleSaveClubProfile}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md"
            >
              <h2 className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                Club Profile &amp; Logo
              </h2>

              <ClubLogoPicker
                clubId={selectedClubId}
                clubName={ownClubName}
                category={ownClub?.category}
                logoUrl={clubLogoUrl}
                onChange={setClubLogoUrl}
              />

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-light-on-surface font-semibold">
                  Club Description
                </span>
                <textarea
                  rows={3}
                  value={clubDescription}
                  onChange={(e) => setClubDescription(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md resize-none"
                />
              </label>

              <button
                type="submit"
                disabled={savingProfile}
                className="self-end px-md py-xs rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Save Club Profile & Logo'}
              </button>
            </form>

            <form
              onSubmit={handlePublishPost}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md"
            >
              <h2 className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                Publish Announcement / Post
              </h2>
              <input
                type="text"
                required
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Announcement headline..."
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              />
              <select
                value={postAudience}
                onChange={(e) => setPostAudience(e.target.value as 'All Students' | 'Members Only')}
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              >
                <option value="All Students">Visible to All Students</option>
                <option value="Members Only">Club Members Only</option>
              </select>
              <textarea
                rows={3}
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Write post details..."
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md resize-none"
              />
              <button
                type="submit"
                className="self-end px-md py-xs rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer"
              >
                Publish Post ({posts.length} live)
              </button>
            </form>
          </div>
        </div>
      </main>

      <BadgeEditorModal
        isOpen={badgeEditorOpen}
        editingBadge={editingBadge}
        clubNames={[ownClubName]}
        lockedClubName={ownClubName}
        onClose={() => {
          setBadgeEditorOpen(false);
          setEditingBadge(null);
        }}
        onSaved={async (msg) => {
          setFeedback({ tone: 'success', text: msg });
          await loadData();
        }}
      />

      <ConfirmModal
        isOpen={Boolean(badgeToRevoke)}
        title="Revoke Club Credential"
        message={
          badgeToRevoke
            ? `Revoke badge ${badgeToRevoke.code} (${badgeToRevoke.name})? This action is recorded in the audit log.`
            : ''
        }
        confirmLabel="Revoke Badge"
        isDanger
        inputLabel="Audit Reason"
        inputPlaceholder="Enter reason for revoking this badge..."
        inputDefaultValue="Attendance requirement not satisfied"
        inputRequired
        onConfirm={confirmRevokeBadge}
        onCancel={() => setBadgeToRevoke(null)}
      />
    </OrganizerLayout>
  );
};

export default ClubMembers;
