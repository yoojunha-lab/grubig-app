import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Plus, Calculator, History } from 'lucide-react';
import { HistoryFieldLine, HistoryWho } from '../design-sheet/HistoryFieldLine';
import { historyReasonLabel } from '../design-sheet/constants';
import { PopoverShell } from '../order/common/PopoverShell';
import { sheetKnitText } from './fabricRowModel';

// ============================================================
// 원단 관리 목록 — 설계서 칸 · 펼친 줄 설계서 띠 · [+ 새 원단 ▾] (2026-12-13 원단 관리 · 설계서 보관함 합침)
//  row: fabricRowModel.buildFabricRows 한 줄 { f, sheet, devNo, buyer, ... }
//  고치기는 늘 설계서 창 — 설계서 없는 원단은 그 원단 값으로 채운 새 설계서, 저장하면 설계서가 생겨 연결 (2026-12-18 원가 계산기를 설계서로 합침)
// ============================================================

const stop = (fn) => (e) => { e.stopPropagation(); fn?.(); };

/** PC 표 '설계서' 칸 · 모바일 카드 머리 — 개발번호(없으면 '자체 설계') + 바이어 / '설계서 없음' + [설계서 만들기] */
export const FabricSheetCell = ({ row, onOpenSheet, onMakeSheet, inline = false }) => {
  const wrap = inline ? 'flex items-center gap-1.5 flex-wrap' : 'flex flex-col items-start gap-0.5';
  if (row.sheet) {
    const dropped = row.sheet.status === 'dropped';
    return (
      <div className={wrap}>
        <button
          type="button"
          onClick={stop(() => onOpenSheet?.(row.sheet))}
          title="설계서 창 열기 — 이 원단은 설계서에서 고쳐요 (저장하면 원단에도 같이)"
          className="inline-flex items-center gap-1 text-[11px] font-bold font-mono text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-1.5 py-0.5 rounded border border-indigo-200 whitespace-nowrap transition-colors active:scale-95"
        >
          <FileText className="w-3 h-3 shrink-0" /> {row.devNo || <span className="font-sans">자체 설계</span>}
        </button>
        {row.buyer && <span className="text-[11px] font-bold text-slate-600 truncate max-w-[130px]" title={`바이어: ${row.buyer}`}>{row.buyer}</span>}
        {dropped && <span className="text-[10px] font-bold text-red-600">Drop된 설계서</span>}
      </div>
    );
  }
  return (
    <div className={wrap}>
      <span className="text-[11px] font-bold text-slate-500 bg-white border border-dashed border-slate-300 rounded px-1.5 py-0.5 whitespace-nowrap" title="설계서 없이 원가만 등록한 원단 — ✎ 누르면 이 원단 값으로 설계서 창이 열리고, 저장하면 설계서가 생겨요">설계서 없음</span>
      {row.buyer && <span className="text-[11px] font-bold text-slate-600 truncate max-w-[130px]">{row.buyer}</span>}
      {onMakeSheet && (
        <button
          type="button"
          onClick={stop(() => onMakeSheet(row.f))}
          title="이 원단 값(스펙 · 원사 · 원가)으로 설계서를 만들어 연결해요 — 편직 · 염가공 칸은 설계서 창에서 채워요"
          className={`inline-flex items-center gap-0.5 text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline whitespace-nowrap ${inline ? '' : 'md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity'}`}
        >
          <Plus className="w-3 h-3" /> 설계서 만들기
        </button>
      )}
    </div>
  );
};

const Field = ({ label, children }) => (
  <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
    <span className="text-[11px] font-bold text-slate-500">{label}</span>
    <span className="text-xs font-bold text-slate-800">{children}</span>
  </span>
);

/** 설계서 변경 이력 (예전 설계서 보관함 펼친 칸과 같은 모양) */
const SheetHistory = ({ history }) => {
  const [open, setOpen] = useState(false);
  if (!history?.length) return null;
  return (
    <div className="mt-2 border-t border-indigo-100 pt-1.5">
      <button type="button" onClick={() => setOpen(v => !v)} className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-700 hover:text-amber-900">
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        <History className="w-3.5 h-3.5" /> 설계서 변경 이력 {history.length}건
      </button>
      {open && (
        <div className="mt-1.5 space-y-3 max-h-56 overflow-y-auto pr-1">
          {history.map((entry, idx) => (
            <div key={idx} className="relative pl-3 border-l-2 border-amber-300">
              <div className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-amber-400" />
              <p className="text-[10px] font-bold text-amber-700 mb-1">
                {new Date(entry.date).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                <HistoryWho entry={entry} />
              </p>
              {entry.reason && (
                <p className="text-[10px] text-slate-600 bg-amber-50 px-2 py-1 rounded inline-block mb-1 border border-amber-100">
                  {historyReasonLabel(entry)}: {entry.reason}
                </p>
              )}
              <div className="space-y-0.5">
                {Object.entries(entry.fields || {}).map(([fieldKey, oldValue]) => (
                  <HistoryFieldLine key={fieldKey} fieldKey={fieldKey} oldValue={oldValue} entry={entry} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** 펼친 줄 맨 위 — 설계서 띠 (개발번호 · EZ-TEX · 바이어 · 편직 · 염색 · 후가공 · 아이템화 · 변경 이력) / 설계서 없음 안내 */
export const FabricSheetStrip = ({ row, knitAlarm = '', onOpenSheet, onMakeSheet }) => {
  const { sheet } = row;
  if (!sheet) {
    return (
      <div className="bg-white border border-dashed border-slate-300 rounded-xl px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-extrabold text-slate-600 inline-flex items-center gap-1"><Calculator className="w-3.5 h-3.5 text-slate-500" /> 설계서 없음</span>
        <span className="text-[11px] text-slate-500">원가만 등록한 원단이에요 — ✎ 또는 [설계서 만들기]를 누르면 이 원단 값으로 설계서 창이 열려요. 저장하면 설계서가 생겨 연결돼요 (편직 · 염가공 칸은 그 창에서).</span>
        {onMakeSheet && (
          <button type="button" onClick={stop(() => onMakeSheet(row.f))}
            className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-2.5 py-1 rounded-lg shadow-sm">
            <Plus className="w-3.5 h-3.5" /> 설계서 만들기
          </button>
        )}
      </div>
    );
  }
  const knit = [sheet.knitting?.factory, sheet.knitting?.structure, sheetKnitText(sheet)].filter(Boolean).join(' · ');
  const articled = String(sheet.stageEnteredAt?.articled || '').slice(0, 10);
  return (
    <div className="bg-white border border-indigo-200 rounded-xl px-3 py-2 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-xs font-extrabold text-indigo-800 inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> 설계서</span>
        <Field label="개발번호"><span className="font-mono">{row.devNo || '자체 설계'}</span></Field>
        {sheet.eztexOrderNo && <Field label="EZ-TEX"><span className="font-mono">{sheet.eztexOrderNo}</span></Field>}
        {row.buyer && <Field label="바이어">{row.buyer}</Field>}
        <Field label="편직">{knit || '-'}</Field>
        <Field label="염색">{sheet.dyeing?.factory || '-'}</Field>
        {sheet.finishing?.type && <Field label="후가공">{sheet.finishing.type}</Field>}
        {articled && <Field label="아이템화"><span className="font-mono">{articled}</span></Field>}
        {knitAlarm && <span title={knitAlarm} className="text-[11px] font-extrabold px-1.5 py-px rounded bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">⚠ 기계 현황에 없음</span>}
        <button type="button" onClick={stop(() => onOpenSheet?.(sheet))}
          className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-lg">
          <FileText className="w-3.5 h-3.5" /> 설계서 열기
        </button>
      </div>
      <SheetHistory history={sheet.changeHistory} />
    </div>
  );
};

/** [+ 새 원단 ▾] — 설계서로 시작 / 아이템으로 바로 등록 (생산 현황 [+ 오더 추가 ▾]와 같은 모양 — PopoverShell)
 *  둘 다 설계서 창 (2026-12-18 — 예전 '설계 없이 등록'(원가 계산기)은 없앰) */
const NEW_FABRIC_KINDS = [
  {
    key: 'sheet', icon: FileText, label: '설계서로 시작', tone: 'text-indigo-700',
    desc: '개발 흐름(설계서 → 샘플 → 아이템화). 아이템화하면 이 목록에 들어와요 (그 전엔 개발/설계 현황에 보여요).',
  },
  {
    key: 'item', icon: Calculator, label: '아이템으로 바로 등록', tone: 'text-blue-700',
    desc: '샘플 없이 바로 아이템 — 설계서 창(아이템화 단계)에서 Article · 원단명 · 폭 · GSM · 원사 · 단가를 넣고 저장하면 이 목록에 바로 들어와요.',
  },
];

export const NewFabricMenu = ({ onStartSheet, onStartItem }) => {
  const [anchorRect, setAnchorRect] = useState(null);
  const pick = (key) => {
    setAnchorRect(null);
    if (key === 'sheet') onStartSheet?.();
    else onStartItem?.();
  };
  return (
    <>
      <button
        type="button"
        onClick={e => setAnchorRect(e.currentTarget.getBoundingClientRect())}
        aria-haspopup="menu"
        aria-expanded={!!anchorRect}
        className="h-9 bg-blue-600 text-white px-4 rounded-lg hover:bg-blue-700 flex items-center justify-center gap-1.5 text-sm font-bold shadow-sm shrink-0 transition-colors"
      >
        <Plus className="w-4 h-4" /> 새 원단 <ChevronDown className="w-4 h-4 opacity-80" />
      </button>
      {anchorRect && (
        <PopoverShell anchorRect={anchorRect} width={320} title="어떻게 등록할까요?" subtitle="둘 다 설계서 창에서 써요 (설계서 · 단가 · 정보 탭)" onClose={() => setAnchorRect(null)}>
          <div className="p-1.5 space-y-1" role="menu">
            {NEW_FABRIC_KINDS.map((k, i) => (
              <button
                key={k.key}
                type="button"
                role="menuitem"
                data-autofocus={i === 0 ? '' : undefined}
                onClick={() => pick(k.key)}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 focus:bg-slate-100 outline-none transition-colors"
              >
                <div className={`flex items-center gap-1.5 text-sm font-extrabold ${k.tone}`}><k.icon className="w-4 h-4" /> {k.label}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{k.desc}</div>
              </button>
            ))}
          </div>
        </PopoverShell>
      )}
    </>
  );
};
