export type ThemeMode = 'classic' | 'dark' | 'amoled';

export interface AppTheme {
  mode: ThemeMode;
  statusBarStyle: 'light' | 'dark';
  headerBg: string;
  headerBgSecondary: string;
  headerText: string;
  headerMuted: string;
  headerBorder: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceAccent: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  accentOrange: string;
  onlineGreen: string;
  badgeBg: string;
  badgeText: string;
  border: string;
  borderStrong: string;
  tabBarBg: string;
  tabActiveBg: string;
  tabActiveText: string;
  tabInactiveText: string;
  overlay: string;
}

export const CLASSIC_THEME: AppTheme = {
  mode: 'classic',
  statusBarStyle: 'light',
  headerBg: '#1D4ED8',
  headerBgSecondary: '#1E40AF',
  headerText: '#FFFFFF',
  headerMuted: '#BFDBFE',
  headerBorder: '#1E3A8A',
  background: '#E5EBF5',
  surface: '#FFFFFF',
  surfaceElevated: '#F8FAFC',
  surfaceAccent: '#DBEAFE',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  primary: '#1D4ED8',
  primarySoft: '#EFF6FF',
  accentOrange: '#FF6B00',
  onlineGreen: '#22C55E',
  badgeBg: '#FF5500',
  badgeText: '#FFFFFF',
  border: '#C7D6EE',
  borderStrong: '#93B4E8',
  tabBarBg: '#FFFFFF',
  tabActiveBg: '#DBEAFE',
  tabActiveText: '#1D4ED8',
  tabInactiveText: '#64748B',
  overlay: 'rgba(15, 23, 42, 0.52)',
};

export const DARK_THEME: AppTheme = {
  mode: 'dark',
  statusBarStyle: 'light',
  headerBg: '#0B1736',
  headerBgSecondary: '#122452',
  headerText: '#F1F5F9',
  headerMuted: '#93C5FD',
  headerBorder: '#1E3A8A',
  background: '#070D1D',
  surface: '#0F1A33',
  surfaceElevated: '#162445',
  surfaceAccent: '#1E3A8A',
  text: '#F1F5F9',
  textSecondary: '#CBD5E1',
  textMuted: '#8CA0C4',
  primary: '#3B82F6',
  primarySoft: '#172554',
  accentOrange: '#FB923C',
  onlineGreen: '#4ADE80',
  badgeBg: '#F97316',
  badgeText: '#FFFFFF',
  border: '#1F325C',
  borderStrong: '#335294',
  tabBarBg: '#0B152C',
  tabActiveBg: '#172B59',
  tabActiveText: '#60A5FA',
  tabInactiveText: '#7C90B8',
  overlay: 'rgba(2, 6, 23, 0.72)',
};

export const AMOLED_THEME: AppTheme = {
  mode: 'amoled',
  statusBarStyle: 'light',
  headerBg: '#000000',
  headerBgSecondary: '#121216',
  headerText: '#FFFFFF',
  headerMuted: '#A1A1AA',
  headerBorder: '#1F1F26',
  background: '#000000',
  surface: '#0A0A0D',
  surfaceElevated: '#141419',
  surfaceAccent: '#1E293B',
  text: '#FAFAFA',
  textSecondary: '#D4D4D8',
  textMuted: '#71717A',
  primary: '#3B82F6',
  primarySoft: '#111827',
  accentOrange: '#FF7A00',
  onlineGreen: '#22C55E',
  badgeBg: '#FF5500',
  badgeText: '#FFFFFF',
  border: '#1C1C22',
  borderStrong: '#2D2D37',
  tabBarBg: '#000000',
  tabActiveBg: '#14141C',
  tabActiveText: '#60A5FA',
  tabInactiveText: '#71717A',
  overlay: 'rgba(0, 0, 0, 0.82)',
};

export function getTheme(mode: ThemeMode): AppTheme {
  if (mode === 'amoled') return AMOLED_THEME;
  if (mode === 'dark') return DARK_THEME;
  return CLASSIC_THEME;
}
