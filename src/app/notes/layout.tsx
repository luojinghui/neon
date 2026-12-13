import type { Metadata } from 'next';
export const metadata: Metadata = { title: '云记', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default function NotesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
