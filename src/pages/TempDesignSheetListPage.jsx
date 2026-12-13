import React, { useState, useMemo } from 'react';
import { Search, Plus, Edit2, Trash2, FlaskConical, User, FileText, X, ArrowRight, Download, FileSpreadsheet } from 'lucide-react';
import { num } from '../utils/helpers';
import { buildTempQuote, tempSellPrice, tempQuoteFileName, validateTempSheetForQuote, tempExclude, tempSalesChannel } from '../utils/tempQuoteModel';
import { SALES_CHANNEL_WHOLESALE } from '../constants/quote';
import { COST_TABLE_TIERS } from '../constants/costing';
import { WholesaleBadge } from '../components/quote/QuoteParts';
import { toEditableTempInput } from '../hooks/domains/useTempDesignSheet';
import { DESIGN_STAGES, STAGE_COLORS } from '../constants/common';
import { ModalBackdrop } from '../components/common/ModalBackdrop';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { promotedSheetsOfTemp, sheetShortLabel } from '../utils/devFlowModel';

// 단계 key → 한국어 라벨 (설계서 화면과 용어 통일)
const STAGE_LABEL = Object.fromEntries(DESIGN_STAGES.map(s => [s.key, s.label]));

// 시장 · 외관검사/시험성적서 제외 표시 (2026-11-24 — 가설계서마다 저장)
//  [2026-12-13] 가설계서는 모두 소량 견적 방식 (내수·수출 같음 — 'MOQ' 표시는 안 붙임) · 도매상 '도매'
//   시험성적서는 기본 포함 · [시험성적서 제외]를 눌렀으면 '성적서 제외' (3차 — 포함/제외 고름)
const QuoteCondChips = ({ sheet, market }) => {
  const { excludeVisual, excludeChem } = tempExclude(sheet);
  return (
    <>
      {market === 'export' && <span className="ml-1.5 text-[10px] font-bold text-white bg-emerald-600 rounded px-1 whitespace-nowrap" title="수출 가설계서 — 관세 제외 · 수출 환율로 $">수출 $</span>}
      {tempSalesChannel(sheet) === SALES_CHANNEL_WHOLESALE && <span className="ml-1"><WholesaleBadge /></span>}
      {excludeVisual && <span className="ml-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1 whitespace-nowrap" title="외관검사 비용을 뺀 판매가">외관검사 제외</span>}
      {excludeChem && <span className="ml-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1 whitespace-nowrap" title="시험성적서(이화학) 비용을 뺀 판매가">성적서 제외</span>}
    </>
  );
};

// 목록에 판매가를 보여 주는 구간 — 견적서 단가 구간 4칸 (기본 단가 · 2,000 · 3,000 · 5,000YD — 편집 창 판매가 칸과 같음, 2026-12-13)
const LIST_TIER_COLS = COST_TABLE_TIERS.map(t => ({ key: t.quoteKey, short: t.short, main: !!t.main }));
const LIST_TIERS = LIST_TIER_COLS.map(t => t.key);

// 이익율 범위 글자 — 목록 판매가 구간(기본·2K·3K·5K) 중 가장 낮은~높은 값 (같으면 하나)
//  (6구간으로 잡으면 예전 가설계서가 '0~25%'처럼 보였음 — 목록 1K/3K/5K 판매가는 0%인데 새로 채운 300·500YD 기본값까지 섞여서)
const marginRangeLabel = (rates) => {
  const vals = LIST_TIERS.map(k => Number(rates?.[k])).filter(Number.isFinite);
  if (!vals.length) return { hi: 0, label: '' };
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return { hi, label: lo === hi ? `${hi}%` : `${lo}~${hi}%` };
};

/**
 * 가설계서(레시피) 관리 페이지
 * - 가설계서 목록을 보고, CRUD(생성/수정/삭제)할 수 있는 전용 화면
 * - 정식 설계서의 DesignSheetPage를 모달 형태로 재사용 (isTempMode=true)
 */
// '정식 전환됨' 표시 — 이 가설계서로 만든 정식 설계서 (개발 고도화 3단계 2026-11-24)
const PromotedChip = ({ tempId, designSheets }) => {
  const list = promotedSheetsOfTemp(tempId, designSheets);
  if (!list.length) return null;
  return (
    <span className="ml-1.5 inline-flex items-center text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1 whitespace-nowrap"
      title={`이 가설계서로 만든 정식 설계서: ${list.map(sheetShortLabel).join(', ')}`}>
      정식 전환됨{list.length > 1 ? ` ${list.length}` : ''} · {sheetShortLabel(list[0])}
    </span>
  );
};

export const TempDesignSheetListPage = ({
  tempDesignSheets,
  tempInput,
  setTempInput,
  editingTempId,
  handleTempChange,
  handleTempSectionChange,
  handleTempYarnChange,
  handleTempCostInputChange,
  handleTempCostNestedChange,
  handleSaveTemp,
  handleEditTemp,
  handleDeleteTemp,
  resetTempForm,
  getTempDesignCost,
  getBlankTempInput, // 새 가설계서의 빈 양식 (저장 안 한 변경 확인 기준)
  // DesignSheetPage 렌더링에 필요한 props
  yarnSelectOptions,
  yarnLibrary = [],       // 원사 라이브러리 — 설계서 섬유 혼용률 · 스판 원사 알아보기 (2026-11-29)
  user,
  viewMode,
  exchangeRates,   // 공통 환율 두 칸 { domestic, export } — 수출 보기 판매가는 수출 환율로 YD당 정액 환산
  knittingFactories,
  knitFactories = [],     // 편직처 기계 현황 (편직 사양 [기계 현황에서 고르기])
  knitConfig,             // 편직처 기계 종류 · 계열
  onAddKnitCylinder,      // 알람 [기계 현황에 이 가마 추가]
  dyeingFactories,
  machineTypes,
  structures,
  addMasterItem,
  setActiveMasterModal,
  // 모달 제어
  isTempModalOpen,
  setIsTempModalOpen,
  // DesignSheetPage 컴포넌트 자체
  DesignSheetPage,
  // [C2] 가설계서 → 정식 설계서 진입점에 필요한 props
  resetSheetForm,
  setIsDesignSheetModalOpen,
  setSheetInput,
  loadTempToSheet,
  // [불러오기] 정식 설계서 → 가설계서 costing
  designSheets,
  loadSheetToTemp,
  // 원가 설정 (원가 표의 편직 난이도·가공 유형 선택 + ⚙ 원가 설정 버튼)
  costSettings,
  onOpenCostSettings,
  // 가견적서 PDF·엑셀 — 견적서와 같은 내보내기 (useQuoteExport)
  onDownloadPDF,
  onDownloadQuoteExcel
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  // 가설계서 편집 창 — 닫기(닫기 버튼·배경) 때 저장 안 한 변경이 있으면 '저장할까요?' (원단 편집과 같음)
  //  새 가설계서(불러오기로 채운 것 포함)는 빈 양식 기준
  const [tempLeavePending, setTempLeavePending] = useState(false);
  const tempGuard = useUnsavedGuard(tempInput, isTempModalOpen, {
    initial: !editingTempId && getBlankTempInput ? getBlankTempInput() : null,
  });
  const closeTempEditor = () => { setTempLeavePending(false); resetTempForm(); setIsTempModalOpen(false); };
  const requestCloseTemp = () => { if (tempGuard.isDirty()) setTempLeavePending(true); else closeTempEditor(); };
  const saveTempAndClose = async () => {
    setTempLeavePending(false);
    const savedId = await handleSaveTemp(user);
    if (savedId) setIsTempModalOpen(false); // 저장에 성공했을 때만 닫음 (실패면 창 그대로)
  };
  const [sortBy, setSortBy] = useState('created'); // created(기본) | name | buyer | price

  // [불러오기] 정식 설계서 선택 팝업
  const [importPickerOpen, setImportPickerOpen] = useState(false);
  const [importSearch, setImportSearch] = useState('');

  // 가견적서 PDF·엑셀 (대표님 요청 2026-11-24) — 가설계서 값(편집 창은 지금 화면 값, 목록은 저장된 값을 편집 창과
  //  같은 모양으로 맞춘 값 — toEditableTempInput)을 지금 원가로 견적서 모양으로 만들어 견적서와 같은 양식으로 내보냄.
  //  견적 이력에는 남기지 않음
  const exportTempQuote = (sheet, type) => {
    const cost = getTempDesignCost?.(sheet);
    const { quote } = buildTempQuote(sheet, cost, exchangeRates);
    const opts = { docLabel: '가견적서', fileName: tempQuoteFileName(sheet, quote), extraErrors: validateTempSheetForQuote(sheet) };
    if (type === 'excel') onDownloadQuoteExcel?.(quote, 'standard', opts);
    else onDownloadPDF?.(quote, 'standard', opts);
  };
  const canExport = typeof onDownloadPDF === 'function' && typeof onDownloadQuoteExcel === 'function';

  // 불러오기 후보: 정식 설계서 검색(원단명·관리번호) → 최신 등록순
  const importCandidates = useMemo(() => {
    const q = importSearch.trim().toLowerCase();
    return (designSheets || [])
      .filter(s => !q || [s.fabricName, s.articleNo, s.eztexOrderNo, s.devOrderNo].some(v => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => String(b.registeredDate || b.createdAt || '').localeCompare(String(a.registeredDate || a.createdAt || '')));
  }, [designSheets, importSearch]);

  // 정식 설계서 하나를 새 가설계서로 불러와 편집기 열기
  const handleImportSheet = (sheet) => {
    if (!loadSheetToTemp) return;
    loadSheetToTemp(sheet);
    setImportPickerOpen(false);
    setImportSearch('');
    setIsTempModalOpen(true);
  };

  // 검색 → 판매가 계산(시트당 1회 — 견적서와 같은 계산, 가설계서마다 자기 시장·제외 조건) → 정렬
  //  목록 칸은 기본 단가 · 2,000 · 3,000 · 5,000YD 판매가 (편집 창 판매가 칸과 같은 4구간)
  //  prepared = 편집 창에 열었을 때와 같은 값 (빈 칸 기본값 — 목록 판매가·[PDF]·[엑셀]이 편집 창과 같은 값으로)
  const rows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = (tempDesignSheets || [])
      .filter(s => !q || String(s.fabricName || '').toLowerCase().includes(q) || String(s.buyerName || '').toLowerCase().includes(q))
      .map(sheet => {
        const prepared = toEditableTempInput(sheet);
        const built = buildTempQuote(prepared, getTempDesignCost?.(prepared), exchangeRates);
        const p3 = tempSellPrice(built, '3k');
        return {
          sheet,
          prepared,
          market: built.market,                                 // num() 표시 통화도 이 값
          sym: built.market === 'export' ? '$' : '₩',
          margin: marginRangeLabel(built.quote.bulkMarginRate),
          prices: Object.fromEntries(LIST_TIERS.map(k => [k, k === '3k' ? p3 : tempSellPrice(built, k)])),
          p3Krw: (Number(p3) || 0) * (built.market === 'export' ? built.rate : 1), // 판매가 정렬 — 수출($)은 원화로 바꿔 비교
        };
      });
    list.sort((a, b) => {
      if (sortBy === 'name') return String(a.sheet.fabricName || '').localeCompare(String(b.sheet.fabricName || ''), 'ko');
      if (sortBy === 'buyer') return String(a.sheet.buyerName || '').localeCompare(String(b.sheet.buyerName || ''), 'ko');
      if (sortBy === 'price') return b.p3Krw - a.p3Krw;
      return (b.sheet.createdAt || '').localeCompare(a.sheet.createdAt || ''); // 생성날짜 최신순 (기본)
    });
    return list;
  }, [tempDesignSheets, searchTerm, sortBy, getTempDesignCost, exchangeRates]);

  // 날짜 포맷
  const formatDate = (isoStr) => {
    if (!isoStr) return '-';
    try {
      return new Date(isoStr).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch { return '-'; }
  };

  // [C2] 가설계서 → 정식 설계서로 보내기
  // 1) 사용자 확인 → 2) 정식 설계서 폼 초기화 → 3) 모달 오픈 → 4) 가설계서 스펙 자동 채움
  //  이미 정식 설계서로 만든 가설계서면 한 번 더 확인 (같은 레시피로 설계서가 둘 생기는 것 방지 — 2026-11-24)
  const handleSendToFullSheet = (tempSheet) => {
    if (!resetSheetForm || !setIsDesignSheetModalOpen || !setSheetInput || !loadTempToSheet) return;
    const promoted = promotedSheetsOfTemp(tempSheet.id, designSheets);
    const msg = promoted.length
      ? `"${tempSheet.fabricName || '가설계서'}"는 이미 정식 설계서로 만들었어요.\n· ${promoted.map(sheetShortLabel).join('\n· ')}\n\n그래도 정식 설계서를 하나 더 만들까요?`
      : `"${tempSheet.fabricName || '가설계서'}"의 스펙을 정식 설계서로 가져와서 작성하시겠습니까?`;
    if (!window.confirm(msg)) return;
    resetSheetForm();
    setIsDesignSheetModalOpen(true);
    // 모달이 열린 직후 입력값 채우기 (확인은 이미 받았으므로 skipConfirm)
    setTimeout(() => loadTempToSheet(tempSheet, setSheetInput, { skipConfirm: true }), 0);
  };

  return (
    <div className="space-y-6">
      {/* 1. 헤더 영역 */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 flex items-center gap-2">
            <div className="bg-gradient-to-br from-amber-500 to-orange-600 p-1.5 rounded-lg text-white shadow-md">
              <FlaskConical className="w-5 h-5" />
            </div>
            가설계서 (레시피) 관리
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            정식 O/D 이전에 원가 시뮬레이션 및 스펙을 미리 설정해두는 레시피 보관함
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => { setImportSearch(''); setImportPickerOpen(true); }}
            className="flex items-center gap-1.5 px-4 py-2 bg-white border border-indigo-300 text-indigo-700 text-xs font-bold rounded-lg shadow-sm hover:bg-indigo-50 transition-colors active:scale-95">
            <Download className="w-3.5 h-3.5" /> 설계서 불러오기
          </button>
          <button onClick={() => { resetTempForm(); setIsTempModalOpen(true); }}
            className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-white text-xs font-bold rounded-lg shadow-md hover:bg-amber-700 transition-colors active:scale-95">
            <Plus className="w-3.5 h-3.5" /> 새 가설계서 작성
          </button>
        </div>
      </div>

      {/* 2. 검색 영역 */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" placeholder="원단명, 바이어명으로 검색..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:ring-2 ring-amber-200 outline-none" />
        </div>
      </div>

      {/* 3. 가설계서 목록 */}
      {rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <FlaskConical className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-400 font-bold">
            {searchTerm ? '검색된 가설계서가 없습니다.' : '아직 가설계서가 없습니다.'}
          </p>
          <p className="text-xs text-slate-400 mt-1">상단의 [새 가설계서 작성] 버튼으로 레시피를 등록해보세요.</p>
        </div>
      ) : (
        <>
          {/* 데스크톱 테이블 (견적서 목록 스타일 — 구분선/폰트/사이즈 통일) */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="bg-amber-50 px-4 py-2.5 border-b border-amber-100 flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-extrabold text-amber-800 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-amber-600" />
                가설계서 목록
                <span className="text-[11px] font-normal text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full">{rows.length}건</span>
              </h3>
              {/* 정렬 버튼 (기본: 생성날짜) */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-amber-700/70 mr-0.5">정렬</span>
                {[['created', '생성날짜'], ['name', '원단명'], ['buyer', '바이어'], ['price', '판매가']].map(([key, lbl]) => (
                  <button key={key} onClick={() => setSortBy(key)}
                    className={`px-2 py-1 text-[11px] font-bold rounded border transition-colors ${sortBy === key ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-slate-600 border-slate-300 hover:bg-amber-50'}`}>{lbl}</button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[940px] border-collapse">
                <thead className="bg-slate-50 text-slate-400 font-bold border-b-2 border-slate-200">
                  <tr className="text-[10px] uppercase tracking-wide divide-x divide-slate-200">
                    <th className="py-2 px-3 w-[120px]">생성 날짜</th>
                    <th className="py-2 px-3">원단명</th>
                    <th className="py-2 px-3 w-[120px]">바이어명</th>
                    <th className="py-2 px-3 w-[110px] text-center">GSM / 폭</th>
                    {LIST_TIER_COLS.map(t => (
                      <th key={t.key} className={`py-2 px-3 text-right ${t.main ? 'w-[95px] text-emerald-600' : 'w-[88px]'}`}>{t.short} 판매가</th>
                    ))}
                    <th className="py-2 px-3 w-[190px] text-center">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(({ sheet, prepared, market, sym, margin, prices }) => {
                    return (
                      <tr key={sheet.id} className="divide-x divide-slate-100 bg-white hover:bg-amber-50/30 transition-colors group">
                        <td className="py-1.5 px-3 whitespace-nowrap">
                          <span className="text-xs font-mono text-slate-600">{formatDate(sheet.createdAt)}</span>
                          <div className="text-[10px] text-slate-400">{formatDate(sheet.updatedAt)} 수정</div>
                        </td>
                        <td className="py-1.5 px-3">
                          <span className="text-[13px] font-extrabold text-slate-800">{sheet.fabricName || '(이름없음)'}</span>
                          {margin.hi > 0 && <span className="ml-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1 whitespace-nowrap">마진 {margin.label}</span>}
                          <QuoteCondChips sheet={sheet} market={market} />
                          <PromotedChip tempId={sheet.id} designSheets={designSheets} />
                        </td>
                        <td className="py-1.5 px-3 text-xs text-slate-600 uppercase">{sheet.buyerName || <span className="text-slate-300">-</span>}</td>
                        <td className="py-1.5 px-3 text-center whitespace-nowrap">
                          <span className="text-xs font-mono font-bold text-indigo-700">{sheet.costInput?.gsm || '-'}g</span>
                          <div className="text-[10px] text-slate-400">{sheet.costInput?.widthCut || '-'}/{sheet.costInput?.widthFull || '-'}"</div>
                        </td>
                        {LIST_TIER_COLS.map(t => (
                          <td key={t.key} className={`py-1.5 px-3 text-right font-mono whitespace-nowrap ${t.main ? 'font-black text-emerald-800 bg-emerald-50/40' : 'text-slate-500'}`}>{sym}{num(prices[t.key], market)}</td>
                        ))}
                        <td className="py-1.5 px-3">
                          <div className="flex justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {canExport && (
                              <>
                                <button onClick={() => exportTempQuote(prepared, 'pdf')}
                                  className="flex items-center gap-1 px-1.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 text-[10px] font-bold rounded"
                                  title="가견적서 PDF (견적서와 같은 양식 — 저장된 값으로)">
                                  <Download className="w-3 h-3" /> PDF
                                </button>
                                <button onClick={() => exportTempQuote(prepared, 'excel')}
                                  className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded"
                                  title="가견적서 엑셀">
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button onClick={() => handleSendToFullSheet(sheet)}
                              className="flex items-center gap-1 px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold rounded shadow-sm"
                              title="이 가설계서의 스펙으로 정식 설계서를 작성합니다">
                              <ArrowRight className="w-3 h-3" /> 정식
                            </button>
                            <button onClick={() => { handleEditTemp(sheet); setIsTempModalOpen(true); }}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="수정">
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => handleDeleteTemp(sheet.id)}
                              className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="삭제">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 모바일 카드 */}
          <div className="block md:hidden space-y-3">
            {rows.map(({ sheet, prepared, market, sym, margin, prices }) => {
              return (
                <div key={sheet.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-amber-300 transition-colors">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5 flex-wrap">{sheet.fabricName || '(이름없음)'}{margin.hi > 0 && <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1">마진 {margin.label}</span>}<QuoteCondChips sheet={sheet} market={market} /><PromotedChip tempId={sheet.id} designSheets={designSheets} /></h4>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-slate-500 flex items-center gap-1">
                          <User className="w-3 h-3" /> {sheet.buyerName || '-'}
                        </span>
                        <span className="text-[10px] text-slate-400">{formatDate(sheet.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {canExport && (
                        <button onClick={() => exportTempQuote(prepared, 'pdf')}
                          className="flex items-center gap-1 px-2 py-1.5 bg-indigo-50 text-indigo-600 text-[10px] font-bold rounded"
                          title="가견적서 PDF">
                          <Download className="w-3 h-3" /> PDF
                        </button>
                      )}
                      <button onClick={() => handleSendToFullSheet(sheet)}
                        className="flex items-center gap-1 px-2 py-1.5 bg-indigo-600 text-white text-[10px] font-bold rounded shadow-sm"
                        title="정식 설계서로 보내기">
                        <ArrowRight className="w-3 h-3" /> 정식
                      </button>
                      <button onClick={() => { handleEditTemp(sheet); setIsTempModalOpen(true); }}
                        className="p-1.5 text-blue-600 bg-blue-50 rounded-lg"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDeleteTemp(sheet.id)}
                        className="p-1.5 text-red-500 bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 mb-2">{sheet.costInput?.gsm || '-'}g / {sheet.costInput?.widthCut || '-'}" / {sheet.costInput?.widthFull || '-'}"</div>
                  <div className="grid grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden text-center">
                    {LIST_TIER_COLS.map(({ key, short: lbl, main }) => [lbl, prices[key], main]).map(([lbl, p, main]) => (
                      <div key={lbl} className={`py-1 ${main ? 'bg-emerald-50' : 'bg-white'}`}>
                        <div className="text-[10px] font-bold text-slate-400">{lbl} 판매가</div>
                        <div className={`text-xs font-mono font-black ${main ? 'text-emerald-800' : 'text-slate-600'}`}>{sym}{num(p, market)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* [불러오기] 정식 설계서 선택 팝업 — 선택 시 새 가설계서로 복제 후 편집기 오픈 */}
      {importPickerOpen && (
        <ModalBackdrop className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 md:p-8"
          onClose={() => setImportPickerOpen(false)}>
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl mt-4 md:mt-10 overflow-hidden" onClick={e => e.stopPropagation()}>
            {/* 헤더 */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-indigo-50 to-white">
              <div>
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <Download className="w-4 h-4 text-indigo-600" /> 설계서 불러오기
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">등록된 정식 설계서를 골라 새 가설계서로 복제 → costing 시뮬레이션</p>
              </div>
              <button onClick={() => setImportPickerOpen(false)} className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
            {/* 검색 */}
            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input autoFocus type="text" placeholder="원단명, 관리번호(개발/EZ-TEX/Article)로 검색..." value={importSearch} onChange={e => setImportSearch(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:ring-2 ring-indigo-200 outline-none" />
              </div>
            </div>
            {/* 목록 */}
            <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100">
              {importCandidates.length === 0 ? (
                <div className="p-10 text-center">
                  <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm text-slate-400 font-bold">{importSearch ? '검색된 설계서가 없습니다.' : '등록된 정식 설계서가 없습니다.'}</p>
                </div>
              ) : importCandidates.map(sheet => {
                const no = sheet.articleNo || sheet.eztexOrderNo || sheet.devOrderNo || '번호미정';
                const sc = STAGE_COLORS[sheet.stage] || STAGE_COLORS.draft;
                return (
                  <button key={sheet.id} onClick={() => handleImportSheet(sheet)}
                    className="w-full text-left px-4 py-2.5 hover:bg-indigo-50/60 transition-colors flex items-center justify-between gap-3 group">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-extrabold text-slate-800 truncate">{sheet.fabricName || '(이름없음)'}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${sc.bg} ${sc.text} ${sc.border} whitespace-nowrap`}>{STAGE_LABEL[sheet.stage] || sheet.stage || '-'}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 font-mono truncate">{no}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-[11px] font-mono font-bold text-indigo-700">{sheet.costInput?.gsm || '-'}g</div>
                        <div className="text-[10px] text-slate-400">{sheet.costInput?.widthCut || '-'}/{sheet.costInput?.widthFull || '-'}"</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 transition-colors" />
                    </div>
                  </button>
                );
              })}
            </div>
            {/* 푸터 */}
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-400 text-center">
              총 {importCandidates.length}건 · 선택하면 원본은 그대로 두고 새 가설계서로 복제됩니다
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* 4. 가설계서 작성/편집 모달 (DesignSheetPage 재사용, isTempMode=true) */}
      {isTempModalOpen && (
        <ModalBackdrop className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 md:p-8 overflow-x-hidden"
          onClose={requestCloseTemp}>
          <div className="w-full max-w-[1800px] relative bg-transparent mx-auto" onClick={e => e.stopPropagation()}>
            <DesignSheetPage
              onRequestClose={requestCloseTemp}
              isTempMode={true}
              sheetInput={tempInput}
              editingSheetId={editingTempId}
              handleSheetChange={handleTempChange}
              handleSectionChange={handleTempSectionChange}
              handleSheetYarnChange={handleTempYarnChange}
              handleCostInputChange={handleTempCostInputChange}
              handleCostNestedChange={handleTempCostNestedChange}
              handleSaveSheet={handleSaveTemp}
              handleDeleteSheet={handleDeleteTemp}
              resetSheetForm={() => { resetTempForm(); setIsTempModalOpen(false); }}
              setStage={() => {}}
              getDesignCost={getTempDesignCost}
              yarnSelectOptions={yarnSelectOptions}
              yarnLibrary={yarnLibrary}
              user={user}
              viewMode={viewMode}
              setActiveTab={() => setIsTempModalOpen(false)}
              exchangeRates={exchangeRates}
              devRequests={[]}
              setSheetInput={setTempInput}
              closeModal={() => setIsTempModalOpen(false)}
              designSheets={[]}
              knittingFactories={knittingFactories}
              knitFactories={knitFactories}
              knitConfig={knitConfig}
              onAddKnitCylinder={onAddKnitCylinder}
              dyeingFactories={dyeingFactories}
              machineTypes={machineTypes}
              structures={structures}
              addMasterItem={addMasterItem}
              setActiveMasterModal={setActiveMasterModal}
              savedFabrics={[]}
              mainDetails={[]}
              tempBuyerName={tempInput.buyerName || ''}
              onTempBuyerChange={(val) => setTempInput(prev => ({ ...prev, buyerName: val }))}
              costSettings={costSettings}
              onOpenCostSettings={onOpenCostSettings}
              onExportTempQuote={canExport ? exportTempQuote : undefined}
            />
          </div>
        </ModalBackdrop>
      )}
      <UnsavedChangesDialog
        open={tempLeavePending}
        message="작성 중인 가설계서에 저장하지 않은 변경사항이 있어요. 저장할까요?"
        onSave={saveTempAndClose}
        onDiscard={closeTempEditor}
        onKeepEditing={() => setTempLeavePending(false)}
      />
    </div>
  );
};
