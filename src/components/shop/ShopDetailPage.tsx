'use client';

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ShopCategory, ShopData } from "./types";
import { TopNavBar, ShopHeader, TabMenu, BottomCTA } from "./SharedComponents";
import { ImageGallery } from "./ImageGallery";
import { HomeTab, InfoTab, ReviewTab, PhotoTab } from "./tabs/CommonTabs";

import { MeatServiceTab } from "./tabs/MeatServiceTab";
import { CargoServiceTab } from "./tabs/CargoServiceTab";
import { HospitalServiceTab } from "./tabs/HospitalServiceTab";
import { BeautyServiceTab } from "./tabs/BeautyServiceTab";
import { CarServiceTab } from "./tabs/CarServiceTab";
import { FoodServiceTab } from "./tabs/FoodServiceTab";
import { TravelServiceTab } from "./tabs/TravelServiceTab";

interface ShopDetailPageProps {
  category: ShopCategory;
  shopData: ShopData;
}

export default function ShopDetailPage({ category, shopData }: ShopDetailPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get("tab");
  const activeTab = tab === "info" || tab === "review" || tab === "photo" || (tab === "service" && category !== "other") ? tab : "home";
  function setActiveTab(next: string) {
    const search = new URLSearchParams(params);
    search.delete("reviewId");
    if (next === "home") search.delete("tab");
    else search.set("tab", next);
    router.replace(search.size ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  // `serviceTabName === null` hides the service tab entirely — used by
  // categories that have no catalog to show (currently "other"), which
  // would otherwise render a permanently-empty placeholder tab.
  let serviceTabName: string | null = "Үнэ";
  let ctaText = "Захиалах";
  let ServiceTabComponent: () => JSX.Element = () => <div className="p-5 text-gray-400 text-sm font-medium text-center bg-white min-h-[40vh] flex items-center justify-center">Бэлтгэгдэж байна...</div>;
  // Categories whose CTA opens their own catalog tab instead of a
  // dedicated order route (booking happens per package/listing, one
  // level deeper). BottomCTA hides the button entirely when neither a
  // route nor a click handler is supplied.
  let ctaOpensServiceTab = false;

  switch (category) {
    case "meat":
      serviceTabName = "Бараа"; ctaText = "Захиалах"; ServiceTabComponent = MeatServiceTab; break;
    case "cargo":
      serviceTabName = "Үйлчилгээ"; ctaText = "Үнийн санал авах"; ServiceTabComponent = CargoServiceTab; break;
    case "hospital":
      serviceTabName = "Цаг авах"; ctaText = "Цаг захиалах"; ServiceTabComponent = HospitalServiceTab; break;
    case "beauty":
      serviceTabName = "Үйлчилгээ"; ctaText = "Цаг захиалах"; ServiceTabComponent = BeautyServiceTab; break;
    case "car":
      serviceTabName = "Машин"; ctaText = "Зөвлөгөө авах"; ServiceTabComponent = CarServiceTab; break;
    case "food":
    case "restaurant":
      serviceTabName = "Цэс"; ctaText = "Захиалах"; ServiceTabComponent = FoodServiceTab; break;
    case "travel":
      // Travel bookings are per-package, so the CTA surfaces the
      // package list rather than a shop-wide order form.
      serviceTabName = "Аялал"; ctaText = "Аяллын багц үзэх";
      ServiceTabComponent = TravelServiceTab; ctaOpensServiceTab = true; break;
    case "other":
      serviceTabName = null; ctaText = "Дэлгэрэнгүй"; break;
  }

  return (
    <div className="w-full min-h-screen bg-white pb-[80px] relative">
      <TopNavBar shopId={String(shopData.id)} shareTitle={shopData.name} />
      <ShopHeader shop={shopData} />
      <ImageGallery images={shopData.images} />
      
      <div className="sticky top-[72px] z-40 bg-white border-b border-gray-100">
        <TabMenu 
          activeTab={activeTab} 
          setActiveTab={setActiveTab} 
          serviceTabName={serviceTabName} 
        />
      </div>

      <div className="bg-white min-h-[50vh]">
        {activeTab === "home" && <HomeTab shop={shopData} />}
        {activeTab === "info" && <InfoTab shop={shopData} />}
        {activeTab === "service" && serviceTabName !== null && <ServiceTabComponent />}
        {activeTab === "review" && <ReviewTab shop={shopData} reviewId={params.get("reviewId")} />}
        {activeTab === "photo" && <PhotoTab shop={shopData} />}
      </div>

      <BottomCTA
        text={ctaText}
        shop={shopData}
        category={category}
        onCtaClick={ctaOpensServiceTab ? () => setActiveTab("service") : undefined}
      />
    </div>
  );
}
