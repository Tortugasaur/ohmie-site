export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 py-16">
      <div className="max-w-2xl w-full rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-8 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-[var(--electric-tint)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--electric-dk)]">
          Ohmie Desktop · Staging Foundation
        </span>
        <h1 className="mt-4 text-3xl sm:text-4xl font-black tracking-tight text-[var(--navy)]">
          Learn real electronics &amp; engineering on desktop.
        </h1>
        <p className="mt-3 text-base text-[var(--ink-mid)] leading-relaxed">
          Interactive lessons, Three.js 3D labs, synced progress across iOS and web, and school classroom dashboards.
        </p>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-[var(--cream)] p-4 border border-[var(--stroke)]">
            <div className="font-extrabold text-[var(--navy)]">Sync &amp; Auth Ready</div>
            <div className="mt-1 text-[var(--ink-mid)]">Supabase Auth + ProgressSync v2 preserving all iOS state</div>
          </div>
          <div className="rounded-2xl bg-[var(--cream)] p-4 border border-[var(--stroke)]">
            <div className="font-extrabold text-[var(--navy)]">Billing &amp; 3D Ready</div>
            <div className="mt-1 text-[var(--ink-mid)]">RevenueCat Web Billing (Stripe) + Three.js host</div>
          </div>
        </div>
      </div>
    </main>
  );
}
