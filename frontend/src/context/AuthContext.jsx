import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bumpSessionGeneration, configureApiAuth } from '../services/api.js';
import {
  getProfileRequest,
  googleLoginRequest,
  loginRequest,
  registerRequest,
} from '../services/auth.api.js';
import { extractApiError } from '../utils/errors.js';
import { useNotification } from './NotificationContext.jsx';

const TOKEN_STORAGE_KEY = 'glusync_access_token';

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null);

function readStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota/access errors
  }
}

export function AuthProvider({ children }) {
  const { notify } = useNotification();
  const [token, setToken] = useState(() => readStoredToken());
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(() => Boolean(readStoredToken()));
  const [sessionNetworkError, setSessionNetworkError] = useState('');

  const tokenRef = useRef(token);
  tokenRef.current = token;

  const logout = useCallback(
    ({ expired = false } = {}) => {
      bumpSessionGeneration();
      writeStoredToken(null);
      tokenRef.current = null;
      setToken(null);
      setUser(null);
      setSessionNetworkError('');
      setIsInitializing(false);

      if (expired) {
        notify({
          type: 'error',
          message: 'Your session has expired. Please log in again.',
        });
      }
    },
    [notify]
  );

  useEffect(() => {
    configureApiAuth({
      getToken: () => tokenRef.current,
      onUnauthorized: () => logout({ expired: true }),
    });
  }, [logout]);

  const verifySession = useCallback(async (signal) => {
    const storedToken = readStoredToken();
    if (!storedToken) {
      setUser(null);
      setToken(null);
      setIsInitializing(false);
      setSessionNetworkError('');
      return;
    }

    setIsInitializing(true);
    setSessionNetworkError('');
    try {
      const data = await getProfileRequest({ signal });
      setUser(data.user);
      setToken(storedToken);
    } catch (error) {
      const parsed = extractApiError(error);
      if (parsed.isCanceled) {
        return;
      }
      if (parsed.isNetworkError) {
        setSessionNetworkError(parsed.message);
      } else {
        writeStoredToken(null);
        tokenRef.current = null;
        setToken(null);
        setUser(null);
      }
    } finally {
      if (!signal?.aborted) {
        setIsInitializing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    verifySession(controller.signal);
    return () => controller.abort();
  }, [verifySession]);

  const login = useCallback(async (credentials) => {
    const data = await loginRequest(credentials);
    bumpSessionGeneration();
    writeStoredToken(data.token);
    tokenRef.current = data.token;
    setToken(data.token);
    setUser(data.user);
    setSessionNetworkError('');
    return data.user;
  }, []);

  const loginWithGoogle = useCallback(async ({ credential }) => {
    const data = await googleLoginRequest({ credential });
    bumpSessionGeneration();
    writeStoredToken(data.token);
    tokenRef.current = data.token;
    setToken(data.token);
    setUser(data.user);
    setSessionNetworkError('');
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerRequest(payload);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isInitializing,
      sessionNetworkError,
      retrySessionVerification: () => verifySession(),
      login,
      loginWithGoogle,
      register,
      logout,
    }),
    [
      user,
      token,
      isInitializing,
      sessionNetworkError,
      verifySession,
      login,
      loginWithGoogle,
      register,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
