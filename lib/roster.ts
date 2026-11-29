'use client';

// 人員配置：日ごとに「どのエリア／仕事に誰が入るか」を決める。全端末で同期（/api/sync の "::roster"）
// - 1日 = 1行（id は日付）。グループ（エリア・仕事）ごとに人を並べる。予定（未確定）の人も持てる
// - 人の名簿とグループ名の候補は id "_master" の1行

import { useCallback, useEffect, useRef, useState } from 'react';
import { pushPull } from './sync';

export type Member = { name: string; tentative?: boolean };
export type Group = { id: string; name: string; members: Member[] };
export type Day = { id: string; date: string; groups: Group[]; updatedAt: number };
export type Master = { id: '_master'; people: string[]; groupNames: string[]; updatedAt: number };

const LOCAL_KEY = 'roster-v1';
const DEFAULT_PEOPLE = ['山田', '勝さん', '旦那さん', '森さん', '村上さん', '良一さん', 'ゆーとくん', '中野さん'];
const DEFAULT_GROUPS = ['防草シート', '気仙沼', '茨城', '奈良'];

export const newGroupId = () => Math.random().toString(36).slice(2, 10);

const emptyMaster = (): Master => ({ id: '_master', people: DEFAULT_PEOPLE, groupNames: DEFAULT_GROUPS, updatedAt: 0 });

type Store = { master: Master; days: Record<string, Day> };

function loadLocal(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    if (raw && raw.master && raw.days) return raw;
  } catch {
    /* 読めなければ空から */
  }
  return { master: emptyMaster(), days: {} };
}

function saveLocal(s: Store) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
  } catch {
    /* 保存できなくても画面はそのまま使える */
  }
}

// サーバーの行を取り込む（新しい方を採用）
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function merge(cur: Store, rows: any[]): Store {
  const next: Store = { master: cur.master, days: { ...cur.days } };
  for (const r of rows) {
    if (!r || typeof r.id !== 'string') continue;
    if (r.id === '_master') {
      if ((r.updatedAt ?? 0) > next.master.updatedAt && Array.isArray(r.people)) next.master = r;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(r.id) && Array.isArray(r.groups)) {
      const local = next.days[r.id];
      if (!local || (r.updatedAt ?? 0) > local.updatedAt) next.days[r.id] = r;
    }
  }
  return next;
}

export function useRoster() {
  const [store, setStore] = useState<Store>({ master: emptyMaster(), days: {} });
  const [ready, setReady] = useState(false);
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    const local = loadLocal();
    setStore(local);
    setReady(true);
    const rows = [local.master, ...Object.values(local.days)].filter((r) => r.updatedAt > 0);
    pushPull('roster', rows).then((server) => {
      if (!server) return;
      setStore((cur) => {
        const next = merge(cur, server);
        saveLocal(next);
        return next;
      });
    });
  }, []);

  const commit = useCallback((next: Store, changed: (Day | Master)[]) => {
    setStore(next);
    saveLocal(next);
    pushPull('roster', changed).catch(() => {});
  }, []);

  const setDay = useCallback(
    (date: string, groups: Group[]) => {
      const day: Day = { id: date, date, groups, updatedAt: Date.now() };
      const cur = storeRef.current;
      // 新しく使ったグループ名は候補に足す
      const names = groups.map((g) => g.name.trim()).filter(Boolean);
      const add = names.filter((n) => !cur.master.groupNames.includes(n));
      const master = add.length ? { ...cur.master, groupNames: [...cur.master.groupNames, ...add], updatedAt: Date.now() } : cur.master;
      commit({ master, days: { ...cur.days, [date]: day } }, add.length ? [day, master] : [day]);
    },
    [commit],
  );

  const setPeople = useCallback(
    (people: string[]) => {
      const cur = storeRef.current;
      const master = { ...cur.master, people, updatedAt: Date.now() };
      commit({ ...cur, master }, [master]);
    },
    [commit],
  );

  const setGroupNames = useCallback(
    (groupNames: string[]) => {
      const cur = storeRef.current;
      const master = { ...cur.master, groupNames, updatedAt: Date.now() };
      commit({ ...cur, master }, [master]);
    },
    [commit],
  );

  return { ready, master: store.master, days: store.days, setDay, setPeople, setGroupNames };
}

// ---- 日付 ----
export const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
}

export function weekday(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return WEEK[new Date(y, m - 1, d).getDay()];
}

export function dayNum(date: string): number {
  return Number(date.slice(8));
}

// ---- 人数とLINE用の文章 ----
export function counts(groups: Group[]): { fixed: number; tentative: string[] } {
  const fixed = new Set<string>();
  const tentative: string[] = [];
  for (const g of groups)
    for (const m of g.members) {
      if (m.tentative) tentative.push(m.name);
      else fixed.add(m.name);
    }
  return { fixed: fixed.size, tentative };
}

export function headCount(groups: Group[]): string {
  const { fixed, tentative } = counts(groups);
  return `${fixed}人${tentative.map((t) => `＋${t}（予定）`).join('')}`;
}

const RULE = '────────────';

// 例：
// 📅 4日｜6人＋森さん（予定）
// ────────────
// 【気仙沼｜3人】
// 中野さん
// 森さん（予定）
export function rosterText(days: Day[]): string {
  const blocks: string[] = [];
  for (const d of days) {
    const groups = d.groups.filter((g) => g.members.length > 0);
    if (groups.length === 0) continue;
    const lines = [`📅 ${dayNum(d.date)}日｜${headCount(groups)}`, RULE];
    // 名前の無いグループが1つだけのときは見出しを付けずに並べる
    const plain = groups.length === 1 && !groups[0].name.trim();
    groups.forEach((g, i) => {
      if (i > 0) lines.push('');
      if (!plain) {
        const fixed = g.members.filter((m) => !m.tentative).length;
        lines.push(`【${g.name.trim() || 'その他'}｜${fixed}人】`);
      }
      for (const m of g.members) lines.push(m.tentative ? `${m.name}（予定）` : m.name);
    });
    blocks.push(lines.join('\n'));
  }
  return blocks.join('\n\n');
}
