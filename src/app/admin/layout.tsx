import type { Metadata } from "next";
import { AdminAuthGate } from "@/components/admin/auth-gate";

export const metadata: Metadata = {
  title: { default: "Store admin", template: "%s — Store admin" },
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <AdminAuthGate>{children}</AdminAuthGate>;
}
