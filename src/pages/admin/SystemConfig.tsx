import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusChip } from '../../components/StatusChip';
import { ConfirmModal } from '../../components/ConfirmModal';
import { BadgeEmblem } from '../../components/BadgeEmblem';
import { BadgeEditorModal } from '../../components/BadgeEditorModal';
import { ListSkeleton } from '../../components/LoadingSkeleton';
import {
  AuditLog,
  BadgeItem,
  ClubItem,
  ClubPostItem,
  SupportRequestItem,
  SystemConfigSettings,
} from '../../types';
import { DEFAULT_SYSTEM_CONFIG } from '../../services/core';
import { dataService } from '../../services/dataService';

type ConfigTab = 'config' | 'moderation' | 'badges' | 'support';

const VALID_TABS: ConfigTab[] = ['config', 'moderation', 'badges', 'support'];

interface PolicyPreset {
  id: string;
  label: string;
  summary: string;
  values: Omit<SystemConfigSettings, 'qr_signing_secret' | 'updated_at'>;
}

const POLICY_PRESETS: PolicyPreset[] = [
  {
    id: 'standard',
    label: 'LNBTI Standard',
    summary: '10m hold · 30s QR · 48h refund · Internal only',
    values: {
      payment_hold_minutes: 10,
      qr_ttl_seconds: 30,
      refund_window_hours: 48,
      reward_tokens_per_event: 25,
      allow_external_registrations: false,
    },
  },
  {
    id: 'strict',
    label: 'High-Demand / Strict Gate',
    summary: '5m hold · 15s QR · 72h refund · Internal only',
    values: {
      payment_hold_minutes: 5,
      qr_ttl_seconds: 15,
      refund_window_hours: 72,
      reward_tokens_per_event: 25,
      allow_external_registrations: false,
    },
  },
  {
    id: 'open-expo',
    label: 'Open Campus Expo',
    summary: '15m hold · 60s QR · 24h refund · Guests allowed',
    values: {
      payment_hold_minutes: 15,
      qr_ttl_seconds: 60,
      refund_window_hours: 24,
      reward_tokens_per_event: 15,
      allow_external_registrations: true,
    },
  },
];

function getQrPosture(ttl: number): { label: string; tone: string } {
  if (ttl <= 30) return { label: 'Strict anti-replay', tone: 'text-on-success-container bg-success-container' };
  if (ttl <= 60) return { label: 'Balanced gate flow', tone: 'text-on-info-container bg-info-container' };
  return { label: 'Extended window', tone: 'text-on-warning-container bg-warning-container' };
}

function formatUpdatedAt(iso?: string): string {
  if (!iso) return 'Synced with database';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SystemConfig: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = VALID_TABS.includes(searchParams.get('tab') as ConfigTab)
    ? (searchParams.get('tab') as ConfigTab)
    : 'config';

  const [activeTab, setActiveTab] = useState<ConfigTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [savedConfig, setSavedConfig] = useState<SystemConfigSettings>({ ...DEFAULT_SYSTEM_CONFIG });
  const [draftConfig, setDraftConfig] = useState<SystemConfigSettings>({ ...DEFAULT_SYSTEM_CONFIG });

  const [posts, setPosts] = useState<ClubPostItem[]>([]);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [tickets, setTickets] = useState<SupportRequestItem[]>([]);
  const [configAudits, setConfigAudits] = useState<AuditLog[]>([]);

  // Secondary tab filters
  const [modFilter, setModFilter] = useState<'All' | ClubPostItem['status']>('All');
  const [badgeSearch, setBadgeSearch] = useState('');
  const [badgeStatusFilter, setBadgeStatusFilter] = useState<'All' | BadgeItem['status']>('All');
  const [ticketFilter, setTicketFilter] = useState<'All' | SupportRequestItem['status']>('All');

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [postToHide, setPostToHide] = useState<ClubPostItem | null>(null);
  const [badgeEditorOpen, setBadgeEditorOpen] = useState(false);
  const [editingBadge, setEditingBadge] = useState<BadgeItem | null>(null);
  const [badgeToRevoke, setBadgeToRevoke] = useState<BadgeItem | null>(null);
  const [badgeToDelete, setBadgeToDelete] = useState<BadgeItem | null>(null);
  const [ticketToResolve, setTicketToResolve] = useState<SupportRequestItem | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as ConfigTab | null;
    if (paramTab && VALID_TABS.includes(paramTab) && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [searchParams, activeTab]);

  const handleSelectTab = (tab: ConfigTab) => {
    setActiveTab(tab);
    if (tab === 'config') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
  };

  const loadAll = async (preserveDraft = false) => {
    try {
      const [c, p, b, t, a, cl] = await Promise.all([
        dataService.getSystemConfig(),
        dataService.getClubPosts(true),
        dataService.getBadges(),
        dataService.getSupportRequests(),
        dataService.getAuditLogs(),
        dataService.getClubs(),
      ]);
      setSavedConfig(c);
      if (!preserveDraft) {
        setDraftConfig(c);
      }
      setPosts(p);
      setBadges(b);
      setTickets(t);
      setClubs(cl);
      setConfigAudits(a.filter((log) => log.target === 'SYS-CONFIG').slice(0, 5));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(false);
    return dataService.subscribe(() => {
      loadAll(true);
    }, ['admin', 'clubs']);
  }, []);

  const validationErrors = useMemo(() => {
    const errs: string[] = [];
    if (
      !Number.isFinite(draftConfig.payment_hold_minutes) ||
      draftConfig.payment_hold_minutes < 1 ||
      draftConfig.payment_hold_minutes > 120
    ) {
      errs.push('Payment seat hold must be between 1 and 120 minutes.');
    }
    if (
      !Number.isFinite(draftConfig.qr_ttl_seconds) ||
      draftConfig.qr_ttl_seconds < 10 ||
      draftConfig.qr_ttl_seconds > 300
    ) {
      errs.push('Dynamic QR Pass TTL must be between 10 and 300 seconds.');
    }
    if (
      !Number.isFinite(draftConfig.refund_window_hours) ||
      draftConfig.refund_window_hours < 0 ||
      draftConfig.refund_window_hours > 168
    ) {
      errs.push('Standard refund cutoff window must be between 0 and 168 hours.');
    }
    if (
      !Number.isFinite(draftConfig.reward_tokens_per_event) ||
      draftConfig.reward_tokens_per_event < 0 ||
      draftConfig.reward_tokens_per_event > 500
    ) {
      errs.push('Reward tokens per event must be between 0 and 500.');
    }
    return errs;
  }, [draftConfig]);

  const pendingDiffs = useMemo(() => {
    const diffs: string[] = [];
    if (draftConfig.payment_hold_minutes !== savedConfig.payment_hold_minutes) {
      diffs.push(`Payment hold: ${savedConfig.payment_hold_minutes}m → ${draftConfig.payment_hold_minutes}m`);
    }
    if (draftConfig.qr_ttl_seconds !== savedConfig.qr_ttl_seconds) {
      diffs.push(`QR TTL: ${savedConfig.qr_ttl_seconds}s → ${draftConfig.qr_ttl_seconds}s`);
    }
    if (draftConfig.refund_window_hours !== savedConfig.refund_window_hours) {
      diffs.push(`Refund cutoff: ${savedConfig.refund_window_hours}h → ${draftConfig.refund_window_hours}h`);
    }
    if (draftConfig.reward_tokens_per_event !== savedConfig.reward_tokens_per_event) {
      diffs.push(`Reward tokens: ${savedConfig.reward_tokens_per_event} → ${draftConfig.reward_tokens_per_event}`);
    }
    if (draftConfig.allow_external_registrations !== savedConfig.allow_external_registrations) {
      diffs.push(
        `External guests: ${savedConfig.allow_external_registrations ? 'Allowed' : 'Internal only'} → ${
          draftConfig.allow_external_registrations ? 'Allowed' : 'Internal only'
        }`
      );
    }
    return diffs;
  }, [draftConfig, savedConfig]);

  const hasUnsavedChanges = pendingDiffs.length > 0;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validationErrors.length > 0) return;

    setSaving(true);
    try {
      const updated = await dataService.updateSystemConfig({
        payment_hold_minutes: Math.round(draftConfig.payment_hold_minutes),
        qr_ttl_seconds: Math.round(draftConfig.qr_ttl_seconds),
        refund_window_hours: Math.round(draftConfig.refund_window_hours),
        reward_tokens_per_event: Math.round(draftConfig.reward_tokens_per_event),
        allow_external_registrations: draftConfig.allow_external_registrations,
      });
      setSavedConfig(updated);
      setDraftConfig(updated);
      setFeedback({
        tone: 'success',
        text: 'Global system policy parameters saved and recorded in the institutional audit log.',
      });
      await loadAll(false);
    } finally {
      setSaving(false);
    }
  };

  const confirmResetDefaults = async () => {
    setResetConfirmOpen(false);
    setSaving(true);
    try {
      const updated = await dataService.updateSystemConfig({ ...DEFAULT_SYSTEM_CONFIG });
      setSavedConfig(updated);
      setDraftConfig(updated);
      setFeedback({
        tone: 'success',
        text: 'Restored LNBTI default system parameters across the platform.',
      });
      await loadAll(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRestorePost = async (post: ClubPostItem) => {
    await dataService.moderateClubPost(post.id, 'Published', undefined);
    setFeedback({ tone: 'success', text: `Restored "${post.title}" to Published.` });
    await loadAll(true);
  };

  const confirmHidePost = async (reason?: string) => {
    if (!postToHide || !reason) return;
    await dataService.moderateClubPost(postToHide.id, 'Hidden by Moderator', reason);
    setFeedback({ tone: 'success', text: `Hidden post "${postToHide.title}" for policy review.` });
    setPostToHide(null);
    await loadAll(true);
  };

  const confirmRevokeBadge = async (reason?: string) => {
    if (!badgeToRevoke || !reason) return;
    await dataService.revokeBadge(badgeToRevoke.id, reason);
    setFeedback({ tone: 'success', text: `Credential ${badgeToRevoke.code} revoked.` });
    setBadgeToRevoke(null);
    await loadAll(true);
  };

  const handleRestoreBadge = async (badge: BadgeItem) => {
    const res = await dataService.updateBadge(badge.id, {
      code: badge.code,
      name: badge.name,
      status: 'Issued',
    });
    if (res.ok) {
      setFeedback({ tone: 'success', text: `Restored badge ${badge.code} to Issued.` });
      await loadAll(true);
    }
  };

  const confirmDeleteBadge = async () => {
    if (!badgeToDelete) return;
    const ok = await dataService.deleteBadge(badgeToDelete.id);
    if (ok) {
      setFeedback({ tone: 'success', text: `Removed badge ${badgeToDelete.code} (${badgeToDelete.name}).` });
      await loadAll(true);
    }
    setBadgeToDelete(null);
  };

  const confirmResolveTicket = async (reply?: string) => {
    if (!ticketToResolve || !reply) return;
    await dataService.resolveSupportRequest(ticketToResolve.id, reply);
    setFeedback({ tone: 'success', text: `Support request ${ticketToResolve.id} marked Resolved.` });
    setTicketToResolve(null);
    await loadAll(true);
  };

  const filteredPosts = useMemo(
    () => (modFilter === 'All' ? posts : posts.filter((p) => p.status === modFilter)),
    [posts, modFilter]
  );

  const filteredBadges = useMemo(() => {
    const q = badgeSearch.trim().toLowerCase();
    return badges.filter((b) => {
      const matchSearch =
        !q ||
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.club.toLowerCase().includes(q);
      const matchStatus = badgeStatusFilter === 'All' || b.status === badgeStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [badges, badgeSearch, badgeStatusFilter]);

  const filteredTickets = useMemo(
    () => (ticketFilter === 'All' ? tickets : tickets.filter((t) => t.status === ticketFilter)),
    [tickets, ticketFilter]
  );

  const openTicketCount = tickets.filter((t) => t.status === 'Open').length;
  const qrPosture = getQrPosture(draftConfig.qr_ttl_seconds);

  return (
    <AdminLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Editorial Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
              System Config &amp; Platform Policies
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant m-0">
              Configure global registration holds, QR gate TTL, refund windows, content moderation, badges, and support queues.
            </p>
          </div>
          <Link
            to="/admin/roster"
            className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold no-underline hover:bg-light-surface-container-low transition-colors w-fit"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">school</span>
            <span>Manage Student Roster →</span>
          </Link>
        </header>

        {feedback && (
          <div
            role="status"
            className={`p-md rounded border flex items-center justify-between gap-md font-body text-body-md ${
              feedback.tone === 'error'
                ? 'bg-light-error-container/40 border-light-error text-light-on-error-container'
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

        {/* Policy Section Tabs */}
        <div className="flex flex-wrap gap-xs border-b border-light-outline-variant pb-sm">
          {[
            { key: 'config' as const, label: 'Platform Parameters & Timeouts' },
            { key: 'moderation' as const, label: `Content Moderation (${posts.length})` },
            { key: 'badges' as const, label: `Badge Control (${badges.length})` },
            {
              key: 'support' as const,
              label: openTicketCount > 0 ? `Privacy & Support (${openTicketCount} open)` : `Privacy & Support (${tickets.length})`,
            },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => handleSelectTab(t.key)}
              className={`px-md py-xs rounded font-label text-label-md font-semibold border cursor-pointer transition-colors ${
                activeTab === t.key
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:border-light-outline'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: System Config & Timeouts */}
        {activeTab === 'config' && (
          loading ? (
            <ListSkeleton rows={4} />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
              {/* Primary Policy Editor */}
              <form
                onSubmit={handleSaveConfig}
                className="lg:col-span-8 flex flex-col gap-lg"
              >
                {/* Quick Policy Presets */}
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-sm">
                  <div className="flex flex-wrap items-center justify-between gap-xs">
                    <div>
                      <h2 className="font-title text-title-md text-light-on-surface font-semibold m-0">
                        Quick Policy Profiles
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant m-0">
                        Load a recommended preset into the draft form below, then review and save.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm pt-xs">
                    {POLICY_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setDraftConfig((prev) => ({ ...prev, ...preset.values }))}
                        className="p-md rounded-md border border-light-outline-variant bg-light-surface-container-low/50 hover:border-light-primary text-left cursor-pointer transition-colors flex flex-col gap-1"
                      >
                        <span className="font-title text-title-sm text-light-on-surface font-semibold">
                          {preset.label}
                        </span>
                        <span className="font-label text-label-xs text-light-on-surface-variant">
                          {preset.summary}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Group 1: Registration & Payments */}
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
                  <div className="pb-sm border-b border-light-outline-variant">
                    <h2 className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                      Registration &amp; Payment Policy
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-0.5">
                      Enforced live during student event registration, payment holds, and refund eligibility checks.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-lg">
                    <div className="flex flex-col gap-xs">
                      <label htmlFor="cfg-hold" className="font-label text-label-md text-light-on-surface font-semibold">
                        Payment Seat Hold (minutes)
                      </label>
                      <input
                        id="cfg-hold"
                        type="number"
                        min={1}
                        max={120}
                        value={draftConfig.payment_hold_minutes}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, payment_hold_minutes: Number(e.target.value) })
                        }
                        className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-body-md"
                      />
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {[5, 10, 15, 30].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setDraftConfig({ ...draftConfig, payment_hold_minutes: val })}
                            className={`px-2 py-0.5 rounded font-mono text-mono-xs border cursor-pointer ${
                              draftConfig.payment_hold_minutes === val
                                ? 'bg-light-primary text-light-on-primary border-light-primary'
                                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                            }`}
                          >
                            {val}m
                          </button>
                        ))}
                      </div>
                      <span className="font-body text-body-xs text-light-on-surface-variant">
                        Unpaid seats are released automatically after this window (1–120 min).
                      </span>
                    </div>

                    <div className="flex flex-col gap-xs">
                      <label htmlFor="cfg-refund" className="font-label text-label-md text-light-on-surface font-semibold">
                        Standard Refund Cutoff (hours)
                      </label>
                      <input
                        id="cfg-refund"
                        type="number"
                        min={0}
                        max={168}
                        value={draftConfig.refund_window_hours}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, refund_window_hours: Number(e.target.value) })
                        }
                        className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-body-md"
                      />
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {[12, 24, 48, 72].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setDraftConfig({ ...draftConfig, refund_window_hours: val })}
                            className={`px-2 py-0.5 rounded font-mono text-mono-xs border cursor-pointer ${
                              draftConfig.refund_window_hours === val
                                ? 'bg-light-primary text-light-on-primary border-light-primary'
                                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                            }`}
                          >
                            {val}h
                          </button>
                        ))}
                      </div>
                      <span className="font-body text-body-xs text-light-on-surface-variant">
                        Minimum lead time before event start for standard student refund claims (0–168 hrs).
                      </span>
                    </div>
                  </div>

                  <div className="pt-sm border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-sm">
                    <div>
                      <div className="font-label text-label-md text-light-on-surface font-semibold">
                        External Guest Registrations
                      </div>
                      <div className="font-body text-body-xs text-light-on-surface-variant">
                        Allow non-university guest accounts to register on designated open campus events.
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-sm cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={draftConfig.allow_external_registrations}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, allow_external_registrations: e.target.checked })
                        }
                        className="w-4 h-4 rounded text-light-primary cursor-pointer"
                      />
                      <StatusChip
                        label={draftConfig.allow_external_registrations ? 'Guests Allowed' : 'LNBTI Only'}
                        status={draftConfig.allow_external_registrations ? 'info' : 'active'}
                      />
                    </label>
                  </div>
                </section>

                {/* Group 2: QR Gate Security & Rewards */}
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
                  <div className="pb-sm border-b border-light-outline-variant">
                    <h2 className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                      Gate Security &amp; Attendance Incentives
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-0.5">
                      Controls dynamic signed QR pass validity on student passes and scanner gates.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-lg">
                    <div className="flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-xs">
                        <label htmlFor="cfg-qr" className="font-label text-label-md text-light-on-surface font-semibold">
                          Dynamic QR Pass TTL (seconds)
                        </label>
                        <span className={`px-2 py-0.5 rounded-full font-label text-label-xs ${qrPosture.tone}`}>
                          {qrPosture.label}
                        </span>
                      </div>
                      <input
                        id="cfg-qr"
                        type="number"
                        min={10}
                        max={300}
                        value={draftConfig.qr_ttl_seconds}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, qr_ttl_seconds: Number(e.target.value) })
                        }
                        className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-body-md"
                      />
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {[15, 30, 45, 60].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setDraftConfig({ ...draftConfig, qr_ttl_seconds: val })}
                            className={`px-2 py-0.5 rounded font-mono text-mono-xs border cursor-pointer ${
                              draftConfig.qr_ttl_seconds === val
                                ? 'bg-light-primary text-light-on-primary border-light-primary'
                                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                            }`}
                          >
                            {val}s
                          </button>
                        ))}
                      </div>
                      <span className="font-body text-body-xs text-light-on-surface-variant">
                        How long each signed CP2 QR token stays valid before auto-rotating (10–300 sec).
                      </span>
                    </div>

                    <div className="flex flex-col gap-xs">
                      <label htmlFor="cfg-tokens" className="font-label text-label-md text-light-on-surface font-semibold">
                        Reward Tokens Per Event Check-In
                      </label>
                      <input
                        id="cfg-tokens"
                        type="number"
                        min={0}
                        max={500}
                        value={draftConfig.reward_tokens_per_event}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, reward_tokens_per_event: Number(e.target.value) })
                        }
                        className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-body-md"
                      />
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {[10, 25, 50, 100].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setDraftConfig({ ...draftConfig, reward_tokens_per_event: val })}
                            className={`px-2 py-0.5 rounded font-mono text-mono-xs border cursor-pointer ${
                              draftConfig.reward_tokens_per_event === val
                                ? 'bg-light-primary text-light-on-primary border-light-primary'
                                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                            }`}
                          >
                            {val} pts
                          </button>
                        ))}
                      </div>
                      <span className="font-body text-body-xs text-light-on-surface-variant">
                        Co-curricular engagement points awarded on verified attendance scan (0–500).
                      </span>
                    </div>
                  </div>
                </section>

                {/* Validation Errors */}
                {validationErrors.length > 0 && (
                  <div className="p-md rounded bg-light-error-container/50 border border-light-error text-light-on-error-container flex flex-col gap-1">
                    {validationErrors.map((err) => (
                      <span key={err} className="font-label text-label-sm">
                        • {err}
                      </span>
                    ))}
                  </div>
                )}

                {/* Pending Diff & Save Bar */}
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
                  {hasUnsavedChanges ? (
                    <div className="p-sm rounded bg-warning-container/40 border border-warning/50 text-on-warning-container flex flex-col gap-1">
                      <span className="font-label text-label-sm font-semibold">
                        Unsaved changes ready to publish:
                      </span>
                      <div className="flex flex-wrap gap-x-md gap-y-0.5 font-mono text-mono-xs">
                        {pendingDiffs.map((diff) => (
                          <span key={diff}>• {diff}</span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      All parameters match the live saved configuration.
                    </span>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setResetConfirmOpen(true)}
                      className="px-md py-sm rounded border border-light-outline-variant bg-transparent text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Reset to LNBTI Defaults
                    </button>

                    <div className="flex items-center gap-sm">
                      {hasUnsavedChanges && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setDraftConfig(savedConfig)}
                          className="px-md py-sm rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-md font-semibold cursor-pointer"
                        >
                          Discard Changes
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={saving || !hasUnsavedChanges || validationErrors.length > 0}
                        className="px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        {saving ? 'Saving Policy...' : 'Save System Policy'}
                      </button>
                    </div>
                  </div>
                </section>
              </form>

              {/* Side Panel: Live Enforced Policy & Recent Config Audit Log */}
              <aside className="lg:col-span-4 flex flex-col gap-lg">
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-lg flex flex-col gap-md">
                  <div className="flex items-center justify-between gap-sm pb-sm border-b border-light-outline-variant">
                    <h2 className="font-title text-title-md text-light-on-surface font-semibold m-0">
                      Active Live Policy
                    </h2>
                    <StatusChip label="Enforced" status="active" />
                  </div>
                  <dl className="flex flex-col gap-sm m-0">
                    <div className="flex items-center justify-between gap-sm">
                      <dt className="font-body text-body-sm text-light-on-surface-variant">Seat Hold Timeout</dt>
                      <dd className="m-0 font-mono text-mono-sm text-light-on-surface font-semibold">
                        {savedConfig.payment_hold_minutes} min
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-sm">
                      <dt className="font-body text-body-sm text-light-on-surface-variant">QR Pass TTL</dt>
                      <dd className="m-0 font-mono text-mono-sm text-light-on-surface font-semibold">
                        {savedConfig.qr_ttl_seconds} sec
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-sm">
                      <dt className="font-body text-body-sm text-light-on-surface-variant">Refund Cutoff</dt>
                      <dd className="m-0 font-mono text-mono-sm text-light-on-surface font-semibold">
                        {savedConfig.refund_window_hours} hrs
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-sm">
                      <dt className="font-body text-body-sm text-light-on-surface-variant">Attendance Tokens</dt>
                      <dd className="m-0 font-mono text-mono-sm text-light-on-surface font-semibold">
                        {savedConfig.reward_tokens_per_event} pts
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-sm">
                      <dt className="font-body text-body-sm text-light-on-surface-variant">External Guests</dt>
                      <dd className="m-0 font-label text-label-sm text-light-on-surface font-semibold">
                        {savedConfig.allow_external_registrations ? 'Allowed' : 'Disabled'}
                      </dd>
                    </div>
                  </dl>
                  <div className="pt-sm border-t border-light-outline-variant font-label text-label-xs text-light-on-surface-variant">
                    Last updated: {formatUpdatedAt(savedConfig.updated_at)}
                  </div>
                </section>

                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
                  <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between gap-sm">
                    <h2 className="font-title text-title-md text-light-on-surface font-semibold m-0">
                      Recent Policy Audits
                    </h2>
                    <Link
                      to="/admin/audits"
                      className="font-label text-label-sm text-light-primary no-underline hover:underline"
                    >
                      All logs →
                    </Link>
                  </div>
                  <div className="divide-y divide-light-outline-variant">
                    {configAudits.length === 0 ? (
                      <div className="p-lg font-body text-body-sm text-light-on-surface-variant text-center">
                        No configuration changes logged yet.
                      </div>
                    ) : (
                      configAudits.map((log) => (
                        <div key={log.id} className="px-lg py-sm flex flex-col gap-0.5">
                          <span className="font-body text-body-xs text-light-on-surface">
                            {log.action}
                          </span>
                          <span className="font-mono text-mono-xs text-light-on-surface-variant">
                            {log.actor} · {log.timestamp}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </aside>
            </div>
          )
        )}

        {/* TAB 2: Content Moderation */}
        {activeTab === 'moderation' && (
          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap items-center gap-xs">
              {(['All', 'Published', 'Hidden by Moderator'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setModFilter(st)}
                  className={`px-md py-xs rounded-full font-label text-label-md border cursor-pointer ${
                    modFilter === st
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
              {filteredPosts.length === 0 ? (
                <div className="p-xl text-center font-body text-body-md text-light-on-surface-variant">
                  No club announcements match this filter.
                </div>
              ) : (
                filteredPosts.map((post) => (
                  <div key={post.id} className="p-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md">
                    <div>
                      <span className="font-label text-label-sm text-light-primary font-semibold">
                        {post.club_name} · {post.audience} · {post.created_at}
                      </span>
                      <h3 className="font-title text-title-md text-light-on-surface font-bold m-0">{post.title}</h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-xs">{post.content}</p>
                      {post.moderation_reason && post.status === 'Hidden by Moderator' && (
                        <p className="font-label text-label-sm text-light-on-error-container bg-light-error-container/40 px-sm py-1 rounded mt-xs inline-block m-0">
                          Moderation note: {post.moderation_reason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-sm shrink-0">
                      <StatusChip label={post.status} status={post.status} />
                      {post.status === 'Published' ? (
                        <button
                          type="button"
                          onClick={() => setPostToHide(post)}
                          className="px-md py-xs rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-sm font-semibold cursor-pointer hover:bg-light-surface-container-low"
                        >
                          Hide Post
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestorePost(post)}
                          className="px-md py-xs rounded bg-success-container text-on-success-container font-label text-label-sm font-semibold border-0 cursor-pointer"
                        >
                          Restore Post
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}

        {/* TAB 3: Badge Control */}
        {activeTab === 'badges' && (
          <div className="flex flex-col gap-md">
            <div className="flex flex-col lg:flex-row gap-sm items-stretch lg:items-center justify-between">
              <div className="flex flex-col sm:flex-row gap-sm items-stretch sm:items-center">
                <input
                  type="search"
                  value={badgeSearch}
                  onChange={(e) => setBadgeSearch(e.target.value)}
                  placeholder="Search badges by code, title, or club..."
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest sm:w-80 font-body text-body-md"
                />
                <div className="flex flex-wrap gap-xs">
                  {(['All', 'Issued', 'Requirements Pending', 'Revoked'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBadgeStatusFilter(st)}
                      className={`px-md py-xs rounded-full font-label text-label-md border cursor-pointer ${
                        badgeStatusFilter === st
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingBadge(null);
                  setBadgeEditorOpen(true);
                }}
                className="inline-flex items-center justify-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                <span>Issue Badge</span>
              </button>
            </div>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
              {filteredBadges.length === 0 ? (
                <div className="p-xl text-center font-body text-body-md text-light-on-surface-variant">
                  No credentials match your filter.
                </div>
              ) : (
                filteredBadges.map((b) => (
                  <div key={b.id} className="p-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md">
                    <div className="flex items-center gap-md">
                      <BadgeEmblem badge={b} size="md" />
                      <div>
                        <span className="font-mono text-mono-sm text-light-primary">
                          {b.code} · {b.type}
                        </span>
                        <h3 className="font-title text-title-md text-light-on-surface font-bold m-0">{b.name}</h3>
                        <span className="font-body text-body-sm text-light-on-surface-variant">{b.club}</span>
                        {b.description && (
                          <p className="font-body text-body-xs text-light-on-surface-variant m-0 mt-0.5 line-clamp-1">
                            {b.description}
                          </p>
                        )}
                        {b.status === 'Revoked' && b.revoke_reason && (
                          <span className="block font-label text-label-sm text-light-on-error-container mt-0.5">
                            Revoked: {b.revoke_reason}
                          </span>
                        )}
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
                        className="px-sm py-xs rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-sm font-semibold cursor-pointer hover:bg-light-surface-container-low"
                      >
                        Edit
                      </button>
                      {b.status === 'Issued' && (
                        <button
                          type="button"
                          onClick={() => setBadgeToRevoke(b)}
                          className="px-sm py-xs rounded bg-warning-container text-on-warning-container font-label text-label-sm font-semibold border-0 cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                      {b.status === 'Revoked' && (
                        <button
                          type="button"
                          onClick={() => handleRestoreBadge(b)}
                          className="px-sm py-xs rounded bg-success-container text-on-success-container font-label text-label-sm font-semibold border-0 cursor-pointer"
                        >
                          Restore
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setBadgeToDelete(b)}
                        className="px-sm py-xs rounded bg-light-error-container/70 text-light-on-error-container font-label text-label-sm font-semibold border-0 cursor-pointer hover:bg-light-error-container"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}

        {/* TAB 4: Privacy & Support Tickets */}
        {activeTab === 'support' && (
          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap items-center gap-xs">
              {(['All', 'Open', 'Resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTicketFilter(st)}
                  className={`px-md py-xs rounded-full font-label text-label-md border cursor-pointer ${
                    ticketFilter === st
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
              {filteredTickets.length === 0 ? (
                <div className="p-xl text-center font-body text-body-md text-light-on-surface-variant">
                  No support requests match this filter.
                </div>
              ) : (
                filteredTickets.map((t) => (
                  <div key={t.id} className="p-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md">
                    <div>
                      <span className="font-label text-label-sm text-light-primary font-bold">
                        {t.category} · {t.user_email} · {t.created_at}
                      </span>
                      <h3 className="font-title text-title-md text-light-on-surface font-semibold m-0">{t.subject}</h3>
                      {t.response && (
                        <span className="block font-body text-body-sm text-light-on-surface-variant mt-xs">
                          Response: {t.response}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-sm shrink-0">
                      <StatusChip label={t.status} status={t.status} />
                      {t.status === 'Open' && (
                        <button
                          type="button"
                          onClick={() => setTicketToResolve(t)}
                          className="px-md py-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm font-semibold border-0 cursor-pointer"
                        >
                          Resolve Request
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </main>

      <ConfirmModal
        isOpen={resetConfirmOpen}
        title="Reset to LNBTI Default Policy"
        message="Restore default payment hold (10 min), QR pass TTL (30 sec), refund cutoff (48 hrs), reward tokens (25 pts), and disable external guest registrations?"
        confirmLabel="Reset Defaults"
        isDanger
        onConfirm={confirmResetDefaults}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(postToHide)}
        title="Hide Club Announcement"
        message={
          postToHide
            ? `Hide "${postToHide.title}" by ${postToHide.club_name} from student feeds?`
            : ''
        }
        confirmLabel="Hide Post"
        isDanger
        inputLabel="Moderation Reason"
        inputPlaceholder="Enter policy reason for hiding this announcement..."
        inputDefaultValue="Flagged during Central Admin policy audit"
        inputRequired
        onConfirm={confirmHidePost}
        onCancel={() => setPostToHide(null)}
      />

      <ConfirmModal
        isOpen={Boolean(badgeToRevoke)}
        title="Revoke Issued Credential"
        message={
          badgeToRevoke
            ? `Revoke badge ${badgeToRevoke.code} (${badgeToRevoke.name})? This action is recorded in the institutional audit log.`
            : ''
        }
        confirmLabel="Revoke Badge"
        isDanger
        inputLabel="Audit Reason"
        inputPlaceholder="Enter audit reason for revocation..."
        inputDefaultValue="Attendance mismatch identified"
        inputRequired
        onConfirm={confirmRevokeBadge}
        onCancel={() => setBadgeToRevoke(null)}
      />

      <BadgeEditorModal
        isOpen={badgeEditorOpen}
        editingBadge={editingBadge}
        clubNames={clubs.map((c) => c.name)}
        onClose={() => {
          setBadgeEditorOpen(false);
          setEditingBadge(null);
        }}
        onSaved={async (msg) => {
          setFeedback({ tone: 'success', text: msg });
          await loadAll(true);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(badgeToDelete)}
        title="Delete Badge Record"
        message={
          badgeToDelete
            ? `Permanently delete badge ${badgeToDelete.code} (${badgeToDelete.name})? This action is recorded in the audit log.`
            : ''
        }
        confirmLabel="Delete Badge"
        isDanger
        onConfirm={confirmDeleteBadge}
        onCancel={() => setBadgeToDelete(null)}
      />

      <ConfirmModal
        isOpen={Boolean(ticketToResolve)}
        title="Resolve Support Request"
        message={
          ticketToResolve
            ? `Send a resolution response to ${ticketToResolve.user_email} and mark request ${ticketToResolve.id} as Resolved.`
            : ''
        }
        confirmLabel="Mark Resolved"
        inputLabel="Resolution Reply"
        inputPlaceholder="Enter resolution message for the student..."
        inputDefaultValue="Resolved by Central Admin team."
        inputRequired
        onConfirm={confirmResolveTicket}
        onCancel={() => setTicketToResolve(null)}
      />
    </AdminLayout>
  );
};

export default SystemConfig;
