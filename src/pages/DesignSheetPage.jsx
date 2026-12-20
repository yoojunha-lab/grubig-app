import React from 'react';
import { AlertTriangle, Save, X, Lock, Link as LinkIcon, Plus, Minus, FileText, Trash2, Factory, Layers, Droplets, FileCheck, CheckCircle2, XCircle, FlaskConical, Download, ChevronDown, RotateCcw, Copy, Printer, History, Tag, Microscope } from 'lucide-react';
import { DesignStepper } from '../components/design/DesignStepper';
import { YarnPickField } from '../components/yarn/YarnPickerModal';
import { CostBreakdownTable } from '../components/cost/CostBreakdownTable';
import { MainDetailFormModal } from '../components/main-detail/MainDetailFormModal';
import { num, calculateGYd, todayLocalISO, yarnNameById } from '../utils/helpers';
import { TempQuotePanel, TempMarketToggle } from '../components/design-sheet/TempQuotePanel';
import { tempMarket } from '../utils/tempQuoteModel';
import { computeCostAtQty, sumYarnRatio, isYarnRatioComplete, normalizeYarnSlots } from '../utils/costModel';
import { sheetPatchFromFabric, greigeRunningOf } from '../utils/costFields';
import { FabricLotQtyInputs } from '../components/fabric/FabricLotQtyInputs';
import { linkedSheetLookup, findLinkedFabric } from '../components/fabric/fabricRowModel';
import { ModalBackdrop } from '../components/common/ModalBackdrop';
import { autoGapText, AUTO_CALC_BG } from '../components/common/autoCellStyle';
import { SheetTemplatePickerModal } from '../components/design-sheet/SheetTemplatePickerModal';
import { SheetAnalysisPanel } from '../components/analysis/SheetAnalysisPanel';
import { analysesForSheet, PLAN_DRAFT_LEAVE_TEXT } from '../utils/swatchAnalysisModel';
import { DesignSheetPrintSheet } from '../components/design-sheet/DesignSheetPrintSheet';
import { SheetSampleOrderPanel } from '../components/design-sheet/SheetSampleOrderPanel';
import { SheetTestFdsPanel } from '../components/design-sheet/SheetTestFdsPanel';
import { HistoryFieldLine, HistoryWho } from '../components/design-sheet/HistoryFieldLine';
import { historyReasonLabel } from '../components/design-sheet/constants';
import { promotedSheetsOfTemp, sheetShortLabel, qcDetailsFor, liveSheetsOfDev, devItemNo, devItemLabel } from '../utils/devFlowModel';
import { labdipsOfDev, labdipDevSummary } from '../utils/labdipModel';
import { sheetRevision, SPANDEX_FEEDS, SHEET_DYE_METHODS, PRESETTING_OPTIONS, greigeWidthLabel, feederRepeatInfo, isNewItemSheet } from '../utils/sheetSpec';
import { SheetTabs } from '../components/design-sheet/SheetTabs';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { KnitMachinePickerModal } from '../components/knitFactory/KnitMachinePickerModal';
import { matchSheetKnitting, sheetKnitAlarm, resolveKnitConfig, sheetSpandexMachineState } from '../utils/knitFactoryModel';
import { fabricFiberBlend, spandexSlotsOf, spandexKindOfYarn } from '../utils/fiberContent';
import { specFieldChanges, fieldTimeline, cellFieldKeys } from '../utils/sheetFieldLog';
import { FieldHistoryButton } from '../components/design-sheet/FieldHistoryButton';
import { TagInfoFields } from '../components/tag/TagInfoFields';
import { tagItemFromSheet } from '../utils/tagInfo';

// 편직 조직도 관련 부호
const KNIT_SYMBOLS = ['︹', '︺', '︿', '﹀', '━', '┃', '╋', '○', '●', '◎', '△', '▽'];

// 서식용 칸 — 이름 칸 · 값 칸 · 입력 칸 · 칸 묶음 제목은 공용 파일로 옮김 (분석표도 같은 모양 — 2026-12-20)
import { Th, Td, GroupRow, NoteCell, TInput, TTextarea, TSelect, SectionBar, SectionEn } from '../components/design-sheet/SheetCells';
import { cellSpan, SECTION_TITLE, HEAD_BTN, HEAD_BTN_PLAIN, HEAD_BTN_DANGER } from '../components/design-sheet/sheetCellStyle';

/**
 * 설계서 스펙 칸 (대표님 요청 2026-11-30 — 담당자 확인칸(초록/노랑 체크) 없앰)
 * - 오른쪽 위 작은 🕘 = 칸 이력 (처음 씀 · 누가 · 언제 · 무슨 사유로 바꿨는지) — 값이 있거나 이력이 있는 칸은 늘, 빈 칸은 마우스를 올릴 때만 (2026-12-18)
 * - 저장돼 있던 값을 바꾼 칸은 노란 테두리 (저장할 때 사유를 물어요)
 * - 가설계서(plain)는 일반 칸 (사유 · 이력 없음)
 *  field: { items, pending, keys } (DesignSheetPage.fieldInfo) — 없으면 버튼 없음
 *  bg: 칸 바탕색 (따로 색을 줄 칸 — 바꾼 칸은 노랑이 먼저. 생산 G/YD 는 2026-12-20부터 자동 계산 칸 하늘색(TInput auto))
 *  span · sm: PC · 폰 칸 수 (Th · Td 와 같음)
 */
const SpecCell = ({ span = 1, sm, className = "", bg = 'bg-white', plain, field, children }) => {
  if (plain || !field) {
    return (
      <div className={`sheet-cell ${bg} border-r border-b border-slate-200 relative ${className}`} style={cellSpan(span, sm)}>
        {children}
      </div>
    );
  }
  const needsReason = field.pending.some(p => !p.first);
  return (
    <div
      className={`sheet-cell group/spec relative border-r border-b border-slate-200 ${needsReason ? 'bg-amber-50 ring-2 ring-inset ring-amber-300' : bg} ${className}`}
      style={cellSpan(span, sm)}
    >
      {children}
      {/* 🕘 칸 이력 — 빈 칸은 마우스를 올릴 때만 흐리게 (2026-12-18) */}
      <FieldHistoryButton items={field.items} pending={field.pending} keys={field.keys} hoverEmpty className="absolute top-0.5 right-0.5 z-20" />
    </div>
  );
};



// 편직/염색 섹션 제목 옆 '칸 이력' 안내 배지 (편직·염색 공용 — 2026-11-30 담당자 확인칸 대신)
const SpecHint = () => (
  <span className="ml-1 inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5">
    칸 오른쪽 위 <span className="inline-flex w-3 h-3 items-center justify-center rounded-full bg-white border border-slate-300 text-slate-400"><History className="w-2 h-2" strokeWidth={2.5} /></span> 이력 · 적혀 있던 칸을 바꾸면 저장할 때 사유
  </span>
);

/**
 * 원단 설계서 작성 문서형 페이지 (A4 명세서 레이아웃)
 */
export const DesignSheetPage = ({
  sheetInput,
  editingSheetId,
  handleSheetChange,
  handleSectionChange,
  handleSheetYarnChange,
  handleCostInputChange,
  handleSaveSheet,
  handleDeleteSheet,
  resetSheetForm,
  setStage,
  restoreFromDrop,   // (sheetId) => Drop된 설계서 복원 (맨 위 'Drop됨' 안내의 [복원])
  isSheetDirty,      // () => 저장 안 한 변경이 있는지 — 단계 바를 누를 때 저장부터 (App 의 sheetGuard)
  onSavedKeepOpen,   // (저장한 설계서) => 창을 연 채로 저장했을 때 폼·저장 확인 기준을 저장본으로 (App)
  getDesignCost,
  yarnSelectOptions,
  yarnLibrary = [],   // 원사 라이브러리 — 섬유 혼용률(자동) · 스판 원사 알아보기 (2026-11-29)
  user,
  viewMode,
  setActiveTab,
  exchangeRates,   // 공통 환율 두 칸 { domestic, export } — 보기(내수/수출)에 맞는 칸을 씀
  devRequests,
  linkAndConfirm,
  closeModal,
  onRequestClose, // 닫기 버튼 — 부모가 '저장 안 한 변경' 확인 후 닫음 (없으면 예전처럼 바로 닫기)
  setSheetInput,
  mainDetails,
  // 메인 디테일 시트 작성 팝업 (useMainDetail 핸들러 주입)
  detailInput, setDetailInput, editingDetailId,
  handleDetailChange, handleTestChange, addTest, removeTest,
  handleSaveDetail, resetDetailForm, getBlankDetailInput,
  // 마스터 데이터 프롭스 (편직처 · 기종 목록은 2026-11-24부터 안 씀 — 편직 사양은 기계 현황에서만 고름)
  knitFactories = [],           // 편직처 기계 현황 (편직 사양 [기계 현황에서 고르기] — 2026-11-23)
  knitConfig,                   // 편직처 기계 종류 · 계열 (같은 창에서)
  onAddKnitCylinder,            // (편직처 id, { type, inch, gauge, needles, feeder }) => 기계 현황에 가마 추가 — 알람의 [기계 현황에 이 가마 추가]
  dyeingFactories,
  structures: structuresList,
  setActiveMasterModal,
  savedFabrics,
  saveSheetAndRegisterFabric,
  // === 가설계서(Temp) 관련 props (모두 optional) ===
  isTempMode = false,           // true이면 가설계서 작성 모드
  tempBuyerName = '',           // 가설계서 모드 전용 바이어명
  onTempBuyerChange,            // 바이어명 변경 콜백
  onLoadTempSheet,              // 가설계서 → 정식 설계서 불러오기 콜백
  tempDesignSheets = [],        // 저장된 가설계서 목록 (불러오기 모달용)
  // === 기존 설계서 불러오기 (정식 · 새 설계서 전용 — 대표님 요청 2026-11-11) ===
  designSheets = [],            // 설계서 목록 (불러올 설계서 고르는 창 — Drop 제외)
  onLoadDesignSheet,            // (설계서) => 불러왔으면 true — useDesignSheet.loadSheetAsTemplate
  // === 생산 현황 샘플 오더 (개발 고도화 3단계 2026-11-24 — 설계서 안 '샘플 오더 진행' 칸) ===
  sampleOrder = null,           // 이 설계서의 생산 현황 샘플 오더 (없으면 null)
  labdips = [],                 // L/D — 이 설계서 · 의뢰로 의뢰한 L/D 요약 (2026-11-24)
  onOpenProductionOrder,        // (order#) => 설계서 창을 닫고 생산 현황으로
  // === 원가 설정 (편직 정액·LOSS 구간·가공 유형 등 — 원가 표 / 소요 중량 계산용) ===
  costSettings = null,
  onOpenCostSettings,
  // === 가견적서 (가설계서 전용 — 2026-11-24) ===
  onExportTempQuote,            // (가설계서, 'pdf' | 'excel') => 지금 화면 값으로 가견적서 PDF·엑셀
  // === TAG · 부가 정보 (SWATCH TAG · 헹거 스티커 — 2026-12-13) ===
  tagOptions = null,            // TAG 목록 설정 { categories, weightClasses, careItems, functions }
  onOpenTagSettings,            // [⚙ 목록 고치기]
  onDownloadSwatch,             // (아이템) => SWATCH TAG 엑셀 (지금 화면 값)
  onDownloadHanger,             // (아이템) => 헹거 스티커 엑셀 (지금 화면 값)
  // === 성적서 · FDS 칸 (아이템화된 설계서 — 2026-12-13, docs/test-report.md §9) ===
  testBag = null,               // { records, fdsDocs, orders, buyers, saveRecord, saveFds, showToast, fdsSettings, onSaveFdsSettings } (App)
  // === 분석표 — 설계서 옆 칸 (2026-12-20, docs/dev-flow.md '분석표') ===
  analysisBag = null            // { analyses, saveAnalysis, saveAnalysisPlans, deleteAnalysis, yarnLibrary, devRequests … } (App)
}) => {
  const isSelfDesignSheet = !sheetInput.devRequestId;
  const isDevOrderLocked = true; // 현재 시스템에서 자체설계서는 빈칸 유지(Lock), 의뢰 연결건은 자동 부여 후 Lock
  // EZ-TEX 번호 칸은 샘플 진행 · 아이템화부터 잠금 (단계 순서가 아니라 단계 이름으로 — EZ-TEX 단계를 설계서 작성에 합침 2026-11-28)
  const isEztexLocked = ['sampling', 'articled'].includes(sheetInput.stage);
  const isFullyLocked = false; // 아이템화여도 잠그지 않음 -> 대표님 요청: 아이템화 완료 후에도 '설계 변경 사유'를 통해 수정 가능
  // 원단 연결된 설계서 — Article 도 여기서 고침 (2026-12-18 원가 계산기를 설계서로 합치면서 잠금 풀음 — 저장하면 원단 · 샘플 오더 article# 도 같이,
  //  같은 Article 원단이 있으면 저장 때 막음)
  const isLinkedToFabric = !!sheetInput.linkedFabricId;
  // 연결된 원단 (설계서 열기 · 저장 · getDesignCost 와 같은 찾기 — fabricRowModel.findLinkedFabric) — 단가 탭 생지 러닝 체크 · 마지막 기록
  const linkedFabricRow = findLinkedFabric({ id: editingSheetId, linkedFabricId: sheetInput.linkedFabricId }, savedFabrics);
  // Drop된 설계서 (보관함·생산 현황 [설계서 열기]로 연 것) — 보기·고치기만, 단계·원단 등록은 복원 뒤 (2026-10-10)
  const isDropped = !isTempMode && sheetInput.status === 'dropped';
  // 원단 관리 [+ 새 원단 ▾] '아이템으로 바로 등록'으로 연 새 설계서 — [저장]이 원단 등록까지 (utils/sheetSpec.isNewItemSheet)
  const isNewItem = !isTempMode && isNewItemSheet(sheetInput, editingSheetId);
  // 원단 관리 ✎ · [설계서 만들기]로 원단 값을 채워 연 새 설계서 — 저장하면 그 원단에 연결
  const isNewFromFabric = !isTempMode && !editingSheetId && isLinkedToFabric;

  // 설계서 창 탭 — 설계서 · 단가 · 정보 (대표님 요청 2026-12-18 — 정보가 많아져서). 가설계서는 설계서 · 단가만
  //  모든 탭을 그려 두고 고른 탭만 보임 (탭을 오가도 칸 값 · 접힘 그대로)
  const [sheetTab, setSheetTab] = React.useState('spec');
  // 탭을 바꾸면 새 탭 맨 위부터 — 스크롤이 내려가 있었을 때만 (머리판은 늘 위에 붙어 있음 · 2026-12-18)
  const pageRef = React.useRef(null);
  const pickTab = (key) => {
    setSheetTab(key);
    const el = pageRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  };
  const tabCls = (key) => (sheetTab === key ? '' : 'hidden');
  // [글자 크기] 보통 · 크게 · 아주 크게 (2026-12-18 대표님 '가독성만 올려줘' — docs/terminology.md §5-D, 생산 현황 · 원단 관리와 같은 버튼)
  //  설계서 · 단가 탭만 커짐 — 정보 탭은 성적서 · FDS 창이 탭 안에 떠서 (팝업은 확대하는 칸 밖 — §4). PC만
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.designSheet.zoom', 'normal');
  const zoomStyle = { '--sheet-zoom': zoom };

  // 단계 바 — 저장 안 한 변경이 있으면 먼저 저장하고 그 저장본으로 단계 이동
  //  (예전엔 저장된 값으로 검사해서, 방금 적은 Article 이 있어도 'Article 번호를 먼저 입력' 이 떴음)
  //  저장 안 한 변경이 있으면 물어보고 먼저 저장 — 반환: 저장한 설계서 / 저장할 게 없으면 null / 취소 · 실패면 false
  //  (단계 바 · 인쇄가 같이 씀 — 리팩토링 2026-11-24)
  const saveIfDirty = async (question) => {
    if (!isSheetDirty?.()) return null;
    if (!window.confirm(question)) return false;
    const onLink = (devReqId, sheetId) => { if (linkAndConfirm) linkAndConfirm(devReqId, sheetId); };
    const saved = await handleSaveSheet(user, onLink, { keepForm: true });
    if (!saved) return false;
    onSavedKeepOpen?.(saved);
    return saved;
  };
  const changeStage = async (target) => {
    if (!editingSheetId || typeof setStage !== 'function') return;
    if (target === (sheetInput.stage || 'draft')) return;
    const saved = await saveIfDirty('저장하지 않은 변경이 있어요.\n먼저 저장하고 단계를 바꿀까요?');
    if (saved === false) return;
    await setStage(editingSheetId, target, saved ? { base: saved } : undefined);
  };

  // 가설계서 불러오기 모달 상태
  const [isTempLoadModalOpen, setIsTempLoadModalOpen] = React.useState(false);
  // 기존 설계서 불러오기 창 — 새 설계서(저장 전)에서만 (저장된 설계서를 다른 설계서 값으로 덮어쓰면 변경 이력이 꼬임)
  const [isSheetLoadModalOpen, setIsSheetLoadModalOpen] = React.useState(false);
  // 설계서 인쇄 (편직처용 / 염색소용 — 개발 고도화 3단계 2026-11-24). 저장된 설계서만, 저장 안 한 변경이 있으면 먼저 저장
  const [printMenuOpen, setPrintMenuOpen] = React.useState(false);
  // [TAG ▾] — SWATCH TAG · 헹거 스티커 엑셀 (지금 화면 값으로 이 원단 하나 — 2026-12-13)
  const [tagMenuOpen, setTagMenuOpen] = React.useState(false);
  const tagItem = () => tagItemFromSheet(sheetInput);
  const canTag = !isTempMode && typeof onDownloadSwatch === 'function';
  const [printJob, setPrintJob] = React.useState(null); // { sheet, mode }
  const yarnNameOf = (yarnId) => {
    const id = String(yarnId || '').split('::')[0];
    return (yarnSelectOptions || []).find(o => String(o.id) === id)?.name || '';
  };
  //  종이는 '저장된' 설계서로 (디버깅 2026-11-24 — 예전엔 열어 둔 폼 값을 찍어서, 다른 곳에서 바뀐 뒤면 옛 내용 · 옛 판이 나왔음)
  //  인쇄 뒤 정리는 afterprint 에서 (인쇄 창이 바로 돌아오는 브라우저에서 빈 종이가 되지 않게) + 인쇄 시트도 내림
  const printSheet = async (mode) => {
    setPrintMenuOpen(false);
    if (!editingSheetId) return;
    const saved = await saveIfDirty('저장하지 않은 변경이 있어요.\n공장에 보내는 종이는 저장된 내용과 같아야 해서, 먼저 저장하고 인쇄할게요. 계속할까요?');
    if (saved === false) return;
    const doc = saved || (designSheets || []).find(s => s.id === editingSheetId) || sheetInput;
    setPrintJob({ sheet: doc, mode });
    const oldTitle = document.title;
    const label = mode === 'knit' ? '편직설계서' : '염가공설계서';
    const no = String(doc.articleNo || doc.eztexOrderNo || doc.devOrderNo || '').trim();
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.title = oldTitle;
      document.body.classList.remove('printing-sheet');
      window.removeEventListener('afterprint', cleanup);
      setPrintJob(null);
    };
    document.body.classList.add('printing-sheet');
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      document.title = `${label}_${no || doc.fabricName || ''}_${sheetRevision(doc)}판`;
      try {
        window.print();
      } finally {
        // afterprint 가 없는 브라우저 대비 — 1분 뒤에도 남아 있으면 정리
        setTimeout(cleanup, 60000);
      }
    }, 300);
  };
  //  원단 관리 ✎ · [설계서 만들기]로 연 창(이미 있는 원단 — isNewFromFabric)에는 [설계서 불러오기] · [가설계서 불러오기] 없음
  //   (누르면 그 원단의 원사 · 폭 · GSM · 원가가 다른 설계서 값으로 바뀌고, 저장하면 원단에도 들어갔음 — 디버깅 2026-12-18)
  const canLoadIntoSheet = !isTempMode && !editingSheetId && !isNewFromFabric;
  const canLoadDesignSheet = canLoadIntoSheet && typeof onLoadDesignSheet === 'function'
    && (designSheets || []).some(s => s && s.status !== 'dropped');
  // 분석표 옆 칸 (2026-12-20) — 정식 설계서만. 이 설계서의 개발 의뢰 분석표 수 · 새 설계서를 분석표 있는 의뢰에서 시작하면 처음부터 열림
  //  (개발 의뢰가 바뀔 때만 다시 찾음 — 설계서 칸을 칠 때마다 안 셈. sheetDevId 는 L/D 요약 · 아이템 목록도 같이 씀)
  const sheetDevId = sheetInput.devRequestId || null;
  const analysisList = analysisBag?.analyses;
  const sheetAnalyses = React.useMemo(() => (analysisList && !isTempMode ? analysesForSheet(analysisList, { devRequestId: sheetDevId }) : []),
    [analysisList, isTempMode, sheetDevId]);
  const [analysisPanelOpen, setAnalysisPanelOpen] = React.useState(() => !!analysisBag && !isTempMode && !editingSheetId && sheetAnalyses.length > 0);
  const showAnalysisPanel = !!analysisBag && !isTempMode && analysisPanelOpen;
  // 분석표 칸에서 고친 설계안이 저장 안 됐으면 — 칸 닫기 · 설계서 [닫기] · [설계서 저장] · [원단 리스트에 등록] 전에 한 번 물음 (2026-12-20 디버깅)
  //  (설계서 저장은 설계안을 같이 저장하지 않음 — 설계안은 분석표 칸 [설계안 저장])
  const [analysisDraftDirty, setAnalysisDraftDirty] = React.useState(false);
  const analysisLeaveOk = () => !(showAnalysisPanel && analysisDraftDirty) || window.confirm(PLAN_DRAFT_LEAVE_TEXT);
  // [요청3] 소요 중량(kg) 간이 계산기 — 입력 YD수 (저장 안 함, 화면 계산용)
  const [calcYd, setCalcYd] = React.useState('');
  // [편직 사양] 조직/기종 선택 모달 — 칩 나열 대신 버튼 클릭 → 창에서 선택
  //  { field: 'structure'|'machineType', title, options[], allowCustom, master{key,title,description,icon} }
  const [optionPicker, setOptionPicker] = React.useState(null);
  // [편직 사양] 편직처 기계 현황에서 고르기 창 (2026-11-23) — 고른 기계로 편직처·게이지·인치·침수·피더 채움
  const [knitPickerOpen, setKnitPickerOpen] = React.useState(false);
  // 편직 사양 = 기계 현황에서만 (대표님 2026-11-24) — 칸을 누르면 고르기 창. 기계 현황에 없는 기계면 알람
  const knitCfg = knitConfig || resolveKnitConfig(null);
  // '기존 원단에서 연결' 목록 — 아직 설계서가 없는 원단만 (원단 관리 목록 칩과 같은 규칙 — fabricRowModel.linkedSheetLookup)
  //  디버깅 2026-12-13: 예전엔 원단 쪽 linkedSheetId 만 봐서, 설계서 쪽만 이어진 원단도 목록에 나와 한 원단에 설계서 둘이 붙을 수 있었음
  const linkableFabrics = React.useMemo(() => {
    const sheetOf = linkedSheetLookup(designSheets);
    return (savedFabrics || []).filter(f => {
      const s = sheetOf(f);
      return !s || (editingSheetId && String(s.id) === String(editingSheetId));
    });
  }, [savedFabrics, designSheets, editingSheetId]);
  const knitMatch = matchSheetKnitting(sheetInput.knitting, knitFactories, knitCfg);
  const knitAlarmText = sheetKnitAlarm(sheetInput.knitting, knitFactories, knitCfg);
  const knitNotice = knitAlarmText
    ? { tone: 'alarm', text: `기계 현황에 없는 기계예요 — ${knitAlarmText}`, addable: knitMatch.status === 'no-machine' && !!knitMatch.typeHint }
    : knitMatch.status === 'ok' && !knitMatch.exact
      ? { tone: 'hint', text: `기종 '${sheetInput.knitting?.machineType || '(빈 칸)'}'이(가) 기계 현황 종류(${knitMatch.block.type})와 달라요 — 다시 골라 주세요` }
      : knitMatch.status === 'ambiguous'
        ? { tone: 'hint', text: `${knitMatch.factory.name}에 맞는 기계가 여러 개예요 (${knitMatch.candidates.map(b => b.type).join(' · ')}) — 기계 현황에서 골라 주세요` }
        : knitMatch.status === 'incomplete'
          ? { tone: 'hint', text: knitMatch.factory ? '편직 사양이 덜 채워졌어요 — 기계 현황에서 골라 주세요' : '편직처가 비어 있어요 — 기계 현황에서 골라 주세요' }
          : null;
  // 알람의 [기계 현황에 이 가마 추가] — 그 편직처 · 종류 · 인치에 이 게이지 가마를 더함 (기종도 기계 현황 종류 이름으로)
  const addKnitCylinderFromSheet = async () => {
    const k = sheetInput.knitting || {};
    if (knitMatch.status !== 'no-machine' || !knitMatch.typeHint) return;
    const ok = await onAddKnitCylinder?.(knitMatch.factory.id, {
      type: knitMatch.typeHint, inch: Number(k.machineInch), gauge: Number(k.gauge),
      needles: Number(k.needleCount) || null, feeder: String(k.feederCount || '').trim(),
    });
    if (ok && k.machineType !== knitMatch.typeHint) handleSectionChange('knitting', 'machineType', knitMatch.typeHint);
  };
  // [설계서 보강 2026-11-29] 스판 — 원사 배합 중 스판 원사 · 고른 기계의 스판장치
  //  베어 스판(스판장치로 넣음)만 스판장치를 확인 — 커버링사(NYLON 40/70 COVERING 등)는 일반 급사라 상관없음
  const kn = sheetInput.knitting || {};
  const spandexSlots = React.useMemo(() => spandexSlotsOf(sheetInput.yarns, yarnLibrary), [sheetInput.yarns, yarnLibrary]);
  const spandexSlotNo = String(kn.spandexSlot || '');
  const yarnOfSlotNo = (slot) => {
    const id = String(sheetInput.yarns?.[Number(slot) - 1]?.yarnId || '').split('::')[0];
    return id ? (yarnLibrary || []).find(y => String(y.id) === id) || null : null;
  };
  //  스판 칸으로 고른 원사가 어떤 스판인지 (비율을 아직 안 적었어도 — 원사 이름 · 분류 · 섬유 조성으로)
  const pickedSpandexKind = spandexSlotNo ? spandexKindOfYarn(yarnOfSlotNo(spandexSlotNo)) : null;
  const spandexFeedMeta = SPANDEX_FEEDS.find(o => o.key === kn.spandexFeed) || null;
  const isBareSpandex = !!spandexSlotNo && (spandexFeedMeta ? spandexFeedMeta.bare === true : pickedSpandexKind === 'bare');
  const spandexMachine = isBareSpandex ? sheetSpandexMachineState(kn, knitFactories, knitCfg) : null;
  const plainYarnNameOf = (yarnId) => yarnNameOf(yarnId).replace(/\s*\[[^\]]*\]\s*$/, '');
  const slotYarnLabel = (slot) => {
    const name = plainYarnNameOf(sheetInput.yarns?.[Number(slot) - 1]?.yarnId);
    return `Yarn #${slot}${name ? ` ${name}` : ''}`;
  };
  const spandexNotice = (() => {
    if (spandexSlotNo) {
      const slotYarnId = sheetInput.yarns?.[Number(spandexSlotNo) - 1]?.yarnId;
      if (!slotYarnId) return { tone: 'hint', text: `스판 원사로 고른 Yarn #${spandexSlotNo} 칸이 비어 있어요 — 스판 원사를 다시 골라 주세요` };
      if (!pickedSpandexKind && yarnOfSlotNo(spandexSlotNo)) return { tone: 'hint', text: `${slotYarnLabel(spandexSlotNo)}은(는) 스판 원사로 안 보여요 (이름 · 섬유 조성에 PU · SPAN이 없어요) — 맞으면 그대로 두세요` };
      if (spandexMachine?.state === 'no') return { tone: 'alarm', text: `${spandexMachine.factory} ${spandexMachine.type} 기계는 스판장치가 없어요 — 베어 스판을 넣을 수 없어요. 다른 기계를 고르거나 투입을 '커버링사'로 바꿔 주세요` };
      if (spandexMachine && !spandexMachine.state) return { tone: 'hint', text: `${spandexMachine.factory} ${spandexMachine.type} 기계에 스판장치가 있는지 몰라요 — 개발 ▾ 편직처 기계 현황에서 확인해 주세요` };
      return null;
    }
    const first = spandexSlots[0];
    return first ? { tone: 'hint', text: `스판 원사(${slotYarnLabel(first.slot)})가 있어요 — 스판 칸을 채워 주세요`, pick: first } : null;
  })();
  // 스판 칸 채우기 — 원사 종류(베어 · 커버링)에 맞춰 투입도 (투입을 이미 골랐으면 그대로)
  //  '스판 없음'으로 비우면 투입 · 드래프트도 비움 (리팩토링 · 디버깅 2026-11-30 — 예전엔 옛 값이 남아 이력 · 확인칸이 헷갈렸음)
  const pickSpandexSlot = (slot, kind = spandexKindOfYarn(yarnOfSlotNo(slot))) => {
    if (!slot) {
      ['spandexSlot', 'spandexFeed', 'spandexFeedNote', 'spandexDraft'].forEach(f => handleSectionChange('knitting', f, ''));
      return;
    }
    handleSectionChange('knitting', 'spandexSlot', String(slot));
    if (!kn.spandexFeed && kind === 'covering') handleSectionChange('knitting', 'spandexFeed', 'covering');
  };
  // 원사를 고를 때 — 스판 칸이 비어 있고 고른 원사가 스판이면 스판 원사로 같이 채움
  const pickYarn = (idx, val) => {
    handleSheetYarnChange(idx, 'yarnId', val);
    if (spandexSlotNo || isFullyLocked) return;
    const realId = String(val || '').split('::')[0];
    const kind = spandexKindOfYarn((yarnLibrary || []).find(y => String(y.id) === realId));
    if (kind) pickSpandexSlot(idx + 1, kind);
  };
  // 섬유 혼용률 (원사 섬유 조성 × 원사 비율 — utils/fiberContent)
  const fiberBlend = React.useMemo(() => fabricFiberBlend(sheetInput.yarns, yarnLibrary), [sheetInput.yarns, yarnLibrary]);
  // 조직도 리피트 (피더 줄 수 · 기계 피더 수로 나눠떨어지는지)
  const repeatInfo = feederRepeatInfo(kn);

  // 편직처 · 기종 · 게이지 · 인치 · 침수 · 피더 칸 — 글자만 보이고 누르면 고르기 창
  //  estimated: 게이지 · 인치로 계산한 값 (침수) — 자동 계산 칸 하늘색 (common/autoCellStyle, 2026-12-20)
  const knitPickCell = (value, empty, { mono = false, estimated = false } = {}) => (
    <button type="button" disabled={isFullyLocked} onClick={() => setKnitPickerOpen(true)}
      title={value && estimated ? '고른 기계에 침수가 안 적혀 있어 게이지 × 인치로 계산한 값이에요 — 기계 현황에 그 기계 침수를 적고 다시 고르면 그 값으로' : '기계 현황에서 골라요 (직접 칠 수 없어요)'}
      className={`w-full h-full min-h-[32px] flex items-center justify-between gap-1 px-2 py-1 pr-6 text-xs disabled:cursor-not-allowed hover:bg-violet-50/60 transition-colors text-left ${value && estimated ? 'bg-sky-50/70' : ''}`}>
      <span className={`truncate ${value ? `font-bold ${estimated ? 'text-sky-800' : 'text-slate-800'} ${mono ? 'font-mono' : ''}` : 'text-slate-400'}`}>
        {/* 계산 값은 하늘색 칸 + '≈' 로 (예전 '계산 값' 글자는 좁은 칸에서 잘려서 뺌 — 뜻은 칸에 마우스) */}
        {value ? `${estimated ? '≈' : ''}${value}` : empty}
      </span>
      {!isFullyLocked && <Factory className="w-3 h-3 text-violet-300 shrink-0" />}
    </button>
  );
  // 메인 디테일 시트 팝업 상태 (작성 / 연동현황 보기) — 설계서 길이 축소용
  const [mdFormOpen, setMdFormOpen] = React.useState(false);
  const [mdViewOpen, setMdViewOpen] = React.useState(false);
  // 이 설계서 Article과 연동된 메인 디테일 시트 목록
  // 이 설계서 · 의뢰로 의뢰한 L/D 요약 — 글자를 칠 때마다 다시 훑지 않게 L/D · 연결이 바뀔 때만 (리팩토링 2026-11-24)
  //  (sheetDevId 는 위 분석표 칸에서 정함)
  // 이 의뢰의 아이템(설계서) — 한 의뢰로 아이템 여럿 (2026-12-18 '1 개발넘버로 2아이템'). 위 '연결 의뢰' 띠에 '아이템 2/2'
  const devItems = React.useMemo(() => {
    const dev = sheetDevId ? (devRequests || []).find(d => d.id === sheetDevId) : null;
    return dev ? liveSheetsOfDev(dev, designSheets) : [];
  }, [devRequests, designSheets, sheetDevId]);
  const labdipSummary = React.useMemo(() => {
    if (!editingSheetId) return null;
    //  다른 아이템 설계서로 이은 L/D 는 뺌 (개발/설계 현황 줄과 같은 규칙)
    const others = devItems.filter(s => s.id !== editingSheetId).map(s => s.id);
    const list = labdipsOfDev(labdips, { devRequestId: sheetDevId, sheetId: editingSheetId, otherSheetIds: others });
    return list.length ? labdipDevSummary(list) : null;
  }, [labdips, sheetDevId, editingSheetId, devItems]);
  //  샘플 QC는 Article 없이 Order No(EZ-TEX 번호)만 적는 경우가 많아서 그것도 같이 (2026-11-24)
  //  '생산 현황에서 고르기'로 샘플 오더를 이은 QC 는 그 오더 것만 (devFlowModel.qcDetailsFor — 생산 현황 상세창과 같은 규칙, 2026-11-24)
  const linkedMainDetails = React.useMemo(() => qcDetailsFor(mainDetails, {
    orderId: sampleOrder?.id || null,
    orderNo: sheetInput.eztexOrderNo || '',
    articleNo: sheetInput.articleNo || '',
  }), [mainDetails, sampleOrder?.id, sheetInput.eztexOrderNo, sheetInput.articleNo]);
  // '작성' 클릭: 현재 Article을 기본값으로 세팅해 작성 팝업 오픈
  const openMainDetailForm = () => {
    resetDetailForm?.();
    setDetailInput?.(prev => ({ ...prev, articleNo: sheetInput.articleNo || '', type: 'main' }));
    setMdFormOpen(true);
  };

  const linkedDevReq = sheetInput.devRequestId ? (devRequests || []).find(d => d.id === sheetInput.devRequestId) : null;
  const feeders = sheetInput.knitting?.feeders || [{ symbol: '', loopLength: '', yarnSlot: '' }];
  const [selectedFeederIdx, setSelectedFeederIdx] = React.useState(0);

  const handleFeederChange = (idx, field, value) => {
    const newFeeders = [...feeders];
    newFeeders[idx] = { ...newFeeders[idx], [field]: value };
    handleSectionChange('knitting', 'feeders', newFeeders);
  };
  // 원사 칸 — 4칸부터, [+ 원사 추가]로 늘림 (디버깅 2026-12-18 — 예전 원가 계산기 [원사추가]처럼. 원단 관리 ✎ 로 연 원사 5개 이상 원단이
  //  4칸에서 잘려 혼용률이 100%가 안 되던 것). 5번째부터는 빈 마지막 칸만 지움 (뒤 칸 번호 · 피더 'Yarn #' 이 밀리지 않게)
  const yarnRows = normalizeYarnSlots(sheetInput.yarns);
  const lastYarn = yarnRows[yarnRows.length - 1];
  const canRemoveYarnSlot = yarnRows.length > 4 && !lastYarn?.yarnId && !Number(lastYarn?.ratio);
  const addYarnSlot = () => setSheetInput?.(prev => ({ ...prev, yarns: [...normalizeYarnSlots(prev.yarns), { yarnId: '', ratio: 0 }] }));
  const removeYarnSlot = () => setSheetInput?.(prev => {
    const ys = normalizeYarnSlots(prev.yarns);
    return ys.length > 4 ? { ...prev, yarns: ys.slice(0, -1) } : prev;
  });
  const addFeeder = () => { handleSectionChange('knitting', 'feeders', [...feeders, { symbol: '', loopLength: '', yarnSlot: '' }]); setSelectedFeederIdx(feeders.length); };
  const removeFeeder = (idx) => {
    if (feeders.length <= 1) return;
    handleSectionChange('knitting', 'feeders', feeders.filter((_, i) => i !== idx));
  };
  const insertSymbol = (symbol) => {
    const safeIdx = selectedFeederIdx < feeders.length ? selectedFeederIdx : feeders.length - 1;
    handleFeederChange(safeIdx, 'symbol', (feeders[safeIdx]?.symbol || '') + symbol);
  };
  const toggleBool = (section, field) => handleSectionChange(section, field, !sheetInput[section]?.[field]);

  // [칸 사유 · 칸 이력 — 대표님 요청 2026-11-30] 담당자 확인칸(체크) 대신
  //  · 칸 이력: 저장돼 있는 설계서의 변경 이력 · 처음 씀 (utils/sheetFieldLog.fieldTimeline)
  //  · 저장 전 바뀐 값: 저장돼 있는 설계서 ↔ 지금 화면 (적혀 있던 칸을 바꿨으면 노란 테두리 — 저장할 때 사유 창)
  //  가설계서 · 저장 전 새 설계서는 이력 없음
  const storedSheet = React.useMemo(
    () => (!isTempMode && editingSheetId ? (designSheets || []).find(s => s.id === editingSheetId) || null : null),
    [isTempMode, editingSheetId, designSheets]
  );
  const yarnNameForLog = React.useCallback((yarnId) => yarnNameById(yarnLibrary, yarnId, (id) => `(지운 원사 ${id})`), [yarnLibrary]);
  const pendingByKey = React.useMemo(() => {
    if (!storedSheet) return {};
    return Object.fromEntries(specFieldChanges(storedSheet, sheetInput, { yarnName: yarnNameForLog }).map(c => [c.key, c]));
  }, [storedSheet, sheetInput, yarnNameForLog]);
  //  칸 이력은 저장돼 있는 설계서가 바뀔 때만 다시 만듦 (글자를 칠 때마다 칸 70여 개 × 이력을 다시 훑지 않게)
  const timelineOf = React.useMemo(() => {
    if (!storedSheet) return null;
    const cache = new Map();
    return (cellKey) => {
      if (!cache.has(cellKey)) cache.set(cellKey, fieldTimeline(storedSheet, cellFieldKeys(cellKey), { yarnName: yarnNameForLog }));
      return cache.get(cellKey);
    };
  }, [storedSheet, yarnNameForLog]);
  //  cellKey: 칸 이름 (칸 하나에 값 둘인 곳은 sheetFieldLog.CELL_FIELDS) → SpecCell 의 field
  const fieldInfo = (cellKey) => {
    if (!timelineOf) return null;
    const keys = cellFieldKeys(cellKey);
    return {
      keys,
      items: timelineOf(cellKey),
      pending: keys.map(k => pendingByKey[k]).filter(Boolean),
    };
  };
  const specProps = (key, span = 1, className = '') => ({
    span,
    className,
    field: fieldInfo(key),
    plain: isTempMode   // 가설계서는 일반 칸 (사유 · 이력 없음)
  });
  // 칸 밖의 입력(침 배열)용 — 바꾼 값이면 노란 테두리
  const reasonPending = (key) => !!pendingByKey[key] && !pendingByKey[key].first;

  const costData = getDesignCost?.(sheetInput) || null;
  // 탭 옆 숫자 — 설계서 탭: 사유를 물을 바꾼 칸 / 단가 탭: 원가 확인 필요 (다른 탭에 있어도 보이게)
  const specReasonCount = Object.values(pendingByKey).filter(c => !c.first).length;
  const costWarningCount = (costData?.costWarnings || []).length;
  // 이론 G/YD = GSM × 외폭 × 변환계수
  const theoreticalGYd = calculateGYd(Number(sheetInput.costInput?.gsm || 0), Number(sheetInput.costInput?.widthFull || 0));

  // [요청3] 소요 중량 계산 — 원가 모델과 같은 kg 흐름 (입력한 YD 그대로 계산)
  //   가공지 kg(생산 G/YD, 없으면 이론값) → 생지 kg(가공 LOSS) → 원사 kg(편직 LOSS: 생지 kg 구간)
  const calcGYd = Number(sheetInput.costInput?.costGYd) || theoreticalGYd || 0;
  const calcFlow = (Number(calcYd) > 0 && calcGYd > 0)
    ? computeCostAtQty({ ...(sheetInput.costInput || {}), yarns: sheetInput.yarns || [] }, Number(calcYd), { settings: costSettings }).kg
    : null;
  const calcKg = calcFlow ? calcFlow.yarn : null;
  const calcLossLabel = calcFlow
    ? `가공 ${calcFlow.processLossPct + calcFlow.finishingLossPct}% + 편직 ${calcFlow.knitLossPct}% · 생지 ${num(calcFlow.greige)}kg`
    : `가공 LOSS ${(costData?.processLossPct ?? 0) + (costData?.finishingLossPct ?? 0)}% + 편직 LOSS(생지 kg 구간)`;

  // [가설계서] 원가 표·판매가는 그 가설계서의 시장 구분으로 (화면 위 [내수|수출] 보기와 상관없이 — 2026-11-24)
  //  판매가 시뮬레이션·가견적서는 components/design-sheet/TempQuotePanel (utils/tempQuoteModel — 견적서와 같은 계산)
  const sheetViewMode = isTempMode ? tempMarket(sheetInput) : viewMode;

  const handleSaveAndGo = async () => {
    if (!analysisLeaveOk()) return; // 분석표 칸 설계안을 저장 안 했으면 먼저 물음
    // [REF-2] 가설계서 모드에서는 의뢰 연결(onLink) 불필요
    // 저장이 실제로 성공(truthy id 반환)했을 때만 모달을 닫는다. (실패 시 입력값 유지)
    if (isTempMode) {
      const savedId = await handleSaveSheet(user);
      if (!savedId) return;
      if (closeModal) closeModal();
      return;
    }
    const onLink = (devReqId, sheetId) => { if (linkAndConfirm) linkAndConfirm(devReqId, sheetId); };
    //  '아이템으로 바로 등록' 새 설계서는 저장 + 원단 등록 (App '저장하고 나가기'와 같은 규칙)
    const savedId = isNewItem && saveSheetAndRegisterFabric
      ? await saveSheetAndRegisterFabric(user, onLink, { onSavedKeepOpen })
      : await handleSaveSheet(user, onLink);
    if (!savedId) return; // 저장 실패(유효성 검사 등) 시 모달 닫지 않음
    if (closeModal) closeModal();
    else if (setActiveTab) setActiveTab('devStatus');
  };

  const getCompStatus = () => {
    // 저장 검사와 같은 합계 (소수 둘째 자리 반올림 — 33.33 + 33.33 + 33.34도 100으로)
    const total = sumYarnRatio(sheetInput.yarns);
    if (total === 0) return null;
    if (!isYarnRatioComplete(sheetInput.yarns)) return <span className="text-red-500 font-extrabold ml-2 text-[10px]">⚠ 총합 {total}% (오류)</span>;
    return <span className="text-emerald-600 font-extrabold ml-2 text-[10px]">✓ 총합 100%</span>;
  };

  return (
    // 분석표 칸을 열면 넓은 화면에서는 설계서 오른쪽에 붙어요 (좁은 화면은 오른쪽에서 나오는 칸 — SheetAnalysisPanel)
    <div className={showAnalysisPanel ? 'flex items-start justify-center gap-3' : ''}>
    <div ref={pageRef} className={`max-w-[1200px] mx-auto pb-20 px-0 md:px-4 ${showAnalysisPanel ? 'flex-1 min-w-0' : ''}`}>

      {/* ── 머리판 (늘 위에 붙어 있음): 제목 · 버튼 / 탭 · 단계 (2026-12-18 대표님 "ui ux 좀 예쁘게" —
            예전엔 반투명 제목 줄 · 큰 단계 바 · 탭 줄이 따로 떠 있었음 → 흰 판 하나). 휴대폰은 판이 높아 안 붙임 ── */}
      <div className={`relative md:sticky top-0 z-40 mb-3 rounded-xl border bg-white shadow-md print:hidden ${isTempMode ? 'border-amber-200' : 'border-slate-200'}`}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 md:px-5 pt-3 pb-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isTempMode ? 'bg-amber-100 text-amber-700' : 'bg-indigo-50 text-indigo-600'}`}>
              {isTempMode ? <FlaskConical className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
            </span>
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 flex-wrap text-lg font-extrabold text-slate-800 leading-tight">
                {isTempMode ? '가설계서 (레시피)' : '원단 설계서'}
                {/* 지금 고치는 아이템 — Article · 원단명 (탭을 오가도 무엇을 고치는지 보이게) */}
                {!isTempMode && sheetInput.articleNo && (
                  <span className="font-mono text-sm font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-md px-1.5">{sheetInput.articleNo}</span>
                )}
                {sheetInput.fabricName && <span className="text-sm font-bold text-slate-500 truncate max-w-[280px]">{sheetInput.fabricName}</span>}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                <span className="text-slate-500 font-semibold">
                  {isTempMode ? (editingSheetId ? '레시피 수정 중' : '새 레시피 작성') : (editingSheetId ? '문서 수정 중' : isNewItem ? '새 아이템 등록 — 저장하면 원단 관리 목록에 바로 들어가요' : isNewFromFabric ? `원단 ${sheetInput.articleNo || ''} 설계서 만들기 — 저장하면 이 원단에 연결돼요` : '새 문서 작성')}
                </span>
                {/* 연결 의뢰 — 개발번호 · 바이어 · 아이템 몇 번째 (예전 탭 위 띠) */}
                {linkedDevReq && (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-violet-200 bg-violet-50 px-1.5 py-px"
                    title={linkedDevReq.targetSpec?.feeling ? `목표 느낌: ${linkedDevReq.targetSpec.feeling}` : undefined}>
                    <span className="font-bold text-violet-700">연결 의뢰</span>
                    <span className="font-mono font-bold text-violet-700">{linkedDevReq.devOrderNo}</span>
                    {linkedDevReq.buyerName && <span className="text-slate-600">{linkedDevReq.buyerName}</span>}
                    {(() => {
                      // 아이템이 여럿인 의뢰 — 이 설계서가 몇 번째 아이템인지 (새로 만드는 중이면 '아이템 N+1 (새로)')
                      const item = editingSheetId ? devItemNo({ id: editingSheetId }, devItems) : null;
                      const adding = !editingSheetId && devItems.length > 0;
                      if (!item && !adding) return null;
                      return (
                        <span className="font-bold text-teal-700 bg-white border border-teal-200 px-1 rounded"
                          title={`이 개발 의뢰로 개발하는 아이템(설계서): ${devItems.map((s, i) => `${i + 1}. ${s.fabricName || '원단명 미입력'}`).join(' · ')}`}>
                          {item ? devItemLabel(item) : `아이템 ${devItems.length + 1} (새로)`}
                        </span>
                      );
                    })()}
                  </span>
                )}
                {linkedDevReq?.targetSpec?.feeling && <span className="text-slate-500">목표 느낌: {linkedDevReq.targetSpec.feeling}</span>}
                {/* 기존 설계서에서 불러와 만든 설계서 — 어느 설계서를 바탕으로 했는지 (저장하면 같이 남음) */}
                {!isTempMode && sheetInput.copiedFrom?.label && (
                  <span className="text-indigo-600 font-bold" title="이 설계서는 기존 설계서의 스펙을 복사해서 시작했어요 (원본은 그대로)">
                    📋 '{sheetInput.copiedFrom.label}' 설계서에서 불러옴
                  </span>
                )}
                {/* 가설계서에서 가져온 설계서 — 어느 레시피 · 바이어 (2026-11-24) */}
                {!isTempMode && sheetInput.fromTemp?.tempId && (
                  <span className="text-amber-700 font-bold" title="가설계서(레시피)의 스펙으로 시작한 설계서예요 — 가설계서 목록에 '정식 전환됨'으로 보여요">
                    🧪 가설계서 '{sheetInput.fromTemp.fabricName || '레시피'}'에서 가져옴{sheetInput.fromTemp.buyerName ? ` · 바이어 ${sheetInput.fromTemp.buyerName}` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
          {/* 버튼 줄 — 보조 버튼은 모두 흰 버튼(아이콘만 색), 저장만 색 버튼. 좁은 화면에서는 다음 줄로 */}
          <div className="flex flex-wrap justify-end gap-2 [&_button]:whitespace-nowrap">
            {/* TAG — SWATCH TAG · 헹거 스티커 엑셀 ('정보' 탭 'TAG · 부가 정보' 칸 값 — 2026-12-13) */}
            {canTag && (
              <div className="relative">
                <button onClick={() => setTagMenuOpen(v => !v)}
                  title="이 원단 SWATCH TAG · 헹거 스티커 엑셀 — '정보' 탭 'TAG · 부가 정보' 칸 값 그대로"
                  className={`${HEAD_BTN} ${HEAD_BTN_PLAIN}`}>
                  <Tag className="w-3.5 h-3.5 text-teal-600" /> TAG <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
                {tagMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setTagMenuOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 z-50 w-[230px] bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden text-left">
                      <button onClick={() => { setTagMenuOpen(false); onDownloadSwatch(tagItem()); }} className="w-full text-left px-3 py-2.5 hover:bg-slate-50 border-b border-slate-100">
                        <div className="text-xs font-extrabold text-slate-800">SWATCH TAG 엑셀</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">바이어에게 보내는 스와치 카드 (EZ-TEX TAG 양식)</div>
                      </button>
                      <button onClick={() => { setTagMenuOpen(false); onDownloadHanger?.(tagItem()); }} className="w-full text-left px-3 py-2.5 hover:bg-slate-50">
                        <div className="text-xs font-extrabold text-slate-800">헹거 스티커 엑셀</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">기타 ▾ 헹거 스티커와 같은 양식</div>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            {/* 분석표 옆 칸 — 받은 스와치 분석 · 번수 바꿔보기 · 분석표 값으로 채우기 (2026-12-20) */}
            {analysisBag && !isTempMode && (
              <button onClick={() => { if (analysisPanelOpen && !analysisLeaveOk()) return; setAnalysisPanelOpen(o => !o); }}
                title={analysisPanelOpen ? '분석표 칸 닫기' : '분석표를 설계서 옆에 띄워요 — 번수 바꿔보기 · 새 설계서는 분석표 값으로 채우기'}
                className={`${HEAD_BTN} ${analysisPanelOpen ? 'bg-sky-50 border-sky-300 text-sky-700 shadow-sm' : HEAD_BTN_PLAIN}`}>
                <Microscope className="w-3.5 h-3.5 text-sky-600" /> 분석표
                {sheetAnalyses.length > 0 && <span className="font-mono text-[10px] font-extrabold bg-sky-600 text-white rounded px-1">{sheetAnalyses.length}</span>}
              </button>
            )}
            {/* 설계서 인쇄 — 편직처용 / 염색소용 (원가 없이, 제 N판) */}
            {editingSheetId && !isTempMode && (
              <div className="relative">
                <button onClick={() => setPrintMenuOpen(v => !v)}
                  title="공장에 보낼 설계서 인쇄 — 원가 · 판매가 · 바이어는 안 찍혀요"
                  className={`${HEAD_BTN} ${HEAD_BTN_PLAIN}`}>
                  <Printer className="w-3.5 h-3.5 text-slate-500" /> 인쇄 <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
                {printMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setPrintMenuOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 z-50 w-[220px] bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden text-left">
                      <button onClick={() => printSheet('knit')} className="w-full text-left px-3 py-2.5 hover:bg-slate-50 border-b border-slate-100">
                        <div className="text-xs font-extrabold text-slate-800">편직처용</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">원사 배합 · 편직 사양 · 조직도 · 목표 스펙</div>
                      </button>
                      <button onClick={() => printSheet('dye')} className="w-full text-left px-3 py-2.5 hover:bg-slate-50">
                        <div className="text-xs font-extrabold text-slate-800">염색소용</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">혼용률 · 염가공 · 후가공 · 목표 스펙</div>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            {/* 정식 · 새 설계서: 기존 설계서 불러오기 버튼 (스펙만 복사 — 원본은 그대로) */}
            {canLoadDesignSheet && (
              <button onClick={() => setIsSheetLoadModalOpen(true)}
                title="기존 설계서를 골라 그 스펙(원사·편직·염가공·후가공·원가 칸)을 이 새 설계서에 복사해요 — 원본은 그대로"
                className={`${HEAD_BTN} ${HEAD_BTN_PLAIN}`}>
                <Copy className="w-3.5 h-3.5 text-indigo-600" /> 설계서 불러오기
              </button>
            )}
            {/* 정식 모드 · 새 설계서: 가설계서 불러오기 버튼 — 저장된 설계서에서는 안 보임 (2026-11-24 — 원단명·원사·원가가 덮어써지고
                연결된 원단까지 바뀌던 것 막음. 설계서 불러오기와 같은 규칙 — 원단 관리 ✎ 로 연 원단 창도 없음, 2026-12-18) */}
            {canLoadIntoSheet && (tempDesignSheets || []).length > 0 && (
              <button onClick={() => setIsTempLoadModalOpen(true)} className={`${HEAD_BTN} ${HEAD_BTN_PLAIN}`}>
                <Download className="w-3.5 h-3.5 text-amber-600" /> 가설계서 불러오기
              </button>
            )}
            {editingSheetId && !isFullyLocked && !isTempMode && sheetInput.stage !== 'articled' && (
              <button onClick={async () => { if (!(await handleDeleteSheet(editingSheetId))) return; if (closeModal) closeModal(); else setActiveTab('devStatus'); }} className={`${HEAD_BTN} ${HEAD_BTN_DANGER}`}><Trash2 className="w-3.5 h-3.5" /> 삭제</button>
            )}
            {/* [EZ-TEX 단계로] 버튼은 없앰 (대표님 결정 2026-11-28 — EZ-TEX 단계를 설계서 작성에 합침).
                생산 현황(샘플)으로 넘어가는 건 EZ-TEX O/D NO. 를 넣고 저장 · 개발/설계 현황 [등록] · 단계 바 '샘플 진행' */}
            {/* 가설계서 모드: 삭제 버튼 */}
            {isTempMode && editingSheetId && (
              <button onClick={async () => { if (!(await handleDeleteSheet(editingSheetId))) return; if (closeModal) closeModal(); }} className={`${HEAD_BTN} ${HEAD_BTN_DANGER}`}><Trash2 className="w-3.5 h-3.5" /> 삭제</button>
            )}
            {/* [REF-3] 닫기 버튼 — 가설계서 모드에서는 closeModal만, 정식에서는 devStatus로 fallback */}
            <button onClick={() => { if (!analysisLeaveOk()) return; if (onRequestClose) { onRequestClose(); return; } resetSheetForm(); if (closeModal) closeModal(); else if (!isTempMode && setActiveTab) setActiveTab('devStatus'); }} className={`${HEAD_BTN} ${HEAD_BTN_PLAIN}`}><X className="w-3.5 h-3.5 text-slate-500" /> 닫기</button>
            <button onClick={handleSaveAndGo} className={`${HEAD_BTN} px-4 text-white shadow ${isTempMode ? 'bg-amber-600 border-amber-600 hover:bg-amber-700' : 'bg-indigo-600 border-indigo-600 hover:bg-indigo-700'}`}><Save className="w-3.5 h-3.5" /> {isTempMode ? '가설계서 저장' : isNewItem ? '저장 · 아이템 등록' : '설계서 저장'}</button>
          </div>
        </div>

        {/* 탭: 설계서 · 단가 · 정보 (2026-12-18) + 단계 (설계서 작성 → 샘플 진행 → 아이템화 — 가설계서는 없음, Drop된 설계서는 못 누름) */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-100 bg-slate-50/80 rounded-b-xl px-3 md:px-4 py-2">
          <SheetTabs tab={sheetTab} onChange={pickTab} temp={isTempMode} badges={{
            spec: specReasonCount > 0 ? { n: specReasonCount, title: `적혀 있던 스펙 칸 ${specReasonCount}개를 바꿨어요 — 저장할 때 칸마다 사유를 물어요 (노란 칸)` } : null,
            cost: costWarningCount > 0 ? { n: costWarningCount, title: `원가 확인 필요 ${costWarningCount}건 — '단가' 탭 원가 표 위에 있어요` } : null,
          }} />
          <div className="flex items-center gap-3 ml-auto">
            {sheetTab !== 'info' && <ZoomToggle value={zoomKey} onChange={setZoomKey} where="설계서 · 단가 탭" />}
            {!isTempMode && (
              <DesignStepper
                currentStage={sheetInput.stage || 'draft'}
                onStageClick={editingSheetId && typeof setStage === 'function' && !isFullyLocked && !isDropped
                  ? (target) => changeStage(target)
                  : undefined}
              />
            )}
          </div>
        </div>
      </div>

      {/* ── 머리판 아래 알림 (있을 때만): Drop · 아이템화 잠금 ── */}
        {/* Drop된 설계서 안내 — 보기·고치기는 되지만 단계·원단 등록은 복원한 뒤 (2026-10-10) */}
        {isDropped && (
          <div className="mb-3 bg-rose-50 border border-rose-200 px-3 py-2 flex items-center gap-2 rounded-lg flex-wrap">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="text-xs font-bold text-rose-700 flex-1 min-w-[200px]">
              Drop된 설계서예요 (보관함). 내용 보기·고치기는 되지만, 단계 이동·원단 등록은 복원한 뒤에 할 수 있어요.
            </span>
            {editingSheetId && restoreFromDrop && (
              <button
                type="button"
                onClick={() => restoreFromDrop(editingSheetId)}
                className="px-3 py-1 text-[11px] font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-md shadow-sm flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> 복원
              </button>
            )}
          </div>
        )}

        {isFullyLocked && (
          <div className="mb-3 bg-red-50 border border-red-200 px-4 py-2 flex items-center gap-2 rounded-lg">
            <Lock className="w-4 h-4 text-red-600" />
            <span className="text-xs font-bold text-red-700">아이템화가 완료된 문서입니다. 데이터 무결성을 위해 읽기 전용으로 표시됩니다.</span>
          </div>
        )}

        {/* =========================================== */}
        {/* 설계서 탭 (생산 스펙 — 공장에 가는 것) */}
        {/* =========================================== */}
        <div style={zoomStyle} className={`${tabCls('spec')} md:[zoom:var(--sheet-zoom)] bg-white rounded-xl border border-slate-200 shadow-sm mx-auto w-full transition-colors flex flex-col px-4 md:px-10 pt-5 pb-6 ${isFullyLocked ? 'bg-slate-50/50 grayscale-[20%]' : ''}`}>

        {/* ------------------------------------------- */}
        {/* 1. 문서 식별 · 규격 (2026-12-18 칸 배치 — 한 줄에 '이름 | 값' 4쌍, 폰은 2쌍) */}
        {/* ------------------------------------------- */}
        <h3 className={SECTION_TITLE}><SectionBar temp={isTempMode} /> {isTempMode ? '가설계서 정보' : '문서 식별 정보'} <SectionEn>Document &amp; Size</SectionEn></h3>
        <div className="border-t border-l border-slate-200 grid grid-cols-4 md:grid-cols-8 mb-3">
          {/* 가설계서 모드: 개발번호·EZ-TEX·Article·납기 숨기고 바이어명 표시 */}
          {isTempMode ? (
            <>
              <Th className="bg-amber-50 text-amber-800">바이어명</Th>
              <Td span={3}><TInput name="buyerName" value={tempBuyerName || ''} onChange={e => onTempBuyerChange?.(e.target.value)} placeholder="바이어 상호명 입력" className="text-sm font-extrabold text-amber-800" /></Td>
              <Th>원단명</Th>
              <Td span={3}><TInput name="fabricName" value={sheetInput.fabricName || ''} onChange={handleSheetChange} placeholder="원단명 (예: Wool Interlock)" className="text-sm font-extrabold text-slate-900 border-b-2 focus:border-amber-400" /></Td>
            </>
          ) : (
            <>
              <Th>개발번호 {isDevOrderLocked && <Lock className="inline w-2.5 h-2.5 ml-1" />}</Th>
              <Td><TInput name="devOrderNo" value={sheetInput.devOrderNo || ''} onChange={handleSheetChange} readOnly={isDevOrderLocked} placeholder={isSelfDesignSheet ? '자체 설계서' : '자동 발번'} className={`font-mono font-extrabold ${isSelfDesignSheet ? 'text-slate-400 bg-slate-100' : 'text-blue-700 bg-slate-50'}`} /></Td>
              <Th>EZ-TEX NO {isEztexLocked && <Lock className="inline w-2.5 h-2.5 ml-1" />}</Th>
              <Td><TInput name="eztexOrderNo" value={sheetInput.eztexOrderNo || ''} onChange={handleSheetChange} readOnly={isEztexLocked || isFullyLocked} placeholder="품번" className={`font-mono font-extrabold text-violet-700 ${isEztexLocked ? 'bg-slate-50' : ''}`} /></Td>
              <Th className={isNewItem ? 'text-emerald-800 bg-emerald-50' : ''}>Article No. {isFullyLocked && <Lock className="inline w-2.5 h-2.5 ml-1" />}</Th>
              <Td><TInput name="articleNo" value={sheetInput.articleNo || ''} onChange={handleSheetChange} readOnly={isFullyLocked}
                placeholder={isNewItem ? '필수 (예: PW1060)' : '아티클'}
                title={isLinkedToFabric ? '저장하면 연결된 원단 Article · 생산 현황 샘플 오더 article# 도 같이 바뀌어요 (같은 Article 원단이 있으면 저장 안 돼요)' : undefined}
                className={`font-mono font-extrabold text-emerald-700 ${isFullyLocked ? 'bg-slate-50' : ''}`} /></Td>
              <Th className="text-red-700 bg-red-50/50">샘플 납기</Th>
              <Td><TInput type="date" name="deadline" value={sheetInput.deadline || ''} onChange={handleSheetChange} readOnly={isFullyLocked} className="font-mono font-bold text-red-600" /></Td>

              <Th>원단명</Th>
              <SpecCell {...specProps('fabricName', 5)} sm={3}><TInput name="fabricName" value={sheetInput.fabricName || ''} onChange={handleSheetChange} readOnly={isFullyLocked} placeholder="직관적인 원단명 (예: Wool Interlock)" className="text-sm font-extrabold text-slate-900 border-b-2 focus:border-blue-400 pr-5" /></SpecCell>
              <Th className="text-blue-700 bg-blue-50/50">등록 날짜</Th>
              <Td sm={3}><TInput type="date" name="registeredDate" value={sheetInput.registeredDate || ''} onChange={handleSheetChange} readOnly={isFullyLocked} className="font-mono font-bold text-blue-700" /></Td>
            </>
          )}

          {/* 규격 — 가공 후 폭 · 중량 · 밀도 (원가 · 바이어 FDS에 들어감) */}
          <GroupRow>규격 — 가공 후 (원가 · 바이어 FDS에 들어가요)</GroupRow>
          <Th>내폭 (")</Th>
          <SpecCell {...specProps('costInput.widthCut', 1)}><TInput type="number" name="widthCut" value={sheetInput.costInput?.widthCut ?? ''} onChange={handleCostInputChange} readOnly={isFullyLocked} placeholder={isTempMode ? '56' : '입력'} className="text-center font-mono font-black text-indigo-800 text-sm" /></SpecCell>
          <Th>외폭 (")</Th>
          <SpecCell {...specProps('costInput.widthFull', 1)}><TInput type="number" name="widthFull" value={sheetInput.costInput?.widthFull ?? ''} onChange={handleCostInputChange} readOnly={isFullyLocked} placeholder={isTempMode ? '58' : '입력'} className="text-center font-mono font-black text-indigo-800 text-sm" /></SpecCell>
          <Th>GSM</Th>
          <SpecCell {...specProps('costInput.gsm', 1)}><TInput type="number" name="gsm" value={sheetInput.costInput?.gsm ?? ''} onChange={handleCostInputChange} readOnly={isFullyLocked} placeholder={isTempMode ? '300' : '입력'} className="text-center font-mono font-black text-indigo-800 text-sm" /></SpecCell>
          <Th auto title="비우면 GSM × 외폭으로 계산한 값(하늘색 칸)을 써요 · 직접 적은 값이 그 값과 3% 넘게 다르면 칸 구석에 '자동 …'">생산 G/YD</Th>
          {/* 자동 계산 칸 (2026-12-20 — 비면 하늘색 '= GSM × 외폭' · 적으면 흰 칸, common/autoCellStyle) — 예전 연보라 칸 + 흐린 글자 */}
          <SpecCell {...specProps('costInput.costGYd', 1)}>
            <TInput type="number" name="costGYd" value={sheetInput.costInput?.costGYd ?? ''} onChange={handleCostInputChange} readOnly={isFullyLocked} placeholder={theoreticalGYd > 0 ? `= ${num(theoreticalGYd)}` : ''} className="text-center font-mono font-black text-blue-700 text-sm"
              auto={theoreticalGYd > 0} autoGap={theoreticalGYd > 0 ? autoGapText(sheetInput.costInput?.costGYd, theoreticalGYd, num(theoreticalGYd)) : ''} />
          </SpecCell>

          {/* 가공 후 밀도 (2026-11-29 — 바이어 FDS의 COURSES/IN · WALES/IN) */}
          <Th title="가공 후 밀도 — 바이어 FDS(원단 자료)에 들어가요">코스 (/inch)</Th>
          <SpecCell {...specProps('finishing.coursesPerInch', 1)}><TInput type="number" min="0" value={sheetInput.finishing?.coursesPerInch ?? ''} onChange={e => handleSectionChange('finishing', 'coursesPerInch', e.target.value)} readOnly={isFullyLocked} placeholder="—" className="text-center font-mono font-bold text-indigo-800" /></SpecCell>
          <Th title="가공 후 밀도 — 바이어 FDS(원단 자료)에 들어가요">웨일 (/inch)</Th>
          <SpecCell {...specProps('finishing.walesPerInch', 1)}><TInput type="number" min="0" value={sheetInput.finishing?.walesPerInch ?? ''} onChange={e => handleSectionChange('finishing', 'walesPerInch', e.target.value)} readOnly={isFullyLocked} placeholder="—" className="text-center font-mono font-bold text-indigo-800" /></SpecCell>
          {/* [요청3] 소요 중량(kg) 간이 계산기 — 원사 투입 kg (가공·편직 LOSS 포함, 입력 YD 기준). 2026-12-18 표 아래 → 규격 줄 안 */}
          <Th title="이 YD를 만들려면 원사가 몇 kg 드는지 — 가공 LOSS · 편직 LOSS 포함">소요 중량</Th>
          <Td span={3} className="px-2 py-1 flex items-center gap-2 flex-wrap print:hidden">
            <input type="number" min="0" value={calcYd} onChange={e => setCalcYd(e.target.value)} placeholder="YD수" className="w-[72px] border border-slate-300 rounded px-1.5 py-0.5 text-center font-mono text-xs outline-none focus:ring-2 ring-blue-200 placeholder:text-slate-400" />
            <span className="text-[10px] text-slate-500 font-bold">YD →</span>
            <span className="font-mono font-black text-blue-700 text-sm">{calcKg != null ? calcKg.toLocaleString(undefined, { maximumFractionDigits: 1 }) : '—'}<span className="text-[10px] font-bold text-slate-500 ml-0.5">kg</span></span>
            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5" title={`원사 · LOSS 포함 (${calcLossLabel})`}>원사 · LOSS 포함</span>
          </Td>
        </div>



        {/* ------------------------------------------- */}
        {/* 2. 원사 혼용률 Grid */}
        {/* ------------------------------------------- */}
        <h3 className={SECTION_TITLE}><SectionBar temp={isTempMode} /> 원사 배합 <SectionEn>Yarn &amp; Composition</SectionEn> {getCompStatus()}{isTempMode && <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 bg-amber-100 border border-amber-200 rounded">단가 직접 입력 가능 (가설계서 전용)</span>}</h3>
        <div className="border-t border-l border-slate-200 grid grid-cols-12 mb-3">
          <Th span={2} className="justify-center">No.</Th>
          <Th span={isTempMode ? 6 : 8}>원사명 (Yarn Name / Count)</Th>
          <Th span={2} className="justify-center">비율(%)</Th>
          {isTempMode && <Th span={2} className="justify-center bg-amber-50 !border-b-amber-200 text-amber-900">단가(원/kg)</Th>}

          {yarnRows.map((_, idx) => (
            <React.Fragment key={idx}>
              <Td span={2} className="flex items-center justify-center bg-slate-50"><span className="text-[10px] font-mono font-bold text-slate-400">Yarn #{idx + 1}</span></Td>
              <SpecCell {...specProps(`yarns.${idx}.yarnId`, isTempMode ? 6 : 8, isTempMode ? 'p-1' : 'p-1 pr-6')}>
                {/* 원사 고르는 창 (2026-12-20 — 검색 고르기 → 창 · 번수 바꿔보기와 같은 창, 설계서는 원사 라이브러리에서만 · 잠긴 설계서는 보기만) */}
                <YarnPickField yarns={yarnLibrary} value={sheetInput.yarns?.[idx]?.yarnId || ''} onPick={(y) => pickYarn(idx, y ? String(y.id) : '')} disabled={isFullyLocked} showSupplier
                  missingName={sheetInput.yarns?.[idx]?.tempName} />
              </SpecCell>
              <SpecCell {...specProps(`yarns.${idx}.ratio`, 2)}>
                <TInput type="number" value={sheetInput.yarns?.[idx]?.ratio || ''} onChange={(e) => handleSheetYarnChange(idx, 'ratio', e.target.value)} readOnly={isFullyLocked} min="0" max="100" className="text-center font-bold font-mono text-blue-700 text-sm" placeholder="0" />
              </SpecCell>
              {isTempMode && (
                <Td span={2} className="bg-amber-50/40">
                  <TInput
                    type="number"
                    value={sheetInput.yarns?.[idx]?.priceOverride ?? ''}
                    onChange={(e) => handleSheetYarnChange(idx, 'priceOverride', e.target.value)}
                    readOnly={isFullyLocked}
                    min="0"
                    placeholder="library가"
                    title="비워두면 yarn library 기본 공급처 단가를 사용합니다. 입력 시 관세/운임 없이 최종 KRW/kg로 적용됩니다."
                    className="text-center font-mono font-bold text-amber-800 text-sm placeholder:text-amber-300 placeholder:font-normal placeholder:text-[10px]"
                  />
                </Td>
              )}
            </React.Fragment>
          ))}

          {/* [+ 원사 추가] — 5번째 칸부터 (디버깅 2026-12-18 — 예전 원가 계산기 [원사추가]처럼). 늘린 빈 마지막 칸은 [빈 칸 지우기] */}
          {!isFullyLocked && (
            <Td span={12} className="px-2 py-1 flex items-center gap-2 bg-slate-50/60">
              <button type="button" onClick={addYarnSlot}
                className="flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 text-[11px] font-bold border border-blue-200 hover:bg-blue-200">
                <Plus className="w-3 h-3" /> 원사 추가
              </button>
              {canRemoveYarnSlot && (
                <button type="button" onClick={removeYarnSlot} title={`Yarn #${yarnRows.length} 빈 칸 지우기`}
                  className="flex items-center gap-1 px-2 py-0.5 bg-white text-slate-600 text-[11px] font-bold border border-slate-300 hover:bg-slate-100">
                  <Minus className="w-3 h-3" /> 빈 칸 지우기
                </button>
              )}
              <span className="text-[10px] text-slate-500">원사가 5개 이상일 때 — 조직도 피더 'Yarn #'도 같이 늘어나요</span>
            </Td>
          )}

          {/* 섬유 혼용률 (자동 — 원사 라이브러리 섬유 조성 × 원사 비율, 2026-11-29) */}
          <Th auto span={2} className="justify-center text-center leading-tight" title="원사 섬유 조성 × 원사 비율로 계산 (원사 라이브러리 섬유 조성)">섬유 혼용률<br />(자동)</Th>
          {/* 계산만 보여 주는 칸 — 계산이 되면 하늘색 (자동 계산 칸 규칙 common/autoCellStyle, 2026-12-20) */}
          <Td span={10} className={`px-2 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 min-h-[28px] ${fiberBlend.complete ? AUTO_CALC_BG : ''}`}>
            {fiberBlend.complete ? (
              <>
                <span className="font-mono font-extrabold text-sky-800 text-[12px]">{fiberBlend.label}</span>
                <span className="text-[10px] text-slate-500">원사 섬유 조성 × 비율</span>
              </>
            ) : fiberBlend.parts.length === 0 && fiberBlend.missing.length === 0 ? (
              <span className="text-[10px] text-slate-400">원사를 고르면 계산돼요</span>
            ) : (
              <>
                {fiberBlend.parts.length > 0 && <span className="font-mono font-bold text-slate-500 text-[11px]">{fiberBlend.parts.map(p => `${p.pct}%${p.name}`).join(' ')} …</span>}
                <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                  {fiberBlend.missing.length > 0
                    ? `섬유 조성 모르는 원사: ${fiberBlend.missing.map(m => m.name).join(', ')} — 원사 라이브러리에서 넣어 주세요`
                    : '원사 비율 합계가 100%가 아니라 계산할 수 없어요'}
                </span>
              </>
            )}
          </Td>
        </div>


        {/* ------------------------------------------- */}
        {/* 3. 편직 사양 Grid */}
        {/* ------------------------------------------- */}
        <h3 className={SECTION_TITLE}><SectionBar temp={isTempMode} /> 편직 사양 <SectionEn>Knitting Specification</SectionEn> {!isTempMode && <SpecHint />}
          {!isFullyLocked && (
            <button type="button" onClick={() => setKnitPickerOpen(true)}
              title="개발 ▾ 편직처 기계 현황에서 기계를 골라 편직처 · 게이지 · 인치 · 침수 · 피더를 채워요"
              className="ml-auto print:hidden px-2 py-0.5 text-[10px] font-bold text-violet-700 bg-violet-50 border border-violet-200 rounded hover:bg-violet-100 inline-flex items-center gap-1">
              <Factory className="w-3 h-3" /> 기계 현황에서 고르기
            </button>
          )}
        </h3>
        {knitNotice && (
          <div className={`print:hidden mb-1.5 rounded-lg border px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-2 ${knitNotice.tone === 'alarm' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="font-bold">{knitNotice.text}</span>
            {!isFullyLocked && (
              <span className="ml-auto flex gap-1.5">
                {knitNotice.addable && onAddKnitCylinder && (
                  <button type="button" onClick={addKnitCylinderFromSheet} className="px-2 py-0.5 rounded border border-red-300 bg-white font-bold hover:bg-red-100">기계 현황에 이 가마 추가</button>
                )}
                <button type="button" onClick={() => setKnitPickerOpen(true)} className="px-2 py-0.5 rounded border border-violet-300 bg-white text-violet-700 font-bold hover:bg-violet-50">기계 현황에서 다시 고르기</button>
              </span>
            )}
          </div>
        )}
        {spandexNotice && (
          <div className={`print:hidden mb-1.5 rounded-lg border px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-2 ${spandexNotice.tone === 'alarm' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="font-bold">{spandexNotice.text}</span>
            {spandexNotice.pick && !isFullyLocked && (
              <button type="button" onClick={() => pickSpandexSlot(spandexNotice.pick.slot, spandexNotice.pick.kind)}
                className="ml-auto px-2 py-0.5 rounded border border-amber-300 bg-white font-bold hover:bg-amber-100">Yarn #{spandexNotice.pick.slot}로 채우기</button>
            )}
          </div>
        )}
        {/* 편직 사양 칸 (2026-12-18 칸 배치 — 한 줄에 '이름 | 값' 4쌍, 머리 줄 '기계 · 조직' · '스판 · 생지 목표') */}
        <div className="border-t border-l border-slate-200 grid grid-cols-4 md:grid-cols-8 mb-2">
          <GroupRow>기계 · 조직</GroupRow>
          <Th>편직처</Th>
          <SpecCell {...specProps('knitting.factory', 3)}>{knitPickCell(sheetInput.knitting?.factory, '기계 현황에서 고르기')}</SpecCell>
          <Th>조직</Th>
          <SpecCell {...specProps('knitting.structure', 3)}>
            <button type="button" disabled={isFullyLocked}
              onClick={() => setOptionPicker({ field: 'structure', title: '조직 (Structure) 선택', options: structuresList || [], allowCustom: true, master: { key: 'structures', title: '편직 조직 등록 관리', description: '자주 쓰이는 기본 조직 항목을 관리합니다. (예: 싱글, 쭈리, 양면 등)', icon: Layers } })}
              className="w-full h-full min-h-[32px] flex items-center justify-between gap-1 px-2 py-1 pr-6 text-xs disabled:cursor-not-allowed hover:bg-blue-50/40 transition-colors">
              <span className={`truncate ${sheetInput.knitting?.structure ? 'font-bold text-slate-800' : 'text-slate-400'}`}>{sheetInput.knitting?.structure || '클릭하여 선택'}</span>
              {!isFullyLocked && <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
            </button>
          </SpecCell>

          <Th>기종</Th>
          <SpecCell {...specProps('knitting.machineType', 3)}>{knitPickCell(sheetInput.knitting?.machineType, '기계 현황에서 고르기')}</SpecCell>
          <Th>게이지</Th>
          <SpecCell {...specProps('knitting.gauge', 1)}>{knitPickCell(sheetInput.knitting?.gauge, '—', { mono: true })}</SpecCell>
          <Th>인치</Th>
          <SpecCell {...specProps('knitting.machineInch', 1)}>{knitPickCell(sheetInput.knitting?.machineInch, '—', { mono: true })}</SpecCell>

          <Th>침수</Th>
          <SpecCell {...specProps('knitting.needleCount', 1)}>{knitPickCell(sheetInput.knitting?.needleCount, '—', { mono: true, estimated: !!sheetInput.knitLink?.needleEstimated })}</SpecCell>
          <Th>피더</Th>
          <SpecCell {...specProps('knitting.feederCount', 1)}>{knitPickCell(sheetInput.knitting?.feederCount, '—', { mono: true })}</SpecCell>
          <Th>개폭 설정</Th>
          <SpecCell {...specProps('knitting.openWidth', 3)}>
            <div className="flex items-center gap-4 px-2 py-1 pr-6 min-h-[28px]">
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"><input type="checkbox" checked={sheetInput.knitting?.hasOpenWidth || false} onChange={() => !isFullyLocked && toggleBool('knitting', 'hasOpenWidth')} disabled={isFullyLocked} /> 개폭선</label>
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"><input type="checkbox" checked={sheetInput.knitting?.isOpenWidth || false} onChange={() => !isFullyLocked && toggleBool('knitting', 'isOpenWidth')} disabled={isFullyLocked} /> 오픈개폭</label>
            </div>
          </SpecCell>

          {/* 스판 (2026-11-29) — 베어 스판이면 고른 기계의 스판장치를 확인 (위 알람) · 생지 목표 — 편직처가 일하는 기준 */}
          <GroupRow>스판 · 생지 목표 (편직처가 일하는 기준)</GroupRow>
          <Th>스판 원사</Th>
          <SpecCell {...specProps('knitting.spandexSlot', 1)}>
            <TSelect value={spandexSlotNo} onChange={e => pickSpandexSlot(e.target.value)} disabled={isFullyLocked} className="pr-5">
              <option value="">스판 없음</option>
              {yarnRows.map((_, i) => <option key={i + 1} value={String(i + 1)}>{slotYarnLabel(i + 1)}</option>)}
            </TSelect>
          </SpecCell>
          <Th>스판 투입</Th>
          <SpecCell {...specProps('knitting.spandexFeed', 1)}>
            <div className="flex flex-col pr-5">
              <TSelect value={kn.spandexFeed || ''} onChange={e => handleSectionChange('knitting', 'spandexFeed', e.target.value)} disabled={isFullyLocked || !spandexSlotNo}>
                <option value="">{spandexSlotNo ? '— 고르기 —' : '—'}</option>
                {SPANDEX_FEEDS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
              </TSelect>
              {kn.spandexFeed === 'custom' && (
                <TInput value={kn.spandexFeedNote || ''} onChange={e => handleSectionChange('knitting', 'spandexFeedNote', e.target.value)} readOnly={isFullyLocked} placeholder="예: 3피더마다" className="border-t border-slate-200" />
              )}
            </div>
          </SpecCell>
          <Th>드래프트</Th>
          <SpecCell {...specProps('knitting.spandexDraft', 1)}>
            <div className="flex items-center pr-5">
              <TInput value={kn.spandexDraft || ''} onChange={e => handleSectionChange('knitting', 'spandexDraft', e.target.value)} readOnly={isFullyLocked || !spandexSlotNo}
                placeholder={kn.spandexFeed === 'covering' ? '커버링사 — 안 적어도 돼요' : spandexSlotNo ? '3.0' : '—'} className="font-mono text-center" />
              {spandexSlotNo && kn.spandexFeed !== 'covering' && <span className="text-[10px] text-slate-500 shrink-0">배</span>}
            </div>
          </SpecCell>
          <NoteCell sm={2}>베어 스판이면 고른 기계의 스판장치를 확인해요</NoteCell>

          {/* 생지 목표 (2026-11-29) — 폭 이름은 오픈개폭 체크를 따라 (통 · 개폭). 칸 이력 🕘 도 (2026-12-18 — 빈 칸은 마우스를 올리면) */}
          <Th className="bg-amber-50 text-amber-900">{greigeWidthLabel(kn)}</Th>
          <SpecCell {...specProps('knitting.greigeWidth', 1)}>
            <div className="flex items-center pr-5"><TInput inputMode="decimal" value={kn.greigeWidth || ''} onChange={e => handleSectionChange('knitting', 'greigeWidth', e.target.value)} readOnly={isFullyLocked} placeholder="—" className="font-mono font-bold text-center" /><span className="text-[10px] text-slate-500 shrink-0">"</span></div>
          </SpecCell>
          <Th className="bg-amber-50 text-amber-900">생지 중량</Th>
          <SpecCell {...specProps('knitting.greigeWeight', 1)}>
            <div className="flex items-center pr-5"><TInput inputMode="decimal" value={kn.greigeWeight || ''} onChange={e => handleSectionChange('knitting', 'greigeWeight', e.target.value)} readOnly={isFullyLocked} placeholder="—" className="font-mono font-bold text-center" /><span className="text-[10px] text-slate-500 shrink-0">g/yd</span></div>
          </SpecCell>
          <Th className="bg-amber-50 text-amber-900">롤 무게</Th>
          <SpecCell {...specProps('knitting.greigeRollKg', 1)}>
            <div className="flex items-center pr-5"><TInput inputMode="decimal" value={kn.greigeRollKg || ''} onChange={e => handleSectionChange('knitting', 'greigeRollKg', e.target.value)} readOnly={isFullyLocked} placeholder="—" className="font-mono font-bold text-center" /><span className="text-[10px] text-slate-500 shrink-0">kg</span></div>
          </SpecCell>
          <NoteCell sm={2}>생지 폭 이름은 오픈개폭 체크를 따라요 (통 · 개폭)</NoteCell>

          <Th>편직 특이사항</Th>
          <SpecCell {...specProps('knitting.remarks', 7)} sm={3}><TTextarea value={sheetInput.knitting?.remarks || ''} onChange={e => handleSectionChange('knitting', 'remarks', e.target.value)} readOnly={isFullyLocked} placeholder="특이사항 메모 (두 줄 이상 입력 가능)..." className="pr-5 !min-h-[64px]" /></SpecCell>
        </div>

        {/* 편직 조직도 구조표 */}
        <div className="bg-slate-50/60 border border-slate-200 rounded-lg p-2 md:p-3 mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-extrabold text-slate-600 bg-white border border-slate-200 rounded px-2 py-0.5">조직도</span>
            <div className="flex flex-wrap gap-0.5">
              {!isFullyLocked && KNIT_SYMBOLS.map(sym => (
                <button key={sym} type="button" onClick={() => insertSymbol(sym)} className="w-6 h-6 flex items-center justify-center text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100">{sym}</button>
              ))}
              {!isFullyLocked && <button type="button" onClick={addFeeder} className="ml-2 flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 text-[11px] font-bold border border-blue-200 hover:bg-blue-200"><Plus className="w-3 h-3" /> 추가</button>}
            </div>
          </div>

          {/* 침 배열 · 리피트 (2026-11-29) — 리피트 = 피더 줄 수, 기계 피더가 리피트로 안 나눠떨어지면 노랑 */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2 text-[10px]">
            <span className="font-extrabold text-slate-600">침 배열</span>
            {/* 침 배열도 칸 이력 · 사유 (2026-11-30) — 바꾼 값은 노란 테두리 */}
            {[['needleDial', '다이얼', '예: 1 0 1 1'], ['needleCylinder', '실린더', '예: 1 1 0 1']].map(([f, name, ph]) => {
              const info = fieldInfo(`knitting.${f}`);
              const changed = reasonPending(`knitting.${f}`);
              return (
                <span key={f} className="group/spec flex items-center gap-1">
                  <label className="flex items-center gap-1 font-bold text-slate-500">{name}
                    <input value={kn[f] || ''} onChange={e => handleSectionChange('knitting', f, e.target.value)} readOnly={isFullyLocked}
                      placeholder={ph} className={`w-28 border px-1.5 py-0.5 font-mono text-xs outline-none focus:ring-1 ring-blue-400 placeholder:text-slate-400 ${changed ? 'border-amber-400 bg-amber-50 ring-1 ring-amber-300' : 'border-slate-300 bg-white'}`} />
                  </label>
                  {info && !isTempMode && <FieldHistoryButton items={info.items} pending={info.pending} keys={info.keys} hoverEmpty />}
                </span>
              );
            })}
            {repeatInfo.repeat > 0 && (
              <span className={`ml-auto font-bold px-1.5 py-0.5 rounded border ${repeatInfo.ok ? 'text-slate-600 bg-white border-slate-200' : 'text-amber-800 bg-amber-50 border-amber-300'}`}
                title="리피트 = 조직도 피더 줄 수. 기계 피더 수가 리피트로 나눠떨어져야 조직이 한 바퀴에 맞아요">
                리피트 {repeatInfo.repeat}피더
                {repeatInfo.machine && (repeatInfo.ok
                  ? ` · ${repeatInfo.machine}F ÷ ${repeatInfo.repeat} = ${repeatInfo.times}번`
                  : ` · ${repeatInfo.machine}F ÷ ${repeatInfo.repeat} → ${repeatInfo.remainder} 남음, 조직이 어긋나요`)}
              </span>
            )}
          </div>

          <div className="border-t border-l border-slate-200 grid grid-cols-12">
            <Th span={1} className="justify-center !px-1">F#</Th>
            <Th span={2}>사용 원사 (Yarn)</Th>
            <Th span={6}>조직 부호 (Dial & Cylinder)</Th>
            <Th span={2} className="justify-center">루프장(L/L)</Th>
            <Th span={1} className="justify-center">삭제</Th>

            {feeders.map((feeder, idx) => (
              <React.Fragment key={idx}>
                <Td span={1} className={`flex items-center justify-center cursor-pointer transition-colors ${selectedFeederIdx === idx ? 'bg-blue-100 ring-2 ring-inset ring-blue-400' : 'bg-slate-50 hover:bg-blue-50'}`} onClick={() => setSelectedFeederIdx(idx)}><span className={`text-[10px] font-mono font-bold ${selectedFeederIdx === idx ? 'text-blue-700' : 'text-slate-500'}`}>{idx + 1}{selectedFeederIdx === idx && ' ◄'}</span></Td>
                {/* 피더 줄 칸도 칸마다 이력 · 사유 (2026-11-30 — 'F2 루프장') */}
                <SpecCell {...specProps(`knitting.feeders.${idx}.yarnSlot`, 2)}>
                  <TSelect value={feeder.yarnSlot || ''} onChange={e => handleFeederChange(idx, 'yarnSlot', e.target.value)} disabled={isFullyLocked} className="pr-5">
                    <option value="">-</option>
                    {yarnRows.map((_, i) => <option key={i + 1} value={String(i + 1)}>Yarn #{i + 1}</option>)}
                  </TSelect>
                </SpecCell>
                <SpecCell {...specProps(`knitting.feeders.${idx}.symbol`, 6)}><TInput value={feeder.symbol || ''} onChange={e => handleFeederChange(idx, 'symbol', e.target.value)} readOnly={isFullyLocked} placeholder="부호 나열" onFocus={() => setSelectedFeederIdx(idx)} className={`text-center font-mono text-sm tracking-widest ${selectedFeederIdx === idx ? 'text-blue-800 bg-blue-50/50' : 'text-slate-800'}`} /></SpecCell>
                <SpecCell {...specProps(`knitting.feeders.${idx}.loopLength`, 2)}><TInput value={feeder.loopLength || ''} onChange={e => handleFeederChange(idx, 'loopLength', e.target.value)} readOnly={isFullyLocked} placeholder="L/L" className="text-center font-mono pr-5" /></SpecCell>
                <Td span={1} className="flex items-center justify-center">
                  {!isFullyLocked && <button onClick={() => removeFeeder(idx)} disabled={feeders.length <= 1} className="p-1 text-slate-400 hover:text-red-500 disabled:opacity-30"><Minus className="w-3 h-3" /></button>}
                </Td>
              </React.Fragment>
            ))}
          </div>
        </div>


        {/* ------------------------------------------- */}
        {/* 4. 염색 & 후가공 Grid */}
        {/* ------------------------------------------- */}
        <h3 className={SECTION_TITLE}><SectionBar temp={isTempMode} /> 염색 및 가공 <SectionEn>Dyeing &amp; Finishing</SectionEn> {!isTempMode && <SpecHint />}</h3>
        {/* 염색 · 후가공 칸 (2026-12-18 칸 배치 — 한 줄에 '이름 | 값' 4쌍, 머리 줄 '염색' · '후가공') */}
        <div className="border-t border-l border-slate-200 grid grid-cols-4 md:grid-cols-8 mb-3">
          <GroupRow>염색</GroupRow>
          <Th>염가공처</Th>
          <SpecCell {...specProps('dyeing.factory', 3)}>
            <div className="flex items-center gap-1 pr-5">
              <TSelect value={sheetInput.dyeing?.factory || ''} onChange={e => handleSectionChange('dyeing', 'factory', e.target.value)} disabled={isFullyLocked}>
                <option value="">-- 선택 --</option>
                {(dyeingFactories || []).map(f => <option key={f} value={f}>{f}</option>)}
              </TSelect>
              {!isFullyLocked && <button type="button" onClick={() => setActiveMasterModal?.({ key: 'dyeingFactories', title: '염가공처 사전 등록 관리', description: '자주 거래하는 염색소 및 후가공 업체를 미리 등록해 관리할 수 있습니다.', icon: Droplets })} className="shrink-0 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 bg-violet-50 border border-violet-200 rounded hover:bg-violet-100">+ 등록</button>}
            </div>
          </SpecCell>
          {/* 염색 방식 · 프리세팅 (2026-11-29) — EZ-TEX 등록으로 생기는 샘플 오더에 그대로 넘어감 */}
          <Th>염색 방식</Th>
          <SpecCell {...specProps('dyeing.dyeMethod', 1)}>
            <TSelect value={sheetInput.dyeing?.dyeMethod || ''} onChange={e => handleSectionChange('dyeing', 'dyeMethod', e.target.value)} disabled={isFullyLocked} className="pr-5">
              <option value="">—</option>
              {SHEET_DYE_METHODS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
            </TSelect>
          </SpecCell>
          <Th>프리세팅</Th>
          <SpecCell {...specProps('dyeing.presetting', 1)}>
            <div className="flex flex-col pr-5">
              <TSelect value={sheetInput.dyeing?.presetting || ''} onChange={e => handleSectionChange('dyeing', 'presetting', e.target.value)} disabled={isFullyLocked}>
                <option value="">—</option>
                {PRESETTING_OPTIONS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
              </TSelect>
              {sheetInput.dyeing?.presetting === 'yes' && (
                <TInput value={sheetInput.dyeing?.presetTemp || ''} onChange={e => handleSectionChange('dyeing', 'presetTemp', e.target.value)} readOnly={isFullyLocked} placeholder="온도 · 조건 (190℃ 40초)" className="border-t border-slate-200" />
              )}
            </div>
          </SpecCell>

          {/* 가공방법은 두 줄 (대표님 요청 2026-11-30 — 한 줄이라 너무 작았음) */}
          <Th>가공방법</Th>
          <SpecCell {...specProps('dyeing.processMethod', 7)} sm={3}><TTextarea value={sheetInput.dyeing?.processMethod || ''} onChange={e => handleSectionChange('dyeing', 'processMethod', e.target.value)} readOnly={isFullyLocked} placeholder="릴렉스 → 텐타 (두 줄 이상 입력 가능)" className="pr-5" /></SpecCell>

          <Th>염색 후 폭</Th>
          <SpecCell {...specProps('dyeing.dyedWidth', 1)}><TInput value={sheetInput.dyeing?.dyedWidth || ''} onChange={e => handleSectionChange('dyeing', 'dyedWidth', e.target.value)} readOnly={isFullyLocked} placeholder="56인치" className="pr-5" /></SpecCell>
          <Th>텐타 기계폭</Th>
          <SpecCell {...specProps('dyeing.tenterWidth', 1)}><TInput value={sheetInput.dyeing?.tenterWidth || ''} onChange={e => handleSectionChange('dyeing', 'tenterWidth', e.target.value)} readOnly={isFullyLocked} placeholder="60인치" className="pr-5" /></SpecCell>
          <Th>텐타 온도</Th>
          <SpecCell {...specProps('dyeing.tenterTemp', 1)}><TInput value={sheetInput.dyeing?.tenterTemp || ''} onChange={e => handleSectionChange('dyeing', 'tenterTemp', e.target.value)} readOnly={isFullyLocked} placeholder="180℃" className="pr-5" /></SpecCell>
          <Th>포속 / 오버피더</Th>
          <SpecCell {...specProps('dyeing.fabricSpeed', 1)}>
            <div className="flex divide-x divide-slate-300 pr-4">
              <TInput value={sheetInput.dyeing?.fabricSpeed || ''} onChange={e => handleSectionChange('dyeing', 'fabricSpeed', e.target.value)} readOnly={isFullyLocked} placeholder="20m/m" className="text-center w-1/2" />
              <TInput value={sheetInput.dyeing?.overFeeder || ''} onChange={e => handleSectionChange('dyeing', 'overFeeder', e.target.value)} readOnly={isFullyLocked} placeholder="+5%" className="text-center w-1/2" />
            </div>
          </SpecCell>

          <Th>염가공 특이사항</Th>
          <SpecCell {...specProps('dyeing.remarks', 7)} sm={3}><TTextarea value={sheetInput.dyeing?.remarks || ''} onChange={e => handleSectionChange('dyeing', 'remarks', e.target.value)} readOnly={isFullyLocked} placeholder="특이사항 메모 (두 줄 이상 입력 가능)..." className="pr-5 !min-h-[64px]" /></SpecCell>

          <GroupRow>후가공</GroupRow>
          <Th>후가공 업체</Th>
          <SpecCell {...specProps('finishing.factory', 1)}><TInput value={sheetInput.finishing?.factory || ''} onChange={e => handleSectionChange('finishing', 'factory', e.target.value)} readOnly={isFullyLocked} placeholder="업체명" className="pr-5" /></SpecCell>
          <Th>후가공 종류</Th>
          <SpecCell {...specProps('finishing.type', 1)}><TInput value={sheetInput.finishing?.type || ''} onChange={e => handleSectionChange('finishing', 'type', e.target.value)} readOnly={isFullyLocked} placeholder="기모, 가공..." className="pr-5" /></SpecCell>
          <Th>후가공 방법</Th>
          <SpecCell {...specProps('finishing.method', 3)}><TInput value={sheetInput.finishing?.method || ''} onChange={e => handleSectionChange('finishing', 'method', e.target.value)} readOnly={isFullyLocked} placeholder="세부방법 기재" className="pr-5" /></SpecCell>
        </div>

        {/* =========================================== */}
        {/* 설계서 탭 끝 */}
        {/* =========================================== */}
        </div>

        {/* =========================================== */}
        {/* 단가 탭 (원가 표 · 원단 MOQ · MCQ — 예전 원단 관리 원가 계산기를 여기로 2026-12-18) */}
        {/* =========================================== */}
        <div style={zoomStyle} className={`${tabCls('cost')} md:[zoom:var(--sheet-zoom)] bg-white rounded-xl border border-slate-200 shadow-sm mx-auto w-full transition-colors flex flex-col px-4 md:px-10 pt-5 pb-6`}>
        <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
          <h3 className={`${SECTION_TITLE} !mb-0`}><SectionBar temp={isTempMode} /> 원가 · 단가 <SectionEn>Cost</SectionEn></h3>
          {isTempMode
            ? <TempMarketToggle sheet={sheetInput} setSheet={setSheetInput} exchangeRates={exchangeRates} />
            : <p className="text-[11px] text-slate-500 font-bold bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">저장하면 원단 관리 · 견적서 원가가 같이 바뀌어요{isLinkedToFabric ? '' : ' (원단이 연결된 뒤부터)'}</p>}
        </div>

        {/* 원가 표 — 맨 위 영업 기준원가 · 왼쪽 바꾸는 칸 · 오른쪽 ① 재료비(보기만 — 원사 · 비율은 '설계서' 탭, 원사 단가는 원사 라이브러리) (2026-12-18 칸 배치)
            왼쪽 칸 아래 원단 MOQ · MCQ · [생지 러닝 아이템] 체크 — 설계서 저장 때 연결된 원단으로 같이 넘어감 (utils/costFields.ITEM_COST_SYNC_KEYS). 인쇄에는 안 나옴 */}
        <CostBreakdownTable
          inputsExtra={
            <div className="print:hidden">
              <FabricLotQtyInputs
                moqYd={sheetInput.costInput?.moqYd}
                mcqYd={sheetInput.costInput?.mcqYd}
                calc={costData}
                onChange={(name, value) => setSheetInput?.(prev => ({ ...prev, costInput: { ...(prev.costInput || {}), [name]: value } }))}
                // 생지 러닝 — 설계서에서만 고름 (가설계서는 없음 · 아이템화된 뒤 잠긴 설계서는 못 바꿈) — 대표님 2026-12-18
                greigeRunning={isTempMode ? undefined : greigeRunningOf(sheetInput.costInput, linkedFabricRow)}
                onToggleGreigeRunning={isTempMode || isFullyLocked ? undefined
                  : (on) => setSheetInput?.(prev => ({ ...prev, costInput: { ...(prev.costInput || {}), greigeRunning: on } }))}
                runningLog={linkedFabricRow?.greigeRunningLog || null}
              />
            </div>
          }
          cost={sheetInput.costInput || {}}
          yarns={sheetInput.yarns}
          calc={costData}
          viewMode={sheetViewMode}
          exchangeRates={exchangeRates}
          yarnSelectOptions={yarnSelectOptions}
          yarnLibrary={yarnLibrary}
          showMaterial="view"
          tempMode={isTempMode}
          compact={true}
          setCost={(fn) => setSheetInput?.(prev => ({ ...prev, costInput: fn(prev.costInput || {}) }))}
          costSettings={costSettings}
          onOpenCostSettings={onOpenCostSettings}
        />

        {/* [가설계서 전용] 영업 견적 시뮬레이션 · 가견적서 — 견적서와 같은 계산 (시장 구분·외관검사/시험성적서 제외·6구간) */}
        {isTempMode && (
          <TempQuotePanel sheet={sheetInput} setSheet={setSheetInput} calc={costData} exchangeRates={exchangeRates} onExport={onExportTempQuote} />
        )}

        {/* 예전 '원가 · 번호 칸 변경 사유' 칸은 없앰 (2026-12-18 대표님 '어차피 저장하고 나가면서 사유를 써야 하니') —
            원가 칸 사유는 저장할 때 '바꾼 칸의 사유' 창에서 한 줄 (SpecReasonDialog '원가 칸', sheetFieldLog.costReasonChanges) */}

        {/* 단가 탭 끝 */}
        </div>

        {/* =========================================== */}
        {/* 정보 탭 (샘플 오더 · 성적서 · FDS · QC · 원단 비고 · TAG · 원단 연동 · 변경 이력) — 가설계서는 없음 */}
        {/* =========================================== */}
        {!isTempMode && (
        <div className={`${tabCls('info')} bg-white rounded-xl border border-slate-200 shadow-sm mx-auto w-full transition-colors flex flex-col px-4 md:px-10 pt-5 pb-6`}>

        {/* 생산 현황 샘플 오더 진행 · 실측 vs 설계 (개발 고도화 3단계 2026-11-24) */}
        {editingSheetId && (
          <SheetSampleOrderPanel sheet={sheetInput} order={sampleOrder} qcDetails={linkedMainDetails} onOpenProductionOrder={onOpenProductionOrder}
            labdipSummary={labdipSummary} />
        )}

        {/* 성적서 · FDS — 아이템화된 설계서 (KOTITI 성적서 · 바이어에게 주는 FDS · 전달 기록 — 2026-12-13) */}
        {editingSheetId && testBag && (
          <SheetTestFdsPanel sheet={sheetInput} calc={costData} fabrics={savedFabrics} designSheets={designSheets} yarnLibrary={yarnLibrary} user={user} testBag={testBag} />
        )}

        {/* 메인 디테일 시트 (QC) — Article 없어도 늘 보임 */}
        <div className="mb-3 rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <FileCheck className="w-4 h-4 text-emerald-600" />
            메인 디테일 시트 (QC)
            <span className="ml-1 text-[10px] font-normal text-slate-500">{sheetInput.articleNo ? `[${sheetInput.articleNo}]` : '(Article 미입력 — 작성 시 지정)'}</span>
          </h3>
          <div className="flex gap-2">
            <button type="button" onClick={openMainDetailForm}
              className="flex items-center gap-1 px-3 py-1 bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-[11px] font-bold rounded shadow-sm active:scale-95 transition-all">
              <Plus className="w-3.5 h-3.5" /> 작성
            </button>
            <button type="button" onClick={() => setMdViewOpen(true)}
              className="flex items-center gap-1 px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-bold rounded transition-colors">
              <FileCheck className="w-3.5 h-3.5" /> 연동 현황 보기
              <span className="ml-0.5 bg-emerald-600 text-white rounded-full px-1.5 text-[10px]">{linkedMainDetails.length}</span>
            </button>
          </div>
        </div>

        {/* 원단 비고 — 원단 관리 목록에 보이는 메모 (저장 때 연결된 원단으로 같이 — utils/costFields fabricRemarks) */}
        <label className="mb-3 flex items-center gap-2 text-[11px] rounded-lg border border-slate-200 bg-white px-3 py-2 print:hidden">
          <span className="font-extrabold text-slate-600 shrink-0" title="원단 관리 목록에 보이는 원단 비고 — 저장하면 연결된 원단에도 같이">원단 비고</span>
          <input type="text" value={sheetInput.fabricRemarks || ''}
            onChange={e => { const v = e.target.value; setSheetInput?.(prev => ({ ...prev, fabricRemarks: v })); }}
            placeholder="원단 특이사항 메모 (예: 효성 크레오라 사용 요청) — 원단 관리 목록에 보여요"
            className="flex-1 min-w-0 bg-white border border-slate-200 rounded-md px-2 py-1 text-xs outline-none focus:ring-2 ring-indigo-200 focus:border-indigo-300" />
        </label>

        {/* TAG · 부가 정보 — SWATCH TAG · 헹거 스티커 (EZ-TEX 원단 정보 관리 TAG 정보 · 부가 정보 — 2026-12-13)
            원단 하나에 한 값: 저장하면 연결된 원단에도 (원단 비고와 같은 방식). 공장 인쇄에는 안 나옴 */}
        {canTag && (
          <div className="mb-3 px-3 py-2 bg-white rounded-lg border border-slate-200 print:hidden">
            <TagInfoFields
              value={sheetInput.tagInfo}
              onChange={(next) => setSheetInput?.(prev => ({ ...prev, tagInfo: next }))}
              options={tagOptions}
              onOpenSettings={onOpenTagSettings}
              fiberBlend={fiberBlend}
              onDownloadSwatch={() => onDownloadSwatch(tagItem())}
              onDownloadHanger={onDownloadHanger ? () => onDownloadHanger(tagItem()) : undefined}
              footnote={sheetInput.linkedFabricId ? '저장하면 연결된 원단에도 같이 들어가요 (원단 관리 · 고객 상담 [TAG 뽑기]가 같은 값).' : '아이템화(원단 등록)하면 원단에도 같이 들어가요. 엑셀은 지금 화면 값으로 받아요.'}
            />
          </div>
        )}

        {/* 원단 리스트 연동 섹션 (가설계서는 정보 탭이 없음 — 원단 연결 불필요) */}
        <div className="mb-3 px-3 py-2 bg-white rounded-lg border border-slate-200">
          <h3 className="text-xs font-extrabold text-slate-800 mb-1.5 flex items-center gap-1.5">
            <LinkIcon className="w-4 h-4 text-blue-600" /> 원단 리스트 연동
          </h3>
          {sheetInput.linkedFabricId ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                ✓ 연결됨: 원단 {(savedFabrics || []).find(f => String(f.id) === String(sheetInput.linkedFabricId))?.article || `ID #${sheetInput.linkedFabricId}`}
              </span>
              <span className="text-[11px] text-slate-500">{isNewFromFabric ? '저장하면 이 원단에 설계서가 연결돼요 — 원단 값은 설계서 값으로 같이 바뀌어요' : '저장하면 원단에도 같이 (Article · 원단명 · 폭 · GSM · 원사 · 원가 · MOQ·MCQ · 원단 비고 · TAG)'}</span>
            </div>
          ) : isDropped ? (
            // Drop된 설계서는 원단 등록·연결 안 함 — 복원한 뒤에 (2026-10-10)
            <p className="text-[11px] font-bold text-rose-600">Drop된 설계서예요. 원단 등록·연결은 맨 위 [복원]을 누른 뒤에 할 수 있어요.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {/* '아이템으로 바로 등록' 새 설계서 — 맨 위 [저장 · 아이템 등록]이 원단 등록까지 */}
              {isNewItem && (
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                  맨 위 [저장 · 아이템 등록]을 누르면 원단 관리 목록에 바로 들어가요 (Article · 원단명 · 폭 · GSM · 원사 100% 필요)
                </span>
              )}
              {/* 설계서 내용으로 새 원단 등록 */}
              {editingSheetId && (
                <button type="button" onClick={async () => {
                  if (!sheetInput?.articleNo?.trim()) {
                    alert('원단을 등록하려면 상단의 [Article 번호]를 반드시 입력해야 합니다.');
                    return;
                  }
                  if (!analysisLeaveOk()) return;
                  if (!window.confirm('입력된 스펙을 바탕으로 새 원단을 원단 장부에 등록하시겠습니까?\n(현재 작성 중인 설계서 내용을 먼저 저장하고, 저장되면 원단을 등록한 뒤 [아이템화] 단계로 전환됩니다)')) return;
                  // 설계서 저장(검증·변경 이력) → 성공했을 때만 그 저장본으로 원단 등록. 실패하면 폼 그대로
                  if (saveSheetAndRegisterFabric) {
                    const onLink = (devReqId, sheetId) => { if (linkAndConfirm) linkAndConfirm(devReqId, sheetId); };
                    if (await saveSheetAndRegisterFabric(user, onLink, { onSavedKeepOpen })) closeModal?.();
                  }
                }} className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 rounded-lg shadow-sm hover:bg-blue-700 active:scale-95 transition-all flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> 원단 리스트에 등록
                </button>
              )}
              {/* 기존 원단에서 연결 */}
              <select onChange={(e) => {
                const fabId = e.target.value;
                if (!fabId) return;
                const fab = (savedFabrics || []).find(f => String(f.id) === fabId);
                if (!fab) return;
                if (window.confirm(`[${fab.article}] 원단의 스펙을 불러와 이 설계서에 덮어씁니다.\n계속하시겠습니까?`)) {
                  // 설계서에 원단 값 일괄 반영 — 스펙 · 원가 칸 · 원단 MOQ·MCQ · 원단 비고 (원단 관리 [설계서 만들기]와 같은 함수 — utils/costFields)
                  if (setSheetInput) setSheetInput(prev => ({ ...prev, ...sheetPatchFromFabric(prev, fab) }));
                } else {
                  e.target.value = '';
                }
              }} className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white focus:ring-2 ring-blue-200 outline-none" defaultValue="">
                <option value="">기존 원단에서 연결...</option>
                {linkableFabrics.map(f => (
                  <option key={f.id} value={f.id}>{f.article || '미등록'} - {f.itemName || '이름없음'}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 변경 이력 — 저장할 때마다 바뀐 칸 · 사유 */}
        {sheetInput.changeHistory && sheetInput.changeHistory.length > 0 && (
          <details className="mb-3 group bg-white border border-slate-200 rounded-lg overflow-hidden cursor-pointer">
            <summary className="px-3 py-1.5 text-xs font-bold text-slate-600 flex items-center justify-between hover:bg-slate-100 transition-colors list-none">
              <span className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-slate-400" /> 과거 변경 이력 열람 (총 {sheetInput.changeHistory.length}건)</span>
              <span className="text-[10px] text-slate-400 bg-white px-2 py-0.5 rounded border">자세히 보기 ▽</span>
            </summary>
            <div className="bg-white border-t border-slate-200 p-4 space-y-4 max-h-60 overflow-y-auto w-full">
              {sheetInput.changeHistory.map((entry, idx) => (
                <div key={idx} className="relative pl-4 border-l-2 border-amber-300">
                  <div className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-amber-400" />
                  <p className="text-[10px] font-bold text-amber-600 mb-1">
                    {new Date(entry.date).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    <HistoryWho entry={entry} />
                  </p>
                  {entry.reason && (
                    <p className="text-[10px] text-slate-600 bg-amber-50 px-2 py-1 flex rounded mb-2 w-wrap">
                      📝 {entry.reasons ? `${historyReasonLabel(entry)}: ` : ''}{entry.reason}
                    </p>
                  )}
                  <div className="space-y-0.5 mt-2 break-all w-wrap">
                    {Object.entries(entry.fields || {}).map(([key, val]) => (
                      <HistoryFieldLine key={key} fieldKey={key} oldValue={val} entry={entry} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}

        <div className="mt-auto flex items-end justify-between pt-3 border-t border-slate-200">
          <div>
            <p className="text-[10px] text-slate-500 mb-1">본 문서는 시스템에 의해 전자 기록됩니다.</p>
            <p className="text-[10px] text-slate-800 font-extrabold flex items-center gap-2">작성자: <span className="underline decoration-slate-300 underline-offset-4">{user?.displayName || '관리자'}</span></p>
          </div>

          {/* 문서 끝 */}
          <div className="w-12 h-12 border-[3px] border-double border-red-500 rounded-full flex items-center justify-center opacity-70 transform -rotate-12">
            <span className="text-[10px] font-black text-red-500 tracking-tighter leading-none text-center">GRUBIG<br />APP.</span>
          </div>
        </div>
        {/* 정보 탭 끝 */}
        </div>
        )}

      {/* === 편직 사양 조직/기종 선택 모달 (칩 나열 대신 클릭→창에서 선택) === */}
      {optionPicker && (
        <ModalBackdrop className="fixed inset-0 z-[140] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={() => setOptionPicker(null)}>
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-extrabold text-slate-800">{optionPicker.title}</h3>
              <button onClick={() => setOptionPicker(null)} className="p-1.5 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-4 overflow-y-auto">
              <div className="flex flex-wrap gap-2">
                {(optionPicker.options || []).length === 0 && (
                  <span className="text-xs text-slate-400">등록된 항목이 없습니다. 아래 [항목 등록/관리]에서 추가하세요.</span>
                )}
                {(optionPicker.options || []).map(opt => {
                  const selected = sheetInput.knitting?.[optionPicker.field] === opt;
                  return (
                    <button key={opt} type="button" onClick={() => { handleSectionChange('knitting', optionPicker.field, opt); setOptionPicker(null); }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${selected ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400 hover:bg-indigo-50'}`}>
                      {opt}{selected && ' ✓'}
                    </button>
                  );
                })}
              </div>
              {optionPicker.allowCustom && (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">기타 직접 입력 (목록에 없을 때)</label>
                  <input type="text" value={sheetInput.knitting?.[optionPicker.field] || ''} onChange={e => handleSectionChange('knitting', optionPicker.field, e.target.value)} placeholder="직접 입력" className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs outline-none focus:ring-2 ring-indigo-200" />
                </div>
              )}
            </div>
            <div className="p-3 border-t border-slate-200 flex justify-between items-center shrink-0">
              <button type="button" onClick={() => { const m = optionPicker.master; setOptionPicker(null); setActiveMasterModal?.(m); }}
                className="text-[11px] font-bold text-violet-600 hover:text-violet-800 flex items-center gap-1"><Plus className="w-3 h-3" /> 항목 등록/관리</button>
              <div className="flex gap-2">
                <button type="button" onClick={() => { handleSectionChange('knitting', optionPicker.field, ''); setOptionPicker(null); }}
                  className="px-3 py-1.5 text-[11px] font-bold text-slate-500 bg-slate-100 rounded-lg hover:bg-slate-200">선택 해제</button>
                <button type="button" onClick={() => setOptionPicker(null)}
                  className="px-3 py-1.5 text-[11px] font-bold text-white bg-slate-800 rounded-lg hover:bg-slate-700">완료</button>
              </div>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* === 메인 디테일 시트 작성 팝업 (공용 컴포넌트 재사용) === */}
      {!isTempMode && (
        <MainDetailFormModal
          isOpen={mdFormOpen}
          onClose={() => setMdFormOpen(false)}
          detailInput={detailInput}
          setDetailInput={setDetailInput}
          editingDetailId={editingDetailId}
          handleDetailChange={handleDetailChange}
          handleTestChange={handleTestChange}
          addTest={addTest}
          removeTest={removeTest}
          handleSaveDetail={handleSaveDetail}
          resetDetailForm={resetDetailForm}
          getBlankDetailInput={getBlankDetailInput}
          savedFabrics={savedFabrics}
          productionOrders={sampleOrder ? [sampleOrder] : []}
        />
      )}

      {/* === 메인 디테일 시트 연동 현황 보기 팝업 === */}
      {mdViewOpen && (
        <ModalBackdrop className="fixed inset-0 z-[130] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={() => setMdViewOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-emerald-600" /> 메인 디테일 시트 연동 현황
                <span className="text-[10px] font-normal text-slate-500">[{sheetInput.articleNo}]</span>
              </h3>
              <button onClick={() => setMdViewOpen(false)} className="p-1.5 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-4 overflow-y-auto flex flex-col gap-2">
              {linkedMainDetails.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  연동된 메인 디테일 시트가 없습니다.<br />
                  <span className="text-[10px]">상단 [작성] 버튼으로 이 Article의 QC 시트를 등록하세요.</span>
                </div>
              ) : linkedMainDetails.map(d => {
                const latestTest = d.tests?.length ? d.tests[d.tests.length - 1] : null;
                const isPass = latestTest?.status === 'Pass';
                const isFail = latestTest?.status === 'Fail';
                return (
                  <div key={d.id} className="flex bg-slate-50/50 items-center p-2 border border-slate-400 shadow-sm gap-3 shrink-0">
                    <div className="w-1.5 self-stretch bg-slate-800" />
                    <div className="w-[120px] shrink-0">
                      <span className="text-[10px] bg-slate-200 text-slate-800 px-1.5 py-0.5 font-bold font-mono">{d.orderNo || '-'}</span>
                      <div className="text-xs font-black text-slate-800 mt-1 truncate">{d.colorInfo || '-'}</div>
                      <div className="text-[10px] font-mono text-slate-500">LOT: {d.lotNo || '-'}</div>
                    </div>
                    <div className="flex-1 border-l border-slate-400 pl-3 min-w-[150px]">
                      <div className="text-[10px] font-bold text-slate-500 mb-0.5">최종 수축 QC (폭 / 장 / 토킹 / GSM)</div>
                      <div className="flex gap-2 text-[10px] font-mono whitespace-nowrap">
                        <span className="text-red-600 font-bold">{latestTest?.shrinkWidth || '-'}</span> /
                        <span className="text-red-600 font-bold">{latestTest?.shrinkLength || '-'}</span> /
                        <span className="text-amber-600 font-bold">{latestTest?.torque || '-'}</span> /
                        <span className="text-blue-600 font-bold">{latestTest?.gsm || '-'}</span>
                      </div>
                    </div>
                    <div className="shrink-0 flex justify-end">
                      {latestTest ? (
                        isPass ? <span className="flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-1 text-[10px] font-bold whitespace-nowrap border border-emerald-300"><CheckCircle2 className="w-3.5 h-3.5" /> PASS <span className="text-[10px] font-normal">({d.tests.length}차)</span></span>
                          : isFail ? <span className="flex items-center gap-1 text-red-700 bg-red-50 px-2 py-1 text-[10px] font-bold whitespace-nowrap border border-red-300"><XCircle className="w-3.5 h-3.5" /> FAIL <span className="text-[10px] font-normal">({d.tests.length}차)</span></span>
                            : <span className="text-[10px] text-slate-400">결과 대기</span>
                      ) : <span className="text-[10px] text-slate-400">테스트 없음</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* === 편직처 기계 현황에서 고르기 (편직 사양 — 2026-11-23) === */}
      {knitPickerOpen && (
        <KnitMachinePickerModal
          knitFactories={knitFactories}
          config={knitConfig}
          knitting={sheetInput.knitting || {}}
          onApply={(fields, link) => {
            Object.entries(fields).forEach(([k, v]) => handleSectionChange('knitting', k, v));
            setSheetInput?.(prev => ({ ...prev, knitLink: link || null }));
          }}
          onClose={() => setKnitPickerOpen(false)}
        />
      )}

      {/* === 기존 설계서 불러오기 창 (정식 · 새 설계서 전용) === */}
      {canLoadDesignSheet && isSheetLoadModalOpen && (
        <SheetTemplatePickerModal
          sheets={designSheets}
          yarnSelectOptions={yarnSelectOptions}
          onPick={(sheet) => onLoadDesignSheet(sheet)}
          onClose={() => setIsSheetLoadModalOpen(false)}
        />
      )}

      {/* === 가설계서 불러오기 모달 (정식 모드 전용) === */}
      {!isTempMode && isTempLoadModalOpen && (
        <ModalBackdrop className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={() => setIsTempLoadModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl p-6 relative max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <button onClick={() => setIsTempLoadModalOpen(false)} className="absolute right-4 top-4 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-extrabold text-slate-800 mb-1 flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-amber-600" /> 가설계서 불러오기
            </h3>
            <p className="text-xs text-slate-500 mb-4">레시피를 선택하면 현재 설계서 폼에 스펙 데이터가 복사됩니다.</p>

            {(tempDesignSheets || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">저장된 가설계서가 없습니다.</div>
            ) : (
              <div className="space-y-2">
                {[...(tempDesignSheets || [])].sort((a,b) => (b.updatedAt||'').localeCompare(a.updatedAt||'')).map(ts => {
                  const promoted = promotedSheetsOfTemp(ts.id, designSheets);
                  return (
                  <button key={ts.id} onClick={() => {
                    if (onLoadTempSheet) {
                      // 이미 정식 설계서로 만든 가설계서면 한 번 더 확인 (2026-11-24) — 그 확인을 했으면 덮어쓰기 확인은 다시 안 물음
                      if (promoted.length && !window.confirm(`"${ts.fabricName || '가설계서'}"는 이미 정식 설계서로 만들었어요.\n· ${promoted.map(sheetShortLabel).join('\n· ')}\n\n그래도 이 설계서에 불러올까요?`)) return;
                      const loaded = onLoadTempSheet(ts, setSheetInput, promoted.length ? { skipConfirm: true } : {});
                      if (loaded !== false) setIsTempLoadModalOpen(false);
                    }
                  }} className="w-full text-left p-3 border border-slate-200 rounded-xl hover:border-amber-400 hover:bg-amber-50/50 transition-colors group">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-sm font-extrabold text-slate-800 group-hover:text-amber-800">
                          {ts.fabricName || '(이름없음)'}
                          {promoted.length > 0 && <span className="ml-1.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1">정식 전환됨</span>}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {ts.buyerName ? `바이어: ${ts.buyerName}` : ''}
                          {ts.buyerName && ts.createdAt ? ' · ' : ''}
                          {ts.createdAt ? new Date(ts.createdAt).toLocaleDateString('ko-KR') : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-indigo-700">
                          {ts.costInput?.gsm || '-'}g / {ts.costInput?.widthCut || '-'}" / {ts.costInput?.widthFull || '-'}"
                        </span>
                      </div>
                    </div>
                  </button>
                  );
                })}
              </div>
            )}
          </div>
        </ModalBackdrop>
      )}

      {/* 설계서 인쇄 시트 — body 직속 포털 (인쇄할 때만 보임) */}
      {printJob && <DesignSheetPrintSheet sheet={printJob.sheet} mode={printJob.mode} yarnNameOf={yarnNameOf} printedAt={todayLocalISO()}
        fiberLabel={fabricFiberBlend(printJob.sheet?.yarns, yarnLibrary).label} />}
    </div>
    {showAnalysisPanel && (
      <SheetAnalysisPanel bag={analysisBag} sheet={sheetInput} canFill={canLoadIntoSheet}
        onApply={(items) => setSheetInput(prev => items.reduce((sh, it) => it.apply(sh), prev))}
        onDraftDirty={setAnalysisDraftDirty}
        onClose={() => setAnalysisPanelOpen(false)} />
    )}
    </div>
  );
};
