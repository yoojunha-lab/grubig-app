import React, { useMemo, useState } from 'react';
import { Save, Copy, Trash2, Plus, Boxes, Tag, Printer, ListChecks, Send, Calculator, ChevronLeft, ChevronRight, FilePlus, X } from 'lucide-react';
import { PartnerSelectField } from '../common/PartnerSelectField';
import { ArticleQuickAdd } from '../quote/QuoteParts';
import { DropMenu } from '../common/DropMenu';
import { AttachField } from '../common/AttachField';
import { FabricPickerModal } from '../quote/FabricPickerModal';
import { Th, Td, TInput, TTextarea, TSelect } from '../design-sheet/SheetCells';
import { useFoldPref } from '../../hooks/useFoldPref';
import { formatMonthDay, num, rateForMarket } from '../../utils/helpers';
import {
  addFabricRows, removeFabricRow, withSwatchPatch, quoteValidUntilText, brandsOfBuyer, buyerInfoOptions, buyerPatch, partnerDraftOf, hasLegacyQuote, marketLabel,
  swatchStatus, articleSummary, noteRows, counselKindOptions, kindLabel, fabricsFromPastedText, typedBuyerPatch, buyerNameOptions,
} from '../../utils/counselModel';
import { CounselSection, FavoriteStar, FabricRowsTable, MarketBadge } from './CounselParts';
import { COUNSEL_FOLD_KEYS, COUNSEL_INFO_GRID, MINI_BTN, MINI_MAIN, MINI_PLAIN, NO_LIST_ARROW } from './counselTableStyle';
import { appendEtcLines, etcLineFromFabric, repriceEtcQuote } from '../../utils/etcQuoteModel';
import { CollectionPickModal } from './CounselPickers';
import { EtcQuoteSection } from './EtcQuoteSection';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 작성 화면 (2026-12-13, EZ-TEX '고객 상담 관리'와 같은 칸)
//  기본 정보: 상담 번호(저장할 때 자동) · 구분 · 상담일 · 고객사(직접 적기 · 거래처에서 고르기 · [거래처로 등록]) · 담당자 · 이메일 · 전화번호 · 주소(거래처에 적힌 값이 자동으로) · 브랜드 · 내수/수출 · 상담자 ·
//   첨부파일(작은 파일만 — 한 개 3MB까지, [저장]할 때 올라감) · 비고(맨 아래 한 줄 전체 · 크게) — 2026-12-29
//   구분을 고르면 필요한 칸이 저절로 펼쳐짐 (스와치요청 → 스와치 발송 · 기타견적 → 원단기타견적)
//  상담 원단 / 스와치 발송(보낸 날 · 완료 · 원단) / 원단기타견적(EtcQuoteSection — 2026-12-28, 예전 '견적서 연결' 자리)
//  2026-12-29 컴팩트 (대표님 '드롭다운 방식으로 · 너무 넓게 쓰는 것 같아'): 칸마다 제목 줄을 눌러 펼치고 접음(CounselSection — 이 컴퓨터에 기억) ·
//   접혀 있어도 개수 · 미발송 · 미완료 · Article 이 보임 · 담기 버튼은 드롭다운 하나로 · 담으면 그 칸이 저절로 펼쳐짐
//   머리 줄: [‹ 목록] · 이전/다음(nav — 지금 거른 목록 순서) · 복제 · 삭제 · 저장
//   sideList: 왼쪽에 상담 목록이 같이 떠 있음 (PC lg~) → [‹ 목록] 대신 오른쪽 끝 [닫기], [새 상담]은 위 제목 줄 것 하나만
//  예전 견적 칸에 적어 둔 상담은 맨 아래 '예전 견적'으로 읽기만 (지우지 않음)
//  내수/수출을 바꾸면 원단기타견적 단가를 그 시장 원가 · 환율로 다시 계산 (물어보고)
//  원단 담기: Article 붙여넣기(엑셀 · 카톡 글 — 견적서 복붙 칸과 같은 부품, 2026-12-29) · 원단 관리에서 고르기(견적서와 같은 창 — 줄마다 [추가]) · 컬렉션에서 담기 · 스와치는 상담 원단 그대로
//  상담 원단 체크 → [스와치 발송에 담기] · [견적에 넣기] (상담 원단은 그대로 남김 — 대표님 결정 2026-12-29)
//  [TAG 뽑기] = 스와치 발송 원단 중 체크한 것만 SWATCH TAG 엑셀 하나로 (체크는 저장 안 함 · 헹거 스티커와 같은 방식 — 2026-12-29, EZ-TEX TAG 양식 — 원단 하나 = 시트 하나, 2026-12-13 useTagInfo.downloadSwatches)
// ============================================================

const headBtn = 'h-7 px-2.5 rounded-md text-xs font-bold border flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
const headPlain = 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100';

export const CounselForm = ({
  c, setC, kinds, isSaved, dirty, busy, nextNo, nav = null, sideList = false, fabricMap, savedFabrics = [], yarnLibrary = [], collections = [], quotes = [],
  counsels = [], counselors = [], favoriteOn = false, onToggleFavorite, onSave, onClose, onNew, onDuplicate, onDelete, onPrintQuote, onDownloadSwatchTags,
  partners = [], savePartner, deletePartner, makeEmptyPartner, showToast = () => {},
  exchangeRates, costSettings, tempDesignSheets = [], onExportEtcQuote, loadAttachment, attachTotal = 0,
}) => {
  // 고르는 창 — { kind: 'fabric' | 'collection', target: 'counsel' | 'swatch' }
  const [picker, setPicker] = useState(null);
  const infoFold = useFoldPref(COUNSEL_FOLD_KEYS.info, true);
  const fabricsFold = useFoldPref(COUNSEL_FOLD_KEYS.fabrics);
  const swatchFold = useFoldPref(COUNSEL_FOLD_KEYS.swatch);
  const quoteFold = useFoldPref(COUNSEL_FOLD_KEYS.quote);
  const [legacyOpen, setLegacyOpen] = useState(false);
  // 붙여넣었는데 원단 관리에 없던 Article — 칸 아래에 보여 줌 (상담을 바꾸면 이 화면이 새로 떠서 비워짐)
  const [missed, setMissed] = useState({ counsel: [], swatch: [] });
  const patch = (p) => setC(prev => ({ ...prev, ...p }));
  const patchSwatch = (p) => setC(prev => ({ ...prev, swatch: withSwatchPatch(prev.swatch, p) }));
  // 첨부파일 — 화면에만 넣고 빼고, [저장]할 때 올리고 지움 (useCounsel.saveCounsel)
  const addFiles = (files) => setC(prev => ({ ...prev, attachments: [...prev.attachments, ...files] }));
  const removeFile = (a) => setC(prev => ({
    ...prev, attachments: prev.attachments.filter(x => x.id !== a.id), attachRemoved: a.blob ? prev.attachRemoved : [...prev.attachRemoved, a.id],
  }));
  // 구분 — 고르면 그 일에 쓰는 칸을 펼쳐 줌 (접지는 않음)
  const changeKind = (kind) => {
    patch({ kind });
    if (kind === 'swatch') swatchFold.setOpen(true);
    if (kind === 'quote') quoteFold.setOpen(true);
  };
  // 내수/수출 — 견적 줄이 있으면 원가(관세) · 환율 · 통화가 달라져서 단가를 다시 계산
  const changeMarket = (m) => {
    if (m === c.marketType) return;
    const n = c.etcQuote.items.length;
    const rate = rateForMarket(exchangeRates, m);
    if (n && !window.confirm(`${marketLabel(m)}로 바꾸면 원단기타견적 ${n}줄을 ${marketLabel(m)} 원가 · 환율(₩${num(rate)})로 다시 계산해요. 바꿀까요?${c.etcQuote.items.some(l => l.yarns.some(y => Number(y.priceOverride) > 0)) ? '\n(직접 적은 원사 단가는 그대로 써요 — 내수는 관세 포함, 수출은 관세 제외 값이라 확인해 주세요)' : ''}`)) return;
    setC(prev => ({ ...prev, marketType: m, etcQuote: n ? repriceEtcQuote(prev.etcQuote, m, { yarnLibrary, exchangeRates, costSettings }) : prev.etcQuote }));
  };

  const brandOptions = useMemo(() => brandsOfBuyer(counsels, c.buyerName), [counsels, c.buyerName]);
  const buyerOptions = useMemo(() => buyerNameOptions(counsels, partners), [counsels, partners]);
  const infoOptions = useMemo(() => Object.fromEntries(['contact', 'email', 'phone', 'address'].map(k => [k, buyerInfoOptions(counsels, c.buyerName, partners, k)])), [counsels, c.buyerName, partners]);
  const rowsOf = (target) => (target === 'swatch' ? c.swatch.fabrics : c.fabrics);
  // 줄마다 체크 (저장 안 함) — 상담 원단: 체크한 것만 스와치 발송 · 견적에 / 스와치: 체크한 것만 [TAG 뽑기] (2026-12-29)
  //  원단 관리에서 지워진 원단은 체크 못 함 · 뺀 원단은 저절로 빠짐
  const [tagBusy, setTagBusy] = useState(false);
  const [checked, setChecked] = useState(() => ({ counsel: new Set(), swatch: new Set() }));
  const setIds = (target, fn) => setChecked(prev => ({ ...prev, [target]: fn(prev[target]) }));
  const uncheck = (target, fabricId) => setIds(target, ids => new Set([...ids].filter(id => id !== String(fabricId))));
  const liveFabrics = (target) => rowsOf(target).map(r => fabricMap.get(String(r.fabricId))).filter(Boolean);
  const rowCheck = (target, title) => {
    const fabrics = liveFabrics(target);
    const ids = checked[target];
    const picked = fabrics.filter(f => ids.has(String(f.id)));
    const all = fabrics.length > 0 && picked.length === fabrics.length;
    return {
      picked,
      check: {
        ids, all, some: picked.length > 0, title,
        onToggle: (id) => (ids.has(id) ? uncheck(target, id) : setIds(target, prev => new Set(prev).add(id))),
        onToggleAll: () => setIds(target, () => new Set(all ? [] : fabrics.map(f => String(f.id)))),
      },
    };
  };
  const { picked: tagFabrics, check: tagCheck } = rowCheck('swatch', 'TAG를 뽑을 원단 모두 고르기');
  const { picked: pickedFabrics, check: counselCheck } = rowCheck('counsel', '스와치 발송 · 견적에 넣을 원단 모두 고르기');
  const downloadSwatchTags = async () => {
    if (!tagFabrics.length || tagBusy) return;
    setTagBusy(true);
    try { await onDownloadSwatchTags(tagFabrics, { fileExtra: c.buyerName }); } finally { setTagBusy(false); }
  };
  const targetLabel = (target) => (target === 'swatch' ? '스와치 발송 원단' : '상담 원단');

  // ── 원단 담기 · 빼기 ──
  //  quiet: 추가 창에서 하나씩 누를 때 — 버튼이 '추가됨'으로 바뀌어서 알림은 안 띄움
  const addTo = (target, fabrics, { quiet = false } = {}) => {
    // 지금 화면 값으로 계산 (누를 때마다 한 번 — 알림 숫자도 이 결과로)
    const { rows, added, skipped } = addFabricRows(rowsOf(target), fabrics, fabricMap);
    setC(prev => (target === 'swatch'
      ? { ...prev, swatch: { ...prev.swatch, fabrics: rows } }
      : { ...prev, fabrics: rows }));
    (target === 'swatch' ? swatchFold : fabricsFold).setOpen(true); // 담은 것이 바로 보이게
    if (!quiet) showToast(added
      ? `${targetLabel(target)}에 ${added}개 담았어요.${skipped ? ` (이미 있는 ${skipped}개는 빼고)` : ''}`
      : '이미 다 담겨 있어요.', added ? 'success' : 'info');
  };
  // Article 붙여넣기 · 하나 적고 Enter — 원단 관리에 있는 것만 담고 없는 것은 칸 아래에
  const pasteTo = (target, text) => {
    const { fabrics, notFound } = fabricsFromPastedText(text, savedFabrics);
    setMissed(prev => ({ ...prev, [target]: notFound }));
    if (fabrics.length) addTo(target, fabrics);
    else if (notFound.length) showToast(`원단 관리에 없는 Article이라 담지 못했어요. (${notFound.length}개)`, 'error');
    else showToast('붙여넣은 글에 Article이 없어요.', 'error');
  };
  const pasteRow = (target) => (
    <div className="mb-1.5">
      <div className="max-w-[460px]">
        <ArticleQuickAdd compact onAdd={text => pasteTo(target, text)} ariaLabel={`${targetLabel(target)} Article 붙여넣기`}
          placeholder="Article 여러 개를 복사해서 붙여넣기 (하나는 적고 Enter)" />
      </div>
      {missed[target].length > 0 && (
        <p className="mt-1 text-[11px] text-amber-800 leading-snug">
          <b>원단 관리에 없어서 못 담았어요 ({missed[target].length}개)</b> <span className="font-mono font-bold">{missed[target].join(' · ')}</span>
          <button type="button" onClick={() => setMissed(prev => ({ ...prev, [target]: [] }))} className="ml-1.5 font-bold text-slate-500 underline hover:text-slate-700">지우기</button>
        </p>
      )}
    </div>
  );
  const removeFrom = (target, row) => {
    uncheck(target, row.fabricId);   // 다시 담아도 체크는 새로
    setC(prev => (target === 'swatch'
      ? { ...prev, swatch: { ...prev.swatch, fabrics: removeFabricRow(prev.swatch.fabrics, row) } }
      : { ...prev, fabrics: removeFabricRow(prev.fabrics, row) }));
  };
  const clearAll = (target) => {
    const n = rowsOf(target).length;
    if (!n || !window.confirm(`${targetLabel(target)} ${n}개를 모두 뺄까요? (저장해야 반영돼요)`)) return;
    setIds(target, () => new Set());
    setC(prev => (target === 'swatch' ? { ...prev, swatch: { ...prev.swatch, fabrics: [] } } : { ...prev, fabrics: [] }));
  };
  // 스와치 ← 상담 원단 그대로 (EZ-TEX에서 같은 목록을 두 번 담던 것)
  const counselFabrics = liveFabrics('counsel');
  // 체크한 상담 원단 → 견적 (이미 견적에 있는 원단은 빼고 — [견적 넣기 ▾] 상담 원단 불러오기와 같은 규칙). 상담 원단은 그대로 남음
  const addPickedToQuote = () => {
    const inQuote = new Set(c.etcQuote.items.map(l => l.fabricId).filter(Boolean));
    const fabrics = pickedFabrics.filter(f => !inQuote.has(String(f.id)));
    const skipped = pickedFabrics.length - fabrics.length;
    if (!fabrics.length) { showToast('이미 견적에 다 들어 있어요. 같은 원단을 조건만 바꿔 더 넣으려면 견적 줄의 복사 버튼을 누르세요.', 'info'); return; }
    const rate = c.etcQuote.exchangeRate || rateForMarket(exchangeRates, c.marketType);
    setC(prev => ({ ...prev, etcQuote: appendEtcLines(prev.etcQuote, fabrics.map(etcLineFromFabric), { market: c.marketType, rate }, { yarnLibrary, exchangeRates, costSettings }) }));
    quoteFold.setOpen(true);
    showToast(`원단기타견적에 ${fabrics.length}개 넣었어요.${skipped ? ` (이미 있는 ${skipped}개는 빼고)` : ''}`, 'success');
  };
  // 담기 드롭다운 — 상담 원단 · 스와치가 같은 모양 (스와치는 '상담 원단 그대로'가 맨 위)
  const addMenu = (target) => {
    const n = rowsOf(target).length;
    return [
      target === 'swatch' && {
        key: 'same', icon: ListChecks, tone: 'text-amber-700', label: `상담 원단 그대로${counselFabrics.length ? ` (${counselFabrics.length})` : ''}`,
        desc: counselFabrics.length ? '위 상담 원단을 모두 담아요 (이미 있는 원단은 빼고)' : '상담 원단을 먼저 담아 주세요', disabled: !counselFabrics.length,
        onPick: () => addTo('swatch', counselFabrics),
      },
      { key: 'fabric', icon: Plus, tone: 'text-indigo-700', label: '원단 고르기', desc: '원단 관리에서 찾아 줄마다 [추가]', onPick: () => setPicker({ kind: 'fabric', target }) },
      { key: 'collection', icon: Boxes, tone: 'text-indigo-700', label: '컬렉션에서 담기', desc: '컬렉션에 모아 둔 원단을 한 번에', onPick: () => setPicker({ kind: 'collection', target }) },
      n > 0 && { key: 'clear', icon: Trash2, tone: 'text-red-600', label: '모두 빼기', desc: `담은 ${n}개를 모두 빼요`, onPick: () => clearAll(target) },
    ];
  };

  // ── 예전 견적 (2026-12-28 전에 적은 것 — 읽기만) ──
  const linkedQuotes = (c.quote.quoteIds || []).map(id => ({ id, q: (quotes || []).find(x => String(x.id) === String(id)) || null }));
  const validUntil = quoteValidUntilText(c.quote);
  const pickerTarget = picker?.target || 'counsel';

  const swStatus = swatchStatus(c);
  const infoSummary = [kindLabel(c.kind, kinds), c.counselDate, c.brand, c.contact && `담당 ${c.contact}`, c.phone, c.email, c.counselor && `상담 ${c.counselor}`, c.attachments.length && `첨부 ${c.attachments.length}개`, c.note.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · ');
  const infoTitle = '거래처에 적어 둔 값이 자동으로 들어와요. 여기서 고치면 이 상담에만 남아요';
  const oldNo = isSaved && c.counselNo && c.counselDate && c.counselNo.slice(0, 8) !== c.counselDate.replace(/-/g, '');

  return (
    <div className="bg-white rounded-lg border border-slate-200">
      {/* ── 머리 줄 ── */}
      <div className="rounded-t-lg bg-slate-50 border-b border-slate-200 px-2 sm:px-3 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <button type="button" onClick={onClose} className={`${headBtn} ${headPlain} !pl-1.5 ${sideList ? 'lg:hidden' : ''}`}><ChevronLeft className="w-4 h-4" /> 목록</button>
        <span className="font-mono text-sm font-extrabold text-slate-800 whitespace-nowrap">{c.counselNo || '새 상담'}</span>
        {c.buyerName && <span className="text-sm font-extrabold text-slate-800 uppercase truncate max-w-[260px]" title={c.buyerName}>{c.buyerName}</span>}
        <MarketBadge market={c.marketType} />
        <FavoriteStar on={favoriteOn} onClick={onToggleFavorite} disabled={!isSaved} />
        <span className="text-[11px] text-slate-500 min-w-0 truncate">
          {isSaved
            ? <>작성 {c.authorName || '-'}{c.updatedBy ? ` · 마지막 저장 ${c.updatedBy}` : ''}</>
            : <>저장하면 붙는 번호 <b className="font-mono">{nextNo}</b></>}
        </span>
        {dirty && <span className="text-[11px] font-bold text-amber-600 whitespace-nowrap">● 저장 안 한 변경 있음</span>}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {nav && (
            <span className="flex items-center mr-1" title="지금 목록(거른 것) 순서로 앞 · 뒤 상담">
              <button type="button" onClick={nav.onPrev || undefined} disabled={!nav.onPrev} aria-label="이전 상담" className="h-7 w-6 flex items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent"><ChevronLeft className="w-4 h-4" /></button>
              <span className="text-[11px] font-mono font-bold text-slate-600 whitespace-nowrap">{nav.at}/{nav.total}</span>
              <button type="button" onClick={nav.onNext || undefined} disabled={!nav.onNext} aria-label="다음 상담" className="h-7 w-6 flex items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent"><ChevronRight className="w-4 h-4" /></button>
            </span>
          )}
          {isSaved && (
            <>
              <button type="button" onClick={onNew} aria-label="새 상담" className={`${headBtn} ${headPlain} ${sideList ? 'lg:hidden' : ''}`}><FilePlus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">새 상담</span></button>
              <button type="button" onClick={onDuplicate} aria-label="복제" title="같은 원단 · 스와치 원단으로 다른 고객사 상담 만들기" className={`${headBtn} ${headPlain}`}><Copy className="w-3.5 h-3.5" /> <span className="hidden sm:inline">복제</span></button>
              <button type="button" onClick={onDelete} aria-label="삭제" className={`${headBtn} bg-white border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200`}><Trash2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">삭제</span></button>
            </>
          )}
          <button type="button" onClick={onSave} disabled={busy} className={`${headBtn} bg-slate-900 border-slate-900 text-white hover:bg-slate-800 !px-3.5`}><Save className="w-3.5 h-3.5" /> 저장</button>
          {sideList && <button type="button" onClick={onClose} title="상세를 닫고 목록을 넓게" className={`${headBtn} ${headPlain} hidden lg:flex`}><X className="w-3.5 h-3.5" /> 닫기</button>}
        </div>
      </div>

      {/* ── 기본 정보 ('이름 | 값' 칸 — 설계서와 같은 모양) ── */}
      <CounselSection fold={infoFold} title="기본 정보" summary={infoSummary}>
        <div className={COUNSEL_INFO_GRID}>
          <Th>구분</Th>
          <Td sm={3}>
            <TSelect value={c.kind} onChange={e => changeKind(e.target.value)} aria-label="구분" className="font-bold">
              {counselKindOptions(kinds, [c.kind]).map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
            </TSelect>
          </Td>
          <Th title={oldNo ? '상담 번호는 처음 저장한 상담일로 붙어서, 상담일을 고쳐도 번호는 그대로예요' : undefined}>상담일</Th>
          <Td sm={3}><TInput type="date" value={c.counselDate || ''} onChange={e => patch({ counselDate: e.target.value })} aria-label="상담일" className="font-mono" /></Td>
          <Th>고객사<span className="text-red-500 ml-0.5">*</span></Th>
          <Td span={3}>
            <PartnerSelectField value={c.buyerName || ''} onSelect={p => setC(prev => ({ ...prev, ...buyerPatch(prev, p) }))} placeholder="직접 적거나 고르기" ariaLabel="고객사"
              onTyped={buyerName => patch({ buyerName })} onTypedDone={before => setC(prev => ({ ...prev, ...typedBuyerPatch(prev, before, partners) }))} suggestions={buyerOptions} registerDraft={partnerDraftOf(c)}
              partners={partners} savePartner={savePartner} deletePartner={deletePartner} makeEmptyPartner={makeEmptyPartner}
              className="h-full" />
          </Td>
          <Th title="고객사 쪽 담당자 — 거래처에 적어 둔 담당자가 자동으로 들어와요. 견적서 '받는 사람'에도 써요">담당자</Th>
          <Td sm={3}>
            <TInput value={c.contact || ''} onChange={e => patch({ contact: e.target.value })} list="counsel-contact-list" placeholder="고객사 담당자" aria-label="담당자" />
            <datalist id="counsel-contact-list">{infoOptions.contact.map(n => <option key={n} value={n} />)}</datalist>
          </Td>
          <Th title={infoTitle}>이메일</Th>
          <Td sm={3}>
            <TInput type="text" inputMode="email" value={c.email || ''} onChange={e => patch({ email: e.target.value })} list="counsel-email-list" placeholder="name@company.com" aria-label="이메일" title={c.email || undefined} className={`${NO_LIST_ARROW} tracking-tight`} />
            <datalist id="counsel-email-list">{infoOptions.email.map(n => <option key={n} value={n} />)}</datalist>
          </Td>
          <Th title={infoTitle}>전화번호</Th>
          <Td sm={3}>
            <TInput type="text" inputMode="tel" value={c.phone || ''} onChange={e => patch({ phone: e.target.value })} list="counsel-phone-list" placeholder="010-0000-0000" aria-label="전화번호" title={c.phone || undefined} className={`${NO_LIST_ARROW} tracking-tight`} />
            <datalist id="counsel-phone-list">{infoOptions.phone.map(n => <option key={n} value={n} />)}</datalist>
          </Td>
          <Th>브랜드</Th>
          <Td>
            <TInput value={c.brand || ''} onChange={e => patch({ brand: e.target.value })} list="counsel-brand-list" placeholder="선택" aria-label="브랜드" />
            <datalist id="counsel-brand-list">{brandOptions.map(b => <option key={b} value={b} />)}</datalist>
          </Td>
          <Th>내수/수출</Th>
          <Td>
            <TSelect value={c.marketType} onChange={e => changeMarket(e.target.value)} aria-label="내수/수출" className={`font-bold ${c.marketType === 'export' ? 'text-emerald-700' : 'text-blue-700'}`}>
              <option value="domestic">내수 (₩)</option><option value="export">수출 ($)</option>
            </TSelect>
          </Td>
          <Th title="상담한 우리 쪽 사람">상담자</Th>
          <Td sm={3}>
            <TInput value={c.counselor || ''} onChange={e => patch({ counselor: e.target.value })} list="counsel-counselor-list" placeholder="상담자" aria-label="상담자" />
            <datalist id="counsel-counselor-list">{counselors.map(n => <option key={n} value={n} />)}</datalist>
          </Td>
          <Th title={infoTitle}>주소</Th>
          <Td span={3}>
            <TInput value={c.address || ''} onChange={e => patch({ address: e.target.value })} list="counsel-address-list" placeholder="스와치 보낼 주소" aria-label="주소" title={c.address || undefined} className={NO_LIST_ARROW} />
            <datalist id="counsel-address-list">{infoOptions.address.map(n => <option key={n} value={n} />)}</datalist>
          </Td>
          <Th title="작은 사진 · 문서만 — 큰 PDF는 못 넣어요. 복제할 때는 안 가져가요">첨부파일</Th>
          <Td span={7} sm={3}>
            <AttachField items={c.attachments} onAdd={addFiles} onRemove={removeFile} loadFile={loadAttachment} totalBytes={attachTotal} busy={busy} showToast={showToast} />
          </Td>
          <Th>비고</Th>
          <Td span={7} sm={3}>
            <TTextarea value={c.note || ''} onChange={e => patch({ note: e.target.value })} rows={Math.max(5, noteRows(c.note, 80, 20))} aria-label="비고"
              placeholder="상담 내용 · 다음에 할 일" className="block" />
          </Td>
        </div>
      </CounselSection>

      {/* ── 상담 원단 ── */}
      <CounselSection fold={fabricsFold} title="상담 원단" count={c.fabrics.length} summary={articleSummary(c.fabrics, fabricMap)}
        actions={(
          <>
            {pickedFabrics.length > 0 && (
              <>
                <button type="button" onClick={() => addTo('swatch', pickedFabrics)} title="체크한 원단을 스와치 발송에도 담아요 — 상담 원단은 그대로 남아요 (이미 있는 원단은 빼고)"
                  className={`${MINI_BTN} bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100`}><Send className="w-3 h-3" /> 스와치 발송에 담기 ({pickedFabrics.length})</button>
                <button type="button" onClick={addPickedToQuote} title="체크한 원단을 원단기타견적에도 넣어요 — 상담 원단은 그대로 남아요 (이미 견적에 있는 원단은 빼고)"
                  className={`${MINI_BTN} ${MINI_PLAIN}`}><Calculator className="w-3 h-3 text-indigo-600" /> 견적에 넣기 ({pickedFabrics.length})</button>
              </>
            )}
            <DropMenu items={addMenu('counsel')} title="상담 원단 담기" className={`${MINI_BTN} ${MINI_MAIN}`}><Plus className="w-3 h-3" /> 원단 추가</DropMenu>
          </>
        )}>
        {pasteRow('counsel')}
        <FabricRowsTable rows={c.fabrics} fabricMap={fabricMap} onRemove={r => removeFrom('counsel', r)} check={counselCheck} emptyText="상담한 원단을 담아요 — [원단 추가 ▾]" />
      </CounselSection>

      {/* ── 스와치 발송 — 보낸 날 · 완료는 제목 줄에서 바로 ── */}
      <CounselSection fold={swatchFold} title="스와치 발송" count={c.swatch.fabrics.length}
        status={swStatus === 'waiting' ? <span className="text-[11px] font-extrabold text-amber-600">미발송</span> : swStatus === 'sent' ? <span className="text-[11px] font-bold text-slate-500">보냄</span> : null}
        summary={articleSummary(c.swatch.fabrics, fabricMap)}
        actions={(
          <>
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600 whitespace-nowrap" title="보낸 날을 넣으면 발송 완료로">보낸 날
              <input type="date" value={c.swatch.sendDate || ''} onChange={e => patchSwatch({ sendDate: e.target.value })} aria-label="스와치 보낸 날"
                className="h-6 w-[112px] border border-slate-200 rounded px-1 text-[11px] font-mono bg-white outline-none focus:ring-1 ring-indigo-500" /></label>
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer select-none whitespace-nowrap mr-1">
              <input type="checkbox" checked={!!c.swatch.done} onChange={e => patchSwatch({ done: e.target.checked })} className="w-3.5 h-3.5 accent-amber-500" /> 발송 완료</label>
            <DropMenu items={addMenu('swatch')} title="스와치 원단 담기" className={`${MINI_BTN} ${MINI_MAIN}`}><Plus className="w-3 h-3" /> 담기</DropMenu>
            {onDownloadSwatchTags && (
              <button type="button" onClick={downloadSwatchTags} disabled={tagFabrics.length === 0 || tagBusy}
                title={tagFabrics.length === 0 ? 'TAG를 뽑을 원단을 체크해 주세요' : "체크한 원단 SWATCH TAG를 엑셀 하나로 (원단 하나 = 시트 하나 · EZ-TEX TAG 양식) — TAG 정보는 원단 관리 → 설계서 '정보' 탭에서"}
                className={`${MINI_BTN} ${MINI_PLAIN}`}><Tag className="w-3 h-3 text-teal-700" /> TAG 뽑기{tagFabrics.length > 0 ? ` (${tagFabrics.length}장)` : ''}</button>
            )}
          </>
        )}>
        {pasteRow('swatch')}
        <FabricRowsTable rows={c.swatch.fabrics} fabricMap={fabricMap} onRemove={r => removeFrom('swatch', r)} check={onDownloadSwatchTags ? tagCheck : undefined} emptyText="보낼 스와치 원단을 담아요 — [담기 ▾]" />
      </CounselSection>

      {/* ── 원단기타견적 ── */}
      <EtcQuoteSection c={c} setC={setC} fold={quoteFold} savedFabrics={savedFabrics} fabricMap={fabricMap} yarnLibrary={yarnLibrary} exchangeRates={exchangeRates}
        costSettings={costSettings} tempDesignSheets={tempDesignSheets} onExport={onExportEtcQuote} showToast={showToast} />

      {/* ── 예전 견적 (읽기만) — 적어 둔 상담에만 ── */}
      {hasLegacyQuote(c) && (
        <CounselSection fold={{ open: legacyOpen, toggle: () => setLegacyOpen(v => !v) }} title="예전 견적"
          status={<span className="text-[11px] font-bold text-slate-500">{c.quote.done ? '완료' : '미완료'} · 보기만</span>}
          summary={[c.quote.date, linkedQuotes.length > 0 && `견적서 ${linkedQuotes.length}`, c.quote.note.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · ')}>
          <div className="text-xs text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
            <span>견적일 <b className="font-mono">{c.quote.date || '-'}</b></span>
            {validUntil && <span>유효기간 <b className="font-mono">~ {validUntil}</b></span>}
          </div>
          {c.quote.note && <p className="mt-1 text-xs text-slate-700 whitespace-pre-line">{c.quote.note}</p>}
          {linkedQuotes.length > 0 && (
            <ul className="mt-1.5 border border-slate-200 divide-y divide-slate-100">
              {linkedQuotes.map(({ id, q }) => (
                <li key={id} className="flex items-center justify-between gap-2 px-2 py-1">
                  {q ? (
                    <span className="text-xs min-w-0">
                      <b className="text-slate-800">견적서 {[formatMonthDay(q.date), String(q.buyerName || '').toUpperCase()].filter(Boolean).join(' · ')}</b>
                      <span className="ml-2 text-[11px] text-slate-500">품목 {(q.items || []).length + (q.customItems || []).length}개{q.authorName ? ` · ${q.authorName}` : ''}</span>
                    </span>
                  ) : <span className="text-xs text-red-500 font-bold">지워진 견적서</span>}
                  {q && onPrintQuote && <button type="button" onClick={() => onPrintQuote(q)} title="기준 견적서 PDF" className={`${MINI_BTN} ${MINI_PLAIN}`}><Printer className="w-3 h-3" /> PDF</button>}
                </li>
              ))}
            </ul>
          )}
        </CounselSection>
      )}

      {/* ── 고르는 창 ── */}
      {picker?.kind === 'fabric' && (
        <FabricPickerModal isOpen onClose={() => setPicker(null)} fabrics={savedFabrics} yarnLibrary={yarnLibrary}
          existingFabricIds={rowsOf(pickerTarget).map(r => r.fabricId).filter(Boolean)} title={`${targetLabel(pickerTarget)} 추가`}
          onPick={(id) => addTo(pickerTarget, [fabricMap.get(String(id))], { quiet: true })}
          onUnpick={(id) => removeFrom(pickerTarget, { fabricId: id })}
          onPickAll={(fabrics) => addTo(pickerTarget, fabrics)} />
      )}
      {picker?.kind === 'collection' && (
        <CollectionPickModal collections={collections} fabricMap={fabricMap} targetLabel={targetLabel(pickerTarget)}
          onClose={() => setPicker(null)} onPick={(fabrics) => { addTo(pickerTarget, fabrics); setPicker(null); }} />
      )}
    </div>
  );
};
