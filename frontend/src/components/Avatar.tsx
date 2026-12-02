import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  className?: string;
  children?: ReactNode;
}

/**
 * Circular player avatar: shows a Google profile picture when available and
 * falls back cleanly to the player's first initial.
 */
export default function Avatar({ name, avatarUrl, className = '', children }: AvatarProps) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [avatarUrl]);

  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const showPhoto = !!avatarUrl && !broken;

  return (
    <span className={className} aria-hidden="true">
      {showPhoto ? (
        <img
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="av-img"
          onError={() => setBroken(true)}
        />
      ) : (
        initial
      )}
      {children}
    </span>
  );
}
