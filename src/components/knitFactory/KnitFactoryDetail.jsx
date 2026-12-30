import React, { useMemo, useState } from 'react';
import {
  Phone, Printer, MapPin, User, Pencil, CalendarCheck, Coins, StickyNote, Send, Trash2, Check, X, FileText, Factory, History, Loader2,
  ArrowLeft, Map as MapIcon, Navigation,
} from 'lucide-react';
import {
  factoryTotals, sameFactoryName, checkState, fmtNum, kakaoLinkTo, kakaoLinkSearch, geocodeQuery,
  MEMO_KINDS, memoKindOf, memoKindInfo, isContactKind, sortMemos, lastContactRecord,
} from '../../utils/knitFactoryModel';
import { DESIGN_STAGES } from '../../constants/common';
import { todayLocalISO } from '../../utils/helpers';
import { CheckBadge, KnitBlocks, KnitJobChips, MemoKindChip } from './KnitParts';
import { KnitEquipmentEditor } from './KnitEquipmentEditor';

// ============================================================
// 편직처 기계 현황 — 편직처 한 곳 보기 (대표님 요청 2026-11-23, 2차: 목록에서 눌러서 열고 ← 로 목록으로 — 견적서 화면과 같은 모양)
//  · 연락처 · 주소(카카오맵 링크) · 편직료 / 기계 현황(종류 + 인치 묶음 — 기계 줄 + 보유 가마) / 메모 / 우리 작업 이력
//  · '지금 가마' 칸을 누르면 바로 바꿈 (확인일 오늘로) · [오늘 확인함]
//  · 메모 종류 메모 / 방문 / 통화 (2026-11-24, 개발 고도화 3단계) — 방문 · 통화는 날짜를 고르고, 남기면 확인일도 그 날로(더 최근일 때만)
//    메모 목록은 날짜 최신 순 · 칩으로 종류 표시 (예전 메모 = 메모)
// ============================================================

const MEMO_ICONS = { memo: StickyNote, visit: MapPin, call: Phone };
const MEMO_PLACEHOLDER = {
  memo: '거래 관계 · 잘하는 원단 · 통화 내용 … (Ctrl+Enter로 남기기)',
  visit: '다녀온 내용 — 본 기계 · 가마 · 만난 사람 … (Ctrl+Enter로 남기기)',
  call: '통화 내용 — 물어본 기계 · 가마 · 일정 … (Ctrl+Enter로 남기기)',
};

/** 메모 · 방문 · 통화 고르기 + 방문 · 통화한 날 */
const MemoKindPicker = ({ kind, onKind, date, onDate, today }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    <span className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 gap-0.5">
      {MEMO_KINDS.map(k => {
        const Icon = MEMO_ICONS[k.key];
        const on = kind === k.key;
        return (
          <button key={k.key} type="button" onClick={() => onKind(k.key)}
            className={`text-[11px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${on ? `${k.tone} shadow-sm` : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            <Icon className="w-3 h-3" /> {k.label}
          </button>
        );
      })}
    </span>
    {isContactKind(kind) && (
      <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
        {kind === 'visit' ? '다녀온 날' : '통화한 날'}
        <input type="date" value={date} max={today} onChange={e => onDate(e.target.value)}
          className="border border-slate-300 rounded-md px-1.5 py-0.5 text-[11px] font-mono outline-none focus:ring-2 ring-violet-200" />
      </label>
    )}
  </div>
);

const Section = ({ icon: Icon, title, right, children }) => (
  <section className="space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <h4 className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5"><Icon className="w-3.5 h-3.5 text-violet-500" /> {title}</h4>
      {right}
    </div>
    {children}
  </section>
);

const telHref = (s) => `tel:${String(s || '').split('/')[0].replace(/[^\d+]/g, '')}`;
const stageLabel = (key) => DESIGN_STAGES.find(s => s.key === key)?.label || '설계서 작성';
const sheetNo = (s) => s.eztexOrderNo || s.articleNo || s.devOrderNo || '(번호 없음)';
// 저장 시각 → 이 PC 날짜 (ISO 글자를 그냥 자르면 UTC라 오전 9시 전은 전날로 보임)
const dateOf = (iso) => {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return String(iso);
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : todayLocalISO(d);
};
const ORDER_STATUS = { active: '진행 중', on_hold: '보류', completed: '완료' };

const MemoItem = ({ memo, today, onSave, onDelete }) => {
  const kind0 = memoKindOf(memo);
  const date0 = memo.date || today;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(memo.text || '');
  const [kind, setKind] = useState(kind0);
  const [date, setDate] = useState(date0);
  const [busy, setBusy] = useState(false);
  const reset = () => { setEditing(false); setText(memo.text || ''); setKind(kind0); setDate(date0); };
  const save = async () => {
    const same = text.trim() === (memo.text || '') && kind === kind0 && (!isContactKind(kind) || date === date0);
    if (!text.trim() || same) { reset(); return; }
    setBusy(true);
    // 날짜는 방문 · 통화일 때만 넘김 (메모는 남긴 날 그대로)
    try { if (await onSave(text, { kind, ...(isContactKind(kind) ? { date } : {}) })) setEditing(false); } finally { setBusy(false); }
  };
  return (
    <li className="group border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white">
      <div className="flex items-center gap-2 text-[10px] text-slate-400">
        <MemoKindChip memo={memo} />
        <span className="font-bold text-slate-500">{memo.date}</span>
        {memo.by && <span>{memo.by}</span>}
        {memo.writtenAt && <span title="날짜를 골라 나중에 남긴 기록">· {memo.writtenAt} 남김</span>}
        {memo.editedAt && <span>· {memo.editedAt} 고침</span>}
        {!editing && (
          <span className="ml-auto flex gap-1 opacity-60 group-hover:opacity-100">
            <button type="button" onClick={() => setEditing(true)} title="메모 고치기 (종류 · 날짜도)" className="p-0.5 hover:text-violet-600"><Pencil className="w-3 h-3" /></button>
            <button type="button" onClick={onDelete} title="메모 지우기" className="p-0.5 hover:text-red-600"><Trash2 className="w-3 h-3" /></button>
          </span>
        )}
      </div>
      {editing ? (
        <div className="mt-1 space-y-1">
          <MemoKindPicker kind={kind} onKind={setKind} date={date} onDate={setDate} today={today} />
          <textarea value={text} onChange={e => setText(e.target.value)} rows={Math.min(8, Math.max(2, text.split('\n').length))}
            className="w-full border border-slate-300 rounded-md px-2 py-1 text-xs outline-none focus:ring-2 ring-violet-200" autoFocus />
          <div className="flex justify-end gap-1">
            <button type="button" onClick={reset} className="text-[11px] font-bold text-slate-500 px-2 py-0.5 rounded hover:bg-slate-100 inline-flex items-center gap-1"><X className="w-3 h-3" /> 취소</button>
            <button type="button" onClick={save} disabled={busy} className="text-[11px] font-bold text-white bg-violet-600 px-2 py-0.5 rounded hover:bg-violet-700 inline-flex items-center gap-1 disabled:opacity-50">
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} 저장
            </button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-700 whitespace-pre-wrap mt-0.5">{memo.text}</p>
      )}
    </li>
  );
};

export const KnitFactoryDetail = ({
  factory,
  config,
  designSheets = [],
  orders = [],
  today,
  onBack,               // [← 목록으로]
  onEdit, onAddMemo, onUpdateMemo, onDeleteMemo, onMarkChecked, onSetGauge,
  onSaveEquipment,      // ({ machines, cylinders }) => 저장했으면 true — [기계 수정]
  knitFactories = [],   // 제조사 자동 완성
  onEquipDirtyChange,   // (편집 중 저장 안 한 변경 있음) — 편직처 화면이 나갈 때 묻기
  equipSaveRef,         // 기계 수정 칸의 저장 함수를 거는 자리 ('저장할까요?'의 [저장하고 나가기])
  onLeaveEquip,         // (할 일) => 저장 안 한 변경이 있으면 먼저 묻고 — [취소]
  showToast,
  jobs = [],            // 이 편직처의 편직 중 · 대기 오더 (knitJobsFor — 생산 현황 연결)
  onShowOnMap,          // 지도 화면에서 이 편직처 보기
  onOpenSheet,          // (설계서) => 설계서 열기
}) => {
  const todayISO = today || todayLocalISO();
  const [memoText, setMemoText] = useState('');
  const [memoKind, setMemoKind] = useState('memo');       // 메모 · 방문 · 통화 (2026-11-24, 개발 고도화 3단계)
  const [memoDate, setMemoDate] = useState(todayISO);     // 방문 · 통화한 날
  const [memoBusy, setMemoBusy] = useState(false);
  const memos = useMemo(() => sortMemos(factory.memos), [factory.memos]);
  const lastContact = lastContactRecord(factory.memos);
  const [checkBusy, setCheckBusy] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [editingEquip, setEditingEquip] = useState(false);   // [기계 수정] 중
  const [showAllLog, setShowAllLog] = useState(false);       // 수정 기록 모두 보기
  const changeLog = Array.isArray(factory.changeLog) ? factory.changeLog : [];
  const unplacedJobs = jobs.filter(j => !j.blockKey);
  const totals = factoryTotals(factory, config);
  const closeEquipEditor = () => setEditingEquip(false);
  const st = checkState(factory, today);

  const sheets = useMemo(() => designSheets
    .filter(s => sameFactoryName(s?.knitting?.factory, factory.name))
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))), [designSheets, factory.name]);
  const knitOrders = useMemo(() => orders
    .filter(o => sameFactoryName(o?.steps?.knitting?.vendor, factory.name))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))), [orders, factory.name]);
  const HISTORY_LIMIT = 6;

  const submitMemo = async () => {
    if (!memoText.trim() || memoBusy) return;
    setMemoBusy(true);
    try {
      if (await onAddMemo(memoText, { kind: memoKind, date: isContactKind(memoKind) ? memoDate : todayISO })) {
        setMemoText(''); setMemoKind('memo'); setMemoDate(todayISO);
      }
    } finally { setMemoBusy(false); }
  };
  const check = async () => {
    if (checkBusy) return;
    setCheckBusy(true);
    try { await onMarkChecked(); } finally { setCheckBusy(false); }
  };

  const contacts = (factory.contacts || []).filter(c => c.name || c.mobile);
  const addresses = (factory.addresses || []).filter(Boolean);
  const routeLink = factory.geo ? kakaoLinkTo(factory.name, factory.geo) : '';
  const searchLink = kakaoLinkSearch(geocodeQuery(factory));

  return (
    <div className="space-y-4">
      {/* 머리 — 견적서 화면처럼 ← 를 누르면 편직처 목록으로 */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xl font-extrabold text-slate-800 flex items-center gap-2 flex-wrap">
            <button type="button" onClick={onBack} title="편직처 목록으로" className="text-slate-400 hover:text-violet-600 hover:bg-slate-100 p-1.5 -ml-1.5 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <Factory className="w-5 h-5 text-violet-600 shrink-0" /> {factory.name}
            {factory.region && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">{factory.region}</span>}
          </h3>
          <div className="mt-1 sm:pl-9 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
            <CheckBadge factory={factory} today={today} />
            <span>기계 <b className="text-slate-700">{totals.total ? `${fmtNum(totals.total)}대` : '대수 미기재'}</b> · {totals.lines}줄</span>
            {totals.cylinderLines > 0 && <span>· 보유 가마 <b className="text-slate-700">{totals.cylinders ? `${fmtNum(totals.cylinders)}개` : `${totals.cylinderLines}종`}</b></span>}
            {lastContact && <span title="메모에 남긴 마지막 방문 · 통화 기록">· 최근 {memoKindInfo(lastContact.kind).label} <b className="text-slate-700">{lastContact.date}</b></span>}
          </div>
        </div>
        <div className="flex gap-1.5 shrink-0 flex-wrap">
          <button type="button" onClick={check} disabled={checkBusy || st.days === 0}
            title={st.days === 0 ? '오늘 이미 확인했어요' : '편직처에 기계 현황을 확인했으면 눌러 주세요 (확인일이 오늘로)'}
            className="bg-white border border-emerald-300 text-emerald-700 px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40">
            {checkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CalendarCheck className="w-3.5 h-3.5" />} 오늘 확인함
          </button>
          <button type="button" onClick={onEdit}
            className="bg-violet-600 text-white px-3 py-1.5 rounded-lg hover:bg-violet-700 text-xs font-bold inline-flex items-center gap-1">
            <Pencil className="w-3.5 h-3.5" /> 정보 수정
          </button>
        </div>
      </div>

      {/* 연락처 · 주소 · 편직료 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
          {factory.phone && <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-slate-400" /><span className="text-slate-500 w-8">전화</span><a href={telHref(factory.phone)} className="font-bold text-slate-800 hover:text-violet-700">{factory.phone}</a></p>}
          {factory.fax && <p className="flex items-center gap-1.5"><Printer className="w-3.5 h-3.5 text-slate-400" /><span className="text-slate-500 w-8">팩스</span><span className="font-bold text-slate-800">{factory.fax}</span></p>}
          {contacts.map(c => (
            <p key={c.id} className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-bold text-slate-700">{c.name || '담당자'}</span>
              {c.mobile && <a href={telHref(c.mobile)} className="text-slate-800 hover:text-violet-700 font-mono">{c.mobile}</a>}
            </p>
          ))}
          {!factory.phone && !factory.fax && !contacts.length && <p className="text-slate-400">연락처가 없어요.</p>}
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
          {addresses.length ? addresses.map((a, i) => (
            <p key={i} className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400 mt-px shrink-0" />
              <span className="text-slate-800">{a}{i === 0 && addresses.length > 1 && <span className="ml-1 text-[10px] text-slate-400">(대표)</span>}</span>
            </p>
          )) : <p className="text-slate-400 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> 주소가 없어요.</p>}
          {addresses.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {onShowOnMap && (
                <button type="button" onClick={onShowOnMap} className="text-[11px] font-bold text-violet-700 bg-white border border-violet-200 rounded px-1.5 py-0.5 inline-flex items-center gap-1 hover:bg-violet-50">
                  <MapIcon className="w-3 h-3" /> 지도에서 보기
                </button>
              )}
              <a href={routeLink || searchLink} target="_blank" rel="noreferrer"
                className="text-[11px] font-bold text-amber-800 bg-yellow-50 border border-yellow-300 rounded px-1.5 py-0.5 inline-flex items-center gap-1 hover:bg-yellow-100">
                <Navigation className="w-3 h-3" /> {routeLink ? '카카오맵 길찾기' : '카카오맵에서 찾기'}
              </a>
              {factory.geo?.byName && <span className="text-[10px] text-amber-700" title="주소로 못 찾아서 편직처 이름으로 찾은 위치예요">지도 위치는 이름으로 찾음 — 확인 필요</span>}
            </div>
          )}
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
          <p className="font-bold text-slate-500 flex items-center gap-1.5 mb-1"><Coins className="w-3.5 h-3.5 text-slate-400" /> 편직료</p>
          {factory.knitFee ? <p className="text-slate-800 whitespace-pre-wrap">{factory.knitFee}</p> : <p className="text-slate-400">적은 편직료가 없어요.</p>}
        </div>
      </div>

      {/* 기계 현황 */}
      <Section icon={Factory} title={editingEquip ? '기계 현황 — 수정 중' : '기계 현황'}
        right={editingEquip ? null : (
          <span className="flex items-center gap-2">
            <span className="hidden md:inline text-[10px] text-slate-400 text-right">같은 종류 · 같은 인치 기계끼리 가마를 돌려 써요 · '지금 가마'를 누르면 바로 바꿔요 · 침수 ≈ 회색 = 계산 값</span>
            {onSaveEquipment && (
              <button type="button" onClick={() => setEditingEquip(true)}
                className="shrink-0 text-xs font-bold text-white bg-violet-600 rounded-lg px-3 py-1.5 hover:bg-violet-700 inline-flex items-center gap-1">
                <Pencil className="w-3.5 h-3.5" /> 기계 수정
              </button>
            )}
          </span>
        )}>
        {editingEquip
          ? <KnitEquipmentEditor factory={factory} config={config} knitFactories={knitFactories}
              onSave={onSaveEquipment} onClose={closeEquipEditor} onDirtyChange={onEquipDirtyChange} saveRef={equipSaveRef} onLeave={onLeaveEquip} showToast={showToast} />
          : (
            <>
              {unplacedJobs.length > 0 && (
                <div className="mb-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-bold">생산 현황 오더 (어느 기계인지 모름 — 설계서 편직 사양이 없거나 기계 현황에 없어요)</span>
                  <KnitJobChips jobs={unplacedJobs} />
                </div>
              )}
              <KnitBlocks factory={factory} config={config} onSetGauge={onSetGauge} jobs={jobs} />
            </>
          )}
      </Section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 메모 */}
        <Section icon={StickyNote} title={`메모 · 방문 · 통화 ${memos.length ? `(${memos.length})` : ''}`}>
          <MemoKindPicker kind={memoKind} onKind={setMemoKind} date={memoDate} onDate={setMemoDate} today={todayISO} />
          {isContactKind(memoKind) && (
            <p className="text-[10px] text-slate-500">
              {memoKindInfo(memoKind).label} 기록을 남기면 확인일도 그 날로 바뀌어요 (지금 확인일{factory.checkedAt ? ` ${factory.checkedAt}` : ''}보다 최근일 때만).
            </p>
          )}
          <div className="flex gap-1.5">
            <textarea value={memoText} onChange={e => setMemoText(e.target.value)} rows={2}
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submitMemo(); }}
              placeholder={MEMO_PLACEHOLDER[memoKind] || MEMO_PLACEHOLDER.memo}
              className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 ring-violet-200 resize-y" />
            <button type="button" onClick={submitMemo} disabled={!memoText.trim() || memoBusy}
              className="self-stretch bg-violet-600 text-white px-3 rounded-lg hover:bg-violet-700 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40">
              {memoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} 남기기
            </button>
          </div>
          {memos.length > 0 ? (
            <ul className="space-y-1.5 max-h-[320px] overflow-y-auto pr-0.5">
              {memos.map(m => (
                <MemoItem key={m.id} memo={m} today={todayISO} onSave={(t, opts) => onUpdateMemo(m.id, t, opts)} onDelete={() => onDeleteMemo(m.id)} />
              ))}
            </ul>
          ) : <p className="text-xs text-slate-400">메모가 없어요.</p>}
        </Section>

        {/* 우리 작업 이력 */}
        <Section icon={History} title="우리 작업 이력"
          right={<span className="text-[10px] text-slate-400">설계서 {sheets.length}건 · 생산 오더 {knitOrders.length}건</span>}>
          {!sheets.length && !knitOrders.length ? (
            <p className="text-xs text-slate-400">'{factory.name}'(으)로 적힌 설계서 · 생산 오더가 없어요.</p>
          ) : (
            <div className="space-y-2">
              {sheets.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-slate-500 mb-1">설계서 (편직처)</p>
                  <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                    {(showAllHistory ? sheets : sheets.slice(0, HISTORY_LIMIT)).map(s => (
                      <li key={s.id}>
                        <button type="button" onClick={() => onOpenSheet?.(s)} disabled={!onOpenSheet}
                          className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-violet-50/60 flex items-center gap-2 disabled:cursor-default">
                          <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-800 whitespace-nowrap">{sheetNo(s)}</span>
                          <span className="text-slate-600 truncate flex-1">{s.fabricName || ''}</span>
                          <span className="font-mono text-slate-500 whitespace-nowrap">{[s.knitting?.gauge && `${s.knitting.gauge}G`, s.knitting?.machineInch && `${s.knitting.machineInch}"`].filter(Boolean).join(' ')}</span>
                          <span className={`text-[10px] font-bold px-1 rounded border whitespace-nowrap ${s.status === 'dropped' ? 'bg-slate-100 text-slate-500 border-slate-200' : 'bg-violet-50 text-violet-700 border-violet-200'}`}>
                            {s.status === 'dropped' ? 'Drop' : stageLabel(s.stage)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {knitOrders.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-slate-500 mb-1">생산 현황 오더 (편직)</p>
                  <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                    {(showAllHistory ? knitOrders : knitOrders.slice(0, HISTORY_LIMIT)).map(o => {
                      const k = o.steps?.knitting || {};
                      return (
                        <li key={o.id} className="px-2.5 py-1.5 text-xs flex items-center gap-2">
                          <span className="font-bold text-slate-800 whitespace-nowrap">{o.orderNumber || '(order# 없음)'}</span>
                          <span className="text-slate-600 whitespace-nowrap">{o.articleNo || ''}</span>
                          <span className="text-slate-500 truncate flex-1">{o.detail || ''}</span>
                          <span className="text-[10px] text-slate-400 whitespace-nowrap">{[k.startDate, k.endDate].filter(Boolean).join(' ~ ') || dateOf(o.createdAt)}</span>
                          <span className={`text-[10px] font-bold px-1 rounded border whitespace-nowrap ${o.type === 'sample' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-sky-50 text-sky-700 border-sky-200'}`}>{o.type === 'sample' ? '샘플' : '메인'}</span>
                          <span className="text-[10px] text-slate-500 whitespace-nowrap">{ORDER_STATUS[o.status] || ''}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {(sheets.length > HISTORY_LIMIT || knitOrders.length > HISTORY_LIMIT) && (
                <button type="button" onClick={() => setShowAllHistory(v => !v)} className="text-[11px] font-bold text-violet-700 hover:underline">
                  {showAllHistory ? '접기' : '모두 보기'}
                </button>
              )}
            </div>
          )}
        </Section>
      </div>

      {/* 수정 기록 — 기계 · 가마를 누가 · 언제 · 무엇을 (2026-11-24 고도화) */}
      {changeLog.length > 0 && (
        <Section icon={History} title={`기계 수정 기록 (${changeLog.length})`}>
          <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white text-xs">
            {(showAllLog ? changeLog : changeLog.slice(0, 5)).map((l, i) => (
              <li key={`${l.at}_${i}`} className="px-3 py-1.5 flex gap-3">
                <span className="text-[10px] text-slate-400 whitespace-nowrap w-28 shrink-0">{dateOf(l.at)} {l.at ? new Date(l.at).toTimeString().slice(0, 5) : ''}<span className="block">{l.by}</span></span>
                <span className="text-slate-700">{(l.items || []).join(' · ')}</span>
              </li>
            ))}
          </ul>
          {changeLog.length > 5 && (
            <button type="button" onClick={() => setShowAllLog(v => !v)} className="text-[11px] font-bold text-violet-700 hover:underline">{showAllLog ? '접기' : `모두 보기 (${changeLog.length})`}</button>
          )}
        </Section>
      )}

      {factory.updatedAt && (
        <p className="text-[10px] text-slate-400 text-right">마지막 저장 {dateOf(factory.updatedAt)}{factory.updatedBy ? ` · ${factory.updatedBy}` : ''}{factory.source === 'excel' ? ' · 엑셀에서 옮김' : ''}</p>
      )}
    </div>
  );
};
