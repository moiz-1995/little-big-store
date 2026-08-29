"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Boxes,
  FolderTree,
  Layers,
  Users,
  Ticket,
  ImageIcon,
  Settings,
  LifeBuoy,
  Menu,
  X,
  LogOut,
  ExternalLink,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MonogramTile } from "@/components/brand/logo";
import { adminAuth } from "@/lib/services/admin-auth";
import { useAdminDisplayName } from "./use-admin-session";

/**
 * Admin shell.
 *
 * Deliberately quiet: no storefront animation, no theatre. Large targets,
 * plain words, one obvious action per screen. The owner is not a developer,
 * so nothing here says "entity", "record", "sync" or "schema".
 */

const NAV = [
  { section: "Every day", items: [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
    { href: "/admin/products", label: "Products", icon: Package },
    { href: "/admin/inventory", label: "Stock", icon: Boxes },
  ]},
  { section: "Set up", items: [
    { href: "/admin/categories", label: "Categories", icon: FolderTree },
    { href: "/admin/collections", label: "Collections", icon: Layers },
    { href: "/admin/discounts", label: "Discounts", icon: Ticket },
    { href: "/admin/media", label: "Photos", icon: ImageIcon },
  ]},
  { section: "Other", items: [
    { href: "/admin/customers", label: "Customers", icon: Users },
    { href: "/admin/settings", label: "Settings", icon: Settings },
    { href: "/admin/help", label: "Help", icon: LifeBuoy },
  ]},
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const name = useAdminDisplayName();

  // Close the drawer on navigation. Done during render rather than from an
  // effect so it never paints open on the new route — React's documented
  // "adjusting state when a prop changes" pattern.
  const [drawerPath, setDrawerPath] = useState(pathname);
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    setMobileOpen(false);
  }

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  async function signOut() {
    await adminAuth.signOut();
    router.replace("/admin/login");
  }

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  const navList = (
    <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Admin">
      {NAV.map((group) => (
        <div key={group.section} className="mb-6 last:mb-0">
          <p className="px-3 pb-2 text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            {group.section}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(item.href, item.exact);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem] transition-colors",
                      active
                        ? "bg-ink text-[#f2efe9]"
                        : "text-foreground/75 hover:bg-paper-sunk hover:text-foreground"
                    )}
                  >
                    <item.icon className="size-[18px] shrink-0" aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="shrink-0 border-t border-border p-3">
      <Link
        href="/"
        target="_blank"
        className="flex h-10 items-center gap-3 rounded-md px-3 text-[0.875rem] text-muted-foreground transition-colors hover:bg-paper-sunk hover:text-foreground"
      >
        <ExternalLink className="size-4" aria-hidden="true" />
        View your shop
      </Link>
      <button
        type="button"
        onClick={signOut}
        className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-[0.875rem] text-muted-foreground transition-colors hover:bg-paper-sunk hover:text-foreground"
      >
        <LogOut className="size-4" aria-hidden="true" />
        Log out
      </button>
    </div>
  );

  return (
    <div className="flex min-h-svh flex-col bg-paper">
      <DemoBanner />

      <div className="flex flex-1">
        {/* ---------------- desktop sidebar ---------------- */}
        <aside className="sticky top-0 hidden h-svh w-[16rem] shrink-0 flex-col border-r border-border bg-white lg:flex">
          <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-4">
            <MonogramTile />
            <div className="min-w-0">
              <p className="truncate text-[0.875rem] font-semibold">LITTLE / BIG</p>
              <p className="truncate text-[0.75rem] text-muted-foreground">Store admin</p>
            </div>
          </div>
          {navList}
          {footer}
        </aside>

        {/* ---------------- main ---------------- */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* mobile bar */}
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-border bg-white px-3 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="grid size-11 place-items-center rounded-md hover:bg-paper-sunk"
            >
              <Menu className="size-5" />
            </button>
            <span className="text-[0.875rem] font-semibold">Store admin</span>
            <Link
              href="/"
              target="_blank"
              aria-label="View your shop"
              className="grid size-11 place-items-center rounded-md hover:bg-paper-sunk"
            >
              <ExternalLink className="size-[18px]" />
            </Link>
          </header>

          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>

      {/* ---------------- mobile drawer ---------------- */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink/45"
            onClick={() => setMobileOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="absolute inset-y-0 left-0 flex w-[min(84vw,17rem)] flex-col bg-white"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-3">
              <div className="flex items-center gap-2.5">
                <MonogramTile className="size-8" />
                <span className="text-[0.875rem] font-semibold">Store admin</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="grid size-11 place-items-center rounded-md hover:bg-paper-sunk"
              >
                <X className="size-5" />
              </button>
            </div>
            {navList}
            {footer}
          </div>
        </div>
      )}

      {name && <span className="sr-only">Signed in as {name}</span>}
    </div>
  );
}

/**
 * Always visible. The owner must never be in doubt about whether what they are
 * looking at is real.
 */
function DemoBanner() {
  return (
    <div className="flex items-center justify-center gap-2 bg-mango px-4 py-2 text-center">
      <TriangleAlert className="size-4 shrink-0 text-ink" aria-hidden="true" />
      <p className="text-[0.8125rem] font-medium text-ink">
        Demo mode — practice freely. Nothing here is saved permanently yet.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page furniture                                                      */
/* ------------------------------------------------------------------ */

export function AdminPage({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[80rem] px-4 py-6 md:px-8 md:py-10">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-semibold tracking-[-0.02em]">
            {title}
          </h1>
          {description && (
            <p className="mt-2 max-w-[60ch] text-[0.9375rem] text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function AdminCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-lg border border-border bg-white", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            {title && <h2 className="text-[1rem] font-semibold">{title}</h2>}
            {description && (
              <p className="mt-1 text-[0.8125rem] text-muted-foreground">{description}</p>
            )}
          </div>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon: Icon = Package,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  icon?: React.ElementType;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-white px-6 py-14 text-center">
      <Icon className="mx-auto size-7 text-muted-foreground/50" aria-hidden="true" />
      <h3 className="mt-4 text-[1.0625rem] font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-[44ch] text-[0.9375rem] text-muted-foreground">
        {body}
      </p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}
