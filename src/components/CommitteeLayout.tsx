import React from 'react';
import { CommitteeSidebar } from './CommitteeSidebar';
import { ResponsiveShell } from './ResponsiveShell';

interface CommitteeLayoutProps {
  children: React.ReactNode;
  onRoleChanged?: () => void;
}

export const CommitteeLayout: React.FC<CommitteeLayoutProps> = ({
  children,
  onRoleChanged,
}) => (
  <ResponsiveShell sidebar={<CommitteeSidebar onRoleChanged={onRoleChanged} />}>
    {children}
  </ResponsiveShell>
);

export default CommitteeLayout;
