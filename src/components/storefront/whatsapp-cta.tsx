"use client";

import { MessageCircle } from "lucide-react";
import { CONTACT } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * WhatsApp assistance.
 *
 * No number has been supplied, so `CONTACT.whatsapp.phone` is empty and every
 * entry point renders as "not connected yet" instead of dialling nowhere.
 * Fill the number in admin Settings and each of these becomes live with no
 * code change.
 */

export function whatsappHref(
  message: string = CONTACT.whatsapp.defaultMessage
): string | null {
  const phone = CONTACT.whatsapp.phone.replace(/\D/g, "");
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function WhatsAppButton({
  message,
  className,
  variant = "inline",
  children,
}: {
  message?: string;
  className?: string;
  variant?: "inline" | "block";
  children?: React.ReactNode;
}) {
  const href = whatsappHref(message);
  const label = children ?? "Chat on WhatsApp";

  const base =
    variant === "block"
      ? "flex h-11 w-full items-center justify-center gap-2 rounded-md text-[0.6875rem] font-semibold tracking-[0.14em] uppercase"
      : "inline-flex items-center gap-2 text-[0.875rem] font-medium underline-offset-4";

  if (!href) {
    return (
      <span
        className={cn(base, "cursor-not-allowed text-muted-foreground", variant === "block" && "border border-dashed border-input", className)}
        title="Add a WhatsApp number in Settings to switch this on"
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        {label}
        <span className="t-index ml-1 opacity-70">(not connected)</span>
      </span>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        base,
        variant === "block" ? "btn-tactile bg-sage-deep text-white hover:opacity-90" : "hover:underline",
        className
      )}
    >
      <MessageCircle className="size-4" aria-hidden="true" />
      {label}
    </a>
  );
}

/** Floating helper. Sits above the mobile sticky bar, out of the way of it. */
export function WhatsAppFloat() {
  const href = whatsappHref();
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Need help ordering? Chat on WhatsApp"
      className="btn-tactile fixed right-4 bottom-4 z-30 grid size-12 place-items-center rounded-full bg-sage-deep text-white shadow-lg md:right-6 md:bottom-6"
    >
      <MessageCircle className="size-5" aria-hidden="true" />
    </a>
  );
}
