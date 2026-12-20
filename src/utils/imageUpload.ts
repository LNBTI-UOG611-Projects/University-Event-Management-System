import { uploadAsset } from '../services/core';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Downscales large raster images (PNG/JPEG/WebP) to fit cleanly within maxDim x maxDim
 * so uploaded club logos & badge emblems stay sharp without bloating DB rows.
 */
async function compressRasterIfNeeded(file: File, maxDim = 320): Promise<File> {
  if (file.type === 'image/svg+xml' || typeof document === 'undefined') {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });

      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h || (w <= maxDim && h <= maxDim && file.size <= 150 * 1024)) {
        return file;
      }

      const scale = Math.min(1, maxDim / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.9)
      );
      if (!blob) return file;

      const baseName = file.name.replace(/\.[^.]+$/, '');
      return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}

export async function uploadBrandingImage(
  file: File,
  folder: 'club-logos' | 'badges'
): Promise<{ url?: string; error?: string }> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return { error: 'Please upload a PNG, JPG, WebP, or SVG image.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: 'Image must be 2 MB or smaller.' };
  }

  const prepared = await compressRasterIfNeeded(file, 320);
  const { url } = await uploadAsset(prepared, folder);
  if (!url) {
    return { error: 'Could not process the selected image file.' };
  }
  return { url };
}
