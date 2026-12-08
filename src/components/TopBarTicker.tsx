import React, { useEffect, useMemo } from 'react';
import {
  useTopBarTimeline,
  TopBarTickerItem,
  TopBarTickerTone,
} from '../context/TopBarTimelineContext';

export type { TopBarTickerItem, TopBarTickerTone };

interface TopBarTickerProps {
  /** Called when the user clicks an active notification/detail item. */
  onSelect: (item: TopBarTickerItem) => void;
}

const TONE_ICON_STYLES: Record<TopBarTickerTone, string> = {
  error: 'bg-light-error-container text-light-on-error-container',
  warning: 'bg-warning-container text-on-warning-container',
  success: 'bg-success-container text-on-success-container',
  info: 'bg-info-container text-on-info-container',
  primary: 'bg-light-secondary-container text-light-on-secondary-container',
};

const TONE_TAG_STYLES: Record<TopBarTickerTone, string> = {
  error: 'bg-light-error-container text-light-on-error-container',
  warning: 'bg-warning-container text-on-warning-container',
  success: 'bg-success-container text-on-success-container',
  info: 'bg-info-container text-on-info-container',
  primary: 'bg-light-secondary-container text-light-on-secondary-container',
};

const TONE_BAR_STYLES: Record<TopBarTickerTone, string> = {
  error: 'bg-light-error',
  warning: 'bg-warning',
  success: 'bg-success',
  info: 'bg-info',
  primary: 'bg-light-primary',
};

interface StageSlideProps {
  item: TopBarTickerItem;
  phase: 'in' | 'out';
  initialOffsetMs: number;
  paused?: boolean;
  onSelect?: (item: TopBarTickerItem) => void;
  onHoverChange?: (hovered: boolean) => void;
}

/**
 * Full-width wrapper (`absolute inset-0`) animates from -100% (left corner) -> 0% (center) -> +100% (right corner).
 * Uses exact negative `animationDelay` captured on mount so switching pages within the same role
 * resumes seamlessly mid-slide without replaying or snapping back.
 */
const StageSlide: React.FC<StageSlideProps> = ({
  item,
  phase,
  initialOffsetMs,
  paused = false,
  onSelect,
  onHoverChange,
}) => {
  const isInteractive = phase === 'in' && Boolean(onSelect);
  return (
    <div
      aria-hidden={phase === 'out'}
      style={{
        animationDelay: initialOffsetMs > 0 ? `-${initialOffsetMs}ms` : undefined,
        animationPlayState: phase === 'in' && paused ? 'paused' : 'running',
      }}
      className={`absolute inset-0 flex items-center justify-center px-sm sm:px-md ${
        phase === 'in'
          ? 'animate-stage-in-left z-10 pointer-events-none'
          : 'animate-stage-out-right z-0 pointer-events-none'
      }`}
    >
      <button
        type="button"
        tabIndex={isInteractive ? 0 : -1}
        onClick={isInteractive ? () => onSelect?.(item) : undefined}
        onMouseEnter={isInteractive ? () => onHoverChange?.(true) : undefined}
        onMouseLeave={isInteractive ? () => onHoverChange?.(false) : undefined}
        onFocus={isInteractive ? () => onHoverChange?.(true) : undefined}
        onBlur={isInteractive ? () => onHoverChange?.(false) : undefined}
        title={item.subtitle ? `${item.title} — ${item.subtitle}` : item.title}
        className={`pointer-events-auto inline-flex items-center gap-2.5 h-10 max-w-full sm:max-w-[560px] px-3 rounded-lg border-0 bg-transparent hover:bg-light-surface-container-low text-left overflow-hidden transition-colors ${
          isInteractive ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <span
          className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${TONE_ICON_STYLES[item.tone]}`}
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
        </span>

        <span
          className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[9px] font-bold uppercase tracking-wider shrink-0 leading-none ${TONE_TAG_STYLES[item.tone]}`}
        >
          {item.tag}
        </span>

        <span className="flex flex-col min-w-0 leading-tight">
          <span className="font-label text-label-md font-semibold text-light-on-surface truncate">
            {item.title}
          </span>
          {item.subtitle && (
            <span className="hidden sm:block font-body text-[11px] text-light-on-surface-variant truncate">
              {item.subtitle}
            </span>
          )}
        </span>
      </button>
    </div>
  );
};

/**
 * Full-bar sequential notification & detail renderer backed by the persistent TopBarTimelineProvider.
 * Keeps both the sliding notification and the bottom timing line continuous across every route inside a role.
 */
export const TopBarTicker: React.FC<TopBarTickerProps> = ({ onSelect }) => {
  const {
    isRoundActive,
    activeItem,
    activeSeq,
    exitingItem,
    exitingSeq,
    slidePaused,
    dwellMs,
    getActiveElapsedMs,
    getExitingElapsedMs,
    setSlidePaused,
  } = useTopBarTimeline();

  // Ensure hover-pause never stays stuck if this TopBar instance unmounts during route navigation
  useEffect(() => {
    return () => setSlidePaused(false);
  }, [setSlidePaused]);

  // Capture exact elapsed ms ONCE per slide sequence so CSS resumes smoothly without jitter on remount
  const activeOffsetMs = useMemo(
    () => (activeItem ? getActiveElapsedMs() : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSeq, activeItem?.id]
  );

  const exitingOffsetMs = useMemo(
    () => (exitingItem ? getExitingElapsedMs() : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exitingSeq, exitingItem?.id]
  );

  if (!isRoundActive && !exitingItem) return null;

  return (
    <>
      <div
        role="region"
        aria-label="Live notifications and workspace highlights"
        aria-live="polite"
        className="topbar-stage-mask absolute inset-y-0 left-12 md:left-3 right-[78px] sm:right-[88px] overflow-hidden pointer-events-none z-10"
      >
        {exitingItem && (
          <StageSlide
            key={`out-${exitingSeq}-${exitingItem.id}`}
            item={exitingItem}
            phase="out"
            initialOffsetMs={exitingOffsetMs}
          />
        )}
        {activeItem && (
          <StageSlide
            key={`in-${activeSeq}-${activeItem.id}`}
            item={activeItem}
            phase="in"
            initialOffsetMs={activeOffsetMs}
            paused={slidePaused}
            onSelect={onSelect}
            onHoverChange={setSlidePaused}
          />
        )}
      </div>

      {/* Synchronized bottom timing line anchored to the actual TopBar, continuous across routes */}
      {activeItem && (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] overflow-hidden pointer-events-none z-30"
        >
          <span
            key={`bar-${activeSeq}-${activeItem.id}`}
            className={`block w-full h-full animate-stage-progress ${TONE_BAR_STYLES[activeItem.tone]}`}
            style={{
              animationDuration: `${dwellMs}ms`,
              animationDelay: activeOffsetMs > 0 ? `-${activeOffsetMs}ms` : undefined,
              animationPlayState: slidePaused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </>
  );
};

export default TopBarTicker;
