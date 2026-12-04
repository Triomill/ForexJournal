import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  api,
  apiRequest,
  refreshAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from '../api/client.js';

const AuthContext = createContext(null);

function setOptionalRootAttr(name, value) {
  if (typeof document === 'undefined') return;
  if (value) {
    document.documentElement.setAttribute(name, value);
  } else {
    document.documentElement.removeAttribute(name);
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const previewRef = useRef(null);

  const applyTheme = useCallback((themeValue) => {
    const upper = String(themeValue || 'LIGHT').toUpperCase();
    let resolved = 'light';
    if (upper === 'DARK') {
      resolved = 'dark';
    } else if (upper === 'SYSTEM' && typeof window !== 'undefined' && window.matchMedia) {
      resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', resolved);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#0B101B' : '#FAF8F3');
    }
  }, []);

  const applyWorkspaceEffects = useCallback((prefsSource) => {
    if (!prefsSource) {
      setOptionalRootAttr('data-motion', null);
      setOptionalRootAttr('data-palette', null);
      setOptionalRootAttr('data-accent', null);
      setOptionalRootAttr('data-density', null);
      setOptionalRootAttr('data-font-size', null);
      setOptionalRootAttr('data-font-family', null);
      setOptionalRootAttr('data-radius', null);
      setOptionalRootAttr('data-contrast', null);
      setOptionalRootAttr('data-colorblind', null);
      return;
    }

    const prefs = prefsSource.preferences !== undefined ? (prefsSource.preferences || {}) : prefsSource;

    setOptionalRootAttr('data-motion', prefs.reducedMotion ? 'reduced' : null);
    setOptionalRootAttr('data-palette', prefs.colorTheme && prefs.colorTheme !== 'slate' ? prefs.colorTheme : null);
    setOptionalRootAttr('data-accent', prefs.accentColor && prefs.accentColor !== 'theme' ? prefs.accentColor : null);
    setOptionalRootAttr('data-density', prefs.density && prefs.density !== 'comfortable' ? prefs.density : null);
    setOptionalRootAttr('data-font-size', prefs.fontSize && prefs.fontSize !== 'md' ? prefs.fontSize : null);
    setOptionalRootAttr('data-font-family', prefs.fontFamily && prefs.fontFamily !== 'inter' ? prefs.fontFamily : null);
    setOptionalRootAttr('data-radius', prefs.borderRadius && prefs.borderRadius !== 'balanced' ? prefs.borderRadius : null);
    setOptionalRootAttr('data-contrast', prefs.highContrast ? 'high' : null);
    setOptionalRootAttr('data-colorblind', prefs.colorBlindMode ? 'true' : null);

    if (typeof prefs.privacyMode === 'boolean') {
      try {
        localStorage.setItem('forex_journal_privacy_mode', prefs.privacyMode ? 'true' : 'false');
      } catch {
        // Ignore storage quota errors
      }
    }
  }, []);

  const previewAppearance = useCallback(
    (appearanceDraft) => {
      previewRef.current = appearanceDraft;
      if (appearanceDraft?.theme) {
        applyTheme(appearanceDraft.theme);
      }
      applyWorkspaceEffects(appearanceDraft || {});
    },
    [applyTheme, applyWorkspaceEffects]
  );

  const clearAppearancePreview = useCallback(() => {
    previewRef.current = null;
    applyTheme(user?.theme || 'LIGHT');
    applyWorkspaceEffects(user);
  }, [user, applyTheme, applyWorkspaceEffects]);

  const refreshSession = useCallback(async () => {
    const data = await refreshAccessToken();
    if (data?.user) {
      setUser(data.user);
      applyTheme(data.user.theme || 'LIGHT');
      applyWorkspaceEffects(data.user);
      return data.user;
    }
    return null;
  }, [applyTheme, applyWorkspaceEffects]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAccessToken(null);
      setUser(null);
    });

    let active = true;
    // Restore session silently via HttpOnly refresh cookie without storing tokens in localStorage
    refreshAccessToken()
      .then((data) => {
        if (!active) return;
        if (data?.user) {
          setUser(data.user);
          applyTheme(data.user.theme || 'LIGHT');
          applyWorkspaceEffects(data.user);
        } else {
          applyTheme('LIGHT');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyTheme, applyWorkspaceEffects]);

  useEffect(() => {
    if (previewRef.current) return undefined;
    if (user?.theme) {
      applyTheme(user.theme);
    }
    applyWorkspaceEffects(user);

    if (String(user?.theme || '').toUpperCase() === 'SYSTEM' && typeof window !== 'undefined' && window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => applyTheme('SYSTEM');
      mql.addEventListener?.('change', onChange);
      return () => mql.removeEventListener?.('change', onChange);
    }
    return undefined;
  }, [user, applyTheme, applyWorkspaceEffects]);

  const login = useCallback(
    async ({ email, password, rememberMe = true }) => {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
        skipAuthRefresh: true,
      });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      applyTheme(res.data.user.theme);
      applyWorkspaceEffects(res.data.user);
      return res.data.user;
    },
    [applyTheme, applyWorkspaceEffects]
  );

  const register = useCallback(
    async (payload) => {
      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuthRefresh: true,
      });
      if (res.data?.accessToken && !res.data?.verificationRequired) {
        setAccessToken(res.data.accessToken);
        setUser(res.data.user);
        applyTheme(res.data.user.theme);
        applyWorkspaceEffects(res.data.user);
      }
      return res.data;
    },
    [applyTheme, applyWorkspaceEffects]
  );

  const verifyEmail = useCallback(
    async (payload) => {
      const res = await api.auth.verifyEmail(payload);
      if (res.data?.accessToken) {
        setAccessToken(res.data.accessToken);
        setUser(res.data.user);
        applyTheme(res.data.user.theme);
        applyWorkspaceEffects(res.data.user);
      }
      return res.data;
    },
    [applyTheme, applyWorkspaceEffects]
  );

  const startDemo = useCallback(
    async (reset = false) => {
      const res = await apiRequest('/api/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ reset }),
        skipAuthRefresh: true,
      });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      applyTheme(res.data.user.theme);
      applyWorkspaceEffects(res.data.user);
      return res.data.user;
    },
    [applyTheme, applyWorkspaceEffects]
  );

  const resetDemo = useCallback(async () => {
    const res = await apiRequest('/api/auth/demo/reset', {
      method: 'POST',
    });
    if (res?.data?.user) {
      previewRef.current = null;
      setUser(res.data.user);
      applyTheme(res.data.user.theme);
      applyWorkspaceEffects(res.data.user);
    }
    return res?.data;
  }, [applyTheme, applyWorkspaceEffects]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', {
        method: 'POST',
        skipAuthRefresh: true,
      });
    } finally {
      previewRef.current = null;
      setAccessToken(null);
      setUser(null);
      applyTheme('LIGHT');
      applyWorkspaceEffects(null);
    }
  }, [applyTheme, applyWorkspaceEffects]);

  const logoutAll = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout-all', { method: 'POST' });
    } finally {
      previewRef.current = null;
      setAccessToken(null);
      setUser(null);
      applyTheme('LIGHT');
      applyWorkspaceEffects(null);
    }
  }, [applyTheme, applyWorkspaceEffects]);

  const updateProfile = useCallback(
    async (updates) => {
      const res = await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      previewRef.current = null;
      setUser(res.data.user);
      applyTheme(res.data.user.theme);
      applyWorkspaceEffects(res.data.user);
      return res.data.user;
    },
    [applyTheme, applyWorkspaceEffects]
  );

  const changePassword = useCallback(async ({ currentPassword, newPassword }) => {
    const res = await apiRequest('/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return res.data;
  }, []);

  const setInitialPassword = useCallback(async ({ newPassword, confirmPassword }) => {
    const res = await api.auth.setPassword({ newPassword, confirmPassword });
    if (res?.data?.user) {
      setUser(res.data.user);
    }
    return res.data;
  }, []);

  const requestEmailChange = useCallback(async ({ newEmail, currentPassword }) => {
    const res = await api.auth.requestEmailChange({ newEmail, currentPassword });
    setUser((prev) => (prev ? { ...prev, pendingEmail: res.data.pendingEmail } : prev));
    return res.data;
  }, []);

  const confirmEmailChange = useCallback(async (payload) => {
    const res = await api.auth.confirmEmailChange(payload);
    if (res?.data?.user) {
      setUser(res.data.user);
    }
    return res.data;
  }, []);

  const cancelEmailChange = useCallback(async () => {
    const res = await api.auth.cancelEmailChange();
    if (res?.data?.user) {
      setUser(res.data.user);
    }
    return res.data;
  }, []);

  const unlinkGoogle = useCallback(async () => {
    const res = await api.auth.unlinkGoogle();
    if (res?.data?.user) {
      setUser(res.data.user);
    }
    return res.data;
  }, []);

  const deleteAccount = useCallback(
    async (payload) => {
      const res = await api.auth.deleteAccount(payload);
      previewRef.current = null;
      setAccessToken(null);
      setUser(null);
      applyTheme('LIGHT');
      applyWorkspaceEffects(null);
      return res.data;
    },
    [applyTheme, applyWorkspaceEffects]
  );

  const value = {
    user,
    preferences: user?.preferences || {},
    loading,
    isAuthenticated: Boolean(user),
    isDemoUser: Boolean(user?.preferences?.isDemo),
    login,
    register,
    verifyEmail,
    refreshSession,
    startDemo,
    resetDemo,
    logout,
    logoutAll,
    updateProfile,
    changePassword,
    setInitialPassword,
    requestEmailChange,
    confirmEmailChange,
    cancelEmailChange,
    unlinkGoogle,
    deleteAccount,
    previewAppearance,
    clearAppearancePreview,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
