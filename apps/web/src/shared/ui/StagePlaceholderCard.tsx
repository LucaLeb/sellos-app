import { StatusBadge } from './StatusBadge';

export interface StagePlaceholderCardProps {
  title: string;
  stageLabel: string;
  description: string;
  scopeNotes?: string[];
}

export function StagePlaceholderCard({
  title,
  stageLabel,
  description,
  scopeNotes,
}: StagePlaceholderCardProps) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <StatusBadge label={stageLabel} tone="brand" />
      </div>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
      {scopeNotes && scopeNotes.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
          {scopeNotes.map((note) => (
            <li key={note} className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
