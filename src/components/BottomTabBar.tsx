import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { TABS, TabKey } from '../constants/spacehey';
import { useAppSettings } from '../context/AppSettingsContext';

interface BottomTabBarProps {
  activeTab: TabKey;
  badges: Partial<Record<TabKey, number>>;
  onSelectTab: (tab: TabKey) => void;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  activeTab,
  badges,
  onSelectTab,
}) => {
  const insets = useSafeAreaInsets();
  const { theme, triggerHaptic } = useAppSettings();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.tabBarBg,
          borderTopColor: theme.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {TABS.map((tab) => {
        const isActive = activeTab === tab.key;
        const badgeCount = badges[tab.key] || 0;

        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tabButton}
            onPress={() => {
              triggerHaptic('selection');
              onSelectTab(tab.key);
            }}
            activeOpacity={0.75}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
          >
            <View
              style={[
                styles.iconWrap,
                isActive && { backgroundColor: theme.tabActiveBg },
              ]}
            >
              <Ionicons
                name={(isActive ? tab.activeIcon : tab.icon) as keyof typeof Ionicons.glyphMap}
                size={21}
                color={isActive ? theme.tabActiveText : theme.tabInactiveText}
              />
              {badgeCount > 0 && (
                <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
                  <Text style={[styles.badgeText, { color: theme.badgeText }]}>
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </Text>
                </View>
              )}
            </View>
            <Text
              style={[
                styles.label,
                {
                  color: isActive ? theme.tabActiveText : theme.tabInactiveText,
                  fontWeight: isActive ? '700' : '500',
                },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    position: 'relative',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: 4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  label: {
    fontSize: 10.5,
  },
});
