/**
 * How many addresses answer over a whole round of pings. The dashboard asks
 * for them 50 at a time: each request alone would only count its own.
 */
export class PingRound {
  private readonly seen = new Map<string, { online: boolean; at: number }>();

  /** Adds one request's results; counts every address read within `spanMs`. */
  add(results: readonly { url: string; status: string }[], spanMs: number, now = Date.now()): { online: number; total: number } {
    for (const { url, status } of results) this.seen.set(url, { online: status === 'online', at: now });
    let online = 0;
    for (const [url, entry] of this.seen) {
      if (now - entry.at > spanMs) this.seen.delete(url);
      else if (entry.online) online++;
    }
    return { online, total: this.seen.size };
  }
}
