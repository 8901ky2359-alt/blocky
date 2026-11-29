'use client';

// 人員配置（独立ページ・ログイン不要）。日ごとに、エリア・仕事のグループへ人をタップで割り当てる。
// 決めた内容は全端末で共有され、LINE に貼る文章（📅 30日｜6人 …）にできる

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Day,
  Group,
  Member,
  addDays,
  counts,
  dayNum,
  headCount,
  newGroupId,
  rosterText,
  useRoster,
  weekday,
  ymd,
} from '@/lib/roster';

export default function RosterPage() {
  const { ready, master, days, setDay, setPeople, setGroupNames } = useRoster();
  const [start, setStart] = useState(() => ymd(new Date()));
  const [editing, setEditing] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[] | null>(null); // LINE に出す日（null＝表示中の人がいる日すべて）
  const [sheet, setSheet] = useState<'text' | 'people' | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start]);
  const dayOf = (date: string): Day => days[date] ?? { id: date, date, groups: [], updatedAt: 0 };
  const filled = dates.filter((d) => dayOf(d).groups.some((g) => g.members.length > 0));
  const chosen = (picked ?? filled).filter((d) => filled.includes(d));
  const today = ymd(new Date());

  return (
    <div className="fw-light min-h-[100dvh]">
      <div className="mx-auto w-full max-w-[560px] pb-32">
        <header className="flex min-h-[44px] items-center justify-between px-4 pt-[max(12px,env(safe-area-inset-top))]">
          <Link href="/report" className="py-2 text-[15px] text-fw-green">
            ‹ ツールボックス
          </Link>
          <button onClick={() => setSheet('people')} className="py-2 text-[15px] text-fw-green">
            メンバー
          </button>
        </header>
        <h1 className="px-4 pb-1 pt-1 text-[28px] font-extrabold">人員配置</h1>
        <p className="px-4 pb-3 text-sm text-fw-muted">日を押して、エリア・仕事ごとに人をタップで入れます。全員のスマホで共有されます</p>

        <div className="mx-4 mb-3 flex items-center justify-between">
          <button onClick={() => setStart(addDays(start, -7))} className="px-3 py-1 text-2xl text-fw-green" aria-label="前の週">
            ‹
          </button>
          <button onClick={() => setStart(today)} className="text-center">
            <span className="block font-bold">
              {Number(dates[0].slice(5, 7))}/{dayNum(dates[0])} 〜 {Number(dates[6].slice(5, 7))}/{dayNum(dates[6])}
            </span>
            {start !== today && <span className="block text-[11px] text-fw-green">今日に戻る</span>}
          </button>
          <button onClick={() => setStart(addDays(start, 7))} className="px-3 py-1 text-2xl text-fw-green" aria-label="次の週">
            ›
          </button>
        </div>

        {!ready ? (
          <p className="p-6 text-center text-sm text-fw-muted">読み込み中…</p>
        ) : (
          <div className="grid gap-2.5 px-4">
            {dates.map((date) => {
              const d = dayOf(date);
              const groups = d.groups.filter((g) => g.members.length > 0);
              const on = chosen.includes(date);
              const wd = weekday(date);
              return (
                <div key={date} className={`flex rounded-2xl bg-fw-card shadow-sm ${date === today ? 'ring-2 ring-fw-green' : ''}`}>
                  {groups.length > 0 && (
                    <button
                      onClick={() => setPicked((p) => ((p ?? filled).includes(date) ? (p ?? filled).filter((x) => x !== date) : [...(p ?? filled), date]))}
                      aria-label={`${dayNum(date)}日をLINEの文章に入れる`}
                      className="grid place-items-center self-stretch pl-3 pr-1"
                    >
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-full border-2 text-[13px] font-bold ${on ? 'border-fw-green bg-fw-green text-white' : 'border-fw-line'}`}
                      >
                        {on ? '✓' : ''}
                      </span>
                    </button>
                  )}
                  <button onClick={() => setEditing(date)} className="min-w-0 flex-1 p-3 text-left">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-bold">
                        📅 {dayNum(date)}日
                        <span className={`ml-1 text-sm ${wd === '日' ? 'text-fw-red' : wd === '土' ? 'text-fw-blue' : 'text-fw-muted'}`}>({wd})</span>
                      </span>
                      <span className="text-sm font-bold text-fw-green">{groups.length ? headCount(groups) : ''}</span>
                    </span>
                    {groups.length === 0 ? (
                      <span className="mt-1 block text-sm text-fw-muted">まだ決まっていません（押して決める）</span>
                    ) : (
                      <span className="mt-1.5 grid gap-1">
                        {groups.map((g) => (
                          <span key={g.id} className="block text-[13px] leading-snug">
                            <b className="text-fw-ink">{g.name.trim() || '（エリアなし）'}</b>
                            <span className="text-fw-muted">
                              {' '}
                              {g.members.map((m) => (m.tentative ? `${m.name}（予定）` : m.name)).join('・')}
                            </span>
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-fw-line bg-fw-card/95 backdrop-blur">
        <div className="mx-auto max-w-[560px] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          <button
            onClick={() => setSheet('text')}
            disabled={chosen.length === 0}
            className="w-full rounded-xl bg-fw-line_app py-3.5 font-bold text-white disabled:opacity-40"
          >
            {chosen.length ? `選んだ${chosen.length}日分をLINEの文章にする` : '人を入れた日がありません'}
          </button>
        </div>
      </div>

      {editing && (
        <DayEditor
          date={editing}
          day={dayOf(editing)}
          prev={dayOf(addDays(editing, -1))}
          people={master.people}
          groupNames={master.groupNames}
          onSave={(groups) => setDay(editing, groups)}
          onMove={(n) => setEditing(addDays(editing, n))}
          onClose={() => setEditing(null)}
        />
      )}
      {sheet === 'text' && <TextSheet text={rosterText(chosen.map(dayOf))} onClose={() => setSheet(null)} />}
      {sheet === 'people' && (
        <MasterSheet
          people={master.people}
          groupNames={master.groupNames}
          onPeople={setPeople}
          onGroupNames={setGroupNames}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

// ---- 1日の編集：グループを選んで、人をタップ（入れる → 予定 → 外す） ----
function DayEditor({
  date,
  day,
  prev,
  people,
  groupNames,
  onSave,
  onMove,
  onClose,
}: {
  date: string;
  day: Day;
  prev: Day;
  people: string[];
  groupNames: string[];
  onSave: (groups: Group[]) => void;
  onMove: (n: number) => void;
  onClose: () => void;
}) {
  const [groups, setGroups] = useState<Group[]>(day.groups);
  const [active, setActive] = useState<string | null>(day.groups[0]?.id ?? null);
  const [newName, setNewName] = useState('');
  // 別の日に移ったら、その日の内容に入れ替える
  useEffect(() => {
    setGroups(day.groups);
    setActive(day.groups[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const update = (next: Group[]) => {
    setGroups(next);
    onSave(next);
  };
  const where = (name: string) => {
    for (const g of groups) {
      const m = g.members.find((x) => x.name === name);
      if (m) return { g, m };
    }
    return null;
  };

  function addGroup(name: string) {
    const g: Group = { id: newGroupId(), name: name.trim(), members: [] };
    update([...groups, g]);
    setActive(g.id);
    setNewName('');
  }

  function tap(name: string) {
    let gid = active;
    let base = groups;
    if (!gid) {
      // グループがまだ無ければ、名前なしのグループを作って入れる
      const g: Group = { id: newGroupId(), name: '', members: [] };
      base = [...groups, g];
      gid = g.id;
      setActive(gid);
    }
    const cur = where(name);
    const inActive = cur?.g.id === gid;
    let nextMember: Member | null = { name };
    if (inActive && !cur!.m.tentative) nextMember = { name, tentative: true };
    else if (inActive && cur!.m.tentative) nextMember = null;
    update(
      base.map((g) => {
        const members = g.members.filter((m) => m.name !== name);
        if (g.id === gid && nextMember) {
          // 同じグループ内では元の位置を保つ
          const idx = g.members.findIndex((m) => m.name === name);
          if (idx >= 0) members.splice(idx, 0, nextMember);
          else members.push(nextMember);
        }
        return { ...g, members };
      }),
    );
  }

  function copyPrev() {
    if (groups.some((g) => g.members.length) && !confirm('今の内容を前の日と同じに置き換えますか？')) return;
    const copied = prev.groups.map((g) => ({ ...g, id: newGroupId(), members: g.members.map((m) => ({ ...m })) }));
    update(copied);
    setActive(copied[0]?.id ?? null);
  }

  const activeGroup = groups.find((g) => g.id === active) ?? null;
  const unused = groupNames.filter((n) => !groups.some((g) => g.name.trim() === n));
  const off = people.filter((p) => !where(p));
  const wd = weekday(date);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-fw-bg">
      <div className="mx-auto flex w-full max-w-[560px] min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
          <button onClick={() => onMove(-1)} className="px-2 py-1 text-2xl text-fw-green" aria-label="前の日">
            ‹
          </button>
          <span className="text-center">
            <span className="block text-lg font-extrabold">
              📅 {Number(date.slice(5, 7))}/{dayNum(date)}（{wd}）
            </span>
            <span className="block text-sm font-bold text-fw-green">{headCount(groups)}</span>
          </span>
          <button onClick={() => onMove(1)} className="px-2 py-1 text-2xl text-fw-green" aria-label="次の日">
            ›
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {/* グループ（エリア・仕事） */}
          <p className="mb-1.5 text-[13px] text-fw-muted">① エリア・仕事を選ぶ</p>
          <div className="mb-2 flex flex-wrap gap-2">
            {groups.map((g) => (
              <button
                key={g.id}
                onClick={() => setActive(g.id)}
                className={`rounded-full px-3.5 py-2 text-sm font-bold ${g.id === active ? 'bg-fw-green text-white' : 'bg-fw-card'}`}
              >
                {g.name.trim() || '（エリアなし）'} {g.members.length > 0 && <span className="opacity-80">{counts([g]).fixed}人</span>}
              </button>
            ))}
          </div>
          <div className="mb-2 flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="新しいエリア・仕事（例: 茨城へ移動）"
              className="input min-w-0 flex-1 py-2 text-sm"
            />
            <button
              onClick={() => addGroup(newName)}
              disabled={!newName.trim()}
              className="shrink-0 rounded-xl bg-fw-ink px-3 text-sm font-bold text-fw-card disabled:opacity-30"
            >
              追加
            </button>
          </div>
          {unused.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {unused.map((n) => (
                <button key={n} onClick={() => addGroup(n)} className="rounded-full border border-dashed border-fw-line px-3 py-1 text-[13px] text-fw-muted">
                  ＋ {n}
                </button>
              ))}
            </div>
          )}
          {activeGroup && (
            <div className="mb-4 flex items-center gap-2">
              <input
                value={activeGroup.name}
                onChange={(e) => update(groups.map((g) => (g.id === activeGroup.id ? { ...g, name: e.target.value } : g)))}
                placeholder="名前（なくてもOK）"
                className="input min-w-0 flex-1 py-2 text-sm"
                aria-label="選んでいるエリア・仕事の名前"
              />
              <button
                onClick={() => {
                  update(groups.filter((g) => g.id !== activeGroup.id));
                  setActive(groups.find((g) => g.id !== activeGroup.id)?.id ?? null);
                }}
                className="shrink-0 text-sm text-fw-red"
              >
                このグループを消す
              </button>
            </div>
          )}

          {/* 人 */}
          <p className="mb-1.5 text-[13px] text-fw-muted">
            ② 人をタップ（1回目＝入れる → 2回目＝予定 → 3回目＝外す）。別のグループの人を押すと、こちらに移ります
          </p>
          <div className="grid grid-cols-3 gap-2">
            {people.map((p) => {
              const w = where(p);
              const here = w && w.g.id === (activeGroup?.id ?? '');
              return (
                <button
                  key={p}
                  onClick={() => tap(p)}
                  className={`rounded-xl px-2 py-2.5 text-center text-sm font-bold ${
                    here
                      ? w!.m.tentative
                        ? 'border-2 border-dashed border-fw-orange bg-fw-orange/10 text-fw-orange'
                        : 'bg-fw-green text-white'
                      : w
                        ? 'bg-fw-fill text-fw-muted'
                        : 'bg-fw-card'
                  }`}
                >
                  <span className="block truncate">{p}</span>
                  <span className="block truncate text-[10px] font-normal">
                    {here ? (w!.m.tentative ? '予定' : '✓') : w ? `${w.g.name.trim() || 'エリアなし'}${w.m.tentative ? '（予定）' : ''}` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
          {off.length > 0 && <p className="mt-3 text-xs text-fw-muted">入っていない人：{off.join('・')}</p>}

          {prev.groups.some((g) => g.members.length) && (
            <button onClick={copyPrev} className="mt-4 w-full rounded-xl bg-fw-card py-3 text-sm font-bold text-fw-green">
              前の日（{dayNum(prev.date)}日）と同じにする
            </button>
          )}
        </div>

        <div className="border-t border-fw-line bg-fw-card px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          <button onClick={onClose} className="w-full rounded-xl bg-fw-green py-3.5 font-bold text-white">
            完了
          </button>
        </div>
      </div>
    </div>
  );
}

function TextSheet({ text, onClose }: { text: string; onClose: () => void }) {
  const [value, setValue] = useState(text);
  const [msg, setMsg] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMsg('コピーしました');
    } catch {
      setMsg('コピーできませんでした（長押しで選択してください）');
    }
    setTimeout(() => setMsg(''), 2500);
  }
  async function share() {
    try {
      if (navigator.share) return void (await navigator.share({ text: value }));
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    copy();
  }
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onClose}>
      <div className="mx-auto w-full max-w-[560px] rounded-t-3xl bg-fw-bg p-4 pb-[max(16px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-bold">LINE用の文章</h2>
          <button onClick={onClose} className="text-[15px] text-fw-green">
            閉じる
          </button>
        </div>
        <textarea
          id="roster-text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          rows={16}
          className="w-full rounded-xl bg-fw-card p-3 text-[13px] leading-relaxed outline-none"
        />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button onClick={copy} className="rounded-xl bg-fw-card py-3 text-sm font-bold">
            コピー
          </button>
          <button onClick={share} className="rounded-xl bg-fw-line_app py-3 text-sm font-bold text-white">
            LINEなどで共有
          </button>
        </div>
        {msg && <p className="mt-2 text-center text-xs text-fw-green">{msg}</p>}
      </div>
    </div>
  );
}

// メンバーとエリア・仕事の候補の管理
function MasterSheet({
  people,
  groupNames,
  onPeople,
  onGroupNames,
  onClose,
}: {
  people: string[];
  groupNames: string[];
  onPeople: (p: string[]) => void;
  onGroupNames: (g: string[]) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="mx-auto max-h-[90dvh] w-full max-w-[560px] overflow-y-auto rounded-t-3xl bg-fw-bg p-4 pb-[max(16px,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">メンバーと候補</h2>
          <button onClick={onClose} className="text-[15px] text-fw-green">
            閉じる
          </button>
        </div>
        <EditList title="メンバー" items={people} placeholder="名前（例: 佐藤さん）" onChange={onPeople} />
        <EditList title="エリア・仕事の候補" items={groupNames} placeholder="例: 千葉" onChange={onGroupNames} />
        <p className="text-xs text-fw-muted">消しても、もう入れてある日の内容はそのまま残ります</p>
      </div>
    </div>
  );
}

function EditList({ title, items, placeholder, onChange }: { title: string; items: string[]; placeholder: string; onChange: (v: string[]) => void }) {
  const [v, setV] = useState('');
  const add = () => {
    const t = v.trim();
    if (t && !items.includes(t)) onChange([...items, t]);
    setV('');
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="mb-4">
      <p className="mb-1.5 text-[13px] text-fw-muted">{title}（上から順に並びます）</p>
      <div className="mb-2 overflow-hidden rounded-xl bg-fw-card">
        {items.map((it, i) => (
          <div key={it} className="flex items-center gap-2 border-b border-fw-line px-3 py-2 last:border-b-0">
            <span className="min-w-0 flex-1 truncate">{it}</span>
            <button onClick={() => move(i, -1)} className="px-1 text-fw-muted" aria-label={`${it}を上へ`}>
              ↑
            </button>
            <button onClick={() => move(i, 1)} className="px-1 text-fw-muted" aria-label={`${it}を下へ`}>
              ↓
            </button>
            <button onClick={() => onChange(items.filter((x) => x !== it))} className="pl-2 text-sm text-fw-red">
              消す
            </button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={placeholder} className="input min-w-0 flex-1 py-2 text-sm" />
        <button onClick={add} disabled={!v.trim()} className="shrink-0 rounded-xl bg-fw-ink px-4 text-sm font-bold text-fw-card disabled:opacity-30">
          追加
        </button>
      </div>
    </div>
  );
}
