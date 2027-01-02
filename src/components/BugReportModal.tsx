import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';
import { CURRENT_APP_VERSION } from '../services/updateService';

const GITHUB_PRIVATE_REPORTS_API =
  'https://api.github.com/repos/Sllyrxck/spacehey-reports/issues';
// Injected at build time via GitHub Actions Secret (EXPO_PUBLIC_REPORT_TOKEN)
// Scoped strictly to Issues (Read & Write) on the private Sllyrxck/spacehey-reports repo.
const REPORT_GITHUB_TOKEN = (process.env.EXPO_PUBLIC_REPORT_TOKEN || '').trim();

const CATEGORIES = [
  { id: 'UI / Görünüm', icon: 'color-palette-outline' as const },
  { id: 'Mesajlar', icon: 'chatbubble-ellipses-outline' as const },
  { id: 'Bloglar', icon: 'book-outline' as const },
  { id: 'Giriş / Hesap', icon: 'person-outline' as const },
  { id: 'Çökme / Hız', icon: 'flash-outline' as const },
  { id: 'Diğer', icon: 'bug-outline' as const },
];

interface BugReportModalProps {
  visible: boolean;
  currentScreen: string;
  onClose: () => void;
}

export const BugReportModal: React.FC<BugReportModalProps> = ({
  visible,
  currentScreen,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { settings, theme, triggerHaptic } = useAppSettings();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [category, setCategory] = useState<string>(CATEGORIES[0].id);
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setAndroidKeyboardHeight(e.endCoordinates?.height || 0);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const resetAndClose = () => {
    Keyboard.dismiss();
    setSummary('');
    setDetails('');
    setErrorMsg(null);
    setSubmittedId(null);
    onClose();
  };

  const handleSubmitReport = async () => {
    if (submitting) return;
    if (!summary.trim() && !details.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen kısaca neyin bozuk olduğunu yaz.');
      return;
    }

    if (!REPORT_GITHUB_TOKEN) {
      setErrorMsg(
        'Özel rapor anahtarı bu derlemede tanımlı değil. Lütfen geliştiriciye bildir.'
      );
      return;
    }

    triggerHaptic('medium');
    setSubmitting(true);
    setErrorMsg(null);

    const cleanSummary = summary.trim() || `${category} hatası`;
    const cleanDetails = details.trim() || '(Açıklama girilmedi)';
    const issueTitle = `[Bug] ${category}: ${cleanSummary}`;
    const issueBody = [
      '## Hata Açıklaması',
      cleanDetails,
      '',
      '## Cihaz & Uygulama Bilgisi',
      `- **Uygulama Sürümü:** v${CURRENT_APP_VERSION}`,
      `- **Platform:** ${Platform.OS} (${Platform.Version})`,
      `- **Aktif Ekran:** ${currentScreen}`,
      `- **Tema:** ${settings.themeMode}`,
      `- **Kategori:** ${category}`,
      '',
    ].join('\n');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(GITHUB_PRIVATE_REPORTS_API, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${REPORT_GITHUB_TOKEN}`,
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({
          title: issueTitle,
          body: issueBody,
          labels: ['bug'],
        }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        number?: number;
        message?: string;
      };

      if (!res.ok || !data.number) {
        if (res.status === 401 || res.status === 403) {
          setErrorMsg('Rapor anahtarı geçersiz veya yetkisiz. Güncel sürümü kontrol et.');
        } else if (res.status === 429) {
          setErrorMsg('Çok sık rapor gönderildi. Birkaç dakika sonra tekrar dene.');
        } else {
          setErrorMsg('Rapor gönderilemedi. İnternet bağlantını kontrol edip tekrar dene.');
        }
        return;
      }

      Keyboard.dismiss();
      setSubmittedId(data.number);
      setSummary('');
      setDetails('');
    } catch {
      setErrorMsg('Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={resetAndClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: theme.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={resetAndClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderStrong,
              marginBottom: Platform.OS === 'android' ? androidKeyboardHeight : 0,
              paddingBottom:
                androidKeyboardHeight > 0 ? 14 : Math.max(insets.bottom, 16) + 16,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />

          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="bug" size={19} color={theme.accentOrange} />
              <Text style={[styles.title, { color: theme.text }]}>Hata Bildir (Özel)</Text>
            </View>
            <TouchableOpacity onPress={resetAndClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {submittedId !== null ? (
            <View style={styles.successBox}>
              <View style={[styles.successIconWrap, { backgroundColor: `${theme.onlineGreen}20` }]}>
                <Ionicons name="checkmark-circle" size={44} color={theme.onlineGreen} />
              </View>
              <Text style={[styles.successTitle, { color: theme.text }]}>
                Raporun İletildi {submittedId > 0 ? `(#${submittedId})` : ''}
              </Text>
              <Text style={[styles.successDesc, { color: theme.textSecondary }]}>
                Hata bildirimin herkese açık yayınlanmadan doğrudan geliştiriciye gizli olarak
                kaydedildi. Teşekkürler!
              </Text>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.doneBtn, { backgroundColor: theme.primary }]}
                onPress={resetAndClose}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView
              ref={scrollRef}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollContent}
            >
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>KATEGORİ</Text>
              <View style={styles.chipWrap}>
                {CATEGORIES.map((item) => {
                  const selected = category === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => {
                        triggerHaptic('selection');
                        setCategory(item.id);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? theme.primary : theme.surfaceElevated,
                          borderColor: selected ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={14}
                        color={selected ? '#FFFFFF' : theme.textMuted}
                      />
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? '#FFFFFF' : theme.text },
                        ]}
                      >
                        {item.id}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>KISA BAŞLIK</Text>
              <TextInput
                value={summary}
                onChangeText={setSummary}
                placeholder="Örn: Bloglarda arama yaparken klavye kapanıyor"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
                maxLength={100}
                returnKeyType="next"
              />

              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                NE OLDU? (DETAY)
              </Text>
              <TextInput
                value={details}
                onChangeText={setDetails}
                onFocus={() =>
                  setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120)
                }
                placeholder="Hangi ekranda, neye basınca oldu? Kısaca anlat..."
                placeholderTextColor={theme.textMuted}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={[
                  styles.input,
                  styles.textArea,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
                maxLength={2000}
              />

              <View
                style={[
                  styles.metaBox,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={16} color={theme.onlineGreen} />
                <Text style={[styles.metaText, { color: theme.textMuted }]}>
                  Gizli gönderim • v{CURRENT_APP_VERSION} • {Platform.OS} {Platform.Version} •{' '}
                  {currentScreen} • {settings.themeMode}
                </Text>
              </View>

              {errorMsg ? (
                <View
                  style={[
                    styles.errorBox,
                    { backgroundColor: 'rgba(239,68,68,0.12)', borderColor: '#EF4444' },
                  ]}
                >
                  <Ionicons name="alert-circle-outline" size={16} color="#EF4444" />
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  { backgroundColor: submitting ? theme.borderStrong : theme.primary },
                ]}
                onPress={handleSubmitReport}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="send" size={16} color="#FFFFFF" />
                )}
                <Text style={styles.primaryBtnText}>
                  {submitting ? 'Gönderiliyor...' : 'Raporu Gönder'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1.5,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: {
    minHeight: 92,
  },
  metaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  metaText: {
    flex: 1,
    fontSize: 11.5,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    color: '#EF4444',
    fontSize: 12.5,
    fontWeight: '600',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  successBox: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 10,
  },
  successIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  successDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  doneBtn: {
    width: '100%',
    marginTop: 8,
  },
});
