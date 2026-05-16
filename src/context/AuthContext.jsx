import { createContext, useContext, useEffect, useState } from 'react';
import { db, ensureDefaultSettings } from '../db/database';
import {
  buildSession,
  hashPassword,
  isSessionValid,
  isStrongPassword,
  verifyPassword,
} from '../utils/security';

const AuthContext = createContext(null);
const SESSION_KEY = 'chemist_session';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = () => {
      const stored = localStorage.getItem(SESSION_KEY);
      if (!stored) {
        setLoading(false);
        return;
      }

      try {
        const session = JSON.parse(stored);
        if (isSessionValid(session)) {
          setUser(session.user);
        } else {
          localStorage.removeItem(SESSION_KEY);
        }
      } catch (error) {
        console.warn('Unable to restore saved session', error);
        localStorage.removeItem(SESSION_KEY);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const persistSession = (sessionUser) => {
    const cleanUser = { ...sessionUser };
    delete cleanUser.password;
    delete cleanUser.passwordHash;
    delete cleanUser.passwordSalt;
    delete cleanUser.passwordAlgorithm;
    delete cleanUser.passwordIterations;

    const session = buildSession(cleanUser);
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    setUser(cleanUser);
    return cleanUser;
  };

  const migrateLegacyPassword = async (foundUser, password) => {
    if (!foundUser.password || foundUser.password !== password) return false;
    const passwordFields = await hashPassword(password);
    await db.users.update(foundUser.id, {
      ...passwordFields,
      password: null,
      passwordUpdatedAt: new Date().toISOString(),
    });
    return true;
  };

  const login = async (username, password) => {
    const foundUser = await db.users
      .where('username')
      .equals(username.toLowerCase().trim())
      .first();

    if (!foundUser) throw new Error('Invalid username or password');
    if (!foundUser.active) throw new Error('Account has been deactivated. Contact admin.');

    const passwordOk =
      (await verifyPassword(password, foundUser)) ||
      (await migrateLegacyPassword(foundUser, password));

    if (!passwordOk) throw new Error('Invalid username or password');

    const lastLogin = new Date().toISOString();
    await db.users.update(foundUser.id, { lastLogin });
    await db.auditLogs.add({
      userId: foundUser.id,
      userName: foundUser.name,
      action: 'LOGIN',
      details: `User ${foundUser.name} logged in`,
      timestamp: lastLogin,
      synced: false,
    });

    return persistSession({ ...foundUser, lastLogin });
  };

  const createOwnerAccount = async ({ name, username, email, phone, password, chemistName }) => {
    const existingUsers = await db.users.count();
    if (existingUsers > 0) {
      throw new Error('Owner setup has already been completed.');
    }
    if (!name || !username || !password) {
      throw new Error('Owner name, username, and password are required.');
    }
    if (!isStrongPassword(password)) {
      throw new Error('Password must be at least 8 characters.');
    }

    const passwordFields = await hashPassword(password);
    const now = new Date().toISOString();
    const owner = {
      username: username.toLowerCase().trim(),
      name: name.trim(),
      email: email?.trim() || '',
      phone: phone?.trim() || '',
      ...passwordFields,
      role: 'admin',
      active: true,
      avatar: null,
      createdAt: now,
      lastLogin: now,
      passwordUpdatedAt: now,
    };

    const ownerId = await db.users.add(owner);
    await ensureDefaultSettings({
      chemist_name: chemistName?.trim() || '',
      chemist_phone: phone?.trim() || '',
      chemist_email: email?.trim() || '',
    });
    await db.auditLogs.add({
      userId: ownerId,
      userName: owner.name,
      action: 'OWNER_SETUP',
      details: 'Initial owner account created',
      timestamp: now,
      synced: false,
    });

    return persistSession({ ...owner, id: ownerId });
  };

  const logout = async () => {
    if (user) {
      await db.auditLogs.add({
        userId: user.id,
        userName: user.name,
        action: 'LOGOUT',
        details: `User ${user.name} logged out`,
        timestamp: new Date().toISOString(),
        synced: false,
      });
    }
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
  };

  const updateUser = (updates) => {
    const updated = { ...user, ...updates };
    const session = buildSession(updated);
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    setUser(updated);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser, createOwnerAccount }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
