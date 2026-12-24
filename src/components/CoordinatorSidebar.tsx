import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { isClubAssignedToCoordinator } from '../utils/governance';
import { WorkspaceSidebarShell, SidebarNavItem } from './WorkspaceSidebarShell';

export const CoordinatorSidebar: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [pendingReviewCount, setPendingReviewCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const fetchCounts = async () => {
      try {
        const [proposals, official] = await Promise.all([
          dataService.getProposals(),
          dataService.getOfficialClubs(),
        ]);
        if (!active) return;
        const mine = official
          .filter((c) => (c.coordinator || '').toLowerCase() === (user?.name || '').toLowerCase())
          .map((c) => c.name);
        const scoped =
          mine.length === 0
            ? proposals
            : proposals.filter((p) => isClubAssignedToCoordinator(p.club_name, mine));
        const pending = scoped.filter((p) => p.status === 'Pending Review').length;
        setPendingReviewCount(pending);
      } catch (err) {
        console.warn('CoordinatorSidebar count error:', err);
      }
    };
    fetchCounts();
    const unsub = dataService.subscribe(fetchCounts, ['proposals', 'admin']);
    return () => {
      active = false;
      unsub();
    };
  }, [location.pathname, user?.name]);

  const navItems: SidebarNavItem[] = [
    { label: 'Dashboard', to: '/coordinator', icon: 'dashboard', exact: true },
    { label: 'Review Queue', to: '/coordinator/proposals', icon: 'rate_review', badge: pendingReviewCount },
    { label: 'Assigned Clubs', to: '/coordinator/clubs', icon: 'diversity_3' },
  ];

  return (
    <WorkspaceSidebarShell
      workspaceLabel="Lecturer Coordinator"
      ariaLabel="Coordinator navigation sidebar"
      navAriaLabel="Lecturer coordinator workspace"
      navItems={navItems}
      footerTitle="Assigned Coordinator"
      footerCode={user?.staff_id || 'STAFF/ENG/0042'}
    />
  );
};

export default CoordinatorSidebar;
