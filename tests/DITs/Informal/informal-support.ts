// Recorder for the informal Read Only testing (2026-12-02): every test writes plain-language text, a result and screenshots to runs/Informal_2026-12-02/results.jsonl
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import type { Page } from '@playwright/test';

export const OUT = 'C:/Users/Mason/ROBAR_Tests/runs/Informal_2026-12-02';
export const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
export const DB_SERVER = process.env.ROBAR_DB_SERVER ?? 'db01';
export const DB_NAME = process.env.ROBAR_DB_NAME ?? 'ROBARTST703';

/** Read-only SQL: returns rows as arrays of trimmed strings. */
export function sql(query: string): string[][] {
  const out = execFileSync('sqlcmd', ['-S', DB_SERVER, '-E', '-d', DB_NAME, '-h', '-1', '-W', '-s', '|', '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' });
  return out.split(/\r?\n/).filter((l) => l.trim().length > 0).map((l) => l.split('|').map((c) => c.trim()));
}

export type Kind = 'Positive' | 'Negative' | 'Regression' | 'Exploratory';
export interface Meta { id: string; area: 'Field Definitions' | 'Campaign Manager'; kind: Kind; title: string; did: string; expected: string; req?: string }
export interface Rec extends Meta { result: 'Pass' | 'Observation' | 'Issue' | 'Could not complete'; found: string[]; shots: { file: string; caption: string }[] }

export class T {
  found: string[] = [];
  shots: { file: string; caption: string }[] = [];
  bad = false; obs = false; broke = '';
  n = 0;
  constructor(public m: Meta) {}
  /** a check: passes silently into the "what happened" list; a failed check turns the result into an Issue */
  check(ok: boolean, passText: string, failText: string): boolean {
    this.found.push(ok ? passText : `PROBLEM: ${failText}`);
    if (!ok) this.bad = true;
    return ok;
  }
  /** something worth knowing that is not a failure */
  observe(text: string): void { this.found.push(`Note: ${text}`); this.obs = true; }
  info(text: string): void { this.found.push(text); }
  async shot(page: Page, caption: string): Promise<void> {
    this.n++;
    const file = `${this.m.id}_${this.n}.png`;
    await page.screenshot({ path: path.join(SHOTS, file) }).catch(() => {});
    this.shots.push({ file, caption });
  }
  done(): Rec {
    const result: Rec['result'] = this.broke ? 'Could not complete' : this.bad ? 'Issue' : this.obs ? 'Observation' : 'Pass';
    if (this.broke) this.found.push(`The test stopped early: ${this.broke}`);
    const rec: Rec = { ...this.m, result, found: this.found, shots: this.shots };
    fs.appendFileSync(path.join(OUT, 'results.jsonl'), JSON.stringify(rec) + '\n');
    return rec;
  }
}

/** Runs one recorded test; a thrown error is recorded (with a last screenshot) instead of aborting the run. */
export async function run(page: Page, m: Meta, body: (t: T) => Promise<void>): Promise<void> {
  const only = (process.env.INFORMAL_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (only.length && !only.includes(m.id)) return;
  const t = new T(m);
  try { await body(t); } catch (e) {
    t.broke = String((e as Error).message ?? e).split('\n')[0].slice(0, 300);
    await t.shot(page, 'Screen at the moment the test stopped');
  }
  const r = t.done();
  console.log(`[${r.id}] ${r.result} - ${r.title}`);
  for (const f of r.found) console.log(`    ${f}`);
}

/** Fresh browser session for every test: the login form is only shown when no session cookie is left from the previous test. */
export async function freshLogin(page: Page, user?: string): Promise<void> {
  const { loginAs, USERNAME, PASSWORD } = await import('../../support/robar');
  await page.context().clearCookies();
  await page.goto('about:blank');
  await loginAs(page, user ?? USERNAME, PASSWORD);
}
