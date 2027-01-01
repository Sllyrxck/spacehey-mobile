import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';

interface TopBarProps {
  title: string;
  checkingUpdate?: boolean;
  onCheckUpdate: () => void;
  onOpenSettings: () => void;
  onOpenLogin: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  checkingUpdate = false,
  onCheckUpdate,
  onOpenSettings,
  onOpenLogin,
}) => {
  const insets = useSafeAreaInsets();
  const { theme, settings, toggleTheme, triggerHaptic } = useAppSettings();

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: theme.headerBg,
          borderBottomColor: theme.headerBorder,
          paddingTop: insets.top + 8,
        },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.leftGroup}>
          <View style={[styles.logoBadge, { backgroundColor: theme.accentOrange }]}>
            <Ionicons name="planet" size={15} color="#FFFFFF" />
          </View>
          <View>
            <View style={styles.brandRow}>
              <Text style={[styles.brandText, { color: theme.headerText }]}>SpaceHey</Text>
              <View style={[styles.onlineDot, { backgroundColor: theme.onlineGreen }]} />
            </View>
            <Text style={[styles.sectionText, { color: theme.headerMuted }]}>{title}</Text>
          </View>
        </View>

        <View style={styles.rightGroup}>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('light');
              onCheckUpdate();
            }}
            disabled={checkingUpdate}
            style={[styles.iconButton, { backgroundColor: theme.headerBgSecondary }]}
            hitSlop={6}
            accessibilityLabel="Güncellemeleri denetle"
          >
            {checkingUpdate ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="cloud-download-outline" size={18} color="#FFFFFF" />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              triggerHaptic('selection');
              toggleTheme();
            }}
            style={[styles.iconButton, { backgroundColor: theme.headerBgSecondary }]}
            hitSlop={6}
            accessibilityLabel="Tema değiştir"
          >
            <Ionicons
              name={
                settings.themeMode === 'amoled'
                  ? 'contrast'
                  : settings.themeMode === 'dark'
                    ? 'moon'
                    : 'sunny'
              }
              size={18}
              color={
                settings.themeMode === 'amoled'
                  ? '#FFFFFF'
                  : settings.themeMode === 'dark'
                    ? '#60A5FA'
                    : '#FBBF24'
              }
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              triggerHaptic('light');
              onOpenLogin();
            }}
            style={[styles.iconButton, { backgroundColor: theme.headerBgSecondary }]}
            hitSlop={6}
            accessibilityLabel="Hesap bağla"
          >
            <Ionicons name="person-add-outline" size={18} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              triggerHaptic('light');
              onOpenSettings();
            }}
            style={[styles.iconButton, { backgroundColor: theme.headerBgSecondary }]}
            hitSlop={6}
            accessibilityLabel="Ayarlar"
          >
            <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    borderBottomWidth: 1.5,
    paddingBottom: 10,
    paddingHorizontal: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandText: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  sectionText: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: -1,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
