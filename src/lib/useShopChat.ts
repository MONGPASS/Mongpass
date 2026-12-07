'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ensureThread } from "./chatStore";
import { getCurrentUser } from "./userStore";

export function useShopChat(shopId: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function openChat() {
    if (!shopId || busy) return;
    setBusy(true);
    setError("");
    try {
      const user = await getCurrentUser();
      if (!user) {
        const back = window.location.pathname + window.location.search;
        router.push(`/login?redirect=${encodeURIComponent(back)}`);
        return;
      }
      const thread = await ensureThread(shopId);
      if (!thread) throw new Error("Thread unavailable");
      router.push(`/chat/${encodeURIComponent(thread.id)}`);
    } catch {
      setError("Чат нээгдсэнгүй. Дахин оролдоно уу.");
    } finally {
      setBusy(false);
    }
  }

  return { openChat, busy, error };
}
