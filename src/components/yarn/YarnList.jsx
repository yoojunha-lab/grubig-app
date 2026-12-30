import React, { useMemo } from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import { ExpandButton } from '../common/ExpandButton';
import { CT } from '../counsel/counselTableStyle';
import { useOpenRows } from '../../hooks/useOpenRows';
import { useWideBox } from '../../hooks/useWideBox';
import { num, rateForMarket } from '../../utils/helpers';
import { fibersText } from '../../utils/fiberContent';
import { YarnExpand } from './YarnExpand';
import { CategoryChip, ImportFreight, ImportTag, YarnBadges } from './YarnParts';
import { getYarnRowInfo, NO_FIBERS_HELP, supplierKey } from './yarnRowModel';
import { YARN_LIST_WIDE, yarnListCls, yarnListCols } from './yarnTableStyle';

// ============================================================
// 원사 라이브러리 — 목록 (2026-12-30 대표님 'UI/UX 리뷰해서 적용 — 보기 쉽고 직관적으로')
//  원사 하나 = 한 줄 (분류 · 원사명 · 섬유 조성 · 대표 공급처 · 단가 · 관세 · 운반비 · 내수 단가 · 단가 수정일 · 메모)
//  줄을 누르면 원사 창(고치기), 앞의 ▸ 를 누르면 그 자리에서 공급처 모두 · 단가 기록 (YarnExpand — 보기만)
//  PC: 표 · 휴대폰: 카드. 칸 폭은 yarnTableStyle · 줄은 memo (찾기 글자를 칠 때 그대로인 줄은 다시 그리지 않음)
// ============================================================

const stop = (e) => e.stopPropagation();
const Empty = () => <span className="text-slate-400">—</span>;
const EXPAND_HINT = '공급처 모두 · 단가 기록 · 메모 펼치기';

/** 공급처 글자 — 대표 이름 + '외 N' (마우스를 올리면 모두). 대표가 아닌 업체로 걸렀으면 그 업체 이름 '외 XINAO' (왜 나왔는지 보이게) */
const SupplierText = ({ y, info, pickedSupplier }) => {
  const others = (y.suppliers || []).filter(s => s !== info.defSup);
  const picked = pickedSupplier && others.find(s => supplierKey(s.name) === pickedSupplier);
  return (
    <div className="flex items-center gap-1 min-w-0" title={[`대표 ${info.defSup.name || '(이름 없음)'}`, ...others.map(s => s.name || '(이름 없음)')].join('\n')}>
      <span className="min-w-0 truncate text-[11px] leading-4 font-bold text-slate-700 uppercase">{info.defSup.name || <Empty />}</span>
      {info.isImport && <ImportTag country={info.importCountry} />}
      {others.length > 0 && <span className={`text-[11px] leading-4 text-slate-500 whitespace-nowrap ${picked ? 'min-w-0 truncate uppercase' : 'shrink-0'}`}>외 {picked ? picked.name : others.length}</span>}
    </div>
  );
};
const PriceText = ({ info, className = '' }) => (info.hasPrice
  ? <span className={`font-mono font-bold text-slate-800 ${className}`}>{info.money}</span>
  : <span className="text-[11px] font-bold text-red-600" title="단가를 안 적은 원사예요 — 이 원사가 들어간 원단은 원가가 덜 잡혀요">단가 없음</span>);
const FreightText = ({ info }) => (info.isImport ? <ImportFreight info={info} /> : info.freightText === '0' ? <Empty /> : info.freightText);

const useYarnRow = (y, exchangeRates, costSettings) => useMemo(
  () => ({ info: getYarnRowInfo(y, exchangeRates, costSettings), fibers: fibersText(y.fibers) }), [y, exchangeRates, costSettings]);

const YarnRow = React.memo(({ y, sameNameCount, pickedSupplier, exchangeRates, costSettings, open, wide, cols, onToggle, act }) => {
  const { info, fibers } = useYarnRow(y, exchangeRates, costSettings);
  return (
    <>
      <tr onClick={() => act.edit(y)} className={`${CT.row} ${open ? 'bg-indigo-50/40' : ''}`}>
        <td className="p-0 text-center" onClick={stop}><ExpandButton open={open} name={y.name} hint={EXPAND_HINT} onClick={() => onToggle(y.id)} /></td>
        <td className="px-1.5 py-0.5"><CategoryChip category={y.category} /></td>
        <td className="px-1.5 py-1 align-middle leading-5">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="min-w-0 truncate" title={[y.name, !wide && fibers].filter(Boolean).join('\n')}>
              <span className="text-sm font-bold text-slate-800 uppercase">{y.name || <Empty />}</span>
              {!wide && fibers && <span className="ml-1.5 text-[11px] leading-none text-slate-500">{fibers}</span>}
            </div>
            <YarnBadges sameNameCount={sameNameCount} warnings={info.priceWarnings} />
          </div>
        </td>
        {wide && <td className={CT.td}><div className={CT.text} title={fibers || NO_FIBERS_HELP}>{fibers || <Empty />}</div></td>}
        <td className="px-1.5 py-0.5"><SupplierText y={y} info={info} pickedSupplier={pickedSupplier} /></td>
        <td className={`${CT.td} text-right text-xs whitespace-nowrap`}><PriceText info={info} /></td>
        <td className={`${CT.td} text-right`}><span className={CT.mono}>{info.tariff > 0 ? `${info.tariff}%` : <Empty />}</span></td>
        <td className={`${CT.td} text-right`}><span className={CT.mono}><FreightText info={info} /></span></td>
        <td className={`${CT.td} text-right text-xs font-mono font-bold text-blue-700 whitespace-nowrap`} title={info.hasPrice ? info.how : undefined}>{info.hasPrice ? info.domText : <Empty />}</td>
        <td className={CT.td}><span className={CT.mono}>{info.lastPriceDate || <Empty />}</span></td>
        {wide && <td className={CT.td}><div className={CT.text} title={y.remarks || undefined}>{y.remarks || <Empty />}</div></td>}
        <td className="p-0" onClick={stop}>
          <div className="flex items-center justify-center gap-0.5">
            <button type="button" onClick={() => act.edit(y)} aria-label={`${y.name} 고치기`} title="고치기" className={`${CT.icon} hover:text-indigo-600 hover:bg-indigo-50`}><Edit2 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => act.remove(y)} aria-label={`${y.name} 삭제`} title="삭제" className={`${CT.icon} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        </td>
      </tr>
      {open && <tr className={CT.open}><td colSpan={cols} className="p-0"><YarnExpand y={y} warnings={info.priceWarnings} exchangeRates={exchangeRates} costSettings={costSettings} /></td></tr>}
    </>
  );
});

/** 휴대폰 — 원사 하나 = 네 줄 (원사명 · 삭제 / 분류 · 공급처 · 섬유 / 단가 · 관세 · 운반비 · 단가 수정일 / 메모 · 내수 단가). 수입사는 내수 단가가 '20,940~21,940'처럼 길어서 단가와 다른 줄에 */
const YarnCard = React.memo(({ y, sameNameCount, pickedSupplier, exchangeRates, costSettings, open, onToggle, act }) => {
  const { info, fibers } = useYarnRow(y, exchangeRates, costSettings);
  return (
    <div>
      <div onClick={() => act.edit(y)} className="px-3 py-2 cursor-pointer active:bg-indigo-50/50">
        <div className="flex items-center gap-1.5">
          <span className="shrink-0 -ml-1.5" onClick={stop}><ExpandButton open={open} name={y.name} hint={EXPAND_HINT} onClick={() => onToggle(y.id)} /></span>
          <span className="min-w-0 truncate text-sm font-bold text-slate-800 uppercase">{y.name || <Empty />}</span>
          <YarnBadges sameNameCount={sameNameCount} warnings={info.priceWarnings} />
          <button type="button" onClick={(e) => { stop(e); act.remove(y); }} aria-label={`${y.name} 삭제`} title="삭제" className={`shrink-0 ml-auto -mr-1 ${CT.icon} hover:text-red-600`}><Trash2 className="w-4 h-4" /></button>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
          <span className="shrink-0 max-w-[90px]"><CategoryChip category={y.category} /></span>
          <SupplierText y={y} info={info} pickedSupplier={pickedSupplier} />
          <span className="ml-auto min-w-0 truncate text-[11px] text-slate-500">{fibers}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2 text-[11px] text-slate-500">
          <span className="min-w-0 truncate">단가 <PriceText info={info} />{info.tariff > 0 && <> · 관세 <span className="font-mono">{info.tariff}%</span></>}{info.freightText !== '0' && <> · 운반비 <span className="font-mono"><FreightText info={info} /></span></>}</span>
          <span className="shrink-0 font-mono" title="단가 수정일">{info.lastPriceDate}</span>
        </div>
        <div className="flex items-baseline justify-between gap-2 text-[11px] text-slate-500">
          <span className="min-w-0 truncate">{y.remarks}</span>
          <span className="shrink-0">내수 {info.hasPrice ? <b className="font-mono text-sm text-blue-700">￦{info.domText}</b> : <Empty />}</span>
        </div>
      </div>
      {open && <div className="bg-slate-50 border-t border-slate-100"><YarnExpand y={y} warnings={info.priceWarnings} exchangeRates={exchangeRates} costSettings={costSettings} /></div>}
    </div>
  );
});

/**
 * @param {Array}    yarns        이 쪽에 보일 원사
 * @param {Function} sameNameOf   (원사) => 같은 이름 원사 수 (2개부터 표시)
 * @param {string}   pickedSupplier 공급처로 거른 이름 ('' = 전체)
 * @param {Object}   act          할 수 있는 일 { edit · remove } — 늘 같은 객체
 */
export const YarnList = ({ yarns, sameNameOf, pickedSupplier = '', exchangeRates, costSettings, act, footer = null }) => {
  const { openIds, toggle } = useOpenRows();
  const [boxRef, wide] = useWideBox(YARN_LIST_WIDE);
  const cols = yarnListCols(wide, num(rateForMarket(exchangeRates, 'domestic')));
  const rowProps = (y) => ({ y, sameNameCount: sameNameOf(y), pickedSupplier, exchangeRates, costSettings, open: openIds.has(y.id), onToggle: toggle, act });
  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <div ref={boxRef} className="hidden md:block overflow-x-auto">
        <table className={yarnListCls(wide)}>
          <colgroup>{cols.map(col => <col key={col.key} className={col.w} />)}</colgroup>
          <thead><tr className={CT.headRow}>{cols.map(col => <th key={col.key} className={`${CT.th} ${col.right ? 'text-right' : ''}`} title={col.title}>{col.label}</th>)}</tr></thead>
          <tbody>{yarns.map(y => <YarnRow key={y.id} {...rowProps(y)} wide={wide} cols={cols.length} />)}</tbody>
        </table>
      </div>
      <div className="md:hidden divide-y divide-slate-200">{yarns.map(y => <YarnCard key={y.id} {...rowProps(y)} />)}</div>
      {footer}
    </div>
  );
};
