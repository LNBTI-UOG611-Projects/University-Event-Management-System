import React, { useRef, useState } from 'react';
import { ClubLogo } from './ClubLogo';
import { CLUB_LOGO_PRESETS } from '../utils/clubLogos';
import { uploadBrandingImage } from '../utils/imageUpload';

interface ClubLogoPickerProps {
  clubId?: string;
  clubName: string;
  category?: string;
  logoUrl: string;
  onChange: (nextLogoUrl: string) => void;
}

/**
 * Clean, reusable club logo editor supporting custom file upload (PNG/JPG/WebP/SVG),
 * built-in club emblem presets, direct HTTPS URL, and reset to auto-matched default.
 */
export const ClubLogoPicker: React.FC<ClubLogoPickerProps> = ({
  clubId,
  clubName,
  category,
  logoUrl,
  onChange,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadError('');
    try {
      const res = await uploadBrandingImage(file, 'club-logos');
      if (res.error || !res.url) {
        setUploadError(res.error || 'Could not upload logo.');
      } else {
        onChange(res.url);
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-sm">
      <div className="flex items-center gap-md p-sm rounded-md bg-light-surface-container-low border border-light-outline-variant">
        <ClubLogo
          id={clubId}
          name={clubName || 'Club'}
          category={category}
          logoUrl={logoUrl || undefined}
          size="lg"
          highlighted
        />
        <div className="flex flex-col gap-xs flex-1 min-w-0">
          <div className="font-label text-label-md text-light-on-surface font-semibold">
            Club Emblem / Logo
          </div>
          <p className="font-body text-body-xs text-light-on-surface-variant m-0">
            Upload a PNG, SVG, JPG, or WebP logo (max 2 MB) or choose a built-in crest.
          </p>
          <div className="flex flex-wrap items-center gap-xs pt-0.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 px-sm py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-outline text-light-on-surface font-label text-label-sm font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                upload
              </span>
              {uploading ? 'Uploading...' : 'Upload Logo'}
            </button>
            {logoUrl && (
              <button
                type="button"
                onClick={() => {
                  setUploadError('');
                  onChange('');
                }}
                className="px-sm py-1 rounded bg-transparent border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface font-label text-label-sm cursor-pointer transition-colors"
              >
                Reset to Default
              </button>
            )}
          </div>
        </div>
      </div>

      {uploadError && (
        <span className="font-label text-label-sm text-light-on-error-container bg-light-error-container/40 px-sm py-1 rounded">
          {uploadError}
        </span>
      )}

      {/* Built-in Preset Emblems */}
      <div className="flex flex-col gap-1">
        <span className="font-label text-label-xs text-light-on-surface-variant">
          Built-in Emblems
        </span>
        <div className="grid grid-cols-6 gap-xs">
          {CLUB_LOGO_PRESETS.map((preset) => {
            const active = logoUrl === preset.src;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                onClick={() => {
                  setUploadError('');
                  onChange(preset.src);
                }}
                className={`p-1.5 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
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
                  className="w-8 h-8 object-contain"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional direct URL input */}
      <label className="flex flex-col gap-1">
        <span className="font-label text-label-xs text-light-on-surface-variant">
          Or paste image URL (optional)
        </span>
        <input
          type="text"
          value={logoUrl.startsWith('data:image/') ? '' : logoUrl}
          onChange={(e) => {
            setUploadError('');
            onChange(e.target.value.trim());
          }}
          placeholder={
            logoUrl.startsWith('data:image/')
              ? 'Custom uploaded image attached (click Reset to clear)'
              : 'https://example.com/club-logo.png'
          }
          className="px-sm py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-xs"
        />
      </label>
    </div>
  );
};

export default ClubLogoPicker;
