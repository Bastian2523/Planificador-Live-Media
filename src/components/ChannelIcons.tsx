import React from 'react';
import { AccountId, SocialNetwork } from '../types/schedule';

interface NetworkIconProps {
  network: SocialNetwork;
  className?: string;
}

export const NetworkIcon: React.FC<NetworkIconProps> = ({
  network,
  className = 'w-3.5 h-3.5',
}) => {
  if (network === 'tiktok') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={className}
      >
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07Z" />
      </svg>
    );
  }

  if (network === 'instagram') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M13.5 21v-7.5h2.55l.38-3H13.5V8.6c0-.87.24-1.46 1.49-1.46h1.59V4.46c-.28-.04-1.22-.12-2.32-.12-2.3 0-3.88 1.4-3.88 3.98v2.18H7.8v3h2.58V21h3.12Z" />
    </svg>
  );
};

export function getAccountStyles(account: AccountId) {
  if (account === 'casalinda') {
    return {
      text: 'text-rose-700 dark:text-rose-300',
      subtleBg: 'bg-rose-50/80 dark:bg-rose-500/15',
      hoverBg: 'hover:bg-rose-50 dark:hover:bg-rose-500/25',
      border: 'border-rose-200 dark:border-rose-400/35',
      activeBorder: 'border-rose-600 dark:border-rose-400',
      solidBg: 'bg-rose-700 dark:bg-rose-500',
      mutedText: 'text-rose-800/80 dark:text-rose-200/85',
    };
  }
  return {
    text: 'text-aqua-700 dark:text-aqua-400',
    subtleBg: 'bg-aqua-50/80 dark:bg-aqua-400/14',
    hoverBg: 'hover:bg-aqua-50 dark:hover:bg-aqua-400/24',
    border: 'border-aqua-200 dark:border-aqua-400/35',
    activeBorder: 'border-aqua-600 dark:border-aqua-400',
    solidBg: 'bg-aqua-600 dark:bg-aqua-400',
    mutedText: 'text-aqua-800/85 dark:text-aqua-200/85',
  };
}
