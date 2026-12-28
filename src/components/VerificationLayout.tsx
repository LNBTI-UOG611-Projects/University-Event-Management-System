import React from 'react';
import { VerificationSidebar } from './VerificationSidebar';
import { ResponsiveShell } from './ResponsiveShell';

interface VerificationLayoutProps {
  children: React.ReactNode;
}

export const VerificationLayout: React.FC<VerificationLayoutProps> = ({ children }) => (
  <ResponsiveShell sidebar={<VerificationSidebar />}>{children}</ResponsiveShell>
);

export default VerificationLayout;
