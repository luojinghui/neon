export type BannerPreset = 'sunrise' | 'coral' | 'aurora' | 'lagoon' | 'violet' | 'midnight';

export type ProfileBanner =
  | { type: 'preset'; value: BannerPreset }
  | { type: 'image'; value: string };

export interface PublicProfile {
  publicKey: string;
  userId: string;
  name: string;
  bio: string;
  avatarUrl: string;
  banner: ProfileBanner;
  createdAt: string;
  updatedAt: string;
  isSystem: boolean;
}

export interface CurrentProfile extends PublicProfile {
  uuid: string;
}

export interface ProfileUpdateInput {
  userId: string;
  name: string;
  bio: string;
  avatarUrl: string;
  banner: ProfileBanner;
}

export const BANNER_PRESETS: Array<{ id: BannerPreset; label: string }> = [
  { id: 'sunrise', label: '日出' },
  { id: 'coral', label: '珊瑚' },
  { id: 'aurora', label: '极光' },
  { id: 'lagoon', label: '海湾' },
  { id: 'violet', label: '暮紫' },
  { id: 'midnight', label: '夜航' }
];

export function getBannerPreset(id: string) {
  return BANNER_PRESETS.find((preset) => preset.id === id) || BANNER_PRESETS[0];
}

const DEFAULT_AVATAR_STYLE = 'croodles';
const DEFAULT_AVATAR_BACKGROUNDS = 'ffd6e0,ffe9b8,d4f4dd,d6e9ff,e8dcff';

export function getDefaultAvatar(seed: string): string {
  return `https://api.dicebear.com/9.x/${DEFAULT_AVATAR_STYLE}/svg?seed=${encodeURIComponent(seed)}&backgroundColor=${DEFAULT_AVATAR_BACKGROUNDS}`;
}

export function getProfileAvatar(profile: Pick<PublicProfile, 'avatarUrl' | 'publicKey' | 'userId'>): string {
  return profile.avatarUrl || getDefaultAvatar(profile.publicKey || profile.userId);
}
