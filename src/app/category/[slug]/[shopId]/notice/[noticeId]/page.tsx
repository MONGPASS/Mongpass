import { ArrowLeft, Megaphone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isResponse, requireCatalogRead } from "@/lib/auth/catalogGuard";
import { parseTimestamp } from "@/lib/datetime";
import { BottomCTA } from "@/components/shop/SharedComponents";
import type { ShopCategory } from "@/components/shop/types";

export const runtime = "edge";
export const dynamic = "force-dynamic";

interface Notice {
  id: string;
  title: string;
  content: string;
  created_at: string;
  name: string;
  category: ShopCategory;
  owner_id: string;
}

export default async function NoticeDetailPage({ params }: { params: { shopId: string; noticeId: string } }) {
  const ctx = await requireCatalogRead(params.shopId);
  if (isResponse(ctx)) notFound();
  const query = `SELECT n.id, n.title, n.content, n.created_at, s.name, s.category, s.owner_id
    FROM shop_notices n JOIN shops s ON s.id = n.shop_id WHERE n.shop_id = ?`;
  let notice = await ctx.db.prepare(query + " AND n.id = ?").bind(ctx.shopId, params.noticeId).first<Notice>();
  if (!notice && /^\d{1,9}$/.test(params.noticeId)) {
    // Older shop pages linked to the last nine digits of the ID.
    const rows = await ctx.db.prepare(query).bind(ctx.shopId).all<Notice>();
    const matches = rows.results.filter(n => String(Number(n.id.replace(/\D/g, "").slice(-9))) === params.noticeId);
    if (matches.length === 1) notice = matches[0];
  }
  if (!notice) notFound();
  const shopHref = `/category/${notice.category}/${encodeURIComponent(ctx.shopId)}`;
  return (
    <main className="min-h-screen pb-24">
      <Link href={`${shopHref}?tab=info`} className="flex items-center gap-2 border-b p-4 text-sm font-semibold"><ArrowLeft size={18} /> {notice.name}</Link>
      <article className="p-6">
        <p className="flex items-center gap-2 text-xs font-semibold text-stone-500"><Megaphone size={16} /> Дэлгүүрийн мэдээ · <time dateTime={notice.created_at}>{parseTimestamp(notice.created_at).toLocaleDateString("mn-MN")}</time></p>
        <h1 className="my-4 break-words text-2xl font-extrabold tracking-tight">{notice.title}</h1>
        <p className="whitespace-pre-wrap break-words text-sm leading-7">{notice.content}</p>
      </article>
      {ctx.user?.id === notice.owner_id
        ? <Link href="/biz/notices" className="mx-6 inline-block rounded-xl border px-4 py-2 text-sm font-bold">Мэдээ удирдах</Link>
        : <BottomCTA shop={{ id: ctx.shopId, name: notice.name }} category={notice.category} text="Чатлах" chatOnly />}
    </main>
  );
}
