import React from 'react';
import { useAuth } from '../context/AuthContext';
import { WorkspaceSidebarShell, SidebarNavItem } from './WorkspaceSidebarShell';

const NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Dashboard', to: '/admin', icon: 'dashboard', exact: true },
  { label: 'Official Records', to: '/admin/records', icon: 'account_balance' },
  { label: 'Roles & Permissions', to: '/admin/roles', icon: 'admin_panel_settings' },
  { label: 'Merchants & Devices', to: '/admin/merchants', icon: 'point_of_sale' },
  { label: 'Student Roster', to: '/admin/roster', icon: 'school' },
  { label: 'System Config', to: '/admin/config', icon: 'tune' },
  { label: 'System Audits', to: '/admin/audits', icon: 'history' },
];

export const AdminSidebar: React.FC = () => {
  const { user } = useAuth();
  return (
    <WorkspaceSidebarShell
      workspaceLabel="Central Admin"
      ariaLabel="Central administrator navigation sidebar"
      navAriaLabel="Central administrator workspace"
      navItems={NAV_ITEMS}
      footerTitle="Central Administrator"
      footerCode={user?.staff_id || 'ADM/SYS/0089'}
    />
  );
};

export default AdminSidebar;
