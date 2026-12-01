/** A small Japanese tag beside a heading. Decorative: hidden from screen readers. */
export function JaLabel({ children }: { children: string }) {
  return (
    <span lang="ja" aria-hidden="true" className="font-bold text-h1 text-xs tracking-wider">
      {children}
    </span>
  );
}
