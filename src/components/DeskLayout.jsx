'use client';

import React from 'react';
import DeskGate from './DeskGate';
import WorkspaceShell from './WorkspaceShell';
import { useAuth } from '../context/AuthContext';
import { getDeskNav } from '../config/workspace-nav';
import { ROLE_LABELS } from '@/lib/roles';

const DeskShell = ({ children, ...pageProps }) => {
  const { isAdmin, canModerate, userProfile } = useAuth();
  const role = userProfile?.editorialTitle
    || ROLE_LABELS[userProfile?.role]
    || 'Newsroom';
  return (
    <WorkspaceShell workspace="desk" sections={getDeskNav({ isAdmin, canModerate })} {...pageProps}>
      <p className="mb-4 text-xs uppercase tracking-wide text-gray-500">Signed in as {role}</p>
      {children}
    </WorkspaceShell>
  );
};

const DeskLayout = ({ children, title, description, actions, maxWidth = 'max-w-5xl' }) => (
  <DeskGate>
    <DeskShell title={title} description={description} actions={actions} maxWidth={maxWidth}>
      {children}
    </DeskShell>
  </DeskGate>
);

export default DeskLayout;
