// ============================================================
// 현황표 칸 한 줄 모양 (대표님 요청 2026-12-20 엑셀 정리표 ⑨ '완료 · 진행중 위치가 제각각 → 통일' — 예: 'LOT 1 | 완료')
// ------------------------------------------------------------
// - CellLine: 왼쪽 = 무엇(외주처 · 사종 · LOT · 성적서/브랜드 · 출고 날짜 · kg) / 오른쪽 끝 = 상태(드롭다운 · 칩 · 체크 · '안 함')
// - CellSub : 그 아래 줄 — 날짜 · 숫자 · bal. · 메모 (10px — 9px 는 새로 안 씀, docs/terminology.md §5)
// - 모든 공정 칸(원사 · 공정 · 생지출고 · 염가공 LOT · 컨펌 · 성적서 · 외관검사 · 출고 · 마무리)이 이 모양 하나로
//   → 새 칸을 만들 때도 이것을 써서 상태가 늘 같은 자리(오른쪽 끝)에 오게
// - BalText: bal.(실적 − 목표 — orderModel.getBalance) 글자 'bal. −120kg' / 'bal. +7.8kg OVER' / 딱 맞으면 evenText
//   (현황표 LOT · 생지출고 칸 · 상세창 공용 — 색은 BAL_STATES)
// ============================================================
import { BAL_STATES } from '../../../constants/production';
import { describeBalance } from '../../../utils/orderModel';
import { fmtKg } from '../../../utils/orderCalculations';

export const BalText = ({ bal, evenText = '0', unit = 'kg', title, prefix = 'bal.', className = '' }) => {
  if (!bal) return null;
  const even = bal.state === 'even';
  return (
    <span className={`font-bold ${BAL_STATES[bal.state]?.text || ''} ${className}`} title={title}>
      {!even && prefix && <span className="mr-0.5 font-bold text-slate-500">{prefix}</span>}
      <span className="font-mono">{describeBalance(bal, { unit, evenText })}</span>
    </span>
  );
};

// 생지 출고 bal. (출고 kg − 생지kg — orderModel.getGreigeBalance) 'bal. −12.3kg (예상 포함 −2kg)'
//  체크한 출고만 셈 · 체크 안 한 줄(예상)까지 더한 값은 괄호 — 현황표 생지출고 칸 · 상세창 생지 출고 상자 공용 (2026-12-20 ⑧)
export const GreigeBalText = ({ bal, className = '' }) => {
  if (!bal || (!bal.done && !bal.planned)) return null;
  const b = bal.done || bal.planned;
  const title = [
    `생지 ${fmtKg(b.target)}kg`,
    bal.done ? `출고 체크 ${fmtKg(bal.done.actual)}kg` : '',
    bal.planned ? `예상 줄까지 ${fmtKg(bal.planned.actual)}kg` : '',
  ].filter(Boolean).join(' · ') + ' — bal. = 출고 − 생지 (모자라면 −, 넘치면 + OVER)';
  const planned = bal.planned ? describeBalance(bal.planned, { evenText: '0' }) : '';
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-1 ${className}`} title={title}>
      {bal.done && <BalText bal={bal.done} evenText="bal. 0" />}
      {bal.planned && (
        <span className="text-slate-500">{bal.done ? `(예상 포함 ${planned})` : `bal. 예상 ${planned}`}</span>
      )}
    </span>
  );
};

export const CellLine = ({ left = null, right = null, title, className = '' }) => (
  <div className={`flex items-center gap-1 min-w-0 ${className}`} title={title}>
    <div className="min-w-0 flex-1 flex items-center gap-1">{left}</div>
    {right !== null && right !== false && right !== undefined && (
      <div className="shrink-0 flex items-center gap-1">{right}</div>
    )}
  </div>
);

// 아래 줄 — mono = 날짜 · 숫자 (font-mono)
export const CellSub = ({ children, mono = false, title, className = '' }) => (
  <div className={`text-[10px] leading-tight ${mono ? 'font-mono' : ''} ${className}`} title={title}>
    {children}
  </div>
);

export default CellLine;
