import type { Metadata } from 'next';
import PhotoEntry from './editor/PhotoEntry';

export const metadata: Metadata = {
  title: '画镜 · Soul 星球',
  description: '拍照、调色、画涂鸦，把喜欢的瞬间做成你的角色海报。'
};

export default function DoodlePage() {
  return <PhotoEntry />;
}
