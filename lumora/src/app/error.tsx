"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="min-h-[60vh] grid place-items-center text-center px-6">
      <div>
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-muted">We hit a problem loading this page.</p>
        <button onClick={reset} className="btn btn-primary mt-6">Try again</button>
      </div>
    </div>
  );
}
