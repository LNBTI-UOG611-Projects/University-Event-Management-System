import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { dataService } from '../services/dataService';
import { useAuth } from '../context/AuthContext';
import { WorkspaceSidebarShell, SidebarNavItem } from './WorkspaceSidebarShell';

interface CommitteeSidebarProps {
  onRoleChanged?: () => void;
}

export const CommitteeSidebar: React.FC<CommitteeSidebarProps> = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [pendingCount, setPendingCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      const proposals = await dataService.getProposalsScoped({
        role: 'committee',
        clubId: user?.club_id,
        clubName: user?.club_name,
      });
      if (!active) return;
      const pending = proposals.filter((p) =>
        ['Pending Review', 'Higher Authority', 'Revision Requested'].includes(p.status)
      ).length;
      setPendingCount(pending);
    };
    loadData();
    const unsub = dataService.subscribe(loadData, ['proposals']);
    return () => {
      active = false;
      unsub();
    };
  }, [location.pathname, user?.club_id, user?.club_name]);

  const navItems: SidebarNavItem[] = [
    { label: 'Dashboard', to: '/committee', icon: 'dashboard', exact: true },
    { label: 'Club Proposals', to: '/committee/actions', icon: 'fact_check', badge: pendingCount },
  ];

  return (
    <WorkspaceSidebarShell
      workspaceLabel="Committee Portal"
      ariaLabel="Club committee workspace"
      navAriaLabel="Club committee navigation"
      navItems={navItems}
      footerTitle="Club Committee (Advisory)"
      footerCode={user?.student_id || user?.staff_id || 'COMMITTEE'}
    />
  );
};

export default CommitteeSidebar;
