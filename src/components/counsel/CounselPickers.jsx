import React, { useMemo } from 'react';
import { Archive, Boxes } from 'lucide-react';
import { PickNone, PickTableModal } from '../common/PickTableModal';
import { fabricsOfCollection } from '../../utils/counselModel';
import { stickerFieldsFromFabric } from '../../utils/hangerSticker';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 고르는 창 2개 (2026-12-13)
//  · CollectionPickModal: 영업 ▾ 컬렉션 관리의 컬렉션 하나를 골라 그 아티클을 한 번에 담기
//    (EZ-TEX에서 'F/W 북 발송' · 'Full Collection 발송'처럼 30개씩 담던 것)
//  · TempSheetPickModal: 예전 가설계서 하나를 원단기타견적 줄로 (같은 고객사 먼저 — 2026-12-28)
//    (GRP 견적서를 상담에 연결하던 QuotePickModal은 2026-12-28 없앰 — 견적은 상담 안 원단기타견적에서)
//  고르기만 하는 창이라 '저장할까요?'는 없음 (누르면 바로 담고 닫힘)
//  모양: 하나 고르는 창 공용 표 (common/PickTableModal — 2026-12-30, 예전엔 카드 목록)
// ============================================================

const textOfCollection = ({ col }) => [col.name, col.type, col.buyer, col.eventName, col.date].filter(Boolean).join(' ');
const COLLECTION_COLUMNS = [
  {
    label: '컬렉션',
    cell: ({ col, fabrics }) => {
      const gone = (col.items || []).length - fabrics.length;
      return (
        <>
          <div className="font-bold text-slate-800 truncate" title={col.name}>{col.name || '(이름 없음)'}</div>
          <div className="sm:hidden text-[11px] text-slate-500 truncate">{[col.type, col.date].filter(Boolean).join(' · ')}</div>
          {gone > 0 && <div className="text-[11px] text-amber-700">지워진 원단 {gone}개는 빼고 담아요</div>}
        </>
      );
    },
  },
  { label: '분류', width: 'w-[84px]', phone: false, className: 'whitespace-nowrap', cell: ({ col }) => col.type || <PickNone /> },
  { label: '날짜', width: 'w-[96px]', phone: false, className: 'font-mono whitespace-nowrap', cell: ({ col }) => col.date || <PickNone /> },
  { label: '아티클', width: 'w-[56px] sm:w-[72px]', className: 'whitespace-nowrap', cell: ({ fabrics }) => <><b className="font-mono text-slate-800">{fabrics.length}</b>개</> },
];

/** 컬렉션에서 담기 — onPick(fabrics) */
export const CollectionPickModal = ({ collections = [], fabricMap, targetLabel = '', onPick, onClose }) => {
  const rows = useMemo(() => [...(collections || [])]
    .map(col => ({ id: col.id, col, fabrics: fabricsOfCollection(col, fabricMap) }))
    .sort((a, b) => String(b.col.date || '').localeCompare(String(a.col.date || '')) || String(a.col.name || '').localeCompare(String(b.col.name || ''))),
  [collections, fabricMap]);
  return (
    <PickTableModal title="컬렉션에서 담기" icon={Boxes} width="max-w-2xl" onClose={onClose}
      hint={`고른 컬렉션의 아티클을 ${targetLabel || '이 칸'}에 한 번에 담아요. 이미 담긴 원단은 빼고 담아요.`}
      rows={rows} textOf={textOfCollection} columns={COLLECTION_COLUMNS} pickLabel="담기" canPick={r => r.fabrics.length > 0} onPick={r => onPick(r.fabrics)}
      unit="컬렉션" searchHint="컬렉션 이름 · 분류" emptyText="아직 컬렉션이 없어요 — 영업 ▾ 컬렉션 관리에서 만들 수 있어요." />
  );
};

const textOfTemp = ({ s }) => [s.fabricName, s.buyerName, s.quoteSpec].filter(Boolean).join(' ');
const TEMP_COLUMNS = [
  {
    label: '원단명',
    cell: ({ s, same, width, weight, date }) => (
      <>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-bold text-slate-800 truncate" title={s.fabricName}>{s.fabricName || '(이름 없음)'}</span>
          {same && <span className="shrink-0 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-px rounded whitespace-nowrap">같은 고객사</span>}
        </div>
        <div className="sm:hidden text-[11px] text-slate-500 truncate">{[s.buyerName, date].filter(Boolean).join(' · ')}</div>
        <div className="sm:hidden font-mono text-[11px] text-slate-500 truncate">{[width, weight].filter(Boolean).join(' · ')}</div>
      </>
    ),
  },
  { label: '바이어', width: 'w-[130px]', phone: false, className: 'uppercase', cell: ({ s }) => (s.buyerName ? <div className="truncate" title={s.buyerName}>{s.buyerName}</div> : <PickNone />) },
  { label: '폭 (내/외)', width: 'w-[84px]', phone: false, className: 'font-mono !text-[11px] whitespace-nowrap', cell: r => r.width || <PickNone /> },
  { label: '중량', width: 'w-[136px]', phone: false, className: 'font-mono !text-[11px] whitespace-nowrap', cell: r => r.weight || <PickNone /> },
  { label: '날짜', width: 'w-[88px]', phone: false, className: 'font-mono !text-[11px] whitespace-nowrap', cell: r => r.date || <PickNone /> },
];

/** 예전 가설계서에서 — 저장돼 있는 가설계서 하나의 스펙 · 원가를 원단기타견적 줄로 (가설계서 메뉴는 2026-12-28 없앰, 저장된 것은 그대로). onPick(sheet) */
export const TempSheetPickModal = ({ sheets = [], buyerName = '', onPick, onClose }) => {
  const buyerKey = String(buyerName || '').trim().toUpperCase();
  const rows = useMemo(() => [...(sheets || [])]
    .map(s => ({
      id: s.id, s,
      date: String(s.updatedAt || s.createdAt || s.date || '').slice(0, 10),
      same: !!buyerKey && String(s.buyerName || '').trim().toUpperCase() === buyerKey,
      ...stickerFieldsFromFabric({ ...s.costInput }),   // 폭 · 중량 — 원단 추가 창과 같은 글자
    }))
    .sort((a, b) => Number(b.same) - Number(a.same) || b.date.localeCompare(a.date)),
  [sheets, buyerKey]);
  return (
    <PickTableModal title="예전 가설계서에서" icon={Archive} width="max-w-4xl" onClose={onClose}
      hint="예전에 저장한 가설계서의 원사 · 폭 · 중량 · 원가를 견적 줄로 불러와요. 지금 원사 단가 · 원가 설정으로 다시 계산돼요."
      rows={rows} textOf={textOfTemp} columns={TEMP_COLUMNS} pickLabel="불러오기" lastWidth="w-[104px]" onPick={r => onPick(r.s)}
      unit="가설계서" searchHint="원단명 · 바이어" emptyText="저장된 가설계서가 없어요." />
  );
};
