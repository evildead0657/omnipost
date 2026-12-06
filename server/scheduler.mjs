import { dispatchPostSimultaneously } from './providers/index.mjs';
import { syncAutoFlowRunForPost } from './autoflow.mjs';
import { nowIso } from './utils.mjs';

/**
 * Background ticker that executes locally scheduled posts when their scheduled_at timestamp arrives.
 */
export class PostScheduler {
  constructor(db, intervalMs = 15000) {
    this.db = db;
    this.intervalMs = intervalMs;
    this.timer = null;
    this.running = false;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        console.error('[OmniPost Scheduler] Tick error:', err.message);
      });
    }, this.intervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(referenceIso = nowIso()) {
    if (this.running) return [];
    this.running = true;
    const processed = [];

    try {
      const duePosts = this.db.listDueLocalScheduledPosts(referenceIso);
      for (const post of duePosts) {
        this.db.updatePost(post.id, { status: 'publishing' });
        const result = await dispatchPostSimultaneously(this.db, this.db.getPost(post.id));
        syncAutoFlowRunForPost(this.db, result);
        processed.push(result);
      }
    } finally {
      this.running = false;
    }

    return processed;
  }
}
