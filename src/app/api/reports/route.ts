/**
 * /api/reports
 *   POST { targetType, targetId, reason } — flag content for the
 *        moderation queue (auth required; one report per target per
 *        user — repeats return 200 without a new row).
 *   GET  ?status=open|resolved — admin only. Each row is enriched
 *        with a human-readable preview of the reported target so the
 *        moderator can triage without opening every link.
 */

export const runtime = "edge";

import { forbidden, getServerContext, unauthorized } from "@/lib/auth/server";

const TARGET_TYPES = new Set(["post", "comment", "review", "shop"]);
const MAX_REASON = 500;

interface ReportRow {
  id: string;
  preview: string | null;
  parent_post: string | null;
  shop_category: string | null;
  shop_id: string | null;
  reporter_id: string;
  reporter_name: string | null;
  target_type: "post" | "comment" | "review" | "shop";
  target_id: string;
  reason: string;
  status: "open" | "resolved";
  created_at: string;
}

export async function POST(request: Request): Promise<Response> {
  const { db, user } = await getServerContext();
  if (!user) return unauthorized();

  const body = (await request.json().catch(() => null)) as {
    targetType?: string;
    targetId?: string;
    reason?: string;
  } | null;
  const targetType = body?.targetType ?? "";
  const targetId = body?.targetId?.trim() ?? "";
  const reason = body?.reason?.trim() ?? "";
  if (!TARGET_TYPES.has(targetType) || !targetId || !reason) {
    return Response.json(
      { error: "targetType, targetId, reason are required" },
      { status: 400 },
    );
  }

  const id = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  // OR IGNORE + the unique (reporter, target) index: re-reporting the
  // same thing is a no-op success, not an error — the reporter doesn't
  // care that they already flagged it, and the queue stays clean.
  await db
    .prepare(
      `INSERT OR IGNORE INTO reports (id, reporter_id, target_type, target_id, reason)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(id, user.id, targetType, targetId, reason.slice(0, MAX_REASON))
    .run();

  return Response.json({ ok: true }, { status: 201 });
}

export async function GET(request: Request): Promise<Response> {
  const { db, user } = await getServerContext();
  if (!user) return unauthorized();
  if (user.role !== "admin") return forbidden();

  const url = new URL(request.url);
  const status = url.searchParams.get("status") === "resolved" ? "resolved" : "open";

  const result = await db
    .prepare(
      `SELECT r.id, r.reporter_id, u.name AS reporter_name, r.target_type,
              r.target_id, r.reason, r.status, r.created_at,
              COALESCE(p.title, c.content, v.comment, s.name) AS preview,
              c.post_id AS parent_post, s.category AS shop_category, s.id AS shop_id
         FROM reports r
         LEFT JOIN users u ON u.id = r.reporter_id
         LEFT JOIN community_posts p ON r.target_type = 'post' AND p.id = r.target_id
         LEFT JOIN community_comments c ON r.target_type = 'comment' AND c.id = r.target_id
         LEFT JOIN reviews v ON r.target_type = 'review' AND v.id = r.target_id
         LEFT JOIN shops s ON s.id = CASE r.target_type WHEN 'shop' THEN r.target_id WHEN 'review' THEN v.shop_id END
        WHERE r.status = ?
        ORDER BY r.created_at DESC
        LIMIT 100`,
    )
    .bind(status)
    .all<ReportRow>();
  const rows = result.results ?? [];

  return Response.json({
    reports: rows.map((r) => ({
      id: r.id,
      reporterId: r.reporter_id,
      reporterName: r.reporter_name ?? "—",
      targetType: r.target_type,
      targetId: r.target_id,
      // "(устгагдсан)" = target already deleted; keep the report so
      // the moderator can still see the pattern / ban the reporter's
      // target if needed, then resolve it.
      targetPreview:
        r.preview ?? "(устгагдсан)",
      targetExists: r.preview !== null,
      postId: r.parent_post,
      shopId: r.shop_id,
      category: r.shop_category,
      reason: r.reason,
      status: r.status,
      createdAt: r.created_at,
    })),
  });
}
