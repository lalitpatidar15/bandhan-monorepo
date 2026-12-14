import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { AuthUser } from '@/types/auth';

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  isInitialized: boolean;
}

const initialState: AuthState = {
  user: null,
  token: null,
  isInitialized: false,
};

function isValidStoredToken(token: string) {
  try {
    const encoded = token.split(".")[1];
    if (!encoded) return false;
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(encoded.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded));
    return !payload.exp || payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

function userFromToken(token: string): AuthUser | null {
  try {
    const encoded = token.split(".")[1];
    if (!encoded) return null;
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(encoded.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded));
    const id = payload.id || payload._id || payload.userId || payload.sub;
    if (!id) return null;
    return { id: String(id), name: String(payload.name || payload.fullName || payload.email || 'Bandhan user'), email: payload.email ? String(payload.email) : undefined, role: payload.role ? String(payload.role) : 'user' };
  } catch { return null; }
}

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false;
  const user = value as Partial<AuthUser>;
  return typeof user.id === 'string' && user.id.length > 0 && typeof user.name === 'string' && user.name.length > 0;
}

function readCookieToken(): string | null {
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("bandhan_user_token="));
  if (!cookie) return null;

  try {
    return decodeURIComponent(cookie.slice("bandhan_user_token=".length));
  } catch {
    return null;
  }
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, action: PayloadAction<{ user: AuthUser; token: string | null }>) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      if (typeof window !== 'undefined') {
        localStorage.setItem('auth_token', action.payload.token ?? '');
        localStorage.setItem('auth_user', JSON.stringify(action.payload.user));
        if (action.payload.token) {
          const secure = window.location.protocol === 'https:' ? '; Secure' : '';
          document.cookie = `bandhan_user_token=${encodeURIComponent(action.payload.token)}; Path=/; Max-Age=${7 * 24 * 60 * 60}; SameSite=Lax${secure}`;
        }
      }
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
      if (typeof window !== 'undefined') {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
        document.cookie = 'bandhan_user_token=; Path=/; Max-Age=0; SameSite=Lax';
      }
    },
    initializeAuth: (state) => {
      if (typeof window !== 'undefined') {
        const storedToken = localStorage.getItem('auth_token');
        const token = [storedToken, readCookieToken()].find(
          (candidate): candidate is string => Boolean(candidate && isValidStoredToken(candidate)),
        );
        if (token) {
          try {
            let cachedUser: unknown = null;
            const storedUser = localStorage.getItem('auth_user');
            if (storedUser) {
              try {
                cachedUser = JSON.parse(storedUser);
              } catch {
                cachedUser = null;
              }
            }
            const user = isAuthUser(cachedUser) ? cachedUser : userFromToken(token);
            if (!isAuthUser(user)) throw new Error('Session is missing user information');

            state.token = token;
            state.user = user;
            localStorage.setItem('auth_token', token);
            localStorage.setItem('auth_user', JSON.stringify(state.user));
            const secure = window.location.protocol === 'https:' ? '; Secure' : '';
            document.cookie = `bandhan_user_token=${encodeURIComponent(token)}; Path=/; Max-Age=${7 * 24 * 60 * 60}; SameSite=Lax${secure}`;
          } catch {
            state.token = null;
            state.user = null;
            localStorage.removeItem('auth_token');
            localStorage.removeItem('auth_user');
            document.cookie = 'bandhan_user_token=; Path=/; Max-Age=0; SameSite=Lax';
          }
        } else {
          localStorage.removeItem('auth_token');
          localStorage.removeItem('auth_user');
          document.cookie = 'bandhan_user_token=; Path=/; Max-Age=0; SameSite=Lax';
        }
      }
      state.isInitialized = true;
    },
  },
});

export const { setCredentials, logout, initializeAuth } = authSlice.actions;
export default authSlice.reducer;
