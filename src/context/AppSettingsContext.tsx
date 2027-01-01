import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { AppTheme, ThemeMode, getTheme } from '../theme/themes';

const STORAGE_KEY = '@spacehey_mobile_settings_v1';

export interface AppSettings {
  themeMode: ThemeMode;
  allowCustomCss: boolean;
  hideWebHeader: boolean;
  hapticsEnabled: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'classic',
  allowCustomCss: true,
  hideWebHeader: true,
  hapticsEnabled: true,
};

interface AppSettingsContextValue {
  settings: AppSettings;
  theme: AppTheme;
  isLoaded: boolean;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  toggleTheme: () => void;
  triggerHaptic: (style?: 'light' | 'medium' | 'selection') => void;
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

export const AppSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        try {
          const parsed = JSON.parse(raw) as Partial<AppSettings>;
          setSettings((prev) => ({ ...prev, ...parsed }));
        } catch {
          // Ignore malformed storage
        }
      })
      .finally(() => {
        if (mounted) setIsLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const persist = useCallback((next: AppSettings) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const nextMode: ThemeMode =
        prev.themeMode === 'classic'
          ? 'dark'
          : prev.themeMode === 'dark'
            ? 'amoled'
            : 'classic';
      const next = { ...prev, themeMode: nextMode };
      persist(next);
      return next;
    });
  }, [persist]);

  const triggerHaptic = useCallback(
    (style: 'light' | 'medium' | 'selection' = 'selection') => {
      if (!settings.hapticsEnabled) return;
      if (style === 'selection') {
        Haptics.selectionAsync().catch(() => {});
      } else if (style === 'medium') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    },
    [settings.hapticsEnabled]
  );

  const theme = getTheme(settings.themeMode);

  return (
    <AppSettingsContext.Provider
      value={{ settings, theme, isLoaded, updateSetting, toggleTheme, triggerHaptic }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
};

export function useAppSettings(): AppSettingsContextValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error('useAppSettings must be used inside AppSettingsProvider');
  }
  return ctx;
}
