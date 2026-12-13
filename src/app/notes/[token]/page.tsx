'use client';

import { useParams, useRouter } from 'next/navigation';
import { DocumentViewer } from '@/components/documents';

export default function SharedNote() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  return <DocumentViewer key={token} source={{ token }} onClose={() => router.replace('/')} />;
}
