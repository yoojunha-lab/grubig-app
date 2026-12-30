import React, { useRef, useState } from 'react';
import {
  ArrowRight, CalendarClock, Edit2, ExternalLink, FileText, Link2, MoreHorizontal, PackageCheck, Plus, Printer, Trash2, Unlink, XCircle,
} from 'lucide-react';
import { DropMenu } from '../common/DropMenu';
import { DEV_REQUEST_STATUS_LABELS } from '../../constants/common';
import {
  DUE_KIND_LABEL, REPLY_WAIT_CLS, devItemLabel, dueKindOfRow, extensionLine, isSheetWithoutOrder, replyWaitOf, rowOdNo, rowTitle,
} from '../../utils/devFlowModel';
import {
  DESIGN_SHEET_STAGES, DEV_REQ_STAGES, canAddItem, canExtendDue, canLinkSheet, nextDevStep, rowDeadline, rowDueBadge, rowEnteredAt, rowExtensions,
  rowStageDays, rowUrgency, shortDay,
} from '../../utils/devRowModel';
import { formatMonthDay } from '../../utils/helpers';
import { DEV_ROW } from './devTableStyle';

// ============================================================
// 개발/설계 현황 — 한 줄의 작은 부품 (PC 표 · 휴대폰 카드 공용 — 두 쪽이 늘 같은 버튼 · 같은 규칙)
//  row: 개발 건 한 줄 (utils/devRowModel 맨 위 설명)
//  info: 줄에 붙는 표시 { moved(방금 옮겨 온 단계 이름), knitAlarm, labdip, analysis(분석표 수) }
//  act: 할 수 있는 일 — DevStatusPage 가 만들어 넘김 (없는 것은 버튼도 안 보임)
//  full: 글자를 줄이지 않고 다 (넓은 표 · 휴대폰). 좁은 표에서는 'D+3' · '올리기' 처럼 짧게 — 색과 설명(마우스를 올리면)은 같음
// ============================================================

const Chip = ({ cls = '', title, children }) => <span className={`${DEV_ROW.chip} ${cls}`} title={title}>{children}</span>;

/** 바이어 칸: 의뢰 바이어 + 담당 / 설계서가 가리키는 의뢰(Drop 등)의 바이어 + 상태 / 예전 가설계서 바이어 / 자체개발 */
export const RowBuyer = ({ row }) => {
  const small = 'ml-1 text-[11px] font-normal text-slate-500';
  if (row.dev) {
    const { buyerName, assignee } = row.dev;
    return (
      <span title={[buyerName || '바이어 없음', assignee && `담당 ${assignee}`].filter(Boolean).join(' · ')}>
        {buyerName || <span className="text-slate-400">—</span>}
        {assignee && <span className={small}>{assignee}</span>}
      </span>
    );
  }
  if (row.linkedDev) {
    const status = DEV_REQUEST_STATUS_LABELS[row.linkedDev.status] || row.linkedDev.status;
    return (
      <span title={`${row.linkedDev.buyerName || '바이어 없음'} — 이 설계서가 가리키는 개발 의뢰는 지금 '${status}'라 이 목록에 없어요`}>
        {row.linkedDev.buyerName || '-'}<span className={small}>(의뢰 {status})</span>
      </span>
    );
  }
  if (row.sheet?.fromTemp?.buyerName) {
    return <span title="가설계서(레시피)에 적은 바이어 — 개발 의뢰는 없어요">{row.sheet.fromTemp.buyerName}<span className={small}>(가설계서)</span></span>;
  }
  return <Chip cls="bg-slate-100 text-slate-600 border-slate-200" title="의뢰 없이 쓴 그루빅 자체개발 설계서">자체개발</Chip>;
};

/** 이름 뒤 표시들 — 아이템 1/2 · 기계 현황 · L/D · 방금 옮겨 온 단계 · 생산 현황 오더 없음 */
export const RowChips = ({ row, info }) => {
  const { item, itemsArticled = 0 } = row;
  const { moved, knitAlarm, labdip } = info;
  const chips = [
    item && {
      key: 'item', cls: 'bg-teal-50 text-teal-700 border-teal-200', text: devItemLabel(item),
      title: `이 개발 의뢰로 아이템 ${item.total}개를 개발해요 — 아이템마다 설계서 · EZ-TEX 번호 · 샘플 오더 · Article이 따로예요 (만든 차례)`,
    },
    item && itemsArticled > 0 && {
      key: 'articled', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: `아이템화 ${itemsArticled}/${item.total}`,
      title: `아이템 ${item.total}개 중 ${itemsArticled}개가 아이템화됐어요 — 모든 아이템이 아이템화 또는 Drop되면 의뢰가 '아이템화 완료'로 닫혀요`,
    },
    knitAlarm && { key: 'knit', cls: 'bg-red-50 text-red-700 border-red-200', text: '⚠ 기계 현황에 없음', title: knitAlarm },
    labdip?.total > 0 && {
      key: 'labdip',
      cls: labdip.rejected ? 'bg-red-50 text-red-700 border-red-200' : 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
      text: labdip.rejected ? `L/D 리젝 ${labdip.rejected}` : `L/D 컨펌 ${labdip.confirmed}/${labdip.total}`,
      title: `이 개발 건으로 의뢰한 L/D ${labdip.ldNos?.join(', ') || ''} — ${labdip.label} (생산 ▾ LAB-DIP에서 봐요)`,
    },
    moved && { key: 'moved', cls: 'bg-sky-50 text-sky-700 border-sky-200', text: `← ${moved}에서`, title: `방금 '${moved}' 칸에서 옮겨 왔어요` },
    isSheetWithoutOrder(row) && {
      key: 'noOrder', cls: 'bg-amber-50 text-amber-800 border-amber-300', text: '생산 현황 오더 없음',
      title: "단계는 '샘플 진행'인데 생산 현황 샘플 오더가 없어요 — [생산 현황에 올리기]를 누르면 오더가 생기고 맨 아래 '샘플 진행' 칸으로 가요",
    },
  ].filter(Boolean);
  if (!chips.length) return null;
  return <span className="shrink-0 max-w-[calc(100%-94px)] flex flex-wrap items-center gap-1">{chips.map(c => <Chip key={c.key} cls={c.cls} title={c.title}>{c.text}</Chip>)}</span>;
};

/** 단계 칸 — 의뢰 단계 · 설계서 단계를 고르고 며칠째인지 / 샘플은 생산 현황의 지금 상황(보기만) */
export const StageCell = ({ row, act, full = false }) => {
  const { dev: d, sheet: s, state } = row;
  const days = rowStageDays(row);
  const since = formatMonthDay(rowEnteredAt(row));
  const wait = d && !s ? replyWaitOf(d) : null;
  const dayText = days == null ? null : (
    <span className={DEV_ROW.sub} title={since ? `${since}부터 이 단계예요` : undefined}>{days <= 0 ? '오늘' : `${days}일째`}</span>
  );
  if (row.kind === 'prod') {
    return (
      <div className="flex items-center gap-1.5 min-w-0">
        {state
          ? <span className={`${DEV_ROW.chip} !text-[11px] leading-5 truncate ${state.cls}`} title={`생산 현황 샘플 오더의 지금 상황 — ${state.label}`}>{state.label}</span>
          : <span className="text-[11px] text-slate-400">—</span>}
        {dayText}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      {s ? (
        <select value={s.stage} onChange={e => act.setSheetStage(row, e.target.value)} aria-label="설계서 단계"
          title="설계서 단계 — EZ-TEX 번호를 [등록]하면 '샘플 진행'으로 저절로 넘어가요"
          className={`${DEV_ROW.field} w-[92px] pl-1 border-indigo-200 hover:border-indigo-400 ring-indigo-200 cursor-pointer`}>
          {DESIGN_SHEET_STAGES.map(st => <option key={st.key} value={st.key} title={st.desc}>{st.label}</option>)}
        </select>
      ) : (
        <select value={d.status} onChange={e => act.setDevStage(row, e.target.value)} aria-label="의뢰 단계" title="단계를 바꾸려면 고르세요"
          className={`${DEV_ROW.field} w-[80px] pl-1 border-slate-300 hover:border-purple-400 ring-purple-200 cursor-pointer`}>
          {DEV_REQ_STAGES.map(st => <option key={st.key} value={st.key} title={st.desc}>{st.label}</option>)}
        </select>
      )}
      {wait ? (
        <Chip cls={REPLY_WAIT_CLS[wait.tone]} title={`'대기 중'으로 넘어가 바이어 회신을 기다린 지 ${wait.days}일 (7일부터 노랑 · 14일부터 빨강)`}>
          {full ? '회신 대기' : '회신'} {wait.days === 0 ? '오늘' : `${wait.days}일`}
        </Chip>
      ) : dayText}
    </div>
  );
};

/** 납기 — 날짜 + D-day */
export const DueDate = ({ row, full = false }) => {
  const due = rowDeadline(row);
  const badge = rowDueBadge(row);
  if (!due) return <span className="text-[11px] text-slate-400" title="납기가 비어 있어요 — 의뢰나 설계서를 열어 넣어 주세요">없음</span>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" title={`${DUE_KIND_LABEL[dueKindOfRow(row)]} ${due}`}>
      <span className="text-xs font-mono font-bold text-slate-700">{shortDay(due)}</span>
      {badge && <Chip cls={badge.cls}>{badge.day}{full && badge.word && ` ${badge.word}`}</Chip>}
    </span>
  );
};

/** [연장] (지연 · 임박 줄만) + 연장한 횟수 (마우스를 올리면 기록 — ▸ 펼치면 전부). [연장] 옆에서는 '1회'만 — 납기 칸에 들어가게 */
export const DueExtend = ({ row, act }) => {
  const list = rowExtensions(row);
  const can = !!act.extend && canExtendDue(row);
  const late = rowUrgency(row) === 'overdue';
  if (!can && !list.length) return null;
  return (
    <>
      {can && (
        <button type="button" onClick={() => act.extend(row)}
          title={`${late ? '납기가 지났어요' : '납기가 3일 안이에요'} — 사유를 적고 납기를 미뤄요 (기록이 남아요)`}
          className={`${DEV_ROW.btn} !px-1.5 bg-white ${late ? 'text-red-600 border-red-300 hover:bg-red-50' : 'text-orange-700 border-orange-300 hover:bg-orange-50'}`}>
          연장
        </button>
      )}
      {list.length > 0 && (
        <Chip cls="bg-sky-50 text-sky-700 border-sky-200 cursor-help" title={`연장 ${list.length}회 · 처음 납기 ${list[0].from || '-'}\n${list.map(e => `· ${extensionLine(e)}`).join('\n')}`}>
          {!can && <><CalendarClock className="w-2.5 h-2.5" />연장 </>}{list.length}회
        </Chip>
      )}
    </>
  );
};

/** 설계서 줄의 EZ-TEX 번호 칸 + [등록] (대표님 요청 2026-10-10)
 *  등록하면 '샘플 진행'으로 넘어가고 생산 현황에 샘플 오더가 생김 (useDesignSheet.registerEztexOrderNo)
 *  번호가 이미 있는 설계서(예전에 등록)는 버튼이 [생산 현황에 올리기] — 같은 번호로 다시 등록 = 샘플 오더 만들기 · 연결
 *  번호 없이 누르면 칸이 빨개지고 '번호를 넣어 주세요' (예전엔 알림 창) */
const EztexRegister = ({ sheet, onSubmit, full }) => {
  const [need, setNeed] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const busyRef = useRef(false);   // 빠르게 두 번 눌러도 한 번만
  const has = !!String(sheet.eztexOrderNo || '').trim();
  const submit = async () => {
    const no = String(inputRef.current?.value || '').trim();
    if (!no) { setNeed(true); inputRef.current?.focus(); return; }
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try { await onSubmit(no); } finally { busyRef.current = false; setBusy(false); }
  };
  return (
    <>
      <input key={`${sheet.id}_${sheet.eztexOrderNo || ''}`} ref={inputRef} type="text" defaultValue={sheet.eztexOrderNo || ''} aria-label="EZ-TEX O/D NO."
        placeholder={need ? '번호를 넣어 주세요' : 'EZ-TEX 번호'} aria-invalid={need || undefined}
        onChange={() => { if (need) setNeed(false); }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit(); }}
        className={`${DEV_ROW.field} flex-1 min-w-0 md:min-w-[72px] max-w-[116px] px-1.5 font-mono uppercase placeholder:normal-case placeholder:font-sans placeholder:font-normal ${need ? 'border-red-400 ring-red-200 placeholder:text-red-600' : 'border-violet-200 ring-violet-200 placeholder:text-slate-400'}`} />
      <button type="button" onClick={submit} disabled={busy}
        title={has
          ? `EZ-TEX ${sheet.eztexOrderNo} 번호로 생산 현황에 샘플 오더를 만들어요 ('샘플 진행'으로)`
          : "EZ-TEX O/D NO.를 넣고 등록하면 '샘플 진행'으로 넘어가고 생산 현황에 샘플 오더가 생겨요"}
        className={`${DEV_ROW.btn} bg-violet-600 border-violet-600 text-white hover:bg-violet-700`}>
        {has ? <><PackageCheck className="w-3 h-3 md:hidden" /> {full ? '생산 현황에 올리기' : '올리기'}</> : '등록'}
      </button>
    </>
  );
};

/** [분석표] — 의뢰만 있는 줄 (대표님 2026-12-20 — 분석표는 개발 의뢰(F-26D…)에 붙음). 없으면 '+ 분석표'(새로 쓰기) · 있으면 '분석표 N'(목록)
 *  해도 되고 안 해도 돼요 — 단계를 막지 않음 (의뢰 접수 의뢰에 처음 저장하면 '분석 중'으로만). 설계서가 있는 줄은 ⋯ 안에 */
const analysisTitle = (dev, count) => (count
  ? `이 의뢰의 분석표 ${count}개 — 보기 · 인쇄 · 번수 바꿔보기 · 새로 쓰기`
  : `받은 스와치를 풀어 본 분석표 쓰기 (해도 되고 안 해도 돼요${dev.status === 'pending' ? " — 저장하면 '분석 중'으로 넘어가요" : ''})`);
const AnalysisButton = ({ dev, count = 0, onClick }) => (
  <button type="button" onClick={onClick} title={analysisTitle(dev, count)}
    className={`${DEV_ROW.btn} ${count ? 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' : 'bg-white text-sky-700 border-dashed border-sky-300 hover:bg-sky-50'}`}>
    {count ? `분석표 ${count}` : '+ 분석표'}
  </button>
);

/** 다음 할 일 — 의뢰: [분석 시작] · [분석 완료] · [개발 확정] · [설계 시작] + 분석표 / 설계서: EZ-TEX 번호 [등록] / 샘플: 오더 번호 + [생산 현황 열기] */
export const NextStep = ({ row, info, act, full = false }) => {
  const { dev: d, sheet: s, order } = row;
  if (row.kind === 'prod') {
    if (!order?.orderNumber) return <span className="text-[11px] text-slate-400">—</span>;
    return (
      <>
        <span className="text-[11px] font-mono font-bold text-slate-600 whitespace-nowrap" title="샘플 오더 번호 (EZ-TEX O/D NO.)">{order.orderNumber}</span>
        {act.openOrder && (
          <button type="button" onClick={() => act.openOrder(row)} title={`생산 현황에서 샘플 오더 ${order.orderNumber} 보기 (진행 · 아이템화 · Drop)`}
            className={`${DEV_ROW.btn} !px-1.5 bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100`}>
            {full ? <><ExternalLink className="w-3 h-3" /> 생산 현황 열기</> : '생산 현황'}
          </button>
        )}
      </>
    );
  }
  if (s) return <EztexRegister sheet={s} full={full} onSubmit={no => act.registerEztex(row, no)} />;
  const step = nextDevStep(d.status);
  return (
    <>
      {d.status === 'confirmed' ? (
        <button type="button" onClick={() => act.startSheet(row)} title="설계서 작성 시작" className={`${DEV_ROW.btn} bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700`}>
          <ArrowRight className="w-3 h-3 hidden md:block" /> 설계 시작
        </button>
      ) : step && (
        <button type="button" onClick={() => act.setDevStage(row, step.next)} title={`다음 단계: ${step.label}`}
          className={`${DEV_ROW.btn} bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700`}>
          <ArrowRight className="w-3 h-3 hidden md:block" /> {step.label}
        </button>
      )}
      {act.analysis && <AnalysisButton dev={d} count={info.analysis} onClick={() => act.analysis(row)} />}
    </>
  );
};

// ⋯ 안의 일 — 예전에 줄마다 늘어놓던 버튼들 (조건 · 하는 일은 그대로). 샘플 진행 줄은 보기 · 바로 가기만 (진행 · Drop은 생산 현황에서)
const moreItems = (row, info, act) => {
  const { dev: d, sheet: s } = row;
  const prod = row.kind === 'prod';
  const printNote = d?.status === 'pending' ? " — 인쇄하면 '분석 중'으로 넘어가요" : '';
  return [
    s && { key: 'sheet', icon: FileText, label: '설계서 열기', tone: 'text-indigo-700', onPick: () => act.openSheet(row) },
    d && {
      key: 'dev', icon: Edit2, label: '의뢰 수정', tone: 'text-blue-700', onPick: () => act.editDev(row),
      desc: prod ? '샘플 납기 · 바이어를 바꾸면 설계서 · 샘플 오더도 바꿀지 물어봐요' : undefined,
    },
    canAddItem(row) && {
      key: 'item', icon: Plus, label: '아이템', tone: 'text-teal-700', onPick: () => act.addItem(row),
      desc: '같은 개발번호로 아이템(설계서)을 하나 더 만들어요 — EZ-TEX 번호 · 샘플 오더 · Article이 따로. 새 설계서 위 [설계서 불러오기]로 스펙을 복사할 수 있어요',
    },
    !prod && d && s && act.analysis && {
      key: 'analysis', icon: Plus, label: info.analysis ? `분석표 ${info.analysis}` : '분석표', tone: 'text-sky-700', onPick: () => act.analysis(row), desc: analysisTitle(d, info.analysis),
    },
    !prod && d && {
      key: 'printKnit', icon: Printer, label: '의뢰서 인쇄 · 편직처 전달용', onPick: () => act.print(row, 'knit'), desc: `오더번호 · 원단명 · 스와치란${printNote}`,
    },
    !prod && d && {
      key: 'printIn', icon: Printer, label: '의뢰서 인쇄 · 내부 전달용', onPick: () => act.print(row, 'internal'), desc: `스와치란 · 의뢰 내용 전체${printNote}`,
    },
    !prod && s && (canLinkSheet(row)
      ? { key: 'link', icon: Link2, label: '의뢰 연결', tone: 'text-violet-700', onPick: () => act.link(row), desc: '이미 있는 개발 의뢰와 이어요' }
      : { key: 'unlink', icon: Unlink, label: '의뢰 연결 해제', onPick: () => act.unlink(row), desc: "설계서는 자체개발 줄로, 의뢰는 '개발 확정' 줄로 나뉘어요" }),
    !prod && {
      key: 'drop', icon: XCircle, label: 'Drop', tone: 'text-red-600', onPick: () => act.drop(row),
      desc: !d ? '설계서를 보관함으로 — 복원할 수 있어요'
        : row.item ? '이 아이템(설계서)만 또는 의뢰 전체를 — 사유를 고르고 보관함에 남겨요'
          : s ? '의뢰와 설계서를 같이 — 사유를 고르고 보관함에 남겨요' : '의뢰를 미진행으로 — 사유를 고르고 보관함에 남겨요',
    },
    !prod && {
      key: 'delete', icon: Trash2, label: s ? '설계서 삭제' : '의뢰 삭제', tone: 'text-red-600', onPick: () => act.remove(row),
      desc: `영구 삭제 — 복구할 수 없어요. ${!s || !d ? '보관만 하려면 Drop' : row.item ? '의뢰와 다른 아이템은 남아요' : "의뢰는 남아서 '개발 확정' 줄로 돌아가요"}`,
    },
  ];
};

/** 줄 끝 [⋯] — 자주 안 쓰는 일 모음 (공용 드롭다운) */
export const RowMore = ({ row, info, act }) => (
  <DropMenu items={moreItems(row, info, act)} title={`${rowOdNo(row) || '자체개발'} · ${rowTitle(row)}`} width={300} caret={false}
    label={row.kind === 'prod' ? '다른 할 일 (설계서 · 의뢰 수정 …)' : '다른 할 일 (수정 · 인쇄 · Drop · 삭제 …)'}
    className="h-7 w-8 md:h-6 md:w-7 inline-flex items-center justify-center rounded text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 border border-slate-200 md:border-transparent bg-white md:bg-transparent">
    <MoreHorizontal className="w-4 h-4" />
  </DropMenu>
);
