import avatars from '@/lib/profile-avatars.json';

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
  { id: 'sunrise', label: '橘星沙丘' },
  { id: 'coral', label: '云端漫游' },
  { id: 'aurora', label: '极光松林' },
  { id: 'lagoon', label: '漂流鲸' },
  { id: 'violet', label: '紫暮电台' },
  { id: 'midnight', label: '深空轨道' }
];

export function getBannerPreset(id: string) {
  return BANNER_PRESETS.find((preset) => preset.id === id) || BANNER_PRESETS[0];
}

export const AVATAR_PRESETS = avatars;

export function getDefaultAvatar(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return AVATAR_PRESETS[hash % AVATAR_PRESETS.length].url;
}

export function getProfileAvatar(profile: Pick<PublicProfile, 'avatarUrl' | 'publicKey' | 'userId'>): string {
  return profile.avatarUrl || getDefaultAvatar(profile.publicKey || profile.userId);
}
