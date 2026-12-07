'use client';

import { Flag, ImageIcon, LayoutDashboard, Newspaper, Store, Users } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getCurrentUser, isAdmin, type User } from "@/lib/userStore";
import { ManagementShell } from "@/components/management/ManagementShell";

const sections = [
  { href: "/admin", label: "Тойм", heading: "Үйл ажиллагааны тойм", icon: LayoutDashboard },
  { href: "/admin/shops", label: "Дэлгүүрүүд", icon: Store },
  { href: "/admin/reports", label: "Гомдол, мэдэгдэл", icon: Flag },
  { href: "/admin/users", label: "Хэрэглэгчид", icon: Users },
  { href: "/admin/banner", label: "Баннер", icon: ImageIcon },
  { href: "/admin/news", label: "Мэдээ", icon: Newspaper },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    let active = true;
    getCurrentUser().then(current => {
      if (!active) return;
      if (!current) router.replace(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      else if (!isAdmin(current)) router.replace("/profile");
      else setUser(current);
    });
    return () => { active = false; };
  }, [router]);
  if (!user) return <p role="status" className="p-6 text-sm text-stone-500">Уншиж байна…</p>;
  return <ManagementShell title="Админ төв" identity={user.name} items={sections} activeHref={pathname}>{children}</ManagementShell>;
}
