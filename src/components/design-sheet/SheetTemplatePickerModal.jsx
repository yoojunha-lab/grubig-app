import React, { useMemo } from 'react';
import { Copy } from 'lucide-react';
import { PickNone, PickTableModal } from '../common/PickTableModal';
import { DESIGN_STAGES, STAGE_COLORS } from '../../constants/common';
import { compareArticle } from '../../utils/helpers';
import { stickerFieldsFromFabric } from '../../utils/hangerSticker';

// ============================================================
// 기존 설계서 불러오기 — 설계서 고르는 창 (대표님 요청 2026-11-11)
//  새 설계서(저장 전) 화면 위 [설계서 불러오기] → 이 창에서 하나 고르면 그 스펙을 지금 설계서에 복사
//  (복사 규칙은 useDesignSheet.loadSheetAsTemplate — 원본은 그대로)
//  · 목록: Drop된 설계서를 뺀 전부 (설계서 작성 · 샘플 진행 · 아이템화) — 단계 배지
//  · 찾기: 원단명 · Article · EZ-TEX O/D NO. · 개발번호 (Enter · [찾기])
//  · 순서: Article 순서 (용어 사전 §3-A — compareArticle), Article 없는 설계서는 뒤에 최근 고친 순
//  · 모양: 원단 추가 창과 같은 표 (common/PickTableModal — 2026-12-30)
//  props: sheets(designSheets) · yarnSelectOptions(원사 이름 — 줄의 원사 요약) · onPick(sheet) → 불러왔으면 true · onClose
// ============================================================

const STAGE_LABEL = Object.fromEntries(DESIGN_STAGES.map(s => [s.key, s.label]));

// 원사 요약 — '40/1 CM 95% · SP 5%' (원사 칸 중 혼용률 있는 칸만, 이름은 라이브러리 이름 · 공급처 표시는 뺌)
const yarnSummary = (sheet, yarnSelectOptions) => (sheet.yarns || [])
  .filter(y => y && y.yarnId && Number(y.ratio) > 0)
  .map(y => {
    const realId = String(y.yarnId).split('::')[0];
    const opt = (yarnSelectOptions || []).find(o => String(o.id) === realId);
    const name = opt ? String(opt.name || '').replace(/\s*\[[^\]]*\]\s*$/, '') : '지운 원사';
    return `${name} ${Number(y.ratio)}%`;
  })
  .join(' · ');

const textOf = r => [r.sheet.fabricName, r.sheet.articleNo, r.sheet.eztexOrderNo, r.sheet.devOrderNo].filter(Boolean).join(' ');

const COLUMNS = [
  {
    label: 'ARTICLE', width: 'w-[92px] sm:w-[112px]', className: 'font-mono font-extrabold !text-slate-800 uppercase align-top',
    cell: r => (r.sheet.articleNo ? <div className="truncate" title={r.sheet.articleNo}>{r.sheet.articleNo}</div> : <PickNone />),
  },
  {
    label: '원단명', className: 'align-top',
    cell: r => (
      <>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="truncate font-bold text-slate-800" title={r.sheet.fabricName || ''}>{r.sheet.fabricName || '(원단명 없음)'}</span>
          <span className={`shrink-0 text-[10px] font-bold px-1.5 py-px rounded border whitespace-nowrap ${r.color.bg} ${r.color.text} ${r.color.border}`}>{r.stage}</span>
        </div>
        {(r.numbers || r.yarns) && <div className="mt-0.5 text-[11px] text-slate-500 truncate" title={[r.numbers, r.yarns].filter(Boolean).join(' · ')}>{[r.numbers, r.yarns].filter(Boolean).join(' · ')}</div>}
        {(r.width || r.weight) && <div className="sm:hidden mt-0.5 font-mono text-[11px] text-slate-500 truncate">{[r.width, r.weight].filter(Boolean).join(' · ')}</div>}
      </>
    ),
  },
  { label: '폭 (내/외)', width: 'w-[84px]', phone: false, className: 'font-mono !text-[11px] whitespace-nowrap align-top', cell: r => r.width || <PickNone /> },
  { label: '중량', width: 'w-[136px]', phone: false, className: 'font-mono !text-[11px] whitespace-nowrap align-top', cell: r => r.weight || <PickNone /> },
];

export const SheetTemplatePickerModal = ({ sheets = [], yarnSelectOptions = [], onPick, onClose }) => {
  const rows = useMemo(() => (sheets || [])
    .filter(s => s && s.status !== 'dropped')
    .sort((a, b) => compareArticle(a.articleNo, b.articleNo)
      || String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
    .map(sheet => ({
      id: sheet.id,
      sheet,
      stage: STAGE_LABEL[sheet.stage] || '설계서 작성',
      color: STAGE_COLORS[sheet.stage] || STAGE_COLORS.draft,
      numbers: [sheet.eztexOrderNo && `EZ-TEX ${sheet.eztexOrderNo}`, sheet.devOrderNo && `개발 ${sheet.devOrderNo}`].filter(Boolean).join(' · '),
      yarns: yarnSummary(sheet, yarnSelectOptions),
      ...stickerFieldsFromFabric({ ...sheet.costInput }),   // 폭 · 중량 — 원단 추가 창과 같은 글자
    })), [sheets, yarnSelectOptions]);

  return (
    <PickTableModal title="설계서 불러오기" icon={Copy} z="z-[200]" onClose={onClose}
      hint="고른 설계서의 스펙(원사 · 편직 · 염가공 · 후가공 · 원가)을 지금 설계서에 복사해요. 원본과 지금 설계서의 번호 · 납기는 그대로예요."
      rows={rows} textOf={textOf} columns={COLUMNS} pickLabel="불러오기" lastWidth="w-[104px]"
      onPick={r => { if (onPick && onPick(r.sheet) !== false) onClose?.(); }}
      unit="설계서" searchHint="원단명 · Article · EZ-TEX · 개발번호" emptyText="불러올 설계서가 없어요. (Drop한 설계서는 빼고 보여요)" />
  );
};
