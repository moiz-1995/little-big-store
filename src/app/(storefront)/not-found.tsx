import Link from "next/link";
import { SHOP_NAV } from "@/data/taxonomy";

export default function NotFound() {
  return (
    <div className="shell flex min-h-[60vh] flex-col justify-center py-24">
      <div className="max-w-[38rem]">
        <p className="t-eyebrow text-muted-foreground" data-numeric>
          404
        </p>
        <h1 className="t-h1 mt-4 text-[clamp(2rem,1.4rem+3vw,3.5rem)]">
          That page is not in the index.
        </h1>
        <p className="t-lede mt-5 max-w-[46ch]">
          The link may be old, or the piece may have sold out and been archived. Here is
          where most people are going.
        </p>

        <ul className="mt-8 flex flex-wrap gap-2">
          {SHOP_NAV.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="btn-tactile inline-flex h-10 items-center rounded-full border border-input px-4 text-[0.75rem] font-medium transition-colors hover:bg-paper-sunk"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/"
            className="btn-tactile inline-flex h-12 items-center rounded-md bg-ink px-7 text-[0.6875rem] font-semibold tracking-[0.15em] text-[#f2efe9] uppercase"
          >
            Back home
          </Link>
          <Link
            href="/track"
            className="btn-tactile inline-flex h-12 items-center rounded-md border border-input px-7 text-[0.6875rem] font-semibold tracking-[0.15em] uppercase hover:bg-paper-sunk"
          >
            Track an order
          </Link>
        </div>
      </div>
    </div>
  );
}
