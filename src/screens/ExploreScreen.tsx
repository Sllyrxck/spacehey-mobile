import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';
import { fetchBrowsePeople, SpaceHeyPerson } from '../services/spaceheyApi';

interface ExploreScreenProps {
  onOpenProfile: (userId: string) => void;
}

const VIEWS: { id: 'popular' | 'online' | 'new'; label: string; icon: string }[] = [
  { id: 'popular', label: 'Popüler', icon: 'sparkles' },
  { id: 'online', label: 'Çevrimiçi', icon: 'radio-button-on' },
  { id: 'new', label: 'Yeni Üyeler', icon: 'person-add' },
];

export const ExploreScreen: React.FC<ExploreScreenProps> = ({ onOpenProfile }) => {
  const { theme, triggerHaptic } = useAppSettings();
  const [view, setView] = useState<'popular' | 'online' | 'new'>('popular');
  const [searchText, setSearchText] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  const [people, setPeople] = useState<SpaceHeyPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadPeople = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchBrowsePeople({ view, query: activeQuery });
        setPeople(res);
      } catch {
        setPeople([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [view, activeQuery]
  );

  useEffect(() => {
    loadPeople(false);
  }, [loadPeople]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.topControls}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="search" size={17} color={theme.textMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Kullanıcı ara..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.text }]}
            returnKeyType="search"
            onSubmitEditing={() => setActiveQuery(searchText.trim())}
          />
          {searchText.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchText('');
                setActiveQuery('');
              }}
            >
              <Ionicons name="close-circle" size={17} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterRow}>
          {VIEWS.map((v) => {
            const active = view === v.id && !activeQuery;
            return (
              <TouchableOpacity
                key={v.id}
                onPress={() => {
                  triggerHaptic('selection');
                  setActiveQuery('');
                  setSearchText('');
                  setView(v.id);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Ionicons
                  name={v.icon as keyof typeof Ionicons.glyphMap}
                  size={13}
                  color={
                    active
                      ? '#FFFFFF'
                      : v.id === 'online'
                        ? theme.onlineGreen
                        : theme.textMuted
                  }
                />
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? '#FFFFFF' : theme.textSecondary },
                  ]}
                >
                  {v.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <FlatList
        data={people}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadPeople(true)}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[
              styles.personCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            activeOpacity={0.82}
            onPress={() => {
              triggerHaptic('light');
              onOpenProfile(item.id);
            }}
          >
            <View style={styles.avatarWrap}>
              {item.avatar ? (
                <Image source={{ uri: item.avatar }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatarFallback, { backgroundColor: theme.primarySoft }]}>
                  <Ionicons name="person" size={32} color={theme.primary} />
                </View>
              )}
              {item.isOnline && (
                <View style={[styles.onlineBadge, { backgroundColor: theme.onlineGreen }]}>
                  <Text style={styles.onlineBadgeText}>ONLINE</Text>
                </View>
              )}
            </View>
            <Text style={[styles.personName, { color: theme.text }]} numberOfLines={1}>
              {item.name}
            </Text>
            <View style={[styles.profileBtn, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.profileBtnText, { color: theme.primary }]}>Profili Gör</Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={[styles.centerText, { color: theme.textMuted }]}>
                Üyeler yükleniyor...
              </Text>
            </View>
          ) : (
            <View style={styles.center}>
              <Ionicons name="people-outline" size={40} color={theme.textMuted} />
              <Text style={[styles.centerText, { color: theme.textMuted }]}>
                Sonuç bulunamadı.
              </Text>
            </View>
          )
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topControls: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  gridContent: {
    paddingHorizontal: 14,
    paddingBottom: 24,
    gap: 12,
  },
  gridRow: {
    gap: 12,
  },
  personCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    gap: 8,
  },
  avatarWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  onlineBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  personName: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  profileBtn: {
    width: '100%',
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  profileBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  center: {
    paddingVertical: 56,
    alignItems: 'center',
    gap: 10,
  },
  centerText: {
    fontSize: 14,
  },
});
