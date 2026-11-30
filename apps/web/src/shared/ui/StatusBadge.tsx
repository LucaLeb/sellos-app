export type StatusTone =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'brand'
  | 'gold';

export interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-surface-hover text-ink-muted border-line',
  success: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  warning: 'bg-amber-500/10 text-amber-200 border-amber-500/40',
  danger: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
  brand: 'bg-brand-500/10 text-brand-500 border-brand-500/30',
  gold: 'bg-gold/10 text-gold border-gold/40',
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
