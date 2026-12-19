import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Me } from '../../shared/types';
import { api } from './api';

const MEMBER_CODE_STORAGE_KEY = 'wl_member_code';

interface AuthContextValue {
  me: Me | null;
  loading: boolean;
  savedMemberCode: string | null;
  refresh: () => Promise<Me | null>;
  setMe: (me: Me | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMeState] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedMemberCode, setSavedMemberCode] = useState<string | null>(() => {
    try {
      return localStorage.getItem(MEMBER_CODE_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const setMe = useCallback((next: Me | null) => {
    setMeState(next);
    if (next?.role === 'member' && next.memberCode) {
      try {
        localStorage.setItem(MEMBER_CODE_STORAGE_KEY, next.memberCode);
        setSavedMemberCode(next.memberCode);
      } catch {
        // ignore storage error
      }
    }
  }, []);

  const refresh = useCallback(async (): Promise<Me | null> => {
    try {
      const user = await api.get<Me | null>('/auth/me');
      setMe(user);
      return user;
    } catch {
      setMeState(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [setMe]);

  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  // 参加者画面の文字サイズ設定をルート要素に反映
  useEffect(() => {
    const html = document.documentElement;
    if (me?.role === 'member') {
      html.style.fontSize = me.fontScale === 'xlarge' ? '20px' : me.fontScale === 'large' ? '18px' : '16px';
    } else {
      html.style.fontSize = '16px';
    }
  }, [me]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setMeState(null);
  }, []);

  return (
    <AuthContext.Provider value={{ me, loading, savedMemberCode, refresh, setMe, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
