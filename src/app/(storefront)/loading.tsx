/**
 * Storefront loading state.
 *
 * A calm plate skeleton rather than a spinner: it reserves the same shape the
 * content will take, so nothing jumps when it arrives.
 */
export default function Loading() {
  return (
    <div className="shell py-16" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>

      <div className="h-3 w-24 rounded-full bg-paper-sunk lb-shimmer" />
      <div className="mt-6 h-10 w-[min(28rem,80%)] rounded-md bg-paper-sunk lb-shimmer" />

      <div className="mt-14 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i}>
            <div className="aspect-4/5 rounded-md bg-paper-sunk lb-shimmer" />
            <div className="mt-4 h-4 w-3/4 rounded-full bg-paper-sunk lb-shimmer" />
            <div className="mt-2 h-3 w-1/2 rounded-full bg-paper-sunk lb-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}
