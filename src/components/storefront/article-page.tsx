import { Eyebrow } from "./bits";

/**
 * Shared shell for the written pages — story, policies, FAQ.
 * One measure, one type ramp, so the reading experience is identical
 * whichever of them you land on.
 */
export function ArticlePage({
  eyebrow,
  title,
  lede,
  updated,
  children,
  aside,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  updated?: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="shell pt-12 pb-24">
      <header className="max-w-[44rem]">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="t-h1 mt-4 text-[clamp(2rem,1.3rem+3vw,3.5rem)]">{title}</h1>
        {lede && <p className="t-lede mt-6 max-w-[54ch]">{lede}</p>}
        {updated && (
          <p className="t-index mt-6 text-muted-foreground">Last updated {updated}</p>
        )}
      </header>

      <div className={aside ? "mt-14 grid gap-12 lg:grid-cols-[1fr_18rem] lg:gap-16" : "mt-14"}>
        <div className="lb-prose max-w-[44rem]">{children}</div>
        {aside && <aside className="lg:sticky lg:top-[100px] lg:self-start">{aside}</aside>}
      </div>
    </div>
  );
}
