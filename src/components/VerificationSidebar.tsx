import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { WorkspaceSidebarShell, SidebarNavItem } from './WorkspaceSidebarShell';

export const VerificationSidebar: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [pendingCount, setPendingCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const loadPending = () => {
      dataService.getExternalVerifications().then((items) => {
        if (active) {
          setPendingCount(items.filter((v) => v.status === 'Pending Verification').length);
        }
      });
    };
    loadPending();
    const unsub = dataService.subscribe(loadPending, ['proposals']);
    return () => {
      active = false;
      unsub();
    };
  }, [location.pathname]);

  const navItems: SidebarNavItem[] = [
    { label: 'Evidence Queue', to: '/verification', icon: 'verified', exact: true, badge: pendingCount },
    { label: 'Verification History', to: '/verification/history', icon: 'history' },
  ];

  return (
    <WorkspaceSidebarShell
      workspaceLabel="Verification Staff"
      ariaLabel="External verification navigation sidebar"
      navAriaLabel="External verification workspace"
      navItems={navItems}
      footerTitle="External Evidence Unit"
      footerCode={user?.staff_id || 'STAFF/VER/0011'}
    />
  );
};

export default VerificationSidebar;
