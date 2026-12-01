// LINE報告から集計した進捗（2026/10/23時点）。この時点より古い記録しかない現場にだけ反映する。
// ページで状況を変えると、そちらが新しいので上書きされない。

import { SITES } from './data';
import { SiteProgress, Stage, stagePatch } from './types';
import { typeOf } from './status';

export const SEED_AT = Date.parse('2026-10-23T00:00:00+09:00');

const WEEDED = [
  'WEST-L-25', 'WEST-L-290', 'WEST-L-641', 'WEST-L-693', 'WEST-L-898', 'WEST-L-1015', 'WEST-L-1029',
  'WEST-L-1098', 'WEST-L-1102', 'WEST-L-1108', 'WEST-L-1169', 'WEST-L-1203', 'WEST-L-1217', 'WEST-L-1241',
  'WEST-L-1281', 'WEST-L-1282', 'WEST-L-1335', 'WEST-L-1357', 'WEST-L-1386', 'WEST-L-1390', 'WEST-L-1442',
  'WEST-L-1455', 'WEST-L-1471', 'WEST-L-1472', 'WEST-L-1479', 'WEST-L-1491', 'WEST-L-1541',
  'Lohas-925', 'Lohas-1029', 'Lohas-1075', 'Lohas-1102', 'Lohas-1185', 'Lohas-1281', 'Lohas-1357', 'Lohas-1374',
];
const SHEET_DONE = ['WEST-L-903', 'WEST-L-1075', 'WEST-L-1171', 'WEST-L-1228', 'WEST-L-1244', 'WEST-L-1249', 'WEST-L-1250', 'WEST-L-1437'];
const SHEETING = ['WEST-L-1246'];
const WEEDING = ['WEST-L-1185'];
const BEE = ['Lohas-925', 'Lohas-1185'];

export function seedProgress(): SiteProgress[] {
  const rows: SiteProgress[] = [];
  const add = (names: string[], stageFor: (sheetSite: boolean) => Stage) => {
    for (const name of names) {
      const site = SITES.find((s) => s.name === name);
      if (!site) continue;
      const base: SiteProgress = { workNo: site.workNo, weedDone: false, done: false, nextWeek: false, updatedAt: SEED_AT };
      const sheetSite = typeOf(site, base) === 'シートあり';
      rows.push({ ...base, ...stagePatch(stageFor(sheetSite)), bee: BEE.includes(name) });
    }
  };
  // 除草のみの現場（草刈りだけの依頼）は除草完了＝完工
  add(WEEDED, (sheetSite) => (sheetSite ? 'weeded' : 'done'));
  add(SHEET_DONE, () => 'done');
  add(SHEETING, () => 'sheeting');
  add(WEEDING, () => 'weeding');
  rows.push(...novemberRows());
  return rows;
}

// LINE報告（11月分）から反映：完工の報告が入った現場と、シート施工中の現場。
// この時刻より古い記録しかない現場にだけ反映する（反映後にページで変えた分は上書きしない）。
// スズメバチ・担当者などはそのまま残す
// 完工日は LINE の内容から確かに分かるものだけ（分からないものは不明のまま）
export const SEED_NOV_AT = Date.parse('2026-11-25T02:10:00Z');
const NOV_DONE: Record<string, string | undefined> = {
  'WEST-L-693': '2026-11-24',
  'WEST-L-1203': '2026-11-24',
  'WEST-L-1217': '2026-11-20',
  'WEST-L-1218': '2026-11-20',
  'WEST-L-1241': '2026-11-24', // 手直し後の完工
  'WEST-L-1246': '2026-11-13',
  'Lohas-1185': '2026-11-24',
  'Lohas-1281': undefined,
};
const NOV_SHEETING = ['Lohas-1102', 'WEST-L-1479'];

function novemberRows(): SiteProgress[] {
  const rows: SiteProgress[] = [];
  const add = (names: string[], stage: Stage, dates: Record<string, string | undefined> = {}) => {
    for (const name of names) {
      const site = SITES.find((s) => s.name === name);
      if (!site) continue;
      rows.push({ workNo: site.workNo, nextWeek: false, updatedAt: SEED_NOV_AT, ...stagePatch(stage), doneDate: dates[name] });
    }
  };
  add(Object.keys(NOV_DONE), 'done', NOV_DONE);
  add(NOV_SHEETING, 'sheeting');
  return rows;
}

// ---- LINE報告の追加反映（ページで直した現場にも、足りない項目だけを足す。各端末で1回だけ） ----
export type Patch = { id: string; apply: (p: SiteProgress, name: string) => Partial<SiteProgress> | null };

const NOV_FIX: Record<string, string> = {
  'WEST-L-1171': '2026-11-13',
  'WEST-L-1228': '2026-11-13',
  'WEST-L-1249': '2026-11-13',
  'WEST-L-1250': '2026-11-13',
  'WEST-L-903': '2026-11-16',
  'WEST-L-1437': '2026-11-16',
  'WEST-L-1241': '2026-11-24',
};

export const PATCHES: Patch[] = [
  // 11月の手直し（是正）完了
  { id: 'nov-fix', apply: (p, name) => (NOV_FIX[name] && !p.fixDate ? { fixDate: NOV_FIX[name] } : null) },
  // WEST-L-1479：11/27 完工
  {
    id: 'nov-1479',
    apply: (p, name) =>
      name !== 'WEST-L-1479' ? null : p.done ? (p.doneDate ? null : { doneDate: '2026-11-27' }) : { ...stagePatch('done'), doneDate: '2026-11-27' },
  },
];
