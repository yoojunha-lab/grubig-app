import React from 'react';
import { num } from '../../utils/helpers';
import { SMALL_LOT_BASE_QTY } from '../../constants/costing';
import { GREIGE_RUNNING_HELP } from '../../constants/quote';

// ============================================================
// 원단 MOQ(총수량) · MCQ(컬러당) 직접 넣는 칸 — 비우면 자동 (원가 엔진 calc.smallLot · calc.mcq)
//  설계서 '단가' 탭 · 가설계서가 같이 씀 (2026-12-13 — 예전엔 원가 계산기에만 있었음, 원가 계산기는 2026-12-18 설계서로 합침.
//  원단 관리 · 설계서 보관함을 합치면서 설계서 있는 원단은 설계서 창 하나로 고침 → 설계서에도 같은 칸)
//  견적서(내수·수출) · 가견적서 · 원단 목록 · 원가 표 소량 견적 칸이 같은 값
//
//  moqYd · mcqYd: 칸 값 ('' = 자동) · onChange(name, value) · calc: 원가 엔진 결과 · compact: 설계서 A4 (한 줄)
//  생지 러닝 아이템(calc.smallLot.greigeRunning — 원단 관리 [생지 러닝] 체크, 2026-12-13 7차): MOQ 칸 대신 'MOQ 없음' 글자
//   (여기서는 못 바꿈 — 원단 관리 목록 MOQ · MCQ 칸에서. 적어 둔 MOQ 값은 남지만 안 씀)
// ============================================================

const RUNNING_MOQ_TEXT = '생지 러닝 — MOQ 없음 (원단 관리에서 바꿔요)';
const RUNNING_MOQ_HINT = `${GREIGE_RUNNING_HELP}. 원단 관리 목록 MOQ · MCQ 칸의 [생지 러닝] 체크로 켜고 꺼요`;

/** 자동값 · 경고 — 두 모양이 같이 씀 */
const lotInfoOf = (calc, moqYd, mcqYd) => {
  const mcqInfo = calc?.mcq || null;
  const mcqGYd = Number(calc?.effectiveGYd) || 0;
  const dyeMinKg = Number(calc?.smallLot?.dye?.minKg) || 0;
  const moqAutoYd = Number(calc?.smallLot?.moqAutoYd) || 0;
  const moqManual = Math.round(Number(moqYd)) || 0;
  const mcqManual = Math.round(Number(mcqYd)) || 0;
  const warnings = [];
  if (moqManual > SMALL_LOT_BASE_QTY) warnings.push(`MOQ는 ${num(SMALL_LOT_BASE_QTY)}YD까지예요 — ${num(SMALL_LOT_BASE_QTY)}YD부터는 기본 단가라 ${num(SMALL_LOT_BASE_QTY)}YD로 계산해요`);
  if (moqManual > 0 && moqAutoYd > 0 && moqManual < moqAutoYd) warnings.push(`MOQ가 자동 ${num(moqAutoYd)}YD보다 작아요 — 그 사이 수량의 편직·운임 차이는 그루빅 부담`);
  if (mcqManual > 0 && mcqInfo && mcqManual < mcqInfo.autoYd) warnings.push(`MCQ가 자동 ${num(mcqInfo.autoYd)}YD보다 작아요 — 그 사이 컬러는 염색 최소 청구분을 그루빅 부담`);
  return {
    mcqInfo, mcqGYd, dyeMinKg, moqAutoYd,
    mcqRawYd: mcqGYd > 0 && dyeMinKg > 0 ? (dyeMinKg * 1000) / mcqGYd : 0,   // 100kg가 되는 정확한 YD (올림 전)
    warnings,
  };
};

export const FabricLotQtyInputs = ({ moqYd, mcqYd, onChange, calc, compact = false }) => {
  const running = calc?.smallLot?.greigeRunning === true;
  const info = lotInfoOf(calc, running ? '' : moqYd, mcqYd);
  const moqHint = `비우면 자동 ${info.moqAutoYd > 0 ? `${num(info.moqAutoYd)} YD` : '—'} — 생지 로트 기준 (편직 정액·편직 LOSS가 차는 수량, 300·500·700·1,000YD 중). 이보다 적으면 MOQ 서차지`;
  const mcqHint = `비우면 자동 ${info.mcqInfo ? `${num(info.mcqInfo.autoYd)} YD` : '—'} — ${num(info.dyeMinKg || 100)}kg 기준`
    + (info.mcqRawYd > 0 ? ` (한 컬러 완성 ${num(info.dyeMinKg)}kg ≈ ${num(Math.round(info.mcqRawYd))} YD · G/YD ${num(info.mcqGYd)})` : '')
    + ', 100YD 단위 올림 · 최소 300YD. 이보다 적으면 MCQ 서차지';
  const set = (name) => (e) => onChange?.(name, e.target.value);

  // 설계서 (A4 촘촘한 모양) — 한 줄. 설명은 마우스를 올리면
  if (compact) {
    const inCls = 'w-20 text-right bg-white border border-slate-300 rounded px-1 py-0.5 text-[11px] font-mono font-bold outline-none focus:ring-1 ring-blue-400';
    return (
      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-[11px]">
        {running ? (
          <span className="flex items-center gap-1" title={RUNNING_MOQ_HINT}>
            <span className="font-extrabold text-teal-700">원단 MOQ</span>
            <span className="font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded px-1.5 py-0.5">{RUNNING_MOQ_TEXT}</span>
          </span>
        ) : (
          <label className="flex items-center gap-1" title={moqHint}>
            <span className="font-extrabold text-teal-700">원단 MOQ</span>
            <input type="number" min="0" max={SMALL_LOT_BASE_QTY} value={moqYd || ''} onChange={set('moqYd')}
              placeholder={info.moqAutoYd > 0 ? `자동 ${num(info.moqAutoYd)}` : '자동'} className={`${inCls} text-teal-700`} />
            <span className="text-slate-500">YD</span>
          </label>
        )}
        <label className="flex items-center gap-1" title={mcqHint}>
          <span className="font-extrabold text-orange-600">MCQ</span>
          <input type="number" min="0" value={mcqYd || ''} onChange={set('mcqYd')}
            placeholder={info.mcqInfo ? `자동 ${num(info.mcqInfo.autoYd)}` : '자동'} className={`${inCls} text-orange-700`} />
          <span className="text-slate-500">YD/컬러</span>
        </label>
        <span className="text-[10px] text-slate-500">비우면 자동 — 견적서 서차지 기준</span>
        {info.warnings.map(w => <span key={w} className="basis-full text-[10px] font-bold text-amber-700">{w}</span>)}
      </div>
    );
  }

  // 넓은 모양 — 두 칸 + 설명 (예전 원가 계산기 모양 — 지금은 안 씀, compact 만 씀)
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="col-span-1">
        <label className="block text-xs font-bold text-teal-700 mb-1">
          MOQ <span className="text-[10px] text-teal-500 font-normal">(원단 총수량 · YD)</span>
        </label>
        {running ? (
          <>
            <div className="w-full bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 text-right font-bold text-teal-800">{RUNNING_MOQ_TEXT}</div>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">{RUNNING_MOQ_HINT}</p>
          </>
        ) : (
          <>
            <input
              type="number"
              name="moqYd"
              min="0"
              max={SMALL_LOT_BASE_QTY}
              value={moqYd || ''}
              onChange={set('moqYd')}
              placeholder={info.moqAutoYd > 0 ? `자동: ${num(info.moqAutoYd)} YD` : '비워두면 자동'}
              className="w-full bg-teal-50 border border-teal-100 rounded-lg px-3 py-2 text-right font-bold text-teal-700 focus:ring-2 focus:ring-teal-500 outline-none transition-shadow"
            />
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">{moqHint}</p>
          </>
        )}
      </div>
      <div className="col-span-1">
        <label className="block text-xs font-bold text-orange-600 mb-1">
          MCQ <span className="text-[10px] text-orange-400 font-normal">(컬러당 · YD)</span>
        </label>
        <input
          type="number"
          name="mcqYd"
          value={mcqYd || ''}
          onChange={set('mcqYd')}
          placeholder={info.mcqInfo ? `자동: ${num(info.mcqInfo.autoYd)} YD` : '비워두면 자동'}
          className="w-full bg-orange-50 border border-orange-100 rounded-lg px-3 py-2 text-right font-bold text-orange-700 focus:ring-2 focus:ring-orange-500 outline-none transition-shadow"
        />
        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{mcqHint}</p>
      </div>
      {info.warnings.length > 0 && (
        <div className="sm:col-span-2 space-y-0.5">
          {info.warnings.map(w => <p key={w} className="text-[11px] font-bold text-amber-700">{w}</p>)}
        </div>
      )}
    </div>
  );
};
