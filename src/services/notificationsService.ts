import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

let initialized = false;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function initNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (initialized) return true;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('spacehey-messages', {
        name: 'SpaceHey Mesajlar & Bildirimler',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 220, 120, 220],
        lightColor: '#1D4ED8',
        sound: 'default',
      });
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    initialized = finalStatus === 'granted';
    return initialized;
  } catch {
    return false;
  }
}

export async function sendLocalNotification(title: string, body: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await initNotifications();
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        ...(Platform.OS === 'android' ? { channelId: 'spacehey-messages' } : {}),
      },
      trigger: null,
    });
  } catch {
    // Ignore if notifications unavailable in current runtime
  }
}
