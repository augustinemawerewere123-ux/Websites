import Link from "next/link";
export default function NotFound() {
  return (
    <div className="min-h-[70vh] grid place-items-center text-center px-6">
      <div>
        <p className="text-gradient font-display text-8xl font-bold">404</p>
        <h1 className="mt-2 text-2xl font-semibold">This scene was cut</h1>
        <p className="mt-2 text-muted">We couldn&apos;t find that page or title.</p>
        <Link href="/" className="btn btn-primary mt-6">Back to home</Link>
      </div>
    </div>
  );
}
