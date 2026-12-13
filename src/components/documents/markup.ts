import { parse, type DefaultTreeAdapterMap } from 'parse5';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTable } from 'micromark-extension-gfm-table';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';

type HtmlNode = DefaultTreeAdapterMap['childNode'];
type MarkdownNode =
  | ReturnType<typeof fromMarkdown>['children'][number]
  | {
      type: string;
      value?: string;
      url?: string;
      alt?: string;
      children?: MarkdownNode[];
      position?: { start: { offset?: number }; end: { offset?: number } };
    };
type Range = { start: number; end: number };
const allowed = new Set(
  'a article aside b blockquote br caption code col colgroup dd del details div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img li main mark nav ol p pre s section small span strong sub summary sup table tbody td tfoot th thead tr u ul'.split(
    ' '
  )
);
const skip = new Set('script noscript template iframe object embed svg math head title textarea select video audio'.split(' '));
const attrs = new Set(['class', 'id', 'style', 'width', 'height', 'colspan', 'rowspan', 'dir', 'align', 'alt', 'lang', 'start']);
const markdownTags: Record<string, string> = {
  paragraph: 'p',
  strong: 'strong',
  emphasis: 'em',
  delete: 'del',
  blockquote: 'blockquote',
  listItem: 'li',
  inlineCode: 'code',
  code: 'pre',
  break: 'br',
  thematicBreak: 'hr',
  table: 'table',
  tableRow: 'tr',
  tableCell: 'td',
  link: 'a'
};
const escapeHtml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const escapeMarkdown = (s: string) => s.replace(/[\\`*_{}[\]()#+.!|<>~=-]/g, '\\$&');

// Build an inert display tree. Only changed source ranges are replaced in the original file.
export function mountMarkup(frame: Document, source: string, markdown: boolean, update: (text: string) => void) {
  const fields = new Map<HTMLElement, Range & { encode: (s: string) => string }>();
  const pictures = new Map<HTMLElement, Range>();
  const changes = new Map<Range, string>();
  let editing = false;

  function publish() {
    const pieces: string[] = [];
    let offset = 0;
    for (const [part, value] of [...changes].sort(([a], [b]) => a.start - b.start)) {
      pieces.push(source.slice(offset, part.start), value);
      offset = part.end;
    }
    update(pieces.join('') + source.slice(offset));
  }
  function field(parent: HTMLElement, value: string, start: number, end: number, encode = escapeHtml, inline = false) {
    const node = inline ? frame.createElement('span') : parent;
    if (inline) parent.append(node);
    node.textContent = value;
    node.setAttribute('data-note-text', '');
    fields.set(node, { start, end, encode });
  }
  function image(node: HTMLElement, url: string, range: Range) {
    // Remote images and scripts never receive a request, even when a shared document is opened.
    if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(url)) node.setAttribute('src', url);
    else node.setAttribute('alt', node.getAttribute('alt') || '图片');
    pictures.set(node, range);
  }
  function html(n: HtmlNode, parent: HTMLElement, depth = 0) {
    if (depth > 160) throw new Error('文档层级过深');
    const loc = n.sourceCodeLocation;
    if (n.nodeName === '#text' && 'value' in n) {
      if (loc && n.value.trim()) field(parent, n.value, loc.startOffset, loc.endOffset, escapeHtml, true);
      else parent.append(n.value);
      return;
    }
    if (!('tagName' in n)) return;
    const tag = n.tagName;
    if (skip.has(tag) || tag === 'style') return;
    if (!allowed.has(tag)) {
      n.childNodes.forEach((child) => html(child, parent, depth + 1));
      return;
    }
    const el = frame.createElement(tag);
    for (const { name, value } of n.attrs) if (attrs.has(name)) el.setAttribute(name, value);
    parent.append(el);
    if (tag === 'img' && loc) image(el, n.attrs.find((a) => a.name === 'src')?.value || '', { start: loc.startOffset, end: loc.endOffset });
    else if (n.childNodes.length === 1 && 'value' in n.childNodes[0] && n.childNodes[0].sourceCodeLocation) {
      const text = n.childNodes[0],
        range = text.sourceCodeLocation!;
      field(el, text.value, range.startOffset, range.endOffset);
    } else if (!n.childNodes.length && ['p', 'td', 'th', 'li', 'h1', 'h2', 'h3', 'span'].includes(tag) && n.sourceCodeLocation?.startTag) {
      const at = n.sourceCodeLocation.startTag.endOffset;
      field(el, '', at, at);
    } else n.childNodes.forEach((child) => html(child, el, depth + 1));
  }
  function md(n: MarkdownNode, parent: HTMLElement, depth = 0) {
    if (depth > 160) throw new Error('文档层级过深');
    const { type, position } = n;
    const start = position?.start.offset,
      end = position?.end.offset;
    if (start === undefined || end === undefined || type === 'definition') return;
    if (type === 'text' && 'value' in n) {
      field(parent, n.value || '', start, end, escapeMarkdown, true);
      return;
    }
    if (type === 'image' && 'url' in n) {
      const el = frame.createElement('img');
      el.alt = n.alt || '';
      image(el, n.url || '', { start, end });
      parent.append(el);
      return;
    }
    const tag = type === 'heading' && 'depth' in n ? 'h' + n.depth : type === 'list' && 'ordered' in n ? (n.ordered ? 'ol' : 'ul') : markdownTags[type] || 'span';
    const header = type === 'tableCell' && parent.parentElement?.firstElementChild === parent;
    const el = frame.createElement(header ? 'th' : tag);
    parent.append(el);
    if (type === 'tableCell' && 'children' in n && !n.children?.length) {
      // A GFM cell's range can include its leading and trailing separators.
      const at = source[start] === '|' ? start + 1 : start;
      field(el, '', at, at, escapeMarkdown, true);
    } else if ('children' in n && n.children) n.children.forEach((child) => md(child, el, depth + 1));
    else if ('value' in n) el.textContent = n.value || '';
  }

  if (markdown) {
    const tree = fromMarkdown(source, { extensions: [gfmTable()], mdastExtensions: [gfmTableFromMarkdown()] });
    tree.children.forEach((n) => md(n, frame.body));
  } else {
    const tree = parse(source, { sourceCodeLocationInfo: true });
    const root = tree.childNodes.find((n) => 'tagName' in n && n.tagName === 'html');
    if (root && 'childNodes' in root) {
      for (const part of root.childNodes) {
        if (!('tagName' in part)) continue;
        if (part.tagName === 'body') {
          for (const { name, value } of part.attrs) if (attrs.has(name)) frame.body.setAttribute(name, value);
          part.childNodes.forEach((n) => html(n, frame.body));
        }
      }
      // Style text is assigned as text, never reparsed as markup. The frame CSP blocks network access.
      const styles = (node: HtmlNode, depth: number) => {
        if (!('tagName' in node) || depth > 160) return;
        if (node.tagName === 'style') {
          const el = frame.createElement('style');
          el.textContent = node.childNodes.map((child) => ('value' in child ? child.value : '')).join('');
          frame.head.append(el);
        } else node.childNodes.forEach((child) => styles(child, depth + 1));
      };
      styles(root, 0);
    }
  }
  if (!source.trim()) field(frame.body.appendChild(frame.createElement('p')), '', 0, source.length, markdown ? escapeMarkdown : escapeHtml);
  frame.addEventListener('input', (e) => {
    const node = e.target as HTMLElement;
    const part = fields.get(node);
    if (!editing || !part) return;
    const text = node.innerText.replace(/\n$/, '');
    changes.set(part, part.encode(text));
    publish();
  });
  frame.addEventListener('drop', (e) => e.preventDefault());
  frame.addEventListener('beforeinput', (e) => {
    if (['insertFromDrop', 'insertFromPasteAsQuotation', 'insertOrderedList', 'insertUnorderedList'].includes(e.inputType)) e.preventDefault();
  });
  frame.addEventListener('paste', (e) => {
    e.preventDefault();
    if (editing) frame.execCommand('insertText', false, e.clipboardData?.getData('text/plain') || '');
  });
  return {
    setEditing(enabled: boolean) {
      editing = enabled;
      for (const node of fields.keys()) node.contentEditable = enabled ? 'plaintext-only' : 'false';
      for (const node of pictures.keys()) {
        node.tabIndex = enabled ? 0 : -1;
        node.setAttribute('draggable', 'false');
        node.title = enabled ? '选择图片' : '';
      }
    },
    remove(node: HTMLElement) {
      const range = pictures.get(node);
      if (!range || !editing) return;
      const placeholder = frame.createComment('');
      node.replaceWith(placeholder);
      changes.set(range, '');
      publish();
      return () => {
        placeholder.replaceWith(node);
        changes.delete(range);
        publish();
      };
    }
  };
}
