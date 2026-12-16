'use client';

// 防草シート管理の本体。タブ：一覧（検索・状況・絞り込み）／月別（その月の新規完工・手直し完了）／地図

import { useCallback, useMemo, useState } from 'react';
import { SITES } from '@/lib/report/data';
import { useReport } from '@/lib/report/useReport';
import {
  LAND_LABELS,
  LandRange,
  SORT_LABELS,
  SortKey,
  buildSiteShare,
  byProgress,
  codeOf,
  doneMonths,
  periodOf,
  periodRange,
  inLandRange,
  isReportTarget,
  leadNames,
  mainLead,
  monthDone,
  monthReport,
  shortDay,
  sorterOf,
  typeOf,
} from '@/lib/report/status';
import { INSTRUCTION_PDFS } from '@/lib/report/instructionPdfs';
import { SiteProgress, stageOf } from '@/lib/report/types';
import SiteRow from './SiteRow';
import ReportMap from './ReportMap';
import ReportSheet from './ReportSheet';

type Tab = 'list' | 'month' | 'map';
type Filter = 'all' | 'target' | 'none' | 'done' | 'next';
type Flag = 'priority' | 'key' | 'pdf' | 'sheet' | 'weedOnly';
const FLAG_LABELS: Record<Flag, string> = {
  priority: '優先',
  key: '鍵あり',
  pdf: '資料あり',
  sheet: 'シートあり',
  weedOnly: '除草のみ',
};

export default function ReportListView() {
  const { loading, get, update } = useReport();
  const [tab, setTab] = useState<Tab>('list');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [area, setArea] = useState('all');
  const [lead, setLead] = useState('all');
  const [sort, setSort] = useState<SortKey>('progress');
  const [land, setLand] = useState<LandRange>('all');
  const [flags, setFlags] = useState<Flag[]>([]);
  const [showNarrow, setShowNarrow] = useState(false);
  const [showSheet, setShowSheet] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [showShare, setShowShare] = useState(false);

  const narrowCount = (area !== 'all' ? 1 : 0) + (lead !== 'all' ? 1 : 0) + (land !== 'all' ? 1 : 0) + flags.length + (sort !== 'progress' ? 1 : 0);
  const resetNarrow = () => {
    setArea('all');
    setLead('all');
    setLand('all');
    setFlags([]);
    setSort('progress');
  };
  const togglePick = (workNo: string) => setPicked((p) => (p.includes(workNo) ? p.filter((w) => w !== workNo) : [...p, workNo]));
  const pickedSites = useMemo(() => SITES.filter((s) => picked.includes(s.workNo)).sort(byProgress(get)), [picked, get]);
  const buildShare = useCallback(
    () => buildSiteShare(pickedSites, get, (w) => (INSTRUCTION_PDFS[w] ? window.location.origin + INSTRUCTION_PDFS[w] : undefined)),
    [pickedSites, get],
  );

  const areas = useMemo(() => Array.from(new Set(SITES.map((s) => s.area))), []);
  const leads = useMemo(() => leadNames(SITES, get), [get]);
  const doneCount = useMemo(() => SITES.filter((s) => get(s.workNo).done).length, [get]);
  const targetCount = useMemo(() => SITES.filter((s) => isReportTarget(get(s.workNo))).length, [get]);

  const shown = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return SITES.filter((s) => {
      const p = get(s.workNo);
      if (area !== 'all' && s.area !== area) return false;
      if (lead !== 'all' && p.weedLead !== lead && p.sheetLead !== lead) return false;
      if (!inLandRange(s, land)) return false;
      if (flags.includes('priority') && !s.priority) return false;
      if (flags.includes('key') && !s.hasKey) return false;
      if (flags.includes('pdf') && !INSTRUCTION_PDFS[s.workNo]) return false;
      if (flags.includes('sheet') && typeOf(s, p) !== 'シートあり') return false;
      if (flags.includes('weedOnly') && typeOf(s, p) !== '除草のみ') return false;
      if (filter === 'none' && stageOf(p) !== 'none') return false;
      if (filter === 'target' && !isReportTarget(p)) return false;
      if (filter === 'done' && !p.done) return false;
      if (filter === 'next' && !p.nextWeek) return false;
      if (!kw) return true;
      return [s.workNo, s.name, s.address, p.weedLead ?? '', p.sheetLead ?? ''].some((x) => x.toLowerCase().includes(kw));
    }).sort(sorterOf(sort, get));
  }, [q, filter, area, lead, land, flags, sort, get]);
  const shownLand = shown.reduce((n, s) => n + (s.land > 0 ? s.land : 0), 0);

  const renderKey = useMemo(() => shown.map((s) => s.workNo + stageOf(get(s.workNo))).join(','), [shown, get]);
  const pct = Math.round((doneCount / SITES.length) * 100);
  const chips: { key: Filter; label: string }[] = [
    { key: 'all', label: `すべて ${SITES.length}` },
    { key: 'target', label: `報告対象 ${targetCount}` },
    { key: 'none', label: '未着手' },
    { key: 'done', label: `完工 ${doneCount}` },
    { key: 'next', label: '次週' },
  ];

  return (
    <div className={`space-y-3 ${picked.length > 0 ? 'pb-40' : 'pb-24'}`}>
      {/* 全体の進み具合 */}
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <span className="shrink-0 text-sm font-bold text-emerald-700 tabular-nums">
          完工 {doneCount}
          <span className="font-normal text-slate-400"> / {SITES.length}</span>
        </span>
      </div>

      {/* タブ */}
      <div className="grid grid-cols-3 rounded-[10px] bg-slate-200/70 p-0.5 text-sm font-bold">
        {(
          [
            ['list', '一覧'],
            ['month', '月別の完工'],
            ['map', '地図'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-lg py-2 ${tab === k ? 'bg-white shadow-sm' : 'text-slate-500'}`}>
            {l}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-16 text-center text-slate-400">読み込み中…</p>
      ) : tab === 'month' ? (
        <MonthView get={get} />
      ) : (
        <>
          {/* 検索と絞り込み */}
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="現場名・工番・住所・担当" className="input py-2.5 pl-9" inputMode="search" />
              {q && (
                <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label="クリア">
                  ×
                </button>
              )}
            </div>
            <button
              onClick={() => setShowNarrow(true)}
              className={`shrink-0 rounded-[10px] px-3 text-sm font-bold ${narrowCount ? 'bg-fw-green text-white' : 'bg-white text-slate-600 shadow-sm'}`}
            >
              絞り込み{narrowCount ? ` ${narrowCount}` : ''}
            </button>
          </div>

          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5">
            {chips.map((c) => (
              <button
                key={c.key}
                onClick={() => setFilter(c.key)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${filter === c.key ? 'bg-slate-800 text-white' : 'bg-white text-slate-600 shadow-sm'}`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {tab === 'map' ? (
            <ReportMap sites={shown} get={get} renderKey={renderKey} />
          ) : (
            <>
              <p className="flex justify-between text-xs text-slate-400">
                <span>
                  {shown.length}件 ・ {Math.round(shownLand).toLocaleString('ja-JP')}㎡
                </span>
                <span>◯で選ぶとLINEで共有</span>
              </p>
              <div className="space-y-2">
                {shown.map((s) => (
                  <SiteRow
                    key={s.workNo}
                    site={s}
                    p={get(s.workNo)}
                    onChange={(patch) => update(s.workNo, patch)}
                    selected={picked.includes(s.workNo)}
                    onToggleSelect={() => togglePick(s.workNo)}
                    leadOptions={leads}
                  />
                ))}
                {shown.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-400">該当する現場がありません</p>}
              </div>
            </>
          )}
        </>
      )}

      {/* 下のボタン（月別タブでは月の報告ボタンを使う） */}
      {tab !== 'month' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20">
          <div className="mx-auto max-w-[560px] px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            {picked.length > 0 ? (
              <div className="pointer-events-auto grid gap-2 rounded-2xl bg-white/95 p-2 shadow-lg backdrop-blur">
                <div className="flex items-center justify-between px-1 text-xs">
                  <span className="min-w-0 truncate text-slate-600">
                    <b className="text-slate-800">{picked.length}件を選択中</b> ・ {pickedSites.map((s) => s.name).join('、')}
                  </span>
                  <button onClick={() => setPicked([])} className="shrink-0 pl-2 font-bold text-fw-green">
                    選択を解除
                  </button>
                </div>
                <button onClick={() => setShowShare(true)} className="w-full rounded-xl bg-fw-green py-3 text-sm font-black text-white">
                  選んだ{picked.length}件をLINEで共有
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowSheet(true)}
                className="pointer-events-auto w-full rounded-xl bg-fw-green py-3.5 text-sm font-black text-white shadow-lg shadow-fw-green/30"
              >
                進捗報告を作成（LINE）
              </button>
            )}
          </div>
        </div>
      )}

      {showNarrow && (
        <BottomSheet title="絞り込み・並べ替え" onClose={() => setShowNarrow(false)}>
          <Field label="並べ替え">
            <Pills value={sort} options={Object.entries(SORT_LABELS) as [SortKey, string][]} onChange={setSort} />
          </Field>
          <Field label="エリア">
            <select value={area} onChange={(e) => setArea(e.target.value)} className="input py-2 text-sm">
              <option value="all">すべてのエリア</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </Field>
          {leads.length > 0 && (
            <Field label="担当者">
              <Pills value={lead} options={[['all', '全員'], ...leads.map((n) => [n, n] as [string, string])]} onChange={setLead} />
            </Field>
          )}
          <Field label="広さ">
            <Pills value={land} options={Object.entries(LAND_LABELS).map(([k, v]) => [k, k === 'all' ? 'すべて' : v]) as [LandRange, string][]} onChange={setLand} />
          </Field>
          <Field label="条件">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(FLAG_LABELS) as Flag[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFlags((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${flags.includes(f) ? 'bg-slate-800 text-white' : 'bg-white text-slate-600 shadow-sm'}`}
                >
                  {flags.includes(f) ? '✓ ' : ''}
                  {FLAG_LABELS[f]}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button onClick={resetNarrow} className="rounded-xl bg-white py-3 text-sm font-bold text-slate-600 shadow-sm">
              リセット
            </button>
            <button onClick={() => setShowNarrow(false)} className="rounded-xl bg-fw-green py-3 text-sm font-bold text-white">
              {shown.length}件を表示
            </button>
          </div>
        </BottomSheet>
      )}

      {showSheet && <ReportSheet sites={SITES} get={get} onClose={() => setShowSheet(false)} />}
      {showShare && (
        <ReportSheet
          sites={pickedSites}
          get={get}
          onClose={() => setShowShare(false)}
          title={`選んだ${pickedSites.length}件を共有`}
          description="選んだ現場の名前・状況・住所・地図（と資料）をまとめます。送る前に書き換えられます。"
          build={buildShare}
        />
      )}
    </div>
  );
}

// ---- 月別の完工：新規完工と手直し完了を分けて、日付順に ----
function MonthView({ get }: { get: (workNo: string) => SiteProgress }) {
  const months = useMemo(() => doneMonths(SITES, get), [get]);
  const d = new Date();
  const thisMonth = periodOf(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  const [month, setMonth] = useState(() => months[0] ?? thisMonth);
  const [showText, setShowText] = useState(false);
  const { fresh, fixed } = useMemo(() => monthDone(SITES, get, month), [get, month]);
  const unknown = useMemo(() => SITES.filter((s) => get(s.workNo).done && !get(s.workNo).doneDate).length, [get]);
  const shift = (d: number) => {
    const [y, m] = month.split('-').map(Number);
    const n = new Date(y, m - 1 + d, 1);
    setMonth(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`);
  };
  const [yy, mm] = month.split('-').map(Number);

  return (
    <div className="space-y-3 pb-4">
      <div className="flex items-center justify-between">
        <button onClick={() => shift(-1)} className="px-3 py-1 text-2xl text-fw-green" aria-label="前の月">
          ‹
        </button>
        <span className="text-center">
          <span className="block text-lg font-extrabold">
            {yy}年{mm}月分
          </span>
          <span className="block text-xs text-slate-500">{periodRange(month)}（24日締め）</span>
          <span className="block text-xs text-slate-500">
            合計 {fresh.length + fixed.length}件（新規 {fresh.length}・手直し {fixed.length}）
          </span>
        </span>
        <button onClick={() => shift(1)} className="px-3 py-1 text-2xl text-fw-green" aria-label="次の月">
          ›
        </button>
      </div>

      <MonthBlock title="新規完工" color="bg-emerald-500" list={fresh} get={get} />
      <MonthBlock title="手直し完了" color="bg-amber-500" list={fixed} get={get} />

      {unknown > 0 && <p className="text-center text-xs text-slate-400">完工日が不明の現場が{unknown}件あります（一覧で現場を開くと入れられます）</p>}

      <button
        onClick={() => setShowText(true)}
        disabled={fresh.length + fixed.length === 0}
        className="w-full rounded-xl bg-fw-green py-3.5 text-sm font-black text-white disabled:opacity-40"
      >
        {mm}月分の完工報告を作成（LINE）
      </button>
      {showText && (
        <ReportSheet
          sites={[]}
          get={get}
          onClose={() => setShowText(false)}
          title={`${mm}月分の完工報告`}
          description="新規完工と手直し完了を分けて、日付順に並べています。送る前に書き換えられます。"
          build={() => monthReport(month, fresh, fixed)}
        />
      )}
    </div>
  );
}

function MonthBlock({
  title,
  color,
  list,
  get,
}: {
  title: string;
  color: string;
  list: { site: (typeof SITES)[number]; date: string }[];
  get: (workNo: string) => SiteProgress;
}) {
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
        <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
        <span className="font-bold">{title}</span>
        <span className="ml-auto text-sm font-bold text-slate-500">{list.length}件</span>
      </div>
      {list.length === 0 ? (
        <p className="px-3 py-4 text-center text-sm text-slate-400">なし</p>
      ) : (
        list.map((e, i) => (
          <div key={e.site.workNo} className="flex gap-3 border-b border-slate-100 px-3 py-2.5 last:border-b-0">
            <span className={`w-11 shrink-0 text-sm font-bold tabular-nums ${i > 0 && list[i - 1].date === e.date ? 'text-transparent' : 'text-slate-700'}`}>
              {shortDay(e.date)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-slate-800">
                {e.site.name}
                {codeOf(e.site.workNo) && <span className="ml-1.5 text-xs font-normal text-slate-400">{codeOf(e.site.workNo)}</span>}
              </span>
              <span className="block truncate text-xs text-slate-500">{e.site.address}</span>
            </span>
            {/* 担当者（入っていなければ「担当未定」） */}
            {(() => {
              const lead = mainLead(e.site, get(e.site.workNo));
              return (
                <span
                  className={`shrink-0 self-center rounded-full px-2 py-0.5 text-[11px] font-bold ${lead ? 'bg-slate-100 text-slate-700' : 'text-slate-300'}`}
                >
                  {lead ?? '担当未定'}
                </span>
              );
            })()}
          </div>
        ))
      )}
    </section>
  );
}

function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="mx-auto max-h-[88dvh] w-full max-w-[560px] space-y-4 overflow-y-auto rounded-t-3xl bg-slate-50 p-4 pb-[max(16px,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="text-[15px] text-fw-green">
            閉じる
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-[13px] font-bold text-slate-500">{label}</span>
      {children}
    </div>
  );
}

function Pills<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([k, l]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={`rounded-full px-3 py-1.5 text-xs font-bold ${value === k ? 'bg-fw-green text-white' : 'bg-white text-slate-600 shadow-sm'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
