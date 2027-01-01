import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  PanResponder,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';
import {
  deleteNotification,
  fetchNotifications,
  FriendRequestItem,
  NotificationItem,
  respondToFriendRequest,
  triggerSpaceHeyActionUrl,
} from '../services/spaceheyApi';

interface SwipeableNotifRowProps {
  item: NotificationItem;
  icon: { name: string; color: string };
  onPress: () => void;
  onDelete: () => void;
}

const SwipeableNotifRow: React.FC<SwipeableNotifRowProps> = ({
  item,
  icon,
  onPress,
  onDelete,
}) => {
  const { theme, triggerHaptic } = useAppSettings();
  const translateX = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) =>
        Math.abs(gs.dx) > 12 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.4,
      onPanResponderMove: (_, gs) => {
        if (gs.dx < 0) {
          translateX.setValue(Math.max(gs.dx, -160));
        }
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dx < -90) {
          triggerHaptic('medium');
          Animated.timing(translateX, {
            toValue: -420,
            duration: 180,
            useNativeDriver: true,
          }).start(() => onDelete());
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  return (
    <View style={styles.swipeWrap}>
      <View style={styles.swipeDeleteBg}>
        <Ionicons name="trash-outline" size={20} color="#FFFFFF" />
        <Text style={styles.swipeDeleteText}>Sil</Text>
      </View>

      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        <TouchableOpacity
          style={[
            styles.notifCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          activeOpacity={0.85}
          onPress={onPress}
        >
          {item.actorAvatar ? (
            <Image source={{ uri: item.actorAvatar }} style={styles.notifAvatar} />
          ) : (
            <View style={[styles.notifIcon, { backgroundColor: `${icon.color}20` }]}>
              <Ionicons
                name={icon.name as keyof typeof Ionicons.glyphMap}
                size={18}
                color={icon.color}
              />
            </View>
          )}
          <View style={styles.notifBody}>
            <Text style={[styles.notifText, { color: theme.text }]} numberOfLines={3}>
              {item.text}
            </Text>
            {item.timeAgo ? (
              <Text style={[styles.notifTime, { color: theme.textMuted }]}>
                {item.timeAgo} • Silmek için sola kaydır
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

interface NotificationsScreenProps {
  sessionVersion: number;
  onRequestLogin: () => void;
  onOpenProfile: (userId: string) => void;
  onBadgeCountChange?: (count: number) => void;
}

function getNotifIcon(type: NotificationItem['type']): { name: string; color: string } {
  switch (type) {
    case 'comment':
      return { name: 'chatbubble', color: '#1D4ED8' };
    case 'friend':
      return { name: 'person-add', color: '#10B981' };
    case 'kudos':
      return { name: 'star', color: '#FF6B00' };
    default:
      return { name: 'notifications', color: '#6366F1' };
  }
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  sessionVersion,
  onRequestLogin,
  onOpenProfile,
  onBadgeCountChange,
}) => {
  const { theme, triggerHaptic } = useAppSettings();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [friendRequests, setFriendRequests] = useState<FriendRequestItem[]>([]);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchNotifications();
        setIsLoggedIn(res.isLoggedIn);
        setFriendRequests(res.friendRequests);
        setItems(res.items);
        onBadgeCountChange?.(res.friendRequests.length);
      } catch {
        setIsLoggedIn(false);
        setFriendRequests([]);
        setItems([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onBadgeCountChange]
  );

  useEffect(() => {
    load(false);
  }, [load, sessionVersion]);

  const handleRequestAction = async (req: FriendRequestItem, accept: boolean) => {
    triggerHaptic('medium');
    setBusyId(req.id);
    let ok = false;
    if (req.requestId) {
      ok = await respondToFriendRequest(req.requestId, accept ? 'accept' : 'decline');
    } else if (accept ? req.acceptUrl : req.declineUrl) {
      ok = await triggerSpaceHeyActionUrl((accept ? req.acceptUrl : req.declineUrl)!);
    }
    if (ok) {
      setFriendRequests((prev) => {
        const next = prev.filter((r) => r.id !== req.id);
        onBadgeCountChange?.(next.length);
        return next;
      });
    }
    setBusyId(null);
  };

  const handleDeleteNotification = (item: NotificationItem) => {
    setItems((prev) => prev.filter((n) => n.id !== item.id));
    if (item.notificationId) {
      deleteNotification(item.notificationId).catch(() => {});
    } else if (item.deleteUrl) {
      triggerSpaceHeyActionUrl(item.deleteUrl).catch(() => {});
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.centerSub, { color: theme.textMuted }]}>
          Bildirimler ve istekler yükleniyor...
        </Text>
      </View>
    );
  }

  if (!isLoggedIn) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.loginCard,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="notifications" size={34} color={theme.accentOrange} />
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Bildirimlerin</Text>
          <Text style={[styles.cardSub, { color: theme.textMuted }]}>
            Arkadaşlık isteklerini, yeni yorumları ve kudos&apos;ları görmek için giriş yap.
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

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.listContent}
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
      {/* Incoming Friend Requests Section */}
      {friendRequests.length > 0 && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Ionicons name="person-add" size={16} color={theme.onlineGreen} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Arkadaşlık İstekleri ({friendRequests.length})
            </Text>
          </View>

          {friendRequests.map((req) => (
            <View
              key={req.id}
              style={[
                styles.reqCard,
                { backgroundColor: theme.surface, borderColor: theme.borderStrong },
              ]}
            >
              <TouchableOpacity
                style={styles.reqTop}
                activeOpacity={0.8}
                onPress={() => {
                  triggerHaptic('light');
                  onOpenProfile(req.userId);
                }}
              >
                {req.avatar ? (
                  <Image source={{ uri: req.avatar }} style={styles.reqAvatar} />
                ) : (
                  <View style={[styles.reqAvatarFallback, { backgroundColor: theme.primary }]}>
                    <Text style={styles.avatarLetter}>
                      {req.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
                <View style={styles.reqMeta}>
                  <Text style={[styles.reqName, { color: theme.text }]} numberOfLines={1}>
                    {req.name}
                  </Text>
                  <Text style={[styles.reqSub, { color: theme.textMuted }]}>
                    {req.timeAgo
                      ? `Arkadaşlık isteği • ${req.timeAgo}`
                      : 'Sana arkadaşlık isteği gönderdi'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
              </TouchableOpacity>

              <View style={styles.reqActions}>
                <TouchableOpacity
                  disabled={busyId === req.id}
                  style={[styles.acceptBtn, { backgroundColor: theme.primary }]}
                  onPress={() => handleRequestAction(req, true)}
                  activeOpacity={0.85}
                >
                  <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  <Text style={styles.acceptText}>Kabul Et</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={busyId === req.id}
                  style={[
                    styles.declineBtn,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                  onPress={() => handleRequestAction(req, false)}
                  activeOpacity={0.85}
                >
                  <Ionicons name="close" size={16} color={theme.textSecondary} />
                  <Text style={[styles.declineText, { color: theme.textSecondary }]}>Reddet</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* General Notifications Section */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <Ionicons name="notifications" size={16} color={theme.accentOrange} />
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Bildirimler ({items.length})
          </Text>
        </View>

        {items.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="notifications-off-outline" size={34} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {friendRequests.length > 0
                ? 'Başka bildirim yok'
                : 'Henüz yeni bildirim yok'}
            </Text>
            <Text style={[styles.centerSub, { color: theme.textMuted }]}>
              Yenilemek için ekranı aşağı çekebilirsin.
            </Text>
          </View>
        ) : (
          items.map((item) => {
            const icon = getNotifIcon(item.type);
            return (
              <SwipeableNotifRow
                key={item.id}
                item={item}
                icon={icon}
                onPress={() => {
                  if (item.actorId) {
                    triggerHaptic('light');
                    onOpenProfile(item.actorId);
                  }
                }}
                onDelete={() => handleDeleteNotification(item)}
              />
            );
          })
        )}
      </View>
    </ScrollView>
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
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 18,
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
  listContent: {
    padding: 14,
    gap: 18,
    paddingBottom: 28,
  },
  sectionBlock: {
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
  reqCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 13,
    gap: 12,
  },
  reqTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reqAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  reqAvatarFallback: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },
  reqMeta: {
    flex: 1,
    gap: 2,
  },
  reqName: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  reqSub: {
    fontSize: 12.5,
  },
  reqActions: {
    flexDirection: 'row',
    gap: 8,
  },
  acceptBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 11,
  },
  acceptText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  declineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
  declineText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  swipeWrap: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
  },
  swipeDeleteBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 20,
    gap: 6,
    borderRadius: 14,
  },
  swipeDeleteText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  notifCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  notifIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  notifBody: {
    flex: 1,
    gap: 4,
  },
  notifText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
  },
  notifTime: {
    fontSize: 11.5,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
});
