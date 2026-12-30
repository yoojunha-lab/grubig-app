import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, FilePlus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { PartnerSelectField } from '../common/PartnerSelectField';
import { Td, Th, TInput, TSelect, TTextarea } from '../design-sheet/SheetCells';
import { CounselSection, MarketBadge } from '../counsel/CounselParts';
import { MINI_BTN, MINI_PLAIN, NO_LIST_ARROW } from '../counsel/counselTableStyle';
import { FabricPickerModal } from './FabricPickerModal';
import { SmallLotModal } from './SmallLotModal';
import { RunningGreigeModal } from './RunningGreigeModal';
import { QuoteBadges } from './QuoteParts';
import { QuoteStdSection } from './QuoteStdSection';
import { QuoteCustomSection } from './QuoteCustomSection';
import { QUOTE_FOLD_KEYS, QUOTE_INFO_GRID, QUOTE_TAG } from './quoteTableStyle';
import { useFoldPref } from '../../hooks/useFoldPref';
import { num, QUOTE_VALIDITY_OPTIONS, rateForMarket, rateLabel } from '../../utils/helpers';
import { SALES_CHANNELS } from '../../constants/quote';
import { isMoqQuote, isNewMarginModel, isWholesaleQuote, quoteMarket, quoteUnit } from '../../utils/quoteModel';
import { buyerInfoOptions, buyerNameOptions, noteRows, partnerDraftOf, quoteValidUntilText } from '../../utils/counselModel';
import { quoteBuyerPatch, typedQuoteBuyerPatch } from '../../utils/quoteDocModel';

// ============================================================
// 영업 ▾ 견적서 — 작성 화면 (2026-12-30 고객 상담 CounselForm과 같은 모양으로 — 예전 pages/QuotationPage)
//  머리 줄: [‹ 목록] · 바이어 · 표시 · '저장 안 한 변경' · 이전/다음 · 새 견적서 · 복제 · 삭제 · 저장
//  기본 정보: 바이어(거래처에서 고르거나 직접 적기 — 담당자는 거래처 값이 자동으로) · 담당자 · 견적일 · 유효기간 · 내수/수출 · 거래 구분 · 견적서 단위 · 견적 환율 · 비고(우리만 봄)
//  기준 견적(QuoteStdSection) · 별도 견적(QuoteCustomSection — 줄이 없으면 접힘)
//  창(원단 추가 · 소량 견적 · 러닝 생지)은 접는 칸 밖에 — 칸이 접혀 있어도 떠야 해서
//  quotation: hooks/domains/useQuotation 결과 그대로
// ============================================================

const headBtn = 'h-7 px-2.5 rounded-md text-xs font-bold border flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
const headPlain = 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100';
const navBtn = 'h-7 w-6 flex items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent';

export const QuoteForm = ({
  quotation, quotes = [], isSaved, dirty, busy, nav = null, sideList = false, savedFabrics = [], exchangeRates,
  onSave, onClose, onNew, onDuplicate, onDelete, onPdf, onExcel,
  partners = [], savePartner, deletePartner, makeEmptyPartner,
}) => {
  const {
    quoteInput: q, setQuoteInput, handleQuoteSettingChange, handleRecalcQuote, handleAddFabricToQuote, handleAddCustomFabric,
    previewRunningRow, handleSaveRunningRow, handleReleaseRunningRow, previewSmallLotRow, handleSaveSmallLotRow, handleReleaseSmallLotRow,
  } = quotation;
  const patch = (p) => setQuoteInput(prev => ({ ...prev, ...p }));
  const items = q.items || [];
  const customItems = q.customItems || [];
  const infoFold = useFoldPref(QUOTE_FOLD_KEYS.info, true);
  const [customOpen, setCustomOpen] = useState(customItems.length > 0);   // 별도 견적 — 줄이 있으면 펼쳐서 시작
  const customFold = { open: customOpen, setOpen: setCustomOpen, toggle: () => setCustomOpen(v => !v) };
  const [picker, setPicker] = useState(null);         // 원단 추가 창: null | 'standard' | 'custom'
  const [smallRow, setSmallRow] = useState(undefined);     // 소량 견적 창: undefined 닫힘 | null 새로 | 고칠 줄 id
  const [runningRow, setRunningRow] = useState(undefined); // 러닝 생지 견적 창 — 위와 같음

  // 견적 환율 — 품목을 넣을 때 그 시장의 공통 환율로 적히고, 화면 위 환율을 바꿔도 그대로
  const market = quoteMarket(q);
  const nowRate = rateForMarket(exchangeRates, market);
  const quoteRate = Number(q.exchangeRate) || nowRate;
  const isLegacy = items.length > 0 && !isNewMarginModel(q);   // 아주 옛날(추가 마크업) 견적 — 다시 계산이 안 되니 환율이 달라도 알리지 않음
  const rateDiffers = !isLegacy && !!q.exchangeRate && Number(q.exchangeRate) !== nowRate;
  const unit = quoteUnit(q);
  const wholesale = isWholesaleQuote(q);
  const validUntil = quoteValidUntilText(q);
  const validLabel = QUOTE_VALIDITY_OPTIONS.find(o => o.value === (q.validityOption || '2weeks'))?.label || '';

  // 바이어 · 담당자 추천 — 거래처 + 예전 견적에 적었던 값
  const history = useMemo(() => quotes.map(x => ({ buyerName: x.buyerName, contact: x.attention })), [quotes]);
  const buyerOptions = useMemo(() => buyerNameOptions(history, partners), [history, partners]);
  const contactOptions = useMemo(() => [...new Set(buyerInfoOptions(history, q.buyerName, partners, 'contact').map(n => n.toUpperCase()))], [history, q.buyerName, partners]);

  const openCustomOn = (ok) => { if (ok) setCustomOpen(true); return ok; };   // 넣었으면 그 칸을 펼쳐서 바로 보이게
  const unitTitle = `YD: YD당 단가 · M: 견적서와 이 화면의 단가 · 중량 · MOQ · MCQ · 수량이 모두 M로 (1M = 1.0936YD)${isMoqQuote(q) ? ' — MOQ · MCQ는 50M 단위로 올려요' : ''}. 원가 계산은 YD로 해요`;
  const infoSummary = [q.attention && `담당 ${q.attention}`, q.date, validLabel, wholesale && '도매상', unit === 'M' && 'M 견적서', `환율 ₩${num(quoteRate)}`, String(q.remarks || '').replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · ');

  return (
    <>
      <div className="bg-white rounded-lg border border-slate-200">
        {/* ── 머리 줄 ── */}
        <div className="rounded-t-lg bg-slate-50 border-b border-slate-200 px-2 sm:px-3 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <button type="button" onClick={onClose} className={`${headBtn} ${headPlain} !pl-1.5 ${sideList ? 'lg:hidden' : ''}`}><ChevronLeft className="w-4 h-4" /> 목록</button>
          <span className="text-sm font-extrabold text-slate-800 uppercase truncate max-w-[260px]" title={q.buyerName || undefined}>{q.buyerName || '새 견적서'}</span>
          <MarketBadge market={market} />
          <QuoteBadges q={q} />
          <span className="text-[11px] text-slate-500 min-w-0 truncate">
            {isSaved ? <>작성 {q.authorName || '-'}{q.updatedBy ? ` · 마지막 저장 ${q.updatedBy}` : ''}</> : '아직 저장 안 함'}
          </span>
          {dirty && <span className="text-[11px] font-bold text-amber-600 whitespace-nowrap">● 저장 안 한 변경 있음</span>}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {nav && (
              <span className="flex items-center mr-1" title="지금 목록(거른 것) 순서로 앞 · 뒤 견적서">
                <button type="button" onClick={nav.onPrev || undefined} disabled={!nav.onPrev} aria-label="이전 견적서" className={navBtn}><ChevronLeft className="w-4 h-4" /></button>
                <span className="text-[11px] font-mono font-bold text-slate-600 whitespace-nowrap">{nav.at}/{nav.total}</span>
                <button type="button" onClick={nav.onNext || undefined} disabled={!nav.onNext} aria-label="다음 견적서" className={navBtn}><ChevronRight className="w-4 h-4" /></button>
              </span>
            )}
            {isSaved && (
              <>
                <button type="button" onClick={onNew} aria-label="새 견적서" className={`${headBtn} ${headPlain} ${sideList ? 'lg:hidden' : ''}`}><FilePlus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">새 견적서</span></button>
                <button type="button" onClick={onDuplicate} aria-label="복제" title="이 견적으로 새 견적서 만들기" className={`${headBtn} ${headPlain}`}><Copy className="w-3.5 h-3.5" /> <span className="hidden sm:inline">복제</span></button>
                <button type="button" onClick={onDelete} aria-label="삭제" className={`${headBtn} bg-white border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200`}><Trash2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">삭제</span></button>
              </>
            )}
            <button type="button" onClick={onSave} disabled={busy} className={`${headBtn} bg-slate-900 border-slate-900 text-white hover:bg-slate-800 !px-3.5`}><Save className="w-3.5 h-3.5" /> 저장</button>
            {sideList && <button type="button" onClick={onClose} title="견적서를 닫고 목록을 넓게" className={`${headBtn} ${headPlain} hidden lg:flex`}><X className="w-3.5 h-3.5" /> 닫기</button>}
          </div>
        </div>

        {/* ── 기본 정보 ── */}
        <CounselSection fold={infoFold} title="기본 정보" summary={infoSummary}
          status={rateDiffers ? <span className={`${QUOTE_TAG} bg-amber-50 border-amber-200 text-amber-800`} title={`견적 환율 ₩${num(quoteRate)} · 지금 ${rateLabel(market)} ₩${num(nowRate)}`}>환율 바뀜</span> : null}>
          <div className={QUOTE_INFO_GRID}>
            <Th>바이어<span className="text-red-500 ml-0.5">*</span></Th>
            <Td span={3}>
              <PartnerSelectField value={q.buyerName || ''} onSelect={p => setQuoteInput(prev => ({ ...prev, ...quoteBuyerPatch(prev, p) }))} placeholder="직접 적거나 고르기" ariaLabel="바이어"
                onTyped={buyerName => patch({ buyerName })} onTypedDone={before => setQuoteInput(prev => ({ ...prev, ...typedQuoteBuyerPatch(prev, before, partners) }))} suggestions={buyerOptions}
                registerDraft={partnerDraftOf({ buyerName: q.buyerName, contact: q.attention })}
                partners={partners} savePartner={savePartner} deletePartner={deletePartner} makeEmptyPartner={makeEmptyPartner} className="h-full" />
            </Td>
            <Th title="견적서 ATTN 칸 — 거래처에 적어 둔 담당자가 자동으로 들어와요">담당자</Th>
            <Td sm={3}>
              <TInput value={q.attention || ''} onChange={e => patch({ attention: e.target.value.toUpperCase() })} list="quote-contact-list" placeholder="예) MR. JOHN" aria-label="담당자" className={`uppercase placeholder:normal-case ${NO_LIST_ARROW}`} />
              <datalist id="quote-contact-list">{contactOptions.map(n => <option key={n} value={n} />)}</datalist>
            </Td>
            <Th>견적일</Th>
            <Td sm={3}><TInput type="date" value={q.date || ''} onChange={e => patch({ date: e.target.value })} aria-label="견적일" className="font-mono" /></Td>
            <Th title={validUntil ? `~ ${validUntil}까지` : undefined}>유효기간</Th>
            <Td>
              <TSelect value={q.validityOption || '2weeks'} onChange={e => patch({ validityOption: e.target.value })} aria-label="유효기간" title={validUntil ? `~ ${validUntil}까지` : undefined}>
                {QUOTE_VALIDITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </TSelect>
            </Td>
            <Th title="바꾸면 품목 단가를 그 시장의 원가 · 지금 환율로 다시 계산해요 (먼저 물어봐요)">내수/수출</Th>
            <Td>
              <TSelect value={market} onChange={e => handleQuoteSettingChange('marketType', e.target.value)} aria-label="내수/수출" className={`font-bold ${market === 'export' ? 'text-emerald-700' : 'text-blue-700'}`}>
                <option value="domestic">내수 (₩)</option><option value="export">수출 ($)</option>
              </TSelect>
            </Td>
            <Th>거래 구분</Th>
            <Td>
              <TSelect value={wholesale ? 'wholesale' : 'brand'} onChange={e => handleQuoteSettingChange('salesChannel', e.target.value)} aria-label="거래 구분" title={SALES_CHANNELS.map(c => `${c.label}: ${c.hint}`).join(' · ')} className={wholesale ? 'font-bold text-orange-600' : ''}>
                {SALES_CHANNELS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </TSelect>
            </Td>
            <Th title={unitTitle}>단위</Th>
            <Td>
              <TSelect value={unit} onChange={e => handleQuoteSettingChange('priceUnit', e.target.value)} aria-label="견적서 단위" title={unitTitle} className={unit === 'M' ? 'font-bold text-teal-700' : ''}>
                <option value="YD">YD</option><option value="M">M</option>
              </TSelect>
            </Td>
            <Th title={`품목을 넣을 때 그 시장의 공통 환율(${rateLabel(market)})로 적히고, 화면 위 환율을 바꿔도 그대로예요`}>견적 환율</Th>
            <Td span={7} sm={3} className={rateDiffers ? '!bg-amber-50' : ''}>
              <div className="min-h-[32px] px-2 py-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600">
                <b className="font-mono text-xs text-slate-800">₩{num(quoteRate)}</b>
                {rateDiffers && <span className="font-bold text-amber-800">지금 {rateLabel(market)}은 ₩{num(nowRate)}</span>}
                {!isLegacy && items.length + customItems.length > 0 && (
                  <button type="button" onClick={handleRecalcQuote} title={`모든 품목(기준 · 별도)의 원가를 지금 원가 설정 · 원사 단가 · ${rateLabel(market)}로 다시 계산해요. 이익율 · 정액은 그대로`}
                    className={`${MINI_BTN} ${rateDiffers ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700' : MINI_PLAIN}`}><RefreshCw className="w-3 h-3" /> 현재 원가로 다시 계산</button>
                )}
                <span className="hidden xl:inline text-slate-500">단가는 넣을 때의 원가 · 환율로 고정돼요</span>
              </div>
            </Td>
            <Th title="우리만 봐요 — 견적서에 안 나가요">비고</Th>
            <Td span={7} sm={3}>
              <TTextarea value={q.remarks || ''} onChange={e => patch({ remarks: e.target.value })} rows={Math.max(2, noteRows(q.remarks, 80, 20))} placeholder="우리만 봐요 — 예) 타겟 단가 $9, 재견적 필요" aria-label="비고" className="block" />
            </Td>
          </div>
        </CounselSection>

        <QuoteStdSection quotation={quotation} quoteRate={quoteRate} onOpenPicker={() => setPicker('standard')} onCopied={() => setCustomOpen(true)} onPdf={onPdf} onExcel={onExcel} />
        <QuoteCustomSection quotation={quotation} fold={customFold} quoteRate={quoteRate} onOpenPicker={() => setPicker('custom')} onOpenSmall={setSmallRow} onOpenRunning={setRunningRow} onPdf={onPdf} onExcel={onExcel} />
      </div>

      {/* 원단 추가 창 — 기준 · 별도 견적 같은 방식 (그 칸에 이미 담긴 원단은 '추가됨') */}
      <FabricPickerModal isOpen={picker !== null} onClose={() => setPicker(null)} fabrics={savedFabrics}
        existingFabricIds={(picker === 'custom' ? customItems : items).map(r => r.fabricId)}
        title={picker === 'custom' ? '별도 견적에 넣을 원단' : '견적에 넣을 원단'}
        onPick={(fabricId) => (picker === 'custom' ? handleAddCustomFabric(fabricId) : handleAddFabricToQuote(fabricId))} />
      {smallRow !== undefined && (
        <SmallLotModal initialRowId={smallRow} quote={q} fabrics={savedFabrics} preview={previewSmallLotRow}
          onSave={(draft) => openCustomOn(handleSaveSmallLotRow(draft))} onRelease={handleReleaseSmallLotRow} onClose={() => setSmallRow(undefined)} />
      )}
      {runningRow !== undefined && (
        <RunningGreigeModal initialRowId={runningRow} quote={q} quoteRate={quoteRate} fabrics={savedFabrics} preview={previewRunningRow}
          onSave={(draft) => openCustomOn(handleSaveRunningRow(draft))} onRelease={handleReleaseRunningRow} onClose={() => setRunningRow(undefined)} />
      )}
    </>
  );
};
