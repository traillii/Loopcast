export interface Env {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
}

const DIFFICULTY_COST: Record<string, number> = {
  low: 1.0,
  mid: 1.6,
  high: 2.4,
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-User-Id",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

function computeScore(
  expectedViews: number,
  difficulty: string,
  sourceType: string,
  expiresAt: number | null,
  nowSec: number
): number {
  const cost = DIFFICULTY_COST[difficulty] ?? 1.5;
  let base = (expectedViews / 1000) * 18 / cost;
  if (sourceType === "loopback") base *= 1.15;
  if (sourceType === "hot" && expiresAt && nowSec > expiresAt) {
    base *= 0.55; // 72 小時熱榜衰減
  }
  return Math.max(1, Math.min(99, Math.round(base)));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const userId = request.headers.get("X-User-Id") || "user_derek";
    const nowSec = Math.floor(Date.now() / 1000);

    try {
      // 1. 初始化拉取
      if (request.method === "GET" && path === "/api/bootstrap") {
        const user = await env.DB.prepare(
          "SELECT id, email, display_name, plan_tier, monthly_quota, used_quota, topup_remaining, period_reset_at FROM users WHERE id = ?"
        ).bind(userId).first();

        const ideas = await env.DB.prepare(
          `SELECT * FROM content_objects
           WHERE user_id = ? AND stage >= 1
           ORDER BY score DESC, updated_at DESC`
        ).bind(userId).all();

        const schedules = await env.DB.prepare(
          `SELECT s.*, c.title
           FROM schedules s
           JOIN content_objects c ON c.id = s.content_id
           WHERE s.user_id = ?
           ORDER BY s.scheduled_at ASC`
        ).bind(userId).all();

        return json({ user, ideas: ideas.results, schedules: schedules.results });
      }

      // 2. 素材轉選題
      const toIdeaMatch = path.match(/^\/api\/assets\/([^/]+)\/to-idea$/);
      if (request.method === "POST" && toIdeaMatch) {
        const assetId = toIdeaMatch[1];
        const row = await env.DB.prepare(
          "SELECT * FROM content_objects WHERE id = ? AND user_id = ?"
        ).bind(assetId, userId).first<any>();
        if (!row) return json({ error: "Asset not found" }, 404);

        const nextScore = computeScore(row.expected_views, row.difficulty, row.source_type, row.expires_at, nowSec);
        await env.DB.prepare(
          `UPDATE content_objects
           SET stage = MAX(stage, 1), score = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).bind(nextScore, nowSec, assetId, userId).run();

        return json({ ok: true, id: assetId, stage: Math.max(row.stage, 1), score: nextScore });
      }

      // 3. 選題池重排（含 72h 熱榜衰減）
      if (request.method === "POST" && path === "/api/ideas/rescore") {
        const rows = await env.DB.prepare(
          "SELECT id, expected_views, difficulty, source_type, expires_at FROM content_objects WHERE user_id = ? AND stage >= 1"
        ).bind(userId).all<any>();

        const stmts = (rows.results || []).map((r) => {
          const score = computeScore(r.expected_views, r.difficulty, r.source_type, r.expires_at, nowSec);
          return env.DB.prepare("UPDATE content_objects SET score = ?, updated_at = ? WHERE id = ?")
            .bind(score, nowSec, r.id);
        });
        if (stmts.length) await env.DB.batch(stmts);
        return json({ ok: true, updated: stmts.length });
      }

      // 4. 渲染成片與額度扣減（3 次內重渲染不扣額度）
      const renderMatch = path.match(/^\/api\/contents\/([^/]+)\/render$/);
      if (request.method === "POST" && renderMatch) {
        const contentId = renderMatch[1];
        const body = await request.json().catch(() => ({})) as { pipeline?: string };
        const pipeline = body.pipeline === "ai_video" ? "ai_video" : "motion_graphics";

        const content = await env.DB.prepare(
          "SELECT * FROM content_objects WHERE id = ? AND user_id = ?"
        ).bind(contentId, userId).first<any>();
        if (!content) return json({ error: "Content not found" }, 404);

        const user = await env.DB.prepare(
          "SELECT * FROM users WHERE id = ?"
        ).bind(userId).first<any>();
        if (!user) return json({ error: "User not found" }, 404);

        const nextRenderCount = (content.render_count || 0) + 1;
        let chargeMode: "initial_monthly" | "initial_topup" | "free_rerender" | "paid_rerender" = "free_rerender";
        let deltaQuota = 0;
        let deltaTopup = 0;

        if (!content.quota_charged) {
          if (user.used_quota < user.monthly_quota) {
            chargeMode = "initial_monthly";
            deltaQuota = 1;
          } else if (user.topup_remaining > 0) {
            chargeMode = "initial_topup";
            deltaTopup = -1;
          } else {
            return json({ error: "QUOTA_EXCEEDED", message: "本月訂閱額度與加油包已用完" }, 402);
          }
        } else if (nextRenderCount > 3) {
          // 超過 3 次重渲染，走加油包扣減
          if (user.topup_remaining <= 0) {
            return json({ error: "RERENDER_TOPUP_REQUIRED", message: "已超過 3 次免費重渲染，請購買加油包" }, 402);
          }
          chargeMode = "paid_rerender";
          deltaTopup = -1;
        }

        const ledgerId = `ql_${crypto.randomUUID()}`;
        await env.DB.batch([
          env.DB.prepare(
            `UPDATE users
             SET used_quota = used_quota + ?, topup_remaining = topup_remaining + ?
             WHERE id = ?`
          ).bind(deltaQuota, deltaTopup, userId),
          env.DB.prepare(
            `UPDATE content_objects
             SET render_count = ?, quota_charged = 1, stage = MAX(stage, 3), updated_at = ?
             WHERE id = ?`
          ).bind(nextRenderCount, nowSec, contentId),
          env.DB.prepare(
            `INSERT INTO quota_ledger (id, user_id, content_id, action, delta_quota, delta_topup, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).bind(ledgerId, userId, contentId, chargeMode, deltaQuota, deltaTopup, nowSec),
        ]);

        return json({
          ok: true,
          pipeline,
          render_count: nextRenderCount,
          charge_mode: chargeMode,
          delta_quota: deltaQuota,
          delta_topup: deltaTopup,
        });
      }

      // 5. 加入排期
      if (request.method === "POST" && path === "/api/schedules") {
        const body = await request.json() as {
          content_id: string;
          platform: string;
          aspect_ratio?: string;
          custom_copy?: string;
          scheduled_at: number;
        };
        const id = `sch_${crypto.randomUUID()}`;
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO schedules (id, user_id, content_id, platform, aspect_ratio, custom_copy, scheduled_at, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled')`
          ).bind(
            id,
            userId,
            body.content_id,
            body.platform,
            body.aspect_ratio || "9:16",
            body.custom_copy || null,
            body.scheduled_at
          ),
          env.DB.prepare(
            "UPDATE content_objects SET stage = MAX(stage, 4), updated_at = ? WHERE id = ? AND user_id = ?"
          ).bind(nowSec, body.content_id, userId),
        ]);
        return json({ ok: true, id }, 201);
      }

      // 6. 發佈失敗兜底匯出
      const fallbackMatch = path.match(/^\/api\/schedules\/([^/]+)\/fallback-export$/);
      if (request.method === "POST" && fallbackMatch) {
        const scheduleId = fallbackMatch[1];
        const bundleKey = `exports/${userId}/${scheduleId}.zip`;
        await env.DB.prepare(
          `UPDATE schedules
           SET status = 'failed_fallback', fallback_bundle_key = ?
           WHERE id = ? AND user_id = ?`
        ).bind(bundleKey, scheduleId, userId).run();

        return json({
          ok: true,
          status: "failed_fallback",
          bundle_key: bundleKey,
          download_url: `/api/exports/${encodeURIComponent(bundleKey)}`,
        });
      }

      // 7. 數據回流：爆款結構拆成新選題
      if (request.method === "POST" && path === "/api/insights/loopback") {
        const body = await request.json().catch(() => ({})) as { titles?: string[] };
        const titles = body.titles?.length
          ? body.titles
          : [
              "前 3 秒拋結論 + 中段對比 + 結尾反問（模板）",
              "為什麼越省心的工具，越容易讓人退訂",
            ];

        const created = titles.map((t) => {
          const id = `cnt_${crypto.randomUUID()}`;
          const score = computeScore(9500, "low", "loopback", null, nowSec);
          return {
            id,
            title: t,
            score,
            stmt: env.DB.prepare(
              `INSERT INTO content_objects (id, user_id, title, stage, source_type, difficulty, expected_views, score, status, created_at, updated_at)
               VALUES (?, ?, ?, 1, 'loopback', 'low', 9500, ?, 'draft', ?, ?)`
            ).bind(id, userId, t, score, nowSec, nowSec),
          };
        });

        await env.DB.batch(created.map((c) => c.stmt));
        return json({ ok: true, items: created.map(({ id, title, score }) => ({ id, title, score })) }, 201);
      }

      return json({ error: "Not found" }, 404);
    } catch (err: any) {
      return json({ error: "Internal error", detail: err?.message || String(err) }, 500);
    }
  },
};


import { runScheduleCron, runYoutubeLoopbackCron } from "./cron";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const nowSec = Math.floor(Date.now() / 1000);

    // 除錯/驗收用：建議上線後加 Bearer token 保護
    if (request.method === "POST" && url.pathname === "/api/cron/run") {
      const mode = url.searchParams.get("mode") || "all";
      const out: Record<string, unknown> = {};
      if (mode === "all" || mode === "schedule") out.schedule = await runScheduleCron(env, nowSec);
      if (mode === "all" || mode === "loopback") out.loopback = await runYoutubeLoopbackCron(env, nowSec);
      return json(out);
    }

    // ...保留你原本的 /api/bootstrap、/api/render 等路由
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    const nowSec = Math.floor(Date.now() / 1000);
    if (event.cron === "0 2 * * *") {
      ctx.waitUntil(runYoutubeLoopbackCron(env, nowSec));
    } else {
      ctx.waitUntil(runScheduleCron(env, nowSec));
    }
  },
};
