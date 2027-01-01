import { Platform } from 'react-native';
import appConfig from '../../app.json';

export const GITHUB_REPO = 'Sllyrxck/spacehey-mobile';
export const CURRENT_APP_VERSION: string = appConfig.expo?.version || '1.0.0';

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseTitle: string;
  releaseNotes: string;
  apkDownloadUrl?: string;
  ipaDownloadUrl?: string;
  downloadUrl: string;
  releasePageUrl: string;
}

function normalizeVersion(v: string): number[] {
  return v
    .replace(/^v/i, '')
    .split('.')
    .map((part) => parseInt(part.replace(/[^\d]/g, ''), 10) || 0);
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = normalizeVersion(latest);
  const b = normalizeVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

export async function checkForGitHubUpdate(): Promise<UpdateCheckResult | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SpaceHey-Mobile-Client',
        'Cache-Control': 'no-cache',
      },
      cache: 'no-store',
    });

    if (res.status === 404) {
      return {
        hasUpdate: false,
        currentVersion: CURRENT_APP_VERSION,
        latestVersion: CURRENT_APP_VERSION,
        releaseTitle: `v${CURRENT_APP_VERSION}`,
        releaseNotes: '',
        downloadUrl: `https://github.com/${GITHUB_REPO}/releases`,
        releasePageUrl: `https://github.com/${GITHUB_REPO}/releases`,
      };
    }

    if (!res.ok) return null;

    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      html_url?: string;
      assets?: { name?: string; browser_download_url?: string }[];
    };

    const latestVersion = (data.tag_name || '').replace(/^v/i, '').trim();
    if (!latestVersion) return null;

    const apkAsset = (data.assets || []).find(
      (a) => a.name && a.name.toLowerCase().endsWith('.apk') && a.browser_download_url
    );
    const ipaAsset = (data.assets || []).find(
      (a) => a.name && a.name.toLowerCase().endsWith('.ipa') && a.browser_download_url
    );

    const hasUpdate = isNewerVersion(latestVersion, CURRENT_APP_VERSION);
    const releasePageUrl =
      data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`;
    const downloadUrl =
      Platform.OS === 'ios'
        ? ipaAsset?.browser_download_url || releasePageUrl
        : apkAsset?.browser_download_url || releasePageUrl;

    return {
      hasUpdate,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion,
      releaseTitle: data.name || `v${latestVersion}`,
      releaseNotes: (data.body || 'Yeni iyileştirmeler ve hata düzeltmeleri.').trim(),
      apkDownloadUrl: apkAsset?.browser_download_url,
      ipaDownloadUrl: ipaAsset?.browser_download_url,
      downloadUrl,
      releasePageUrl,
    };
  } catch {
    return null;
  }
}
