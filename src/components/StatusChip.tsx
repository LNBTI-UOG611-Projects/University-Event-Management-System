import React from 'react';
import { StatusType } from '../types';

interface StatusChipProps {
  label: string;
  status?: StatusType | string;
  className?: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({ label, status, className = '' }) => {
  const key = (status || label || '').trim().toLowerCase();
  let colorClasses = 'bg-light-surface-container text-light-on-surface-variant';

  switch (key) {
    case 'published':
    case 'confirmed':
    case 'checked_in':
    case 'checked in':
    case 'active':
    case 'active member':
    case 'approved':
    case 'approved & published':
    case 'issued':
    case 'verified':
    case 'settled':
    case 'completed':
    case 'authorized':
    case 'resolved':
    case 'endorsed':
    case 'success':
    case 'successful':
      colorClasses = 'bg-success-container text-on-success-container';
      break;
    case 'warning':
    case 'pending':
    case 'payment_pending':
    case 'payment pending':
    case 'application sent':
    case 'charter pending':
    case 'revision requested':
    case 'returned':
    case 'requested':
    case 'under review':
    case 'processing':
    case 'pending verification':
    case 'requirements pending':
    case 'open':
    case 'waitlisted':
    case 'almost full':
      colorClasses = 'bg-warning-container text-on-warning-container';
      break;
    case 'info':
    case 'following':
    case 'pending review':
    case 'higher authority':
    case 'in review':
    case 'assigned':
    case 'refund completed':
      colorClasses = 'bg-info-container text-on-info-container';
      break;
    case 'error':
    case 'cancelled':
    case 'rejected':
    case 'revoked':
    case 'suspended':
    case 'hidden by moderator':
    case 'flagged invalid':
    case 'full':
      colorClasses = 'bg-light-error-container text-light-on-error-container';
      break;
    case 'closed':
    case 'expired':
    case 'draft':
    case 'not joined':
    case 'neutral':
    default:
      colorClasses = 'bg-light-surface-container text-light-on-surface-variant';
      break;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-label-sm font-label whitespace-nowrap ${colorClasses} ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-75 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export default StatusChip;
