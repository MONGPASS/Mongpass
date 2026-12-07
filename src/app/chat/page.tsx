'use client';

import { LogIn, MessageCircle } from "lucide-react";
import { parseTimestamp } from "@/lib/datetime";
import Link from "next/link";
import { useEffect, useState } from "react";
import BottomNav from "@/components/layout/BottomNav";
import { ChatThread, loadInbox } from "@/lib/chatStore";
import { User, getCurrentUser } from "@/lib/userStore";
import { usePolling } from "@/lib/usePolling";
import { r2Url } from "@/lib/images/upload";

function fmtRelative(iso: string): string {
  const diff = Date.now() - parseTimestamp(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "сая";
  if (mins < 60) return `${mins} мин`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} цаг`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}хн`;
  return parseTimestamp(iso).toLocaleDateString("mn-MN");
}

export default function ChatListPage() {
  const [user, setUser] = useState<User | null>(null);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    getCurrentUser().then(current => {
      if (!active) return;
      setUser(current);
      if (!current) setLoaded(true);
    });
    return () => { active = false; };
  }, []);

  async function refresh() {
    try {
      setThreads(await loadInbox());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoaded(true);
    }
  }
  usePolling(refresh, 10000, Boolean(user));

  return (
    <main className="w-full min-h-screen bg-gray-50 pb-[80px]">
      <header className="sticky top-0 z-40 bg-white border-b border-gray-100">
        <div className="px-5 py-4">
          <h1 className="text-[18px] font-bold text-gray-900">Чат</h1>
        </div>
      </header>

      {error && <p role="alert" className="p-4 text-sm text-red-700">Чат уншиж чадсангүй. <button className="underline" onClick={refresh}>Дахин оролдох</button></p>}
      {!loaded ? null : !user ? (
        <div className="px-5 py-16 text-center">
          <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm border border-gray-100 text-gray-400">
            <MessageCircle className="w-5 h-5" />
          </div>
          <p className="text-sm text-gray-500 mb-4">Чат харахын тулд нэвтрэх шаардлагатай</p>
          <Link
            href="/login?redirect=/chat"
            className="inline-flex items-center gap-1.5 bg-gray-900 text-white font-semibold px-5 py-2.5 rounded-xl text-sm"
          >
            <LogIn className="w-4 h-4" /> Нэвтрэх
          </Link>
        </div>
      ) : threads.length === 0 ? (
        <div className="px-5 py-16 text-center">
          <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm border border-gray-100 text-gray-400">
            <MessageCircle className="w-5 h-5" />
          </div>
          <p className="text-sm text-gray-500 mb-1">Чат хараахан байхгүй байна</p>
          <p className="text-[12px] text-gray-400">Дэлгүүрийн дэлгэрэнгүй хуудаснаас &ldquo;Чатлах&rdquo; дарж эхлүүлээрэй</p>
        </div>
      ) : (
        <div className="bg-white divide-y divide-gray-100">
          {threads.map((t) => {
            const asCustomer = t.userId === user.id;
            const name = asCustomer ? t.shopName : t.userName;
            const cover = asCustomer ? r2Url(t.cover) : undefined;
            const hasUnread = Boolean(t.unread && t.lastMessagePreview);
            return (
              <Link
                key={t.id}
                href={`/chat/${encodeURIComponent(t.id)}`}
                className="flex items-center gap-3 px-5 py-3.5 active:bg-gray-50 transition-colors"
              >
                <div className="w-12 h-12 rounded-full bg-gray-100 shrink-0 overflow-hidden">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt={name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400 font-bold">
                      {name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <p className={`text-[14px] truncate ${hasUnread ? "font-extrabold text-gray-900" : "font-bold text-gray-900"}`}>
                      {name}
                    </p>
                    <span className={`text-[11px] shrink-0 ${hasUnread ? "text-primary font-semibold" : "text-gray-400"}`}>
                      {fmtRelative(t.lastMessageAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className={`text-[12px] truncate flex-1 ${hasUnread ? "text-gray-900 font-semibold" : "text-gray-500"}`}>
                      {t.lastMessagePreview || <span className="italic text-gray-400">Шинэ чат</span>}
                    </p>
                    {hasUnread && (
                      <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" aria-label="Шинэ мессеж" />
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <BottomNav />
    </main>
  );
}
