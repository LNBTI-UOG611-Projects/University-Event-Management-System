import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/AdminLayout';
import { ListSkeleton } from '../../components/LoadingSkeleton';
import {
  OfficialClubRecord,
  QRScannerDevice,
  PaymentMerchant,
  StudentRosterEntry,
  SupportRequestItem,
  AuditLog,
} from '../../types';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { formatTimeGreeting } from '../../utils/greeting';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const [clubs, setClubs] = useState<OfficialClubRecord[]>([]);
  const [devices, setDevices] = useState<QRScannerDevice[]>([]);
  const [merchants, setMerchants] = useState<PaymentMerchant[]>([]);
  const [roster, setRoster] = useState<StudentRosterEntry[]>([]);
  const [tickets, setTickets] = useState<SupportRequestItem[]>([]);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadMetrics = async () => {
      try {
        const [c, d, m, r, t, a] = await Promise.all([
          dataService.getOfficialClubs(),
          dataService.getQRDevices(),
          dataService.getPaymentMerchants(),
          dataService.getStudentRoster(),
          dataService.getSupportRequests(),
          dataService.getAuditLogs(),
        ]);
        setClubs(c);
        setDevices(d);
        setMerchants(m);
        setRoster(r);
        setTickets(t);
        setAudits(a);
      } finally {
        setLoading(false);
      }
    };
    loadMetrics();
  }, []);

  const authorizedDevices = devices.filter((d) => d.status === 'Authorized').length;
  const activeClubs = clubs.filter((c) => c.status === 'Active').length;
  const verifiedStudents = roster.filter((r) => r.status === 'Verified').length;
  const openTickets = tickets.filter((t) => t.status === 'Open').length;

  return (
    <AdminLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              System Administration · {user?.staff_id || 'STAFF/ADM/0003'}
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface m-0">
              {formatTimeGreeting(user?.name, 'Administrator')}
            </h1>
          </div>
          <div className="flex items-center gap-sm flex-wrap">
            <Link
              to="/admin/roles"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md no-underline hover:bg-light-surface-container-low transition-colors"
            >
              <span>Roles &amp; access</span>
            </Link>
            {openTickets > 0 && (
              <Link
                to="/admin/config?tab=support"
                className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md no-underline hover:bg-light-surface-container-low transition-colors"
              >
                <span>{openTickets} open {openTickets === 1 ? 'ticket' : 'tickets'}</span>
              </Link>
            )}
            <Link
              to="/admin/config"
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md no-underline hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">tune</span>
              <span>System config</span>
            </Link>
          </div>
        </header>

        {/* Compact Segmented System Summary */}
        <section
          aria-label="System summary"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant overflow-hidden"
        >
          <Link
            to="/admin/records"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Chartered clubs</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {clubs.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              {activeClubs} active
            </span>
          </Link>

          <Link
            to="/admin/merchants"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">QR scanners</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {authorizedDevices}/{devices.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              {merchants.length} gateways
            </span>
          </Link>

          <Link
            to="/admin/roster"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Student roster</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {roster.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-on-surface-variant">
              {verifiedStudents} verified
            </span>
          </Link>

          <Link
            to="/admin/audits"
            className="px-lg py-md flex items-center justify-between gap-sm no-underline hover:bg-light-surface-container-low/60 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">Audit entries</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {audits.length}
              </span>
            </div>
            <span className="font-label text-label-xs text-light-primary">View log →</span>
          </Link>
        </section>

        {/* Recent Activity Stream */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-lg py-md border-b border-light-outline-variant flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
              Recent activity
            </h2>
            <Link to="/admin/audits" className="font-label text-label-md text-light-primary no-underline hover:underline">
              Full audit log →
            </Link>
          </div>

          <div className="divide-y divide-light-outline-variant">
            {loading ? (
              <div className="p-md">
                <ListSkeleton rows={4} />
              </div>
            ) : audits.length === 0 ? (
              <div className="p-xl text-center text-light-on-surface-variant font-body text-body-sm">
                No audit entries recorded yet.
              </div>
            ) : (
              audits.slice(0, 8).map((log) => (
                <div key={log.id} className="px-lg py-md flex flex-col sm:flex-row sm:items-center justify-between gap-xs">
                  <div className="min-w-0">
                    <span className="font-title text-title-sm text-light-on-surface block">
                      {log.action}
                    </span>
                    <span className="font-body text-body-xs text-light-on-surface-variant">
                      {log.actor} · <code className="font-mono text-mono-xs">{log.target}</code>
                    </span>
                  </div>
                  <span className="font-mono text-mono-xs text-light-on-surface-variant whitespace-nowrap shrink-0">
                    {log.timestamp}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </AdminLayout>
  );
};

export default AdminDashboard;
