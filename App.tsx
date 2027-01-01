import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { TABS, TabKey } from './src/constants/spacehey';
import { AppSettingsProvider, useAppSettings } from './src/context/AppSettingsContext';
import { BlogPostSummary, fetchNotifications } from './src/services/spaceheyApi';
import { initNotifications, sendLocalNotification } from './src/services/notificationsService';
import { registerBackgroundCheckAsync } from './src/services/backgroundSyncService';
import {
  checkForGitHubUpdate,
  CURRENT_APP_VERSION,
  UpdateCheckResult,
} from './src/services/updateService';
import { TopBar } from './src/components/TopBar';
import { BottomTabBar } from './src/components/BottomTabBar';
import { SettingsModal } from './src/components/SettingsModal';
import { BugReportModal } from './src/components/BugReportModal';
import { UpdateModal } from './src/components/UpdateModal';
import { LoginScreen } from './src/screens/LoginScreen';
import { BlogsScreen } from './src/screens/BlogsScreen';
import { BlogDetailScreen } from './src/screens/BlogDetailScreen';
import { ExploreScreen } from './src/screens/ExploreScreen';
import { MessagesScreen } from './src/screens/MessagesScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

interface ToastAlert {
  title: string;
  body: string;
  targetTab: TabKey;
}

const SpaceHeyAppShell: React.FC = () => {
  const { theme, triggerHaptic } = useAppSettings();

  const [activeTab, setActiveTab] = useState<TabKey>('blogs');
  const [selectedPost, setSelectedPost] = useState<BlogPostSummary | null>(null);
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bugReportOpen, setBugReportOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [pendingUpdate, setPendingUpdate] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);

  const [notifBadge, setNotifBadge] = useState(0);
  const [msgBadge, setMsgBadge] = useState(0);
  const [toast, setToast] = useState<ToastAlert | null>(null);
  const prevReqCountRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showInAppToast = useCallback(
    (title: string, body: string, targetTab: TabKey) => {
      setToast({ title, body, targetTab });
      triggerHaptic('medium');
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), 4500);
    },
    [triggerHaptic]
  );

  // Check GitHub Releases automatically once on startup
  useEffect(() => {
    checkForGitHubUpdate()
      .then((res) => {
        if (res?.hasUpdate) {
          setPendingUpdate(res);
        }
      })
      .catch(() => {});
  }, []);

  // Initialize local Android/iOS notifications, 15-min background check & poll friend requests
  useEffect(() => {
    initNotifications().catch(() => {});
    registerBackgroundCheckAsync().catch(() => {});

    const checkRequests = async () => {
      try {
        const res = await fetchNotifications();
        if (!res.isLoggedIn) return;
        const reqCount = res.friendRequests.length;
        setNotifBadge(reqCount);
        if (prevReqCountRef.current !== null && reqCount > prevReqCountRef.current) {
          const newest = res.friendRequests[0];
          const title = 'Yeni Arkadaşlık İsteği';
          const body = newest
            ? `${newest.name} sana arkadaşlık isteği gönderdi!`
            : 'Yeni arkadaşlık isteğin var!';
          sendLocalNotification(title, body);
          showInAppToast(title, body, 'notifications');
        }
        prevReqCountRef.current = reqCount;
      } catch {
        // Ignore transient network errors
      }
    };

    checkRequests();
    const timer = setInterval(checkRequests, 180000);
    return () => {
      clearInterval(timer);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [sessionVersion, showInAppToast]);

  const handleIncomingMessage = useCallback(
    (sender: string, preview: string) => {
      const isAppBackground = AppState.currentState !== 'active';
      if (isAppBackground) {
        sendLocalNotification(`💬 ${sender}`, preview);
        setMsgBadge((c) => c + 1);
        return;
      }
      if (activeTab === 'messages') return;
      sendLocalNotification(`💬 ${sender}`, preview);
      setMsgBadge((c) => c + 1);
      showInAppToast(`💬 ${sender}`, preview, 'messages');
    },
    [activeTab, showInAppToast]
  );

  const handleManualUpdateCheck = useCallback(async () => {
    setCheckingUpdate(true);
    const res = await checkForGitHubUpdate();
    setCheckingUpdate(false);
    if (!res) {
      showInAppToast('Güncelleme Kontrolü', 'GitHub sunucusuna ulaşılamadı.', activeTab);
    } else if (res.hasUpdate) {
      setPendingUpdate(res);
    } else {
      showInAppToast(
        'En Güncel Sürümdesin',
        `SpaceHey Mobile v${CURRENT_APP_VERSION} güncel.`,
        activeTab
      );
    }
  }, [activeTab, showInAppToast]);

  const activeTabDef = TABS.find((t) => t.key === activeTab) || TABS[0];

  const handleSelectTab = useCallback((tab: TabKey) => {
    setSelectedPost(null);
    setViewingProfileId(null);
    setActiveTab(tab);
    if (tab === 'messages') setMsgBadge(0);
  }, []);

  const handleOpenProfile = useCallback((userId: string) => {
    setViewingProfileId(userId);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (loginOpen) {
        setLoginOpen(false);
        return true;
      }
      if (viewingProfileId) {
        setViewingProfileId(null);
        return true;
      }
      if (selectedPost) {
        setSelectedPost(null);
        return true;
      }
      if (activeTab !== 'blogs') {
        setActiveTab('blogs');
        return true;
      }
      return false;
    });

    return () => sub.remove();
  }, [activeTab, selectedPost, viewingProfileId, settingsOpen, loginOpen]);

  const headerTitle = viewingProfileId
    ? 'Üye Profili'
    : selectedPost
      ? 'Blog Okuyucu'
      : activeTabDef.label;

  const isMessagesVisible = activeTab === 'messages' && !viewingProfileId && !selectedPost;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.statusBarStyle} />

      <TopBar
        title={headerTitle}
        checkingUpdate={checkingUpdate}
        onCheckUpdate={handleManualUpdateCheck}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenLogin={() => setLoginOpen(true)}
      />

      {/* Sleek In-App Live Message / Request Notification Banner */}
      {toast && (
        <TouchableOpacity
          style={[
            styles.toastBanner,
            { backgroundColor: theme.primary, borderColor: theme.borderStrong },
          ]}
          activeOpacity={0.9}
          onPress={() => {
            handleSelectTab(toast.targetTab);
            setToast(null);
          }}
        >
          <Ionicons name="notifications" size={18} color="#FFFFFF" />
          <View style={styles.toastTextWrap}>
            <Text style={styles.toastTitle} numberOfLines={1}>
              {toast.title}
            </Text>
            <Text style={styles.toastBody} numberOfLines={1}>
              {toast.body}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color="#BFDBFE" />
        </TouchableOpacity>
      )}

      <View style={styles.contentArea}>
        {/* Keep MessagesScreen mounted in background for live real-time message alerts */}
        <MessagesScreen
          sessionVersion={sessionVersion}
          isActive={isMessagesVisible}
          onRequestLogin={() => setLoginOpen(true)}
          onOpenProfile={handleOpenProfile}
          onIncomingMessage={handleIncomingMessage}
        />

        {viewingProfileId ? (
          <ProfileScreen
            userId={viewingProfileId}
            sessionVersion={sessionVersion}
            onBack={() => setViewingProfileId(null)}
            onRequestLogin={() => setLoginOpen(true)}
            onOpenProfile={handleOpenProfile}
          />
        ) : selectedPost ? (
          <BlogDetailScreen
            postSummary={selectedPost}
            onBack={() => setSelectedPost(null)}
            onOpenProfile={handleOpenProfile}
          />
        ) : activeTab === 'blogs' ? (
          <BlogsScreen
            onOpenPost={(post) => setSelectedPost(post)}
            onOpenProfile={handleOpenProfile}
          />
        ) : activeTab === 'explore' ? (
          <ExploreScreen onOpenProfile={handleOpenProfile} />
        ) : activeTab === 'notifications' ? (
          <NotificationsScreen
            sessionVersion={sessionVersion}
            onRequestLogin={() => setLoginOpen(true)}
            onOpenProfile={handleOpenProfile}
            onBadgeCountChange={setNotifBadge}
          />
        ) : activeTab === 'profile' ? (
          <ProfileScreen
            sessionVersion={sessionVersion}
            onRequestLogin={() => setLoginOpen(true)}
            onOpenProfile={handleOpenProfile}
          />
        ) : null}
      </View>

      <BottomTabBar
        activeTab={activeTab}
        badges={{
          notifications: notifBadge,
          messages: msgBadge,
        }}
        onSelectTab={handleSelectTab}
      />

      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenLogin={() => {
          setSettingsOpen(false);
          setLoginOpen(true);
        }}
        onOpenBugReport={() => {
          setSettingsOpen(false);
          setBugReportOpen(true);
        }}
        onUpdateFound={(upd) => setPendingUpdate(upd)}
      />

      <BugReportModal
        visible={bugReportOpen}
        currentScreen={headerTitle}
        onClose={() => setBugReportOpen(false)}
      />

      <UpdateModal
        update={pendingUpdate}
        onClose={() => setPendingUpdate(null)}
      />

      {loginOpen && (
        <LoginScreen
          onClose={() => setLoginOpen(false)}
          onLoginSuccess={() => setSessionVersion((v) => v + 1)}
        />
      )}
    </View>
  );
};

export default function App() {
  if (Platform.OS === 'web') {
    return (
      <SafeAreaProvider>
        <AppSettingsProvider>
          <View style={styles.webStage}>
            <View style={styles.phoneFrame}>
              <SpaceHeyAppShell />
            </View>
          </View>
        </AppSettingsProvider>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AppSettingsProvider>
        <SpaceHeyAppShell />
      </AppSettingsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  contentArea: {
    flex: 1,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  toastTextWrap: {
    flex: 1,
    gap: 1,
  },
  toastTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  toastBody: {
    color: '#DBEAFE',
    fontSize: 12,
  },
  webStage: {
    flex: 1,
    backgroundColor: '#090F1E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  phoneFrame: {
    width: '100%',
    maxWidth: 412,
    height: '100%',
    maxHeight: 860,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: '#1E3A8A',
  },
});
