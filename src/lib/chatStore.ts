/**
 * Chat store — backed by /api/chat/threads/* (D1).
 *
 * Threads are uniquely identified by `${userId}:${shopId}`, which the
 * server reconstructs from the session for POST/messages endpoints —
 * clients can't fake the identity.
 */

export interface ChatThread {
  id: string;
  userId: string;
  shopId: string;
  shopName: string;
  cover?: string | null;
  userName: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  /**
   * True when the thread has activity from the *other* side that the
   * current viewer hasn't read yet. The server flips this back to false
   * the moment the caller GETs the thread's messages.
   */
  unread?: boolean;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  from: "user" | "shop";
  text: string;
  createdAt: string;
}

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T | null> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

/** Get or create the current customer's thread with this shop. */
export async function ensureThread(shopId: string): Promise<ChatThread | null> {
  const data = await postJson<{ thread: ChatThread }>("/api/chat/threads", { shopId });
  return data?.thread ?? null;
}

export async function findThread(threadId: string): Promise<ChatThread | null> {
  const data = await getJson<{ thread: ChatThread }>(
    `/api/chat/threads/${encodeURIComponent(threadId)}`,
  );
  return data?.thread ?? null;
}

export async function loadMessagesForThread(
  threadId: string,
  after?: string,
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const query = after ? `?after=${encodeURIComponent(after)}` : "";
  const data = await getJson<{ messages: ChatMessage[]; hasMore: boolean }>(
    `/api/chat/threads/${encodeURIComponent(threadId)}/messages${query}`,
  );
  if (!data) throw new Error("Messages unavailable");
  return data;
}

export async function sendMessage(input: {
  threadId: string;
  from: "user" | "shop";
  text: string;
}): Promise<ChatMessage | null> {
  // `from` is determined server-side from the caller's relationship to
  // the thread; the param is ignored but kept for source compat.
  void input.from;
  const data = await postJson<{ message: ChatMessage }>(
    `/api/chat/threads/${encodeURIComponent(input.threadId)}/messages`,
    { text: input.text },
  );
  return data?.message ?? null;
}

export async function loadInbox(): Promise<ChatThread[]> {
  const data = await getJson<{ threads: ChatThread[] }>("/api/chat/threads?role=inbox");
  if (!data) throw new Error("Inbox unavailable");
  return data.threads;
}

export async function loadThreadsForShop(shopId: string): Promise<ChatThread[]> {
  const data = await getJson<{ threads: ChatThread[] }>(
    `/api/chat/threads?role=shop&shopId=${encodeURIComponent(shopId)}`,
  );
  return data?.threads ?? [];
}
