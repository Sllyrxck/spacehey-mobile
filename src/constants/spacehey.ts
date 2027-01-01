export type TabKey = 'blogs' | 'explore' | 'messages' | 'notifications' | 'profile';

export interface BlogCategory {
  id: string;
  label: string;
  icon: string;
  color: string;
}

export interface TabDefinition {
  key: TabKey;
  label: string;
  icon: string;
  activeIcon: string;
}

export const SPACEHEY_URLS = {
  base: 'https://spacehey.com',
  home: 'https://spacehey.com/home',
  login: 'https://spacehey.com/login',
  browse: 'https://spacehey.com/browse',
  blogs: 'https://blog.spacehey.com',
  im: 'https://im.spacehey.com',
  notifications: 'https://spacehey.com/notifications',
  requests: 'https://spacehey.com/requests',
  profile: 'https://spacehey.com/profile',
  newBlog: 'https://blog.spacehey.com/edit',
  newBulletin: 'https://spacehey.com/newbulletin',
  editProfile: 'https://spacehey.com/edit',
} as const;

export const BLOG_CATEGORIES: BlogCategory[] = [
  { id: 'all', label: 'Tümü', icon: 'flame', color: '#FF6B00' },
  { id: '15', label: 'Müzik', icon: 'musical-notes', color: '#EC4899' },
  { id: '14', label: 'Yaşam', icon: 'heart', color: '#EF4444' },
  { id: '24', label: 'Sanat', icon: 'color-palette', color: '#8B5CF6' },
  { id: '12', label: 'Teknoloji', icon: 'code-slash', color: '#0EA5E9' },
  { id: '6', label: 'Sinema & TV', icon: 'film', color: '#F59E0B' },
  { id: '1', label: 'Oyunlar', icon: 'game-controller', color: '#10B981' },
  { id: '22', label: 'Yazı & Şiir', icon: 'feather' in {} ? 'feather' : 'create', color: '#6366F1' },
  { id: '26', label: 'SpaceHey', icon: 'planet', color: '#1D4ED8' },
];

export const TABS: TabDefinition[] = [
  {
    key: 'blogs',
    label: 'Bloglar',
    icon: 'book-outline',
    activeIcon: 'book',
  },
  {
    key: 'explore',
    label: 'Keşfet',
    icon: 'compass-outline',
    activeIcon: 'compass',
  },
  {
    key: 'messages',
    label: 'Mesajlar',
    icon: 'chatbubble-ellipses-outline',
    activeIcon: 'chatbubble-ellipses',
  },
  {
    key: 'notifications',
    label: 'Bildirimler',
    icon: 'notifications-outline',
    activeIcon: 'notifications',
  },
  {
    key: 'profile',
    label: 'Profil',
    icon: 'person-circle-outline',
    activeIcon: 'person-circle',
  },
];
