// ステータスの表示・色・LINE報告テキストの生成

import { SiteSeed, SiteProgress, SiteType, Stage, stageOf, stagePatch } from './types';

// 全体の状態区分（地図ピン色・フィルタ用）
export type Overall = 'done' | 'weeded' | 'working' | 'none';

export function overallOf(p: SiteProgress): Overall {
  const st = stageOf(p);
  if (st === 'done') return 'done'; // 完工
  if (st === 'weeded') return 'weeded'; // 除草完了/除草のみ完了
  if (st === 'weeding' || st === 'sheeting') return 'working'; // 除草途中・シート施工途中
  return 'none'; // 未着手
}

export const OVERALL_META: Record<Overall, { label: string; color: string }> = {
  done: { label: '完工', color: '#059669' }, // 緑
  weeded: { label: '除草完了', color: '#d97706' }, // オレンジ
  working: { label: '作業途中', color: '#2563eb' }, // 青
  none: { label: '未着手', color: '#94a3b8' }, // 灰
};

export function mapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

// 工番（数字のみ表示。リスト外の工番なし現場は空を返す）
export function codeOf(workNo: string): string {
  return /^\d{5,6}$/.test(workNo) ? workNo : '';
}

// 現場の種類（未設定なら既定：工番あり=シートあり / リスト外=除草のみ）
export function typeOf(site: SiteSeed, p: SiteProgress): SiteType {
  return p.siteType ?? (codeOf(site.workNo) ? 'シートあり' : '除草のみ');
}

// 画面表示用の状態ラベル（現場の種類で表現を変える）
export function statusLabel(type: SiteType, p: SiteProgress): string {
  switch (stageOf(p)) {
    case 'done':
      return '完工';
    case 'sheeting':
      return 'シート施工途中';
    case 'weeded':
      return type === '除草のみ' ? '除草完了' : '除草のみ完了';
    case 'weeding':
      return '除草途中';
    default:
      return '未着手';
  }
}

// 報告対象＝手を付けていて、まだ完工していない現場
export function isReportTarget(p: SiteProgress): boolean {
  const st = stageOf(p);
  return st === 'weeding' || st === 'weeded' || st === 'sheeting';
}

// ---- 進捗報告（LINE用）：除草のみ完了／除草＋シート完了／シート施工途中／除草途中 ----

export const PROGRESS_GROUPS = ['除草のみ完了', '除草＋シート完了', 'シート施工途中', '除草途中'] as const;
export type ProgressGroup = (typeof PROGRESS_GROUPS)[number];

// 報告のどの区分に入るか（未着手は入らない）
export function progressGroupOf(site: SiteSeed, p: SiteProgress): ProgressGroup | null {
  const st = stageOf(p);
  const sheet = typeOf(site, p) === 'シートあり';
  if (st === 'done') return sheet ? '除草＋シート完了' : '除草のみ完了';
  if (st === 'sheeting') return 'シート施工途中';
  if (st === 'weeded') return '除草のみ完了';
  if (st === 'weeding') return '除草途中';
  return null;
}

// 並び順：WEST-L → WEST-LS → Lohas の順に、番号の小さい順
function sortKey(name: string): [number, number, string] {
  const n = name.toUpperCase();
  const rank = n.startsWith('WEST-L-') ? 0 : n.startsWith('WEST-LS-') ? 1 : n.startsWith('LOHAS') ? 2 : 3;
  const num = parseInt(n.replace(/^[^0-9]*/, ''), 10);
  return [rank, Number.isFinite(num) ? num : 99999, n];
}

export function byName(a: SiteSeed, b: SiteSeed): number {
  const x = sortKey(a.name);
  const y = sortKey(b.name);
  return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]);
}

// 一覧の並び順（進捗順）：シート施工途中 → 除草のみ完了 → 除草途中 → 完工 → 未着手。同じ進捗の中は番号順
const STAGE_ORDER: Record<Stage, number> = { sheeting: 0, weeded: 1, weeding: 2, done: 3, none: 4 };

export function byProgress(get: (workNo: string) => SiteProgress) {
  return (a: SiteSeed, b: SiteSeed): number =>
    STAGE_ORDER[stageOf(get(a.workNo))] - STAGE_ORDER[stageOf(get(b.workNo))] || byName(a, b);
}

export function buildProgressReport(sites: SiteSeed[], get: (workNo: string) => SiteProgress): string {
  const groups = new Map<ProgressGroup, SiteSeed[]>(PROGRESS_GROUPS.map((g) => [g, []]));
  for (const s of sites) {
    const g = progressGroupOf(s, get(s.workNo));
    if (g) groups.get(g)!.push(s);
  }
  const total = PROGRESS_GROUPS.reduce((n, g) => n + groups.get(g)!.length, 0);

  const lines: string[] = ['【防草シート案件 進捗報告】', '', '■集計'];
  for (const g of PROGRESS_GROUPS) lines.push(`・${g}：${groups.get(g)!.length}件`);
  lines.push(`合計：${total}件`);

  for (const g of PROGRESS_GROUPS) {
    const list = groups.get(g)!.sort(byName);
    if (list.length === 0) continue;
    lines.push('', `■${g}（${list.length}件）`);
    // 除草＋シート完了は「日付　現場名（担当）」（完工日の順、分からないものは「不明」で最後）。シート施工途中は「現場名（担当）」。ほかは現場名だけ
    if (g === '除草＋シート完了') {
      const dated = list.map((s) => ({ s, d: get(s.workNo).doneDate }));
      dated.sort((a, b) => (a.d && b.d ? (a.d < b.d ? -1 : a.d > b.d ? 1 : byName(a.s, b.s)) : a.d ? -1 : b.d ? 1 : byName(a.s, b.s)));
      for (const { s, d } of dated) {
        // 完工した現場には担当者も（シートありはシート貼り、除草のみは除草の担当。いなければ付けない）
        const p = get(s.workNo);
        const lead = stageOf(p) === 'done' ? mainLead(s, p) : undefined;
        lines.push(`${d ? shortDay(d) : '不明'}　${s.name}${lead ? `（担当：${lead}）` : ''}`);
      }
    } else if (g === 'シート施工途中') {
      // シート施工途中は担当者（シート貼り）も
      for (const s of list) {
        const lead = get(s.workNo).sheetLead;
        lines.push(`${s.name}${lead ? `（担当：${lead}）` : ''}`);
      }
    } else {
      for (const s of list) lines.push(s.name);
    }
  }
  return lines.join('\n');
}

// 選んだ現場をLINEで共有する文章：現場ごとに 名前・工番・状況・住所・地図・資料
export function buildSiteShare(
  sites: SiteSeed[],
  get: (workNo: string) => SiteProgress,
  pdfOf: (workNo: string) => string | undefined,
): string {
  const lines: string[] = [`【現場共有】${sites.length}件`];
  for (const s of sites) {
    const p = get(s.workNo);
    const code = codeOf(s.workNo);
    lines.push('', `■ ${s.name}${code ? `（工番 ${code}）` : ''}`);
    lines.push(`状況：${statusLabel(typeOf(s, p), p)}${stageOf(p) === 'done' ? `（完工日 ${doneDateText(p)}）` : ''}`);
    if (p.fixDate) lines.push(`手直し完了：${shortDay(p.fixDate)}`);
    if (s.address && !s.address.startsWith('住所未登録')) lines.push(`住所：${s.address}`);
    if (s.lat || s.lng) lines.push(`地図：${mapsUrl(s.lat, s.lng)}`);
    const leads = leadText(s, p);
    if (leads) lines.push(`担当：${leads}`);
    lines.push(`広さ：${landText(s)}`);
    if (s.hasKey) lines.push('鍵：あり');
    if (p.memo?.trim()) lines.push(`メモ：${p.memo.trim()}`);
    const pdf = pdfOf(s.workNo);
    if (pdf) lines.push(`資料：${pdf}`);
  }
  return lines.join('\n');
}

// 主な担当者：シートありはシート貼り、除草のみは除草の担当（いなければもう一方）
export function mainLead(site: SiteSeed, p: SiteProgress): string | undefined {
  return typeOf(site, p) === 'シートあり' ? p.sheetLead ?? p.weedLead : p.weedLead ?? p.sheetLead;
}

// 担当者の表示（除草 山田・シート貼り 佐藤）。除草のみの現場はシート貼りを出さない
export function leadText(site: SiteSeed, p: SiteProgress): string {
  const parts: string[] = [];
  if (p.weedLead) parts.push(`除草 ${p.weedLead}`);
  if (p.sheetLead && typeOf(site, p) === 'シートあり') parts.push(`シート貼り ${p.sheetLead}`);
  return parts.join('・');
}

// これまでに入力された担当者の名前（よく使う順）。入力欄の下にタップで入る候補として出す
export function leadNames(sites: SiteSeed[], get: (workNo: string) => SiteProgress): string[] {
  const count = new Map<string, number>();
  for (const s of sites) {
    const p = get(s.workNo);
    for (const n of [p.weedLead, p.sheetLead]) if (n) count.set(n, (count.get(n) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja')).map(([n]) => n);
}

// 広さ（地積）の表示。0 は不明
export function landText(site: SiteSeed): string {
  return site.land > 0 ? `${Math.round(site.land).toLocaleString('ja-JP')}㎡` : '不明';
}

// 一覧の並べ替え
export type SortKey = 'progress' | 'name' | 'landDesc' | 'landAsc' | 'area';
export const SORT_LABELS: Record<SortKey, string> = {
  progress: '進捗順',
  name: '番号順',
  landDesc: '広い順',
  landAsc: '狭い順',
  area: 'エリア順',
};

export function sorterOf(key: SortKey, get: (workNo: string) => SiteProgress) {
  // 広さが不明な現場は、広い順・狭い順のどちらでも最後
  const land = (s: SiteSeed, dir: 1 | -1) => (s.land > 0 ? s.land * dir : Number.MAX_SAFE_INTEGER);
  switch (key) {
    case 'name':
      return byName;
    case 'landDesc':
      return (a: SiteSeed, b: SiteSeed) => land(a, -1) - land(b, -1) || byName(a, b);
    case 'landAsc':
      return (a: SiteSeed, b: SiteSeed) => land(a, 1) - land(b, 1) || byName(a, b);
    case 'area':
      return (a: SiteSeed, b: SiteSeed) => a.area.localeCompare(b.area, 'ja') || byName(a, b);
    default:
      return byProgress(get);
  }
}

// 広さでの絞り込み
export type LandRange = 'all' | 'small' | 'mid' | 'large' | 'unknown';
export const LAND_LABELS: Record<LandRange, string> = {
  all: '全部の広さ',
  small: '〜1,000㎡',
  mid: '1,000〜2,000㎡',
  large: '2,000㎡〜',
  unknown: '広さ不明',
};

export function inLandRange(site: SiteSeed, r: LandRange): boolean {
  const v = site.land;
  if (r === 'unknown') return !(v > 0);
  if (r === 'small') return v > 0 && v < 1000;
  if (r === 'mid') return v >= 1000 && v < 2000;
  if (r === 'large') return v >= 2000;
  return true;
}

// 完工日の表示（11/24 のように。分からないときは不明）
export function doneDateText(p: SiteProgress): string {
  return p.doneDate ? shortDay(p.doneDate) : '不明';
}

export function shortDay(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${m}/${d}`;
}

// ---- 月ごとの完工 ----
// 新規完工：完工日がその月（手直しの日と同じ日なら手直しの方に入れる）
// 手直し完了：手直し完了日がその月
export type MonthEntry = { site: SiteSeed; date: string };

// 締め日：毎月24日。「11月分」＝10/25〜11/24
export const CLOSING_DAY = 24;

// その日付が何月分か（YYYY-MM）。25日以降は翌月分
export function periodOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const n = d > CLOSING_DAY ? new Date(y, m, 1) : new Date(y, m - 1, 1);
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
}

// 「10/25〜11/24」のような期間の表示
export function periodRange(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const prev = new Date(y, m - 2, 1);
  return `${prev.getMonth() + 1}/${CLOSING_DAY + 1}〜${m}/${CLOSING_DAY}`;
}

export function monthDone(sites: SiteSeed[], get: (workNo: string) => SiteProgress, month: string) {
  const fresh: MonthEntry[] = [];
  const fixed: MonthEntry[] = [];
  for (const s of sites) {
    const p = get(s.workNo);
    if (p.fixDate && periodOf(p.fixDate) === month) fixed.push({ site: s, date: p.fixDate });
    if (stageOf(p) === 'done' && p.doneDate && periodOf(p.doneDate) === month && p.doneDate !== p.fixDate) fresh.push({ site: s, date: p.doneDate });
  }
  const order = (a: MonthEntry, b: MonthEntry) => (a.date < b.date ? -1 : a.date > b.date ? 1 : byName(a.site, b.site));
  return { fresh: fresh.sort(order), fixed: fixed.sort(order) };
}

// 完工・手直しがある月（新しい順）
export function doneMonths(sites: SiteSeed[], get: (workNo: string) => SiteProgress): string[] {
  const m = new Set<string>();
  for (const s of sites) {
    const p = get(s.workNo);
    if (stageOf(p) === 'done' && p.doneDate) m.add(periodOf(p.doneDate));
    if (p.fixDate) m.add(periodOf(p.fixDate));
  }
  return [...m].sort().reverse();
}

// LINE用：月の完工報告（新規完工／手直し完了、日付順。現場名・工番・住所）
export function monthReport(month: string, fresh: MonthEntry[], fixed: MonthEntry[]): string {
  const mm = Number(month.slice(5, 7));
  // 日付ごとにまとめ、現場名・工番・住所・位置情報（地図のURL）を載せる
  const block = (title: string, list: MonthEntry[]) => {
    const out = [`◆ ${title}（${list.length}件）`];
    let last = '';
    for (const e of list) {
      if (e.date !== last) {
        const n = list.filter((x) => x.date === e.date).length;
        out.push('', `■ ${shortDay(e.date)}（${n}件）`);
      } else out.push('');
      last = e.date;
      const code = codeOf(e.site.workNo);
      out.push(e.site.name);
      if (code) out.push(`工番：${code}`);
      if (e.site.address && !e.site.address.startsWith('住所未登録')) out.push(`住所：${e.site.address}`);
      if (e.site.lat || e.site.lng) out.push(`地図：${mapsUrl(e.site.lat, e.site.lng)}`);
    }
    return out;
  };
  const lines = [`【${mm}月分 完工現場（${periodRange(month)}）】合計${fresh.length + fixed.length}件`, `新規完工 ${fresh.length}件／手直し完了 ${fixed.length}件`, ''];
  // 新規完工と手直し完了の間だけ線で区切る
  const RULE = '━━━━━━━━━━━━';
  if (fresh.length) lines.push(RULE, ...block('新規完工', fresh), '');
  if (fixed.length) lines.push(RULE, ...block('手直し完了', fixed));
  return lines.join('\n').trim();
}

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 状況を変えるときの更新内容：完工にしたら今日を完工日に（入っていれば残す）、完工以外にしたら完工日を消す
export function stageChange(stage: Stage, p: SiteProgress): Partial<SiteProgress> {
  return { ...stagePatch(stage), doneDate: stage === 'done' ? (p.doneDate ?? localToday()) : undefined };
}
