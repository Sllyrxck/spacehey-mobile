import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';
import {
  checkForGitHubUpdate,
  CURRENT_APP_VERSION,
  UpdateCheckResult,
} from '../services/updateService';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenLogin: () => void;
  onOpenBugReport: () => void;
  onUpdateFound: (update: UpdateCheckResult) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  onClose,
  onOpenLogin,
  onOpenBugReport,
  onUpdateFound,
}) => {
  const insets = useSafeAreaInsets();
  const { settings, theme, updateSetting, triggerHaptic } = useAppSettings();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const handleCheckUpdate = async () => {
    triggerHaptic('light');
    setCheckingUpdate(true);
    setUpdateMsg(null);
    const res = await checkForGitHubUpdate();
    setCheckingUpdate(false);
    if (!res) {
      setUpdateMsg('Güncelleme sunucusuna ulaşılamadı.');
    } else if (res.hasUpdate) {
      onClose();
      onUpdateFound(res);
    } else {
      setUpdateMsg(`En güncel sürümdesin (v${CURRENT_APP_VERSION})`);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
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
              <Ionicons name="settings" size={19} color={theme.primary} />
              <Text style={[styles.title, { color: theme.text }]}>SpaceHey Ayarları</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>GÖRÜNÜM TEMASI</Text>
          <View style={styles.themeRow}>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic('selection');
                updateSetting('themeMode', 'classic');
              }}
              style={[
                styles.themeCard,
                {
                  backgroundColor: '#EFF6FF',
                  borderColor:
                    settings.themeMode === 'classic' ? theme.primary : theme.border,
                  borderWidth: settings.themeMode === 'classic' ? 2 : 1,
                },
              ]}
            >
              <Ionicons name="sunny" size={19} color="#1D4ED8" />
              <Text style={[styles.themeLabel, { color: '#0F172A' }]}>Klasik</Text>
              <Text style={[styles.themeDesc, { color: '#475569' }]}>2006 mavi</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                triggerHaptic('selection');
                updateSetting('themeMode', 'dark');
              }}
              style={[
                styles.themeCard,
                {
                  backgroundColor: '#0B1736',
                  borderColor:
                    settings.themeMode === 'dark' ? '#3B82F6' : theme.border,
                  borderWidth: settings.themeMode === 'dark' ? 2 : 1,
                },
              ]}
            >
              <Ionicons name="moon" size={19} color="#60A5FA" />
              <Text style={[styles.themeLabel, { color: '#F1F5F9' }]}>Y2K Gece</Text>
              <Text style={[styles.themeDesc, { color: '#94A3B8' }]}>Lacivert</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                triggerHaptic('selection');
                updateSetting('themeMode', 'amoled');
              }}
              style={[
                styles.themeCard,
                {
                  backgroundColor: '#000000',
                  borderColor:
                    settings.themeMode === 'amoled' ? '#FF7A00' : theme.border,
                  borderWidth: settings.themeMode === 'amoled' ? 2 : 1,
                },
              ]}
            >
              <Ionicons name="contrast" size={19} color="#FFFFFF" />
              <Text style={[styles.themeLabel, { color: '#FFFFFF' }]}>AMOLED</Text>
              <Text style={[styles.themeDesc, { color: '#A1A1AA' }]}>Saf siyah</Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.rowCard,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>
                Dokunsal Geri Bildirim
              </Text>
              <Text style={[styles.rowDesc, { color: theme.textMuted }]}>
                Sekme ve butonlarda hafif titreşim
              </Text>
            </View>
            <Switch
              value={settings.hapticsEnabled}
              onValueChange={(val) => updateSetting('hapticsEnabled', val)}
              trackColor={{ false: theme.border, true: theme.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <TouchableOpacity
            style={[
              styles.updateRowBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
            onPress={handleCheckUpdate}
            disabled={checkingUpdate}
            activeOpacity={0.8}
          >
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Ionicons name="cloud-download-outline" size={18} color={theme.primary} />
            )}
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>
                Güncellemeleri Kontrol Et
              </Text>
              <Text style={[styles.rowDesc, { color: theme.textMuted }]}>
                {updateMsg || `Mevcut sürüm: v${CURRENT_APP_VERSION} • GitHub Releases`}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.updateRowBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
            onPress={() => {
              triggerHaptic('light');
              onOpenBugReport();
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="bug-outline" size={18} color={theme.accentOrange} />
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>
                Hata Bildir (Bug Report)
              </Text>
              <Text style={[styles.rowDesc, { color: theme.textMuted }]}>
                Sorunu tek tıkla GitHub Issues'a veya sohbete gönder
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.loginBtn, { backgroundColor: theme.primary }]}
            onPress={() => {
              triggerHaptic('light');
              onClose();
              onOpenLogin();
            }}
            activeOpacity={0.85}
          >
            <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
            <Text style={styles.loginBtnText}>SpaceHey Hesabını Bağla / Değiştir</Text>
          </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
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
    gap: 12,
  },
  scrollContent: {
    gap: 12,
    paddingBottom: 4,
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
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 4,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  themeCard: {
    flex: 1,
    borderRadius: 14,
    padding: 13,
    gap: 4,
  },
  themeLabel: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  themeDesc: {
    fontSize: 11.5,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowDesc: {
    fontSize: 11.5,
  },
  updateRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 11,
  },
  loginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 4,
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
