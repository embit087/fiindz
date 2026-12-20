// Where the Worker keeps things. The small ones are in Durable Objects, one for each person, invitation and link: each of them does
// one thing after the other, so two at once cannot lose anything. The frames themselves, as bytes, are in a bucket.
import { DurableObject } from 'cloudflare:workers';

// What begins with the same two words: frames/ada, letter/ada, invite/…, link/…
export class Shelf extends DurableObject {
  #made = false;
  #sql(q, ...values) {
    return this.ctx.storage.sql.exec(q, ...values).toArray();
  }
  // Nothing is written before the first put, and nothing is left when the last thing is gone, so an empty one costs nothing.
  #here() {
    return (this.#made ||= this.#sql("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'things'").length > 0);
  }
  async #tidy() {
    if (!this.#here()) return;
    const [{ n, next }] = this.#sql('SELECT COUNT(*) AS n, MIN(until) AS next FROM things');
    if (!n) {
      this.#made = false;
      await this.ctx.storage.deleteAll();
    } else if (next) {
      const at = await this.ctx.storage.getAlarm();
      if (at === null || at > next) await this.ctx.storage.setAlarm(next);
    }
  }
  get(key) {
    return (this.#here() && this.#sql('SELECT bytes, tag FROM things WHERE key = ? AND (until IS NULL OR until > ?)', key, Date.now())[0]) || null;
  }
  all(prefix) {
    return this.#here()
      ? this.#sql(
          'SELECT key, bytes FROM things WHERE substr(key, 1, ?) = ? AND (until IS NULL OR until > ?) ORDER BY key',
          prefix.length,
          prefix,
          Date.now(),
        )
      : [];
  }
  async put(key, bytes, tag, until) {
    if (!this.#here()) {
      this.#sql('CREATE TABLE things (key TEXT PRIMARY KEY, bytes BLOB NOT NULL, tag TEXT NOT NULL, until INTEGER)');
      this.#made = true;
    }
    const was = this.get(key);
    if (tag !== undefined && (was ? was.tag : null) !== tag) {
      await this.#tidy();
      return false;
    }
    this.#sql('INSERT OR REPLACE INTO things VALUES (?, ?, ?, ?)', key, bytes, crypto.randomUUID(), until);
    await this.#tidy();
    return true;
  }
  async delete(key) {
    if (this.#here()) {
      this.#sql('DELETE FROM things WHERE key = ?', key);
      await this.#tidy();
    }
  }
  // What is behind a link is in the bucket, and goes with it. When that fails the alarm rings again.
  async alarm() {
    if (!this.#here()) return;
    const now = Date.now();
    for (const { key } of this.#sql("SELECT key FROM things WHERE until <= ? AND substr(key, 1, 5) = 'link/'", now))
      await this.env.FRAMES.delete(`blob/${key}`);
    this.#sql('DELETE FROM things WHERE until <= ?', now);
    await this.#tidy();
  }
}

export const store = (env) => {
  const shelf = (key) => env.SHELF.getByName(key.split('/').slice(0, 2).join('/')),
    blob = (key) => key.startsWith('blob/'),
    exact = (b) => Uint8Array.from(b).buffer; // a Buffer can be a piece of a bigger one
  return {
    get: async (key) => {
      if (!blob(key)) return shelf(key).get(key);
      const o = await env.FRAMES.get(key);
      return o && { bytes: await o.arrayBuffer(), tag: o.etag };
    },
    put: async (key, bytes, { tag, days } = {}) => {
      if (!blob(key)) return shelf(key).put(key, exact(bytes), tag, days ? Math.ceil(Date.now() + days * 864e5) : null);
      await env.FRAMES.put(key, bytes);
      return true;
    }, // a blob has no end of its own: that of a link goes with the link, see alarm
    delete: (key) => (blob(key) ? env.FRAMES.delete(key) : shelf(key).delete(key)),
    all: (prefix) => shelf(prefix).all(prefix),
  };
};
