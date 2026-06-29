// Scorer.js.  This is the scorer for the game.
// Determines scoring + ranking. Provide even more points for engagement
// rather than for views. Engagement is more important.

export const WEIGHTS = { share_rate: 10, watch_through: 5, like_rate: 3 };
export const TARGET_CLIP_SECONDS = 15; // assuming a reel is 15 seconds long

const num = (v) =>
  (typeof v === "number" &&
   Number.isFinite(v) &&
   v >= 0 ? v : 0);

export function rates(engagement = {}) {
    const views = num(engagement.views);
    const denominator = views || 1; // if no views, then we'll give a score of 1 to avoid divide by zero
    const shares = num(engagement.shares ?? engagement.share);
    const likes = num(engagement.likes ?? engagement.like);
    const watchThrough = Math.min(num(engagement.avg_watch_time_seconds) / TARGET_CLIP_SECONDS, 1);

    return {
        share_rate: shares / denominator,
        watch_through: watchThrough,
        like_rate: likes / denominator,
        views
    }
}

export function computeCuriosityScore(engagement = {}) {
    const r = rates(engagement);
    const quality = r.share_rate* WEIGHTS.share_rate + r.watch_through * WEIGHTS.watch_through + r.like_rate * WEIGHTS.like_rate;

    const reach = r.views > 0 ? Math.log10(r.views + 10) : 0; // log10 of views; add 10 to avoid 0 dominance
    return Math.round(quality * reach*100)/10; // easier to read and only order matters, not magnitude
}

export function dominantSignal(engagement = {}) {
    const r = rates(engagement);
    const c = {
        share_rate: r.share_rate*WEIGHTS.share_rate,
        watch_through: r.watch_through*WEIGHTS.watch_through,
        like_rate: r.like_rate*WEIGHTS.like_rate
    }
    let top = "share_rate";
    if (c.watch_through > c[top]) top = "watch_through";
    if (c.like_rate > c[top]) top = "like_rate";
    return top;
}

export function rankLeaderboard(clips = []) {
  return clips
    .map((clip) => {
      const r = rates(clip.engagement);
      return {
        clip_id: clip.clip_id,
        player_id: clip.player_id ?? null,
        curiosity_score: computeCuriosityScore(clip.engagement),
        dominant_signal: dominantSignal(clip.engagement),
        share_rate_pct: Math.round(r.share_rate * 1000) / 10,
        watch_through_pct: Math.round(r.watch_through * 1000) / 10,
        engagement: clip.engagement ?? {},
      };
    })
    .sort((a, b) => b.curiosity_score - a.curiosity_score)
    .map((clip, i) => ({ rank: i + 1, ...clip }));
}
