/**
 * /api/chat/threads/[threadId]/messages
 *   GET  — list messages in chronological order (caller must be the
 *          customer or the shop owner of the thread)
 *   POST — { text } — send a message. The `from` side is derived
 *          from the caller's relationship to the thread, not from
 *          the body — clients can't spoof the sender.
 */

export const runtime = "edge";

import { getRequestContext } from "@cloudflare/next-on-pages";
import { forbidden, getServerContext, notFound, unauthorized } from "@/lib/auth/server";
import { sendPushToUser } from "@/lib/push/server";

interface MessageRow {
  id: string;
  thread_id: string;
  sender: "user" | "shop";
  text: string;
  created_at: string;
}

interface ThreadRow {
  id: string;
  user_id: string;
  shop_id: string;
}

async function authoriseThread(
  db: import("@cloudflare/workers-types").D1Database,
  userId: string,
  threadId: string,
): Promise<{ thread: ThreadRow; side: "user" | "shop" } | "forbidden" | "notfound"> {
  const thread = await db
    .prepare("SELECT id, user_id, shop_id FROM chat_threads WHERE id = ?")
    .bind(threadId)
    .first<ThreadRow>();
  if (!thread) return "notfound";

  if (thread.user_id === userId) {
    return { thread, side: "user" };
  }
  const shop = await db
    .prepare("SELECT owner_id FROM shops WHERE id = ?")
    .bind(thread.shop_id)
    .first<{ owner_id: string }>();
  if (shop?.owner_id === userId) {
    return { thread, side: "shop" };
  }
  return "forbidden";
}

export async function GET(
  request: Request,
  { params }: { params: { threadId: string } },
): Promise<Response> {
  const { db, user } = await getServerContext();
  if (!user) return unauthorized();
  const auth = await authoriseThread(db, user.id, params.threadId);
  if (auth === "forbidden") return forbidden();
  if (auth === "notfound") return notFound("Thread not found");

  // Reading the thread auto-marks it seen for the caller's side, so
  // the unread badge clears the moment the chat page mounts and polls.
  // The other side's read timestamp is left alone.
  //
  // Guarded so it only writes when something is actually unread: this
  // GET is hit by the chat page's poll loop, and an unconditional
  // UPDATE turned every poll of an idle conversation into a billed D1
  // write. With the guard, an idle thread polls as a pure read.
  const readColumn =
    auth.side === "user" ? "user_last_read_at" : "shop_last_read_at";
  const after = new URL(request.url).searchParams.get("after");
  const afterClause = after
    ? "AND rowid > (SELECT rowid FROM chat_messages WHERE thread_id = ? AND id = ?)"
    : "";

  const [, msgs] = await db.batch([
    db
      .prepare(
        `UPDATE chat_threads SET ${readColumn} = last_message_at
          WHERE id = ?
            AND (${readColumn} IS NULL OR ${readColumn} < last_message_at)`,
      )
      .bind(params.threadId),
    db
      .prepare(
        `SELECT id, thread_id, sender, text, created_at
           FROM chat_messages WHERE thread_id = ? ${afterClause}
           ORDER BY rowid ASC
           LIMIT 1001`,
      )
      .bind(...(after ? [params.threadId, params.threadId, after] : [params.threadId])),
  ]);

  const rows = (msgs.results ?? []) as MessageRow[];
  return Response.json({
    hasMore: rows.length > 1000,
    messages: rows.slice(0, 1000).map((m) => ({
      id: m.id,
      threadId: m.thread_id,
      from: m.sender,
      text: m.text,
      createdAt: m.created_at,
    })),
  });
}

export async function POST(
  request: Request,
  { params }: { params: { threadId: string } },
): Promise<Response> {
  const { db, user } = await getServerContext();
  if (!user) return unauthorized();
  const auth = await authoriseThread(db, user.id, params.threadId);
  if (auth === "forbidden") return forbidden();
  if (auth === "notfound") return notFound("Thread not found");

  const body = (await request.json()) as { text?: string };
  const text = body.text?.trim();
  if (!text) {
    return Response.json({ error: "text required" }, { status: 400 });
  }
  if (text.length > 2000) {
    return Response.json({ error: "text too long" }, { status: 413 });
  }

  const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  // Two writes: insert message + update thread snapshot. The sender's
  // own last-read column is bumped to `now` here so they don't see
  // their own message as "unread" when the threads list is re-fetched.
  // The other side's column is intentionally untouched — they get the
  // red badge until they open the thread.
  const readColumn =
    auth.side === "user" ? "user_last_read_at" : "shop_last_read_at";
  await db.batch([
    db
      .prepare(
        `INSERT INTO chat_messages (id, thread_id, sender, text, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(id, params.threadId, auth.side, text, now),
    db
      .prepare(
        `UPDATE chat_threads
            SET last_message_at = ?, last_message_preview = ?, ${readColumn} = ?
          WHERE id = ?`,
      )
      .bind(now, text.slice(0, 80), now, params.threadId),
  ]);

  // Push to whoever is on the other side of the thread — the customer
  // when a shop replies, the shop owner when a customer writes. Sent
  // after the response via waitUntil; the fixed notification tag in
  // sw.js collapses rapid-fire messages into one entry.
  try {
    let recipientId: string | null = null;
    if (auth.side === "user") {
      const shop = await db
        .prepare("SELECT owner_id FROM shops WHERE id = ?")
        .bind(auth.thread.shop_id)
        .first<{ owner_id: string }>();
      recipientId = shop?.owner_id ?? null;
    } else {
      recipientId = auth.thread.user_id;
    }
    if (recipientId && recipientId !== user.id) {
      const { env, ctx } = getRequestContext();
      ctx.waitUntil(
        sendPushToUser(db, env as unknown as CloudflareEnv, recipientId),
      );
    }
  } catch {
    /* push is best-effort */
  }

  return Response.json({
    message: {
      id,
      threadId: params.threadId,
      from: auth.side,
      text,
      createdAt: now,
    },
  }, { status: 201 });
}
