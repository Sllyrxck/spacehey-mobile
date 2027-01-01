import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView, WebViewProps } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';
import { fetchProfile, SpaceHeyProfile } from '../services/spaceheyApi';

const TypedWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

interface ProfileScreenProps {
  userId?: string;
  sessionVersion: number;
  onBack?: () => void;
  onRequestLogin: () => void;
  onOpenProfile: (userId: string) => void;
}

/**
 * Hides ONLY SpaceHey's outer website header/footer so the user's
 * custom HTML/CSS, backgrounds, blinkies, stickers, and music embeds
 * render 100% faithfully inside our native app shell.
 */
const CUSTOM_PROFILE_CHROME_SCRIPT = `
(function() {
  try {
    var id = 'sh-native-profile-chrome';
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

    // Gracefully hide genuinely dead/404 external images (e.g. expired Discord links)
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

const DISMISS_INTRO_OVERLAY_SCRIPT = `
(function() {
  try {
    var styleId = 'sh-dismiss-intro-style';
    var st = document.getElementById(styleId);
    if (!st) {
      st = document.createElement('style');
      st.id = styleId;
      (document.head || document.documentElement).appendChild(st);
    }
    st.textContent = [
      'html, body { overflow: auto !important; pointer-events: auto !important; }',
      'body::before, body::after, html::before, html::after { animation: none !important; pointer-events: none !important; opacity: 0 !important; display: none !important; }'
    ].join('\\n');

    var els = document.querySelectorAll('div, section, aside, a, img, input[type="checkbox"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.tagName === 'INPUT' && el.type === 'checkbox') {
        el.checked = true;
        continue;
      }
      var cs = window.getComputedStyle(el);
      if (cs.position === 'fixed') {
        var rect = el.getBoundingClientRect();
        var coversScreen = rect.width >= window.innerWidth * 0.65 && rect.height >= window.innerHeight * 0.5;
        var highZ = parseInt(cs.zIndex, 10) >= 50;
        if (coversScreen || highZ) {
          el.style.setProperty('display', 'none', 'important');
          el.style.setProperty('pointer-events', 'none', 'important');
        }
      }
    }
  } catch (e) {}
})();
true;
`;

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  userId,
  sessionVersion,
  onBack,
  onRequestLogin,
  onOpenProfile,
}) => {
  const { theme, triggerHaptic } = useAppSettings();
  const webRef = useRef<WebView>(null);

  const [profile, setProfile] = useState<SpaceHeyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Default to 'custom' so every user's SpaceHey HTML/CSS profile shows faithfully!
  const [viewMode, setViewMode] = useState<'custom' | 'clean'>('custom');
  const [webLoading, setWebLoading] = useState(true);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchProfile(userId);
        setProfile(res);
      } catch {
        setProfile(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    load(false);
  }, [load, sessionVersion]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.centerSub, { color: theme.textMuted }]}>Profil yükleniyor...</Text>
      </View>
    );
  }

  // Own profile requested while signed out
  if (!userId && (!profile || !profile.isLoggedIn)) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.loginCard,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="person-circle" size={44} color={theme.primary} />
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>SpaceHey Profilin</Text>
          <Text style={[styles.cardSub, { color: theme.textMuted }]}>
            Kendi özel CSS profilini, Top 8 arkadaşlarını, mesajlarını ve bildirimlerini görmek
            için SpaceHey hesabına giriş yap.
          </Text>
          <TouchableOpacity
            style={[styles.loginBtn, { backgroundColor: theme.primary }]}
            onPress={() => {
              triggerHaptic('medium');
              onRequestLogin();
            }}
            activeOpacity={0.85}
          >
            <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
            <Text style={styles.loginBtnText}>SpaceHey ile Giriş Yap</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Ionicons name="alert-circle-outline" size={42} color={theme.accentOrange} />
        <Text style={[styles.centerSub, { color: theme.textMuted }]}>
          Profil bilgisi alınamadı.
        </Text>
      </View>
    );
  }

  const targetProfileUrl =
    profile.profileUrl ||
    (profile.id ? `https://spacehey.com/profile?id=${profile.id}` : 'https://spacehey.com/home');

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Compact Native Profile Control Bar */}
      <View
        style={[
          styles.navBar,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.navLeft}>
          {onBack && (
            <TouchableOpacity
              onPress={() => {
                triggerHaptic('light');
                onBack();
              }}
              style={styles.backBtn}
              hitSlop={8}
            >
              <Ionicons name="arrow-back" size={20} color={theme.text} />
            </TouchableOpacity>
          )}
          <Text style={[styles.navName, { color: theme.text }]} numberOfLines={1}>
            {profile.name}
          </Text>
          {profile.isOnline && (
            <View style={[styles.onlineMiniDot, { backgroundColor: theme.onlineGreen }]} />
          )}
        </View>

        {/* Controls: Skip Intro + Toggle between Faithful Custom SpaceHey Profile vs Clean Native Card */}
        <View style={styles.navRight}>
          {viewMode === 'custom' && Platform.OS !== 'web' && (
            <TouchableOpacity
              onPress={() => {
                triggerHaptic('medium');
                webRef.current?.injectJavaScript(DISMISS_INTRO_OVERLAY_SCRIPT);
              }}
              style={[
                styles.skipBtn,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
              activeOpacity={0.8}
            >
              <Ionicons name="play-skip-forward" size={12} color={theme.accentOrange} />
              <Text style={[styles.skipBtnText, { color: theme.textSecondary }]}>İntro Geç</Text>
            </TouchableOpacity>
          )}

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
                CSS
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
                name="layers-outline"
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
      </View>

      {/* Mode 1: Faithful Custom SpaceHey HTML/CSS Profile */}
      {viewMode === 'custom' && Platform.OS !== 'web' ? (
        <View style={styles.webWrap}>
          {webLoading && (
            <View style={[styles.webLoader, { backgroundColor: theme.background }]}>
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={[styles.webLoaderText, { color: theme.textMuted }]}>
                Özel profil yükleniyor...
              </Text>
            </View>
          )}
          <TypedWebView
            ref={webRef}
            source={{ uri: targetProfileUrl }}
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
            injectedJavaScript={CUSTOM_PROFILE_CHROME_SCRIPT}
            onLoadStart={() => setWebLoading(true)}
            onLoadEnd={() => {
              setWebLoading(false);
              webRef.current?.injectJavaScript(CUSTOM_PROFILE_CHROME_SCRIPT);
            }}
            onShouldStartLoadWithRequest={(req) => {
              const u = req.url || '';
              // Tapping another user's profile inside custom CSS opens them cleanly
              const otherProfileMatch = u.match(/spacehey\.com\/profile\?id=(\d+)/i);
              if (
                otherProfileMatch &&
                otherProfileMatch[1] &&
                otherProfileMatch[1] !== profile.id
              ) {
                onOpenProfile(otherProfileMatch[1]);
                return false;
              }
              if (
                u.startsWith('http://') ||
                u.startsWith('https://')
              ) {
                try {
                  const host = new URL(u).hostname.toLowerCase();
                  if (!host.endsWith('spacehey.com') && !host.endsWith('spacehey.net')) {
                    // Allow embedded media iframes (YouTube/Spotify/etc.), open top-level external clicks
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
        /* Mode 2: Clean Native Card View (or Web fallback) */
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          }
        >
          {/* Profile Hero Card */}
          <View
            style={[
              styles.heroCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={[styles.banner, { backgroundColor: theme.headerBg }]} />
            <View style={styles.heroBody}>
              <View style={[styles.avatarRing, { borderColor: theme.surface }]}>
                {profile.avatar ? (
                  <Image source={{ uri: profile.avatar }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatarFallback, { backgroundColor: theme.primary }]}>
                    <Text style={styles.avatarLetter}>
                      {(profile.name || 'S').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.nameRow}>
                <Text style={[styles.displayName, { color: theme.text }]}>{profile.name}</Text>
                {profile.isOnline && (
                  <View style={[styles.onlinePill, { backgroundColor: `${theme.onlineGreen}22` }]}>
                    <View style={[styles.onlineDot, { backgroundColor: theme.onlineGreen }]} />
                    <Text style={[styles.onlineText, { color: theme.onlineGreen }]}>ONLINE</Text>
                  </View>
                )}
              </View>

              {profile.mood ? (
                <View style={[styles.moodPill, { backgroundColor: theme.surfaceElevated }]}>
                  <Ionicons name="sparkles" size={13} color={theme.accentOrange} />
                  <Text style={[styles.moodText, { color: theme.textSecondary }]}>
                    Mood: {profile.mood}
                  </Text>
                </View>
              ) : null}

              <View style={styles.statsRow}>
                <View style={[styles.statBox, { backgroundColor: theme.surfaceElevated }]}>
                  <Text style={[styles.statVal, { color: theme.primary }]}>
                    {profile.friendCount ?? profile.friends.length}
                  </Text>
                  <Text style={[styles.statLabel, { color: theme.textMuted }]}>Arkadaş</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: theme.surfaceElevated }]}>
                  <Text style={[styles.statVal, { color: theme.accentOrange }]}>
                    #{profile.id || '—'}
                  </Text>
                  <Text style={[styles.statLabel, { color: theme.textMuted }]}>SpaceHey ID</Text>
                </View>
              </View>
            </View>
          </View>

          {profile.aboutMe ? (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons name="person-outline" size={16} color={theme.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Hakkımda</Text>
              </View>
              <Text style={[styles.sectionBody, { color: theme.textSecondary }]}>
                {profile.aboutMe}
              </Text>
            </View>
          ) : null}

          {profile.whoIdLikeToMeet ? (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons name="heart-outline" size={16} color={theme.accentOrange} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Tanışmak İstediklerim
                </Text>
              </View>
              <Text style={[styles.sectionBody, { color: theme.textSecondary }]}>
                {profile.whoIdLikeToMeet}
              </Text>
            </View>
          ) : null}

          {profile.interests.length > 0 && (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons name="musical-notes-outline" size={16} color={theme.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>İlgi Alanları</Text>
              </View>
              <View style={styles.interestList}>
                {profile.interests.map((item, idx) => (
                  <View
                    key={`${item.label}-${idx}`}
                    style={[
                      styles.interestRow,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.interestLabel, { color: theme.primary }]}>
                      {item.label}
                    </Text>
                    <Text style={[styles.interestVal, { color: theme.textSecondary }]}>
                      {item.value}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {profile.friends.length > 0 && (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons name="people" size={16} color={theme.accentOrange} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Top Arkadaşlar ({profile.friends.length})
                </Text>
              </View>
              <View style={styles.friendsGrid}>
                {profile.friends.map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={styles.friendItem}
                    onPress={() => {
                      triggerHaptic('selection');
                      onOpenProfile(f.id);
                    }}
                  >
                    {f.avatar ? (
                      <Image source={{ uri: f.avatar }} style={styles.friendAvatar} />
                    ) : (
                      <View
                        style={[
                          styles.friendAvatarFallback,
                          { backgroundColor: theme.primarySoft },
                        ]}
                      >
                        <Ionicons name="person" size={20} color={theme.primary} />
                      </View>
                    )}
                    <Text style={[styles.friendName, { color: theme.text }]} numberOfLines={1}>
                      {f.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  centerSub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  loginCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: '900',
  },
  cardSub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  loginBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 12,
    width: '100%',
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 10,
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  backBtn: {
    padding: 2,
  },
  navName: {
    fontSize: 15,
    fontWeight: '800',
    flexShrink: 1,
  },
  onlineMiniDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  navRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  skipBtnText: {
    fontSize: 11,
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
    position: 'relative',
  },
  webLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  webLoaderText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 14,
    gap: 14,
    paddingBottom: 32,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  banner: {
    height: 76,
    width: '100%',
  },
  heroBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    alignItems: 'center',
    marginTop: -44,
    gap: 8,
  },
  avatarRing: {
    width: 88,
    height: 88,
    borderRadius: 24,
    borderWidth: 4,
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
  avatarLetter: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  displayName: {
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  onlineText: {
    fontSize: 10.5,
    fontWeight: '900',
  },
  moodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  moodText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 4,
  },
  statBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    fontSize: 16,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  sectionBody: {
    fontSize: 14,
    lineHeight: 21,
  },
  interestList: {
    gap: 8,
  },
  interestRow: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 3,
  },
  interestLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  interestVal: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  friendsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  friendItem: {
    width: '22%',
    alignItems: 'center',
    gap: 5,
  },
  friendAvatar: {
    width: 60,
    height: 60,
    borderRadius: 14,
  },
  friendAvatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendName: {
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
});
