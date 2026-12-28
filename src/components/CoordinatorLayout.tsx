import React from 'react';
import { CoordinatorSidebar } from './CoordinatorSidebar';
import { ResponsiveShell } from './ResponsiveShell';

interface CoordinatorLayoutProps {
  children: React.ReactNode;
}

export const CoordinatorLayout: React.FC<CoordinatorLayoutProps> = ({ children }) => (
  <ResponsiveShell sidebar={<CoordinatorSidebar />}>{children}</ResponsiveShell>
);

export default CoordinatorLayout;
