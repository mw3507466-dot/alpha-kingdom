import { useState, type ReactNode } from 'react';

// Press a name to copy it. Works inside cards that are links too.
export default function CopyName({
  text,
  className,
  children,
}: {
  text: string;
  className?: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  async function copy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const box = document.createElement('textarea');
      box.value = text;
      document.body.appendChild(box);
      box.select();
      document.execCommand('copy');
      box.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }
  return (
    <span
      role="button"
      tabIndex={0}
      title="انسخ الاسم"
      className={className}
      onClick={(e) => void copy(e)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') void copy(e as unknown as React.MouseEvent);
      }}
    >
      {children ?? text}
      {copied ? ' ✓' : ''}
    </span>
  );
}
