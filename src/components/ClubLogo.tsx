import React, { useEffect, useState } from 'react';
import { getClubBrand } from '../utils/clubLogos';

interface ClubLogoProps {
  id?: string;
  name: string;
  category?: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  highlighted?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ClubLogoProps['size']>, { box: string; img: string; text: string }> = {
  sm: { box: 'w-9 h-9 rounded-md p-1', img: 'w-full h-full', text: 'text-xs' },
  md: { box: 'w-12 h-12 rounded-md p-1.5', img: 'w-full h-full', text: 'text-sm' },
  lg: { box: 'w-20 h-20 rounded-lg p-2', img: 'w-full h-full', text: 'text-xl' },
  xl: { box: 'w-24 h-24 rounded-lg p-2.5', img: 'w-full h-full', text: 'text-2xl' },
};

/**
 * Clean club logo emblem on a neutral gallery tile with automatic monogram fallback.
 */
export const ClubLogo: React.FC<ClubLogoProps> = ({
  id,
  name,
  category,
  logoUrl,
  size = 'lg',
  highlighted = true,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const brand = getClubBrand({ id, name, category, logo_url: logoUrl });

  useEffect(() => {
    setImgFailed(false);
  }, [brand.logoSrc]);
  const dims = SIZE_CLASSES[size];
  const showImage = Boolean(brand.logoSrc && !imgFailed);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dims.box} ${
        highlighted
          ? 'bg-light-surface-container-lowest border border-light-outline-variant shadow-xs'
          : 'bg-light-surface-container-low border border-light-outline-variant'
      } ${className}`}
    >
      {showImage ? (
        <img
          src={brand.logoSrc!}
          alt={`${name} logo`}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`${dims.img} object-contain`}
        />
      ) : (
        <div
          className={`w-full h-full rounded bg-gradient-to-br ${brand.fallbackGradient} text-white font-headline font-bold flex items-center justify-center tracking-wide ${dims.text}`}
          aria-hidden="true"
        >
          {brand.initials}
        </div>
      )}
    </div>
  );
};

export default ClubLogo;
