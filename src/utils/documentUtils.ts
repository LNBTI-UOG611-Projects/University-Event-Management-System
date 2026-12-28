import { ProposalItem, ProposalDocument, ExternalVerificationItem } from '../types';
import { DEFAULT_CATEGORY_IMAGES } from './eventImages';

const STOCK_COVER_URLS = new Set<string>([
  '/lnbti-campus-bg.jpg',
  'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=1200&q=80',
  ...Object.values(DEFAULT_CATEGORY_IMAGES),
]);

function isUploadedFlyerUrl(url?: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  return !STOCK_COVER_URLS.has(trimmed);
}

function deriveFilenameFromUrl(url: string, fallback: string): string {
  if (!url || url.startsWith('data:')) return fallback;
  try {
    const pathname = new URL(url, 'http://localhost').pathname;
    const rawSegment = pathname.split('/').pop() || '';
    const cleaned = decodeURIComponent(rawSegment).replace(/^\d+-/, '').trim();
    return cleaned || fallback;
  } catch {
    return fallback;
  }
}

function estimateDataUrlSize(url?: string): string | undefined {
  if (!url || !url.startsWith('data:')) return undefined;
  const commaIdx = url.indexOf(',');
  if (commaIdx === -1) return undefined;
  const bytes = Math.round(((url.length - commaIdx - 1) * 3) / 4);
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

/**
 * Returns only real documents and flyers explicitly attached to a proposal
 * (never fabricates placeholder PDFs or stock-photo flyers when nothing was uploaded).
 */
export function getProposalDocuments(
  proposal: ProposalItem | null,
  verifications: ExternalVerificationItem[] = []
): ProposalDocument[] {
  if (!proposal) return [];

  const list: ProposalDocument[] = [];

  // 1. Explicit proposal.documents array if present
  if (proposal.documents && proposal.documents.length > 0) {
    list.push(...proposal.documents);
  }

  // 2. Primary uploaded proposal document (only if actually attached)
  const hasPrimaryDoc = Boolean(proposal.document_name?.trim() || proposal.document_url?.trim());
  if (hasPrimaryDoc) {
    const primaryUrl = (proposal.document_url || '').trim();
    const primaryName =
      (proposal.document_name || '').trim() ||
      deriveFilenameFromUrl(primaryUrl, `${proposal.code}_Proposal_Document.pdf`);
    const alreadyHasPrimary = list.some((d) => d.name === primaryName || d.type === 'budget');

    if (!alreadyHasPrimary) {
      list.unshift({
        id: `doc-budget-${proposal.id}`,
        name: primaryName,
        url: primaryUrl,
        type: 'budget',
        category_label: 'Proposal & Budget Document',
        size: estimateDataUrlSize(primaryUrl) || 'Attached file',
        uploaded_at: proposal.submitted_at || 'Submitted',
        verified: proposal.status === 'Approved' || proposal.status === 'Higher Authority' || proposal.stage >= 3,
      });
    }
  }

  // 3. External Body Clearance Letters from Supabase external_verifications (only actual records)
  const matchingVerifications = verifications.filter(
    (v) => v.proposal_id === proposal.id || v.proposal_code === proposal.code
  );

  matchingVerifications.forEach((ver) => {
    if (!ver.document_name?.trim() && !ver.document_url?.trim()) return;
    const exists = list.some((d) => d.name === ver.document_name);
    if (!exists) {
      list.push({
        id: `doc-ext-${ver.id}`,
        name: ver.document_name || deriveFilenameFromUrl(ver.document_url || '', `${ver.reference_no}.pdf`),
        url: ver.document_url || '',
        type: 'clearance',
        category_label: 'External Authority Clearance Letter',
        size: estimateDataUrlSize(ver.document_url) || 'Attached file',
        uploaded_at: ver.submitted_at,
        issuer: ver.issuer,
        reference_no: ver.reference_no,
        verified: ver.status === 'Verified',
      });
    }
  });

  // 4. Uploaded Event Flyer / Poster (only when an actual custom flyer was uploaded, not stock fallback)
  const flyerUrl = (proposal.image_url || '').trim();
  if (isUploadedFlyerUrl(flyerUrl) && !list.some((d) => d.type === 'flyer')) {
    const ext = flyerUrl.startsWith('data:image/jpeg')
      ? 'jpg'
      : flyerUrl.startsWith('data:image/webp')
      ? 'webp'
      : 'png';
    list.push({
      id: `doc-flyer-${proposal.id}`,
      name: deriveFilenameFromUrl(flyerUrl, `${proposal.code}_Event_Flyer.${ext}`),
      url: flyerUrl,
      type: 'flyer',
      category_label: 'Event Flyer / Public Poster',
      size: estimateDataUrlSize(flyerUrl) || 'Uploaded image',
      uploaded_at: proposal.submitted_at || 'Submitted',
      verified: true,
    });
  }

  return list;
}
