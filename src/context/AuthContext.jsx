import { createContext, useContext, useEffect, useState } from 'react';
import {
  loginApi,
  refreshAuth,
  setupApi,
  logoutApi,
} from '../api/auth.js';
import { db } from '../db/database.js';
import { hashPassword, isStrongPassword, verifyPassword } from '../utils/security.js';

const AuthContext = createContext(null);
const USER_KEY = 'chemist_user';

const shouldUseLocalFallback = (error) =>
  !navigator.onLine || !error?.response || error.response.status === 404 || error.response.status >= 500;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreCachedUser = () => {
      const stored = localStorage.getItem(USER_KEY);
      if (!stored) return null;
      try {
        return JSON.parse(stored);
      } catch {
        localStorage.removeItem(USER_KEY);
        return null;
      }
    };

    const bootstrapAuth = async () => {
      setLoading(true);
      const cachedUser = restoreCachedUser();
      if (cachedUser) {
        setUser(cachedUser);
      }

      try {
        const data = await refreshAuth();
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
        } else {
          setUser(null);
          localStorage.removeItem(USER_KEY);
        }
      } catch {
        if (!cachedUser) {
          setUser(null);
          localStorage.removeItem(USER_KEY);
        }
      } finally {
        setLoading(false);
      }
    };

    bootstrapAuth();
  }, []);

  const persistUser = (profile) => {
    const safeProfile = { ...profile };
    delete safeProfile.password;
    delete safeProfile.passwordHash;
    delete safeProfile.passwordSalt;
    localStorage.setItem(USER_KEY, JSON.stringify(safeProfile));
    setUser(safeProfile);
    return safeProfile;
  };

  const login = async (username, password) => {
    try {
      const data = await loginApi(username, password);
      return persistUser(data.user);
    } catch (error) {
      if (!shouldUseLocalFallback(error)) throw error;
      const localUser = await db.users.where('username').equals(username.toLowerCase().trim()).first();
      if (!localUser || !localUser.active || !(await verifyPassword(password, localUser))) {
        throw new Error('Invalid username or password', { cause: error });
      }
      const lastLogin = new Date().toISOString();
      await db.users.update(localUser.id, { lastLogin });
      await db.auditLogs.add({
        userId: localUser.id,
        userName: localUser.name,
        action: 'LOGIN',
        details: 'User signed in with offline local credentials',
        timestamp: lastLogin,
        synced: false,
      });
      return persistUser({ ...localUser, lastLogin });
    }
  };

  const createOwnerAccount = async (payload) => {
    try {
      const data = await setupApi(payload);
      return persistUser(data.user);
    } catch (error) {
      if (!shouldUseLocalFallback(error)) throw error;
      if (!isStrongPassword(payload.password)) {
        throw new Error('Password must be at least 8 characters', { cause: error });
      }
      const existingUsers = await db.users.count();
      if (existingUsers > 0) {
        throw new Error('Owner setup has already been completed', { cause: error });
      }
      const username = payload.username.toLowerCase().trim();
      const passwordFields = await hashPassword(payload.password);
      const id = await db.users.add({
        name: payload.name.trim(),
        username,
        email: payload.email?.trim() || '',
        phone: payload.phone?.trim() || '',
        role: 'admin',
        active: true,
        ...passwordFields,
        password: null,
        avatar: null,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString(),
        passwordUpdatedAt: new Date().toISOString(),
      });
      await Promise.all([
        db.settings.put({ key: 'chemist_name', value: payload.chemistName?.trim() || '' }),
        db.settings.put({ key: 'chemist_phone', value: payload.phone?.trim() || '' }),
        db.settings.put({ key: 'chemist_email', value: payload.email?.trim() || '' }),
      ]);
      const owner = await db.users.get(id);
      return persistUser(owner);
    }
  };

  const logout = async () => {
    try {
      await logoutApi();
    } catch (error) {
      console.warn('Logout request failed', error);
    }
    localStorage.removeItem(USER_KEY);
    setUser(null);
  };

  const updateUser = (updates) => {
    const updated = { ...user, ...updates };
    localStorage.setItem(USER_KEY, JSON.stringify(updated));
    setUser(updated);
    return updated;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser, createOwnerAccount }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
