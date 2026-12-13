'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { mountMarkup } from './markup';

const shell = `<!doctype html><html lang="zh-CN"><head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<style>
* { box-sizing:border-box }
html { overflow-wrap:anywhere; font: var(--font-size-body-lg)/1.9 var(--font-sans); color:hsl(var(--foreground)); }
body { max-width: 816px; padding:32px 28px 96px; margin:0 auto }
h1,h2,h3 { line-height:1.45; margin: 1.25em 0 .5em; font-weight:600 }
h1:first-child { margin-top:0 } h1 { font-size:var(--font-size-display) } h2 {font-size:var(--font-size-heading)}
p { margin: .75em 0 }
table { border-collapse: collapse; width:100%; text-align:left; font-size:var(--font-size-body); margin:1em 0 }
td,th { padding:.6em 1em; border:1px solid hsl(var(--border)) }
th,table>tr:first-child { background:hsl(var(--surface-hover)); font-weight:500 }
img { max-width:100%; height:auto; border-radius:var(--radius-md) }
blockquote { padding-left:1em; margin-left:0; border-left:3px solid hsl(var(--primary)); color:hsl(var(--foreground-secondary)) }
pre,code { background:hsl(var(--surface-inset)); border-radius:var(--radius-sm); white-space:pre-wrap } pre { padding:1em }
[data-note-text][contenteditable=plaintext-only] { cursor:text; min-width:1ch; min-height:1em; white-space:pre-wrap }
[contenteditable=plaintext-only]:empty {display:inline-block}
img[tabindex="0"] { cursor:pointer }
[contenteditable=plaintext-only]:focus,img[tabindex="0"]:focus { outline:1px solid hsl(var(--primary)) !important; outline-offset:2px }
@media (hover:hover) { [contenteditable=plaintext-only]:hover { outline:1px dashed hsl(var(--primary) / .45);outline-offset:2px } }
@media(max-width:640px){ body {padding:20px 18px 96px} h1{font-size:var(--font-size-heading)} td,th{padding:.4em} }
</style></head><body></body></html>`;

export type EditorProps = {
  source: string;
  editing: boolean;
  onText: (value: string, valid?: boolean) => void;
  onComposition: (active: boolean) => void;
};

export function MarkupView({ source, editing, onText, onComposition, markdown, onEscape }: EditorProps & { markdown: boolean; onEscape: () => void }) {
  const content = useRef<ReturnType<typeof mountMarkup> | null>(null);
  const [selected, setSelected] = useState<HTMLElement | null>(null);
  const [undo, setUndo] = useState<null | (() => void)>(null);
  const [error, setError] = useState(false);
  const latest = useRef({ onEscape, editing });
  latest.current = { onEscape, editing };
  useEffect(() => {
    content.current?.setEditing(editing);
    setSelected(null);
  }, [editing]);
  useEffect(() => {
    if (undo) {
      const id = setTimeout(() => setUndo(null), 5000);
      return () => clearTimeout(id);
    }
  }, [undo]);
  function ready(frame: HTMLIFrameElement) {
    const doc = frame.contentDocument;
    if (!doc || !doc.head.querySelector('meta')) return;
    const computed = getComputedStyle(frame);
    for (const token of [
      'font-sans',
      'font-size-heading',
      'font-size-body-lg',
      'font-size-body',
      'font-size-display',
      'radius-sm',
      'radius-md',
      'foreground',
      'foreground-secondary',
      'surface-inset',
      'surface-hover',
      'border',
      'primary'
    ])
      doc.documentElement.style.setProperty('--' + token, computed.getPropertyValue('--' + token));
    try {
      content.current = mountMarkup(doc, source, markdown, onText);
      content.current.setEditing(latest.current.editing);
      doc.addEventListener('compositionstart', () => onComposition(true));
      doc.addEventListener('compositionend', () => onComposition(false));
      doc.addEventListener('click', (e) => {
        const el = e.target as HTMLElement;
        setSelected(latest.current.editing && el.tagName === 'IMG' ? el : null);
      });
      doc.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'Escape') latest.current.onEscape();
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'IMG' && latest.current.editing) setSelected(e.target as HTMLElement);
      });
    } catch {
      setError(true);
    }
  }
  if (error)
    return (
      <p role="alert" className="p-6 text-center">
        暂时无法显示此文档
      </p>
    );
  return (
    <>
      <iframe className="h-full w-full border-0" sandbox="allow-same-origin" title="文档内容" srcDoc={shell} onLoad={(e) => ready(e.currentTarget)} />
      {editing && (selected || undo) && (
        <div className="note-float">
          {selected ? (
            <Button
              icon={<Icon name="trash" tone="danger" />}
              onClick={() => {
                const restore = content.current?.remove(selected);
                setUndo(() => restore || null);
                setSelected(null);
              }}
            >
              删除图片
            </Button>
          ) : (
            <Button
              icon={<Icon name="undo" />}
              onClick={() => {
                undo?.();
                setUndo(null);
              }}
            >
              撤销删除
            </Button>
          )}
        </div>
      )}
    </>
  );
}
