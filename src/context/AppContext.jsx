import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { db } from '../db/database';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [darkMode, setDarkMode] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [settings, setSettings] = useState({});

  const loadSettings = async () => {
    try {
      const allSettings = await db.settings.toArray();
      const settingsMap = {};
      allSettings.forEach(s => { settingsMap[s.key] = s.value; });
      setSettings(settingsMap);
      setDarkMode(settingsMap.dark_mode !== false);
    } catch (error) {
      console.warn('Unable to load settings', error);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.body.classList.remove('light-mode');
    } else {
      document.body.classList.add('light-mode');
    }
  }, [darkMode]);

  const saveSetting = async (key, value) => {
    await db.settings.put({ key, value });
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const toggleDarkMode = async () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    await saveSetting('dark_mode', newMode);
  };

  const notify = useCallback((message, type = 'success', duration = 3000) => {
    const id = Date.now();
    setNotifications(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, duration);
  }, []);

  const dismiss = (id) => setNotifications(prev => prev.filter(n => n.id !== id));

  return (
    <AppContext.Provider value={{
      darkMode, toggleDarkMode,
      sidebarOpen, setSidebarOpen,
      notifications, notify, dismiss,
      settings, saveSetting, loadSettings,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
