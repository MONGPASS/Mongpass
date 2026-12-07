'use client';

import { Share2, Check, Edit3, ShoppingBag, Camera, Store, MessageCircle, Star, Megaphone, Package, X } from "lucide-react";
import { parseTimestamp } from "@/lib/datetime";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { usePolling } from "@/lib/usePolling";
import { getCategoryInfo } from "@/lib/categories";
import { ShopCategory } from "@/components/shop/types";
import { BeautyAppointment, CargoOrder, HospitalAppointment, MeatOrder, ORDER_STATUS_LABEL, OrderStatus, RestaurantOrder, TravelBooking, formatPrice, getStatusFlow, getStatusLabel, fetchOrdersPage, type Order, updateOrderStatus } from "@/lib/orderStore";
import { WorkCard } from "@/components/management/ManagementShell";
import { useBizWorkspace } from "@/components/biz/BizWorkspace";
import { ReviewTab } from "@/components/shop/tabs/CommonTabs";
import { SHOP_STATUS_LABEL, isShopOpen, toggleOpen, updateShop } from "@/lib/shopStore";
import { HOSPITAL_SPECIALTIES } from "@/lib/hospitalSpecialties";
import { BizChatThreadList } from "@/components/biz/BizChatThreadList";
import { r2Url, uploadImage } from "@/lib/images/upload";
import { shareUrl } from "@/lib/share";
import { PushStatus, disablePush, enablePush, getPushStatus } from "@/lib/pushClient";

export default function BizProfilePage() {
  const { shop: currentShop, setShop: setCurrentShop, section, pending } = useBizWorkspace();
  const shopCategoryInfo = getCategoryInfo(currentShop.category);
  const search = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [shopName, setShopName] = useState(currentShop.name);
  const [shopImages, setShopImages] = useState(currentShop.images ?? []);
  const [savedFlash, setSavedFlash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [shopLinkCopied, setShopLinkCopied] = useState(false);

  // The owner's share button spreads their *customer-facing* page —
  // /biz itself is private to them and useless to a customer.
  async function handleShareShop() {
    const outcome = await shareUrl({
      title: currentShop.name,
      path: `/category/${currentShop.category}/${currentShop.id}`,
    });
    if (outcome === "copied") {
      setShopLinkCopied(true);
      setTimeout(() => setShopLinkCopied(false), 1500);
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    // Snapshot the FileList into a real array BEFORE clearing the input.
    // The FileList is a live reference to e.target.files; setting
    // e.target.value = "" empties it, which would silently leave us
    // looping over zero files.
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fileList.length === 0 || !currentShop) return;
    setUploading(true);
    let failCount = 0;
    try {
      for (const file of fileList) {
        const uploaded = await uploadImage(file, "shop");
        if (!uploaded) {
          failCount++;
          continue;
        }
        const res = await fetch(
          `/api/shops/${encodeURIComponent(currentShop.id)}/images`,
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ r2Key: uploaded.key }),
          },
        );
        if (res.ok) {
          setShopImages((prev) => [...prev, uploaded.key]);
        } else {
          const body = await res.text().catch(() => "");
          console.error("shop_images POST failed:", res.status, body);
          failCount++;
        }
      }
    } finally {
      setUploading(false);
      if (failCount > 0) {
        alert(`Зураг оруулахад алдаа гарлаа (${failCount} файл амжилтгүй). Browser console-оос дэлгэрэнгүй мэдээллийг харна уу.`);
      }
    }
  };

  const removeImage = async (index: number) => {
    const key = shopImages[index];
    if (!key) return;
    const res = await fetch(
      `/api/shops/${encodeURIComponent(currentShop.id)}/images/${encodeURIComponent(key)}`,
      { method: "DELETE", credentials: "same-origin" },
    );
    if (res.ok) {
      setShopImages((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const [formData, setFormData] = useState({
    hours: currentShop.openHours ?? "",
    phone: currentShop.contactPhone ?? "",
    facebook: currentShop.facebook ?? "",
    instagram: currentShop.instagram ?? "",
    address: currentShop.address ?? "",
    description: currentShop.description ?? "",
  });
  // Hospital sub-category (Эмнэлгийн төрөл) — only meaningful when
  // the shop's category === "hospital". Drives the customer-side
  // /category/hospital tab filter.
  const [specialty, setSpecialty] = useState(currentShop.specialty ?? "");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  async function handleShopSave() {
    if (busy || !shopName.trim()) return;
    setBusy(true);
    setError("");
    try {
      const next = await updateShop(currentShop.id, {
        name: shopName.trim(), description: formData.description.trim(),
        openHours: formData.hours.trim(), contactPhone: formData.phone.trim(),
        facebook: formData.facebook.trim(), instagram: formData.instagram.trim(),
        address: formData.address.trim(),
        ...(currentShop.category === "hospital" ? { specialty: specialty.trim() || null } : {}),
      });
      if (!next) throw new Error("Save failed");
      setCurrentShop(next);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
    } catch {
      setError("Мэдээллийг хадгалж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setBusy(false);
    }
  }

  async function changeOpen() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await toggleOpen(currentShop.id);
      if (!next) throw new Error("Update failed");
      setCurrentShop(next);
    } catch {
      setError("Төлвийг шинэчилж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setBusy(false);
    }
  }

  const profileFields = [
    { label: "Танилцуулга", value: currentShop.description },
    { label: "Цагийн хуваарь", value: currentShop.openHours },
    { label: "Утас", value: currentShop.contactPhone },
    { label: "Хаяг", value: currentShop.address },
    { label: "Дэлгүүрийн зураг", value: shopImages[0] },
  ];
  const missing = profileFields.filter(field => !field.value);
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {currentShop.status === "pending" && (section === "home" || section === "profile") && (
        <div className="bg-yellow-50 border-b border-yellow-200 px-4 py-3">
          <p className="text-[13px] font-bold text-yellow-800 mb-0.5">
            Бүртгүүлэх хүсэлт илгээгдсэн
          </p>
          <p className="text-[11px] text-yellow-700 leading-relaxed mb-2.5">
            Админ хүсэлтийг шалгаж байна. Баталгаажуулсны дараа дэлгүүр тань хэрэглэгчдэд харагдана.
            Энэ хооронд дэлгүүрийн мэдээллээ бөглөж болно.
          </p>
          {section === "home" && <Link
            href="/biz?tab=profile"
            className="inline-flex items-center gap-1.5 bg-yellow-800 text-white text-[12px] font-bold px-3.5 py-2 rounded-lg active:scale-[0.98] transition-transform"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Профайл бөглөх →
          </Link>}
        </div>
      )}
      {currentShop.status === "rejected" && (section === "home" || section === "profile") && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-3">
          <p className="text-[13px] font-bold text-red-800 mb-0.5">
            ❌ Татгалзсан
          </p>
          {currentShop.rejectionReason && (
            <p className="text-[11px] text-red-700 leading-relaxed mb-1">
              <span className="font-bold">Шалтгаан:</span> {currentShop.rejectionReason}
            </p>
          )}
          <p className="text-[11px] text-red-700 leading-relaxed mb-2.5">
            Засах хэсгээс мэдээллээ засаад дахин хадгална уу — автоматаар шинэ баталгаажуулалтын
            хүсэлт үүсэх болно.
          </p>
          {section === "home" && <Link
            href="/biz?tab=profile"
            className="inline-flex items-center gap-1.5 bg-red-600 text-white text-[12px] font-bold px-3.5 py-2 rounded-lg active:scale-[0.98] transition-transform"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Профайл засах →
          </Link>}
        </div>
      )}

      {section === "profile" && (
        <div className="flex max-w-3xl flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-5 lg:p-7">
                <div className="flex flex-col gap-2 mb-2">
                  <label className="text-[14px] font-bold text-gray-900">Дэлгүүрийн зураг оруулах</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                  <div className="flex gap-2 overflow-x-auto hide-scroll pb-1">
                    {shopImages.map((key, i) => (
                      <div key={key} className="relative shrink-0 w-[100px] h-[100px] rounded-xl overflow-hidden border border-gray-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={r2Url(key)} alt={`shop-${i}`} className="w-full h-full object-cover" />
                        <button
                          onClick={() => removeImage(i)}
                          className="absolute top-1 right-1 bg-black/60 text-white rounded-full w-5 h-5 flex items-center justify-center"
                          aria-label="Зураг устгах"
                        >
                          <X size={12} strokeWidth={3} />
                        </button>
                      </div>
                    ))}
                    {shopImages.length < 10 && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="shrink-0 w-[100px] h-[100px] bg-gray-50 border border-dashed border-gray-300 rounded-xl flex flex-col items-center justify-center gap-1 text-gray-400 hover:bg-gray-100 disabled:opacity-50"
                      >
                        <Camera size={22} strokeWidth={1.5} />
                        <span className="text-[11px] font-medium">
                          {uploading ? "..." : "Зураг +"}
                        </span>
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-gray-400">
                    Зургийг WebP-д хувиргаж, 1600px хүртэл багасгана. Хамгийн ихдээ 10 зураг.
                  </p>
                </div>

                <hr className="border-gray-100" />

                <h3 className="font-bold text-gray-900 text-[16px] mt-1 mb-1">Дэлгэрэнгүй мэдээлэл оруулах</h3>
                
                {/* Дэлгүүрийн нэр */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="shop-name" className="text-[13px] font-bold text-gray-700">Дэлгүүрийн нэр</label>
                  <input
                    id="shop-name"
                    name="name"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[14px] font-bold outline-none focus:ring-2 focus:ring-primary/20 transition-all text-gray-900"
                  />
                </div>

                <label className="grid gap-2 text-sm font-bold">
                  Дэлгүүрийн танилцуулга
                  <textarea name="description" rows={3} value={formData.description} onChange={handleChange}
                    className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 font-normal" />
                </label>
                {/* Эмнэлгийн төрөл — only for hospital category. */}
                {currentShop.category === "hospital" && (
                  <div className="flex flex-col gap-2">
                    <label className="text-[13px] font-bold text-gray-700">
                      Эмнэлгийн төрөл <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[14px] outline-none focus:ring-2 focus:ring-primary/20 transition-all text-gray-800"
                    >
                      <option value="">— Сонгоно уу —</option>
                      {HOSPITAL_SPECIALTIES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Цагийн хуваарь */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="shop-hours" className="text-[13px] font-bold text-gray-700">Цагийн хуваарь</label>
                  <input
                    id="shop-hours"
                    name="hours"
                    value={formData.hours}
                    onChange={handleChange}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[14px] outline-none focus:ring-2 focus:ring-primary/20 transition-all text-gray-800"
                    placeholder="Жнь: Даваа - Баасан 09:00 - 18:00"
                  />
                </div>

                {/* Утасны дугаар */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="shop-phone" className="text-[13px] font-bold text-gray-700">Утасны дугаар</label>
                  <input
                    id="shop-phone"
                    name="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={handleChange}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[14px] outline-none focus:ring-2 focus:ring-primary/20 transition-all text-gray-800"
                    placeholder="010-0000-0000"
                  />
                </div>

                {/* Facebook */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="shop-facebook" className="text-[13px] font-bold text-gray-700">Facebook холбоос</label>
                  <input
                    id="shop-facebook"
                    name="facebook"
                    value={formData.facebook}
                    onChange={handleChange}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[14px] outline-none focus:ring-2 focus:ring-primary/20 transition-all text-gray-800"
                    placeholder="https://facebook.com/..."
                  />
                </div>

                {/* Instagram */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="shop-instagram" className="text-[13px] font-bold text-gray-700">Instagram холбоос</label>
                  <input
                    id="shop-instagram"
                    name="instagram"
                    value={formData.instagram}
                    onChange={handleChange}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[14px] outline-none focus:ring-2 focus:ring-primary/20 transition-all text-gray-800"
                    placeholder="https://instagram.com/..."
                  />
                </div>

                {/* Хаяг / Байршил */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="shop-address" className="text-[13px] font-bold text-gray-700">Хаяг / Байршил</label>
                  <input
                    id="shop-address"
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[14px] outline-none focus:ring-2 focus:ring-primary/20 transition-all text-gray-800"
                    placeholder="Хаяг оруулах"
                  />
                </div>

                <button
                  onClick={handleShopSave}
                  disabled={busy || !shopName.trim()}
                  className="w-full mt-4 bg-gray-900 text-white font-bold py-3.5 rounded-xl text-[15px] shadow-md hover:bg-gray-800 transition-colors active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {savedFlash ? (
                    <>
                      <span className="text-green-300">✓</span> Хадгалагдлаа
                    </>
                  ) : (
                    busy ? "Хадгалж байна…" : "Бүх өөрчлөлт хадгалах"
                  )}
                </button>
        </div>
      )}
      {section === "home" && (
        <>
          <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-stone-200 bg-white p-5 lg:p-7">
            <div className="flex min-w-0 items-center gap-4">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#f9e8d9] text-[#a74421]">
                {shopImages[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r2Url(shopImages[0])} alt="" className="h-full w-full object-cover" />
                ) : <Store size={30} />}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-stone-500">{shopCategoryInfo.label} · {SHOP_STATUS_LABEL[currentShop.status]}</p>
                <h2 className="mt-1 break-words text-xl font-extrabold tracking-tight">{currentShop.name}</h2>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button disabled={busy} aria-pressed={isShopOpen(currentShop)} onClick={changeOpen}
                className="flex items-center gap-2 rounded-full border border-stone-200 px-3 py-2 text-sm font-bold">
                <span className={`h-2 w-2 rounded-full ${isShopOpen(currentShop) ? "bg-green-600" : "bg-stone-400"}`} />
                {isShopOpen(currentShop) ? "Нээлттэй" : "Хаалттай"}
              </button>
              {currentShop.status === "approved" && <button onClick={handleShareShop} aria-label="Дэлгүүрээ хуваалцах" className="rounded-full border border-stone-200 p-2">
                {shopLinkCopied ? <Check size={17} /> : <Share2 size={17} />}
              </button>}
            </div>
          </section>
          <section className="pt-3">
            <h2 className="mb-3 text-base font-bold">Дэлгүүрийн үйл ажиллагаа</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {currentShop.category !== "car" && currentShop.category !== "other" &&
                <WorkCard icon={ShoppingBag} href="/biz?tab=orders&status=pending" label="Шинэ захиалга" value={pending} accent />}
              <WorkCard icon={Star} href="/biz?tab=reviews" label="Үйлчлүүлэгчийн сэтгэгдэл" value={currentShop.reviewCount ?? 0} />
              <WorkCard icon={Megaphone} href="/biz/notices" label="Дэлгүүрийн мэдээ" value={currentShop.notices?.length ?? 0} />
            </div>
          </section>
          <section className="pt-3">
            <h2 className="mb-3 text-base font-bold">Хурдан үйлдэл</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <WorkCard icon={MessageCircle} href="/biz?tab=chat" label="Үйлчлүүлэгчийн чат" />
              {shopCategoryInfo.adminRoute && <WorkCard icon={Package} href={shopCategoryInfo.adminRoute} label={`${shopCategoryInfo.productLabel} удирдах`} />}
              <WorkCard icon={Edit3} href="/biz?tab=profile" label="Мэдээллээ засах" />
            </div>
          </section>
          {missing.length > 0 && <Link href="/biz?tab=profile" className="block rounded-2xl border border-stone-200 bg-white p-5 hover:border-orange-300">
            <div className="flex items-center justify-between gap-3"><h2 className="font-bold">Профайл бөглөх</h2><span className="text-sm font-bold tabular-nums">{profileFields.length - missing.length} / {profileFields.length}</span></div>
            <progress className="management-progress my-2 h-1.5 w-full" value={profileFields.length - missing.length} max={profileFields.length} aria-label="Профайл бөглөлт" />
            <p className="text-xs text-stone-600">{missing.map(field => field.label).join(" · ")}</p>
          </Link>}
          <PushOptInCard />
        </>
      )}
      {section === "reviews" && <ReviewTab manage shop={{ id: currentShop.id, name: currentShop.name, ownerId: currentShop.ownerId,
        reviews: currentShop.reviewCount ?? 0, rating: currentShop.avgRating ?? 0 }} />}
      {section === "orders" && <div key={search.toString()}>
        {/* Захиалга (Orders) tab — category-specific renderers */}
        {currentShop.category === "cargo" && (
          <CargoOrdersList shopId={currentShop.id} />
        )}
        {(currentShop.category === "restaurant" || currentShop.category === "food") && (
          <RestaurantOrdersList shopId={currentShop.id} category={currentShop.category} />
        )}
        {currentShop.category === "hospital" && (
          <HospitalAppointmentsList shopId={currentShop.id} />
        )}
        {currentShop.category === "beauty" && (
          <BeautyAppointmentsList shopId={currentShop.id} />
        )}
        {currentShop.category === "meat" && (
          <MeatOrdersList shopId={currentShop.id} />
        )}
        {currentShop.category === "travel" && (
          <TravelBookingsList shopId={currentShop.id} />
        )}

      </div>}
      {section === "chat" && <BizChatThreadList shopId={currentShop.id} />}
    </div>
  );
}

/**
 * Push-notification opt-in for shop owners, shown on the /biz home
 * tab. The whole point of push here: a new order should reach the
 * owner's phone even when MongPass isn't open — before this their
 * only signal was the badge polling inside an open tab.
 */
function PushOptInCard() {
  const [status, setStatus] = useState<PushStatus | "loading">("loading");
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let active = true;
    getPushStatus().then((s) => {
      if (active) setStatus(s);
    });
    return () => { active = false; };
  }, []);

  // Nothing to offer: no browser support or server keys not set.
  if (status === "loading" || status === "unsupported") return null;

  if (status === "denied") {
    return (
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-[12px] text-gray-500 leading-relaxed">
        🔕 Мэдэгдэл хориглогдсон байна. Браузерын тохиргооноос
        зөвшөөрвөл шинэ захиалгын мэдэгдэл авах боломжтой.
      </div>
    );
  }

  const subscribed = status === "subscribed";
  return (
    <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-bold text-amber-900">
          🔔 Захиалгын мэдэгдэл
        </p>
        <p className="text-[11px] text-amber-800/80 leading-relaxed">
          {subscribed
            ? "Асаалттай — шинэ захиалга ирэхэд утсанд тань мэдэгдэнэ"
            : "Аппыг хаасан үед ч шинэ захиалгын мэдэгдэл утсандаа аваарай"}
        </p>
      </div>
      <button
        onClick={async () => {
          if (working) return;
          setWorking(true);
          try {
            if (subscribed) {
              await disablePush();
              setStatus("not-subscribed");
            } else {
              setStatus(await enablePush());
            }
          } finally {
            setWorking(false);
          }
        }}
        disabled={working}
        className={`shrink-0 text-[12px] font-bold px-3 py-2 rounded-lg transition-colors disabled:opacity-50 ${
          subscribed
            ? "bg-white border border-amber-200 text-amber-800"
            : "bg-amber-500 text-white"
        }`}
      >
        {working ? "..." : subscribed ? "Унтраах" : "Асаах"}
      </button>
    </div>
  );
}

function useShopOrders<T extends Order>(shopId: string) {
  const params = useSearchParams();
  const router = useRouter();
  const status = params.get("status");
  const filter = status && Object.prototype.hasOwnProperty.call(ORDER_STATUS_LABEL, status) ? status as OrderStatus : "all";
  const cursor = params.get("cursor");
  const [visible, setVisible] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const sequence = useRef(0);
  const { refreshPending } = useBizWorkspace();

  async function refresh() {
    const request = ++sequence.current;
    try {
      const page = await fetchOrdersPage({ shopId, status: filter === "all" ? undefined : filter, limit: 25, cursor });
      if (request !== sequence.current) return;
      if (!page) throw new Error("Orders unavailable");
      setVisible(page.orders as T[]);
      setNextCursor(page.nextCursor);
      setError(false);
      setLoaded(true);
    } catch {
      if (request === sequence.current) setError(true);
    }
  }
  usePolling(refresh, 15000);

  function pageHref(selected: OrderStatus | "all", after?: string) {
    const search = new URLSearchParams({ tab: "orders" });
    if (selected !== "all") search.set("status", selected);
    if (after) search.set("cursor", after);
    return `/biz?${search}`;
  }

  async function changeStatus(id: string, next: OrderStatus) {
    try {
      await updateOrderStatus(id, next);
      await Promise.all([refresh(), refreshPending()]);
    } catch {
      alert("Төлвийг солих үед алдаа гарлаа. Дахин оролдоно уу.");
    }
  }

  const navigation = <div className="mx-4 flex items-center justify-between gap-3 text-sm font-semibold">
    {cursor && <Link href={pageHref(filter)}>← Эхний хуудас</Link>}
    {nextCursor && <Link href={pageHref(filter, nextCursor)} className="ml-auto">Дараах →</Link>}
  </div>;
  const message = error ? <p role="alert" className="p-4 text-red-700">Захиалга уншиж чадсангүй. <button className="underline" onClick={refresh}>Дахин оролдох</button></p>
    : !loaded ? <p role="status" className="p-4 text-sm">Уншиж байна…</p> : null;
  return { visible, filter, setFilter: (next: OrderStatus | "all") => router.replace(pageHref(next), { scroll: false }), changeStatus, navigation, message } as const;
}

function CargoOrdersList({ shopId }: { shopId: string }) {
  const { visible, filter, setFilter, changeStatus, navigation, message } = useShopOrders<CargoOrder>(shopId);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white py-2">
      <div className="bg-white p-5 border-y border-gray-100">
        <h3 className="font-bold text-gray-900 text-[16px] mb-3">Карго захиалгууд</h3>
        <StatusFilter category="cargo" filter={filter} setFilter={setFilter} />
      </div>

      <div className="px-4 py-4 space-y-3">
        {message}
        {!message && visible.length === 0 && (
          <p className="text-center text-gray-400 text-sm py-12">Захиалга байхгүй байна</p>
        )}
        {visible.map((order) => {
          const created = parseTimestamp(order.createdAt);
          const dateStr = `${created.getMonth() + 1}/${created.getDate()} ${String(created.getHours()).padStart(2, "0")}:${String(created.getMinutes()).padStart(2, "0")}`;
          return (
            <div key={order.id} className="bg-white rounded-2xl shadow-sm p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {order.id.slice(0, 14)}
                </span>
                <span className="text-[11px] text-gray-500">{dateStr}</span>
              </div>
              <p className="font-bold text-sm text-gray-900 mb-1">
                {order.routeSnapshot.fromCity} → {order.routeSnapshot.toCity}
              </p>
              <div className="flex gap-3 items-start mb-2">
                {order.item.imageDataUrl && (
                  <img
                    src={order.item.imageDataUrl}
                    alt="ачаа"
                    className="w-16 h-16 rounded-lg object-cover border border-gray-100 shrink-0"
                  />
                )}
                <p className="text-[12px] text-gray-500 flex-1 min-w-0">
                  {order.item.description} · {order.item.weight}кг
                  {order.item.dimensions && ` · ${order.item.dimensions}см`}
                  <br />
                  <span className="font-bold text-gray-900">{order.estimatedPrice}</span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-3 text-[11px]">
                <div className="min-w-0">
                  <p className="text-gray-400 font-bold uppercase tracking-wider mb-1">Илгээгч</p>
                  <p className="text-gray-900 font-semibold">{order.sender.name}</p>
                  <p className="text-gray-500">{order.sender.phone}</p>
                  {order.sender.address && (
                    <p className="text-gray-500 mt-0.5 truncate" title={order.sender.address}>
                      📍 {order.sender.address}
                    </p>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-gray-400 font-bold uppercase tracking-wider mb-1">
                    Хүлээн авагч
                  </p>
                  <p className="text-gray-900 font-semibold">{order.receiver.name}</p>
                  <p className="text-gray-500">{order.receiver.phone}</p>
                  {order.receiver.address && (
                    <p className="text-gray-500 mt-0.5 truncate" title={order.receiver.address}>
                      📍 {order.receiver.address}
                    </p>
                  )}
                </div>
              </div>

              <StatusSelect
                category="cargo"
                status={order.status}
                onChange={(s) => changeStatus(order.id, s)}
              />
            </div>
          );
        })}
      </div>
      {navigation}
    </div>
  );
}

function StatusFilter({
  category,
  filter,
  setFilter,
}: {
  category: ShopCategory;
  filter: OrderStatus | "all";
  setFilter: (f: OrderStatus | "all") => void;
}) {
  const flow = getStatusFlow(category);
  return (
    <div className="flex gap-2 overflow-x-auto hide-scroll pb-1">
      <button
        onClick={() => setFilter("all")}
        className={`px-4 py-2 rounded-full border text-[13px] font-medium whitespace-nowrap ${
          filter === "all"
            ? "bg-gray-900 border-gray-900 text-white"
            : "border-gray-200 bg-white text-gray-700"
        }`}
      >
        Бүгд
      </button>
      {flow.map((s) => (
        <button
          key={s}
          onClick={() => setFilter(s)}
          className={`px-4 py-2 rounded-full border text-[13px] font-medium whitespace-nowrap ${
            filter === s
              ? "bg-gray-900 border-gray-900 text-white"
              : "border-gray-200 bg-white text-gray-700"
          }`}
        >
          {getStatusLabel(category, s)}
        </button>
      ))}
    </div>
  );
}

function StatusSelect({
  category,
  status,
  onChange,
}: {
  category: ShopCategory;
  status: OrderStatus;
  onChange: (s: OrderStatus) => void;
}) {
  const flow = getStatusFlow(category);
  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5 block">
        Төлөв
      </label>
      <select
        value={status}
        onChange={(e) => onChange(e.target.value as OrderStatus)}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
      >
        {flow.map((s) => (
          <option key={s} value={s}>
            {getStatusLabel(category, s)}
          </option>
        ))}
        <option value="cancelled">{ORDER_STATUS_LABEL.cancelled}</option>
      </select>
    </div>
  );
}

function fmtDateTime(iso: string): string {
  const d = parseTimestamp(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function RestaurantOrdersList({ shopId, category }: { shopId: string; category: "restaurant" | "food" }) {
  const { visible, filter, setFilter, changeStatus, navigation, message } = useShopOrders<RestaurantOrder>(shopId);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white py-2">
      <div className="bg-white p-5 border-y border-gray-100">
        <h3 className="font-bold text-gray-900 text-[16px] mb-3">Хоолны захиалгууд</h3>
        <StatusFilter category={category} filter={filter} setFilter={setFilter} />
      </div>

      <div className="px-4 py-4 space-y-3">
        {message}
        {!message && visible.length === 0 && (
          <p className="text-center text-gray-400 text-sm py-12">Захиалга байхгүй байна</p>
        )}
        {visible.map((order) => (
          <div key={order.id} className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                {order.id.slice(0, 14)}
              </span>
              <span className="text-[11px] text-gray-500">{fmtDateTime(order.createdAt)}</span>
            </div>
            <p className="font-bold text-sm text-gray-900 mb-2">{order.customer.name}</p>
            <div className="space-y-1 mb-3">
              {order.items.map((it) => (
                <div key={it.itemId} className="flex justify-between text-[12px]">
                  <span className="text-gray-700 min-w-0 truncate">
                    {it.name} <span className="text-gray-400">×{it.qty}</span>
                  </span>
                  <span className="text-gray-500 shrink-0 ml-2">{it.price}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-gray-100 text-[12px]">
                <span className="font-bold text-gray-700">Нийт</span>
                <span className="font-bold text-gray-900">{formatPrice(order.subtotalAmount)}</span>
              </div>
            </div>
            <div className="text-[11px] text-gray-500 space-y-0.5">
              <p>📞 {order.customer.phone}</p>
              <p className="truncate" title={order.customer.address}>
                📍 {order.customer.address}
              </p>
              {order.notes && <p className="text-orange-600 mt-1">💬 {order.notes}</p>}
            </div>
            <StatusSelect category={category} status={order.status} onChange={(s) => changeStatus(order.id, s)} />
          </div>
        ))}
      </div>
      {navigation}
    </div>
  );
}

/**
 * Meat shop order list — bank-transfer flow. The owner sees the
 * customer's contact info, what they ordered, and the total they owe;
 * "Хүлээн авсан" status here means the deposit has been confirmed.
 */
function MeatOrdersList({ shopId }: { shopId: string }) {
  const { visible, filter, setFilter, changeStatus, navigation, message } = useShopOrders<MeatOrder>(shopId);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white py-2">
      <div className="bg-white p-5 border-y border-gray-100">
        <h3 className="font-bold text-gray-900 text-[16px] mb-3">Махны захиалгууд</h3>
        <StatusFilter category="meat" filter={filter} setFilter={setFilter} />
      </div>

      <div className="px-4 py-4 space-y-3">
        {message}
        {!message && visible.length === 0 && (
          <p className="text-center text-gray-400 text-sm py-12">Захиалга байхгүй байна</p>
        )}
        {visible.map((order) => (
          <div key={order.id} className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                {order.id.slice(0, 14)}
              </span>
              <span className="text-[11px] text-gray-500">{fmtDateTime(order.createdAt)}</span>
            </div>
            <p className="font-bold text-sm text-gray-900 mb-2">{order.customer.name}</p>
            <div className="space-y-1 mb-3">
              {order.items.map((it) => (
                <div key={it.productId} className="flex justify-between text-[12px]">
                  <span className="text-gray-700 min-w-0 truncate">
                    {it.name} <span className="text-gray-400">×{it.qty}</span>
                  </span>
                  <span className="text-gray-500 shrink-0 ml-2">{it.price}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-gray-100 text-[12px]">
                <span className="text-gray-500">Барааны дүн</span>
                <span className="text-gray-700">{formatPrice(order.subtotalAmount)}</span>
              </div>
              {order.deliveryFee > 0 && (
                <div className="flex justify-between text-[12px]">
                  <span className="text-gray-500">Хүргэлт</span>
                  <span className="text-gray-700">{formatPrice(order.deliveryFee)}</span>
                </div>
              )}
              <div className="flex justify-between text-[13px]">
                <span className="font-bold text-gray-900">Нийт төлөх</span>
                <span className="font-bold text-primary">{formatPrice(order.totalAmount)}</span>
              </div>
            </div>
            <div className="text-[11px] text-gray-500 space-y-0.5">
              <p>📞 {order.customer.phone}</p>
              <p className="truncate" title={order.customer.address}>
                📍 {order.customer.address}
              </p>
              {order.notes && <p className="text-primary mt-1">💬 {order.notes}</p>}
            </div>
            <StatusSelect category="meat" status={order.status} onChange={(s) => changeStatus(order.id, s)} />
          </div>
        ))}
      </div>
      {navigation}
    </div>
  );
}

/**
 * Travel agency bookings — package title + headcount + preferred
 * date are what the owner needs to act on. The full package detail
 * is one click away on the customer side; here we keep the row
 * compact.
 */
function TravelBookingsList({ shopId }: { shopId: string }) {
  const { visible, filter, setFilter, changeStatus, navigation, message } = useShopOrders<TravelBooking>(shopId);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white py-2">
      <div className="bg-white p-5 border-y border-gray-100">
        <h3 className="font-bold text-gray-900 text-[16px] mb-3">Аяллын захиалгууд</h3>
        <StatusFilter category="travel" filter={filter} setFilter={setFilter} />
      </div>

      <div className="px-4 py-4 space-y-3">
        {message}
        {!message && visible.length === 0 && (
          <p className="text-center text-gray-400 text-sm py-12">Захиалга байхгүй байна</p>
        )}
        {visible.map((order) => {
          const total = order.travelers.adults + order.travelers.children;
          return (
            <div key={order.id} className="bg-white rounded-2xl shadow-sm p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {order.id.slice(0, 14)}
                </span>
                <span className="text-[11px] text-gray-500">{fmtDateTime(order.createdAt)}</span>
              </div>
              <p className="font-bold text-sm text-gray-900 mb-0.5">{order.packageSnapshot.title}</p>
              {order.packageSnapshot.price && (
                <p className="text-[12px] text-primary font-bold mb-2">{order.packageSnapshot.price}</p>
              )}
              <div className="space-y-1 text-[12px] text-gray-700 mb-2">
                <p>
                  <span className="text-gray-400">Хүн:</span>{" "}
                  <span className="font-semibold">
                    {total} ({order.travelers.adults} том, {order.travelers.children} хүүхэд)
                  </span>
                </p>
                <p>
                  <span className="text-gray-400">Хүссэн огноо:</span>{" "}
                  <span className="font-semibold">{order.preferredDate}</span>
                </p>
              </div>
              <div className="text-[11px] text-gray-500 space-y-0.5">
                <p>👤 {order.customer.name}</p>
                <p>📞 {order.customer.phone}</p>
                {order.customer.email && <p>✉️ {order.customer.email}</p>}
                {order.notes && <p className="text-primary mt-1">💬 {order.notes}</p>}
              </div>
              <StatusSelect category="travel" status={order.status} onChange={(s) => changeStatus(order.id, s)} />
            </div>
          );
        })}
      </div>
      {navigation}
    </div>
  );
}

function HospitalAppointmentsList({ shopId }: { shopId: string }) {
  const { visible, filter, setFilter, changeStatus, navigation, message } = useShopOrders<HospitalAppointment>(shopId);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white py-2">
      <div className="bg-white p-5 border-y border-gray-100">
        <h3 className="font-bold text-gray-900 text-[16px] mb-3">Цаг захиалгууд</h3>
        <StatusFilter category="hospital" filter={filter} setFilter={setFilter} />
      </div>
      <div className="px-4 py-4 space-y-3">
        {message}
        {!message && visible.length === 0 && (
          <p className="text-center text-gray-400 text-sm py-12">Захиалга байхгүй байна</p>
        )}
        {visible.map((a) => (
          <div key={a.id} className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                {a.id.slice(0, 14)}
              </span>
              <span className="text-[11px] text-gray-500">{fmtDateTime(a.createdAt)}</span>
            </div>
            <p className="font-bold text-sm text-gray-900">{a.doctorSnapshot.name}</p>
            <p className="text-[11px] text-gray-500 mb-2">{a.doctorSnapshot.department}</p>
            <p className="text-[12px] text-gray-700 font-semibold mb-1">
              📅 {a.preferredDate} · ⏰ {a.preferredTime}
            </p>
            <div className="text-[11px] text-gray-500 mt-2 pt-2 border-t border-gray-100 space-y-0.5">
              <p>
                <span className="font-bold text-gray-700">Үйлчлүүлэгч:</span> {a.patient.name}
                {a.patient.age && ` · ${a.patient.age} нас`}
              </p>
              <p>📞 {a.patient.phone}</p>
              {a.symptom && <p className="text-blue-600">💬 {a.symptom}</p>}
            </div>
            <StatusSelect category="hospital" status={a.status} onChange={(s) => changeStatus(a.id, s)} />
          </div>
        ))}
      </div>
      {navigation}
    </div>
  );
}

function BeautyAppointmentsList({ shopId }: { shopId: string }) {
  const { visible, filter, setFilter, changeStatus, navigation, message } = useShopOrders<BeautyAppointment>(shopId);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white py-2">
      <div className="bg-white p-5 border-y border-gray-100">
        <h3 className="font-bold text-gray-900 text-[16px] mb-3">Гоо сайхны захиалгууд</h3>
        <StatusFilter category="beauty" filter={filter} setFilter={setFilter} />
      </div>
      <div className="px-4 py-4 space-y-3">
        {message}
        {!message && visible.length === 0 && (
          <p className="text-center text-gray-400 text-sm py-12">Захиалга байхгүй байна</p>
        )}
        {visible.map((a) => (
          <div key={a.id} className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                {a.id.slice(0, 14)}
              </span>
              <span className="text-[11px] text-gray-500">{fmtDateTime(a.createdAt)}</span>
            </div>
            <p className="font-bold text-sm text-gray-900">{a.serviceSnapshot.name}</p>
            <p className="text-[11px] text-gray-500 mb-1">
              {a.serviceSnapshot.durationMin} мин · {a.serviceSnapshot.price}
            </p>
            {a.stylistName && (
              <p className="text-[11px] text-gray-500 mb-1">Стилист: {a.stylistName}</p>
            )}
            <p className="text-[12px] text-gray-700 font-semibold mt-1">
              📅 {a.preferredDate} · ⏰ {a.preferredTime}
            </p>
            <div className="text-[11px] text-gray-500 mt-2 pt-2 border-t border-gray-100 space-y-0.5">
              <p>
                <span className="font-bold text-gray-700">Үйлчлүүлэгч:</span> {a.customer.name}
              </p>
              <p>📞 {a.customer.phone}</p>
              {a.notes && <p className="text-pink-600">💬 {a.notes}</p>}
            </div>
            <StatusSelect category="beauty" status={a.status} onChange={(s) => changeStatus(a.id, s)} />
          </div>
        ))}
      </div>
      {navigation}
    </div>
  );
}
