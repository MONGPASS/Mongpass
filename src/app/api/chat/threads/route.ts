/**
 * /api/chat/threads
 *   GET  ?role=user|shop|inbox — list the caller's threads
 *                         user (default): threads where they are the customer
 *                         shop:           threads to any shop they own
 *                         inbox:          both roles, newest first
 *   POST { shopId }
 *     Idempotent get-or-create. Returns the thread for (current user,
 *     given shop). User must be authenticated; shop must exist.
 *     Snapshots names from current state if not supplied.
 */

export const runtime = "edge";

import { getServerContext, notFound, unauthorized } from "@/lib/auth/server";

interface ThreadRow {
  id: string;
  user_id: string;
  user_name: string;
  shop_name: string;
  cover: string | null;
  shop_id: string;
  last_message_at: string;
  last_message_preview: string | null;
  user_last_read_at: string | null;
  shop_last_read_at: string | null;
}

const threadSelect = `SELECT t.*, u.name AS user_name, s.name AS shop_name,
  (SELECT r2_key FROM shop_images WHERE shop_id = s.id ORDER BY sort_order LIMIT 1) AS cover
  FROM chat_threads t JOIN users u ON u.id = t.user_id JOIN shops s ON s.id = t.shop_id`;

function toThread(row: ThreadRow, userId: string) {
  const readAt = row.user_id === userId ? row.user_last_read_at : row.shop_last_read_at;
  return {
    id: row.id,
    userId: row.user_id,
    shopId: row.shop_id,
    userName: row.user_name,
    shopName: row.shop_name,
    cover: row.cover,
    lastMessageAt: row.last_message_at,
    lastMessagePreview: row.last_message_preview ?? "",
    unread: Boolean(row.last_message_preview && (!readAt || row.last_message_at > readAt)),
  };
}

export async function GET(request: Request): Promise<Response> {
  const { db, user } = await getServerContext();
  if (!user) return unauthorized();

  const query = new URL(request.url).searchParams;
  const role = query.get("role");
  let scope = "t.user_id = ?1";
  if (role === "inbox") scope = "(t.user_id = ?1 OR s.owner_id = ?1)";
  if (role === "shop") scope = "s.owner_id = ?1";
  const shopId = role === "shop" && query.get("shopId");
  const args = shopId ? [user.id, shopId] : [user.id];
  if (shopId) scope += " AND t.shop_id = ?2";
  const rows = await db.prepare(
    `${threadSelect} WHERE ${scope} ORDER BY t.last_message_at DESC, t.id DESC LIMIT 200`,
  ).bind(...args).all<ThreadRow>();
  return Response.json({ threads: rows.results.map(row => toThread(row, user.id)) });
}

export async function POST(request: Request): Promise<Response> {
  const { db, user } = await getServerContext();
  if (!user) return unauthorized();

  const body = (await request.json()) as { shopId?: string };
  if (!body.shopId) {
    return Response.json({ error: "shopId required" }, { status: 400 });
  }

  const shop = await db
    .prepare("SELECT id, name FROM shops WHERE id = ?")
    .bind(body.shopId)
    .first<{ id: string; name: string }>();
  if (!shop) return notFound("Shop not found");

  const id = `${user.id}:${shop.id}`;
  await db.prepare(
    `INSERT INTO chat_threads (id, user_id, shop_id, last_message_preview)
     VALUES (?, ?, ?, NULL) ON CONFLICT(id) DO NOTHING`,
  ).bind(id, user.id, shop.id).run();

  const row = await db
    .prepare(`${threadSelect} WHERE t.id = ?`)
    .bind(id)
    .first<ThreadRow>();
  if (!row) return Response.json({ error: "Insert failed" }, { status: 500 });

  return Response.json({ thread: toThread(row, user.id) }, { status: 201 });
}
