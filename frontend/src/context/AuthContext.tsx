import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { setApiAccessToken } from "../api";
import { isSupabaseConfigured, supabase, supabaseConfigError } from "../lib/supabase";

export type AuthStatus = "loading" | "authenticated" | "guest" | "unauthenticated";

export interface AuthUser {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  provider: string;
}

export interface AuthActionResult {
  error: string | null;
}

export interface AuthContextValue {
  user: AuthUser | null;
  authStatus: AuthStatus;
  accessToken: string | null;
  isConfigured: boolean;
  signInWithGitHub: (includePrivateRepos: boolean) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithMagicLink: (email: string) => Promise<AuthActionResult>;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
  openLogin: () => void;
}

const GUEST_SESSION_KEY = "twintrace:guestSession";

export const AUTH_NOT_CONFIGURED_MESSAGE =
  "Auth not configured yet — add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY in frontend/.env";

function readGuestFlag(): boolean {
  try {
    return window.sessionStorage.getItem(GUEST_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function writeGuestFlag(enabled: boolean): void {
  try {
    if (enabled) {
      window.sessionStorage.setItem(GUEST_SESSION_KEY, "1");
    } else {
      window.sessionStorage.removeItem(GUEST_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

function mapSupabaseUser(sbUser: User): AuthUser {
  const meta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  const appMeta = (sbUser.app_metadata ?? {}) as Record<string, unknown>;

  const rawName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    (typeof meta.user_name === "string" && meta.user_name.trim()) ||
    (typeof meta.preferred_username === "string" && meta.preferred_username.trim()) ||
    (sbUser.email ? sbUser.email.split("@")[0] : null) ||
    null;

  const rawAvatar =
    (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) ||
    (typeof meta.picture === "string" && meta.picture.trim()) ||
    null;

  const rawProvider =
    (typeof appMeta.provider === "string" && appMeta.provider.trim()) ||
    (Array.isArray(appMeta.providers) && typeof appMeta.providers[0] === "string"
      ? appMeta.providers[0]
      : "email");

  return {
    id: sbUser.id,
    email: sbUser.email ?? null,
    name: rawName,
    avatarUrl: rawAvatar,
    provider: rawProvider,
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() => {
    if (!isSupabaseConfigured || !supabase) {
      return readGuestFlag() ? "guest" : "unauthenticated";
    }
    return "loading";
  });

  const applySession = useCallback(
    (session: Session | null, isExplicitSignOut = false) => {
      if (session?.user) {
        writeGuestFlag(false);
        const token = session.access_token ?? null;
        setApiAccessToken(token);
        setAccessToken(token);
        setUser(mapSupabaseUser(session.user));
        setAuthStatus("authenticated");
        return;
      }

      setApiAccessToken(null);
      setAccessToken(null);
      setUser(null);
      if (isExplicitSignOut) {
        writeGuestFlag(false);
        setAuthStatus("unauthenticated");
      } else {
        setAuthStatus(readGuestFlag() ? "guest" : "unauthenticated");
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setApiAccessToken(null);
      return;
    }

    let active = true;

    const failsafeTimer = window.setTimeout(() => {
      if (!active) return;
      setAuthStatus((prev) => {
        if (prev !== "loading") return prev;
        return readGuestFlag() ? "guest" : "unauthenticated";
      });
    }, 2500);

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        window.clearTimeout(failsafeTimer);
        if (error) {
          applySession(null, false);
          return;
        }
        applySession(data.session ?? null, false);
      })
      .catch(() => {
        if (!active) return;
        window.clearTimeout(failsafeTimer);
        applySession(null, false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      window.clearTimeout(failsafeTimer);
      applySession(session ?? null, event === "SIGNED_OUT");
    });

    return () => {
      active = false;
      window.clearTimeout(failsafeTimer);
      subscription.unsubscribe();
    };
  }, [applySession]);

  useEffect(() => {
    setApiAccessToken(accessToken);
  }, [accessToken]);

  const signInWithGitHub = useCallback(
    async (includePrivateRepos: boolean): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: supabaseConfigError ?? AUTH_NOT_CONFIGURED_MESSAGE };
      }
      const scopes = includePrivateRepos
        ? "read:user user:email repo"
        : "read:user user:email";
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: {
          scopes,
          redirectTo: window.location.origin,
        },
      });
      return { error: error ? error.message : null };
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: supabaseConfigError ?? AUTH_NOT_CONFIGURED_MESSAGE };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });
    return { error: error ? error.message : null };
  }, []);

  const signInWithMagicLink = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: supabaseConfigError ?? AUTH_NOT_CONFIGURED_MESSAGE };
      }
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      return { error: error ? error.message : null };
    },
    []
  );

  const continueAsGuest = useCallback(() => {
    writeGuestFlag(true);
    setApiAccessToken(null);
    setAccessToken(null);
    setUser(null);
    setAuthStatus("guest");
  }, []);

  const signOut = useCallback(async () => {
    writeGuestFlag(false);
    setApiAccessToken(null);
    setAccessToken(null);
    setUser(null);
    setAuthStatus("unauthenticated");
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network/signOut cleanup errors; local session is already cleared
      }
    }
  }, []);

  const openLogin = useCallback(() => {
    writeGuestFlag(false);
    setApiAccessToken(null);
    setAccessToken(null);
    setUser(null);
    setAuthStatus("unauthenticated");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authStatus,
      accessToken,
      isConfigured: isSupabaseConfigured,
      signInWithGitHub,
      signInWithGoogle,
      signInWithMagicLink,
      continueAsGuest,
      signOut,
      openLogin,
    }),
    [
      user,
      authStatus,
      accessToken,
      signInWithGitHub,
      signInWithGoogle,
      signInWithMagicLink,
      continueAsGuest,
      signOut,
      openLogin,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
