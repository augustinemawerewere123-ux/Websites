export default function Loading() {
  return (
    <div className="px-4 sm:px-8 pt-24 space-y-10" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-[52vh] w-full" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-3">
          <div className="skeleton h-6 w-48" />
          <div className="flex gap-3 overflow-hidden">{Array.from({ length: 8 }).map((_, j) => <div key={j} className="skeleton aspect-[2/3] w-40 shrink-0" />)}</div>
        </div>
      ))}
    </div>
  );
}
