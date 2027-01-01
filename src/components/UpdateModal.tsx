import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { useAppSettings } from '../context/AppSettingsContext';
import { UpdateCheckResult } from '../services/updateService';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 268435456;

interface UpdateModalProps {
  update: UpdateCheckResult | null;
  onClose: () => void;
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ update, onClose }) => {
  const { theme, triggerHaptic } = useAppSettings();
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [bytesInfo, setBytesInfo] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!update) return null;

  const canDirectInstall = Platform.OS === 'android' && !!update.apkDownloadUrl;

  const handleClose = () => {
    if (downloading && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setDownloading(false);
    setProgress(0);
    setBytesInfo('');
    setStatusMsg(null);
    setErrorMsg(null);
    onClose();
  };

  const handleFallbackBrowser = () => {
    const url = update.downloadUrl || update.releasePageUrl;
    Linking.openURL(url).catch(() => {});
    handleClose();
  };

  const handleInstall = async () => {
    triggerHaptic('medium');

    if (!canDirectInstall || !update.apkDownloadUrl) {
      handleFallbackBrowser();
      return;
    }

    setDownloading(true);
    setProgress(0);
    setBytesInfo('Bağlanılıyor...');
    setStatusMsg('APK uygulama içinde indiriliyor...');
    setErrorMsg(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const targetFile = new File(
        Paths.cache,
        `SpaceHey-Mobile-v${update.latestVersion}.apk`
      );

      const downloaded = await File.downloadFileAsync(update.apkDownloadUrl, targetFile, {
        idempotent: true,
        signal: controller.signal,
        onProgress: ({ bytesWritten, totalBytes }) => {
          if (totalBytes > 0) {
            const pct = Math.min(100, Math.round((bytesWritten / totalBytes) * 100));
            setProgress(pct);
            setBytesInfo(`${formatMb(bytesWritten)} / ${formatMb(totalBytes)} MB`);
          } else {
            setBytesInfo(`${formatMb(bytesWritten)} MB indirildi`);
          }
        },
      });

      setProgress(100);
      setStatusMsg('Kurulum ekranı açılıyor...');

      const contentUri = downloaded.contentUri;
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
        type: 'application/vnd.android.package-archive',
      });

      setDownloading(false);
      setStatusMsg(null);
    } catch (err: unknown) {
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
      setDownloading(false);
      setStatusMsg(null);
      if (!isAbort) {
        setErrorMsg(
          'Uygulama içi kurulum başlatılamadı. "Bilinmeyen uygulamaları yükle" iznini onaylayıp tekrar dene veya tarayıcıdan indir.'
        );
      }
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <Modal visible={!!update} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={downloading ? undefined : handleClose} />
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: theme.primarySoft }]}>
            {downloading ? (
              <ActivityIndicator size="large" color={theme.primary} />
            ) : (
              <Ionicons name="cloud-download" size={32} color={theme.primary} />
            )}
          </View>

          <Text style={[styles.title, { color: theme.text }]}>
            {downloading ? 'Güncelleme İndiriliyor...' : 'Yeni Güncelleme Hazır!'}
          </Text>

          <View style={[styles.versionPill, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.versionText, { color: theme.textMuted }]}>
              v{update.currentVersion}
            </Text>
            <Ionicons name="arrow-forward" size={14} color={theme.accentOrange} />
            <Text style={[styles.versionNew, { color: theme.primary }]}>
              v{update.latestVersion}
            </Text>
          </View>

          {downloading ? (
            <View style={styles.progressSection}>
              <View style={[styles.progressTrack, { backgroundColor: theme.surfaceElevated }]}>
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: theme.primary, width: `${progress}%` },
                  ]}
                />
              </View>
              <View style={styles.progressMeta}>
                <Text style={[styles.progressLabel, { color: theme.textSecondary }]}>
                  {statusMsg || 'İndiriliyor...'}
                </Text>
                <Text style={[styles.progressPct, { color: theme.primary }]}>
                  {progress > 0 ? `%${progress}` : ''} {bytesInfo ? `(${bytesInfo})` : ''}
                </Text>
              </View>
            </View>
          ) : (
            <ScrollView style={styles.notesBox} showsVerticalScrollIndicator={false}>
              <Text style={[styles.notesText, { color: theme.textSecondary }]}>
                {update.releaseNotes}
              </Text>
            </ScrollView>
          )}

          {errorMsg && (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.accentOrange },
              ]}
            >
              <Text style={[styles.errorText, { color: theme.text }]}>{errorMsg}</Text>
            </View>
          )}

          {!downloading && (
            <TouchableOpacity
              style={[styles.updateBtn, { backgroundColor: theme.primary }]}
              onPress={handleInstall}
              activeOpacity={0.85}
            >
              <Ionicons name="download-outline" size={18} color="#FFFFFF" />
              <Text style={styles.updateBtnText}>
                {canDirectInstall ? 'Şimdi Güncelle' : 'Güncelle (İndir)'}
              </Text>
            </TouchableOpacity>
          )}

          {errorMsg && !downloading && (
            <TouchableOpacity style={styles.laterBtn} onPress={handleFallbackBrowser}>
              <Text style={[styles.fallbackText, { color: theme.primary }]}>
                Tarayıcıdan İndir
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.laterBtn} onPress={handleClose}>
            <Text style={[styles.laterText, { color: theme.textMuted }]}>
              {downloading ? 'İndirmeyi İptal Et' : 'Daha Sonra'}
            </Text>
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
  progressSection: {
    width: '100%',
    gap: 8,
    marginVertical: 6,
  },
  progressTrack: {
    width: '100%',
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  progressPct: {
    fontSize: 12,
    fontWeight: '800',
  },
  errorBox: {
    width: '100%',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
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
  fallbackText: {
    fontSize: 13,
    fontWeight: '700',
  },
  laterText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
