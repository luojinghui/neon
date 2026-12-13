'use client';

import { useState } from 'react';
import { parseTree, type Node, type ParseError } from 'jsonc-parser';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { EditorProps } from './MarkupView';

export function PlainView({ source, editing, onText, json = false }: EditorProps & { json?: boolean }) {
  const [value, setValue] = useState(source.replace(/\r\n/g, '\n'));
  const [invalid, setInvalid] = useState(() => {
    if (!json) return false;
    try {
      JSON.parse(source);
      return false;
    } catch {
      return true;
    }
  });
  return (
    <div className="note-paper">
      {invalid && (
        <p role="alert" className="text-danger text-caption">
          请检查 JSON 格式
        </p>
      )}
      <Textarea
        aria-label="文档内容"
        value={value}
        readOnly={!editing}
        autoSize={{ minRows: 18 }}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          let valid = true;
          if (json) {
            try {
              JSON.parse(next);
            } catch {
              valid = false;
            }
            setInvalid(!valid);
          }
          onText(source.includes('\r\n') ? next.replace(/\n/g, '\r\n') : next, valid);
        }}
      />
    </div>
  );
}

export function JsonView(props: EditorProps) {
  const { source, editing, onText } = props;
  const [tree] = useState(() => {
    const errors: ParseError[] = [];
    try {
      const root = parseTree(source, errors, { disallowComments: true });
      if (errors.length || !root) return null;
      const stack = [{ node: root, depth: 0 }];
      let count = 0;
      while (stack.length) {
        const { node, depth } = stack.pop()!;
        if (depth > 80 || ++count > 5000) return null;
        node.children?.forEach((child) => stack.push({ node: child, depth: depth + 1 }));
      }
      return root;
    } catch {
      return null;
    }
  });
  const [changed, setChanged] = useState(new Map<Node, string>());
  const [errors, setErrors] = useState(new Set<Node>());
  if (!tree) return <PlainView {...props} json />;
  const value = (node: Node, edits = changed) => edits.get(node) ?? (node.type === 'string' ? String(node.value) : source.slice(node.offset, node.offset + node.length));
  function update(node: Node, text: string) {
    const edits = new Map(changed).set(node, text);
    setChanged(edits);
    const issues = new Set<Node>();
    let output = '',
      at = 0;
    // Keep untouched number literals, whitespace and escape sequences intact.
    for (const [n, v] of [...edits].sort(([a], [b]) => a.offset - b.offset)) {
      if (n.type === 'number' && !/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(v)) issues.add(n);
      if (n.parent?.type === 'property' && n.parent.children?.[0] === n) {
        const siblings = n.parent.parent?.children || [];
        if (siblings.some((p) => p !== n.parent && p.children && value(p.children[0], edits) === v)) issues.add(n);
      }
      output += source.slice(at, n.offset) + (n.type === 'string' ? JSON.stringify(v) : v);
      at = n.offset + n.length;
    }
    setErrors(issues);
    onText(output + source.slice(at), !issues.size);
  }
  function field(node: Node, label: string) {
    if (!editing || node.type === 'null') return <span>{value(node)}</span>;
    if (node.type === 'boolean') return <Switch aria-label={label} checked={value(node) === 'true'} onChange={(v) => update(node, String(v))} />;
    return <Input aria-label={label} status={errors.has(node) ? 'error' : undefined} value={value(node)} onChange={(e) => update(node, e.target.value)} />;
  }
  function render(node: Node, label: string, keyNode?: Node, depth = 0): React.ReactNode {
    const key = keyNode ? field(keyNode, '字段名 ' + label) : label;
    if (node.type === 'array' || node.type === 'object') {
      return (
        <details key={node.offset} open={depth < 3}>
          <summary>
            {key}{' '}
            <span className="text-caption text-foreground-muted">
              {node.type === 'array' ? 'Array' : 'Object'} · {node.children?.length || 0}
            </span>
          </summary>
          {node.children?.map((child, i) =>
            child.type === 'property' && child.children
              ? render(child.children[1], String(child.children[0].value), child.children[0], depth + 1)
              : render(child, String(i), undefined, depth + 1)
          )}
        </details>
      );
    }
    return (
      <div className="note-pair" key={node.offset}>
        <div>{key}</div>
        <div>{field(node, label)}</div>
      </div>
    );
  }
  return <div className="note-paper note-tree">{render(tree, '文档')}</div>;
}
