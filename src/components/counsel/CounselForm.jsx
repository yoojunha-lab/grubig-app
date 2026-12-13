import React, { useMemo, useState } from 'react';
import { Save, X, Copy, Trash2, Plus, Boxes, FileText, Tag, Printer, ListChecks } from 'lucide-react';
import { PartnerSelectField } from '../common/PartnerSelectField';
import { AddArticleModal } from '../collection/AddArticleModal';
import { QUOTE_VALIDITY_OPTIONS, todayLocalISO } from '../../utils/helpers';
import {
  addFabricRows, removeFabricRow, withSwatchPatch, quoteValidUntilText, brandsOfBuyer,
} from '../../utils/counselModel';
import { MarketToggle, FavoriteStar, FabricRowsTable } from './CounselParts';
import { CollectionPickModal, QuotePickModal, quoteLineText } from './CounselPickers';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 작성 화면 (2026-12-13, EZ-TEX '고객 상담 관리'와 같은 칸)
//  기본 정보: 상담 번호(저장할 때 자동) · 상담일 · 고객사(거래처) · 브랜드 · 내수/수출 · 상담자 · 즐겨찾기
//  비고 / 상담 원단 / 스와치 발송(보낸 날 · 완료 · 원단) / 견적(견적일 · 유효기간 · 완료 · 비고 · GRP 견적서 연결)
//  원단 담기: [+ 원단 추가](컬렉션 관리와 같은 창) · [컬렉션에서 담기] · 스와치는 [상담 원단 그대로]
//  [TAG 뽑기] = 스와치 발송 원단 SWATCH TAG 엑셀 한 번에 (EZ-TEX TAG 양식 — 원단 하나 = 시트 하나, 2026-12-13 useTagInfo.downloadSwatches)
// ============================================================

const inputCls = 'w-full border border-slate-200 rounded-lg px-2.5 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white';
const subBtn = 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

const Field = ({ label, hint, className = '', children }) => (
  <div className={className}>
    <label className="block text-[11px] font-bold text-slate-500 mb-1">
      {label}{hint && <span className="ml-1 font-medium text-slate-400">{hint}</span>}
    </label>
    {children}
  </div>
);

const Section = ({ title, count, right, children, tone = 'bg-white' }) => (
  <section className={`rounded-xl border border-slate-200 ${tone} p-3 sm:p-4`}>
    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
      <h3 className="text-sm font-extrabold text-slate-700 flex items-center gap-1.5">
        {title}{count !== undefined && <span className="text-[11px] font-mono font-bold text-slate-400">{count}개</span>}
      </h3>
      {right}
    </div>
    {children}
  </section>
);

export const CounselForm = ({
  c, setC, isSaved, dirty, busy, nextNo, fabricMap, savedFabrics = [], yarnLibrary = [], collections = [], quotes = [],
  counsels = [], counselors = [], favoriteOn = false, onToggleFavorite, onSave, onClose, onDuplicate, onDelete, onPrintQuote, onDownloadSwatchTags,
  partners = [], savePartner, deletePartner, makeEmptyPartner, showToast = () => {},
}) => {
  // 고르는 창 — { kind: 'fabric' | 'collection' | 'quote', target: 'counsel' | 'swatch' }
  const [picker, setPicker] = useState(null);
  const patch = (p) => setC(prev => ({ ...prev, ...p }));
  const patchSwatch = (p) => setC(prev => ({ ...prev, swatch: withSwatchPatch(prev.swatch, p) }));
  const patchQuote = (p) => setC(prev => ({ ...prev, quote: { ...prev.quote, ...p } }));

  const brandOptions = useMemo(() => brandsOfBuyer(counsels, c.buyerName), [counsels, c.buyerName]);
  const rowsOf = (target) => (target === 'swatch' ? c.swatch.fabrics : c.fabrics);
  // [TAG 뽑기] — 스와치 발송 원단 중 원단 관리에 있는 것 (지운 원단은 빼고 알려 줌 — 2026-12-13)
  const [tagBusy, setTagBusy] = useState(false);
  const swatchTagFabrics = c.swatch.fabrics.map(r => fabricMap.get(String(r.fabricId))).filter(Boolean);
  const downloadSwatchTags = async () => {
    const gone = c.swatch.fabrics.length - swatchTagFabrics.length;
    if (gone > 0 && !window.confirm(`원단 관리에 없는 원단 ${gone}개는 빼고 SWATCH TAG ${swatchTagFabrics.length}장을 뽑을까요?`)) return;
    setTagBusy(true);
    try { await onDownloadSwatchTags(swatchTagFabrics, { fileExtra: c.buyerName }); } finally { setTagBusy(false); }
  };
  const targetLabel = (target) => (target === 'swatch' ? '스와치 발송 원단' : '상담 원단');

  // ── 원단 담기 · 빼기 ──
  const addTo = (target, fabrics) => {
    // 지금 화면 값으로 계산 (누를 때마다 한 번 — 알림 숫자도 이 결과로)
    const { rows, added, skipped } = addFabricRows(rowsOf(target), fabrics, fabricMap);
    setC(prev => (target === 'swatch'
      ? { ...prev, swatch: { ...prev.swatch, fabrics: rows } }
      : { ...prev, fabrics: rows }));
    showToast(added
      ? `${targetLabel(target)}에 ${added}개 담았어요.${skipped ? ` (이미 있는 ${skipped}개는 빼고)` : ''}`
      : '이미 다 담겨 있어요.', added ? 'success' : 'info');
  };
  const removeFrom = (target, row) => setC(prev => (target === 'swatch'
    ? { ...prev, swatch: { ...prev.swatch, fabrics: removeFabricRow(prev.swatch.fabrics, row) } }
    : { ...prev, fabrics: removeFabricRow(prev.fabrics, row) }));
  const clearAll = (target) => {
    const n = rowsOf(target).length;
    if (!n || !window.confirm(`${targetLabel(target)} ${n}개를 모두 뺄까요? (저장해야 반영돼요)`)) return;
    setC(prev => (target === 'swatch' ? { ...prev, swatch: { ...prev.swatch, fabrics: [] } } : { ...prev, fabrics: [] }));
  };
  // 스와치 ← 상담 원단 그대로 (EZ-TEX에서 같은 목록을 두 번 담던 것)
  const copyCounselToSwatch = () => {
    const fabrics = c.fabrics.map(r => fabricMap.get(String(r.fabricId))).filter(Boolean);
    if (!fabrics.length) return;
    addTo('swatch', fabrics);
  };

  // ── 견적서 연결 ──
  const linkedQuotes = (c.quote.quoteIds || []).map(id => ({ id, q: (quotes || []).find(x => String(x.id) === String(id)) || null }));
  const linkQuote = (q) => {
    patchQuote({
      quoteIds: [...new Set([...(c.quote.quoteIds || []), String(q.id)])],
      // 견적일이 비어 있으면 그 견적서 날짜로
      ...(c.quote.date ? {} : { date: q.date || '' }),
      ...(c.quote.date || !q.validityOption ? {} : { validityOption: q.validityOption }),
    });
    setPicker(null);
  };
  const unlinkQuote = (id) => patchQuote({ quoteIds: (c.quote.quoteIds || []).filter(x => String(x) !== String(id)) });

  const validUntil = quoteValidUntilText(c.quote);
  const pickerTarget = picker?.target || 'counsel';

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      {/* ── 머리 ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border-b border-slate-200 px-4 sm:px-5 py-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 flex-wrap">
            <span className="font-mono">{c.counselNo || '새 상담'}</span>
            {c.buyerName && <span className="uppercase">{c.buyerName}</span>}
            <FavoriteStar on={favoriteOn} onClick={onToggleFavorite} disabled={!isSaved} />
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isSaved
              ? <>작성 {c.authorName || '-'}{c.updatedBy ? ` · 마지막 저장 ${c.updatedBy}` : ''}</>
              : <>저장하면 붙는 상담 번호 <b className="font-mono">{nextNo}</b></>}
            {dirty && <span className="ml-2 font-bold text-amber-600">● 저장 안 한 변경 있음</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {isSaved && (
            <button type="button" onClick={onDuplicate} title="같은 원단 · 스와치 원단으로 다른 고객사 상담 만들기"
              className="bg-white border border-slate-300 text-slate-600 px-3 py-2 rounded-lg hover:bg-slate-100 flex items-center gap-1.5 text-sm font-bold">
              <Copy className="w-4 h-4" /> 복제
            </button>
          )}
          {isSaved && (
            <button type="button" onClick={onDelete}
              className="bg-white border border-slate-300 text-slate-500 px-3 py-2 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-200 flex items-center gap-1.5 text-sm font-bold">
              <Trash2 className="w-4 h-4" /> 삭제
            </button>
          )}
          <button type="button" onClick={onSave} disabled={busy}
            className="bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-800 flex items-center gap-1.5 text-sm font-bold disabled:opacity-50">
            <Save className="w-4 h-4" /> 저장
          </button>
          <button type="button" onClick={onClose}
            className="bg-white border border-slate-300 text-slate-600 px-3 py-2 rounded-lg hover:bg-slate-100 flex items-center gap-1.5 text-sm font-bold">
            <X className="w-4 h-4" /> 닫기
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* ── 기본 정보 ── */}
        <Section title="기본 정보">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <Field label="상담일" className="col-span-1 lg:col-span-1">
              <input type="date" value={c.counselDate || ''} onChange={e => patch({ counselDate: e.target.value })} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="고객사" hint="필수" className="col-span-1 lg:col-span-2">
              <PartnerSelectField value={c.buyerName || ''} onSelect={p => patch({ buyerName: String(p?.name || '').trim() })} placeholder="고객사 고르기"
                partners={partners} savePartner={savePartner} deletePartner={deletePartner} makeEmptyPartner={makeEmptyPartner} />
            </Field>
            <Field label="브랜드" hint="선택" className="col-span-1 lg:col-span-1">
              <input value={c.brand || ''} onChange={e => patch({ brand: e.target.value })} list="counsel-brand-list" placeholder="브랜드" className={inputCls} />
              <datalist id="counsel-brand-list">{brandOptions.map(b => <option key={b} value={b} />)}</datalist>
            </Field>
            <Field label="내수/수출" className="col-span-1 lg:col-span-1">
              <MarketToggle value={c.marketType} onChange={m => patch({ marketType: m })} />
            </Field>
            <Field label="상담자" className="col-span-1 lg:col-span-1">
              <input value={c.counselor || ''} onChange={e => patch({ counselor: e.target.value })} list="counsel-counselor-list" placeholder="상담자" className={inputCls} />
              <datalist id="counsel-counselor-list">{counselors.map(n => <option key={n} value={n} />)}</datalist>
            </Field>
          </div>
          {isSaved && c.counselNo && c.counselDate && c.counselNo.slice(0, 8) !== c.counselDate.replace(/-/g, '') && (
            <p className="mt-2 text-[11px] text-slate-500">상담 번호는 처음 저장한 상담일로 붙어서, 상담일을 고쳐도 번호는 그대로예요.</p>
          )}
          <Field label="비고" hint="상담 내용 · 다음에 할 일" className="mt-3">
            <textarea value={c.note || ''} onChange={e => patch({ note: e.target.value })} rows={3}
              placeholder="예) 11/19 방문 미팅 — 신제품 위주로 소개, 경량 메쉬 관심" className={`${inputCls} resize-y`} />
          </Field>
        </Section>

        {/* ── 상담 원단 ── */}
        <Section title="상담 원단" count={c.fabrics.length}
          right={(
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setPicker({ kind: 'fabric', target: 'counsel' })} className={`${subBtn} bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700`}><Plus className="w-3.5 h-3.5" /> 원단 추가</button>
              <button type="button" onClick={() => setPicker({ kind: 'collection', target: 'counsel' })} className={`${subBtn} bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100`}><Boxes className="w-3.5 h-3.5" /> 컬렉션에서 담기</button>
              {c.fabrics.length > 0 && <button type="button" onClick={() => clearAll('counsel')} className={`${subBtn} bg-white text-slate-500 border-slate-200 hover:text-red-600 hover:bg-red-50`}>모두 빼기</button>}
            </div>
          )}>
          <FabricRowsTable rows={c.fabrics} fabricMap={fabricMap} onRemove={r => removeFrom('counsel', r)}
            emptyText="상담한 원단을 담아요 — [원단 추가] 또는 [컬렉션에서 담기]" />
        </Section>

        {/* ── 스와치 발송 ── */}
        <Section title="스와치 발송" count={c.swatch.fabrics.length} tone="bg-amber-50/30"
          right={(
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={copyCounselToSwatch} disabled={!c.fabrics.some(r => fabricMap.has(String(r.fabricId)))}
                title="위 상담 원단을 스와치 원단에 그대로 담아요 (이미 있는 원단은 빼고)"
                className={`${subBtn} bg-amber-500 text-white border-amber-500 hover:bg-amber-600`}><ListChecks className="w-3.5 h-3.5" /> 상담 원단 그대로</button>
              <button type="button" onClick={() => setPicker({ kind: 'fabric', target: 'swatch' })} className={`${subBtn} bg-white text-amber-700 border-amber-200 hover:bg-amber-50`}><Plus className="w-3.5 h-3.5" /> 원단 추가</button>
              <button type="button" onClick={() => setPicker({ kind: 'collection', target: 'swatch' })} className={`${subBtn} bg-white text-amber-700 border-amber-200 hover:bg-amber-50`}><Boxes className="w-3.5 h-3.5" /> 컬렉션에서 담기</button>
              {c.swatch.fabrics.length > 0 && <button type="button" onClick={() => clearAll('swatch')} className={`${subBtn} bg-white text-slate-500 border-slate-200 hover:text-red-600 hover:bg-red-50`}>모두 빼기</button>}
              {onDownloadSwatchTags && (
                <button type="button" onClick={downloadSwatchTags} disabled={swatchTagFabrics.length === 0 || tagBusy}
                  title="스와치 발송 원단 SWATCH TAG를 엑셀 하나로 (원단 하나 = 시트 하나 · EZ-TEX TAG 양식) — TAG 정보는 원단 관리(설계서 · 원가 계산기)에서"
                  className={`${subBtn} bg-white text-teal-800 border-teal-300 hover:bg-teal-50`}><Tag className="w-3.5 h-3.5" /> TAG 뽑기{swatchTagFabrics.length > 0 ? ` (${swatchTagFabrics.length}장)` : ''}</button>
              )}
            </div>
          )}>
          <div className="flex flex-wrap items-end gap-3 mb-3">
            <Field label="보낸 날" hint="넣으면 완료로">
              <input type="date" value={c.swatch.sendDate || ''} onChange={e => patchSwatch({ sendDate: e.target.value })} className={`${inputCls} font-mono w-44`} />
            </Field>
            <label className="flex items-center gap-2 text-sm font-bold text-slate-700 pb-2 cursor-pointer select-none">
              <input type="checkbox" checked={!!c.swatch.done} onChange={e => patchSwatch({ done: e.target.checked })} className="w-4 h-4 accent-amber-500" />
              발송 완료
              {!c.swatch.done && c.swatch.fabrics.length > 0 && <span className="text-[11px] font-extrabold text-amber-600">미발송</span>}
            </label>
          </div>
          <FabricRowsTable rows={c.swatch.fabrics} fabricMap={fabricMap} onRemove={r => removeFrom('swatch', r)}
            emptyText="보낼 스와치 원단을 담아요 — [상담 원단 그대로] · [원단 추가] · [컬렉션에서 담기]" />
        </Section>

        {/* ── 견적 ── */}
        <Section title="견적" tone="bg-indigo-50/20"
          right={(
            <button type="button" onClick={() => setPicker({ kind: 'quote' })} className={`${subBtn} bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100`}>
              <FileText className="w-3.5 h-3.5" /> 견적서 연결
            </button>
          )}>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <Field label="견적일">
              <input type="date" value={c.quote.date || ''} onChange={e => patchQuote({ date: e.target.value })} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="유효기간" hint={validUntil ? `~ ${validUntil}` : ''} className="lg:col-span-2">
              <select value={c.quote.validityOption || '2weeks'} onChange={e => patchQuote({ validityOption: e.target.value })} className={inputCls}>
                {QUOTE_VALIDITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            <Field label="견적 완료" className="lg:col-span-1">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 h-[38px] cursor-pointer select-none">
                <input type="checkbox" checked={!!c.quote.done} onChange={e => patchQuote({ done: e.target.checked, ...(e.target.checked && !c.quote.date ? { date: todayLocalISO() } : {}) })} className="w-4 h-4 accent-indigo-600" />
                견적서 보냄
              </label>
            </Field>
          </div>
          <Field label="견적 비고" className="mt-3">
            <textarea value={c.quote.note || ''} onChange={e => patchQuote({ note: e.target.value })} rows={2}
              placeholder="예) 타겟 단가 $9 — 재견적 필요" className={`${inputCls} resize-y`} />
          </Field>
          <div className="mt-3">
            <div className="text-[11px] font-bold text-slate-500 mb-1">연결한 견적서 <span className="font-medium text-slate-400">단가는 견적서에서 — 상담에는 연결만</span></div>
            {linkedQuotes.length === 0 ? (
              <div className="text-[11px] text-slate-400 py-2">연결한 견적서가 없어요. [견적서 연결]로 영업 ▾ 견적서에 저장한 견적서를 고를 수 있어요.</div>
            ) : (
              <ul className="space-y-1.5">
                {linkedQuotes.map(({ id, q }) => (
                  <li key={id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                    {q ? (
                      <span className="text-sm min-w-0">
                        <b className="text-slate-800">{quoteLineText(q)}</b>
                        <span className="ml-2 text-[11px] text-slate-500">품목 {(q.items || []).length + (q.customItems || []).length}개{q.authorName ? ` · ${q.authorName}` : ''}</span>
                      </span>
                    ) : <span className="text-sm text-red-500 font-bold">지워진 견적서</span>}
                    <span className="flex items-center gap-1 shrink-0">
                      {q && onPrintQuote && (
                        <button type="button" onClick={() => onPrintQuote(q)} title="기준 견적서 PDF" className="px-2 py-0.5 text-[11px] font-bold rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 flex items-center gap-1">
                          <Printer className="w-3 h-3" /> PDF
                        </button>
                      )}
                      <button type="button" onClick={() => unlinkQuote(id)} title="연결 풀기 (견적서는 그대로)" className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"><X className="w-4 h-4" /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>
      </div>

      {/* ── 고르는 창 ── */}
      {picker?.kind === 'fabric' && (
        <AddArticleModal isOpen onClose={() => setPicker(null)} fabrics={savedFabrics} yarnLibrary={yarnLibrary}
          existingFabricIds={rowsOf(pickerTarget).map(r => r.fabricId).filter(Boolean)}
          title={`${targetLabel(pickerTarget)} 추가`} hint="원단 관리에서 담을 원단을 여러 개 골라요."
          onConfirm={(fabrics) => { addTo(pickerTarget, fabrics); setPicker(null); }} />
      )}
      {picker?.kind === 'collection' && (
        <CollectionPickModal collections={collections} fabricMap={fabricMap} targetLabel={targetLabel(pickerTarget)}
          onClose={() => setPicker(null)} onPick={(fabrics) => { addTo(pickerTarget, fabrics); setPicker(null); }} />
      )}
      {picker?.kind === 'quote' && (
        <QuotePickModal quotes={quotes} buyerName={c.buyerName} linkedIds={c.quote.quoteIds} onClose={() => setPicker(null)} onPick={linkQuote} />
      )}
    </div>
  );
};
