import type { Metadata } from 'next';
import { StickApp } from './StickApp';

export const metadata: Metadata = {
  title: '星桥 · Soul',
  description: '一念成桥，踏星而行：精准搭桥触发红心连击，走桥倒挂收集星币。'
};

export default function StickPage() {
  return <StickApp />;
}
