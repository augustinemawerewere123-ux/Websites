import Link from "next/link";
export default function EmptyState({ title, body, cta }: { title: string; body: string; cta?: { href: string; label: string } }) {
  return (
    <div className="mx-4 sm:mx-8 mt-6 rounded-2xl border border-dashed border-line bg-surface/50 p-10 text-center">
      <h3 className="font-display text-xl font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{body}</p>
      {cta && <Link href={cta.href} className="btn btn-primary mt-5">{cta.label}</Link>}
    </div>
  );
}
