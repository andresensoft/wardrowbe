import { cn } from '@/lib/utils';

export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** A choice with its title, and the name of what is picked where the options show pictures only. */
export function Choice({ title, value, children }: { title: string; value?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-sans text-base font-semibold">{title}</h2>
        {value && <span className="text-sm text-muted-foreground">{value}</span>}
      </div>
      {children}
    </section>
  );
}

/** A few options side by side, of which one is on. */
export function Segments<Id extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly { id: Id; name: string }[];
  value: Id | undefined;
  onPick: (id: Id) => void;
}) {
  return (
    <div className="flex overflow-hidden rounded-md border bg-card" role="group" aria-label={label}>
      {options.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onPick(id)}
          className={cn(
            'min-h-11 min-w-0 flex-auto break-words px-2 text-sm focus-visible:ring-inset',
            FOCUS_RING,
            'focus-visible:ring-offset-0',
            value === id && 'bg-primary font-semibold text-primary-foreground'
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
