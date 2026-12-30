import React, { useMemo, useState } from 'react';
import { ArrowLeft, PackagePlus, Search, X, Boxes } from 'lucide-react';
import { ZoomToggle } from '../common/ZoomToggle';
import { useZoomPref } from '../../hooks/useZoomPref';
import { DEV_T } from '../dashboard/devTableStyle';
import { LabdipDevChip } from './LabdipParts';
import { formatMonthDay } from '../../utils/helpers';
import { SAMPLE_LOW_YD, SAMPLE_STATES, SAMPLE_TABS, bySampleArticle, findUnregisteredRows, sampleYdText } from '../../utils/labdipSampleModel';

// ============================================================
// LAB-DIP [시료 관리] 목록 (대표님 요청 2026-12-24) — 아이템마다 남은 시료 YD
//  · 표 모양 · 탭 · 찾기 · [글자 크기]는 비축사 화면(StockYarnPage)과 같게
//  · Article 순서 · 찾으면 시료를 넣은 적 없는 원단 · 개발 건도 '없음'으로 나옴 (없는 건 없다고 바로 알 수 있게)
//  · 줄을 누르면 시료 기록 창, 줄 버튼 [넣기] [쓰기] [세어서 맞추기]
// ============================================================
const COLS = [
  { key: 'article', label: 'ARTICLE · ITEM NAME', cls: '' },
  { key: 'yd', label: '남은 시료', cls: 'w-[130px]' },
  { key: 'in', label: '마지막 넣은 날', cls: 'w-[130px]' },
  { key: 'use', label: '마지막 투입', cls: 'w-[160px]' },
  { key: 'memo', label: '메모', cls: 'w-[190px]' },
  { key: 'act', label: '관리', cls: 'w-[210px]' },
];
const MAX_FOUND = 30; // 찾기에 나오는 '넣은 적 없는' 줄 수

const btn = `${DEV_T.btn} border whitespace-nowrap`;
const RowButtons = ({ row, onMove, big = false }) => {
  const size = big ? 'px-2.5 py-1.5 text-xs font-bold rounded border whitespace-nowrap' : btn;
  return (
    <div className="flex flex-wrap items-center gap-1" onClick={e => e.stopPropagation()}>
      <button type="button" onClick={() => onMove('in', row)} className={`${size} bg-teal-50 border-teal-200 text-teal-700 hover:bg-teal-100`}>넣기</button>
      {row.registered && <button type="button" onClick={() => onMove('out', row)} className={`${size} bg-white border-slate-200 text-slate-600 hover:bg-slate-50`}>쓰기</button>}
      {row.registered && <button type="button" onClick={() => onMove('count', row)} className={`${size} bg-white border-slate-200 text-slate-600 hover:bg-slate-50`}>세어서 맞추기</button>}
    </div>
  );
};

const YdText = ({ row, className = '' }) => {
  const s = SAMPLE_STATES[row.state];
  return (
    <>
      <div className={`font-extrabold ${s.text} ${className}`}>{row.state === 'none' ? '없음' : <span className="font-mono">{sampleYdText(row.yd)}</span>}</div>
      {!row.registered && <div className="text-[10px] font-bold text-slate-500">넣은 적 없음</div>}
      {(row.state === 'low' || row.state === 'over') && <div className={`text-[10px] font-bold ${s.text}`}>{s.label}</div>}
    </>
  );
};

/** 개발 건 칩 · '같은 아이템이 두 줄' (PC 표 · 휴대폰 카드) */
const ItemChips = ({ row }) => (
  <>
    <LabdipDevChip link={row.item.devLink} />
    {row.extra && <span className={`${DEV_T.chip} bg-amber-50 text-amber-700 border-amber-200`} title="개발 건으로 넣은 시료와 원단으로 넣은 시료가 같은 아이템이 됐어요 — 한 줄에 모아 넣고 이 줄은 지워 주세요">같은 아이템이 두 줄</span>}
  </>
);

const LastUse = ({ row, onOpenLabdip }) => {
  const u = row.lastUse;
  if (!u) return <span className="text-slate-400">-</span>;
  return (
    <>
      <div className="text-xs font-bold text-slate-700">
        {u.kind === 'ld'
          ? <button type="button" onClick={e => { e.stopPropagation(); onOpenLabdip(u.ldId); }} title="이 L/D 열기" className="font-mono hover:text-blue-700 hover:underline">{u.ldNo || 'L/D'}</button>
          : '직접 씀'}
        <span className="font-mono"> · {sampleYdText(u.yd)}</span>
      </div>
      <div className="text-[11px] font-mono text-slate-500">{formatMonthDay(u.date)}</div>
    </>
  );
};

export const LabdipSamplePanel = ({ book, rows, onBack, onMove, onOpenHistory, onOpenLabdip }) => {
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.labdipSample.zoom', 'large');

  const term = search.trim().toUpperCase();
  const found = useMemo(() => findUnregisteredRows(book, rows, term), [book, rows, term]);
  const matched = [...rows.filter(r => !term || r.text.includes(term)), ...found.slice(0, MAX_FOUND)].sort(bySampleArticle);
  const tabCounts = Object.fromEntries(SAMPLE_TABS.map(t => [t.key, matched.filter(t.match).length]));
  const list = matched.filter((SAMPLE_TABS.find(t => t.key === tab) || SAMPLE_TABS[0]).match);
  const emptyText = rows.length || term
    ? '맞는 시료가 없어요.' : '아직 넣은 시료가 없어요 — 오른쪽 위 [시료 넣기]로 아이템마다 몇 YD 있는지 넣어 주세요.';
  const openRow = (row) => { if (row.registered) onOpenHistory(row.key); else onMove('in', row); };

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 md:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onBack} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50">
            <ArrowLeft className="w-3.5 h-3.5" /> L/D 목록으로
          </button>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800">
            <Boxes className="w-5 h-5 text-teal-600" /> LAB-DIP 시료 관리
          </h2>
          <span className="text-xs text-slate-500">아이템마다 남은 시료 — L/D에 투입하면 자동으로 빠져요</span>
          <div className="relative flex-1 min-w-[180px] max-w-xs md:ml-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Article · 원단명 · 개발번호 찾기"
              title="시료를 넣은 적 없는 원단도 '없음'으로 나와요" className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-100" title="지우기">
                <X className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
          </div>
          <ZoomToggle value={zoomKey} onChange={setZoomKey} where="시료 표" />
          <button type="button" onClick={() => onMove('in', null)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-sm font-bold shadow-sm hover:from-teal-700 hover:to-cyan-700">
            <PackagePlus className="w-4 h-4" /> 시료 넣기
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 w-fit" role="tablist">
            {SAMPLE_TABS.map(t => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-md text-sm font-bold ${tab === t.key ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                {t.label} <span className="font-mono">{tabCounts[t.key]}</span>
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-500">노랑 = {SAMPLE_LOW_YD} YD 이하</span>
          {found.length > MAX_FOUND && <span className="text-[11px] font-bold text-amber-700">넣은 적 없는 원단이 {found.length - MAX_FOUND}개 더 있어요 — 더 자세히 찾아 주세요</span>}
        </div>
      </div>

      {/* PC 표 */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <div className="[zoom:var(--ls-zoom)]" style={{ '--ls-zoom': zoom }}>
          <table className="w-full table-fixed text-left border-collapse min-w-[1040px]">
            <colgroup>{COLS.map(c => <col key={c.key} className={c.cls} />)}</colgroup>
            <thead>
              <tr className={DEV_T.headRow}>
                {COLS.map((c, i) => <th key={c.key} className={i === COLS.length - 1 ? DEV_T.tdLast : DEV_T.th}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={COLS.length} className="px-4 py-10 text-center text-sm text-slate-500">{emptyText}</td></tr>}
              {list.map(row => (
                <tr key={row.key} onClick={() => openRow(row)} className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 ${row.state === 'low' ? 'bg-amber-50/70' : ''}`}>
                  <td className={DEV_T.td}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-mono font-extrabold text-slate-800">{row.item.article || '-'}</span>
                      <ItemChips row={row} />
                    </div>
                    {row.item.itemName && <div className="text-[11px] text-slate-500 truncate" title={row.item.itemName}>{row.item.itemName}</div>}
                  </td>
                  <td className={DEV_T.td}><YdText row={row} className="text-sm" /></td>
                  <td className={DEV_T.td}>
                    {row.lastIn ? <div className="text-xs font-mono font-bold text-slate-700">{formatMonthDay(row.lastIn.date)} · {sampleYdText(row.lastIn.yd)}</div> : <span className="text-slate-400">-</span>}
                    {row.lastCount && <div className="text-[11px] text-slate-500"><span className="font-mono">{formatMonthDay(row.lastCount.date)}</span> 세어서 맞춤</div>}
                  </td>
                  <td className={DEV_T.td}><LastUse row={row} onOpenLabdip={onOpenLabdip} /></td>
                  <td className={`${DEV_T.td} text-xs text-slate-600`}><div className="line-clamp-2 break-words" title={row.memo}>{row.memo}</div></td>
                  <td className={DEV_T.tdLast}><RowButtons row={row} onMove={onMove} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 휴대폰 */}
      <div className="md:hidden space-y-2">
        {list.length === 0 && <p className="px-3 py-8 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">{emptyText}</p>}
        {list.map(row => (
          <div key={row.key} onClick={() => openRow(row)} className={`rounded-xl border px-3 py-2.5 space-y-1.5 ${row.state === 'low' ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-mono font-extrabold text-slate-800">{row.item.article || '-'}</span>
                  <ItemChips row={row} />
                </div>
                {row.item.itemName && <div className="text-xs text-slate-500 truncate">{row.item.itemName}</div>}
              </div>
              <div className="text-right shrink-0"><YdText row={row} className="text-base" /></div>
            </div>
            {(row.lastUse || row.memo) && (
              <div className="flex flex-wrap items-baseline gap-x-3 text-xs text-slate-500">
                {row.lastUse && <div><LastUse row={row} onOpenLabdip={onOpenLabdip} /></div>}
                {row.memo && <span>{row.memo}</span>}
              </div>
            )}
            <RowButtons row={row} onMove={onMove} big />
          </div>
        ))}
      </div>
    </div>
  );
};
