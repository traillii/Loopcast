export interface CronEnv {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  YOUTUBE_API_KEY?: string;
  YT_DAILY_QUOTA_LIMIT?: string;
  YT_UPLOAD_COST?: string;
}

const DEFAULT_DAILY_QUOTA = 10000;
const DEFAULT_UPLOAD_COST = 1600;
const DIFFICULTY_COST: Record<string, number> = { low: 1.0, mid: 1.6, high: 2.4 };

function dayKeyUtc(nowSec: number): string {
  return new Date(nowSec * 1000).toISOString().slice(0, 10);
}

async function markFallback(env: CronEnv, scheduleId: string, userId: string, reason: string) {
  const bundleKey = `exports/${userId}/${scheduleId}.zip`;
  await env.DB.prepare(
    `UPDATE schedules
     SET status = 'failed_fallback', fallback_bundle_key = ?, error_message = ?
     WHERE id = ?`
  ).bind(bundleKey, reason.slice(0, 300), scheduleId).run();
}

export async function runScheduleCron(env: CronEnv, nowSec: number) {
  const due = await env.DB.prepare(
    `SELECT s.*, c.title
     FROM schedules s
     JOIN content_objects c ON c.id = s.content_id
     WHERE s.status = 'scheduled' AND s.scheduled_at <= ?
     ORDER BY s.scheduled_at ASC
     LIMIT 20`
  ).bind(nowSec).all<any>();

  const rows = due.results || [];
  if (!rows.length) return { processed: 0 };

  const dayKey = dayKeyUtc(nowSec);
  const dailyLimit = Number(env.YT_DAILY_QUOTA_LIMIT || DEFAULT_DAILY_QUOTA);
  const uploadCost = Number(env.YT_UPLOAD_COST || DEFAULT_UPLOAD_COST);

  const qRow = await env.DB.prepare(
    "SELECT units_used FROM quota_daily WHERE day_key = ? AND platform = 'youtube'"
  ).bind(dayKey).first<{ units_used: number }>();
  let ytUsed = qRow?.units_used ?? 0;

  let publishedCount = 0;
  let fallbackCount = 0;

  for (const item of rows) {
    // 鎖定為 publishing，避免重入
    await env.DB.prepare(
      "UPDATE schedules SET status = 'publishing' WHERE id = ? AND status = 'scheduled'"
    ).bind(item.id).run();

    try {
      if (item.platform === "youtube") {
        if (ytUsed + uploadCost > dailyLimit) {
          fallbackCount++;
          await markFallback(env, item.id, item.user_id, "YT_DAILY_QUOTA_EXCEEDED");
          continue;
        }
        // TODO: 換成真實 YouTube resumable upload 呼叫；未接妥前若缺憑證可改走兜底
        const account = await env.DB.prepare(
          "SELECT id, status FROM platform_accounts WHERE user_id = ? AND platform = 'youtube' AND status = 'connected' LIMIT 1"
        ).bind(item.user_id).first<any>();

        if (!account) {
          fallbackCount++;
          await markFallback(env, item.id, item.user_id, "YOUTUBE_ACCOUNT_NOT_CONNECTED");
          continue;
        }

        ytUsed += uploadCost;
        const fakeVideoId = `yt_${item.id.slice(-8)}`;
        await env.DB.batch([
          env.DB.prepare(
            `UPDATE schedules
             SET status = 'published', platform_post_id = ?, published_at = ?, error_message = NULL
             WHERE id = ?`
          ).bind(fakeVideoId, nowSec, item.id),
          env.DB.prepare(
            "UPDATE content_objects SET stage = MAX(stage, 5), status = 'published', updated_at = ? WHERE id = ?"
          ).bind(nowSec, item.content_id),
        ]);
        publishedCount++;
      } else {
        // TikTok / IG 等審核較嚴渠道：MVP 階段若未接通自動走匯出兜底，不卡死
        fallbackCount++;
        await markFallback(env, item.id, item.user_id, `PLATFORM_FALLBACK_${item.platform.toUpperCase()}`);
      }
    } catch (err: any) {
      fallbackCount++;
      await markFallback(env, item.id, item.user_id, err?.message || "PUBLISH_ERROR");
    }
  }

  await env.DB.prepare(
    `INSERT INTO quota_daily (day_key, platform, units_used, updated_at)
     VALUES (?, 'youtube', ?, ?)
     ON CONFLICT(day_key, platform) DO UPDATE SET units_used = excluded.units_used, updated_at = excluded.updated_at`
  ).bind(dayKey, ytUsed, nowSec).run();

  return { processed: rows.length, publishedCount, fallbackCount, ytUsed };
}

export async function runYoutubeLoopbackCron(env: CronEnv, nowSec: number) {
  const targets = await env.DB.prepare(
    `SELECT s.content_id, s.platform_post_id, c.difficulty, c.source_type, c.expires_at
     FROM schedules s
     JOIN content_objects c ON c.id = s.content_id
     WHERE s.platform = 'youtube' AND s.status = 'published' AND s.platform_post_id IS NOT NULL
     LIMIT 50`
  ).all<any>();

  const rows = targets.results || [];
  let updated = 0;

  for (const r of rows) {
    let views = 0;
    let avgWatchSec = 0;
    let retention3s = 0;
    let completionRate = 0;
    let subs = 0;

    if (env.YOUTUBE_API_KEY && !r.platform_post_id.startsWith("yt_sch_")) {
      const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(r.platform_post_id)}&key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`;
      const res = await fetch(apiUrl);
      if (res.ok) {
        const json: any = await res.json();
        const stats = json?.items?.[0]?.statistics;
        views = Number(stats?.viewCount || 0);
      }
    }

    const metricId = `ml_${crypto.randomUUID()}`;
    const expectedViews = Math.max(1000, Math.round(views * 0.8 + 4000));
    const cost = DIFFICULTY_COST[r.difficulty] ?? 1.5;
    let score = Math.round(((expectedViews / 1000) * 18) / cost);
    if (r.source_type === "loopback") score = Math.round(score * 1.15);
    if (r.source_type === "hot" && r.expires_at && nowSec > r.expires_at) score = Math.round(score * 0.55);
    score = Math.max(1, Math.min(99, score));

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO metrics_loopback
         (id, content_id, platform, views, avg_watch_sec, retention_3s, completion_rate, subscribers_gained, fetched_at)
         VALUES (?, ?, 'youtube', ?, ?, ?, ?, ?, ?)`
      ).bind(metricId, r.content_id, views, avgWatchSec, retention3s, completionRate, subs, nowSec),
      env.DB.prepare(
        "UPDATE content_objects SET expected_views = ?, score = ?, updated_at = ? WHERE id = ?"
      ).bind(expectedViews, score, nowSec, r.content_id),
    ]);
    updated++;
  }

  return { updated };
}
