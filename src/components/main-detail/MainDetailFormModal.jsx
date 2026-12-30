import React, { useMemo, useState } from 'react';
import { FileCheck, Plus, Save, X } from 'lucide-react';
import { ModalFrame } from '../common/ModalFrame';
import { MODAL_CANCEL, MODAL_GRID_2, MODAL_GRID_3, MODAL_INPUT, MODAL_SAVE } from '../common/modalStyle';
import { SearchableSelect } from '../common/SearchableSelect';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SectionBar, Td, Th, TInput, TTextarea } from '../design-sheet/SheetCells';
import { CELL_ADD_BTN, SECTION_TITLE } from '../design-sheet/sheetCellStyle';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { OrderLotPicker } from './OrderLotPicker';

// ============================================================
// 메인 디테일 시트 작성 · 수정 창 — 메인/QC 디테일 시트 화면 · 설계서 '정보' 탭이 같이 씀
//  폼 값 · 처리는 hooks/domains/useMainDetail 에서 받음 (단일 진실원)
//  2026-12-30: 생지 · 가공지 칸을 탭으로 나누지 않고 한 창에 다 보이게 (탭이 저장 버튼처럼 보였음) · 칸 이름은 한국어 먼저 ·
//   [취소]와 × 가 겹치던 것 → 공용 창 틀(ModalFrame) — [저장]은 늘 아래에 보임
// ============================================================

const Title = ({ children, note, action }) => (
  <h4 className={SECTION_TITLE}><SectionBar /> {children} {note && <span className="text-[11px] font-semibold text-slate-500">{note}</span>}{action}</h4>
);

/** 이름이 위에 있는 칸 (수축 시험 — 한 줄에 숫자 칸 여섯) */
const Field = ({ label, title, className = '', children }) => (
  <label className={`block min-w-0 ${className}`} title={title}>
    <span className="block mb-0.5 text-[11px] font-bold text-slate-600 whitespace-nowrap">{label}</span>
    {children}
  </label>
);
const numCls = `${MODAL_INPUT} text-center font-mono font-bold`;

const TYPES = [['main', '메인'], ['sample', '샘플']];
const RESULT_TONE = { Pass: '!border-emerald-300 !bg-emerald-50 text-emerald-700', Fail: '!border-red-300 !bg-red-50 text-red-700' };
//  시험 한 번의 숫자 칸 — [값 이름, 칸 이름, 설명, 예]
const TEST_FIELDS = [
  ['finWidthFull', '가공 전폭 (")', '가공한 원단의 전체 폭', '58'],
  ['finGsm', '가공 GSM', '가공한 원단의 중량 (g/㎡)', '300'],
  ['shrinkWidth', '폭축 (%)', '세탁 뒤 폭이 줄어든 비율', '-3'],
  ['shrinkLength', '장축 (%)', '세탁 뒤 길이가 줄어든 비율', '-4'],
  ['torque', '토킹', '세탁 뒤 틀어진 정도', '2'],
  ['gsm', '수축 GSM', '세탁 뒤 중량 (g/㎡)', '310'],
];

const DetailForm = ({
  onClose, detailInput, setDetailInput, editingDetailId, handleDetailChange, handleTestChange, addTest, removeTest,
  handleSaveDetail, resetDetailForm, savedFabrics, getBlankDetailInput, productionOrders,
}) => {
  const [oneMore, setOneMore] = useState(false);   // 저장 뒤 같은 Order · Article 로 한 장 더 (컬러만 다른 시트 연속 등록)
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);       // 저장을 눌러 봤는지 — 그 뒤로 꼭 적을 칸이 비면 분홍
  const leave = () => { resetDetailForm(); onClose(); };
  // 저장 잠금 · 닫을 때 '저장할까요?' — 새 시트는 빈 양식 기준. 저장하고 나가기는 '한 장 더' 체크와 상관없이 닫음
  const { doSave, requestClose, dialogProps } = useGuardedModal(detailInput, {
    initial: !editingDetailId && getBlankDetailInput ? getBlankDetailInput() : null,
    onSave: (opts) => { setTried(true); return handleSaveDetail(opts); },
    onClose: leave,
  });
  const save = async () => {
    setBusy(true);
    try {
      const again = oneMore && !editingDetailId;
      if (!await doSave({ keepIdentity: again })) return;
      if (again) setTried(false); else onClose();
    } finally { setBusy(false); }
  };

  // Article 고르는 목록 — 원단 관리 (오른쪽에 원단명). 원단 관리에 없는 번호는 적은 그대로 (2026-12-30)
  const fabricOptions = useMemo(() => {
    const byArticle = new Map();
    (savedFabrics || []).forEach(f => {
      const article = String(f?.article || '').trim().toUpperCase();
      if (article && !byArticle.has(article)) byArticle.set(article, { id: article, name: article, note: f.itemName || '' });
    });
    return [...byArticle.values()];
  }, [savedFabrics]);

  const isMain = detailInput.type === 'main';
  const noArticle = !String(detailInput.articleNo || '').trim();
  const noOrder = !String(detailInput.orderNo || '').trim();
  const needArticle = tried && noArticle && (isMain || noOrder);
  const needOrder = tried && !isMain && noArticle && noOrder;
  const tests = detailInput.tests || [];

  return (
    <>
      <ModalFrame width="max-w-3xl" icon={FileCheck} onClose={requestClose}
        title={editingDetailId ? '메인 디테일 시트 수정' : '메인 디테일 시트 작성'} sub="생지 · 가공지를 재 본 값과 수축 시험 결과 — 생산 현황 · 설계서에도 보여요"
        footer={(
          <>
            {!editingDetailId && (
              <label className="mr-auto flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer" title="컬러만 다른 시트를 이어서 등록할 때 — 저장 뒤 창이 안 닫히고 Order · Article 이 남아 있어요">
                <input type="checkbox" checked={oneMore} onChange={e => setOneMore(e.target.checked)} className="w-4 h-4 accent-indigo-600" />
                저장 뒤 같은 Article로 한 장 더
              </label>
            )}
            <button type="button" onClick={requestClose} className={MODAL_CANCEL}>취소</button>
            <button type="button" onClick={save} disabled={busy} className={MODAL_SAVE}>
              <Save className="w-4 h-4" /> {busy ? '저장하는 중…' : oneMore && !editingDetailId ? '저장하고 한 장 더' : '저장'}
            </button>
          </>
        )}>
        <section className="space-y-3">
          <OrderLotPicker
            key={editingDetailId || 'new'}
            orders={productionOrders}
            value={{ orderId: detailInput.orderId, colorId: detailInput.colorId, lotId: detailInput.lotId }}
            onPick={(p) => setDetailInput(prev => ({
              ...prev,
              orderNo: p.orderNo,
              //  오더에 Article 이 없으면: 손으로 친 Article 은 두고, 앞서 다른 오더에서 온 Article 은 비움
              //  (디버깅 2026-11-24 — 예전엔 A 오더의 Article 이 B 샘플 QC 에 남아 엉뚱한 설계서에 보였음)
              articleNo: p.articleNo || (prev.orderId ? '' : prev.articleNo || ''),
              colorInfo: p.colorInfo,
              lotNo: p.lotNo,
              type: p.type,
              orderId: p.orderId, colorId: p.colorId, lotId: p.lotId,
            }))}
            onClear={() => setDetailInput(prev => ({ ...prev, orderId: null, colorId: null, lotId: null }))}
          />
          <Title note={isMain ? <>메인은 Article이 <span className="text-red-500">꼭</span> 있어야 해요</> : 'Article이나 Order No 중 하나는 있어야 해요'}>어느 시트인지</Title>
          <div className={MODAL_GRID_2}>
            <Th>종류</Th>
            <Td span={3} sm={1} className="flex items-center gap-1 px-2 py-1">
              {TYPES.map(([key, name]) => {
                const on = detailInput.type === key;
                return (
                  <button key={key} type="button" aria-pressed={on} onClick={() => setDetailInput(p => ({ ...p, type: key }))}
                    className={`h-7 px-4 rounded-md border text-xs font-bold ${on ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{name}</button>
                );
              })}
            </Td>
            <Th>Article{isMain && <span className="text-red-500 ml-0.5">*</span>}</Th>
            <Td className={`flex items-center ${needArticle ? '!bg-red-50' : ''}`}>
              <SearchableSelect size="small" mono value={detailInput.articleNo || ''} options={fabricOptions} onChange={(val) => setDetailInput(prev => ({ ...prev, articleNo: val }))}
                placeholder="찾아 고르거나 직접 적기" typedNote="원단 관리에 없는 번호예요 — 적은 그대로 저장돼요" ariaLabel="Article" />
            </Td>
            <Th>Order No</Th>
            <Td className={needOrder ? '!bg-red-50' : ''}><TInput name="orderNo" value={detailInput.orderNo || ''} onChange={handleDetailChange} placeholder="예: 008124" aria-label="Order No" className="font-mono font-bold uppercase placeholder:normal-case" /></Td>
            <Th>컬러</Th>
            <Td><TInput name="colorInfo" value={detailInput.colorInfo || ''} onChange={handleDetailChange} placeholder="예: BLACK" aria-label="컬러" className="font-bold uppercase placeholder:normal-case" /></Td>
            <Th>LOT</Th>
            <Td><TInput name="lotNo" value={detailInput.lotNo || ''} onChange={handleDetailChange} placeholder="예: L-01" aria-label="LOT" className="font-mono font-bold uppercase placeholder:normal-case" /></Td>
          </div>
        </section>

        <section>
          <Title note="가공하기 전 원단을 재 본 값">생지</Title>
          <div className={MODAL_GRID_3}>
            <Th>생지 전폭 (")</Th>
            <Td><TInput name="greigeWidthFull" value={detailInput.greigeWidthFull || ''} onChange={handleDetailChange} inputMode="decimal" placeholder="예: 60" aria-label="생지 전폭" className="font-mono font-bold text-center" /></Td>
            <Th>생지 중량 (g/yd)</Th>
            <Td><TInput name="greigeGsm" value={detailInput.greigeGsm || ''} onChange={handleDetailChange} inputMode="decimal" placeholder="예: 320" aria-label="생지 중량" className="font-mono font-bold text-center" /></Td>
            <Th>루프장</Th>
            <Td><TInput name="greigeLoopLength" value={detailInput.greigeLoopLength || ''} onChange={handleDetailChange} inputMode="decimal" placeholder="예: 2.8" aria-label="루프장" className="font-mono font-bold text-center" /></Td>
          </div>
        </section>

        <section>
          <Title note="가공한 원단을 재 본 값 · 세탁 뒤 줄어든 정도" action={tests.length < 3 && (
            <button type="button" onClick={addTest} title="불합격이라 다시 가공했을 때 — 최대 3번까지" className={`${CELL_ADD_BTN} ml-auto`}><Plus className="w-3 h-3" /> 재시험 추가</button>
          )}>가공지 · 수축 시험</Title>
          <div className="space-y-2">
            {tests.map((test, index) => (
              <div key={test.id || index} className="rounded-lg border border-slate-200 px-3 pt-2 pb-2.5">
                <div className="flex items-center gap-1.5 mb-1.5 text-xs font-extrabold text-slate-700">
                  {index + 1}차 시험
                  <span className="text-[11px] font-semibold text-slate-500">{index === 0 ? '처음 가공' : '다시 가공한 뒤'}</span>
                  {index > 0 && (
                    <button type="button" onClick={() => removeTest(index)} aria-label={`${index + 1}차 시험 빼기`} title={`${index + 1}차 시험 빼기`} className="ml-auto p-0.5 text-slate-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                  )}
                </div>
                {/* 2차부터: 어떻게 다시 가공했는지 */}
                {index > 0 && (
                  <Field label="재가공 방법" className="mb-2">
                    <input type="text" value={test.reworkMethod || ''} onChange={e => handleTestChange(index, 'reworkMethod', e.target.value)} placeholder="예: 텐타 온도 5℃ 올려서 다시" className={MODAL_INPUT} />
                  </Field>
                )}
                <div className="grid grid-cols-3 md:grid-cols-7 gap-2">
                  {TEST_FIELDS.map(([field, label, desc, sample]) => (
                    <Field key={field} label={label} title={desc}>
                      <input type="text" inputMode="text" value={test[field] || ''} onChange={e => handleTestChange(index, field, e.target.value)} placeholder={`예: ${sample}`} aria-label={`${index + 1}차 ${label}`} className={numCls} />
                    </Field>
                  ))}
                  <Field label="판정" className="col-span-3 md:col-span-1">
                    <select value={test.status || ''} onChange={e => handleTestChange(index, 'status', e.target.value)} aria-label={`${index + 1}차 판정`}
                      className={`${MODAL_INPUT} !px-1 text-center !text-xs font-bold ${RESULT_TONE[test.status] || 'text-slate-500'}`}>
                      <option value="">판정대기</option>
                      <option value="Pass">Pass</option>
                      <option value="Fail">Fail</option>
                    </select>
                  </Field>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className={MODAL_GRID_2}>
            <Th>비고</Th>
            <Td span={3} sm={1}><TTextarea name="remarks" value={detailInput.remarks || ''} onChange={handleDetailChange} placeholder="예: 바이어 요청으로 폭 다시 확인, 재가공 뒤 손느낌 좋아짐" aria-label="비고" /></Td>
          </div>
        </section>
      </ModalFrame>
      <UnsavedChangesDialog {...dialogProps} message="작성 중인 메인 디테일 시트에 저장하지 않은 변경사항이 있어요. 저장할까요?" />
    </>
  );
};

/**
 * @param {boolean}  isOpen           열림 — 닫히면 안 그려서 다음에 열 때 늘 처음 모습
 * @param {Function} onClose          창 닫기
 * @param {Array}    productionOrders 생산 현황 오더 — '생산 현황에서 고르기' (2026-11-24)
 */
export const MainDetailFormModal = ({ isOpen, productionOrders = [], ...props }) => (isOpen ? <DetailForm {...props} productionOrders={productionOrders} /> : null);
