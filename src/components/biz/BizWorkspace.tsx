'use client';

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { ExternalLink, LayoutDashboard, Megaphone, MessageCircle, Package, Settings, ShoppingBag, Star } from "lucide-react";
import { ManagementShell, type ManagementLink } from "@/components/management/ManagementShell";
import { getCategoryInfo } from "@/lib/categories";
import { findShopByOwner, type Shop } from "@/lib/shopStore";
import { getCurrentUser } from "@/lib/userStore";
import { loadBadges } from "@/lib/badgeStore";
import { usePolling } from "@/lib/usePolling";

interface Workspace {
  shop: Shop;
  setShop: (shop: Shop) => void;
  pending: number;
  refreshPending: () => Promise<void>;
  section: string;
}
const Context = createContext<Workspace | null>(null);
export function useBizWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("Business workspace required");
  return value;
}

export function BizWorkspace({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [shop, setShop] = useState<Shop | null>(null);
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      const user = await getCurrentUser();
      if (!active) return;
      if (!user) {
        router.replace(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      const found = await findShopByOwner(user.id);
      if (!active) return;
      if (!found) { router.replace("/biz/register"); return; }
      const catalog = getCategoryInfo(found.category).adminRoute;
      if (pathname !== "/biz" && pathname !== "/biz/notices" && pathname !== catalog) {
        router.replace("/biz");
        return;
      }
      setShop(found);
    }
    setFailed(false);
    load().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [router, pathname, attempt]);
  async function refreshPending() {
    const badges = await loadBadges();
    setPending(badges.bizPendingOrders);
  }
  usePolling(refreshPending, 15000, Boolean(shop));
  if (failed) return <p role="alert" className="p-5">Дэлгүүрийн мэдээлэл уншиж чадсангүй. <button className="underline" onClick={() => setAttempt(n => n + 1)}>Дахин оролдох</button></p>;
  if (!shop) return <p role="status" className="p-6 text-sm text-stone-500">Уншиж байна…</p>;
  const category = getCategoryInfo(shop.category);
  const hasOrders = shop.category !== "car" && shop.category !== "other";
  const items: ManagementLink[] = [
    { href: "/biz", label: "Дэлгүүрийн тойм", icon: LayoutDashboard },
    ...(hasOrders ? [{ href: "/biz?tab=orders", label: "Захиалга", icon: ShoppingBag, badge: pending }] : []),
    { href: "/biz?tab=chat", label: "Чат", icon: MessageCircle },
    ...(category.adminRoute ? [{ href: category.adminRoute, label: category.productLabel, icon: Package }] : []),
    { href: "/biz/notices", label: "Мэдээ удирдах", icon: Megaphone },
    { href: "/biz?tab=reviews", label: "Сэтгэгдэл", icon: Star },
    { href: "/biz?tab=profile", label: "Дэлгүүр засах", icon: Settings },
  ];
  const tab = params.get("tab");
  const activeHref = pathname !== "/biz" ? pathname : items.find(item => item.href === `/biz?tab=${tab}`)?.href ?? "/biz";
  const section = pathname === "/biz" && activeHref !== "/biz" ? tab! : "home";
  return (
    <Context.Provider value={{ shop, setShop, pending, refreshPending, section }}>
      <ManagementShell title="Бизнес төв" identity={shop.name} items={items} activeHref={activeHref}
        action={<Link href={`/category/${shop.category}/${encodeURIComponent(shop.id)}`} className="flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-bold hover:bg-stone-50">
          <ExternalLink size={15} /> Дэлгүүрээ үзэх
        </Link>}>
        {children}
      </ManagementShell>
    </Context.Provider>
  );
}
