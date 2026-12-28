import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { WorkspaceSidebarShell, SidebarNavItem } from './WorkspaceSidebarShell';

interface SidebarProps {
  registrationCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ registrationCount }) => {
  const location = useLocation();
  const { user } = useAuth();
  const [activeRegCount, setActiveRegCount] = useState<number | undefined>(undefined);
  const [pendingPayCount, setPendingPayCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const loadCounts = async () => {
      try {
        const [regs, txs] = await Promise.all([
          dataService.getRegistrations({ userId: user?.id, userEmail: user?.email }),
          dataService.getPayments(user?.id),
        ]);
        if (!active) return;
        setActiveRegCount(
          regs.filter((r) => r.status !== 'cancelled' && r.status !== 'rejected').length
        );
        const holdRegs = regs.filter((r) => r.status === 'payment_pending').length;
        const pendingTxs = txs.filter((t) => t.status === 'Pending').length;
        setPendingPayCount(Math.max(holdRegs, pendingTxs));
      } catch (err) {
        console.warn('Sidebar count error:', err);
      }
    };
    loadCounts();
    const unsub = dataService.subscribe(loadCounts, ['registrations', 'finance']);
    return () => {
      active = false;
      unsub();
    };
  }, [user?.id, user?.email, location.pathname]);

  const resolvedRegBadge = registrationCount ?? activeRegCount;

  const navItems: SidebarNavItem[] = [
    { to: '/home', label: 'Home', icon: 'home' },
    { to: '/events', label: 'Explore Events', icon: 'explore' },
    { to: '/calendar', label: 'Calendar', icon: 'calendar_month' },
    { to: '/my-registrations', label: 'My Registrations', icon: 'confirmation_number', badge: resolvedRegBadge },
    { to: '/clubs', label: 'Clubs', icon: 'groups' },
    { to: '/payment', label: 'Payments', icon: 'receipt_long', badge: pendingPayCount },
    { to: '/refund-status', label: 'Refunds', icon: 'currency_exchange' },
    { to: '/my-badges', label: 'Badges', icon: 'workspace_premium' },
    { to: '/my-profile', label: 'Profile', icon: 'person' },
  ];

  return (
    <WorkspaceSidebarShell
      workspaceLabel="Student Portal"
      ariaLabel="Student navigation sidebar"
      navAriaLabel="Student workspace"
      navItems={navItems}
      brandTo="/home"
      footerTitle="Academic Term 2026"
      footerCode={user?.student_id || user?.email || 'Verified Student'}
    />
  );
};

export default Sidebar;
