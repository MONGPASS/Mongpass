import { forbidden, getServerContext, unauthorized } from "@/lib/auth/server";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET() {
  const { db, user } = await getServerContext();
  if (!user) return unauthorized();
  if (user.role !== "admin") return forbidden();

  const [counts, recent] = await db.batch<Record<string, string | number>>([
    db.prepare(`
    SELECT COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending,
           COUNT(CASE WHEN status = 'approved' THEN 1 END) AS approved,
           COUNT(CASE WHEN status = 'rejected' THEN 1 END) AS rejected,
           COUNT(CASE WHEN status = 'approved' AND featured = 1 THEN 1 END) AS featured,
           (SELECT COUNT(*) FROM reports WHERE status = 'open') AS reports,
           (SELECT COUNT(*) FROM banners) AS banners
      FROM shops
    `),
    db.prepare(`SELECT id, name, category, status, created_at AS createdAt
                FROM shops ORDER BY created_at DESC, id DESC LIMIT 5`),
  ]);
  return Response.json({ ...counts.results[0], recent: recent.results }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
