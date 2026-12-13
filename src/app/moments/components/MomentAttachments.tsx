import { DocumentAttachment } from '@/components/documents';
import { format } from '@/components/documents/client';
import { buttonClassName } from '@/components/ui/button-styles';
import { DownloadOutlined, PaperClipOutlined } from '@ant-design/icons';
import type { MomentAttachment } from '../types';

export function MomentAttachments({ attachments = [] }: { attachments?: MomentAttachment[] }) {
  if (!attachments.length) return null;
  return (
    <ul className="moment-attachments mx-4 grid min-w-0 gap-2" aria-label="星语附件">
      {attachments.map((file) => (
        <li key={file.id} className="min-w-0">
          {format(file.name) ? <div className="flex min-w-0 items-center gap-2">
            <PaperClipOutlined aria-hidden="true" />
            <DocumentAttachment name={file.name} url={file.url} className="min-w-0 flex-1" />
            <a href={file.url} download={file.name} aria-label={'下载 ' + file.name} className={buttonClassName({ iconOnly: true, variant: 'ghost' })}><DownloadOutlined /></a>
          </div> : <a href={file.url} download={file.name} className={buttonClassName({ block: true, className: 'min-w-0 justify-start' })}>
            <PaperClipOutlined aria-hidden="true" />
            <span className="min-w-0 flex-1 break-all">{file.name}</span>
            <span className="shrink-0 text-caption text-foreground-muted">{file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.ceil(file.size / 1024))} KB`}</span>
            <DownloadOutlined aria-hidden="true" />
          </a>}
        </li>
      ))}
    </ul>
  );
}
