export interface ClubLogoPreset {
  id: string;
  label: string;
  src: string;
  accentBar: string;
}

export const CLUB_LOGO_PRESETS: ClubLogoPreset[] = [
  { id: 'sports', label: 'Sports Council', src: '/club-logos/sports.svg', accentBar: 'bg-[#D9232D]' },
  { id: 'ieee', label: 'IEEE / Tech', src: '/club-logos/ieee.svg', accentBar: 'bg-[#1D4ED8]' },
  { id: 'robotics', label: 'Robotics & AI', src: '/club-logos/robotics.svg', accentBar: 'bg-[#653A8F]' },
  { id: 'rotaract', label: 'Community / Service', src: '/club-logos/rotaract.svg', accentBar: 'bg-[#BE185D]' },
  { id: 'drama', label: 'Drama & Arts', src: '/club-logos/drama.svg', accentBar: 'bg-[#7E22CE]' },
  { id: 'astronomy', label: 'Astronomy & Science', src: '/club-logos/astronomy.svg', accentBar: 'bg-[#334155]' },
];

export interface ClubBrandVisual {
  logoSrc: string | null;
  bannerGradient: string;
  accentBar: string;
  ringColor: string;
  fallbackGradient: string;
  initials: string;
}

interface ClubIdentityInput {
  id?: string;
  name?: string;
  category?: string;
  logo_url?: string;
}

function deriveInitials(name?: string): string {
  const words = (name || 'Club')
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['of', 'the', 'and', 'university', 'club'].includes(w.toLowerCase()));
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (name || 'CL').slice(0, 2).toUpperCase();
}

/**
 * Resolve bespoke club logo emblem and restrained accent tone
 * for every LNBTI club (plus graceful monogram fallback for newly chartered clubs).
 */
export function getClubBrand(club: ClubIdentityInput): ClubBrandVisual {
  const key = `${club.id || ''} ${club.name || ''}`.toLowerCase();
  const cat = (club.category || '').toLowerCase();
  const initials = deriveInitials(club.name);

  if (club.logo_url) {
    const matchedPreset = CLUB_LOGO_PRESETS.find((p) => p.src === club.logo_url);
    return {
      logoSrc: club.logo_url,
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: matchedPreset?.accentBar || 'bg-light-primary',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#D9232D] to-[#991B1B]',
      initials,
    };
  }

  if (key.includes('sport') || key.includes('athlet')) {
    return {
      logoSrc: '/club-logos/sports.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#D9232D]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#D9232D] to-[#991B1B]',
      initials,
    };
  }

  if (key.includes('ieee') || key.includes('computing') || key.includes('tech')) {
    return {
      logoSrc: '/club-logos/ieee.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#1D4ED8]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#1D4ED8] to-[#1E3A8A]',
      initials,
    };
  }

  if (key.includes('robot') || key.includes('ai') || key.includes('drone')) {
    return {
      logoSrc: '/club-logos/robotics.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#653A8F]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#653A8F] to-[#3B0764]',
      initials,
    };
  }

  if (key.includes('rotaract') || key.includes('community') || key.includes('leo') || key.includes('welfare')) {
    return {
      logoSrc: '/club-logos/rotaract.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#BE185D]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#BE185D] to-[#831843]',
      initials,
    };
  }

  if (key.includes('drama') || key.includes('theatre') || key.includes('music') || key.includes('art')) {
    return {
      logoSrc: '/club-logos/drama.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#7E22CE]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#7E22CE] to-[#581C87]',
      initials,
    };
  }

  if (key.includes('astro') || key.includes('space') || key.includes('science')) {
    return {
      logoSrc: '/club-logos/astronomy.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#334155]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#334155] to-[#0F172A]',
      initials,
    };
  }

  if (cat.includes('sport')) {
    return {
      logoSrc: '/club-logos/sports.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#D9232D]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#D9232D] to-[#991B1B]',
      initials,
    };
  }
  if (cat.includes('tech')) {
    return {
      logoSrc: '/club-logos/ieee.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#1D4ED8]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#1D4ED8] to-[#1E3A8A]',
      initials,
    };
  }
  if (cat.includes('cultur')) {
    return {
      logoSrc: '/club-logos/drama.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#7E22CE]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#7E22CE] to-[#581C87]',
      initials,
    };
  }
  if (cat.includes('communit')) {
    return {
      logoSrc: '/club-logos/rotaract.svg',
      bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
      accentBar: 'bg-[#BE185D]',
      ringColor: 'ring-light-outline-variant',
      fallbackGradient: 'from-[#BE185D] to-[#831843]',
      initials,
    };
  }

  return {
    logoSrc: null,
    bannerGradient: 'from-light-surface-container-low to-light-surface-container-low',
    accentBar: 'bg-light-primary',
    ringColor: 'ring-light-outline-variant',
    fallbackGradient: 'from-[#334155] to-[#1E293B]',
    initials,
  };
}
