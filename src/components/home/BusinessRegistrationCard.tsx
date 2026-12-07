"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight, Pause, Play, Store } from "lucide-react";
import { useState } from "react";

const headline = "БИЗНЕСЭЭ ЯГ ОДОО БҮРТГҮҮЛЭЭД ЮМАА ЗАРЖ ЭХЛЭЭРЭЙ.";

export default function BusinessRegistrationCard() {
  const [paused, setPaused] = useState(false);
  const playbackLabel = paused ? "Бичвэрийг үргэлжлүүлэх" : "Бичвэрийг түр зогсоох";

  return (
    <section aria-label="Бизнес эрхлэгчдэд" className="mx-5 mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center bg-gradient-to-r from-[#173778] to-[#225bb7] text-white">
        <Link
          href="/biz/register"
          aria-labelledby="merchant-register"
          aria-describedby="merchant-headline"
          className="group flex min-w-0 flex-1 items-center gap-2.5 py-4 pl-4 pr-1 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-900">
            <Store size={25} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="overflow-hidden text-[15px] font-bold leading-5 motion-safe:[mask-image:linear-gradient(to_right,black_92%,transparent)]">
              <span className="registration-ticker" style={{ animationPlayState: paused ? "paused" : "running" }}>
                <span id="merchant-headline" className="motion-safe:pr-8">{headline}</span>
                <span aria-hidden="true" className="hidden pr-8 motion-safe:inline">{headline}</span>
              </span>
            </h2>
            <span id="merchant-register" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold leading-4 text-blue-100 group-hover:underline">
              <span className="text-balance">Бүртгүүлэх бол энэ дээр дарна уу</span>
              <ArrowRight size={14} aria-hidden="true" className="shrink-0" />
            </span>
          </div>
        </Link>
        <button
          type="button"
          aria-label={playbackLabel}
          title={playbackLabel}
          onClick={() => setPaused(value => !value)}
          className="mr-1 hidden h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-white motion-safe:inline-flex"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          </span>
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 px-4 text-xs">
        <span className="text-slate-600">Бүртгэлтэй юу?</span>
        <Link href="/biz" className="inline-flex min-h-11 items-center gap-1 font-semibold text-blue-800 hover:underline focus-visible:outline-blue-700">
          Бизнес төвд нэвтрэх <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
