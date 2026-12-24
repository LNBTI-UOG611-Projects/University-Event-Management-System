import React, { useEffect, useRef, useState } from 'react';
import { BadgeItem } from '../types';
import { BadgeEmblem } from './BadgeEmblem';
import { StatusChip } from './StatusChip';
import { BADGE_ARTWORK_PRESETS } from '../utils/badgeVisuals';
import { uploadBrandingImage } from '../utils/imageUpload';
import { dataService } from '../services/dataService';

interface BadgeEditorModalProps {
  isOpen: boolean;
  editingBadge: BadgeItem | null;
  clubNames: string[];
  lockedClubName?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function defaultBadgeCode(): string {
  const year = new Date().getFullYear();
  const suffix = Math.floor(100 + Math.random() * 899);
  return `BDG-${year}-${suffix}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Reusable Create / Edit Badge modal with live metallic medallion preview,
 * built-in SVG preset picker, and custom badge artwork upload.
 */
export const BadgeEditorModal: React.FC<BadgeEditorModalProps> = ({
  isOpen,
  editingBadge,
  clubNames,
  lockedClubName,
  onClose,
  onSaved,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<BadgeItem['type']>('Participation');
  const [status, setStatus] = useState<BadgeItem['status']>('Issued');
  const [club, setClub] = useState('');
  const [customClub, setCustomClub] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('');
  const [dateIssued, setDateIssued] = useState('');

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingBadge) {
      setCode(editingBadge.code);
      setName(editingBadge.name);
      setType(editingBadge.type);
      setStatus(editingBadge.status);
      const targetClub = lockedClubName || editingBadge.club;
      if (lockedClubName || clubNames.includes(targetClub)) {
        setClub(targetClub);
        setCustomClub('');
      } else {
        setClub('__custom__');
        setCustomClub(targetClub);
      }
      setDescription(editingBadge.description);
      setIcon(editingBadge.icon || '');
      setDateIssued(editingBadge.date_issued || '');
    } else {
      setCode(defaultBadgeCode());
      setName('');
      setType('Participation');
      setStatus('Issued');
      setClub(lockedClubName || clubNames[0] || 'IEEE Student Branch');
      setCustomClub('');
      setDescription('');
      setIcon('/badges/verified-participant.svg');
      setDateIssued(todayIso());
    }
  }, [isOpen, editingBadge, clubNames, lockedClubName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedClub = lockedClubName || (club === '__custom__' ? customClub.trim() : club);

  const previewBadge: Pick<BadgeItem, 'name' | 'club' | 'type' | 'status' | 'icon'> = {
    name: name.trim() || 'Student Credential',
    club: resolvedClub || 'LNBTI Society',
    type,
    status,
    icon: icon || 'workspace_premium',
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError('');
    try {
      const res = await uploadBrandingImage(file, 'badges');
      if (res.error || !res.url) {
        setError(res.error || 'Could not upload badge image.');
      } else {
        setIcon(res.url);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    const cleanDesc = description.trim();
    const cleanClub = resolvedClub;

    if (!cleanCode || !cleanName || !cleanClub || !cleanDesc) {
      setError('Please complete badge code, name, issuing club, and description.');
      return;
    }

    const finalIcon = icon.trim() || 'workspace_premium';
    const finalDateIssued =
      status === 'Issued' ? dateIssued.trim() || todayIso() : dateIssued.trim() || undefined;

    setSaving(true);
    try {
      if (editingBadge) {
        const res = await dataService.updateBadge(editingBadge.id, {
          code: cleanCode,
          name: cleanName,
          type,
          status,
          club: cleanClub,
          description: cleanDesc,
          icon: finalIcon,
          date_issued: finalDateIssued,
        });
        if (!res.ok) {
          setError(res.error || 'Could not update badge.');
          return;
        }
        onSaved(`Updated badge "${cleanName}" (${cleanCode}).`);
      } else {
        const res = await dataService.createBadge({
          code: cleanCode,
          name: cleanName,
          type,
          status,
          club: cleanClub,
          description: cleanDesc,
          icon: finalIcon,
          date_issued: finalDateIssued,
        });
        if (res.error) {
          setError(res.error);
          return;
        }
        onSaved(`Issued new badge "${cleanName}" (${cleanCode}).`);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-md overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="badge-editor-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg max-w-2xl w-full p-lg sm:p-xl shadow-2xl flex flex-col gap-md my-auto"
      >
        <div className="flex items-start justify-between gap-sm">
          <div>
            <h2
              id="badge-editor-title"
              className="font-headline text-headline-sm text-light-on-surface font-semibold m-0"
            >
              {editingBadge ? `Edit Badge · ${editingBadge.code}` : 'Issue New Student Badge'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-0.5">
              Customize credential details, pick a metallic medallion, or upload custom artwork.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="bg-transparent border-0 text-light-on-surface-variant cursor-pointer p-1"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {error && (
          <div className="p-sm rounded bg-light-error-container/50 border border-light-error text-light-on-error-container font-label text-label-sm">
            {error}
          </div>
        )}

        {/* Live Medallion Preview + Artwork Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-md p-md rounded-md bg-light-surface-container-low border border-light-outline-variant items-center">
          <div className="md:col-span-4 flex flex-col items-center text-center gap-xs">
            <BadgeEmblem badge={previewBadge} size="xl" />
            <StatusChip label={status} status={status} />
          </div>

          <div className="md:col-span-8 flex flex-col gap-sm">
            <div className="flex flex-wrap items-center justify-between gap-xs">
              <span className="font-label text-label-md text-light-on-surface font-semibold">
                Medallion Artwork
              </span>
              <div className="flex items-center gap-xs">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 px-sm py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-outline text-light-on-surface font-label text-label-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    upload
                  </span>
                  {uploading ? 'Uploading...' : 'Upload Image'}
                </button>
                <button
                  type="button"
                  onClick={() => setIcon('')}
                  className="px-sm py-1 rounded bg-transparent border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface font-label text-label-xs cursor-pointer"
                >
                  Auto
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-xs">
              {BADGE_ARTWORK_PRESETS.map((preset) => {
                const active = icon === preset.src;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    onClick={() => setIcon(preset.src)}
                    className={`p-1.5 rounded-md border flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
                      active
                        ? 'border-light-primary bg-light-primary/10 ring-1 ring-light-primary'
                        : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-outline'
                    }`}
                  >
                    <img
                      src={preset.src}
                      alt={preset.label}
                      loading="lazy"
                      decoding="async"
                      className="w-9 h-9 object-contain"
                    />
                    <span className="font-label text-[10px] text-light-on-surface-variant truncate w-full text-center">
                      {preset.label.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={icon.startsWith('data:image/') ? '' : icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder={
                icon.startsWith('data:image/')
                  ? 'Custom uploaded artwork attached (click Auto to clear)'
                  : 'Or paste custom badge image URL (https://...)'
              }
              className="px-sm py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-xs"
            />
          </div>
        </div>

        {/* Badge Metadata Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md font-semibold">Badge Title</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Inter-Faculty Champion 2026"
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
            />
          </label>

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md font-semibold">Credential Code</span>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="BDG-2026-101"
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-body-sm"
            />
          </label>

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md font-semibold">Issuing Club / Society</span>
            {lockedClubName ? (
              <input
                type="text"
                readOnly
                value={lockedClubName}
                className="px-md py-sm rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant font-body text-body-md"
              />
            ) : (
              <select
                value={club}
                onChange={(e) => setClub(e.target.value)}
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              >
                {clubNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">Other society / office...</option>
              </select>
            )}
          </label>

          {!lockedClubName && club === '__custom__' ? (
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md font-semibold">Custom Issuing Body</span>
              <input
                type="text"
                required
                value={customClub}
                onChange={(e) => setCustomClub(e.target.value)}
                placeholder="LNBTI Student Affairs"
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              />
            </label>
          ) : (
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md font-semibold">Badge Category</span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as BadgeItem['type'])}
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              >
                <option value="Participation">Participation</option>
                <option value="Membership">Membership</option>
              </select>
            </label>
          )}

          {!lockedClubName && club === '__custom__' && (
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md font-semibold">Badge Category</span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as BadgeItem['type'])}
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              >
                <option value="Participation">Participation</option>
                <option value="Membership">Membership</option>
              </select>
            </label>
          )}

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md font-semibold">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as BadgeItem['status'])}
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
            >
              <option value="Issued">Issued</option>
              <option value="Requirements Pending">Requirements Pending</option>
              <option value="Revoked">Revoked</option>
            </select>
          </label>

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md font-semibold">Date Issued</span>
            <input
              type="text"
              value={dateIssued}
              onChange={(e) => setDateIssued(e.target.value)}
              placeholder="2026-12-14"
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-body-sm"
            />
          </label>
        </div>

        <label className="flex flex-col gap-xs">
          <span className="font-label text-label-md font-semibold">Description</span>
          <textarea
            rows={2}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what the student achieved to earn this credential..."
            className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md resize-none"
          />
        </label>

        <div className="flex items-center justify-end gap-sm pt-sm border-t border-light-outline-variant">
          <button
            type="button"
            onClick={onClose}
            className="px-md py-sm rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-md font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            className="px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingBadge ? 'Save Badge Changes' : 'Issue Badge'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default BadgeEditorModal;
