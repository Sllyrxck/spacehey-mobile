export interface BlogPostSummary {
  id: string;
  title: string;
  authorId: string;
  authorName: string;
  categoryId?: string;
  categoryName?: string;
  excerpt: string;
  commentsCount: number;
  kudosCount: number;
  timestamp: number;
  timeAgo: string;
}

export interface BlogContentBlock {
  type: 'text' | 'image';
  value: string;
}

export interface BlogComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  timeAgo: string;
}

export interface BlogPostDetail {
  id: string;
  title: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  categoryName?: string;
  timeAgo: string;
  kudosCount: number;
  commentsCount: number;
  hasCustomCss: boolean;
  blocks: BlogContentBlock[];
  comments: BlogComment[];
}

export interface SpaceHeyPerson {
  id: string;
  name: string;
  avatar?: string;
  isOnline: boolean;
}

export interface ProfileInterest {
  label: string;
  value: string;
}

export interface SpaceHeyProfile {
  id: string;
  profileUrl: string;
  name: string;
  avatar?: string;
  isOnline: boolean;
  mood?: string;
  statusLine?: string;
  aboutMe?: string;
  whoIdLikeToMeet?: string;
  interests: ProfileInterest[];
  friends: SpaceHeyPerson[];
  friendCount?: number;
  isLoggedIn: boolean;
  isOwnProfile?: boolean;
}

export interface NotificationItem {
  id: string;
  notificationId?: string;
  text: string;
  timeAgo: string;
  actorId?: string;
  actorName?: string;
  actorAvatar?: string;
  deleteUrl?: string;
  type: 'comment' | 'friend' | 'kudos' | 'general';
}

export interface FriendRequestItem {
  id: string;
  requestId?: string;
  userId: string;
  name: string;
  avatar?: string;
  timeAgo?: string;
  acceptUrl?: string;
  declineUrl?: string;
}

export interface MessageThread {
  id: string;
  partnerId?: string;
  partnerName: string;
  partnerAvatar?: string;
  lastMessage: string;
  timeAgo: string;
  unread: boolean;
}

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,tr;q=0.8',
};

export function decodeHtml(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&raquo;/gi, '»')
    .replace(/&laquo;/gi, '«')
    .replace(/&hellip;/gi, '…')
    .replace(/&zwj;/gi, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return '';
      }
    });
}

export function stripTags(html: string): string {
  return decodeHtml(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

export function formatRelativeTime(unixSeconds: number): string {
  if (!unixSeconds || Number.isNaN(unixSeconds)) return 'Yakın zamanda';
  const nowSec = Math.floor(Date.now() / 1000);
  const diff = Math.max(0, nowSec - unixSeconds);
  if (diff < 60) return 'Az önce';
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} sa önce`;
  if (diff < 2592000) return `${Math.floor(diff / 86400)} gün önce`;
  return `${Math.floor(diff / 2592000)} ay önce`;
}

const avatarCache = new Map<string, string>();
const blogFeedCache = new Map<string, { ts: number; data: BlogPostSummary[] }>();
let cachedFriendsUrl: string | null = null;
let allFriendsCache: { ts: number; data: SpaceHeyPerson[] } | null = null;
let onlineFriendsCache: { ts: number; data: SpaceHeyPerson[] } | null = null;

let rateLimitedUntil = 0;

async function fetchHtml(
  url: string,
  timeoutMs = 10000,
  externalSignal?: AbortSignal
): Promise<{ html: string; finalUrl: string; status: number }> {
  if (Date.now() < rateLimitedUntil) {
    throw new Error('RATE_LIMITED');
  }
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...REQUEST_HEADERS,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.status === 429) {
      // Back off for 90 seconds if SpaceHey rate-limits us
      rateLimitedUntil = Date.now() + 90000;
      throw new Error('RATE_LIMITED');
    }
    const html = await res.text();
    return { html, finalUrl: res.url || url, status: res.status };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function detectLoggedIn(html: string): boolean {
  return (
    /href="[^"]*\/logout"/i.test(html) ||
    /action="[^"]*\/logout"/i.test(html) ||
    /href="https:\/\/spacehey\.com\/settings"/i.test(html)
  );
}

/**
 * Fetches live SpaceHey blog entries (Top, Recent, Category, or Search).
 */
export async function fetchBlogFeed(options: {
  sort?: 'top' | 'recent';
  categoryId?: string;
  query?: string;
  forceRefresh?: boolean;
  signal?: AbortSignal;
}): Promise<BlogPostSummary[]> {
  const cleanQuery = (options.query || '').trim();
  const catId = options.categoryId || 'all';
  const sort = options.sort || 'top';
  const cacheKey = `${sort}|${catId}|${cleanQuery.toLowerCase()}`;

  if (!options.forceRefresh) {
    const cached = blogFeedCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 60000) {
      return cached.data;
    }
  }

  let url = 'https://blog.spacehey.com/';
  if (cleanQuery) {
    url = `https://blog.spacehey.com/search?q=${encodeURIComponent(cleanQuery)}`;
  } else if (catId !== 'all') {
    url = `https://blog.spacehey.com/category?id=${encodeURIComponent(catId)}`;
  } else if (sort === 'recent') {
    url = 'https://blog.spacehey.com/recent';
  }

  const { html } = await fetchHtml(url, 10000, options.signal);
  const posts: BlogPostSummary[] = [];
  const seen = new Set<string>();

  const chunks = html.split('<div class="entry">');
  for (let i = 1; i < chunks.length; i++) {
    const chunk = chunks[i].slice(0, 2600);

    const idMatch = chunk.match(/href="(?:https?:\/\/blog\.spacehey\.com)?\/entry\?id=(\d+)"/i);
    if (!idMatch) continue;
    const id = idMatch[1];
    if (seen.has(id)) continue;

    const titleMatch = chunk.match(/<h3 class="title">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    const title = titleMatch ? stripTags(titleMatch[1]) : '';
    if (!title) continue;

    const timeMatch = chunk.match(/<time class="ago">(\d+)<\/time>/i);
    const timestamp = timeMatch ? parseInt(timeMatch[1], 10) : 0;

    const authorMatch = chunk.match(/by\s*<a href="[^"]*(?:user|profile)\?id=(\d+)"[^>]*>([\s\S]*?)<\/a>/i);
    const authorId = authorMatch ? authorMatch[1] : '';
    const authorName = authorMatch ? stripTags(authorMatch[2]) : 'SpaceHey';

    const commentsMatch = chunk.match(/(\d+)\s*Comments?/i);
    const commentsCount = commentsMatch ? parseInt(commentsMatch[1], 10) : 0;

    const kudosMatch = chunk.match(/(\d+)\s*Kudos/i);
    const kudosCount = kudosMatch ? parseInt(kudosMatch[1], 10) : 0;

    const catMatch = chunk.match(/Category:\s*<a href="[^"]*category\?id=(\d+)"[^>]*>([\s\S]*?)<\/a>/i);
    const categoryId = catMatch ? catMatch[1] : undefined;
    const categoryName = catMatch ? stripTags(catMatch[2]) : undefined;

    // Extract clean excerpt paragraph (ignoring category & continue reading links)
    let excerpt = '';
    const innerMatch = chunk.match(/<div class="inner">([\s\S]*?)<\/div>/i);
    if (innerMatch) {
      const pMatches = innerMatch[1].match(/<p(?:\s+[^>]*)?>([\s\S]*?)<\/p>/gi) || [];
      for (const pTag of pMatches) {
        if (/class="category"/i.test(pTag)) continue;
        const cleaned = stripTags(
          pTag
            .replace(/<a[^>]*>[\s\S]*?(?:Continue Reading|View Blog Entry|Read Blog Entry)[\s\S]*?<\/a>/gi, '')
        );
        if (cleaned.length > 4) {
          excerpt = cleaned;
          break;
        }
      }
    }

    seen.add(id);
    posts.push({
      id,
      title,
      authorId,
      authorName,
      categoryId,
      categoryName,
      excerpt,
      commentsCount,
      kudosCount,
      timestamp,
      timeAgo: formatRelativeTime(timestamp),
    });
  }

  if (posts.length > 0) {
    blogFeedCache.set(cacheKey, { ts: Date.now(), data: posts });
  }
  return posts;
}

/**
 * Fetches full blog post content, images, author details, and comments.
 */
export async function fetchBlogDetail(id: string): Promise<BlogPostDetail> {
  const { html } = await fetchHtml(`https://blog.spacehey.com/entry?id=${encodeURIComponent(id)}`);

  const titleMatch = html.match(/<h1 class="title"[^>]*>([\s\S]*?)<\/h1>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : 'Blog Yazısı';

  const authorSection = html.match(/<div class="author-details">([\s\S]*?)<\/div>/i)?.[1] || '';
  const authorIdMatch =
    authorSection.match(/profile\?id=(\d+)/i) || authorSection.match(/user\?id=(\d+)/i);
  const authorId = authorIdMatch ? authorIdMatch[1] : '';

  const authorNameMatch =
    authorSection.match(/itemprop="name"[^>]*>([\s\S]*?)<\/span>/i) ||
    authorSection.match(/<a[^>]*profile\?id=\d+[^>]*>([\s\S]*?)<\/a>/i);
  const authorName = authorNameMatch ? stripTags(authorNameMatch[1]) : 'SpaceHey Üyesi';

  const avatarMatch =
    html.match(/<img[^>]*class="[^"]*pfp[^"]*"[^>]*src="([^"]+)"/i) ||
    html.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i);
  const authorAvatar = avatarMatch ? decodeHtml(avatarMatch[1]) : undefined;

  const timeMatch = html.match(/<time class="ago">(\d+)<\/time>/i);
  const timeAgo = timeMatch ? formatRelativeTime(parseInt(timeMatch[1], 10)) : 'Yakın zamanda';

  const catMatch = html.match(/Category:\s*<a[^>]*>([\s\S]*?)<\/a>/i);
  const categoryName = catMatch ? stripTags(catMatch[1]) : undefined;

  const kudosMatch = html.match(/(\d+)\s*Kudos/i);
  const kudosCount = kudosMatch ? parseInt(kudosMatch[1], 10) : 0;

  const commentsCountMatch = html.match(/itemprop="commentCount"[^>]*content="(\d+)"/i);
  const commentsCount = commentsCountMatch ? parseInt(commentsCountMatch[1], 10) : 0;

  // Parse articleBody into structured text & image blocks + detect custom blog CSS
  const blocks: BlogContentBlock[] = [];
  let hasCustomCss = false;
  const bodyStart = html.indexOf('itemprop="articleBody"');
  if (bodyStart !== -1) {
    const afterStart = html.slice(bodyStart);
    const openEnd = afterStart.indexOf('>');
    // Find end before comments/kudos section
    const endMarker = afterStart.search(/<div class="kudos|<div class="comments|<div class="heading">/i);
    const rawBody = afterStart.slice(openEnd + 1, endMarker > 0 ? endMarker : 20000);
    hasCustomCss =
      /<style[\s>]/i.test(rawBody) ||
      /<iframe[\s>]/i.test(rawBody) ||
      /style="[^"]*(?:background|font-family|animation|gradient)/i.test(rawBody);

    // Split by <img> tags to preserve text/image order
    const tokenRegex = /<img[^>]*src="([^"]+)"[^>]*>/gi;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = tokenRegex.exec(rawBody)) !== null) {
      const before = stripTags(rawBody.slice(lastIndex, match.index));
      if (before) blocks.push({ type: 'text', value: before });

      const imgSrc = decodeHtml(match[1]);
      if (imgSrc && !imgSrc.includes('/icons/') && !imgSrc.includes('/emojis/')) {
        blocks.push({ type: 'image', value: imgSrc });
      }
      lastIndex = tokenRegex.lastIndex;
    }

    const tail = stripTags(rawBody.slice(lastIndex));
    if (tail) blocks.push({ type: 'text', value: tail });
  }

  if (blocks.length === 0) {
    blocks.push({ type: 'text', value: 'Bu yazı metin veya görsel içermiyor.' });
  }

  // Parse comments
  const comments: BlogComment[] = [];
  const commentRows = html.match(/<tr[^>]*id="comment-\d+"[^>]*>[\s\S]*?<\/tr>/gi) || [];
  for (const row of commentRows.slice(0, 25)) {
    const cid = row.match(/id="comment-(\d+)"/i)?.[1] || String(comments.length);
    const cAuthorMatch = row.match(/href="[^"]*profile\?id=(\d+)"[^>]*>[\s\S]*?<p>([\s\S]*?)<\/p>/i);
    const cAvatar = row.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i)?.[1];
    const cTime = row.match(/<time class="ago">(\d+)<\/time>/i)?.[1];
    const tds = row.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
    const bodyTd = tds[1] || '';
    const cleanedText = stripTags(
      bodyTd
        .replace(/<p>\s*<b>[\s\S]*?<\/b>\s*<\/p>/i, '')
        .replace(/<div class="comment-replies">[\s\S]*/i, '')
        .replace(/<a[^>]*report[\s\S]*?<\/a>/gi, '')
    );

    if (cleanedText) {
      comments.push({
        id: cid,
        authorId: cAuthorMatch ? cAuthorMatch[1] : '',
        authorName: cAuthorMatch ? stripTags(cAuthorMatch[2]) : 'Üye',
        authorAvatar: cAvatar ? decodeHtml(cAvatar) : undefined,
        text: cleanedText,
        timeAgo: cTime ? formatRelativeTime(parseInt(cTime, 10)) : '',
      });
    }
  }

  return {
    id,
    title,
    authorId,
    authorName,
    authorAvatar,
    categoryName,
    timeAgo,
    kudosCount,
    commentsCount: commentsCount || comments.length,
    hasCustomCss,
    blocks,
    comments,
  };
}

/**
 * Fetches SpaceHey Browse / Search people list.
 */
export async function fetchBrowsePeople(options: {
  view?: 'popular' | 'new' | 'online';
  query?: string;
}): Promise<SpaceHeyPerson[]> {
  let url = 'https://spacehey.com/browse';
  if (options.query && options.query.trim()) {
    url = `https://spacehey.com/search?q=${encodeURIComponent(options.query.trim())}`;
  } else if (options.view === 'new') {
    url = 'https://spacehey.com/browse?view=new';
  } else if (options.view === 'online') {
    url = 'https://spacehey.com/browse?view=online';
  }

  const { html } = await fetchHtml(url);
  const people: SpaceHeyPerson[] = [];
  const seen = new Set<string>();

  const chunks = html.split(/<div class="person[^"]*">/i);
  for (let i = 1; i < chunks.length; i++) {
    const chunk = chunks[i].slice(0, 1200);
    const idMatch = chunk.match(/href="[^"]*profile\?id=(\d+)"/i);
    if (!idMatch) continue;
    const id = idMatch[1];
    if (seen.has(id)) continue;

    const nameMatch = chunk.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const name = nameMatch ? stripTags(nameMatch[1]) : 'SpaceHey Üyesi';

    const imgMatch = chunk.match(/<img[^>]*src="([^"]+)"/i);
    const avatar = imgMatch ? decodeHtml(imgMatch[1]) : undefined;
    const isOnline = /online/i.test(chunk) || options.view === 'online';

    seen.add(id);
    people.push({ id, name, avatar, isOnline });
  }

  return people;
}

/**
 * Fetches a native structured SpaceHey user profile (own profile if userId omitted).
 */
export async function fetchProfile(userId?: string): Promise<SpaceHeyProfile> {
  let targetUrl = userId
    ? `https://spacehey.com/profile?id=${encodeURIComponent(userId)}`
    : '';
  let targetId = userId;

  // When loading own profile, resolve our exact profile URL/ID from /home
  if (!targetId) {
    const homeRes = await fetchHtml('https://spacehey.com/home');
    const loggedInHome = detectLoggedIn(homeRes.html) && !/\/login/i.test(homeRes.finalUrl);
    if (!loggedInHome) {
      return {
        id: '',
        profileUrl: '',
        name: '',
        isOnline: false,
        interests: [],
        friends: [],
        isLoggedIn: false,
        isOwnProfile: true,
      };
    }

    const viewProfileMatch =
      homeRes.html.match(/<a[^>]*href="([^"]+)"[^>]*>\s*View Your Profile\s*<\/a>/i) ||
      homeRes.html.match(/View My:[\s\S]{0,120}?<a[^>]*href="([^"]+)"[^>]*>\s*Profile\s*<\/a>/i) ||
      homeRes.html.match(/My URL:[\s\S]{0,120}?<a[^>]*href="(https?:\/\/spacehey\.com\/[^"]+)"/i);

    const rawHref = viewProfileMatch ? decodeHtml(viewProfileMatch[1]) : '';
    if (rawHref) {
      targetUrl = rawHref.startsWith('http')
        ? rawHref
        : `https://spacehey.com${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;
      targetId = rawHref.match(/profile\?id=(\d+)/i)?.[1];
    }

    if (!targetUrl) {
      return {
        id: '',
        profileUrl: 'https://spacehey.com/home',
        name: 'SpaceHey Hesabın',
        isOnline: true,
        interests: [],
        friends: [],
        isLoggedIn: true,
        isOwnProfile: true,
      };
    }
  }

  const { html, finalUrl } = await fetchHtml(targetUrl);
  const isLoggedIn = detectLoggedIn(html);

  const resolvedId =
    targetId ||
    finalUrl.match(/profile\?id=(\d+)/i)?.[1] ||
    html.match(/addfriend\?id=(\d+)/i)?.[1] ||
    html.match(/profile\?id=(\d+)/i)?.[1] ||
    '';

  const nameMatch = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const name = nameMatch ? stripTags(nameMatch[1]) : 'SpaceHey Üyesi';

  const avatarMatch =
    html.match(/<div class="profile-pic"[\s\S]*?<img[^>]*src="([^"]+)"/i) ||
    html.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i);
  const avatar = avatarMatch ? decodeHtml(avatarMatch[1]) : undefined;

  const isOnline = /class="online"/i.test(html) || /ONLINE!/i.test(html);

  const moodMatch = html.match(/<b>Mood:<\/b>([\s\S]*?)<\/p>/i);
  const mood = moodMatch ? stripTags(moodMatch[1]) : undefined;

  // Blurbs: About me & Who I'd like to meet
  const aboutMatch = html.match(/<h4>About me:<\/h4>([\s\S]*?)<\/div>/i);
  const aboutMe = aboutMatch ? stripTags(aboutMatch[1]) : undefined;

  const meetMatch = html.match(/<h4>Who I'd like to meet:<\/h4>([\s\S]*?)<\/div>/i);
  const whoIdLikeToMeet = meetMatch ? stripTags(meetMatch[1]) : undefined;

  // Interests table
  const interests: ProfileInterest[] = [];
  const interestTable = html.match(/<table class="details-table"[\s\S]*?<\/table>/i)?.[0] || '';
  const trMatches = interestTable.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
  for (const tr of trMatches) {
    const tds = tr.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
    if (tds.length >= 2) {
      const label = stripTags(tds[0] || '');
      const value = stripTags(tds[1] || '');
      if (label && value) {
        interests.push({ label, value });
      }
    }
  }

  // Friends / Top 8
  const friends: SpaceHeyPerson[] = [];
  const friendChunks = html.split(/<div class="person">/i);
  for (let i = 1; i < Math.min(friendChunks.length, 9); i++) {
    const fc = friendChunks[i].slice(0, 900);
    const fid = fc.match(/profile\?id=(\d+)/i)?.[1];
    const fname = fc.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1];
    const favatar =
      fc.match(/<img[^>]*class="[^"]*pfp[^"]*"[^>]*src="([^"]+)"/i)?.[1] ||
      fc.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i)?.[1];
    if (fid && fname) {
      friends.push({
        id: fid,
        name: stripTags(fname),
        avatar: favatar ? decodeHtml(favatar) : undefined,
        isOnline: false,
      });
    }
  }

  const friendCountMatch = html.match(/has\s*<span class="count">(\d+)<\/span>\s*friends/i);
  const friendCount = friendCountMatch ? parseInt(friendCountMatch[1], 10) : friends.length;

  return {
    id: resolvedId,
    profileUrl: finalUrl || targetUrl,
    name,
    avatar,
    isOnline,
    mood,
    aboutMe,
    whoIdLikeToMeet,
    interests,
    friends,
    friendCount,
    isLoggedIn,
    isOwnProfile: !userId,
  };
}

/**
 * Fetches both Friend Requests (/requests) and Notifications (/notifications)
 * for the logged-in user.
 */
export async function fetchNotifications(): Promise<{
  isLoggedIn: boolean;
  friendRequests: FriendRequestItem[];
  items: NotificationItem[];
}> {
  const [reqRes, notifRes] = await Promise.all([
    fetchHtml('https://spacehey.com/requests'),
    fetchHtml('https://spacehey.com/notifications'),
  ]);

  const isLoggedIn =
    (detectLoggedIn(reqRes.html) && !/\/login/i.test(reqRes.finalUrl)) ||
    (detectLoggedIn(notifRes.html) && !/\/login/i.test(notifRes.finalUrl));

  if (!isLoggedIn) {
    return { isLoggedIn: false, friendRequests: [], items: [] };
  }

  // 1. Parse Incoming Friend Requests from /requests
  const friendRequests: FriendRequestItem[] = [];
  const seenReqUsers = new Set<string>();

  // Isolate incoming requests section (before "Outgoing" / "Sent" requests if present)
  let incomingHtml = reqRes.html;
  const outgoingSplit = incomingHtml.search(/Outgoing\s+Friend\s+Requests|Sent\s+Friend\s+Requests|Pending\s+Outgoing/i);
  if (outgoingSplit > 0) {
    incomingHtml = incomingHtml.slice(0, outgoingSplit);
  }

  // Match table rows or request blocks containing a profile link
  const reqRows =
    incomingHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ||
    [];

  for (const row of reqRows) {
    const uidMatch = row.match(/href="[^"]*\/profile\?id=(\d+)"/i);
    if (!uidMatch) continue;
    const userId = uidMatch[1];
    if (seenReqUsers.has(userId)) continue;

    const nameMatch =
      row.match(/href="[^"]*\/profile\?id=\d+"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i) ||
      row.match(/href="[^"]*\/profile\?id=\d+"[^>]*>([^<]+)<\/a>/i);
    const name = nameMatch ? stripTags(nameMatch[1]) : 'SpaceHey Üyesi';

    const avatarMatch =
      row.match(/<img[^>]*class="[^"]*pfp[^"]*"[^>]*src="([^"]+)"/i) ||
      row.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i);
    const avatar = avatarMatch ? decodeHtml(avatarMatch[1]) : undefined;

    const reqIdMatch = row.match(/name="request_id"[^>]*value="(\d+)"/i);
    const requestId = reqIdMatch ? reqIdMatch[1] : undefined;

    const timeMatch = row.match(/<time class="ago">(\d+)<\/time>/i);
    const timeAgo = timeMatch ? formatRelativeTime(parseInt(timeMatch[1], 10)) : undefined;

    seenReqUsers.add(userId);
    friendRequests.push({
      id: `req-${requestId || userId}`,
      requestId,
      userId,
      name: name || `Üye #${userId}`,
      avatar,
      timeAgo,
    });
  }

  // Fallback: if /requests uses <div class="person"> cards instead of <tr>
  if (friendRequests.length === 0) {
    const personBlocks = incomingHtml.split(/<div class="person[^"]*">/i);
    for (let i = 1; i < personBlocks.length; i++) {
      const block = personBlocks[i].slice(0, 1500);
      const uidMatch = block.match(/href="[^"]*\/profile\?id=(\d+)"/i);
      if (!uidMatch) continue;
      const userId = uidMatch[1];
      if (seenReqUsers.has(userId)) continue;
      const nameMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
      const avatarMatch =
        block.match(/<img[^>]*class="[^"]*pfp[^"]*"[^>]*src="([^"]+)"/i) ||
        block.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i);

      seenReqUsers.add(userId);
      friendRequests.push({
        id: `req-${userId}`,
        userId,
        name: nameMatch ? stripTags(nameMatch[1]) : `Üye #${userId}`,
        avatar: avatarMatch ? decodeHtml(avatarMatch[1]) : undefined,
        acceptUrl: `https://spacehey.com/addfriend?id=${userId}`,
        declineUrl: `https://spacehey.com/removefriend?id=${userId}`,
      });
    }
  }

  // 2. Parse General Notifications from /notifications
  const items: NotificationItem[] = [];
  const notifHtml = notifRes.html;
  const splitChunks = notifHtml.split(/<div class="notification[^"]*">/i).slice(1);
  const trRows = notifHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
  const notifBlocks =
    splitChunks.length > 0
      ? splitChunks.map((c) => c.slice(0, 1400))
      : trRows;

  for (const row of notifBlocks.slice(0, 35)) {
    const timeMatch = row.match(/<time class="ago">(\d+)<\/time>/i);
    const cleanedRow = row
      .replace(/<footer[\s\S]*/i, '')
      .replace(/<time[^>]*>[\s\S]*?<\/time>/gi, '')
      .replace(/<a[^>]*>\s*View\s+Profile\s*<\/a>/gi, '')
      .replace(/View\s+Profile\s*\.{0,3}/gi, '')
      .replace(/Delete\s+Notification/gi, '')
      .replace(/&raquo;/gi, '');
    const text = stripTags(cleanedRow).replace(/\s*\.\.\.\s*$/, '').trim();
    if (!text || text.length < 6) continue;
    const actorId = row.match(/profile\?id=(\d+)/i)?.[1];
    const actorAvatar =
      row.match(/<img[^>]*class="[^"]*pfp[^"]*"[^>]*src="([^"]+)"/i)?.[1] ||
      row.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i)?.[1];
    const notifIdMatch =
      row.match(/class="delete_notification_form"[\s\S]{0,220}?name="id"[^>]*value="(\d+)"/i) ||
      row.match(/name="id"[^>]*value="(\d+)"/i);
    const notificationId = notifIdMatch ? notifIdMatch[1] : undefined;

    let type: NotificationItem['type'] = 'general';
    if (/comment/i.test(text)) type = 'comment';
    else if (/friend/i.test(text)) type = 'friend';
    else if (/kudos/i.test(text)) type = 'kudos';

    items.push({
      id: `${notificationId || items.length}-${actorId || 'n'}`,
      notificationId,
      text,
      timeAgo: timeMatch ? formatRelativeTime(parseInt(timeMatch[1], 10)) : '',
      actorId,
      actorAvatar: actorAvatar ? decodeHtml(actorAvatar) : undefined,
      type,
    });
  }

  // Enrich missing actor avatars gently (max 2 sequential lookups with 10-min cache to avoid 429)
  const toEnrich = items.filter((it) => it.actorId && !it.actorAvatar).slice(0, 2);
  for (const it of toEnrich) {
    const cached = avatarCache.get(it.actorId!);
    if (cached) {
      it.actorAvatar = cached;
      continue;
    }
    try {
      const pRes = await fetchHtml(`https://spacehey.com/profile?id=${encodeURIComponent(it.actorId!)}`, 7000);
      const av =
        pRes.html.match(/<div class="profile-pic"[\s\S]*?<img[^>]*src="([^"]+)"/i)?.[1] ||
        pRes.html.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i)?.[1];
      if (av) {
        const decoded = decodeHtml(av);
        avatarCache.set(it.actorId!, decoded);
        it.actorAvatar = decoded;
      }
      await delay(400);
    } catch {
      break;
    }
  }

  return { isLoggedIn: true, friendRequests, items };
}

export async function respondToFriendRequest(
  requestId: string,
  decision: 'accept' | 'decline'
): Promise<boolean> {
  try {
    const body = `type=friend-request&request_id=${encodeURIComponent(requestId)}&decision=${decision}`;
    const res = await fetch('https://spacehey.com/requests', {
      method: 'POST',
      headers: {
        ...REQUEST_HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: 'https://spacehey.com',
        Referer: 'https://spacehey.com/requests',
      },
      credentials: 'include',
      body,
    });
    return res.ok || res.status === 302;
  } catch {
    return false;
  }
}

export async function deleteNotification(notificationId: string): Promise<boolean> {
  try {
    const body = `id=${encodeURIComponent(notificationId)}&action=delete`;
    const res = await fetch('https://spacehey.com/notifications', {
      method: 'POST',
      headers: {
        ...REQUEST_HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: 'https://spacehey.com',
        Referer: 'https://spacehey.com/notifications',
      },
      credentials: 'include',
      body,
    });
    return res.ok || res.status === 302;
  } catch {
    return false;
  }
}

export async function fetchOnlineFriends(force = false): Promise<SpaceHeyPerson[]> {
  try {
    // 5-minute TTL cache so we NEVER trigger SpaceHey HTTP 429 rate limits
    if (!force && onlineFriendsCache && Date.now() - onlineFriendsCache.ts < 300000) {
      return onlineFriendsCache.data;
    }
    if (Date.now() < rateLimitedUntil) {
      return onlineFriendsCache?.data || [];
    }

    let friendsUrl = cachedFriendsUrl;
    if (!friendsUrl) {
      const homeRes = await fetchHtml('https://spacehey.com/home', 8000);
      if (!detectLoggedIn(homeRes.html) || /\/login/i.test(homeRes.finalUrl)) return [];

      const friendsLinkMatch =
        homeRes.html.match(/View My:[\s\S]{0,400}?<a[^>]*href="([^"]*friends[^"]*)"/i) ||
        homeRes.html.match(/href="([^"]*\/friends\?id=\d+)"/i);
      const rawHref = friendsLinkMatch ? decodeHtml(friendsLinkMatch[1]) : '/friends';
      friendsUrl = rawHref.startsWith('http')
        ? rawHref
        : `https://spacehey.com${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;
      if (friendsUrl.includes('?id=')) {
        cachedFriendsUrl = friendsUrl;
      }
    }

    const { html, finalUrl } = await fetchHtml(friendsUrl, 8000);
    if (/\/login/i.test(finalUrl)) {
      cachedFriendsUrl = null;
      return [];
    }

    const candidates: SpaceHeyPerson[] = [];
    const seen = new Set<string>();
    const chunks = html.split(/<div class="person[^"]*">/i).slice(1);
    for (const chunk of chunks) {
      const part = chunk.slice(0, 1200);
      const idMatch = part.match(/href="[^"]*profile\?id=(\d+)"/i);
      if (!idMatch) continue;
      const id = idMatch[1];
      if (seen.has(id)) continue;

      const nameMatch = part.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
      const avatarMatch =
        part.match(/<img[^>]*class="[^"]*pfp[^"]*"[^>]*src="([^"]+)"/i) ||
        part.match(/<img[^>]*src="(https:\/\/cdn\.spacehey\.net\/profilepics\/[^"]+)"/i);

      seen.add(id);
      candidates.push({
        id,
        name: nameMatch ? stripTags(nameMatch[1]) : `Üye #${id}`,
        avatar: avatarMatch ? decodeHtml(avatarMatch[1]) : undefined,
        isOnline: false,
      });
      if (candidates.length >= 24) break;
    }

    allFriendsCache = { ts: Date.now(), data: candidates };

    // Gently check up to 4 friends sequentially with 600ms spacing (zero 429 burst!)
    const online: SpaceHeyPerson[] = [];
    for (const friend of candidates.slice(0, 4)) {
      if (Date.now() < rateLimitedUntil) break;
      try {
        const pRes = await fetchHtml(
          `https://spacehey.com/profile?id=${encodeURIComponent(friend.id)}`,
          7000
        );
        const isOnline =
          /<p class="online">/i.test(pRes.html) ||
          /class="online"/i.test(pRes.html) ||
          />\s*ONLINE!\s*</i.test(pRes.html);
        if (isOnline) online.push({ ...friend, isOnline: true });
        await delay(600);
      } catch {
        break;
      }
    }

    onlineFriendsCache = { ts: Date.now(), data: online };
    return online;
  } catch {
    return onlineFriendsCache?.data || [];
  }
}

export interface PartnerPresence {
  isOnline: boolean;
  label: string;
  userId?: string;
}

const presenceCache = new Map<string, { ts: number; data: PartnerPresence }>();

/**
 * Resolves a chat partner's real SpaceHey online / "Last Active" presence in Turkish.
 */
export async function fetchPartnerPresence(partnerName: string): Promise<PartnerPresence> {
  const key = partnerName.trim().toLowerCase();
  if (!key) return { isOnline: false, label: 'SpaceHey IM' };

  const cached = presenceCache.get(key);
  if (cached && Date.now() - cached.ts < 45000) {
    return cached.data;
  }

  try {
    let userId: string | undefined;

    // 1. Check cached online friends first
    const onlineMatch = onlineFriendsCache?.data.find(
      (f) => f.name.trim().toLowerCase() === key
    );
    if (onlineMatch) {
      const data: PartnerPresence = {
        isOnline: true,
        label: 'Şu an aktif',
        userId: onlineMatch.id,
      };
      presenceCache.set(key, { ts: Date.now(), data });
      return data;
    }

    // 1b. Check our own friends list first (exact match for friends like Sept)
    const friendMatch = allFriendsCache?.data.find(
      (f) => f.name.trim().toLowerCase() === key
    );
    if (friendMatch) {
      userId = friendMatch.id;
    }

    // 2. Fallback: look up userId from SpaceHey search
    if (!userId) {
      const searchRes = await fetchHtml(
        `https://spacehey.com/search?q=${encodeURIComponent(partnerName.trim())}`,
        7000
      );
      const personChunks = searchRes.html.split(/<div class="person[^"]*">/i).slice(1);
      for (const chunk of personChunks.slice(0, 8)) {
        const part = chunk.slice(0, 900);
        const idM = part.match(/href="[^"]*profile\?id=(\d+)"/i);
        const nameM = part.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
        if (idM && nameM) {
          const candName = stripTags(nameM[1]).trim().toLowerCase();
          if (candName === key || (!userId && candName.includes(key))) {
            userId = idM[1];
            if (candName === key) break;
          }
        }
      }
    }

    if (!userId) {
      return { isOnline: false, label: 'Çevrimdışı' };
    }

    // 3. Fetch profile to read real ONLINE! or Last Active timestamp
    const profRes = await fetchHtml(
      `https://spacehey.com/profile?id=${encodeURIComponent(userId)}`,
      7000
    );
    const isOnline =
      /<p class="online">/i.test(profRes.html) ||
      /class="online"/i.test(profRes.html) ||
      />\s*ONLINE!\s*</i.test(profRes.html);

    if (isOnline) {
      const data: PartnerPresence = { isOnline: true, label: 'Şu an aktif', userId };
      presenceCache.set(key, { ts: Date.now(), data });
      return data;
    }

    const lastActiveMatch =
      profRes.html.match(/Last\s*Active:[\s\S]{0,120}?<time[^>]*class="ago"[^>]*>(\d+)<\/time>/i) ||
      profRes.html.match(/<p class="last-active"[\s\S]{0,120}?<time[^>]*>(\d+)<\/time>/i);

    let label = 'Çevrimdışı';
    if (lastActiveMatch) {
      const ts = parseInt(lastActiveMatch[1], 10);
      const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
      if (diff < 60) label = 'Az önce aktifti';
      else if (diff < 3600) label = `${Math.floor(diff / 60)} dk önce aktifti`;
      else if (diff < 86400) label = `${Math.floor(diff / 3600)} saat önce aktifti`;
      else if (diff < 2592000) label = `${Math.floor(diff / 86400)} gün önce aktifti`;
      else label = `${Math.floor(diff / 2592000)} ay önce aktifti`;
    }

    const data: PartnerPresence = { isOnline: false, label, userId };
    presenceCache.set(key, { ts: Date.now(), data });
    return data;
  } catch {
    return { isOnline: false, label: 'Çevrimdışı' };
  }
}

export async function triggerSpaceHeyActionUrl(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...REQUEST_HEADERS,
        Referer: 'https://spacehey.com/notifications',
      },
      credentials: 'include',
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Checks IM / Messages session and parses conversations when signed in.
 */
export async function fetchMessages(): Promise<{
  isLoggedIn: boolean;
  threads: MessageThread[];
}> {
  const { html, finalUrl } = await fetchHtml('https://im.spacehey.com/');
  const isLoggedIn = detectLoggedIn(html) && !/\/login/i.test(finalUrl);
  if (!isLoggedIn) {
    return { isLoggedIn: false, threads: [] };
  }

  const threads: MessageThread[] = [];
  const links = html.match(/<a[^>]*href="[^"]*chat[^"]*"[\s\S]*?<\/a>/gi) || [];
  for (const link of links.slice(0, 25)) {
    const partnerName = stripTags(link);
    if (!partnerName) continue;
    const id = link.match(/id=(\d+)/i)?.[1] || String(threads.length);
    const avatar = link.match(/<img[^>]*src="([^"]+)"/i)?.[1];
    threads.push({
      id,
      partnerId: id,
      partnerName,
      partnerAvatar: avatar ? decodeHtml(avatar) : undefined,
      lastMessage: 'Sohbeti açmak için dokun',
      timeAgo: '',
      unread: /unread|badge/i.test(link),
    });
  }

  return { isLoggedIn: true, threads };
}
