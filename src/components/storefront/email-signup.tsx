"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { isValidEmail } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Email capture.
 *
 * PHASE 1: validates and confirms locally. Nothing is sent anywhere and the
 * confirmation says so, because promising "you're on the list" when there is
 * no list would be a lie.
 *
 * PHASE 2: posts to a `subscribers` table + the email provider.
 */
export function EmailSignup({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  const dark = tone === "dark";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError("That email address does not look right. Check it and try again.");
      return;
    }
    setError(null);
    setState("done");
  }

  if (state === "done") {
    return (
      <div
        role="status"
        className={cn(
          "flex items-start gap-3 rounded-md border p-4",
          dark ? "border-[#f2efe9]/20 bg-[#f2efe9]/5" : "border-border bg-white"
        )}
      >
        <Check
          className={cn("mt-0.5 size-4 shrink-0", dark ? "text-sage" : "text-sage-deep")}
          aria-hidden="true"
        />
        <div>
          <p className={cn("text-[0.9375rem] font-medium", dark && "text-[#f2efe9]")}>
            Saved on this device.
          </p>
          <p className={cn("mt-1 text-[0.8125rem]", dark ? "text-[#f2efe9]/55" : "text-muted-foreground")}>
            The mailing list is not connected yet, so nothing has been sent anywhere. Your
            address has not left this browser.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <div
        className={cn(
          "flex items-center gap-2 border-b pb-3 transition-colors",
          dark ? "border-[#f2efe9]/25 focus-within:border-[#f2efe9]/60" : "border-input focus-within:border-ring"
        )}
      >
        <label htmlFor="signup-email" className="sr-only">
          Email address
        </label>
        <input
          id="signup-email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(null);
          }}
          placeholder="you@example.com"
          aria-invalid={!!error}
          aria-describedby={error ? "signup-error" : undefined}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none",
            dark
              ? "text-[#f2efe9] placeholder:text-[#f2efe9]/35"
              : "text-foreground placeholder:text-muted-foreground/60"
          )}
        />
        <button
          type="submit"
          aria-label="Join the drop list"
          className={cn(
            "btn-tactile grid size-10 shrink-0 place-items-center rounded-full transition-colors",
            dark ? "bg-[#f2efe9] text-ink hover:bg-white" : "bg-ink text-[#f2efe9] hover:bg-ink-800"
          )}
        >
          <ArrowRight className="size-4" />
        </button>
      </div>
      {error && (
        <p id="signup-error" role="alert" className={cn("t-index mt-2.5", dark ? "text-coral" : "text-destructive")}>
          {error}
        </p>
      )}
      <p className={cn("t-index mt-3", dark ? "text-[#f2efe9]/35" : "text-muted-foreground")}>
        One email per drop. Unsubscribe any time.
      </p>
    </form>
  );
}
