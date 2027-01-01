import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { fetchNotifications } from './spaceheyApi';
import { sendLocalNotification } from './notificationsService';

export const SPACEHEY_BG_CHECK_TASK = 'spacehey-background-check';
const BG_STATE_KEY = '@spacehey_bg_sync_state_v1';

interface BgSyncState {
  friendReqCount: number;
  notifCount: number;
  imUnreadCount: number;
}

/**
 * Checks SpaceHey /home HTML for any unread IM badge (e.g. "IM (2)" or unread count near im.spacehey.com).
 */
async function fetchUnreadImCount(): Promise<number> {
  try {
    const res = await fetch('https://spacehey.com/home', {
      method: 'GET',
      credentials: 'include',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return 0;
    const html = await res.text();
    if (/\/login/i.test(res.url || '')) return 0;

    // Pattern 1: im.spacehey.com link followed by count badge or "(N)"
    const imBadgeMatch =
      html.match(/im\.spacehey\.com[^<]{0,200}?(?:class="[^"]*count[^"]*"[^>]*>|\()\s*(\d+)\s*(?:<|\))/i) ||
      html.match(/Instant\s+Messages?[^<]{0,120}?(?:class="[^"]*count[^"]*"[^>]*>|\()\s*(\d+)\s*(?:<|\))/i) ||
      html.match(/>IM\s*\((\d+)\)</i);

    if (imBadgeMatch && imBadgeMatch[1]) {
      return parseInt(imBadgeMatch[1], 10) || 0;
    }
    return 0;
  } catch {
    return 0;
  }
}

async function runBackgroundCheck(): Promise<BackgroundTask.BackgroundTaskResult> {
  try {
    const [notifData, imUnreadCount] = await Promise.all([
      fetchNotifications(),
      fetchUnreadImCount(),
    ]);

    if (!notifData.isLoggedIn) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const reqCount = notifData.friendRequests.length;
    const notifCount = notifData.items.length;

    const rawPrev = await AsyncStorage.getItem(BG_STATE_KEY);
    const prev: BgSyncState | null = rawPrev ? (JSON.parse(rawPrev) as BgSyncState) : null;

    if (prev) {
      if (imUnreadCount > prev.imUnreadCount) {
        const diff = imUnreadCount - prev.imUnreadCount;
        await sendLocalNotification(
          '💬 Yeni SpaceHey Mesajı',
          diff === 1
            ? 'Okunmamış yeni bir mesajın var!'
            : `${diff} yeni okunmamış mesajın var!`
        );
      }

      if (reqCount > prev.friendReqCount) {
        const newest = notifData.friendRequests[0];
        await sendLocalNotification(
          'Yeni Arkadaşlık İsteği',
          newest
            ? `${newest.name} sana arkadaşlık isteği gönderdi!`
            : 'Yeni arkadaşlık isteğin var!'
        );
      }

      if (notifCount > prev.notifCount) {
        const newestItem = notifData.items[0];
        await sendLocalNotification(
          'Yeni SpaceHey Bildirimi',
          newestItem?.text || 'SpaceHey hesabında yeni bir etkinlik var!'
        );
      }
    }

    const nextState: BgSyncState = {
      friendReqCount: reqCount,
      notifCount,
      imUnreadCount,
    };
    await AsyncStorage.setItem(BG_STATE_KEY, JSON.stringify(nextState));

    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
}

// Must be defined at global scope for Android WorkManager headless wakeups
if (Platform.OS !== 'web') {
  try {
    if (!TaskManager.isTaskDefined(SPACEHEY_BG_CHECK_TASK)) {
      TaskManager.defineTask(SPACEHEY_BG_CHECK_TASK, runBackgroundCheck);
    }
  } catch {
    // Ignore if unavailable in current runtime
  }
}

export async function registerBackgroundCheckAsync(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) {
      return false;
    }
    const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(SPACEHEY_BG_CHECK_TASK);
    if (!alreadyRegistered) {
      await BackgroundTask.registerTaskAsync(SPACEHEY_BG_CHECK_TASK, {
        minimumInterval: 15,
      });
    }
    return true;
  } catch {
    return false;
  }
}
