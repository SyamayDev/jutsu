/* eslint-disable no-console -- the single place allowed to talk to the console */
import { env } from './env';

type Level = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  t: number;
  level: Level;
  msg: string;
}

const MAX_ENTRIES = 200;
const history: LogEntry[] = [];
let lastError: string | null = null;

function push(level: Level, args: unknown[]): string {
  const msg = args
    .map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : safeJson(a)))
    .join(' ');
  history.push({ t: performance.now(), level, msg });
  if (history.length > MAX_ENTRIES) history.shift();
  return msg;
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

/**
 * App logger. `debug`/`info` only reach the console in debug mode, so production
 * builds stay silent. `warn` is always forwarded; `error` is reserved for real
 * failures (E2E tests fail on any console.error).
 */
export const log = {
  debug(...args: unknown[]): void {
    push('debug', args);
    if (env.debug) console.debug('[ninjutsu]', ...args);
  },
  info(...args: unknown[]): void {
    push('info', args);
    if (env.debug) console.info('[ninjutsu]', ...args);
  },
  warn(...args: unknown[]): void {
    push('warn', args);
    console.warn('[ninjutsu]', ...args);
  },
  error(...args: unknown[]): void {
    lastError = push('error', args);
    console.error('[ninjutsu]', ...args);
  },
  /** Records a handled failure without printing it as a console error. */
  handled(...args: unknown[]): void {
    lastError = push('warn', args);
    if (env.debug) console.warn('[ninjutsu]', ...args);
  },
  history(): readonly LogEntry[] {
    return history;
  },
  lastError(): string | null {
    return lastError;
  },
};
