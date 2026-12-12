import { getBannerPreset, type ProfileBanner } from '../types';

export function ProfileBannerView({ banner, className = '' }: { banner: ProfileBanner; className?: string }) {
  const image = banner.type === 'image' ? banner.value : `/profile-art/covers/${getBannerPreset(banner.value).id}.svg`;
  return (
    <span
      aria-hidden="true"
      className={`block bg-surface-inset bg-cover ${className}`}
      style={{ backgroundImage: `url("${image}")`, backgroundPosition: 'center' }}
    />
  );
}
