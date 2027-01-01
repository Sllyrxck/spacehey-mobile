import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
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

const GITHUB_NEW_ISSUE_URL = 'https://github.com/Sllyrxck/spacehey-mobile/issues/new';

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
  const [category, setCategory] = useState<string>(CATEGORIES[0].id);
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');

  const buildReportText = () => {
    const cleanSummary = summary.trim() || `${category} hatası`;
    const cleanDetails = details.trim() || '(Açıklama girilmedi)';
    const deviceInfo = [
      `- **Uygulama Sürümü:** v${CURRENT_APP_VERSION}`,
      `- **Platform:** ${Platform.OS} (${Platform.Version})`,
      `- **Aktif Ekran:** ${currentScreen}`,
      `- **Tema:** ${settings.themeMode}`,
      `- **Kategori:** ${category}`,
    ].join('\n');

    return {
      title: `[Bug] ${category}: ${cleanSummary}`,
      body: `## Hata Açıklaması\n${cleanDetails}\n\n## Cihaz & Uygulama Bilgisi\n${deviceInfo}\n`,
    };
  };

  const resetAndClose = () => {
    setSummary('');
    setDetails('');
    onClose();
  };

  const handleOpenGitHubIssue = async () => {
    if (!summary.trim() && !details.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen kısaca neyin bozuk olduğunu yaz.');
      return;
    }
    triggerHaptic('light');
    const { title, body } = buildReportText();
    const url =
      `${GITHUB_NEW_ISSUE_URL}?labels=bug` +
      `&title=${encodeURIComponent(title)}` +
      `&body=${encodeURIComponent(body)}`;
    try {
      await Linking.openURL(url);
      resetAndClose();
    } catch {
      Alert.alert('Açılamadı', 'GitHub bağlantısı açılamadı. Paylaş butonuyla raporu kopyalayabilirsin.');
    }
  };

  const handleShareReport = async () => {
    if (!summary.trim() && !details.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen kısaca neyin bozuk olduğunu yaz.');
      return;
    }
    triggerHaptic('light');
    const { title, body } = buildReportText();
    try {
      await Share.share({
        title,
        message: `${title}\n\n${body}`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: theme.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderStrong,
              paddingBottom: Math.max(insets.bottom, 16) + 16,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />

          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="bug" size={19} color={theme.accentOrange} />
              <Text style={[styles.title, { color: theme.text }]}>Hata Bildir (Bug Report)</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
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
              placeholder="Örn: Ayarlar alt butonu kesiliyor"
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
            />

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
              NE OLDU? (DETAY)
            </Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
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
            />

            <View
              style={[
                styles.metaBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Ionicons name="information-circle-outline" size={16} color={theme.primary} />
              <Text style={[styles.metaText, { color: theme.textMuted }]}>
                Otomatik eklenecek: v{CURRENT_APP_VERSION} • {Platform.OS} {Platform.Version} •{' '}
                {currentScreen} • {settings.themeMode}
              </Text>
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
                onPress={handleShareReport}
                activeOpacity={0.8}
              >
                <Ionicons name="share-outline" size={17} color={theme.text} />
                <Text style={[styles.secondaryBtnText, { color: theme.text }]}>Paylaş</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                onPress={handleOpenGitHubIssue}
                activeOpacity={0.85}
              >
                <Ionicons name="logo-github" size={17} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>GitHub'da Bildir</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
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
    paddingBottom: 4,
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
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
