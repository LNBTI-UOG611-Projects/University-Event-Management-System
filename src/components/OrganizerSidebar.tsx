import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { clubNamesMatch } from '../utils/governance';
import { WorkspaceSidebarShell, SidebarNavItem } from './WorkspaceSidebarShell';

export const OrganizerSidebar: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [pendingProposalsCount, setPendingProposalsCount] = useState<number | undefined>(undefined);
  const [pendingRegistrationsCount, setPendingRegistrationsCount] = useState<number | undefined>(undefined);
  const [pendingRefundsCount, setPendingRefundsCount] = useState<number | undefined>(undefined);
  const [pendingMembersCount, setPendingMembersCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const fetchCounts = async () => {
      try {
        const [proposals, events, registrations, refunds, members] = await Promise.all([
          dataService.getProposalsScoped({
            role: 'organizer',
            clubId: user?.club_id,
            clubName: user?.club_name,
          }),
          dataService.getAllEventsForManagement(),
          dataService.getRegistrations(),
          dataService.getRefundRequests(),
          dataService.getClubMembers(user?.club_id || 'club-sports'),
        ]);
        if (!active) return;

        // Only count proposals requiring direct organizer action (revisions, rejections, or ready to publish)
        const actionableProposals = proposals.filter(
          (p) => p.status === 'Revision Requested' || p.status === 'Rejected' || p.status === 'Approved'
        ).length;
        setPendingProposalsCount(actionableProposals);

        const clubEventIds = new Set(
          events
            .filter(
              (e) =>
                (!user?.club_id && !user?.club_name) ||
                (user?.club_id && e.club_id === user.club_id) ||
                (user?.club_name && clubNamesMatch(e.club_name, user.club_name))
            )
            .map((e) => e.id)
        );

        setPendingRegistrationsCount(
          registrations.filter(
            (r) => r.status === 'pending' && (clubEventIds.size === 0 || clubEventIds.has(r.event_id))
          ).length
        );
        setPendingRefundsCount(
          refunds.filter(
            (r) =>
              (r.status === 'Requested' || r.status === 'Under Review') &&
              ((!user?.club_id && !user?.club_name) ||
                (r.event_id && clubEventIds.has(r.event_id)) ||
                (user?.club_name && clubNamesMatch(r.club_name, user.club_name)))
          ).length
        );
        setPendingMembersCount(members.filter((m) => m.status === 'Pending').length);
      } catch (err) {
        console.warn('Sidebar counts error:', err);
      }
    };
    fetchCounts();
    const unsub = dataService.subscribe(fetchCounts, ['proposals', 'events', 'registrations', 'finance', 'clubs']);
    return () => {
      active = false;
      unsub();
    };
  }, [location.pathname, user?.club_id, user?.club_name]);

  const navItems: SidebarNavItem[] = [
    { label: 'Dashboard', to: '/organizer', icon: 'dashboard', exact: true },
    { label: 'Proposals', to: '/organizer/proposals', icon: 'description', badge: pendingProposalsCount },
    { label: 'Events', to: '/organizer/events', icon: 'event' },
    { label: 'Registrations', to: '/organizer/registrations', icon: 'how_to_reg', badge: pendingRegistrationsCount },
    { label: 'QR Attendance', to: '/organizer/attendance', icon: 'qr_code_scanner' },
    { label: 'Refunds & Finance', to: '/organizer/refunds', icon: 'payments', badge: pendingRefundsCount },
    { label: 'Club & Members', to: '/organizer/members', icon: 'groups', badge: pendingMembersCount },
  ];

  return (
    <WorkspaceSidebarShell
      workspaceLabel={user?.club_name || 'Club Organizer'}
      ariaLabel="Organizer navigation sidebar"
      navAriaLabel="Club organizer workspace"
      navItems={navItems}
      footerTitle="Authorized Organizer"
      footerCode={user?.student_id || user?.email || 'Officer ID'}
    />
  );
};

export default OrganizerSidebar;
