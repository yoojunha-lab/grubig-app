import React from 'react';
import { num } from '../../utils/helpers';
import { SMALL_LOT_BASE_QTY } from '../../constants/costing';
import { GREIGE_RUNNING_HELP, GREIGE_RUNNING_START_QTY } from '../../constants/quote';
import { greigeRunningLogText } from './fabricRowModel';
import { AUTO_BORDER, AUTO_FILL, AUTO_GAP_TEXT, AUTO_LABEL_PILL, autoFillOn, autoGapText } from '../common/autoCellStyle';

// ============================================================
// 원단 MOQ(총수량) · MCQ(컬러당) 직접 넣는 칸 — 비우면 자동 (원가 엔진 calc.smallLot · calc.mcq)
//  설계서 '단가' 탭 · 고객 상담 원단기타견적 창이 같이 씀 (2026-12-13 — 원가 계산기는 2026-12-18 설계서로 합침)
//  견적서(내수·수출) · 가견적서 · 원단 목록 · 원가 표 소량 견적 칸이 같은 값
//
//  moqYd · mcqYd: 칸 값 ('' = 자동) · onChange(name, value) · calc: 원가 엔진 결과
//  생지 러닝 아이템 (2026-12-13 7차): MOQ 칸 대신 'MOQ 없음' 글자 (적어 둔 MOQ 값은 남지만 안 씀)
//   [생지 러닝 아이템] 체크는 여기 한 곳 — 설계서 '단가' 탭 (2026-12-18 대표님 '설계서 안에서만 선택').
//   greigeRunning: 체크 값 · onToggleGreigeRunning(켬/끔): 없으면 체크 칸 없음 · runningLog: 원단의 마지막 켬/끔 기록
//   설계서를 저장하면 원단으로 같이 넘어가요 (costFields.ITEM_COST_SYNC_KEYS) — 원단 관리 목록은 배지만
//  모양 (2026-12-18): CostBreakdownTable 왼쪽 '바꾸는 칸' 아래 — 칸 이름 위 · 값 아래 (위 ① 칸과 같은 모양)
// ============================================================

/** 자동값 · 경고 */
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

export const FabricLotQtyInputs = ({ moqYd, mcqYd, onChange, calc, greigeRunning, onToggleGreigeRunning, runningLog = null }) => {
  const running = greigeRunning ?? (calc?.smallLot?.greigeRunning === true);
  const info = lotInfoOf(calc, running ? '' : moqYd, mcqYd);
  const moqHint = `비우면 자동 ${info.moqAutoYd > 0 ? `${num(info.moqAutoYd)} YD` : '—'} — 생지 로트 기준 (편직 정액·편직 LOSS가 차는 수량, 300·500·700·1,000YD 중). 이보다 적으면 MOQ 서차지`;
  const mcqHint = `비우면 자동 ${info.mcqInfo ? `${num(info.mcqInfo.autoYd)} YD` : '—'} — ${num(info.dyeMinKg || 100)}kg 기준`
    + (info.mcqRawYd > 0 ? ` (한 컬러 완성 ${num(info.dyeMinKg)}kg ≈ ${num(Math.round(info.mcqRawYd))} YD · G/YD ${num(info.mcqGYd)})` : '')
    + ', 100YD 단위 올림 · 최소 300YD. 이보다 적으면 MCQ 서차지';
  const set = (name) => (e) => onChange?.(name, e.target.value);
  const logText = greigeRunningLogText(runningLog);

  const lbl = 'block text-[11px] font-bold mb-0.5';
  const inCls = 'w-full h-[26px] text-right border rounded px-1.5 text-xs font-mono font-bold outline-none focus:ring-1 ring-blue-400';
  // 자동 계산 칸 (2026-12-20 — ERP 전체 common/autoCellStyle): 비면 하늘색 '= 1,000' (자동 값을 써요) · 적으면 흰 칸
  //  적은 값이 자동과 3% 넘게 다르면 칸 이름 줄 오른쪽에 '자동 1,000'
  const autoCls = (value, autoYd) => (autoFillOn(value || '', autoYd > 0 ? autoYd : '') ? `${AUTO_BORDER} ${AUTO_FILL}` : 'bg-white border-slate-300 placeholder:font-normal');
  const moqAuto = info.moqAutoYd > 0 ? info.moqAutoYd : 0;
  const mcqAuto = info.mcqInfo?.autoYd > 0 ? info.mcqInfo.autoYd : 0;
  const moqGap = moqAuto ? autoGapText(moqYd || '', moqAuto, num(moqAuto)) : '';
  const mcqGap = mcqAuto ? autoGapText(mcqYd || '', mcqAuto, num(mcqAuto)) : '';
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-extrabold text-slate-600">원단 MOQ · MCQ <span className="font-semibold text-slate-500">— 비우면 자동 · 견적서 서차지 기준</span></div>
      <div className="grid grid-cols-2 gap-2">
        <div title={running ? GREIGE_RUNNING_HELP : moqHint}>
          {/* 칸 이름 = 파랑 띠 (자동으로 나오는 칸 — 생지 러닝이면 MOQ 없음이라 그대로) */}
          <span className={`${lbl} ${running ? 'text-teal-700' : ''} flex items-baseline justify-between gap-1`}><span className={running ? '' : AUTO_LABEL_PILL}>원단 MOQ (총수량 · YD)</span>{!running && moqGap && <span className={AUTO_GAP_TEXT}>{moqGap}</span>}</span>
          {running ? (
            <div className="w-full h-[26px] flex items-center justify-center bg-teal-50 border border-teal-200 rounded px-1.5 text-xs font-bold text-teal-800">없음 — 생지 러닝</div>
          ) : (
            <input type="number" min="0" max={SMALL_LOT_BASE_QTY} value={moqYd || ''} onChange={set('moqYd')} aria-label="원단 MOQ (총수량 · YD)"
              placeholder={moqAuto ? `= ${num(moqAuto)}` : '자동'} className={`${inCls} text-teal-700 ${autoCls(moqYd, moqAuto)}`} />
          )}
        </div>
        <div title={mcqHint}>
          <span className={`${lbl} flex items-baseline justify-between gap-1`}><span className={AUTO_LABEL_PILL}>MCQ (컬러당 · YD)</span>{mcqGap && <span className={AUTO_GAP_TEXT}>{mcqGap}</span>}</span>
          <input type="number" min="0" value={mcqYd || ''} onChange={set('mcqYd')} aria-label="MCQ (컬러당 · YD)"
            placeholder={mcqAuto ? `= ${num(mcqAuto)}` : '자동'} className={`${inCls} text-orange-700 ${autoCls(mcqYd, mcqAuto)}`} />
        </div>
      </div>

      {/* [생지 러닝 아이템] 체크 — 아이템 값은 설계서 단가 탭에서만 (원단기타견적은 그 견적에만) */}
      {onToggleGreigeRunning && (
        <label className={`flex items-start gap-1.5 rounded border px-2 py-1 cursor-pointer select-none ${running ? 'bg-teal-50 border-teal-300' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
          title={`${GREIGE_RUNNING_HELP}${logText ? `\n마지막: ${logText}` : ''}`}>
          <input type="checkbox" checked={running} onChange={e => onToggleGreigeRunning(e.target.checked)} className="mt-0.5 accent-teal-600" />
          <span className="text-[11px] leading-snug">
            <b className={running ? 'text-teal-800' : 'text-slate-700'}>생지 러닝 아이템</b>
            <span className="text-slate-500"> — MOQ 없음 · 수량 상관없이 {num(GREIGE_RUNNING_START_QTY)}YD 단가 · MCQ 서차지만</span>
            {logText && <span className="block text-[11px] text-slate-500">원단 마지막: {logText}</span>}
          </span>
        </label>
      )}
      {info.warnings.map(w => <p key={w} className="text-[11px] font-bold text-amber-700">{w}</p>)}
    </div>
  );
};
