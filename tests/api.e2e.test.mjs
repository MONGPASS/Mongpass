/**
 * End-to-end API tests.
 *
 * Boots the real `next dev` server against the local D1 database
 * (both wrangler's CLI and setupDevPlatform persist to
 * .wrangler/state/v3, so migrations + seeds land where the server
 * reads), seeds two throwaway accounts, and exercises the contracts
 * that keep money and permissions honest:
 *
 *   - order creation error codes (unauthenticated / invalid /
 *     not-approved / closed / success)
 *   - shop category allowlist
 *   - reviews: shopId required, keyset page shape
 *   - reports: dedupe, admin-only queue
 *   - bans: permission guards, immediate session invalidation
 *   - badges: signed-out zeros
 *
 * Run via `npm run test:api`. Startup costs ~30-60s (Next compiles
 * routes lazily), so it's a separate script from the fast unit tests.
 */

import assert from "node:assert/strict";
import { spawn, execFile, execSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test, before, after } from "node:test";
import { promisify } from "node:util";

const PORT = 4611 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = fileURLToPath(new URL("..", import.meta.url));

// Throwaway identities — ids are namespaced so teardown can sweep them
// without touching a developer's own local data.
const RUN = randomUUID().slice(0, 8);
const ADMIN = {
  id: `usr-e2e-admin-${RUN}`,
  email: `e2e-admin-${RUN}@example.com`,
  token: `e2eadmintoken${RUN}aaaaaaaaaaaaaaaa`,
};
const MEMBER = {
  id: `usr-e2e-member-${RUN}`,
  email: `e2e-member-${RUN}@example.com`,
  token: `e2emembertoken${RUN}aaaaaaaaaaaaaaa`,
};

const sha256hex = (s) => createHash("sha256").update(s).digest("hex");
const cookie = (t) => ({ Cookie: `mongpass_session=${t}` });

let server = null;
let tmp = null;

/** Run a wrangler subcommand, surfacing its stderr on failure — the
 *  child runs asynchronously so pooled HTTP connections can close during seeding. */
const runFile = promisify(execFile);

async function wranglerCli(args) {
  try {
    await runFile(
      process.platform === "win32" ? "npx.cmd" : "npx",
      ["wrangler", ...args],
      { cwd: ROOT, shell: process.platform === "win32" },
    );
  } catch (err) {
    const detail = [err.stdout, err.stderr]
      .map((b) => (b ? b.toString() : ""))
      .join("\n");
    throw new Error(`wrangler ${args.join(" ")} failed:\n${detail}`);
  }
}

async function d1(sql) {
  const file = join(tmp, `q-${Date.now()}-${Math.random().toString(36).slice(2)}.sql`);
  writeFileSync(file, sql);
  await wranglerCli(["d1", "execute", "mongpass", "--local", "--file", file]);
}

async function waitForServer(timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/auth/me`);
      if (res.status === 200) return;
      lastErr = new Error(`status ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`dev server never became ready: ${lastErr}`);
}

async function api(path, { method = "GET", token = null, body = null } = {}) {
  const headers = { ...(token ? cookie(token) : {}) };
  if (body !== null) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON response */
  }
  return { status: res.status, json };
}

before(async () => {
  tmp = mkdtempSync(join(tmpdir(), "mongpass-e2e-"));

  // CI has no .dev.vars — the example file is enough for the routes
  // under test (they only need the D1/R2 bindings, not OAuth).
  if (!existsSync(join(ROOT, ".dev.vars"))) {
    copyFileSync(join(ROOT, ".dev.vars.example"), join(ROOT, ".dev.vars"));
  }

  // Schema up to date, then seed the two accounts + sessions.
  await wranglerCli(["d1", "migrations", "apply", "mongpass", "--local"]);
  const far = Date.now() + 24 * 3600 * 1000;
  await d1(
    [
      `INSERT OR REPLACE INTO users (id, email, name, role) VALUES ('${ADMIN.id}', '${ADMIN.email}', 'E2E Admin', 'admin');`,
      `INSERT OR REPLACE INTO users (id, email, name, role) VALUES ('${MEMBER.id}', '${MEMBER.email}', 'E2E Member', 'user');`,
      `INSERT OR REPLACE INTO sessions (id, user_id, expires_at) VALUES ('${sha256hex(ADMIN.token)}', '${ADMIN.id}', ${far});`,
      `INSERT OR REPLACE INTO sessions (id, user_id, expires_at) VALUES ('${sha256hex(MEMBER.token)}', '${MEMBER.id}', ${far});`,
    ].join("\n"),
  );

  server = spawn(
    process.execPath,
    [join(ROOT, "node_modules", "next", "dist", "bin", "next"), "dev"],
    {
      cwd: ROOT,
      env: { ...process.env, PORT: String(PORT), NODE_ENV: "development" },
      stdio: "ignore",
    },
  );
  await waitForServer();
});

after(async () => {
  try {
    await d1(
      [
        `DELETE FROM shops WHERE owner_id IN ('${ADMIN.id}', '${MEMBER.id}');`,
        `DELETE FROM reports WHERE reporter_id IN ('${ADMIN.id}', '${MEMBER.id}');`,
        `DELETE FROM community_posts WHERE author_id IN ('${ADMIN.id}', '${MEMBER.id}');`,
        `DELETE FROM upload_log WHERE user_id IN ('${ADMIN.id}', '${MEMBER.id}');`,
        `DELETE FROM users WHERE id IN ('${ADMIN.id}', '${MEMBER.id}');`,
      ].join("\n"),
    );
  } catch {
    /* teardown is best-effort */
  }
  if (server) {
    if (process.platform === "win32") {
      try {
        execSync(`taskkill /pid ${server.pid} /T /F`, { stdio: "ignore" });
      } catch {
        /* already gone */
      }
    } else {
      server.kill("SIGTERM");
    }
  }
});

// ===================== Orders =====================

test("orders: unauthenticated POST is rejected with a typed code", async () => {
  const r = await api("/api/orders", {
    method: "POST",
    body: { shopId: "x", shopCategory: "meat" },
  });
  assert.equal(r.status, 401);
  assert.equal(r.json.code, "unauthenticated");
});

test("orders: missing fields is a 400 with code invalid", async () => {
  const r = await api("/api/orders", {
    method: "POST",
    token: MEMBER.token,
    body: {},
  });
  assert.equal(r.status, 400);
  assert.equal(r.json.code, "invalid");
});

test("orders: unknown shop is a 404 with code shop_not_found", async () => {
  const r = await api("/api/orders", {
    method: "POST",
    token: MEMBER.token,
    body: { shopId: "shop-does-not-exist", shopCategory: "meat" },
  });
  assert.equal(r.status, 404);
  assert.equal(r.json.code, "shop_not_found");
});

test("orders: lifecycle — pending shop 409, closed shop 409, open shop 201", async () => {
  // Admin registers a shop (starts pending).
  const created = await api("/api/shops", {
    method: "POST",
    token: ADMIN.token,
    body: { category: "meat", name: `E2E Shop ${RUN}` },
  });
  assert.equal(created.status, 201);
  const shopId = created.json.shop.id;
  const orderBody = {
    shopId,
    shopCategory: "meat",
    items: [{ productId: "p", category: "c", name: "n", price: "1000", unit: "kg", qty: 1 }],
    subtotalAmount: 1000,
    deliveryFee: 0,
    totalAmount: 1000,
    bankAccountSnapshot: "KB",
    customer: { name: "T", phone: "010", address: "Seoul" },
  };

  const vsPending = await api("/api/orders", { method: "POST", token: MEMBER.token, body: orderBody });
  assert.equal(vsPending.status, 409);
  assert.equal(vsPending.json.code, "shop_not_approved");

  const approve = await api(`/api/shops/${shopId}/approve`, { method: "POST", token: ADMIN.token, body: {} });
  assert.equal(approve.status, 200);

  const close = await api(`/api/shops/${shopId}/toggle-open`, { method: "POST", token: ADMIN.token, body: {} });
  assert.equal(close.json.shop.isOpen, false);
  const vsClosed = await api("/api/orders", { method: "POST", token: MEMBER.token, body: orderBody });
  assert.equal(vsClosed.status, 409);
  assert.equal(vsClosed.json.code, "shop_closed");

  await api(`/api/shops/${shopId}/toggle-open`, { method: "POST", token: ADMIN.token, body: {} });
  const ok = await api("/api/orders", { method: "POST", token: MEMBER.token, body: orderBody });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.order.status, "pending");

  // Owner sees it in the badge count; a stranger's shopId query is forbidden.
  const badge = await api("/api/me/badges", { token: ADMIN.token });
  assert.ok(badge.json.bizPendingOrders >= 1);
  const strangerList = await api(`/api/orders?shopId=${shopId}`, { token: MEMBER.token });
  assert.equal(strangerList.status, 403);
});

test("orders: keyset pagination returns disjoint pages", async () => {
  const p1 = await api("/api/orders?mine=true&limit=1", { token: MEMBER.token });
  assert.equal(p1.status, 200);
  if (p1.json.nextCursor) {
    const p2 = await api(
      `/api/orders?mine=true&limit=1&cursor=${encodeURIComponent(p1.json.nextCursor)}`,
      { token: MEMBER.token },
    );
    const ids1 = new Set(p1.json.orders.map((o) => o.id));
    for (const o of p2.json.orders) assert.ok(!ids1.has(o.id));
  }
});

test("orders: a pending customer cancellation reaches the merchant, but a confirmed order stays confirmed", async () => {
  const shopId = `cancel-${RUN}`;
  await d1(`INSERT INTO shops(id, owner_id, category, name, status)
    VALUES ('${shopId}', '${ADMIN.id}', 'restaurant', 'E2E restaurant', 'approved');`);
  const checkout = () => api("/api/orders", {
    method: "POST", token: MEMBER.token, body: {
      shopId, shopCategory: "restaurant", items: [{itemId: "menu", category: "food", name: "Lunch", qty: 2, price: "1000"}],
      subtotalAmount: 2000, customer: {name: "Customer", phone: "010", address: "Test address"},
    },
  });
  const change = (id, status, token) => api(`/api/orders/${id}/status`, {method: "POST", token, body: {status}});
  const first = await checkout();
  assert.equal(first.status, 201);
  assert.equal((await change(first.json.order.id, "cancelled", MEMBER.token)).status, 200);
  const received = await api(`/api/orders?shopId=${shopId}&status=cancelled`, {token: ADMIN.token});
  assert.deepEqual(received.json.orders.map(o => o.id), [first.json.order.id]);
  const second = await checkout();
  assert.equal((await change(second.json.order.id, "received", ADMIN.token)).status, 200);
  assert.equal((await change(second.json.order.id, "cancelled", MEMBER.token)).status, 403);
  assert.equal((await api(`/api/orders/${second.json.order.id}`, {token: MEMBER.token})).json.order.status, "received");
});

test("orders: a sold-out package or incompatible category cannot create an order", async () => {
  const shopId = `tour-${RUN}`, packageId = `package-${RUN}`;
  await d1(`INSERT INTO shops(id,owner_id,category,name,status) VALUES ('${shopId}','${ADMIN.id}','travel','Test tour','approved');
    INSERT INTO travel_packages(id,shop_id,title,status) VALUES ('${packageId}','${shopId}','Sold out','sold_out');`);
  const book = (shopCategory) => api("/api/orders", {method: "POST", token: MEMBER.token, body: {shopId, shopCategory, packageId}});
  assert.equal((await book("travel")).json.code, "package_unavailable");
  assert.equal((await book("meat")).json.code, "invalid");
  assert.equal((await api(`/api/orders?shopId=${shopId}`, {token: ADMIN.token})).json.orders.length, 0);
});

test("chat: concurrent opens, both inboxes, unread counts, replies and incremental history", async () => {
  const shopId = `chat-${RUN}`;
  await d1(`INSERT INTO shops(id,owner_id,category,name,status) VALUES ('${shopId}','${ADMIN.id}','car','E2E dealer','approved');`);
  const open = () => api("/api/chat/threads", {method: "POST", token: MEMBER.token, body: {shopId}});
  const [a, b] = await Promise.all([open(), open()]);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  const threadId = a.json.thread.id;
  assert.equal(b.json.thread.id, threadId);
  const path = `/api/chat/threads/${encodeURIComponent(threadId)}/messages`;
  const send = (text, token) => api(path, {method: "POST", token, body: {text}});
  const read = (token, suffix = "") => api(path + suffix, {token});
  const inbox = (token, role = "inbox") => api("/api/chat/threads?role=" + role, {token});
  const unread = async token => (await api("/api/me/badges", {token})).json.chatUnread;
  assert.equal(await unread(ADMIN.token), 0);
  const first = await send("Customer question", MEMBER.token);
  assert.equal(first.json.message.from, "user");
  assert.equal(await unread(ADMIN.token), 1);
  assert.ok((await inbox(ADMIN.token)).json.threads.some(t => t.id === threadId && t.unread));
  assert.ok(!(await inbox(ADMIN.token, "shop&shopId=another")).json.threads.some(t => t.id === threadId));
  assert.equal((await read(ADMIN.token)).json.messages[0].text, "Customer question");
  assert.equal(await unread(ADMIN.token), 0);
  assert.equal((await send("Shop reply", ADMIN.token)).json.message.from, "shop");
  assert.equal(await unread(MEMBER.token), 1);
  assert.ok((await inbox(MEMBER.token)).json.threads.some(t => t.id === threadId && t.lastMessagePreview === "Shop reply"));
  assert.equal((await read(MEMBER.token, "?after=" + first.json.message.id)).json.messages.length, 1);
  assert.equal(await unread(MEMBER.token), 0);
  await d1(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<1000)
    INSERT INTO chat_messages(id, thread_id, sender, text)
    SELECT 'history-${RUN}-' || i, '${threadId}', 'shop', 'History ' || i FROM n;`);
  const page = (await read(MEMBER.token)).json;
  assert.equal(page.messages.length, 1000);
  assert.equal(page.hasMore, true);
  const tail = (await read(MEMBER.token, "?after=" + page.messages.at(-1).id)).json;
  assert.deepEqual(tail.messages.map(m => m.text), ["History 999", "History 1000"]);
  assert.equal(tail.hasMore, false);
  const self = await api("/api/chat/threads", {method: "POST", token: ADMIN.token, body: {shopId}});
  const sent = await api(`/api/chat/threads/${encodeURIComponent(self.json.thread.id)}/messages`, {
    method: "POST", token: ADMIN.token, body: {text: "Self note"},
  });
  assert.equal(sent.status, 201);
  assert.equal(await unread(ADMIN.token), 0);
  assert.equal((await api("/api/chat/unread", {token: ADMIN.token})).json.count, 0);
});

// ===================== Shops =====================

test("shops: category allowlist rejects junk", async () => {
  const r = await api("/api/shops", {
    method: "POST",
    token: MEMBER.token,
    body: { category: "not-a-category", name: "Bad" },
  });
  assert.equal(r.status, 400);
});

test("admin overview counts shop status transitions and restricts access", async () => {
  const path = "/api/admin/overview";
  assert.equal((await api(path)).status, 401);
  assert.equal((await api(path, { token: MEMBER.token })).status, 403);
  const overview = () => api(path, { token: ADMIN.token }).then(res => res.json);
  const before = await overview();
  const shop = await api("/api/shops", {
    method: "POST", token: MEMBER.token, body: { name: `Overview ${RUN}`, category: "other" },
  });
  assert.equal(shop.status, 201);
  const id = shop.json.shop.id;
  try {
    assert.equal((await overview()).pending, before.pending + 1);
    await api(`/api/shops/${id}/approve`, { method: "POST", token: ADMIN.token });
    await api(`/api/shops/${id}/toggle-featured`, { method: "POST", token: ADMIN.token });
    const after = await overview();
    assert.equal(after.approved, before.approved + 1);
    assert.equal(after.featured, before.featured + 1);
    assert.equal(after.pending, before.pending);
    assert.ok(after.recent.some(shop => shop.id === id));
  } finally {
    await api(`/api/shops/${id}`, { method: "DELETE", token: ADMIN.token });
  }
});

// ===================== Reviews =====================

test("reviews: shopId is required", async () => {
  const r = await api("/api/reviews");
  assert.equal(r.status, 400);
});

test("reviews: page shape carries nextCursor", async () => {
  const r = await api("/api/reviews?shopId=nonexistent");
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.json.reviews));
  assert.ok("nextCursor" in r.json);
});

// ===================== Reports =====================

test("reports: member can file, cannot read the queue; dedupe is silent", async () => {
  const post = await api("/api/community/posts", {
    method: "POST",
    token: MEMBER.token,
    body: { category: "Бусад", title: `e2e ${RUN}`, content: "x" },
  });
  assert.equal(post.status, 201);
  const postId = post.json.post.id;

  const first = await api("/api/reports", {
    method: "POST",
    token: MEMBER.token,
    body: { targetType: "post", targetId: postId, reason: "spam" },
  });
  assert.equal(first.status, 201);
  const dup = await api("/api/reports", {
    method: "POST",
    token: MEMBER.token,
    body: { targetType: "post", targetId: postId, reason: "spam again" },
  });
  assert.equal(dup.status, 201);

  const memberQueue = await api("/api/reports", { token: MEMBER.token });
  assert.equal(memberQueue.status, 403);

  const adminQueue = await api("/api/reports", { token: ADMIN.token });
  assert.equal(adminQueue.status, 200);
  const mine = adminQueue.json.reports.filter((x) => x.targetId === postId);
  assert.equal(mine.length, 1); // dedupe held
  assert.equal(mine[0].targetPreview, `e2e ${RUN}`); // enrichment works
});

test("reported comments retain their parent until removed, then can still be resolved", async () => {
  const post = await api("/api/community/posts", {
    method: "POST", token: MEMBER.token, body: { category: "Бусад", title: `comment ${RUN}`, content: "Post" },
  });
  const postId = post.json.post.id;
  const comment = await api(`/api/community/posts/${postId}/comments`, {
    method: "POST", token: MEMBER.token, body: { content: "Reported comment" },
  });
  const id = comment.json.comment.id;
  await api("/api/reports", {
    method: "POST", token: MEMBER.token, body: { targetType: "comment", targetId: id, reason: "spam" },
  });
  const findReport = async () => (await api("/api/reports", { token: ADMIN.token })).json.reports.find(row => row.targetId === id);
  const report = await findReport();
  assert.equal(report.postId, postId);
  assert.equal(report.targetExists, true);
  await api(`/api/community/posts/${postId}/comments/${id}`, { method: "DELETE", token: ADMIN.token });
  assert.equal((await findReport()).targetExists, false);
  assert.equal((await api(`/api/reports/${report.id}`, { method: "PATCH", token: ADMIN.token, body: { status: "resolved" } })).status, 200);
});

// ===================== Uploads =====================

test("uploads: per-user rate limit kicks in at the hourly cap", async () => {
  // Seed the log to exactly the hourly cap (30) instead of uploading
  // 30 real files — same code path, none of the R2 churn.
  const rows = Array.from({ length: 30 }, (_, i) =>
    `INSERT INTO upload_log (id, user_id) VALUES ('upl-e2e-${RUN}-${i}', '${MEMBER.id}');`,
  ).join("\n");
  await d1(rows);

  const form = new FormData();
  form.append("file", new File([new Uint8Array(64)], "t.png", { type: "image/png" }));
  form.append("kind", "post");
  const res = await fetch(`${BASE}/api/upload`, {
    method: "POST",
    headers: cookie(MEMBER.token),
    body: form,
  });
  assert.equal(res.status, 429);
});

// ===================== Review replies =====================

test("review replies: only the shop owner (or admin) can answer", async () => {
  // Admin owns "E2E Shop" from the lifecycle test; find it.
  const shops = await api("/api/shops?owner=mine", { token: ADMIN.token });
  const shop = shops.json.shops.find((s) => s.name === `E2E Shop ${RUN}`);
  assert.ok(shop, "lifecycle test shop should exist");

  // Member leaves a review on the (approved) shop.
  const review = await api("/api/reviews", {
    method: "POST",
    token: MEMBER.token,
    body: { shopId: shop.id, rating: 2, comment: "slow delivery" },
  });
  assert.equal(review.status, 201);
  const reviewId = review.json.review.id;

  // The reviewer themselves cannot post the shop's reply.
  const memberReply = await api(`/api/reviews/${reviewId}/reply`, {
    method: "POST",
    token: MEMBER.token,
    body: { reply: "self reply" },
  });
  assert.equal(memberReply.status, 403);

  // The owner can; the reply then rides along in the public list.
  const ownerReply = await api(`/api/reviews/${reviewId}/reply`, {
    method: "POST",
    token: ADMIN.token,
    body: { reply: "Уучлаарай, дараагийн удаад хурдан хүргэнэ" },
  });
  assert.equal(ownerReply.status, 200);

  const list = await api(`/api/reviews?shopId=${shop.id}`);
  const withReply = list.json.reviews.find((r) => r.id === reviewId);
  assert.ok(withReply.reply.includes("Уучлаарай"));
  assert.ok(withReply.replyAt);

  // Clearing works and the field disappears.
  const cleared = await api(`/api/reviews/${reviewId}/reply`, {
    method: "DELETE",
    token: ADMIN.token,
  });
  assert.equal(cleared.status, 200);
  const after = await api(`/api/reviews?shopId=${shop.id}`);
  assert.equal(after.json.reviews.find((r) => r.id === reviewId).reply, undefined);
});

// ===================== Bans =====================

test("bans: guards hold and a banned session dies immediately", async () => {
  const memberBans = await api(`/api/users/${ADMIN.id}/ban`, {
    method: "POST",
    token: MEMBER.token,
    body: { banned: true },
  });
  assert.equal(memberBans.status, 403);

  const adminBansAdmin = await api(`/api/users/${ADMIN.id}/ban`, {
    method: "POST",
    token: ADMIN.token,
    body: { banned: true },
  });
  assert.equal(adminBansAdmin.status, 409);

  const ban = await api(`/api/users/${MEMBER.id}/ban`, {
    method: "POST",
    token: ADMIN.token,
    body: { banned: true, reason: "e2e" },
  });
  assert.equal(ban.status, 200);

  const dead = await api("/api/auth/me", { token: MEMBER.token });
  assert.equal(dead.json.user, null);

  const unban = await api(`/api/users/${MEMBER.id}/ban`, {
    method: "POST",
    token: ADMIN.token,
    body: { banned: false },
  });
  assert.equal(unban.status, 200);
});

// ===================== Badges =====================

test("badges: signed-out callers get zeros, not an error", async () => {
  const r = await api("/api/me/badges");
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { chatUnread: 0, bizPendingOrders: 0 });
});
