/**
 * Shown under a loading state only after it has lasted a while. The reveal is a CSS animation delay, so it
 * still appears when the page's JavaScript never starts (old or unsupported browser, blocked script), which
 * is exactly when nothing else on the page can say the load has stalled.
 */
export function SlowLoadNotice({ reloadHref }: { reloadHref?: string }) {
  return (
    <p className="slow-load-notice text-sm font-semibold text-[var(--ink-mid)]" role="status">
      This is taking longer than usual.{" "}
      {reloadHref ? (
        <a href={reloadHref} className="font-extrabold text-[var(--electric-dk)] underline">
          Reload the page
        </a>
      ) : (
        "Reload the page"
      )}
      {" "}or open it in a current Chrome, Edge, Firefox or Safari.
    </p>
  );
}
