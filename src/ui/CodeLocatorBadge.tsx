import React, { useState } from 'react';
import { Check, Code2 } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

interface CodeLocatorBadgeProps {
  codeRef: string;
  positionClass?: string;
  onCopied?: (codeRef: string) => void;
}

export const CodeLocatorBadge: React.FC<CodeLocatorBadgeProps> = ({
  codeRef,
  positionClass = '-top-2.5 left-2',
  onCopied,
}) => {
  const showCodeLocators = useGameStore((s) => s.showCodeLocators);
  const [copied, setCopied] = useState(false);

  if (!showCodeLocators) return null;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(codeRef);
      setCopied(true);
      onCopied?.(codeRef);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard permission errors
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`點擊複製程式碼位置：${codeRef}`}
      className={`pointer-events-auto absolute z-30 inline-flex max-w-[calc(100%-0.5rem)] items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] leading-tight shadow-md backdrop-blur-sm transition ${positionClass} ${
        copied
          ? 'border-emerald-400/70 bg-emerald-950/95 text-emerald-300'
          : 'border-sky-400/60 bg-sky-950/95 text-sky-300 hover:border-sky-300 hover:bg-sky-900'
      }`}
    >
      {copied ? <Check className="h-3 w-3 shrink-0" /> : <Code2 className="h-3 w-3 shrink-0" />}
      <span className="truncate">{copied ? `已複製 ${codeRef}` : codeRef}</span>
    </button>
  );
};
