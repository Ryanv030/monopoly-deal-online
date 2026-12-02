import { useEffect, useRef, useState } from 'react';

const GIS_SRC = 'https://accounts.google.com/gsi/client';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
      logo_alignment?: 'left' | 'center';
    },
  ) => void;
  disableAutoSelect: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

let gisLoadPromise: Promise<GoogleAccountsId> | null = null;

function loadGoogleIdentity(): Promise<GoogleAccountsId> {
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
    const finish = () => {
      if (window.google?.accounts?.id) resolve(window.google.accounts.id);
      else reject(new Error('Google Sign-In did not initialize'));
    };
    const fail = () => {
      gisLoadPromise = null;
      reject(new Error('Could not load Google Sign-In'));
    };

    if (existing) {
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener('error', fail, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

interface GoogleSignInButtonProps {
  clientId: string;
  onCredential: (credential: string) => void;
  disabled?: boolean;
}

/**
 * Official Google Identity Services sign-in button. Loads Google's script on
 * demand so guest sessions do zero extra work when Google sign-in isn't set up.
 */
export default function GoogleSignInButton({ clientId, onCredential, disabled }: GoogleSignInButtonProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadFailed(false);

    loadGoogleIdentity()
      .then(id => {
        if (cancelled || !hostRef.current) return;
        id.initialize({
          client_id: clientId,
          callback: response => {
            if (response.credential) callbackRef.current(response.credential);
          },
          auto_select: false,
        });
        hostRef.current.innerHTML = '';
        const measured = Math.round(hostRef.current.getBoundingClientRect().width);
        const width = Math.min(400, Math.max(220, measured || 340));
        id.renderButton(hostRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width,
        });
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (loadFailed) {
    return (
      <p className="lp-hint">Google sign-in couldn't load right now. You can still play as a guest above.</p>
    );
  }

  return (
    <div className={`lp-google-slot ${disabled ? 'is-busy' : ''}`} aria-busy={disabled || undefined}>
      <div ref={hostRef} className="lp-google-btn" />
    </div>
  );
}
