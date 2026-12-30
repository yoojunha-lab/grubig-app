import React from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { ExpandButton } from '../common/ExpandButton';
import { ExpandRow } from '../common/ExpandRow';
import { CT } from '../counsel/counselTableStyle';
import { sheetKnitText } from '../fabric/fabricRowModel';
import { useOpenRows } from '../../hooks/useOpenRows';
import { useWideBox } from '../../hooks/useWideBox';
import { DEV_STAGE_SECTIONS, extensionLine, rowOdNo, rowTitle, showSheetName } from '../../utils/devFlowModel';
import { rowDueDates, rowExtensions, rowStageHistory, rowUrgency } from '../../utils/devRowModel';
import { DueDate, DueExtend, NextStep, RowBuyer, RowChips, RowMore, StageCell } from './DevRowParts';
import { DEV_LIST_WIDE, DEV_ROW, devListCls, devListCols } from './devTableStyle';

// ============================================================
// 개발/설계 현황 — 목록 (2026-12-30 대표님 'UI/UX 리뷰해서 적용 — 보기 쉽고 직관적으로')
//  개발 건 하나 = 한 줄. 줄을 누르면 고치는 창(설계서가 있으면 설계서, 없으면 의뢰), 앞의 ▸ 를 누르면 그 자리에서 펼쳐 보기만
//  단계 칸(의뢰 접수 → 분석 중 → 대기 중 → 개발 확정 → 설계서 작성 → 샘플 진행)이 표 하나에 차례로 — 칸 이름 줄을 누르면 접힘
//  PC: 표 · 휴대폰: 카드 — 줄 안의 버튼은 DevRowParts 하나를 같이 씀
//  칸 폭 · 글자 모양은 devTableStyle
// ============================================================

const stop = (e) => e.stopPropagation();
const HEAD_BG = { dev: 'bg-purple-50', sheet: 'bg-indigo-50', prod: 'bg-amber-50' };
const HEAD_BAR = { dev: 'bg-purple-500', sheet: 'bg-indigo-500', prod: 'bg-amber-500' };
// 급한 줄은 맨 왼쪽 색 막대 (지연 빨강 · 임박 주황)
const URGENT_BAR = { overdue: 'shadow-[inset_3px_0_0_#ef4444]', urgent: 'shadow-[inset_3px_0_0_#fb923c]', normal: '' };
const EXPAND_HINT = '의뢰 내용 · 단계 기록 · 납기 · L/D 펼치기';
const nameOf = (row) => `${rowOdNo(row) || '자체개발'} ${rowTitle(row)}`;
const articleOf = (row) => String(row.sheet?.articleNo || '').trim();

/** 단계 칸 이름 줄 — 건수 · 지연 · 이 칸의 납기가 무엇인지 · 할 일 한 줄. 누르면 접기 / 펼치기 (0건이면 흐리게) */
const SectionHead = ({ sec, count = 0, overdue = 0, awaiting = 0, folded, onToggle }) => {
  const empty = !count;
  return (
    <button type="button" onClick={() => !empty && onToggle()} aria-expanded={empty ? undefined : !folded}
      title={empty ? `${sec.label} — 지금 이 단계에 있는 개발 건이 없어요` : `${folded ? '눌러서 펼치기' : '눌러서 접기'} — ${sec.hint}`}
      className={`w-full flex items-center gap-2 px-1.5 py-1 text-left ${empty ? 'cursor-default' : ''}`}>
      {empty ? <span className="w-3.5 shrink-0" /> : folded ? <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
      <span className={`w-1 h-4 rounded-full shrink-0 ${empty ? 'bg-slate-200' : HEAD_BAR[sec.group]}`} aria-hidden="true" />
      <span className={`text-sm font-extrabold whitespace-nowrap ${empty ? 'text-slate-400' : 'text-slate-800'}`}>{sec.label}</span>
      <span className={`text-[11px] font-extrabold px-1.5 rounded-full border bg-white whitespace-nowrap ${empty ? 'text-slate-400 border-slate-200' : 'text-slate-600 border-slate-300'}`}>{count}건</span>
      {overdue > 0 && <span className="text-[11px] font-extrabold px-1 rounded bg-red-500 text-white whitespace-nowrap">지연 {overdue}</span>}
      {awaiting > 0 && <span className="text-[11px] font-extrabold px-1 rounded border bg-white text-amber-800 border-amber-300 whitespace-nowrap" title="샘플은 끝났는데 아직 아이템화 · Drop 을 안 정한 것 — 생산 현황에서 정해요">아이템화 대기 {awaiting}</span>}
      {empty ? <span className="text-[11px] text-slate-400">없음</span>
        : folded ? <span className="text-[11px] font-bold text-slate-500">접혀 있어요 — 눌러서 펼치기</span>
          : (
            <>
              <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap" title="이 칸 줄의 납기가 어떤 날짜인지">납기 = {sec.dueLabel}</span>
              <span className="hidden md:block text-[11px] text-slate-500 truncate min-w-0">{sec.hint}</span>
            </>
          )}
    </button>
  );
};

/** 품목명 — (ARTICLE 칸이 없으면 Article) + 이름 + 설계서 원단명(다를 때) + 표시들. 이름을 먼저 줄이고(…), 그래도 모자라면 표시끼리 아래로 (이름 자리는 88px 남김 — RowChips) */
const TitleCell = ({ row, info, withArticle }) => {
  const sheetName = showSheetName(row) ? row.sheet.fabricName || '원단명 미입력' : '';
  const article = withArticle ? articleOf(row) : '';
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <div className="min-w-0 truncate" title={[article, rowTitle(row), sheetName && `설계서: ${sheetName}`].filter(Boolean).join('\n')}>
        {article && <span className={`${DEV_ROW.article} leading-none mr-1.5`}>{article}</span>}
        <span className={DEV_ROW.title}>{rowTitle(row)}</span>
        {sheetName && <span className={`${DEV_ROW.sheetName} leading-none ml-1.5`}><FileText className="w-3 h-3 inline -mt-0.5" /> {sheetName}</span>}
      </div>
      <RowChips row={row} info={info} />
    </div>
  );
};

/** 펼친 내용 — 보기만. 적은 것이 있는 줄만 나옴 */
const DevExpand = ({ row, info }) => {
  const { dev: d, sheet: s } = row;
  const spec = d?.targetSpec || {};
  const line = (...parts) => parts.filter(Boolean).join(' · ');
  const unlessTitle = (name) => (name && name !== rowTitle(row) ? name : '');   // 줄에 이미 보이는 이름은 되풀이하지 않음
  const request = d && line(unlessTitle(d.devItem), d.requestDate && `의뢰 일자 ${d.requestDate}`, d.assignee && `담당 ${d.assignee}`, spec.targetPrice && `타겟 단가 ${spec.targetPrice}`);
  const wanted = line(unlessTitle(spec.composition), spec.widthWeight, spec.feeling);
  const notes = [spec.otherRequests, spec.customerNotes && `바이어 특이사항: ${spec.customerNotes}`, d?.swatchNote && `스와치: ${d.swatchNote}`].filter(Boolean).join('\n');
  const knit = s && line(s.knitting?.factory, s.knitting?.structure, sheetKnitText(s));
  const sheet = s && line(unlessTitle(s.fabricName || '원단명 미입력'), articleOf(row) && `Article ${articleOf(row)}`, s.eztexOrderNo && `EZ-TEX ${s.eztexOrderNo}`, knit && `편직 ${knit}`);
  const history = rowStageHistory(row);
  const dues = rowDueDates(row);
  const extensions = rowExtensions(row);
  // '이름 날짜' 여럿 — 좁으면 묶음째 다음 줄로
  const days = (list, mark) => (
    <div className="flex flex-wrap gap-x-1">
      {list.map((x, i) => <span key={x.label} className="whitespace-nowrap">{i > 0 && <span className="text-slate-400">{mark} </span>}{x.label} <b className="font-mono text-slate-600">{x.day}</b></span>)}
    </div>
  );
  return (
    <div className="py-1.5 pl-3 md:pl-9 pr-3 space-y-0.5 cursor-default" onClick={stop}>
      {request && <ExpandRow label="의뢰">{request}</ExpandRow>}
      {wanted && <ExpandRow label="원하는 스펙"><span className="break-words">{wanted}</span></ExpandRow>}
      {notes && <ExpandRow label="요청 · 메모"><span className="whitespace-pre-line break-words">{notes}</span></ExpandRow>}
      {sheet && <ExpandRow label="설계서">{sheet}</ExpandRow>}
      {info.knitAlarm && <ExpandRow label="기계 확인"><span className="font-bold text-red-700">⚠ {info.knitAlarm}</span></ExpandRow>}
      {history.length > 0 && <ExpandRow label="단계 기록">{days(history, '→')}</ExpandRow>}
      <ExpandRow label="납기">{dues.length ? days(dues, '·') : <span className="text-slate-500">적은 날짜가 없어요</span>}</ExpandRow>
      {extensions.length > 0 && (
        <ExpandRow label="연장 기록">{extensions.map((e, i) => <div key={i} className="break-words">{extensionLine(e)}</div>)}</ExpandRow>
      )}
      {info.labdip?.total > 0 && <ExpandRow label="L/D">{line(info.labdip.ldNos?.join(', '), info.labdip.label)}</ExpandRow>}
    </div>
  );
};

const DevRow = ({ row, info, act, open, onToggle, wide, cols }) => (
  <>
    <tr onClick={() => act.open(row)} className={`${CT.row} ${open ? 'bg-indigo-50/40' : ''}`}>
      <td className={`p-0 text-center ${URGENT_BAR[rowUrgency(row)]}`} onClick={stop}><ExpandButton open={open} name={nameOf(row)} hint={EXPAND_HINT} onClick={onToggle} /></td>
      <td className={CT.td}><span className={DEV_ROW.odNo}>{rowOdNo(row) || <span className="font-sans text-[11px] text-slate-500">{row.dev ? '—' : '자체'}</span>}</span></td>
      <td className={CT.td}><div className="truncate text-xs font-bold text-slate-700"><RowBuyer row={row} /></div></td>
      {wide && <td className={CT.td}><div className={`${DEV_ROW.article} truncate`} title={articleOf(row) || undefined}>{articleOf(row) || <span className="font-normal text-slate-400">—</span>}</div></td>}
      <td className="px-1.5 py-1 align-middle leading-5"><TitleCell row={row} info={info} withArticle={!wide} /></td>
      <td className="px-1.5 py-0.5 cursor-default" onClick={stop}><StageCell row={row} act={act} full={wide} /></td>
      <td className="px-1.5 py-0.5"><div className="flex items-center gap-1"><DueDate row={row} full={wide} /><span className="contents" onClick={stop}><DueExtend row={row} act={act} /></span></div></td>
      <td className="px-1.5 py-0.5 cursor-default" onClick={stop}><div className="flex items-center gap-1 min-w-0"><NextStep row={row} info={info} act={act} full={wide} /></div></td>
      <td className="p-0 text-center cursor-default" onClick={stop}><RowMore row={row} info={info} act={act} /></td>
    </tr>
    {open && <tr className={CT.open}><td colSpan={cols} className="p-0"><DevExpand row={row} info={info} /></td></tr>}
  </>
);

/** 휴대폰 — 개발 건 하나 = 세 줄 (번호 · 바이어 · 납기 [연장] / 이름 / 단계 · 다음 할 일 · ⋯) */
const DevCard = ({ row, info, act, open, onToggle }) => (
  <div className={URGENT_BAR[rowUrgency(row)]}>
    <div onClick={() => act.open(row)} className="px-3 py-2 cursor-pointer active:bg-indigo-50/50">
      <div className="flex items-center gap-1.5">
        <span className="shrink-0 -ml-1.5" onClick={stop}><ExpandButton open={open} name={nameOf(row)} hint={EXPAND_HINT} onClick={onToggle} /></span>
        <span className={DEV_ROW.odNo}>{rowOdNo(row) || <span className="font-sans text-slate-500">{row.dev ? '—' : '자체'}</span>}</span>
        <span className="truncate min-w-0 text-xs font-bold text-slate-700"><RowBuyer row={row} /></span>
        <span className="ml-auto shrink-0 flex items-center gap-1"><DueDate row={row} full /><span className="contents" onClick={stop}><DueExtend row={row} act={act} /></span></span>
      </div>
      <div className="mt-0.5 leading-5"><TitleCell row={row} info={info} withArticle /></div>
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap" onClick={stop}>
        <StageCell row={row} act={act} />
        {/* 번호가 이미 있는 줄은 버튼 이름이 길어서([생산 현황에 올리기]) 한 줄 아래로 */}
        <span className={`flex items-center gap-1 flex-wrap justify-end ${row.kind !== 'prod' && row.sheet?.eztexOrderNo ? 'basis-full' : 'flex-1 min-w-[150px]'}`}><NextStep row={row} info={info} act={act} full /><RowMore row={row} info={info} act={act} /></span>
      </div>
    </div>
    {open && <div className="bg-slate-50 border-t border-slate-100"><DevExpand row={row} info={info} /></div>}
  </div>
);

/**
 * @param {Map}      rowsByStage 단계 key → 줄들 (정렬 · 거르기를 마친 것)
 * @param {Object}   counts      devStageCounts 결과 (건수 · 지연)
 * @param {number}   awaiting    샘플 진행 가운데 '아이템화 대기' 수
 * @param {Set}      folded      접은 칸 · onToggleFold(key)
 * @param {Function} infoOf      (줄) => 줄에 붙는 표시 (DevRowParts 맨 위 설명)
 * @param {Object}   act         할 수 있는 일
 */
export const DevList = ({ rowsByStage, counts, awaiting = 0, folded, onToggleFold, infoOf, act }) => {
  const { openIds, toggle } = useOpenRows();
  const [boxRef, wide] = useWideBox(DEV_LIST_WIDE);
  const cols = devListCols(wide);
  const sections = DEV_STAGE_SECTIONS.map(sec => ({
    sec,
    rows: rowsByStage.get(sec.key) || [],
    head: (
      <SectionHead sec={sec} count={counts[sec.key]?.count} overdue={counts[sec.key]?.overdue} awaiting={sec.key === 'sample' ? awaiting : 0}
        folded={folded.has(sec.key)} onToggle={() => onToggleFold(sec.key)} />
    ),
  }));
  const rowProps = (row) => ({ row, info: infoOf(row), act, open: openIds.has(row.key), onToggle: () => toggle(row.key) });
  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <div ref={boxRef} className="hidden md:block overflow-x-auto">
        <table className={devListCls(wide)}>
          <thead>
            <tr className={CT.headRow}>
              {cols.map(col => <th key={col.key} className={`${CT.th} ${col.cls}`} title={col.title}>{col.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {sections.map(({ sec, rows, head }) => (
              <React.Fragment key={sec.key}>
                {/* 단계 이름 줄 — 위 단계 줄을 누르면 여기로 내려옴 (id) */}
                <tr id={`dev-stage-${sec.key}`} style={{ scrollMarginTop: 80 }} className={`border-b ${rows.length ? HEAD_BG[sec.group] : ''}`}>
                  <td colSpan={cols.length} className="p-0">{head}</td>
                </tr>
                {!folded.has(sec.key) && rows.map(row => <DevRow key={row.key} {...rowProps(row)} wide={wide} cols={cols.length} />)}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="md:hidden divide-y divide-slate-200">
        {sections.map(({ sec, rows, head }) => (
          <React.Fragment key={sec.key}>
            <div id={`dev-stage-m-${sec.key}`} style={{ scrollMarginTop: 80 }} className={rows.length ? HEAD_BG[sec.group] : ''}>{head}</div>
            {!folded.has(sec.key) && rows.map(row => <DevCard key={row.key} {...rowProps(row)} />)}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
