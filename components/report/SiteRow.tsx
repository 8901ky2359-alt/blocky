'use client';

import { useEffect, useState } from 'react';
import { SiteSeed, SiteProgress, SiteType, Stage, stageOf } from '@/lib/report/types';
import { OVERALL_META, overallOf, statusLabel, isReportTarget, typeOf, mapsUrl, codeOf, landText, doneDateText, stageChange, shortDay } from '@/lib/report/status';
import { INSTRUCTION_PDFS } from '@/lib/report/instructionPdfs';

export default function SiteRow({
  site,
  p,
  onChange,
  selected = false,
  onToggleSelect,
  leadOptions = [],
}: {
  leadOptions?: string[]; // これまでに入力された担当者の名前（タップで入る候補）
  site: SiteSeed;
  p: SiteProgress;
  onChange: (patch: Partial<SiteProgress>) => void;
  selected?: boolean;
  onToggleSelect?: () => void; // ◯を押してLINE共有する現場に選ぶ
}) {
  const [open, setOpen] = useState(false);
  const type = typeOf(site, p);
  const ov = overallOf(p);
  const meta = OVERALL_META[ov];
  const label = statusLabel(type, p);
  const reportTarget = isReportTarget(p);
  const instructionUrl = INSTRUCTION_PDFS[site.workNo];
  const stage = stageOf(p);
  // 除草のみの現場は「除草完了」がそのまま完工
  const shownStage: Stage = type === '除草のみ' && stage === 'weeded' ? 'done' : stage;
  const hasCoords = !!(site.lat || site.lng);

  // 1行目：名前と状況。2行目：工番・エリア・広さ。3行目：担当・完工日などあるものだけ
  const tags: { text: string; cls: string }[] = [];
  if (site.priority) tags.push({ text: '優先', cls: 'bg-red-50 text-red-600' });
  if (stage === 'done') tags.push({ text: `完工 ${doneDateText(p)}`, cls: 'bg-emerald-50 text-emerald-700' });
  if (p.fixDate) tags.push({ text: `手直し ${shortDay(p.fixDate)}`, cls: 'bg-amber-50 text-amber-700' });
  if (p.nextWeek) tags.push({ text: '次週', cls: 'bg-blue-50 text-blue-700' });
  if (p.memo?.trim()) tags.push({ text: `📝 ${p.memo.trim().split('\n')[0].slice(0, 16)}`, cls: 'bg-yellow-50 text-yellow-800' });
  if (p.weedLead) tags.push({ text: `除草 ${p.weedLead}`, cls: 'bg-slate-100 text-slate-600' });
  if (p.sheetLead && type === 'シートあり') tags.push({ text: `シート ${p.sheetLead}`, cls: 'bg-slate-100 text-slate-600' });

  return (
    <div className={`rounded-2xl bg-white shadow-sm ${open ? 'ring-1 ring-slate-300' : ''}`}>
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        {onToggleSelect ? (
          // 共有する現場を選ぶ◯（枠の色は進み具合の色）
          <button onClick={onToggleSelect} aria-label={`${site.name}を選ぶ`} aria-pressed={selected} className="-m-1 shrink-0 p-1">
            <span
              className={`grid h-6 w-6 place-items-center rounded-full border-2 text-[13px] font-bold ${selected ? 'border-fw-green bg-fw-green text-white' : ''}`}
              style={selected ? undefined : { borderColor: meta.color }}
            >
              {selected ? '✓' : ''}
            </span>
          </button>
        ) : (
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
        )}
        <button onClick={() => setOpen((o) => !o)} className="min-w-0 flex-1 text-left">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[15px] font-bold text-slate-800">{site.name}</span>
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: meta.color }}>
              {label}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-slate-400">
            {codeOf(site.workNo) || '工番なし'}・{site.area}・{landText(site)}
            {instructionUrl && '・📄'}
          </span>
          {tags.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {tags.map((t) => (
                <span key={t.text} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${t.cls}`}>
                  {t.text}
                </span>
              ))}
            </span>
          )}
        </button>
        {hasCoords && (
          <a
            href={mapsUrl(site.lat, site.lng)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${site.name}の地図`}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-base"
          >
            🗺
          </a>
        )}
      </div>

      {open && (
        <div className="space-y-3 border-t border-slate-100 p-3">
          {/* 現場資料（PDF。指示書そのものの場合と、現場地図・範囲図など指示書の代わりになる
              資料の場合がある。Googleドライブに指示書という名前のファイルが無い現場が多いため、
              「指示書」と断定せず「資料」としている */}
          <p className="text-xs text-slate-500">📍 {site.address}{site.hasKey && '　🔑 鍵あり'}</p>
          {instructionUrl && (
            <a
              href={instructionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-lg border border-sky-300 bg-sky-50 py-2.5 text-center text-sm font-bold text-sky-700"
            >
              📄 現場資料を開く（PDF）
            </a>
          )}

          {/* 現場の種類 */}
          <div>
            <p className="mb-1 text-[11px] font-bold text-slate-600">現場の種類</p>
            <div className="flex overflow-hidden rounded-lg border border-slate-200">
              {(['除草のみ', 'シートあり'] as SiteType[]).map((t, i) => (
                <button
                  key={t}
                  onClick={() => onChange({ siteType: t })}
                  className={`flex-1 py-2 text-[12px] font-bold ${i > 0 ? 'border-l border-slate-200' : ''} ${
                    type === t ? 'bg-fw-green text-white' : 'bg-white text-slate-500'
                  }`}
                >
                  {t === '除草のみ' ? '除草のみ（シートなし）' : '防草シートまで'}
                </button>
              ))}
            </div>
          </div>

          {/* 担当者（その作業を頭で回している人） */}
          <div>
            <p className="mb-1 text-[11px] font-bold text-slate-600">担当者</p>
            <div className="space-y-2">
              <LeadField label="除草" value={p.weedLead} options={leadOptions} onSave={(v) => onChange({ weedLead: v })} />
              {type === 'シートあり' && (
                <LeadField label="シート貼り" value={p.sheetLead} options={leadOptions} onSave={(v) => onChange({ sheetLead: v })} />
              )}
            </div>
          </div>

          {/* 作業の段階（報告の区分になる） */}
          <div>
            <p className="mb-1 text-[11px] font-bold text-slate-600">作業の状況</p>
            <div className="grid grid-cols-2 gap-1.5">
              {stageOptions(type).map((o) => (
                <button
                  key={o.stage}
                  onClick={() => onChange(stageChange(o.stage, p))}
                  className={`rounded-lg py-2.5 text-[13px] font-bold ${
                    shownStage === o.stage ? 'bg-fw-green text-white' : 'border border-slate-200 bg-white text-slate-600'
                  } ${o.stage === 'done' ? 'col-span-2' : ''}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <MemoField value={p.memo} onSave={(v) => onChange({ memo: v, bee: false })} />

          {stage === 'done' && (
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5">
              <span className="w-16 shrink-0 text-[12px] font-bold text-slate-600">完工日</span>
              <input
                type="date"
                value={p.doneDate ?? ''}
                onChange={(e) => onChange({ doneDate: e.target.value || undefined })}
                className="min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm"
              />
              {!p.doneDate && <span className="shrink-0 text-xs text-slate-400">不明</span>}
            </label>
          )}

          <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5">
            <span className="w-16 shrink-0 text-[12px] font-bold text-slate-600">手直し完了</span>
            <input
              type="date"
              value={p.fixDate ?? ''}
              onChange={(e) => onChange({ fixDate: e.target.value || undefined })}
              className="min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm"
            />
            {!p.fixDate && <span className="shrink-0 text-xs text-slate-400">なし</span>}
          </label>

          <p className="text-center text-[11px] text-slate-400">
            現在の状態：<span className="font-bold text-slate-600">{label}</span>
            {reportTarget && <span className="text-amber-600">／報告対象</span>}
          </p>

          <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5">
            <input
              type="checkbox"
              checked={p.nextWeek}
              onChange={(e) => onChange({ nextWeek: e.target.checked })}
              className="h-5 w-5 accent-blue-600"
            />
            <span className="text-sm font-bold text-slate-700">次週予定に入れる</span>
          </label>

          {hasCoords && (
            <a
              href={mapsUrl(site.lat, site.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-lg border border-slate-200 py-2 text-center text-xs font-semibold text-slate-600"
            >
              🗺 Googleマップで開く（{site.lat.toFixed(5)}, {site.lng.toFixed(5)}）
            </a>
          )}
        </div>
      )}
    </div>
  );
}

// メモ（スズメバチなど特別なこと）。入力欄を離れたときに保存
function MemoField({ value, onSave }: { value?: string; onSave: (v: string | undefined) => void }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);
  return (
    <div>
      <p className="mb-1 text-[11px] font-bold text-slate-600">メモ</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const t = text.trim();
          if (t !== (value ?? '').trim()) onSave(t || undefined);
        }}
        rows={2}
        placeholder="例: スズメバチの巣を駆除済み／鍵が固い　など"
        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm outline-none focus:border-fw-green"
      />
    </div>
  );
}

// 担当者の入力欄。打った名前は入力欄を離れたときに保存（1文字ごとに同期しない）。
// 下の候補（これまでに入れた名前）をタップするとすぐ入る
function LeadField({
  label,
  value,
  options,
  onSave,
}: {
  label: string;
  value?: string;
  options: string[];
  onSave: (v: string | undefined) => void;
}) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);
  const save = (v: string) => {
    const t = v.trim();
    if (t !== (value ?? '')) onSave(t || undefined);
  };
  const q = text.trim();
  const shown = options.filter((o) => !q || o === q || options.includes(q) || o.includes(q)).slice(0, 10);
  return (
    <div className="rounded-lg border border-slate-200 p-2">
      <div className="flex items-center gap-2">
        <span className="w-16 shrink-0 text-[12px] font-bold text-slate-600">{label}</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => save(text)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          placeholder="名前（例: 山田）"
          className="min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm outline-none focus:border-fw-green"
        />
        {value && (
          <button
            onClick={() => {
              setText('');
              onSave(undefined);
            }}
            className="shrink-0 text-xs text-slate-400"
            aria-label={`${label}の担当者を消す`}
          >
            消す
          </button>
        )}
      </div>
      {shown.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {shown.map((o) => (
            <button
              key={o}
              // 入力欄の onBlur より先に選べるように mousedown で止める
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setText(o);
                save(o);
              }}
              className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${o === value ? 'bg-fw-green text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// 現場の種類ごとに選べる段階（除草のみの現場はシート施工が無い）
function stageOptions(type: SiteType): { stage: Stage; label: string }[] {
  return type === '除草のみ'
    ? [
        { stage: 'none', label: '未着手' },
        { stage: 'weeding', label: '除草途中' },
        { stage: 'done', label: '除草完了（完工）' },
      ]
    : [
        { stage: 'none', label: '未着手' },
        { stage: 'weeding', label: '除草途中' },
        { stage: 'weeded', label: '除草のみ完了' },
        { stage: 'sheeting', label: 'シート施工途中' },
        { stage: 'done', label: '除草＋シート完了（完工）' },
      ];
}
