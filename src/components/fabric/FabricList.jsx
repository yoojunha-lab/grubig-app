import React, { useMemo } from 'react';
import { AlertTriangle, Edit2, FileText, Plus, Trash2 } from 'lucide-react';
import { ExpandButton } from '../common/ExpandButton';
import { CostWarningBadge } from '../cost/CostWarnings';
import { CT, MINI_BTN } from '../counsel/counselTableStyle';
import { GreigeRunningBadge, QuoteTag } from '../quote/QuoteParts';
import { COST_TABLE_TIERS } from '../../constants/costing';
import { useOpenRows } from '../../hooks/useOpenRows';
import { useWideBox } from '../../hooks/useWideBox';
import { num } from '../../utils/helpers';
import { widthText } from '../../utils/labdipModel';
import { FabricExpand } from './FabricExpand';
import { McqValue, MoqValue } from './FabricLotQty';
import { fabricLotQty, fabricYarnMix } from './fabricRowModel';
import { FABRIC_LIST_WIDE, fabricListCls, fabricListCols } from './fabricTableStyle';

// ============================================================
// 원단 관리 — 목록 (2026-12-30 대표님 'UI/UX 리뷰해서 적용 — 보기 쉽고 직관적으로')
//  원단 하나 = 한 줄 (Article · 원단명 · 설계서 · 폭 · GSM · 원사 · MOQ · MCQ · 영업 기준원가 네 구간)
//  줄을 누르면 설계서 창 (설계서 없는 원단은 그 원단 값으로 채운 새 설계서), 앞의 ▸ 를 누르면 그 자리에서 펼쳐 보기만 (FabricExpand)
//  PC: 표 · 휴대폰: 카드. 칸 폭은 fabricTableStyle
//  줄은 memo — 찾기 글자를 칠 때 그대로인 줄은 다시 그리지 않음 (c 는 원가 — fabricRowModel.fabricCostOf 가 원단마다 한 번만 계산)
// ============================================================

const stop = (e) => e.stopPropagation();
const Empty = () => <span className="text-slate-400">—</span>;
const EXPAND_HINT = '스펙 · 편직 · 가공 · 구간별 원가 펼치기';
const nameOf = (f) => `${f.article || ''} ${f.itemName || ''}`.trim();
const yarnTextOf = (yarns) => yarns.map(y => `${y.name} ${y.ratio}%`).join(' · ');

/** 원단명 뒤 표시 — 원가 확인 · 위험마진 · 생지 러닝 (있을 때만). 이름을 먼저 줄이고(…), 그래도 모자라면 표시끼리 아래로 (옆 칸을 안 덮게) */
const FabricBadges = ({ f, c }) => {
  const risk = Number(f.riskMarginPct || 0);
  if (!c.costWarnings?.length && !(risk > 0) && f.greigeRunning !== true) return null;
  return (
    <span className="shrink-0 max-w-[calc(100%-78px)] flex flex-wrap items-center gap-x-1 gap-y-0.5">
      <CostWarningBadge warnings={c.costWarnings} className="!py-0.5" />
      {risk > 0 && <QuoteTag tone="rose" title="위험마진 — 순원가에 더해서 영업 기준원가 (메인 전 · 위험 원단)">위험 +{risk}%</QuoteTag>}
      {f.greigeRunning === true && <GreigeRunningBadge />}
    </span>
  );
};

const WidthText = ({ f }) => {
  if (Number(f.widthCut) > Number(f.widthFull)) {
    return <span className="text-red-600 font-extrabold" title="오류: 내폭이 외폭보다 커요 — 설계서에서 고쳐 주세요">⚠{widthText(f)}</span>;
  }
  return widthText(f) || <Empty />;
};

/** 설계서 칸 — 개발번호(없으면 '자체 설계') / '설계서 없음' + [설계서 만들기] (PC는 마우스를 올리면 그 자리에, 휴대폰은 늘) */
const SheetCell = ({ row, knitAlarm, act, phone = false }) => {
  const btn = `${MINI_BTN} ${phone ? '' : '!h-5'} !px-1.5 bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100`;   // PC 줄은 낮게 (한 줄 높이)
  if (row.sheet) {
    const dropped = row.sheet.status === 'dropped';
    return (
      <div className="flex items-center gap-1 min-w-0">
        <button type="button" onClick={(e) => { stop(e); act.openSheet(row); }}
          title={[`${row.devNo || '자체 설계'} — 설계서 창 열기 (이 원단은 설계서에서 고쳐요. 저장하면 원단에도 같이)`, row.buyer && `바이어: ${row.buyer}`].filter(Boolean).join('\n')}
          className={`${btn} min-w-0 font-mono`}>
          {!dropped && <FileText className="w-3 h-3 shrink-0" />} <span className="truncate">{row.devNo || <span className="font-sans">자체 설계</span>}</span>
        </button>
        {dropped && <QuoteTag tone="red" title="Drop된 설계서예요 — 더보기 ▾ DROP 보관함에서 복원할 수 있어요">Drop</QuoteTag>}
        {knitAlarm && <span className="shrink-0 text-red-600" title={knitAlarm} aria-label={knitAlarm} role="img"><AlertTriangle className="w-3.5 h-3.5" /></span>}
      </div>
    );
  }
  const make = (
    <button type="button" onClick={(e) => { stop(e); act.makeSheet(row); }}
      title="이 원단 값(스펙 · 원사 · 원가)으로 설계서를 만들어 연결해요 — 편직 · 염가공 칸은 설계서 창에서 채워요"
      className={`${btn} ${phone ? '' : 'absolute inset-y-0 left-0 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
      <Plus className="w-3 h-3" /> 설계서 만들기
    </button>
  );
  return (
    <div className={phone ? 'flex items-center gap-1' : 'relative h-5 flex items-center'}>
      <span className="text-[11px] text-slate-500 whitespace-nowrap">설계서 없음</span>
      {make}
    </div>
  );
};

const PRICE = 'text-xs font-mono whitespace-nowrap';
const FabricRow = React.memo(({ row, c, yarnLibrary, knitAlarm, viewMode, open, wide, cols, onToggle, act }) => {
  const { f } = row;
  const yarnText = useMemo(() => yarnTextOf(fabricYarnMix(f, yarnLibrary)), [f, yarnLibrary]);
  const lot = fabricLotQty(c, f);
  return (
    <>
      <tr onClick={() => act.edit(row)} className={`${CT.row} ${open ? 'bg-indigo-50/40' : ''}`}>
        <td className="p-0 text-center" onClick={stop}><ExpandButton open={open} name={nameOf(f)} hint={EXPAND_HINT} onClick={() => onToggle(f.id)} /></td>
        <td className={CT.td}><div className={`${CT.no} truncate`} title={f.article}>{f.article || <Empty />}</div></td>
        <td className="px-1.5 py-1 align-middle leading-5">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="min-w-0 truncate" title={[f.itemName, !wide && yarnText].filter(Boolean).join('\n')}>
              <span className="text-sm font-bold text-slate-800">{f.itemName || <Empty />}</span>
              {!wide && yarnText && <span className="ml-1.5 text-[11px] leading-none text-slate-500">{yarnText}</span>}
            </div>
            <FabricBadges f={f} c={c} />
          </div>
        </td>
        <td className="px-1.5 py-0.5"><SheetCell row={row} knitAlarm={knitAlarm} act={act} /></td>
        {wide && <td className={CT.td}><div className={CT.text} title={row.buyer || undefined}>{row.buyer || <Empty />}</div></td>}
        <td className={CT.td}><div className={`${CT.mono} truncate`}><WidthText f={f} /></div></td>
        <td className={`${CT.td} text-right`}><span className={CT.mono}>{f.gsm || <Empty />}</span></td>
        {wide && <td className={CT.td}><div className={CT.text} title={yarnText || undefined}>{yarnText || <Empty />}</div></td>}
        <td className={`${CT.td} text-right`}><span className={CT.mono}><MoqValue q={lot} log={f.greigeRunningLog} /></span></td>
        <td className={`${CT.td} text-right`}><span className={CT.mono}><McqValue q={lot} /></span></td>
        {COST_TABLE_TIERS.map(t => (
          <td key={t.key} className={`${CT.td} text-right ${t.main ? 'bg-emerald-50/60' : ''}`}>
            <span className={`${PRICE} ${t.main ? 'font-extrabold text-emerald-800' : 'font-bold text-emerald-700'}`}>{num(c[t.key]?.[viewMode]?.finalCostYd, viewMode)}</span>
          </td>
        ))}
        <td className="p-0" onClick={stop}>
          <div className="flex items-center justify-center gap-0.5">
            <button type="button" onClick={() => act.edit(row)} aria-label={`${nameOf(f)} 고치기`} title={row.sheet ? '고치기 — 설계서 창 (저장하면 원단에도 같이)' : '고치기 — 이 원단 값으로 설계서 창 (저장하면 설계서가 생겨 연결)'}
              className={`${CT.icon} hover:text-indigo-600 hover:bg-indigo-50`}><Edit2 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => act.remove(row)} aria-label={`${nameOf(f)} 원단 삭제`} title="원단 삭제"
              className={`${CT.icon} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        </td>
      </tr>
      {open && <tr className={CT.open}><td colSpan={cols} className="p-0"><FabricExpand row={row} c={c} yarnLibrary={yarnLibrary} knitAlarm={knitAlarm} viewMode={viewMode} act={act} /></td></tr>}
    </>
  );
});

/** 휴대폰 — 원단 하나 = 네 줄 (Article · 바이어 · 삭제 / 원단명 / 폭 · GSM · 원사 / 설계서 · MOQ · MCQ) + 단가 네 칸 */
const FabricCard = React.memo(({ row, c, yarnLibrary, knitAlarm, viewMode, open, onToggle, act }) => {
  const { f } = row;
  const yarnText = useMemo(() => yarnTextOf(fabricYarnMix(f, yarnLibrary)), [f, yarnLibrary]);
  const lot = fabricLotQty(c, f);
  const sym = viewMode === 'domestic' ? '￦' : '$';
  return (
    <div>
      <div onClick={() => act.edit(row)} className="px-3 py-2 cursor-pointer active:bg-indigo-50/50">
        <div className="flex items-center gap-1.5">
          <span className="shrink-0 -ml-1.5" onClick={stop}><ExpandButton open={open} name={nameOf(f)} hint={EXPAND_HINT} onClick={() => onToggle(f.id)} /></span>
          <span className={`${CT.no} shrink-0`}>{f.article || <Empty />}</span>
          <FabricBadges f={f} c={c} />
          {row.buyer && <span className="ml-auto text-[11px] font-bold text-slate-600 truncate min-w-0">{row.buyer}</span>}
          <button type="button" onClick={(e) => { stop(e); act.remove(row); }} aria-label={`${nameOf(f)} 원단 삭제`} title="원단 삭제"
            className={`shrink-0 -mr-1 ${row.buyer ? '' : 'ml-auto'} ${CT.icon} hover:text-red-600`}><Trash2 className="w-4 h-4" /></button>
        </div>
        <div className="text-sm font-bold text-slate-800 leading-5 truncate">{f.itemName || <Empty />}</div>
        <div className="text-[11px] text-slate-500 truncate"><span className="font-mono text-slate-600"><WidthText f={f} /> · {f.gsm ? `${f.gsm}g` : <Empty />}</span>{yarnText && ` · ${yarnText}`}</div>
        <div className="mt-1 flex items-center gap-2 flex-wrap">
          <SheetCell row={row} knitAlarm={knitAlarm} act={act} phone />
          <span className="ml-auto text-[11px] text-slate-500 whitespace-nowrap" title="원단 MOQ(원단 총수량) · MCQ(컬러당)">MOQ <b className="font-mono text-slate-700"><MoqValue q={lot} log={f.greigeRunningLog} /></b> · MCQ <b className="font-mono text-slate-700"><McqValue q={lot} /></b> YD</span>
        </div>
        <div className="mt-1.5 grid grid-cols-4 border border-slate-200 rounded divide-x divide-slate-200 text-center">
          {COST_TABLE_TIERS.map(t => (
            <div key={t.key} className={`py-0.5 ${t.main ? 'bg-emerald-50' : ''}`}>
              <div className="text-[10px] leading-3 font-bold text-slate-500">{t.short}</div>
              <div className={`${PRICE} leading-4 ${t.main ? 'font-extrabold text-emerald-800' : 'font-bold text-emerald-700'}`}>{sym}{num(c[t.key]?.[viewMode]?.finalCostYd, viewMode)}</div>
            </div>
          ))}
        </div>
      </div>
      {open && <div className="bg-slate-50 border-t border-slate-100"><FabricExpand row={row} c={c} yarnLibrary={yarnLibrary} knitAlarm={knitAlarm} viewMode={viewMode} act={act} /></div>}
    </div>
  );
});

/**
 * @param {Array}    rows     이 쪽에 보일 줄 (fabricRowModel.buildFabricRows 한 줄씩)
 * @param {Function} costOf   (원단) => 원가 엔진 결과 — 같은 원단이면 늘 같은 객체 (memo 기준)
 * @param {Function} alarmOf  (줄) => 편직 사양이 기계 현황에 없으면 글자
 * @param {Object}   act      할 수 있는 일 { edit · openSheet · makeSheet · remove } — 늘 같은 객체
 */
export const FabricList = ({ rows, costOf, alarmOf, yarnLibrary, viewMode, act, footer = null }) => {
  const { openIds, toggle } = useOpenRows();
  const [boxRef, wide] = useWideBox(FABRIC_LIST_WIDE);
  const cols = fabricListCols(wide);
  const groups = {
    lot: { label: '최소 수량 (YD)', title: '원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지. 설계서 \'단가\' 탭에서 고침 (비우면 자동)' },
    cost: { label: `영업 기준원가 (${viewMode === 'domestic' ? '내수 ￦' : '수출 $'}/YD)`, title: '견적서 단가 구간과 같음 — 기본 = 1,000YD 원가 (견적서 MOQ~1,999YD). 판매마진은 견적에서' },
  };
  const rowProps = (row) => ({ row, c: costOf(row.f), yarnLibrary, knitAlarm: alarmOf(row), viewMode, open: openIds.has(row.f.id), onToggle: toggle, act });
  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <div ref={boxRef} className="hidden md:block overflow-x-auto">
        <table className={fabricListCls(wide)}>
          <colgroup>{cols.map(col => <col key={col.key} className={col.w} />)}</colgroup>
          <thead>
            <tr className={CT.headRow}>
              {cols.map((col, i) => {
                if (!col.group) return <th key={col.key} rowSpan={2} className={`${CT.th} align-middle ${col.right ? 'text-right' : ''}`} title={col.title}>{col.label}</th>;
                if (cols[i - 1].group === col.group) return null;
                const g = groups[col.group];
                return <th key={col.group} colSpan={cols.filter(x => x.group === col.group).length} className={`px-1.5 py-0.5 text-center whitespace-nowrap border-b ${col.group === 'cost' ? 'text-emerald-800' : ''}`} title={g.title}>{g.label}</th>;
              })}
            </tr>
            <tr className={CT.headRow}>
              {cols.filter(col => col.group).map(col => <th key={col.key} className={`px-1.5 py-0.5 text-right !border-r ${col.tier?.main ? 'bg-emerald-50 text-emerald-800' : ''}`} title={col.title}>{col.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => <FabricRow key={row.f.id} {...rowProps(row)} wide={wide} cols={cols.length} />)}
          </tbody>
        </table>
      </div>
      <div className="md:hidden divide-y divide-slate-200">
        {rows.map(row => <FabricCard key={row.f.id} {...rowProps(row)} />)}
      </div>
      {footer}
    </div>
  );
};
