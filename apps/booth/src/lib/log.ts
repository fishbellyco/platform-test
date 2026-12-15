// Error log and anonymous counters, stored on the kiosk. Never contains photos or customer text.

export interface LogEntry {
  at: number;
  level: "error" | "warn" | "info";
  source: string;
  message: string;
}

export interface Stats {
  sessionsStarted: number;
  sessionsCompleted: number;
  sessionsAbandoned: number;
  photosTaken: number;
  printsSucceeded: number;
  printsFailed: number;
  since: number;
}

const LOG_KEY = "fishbelly.booth.log.v1";
const STATS_KEY = "fishbelly.booth.stats.v1";
const MAX_LOG = 300;

const ls = () => (typeof localStorage === "undefined" ? undefined : localStorage);

export function readLog(): LogEntry[] {
  try {
    return JSON.parse(ls()?.getItem(LOG_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function log(level: LogEntry["level"], source: string, message: unknown) {
  const text = message instanceof Error ? `${message.name}: ${message.message}` : String(message);
  const entries = [...readLog(), { at: Date.now(), level, source, message: text.slice(0, 500) }].slice(-MAX_LOG);
  try {
    ls()?.setItem(LOG_KEY, JSON.stringify(entries));
  } catch {
    /* storage full: drop */
  }
  if (level === "error") console.error(`[${source}]`, message);
}

export function clearLog() {
  ls()?.removeItem(LOG_KEY);
}

const emptyStats = (): Stats => ({
  sessionsStarted: 0,
  sessionsCompleted: 0,
  sessionsAbandoned: 0,
  photosTaken: 0,
  printsSucceeded: 0,
  printsFailed: 0,
  since: Date.now(),
});

export function readStats(): Stats {
  try {
    return { ...emptyStats(), ...JSON.parse(ls()?.getItem(STATS_KEY) ?? "{}") };
  } catch {
    return emptyStats();
  }
}

export function bump(key: Exclude<keyof Stats, "since">, by = 1) {
  const s = readStats();
  s[key] += by;
  ls()?.setItem(STATS_KEY, JSON.stringify(s));
}

export function resetStats() {
  ls()?.setItem(STATS_KEY, JSON.stringify(emptyStats()));
}
