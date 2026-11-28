import type { ReactNode } from 'react';

/** The tip jar. One Ko-fi page for all the projects. */
export const TIP_URL = 'https://ko-fi.com/ryanv030';

export default function TipLink({ children = 'Buy me a coffee', className = '' }: { children?: ReactNode; className?: string }) {
  return (
    <a href={TIP_URL} target="_blank" rel="noreferrer" className={`tip-link ${className}`}>
      <svg className="tip-cup" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <path d="M3 7h11v4.5A4.5 4.5 0 0 1 9.5 16h-2A4.5 4.5 0 0 1 3 11.5V7Z" fill="currentColor" />
        <path d="M14 8.5h1.25a2.25 2.25 0 0 1 0 4.5H14" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M6.5 2.5c-.6.8.6 1.5 0 2.5M9.5 2.5c-.6.8.6 1.5 0 2.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
      {children}
    </a>
  );
}
