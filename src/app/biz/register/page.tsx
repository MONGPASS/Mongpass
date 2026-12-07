'use client';

import { ArrowLeft, Scissors } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ShopCategory } from "@/components/shop/types";
import { CATEGORY_REGISTRY } from "@/lib/categories";
import { createShop, findShopByOwner } from "@/lib/shopStore";
import { getCurrentUser } from "@/lib/userStore";
import { HOSPITAL_SPECIALTIES } from "@/lib/hospitalSpecialties";

/**
 * Each category tile uses its custom artwork from /public/icons/<slug>.png
 * (the same set powering the home grid). Slots without a PNG yet fall
 * back to a lucide icon — currently only `beauty`, since no
 * beauty.png has been uploaded.
 */
const PICKABLE: Array<{
  slug: ShopCategory;
  imgSrc?: string;
  fallbackIcon?: typeof Scissors;
  fallbackBg?: string;
  fallbackTint?: string;
}> = [
  { slug: "meat",       imgSrc: "/icons/meat.png" },
  { slug: "restaurant", imgSrc: "/icons/restaurant.png" },
  { slug: "cargo",      imgSrc: "/icons/cargo.png" },
  { slug: "hospital",   imgSrc: "/icons/hospital.png" },
  { slug: "beauty",     fallbackIcon: Scissors, fallbackBg: "bg-pink-100", fallbackTint: "text-pink-500" },
  { slug: "car",        imgSrc: "/icons/car.png" },
  { slug: "travel",     imgSrc: "/icons/travel.png" },
  { slug: "other",      imgSrc: "/icons/other.png" },
];

export default function ShopRegisterPage() {
  const router = useRouter();

  const [authChecked, setAuthChecked] = useState(false);
  const [category, setCategory] = useState<ShopCategory | null>(null);
  const [specialty, setSpecialty] = useState<string>("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      const user = await getCurrentUser();
      if (!active) return;
      if (!user) {
        router.replace("/login?redirect=/biz/register");
        return;
      }
      // If user already owns a shop, take them straight to /biz
      const existing = await findShopByOwner(user.id);
      if (!active) return;
      if (existing) {
        router.replace("/biz");
        return;
      }
      setEmail(user.email);
      setAuthChecked(true);
    })().catch(() => {
      if (active) setError("Бүртгэлийн мэдээлэл уншиж чадсангүй.");
    });
    return () => { active = false; };
  }, [router, attempt]);

  async function submit() {
    if (!category || !name.trim() || busy || (category === "hospital" && !specialty)) return;
    setBusy(true);
    setError("");
    try {
      const shop = await createShop({
        ownerId: "",
        category,
        name: name.trim(),
        description: description.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        address: address.trim() || undefined,
        specialty: category === "hospital" ? specialty : undefined,
      });
      if (!shop) throw new Error("Registration failed");
      router.replace("/biz");
    } catch {
      // The first request may already have succeeded, even if its response was lost.
      const user = await getCurrentUser();
      if (user && await findShopByOwner(user.id).catch(() => null)) {
        router.replace("/biz");
        return;
      }
      setError("Хүсэлт илгээгдсэнгүй. Мэдээллээ шалгаад дахин оролдоно уу.");
      setBusy(false);
    }
  }

  if (!authChecked) {
    return <main className="p-6 text-sm text-gray-600">
      {error ? <p role="alert">{error} <button className="underline" onClick={() => { setError(""); setAttempt(n => n + 1); }}>Дахин оролдох</button></p>
        : <p role="status">Бүртгэл шалгаж байна…</p>}
    </main>;
  }

  const needsSpecialty = category === "hospital";
  const canSubmit =
    category !== null &&
    name.trim().length > 0 &&
    (!needsSpecialty || specialty.length > 0);
  const categoryInfo = category ? CATEGORY_REGISTRY[category] : null;

  return (
    <main className="w-full min-h-screen bg-gray-50 pb-32">
      <header className="sticky top-0 z-30 bg-white border-b border-gray-200">
        <div className="flex items-center h-14 px-4 gap-3">
          <Link href="/profile" className="p-2 -ml-2 hover:bg-gray-100 rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="font-bold text-base flex-1">Дэлгүүр бүртгэх</h1>
        </div>
      </header>

      <div className="px-4 pt-4 space-y-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm">
          <p className="break-all font-semibold">{email}</p>
          <p className="mt-1 leading-5 text-slate-600">Дараа нь энэ Google бүртгэлээрээ бизнес төвд нэвтэрнэ.</p>
        </div>
        <section className="bg-white rounded-2xl shadow-sm p-4">
          <h2 className="font-bold text-sm text-gray-900 mb-3">1. Дэлгүүрийн төрөл</h2>
          <div className="grid grid-cols-2 gap-2">
            {PICKABLE.map((pick) => {
              const info = CATEGORY_REGISTRY[pick.slug];
              const active = category === pick.slug;
              const FallbackIcon = pick.fallbackIcon;
              return (
                <button
                  key={pick.slug}
                  type="button"
                  onClick={() => setCategory(pick.slug)}
                  className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors ${active ? "border-gray-900 bg-gray-50" : "border-gray-200 bg-white"}`}
                >
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
                      pick.imgSrc ? "bg-[#f6f6f6]" : pick.fallbackBg ?? "bg-gray-100"
                    }`}
                  >
                    {pick.imgSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={pick.imgSrc}
                        alt={info.label}
                        className="w-8 h-8 object-contain"
                      />
                    ) : FallbackIcon ? (
                      <FallbackIcon className={`w-5 h-5 ${pick.fallbackTint ?? "text-gray-500"}`} />
                    ) : null}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[13px] text-gray-900 truncate">{info.label}</p>
                    <p className="text-[10px] text-gray-500 truncate">{info.productLabel}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="bg-white rounded-2xl shadow-sm p-4">
          <h2 className="font-bold text-sm text-gray-900 mb-3">2. Дэлгүүрийн мэдээлэл</h2>
          <div className="space-y-3">
            {/* Hospital sub-category — required only when the shop is
                a hospital. The customer-facing list filters by this. */}
            {needsSpecialty && (
              <div>
                <label className="text-[11px] font-bold text-gray-500 mb-1.5 block">
                  Эмнэлгийн төрөл <span className="text-red-500">*</span>
                </label>
                <select
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm bg-white"
                >
                  <option value="">— Сонгоно уу —</option>
                  {HOSPITAL_SPECIALTIES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="shop-name" className="text-[11px] font-bold text-gray-500 mb-1.5 block">Дэлгүүрийн нэр *</label>
              <input
                type="text"
                id="shop-name" required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={categoryInfo ? `${categoryInfo.label}ын нэр` : "Манай дэлгүүр"}
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500 mb-1.5 block">
                Танилцуулга <span className="font-medium text-gray-400">(заавал биш)</span>
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Дэлгүүрийн талаар товч танилцуулга"
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm resize-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500 mb-1.5 block">
                Холбоо барих утас <span className="font-medium text-gray-400">(заавал биш)</span>
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="010-xxxx-xxxx"
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500 mb-1.5 block">
                Хаяг <span className="font-medium text-gray-400">(заавал биш)</span>
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="경기도 안산시 ..."
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"
              />
            </div>
          </div>
        </section>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 py-3 z-40">
        <div className="max-w-[480px] mx-auto">
          {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
          <button
            onClick={submit}
            disabled={!canSubmit || busy}
            className="w-full bg-gray-900 text-white font-bold py-3.5 rounded-xl text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? "Илгээж байна…" : "Бүртгүүлэх хүсэлт илгээх"}
          </button>
        </div>
      </div>
    </main>
  );
}
