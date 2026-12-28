import React from 'react';
import { AuthoritySidebar } from './AuthoritySidebar';
import { ResponsiveShell } from './ResponsiveShell';

interface AuthorityLayoutProps {
  children: React.ReactNode;
}

export const AuthorityLayout: React.FC<AuthorityLayoutProps> = ({ children }) => (
  <ResponsiveShell sidebar={<AuthoritySidebar />}>{children}</ResponsiveShell>
);

export default AuthorityLayout;
