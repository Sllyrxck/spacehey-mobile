import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BLOG_CATEGORIES } from '../constants/spacehey';
import { useAppSettings } from '../context/AppSettingsContext';
import { BlogPostSummary, fetchBlogFeed } from '../services/spaceheyApi';

interface BlogsScreenProps {
  onOpenPost: (post: BlogPostSummary) => void;
  onOpenProfile: (userId: string) => void;
}

function getCategoryColor(catId?: string): string {
  const found = BLOG_CATEGORIES.find((c) => c.id === catId);
  return found?.color || '#1D4ED8';
}

export const BlogsScreen: React.FC<BlogsScreenProps> = ({ onOpenPost, onOpenProfile }) => {
  const { theme, triggerHaptic } = useAppSettings();

  const [sort, setSort] = useState<'top' | 'recent'>('top');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchText, setSearchText] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  const [posts, setPosts] = useState<BlogPostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<FlatList<BlogPostSummary>>(null);

  const loadPosts = useCallback(
    async (isRefresh = false) => {
      // Cancel any previous in-flight category/search request so responses never race or freeze
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++requestSeqRef.current;

      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const data = await fetchBlogFeed({
          sort,
          categoryId: selectedCategory,
          query: activeQuery,
          forceRefresh: isRefresh,
          signal: controller.signal,
        });
        if (requestSeqRef.current !== seq) return;
        setPosts(data);
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        if (controller.signal.aborted) return;
        const isRateLimited = err instanceof Error && err.message === 'RATE_LIMITED';
        setError(
          isRateLimited
            ? 'SpaceHey geçici olarak çok fazla istek aldı. Biraz bekleyip tekrar dene.'
            : 'Bloglar yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.'
        );
      } finally {
        if (requestSeqRef.current === seq) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [sort, selectedCategory, activeQuery]
  );

  useEffect(() => {
    loadPosts(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadPosts]);

  const handleSearchSubmit = () => {
    triggerHaptic('light');
    Keyboard.dismiss();
    setActiveQuery(searchText.trim());
  };

  // NOTE: Passed as a React element (not a function component) to FlatList's ListHeaderComponent
  // so typing in TextInput or switching categories never unmounts/remounts the header or closes the keyboard.
  const headerElement = (
    <View style={styles.headerBlock}>
      {/* Hero Banner */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: theme.headerBg, borderColor: theme.headerBorder },
        ]}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.heroBadge}>
            <Ionicons name="sparkles" size={12} color="#FFF" />
            <Text style={styles.heroBadgeText}>SPACEHEY BLOGS</Text>
          </View>
          <Text style={[styles.heroCount, { color: theme.headerMuted }]}>
            {posts.length > 0 ? `${posts.length} yazı` : 'Canlı akış'}
          </Text>
        </View>
        <Text style={styles.heroTitle}>Bugün neler yazılıyor?</Text>
        <Text style={[styles.heroSub, { color: theme.headerMuted }]}>
          Topluluktan en taze yazılar, müzik keşifleri, günlükler ve retro notlar.
        </Text>

        {/* Inline Native Search */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={16} color="#94A3B8" />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Bloglarda ara..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            returnKeyType="search"
            blurOnSubmit={false}
            onSubmitEditing={handleSearchSubmit}
          />
          {searchText.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchText('');
                setActiveQuery('');
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={17} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Segmented Sort Control */}
      <View
        style={[
          styles.segmentWrap,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.segmentBtn,
            sort === 'top' &&
              selectedCategory === 'all' &&
              !activeQuery && { backgroundColor: theme.primary },
          ]}
          onPress={() => {
            triggerHaptic('selection');
            setSelectedCategory('all');
            setActiveQuery('');
            setSearchText('');
            setSort('top');
          }}
        >
          <Ionicons
            name="flame"
            size={15}
            color={
              sort === 'top' && selectedCategory === 'all' && !activeQuery
                ? '#FFFFFF'
                : theme.textMuted
            }
          />
          <Text
            style={[
              styles.segmentText,
              {
                color:
                  sort === 'top' && selectedCategory === 'all' && !activeQuery
                    ? '#FFFFFF'
                    : theme.textSecondary,
              },
            ]}
          >
            Öne Çıkanlar
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.segmentBtn,
            sort === 'recent' &&
              selectedCategory === 'all' &&
              !activeQuery && { backgroundColor: theme.primary },
          ]}
          onPress={() => {
            triggerHaptic('selection');
            setSelectedCategory('all');
            setActiveQuery('');
            setSearchText('');
            setSort('recent');
          }}
        >
          <Ionicons
            name="time"
            size={15}
            color={
              sort === 'recent' && selectedCategory === 'all' && !activeQuery
                ? '#FFFFFF'
                : theme.textMuted
            }
          />
          <Text
            style={[
              styles.segmentText,
              {
                color:
                  sort === 'recent' && selectedCategory === 'all' && !activeQuery
                    ? '#FFFFFF'
                    : theme.textSecondary,
              },
            ]}
          >
            En Yeniler
          </Text>
        </TouchableOpacity>
      </View>

      {/* Category Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.categoriesRow}
      >
        {BLOG_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id && !activeQuery;
          return (
            <TouchableOpacity
              key={cat.id}
              onPress={() => {
                triggerHaptic('selection');
                setActiveQuery('');
                setSearchText('');
                setSelectedCategory(cat.id);
              }}
              style={[
                styles.catChip,
                {
                  backgroundColor: active ? cat.color : theme.surface,
                  borderColor: active ? cat.color : theme.border,
                },
              ]}
              activeOpacity={0.8}
            >
              <Ionicons
                name={cat.icon as keyof typeof Ionicons.glyphMap}
                size={13}
                color={active ? '#FFFFFF' : cat.color}
              />
              <Text
                style={[
                  styles.catChipText,
                  { color: active ? '#FFFFFF' : theme.textSecondary },
                ]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Inline Loading Bar when switching categories while posts are already visible */}
      {loading && posts.length > 0 && (
        <View
          style={[
            styles.inlineStatusBar,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <ActivityIndicator size="small" color={theme.primary} />
          <Text style={[styles.inlineStatusText, { color: theme.textSecondary }]}>
            Kategori yükleniyor...
          </Text>
        </View>
      )}

      {/* Inline Error Banner when switching categories fails while previous posts remain */}
      {!loading && error && posts.length > 0 && (
        <View
          style={[
            styles.inlineErrorBar,
            { backgroundColor: theme.surface, borderColor: theme.accentOrange },
          ]}
        >
          <Ionicons name="cloud-offline-outline" size={18} color={theme.accentOrange} />
          <Text style={[styles.inlineStatusText, { color: theme.textSecondary, flex: 1 }]}>
            {error}
          </Text>
          <TouchableOpacity
            style={[styles.inlineRetryBtn, { backgroundColor: theme.primary }]}
            onPress={() => loadPosts(true)}
          >
            <Text style={styles.inlineRetryText}>Yenile</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  const renderCard = ({ item }: { item: BlogPostSummary }) => {
    const catColor = getCategoryColor(item.categoryId);
    const initial = (item.authorName || 'S').trim().charAt(0).toUpperCase();

    return (
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={() => {
          triggerHaptic('light');
          onOpenPost(item);
        }}
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      >
        {/* Top Meta: Category Badge + Time */}
        <View style={styles.cardTopMeta}>
          {item.categoryName ? (
            <View style={[styles.catBadge, { backgroundColor: `${catColor}20` }]}>
              <View style={[styles.catDot, { backgroundColor: catColor }]} />
              <Text style={[styles.catBadgeText, { color: catColor }]} numberOfLines={1}>
                {item.categoryName}
              </Text>
            </View>
          ) : (
            <View style={[styles.catBadge, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.catBadgeText, { color: theme.primary }]}>Genel</Text>
            </View>
          )}
          <Text style={[styles.timeText, { color: theme.textMuted }]}>{item.timeAgo}</Text>
        </View>

        {/* Title */}
        <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={2}>
          {item.title}
        </Text>

        {/* Excerpt */}
        {item.excerpt ? (
          <Text style={[styles.cardExcerpt, { color: theme.textSecondary }]} numberOfLines={3}>
            {item.excerpt}
          </Text>
        ) : null}

        {/* Footer: Author + Stats */}
        <View style={[styles.cardFooter, { borderTopColor: theme.border }]}>
          <TouchableOpacity
            style={styles.authorPill}
            onPress={() => {
              if (item.authorId) {
                triggerHaptic('selection');
                onOpenProfile(item.authorId);
              }
            }}
            activeOpacity={0.7}
          >
            <View style={[styles.authorAvatar, { backgroundColor: catColor }]}>
              <Text style={styles.authorAvatarText}>{initial}</Text>
            </View>
            <Text style={[styles.authorName, { color: theme.text }]} numberOfLines={1}>
              {item.authorName}
            </Text>
          </TouchableOpacity>

          <View style={styles.statsGroup}>
            <View style={[styles.statPill, { backgroundColor: theme.surfaceElevated }]}>
              <Ionicons name="star" size={12} color={theme.accentOrange} />
              <Text style={[styles.statText, { color: theme.textSecondary }]}>
                {item.kudosCount}
              </Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: theme.surfaceElevated }]}>
              <Ionicons name="chatbubble-outline" size={12} color={theme.primary} />
              <Text style={[styles.statText, { color: theme.textSecondary }]}>
                {item.commentsCount}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <FlatList
        ref={listRef}
        data={posts}
        keyExtractor={(item) => item.id}
        renderItem={renderCard}
        ListHeaderComponent={headerElement}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadPosts(true)}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={[styles.stateText, { color: theme.textMuted }]}>
                SpaceHey blogları yükleniyor...
              </Text>
            </View>
          ) : error ? (
            <View style={styles.centerState}>
              <Ionicons name="cloud-offline-outline" size={40} color={theme.accentOrange} />
              <Text style={[styles.stateText, { color: theme.textSecondary }]}>{error}</Text>
              <TouchableOpacity
                style={[styles.retryBtn, { backgroundColor: theme.primary }]}
                onPress={() => loadPosts(true)}
              >
                <Text style={styles.retryText}>Tekrar Dene</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.centerState}>
              <Ionicons name="book-outline" size={38} color={theme.textMuted} />
              <Text style={[styles.stateText, { color: theme.textMuted }]}>
                Bu filtrede henüz blog yazısı bulunamadı.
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
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 12,
  },
  headerBlock: {
    gap: 12,
    marginBottom: 4,
  },
  heroCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 107, 0, 0.92)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  heroCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  heroSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  searchBar: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 13,
    borderWidth: 1,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  categoriesRow: {
    gap: 8,
    paddingVertical: 2,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  catChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  inlineStatusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  inlineErrorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  inlineStatusText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  inlineRetryBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  inlineRetryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  cardTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '68%',
  },
  catDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  catBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  timeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 23,
    letterSpacing: -0.2,
  },
  cardExcerpt: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 10,
  },
  authorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  authorAvatar: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorAvatarText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  authorName: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  statsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statText: {
    fontSize: 12,
    fontWeight: '700',
  },
  centerState: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
  },
});
