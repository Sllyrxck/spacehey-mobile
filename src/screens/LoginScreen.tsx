import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewNavigation, WebViewProps } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { SPACEHEY_URLS } from '../constants/spacehey';
import { useAppSettings } from '../context/AppSettingsContext';

const TypedWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

interface LoginScreenProps {
  onClose: () => void;
  onLoginSuccess: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onClose,
  onLoginSuccess,
}) => {
  const insets = useSafeAreaInsets();
  const { theme, triggerHaptic } = useAppSettings();
  const webRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [currentUrl, setCurrentUrl] = useState<string>(SPACEHEY_URLS.login);
  const completedRef = useRef(false);
  const sawLoginPageRef = useRef(false);

  const finishLogin = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    triggerHaptic('medium');
    onLoginSuccess();
    onClose();
  };

  const handleNavChange = (nav: WebViewNavigation) => {
    const u = (nav.url || '').toLowerCase();
    setCurrentUrl(nav.url || SPACEHEY_URLS.login);
    if (u.includes('spacehey.com/login')) {
      sawLoginPageRef.current = true;
      return;
    }
    if (
      sawLoginPageRef.current &&
      !completedRef.current &&
      (u.includes('spacehey.com/home') ||
        u.includes('spacehey.com/profile') ||
        u.includes('spacehey.com/notifications') ||
        u.includes('spacehey.com/requests'))
    ) {
      finishLogin();
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.background, paddingTop: insets.top },
      ]}
    >
      <View
        style={[
          styles.header,
          { backgroundColor: theme.headerBg, borderBottomColor: theme.headerBorder },
        ]}
      >
        <TouchableOpacity
          onPress={() => {
            triggerHaptic('light');
            onClose();
          }}
          hitSlop={8}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={21} color="#FFFFFF" />
          <Text style={styles.headerTitle}>SpaceHey Giriş</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={finishLogin}
          style={[styles.doneBtn, { backgroundColor: theme.onlineGreen }]}
          activeOpacity={0.85}
        >
          <Ionicons name="checkmark" size={16} color="#052E16" />
          <Text style={styles.doneBtnText}>Tamamlandı</Text>
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.infoBar,
          { backgroundColor: theme.surfaceElevated, borderBottomColor: theme.border },
        ]}
      >
        <Ionicons name="lock-closed" size={13} color={theme.onlineGreen} />
        <Text style={[styles.infoText, { color: theme.textMuted }]} numberOfLines={1}>
          {currentUrl}
        </Text>
      </View>

      {Platform.OS === 'web' ? (
        <View style={styles.webNote}>
          <Ionicons name="phone-portrait-outline" size={40} color={theme.primary} />
          <Text style={[styles.webNoteText, { color: theme.textSecondary }]}>
            Hesap bağlama işlemi Android / iOS uygulamasında güvenli oturum çereziyle çalışır.
          </Text>
        </View>
      ) : (
        <View style={styles.webWrap}>
          {loading && (
            <View style={styles.loader}>
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={[styles.loaderText, { color: theme.textMuted }]}>
                SpaceHey giriş sayfası açılıyor...
              </Text>
            </View>
          )}
          <TypedWebView
            ref={webRef}
            source={{ uri: SPACEHEY_URLS.login }}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            domStorageEnabled
            javaScriptEnabled
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            onNavigationStateChange={handleNavChange}
            style={{ flex: 1, backgroundColor: theme.background }}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  doneBtnText: {
    color: '#052E16',
    fontSize: 12.5,
    fontWeight: '800',
  },
  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  infoText: {
    fontSize: 11.5,
    flex: 1,
  },
  webWrap: {
    flex: 1,
  },
  loader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  loaderText: {
    fontSize: 12.5,
  },
  webNote: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  webNoteText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
});
