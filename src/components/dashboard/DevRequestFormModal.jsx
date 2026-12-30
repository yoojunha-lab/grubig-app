import React, { useState } from 'react';
import { ClipboardList, Save, Trash2 } from 'lucide-react';
import { ModalFrame } from '../common/ModalFrame';
import { MODAL_CANCEL, MODAL_DELETE, MODAL_GRID_2, MODAL_SAVE } from '../common/modalStyle';
import { PartnerSelectField } from '../common/PartnerSelectField';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SectionBar, Td, Th, TInput, TTextarea } from '../design-sheet/SheetCells';
import { SECTION_TITLE } from '../design-sheet/sheetCellStyle';
import { useGuardedModal } from '../../hooks/useGuardedModal';

// ============================================================
// 개발 의뢰 창 — 새 의뢰 · 의뢰 수정 (개발/설계 현황)
//  2026-12-30: 한 줄에 두 칸 · 설계서와 같은 '이름 | 값' 칸으로 — 예전엔 칸 14개가 세로로 길어 [의뢰 등록]까지 내려야 했음
//   칸 이름은 현황표와 같게 — '분석 납기' → 분석 마감 · '샘플 생산 납기' → 샘플 납기
//  · 열려 있을 때만 그림 (부르는 쪽에서 {열림 && <DevRequestFormModal />}) · 저장 규칙은 hooks/domains/useDevRequest
//  · 저장하는 중에는 버튼 잠금 — 빠르게 두 번 눌러도 의뢰는 하나 (예전엔 같은 개발번호 의뢰가 두 개 생길 수 있었음)
// ============================================================

const Req = () => <span className="text-red-500 ml-0.5" title="꼭 적어요">*</span>;
const Title = ({ children, note }) => (
  <h4 className={SECTION_TITLE}><SectionBar /> {children} {note && <span className="text-[11px] font-semibold text-slate-500">{note}</span>}</h4>
);

/**
 * @param {string|null} editingDevId  고치는 의뢰 id (null 이면 새 의뢰)
 * @param {Object}   devInput         칸 값 · handleDevChange(이벤트) · handleSpecChange(칸, 값)
 * @param {Object}   blankInput       새 의뢰의 빈 양식 — 저장 안 한 변경을 볼 때 기준 (고치기면 null)
 * @param {Function} onSave           저장 — 성공 true
 * @param {Function} onDelete         고치는 의뢰 지우기 (연결된 설계서가 있으면 막힘)
 * @param {Function} onClose          창 닫기 (칸 비우기까지)
 * @param {Function} generateDevOrderNo 다음 개발번호
 */
export const DevRequestFormModal = ({
  editingDevId, devInput, handleDevChange, handleSpecChange, blankInput = null,
  onSave, onDelete, onClose, generateDevOrderNo,
  partners = [], savePartner, deletePartner, makeEmptyPartner,
}) => {
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);   // 저장을 눌러 봤는지 — 그 뒤로 꼭 적을 칸이 비면 분홍
  const { doSave, requestClose, dialogProps } = useGuardedModal(devInput, {
    initial: blankInput,
    onSave: () => { setTried(true); return onSave(); },
    onClose,
  });
  const save = async () => {
    setBusy(true);
    try { if (await doSave()) onClose(); } finally { setBusy(false); }
  };

  const spec = devInput.targetSpec || {};
  const setSpec = (field) => (e) => handleSpecChange(field, e.target.value);
  const missing = (value) => (tried && !value ? '!bg-red-50' : '');

  return (
    <>
      <ModalFrame z="z-50" width="max-w-3xl" icon={ClipboardList} onClose={requestClose}
        title={editingDevId ? `개발 의뢰 수정 — ${devInput.devOrderNo}` : '새 개발 의뢰'}
        footer={(
          <>
            {editingDevId && onDelete && (
              <button type="button" onClick={onDelete} title="이 의뢰 지우기 (지우기 전에 한 번 더 물어요 · 연결된 설계서가 있으면 못 지워요)" className={`${MODAL_DELETE} mr-auto`}>
                <Trash2 className="w-4 h-4" /> 삭제
              </button>
            )}
            <button type="button" onClick={requestClose} className={MODAL_CANCEL}>취소</button>
            <button type="button" onClick={save} disabled={busy} className={MODAL_SAVE}>
              <Save className="w-4 h-4" /> {busy ? '저장하는 중…' : editingDevId ? '저장' : '의뢰 등록'}
            </button>
          </>
        )}>
        <section>
          <Title note={<><span className="text-red-500">*</span> 는 꼭 적어요</>}>의뢰</Title>
          <div className={MODAL_GRID_2}>
            <Th>바이어<Req /></Th>
            <Td className={missing(devInput.buyerName)}>
              <PartnerSelectField value={devInput.buyerName || ''} onSelect={p => handleDevChange({ target: { name: 'buyerName', value: p.name } })}
                partners={partners} savePartner={savePartner} deletePartner={deletePartner} makeEmptyPartner={makeEmptyPartner}
                placeholder="거래처에서 고르기" className="h-full min-h-[32px] !border-0 !rounded-none !px-2 !py-1 !text-xs !bg-transparent" />
            </Td>
            <Th>담당자</Th>
            <Td><TInput name="assignee" value={devInput.assignee || ''} onChange={handleDevChange} placeholder="영업 담당자" aria-label="담당자" /></Td>

            <Th>개발 아이템</Th>
            <Td span={3} sm={1}><TInput name="devItem" value={devInput.devItem || ''} onChange={handleDevChange} placeholder="무엇을 개발하는지 — 예: 니트 저지, 울혼방 트윌" aria-label="개발 아이템" className="text-sm font-bold" /></Td>

            <Th className="text-red-700 bg-red-50/50">분석 마감<Req /></Th>
            <Td className={missing(spec.analysisDeadline)}><TInput type="date" value={spec.analysisDeadline || ''} onChange={setSpec('analysisDeadline')} aria-label="분석 마감" className={`font-mono ${spec.analysisDeadline ? 'font-bold text-red-600' : 'font-normal text-slate-400'}`} /></Td>
            <Th title="'개발 확정'으로 넘길 때는 꼭 있어야 해요">샘플 납기</Th>
            <Td className="flex items-center">
              <TInput type="date" value={spec.sampleDeadline || ''} onChange={setSpec('sampleDeadline')} aria-label="샘플 납기" className={`font-mono ${spec.sampleDeadline ? 'font-bold' : 'font-normal text-slate-400'}`} />
              {!spec.sampleDeadline && <span className="shrink-0 pr-2 text-[11px] text-slate-500 whitespace-nowrap">개발 확정 때는 꼭</span>}
            </Td>

            <Th>의뢰 일자</Th>
            <Td><TInput type="date" name="requestDate" value={devInput.requestDate || ''} onChange={handleDevChange} aria-label="의뢰 일자" className="font-mono" /></Td>
            {editingDevId ? (
              <>
                <Th title="개발번호는 등록한 뒤에는 못 바꿔요">개발번호</Th>
                <Td className="flex items-center px-2 !bg-slate-50"><span className="font-mono text-xs font-bold text-blue-700">{devInput.devOrderNo}</span></Td>
              </>
            ) : (
              <>
                <Th auto title="비워 두면 다음 번호가 자동으로 붙어요">개발번호</Th>
                <Td><TInput auto name="devOrderNo" value={devInput.devOrderNo || ''} onChange={handleDevChange} placeholder={generateDevOrderNo ? `= ${generateDevOrderNo()}` : ''} aria-label="개발번호" className="font-mono font-bold" /></Td>
              </>
            )}
          </div>
        </section>

        <section>
          <Title>바이어가 원하는 스펙</Title>
          <div className={MODAL_GRID_2}>
            <Th>혼용률</Th>
            <Td><TInput value={spec.composition || ''} onChange={setSpec('composition')} placeholder="예: 울 80% 나일론 20%" aria-label="혼용률" /></Td>
            {/* 폭 / 중량 · 바이어 특이사항 — 의뢰서 인쇄에 찍히는 칸 (2026-11-24) */}
            <Th>폭 / 중량</Th>
            <Td><TInput value={spec.widthWeight || ''} onChange={setSpec('widthWeight')} placeholder={'예: 58" / 300g'} aria-label="폭 / 중량" /></Td>
            <Th>원하는 느낌</Th>
            <Td><TInput value={spec.feeling || ''} onChange={setSpec('feeling')} placeholder="예: 부드럽고 드레이프감" aria-label="원하는 느낌" /></Td>
            <Th>타겟 단가</Th>
            <Td><TInput value={spec.targetPrice || ''} onChange={setSpec('targetPrice')} placeholder="예: $3.50/yd" aria-label="타겟 단가" /></Td>
          </div>
        </section>

        <section>
          <Title note="의뢰서에 같이 인쇄돼요">요청 · 메모</Title>
          <div className={MODAL_GRID_2}>
            <Th>기타 요청</Th>
            <Td span={3} sm={1}><TTextarea value={spec.otherRequests || ''} onChange={setSpec('otherRequests')} placeholder="더 부탁하는 것" aria-label="기타 요청" /></Td>
            <Th>바이어 특이사항</Th>
            <Td span={3} sm={1}><TTextarea value={spec.customerNotes || ''} onChange={setSpec('customerNotes')} placeholder="예: 이 바이어는 수축률 3% 이내, 형광 안 됨" aria-label="바이어 특이사항" /></Td>
            <Th>스와치 메모</Th>
            <Td span={3} sm={1}><TInput name="swatchNote" value={devInput.swatchNote || ''} onChange={handleDevChange} placeholder="예: 스와치 2장 받음, 한 장은 돌려줘야 함" aria-label="스와치 메모" /></Td>
          </div>
        </section>
      </ModalFrame>
      <UnsavedChangesDialog {...dialogProps} message="작성 중인 개발 의뢰에 저장하지 않은 변경사항이 있어요. 저장할까요?" />
    </>
  );
};
