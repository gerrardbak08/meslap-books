export function ProgressBar({ percent }: { percent: number }) {
  return (
    <div aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-border">
      <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
    </div>
  );
}
