import { StatusBadge } from './StatusBadge';

export interface StagePlaceholderCardProps {
  title: string;
  description: string;
  badge?: string;
  scopeNotes?: string[];
  onSelect?: () => void;
}

function CardContent({
  title,
  description,
  badge,
  scopeNotes,
}: Omit<StagePlaceholderCardProps, 'onSelect'>) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {badge && <StatusBadge label={badge} tone="gold" />}
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{description}</p>
      {scopeNotes && scopeNotes.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs text-ink-muted">
          {scopeNotes.map((note) => (
            <li key={note} className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function StagePlaceholderCard({
  title,
  description,
  badge,
  scopeNotes,
  onSelect,
}: StagePlaceholderCardProps) {
  const className =
    'block w-full rounded-2xl border border-line bg-surface-raised p-4 text-left shadow-xs transition sm:p-5';

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={`${className} hover:border-brand-500/50 hover:bg-surface-hover`}
      >
        <CardContent
          title={title}
          description={description}
          {...(badge ? { badge } : {})}
          {...(scopeNotes ? { scopeNotes } : {})}
        />
      </button>
    );
  }

  return (
    <article className={className}>
      <CardContent
        title={title}
        description={description}
        {...(badge ? { badge } : {})}
        {...(scopeNotes ? { scopeNotes } : {})}
      />
    </article>
  );
}
