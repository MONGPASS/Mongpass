'use client';

import Link from "next/link";
import { ArrowLeft, ChevronRight, Store, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export interface ManagementLink {
  href: string;
  label: string;
  heading?: string;
  icon: LucideIcon;
  badge?: number;
}

export function ManagementShell({ title, identity, items, activeHref, action, children }: {
  title: string;
  identity: string;
  items: ManagementLink[];
  activeHref: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const section = items.find(item => item.href === activeHref);
  const mobileNav = useRef<HTMLElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pane.current?.scrollTo(0, 0);
    mobileNav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeHref]);
  const nav = items.map(({ href, label, icon: Icon, badge }) => (
    <Link key={href} href={href} aria-current={href === activeHref ? "page" : undefined} className="management-nav-link">
      <Icon size={18} className="shrink-0" aria-hidden />{label}
      {Boolean(badge) && <span className="ml-auto rounded-full bg-orange-100 px-2 text-xs text-orange-800">{badge}</span>}
    </Link>
  ));
  return (
    <div className="management-shell fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#f7f7f5] text-[#262521]">
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" aria-label="MongPass нүүр" className="flex items-center gap-2 font-extrabold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[#c64b1b] text-lg text-white">M</span>
            <span className="hidden text-xl sm:inline">MongPass</span>
          </Link>
          <span className="hidden h-5 w-px bg-stone-200 sm:block" />
          <span className="truncate text-sm font-bold">{title}</span>
        </div>
        <Link href="/profile" className="flex shrink-0 items-center gap-2 text-xs font-semibold text-stone-600 hover:text-stone-950">
          <ArrowLeft size={15} /> Профайл руу
        </Link>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="hidden w-60 shrink-0 flex-col border-r border-stone-200 bg-white p-4 lg:flex">
          <div className="mb-5 flex items-center gap-3 border-b border-stone-100 px-2 pb-5 pt-2">
            <Store className="shrink-0 text-[#a34420]" size={21} />
            <span className="break-words text-sm font-bold">{identity}</span>
          </div>
          <nav aria-label={title} className="space-y-1 overflow-auto">{nav}</nav>
        </aside>
        <nav ref={mobileNav} aria-label={title} className="flex shrink-0 gap-1 overflow-x-auto border-b border-stone-200 bg-white p-2 lg:hidden">{nav}</nav>
        <div ref={pane} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-7 lg:px-10 lg:py-9">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-2xl font-extrabold tracking-tight lg:text-3xl">{section?.heading ?? section?.label ?? title}</h1>
              </div>
              {action}
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkCard({ href, label, icon: Icon, value, accent }: ManagementLink & { value?: number; accent?: boolean }) {
  return (
    <Link href={href} className={`group flex min-w-0 flex-col items-start rounded-2xl border p-4 transition-colors sm:p-5 ${accent ? "border-orange-200 bg-[#fff1e6] hover:bg-orange-100" : "border-stone-200 bg-white hover:border-orange-300"}`}>
      <div className="mb-4 flex w-full items-center justify-between">
        <Icon size={20} className={accent ? "text-[#ae4319]" : "text-stone-600"} />
        <ChevronRight size={15} className="text-stone-400 group-hover:text-stone-800" />
      </div>
      {value !== undefined && <strong className="mb-1 text-3xl font-extrabold tabular-nums tracking-tight">{value.toLocaleString("mn-MN")}</strong>}
      <span className="text-sm font-semibold">{label}</span>
    </Link>
  );
}
