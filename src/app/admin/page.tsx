'use client';

import Link from "next/link";
import { getCategoryInfo } from "@/lib/categories";
import { SHOP_STATUS_LABEL } from "@/lib/shopStore";
import { parseTimestamp } from "@/lib/datetime";
import { ChevronRight, Flag, ImageIcon, Newspaper, ShieldCheck, Sparkles, Store, UserRound, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { WorkCard } from "@/components/management/ManagementShell";
import { loadAdminOverview, type AdminOverview } from "@/lib/adminOverview";

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<AdminOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    loadAdminOverview().then(data => { if (active) setStats(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);
  if (failed) return <p role="alert">Тойм уншиж чадсангүй. <button className="underline" onClick={() => setAttempt(n => n + 1)}>Дахин оролдох</button></p>;
  if (!stats) return <p role="status">Уншиж байна…</p>;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-base font-bold">Шалгах хүсэлтүүд</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <WorkCard icon={ShieldCheck} href="/admin/shops?status=pending" label="Баталгаажуулах дэлгүүр" value={stats.pending} accent />
          <WorkCard icon={Flag} href="/admin/reports" label="Шийдвэрлэх гомдол" value={stats.reports} />
        </div>
      </section>
      <section>
        <h2 className="mb-3 text-base font-bold">Дэлгүүрийн төлөв</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <WorkCard icon={Store} href="/admin/shops?status=approved" label="Баталгаажсан дэлгүүр" value={stats.approved} />
          <WorkCard icon={Sparkles} href="/admin/shops?status=featured" label="Онцлох дэлгүүр" value={stats.featured} />
          <WorkCard icon={XCircle} href="/admin/shops?status=rejected" label="Татгалзсан дэлгүүр" value={stats.rejected} />
        </div>
      </section>
      <section className="rounded-2xl border border-stone-200 bg-white">
        <h2 className="border-b border-stone-100 px-5 py-4 text-base font-bold">Сүүлд бүртгүүлсэн дэлгүүрүүд</h2>
        {stats.recent.length === 0 ? <p className="p-5 text-sm text-stone-500">Бүртгүүлсэн дэлгүүр байхгүй байна.</p> :
          <ul className="divide-y divide-stone-100">
            {stats.recent.map(shop => (
              <li key={shop.id}><Link href={`/category/${shop.category}/${encodeURIComponent(shop.id)}`} className="flex items-center gap-3 px-5 py-3 hover:bg-stone-50">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-stone-100 font-bold">{shop.name.slice(0, 1)}</span>
                <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{shop.name}</strong><span className="text-xs text-stone-500">{getCategoryInfo(shop.category).label}</span></span>
                <span className="hidden text-xs text-stone-500 sm:block">{parseTimestamp(shop.createdAt).toLocaleDateString("mn-MN")}</span>
                <span className="rounded-full bg-stone-100 px-2 py-1 text-xs font-semibold">{SHOP_STATUS_LABEL[shop.status]}</span>
                <ChevronRight size={16} className="text-stone-400" />
              </Link></li>
            ))}
          </ul>}
      </section>
      <section>
        <h2 className="mb-3 text-base font-bold">Удирдлага</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <WorkCard icon={ImageIcon} href="/admin/banner" label={`Нүүр хуудасны баннер (${stats.banners})`} />
          <WorkCard icon={Newspaper} href="/admin/news" label="Мэдээ удирдах" />
          <WorkCard icon={UserRound} href="/admin/users" label="Хэрэглэгч хайх" />
        </div>
      </section>
    </div>
  );
}
