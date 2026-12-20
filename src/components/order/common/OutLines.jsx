import React from 'react';
import { Trash2 } from 'lucide-react';
import { DONE_TONE, OUT_ACCENTS } from '../../../constants/production';
import { fmtKg, shortDate } from '../../../utils/orderCalculations';
import { CellLine, CellSub } from './CellLine';

// ============================================================
// 출고 줄 공용 부품 — 생지 출고 · 출고(검사소) 같은 모양 (대표님 결정 2026-12-20 엑셀 정리표 3차 ④ '생지 출고 창과 같은 모양')
// ------------------------------------------------------------
// - OutEditRows : 입력 창 줄 — 차수 · 날짜 · 전체/부분 · 수량(kg / yd) · [출고] 체크 · 🗑 + 메모 (생지 출고 창 · 출고 창)
// - OutCellLines: 현황표 칸 줄 — '10/1 111.7kg 메모 ……… [부분] ☐' (상태 = 오른쪽 끝 — 2026-12-20 ⑨)
// - OutCheckList: 상세창 줄 — '☐ [부분] 10/1 111.7kg 메모' (체크 = 바로 저장)
// - 색은 constants OUT_ACCENTS (생지 = 연두 · 출고 = 파랑), 종류 목록은 constants GREIGE_OUT_KINDS · SHIP_OUT_KINDS
// ============================================================

const INPUT_CLS = 'w-full min-w-0 px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400/60 focus:border-teal-400';

/**
 * 입력 창 줄 목록
 *  rows: [{ id, date, kind, qty(글자), memo, done, auto? }] · kinds: 종류 목록 · unit: 'kg' | 'yd' · accent: OUT_ACCENTS 키
 *  onUpdate(id, patch) · onToggleDone(id, done) · onRemove(id) · badOf(text) → 수량 칸 빨강 · word: '출고' (체크 글자)
 *  autoNote: 자동으로 만든 줄 설명 (예: '외관검사 LOT 모두 출고완료로 자동 체크') — row.auto 가 있으면 줄 위에
 */
export const OutEditRows = ({ rows, kinds, unit, accent = 'greige', onUpdate, onToggleDone, onRemove, badOf, word = '출고', autoNote = '' }) => {
  const tone = OUT_ACCENTS[accent] || OUT_ACCENTS.greige;
  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => {
        const partial = r.kind === 'partial';
        return (
          <div key={r.id} className={`rounded-lg border p-2 space-y-1.5 ${r.done ? tone.row : 'border-slate-200 bg-white'}`}>
            {r.auto && autoNote && (
              <p className="text-[10px] font-bold text-slate-500">{autoNote}</p>
            )}
            <div className="grid grid-cols-[28px_128px_1fr_92px_auto_auto] items-center gap-1.5">
              <span className={`text-[11px] font-extrabold ${tone.no}`}>{i + 1}차</span>
              <input
                type="date"
                value={r.date}
                onChange={e => onUpdate(r.id, { date: e.target.value })}
                aria-label={`${i + 1}차 ${word}일`}
                className={INPUT_CLS}
              />
              <div className="flex rounded-lg border border-slate-300 overflow-hidden" role="radiogroup" aria-label={`${i + 1}차 전체/부분`}>
                {kinds.map(k => {
                  const active = r.kind === k.key;
                  return (
                    <button
                      key={k.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onUpdate(r.id, { kind: k.key })}
                      className={`flex-1 px-2 py-1 text-[11px] font-bold transition-colors ${active ? `${k.cls} border-0` : 'bg-white text-slate-400 hover:text-slate-600'}`}
                    >
                      {k.short}
                    </button>
                  );
                })}
              </div>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  value={r.qty}
                  onChange={e => onUpdate(r.id, { qty: e.target.value })}
                  placeholder={unit}
                  aria-label={`${i + 1}차 ${word} ${unit}`}
                  className={`${INPUT_CLS} pr-6 text-right font-mono ${badOf?.(r.qty) ? '!border-red-400 bg-red-50' : ''}`}
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 pointer-events-none">{unit}</span>
              </div>
              <label className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-bold text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={!!r.done}
                  onChange={e => onToggleDone(r.id, e.target.checked)}
                  className={`w-3.5 h-3.5 ${tone.check}`}
                />
                {word}
              </label>
              <button
                type="button"
                onClick={() => onRemove(r.id)}
                className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                title={`${i + 1}차 ${word} 지우기`}
                aria-label={`${i + 1}차 ${word} 지우기`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={r.memo}
              onChange={e => onUpdate(r.id, { memo: e.target.value })}
              placeholder={partial ? '어떤 분인지 (예: LOT1·2분, 롤 12개)' : '메모 (선택)'}
              aria-label={`${i + 1}차 ${word} 메모`}
              className={`${INPUT_CLS} ${partial && !String(r.memo || '').trim() ? 'border-amber-300 bg-amber-50/40' : ''}`}
            />
          </div>
        );
      })}
    </div>
  );
};

/**
 * 현황표 칸 줄 목록 — 출고마다 한 줄 '10/1 111.7kg 메모 ……… [부분] ☐'
 *  entries: 저장된 줄 · qtyKey: 'kg' | 'yd' (줄의 수량 칸 이름 = 단위) · onDone(id, done) — 체크 = 바로 저장 (날짜가 비었으면 오늘)
 */
export const OutCellLines = ({ entries, kinds, qtyKey = 'kg', accent = 'greige', onDone, max = 3 }) => {
  const shown = entries.slice(0, max);
  const tone = OUT_ACCENTS[accent] || OUT_ACCENTS.greige;
  return (
    <div className="space-y-0.5">
      {shown.map(g => {
        const kind = kinds.find(k => k.key === g.kind) || kinds[0];
        const qty = g[qtyKey];
        return (
          <CellLine
            key={g.id}
            title={`${kind.label} ${g.date || '날짜 미입력'}${qty ? ` ${fmtKg(qty)}${qtyKey}` : ''}${g.memo ? ` — ${g.memo}` : ''}${g.done ? ' (출고 체크)' : ' (예상 — 아직 체크 안 함)'}${g.auto ? ' · 외관검사 출고완료로 자동 체크' : ''}`}
            left={(
              <>
                <span className={`shrink-0 font-mono text-[10px] ${g.date ? '' : 'text-slate-400'}`}>{g.date ? shortDate(g.date) : '날짜?'}</span>
                {qty ? <span className="shrink-0 font-mono text-[10px] opacity-80">{fmtKg(qty)}{qtyKey}</span> : null}
                {g.memo && <span className="min-w-0 truncate text-[10px] opacity-70">{g.memo}</span>}
              </>
            )}
            right={(
              <>
                <span className={`px-1 rounded border text-[10px] font-bold ${g.done ? DONE_TONE.chip : kind.cls}`}>{kind.short}</span>
                <input
                  type="checkbox"
                  checked={!!g.done}
                  tabIndex={-1}
                  onClick={e => e.stopPropagation()}
                  onChange={e => onDone(g.id, e.target.checked)}
                  className={`w-3 h-3 shrink-0 ${tone.check} cursor-pointer`}
                  title="출고 체크 (바로 저장 — 날짜가 비었으면 오늘)"
                  aria-label={`${kind.label} 체크`}
                />
              </>
            )}
          />
        );
      })}
      {entries.length > shown.length && <CellSub className="opacity-70">+{entries.length - shown.length}건 더</CellSub>}
    </div>
  );
};

/**
 * 상세창 줄 목록 — '☐ [부분] 10/1 111.7kg 메모' (생지 출고 · 후염 오더 전체 생지 출고 · 출고 — 체크 = 바로 저장)
 */
export const OutCheckList = ({ entries, kinds, qtyKey = 'kg', accent = 'greige', onDone }) => {
  const tone = OUT_ACCENTS[accent] || OUT_ACCENTS.greige;
  return (
    <div className="mt-1 space-y-1">
      {entries.map(g => {
        const kind = kinds.find(k => k.key === g.kind) || kinds[0];
        const qty = g[qtyKey];
        return (
          <label key={g.id} className="flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={!!g.done}
              onChange={e => onDone(g.id, e.target.checked)}
              className={`w-4 h-4 ${tone.check}`}
            />
            <span className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-bold ${kind.cls}`}>{kind.short}</span>
            <span className="shrink-0 font-mono">{g.date ? shortDate(g.date) : '날짜?'}</span>
            {qty ? <span className="shrink-0 font-mono text-[11px] text-slate-500">{fmtKg(qty)}{qtyKey}</span> : null}
            {!g.done && <span className="shrink-0 text-[10px] text-slate-400">예상</span>}
            {g.memo && <span className="min-w-0 truncate text-[11px] text-slate-500">{g.memo}</span>}
          </label>
        );
      })}
    </div>
  );
};

export default OutEditRows;

/**
 * 입력 창 아래 합계 줄 — '출고 400yd · 예상 포함 750yd · 오더 700yd  bal. −300yd …' (생지 출고 · 출고 같은 글자 — 2026-12-20 검토)
 *  체크한 출고와 예상(체크 안 한 줄)까지 더한 값을 따로 — 예전 '출고 YD 합계 750yd'는 아직 안 나간 것까지라 헷갈렸음
 *  done: 체크한 수량 합계 · total: 적어 둔 수량 합계(예상 포함) · target: { label, value } (오더 YD · 생지kg)
 *  missingTarget: 목표가 없을 때 글자 · children: bal. 글자 (ShipBalText · GreigeBalText)
 */
export const OutTotals = ({ done, total, unit, target = null, missingTarget = '', children }) => {
  if (!total && !target?.value) return null;
  const planned = !!total && total !== done;
  return (
    <p className="text-[11px] text-slate-600">
      {done
        ? <>출고 <b className="font-mono">{fmtKg(done)}{unit}</b></>
        : total ? '아직 체크한 출고 없음' : `출고 ${unit === 'kg' ? 'kg' : 'YD'} 미입력`}
      {planned ? <span className="text-slate-500"> · 예상 포함 <span className="font-mono">{fmtKg(total)}{unit}</span></span> : null}
      {target?.value
        ? <span className="text-slate-500"> · {target.label} <span className="font-mono">{fmtKg(target.value)}{unit}</span></span>
        : missingTarget ? <span className="text-slate-400"> · {missingTarget}</span> : null}
      {children}
    </p>
  );
};
