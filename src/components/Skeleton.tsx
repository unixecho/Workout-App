/**
 * The shape of a screen while its data loads (STYLE.md: skeletons, never
 * spinners). It has the real header's size, so nothing jumps when it arrives.
 */
export function ScreenSkeleton({ blocks = 3, bare = false }: { blocks?: number; bare?: boolean }) {
  return (
    <div className={`gl-page${bare ? " gl-page--bare" : ""}`} aria-hidden>
      <div className="gl-top"><div className="gl-top__bar sk" /></div>
      <div className="gl-stack">{Array.from({ length: blocks }, (_, i) => <div key={i} className="gl-surf sk" style={{ height: [132, 84, 168, 84, 120][i % 5], animationDelay: `${i * 90}ms` }} />)}</div>
    </div>
  );
}
