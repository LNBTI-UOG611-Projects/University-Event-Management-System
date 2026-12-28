import React from 'react';
import { OrganizerSidebar } from './OrganizerSidebar';
import { ResponsiveShell } from './ResponsiveShell';

interface OrganizerLayoutProps {
  children: React.ReactNode;
}

export const OrganizerLayout: React.FC<OrganizerLayoutProps> = ({ children }) => (
  <ResponsiveShell sidebar={<OrganizerSidebar />}>{children}</ResponsiveShell>
);

export default OrganizerLayout;
