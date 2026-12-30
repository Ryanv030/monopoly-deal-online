import { create } from 'zustand';
import { rememberEntry } from '../utils/entry';
import { trafficLabel } from '../../../shared/traffic';
import type { AuthUser } from '../../../shared/types';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
const ENV_GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || null;
const TOKEN_KEY = 'monopoly-deal-auth-token';

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage can be blocked; keep session in memory for this visit
  }
}

interface AuthStore {
  user: AuthUser | null;
  token: string | null;
  googleClientId: string | null;
  whatsappEnabled: boolean;
  initialized: boolean;
  signingIn: boolean;
  error: string | null;

  init: () => Promise<void>;
  signInWithGoogle: (credential: string) => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<boolean>;
  refreshUser: () => Promise<void>;
  signOut: () => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  token: readStoredToken(),
  googleClientId: ENV_GOOGLE_CLIENT_ID,
  whatsappEnabled: false,
  initialized: false,
  signingIn: false,
  error: null,

  init: async () => {
    if (get().initialized) return;
    const token = get().token;

    const entry = trafficLabel(window.location.pathname, window.location.origin, document.referrer);
    if (entry) rememberEntry(entry);
    const configPromise = fetch(`${BACKEND_URL}/auth/config${entry ? '?entry=' + entry : ''}`)
      .then(res => res.ok ? res.json() : null)
      .catch(() => null);

    const mePromise = token
      ? fetch(`${BACKEND_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then(async res => {
            if (res.status === 401) {
              writeStoredToken(null);
              return { expired: true as const, user: null };
            }
            if (!res.ok) return { expired: false as const, user: null };
            const data = (await res.json()) as { user?: AuthUser | null };
            return { expired: false as const, user: data.user ?? null };
          })
          .catch(() => ({ expired: false as const, user: null }))
      : Promise.resolve({ expired: false as const, user: null });

    const [config, me] = await Promise.all([configPromise, mePromise]);

    set(state => ({
      googleClientId: state.googleClientId ?? config?.googleClientId ?? null,
      whatsappEnabled: config?.whatsappEnabled === true,
      // Do not clobber a user who signed in while init was in flight
      user: state.user ?? me.user,
      token: me.expired && state.token === token ? null : state.token,
      initialized: true,
    }));
  },

  signInWithGoogle: async (credential: string) => {
    set({ signingIn: true, error: null });
    try {
      const res = await fetch(`${BACKEND_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Could not sign in with Google');
      }
      writeStoredToken(data.token);
      set({ token: data.token, user: data.user, signingIn: false, error: null });
    } catch (error) {
      set({
        signingIn: false,
        error: error instanceof Error ? error.message : 'Could not sign in with Google',
      });
    }
  },

  updateDisplayName: async (displayName: string) => {
    const { token } = get();
    if (!token) return false;
    try {
      const res = await fetch(`${BACKEND_URL}/auth/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ displayName }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        set({ error: data.error || 'Could not save your name' });
        return false;
      }
      set({ user: data.user, error: null });
      return true;
    } catch {
      set({ error: 'Could not save your name' });
      return false;
    }
  },

  refreshUser: async () => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${BACKEND_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        writeStoredToken(null);
        set({ token: null, user: null });
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { user?: AuthUser | null };
      if (data.user) set({ user: data.user });
    } catch {
      // Ignore transient refresh failures
    }
  },

  signOut: () => {
    writeStoredToken(null);
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch {
      // GIS script may not be loaded
    }
    set({ token: null, user: null, error: null });
  },

  clearError: () => set({ error: null }),
}));
