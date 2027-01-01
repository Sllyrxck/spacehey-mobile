import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView, WebViewProps } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';
import { BlogPostDetail, BlogPostSummary, fetchBlogDetail } from '../services/spaceheyApi';

const TypedWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

const BLOG_CUSTOM_CHROME_SCRIPT = `
(function() {
  try {
    var id = 'sh-blog-native-chrome';
    var style = document.getElementById(id);
    if (!style) {
      style = document.createElement('style');
      style.id = id;
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = [
      'nav .top, nav .links, footer { display: none !important; }',
      'body { padding-top: 0 !important; margin-top: 0 !important; }',
      '.container { margin-top: 0 !important; }'
    ].join('\\n');

    function hideBrokenImgs() {
      var imgs = document.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        var img = imgs[i];
        if (!img.dataset.shErrBound) {
          img.dataset.shErrBound = '1';
          img.addEventListener('error', function() {
            this.style.setProperty('display', 'none', 'important');
          });
        }
        if (img.complete && img.naturalWidth === 0) {
          img.style.setProperty('display', 'none', 'important');
        }
      }
    }
    hideBrokenImgs();
    setTimeout(hideBrokenImgs, 1500);
    setTimeout(hideBrokenImgs, 3500);
  } catch (e) {}
})();
true;
`;

interface BlogDetailScreenProps {
  postSummary: BlogPostSummary;
  onBack: () => void;
  onOpenProfile: (userId: string) => void;
}

export const BlogDetailScreen: React.FC<BlogDetailScreenProps> = ({
  postSummary,
  onBack,
  onOpenProfile,
}) => {
  const { theme, triggerHaptic } = useAppSettings();
  const webRef = useRef<WebView>(null);

  const [detail, setDetail] = useState<BlogPostDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'clean' | 'custom'>('clean');
  const [webLoading, setWebLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setViewMode('clean');
    fetchBlogDetail(postSummary.id)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        // Automatically switch to Custom CSS view when blog has custom styling/embeds!
        if (res.hasCustomCss && Platform.OS !== 'web') {
          setViewMode('custom');
        }
      })
      .catch(() => {
        if (active) setError('Yazı içeriği yüklenemedi.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postSummary.id]);

  const title = detail?.title || postSummary.title;
  const authorName = detail?.authorName || postSummary.authorName;
  const authorId = detail?.authorId || postSummary.authorId;
  const blogEntryUrl = `https://blog.spacehey.com/entry?id=${encodeURIComponent(postSummary.id)}`;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Sub-Header Back Bar + CSS/Sade Toggle */}
      <View
        style={[
          styles.navBar,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <TouchableOpacity
          onPress={() => {
            triggerHaptic('light');
            onBack();
          }}
          style={styles.backBtn}
          hitSlop={8}
        >
          <Ionicons name="arrow-back" size={20} color={theme.text} />
          <Text style={[styles.backText, { color: theme.text }]}>Bloglar</Text>
        </TouchableOpacity>

        <View
          style={[
            styles.modeToggle,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.modeBtn,
              viewMode === 'custom' && { backgroundColor: theme.primary },
            ]}
            onPress={() => {
              triggerHaptic('selection');
              setViewMode('custom');
            }}
          >
            <Ionicons
              name="color-wand"
              size={12}
              color={viewMode === 'custom' ? '#FFFFFF' : theme.textMuted}
            />
            <Text
              style={[
                styles.modeBtnText,
                { color: viewMode === 'custom' ? '#FFFFFF' : theme.textSecondary },
              ]}
            >
              Özel CSS
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modeBtn,
              viewMode === 'clean' && { backgroundColor: theme.primary },
            ]}
            onPress={() => {
              triggerHaptic('selection');
              setViewMode('clean');
            }}
          >
            <Ionicons
              name="book-outline"
              size={12}
              color={viewMode === 'clean' ? '#FFFFFF' : theme.textMuted}
            />
            <Text
              style={[
                styles.modeBtnText,
                { color: viewMode === 'clean' ? '#FFFFFF' : theme.textSecondary },
              ]}
            >
              Sade
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {viewMode === 'custom' && Platform.OS !== 'web' ? (
        <View style={styles.webWrap}>
          {webLoading && (
            <View style={[styles.webLoader, { backgroundColor: theme.background }]}>
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={[styles.loadingText, { color: theme.textMuted }]}>
                Özel blog tasarımı yükleniyor...
              </Text>
            </View>
          )}
          <TypedWebView
            ref={webRef}
            source={{ uri: blogEntryUrl }}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            domStorageEnabled
            javaScriptEnabled
            mixedContentMode="always"
            pullToRefreshEnabled
            scalesPageToFit
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            injectedJavaScript={BLOG_CUSTOM_CHROME_SCRIPT}
            onLoadStart={() => setWebLoading(true)}
            onLoadEnd={() => {
              setWebLoading(false);
              webRef.current?.injectJavaScript(BLOG_CUSTOM_CHROME_SCRIPT);
            }}
            onShouldStartLoadWithRequest={(req) => {
              const u = req.url || '';
              const profileMatch = u.match(/spacehey\.com\/profile\?id=(\d+)/i);
              if (profileMatch && profileMatch[1]) {
                onOpenProfile(profileMatch[1]);
                return false;
              }
              if (u.startsWith('http://') || u.startsWith('https://')) {
                try {
                  const host = new URL(u).hostname.toLowerCase();
                  if (!host.endsWith('spacehey.com') && !host.endsWith('spacehey.net')) {
                    if ((req as { isTopFrame?: boolean }).isTopFrame === false) {
                      return true;
                    }
                    Linking.openURL(u).catch(() => {});
                    return false;
                  }
                } catch {
                  return true;
                }
              }
              return true;
            }}
            style={{ flex: 1, backgroundColor: theme.background }}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Article Card */}
          <View
            style={[
              styles.articleCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.title, { color: theme.text }]}>{title}</Text>

            {/* Author Strip */}
            <TouchableOpacity
              style={[styles.authorRow, { borderColor: theme.border }]}
              onPress={() => {
                if (authorId) {
                  triggerHaptic('selection');
                  onOpenProfile(authorId);
                }
              }}
              activeOpacity={0.75}
            >
              {detail?.authorAvatar ? (
                <Image source={{ uri: detail.authorAvatar }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatarFallback, { backgroundColor: theme.primary }]}>
                  <Text style={styles.avatarLetter}>
                    {(authorName || 'S').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.authorMeta}>
                <Text style={[styles.authorName, { color: theme.text }]}>{authorName}</Text>
                <Text style={[styles.timeText, { color: theme.textMuted }]}>
                  {detail?.timeAgo || postSummary.timeAgo}
                </Text>
              </View>
              <View style={styles.metrics}>
                <View style={[styles.metricBadge, { backgroundColor: theme.surfaceElevated }]}>
                  <Ionicons name="star" size={13} color={theme.accentOrange} />
                  <Text style={[styles.metricText, { color: theme.text }]}>
                    {detail?.kudosCount ?? postSummary.kudosCount}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Content Body */}
            {loading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={[styles.loadingText, { color: theme.textMuted }]}>
                  Yazı hazırlanıyor...
                </Text>
              </View>
            ) : error ? (
              <Text style={[styles.errorText, { color: theme.accentOrange }]}>{error}</Text>
            ) : (
              <View style={styles.blocks}>
                {detail?.blocks.map((block, idx) =>
                  block.type === 'image' ? (
                    <Image
                      key={`img-${idx}`}
                      source={{ uri: block.value }}
                      style={[styles.inlineImage, { backgroundColor: theme.surfaceElevated }]}
                      resizeMode="contain"
                    />
                  ) : (
                    <Text
                      key={`txt-${idx}`}
                      style={[styles.bodyText, { color: theme.textSecondary }]}
                    >
                      {block.value}
                    </Text>
                  )
                )}
              </View>
            )}
          </View>

          {/* Comments Section */}
          {!loading && detail && (
            <View
              style={[
                styles.commentsCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.commentsHeader}>
                <Ionicons name="chatbubbles" size={17} color={theme.primary} />
                <Text style={[styles.commentsTitle, { color: theme.text }]}>
                  Yorumlar ({detail.commentsCount})
                </Text>
              </View>

              {detail.comments.length === 0 ? (
                <Text style={[styles.emptyComments, { color: theme.textMuted }]}>
                  Henüz yorum yapılmamış.
                </Text>
              ) : (
                <View style={styles.commentsList}>
                  {detail.comments.map((c) => (
                    <View
                      key={c.id}
                      style={[
                        styles.commentItem,
                        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.commentHeader}
                        onPress={() => c.authorId && onOpenProfile(c.authorId)}
                      >
                        {c.authorAvatar ? (
                          <Image source={{ uri: c.authorAvatar }} style={styles.commentAvatar} />
                        ) : (
                          <View
                            style={[
                              styles.commentAvatarFallback,
                              { backgroundColor: theme.primary },
                            ]}
                          >
                            <Text style={styles.commentAvatarLetter}>
                              {(c.authorName || 'U').charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}
                        <Text style={[styles.commentAuthor, { color: theme.text }]}>
                          {c.authorName}
                        </Text>
                        {c.timeAgo ? (
                          <Text style={[styles.commentTime, { color: theme.textMuted }]}>
                            • {c.timeAgo}
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                      <Text style={[styles.commentText, { color: theme.textSecondary }]}>
                        {c.text}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  modeToggle: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  modeBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  webWrap: {
    flex: 1,
  },
  webLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  scrollContent: {
    padding: 14,
    gap: 14,
    paddingBottom: 32,
  },
  articleCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  avatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  authorMeta: {
    flex: 1,
    gap: 2,
  },
  authorName: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  timeText: {
    fontSize: 12,
  },
  metrics: {
    flexDirection: 'row',
    gap: 6,
  },
  metricBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  metricText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  loadingBox: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
  },
  errorText: {
    fontSize: 14,
    fontWeight: '600',
  },
  blocks: {
    gap: 12,
  },
  bodyText: {
    fontSize: 15.5,
    lineHeight: 24,
  },
  inlineImage: {
    width: '100%',
    height: 240,
    borderRadius: 12,
  },
  commentsCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  commentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  commentsTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptyComments: {
    fontSize: 13,
  },
  commentsList: {
    gap: 10,
  },
  commentItem: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  commentAvatar: {
    width: 24,
    height: 24,
    borderRadius: 7,
  },
  commentAvatarFallback: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarLetter: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  commentAuthor: {
    fontSize: 13,
    fontWeight: '700',
  },
  commentTime: {
    fontSize: 11.5,
  },
  commentText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
});
