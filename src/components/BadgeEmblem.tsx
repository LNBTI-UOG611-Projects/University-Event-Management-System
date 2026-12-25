import React, { useEffect, useState } from 'react';
import { BadgeItem } from '../types';
import { getBadgeVisual } from '../utils/badgeVisuals';

interface BadgeEmblemProps {
  badge: Pick<BadgeItem, 'name' | 'club' | 'type' | 'status'> & { icon?: string };
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<BadgeEmblemProps['size']>, { box: string; icon: string; shadow: string }> = {
  sm: {
    box: 'w-10 h-10',
    icon: 'text-[20px]',
    shadow: 'drop-shadow-[0_3px_5px_rgba(15,23,42,0.18)]',
  },
  md: {
    box: 'w-14 h-14',
    icon: 'text-[26px]',
    shadow: 'drop-shadow-[0_5px_10px_rgba(15,23,42,0.2)]',
  },
  lg: {
    box: 'w-20 h-20',
    icon: 'text-[34px]',
    shadow: 'drop-shadow-[0_8px_14px_rgba(15,23,42,0.22)]',
  },
  xl: {
    box: 'w-28 h-28',
    icon: 'text-[44px]',
    shadow: 'drop-shadow-[0_12px_20px_rgba(15,23,42,0.24)]',
  },
  '2xl': {
    box: 'w-36 h-36',
    icon: 'text-[54px]',
    shadow: 'drop-shadow-[0_14px_24px_rgba(15,23,42,0.26)]',
  },
};

/**
 * Renders a realistic metallic/enamel vector award medallion for a student badge.
 * Automatically reflects Issued, Requirements Pending (unminted pewter), and Revoked states.
 */
export const BadgeEmblem: React.FC<BadgeEmblemProps> = ({
  badge,
  size = 'xl',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const visual = getBadgeVisual(badge);

  useEffect(() => {
    setImgFailed(false);
  }, [visual.src]);
  const dims = SIZE_MAP[size];

  const isPending = badge.status === 'Requirements Pending';
  const isRevoked = badge.status === 'Revoked';

  const stateFilter = isRevoked
    ? 'grayscale opacity-40'
    : isPending
    ? 'grayscale opacity-60 contrast-90'
    : dims.shadow;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dims.box} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={visual.src}
          alt={`${badge.name} medallion`}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          draggable={false}
          className={`w-full h-full object-contain transition-all duration-200 ease-out ${stateFilter}`}
        />
      ) : (
        <div
          className={`w-full h-full rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-primary flex items-center justify-center ${stateFilter}`}
          aria-hidden="true"
        >
          <span className={`material-symbols-outlined ${dims.icon}`}>
            {badge.icon || visual.fallbackIcon}
          </span>
        </div>
      )}
    </div>
  );
};

export default BadgeEmblem;
