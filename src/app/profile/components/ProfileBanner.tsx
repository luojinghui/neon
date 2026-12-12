import { getBannerPreset, type ProfileBanner } from '../types';

export function ProfileBannerView({ banner, className = '' }: { banner: ProfileBanner; className?: string }) {
  const image = banner.type === 'image' ? banner.value : `/profile-coast.svg#${getBannerPreset(banner.value).id}`;
  return (
    <span
      aria-hidden="true"
      className={`block bg-surface-inset bg-cover ${className}`}
      style={{
        backgroundImage: `url("${image}")`,
        // Keep the sun and lighthouse in view when cropping the panorama on narrow screens.
        backgroundPosition: banner.type === 'image' ? 'center' : '62% center'
      }}
    />
  );
}
