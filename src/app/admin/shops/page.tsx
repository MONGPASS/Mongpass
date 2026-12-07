'use client';

import { Check, X, Phone, MapPin, Clock, Calendar, Sparkles, Trash2 } from "lucide-react";
import { parseTimestamp } from "@/lib/datetime";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Shop, ShopStatus, SHOP_STATUS_LABEL, approveShop, deleteShop, rejectShop, toggleFeatured } from "@/lib/shopStore";
import { User, findUserById } from "@/lib/userStore";
import { CATEGORY_REGISTRY } from "@/lib/categories";
import { r2Url } from "@/lib/images/upload";

import { useSearchParams } from "next/navigation";
import { loadAdminOverview, type AdminOverview } from "@/lib/adminOverview";

const labels = { ...SHOP_STATUS_LABEL, featured: "Онцлох" };
type Tab = keyof typeof labels;
const pageSize = 18;

function listHref(tab: Tab, page = 1) {
  return `/admin/shops?status=${tab}${page > 1 ? `&page=${page}` : ""}`;
}

const STATUS_BG: Record<ShopStatus, string> = {
  pending: "bg-yellow-100 text-yellow-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-500",
};

function fmtFull(iso: string | undefined): string {
  if (!iso) return "—";
  const d = parseTimestamp(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function AdminShopsPage() {
  return <Suspense fallback={<p>Уншиж байна…</p>}><ShopFilters /></Suspense>;
}

function ShopFilters() {
  const params = useSearchParams();
  const status = params.get("status");
  const tab: Tab = status === "approved" || status === "featured" || status === "rejected" ? status : "pending";
  const pageParam = Number(params.get("page"));
  const page = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  return <ShopQueue key={`${tab}-${page}`} tab={tab} page={page} />;
}

function ShopQueue({ tab, page }: { tab: Tab; page: number }) {
  const [shops, setShops] = useState<Shop[]>([]);
  const [counts, setCounts] = useState<AdminOverview | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      status: tab === "featured" ? "approved" : tab,
      limit: String(pageSize),
      offset: String((page - 1) * pageSize),
    });
    if (tab === "featured") params.set("featured", "true");
    setLoading(true);
    setError("");
    async function refresh() {
      const [res, overview] = await Promise.all([fetch(`/api/shops?${params}`, { cache: "no-store" }), loadAdminOverview()]);
      if (!res.ok) throw new Error("Queue unavailable");
      const data = await res.json() as { shops: Shop[] };
      if (active) { setShops(data.shops); setCounts(overview); }
    }
    refresh().catch(() => { if (active) setError("Жагсаалт уншиж чадсангүй."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab, page, revision]);

  async function change(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!await action()) throw new Error("Update failed");
      setRejectingId(null);
      setRevision(value => value + 1);
    } catch {
      setError("Өөрчлөлтийг хадгалж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setBusy(false);
    }
  }

  function remove(shop: Shop) {
    if (confirm(`"${shop.name}" дэлгүүрийг бүрмөсөн устгах уу?\nБүх захиалга, чат, зураг устах болно.`)) {
      void change(() => deleteShop(shop.id));
    }
  }

  return (
    <>
      <nav aria-label="Дэлгүүрийн төлөв" className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(labels) as Tab[]).map(k => (
          <Link key={k} href={listHref(k)} aria-current={tab === k ? "page" : undefined}
            className={`rounded-full border px-3 py-2 text-sm font-semibold ${tab === k ? "border-stone-800 bg-stone-800 text-white" : "border-stone-200 bg-white"}`}>
            {labels[k]} {counts && <span className="ml-1 tabular-nums">{counts[k]}</span>}
          </Link>
        ))}
      </nav>
      {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error} <button className="underline" onClick={() => setRevision(value => value + 1)}>Дахин ачаалах</button></p>}
      {loading ? <p role="status">Уншиж байна…</p> : shops.length ? (
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {shops.map(shop => <ShopReviewCard key={shop.id} shop={shop}
            onApprove={() => change(() => approveShop(shop.id))}
            onStartReject={() => { setRejectReason(""); setRejectingId(shop.id); }}
            onToggleFeatured={() => change(() => toggleFeatured(shop.id))}
            onDelete={() => remove(shop)} />)}
        </fieldset>
      ) : !error && <p className="rounded-2xl border bg-white p-8 text-center text-sm text-stone-500">{labels[tab]} төлөвт дэлгүүр байхгүй</p>}
      <div className="mt-4 flex justify-between text-sm font-semibold">
        {page > 1 && <Link href={listHref(tab, page - 1)}>← Өмнөх</Link>}
        {counts && page * pageSize < counts[tab] && <Link href={listHref(tab, page + 1)} className="ml-auto">Дараах →</Link>}
      </div>
      {rejectingId && <RejectModal reason={rejectReason} busy={busy} onChange={setRejectReason} onCancel={() => setRejectingId(null)}
        onConfirm={() => change(() => rejectShop(rejectingId, rejectReason.trim()))} />}
    </>
  );
}

function ShopReviewCard({
  shop,
  onApprove,
  onStartReject,
  onToggleFeatured,
  onDelete,
}: {
  shop: Shop;
  onApprove: () => void;
  onStartReject: () => void;
  onToggleFeatured: () => void;
  onDelete: () => void;
}) {
  const [owner, setOwner] = useState<User | null>(null);

  useEffect(() => {
    let active = true;
    findUserById(shop.ownerId).then((u) => {
      if (active) setOwner(u);
    });
    return () => { active = false; };
  }, [shop.ownerId]);

  const categoryLabel = CATEGORY_REGISTRY[shop.category]?.label ?? shop.category;
  const photoCount = shop.images?.length ?? 0;

  // Quick "completeness" hint to help admin assess at a glance
  const filled = [
    shop.description,
    shop.contactPhone,
    shop.address,
    shop.openHours,
    shop.facebook,
    shop.instagram,
  ].filter((v) => v && String(v).trim().length > 0).length;
  const total = 6;
  const completeness = Math.round((filled / total) * 100);

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center text-gray-500 font-bold text-lg shrink-0 overflow-hidden">
          {shop.images && shop.images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r2Url(shop.images[0])} alt={shop.name} className="w-full h-full object-cover" />
          ) : (
            shop.name.slice(0, 1).toUpperCase()
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {categoryLabel}
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${STATUS_BG[shop.status]}`}>
              {SHOP_STATUS_LABEL[shop.status]}
            </span>
          </div>
          <p className="font-bold text-sm text-gray-900 truncate">{shop.name}</p>
          {owner && (
            <p className="text-[11px] text-gray-500">
              Эзэн: <span className="font-semibold text-gray-700">{owner.name}</span>
              {` · ${owner.email}`}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5 mb-3 text-[12px] text-gray-600">
        {shop.description && (
          <p className="line-clamp-2 leading-relaxed">{shop.description}</p>
        )}
        {shop.contactPhone && (
          <p className="flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-gray-400" /> {shop.contactPhone}
          </p>
        )}
        {shop.address && (
          <p className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-gray-400" /> {shop.address}
          </p>
        )}
        {shop.openHours && (
          <p className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-gray-400" /> {shop.openHours}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 mb-3 text-[11px] text-gray-500">
        <div className="flex items-center gap-3">
          <span>📷 {photoCount} зураг</span>
          <span className={completeness < 50 ? "text-red-500" : completeness < 80 ? "text-yellow-600" : "text-green-600"}>
            {completeness}% бөглөгдсөн
          </span>
        </div>
        <span className="flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          {fmtFull(shop.createdAt)}
        </span>
      </div>

      {shop.status === "rejected" && shop.rejectionReason && (
        <div className="bg-red-50 rounded-lg p-2 mb-3 text-[11px] text-red-700">
          <span className="font-bold">Татгалзсан шалтгаан:</span> {shop.rejectionReason}
        </div>
      )}

      {shop.reviewedAt && (
        <p className="text-[10px] text-gray-400 mb-2">
          Сүүлд хянасан: {fmtFull(shop.reviewedAt)}
        </p>
      )}

      {/* Featured toggle — only meaningful for approved shops */}
      {shop.status === "approved" && (
        <button
          onClick={onToggleFeatured}
          className={`w-full mb-2 py-2 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${shop.featured ? "bg-amber-100 text-amber-800 border border-amber-300" : "bg-gray-50 text-gray-600 border border-gray-200"}`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {shop.featured ? "Онцолсон — нүүрэнд харагдана" : "Онцлоход тохируулах"}
        </button>
      )}

      {/* Actions: pending → approve/reject; approved → reject; rejected → approve */}
      <div className="flex gap-2">
        <Link
          href={`/category/${shop.category}/${shop.id}`}
          className="flex-1 bg-gray-100 text-gray-700 font-semibold py-2.5 rounded-lg text-[12px] text-center"
        >
          Дэлгэрэнгүй
        </Link>
        {shop.status !== "approved" && (
          <button
            onClick={onApprove}
            className="flex-1 bg-green-500 text-white font-semibold py-2.5 rounded-lg text-[12px] flex items-center justify-center gap-1"
          >
            <Check className="w-3.5 h-3.5" /> Баталгаажуулах
          </button>
        )}
        {shop.status !== "rejected" && (
          <button
            onClick={onStartReject}
            className="flex-1 bg-red-500 text-white font-semibold py-2.5 rounded-lg text-[12px] flex items-center justify-center gap-1"
          >
            <X className="w-3.5 h-3.5" /> Татгалзах
          </button>
        )}
      </div>
      {/* Hard delete — separated from the row above so the destructive
          action doesn't sit visually next to the soft "татгалзах" one
          (different intent, very different consequences). Confirms
          twice in the click handler before actually deleting. */}
      <button
        onClick={onDelete}
        className="mt-2 w-full bg-white border border-red-200 text-red-600 font-semibold py-2 rounded-lg text-[11px] flex items-center justify-center gap-1.5 hover:bg-red-50 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" /> Дэлгүүрийг бүрмөсөн устгах
      </button>
    </div>
  );
}

function RejectModal({
  busy,
  reason,
  onChange,
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  reason: string;
  onChange: (v: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-xl">
        <h2 className="font-bold text-base text-gray-900 mb-1">Татгалзах шалтгаан</h2>
        <p className="text-[12px] text-gray-500 mb-3 leading-relaxed">
          Эзэнд харагдах шалтгаанаа бичнэ үү. Тэрээр энэ шалтгаанаар засаад дахин илгээх боломжтой.
        </p>
        <textarea
          value={reason}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          autoFocus
          placeholder="Жнь: Зураг бүдэг байна / Нэр зөв оруулна уу / ..."
          className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm resize-none mb-3"
        />
        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 bg-gray-100 text-gray-700 font-semibold py-2.5 rounded-lg text-sm"
          >
            Болих
          </button>
          <button
            onClick={onConfirm}
            disabled={busy || !reason.trim()}
            className="flex-1 bg-red-500 text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-40"
          >
            Татгалзах
          </button>
        </div>
      </div>
    </div>
  );
}
