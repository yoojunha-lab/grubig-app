import React from 'react';
import { Printer } from 'lucide-react';
import { COUNT_UNITS, countTriple, countLabelOf, formatCount } from '../../utils/yarnCount';
import { AUTO_BORDER, AUTO_FILL, isBlankValue } from '../common/autoCellStyle';

// ============================================================
// 분석표 공용 작은 부품 — 번수 칸 · 번수 뜻 줄 · 인쇄 고르기 · 의뢰 표시 (작성 창 · 설계안 · 설계서 옆 칸 · 보관함)
//  번수 읽기 · 바꾸기는 utils/yarnCount (D · Nm · Ne · tex · dtex)
// ============================================================

/** 단위 고르기 — '' = 글자에서 읽음 (단위를 안 쓴 번수만 이 단위로) */
export const UnitSelect = ({ value, onChange, title, className = '', autoLabel = '단위' }) => (
  <select value={value || ''} onChange={e => onChange(e.target.value)} title={title || '번수에 단위를 안 썼을 때 쓸 단위 — 150D · 2/48Nm · 30수처럼 쓰면 글자에서 읽어요'}
    className={`shrink-0 h-7 text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded px-1 outline-none focus:ring-1 ring-blue-400 cursor-pointer ${className}`}>
    <option value="">{autoLabel}</option>
    {COUNT_UNITS.map(u => <option key={u.key} value={u.key} title={u.help}>{u.label}</option>)}
  </select>
);

/**
 * 번수 뜻 한 줄 — '2합 48Nm → 24Nm = 375D' + 'D · Nm · Ne' / 못 읽으면 빨간 글자
 *  뜻 글자는 합사 · 필라멘트 · 합 수 확인일 때만 — '75D' · '30수' · '1/60Nm'처럼 홑실이면 'D · Nm · Ne' 한 줄만 (같은 글자 두 번 안 찍게)
 *  showTriple=false (좁은 칸): 뜻 글자가 있으면 그것만, 홑실이면 'D · Nm · Ne' (D 환산은 늘 보이게)
 *  (예전 조건은 parsed.source('unit' · 'default')에서 단위 글자를 찾아서 늘 틀렸음 — 2026-12-20 디버깅)
 */
export const CountMeaning = ({ parsed, className = '', showTriple = true }) => {
  if (!parsed || parsed.empty) return null;
  if (!parsed.ok) return <p className={`text-[10px] font-bold text-rose-600 leading-snug ${className}`}>{parsed.error}</p>;
  const plain = parsed.ply === 1 && !parsed.filament && !parsed.unsure;
  return (
    <p className={`text-[10px] text-slate-500 leading-snug ${className}`} title="읽은 뜻 — 틀리면 단위를 고르거나 150D · 2/48Nm · 30수처럼 써 주세요">
      {!plain && <span className="font-bold text-slate-600">{parsed.meaning}</span>}
      {parsed.unsure && <span className="ml-1 text-amber-600 font-bold">(합 수 확인)</span>}
      {(plain || showTriple) && <span className={`${plain ? '' : 'block'} font-mono`}>{countTriple(parsed.denier)}</span>}
    </p>
  );
};

// 번수 단위 배지 색 — 단위마다 늘 같은 색 (D 하늘 · Nm 보라 · Ne 초록 · dtex · tex 회색)
const UNIT_TONE = { D: 'bg-sky-50 text-sky-800 border-sky-200', Nm: 'bg-violet-50 text-violet-800 border-violet-200', Ne: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
const UNIT_NAME = { D: '데니어', Nm: '미터 번수 (메트릭)', Ne: "면 번수 ('수' · S)", dtex: '데시텍스', tex: '텍스' };

/** 번수 단위 배지 — 'Nm' · 'Ne' · 'D' (어느 번수인지 한눈에 — 대표님 2026-12-20 '번수에 Nm인지 Ne인지 써 줘') */
export const UnitBadge = ({ unit, className = '' }) => (unit ? (
  <span title={UNIT_NAME[unit] || unit}
    className={`inline-block px-1 py-px text-[10px] font-bold font-sans rounded border leading-none align-middle ${UNIT_TONE[unit] || 'bg-slate-50 text-slate-700 border-slate-200'} ${className}`}>
    {unit}
  </span>
) : null);

/**
 * 번수 보기 (읽기만) — 적은 글자 + 단위 배지 + '= 375D' (D가 아닐 때)
 *  '2/48' + 단위 Nm → '2/48Nm [Nm] = 375D' · '40수' → '40수 [Ne] = 133D' · 못 읽으면 적은 글자만
 */
export const CountLabel = ({ text, unit = '', className = '', showDenier = true, emptyText = '번수 없음' }) => {
  const l = countLabelOf(text, unit);
  if (!l.text) return <span className={`text-slate-400 font-sans font-normal ${className}`}>{emptyText}</span>;
  return (
    <span className={`font-mono ${className}`}>
      {l.text} <UnitBadge unit={l.unit} />
      {showDenier && l.parsed?.ok && l.unit !== 'D' && <span className="block text-[10px] font-normal text-slate-500">= {formatCount(l.parsed.denier, 'D')}</span>}
    </span>
  );
};

/** 번수 칸 — 글자 + 단위 고르기 (한 줄) */
//  auto: 비우면 계산한 번수를 쓰는 칸 (설계 번수 — 원사 이름에서 읽은 번수) — 비어 있으면 하늘색 (common/autoCellStyle, 2026-12-20)
export const CountInput = ({ value, unit, onChange, onUnitChange, placeholder = '예: 75D · 2/48Nm · 30수', autoLabel, inputClassName = '', auto = false }) => (
  <div className="flex items-center gap-1 min-w-0">
    <input value={value || ''} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      className={`min-w-0 flex-1 h-7 px-1.5 text-xs font-semibold font-mono border rounded outline-none focus:ring-1 ring-blue-400 ${auto && isBlankValue(value) ? `${AUTO_BORDER} ${AUTO_FILL}` : 'border-slate-200 placeholder-slate-400 placeholder:font-sans placeholder:font-normal'} ${inputClassName}`} />
    <UnitSelect value={unit} onChange={onUnitChange} autoLabel={autoLabel} />
  </div>
);

/**
 * 표 안 숫자 칸 (작은 칸)
 *  auto: 비우면 계산한 값을 쓰는 칸 — 비어 있으면 하늘색 (placeholder '= 14.28'이 진한 파랑 — 비워 두면 이 값을 써요, 적으면 흰 칸 · 적은 값)
 *   ERP 전체 같은 색 common/autoCellStyle (2026-12-20)
 */
export const NumCell = ({ value, onChange, placeholder = '', className = '', step = 'any', title, auto = false }) => (
  <input type="number" step={step} value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder={placeholder} title={title}
    className={`w-full h-7 px-1.5 text-xs font-semibold font-mono text-right border rounded outline-none focus:ring-1 ring-blue-400 ${auto && isBlankValue(value) ? `${AUTO_BORDER} ${AUTO_FILL}` : 'border-slate-200 placeholder-slate-400 placeholder:font-normal'} ${className}`} />
);

/** 표 안 글자 칸 (작은 칸) */
export const TextCell = ({ value, onChange, placeholder = '', className = '', title }) => (
  <input value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder={placeholder} title={title}
    className={`w-full h-7 px-1.5 text-xs font-semibold border border-slate-200 rounded outline-none focus:ring-1 ring-blue-400 placeholder-slate-400 placeholder:font-normal ${className}`} />
);

// 메뉴 높이 (두 줄) — 화면 아래가 모자라면 위로 펼침
const PRINT_MENU_H = 84;

/**
 * 인쇄 고르기 — 분석표만 / 설계안도 같이 (바뀐 설계안이 있을 때만 — swatchAnalysisModel.printablePlans)
 *  anchor: 누른 버튼 자리(getBoundingClientRect) — 주면 화면 기준으로 띄움 (스크롤 상자 안 목록에서 메뉴가 잘리지 않게 · 아래가 모자라면 위로)
 */
export const AnalysisPrintMenu = ({ onSelect, onClose, hasPlans, align = 'right', anchor = null }) => {
  const fixedStyle = anchor ? {
    position: 'fixed',
    right: Math.max(8, window.innerWidth - anchor.right),
    ...(anchor.bottom + 4 + PRINT_MENU_H > window.innerHeight
      ? { bottom: window.innerHeight - anchor.top + 4 }
      : { top: anchor.bottom + 4 }),
  } : undefined;
  return (
  <>
    <div className="fixed inset-0 z-40" onClick={onClose} />
    <div style={fixedStyle}
      className={`${anchor ? '' : `absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1`} z-50 w-48 bg-white border border-slate-200 rounded-lg shadow-xl py-1`}>
      <button type="button" onClick={() => { onClose(); onSelect({ withPlans: false }); }}
        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2">
        <Printer className="w-3.5 h-3.5 text-slate-500" /> 분석표만
      </button>
      <button type="button" disabled={!hasPlans} onClick={() => { onClose(); onSelect({ withPlans: true }); }}
        title={hasPlans ? '아래에 번수 바꿔보기 설계안까지 찍어요 (분석표와 달라진 설계안만)' : '분석표와 달라진 설계안이 없어요'}
        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:text-slate-400 disabled:hover:bg-white flex items-center gap-2">
        <Printer className="w-3.5 h-3.5 text-sky-600" /> 설계안도 같이
      </button>
    </div>
  </>
  );
};

/** 의뢰 표시 칩 — 'F-26D011 · 피플앤네이쳐' (의뢰가 Drop · 지워졌으면 같이 적음) / 의뢰 없음 = '참고 스와치' */
export const AnalysisDevChip = ({ analysis, devRequests, className = '' }) => {
  const dev = analysis?.devRequestId ? (devRequests || []).find(d => String(d.id) === String(analysis.devRequestId)) : null;
  if (!analysis?.devRequestId) {
    return <span className={`inline-flex items-center w-fit text-[10px] font-bold px-1.5 py-0.5 rounded border bg-slate-50 text-slate-500 border-slate-200 whitespace-nowrap ${className}`}>의뢰 없음</span>;
  }
  const no = dev?.devOrderNo || analysis.devOrderNo || '(번호 없음)';
  const tail = !dev ? ' (지운 의뢰)' : dev.status === 'rejected' ? ' (Drop)' : dev.status === 'articled' ? ' (아이템화 완료)' : '';
  return (
    <span className={`inline-flex items-center gap-1 w-fit text-[10px] font-bold px-1.5 py-0.5 rounded border bg-violet-50 text-violet-700 border-violet-200 whitespace-nowrap ${className}`}
      title={dev ? `개발 의뢰 ${no} · ${dev.buyerName || ''} · ${dev.devItem || ''}` : '이 분석표의 개발 의뢰가 지워졌어요 — 번호만 남아 있어요'}>
      <span className="font-mono">{no}</span>{tail}
    </span>
  );
};
