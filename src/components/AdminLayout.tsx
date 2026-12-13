import React from 'react';
import { AdminSidebar } from './AdminSidebar';
import { ResponsiveShell } from './ResponsiveShell';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => (
  <ResponsiveShell sidebar={<AdminSidebar />}>{children}</ResponsiveShell>
);

export default AdminLayout;
