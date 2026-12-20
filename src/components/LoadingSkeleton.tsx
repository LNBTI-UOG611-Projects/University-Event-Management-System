import React from 'react';

interface CardGridSkeletonProps {
  count?: number;
  columns?: 2 | 3;
  hasMedia?: boolean;
}

export const CardGridSkeleton: React.FC<CardGridSkeletonProps> = ({
  count = 6,
  columns = 3,
  hasMedia = true,
}) => {
  const gridCols =
    columns === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className={`grid ${gridCols} gap-lg`} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col"
        >
          {hasMedia && <div className="h-36 bg-light-surface-container-low" />}
          <div className="p-lg flex flex-col gap-sm">
            <div className="h-3 w-24 rounded bg-light-surface-container-low" />
            <div className="h-4 w-3/4 rounded bg-light-surface-container" />
            <div className="h-3 w-1/2 rounded bg-light-surface-container-low" />
            <div className="pt-sm mt-xs border-t border-light-outline-variant flex items-center justify-between">
              <div className="h-3 w-16 rounded bg-light-surface-container-low" />
              <div className="h-7 w-20 rounded bg-light-surface-container-low" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

export const TableSkeleton: React.FC<TableSkeletonProps> = ({ rows = 5, columns = 5 }) => (
  <div
    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden divide-y divide-light-outline-variant"
    aria-busy="true"
    aria-label="Loading table"
  >
    <div className="px-lg py-sm bg-light-surface-container-low/60 flex gap-lg">
      {Array.from({ length: columns }).map((_, c) => (
        <div key={c} className="h-3 flex-1 max-w-[120px] rounded bg-light-surface-container" />
      ))}
    </div>
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="px-lg py-md flex items-center gap-lg">
        {Array.from({ length: columns }).map((_, c) => (
          <div
            key={c}
            className={`h-3.5 flex-1 rounded ${
              c === 0 ? 'max-w-[100px] bg-light-surface-container' : 'bg-light-surface-container-low'
            }`}
          />
        ))}
      </div>
    ))}
  </div>
);

interface ListSkeletonProps {
  rows?: number;
}

export const ListSkeleton: React.FC<ListSkeletonProps> = ({ rows = 4 }) => (
  <div
    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden divide-y divide-light-outline-variant"
    aria-busy="true"
    aria-label="Loading list"
  >
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="px-lg py-md flex items-center justify-between gap-md">
        <div className="flex flex-col gap-xs flex-1">
          <div className="h-3 w-28 rounded bg-light-surface-container-low" />
          <div className="h-4 w-2/3 max-w-sm rounded bg-light-surface-container" />
          <div className="h-3 w-1/2 max-w-xs rounded bg-light-surface-container-low" />
        </div>
        <div className="h-7 w-20 rounded bg-light-surface-container-low shrink-0" />
      </div>
    ))}
  </div>
);
