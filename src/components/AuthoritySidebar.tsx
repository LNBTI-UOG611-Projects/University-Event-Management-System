import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { unanimityProgress } from '../utils/governance';
import { WorkspaceSidebarShell, SidebarNavItem } from './WorkspaceSidebarShell';

export const AuthoritySidebar: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [pendingCount, setPendingCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const fetchCount = async () => {
      const proposals = await dataService.getProposals();
      if (!active) return;
      const dept = (user?.department || '').toLowerCase();
      const count = proposals.filter((p) => {
        if (p.status !== 'Higher Authority') return false;
        const prog = unanimityProgress(p);
        if (prog.required === 0) return true;
        if (!dept) return prog.pending.length > 0;
        return prog.pending.some(
          (seat) => seat.toLowerCase().includes(dept) || dept.includes(seat.toLowerCase())
        );
      }).length;
      setPendingCount(count);
    };
    fetchCount();
    const unsub = dataService.subscribe(fetchCount, ['proposals']);
    return () => {
      active = false;
      unsub();
    };
  }, [location.pathname, user?.department]);

  const navItems: SidebarNavItem[] = [
    { label: 'Dashboard', to: '/authority', icon: 'dashboard', exact: true },
    { label: 'Approval Stages', to: '/authority/stages', icon: 'verified_user', badge: pendingCount },
    { label: 'Decision History', to: '/authority/history', icon: 'history' },
  ];

  return (
    <WorkspaceSidebarShell
      workspaceLabel="University Authority"
      ariaLabel="Higher university authority workspace"
      navAriaLabel="Higher university authority workspace"
      navItems={navItems}
      footerTitle="Higher University Authority"
      footerCode={user?.staff_id || 'AUTH/DSA/001'}
    />
  );
};

export default AuthoritySidebar;
