'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export function CopyChip({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard may be blocked */
    }
  };

  return (
    <button
      onClick={copy}
      className="mono inline-flex items-center gap-1.5 rounded-full border border-edge bg-plum3/60 px-2.5 py-1 text-xs text-muted transition-colors hover:text-ink"
      aria-label={`Copy ${label ?? 'value'}`}
      type="button"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-gold" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      <span>{label ?? value}</span>
    </button>
  );
}
