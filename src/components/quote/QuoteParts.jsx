import React, { useState, useRef } from 'react';
import { Download, FileSpreadsheet, Square, CheckSquare, AlertTriangle } from 'lucide-react';
import { num } from '../../utils/helpers';
import { isMeterQuote, isMoqQuote, isWholesaleQuote, surchargeRangeLabel } from '../../utils/quoteModel';
import { GREIGE_RUNNING_HELP, GREIGE_RUNNING_START_QTY, GREIGE_RUNNING_TEST_SEPARATE_MAX } from '../../constants/quote';
import { formatSurcharge } from '../../utils/surchargeModel';

// ============================================================
// 견적서 화면 공용 부품 — 견적 목록 · 기준 견적 · 별도 견적 칸 · 고객 상담 원단기타견적이 같이 씀
// ============================================================

// 숫자 칸 — 지우고 새로 칠 수 있게. 칠 때마다 숫자면 바로 반영(가격도 바로 바뀜),
//  비운 채로 칸을 떠나면 칸에 들어올 때의 값으로 되돌림 (한 글자씩 지우며 지나간 '2' 같은 값이 남지 않게)
//  (예전엔 칸을 지우는 순간 0이 들어가서 이어서 치면 '05'가 됐음)
export const DraftNumberInput = ({ value, onValue, ...rest }) => {
  const [draft, setDraft] = useState(null);
  const valueOnFocus = useRef('');
  return (
    <input
      type="number"
      {...rest}
      value={draft ?? value}
      onFocus={() => { valueOnFocus.current = value; }}
      onChange={(e) => {
        const t = e.target.value;
        setDraft(t);
        if (t.trim() !== '' && Number.isFinite(Number(t))) onValue(t);
      }}
      onBlur={() => {
        const start = String(valueOnFocus.current ?? '');
        if (draft !== null && draft.trim() === '' && start !== '') onValue(start);
        setDraft(null);
      }}
    />
  );
};

// 이익율(%) 칸 — 오른쪽에 % (단가 조건 · 품목마다)
export const RateInput = (props) => (
  <div className="relative">
    <DraftNumberInput step="any" placeholder="0" {...props}
      className="w-full h-6 bg-white border border-indigo-200 rounded pl-1 pr-4 text-right text-[11px] font-mono font-bold text-indigo-700 outline-none focus:border-indigo-500" />
    <span className="absolute right-1 top-1 text-[10px] text-slate-400 font-bold pointer-events-none">%</span>
  </div>
);

// 작은 표시 (접혀 있어도 보이는 경고 · 바꾼 것) — tone: amber 확인할 것 · red 원가 확인 / 없는 원단 · rose 더 청구되는 것 · sky 따로 고친 것
const TAG_TONES = {
  amber: 'bg-amber-50 border-amber-200 text-amber-800',
  red: 'bg-red-50 border-red-200 text-red-600',
  rose: 'bg-rose-50 border-rose-200 text-rose-700',
  sky: 'bg-sky-50 border-sky-200 text-sky-800',
};
export const QuoteTag = ({ tone = 'amber', icon: Icon, title, children }) => (
  <span className={`shrink-0 inline-flex items-center gap-0.5 rounded border px-1 text-[10px] leading-4 font-bold whitespace-nowrap ${TAG_TONES[tone]}`} title={title}>
    {Icon && <Icon className="w-3 h-3" />}{children}
  </span>
);

// M 견적서 표시 (2026-11-16) — 버튼·견적 목록에서 'M'로 나가는 견적서인지 보이게
export const MeterUnitBadge = ({ className = 'bg-teal-50 text-teal-700 border-teal-200' }) => (
  <span
    title="M 견적서 — 바이어 견적서(PDF·엑셀)와 견적서 화면 표의 단가·중량·MOQ·MCQ·수량이 M예요 (원가 계산은 YD)"
    className={`inline-block align-middle whitespace-nowrap text-[10px] font-extrabold leading-none border rounded px-1 py-0.5 ${className}`}
  >
    M
  </span>
);

// 예전 6구간 견적 표시 · 도매상 견적 표시 — 견적 목록
//  (2026-12-13 2차: 새 견적은 모두 소량 견적 방식이라 'MOQ' 표시 대신 예전 6구간 견적에만 '6구간' — 견적 방식 고르는 칸을 없앰)
export const TiersQuoteBadge = () => (
  <span
    title="예전 6구간 견적 — 300~5,000YD 6구간 단가 (보낸 그대로 보이고 고쳐져요). 소량 견적 방식으로 바꾸려면 [복제] 뒤 다시 계산"
    className="inline-block align-middle whitespace-nowrap text-[10px] font-extrabold leading-none border rounded px-1 py-0.5 bg-slate-50 text-slate-500 border-slate-300"
  >
    6구간
  </span>
);
export const WholesaleBadge = () => (
  <span
    title="도매상 견적 — YD당 정액 없이 이익율만"
    className="inline-block align-middle whitespace-nowrap text-[10px] font-extrabold leading-none border rounded px-1 py-0.5 bg-orange-50 text-orange-700 border-orange-200"
  >
    도매
  </span>
);

// 견적 표시 묶음 — M 견적서 · 예전 6구간 · 도매상 (견적 목록 · 견적서 머리 줄이 같이 씀 — 2026-12-30)
export const QuoteBadges = ({ q }) => (
  <>
    {isMeterQuote(q) && <MeterUnitBadge />}
    {!isMoqQuote(q) && <TiersQuoteBadge />}
    {isWholesaleQuote(q) && <WholesaleBadge />}
  </>
);

// 칸 제목 줄의 PDF·엑셀 버튼 (고객 상담 원단기타견적) — unit 'M'이면 버튼에 'M' 표시 (M 견적서로 나감). 영업 ▾ 견적서는 QuoteExportMenu
export const ExportButtons = ({ onPdf, onExcel, label, unit = 'YD' }) => {
  const isM = unit === 'M';
  const size = 'h-6 px-2 rounded gap-1 text-[11px]';
  const badge = isM ? <MeterUnitBadge className="bg-white/20 text-white border-white/40" /> : null;
  return (
    <>
      <button type="button" onClick={onPdf} title={`${label} PDF${isM ? ' (M 견적서)' : ''}`} className={`bg-indigo-600 text-white hover:bg-indigo-700 flex items-center font-bold whitespace-nowrap ${size}`}>
        <Download className="w-3.5 h-3.5" /> {label} PDF {badge}
      </button>
      <button type="button" onClick={onExcel} title={`${label} 엑셀${isM ? ' (M 견적서)' : ''}`} className={`bg-emerald-600 text-white hover:bg-emerald-700 flex items-center font-bold whitespace-nowrap ${size}`}>
        <FileSpreadsheet className="w-3.5 h-3.5" /> 엑셀 {badge}
      </button>
    </>
  );
};

// 켜고 끄는 작은 버튼 — 외관검사 · 시험성적서 제외 (켜지면 빨강) · tone 'teal': 빼는 것이 아니라 넣는 것 (서차지 표 넣기 · 모든 품목에 똑같이)
//  견적서 기준 · 별도 견적 · 고객 상담 원단기타견적 공용
export const ToggleButton = ({ on, onClick, tone = 'rose', title, children }) => (
  <button type="button" onClick={onClick} aria-pressed={on} title={title}
    className={`inline-flex items-center border font-bold transition-colors gap-1 h-6 px-2 rounded text-[11px] whitespace-nowrap ${on
      ? (tone === 'teal' ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700' : 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700')
      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}>
    {on ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5 text-slate-400" />} {children}
  </button>
);

// 예전 개발 의뢰 원가 견적에서 온 품목 표시 (원단 리스트에 없는 개발 품목 — Article = 개발번호)
//  원가 견적은 2026-11-29 없앰 → 이 품목은 단가 그대로 (삭제된 원단과 같음 — 다시 계산 안 됨). 출처 값은 constants/quote.js DEV_QUOTE_SOURCE
export const DevSourceBadge = () => (
  <span
    title="예전 개발 의뢰 원가 견적에서 온 품목이에요 (원단 리스트에 없음). 원가 견적 기능을 없애서 [현재 원가로 다시 계산]을 해도 원가는 다시 계산되지 않아요 (시장 구분을 바꾸면 환율로만 환산)."
    className="ml-1 inline-block align-middle normal-case whitespace-nowrap text-[10px] font-extrabold leading-none text-violet-700 bg-violet-50 border border-violet-200 rounded px-1 py-0.5"
  >
    개발
  </span>
);

// 러닝 생지 견적 줄 표시 (별도 견적 — 미리 짜 둔 생지로 받는 오더, 2026-10-07). 바이어 견적서에는 안 나감
export const RunningGreigeBadge = ({ greigeQty }) => (
  <span
    title={`러닝 생지 견적 — 원사·편직은 생지 짠 수량${Number(greigeQty) > 0 ? `(${num(greigeQty)}YD)` : ''}으로 짠 원가, 염색은 컬러별 실제 수량이에요. (바이어 견적서에는 이 표시가 안 나가요)`}
    className="ml-1 inline-block align-middle normal-case whitespace-nowrap text-[10px] font-extrabold leading-none text-teal-700 bg-teal-50 border border-teal-200 rounded px-1 py-0.5"
  >
    러닝 생지
  </span>
);

// 생지 러닝 아이템 표시 (설계서 '단가' 탭 [생지 러닝 아이템] 체크 — 2026-12-13 7차). 예전 [러닝 생지 견적] 줄 표시(RunningGreigeBadge)와 다른 것:
//  이건 원단에 붙는 표시 — MOQ 없음 · 수량 상관없이 2,000YD 단가부터 · MCQ 서차지만 (바이어 견적서에는 'NO MOQ' · 'ANY Q'TY'로)
export const GreigeRunningBadge = () => (
  <span
    title={`${GREIGE_RUNNING_HELP} (설계서 '단가' 탭에서 체크)`}
    className="ml-1 inline-block align-middle normal-case whitespace-nowrap text-[10px] font-extrabold leading-none text-teal-800 bg-teal-100 border border-teal-300 rounded px-1 py-0.5"
  >
    생지 러닝
  </span>
);

// 소량 견적 줄 표시 (별도 견적 — 컬러마다 단가 = 기본 + MOQ·MCQ 서차지, 2026-12-13). 바이어 견적서에는 컬러별 줄로 나감
export const SmallLotBadge = () => (
  <span
    title="소량 견적 — 컬러마다 단가 = 기본 단가 + MOQ 서차지 + MCQ 서차지 (정확한 수량으로). 바이어 견적서에는 컬러마다 한 줄로 나가요."
    className="ml-1 inline-block align-middle normal-case whitespace-nowrap text-[10px] font-extrabold leading-none text-orange-700 bg-orange-50 border border-orange-200 rounded px-1 py-0.5"
  >
    소량
  </span>
);

/**
 * Article 붙여넣기 칸 (엑셀 · 카톡에서 복사한 여러 개 · 하나는 적고 Enter) — 견적서 기준 · 별도 견적 · 고객 상담 원단 · 스와치 공용
 *  onAdd(글자) → 못 넣은 Article들(원단 관리에 없는 것)을 돌려주면 칸 아래에 보여 줌
 */
export const ArticlePaste = ({ onAdd, ariaLabel, className = 'w-full sm:w-[380px] xl:w-[460px]' }) => {
  const [missed, setMissed] = useState([]);
  const add = (text) => setMissed(onAdd(text) || []);
  return (
    <div className={className}>
      <input type="text" placeholder="Article 여러 개를 복사해서 붙여넣기 (하나는 적고 Enter)" aria-label={ariaLabel}
        className="w-full border rounded h-7 px-2 placeholder:font-semibold placeholder:normal-case outline-none focus:ring-2 text-xs font-bold shadow-sm uppercase bg-indigo-50 border-indigo-200 text-indigo-800 focus:ring-indigo-400"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            const art = String(e.target.value).trim().toUpperCase();
            if (!art) return;
            add(art);
            e.target.value = '';
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          add(e.clipboardData.getData('text'));
          e.target.value = '';
        }} />
      {missed.length > 0 && (
        <p className="mt-1 text-[11px] text-amber-800 leading-snug">
          <b>원단 관리에 없어서 못 담았어요 ({missed.length}개)</b> <span className="font-mono font-bold">{missed.join(' · ')}</span>
          <button type="button" onClick={() => setMissed([])} className="ml-1.5 font-bold text-slate-500 underline hover:text-slate-700">지우기</button>
        </p>
      )}
    </div>
  );
};

/**
 * 품목 아래 서차지 줄 (소량 견적 방식 — 내부 화면에는 늘 보임, 2026-12-13) — 견적서 기준 견적 · 고객 상담 원단기타견적 공용
 *  sur: quoteModel.itemSurcharges 결과 (없으면 안내 글자 — emptyText)
 *  'MOQ 서차지 300–499 +$1.85 · 500–699 +$0.70 · 700–999 –  |  MCQ 서차지 150–249 +$3.05 · 250–399 +$0.95' + 경고
 *  생지 러닝 아이템(sur.greigeRunning)은 MOQ 자리에 'MOQ 없음 · 2,000YD 단가부터' (+ testSeparate면 '1,000YD 이하 시험성적서 별도')
 */
export const SurchargeLine = ({ sur, currency, unit, warnings = [], testSeparate = false, emptyText = '원단 MOQ·MCQ가 없어요 — [현재 원가로 다시 계산]을 누르면 채워져요. (원단이 삭제된 품목은 안 채워져요)' }) => {
  if (!sur) {
    return <div className="text-[11px] text-amber-700">{emptyText}</div>;
  }
  const cell = (b) => (
    <span key={b.from} className="whitespace-nowrap">
      <span className="text-slate-500">{surchargeRangeLabel(b)}</span>{' '}
      <b className={`font-mono ${b.price > 0 ? 'text-teal-700' : 'text-slate-400'}`}>{b.price > 0 ? `+${formatSurcharge(b.price, currency)}` : '–'}</b>
    </span>
  );
  return (
    <div className="text-[11px] leading-relaxed">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-extrabold text-teal-800">서차지 ({unit}당)</span>
        <span className="font-bold text-slate-500">MOQ</span>
        {sur.greigeRunning ? (
          <span className="font-bold text-teal-700" title={`${GREIGE_RUNNING_HELP}. 견적서는 기본 · ${num(GREIGE_RUNNING_START_QTY)} 칸을 합쳐 한 단가 + '수량 무관'`}>
            없음 (생지 러닝 — 수량 상관없이 {num(GREIGE_RUNNING_START_QTY)}{unit} 단가{testSeparate ? ` · ${num(GREIGE_RUNNING_TEST_SEPARATE_MAX)}${unit} 이하 오더는 시험성적서 별도` : ''})
          </span>
        ) : (
          <>
            {sur.moq.map((b, i) => <React.Fragment key={`m${b.from}`}>{i > 0 && <span className="text-slate-300">·</span>}{cell(b)}</React.Fragment>)}
            {sur.moq.length === 0 && <span className="text-slate-400">없음</span>}
          </>
        )}
        <span className="text-slate-300 mx-1">|</span>
        <span className="font-bold text-slate-500">MCQ</span>
        {sur.mcq.map((b, i) => <React.Fragment key={`c${b.from}`}>{i > 0 && <span className="text-slate-300">·</span>}{cell(b)}</React.Fragment>)}
        {sur.mcq.length === 0 && <span className="text-slate-400">없음</span>}
        <span className="text-slate-400">/ 컬러</span>
      </div>
      {(warnings || []).map(w => (
        <div key={w} className="flex items-start gap-1 font-bold text-amber-700"><AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {w}</div>
      ))}
    </div>
  );
};

