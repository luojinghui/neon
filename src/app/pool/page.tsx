import type { Metadata } from 'next';
import { PoolApp } from './PoolApp';

export const metadata: Metadata = {
  title: '中式八球 · Soul',
  description: '流畅清亮的中式八球台球厅：支持人机对战、双人同屏与自由练习，体验精准瞄准、高低杆与加塞走位。'
};

export default function PoolPage() {
  return <PoolApp />;
}
