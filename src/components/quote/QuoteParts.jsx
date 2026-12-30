import React, { useState, useRef } from 'react';
import { Download, ClipboardPaste, FileSpreadsheet, Search, ChevronDown, ChevronRight, Square, CheckSquare, AlertTriangle } from 'lucide-react';
import { num } from '../../utils/helpers';
import { surchargeRangeLabel } from '../../utils/quoteModel';
import { GREIGE_RUNNING_HELP, GREIGE_RUNNING_START_QTY, GREIGE_RUNNING_TEST_SEPARATE_MAX } from '../../constants/quote';
import { formatSurcharge } from '../../utils/surchargeModel';

// ============================================================
// 견적서 화면 공용 부품 — 기준 견적·별도 견적 칸이 같이 씀 (QuotationPage.jsx에서 옮김, 2026-10-06)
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

// 접고 펴는 칸 — 머리줄(아이콘·제목·개수) + 오른쪽 버튼
export const QuoteSection = ({ icon: Icon, title, count, desc, tone = 'blue', open, onToggle, actions, children }) => {
  const head = tone === 'amber'
    ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200'
    : 'bg-gradient-to-r from-sky-50 to-blue-50 border-sky-200';
  const iconColor = tone === 'amber' ? 'text-amber-600' : 'text-sky-700';
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b ${head}`}>
        <button type="button" onClick={onToggle} className="flex items-center gap-2 text-left min-w-0" title={open ? '접기' : '펼치기'}>
          {open ? <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
          <Icon className={`w-5 h-5 shrink-0 ${iconColor}`} />
          <span className="text-base font-extrabold text-slate-800">{title}</span>
          <span className="text-xs font-bold text-slate-400">({count})</span>
          {desc && <span className="hidden lg:inline text-[11px] text-slate-500 font-medium truncate">{desc}</span>}
        </button>
        <div className="flex flex-wrap items-center gap-1.5">{actions}</div>
      </div>
      {open && <div className="p-4 space-y-3">{children}</div>}
    </div>
  );
};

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

// 칸 머리줄의 PDF·엑셀 버튼 — unit 'M'이면 버튼에 'M' 표시 (M 견적서로 나감)
//  compact: 칸 제목 줄에 들어가는 작은 버튼 (고객 상담 원단기타견적 — 2026-12-29)
export const ExportButtons = ({ onPdf, onExcel, label, unit = 'YD', compact = false }) => {
  const isM = unit === 'M';
  const size = compact ? 'h-6 px-2 rounded gap-1 text-[11px]' : 'px-3 py-1.5 rounded-lg gap-1.5 text-xs shadow-sm';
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

// 외관검사·시험성적서 제외 — 칸 전체에 적용하는 켜고 끄는 버튼 (켜지면 빨간색)
//  compact: 작은 버튼 (고객 상담 원단기타견적 — 높이 24px) · tone 'teal': 빼는 것이 아니라 넣는 것 (서차지 표 넣기 · 모든 품목에 똑같이)
export const ToggleButton = ({ on, onClick, compact = false, tone = 'rose', title, children }) => (
  <button type="button" onClick={onClick} aria-pressed={on} title={title}
    className={`inline-flex items-center border font-bold transition-colors ${compact ? 'gap-1 h-6 px-2 rounded text-[11px] whitespace-nowrap' : 'gap-1.5 px-3 py-1.5 rounded-lg text-xs'} ${on
      ? (tone === 'teal' ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700' : 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700')
      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}>
    {on ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5 text-slate-400" />} {children}
  </button>
);

//  기준 견적 · 별도 견적 · 고객 상담 원단기타견적 공용 (시험성적서는 두 방식 모두 버튼 — 기본 포함, 2026-12-13 2차)
export const ExcludeToggles = ({ label, visual, chem, onChange, note }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
    <span className="font-extrabold text-slate-600">{label}</span>
    <ToggleButton on={visual} onClick={() => onChange('excludeVisual', !visual)}>외관검사 제외</ToggleButton>
    <ToggleButton on={chem} onClick={() => onChange('excludeChem', !chem)}>시험성적서(이화학) 제외</ToggleButton>
    <span className="text-[10px] text-slate-400">{note}</span>
  </div>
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

// 표 아래 Article 입력(Enter)·엑셀 세로 복붙 칸 — 기준·별도 견적 · 고객 상담 원단/스와치 공통
//  compact: 표 위에 붙는 낮은 칸 (고객 상담 — 2026-12-29) · placeholder: 안내 글
export const ArticleQuickAdd = ({ onAdd, tone = 'indigo', compact = false, placeholder = 'Article 입력 후 Enter 또는 엑셀(세로) 복붙...', ariaLabel }) => (
  <input
    type="text"
    placeholder={placeholder}
    aria-label={ariaLabel}
    className={`w-full border rounded ${compact ? 'h-7 px-2 placeholder:font-semibold' : 'px-3 py-2'} outline-none focus:ring-2 text-xs font-bold shadow-sm uppercase ${tone === 'amber' ? 'bg-amber-50 border-amber-200 text-amber-800 focus:ring-amber-400' : 'bg-indigo-50 border-indigo-200 text-indigo-800 focus:ring-indigo-400'}`}
    onKeyDown={(e) => {
      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
        e.preventDefault();
        const art = String(e.target.value).trim().toUpperCase();
        if (!art) return;
        onAdd(art);
        e.target.value = '';
      }
    }}
    onPaste={(e) => {
      e.preventDefault();
      onAdd(e.clipboardData.getData('text'));
      e.target.value = '';
    }}
  />
);

export const PasteHint = () => (
  <div className="flex items-center gap-1 whitespace-nowrap">
    <ClipboardPaste className="w-3.5 h-3.5 text-indigo-400 shrink-0" /> <span className="hidden sm:inline">왼쪽 칸을 클릭하고</span> 엑셀 Article(원단명) 열을 복사 후 붙여넣어 보세요.
  </div>
);

// [원단 검색·추가] 버튼 — 기준·별도 견적 공통
export const AddFromListButton = ({ onClick, tone = 'indigo' }) => (
  <button
    onClick={onClick}
    className={`w-full sm:w-max px-3 py-1.5 rounded-lg font-bold text-sm border flex items-center justify-center gap-1.5 shrink-0 ${tone === 'amber' ? 'bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200' : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border-indigo-200'}`}
  >
    <Search className="w-4 h-4" /> 원단 검색·추가 (목록에서 선택)
  </button>
);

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

/**
 * [서차지 표 넣기] 띠 + 시험성적서 안내 (소량 견적 방식 — 2026-12-13) — 견적서 기준 견적 · 고객 상담 원단기타견적 공용
 *  checked: 바이어 견적서(가견적서)에 서차지 표를 넣을지 · testFee: quoteModel.quoteTestFeePerColor 결과 (없으면 안내)
 *  chemIncluded: 시험성적서를 단가에 넣는 견적 (기본 — [시험성적서 제외]를 안 누름) · chemParts: quoteModel.chemIncludedParts 글자
 *   ('기본 단가 2컬러까지, 2,000 / 3,000YD 4컬러까지 …') — 직원용 안내. 바이어 견적서에는 포함이면 아무 말 없음, 제외면 '시험성적서 비용 미포함' 한 줄만 (2026-12-13)
 */
const feeText = (fee) => (fee.currency === 'USD' ? `$${num(fee.amount)}` : `₩${num(fee.amount)}`);
export const SurchargeTableToggle = ({ checked, onChange, testFee, chemIncluded = true, chemParts = '', docLabel = '바이어 견적서' }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 bg-teal-50/60 border border-teal-200 rounded-lg px-3 py-2 text-xs">
    <label className="inline-flex items-center gap-1.5 font-bold text-teal-800 cursor-pointer select-none">
      <input type="checkbox" className="w-4 h-4 accent-teal-600" checked={checked === true} onChange={(e) => onChange(e.target.checked)} />
      서차지 표 넣기
    </label>
    <span className="text-[11px] text-slate-500">
      {checked === true
        ? `${docLabel}에 품목마다 MOQ·MCQ 서차지 표와 예시 줄이 나가요.`
        : `끄면 ${docLabel}에는 '소량은 요청 시 서차지로 견적' 한 줄만 — 바이어가 물어보면 켜고 다시 뽑아요.`}
    </span>
    <span className="text-[11px] text-slate-600 sm:ml-auto">
      시험성적서:{' '}
      {!testFee && <span className="text-slate-400">품목을 넣으면 나와요</span>}
      {testFee && chemIncluded && (
        <>
          <b className="text-teal-800">단가 포함</b>{chemParts ? ` (${chemParts})` : ''} · 추가 컬러는 컬러당 <b className="font-mono text-teal-800">{feeText(testFee)}</b>
          <span className="text-slate-400"> — {docLabel}에는 안 나가요</span>
        </>
      )}
      {testFee && !chemIncluded && (
        <>
          <b className="text-teal-800">단가에서 뺌</b> (컬러당 <span className="font-mono">{feeText(testFee)}</span>) — {docLabel}에는 '시험성적서 비용 미포함' 한 줄만
        </>
      )}
      {testFee && testFee.currency === 'USD' && <span className="text-slate-400"> (₩{num(testFee.krw)} ÷ 견적 환율, $1 올림)</span>}
    </span>
  </div>
);
