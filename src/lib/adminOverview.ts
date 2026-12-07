import type { Shop } from "@/lib/shopStore";

export interface AdminOverview {
  pending: number;
  approved: number;
  rejected: number;
  featured: number;
  reports: number;
  banners: number;
  recent: Pick<Shop, "id" | "name" | "category" | "status" | "createdAt">[];
}

export async function loadAdminOverview(): Promise<AdminOverview> {
  const response = await fetch("/api/admin/overview", { cache: "no-store" });
  if (!response.ok) throw new Error("Overview unavailable");
  return response.json();
}
