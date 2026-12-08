import React from 'react';

/** Crisp 3-bar rounded hamburger menu icon shared across desktop sidebar collapse and mobile drawer trigger. */
export const MenuToggleIcon: React.FC = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <line x1="3.5" y1="5.5" x2="20.5" y2="5.5" />
    <line x1="3.5" y1="12" x2="20.5" y2="12" />
    <line x1="3.5" y1="18.5" x2="20.5" y2="18.5" />
  </svg>
);

export default MenuToggleIcon;
