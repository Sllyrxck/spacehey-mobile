import React from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppSettings } from '../context/AppSettingsContext';
import { UpdateCheckResult } from '../services/updateService';

interface UpdateModalProps {
  update: UpdateCheckResult | null;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ update, onClose }) => {
  const { theme, triggerHaptic } = useAppSettings();

  if (!update) return null;

  const handleInstall = () => {
    triggerHaptic('medium');
    const url = update.downloadUrl || update.releasePageUrl;
    Linking.openURL(url).catch(() => {});
    onClose();
  };

  return (
    <Modal visible={!!update} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="cloud-download" size={32} color={theme.primary} />
          </View>

          <Text style={[styles.title, { color: theme.text }]}>Yeni Güncelleme Hazır!</Text>

          <View style={[styles.versionPill, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.versionText, { color: theme.textMuted }]}>
              v{update.currentVersion}
            </Text>
            <Ionicons name="arrow-forward" size={14} color={theme.accentOrange} />
            <Text style={[styles.versionNew, { color: theme.primary }]}>
              v{update.latestVersion}
            </Text>
          </View>

          <ScrollView style={styles.notesBox} showsVerticalScrollIndicator={false}>
            <Text style={[styles.notesText, { color: theme.textSecondary }]}>
              {update.releaseNotes}
            </Text>
          </ScrollView>

          <TouchableOpacity
            style={[styles.updateBtn, { backgroundColor: theme.primary }]}
            onPress={handleInstall}
            activeOpacity={0.85}
          >
            <Ionicons name="download-outline" size={18} color="#FFFFFF" />
            <Text style={styles.updateBtnText}>
              {Platform.OS === 'ios' ? 'Güncelle (iOS IPA İndir)' : 'Güncelle (APK İndir)'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.laterBtn} onPress={onClose}>
            <Text style={[styles.laterText, { color: theme.textMuted }]}>Daha Sonra</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
  },
  versionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  versionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  versionNew: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  notesBox: {
    maxHeight: 140,
    width: '100%',
  },
  notesText: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  updateBtn: {
    marginTop: 4,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  updateBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  laterBtn: {
    paddingVertical: 6,
  },
  laterText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
