import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileSpreadsheet, X, Users, Upload, Download, Droplets,
} from 'lucide-react';

// 🔥 Firebase 모듈 (서비스 레이어 연동)
import { onSnapshot, collection, doc, setDoc, updateDoc, arrayUnion, arrayRemove } from "firebase/firestore";
import { onAuthStateChanged, signOut, signInWithPopup, signInWithEmailAndPassword } from "firebase/auth";
import { db, auth, googleProvider } from '../services/firebase';
import { saveDocument, createDocument, mutateDocument, deleteDocument, saveBatchDocuments, updateYarnCategoryBatch } from '../services/db';

// ⚙️ 공통 상수 & 유틸리티 연동
import { ALLOWED_DOMAIN, DEFAULT_YARN_CATEGORIES, normalizeSheetStage } from '../constants/common';
import { getStepDefs, normalizeCustomSteps } from '../constants/production';
import { DEV_SAMPLE_STOCK_YARNS } from '../constants/devSamplesStock';
import { DEV_SAMPLE_LABDIP_SAMPLES } from '../constants/devSamplesLabdipSample';
import { DEV_SAMPLE_FABRICS, DEV_SAMPLE_YARNS, DEV_SAMPLE_DEV_REQUESTS, DEV_SAMPLE_DESIGN_SHEETS, DEV_SAMPLE_ORDERS, DEV_SAMPLE_LABDIPS, DEV_SAMPLE_DYEING_FACTORIES, DEV_SAMPLE_COUNSELS, DEV_SAMPLE_ANALYSES } from '../constants/devSamples';
import { useXLSX } from '../hooks/useExternalScripts';

// ⚓️ 도메인 로직 훅 연동
import { useFabric } from '../hooks/domains/useFabric';
import { useYarn } from '../hooks/domains/useYarn';
import { useQuotation } from '../hooks/domains/useQuotation';
import { useDevRequest } from '../hooks/domains/useDevRequest';
import { useDesignSheet } from '../hooks/domains/useDesignSheet';
import { useMainDetail } from '../hooks/domains/useMainDetail';
import { useTempDesignSheet } from '../hooks/domains/useTempDesignSheet';
import { useOrder } from '../hooks/domains/useOrder';
import { useCollection } from '../hooks/domains/useCollection';
import { useProformaInvoice } from '../hooks/domains/useProformaInvoice';
import { usePartner } from '../hooks/domains/usePartner';
import { useLabdip } from '../hooks/domains/useLabdip';
import { useStockYarn } from '../hooks/domains/useStockYarn';
import { useLabdipSample } from '../hooks/domains/useLabdipSample';
import { useCounsel } from '../hooks/domains/useCounsel';
import { useSwatchAnalysis } from '../hooks/domains/useSwatchAnalysis';
import { useYarnDyeCalc } from '../hooks/domains/useYarnDyeCalc';
import { useHangerSticker } from '../hooks/domains/useHangerSticker';
import { useKnitFactory } from '../hooks/domains/useKnitFactory';
import { useExcelIO } from '../hooks/domains/useExcelIO';
import { useQuoteExport } from '../hooks/domains/useQuoteExport';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { DEFAULT_EXCHANGE_RATE, rateLabel, sortByArticle, editorNameOf } from '../utils/helpers';
import { resolveCostSettings } from '../utils/costModel';
import { getOpenWork, applyOrderField } from '../utils/orderModel';
import { devChangePlan, liveSheetsOfDev, devItemLabel, devDocAfterItems } from '../utils/devFlowModel';
import { resolveStickerOptions } from '../utils/hangerSticker';
import { isNewItemSheet } from '../utils/sheetSpec';

// 🧩 공통 / 레이아웃 UI 컴포넌트
import { Toast } from '../components/common/Toast';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { Sidebar } from '../components/layout/Sidebar';
import { LoginScreen } from '../components/layout/LoginScreen';
import { MasterDataModal } from '../components/common/MasterDataModal';
import { CategoryModal } from '../components/common/CategoryModal';

// 📄 도메인 뷰 (페이지) 컴포넌트
import { FabricListPage } from '../pages/FabricListPage';
import { YarnLibraryPage } from '../pages/YarnLibraryPage';
import { QuotationWorkspacePage } from '../pages/QuotationWorkspacePage';
import { PDFRenderer } from '../components/quote/PDFRenderer';
import { DesignSheetPage } from '../pages/DesignSheetPage';
import { SpecReasonDialog } from '../components/design-sheet/SpecReasonDialog';
import { DevStatusPage } from '../pages/DevStatusPage';
import { DashboardPage } from '../pages/DashboardPage';
import { StockYarnPage } from '../pages/StockYarnPage';
import { MainDetailPage } from '../pages/MainDetailPage';
import { TempDesignSheetListPage } from '../pages/TempDesignSheetListPage';
import { OrderListPage } from '../pages/OrderListPage';
import { ReportPage } from '../pages/ReportPage';
import { ProductionCalcPage } from '../pages/ProductionCalcPage';
import { HangerStickerPage } from '../pages/HangerStickerPage';
import { KnitFactoryPage } from '../pages/KnitFactoryPage';
import { sameFactoryName, resolveKnitConfig, sheetUsesFactory, orderUsesFactory } from '../utils/knitFactoryModel';
import { geocodeFactory } from '../utils/kakaoMap';
import { CollectionPage } from '../pages/CollectionPage';
import { ProformaInvoicePage } from '../pages/ProformaInvoicePage';
import { PIPrintSheet } from '../components/pi/PIPrintSheet';
import { PISettingsModal } from '../components/pi/PISettingsModal';
import { CostSettingsModal } from '../components/cost/CostSettingsModal';
import { LabdipPage } from '../pages/LabdipPage';
import { CounselPage } from '../pages/CounselPage';
import { useTagInfo } from '../hooks/domains/useTagInfo';
import { StickerSettingsModal } from '../components/sticker/StickerSettingsModal';
import { TagImportModal } from '../components/tag/TagImportModal';
import { TestReportPage } from '../pages/TestReportPage';
import { useTestReport } from '../hooks/domains/useTestReport';
import { LabdipPrintSheet } from '../components/labdip/LabdipPrintSheet';
import { LabdipRequestSheet } from '../components/labdip/LabdipRequestSheet';

// ── [DEV 검증 전용] 가짜 로그인 + 인메모리 데이터 모드 ─────────────────────
// 개발 빌드(import.meta.env.DEV)이고 localStorage('grubig_dev_bypass')==='1'일 때만 활성.
// 프로덕션 빌드(vite build)에선 import.meta.env.DEV===false → 아래 분기 전부 죽은 코드로 제거됨.
// 실제 Firestore/운영 데이터는 일절 건드리지 않음. (켜고 끄려면 새로고침 — 예전과 같음)
const DEV_BYPASS = import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  window.localStorage?.getItem('grubig_dev_bypass') === '1';

// 설계서 한 장 — 예전 'EZ-TEX O/D NO.' 단계(eztex)는 '설계서 작성'으로 읽음 (대표님 결정 2026-11-28 — 설계서 작성에 합침)
//  모든 화면이 이 목록을 보므로 여기서 한 번만. 저장소 값은 그 설계서를 다음에 저장할 때 'draft'로 정리됨
const withSheetStage = (sheet) => {
  const stage = normalizeSheetStage(sheet?.stage);
  return stage === sheet?.stage ? sheet : { ...sheet, stage };
};

const App = () => {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState('loading');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [activeTab, setActiveTab] = useState('home'); // 첫 화면 = 홈 대시보드 (대표님 요청 2026-12-20)
  // 견적서 등 편집 중 변경사항 이탈 가드 (상단 네비 클릭 시 QuotationWorkspacePage가 등록한 가드 통과)
  const navGuardRef = useRef(null);
  const requestSetActiveTab = (tab) => {
    if (tab === activeTab) return; // 지금 화면 메뉴를 다시 누르면 아무것도 안 함 (괜히 '저장할까요?'가 뜨지 않게)
    const go = () => setActiveTab(tab);
    const guard = navGuardRef.current;
    if (guard) guard(go); else go();
  };
  // 공통 환율 (원/$) — 모든 직원이 같이 씀 (2026-10-03 대표님 결정: 예전엔 PC마다 따로라 직원마다 수출 원가·견적이 달랐음)
  //  [2026-10-07 대표님 요청] 내수 환율 · 수출 환율 두 칸 — 내수·수출 일을 오갈 때마다 환율을 바꾸지 않게
  //   · 내수 환율 = settings/general.exchangeRate { value, updatedAt, updatedBy } (예전 '공통 환율' 칸을 그대로 이어 씀)
  //   · 수출 환율 = settings/general.exportExchangeRate { … } — 아직 따로 저장하기 전이면 내수 환율과 같은 값
  //  localStorage는 첫 화면 깜빡임 방지용 캐시 + 아직 공통 값이 저장되기 전(처음 한 번)의 이 PC 값
  //  exchangeRates 객체는 값이 바뀔 때만 새로 만듦 → 원단 원가(calculateCost)가 그 사이엔 다시 계산하지 않음
  const [exchangeRates, setExchangeRates] = useState(() => {
    const domestic = Number(localStorage.getItem('grubig_global_exchange_rate')) || DEFAULT_EXCHANGE_RATE;
    const exportRate = Number(localStorage.getItem('grubig_export_exchange_rate')) || domestic;
    return { domestic, export: exportRate };
  });
  // 칸마다 마지막 변경 { updatedAt, updatedBy } — null이면 아직 공통 저장 전 (수출은 '아직 따로 정하지 않음')
  const [exchangeRatesMeta, setExchangeRatesMeta] = useState({ domestic: null, export: null });

  useEffect(() => {
    localStorage.setItem('grubig_global_exchange_rate', exchangeRates.domestic);
    localStorage.setItem('grubig_export_exchange_rate', exchangeRates.export);
  }, [exchangeRates]);

  const [yarnLibrary, setYarnLibrary] = useState([]);
  const [savedFabrics, setSavedFabrics] = useState([]);
  const [savedQuotes, setSavedQuotes] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_YARN_CATEGORIES);
  const [buyers, setBuyers] = useState([]);
  const [devRequests, setDevRequests] = useState([]);
  const [designSheets, setDesignSheets] = useState([]);
  const [mainDetails, setMainDetails] = useState([]);
  const [tempDesignSheets, setTempDesignSheets] = useState([]);
  const [orders, setOrders] = useState([]);
  const [collections, setCollections] = useState([]);
  const [proformaInvoices, setProformaInvoices] = useState([]);
  const [selectedPIForPrint, setSelectedPIForPrint] = useState(null);
  const [piSettings, setPiSettings] = useState(null);            // PI 은행정보/약관 설정 (settings/general.piSettings)
  const [isPISettingsOpen, setIsPISettingsOpen] = useState(false);
  // 원가 설정 (settings/general.costSettings) — 편직 정액·LOSS 구간·가공 유형·이화학·운임·외관검사·수입 원사 운반비
  //   저장값이 없거나 일부 빠져도 resolveCostSettings가 기본값으로 채움 → 계산·화면은 항상 완전한 설정을 받음
  const [costSettingsRaw, setCostSettingsRaw] = useState(null);
  const costSettings = useMemo(() => resolveCostSettings(costSettingsRaw), [costSettingsRaw]);
  const [isCostSettingsOpen, setIsCostSettingsOpen] = useState(false);
  const [costSettingsFocus, setCostSettingsFocus] = useState(null); // 'importFreight' → 수입 원사 운반비로 스크롤
  // onClick={openCostSettings} 처럼 버튼에 바로 붙이면 클릭 이벤트가 넘어오므로 문자열일 때만 focus로 씀
  const openCostSettings = (focus) => {
    setCostSettingsFocus(typeof focus === 'string' ? focus : null);
    setIsCostSettingsOpen(true);
  };
  const [labdips, setLabdips] = useState([]);
  const [labdipSamples, setLabdipSamples] = useState([]); // LAB-DIP [시료 관리] 재고 (labdipSamples, 2026-12-24 — docs/labdip.md §14)
  const [stockYarns, setStockYarns] = useState([]); // 생산 ▾ 비축사 (stockYarns, 2026-12-20 — docs/dashboard.md)
  const [counsels, setCounsels] = useState([]); // 영업 ▾ 고객 상담 관리 (counsels, 2026-12-13 — docs/counsel.md)
  const [swatchAnalyses, setSwatchAnalyses] = useState([]); // 개발 ▾ 분석표 (swatchAnalyses, 2026-12-20 — docs/dev-flow.md '분석표')
  // 인쇄할 L/D 시트 — labdipModel.buildBuyerSheet(바이어 시트) / buildFactorySheet(공장 의뢰서) 결과
  const [labdipPrint, setLabdipPrint] = useState(null);
  const [yarnDyeCalcs, setYarnDyeCalcs] = useState([]); // 생산 ▾ 계산기 — 저장된 선염 계산 (yarnDyeCalcs)
  const [hangerStickers, setHangerStickers] = useState([]); // 기타 ▾ 헹거 스티커 (hangerStickers)
  const [knitFactories, setKnitFactories] = useState([]);   // 개발 ▾ 편직처 기계 현황 (knitFactories, 2026-11-23)
  // 생산 ▾ 시험성적서 (2026-11-29 — docs/test-report.md): 의뢰 + 성적서 (testReports) · FDS (fabricDataSheets)
  //  · 의뢰자 정보 (settings/general.testRequestSettings, null = 저장 전 → 기본값) · 생산 현황에서 [시험 의뢰서 만들기]로 넘어온 오더 · 컬러
  const [testReports, setTestReports] = useState([]);
  const [fabricDataSheets, setFabricDataSheets] = useState([]);
  const [testRequestSettings, setTestRequestSettings] = useState(null);
  //  FDS 설정 — 주의사항 목록 · LEAD TIME 기본 문구 (settings/general.fdsSettings, null = 저장 전 → 기본 목록 — 2026-12-13)
  const [fdsSettings, setFdsSettings] = useState(null);
  const [pendingTestRequest, setPendingTestRequest] = useState(null);
  // 편직처 기계 종류 · 계열 (settings/general.knitMachineConfig, null = 아직 저장 전 → 기본 목록) · 카카오맵 JavaScript 키 (settings/general.kakaoMapKey)
  const [knitConfigRaw, setKnitConfigRaw] = useState(null);
  const knitConfig = useMemo(() => resolveKnitConfig(knitConfigRaw), [knitConfigRaw]);
  const [kakaoMapKey, setKakaoMapKey] = useState('');
  // 헹거 스티커 설정 — CATEGORY · CARE 목록 (settings/general.hangerStickerOptions, null = 아직 저장 전 → 기본 목록)
  const [hangerStickerOptionsRaw, setHangerStickerOptionsRaw] = useState(null);
  const hangerStickerOptions = useMemo(() => resolveStickerOptions(hangerStickerOptionsRaw), [hangerStickerOptionsRaw]);
  const stickerOptionsRef = useRef(null); // 이어서 저장할 때 최신 설정에 얹기 (화면 state는 다음 그리기까지 옛 값)
  const [partners, setPartners] = useState([]);
  const [partnersLoaded, setPartnersLoaded] = useState(false); // partners 스냅샷 최초 도착 여부 (seed 경쟁 조건 방지)

  // 마스터 데이터 (settings/general에 배열로 저장)
  const [knittingFactories, setKnittingFactories] = useState([]);
  const [dyeingFactories, setDyeingFactories] = useState([]);
  const [machineTypes, setMachineTypes] = useState([]);
  const [structures, setStructures] = useState([]);
  const [yarnSuppliers, setYarnSuppliers] = useState([]); // 원사 업체(공급처) 마스터 — 견적 거래처(partners)와 완전 분리
  // 생산 현황 추가 공정 (settings/general.productionSteps — 대표님이 [공정 추가]로 만든 공정, 2026-10-11)
  const [productionSteps, setProductionSteps] = useState([]);
  const productionStepDefs = useMemo(() => getStepDefs(productionSteps), [productionSteps]);
  const [settingsLoaded, setSettingsLoaded] = useState(false); // settings/general 최초 도착 여부 (원사 업체 seed 경쟁조건 방지)
  const [yarnsLoaded, setYarnsLoaded] = useState(false);       // yarns 스냅샷 최초 도착 여부
  const yarnSuppliersSeededRef = useRef(false);                // 원사 업체 마스터 1회 백필 가드

  const [notification, setNotification] = useState({ show: false, message: '', type: 'success' });
  const [viewMode, setViewMode] = useState('domestic');
  const [yarnFilterCategory, setYarnFilterCategory] = useState('All');
  const [yarnFilterSupplier, setYarnFilterSupplier] = useState('All');
  const [yarnPage, setYarnPage] = useState(0); // 원사 목록 페이지네이션 (0-base)

  const [quoteAuthorFilter, setQuoteAuthorFilter] = useState('All');
  const [quoteBuyerFilter, setQuoteBuyerFilter] = useState('');
  const [quoteDateFilter, setQuoteDateFilter] = useState('');
  const [quoteMarketFilter, setQuoteMarketFilter] = useState('All');

  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isYarnBulkModalOpen, setIsYarnBulkModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isBuyerModalOpen, setIsBuyerModalOpen] = useState(false);
  const [activeMasterModal, setActiveMasterModal] = useState(null);

  const [fabricSearchTerm, setFabricSearchTerm] = useState('');
  const [yarnSearchTerm, setYarnSearchTerm] = useState('');

  const [isDesignSheetModalOpen, setIsDesignSheetModalOpen] = useState(false);
  const [isTempDesignSheetModalOpen, setIsTempDesignSheetModalOpen] = useState(false);

  const printRef = useRef(null);
  const fileInputRef = useRef(null);
  // '의뢰 전체' Drop 중 설계서는 Drop했는데 의뢰까지 못 간 것 (의뢰 id → { ids, orderNos, orderFailed }) — [Drop 처리]를 다시 누를 때 같이 (dropDevWithSheet)
  const allDropRef = useRef(new Map());
  const yarnFileInputRef = useRef(null);
  const isXlsxReady = useXLSX();

  // ── [DEV 검증 전용] 가짜 로그인 + 인메모리 데이터 모드 — DEV_BYPASS (파일 위쪽, 컴포넌트 밖에서 한 번 계산) ──

  useEffect(() => {
    if (DEV_BYPASS) {
      setUser({ email: 'dev@grubig.kr', uid: 'dev-bypass', displayName: 'DEV 검증용' });
      setAuthLoading(false);
      return; // 실제 Firebase 인증 구독 건너뜀
    }
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser && currentUser.email.endsWith(ALLOWED_DOMAIN)) setUser(currentUser);
      else if (currentUser) { alert("접근 불가: grubig.kr 계정이 아닙니다."); signOut(auth); }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => signInWithPopup(auth, googleProvider);
  const handleEmailLogin = async (email, password) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      alert(`로그인 실패: ${err.code || err.message}`);
    }
  };
  const handleLogout = () => signOut(auth);

  useEffect(() => {
    if (!user) return;
    if (DEV_BYPASS) {
      // Firestore 구독 대신 격리 샘플 데이터 주입 (collections는 빈 상태에서 UI로 생성)
      setYarnLibrary(DEV_SAMPLE_YARNS);
      setSavedFabrics(sortByArticle(DEV_SAMPLE_FABRICS));
      setDevRequests(DEV_SAMPLE_DEV_REQUESTS);
      setDesignSheets(DEV_SAMPLE_DESIGN_SHEETS.map(withSheetStage));
      setOrders(DEV_SAMPLE_ORDERS);            // 생산 현황 v8 샘플 (옛 형식 1건 포함)
      setLabdips(DEV_SAMPLE_LABDIPS);          // LAB-DIP 샘플 (예전 기록 1건 포함)
      setCounsels(DEV_SAMPLE_COUNSELS);        // 고객 상담 샘플 (스와치 미발송 · 보냄 · 견적 미완료)
      setSwatchAnalyses(DEV_SAMPLE_ANALYSES);  // 분석표 샘플 (F-26D012 바이어 스와치 · 참고 스와치)
      setDyeingFactories(DEV_SAMPLE_DYEING_FACTORIES);
      setSyncStatus('saved');
      return; // 실제 Firestore 구독 건너뜀
    }
    const unsubSettings = onSnapshot(doc(db, 'settings', 'general'), (docSnap) => {
      setSettingsLoaded(true);
      if (docSnap.exists()) {
        const d = docSnap.data();
        if (d.yarnCategories) setCategories(d.yarnCategories);
        // 모든 마스터 배열은 명시적으로 세팅 (필드 누락 시 [] 폴백 — 이전엔 누락이면 setBuyers 미호출)
        setBuyers(Array.isArray(d.buyers) ? d.buyers : []);
        setKnittingFactories(Array.isArray(d.knittingFactories) ? d.knittingFactories : []);
        setDyeingFactories(Array.isArray(d.dyeingFactories) ? d.dyeingFactories : []);
        setMachineTypes(Array.isArray(d.machineTypes) ? d.machineTypes : []);
        setStructures(Array.isArray(d.structures) ? d.structures : []);
        setYarnSuppliers(Array.isArray(d.yarnSuppliers) ? d.yarnSuppliers : []);
        setPiSettings(d.piSettings || null);                     // PI 은행/약관 설정
        // 생산 현황 추가 공정 — 내용이 같으면 그대로 둠 (다른 설정 칸이 바뀔 때마다 현황표·간트를 다시 계산하지 않게)
        setProductionSteps(prev => {
          const next = normalizeCustomSteps(d.productionSteps);
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
        // 헹거 스티커 CATEGORY · CARE 목록 — 내용이 같으면 그대로 둠
        stickerOptionsRef.current = d.hangerStickerOptions || null;
        setHangerStickerOptionsRaw(prev => {
          const next = d.hangerStickerOptions || null;
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
        // 편직처 기계 종류 · 계열 · 카카오맵 키 (2026-11-23) — 내용이 같으면 그대로 둠
        setKnitConfigRaw(prev => {
          const next = d.knitMachineConfig || null;
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
        setKakaoMapKey(typeof d.kakaoMapKey === 'string' ? d.kakaoMapKey : '');
        // 시험 의뢰서 의뢰자 정보 (2026-11-29) — 내용이 같으면 그대로 둠
        setTestRequestSettings(prev => {
          const next = d.testRequestSettings || null;
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
        // FDS 설정 (2026-12-13) — 내용이 같으면 그대로 둠
        setFdsSettings(prev => {
          const next = d.fdsSettings || null;
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
        // 원가 설정 — 내용이 같으면 그대로 둠 (바이어 추가 등 다른 칸이 바뀔 때마다 새 객체가 되어
        //  원단·원사 목록 전체가 원가를 다시 계산하던 것 방지)
        setCostSettingsRaw(prev => {
          const next = d.costSettings || null;
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
        // 공통 환율 — 저장된 값이 있으면 모든 직원이 그 값을 씀 (없으면 이 PC 값 유지)
        //  내수 환율 = exchangeRate, 수출 환율 = exportExchangeRate (아직 따로 저장 전이면 내수 환율과 같은 값)
        //  값이 같으면 그대로 둠 (바이어 추가 등 다른 칸이 바뀔 때마다 원단 원가를 다시 계산하지 않게)
        const er = d.exchangeRate;
        const xr = d.exportExchangeRate;
        const domSaved = !!er && Number(er.value) > 0;
        const expSaved = !!xr && Number(xr.value) > 0;
        setExchangeRates(prev => {
          const domestic = domSaved ? Number(er.value) : prev.domestic;
          const exportRate = expSaved ? Number(xr.value) : domestic;
          return prev.domestic === domestic && prev.export === exportRate ? prev : { domestic, export: exportRate };
        });
        setExchangeRatesMeta({
          domestic: domSaved ? { updatedAt: er.updatedAt || '', updatedBy: er.updatedBy || '' } : null,
          export: expSaved ? { updatedAt: xr.updatedAt || '', updatedBy: xr.updatedBy || '' } : null,
        });
      } else {
        // 문서가 없을 때만 yarnCategories만 시드 — 마스터 배열은 비워둠 (실제 추가될 때 자동 생성됨)
        // 빈 배열로 시드하면 만약 콘솔 등에서 doc 재삭제 후 이 코드가 다시 돌면 데이터 영구 손실 위험
        setDoc(doc(db, 'settings', 'general'), { yarnCategories: DEFAULT_YARN_CATEGORIES }, { merge: true });
      }
    });
    const unsubYarns = onSnapshot(collection(db, 'yarns'), (snapshot) => {
      setYarnLibrary(snapshot.docs.map(doc => {
        const data = doc.data();
        if (!data.suppliers) return { ...data, suppliers: [{ id: 'sup_legacy', name: data.supplier || '기본업체', currency: data.currency || 'KRW', price: data.price || 0, tariff: data.tariff || 0, freight: data.freight || 0, history: data.history || [], isDefault: true }] };
        return data;
      }));
      setYarnsLoaded(true);
    });
    // 원단 — Article 순서로 정렬해서 둠 (저장소는 등록 번호 순서로 줌 → 원단 관리·컬렉션·견적·PI 등 모든 원단 목록이 섞여 보였음, 2026-10-14)
    const unsubFabrics = onSnapshot(collection(db, 'fabrics'), (snapshot) => setSavedFabrics(sortByArticle(snapshot.docs.map(doc => doc.data()))));
    const unsubQuotes = onSnapshot(collection(db, 'quotes'), (snapshot) => { setSavedQuotes(snapshot.docs.map(doc => doc.data())); setSyncStatus('saved'); });
    const unsubDevReqs = onSnapshot(collection(db, 'devRequests'), (snapshot) => setDevRequests(snapshot.docs.map(doc => doc.data())));
    const unsubDesignSheets = onSnapshot(collection(db, 'designSheets'), (snapshot) => setDesignSheets(snapshot.docs.map(doc => withSheetStage(doc.data()))));
    const unsubMainDetails = onSnapshot(collection(db, 'mainDetails'), (snapshot) => setMainDetails(snapshot.docs.map(doc => doc.data())));
    // 가설계서(레시피) 컬렉션 구독 — 기존 designSheets와 완전 분리
    const unsubTempDesignSheets = onSnapshot(collection(db, 'tempDesignSheets'), (snapshot) => setTempDesignSheets(snapshot.docs.map(doc => doc.data())));
    // 생산 오더 컬렉션 구독
    const unsubOrders = onSnapshot(collection(db, 'orders'), (snapshot) => setOrders(snapshot.docs.map(doc => doc.data())));
    // 영업 컬렉션(아티클 묶음) 구독
    const unsubCollections = onSnapshot(collection(db, 'collections'), (snapshot) => setCollections(snapshot.docs.map(doc => doc.data())));
    // 영업 PI/거래확인서 구독
    const unsubPIs = onSnapshot(collection(db, 'proformaInvoices'), (snapshot) => setProformaInvoices(snapshot.docs.map(doc => doc.data())));
    // Lab-Dip 발송 기록 구독
    const unsubLabdips = onSnapshot(collection(db, 'labdips'), (snapshot) => setLabdips(snapshot.docs.map(doc => doc.data())));
    // 영업 ▾ 고객 상담 관리 (2026-12-13)
    const unsubCounsels = onSnapshot(collection(db, 'counsels'), (snapshot) => setCounsels(snapshot.docs.map(doc => doc.data())));
    // 개발 ▾ 분석표 (2026-12-20)
    const unsubAnalyses = onSnapshot(collection(db, 'swatchAnalyses'), (snapshot) => setSwatchAnalyses(snapshot.docs.map(doc => doc.data())));
    // 거래처(Partner) 구독
    const unsubPartners = onSnapshot(collection(db, 'partners'), (snapshot) => { setPartners(snapshot.docs.map(doc => doc.data())); setPartnersLoaded(true); });
    // 생산 ▾ 계산기 — 저장된 선염 계산 구독
    const unsubYarnDyeCalcs = onSnapshot(collection(db, 'yarnDyeCalcs'), (snapshot) => setYarnDyeCalcs(snapshot.docs.map(doc => doc.data())));
    // 기타 ▾ 헹거 스티커 구독
    const unsubHangerStickers = onSnapshot(collection(db, 'hangerStickers'), (snapshot) => setHangerStickers(snapshot.docs.map(doc => doc.data())));
    // 개발 ▾ 편직처 기계 현황 (2026-11-23)
    const unsubKnitFactories = onSnapshot(collection(db, 'knitFactories'), (snapshot) => setKnitFactories(snapshot.docs.map(doc => doc.data())));
    // 생산 ▾ 시험성적서 · FDS (2026-11-29)
    const unsubTestReports = onSnapshot(collection(db, 'testReports'), (snapshot) => setTestReports(snapshot.docs.map(doc => doc.data())));
    const unsubFds = onSnapshot(collection(db, 'fabricDataSheets'), (snapshot) => setFabricDataSheets(snapshot.docs.map(doc => doc.data())));
    return () => { unsubSettings(); unsubYarns(); unsubFabrics(); unsubQuotes(); unsubDevReqs(); unsubDesignSheets(); unsubMainDetails(); unsubTempDesignSheets(); unsubOrders(); unsubCollections(); unsubPIs(); unsubLabdips(); unsubCounsels(); unsubAnalyses(); unsubPartners(); unsubYarnDyeCalcs(); unsubHangerStickers(); unsubKnitFactories(); unsubTestReports(); unsubFds(); };
  }, [user]);

  // 생산 ▾ 비축사 구독 (2026-12-20 — 따로 구독 · DEV 는 샘플)
  useEffect(() => {
    if (!user) return undefined;
    if (DEV_BYPASS) {
      setStockYarns(DEV_SAMPLE_STOCK_YARNS);
      return undefined;
    }
    return onSnapshot(collection(db, 'stockYarns'), (snapshot) => setStockYarns(snapshot.docs.map(d => d.data())));
  }, [user]);

  // LAB-DIP 시료 재고 구독 (2026-12-24 — 따로 구독 · DEV 는 샘플)
  useEffect(() => {
    if (!user) return undefined;
    if (DEV_BYPASS) {
      setLabdipSamples(DEV_SAMPLE_LABDIP_SAMPLES);
      return undefined;
    }
    return onSnapshot(collection(db, 'labdipSamples'), (snapshot) => setLabdipSamples(snapshot.docs.map(d => d.data())));
  }, [user]);

  // 원사 검색/필터가 바뀌면 목록을 1페이지로 되돌림
  useEffect(() => { setYarnPage(0); }, [yarnSearchTerm, yarnFilterCategory, yarnFilterSupplier]);

  // 원사 업체(공급처) 마스터 최초 1회 백필: 기존 원사들에 쓰인 공급처 이름을 마스터가 비어있을 때만 자동 등록
  useEffect(() => {
    if (DEV_BYPASS) return;
    if (yarnSuppliersSeededRef.current) return;
    if (!settingsLoaded || !yarnsLoaded) return;          // 두 스냅샷 모두 도착 후에만 판단 (race 방지)
    yarnSuppliersSeededRef.current = true;                // 세션당 1회만 시도
    if ((yarnSuppliers || []).length > 0) return;         // 이미 관리 목록이 있으면 건드리지 않음
    const names = new Set();
    (yarnLibrary || []).forEach(y => (y.suppliers || []).forEach(s => {
      const u = String(s.name || '').trim().toUpperCase();
      if (u) names.add(u);
    }));
    const toSeed = [...names];
    if (toSeed.length === 0) return;
    setDoc(doc(db, 'settings', 'general'), { yarnSuppliers: arrayUnion(...toSeed) }, { merge: true })
      .catch(e => console.error('원사 업체 자동등록 실패', e));
  }, [settingsLoaded, yarnsLoaded, yarnSuppliers, yarnLibrary]);

  // DEV 우회 시 Firestore 대신 로컬 state만 갱신하기 위한 컬렉션명 → setter 매핑
  const DEV_LOCAL_SETTERS = {
    collections: setCollections, yarns: setYarnLibrary,
    // 원단은 DEV에서도 Article 순서 유지 (실제 구독과 같게)
    fabrics: (update) => setSavedFabrics(prev => sortByArticle(typeof update === 'function' ? update(prev) : update)),
    quotes: setSavedQuotes, devRequests: setDevRequests, designSheets: setDesignSheets,
    mainDetails: setMainDetails, tempDesignSheets: setTempDesignSheets, orders: setOrders,
    proformaInvoices: setProformaInvoices, labdips: setLabdips, counsels: setCounsels, partners: setPartners,
    swatchAnalyses: setSwatchAnalyses,
    stockYarns: setStockYarns, labdipSamples: setLabdipSamples,
    yarnDyeCalcs: setYarnDyeCalcs, hangerStickers: setHangerStickers, knitFactories: setKnitFactories,
    testReports: setTestReports, fabricDataSheets: setFabricDataSheets,
  };
  const saveDocToCloud = async (colName, item) => {
    if (DEV_BYPASS) {
      const setter = DEV_LOCAL_SETTERS[colName];
      if (setter) setter(prev => [...prev.filter(x => String(x.id) !== String(item.id)), item]);
      setSyncStatus('saved');
      return true;
    }
    // 성공 시 true / 실패 시 false 반환 — 호출자가 저장 성공 여부에 따라 후처리(폼 리셋·모달 닫기 등)를 분기할 수 있도록 함
    setSyncStatus('syncing');
    try { await saveDocument(colName, item); setSyncStatus('saved'); return true; }
    catch (e) { setSyncStatus('error'); showToast(`저장 실패: ${e?.message || '네트워크 오류'}`, "error"); return false; }
  };
  // 새 문서 만들기 — 같은 id가 이미 있으면 만들지 않고 'exists' (두 PC가 같은 L/D NO.로 동시에 저장할 때). 성공 true / 실패 false
  const createDocInCloud = async (colName, item) => {
    if (DEV_BYPASS) return saveDocToCloud(colName, item);
    setSyncStatus('syncing');
    try {
      const created = await createDocument(colName, item);
      setSyncStatus('saved');
      return created ? true : 'exists';
    } catch (e) {
      setSyncStatus('error');
      showToast(`저장 실패: ${e?.message || '네트워크 오류'}`, "error");
      return false;
    }
  };
  // 저장소의 지금 문서를 읽어서 고치기 (두 사람이 동시에 적어도 한쪽이 안 사라짐 — LAB-DIP 시료 재고). change는 db.mutateDocument 설명대로. 성공 true / 실패 false
  const mutateDocInCloud = async (colName, id, change) => {
    if (DEV_BYPASS) {
      const setter = DEV_LOCAL_SETTERS[colName];
      if (setter) setter(prev => {
        const next = change(prev.find(x => String(x.id) === String(id)) || null);
        if (next === undefined) return prev;
        const others = prev.filter(x => String(x.id) !== String(id));
        return next === null ? others : [...others, { ...next, id: String(id) }];
      });
      setSyncStatus('saved');
      return true;
    }
    setSyncStatus('syncing');
    try {
      const changed = await mutateDocument(colName, id, change);
      setSyncStatus('saved');
      if (!changed) showToast('다른 사람이 먼저 지운 기록이에요.', 'error');
      return changed;
    } catch (e) {
      setSyncStatus('error');
      showToast(`저장 실패: ${e?.message || '네트워크 오류'}`, "error");
      return false;
    }
  };
  // 성공 시 true / 실패 시 false 반환 — 호출자가 삭제 성공 여부에 따라 후처리(성공 토스트 등)를 분기할 수 있도록 함
  const deleteDocFromCloud = async (colName, id) => {
    if (DEV_BYPASS) {
      const setter = DEV_LOCAL_SETTERS[colName];
      if (setter) setter(prev => prev.filter(x => String(x.id) !== String(id)));
      setSyncStatus('saved');
      return true;
    }
    setSyncStatus('syncing');
    try { await deleteDocument(colName, id); setSyncStatus('saved'); return true; }
    catch { setSyncStatus('error'); showToast("삭제 실패", "error"); return false; }
  };
  // 일괄 저장: 성공 true / 실패 false 반환 (호출자가 후처리 분기 가능)
  const saveBatchToCloud = async (colName, items) => {
    if (DEV_BYPASS) {
      // DEV 우회: 실제 Firestore 대신 로컬 state만 (id 같은 문서는 교체)
      const setter = DEV_LOCAL_SETTERS[colName];
      const ids = new Set((items || []).map(x => String(x.id)));
      if (setter) setter(prev => [...prev.filter(x => !ids.has(String(x.id))), ...items]);
      setSyncStatus('saved');
      return true;
    }
    setSyncStatus('syncing');
    try {
      await saveBatchDocuments(colName, items);
      setSyncStatus('saved');
      return true;
    } catch (e) {
      setSyncStatus('error');
      showToast(`일괄 저장 실패: ${e.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };

  const showToast = (message, type = 'success') => { setNotification({ show: true, message, type }); setTimeout(() => setNotification(prev => ({ ...prev, show: false })), 3000); };

  // settings/general 의 목록 필드 쓰기 (원사 분류·바이어·편직처·염색처·기종·조직·원사 업체)
  //  op: { set: [...] } 통째로 바꾸기 / { add: [...] } 원자적 추가 / { remove: [...] } 원자적 제거
  //  DEV(로그인 우회)에서는 실제 Firestore 대신 화면 state만 바꿈 — 예전엔 이 목록들이 DEV에서도 실제 DB에 써져서
  //  DEV 기본 분류로 실제 분류 목록 전체가 덮일 수 있었음
  const DEV_SETTINGS_LIST_SETTERS = {
    yarnCategories: setCategories, buyers: setBuyers, knittingFactories: setKnittingFactories,
    dyeingFactories: setDyeingFactories, machineTypes: setMachineTypes, structures: setStructures,
    yarnSuppliers: setYarnSuppliers,
  };
  const writeSettingsList = async (field, op) => {
    if (DEV_BYPASS) {
      const setter = DEV_SETTINGS_LIST_SETTERS[field];
      if (setter) setter(prev => {
        const cur = Array.isArray(prev) ? prev : [];
        if (op.set) return [...op.set];
        if (op.add) return [...new Set([...cur, ...op.add])];
        if (op.remove) return cur.filter(x => !op.remove.includes(x));
        return cur;
      });
      return;
    }
    const value = op.set ? op.set : op.add ? arrayUnion(...op.add) : arrayRemove(...op.remove);
    await setDoc(doc(db, 'settings', 'general'), { [field]: value }, { merge: true });
  };
  // 원사 분류 일괄 변경 (yarns 문서 여러 개) — DEV에서는 화면 state만
  const updateYarnCategories = async (yarns, newCategory) => {
    if (DEV_BYPASS) {
      const ids = new Set((yarns || []).map(y => String(y.id)));
      setYarnLibrary(prev => prev.map(y => (ids.has(String(y.id)) ? { ...y, category: newCategory } : y)));
      return { success: ids.size, failed: [], totalAttempted: ids.size };
    }
    return updateYarnCategoryBatch(yarns, newCategory);
  };

  // 마스터 데이터 등록/삭제 공용 함수 (settings/general 문서의 배열 필드)
  // arrayUnion/arrayRemove 원자 연산 사용 — 로컬 state에 의존하지 않아 race/오버라이트 안전
  const addMasterItem = async (field, name) => {
    const trimmed = String(name).trim();
    if (!trimmed) { showToast('이름을 입력해주세요.', 'error'); return false; }
    const currentMap = { buyers, knittingFactories, dyeingFactories, machineTypes, structures, yarnSuppliers };
    const current = currentMap[field] || [];
    if (current.includes(trimmed)) { showToast('이미 등록된 항목입니다.', 'error'); return false; }
    try {
      await writeSettingsList(field, { add: [trimmed] });
      showToast(`'${trimmed}' 등록 완료`, 'success');
      return true;
    } catch (e) {
      showToast(`등록 실패: ${e.message}`, 'error');
      return false;
    }
  };
  const removeMasterItem = async (field, name) => {
    try {
      await writeSettingsList(field, { remove: [name] });
      showToast(`'${name}' 삭제됨`, 'success');
    } catch (e) {
      showToast(`삭제 실패: ${e.message}`, 'error');
    }
  };

  // ⚓️ 생산 오더(스케줄) 훅 — v8 엑셀형 현황표 (칸 단위 즉시 저장, 레거시 오더 자동 변환)
  //  설계서 훅보다 먼저: 설계서 EZ-TEX 등록·아이템화·Drop 이 생산 현황 샘플 오더를 같이 바꾸도록 (sampleOrderLink)
  const {
    orders: productionOrders,
    drafts: productionDrafts,
    orderActions,
    sheetOrderLink,
  } = useOrder(orders, saveDocToCloud, deleteDocFromCloud, showToast, user, productionStepDefs);

  // ⚓️ 커스텀 도메인 훅 사용
  //  (원단 고치기는 설계서 창 하나 — 2026-12-18 원가 계산기 · 원단 → 설계서 역동기화 없앰. 설계서 저장이 원단 · 샘플 오더로 넘김)
  const {
    expandedFabricId, setExpandedFabricId,
    handleDeleteFabric, calculateCost, calculateCostAtQty
  } = useFabric(
    yarnLibrary, savedFabrics, designSheets, saveDocToCloud, deleteDocFromCloud, setSyncStatus, showToast, exchangeRates, savedQuotes, costSettings
  );

  const {
    yarnInput, setYarnInput, editingYarnId,
    handleSaveYarn, handleEditYarn, handleDeleteYarn, resetYarnForm,
    handleAddSupplier, handleRemoveSupplier, handleSupplierChange, handleDeleteHistoryItem
  } = useYarn(yarnLibrary, savedFabrics, saveDocToCloud, deleteDocFromCloud, showToast, designSheets, costSettings, tempDesignSheets);

  const {
    quoteInput, setQuoteInput, handleQuoteSettingChange, handleRecalcQuote, createQuoteItem,
    handleQuoteMarginChange, handleBulkMarginRateChange, handleQuoteItemMarginChange,
    handleToggleShownTier, handleResetTierDefaults, handleQuoteExcludeChange,
    handleAddFabricToQuote, handleGridPaste,
    handleRemoveItemFromQuote, handleRemoveItemsFromQuote,
    handleCopyToCustom, handleAddCustomFabric, handleCustomItemChange, handleRemoveCustomItems, handleCustomExcludeChange,
    previewRunningRow, handleSaveRunningRow, handleReleaseRunningRow,
    previewSmallLotRow, handleSaveSmallLotRow, handleReleaseSmallLotRow,
    handleNewQuote, handleSaveQuote, handleDeleteQuote, handleDuplicateQuote
  } = useQuotation(savedFabrics, calculateCost, saveDocToCloud, deleteDocFromCloud, showToast, user, exchangeRates, calculateCostAtQty);

  // ⚓️ 설계서 시스템 훅
  const {
    devInput, editingDevId,
    handleDevChange, handleSpecChange,
    handleSaveDevRequest, handleEditDevRequest, handleDeleteDevRequest,
    resetDevForm, generateDevOrderNo, createDesignSheetFromDev,
    updateDevStatus, linkAndConfirm, getBlankDevInput,
    dropDevRequest
  } = useDevRequest(devRequests, saveDocToCloud, deleteDocFromCloud, showToast, designSheets, savedQuotes);

  // 아이템화 시 원단 자동 등록용 함수
  // 설계서 아이템화 → 원단 저장. 저장 성공 여부(true/false)를 돌려줘야 설계서가 '없는 원단'에 연결되지 않음
  const saveFabricFromSheet = (fabricData) => saveDocToCloud('fabrics', fabricData);

  // 생산 ▾ 시험성적서 — 의뢰 · 성적서 저장 + 생산 현황 컬러 '시험성적서' 기록 · FDS 저장 (2026-11-29)
  const testReportHook = useTestReport({ saveDocToCloud, deleteDocFromCloud, showToast, user, orderActions, orders: productionOrders });
  // 생산 현황 컬러 '시험성적서' 창 [시험 의뢰서 만들기] → 시험성적서 화면으로 (그 오더 · 컬러로 의뢰서 창)
  //  testTrack: 누른 줄 (KC = 'testReport' · GB = 'testReportGb' — 2026-12-20 엑셀 정리표 2차, 의뢰서 시험 기준이 그 줄로)
  const openTestRequestFromOrder = (order, color, testTrack = '') => {
    if (!order?.id) return;
    setPendingTestRequest({ orderId: order.id, colorIds: color?.id ? [color.id] : [], testTrack, nonce: Date.now() });
    setActiveTab('testReport');
  };

  // 설계서 ↔ 생산 현황 샘플 오더 (대표님 요청 2026-10-10 — '설계서 진행 = 샘플 → 생산 현황에서 메인·샘플 모두 관리')
  //  EZ-TEX O/D NO. 등록 → 샘플 오더 만들기·연결 / 아이템화 → article# 연결 + 완료 / Drop → 완료 / 복원 → 진행중 / 삭제 → 연결만 풂
  const sheetOrderOf = (sheetId) => productionOrders.find(o => o.linkedSheetId && String(o.linkedSheetId) === String(sheetId)) || null;
  const sheetExists = (id) => (designSheets || []).some(s => s.id === id);
  const sampleOrderLink = {
    checkEztexConflict: (sheet, eztexNo) => sheetOrderLink.checkEztexConflict(sheet, eztexNo, { sheetExists }),
    onEztexRegistered: (sheet, prevEztexNo) => sheetOrderLink.linkSampleOrderFromSheet(sheet, {
      buyerName: (devRequests || []).find(d => d.id === sheet.devRequestId)?.buyerName || '',
      prevEztexNo,
      sheetExists,
    }),
    onArticled: (sheet, fabric) => sheetOrderLink.markSheetOrderArticled(sheet.id, fabric),
    // 설계서 → 샘플 오더 article# · detail · 폭 · GSM (대표님 결정 2026-12-03 — 설계서가 기준, 생산 현황 칸은 잠김)
    onSheetFields: (sheet) => sheetOrderLink.syncFromSheet(sheet),
    onDropped: (sheet) => sheetOrderLink.closeSheetOrderOnDrop(sheet.id),
    onRestored: (sheet) => sheetOrderLink.reopenSheetOrder(sheet.id),
    onDeleted: (sheetId) => sheetOrderLink.unlinkSheetOrder(sheetId),
    getOrderNumber: (sheetId) => sheetOrderOf(sheetId)?.orderNumber || '',
    // 단계 이동·아이템화 확인 창용 — 오더 상태와 아직 끝나지 않은 공정
    getOrderInfo: (sheetId) => {
      const o = sheetOrderOf(sheetId);
      return o ? { orderNumber: o.orderNumber, status: o.status, openWork: getOpenWork(o, productionStepDefs) } : null;
    },
  };

  const {
    sheetInput, setSheetInput, editingSheetId,
    handleSheetChange, handleSectionChange,
    handleSheetYarnChange, handleCostInputChange,
    handleSaveSheet, handleEditSheet, handleDeleteSheet,
    resetSheetForm, setStage, registerEztexOrderNo, syncEztexFromOrder,
    linkSheetToDevRequest, unlinkSheetFromDevRequest,
    getDesignCost, initFromDevRequest, initFromOrder, dropDesignSheet, restoreFromDrop,
    loadSheetAsTemplate, applyDevDeadlineToSheet, startSheetFromFabric, startItemSheet,
    saveSheetAndRegisterFabric, getBlankSheetInput,
    specReasonAsk, answerSpecReasons
  } = useDesignSheet(designSheets, savedFabrics, yarnLibrary, saveDocToCloud, deleteDocFromCloud, showToast, calculateCost, exchangeRates, saveFabricFromSheet, devRequests, sampleOrderLink, costSettings);

  // 개발 의뢰 수정 저장 → 연결된 설계서 · 생산 현황 샘플 오더도 바꿀지 묻기 (개발 고도화 2026-11-24)
  //  예전엔 바이어가 샘플 납기를 바꿔 의뢰를 고쳐도 설계서 납기 · 샘플 오더 납기 · 바이어는 옛 값 그대로였음
  //  바뀌는 칸: 샘플 납기 → 설계서 납기 · 샘플 오더 납기(완료된 오더 빼고) / 바이어 → 샘플 오더 바이어 (utils/devFlowModel.devChangePlan)
  //  자동으로 바꾸지 않고 한 번 물어봄 (대표님 결정 — 설계서·오더에 따로 정한 날짜가 있을 수 있어서)
  //  의뢰 저장이 끝나면 바로 돌려줘서 의뢰 창을 먼저 닫고, 연결된 곳 묻기 · 저장은 그다음 (디버깅 2026-11-24 — 예전엔 창이 빈 '새 의뢰'
  //  양식으로 남은 채 설계서 · 오더 저장을 기다렸고, 그사이 [저장]을 또 누르면 '바이어명' 오류가 났음)
  const handleSaveDevRequestSynced = async (u) => {
    const before = editingDevId ? (devRequests || []).find(d => d.id === editingDevId) || null : null;
    const after = devInput;
    const ok = await handleSaveDevRequest(u);
    if (ok && before) setTimeout(() => { syncLinkedAfterDevEdit(before, after); }, 0);
    return ok;
  };
  //  아이템이 여럿인 의뢰 (2026-12-18 '1 개발넘버로 2아이템'): 아이템마다 설계서 · 샘플 오더 줄을 한 창에 같이 물어봄
  const syncLinkedAfterDevEdit = async (before, after) => {
    const items = liveSheetsOfDev(before, designSheets).map(s => ({ sheet: s, order: sheetOrderOf(s.id) }));
    const plan = devChangePlan({ before, after, items });
    if (!plan.length) return;
    const lines = plan.map(p => `· ${p.label}: ${p.from || '(빈 칸)'} → ${p.to}`).join('\n');
    if (!window.confirm(`의뢰를 고쳤어요. 연결된 곳도 같이 바꿀까요?\n\n${lines}\n\n[취소]를 누르면 의뢰만 바뀌어요.`)) return;
    const done = [];
    const failed = [];
    for (const p of plan.filter(x => x.target === 'sheet' && x.field === 'deadline')) {
      if (await applyDevDeadlineToSheet(p.sheetId, p.to)) done.push(p.label); else failed.push(p.label);
    }
    //  샘플 오더는 오더마다 한 번에 (납기 · 바이어)
    const orderIds = [...new Set(plan.filter(x => x.target === 'order').map(x => x.orderId))];
    for (const oid of orderIds) {
      const order = items.find(it => it.order?.id === oid)?.order;
      const orderPlan = plan.filter(x => x.target === 'order' && x.orderId === oid);
      if (!order || !orderPlan.length) continue;
      const saved = await orderActions.updateOrder(order.id, (o) => orderPlan.reduce((acc, p) => applyOrderField(acc, p.field, p.to), o), { note: '개발 의뢰 수정' });
      if (saved === false) failed.push(`샘플 오더(${order.orderNumber})`); else done.push(`샘플 오더(${order.orderNumber})`);
    }
    if (failed.length) showToast(`의뢰는 저장했지만 ${failed.join(' · ')}는 바꾸지 못했어요. 그 화면에서 직접 고쳐 주세요.`, 'error');
    else if (done.length) showToast(`의뢰와 같이 ${done.join(' · ')}도 바꿨어요.`, 'success');
  };

  // 납기 연장 (대표님 요청 2026-11-28 '지연됐을 경우 연장 — 간단한 사유를 적고 납기를 지연시켜서 관리')
  //  개발/설계 현황 [연장] 창 → { kind: 'analysis'|'sample', from, to, reason, main, targets: ['dev','sheet','order'] }
  //  · 의뢰: 고른 납기(분석 마감 / 샘플 납기)를 새 날짜로 + 연장 기록(deadlineExtensions) — 의뢰가 있으면 기록은 늘 의뢰에
  //  · 설계서: 납기 + 변경 이력 '납기 연장: 사유' (의뢰가 없는 자체개발이면 기록도 설계서에)
  //  · 생산 현황 샘플 오더: 오더 납기(finalDueDate) + 변경 이력 '납기 연장: 사유' (공정별 가납기는 그대로)
  //  차례 (리팩토링 2026-11-29 — 예전엔 기록을 먼저 남겨서, 줄 납기 저장이 실패해도 '연장 1회'가 남고 창이 닫혔음):
  //   ① main(줄에 보이는 납기를 가진 곳)을 먼저 — 안 되면 아무것도 안 남기고 창은 그대로
  //   ② 기록 (main 과 같은 문서면 ①에서 같이) ③ 같이 미룰 곳 — 일부 실패하면 알림
  //  의뢰에 기록만 남길 때(의뢰 날짜는 안 바꿈)는 updatedAt 을 안 바꿈 — 예전 의뢰의 'N일째' · 회신 대기가 0일로 돌아가지 않게
  //  반환: main 까지 저장했으면 true
  const extendDevDeadline = async (row, { kind, from, to, reason, main = '', targets = [] }) => {
    if (!row || !to || !reason) return false;
    const at = new Date().toISOString();
    const by = user?.displayName || user?.email || '';
    //  itemSheetId: 아이템이 여럿인 의뢰의 줄에서 연장했으면 그 아이템 — 다른 아이템 줄에 '연장 N회'가 잘못 안 붙게 (2026-12-18)
    const entry = { kind, from: from || '', to, reason, by, at, targets, ...(row.item && row.sheet?.id ? { itemSheetId: row.sheet.id } : {}) };
    const note = `납기 연장: ${reason}`;
    const dev = row.dev ? (devRequests || []).find(d => d.id === row.dev.id) || row.dev : null;
    const sheet = row.sheet ? (designSheets || []).find(s => s.id === row.sheet.id) || row.sheet : null;
    // 줄에 보이는 그 오더 (id 로 — 같은 설계서에 오더가 둘 있어도 화면의 오더가 바뀜)
    const order = row.kind === 'prod'
      ? ((productionOrders || []).find(o => row.order?.id && o.id === row.order.id) || (sheet ? sheetOrderOf(sheet.id) : null))
      : null;
    const mainKey = main || targets[0] || '';
    const logOn = dev ? 'dev' : (sheet ? 'sheet' : '');
    if (!logOn || !targets.includes(mainKey)) return false;
    const want = new Set(targets);
    const devLabel = kind === 'analysis' ? '의뢰 분석 마감' : '의뢰 샘플 납기';
    const fail = (msg) => { showToast(msg || '납기를 연장하지 못했어요. 다시 시도해 주세요.', 'error'); return false; };

    const saveDev = async ({ date, log }) => {
      const field = kind === 'analysis' ? 'analysisDeadline' : 'sampleDeadline';
      const ok = await saveDocToCloud('devRequests', {
        ...dev,
        ...(date ? { targetSpec: { ...(dev.targetSpec || {}), [field]: to }, updatedAt: at } : {}),
        ...(log ? { deadlineExtensions: [...(dev.deadlineExtensions || []), entry] } : {}),
      });
      return ok !== false;
    };
    const saveSheet = ({ date, log }) => applyDevDeadlineToSheet(sheet.id, date ? to : null, { reason: note, by, extension: log ? entry : null });
    const saveOrder = async () => (await orderActions.updateOrder(order.id, (o) => applyOrderField(o, 'finalDueDate', to), { note })) !== false;

    const done = [];
    const failed = [];
    const finished = new Set();   // 날짜까지 바꾼 곳
    let logged = false;

    // ① main
    if (mainKey === 'order') {
      if (!order) return fail('생산 현황 샘플 오더를 찾지 못했어요. 생산 현황에서 직접 고쳐 주세요.');
      if (!(await saveOrder())) return fail();
      done.push(`샘플 오더(${order.orderNumber}) 납기`);
    } else if (mainKey === 'sheet') {
      if (!sheet) return fail();
      if (!(await saveSheet({ date: true, log: logOn === 'sheet' }))) return fail();
      logged = logOn === 'sheet';
      done.push('설계서 납기');
    } else if (mainKey === 'dev') {
      if (!dev) return fail();
      if (!(await saveDev({ date: true, log: true }))) return fail();
      logged = true;
      done.push(devLabel);
    } else {
      return fail();
    }
    finished.add(mainKey);

    // ② 기록 (같이 미룰 곳이 기록 문서면 날짜도 같이)
    if (!logged) {
      const withDate = want.has(logOn) && !finished.has(logOn);
      const ok = logOn === 'dev' ? await saveDev({ date: withDate, log: true }) : await saveSheet({ date: withDate, log: true });
      if (ok) {
        if (withDate) { finished.add(logOn); done.push(logOn === 'dev' ? devLabel : '설계서 납기'); }
      } else {
        failed.push(withDate ? (logOn === 'dev' ? devLabel : '설계서 납기') : '연장 기록');
        if (withDate) finished.add(logOn);   // 아래에서 다시 시도하지 않음
      }
    }

    // ③ 같이 미룰 곳
    if (want.has('sheet') && !finished.has('sheet') && sheet) {
      if (await saveSheet({ date: true, log: false })) done.push('설계서 납기'); else failed.push('설계서 납기');
    }
    if (want.has('order') && !finished.has('order')) {
      if (order && await saveOrder()) done.push(`샘플 오더(${order.orderNumber}) 납기`);
      else failed.push(order ? `샘플 오더(${order.orderNumber})` : '샘플 오더');
    }
    //  같은 의뢰의 다른 아이템 — 'sheet:<id>' · 'order:<id>' (아이템이 여럿인 의뢰, 2026-12-18 — devFlowModel.extendTargetsOf)
    for (const t of targets) {
      const m = /^(sheet|order):(.+)$/.exec(String(t));
      if (!m) continue;
      const other = (row.others || []).find(o => (m[1] === 'sheet' ? o.sheet?.id : o.order?.id) === m[2]);
      const tag = other?.item ? `${devItemLabel(other.item)} ` : '';
      if (m[1] === 'sheet') {
        const label = `${tag}설계서 납기`;
        if (await applyDevDeadlineToSheet(m[2], to, { reason: note, by })) done.push(label); else failed.push(label);
      } else {
        const o = (productionOrders || []).find(x => x.id === m[2]) || other?.order || null;
        const label = `${tag}샘플 오더(${o?.orderNumber || '-'}) 납기`;
        const ok = o && (await orderActions.updateOrder(o.id, (x) => applyOrderField(x, 'finalDueDate', to), { note })) !== false;
        if (ok) done.push(label); else failed.push(label);
      }
    }
    //  (의뢰 날짜는 ① 이나 ② 에서 — 의뢰가 있으면 기록이 늘 의뢰라서)

    if (failed.length) showToast(`${done.join(' · ') || '납기'}는 바꿨지만 ${failed.join(' · ')}는 저장하지 못했어요. 그 화면에서 직접 고쳐 주세요.`, 'error');
    else showToast(`납기를 ${to}로 연장했어요 — ${done.join(' · ')}.`, 'success');
    return true;
  };

  // 생산 현황 ↔ 설계서 화면 오가기
  //  - 설계서 열기: 생산 현황 샘플 오더의 '설계서' 표시 → 설계서 작성 창 (어느 메뉴에서든 뜨는 팝업)
  //  - 생산 현황에서 보기: 개발/설계 현황 → 생산 현황으로 가서 그 오더를 찾아 보여 줌 (focus 요청 — nonce 로 같은 오더도 다시)
  const openSheetEditor = (sheetId) => {
    const sheet = (designSheets || []).find(s => s.id === sheetId);
    if (!sheet) {
      showToast('연결된 설계서를 찾을 수 없어요. (삭제됐을 수 있어요)', 'error');
      return;
    }
    handleEditSheet(sheet);
    setIsDesignSheetModalOpen(true);
  };
  //  - 새 설계서 작성: 생산 현황 신제품 샘플(설계서 없음) ⋯ 메뉴 → 오더 값을 채운 새 설계서 창 (대표님 요청 2026-10-19)
  //    저장하면 EZ-TEX O/D NO.(= order#) 등록과 같아서 이 오더와 연결되고 설계서는 '샘플 진행'
  const openNewSheetForOrder = (order) => {
    if (!order) return;
    initFromOrder(order);
    setIsDesignSheetModalOpen(true);
  };
  const [productionFocus, setProductionFocus] = useState(null); // { orderNumber, nonce }
  const openProductionOrder = (orderNumber) => {
    setProductionFocus({ orderNumber, nonce: Date.now() });
    requestSetActiveTab('orderList');
  };
  // 홈 대시보드 → 생산 현황 [마무리 안 됨] · LAB-DIP 그 L/D · 비축사 (2026-12-20)
  const openProductionClosing = () => {
    setProductionFocus({ orderNumber: '', closing: true, nonce: Date.now() });
    requestSetActiveTab('orderList');
  };
  const [labdipFocus, setLabdipFocus] = useState(null);   // { id, nonce }
  const [stockFocus, setStockFocus] = useState(null);     // { id | 'new', nonce }
  const openLabdipFromHome = (id) => {
    setLabdipFocus({ id, nonce: Date.now() });
    requestSetActiveTab('labdip');
  };
  const openStockFromHome = (id) => {
    setStockFocus({ id, nonce: Date.now() });
    requestSetActiveTab('stockYarn');
  };

  // 개발 의뢰 + 설계서(+ 생산 현황 샘플 오더) 같이 Drop — Drop 사유 창의 [Drop 처리] (대표님 결정 2026-10-10)
  //  개발/설계 현황의 의뢰 Drop · 생산 현황의 샘플 Drop(의뢰가 있는 설계서)이 같이 씀
  //  설계서를 먼저 (확인 창·알림 없이, 의뢰 연결은 바로 뒤 의뢰 저장이 풂) → 샘플 오더는 'Drop'으로 닫힘 → 의뢰 (사유 저장 + 알림)
  //  설계서 Drop 이 안 되면 의뢰도 그대로 (창도 그대로). 반환: 의뢰까지 Drop 했으면 true
  //  scope (아이템이 여럿인 의뢰 — 2026-12-18 '1 개발넘버로 2아이템'):
  //   'item' = 그 아이템(설계서)만 Drop — 사유는 설계서에, 의뢰와 다른 아이템은 그대로 (남은 아이템이 모두 아이템화면 의뢰는 '아이템화 완료')
  //   'all'  = 의뢰 + 아직 안 끝난 아이템 전부 (아이템이 하나면 예전과 같음). 아이템화된 아이템이 있으면 Drop 창이 'all'을 못 고르게 함
  //  '의뢰 전체'는 설계서가 모두 Drop됐을 때만 의뢰를 Drop (디버깅 2026-12-18 — 예전엔 하나가 안 돼도 의뢰는 Drop돼 그 설계서가 '자체개발'처럼 남았고,
  //   의뢰 저장이 안 돼 다시 누르면 먼저 Drop된 설계서가 droppedSheetIds 에서 빠져 복원 때 안 돌아왔음) → 안 되면 창 그대로 · 다시 누르면 남은 것만 + 먼저 Drop한 것도 기록
  const dropDevWithSheet = async (devReqId, sheetId, reason, memo, scope = 'all') => {
    if (!devReqId || !reason) return false;
    if (scope === 'item' && sheetId) {
      const res = await dropDesignSheet(sheetId, { confirm: false, reason, memo });
      return !!res;
    }
    const dev = (devRequests || []).find(d => d.id === devReqId) || null;
    const sheetOf = (id) => (designSheets || []).find(s => s.id === id) || null;
    // 지난번 [Drop 처리]에서 Drop까지 된 설계서 (그사이 복원된 건 빼고)
    const before = allDropRef.current.get(devReqId) || { ids: [], orderNos: [], orderFailed: false };
    const dropped = before.ids.filter(id => sheetOf(id)?.status === 'dropped');
    const orderNos = [...before.orderNos];
    let orderFailed = before.orderFailed;
    const sheetIds = (dev ? liveSheetsOfDev(dev, designSheets) : []).filter(s => s.stage !== 'articled').map(s => s.id);
    const target = sheetId ? sheetOf(sheetId) : null;
    if (target && target.status !== 'dropped' && target.stage !== 'articled' && !sheetIds.includes(sheetId)) sheetIds.unshift(sheetId);
    let failed = 0;
    for (const id of sheetIds) {
      const orderNo = sheetOrderOf(id)?.orderNumber || '';
      const res = await dropDesignSheet(id, { confirm: false, quiet: true, keepDevLink: true });
      if (!res) { failed += 1; continue; }
      if (!dropped.includes(id)) dropped.push(id);
      if (orderNo && !orderNos.includes(orderNo)) orderNos.push(orderNo);
      if (res.order && !res.order.ok) orderFailed = true;
    }
    if (failed) {
      allDropRef.current.set(devReqId, { ids: dropped, orderNos, orderFailed });
      //  의뢰가 Drop된 설계서를 가리키고 있으면 남은 아이템으로 (창을 닫아도 의뢰가 없는 설계서에 묶이지 않게)
      const fixed = dev ? devDocAfterItems(dev, liveSheetsOfDev(dev, designSheets).filter(s => !dropped.includes(s.id))) : null;
      if (fixed) await saveDocToCloud('devRequests', fixed);
      showToast(`설계서 ${failed}개를 Drop하지 못해서 의뢰는 아직 Drop하지 않았어요.${dropped.length ? ` (설계서 ${dropped.length}개는 Drop했어요)` : ''} 인터넷 연결을 확인하고 [Drop 처리]를 다시 눌러 주세요.`, 'error');
      return false;
    }
    let note = '';
    if (dropped.length) {
      const what = dropped.length > 1 ? `설계서 ${dropped.length}개` : '설계서';
      note = orderFailed
        ? `${what}도 같이 Drop했어요. (생산 현황 샘플 오더(${orderNos.join(', ') || '-'})는 바꾸지 못했어요 — 생산 현황에서 확인해 주세요)`
        : `${what}${orderNos.length ? `·샘플 오더(${orderNos.join(', ')})` : ''}도 같이 Drop했어요.`;
    }
    const ok = await dropDevRequest(devReqId, { reason, memo, note, sheetId: dropped[0] || null, sheetIds: dropped }, user);
    if (ok) allDropRef.current.delete(devReqId);
    else allDropRef.current.set(devReqId, { ids: dropped, orderNos, orderFailed });
    return ok;
  };

  // ⚓️ 메인 디테일 훅
  const {
    detailInput, setDetailInput, editingDetailId, setEditingDetailId,
    handleDetailChange, handleTestChange, addTest, removeTest,
    handleSaveDetail, handleEditDetail, handleDeleteDetail, resetDetailForm,
    handleQuickStatusChange, handleBulkPaste, getBlankDetailInput
  } = useMainDetail(mainDetails, saveDocToCloud, deleteDocFromCloud, showToast, saveBatchToCloud);

  // ⚓️ 가설계서(레시피) 전용 훅 — 기존 useDesignSheet와 완전 독립
  const {
    tempInput, setTempInput, editingTempId,
    handleTempChange, handleTempSectionChange,
    handleTempYarnChange, handleTempCostInputChange, handleTempCostNestedChange,
    handleSaveTemp, handleEditTemp, handleDeleteTemp,
    resetTempForm, getTempDesignCost, loadTempToSheet, loadSheetToTemp, getBlankTempInput
  } = useTempDesignSheet(tempDesignSheets, saveDocToCloud, deleteDocFromCloud, showToast, calculateCost);

  // 설계서 작성 창(정식) — 닫기 때 저장 안 한 변경이 있으면 '저장할까요?' (원단 편집과 같음, 2026-10-06)
  //  새 설계서(개발 의뢰·가설계서에서 채운 것 포함)는 빈 양식 기준.
  //  단계·연결·상태·이력은 누르는 즉시 저장되면서 열린 화면도 바뀌는 칸이라 비교에서 뺌
  const SHEET_INSTANT_SAVE_KEYS = ['stage', 'stageEnteredAt', 'samplingSub', 'samplingSubEnteredAt', 'devRequestId', 'devOrderNo', 'linkedFabricId', 'status', 'changeHistory', 'fieldMeta', 'createdBy'];
  const [sheetLeavePending, setSheetLeavePending] = useState(false);
  //  원단 관리 ✎ · [설계서 만들기]로 원단 값을 채워 연 새 설계서(원단 연결됨)는 연 때 값이 기준 — 안 고치고 닫으면 묻지 않음 (2026-12-18)
  const sheetGuard = useUnsavedGuard(sheetInput, isDesignSheetModalOpen, {
    initial: !editingSheetId && !sheetInput.linkedFabricId && getBlankSheetInput ? getBlankSheetInput() : null,
    ignoreKeys: SHEET_INSTANT_SAVE_KEYS,
  });
  const closeSheetEditor = () => { setSheetLeavePending(false); resetSheetForm(); setIsDesignSheetModalOpen(false); };
  const requestCloseSheet = () => { if (sheetGuard.isDirty()) setSheetLeavePending(true); else closeSheetEditor(); };
  // 설계서 창의 [생산 현황 열기] (샘플 오더 진행 칸 — 2026-11-24): 저장 안 한 변경이 있으면 한 번 묻고 창을 닫은 뒤 생산 현황으로
  const openOrderFromSheet = (orderNumber) => {
    if (sheetGuard.isDirty() && !window.confirm('설계서에 저장하지 않은 변경이 있어요.\n저장하지 않고 생산 현황으로 갈까요? (먼저 저장하려면 [취소] 뒤 저장)')) return;
    closeSheetEditor();
    openProductionOrder(orderNumber);
  };
  // 창을 연 채로 저장했을 때 — 폼을 저장본으로 + '저장할까요?' 기준도 저장본으로 (단계 이동 · 인쇄 전 저장 · 원단 등록이 안 된 새 아이템)
  const keepSheetOpen = (saved) => { handleEditSheet(saved); sheetGuard.rebase(); };
  const saveSheetAndClose = async () => {
    setSheetLeavePending(false);
    const onLink = (devReqId, sheetId) => { if (linkAndConfirm) linkAndConfirm(devReqId, sheetId); };
    // 설계서 화면의 저장 버튼과 같은 저장 (검증·변경 이력 포함) — '아이템으로 바로 등록' 새 설계서는 원단 등록까지 (utils/sheetSpec.isNewItemSheet)
    const savedId = isNewItemSheet(sheetInput, editingSheetId)
      ? await saveSheetAndRegisterFabric(user, onLink, { onSavedKeepOpen: keepSheetOpen })
      : await handleSaveSheet(user, onLink);
    if (savedId) setIsDesignSheetModalOpen(false);
  };

  // ⚓️ 컬렉션(영업) 훅 — 아티클(원단) 묶음 관리
  const {
    collectionInput, editingCollectionId,
    handleCollectionChange, resetCollectionForm,
    handleSaveCollection, handleEditCollection, handleDeleteCollection,
    addArticlesToCollection, removeArticleFromCollection,
    updateArticleMemo, moveArticle, sortCollectionArticles,
  } = useCollection(collections, savedFabrics, saveDocToCloud, deleteDocFromCloud, showToast);

  // ⚓️ PI/거래확인서(영업) 훅
  const {
    piInput, setPIInput, editingPIId,
    resetPIForm, handlePIChange, setMarketType,
    handleNewPI, handleRegeneratePINo,
    addPIItem, removePIItem, handleItemChange, addItemFromFabric,
    handleSavePI, handleEditPI, handleDuplicatePI, handleDeletePI,
  } = useProformaInvoice(proformaInvoices, saveDocToCloud, deleteDocFromCloud, showToast, user);

  // ⚓️ 생산 ▾ LAB-DIP 훅 — 공장 의뢰 · L/D 도착 · 바이어 발송 · 결과 · 2차 의뢰 (LabdipPage에 통째로 넘김)
  const labdipHook = useLabdip(labdips, saveDocToCloud, createDocInCloud, deleteDocFromCloud, showToast, user,
    { samples: labdipSamples, savedFabrics, devRequests, designSheets });

  // ⚓️ LAB-DIP [시료 관리] 훅 — 넣기 · 쓰기 · 세어서 맞추기 (L/D 시료 투입은 labdipHook 쪽, 2026-12-24)
  const labdipSampleHook = useLabdipSample({ mutateDocInCloud, showToast, user });

  // ⚓️ 영업 ▾ 고객 상담 관리 훅 — 상담 · 상담 원단 · 스와치 발송 · 견적 연결 (CounselPage에 통째로 넘김, 2026-12-13)
  const counselHook = useCounsel(counsels, savedFabrics, saveDocToCloud, createDocInCloud, deleteDocFromCloud, showToast, user);

  // ⚓️ 개발 ▾ 분석표 훅 — 바이어 · 참고 스와치 분석 · 번수 바꿔보기 (개발/설계 현황 · 설계서 옆 칸에 같은 묶음, 2026-12-20)
  const analysisHook = useSwatchAnalysis(swatchAnalyses, devRequests, saveDocToCloud, createDocInCloud, deleteDocFromCloud, showToast, user, updateDevStatus);
  const analysisBag = { analyses: swatchAnalyses, ...analysisHook, yarnLibrary, devRequests, designSheets, user };

  // ⚓️ 생산 ▾ 비축사 훅 — 저장하면 연결된 오더 사종 줄이 따라옴 (orderActions 로 저장, 2026-12-20)
  const stockHook = useStockYarn({ stockYarns, orders: productionOrders, orderActions, saveDocToCloud, deleteDocFromCloud, showToast, user });

  // ⚓️ 생산 ▾ 계산기 — 선염 계산 (스트라이프 원사 배분 · 멜란지 수량 비율) 저장·불러오기
  const {
    dyeCalcInput, setDyeCalcInput, editingDyeCalcId, dyeCalcDirty,
    newDyeCalc, loadDyeCalc, saveDyeCalc, deleteDyeCalc, discardDyeCalc,
  } = useYarnDyeCalc(yarnDyeCalcs, saveDocToCloud, deleteDocFromCloud, showToast, user);

  // ⚓️ 기타 ▾ 헹거 스티커 — 저장·삭제·엑셀 다운로드 (TAG 엑셀 양식 그대로)
  const { saveSticker, deleteSticker, downloadStickers } =
    useHangerSticker(hangerStickers, savedFabrics, hangerStickerOptions, saveDocToCloud, deleteDocFromCloud, showToast, user);

  // ⚓️ TAG · 부가 정보 — SWATCH TAG · 헹거 스티커 엑셀(아이템 하나 · 고객 상담 한 번에) · EZ-TEX TAG 가져오기 (2026-12-13)
  //  TAG 목록 설정 창(CATEGORY · WEIGHT 구분 · CARE · FUNCTION)은 설계서 · 원가 계산기에서도 열림 (헹거 스티커 설정과 같은 창)
  const tagHook = useTagInfo({
    savedFabrics, designSheets, hangerStickers, tagOptions: hangerStickerOptions, saveDocToCloud, showToast, user, downloadStickers,
  });
  const [tagSettingsOpen, setTagSettingsOpen] = useState(false);
  const [tagImportOpen, setTagImportOpen] = useState(false);
  const downloadSwatchOne = (item) => tagHook.downloadSwatches([item]);

  // ⚓️ 개발 ▾ 편직처 기계 현황 — 저장·메모·확인일·지금 가마·지도 위치·정리본 가져오기 (2026-11-23, 2차)
  //  편직처를 저장하면 이름을 설계서 편직처 목록(settings/general.knittingFactories)에도 넣음 (대표님 결정 — 없는 이름만)
  const addKnittingFactoryNames = async (names) => {
    const missing = [...new Set((names || []).map(n => String(n || '').trim()).filter(Boolean))]
      .filter(n => !knittingFactories.some(k => sameFactoryName(k, n)));
    if (missing.length) await writeSettingsList('knittingFactories', { add: missing });
  };
  const removeKnittingFactoryNames = async (names) => {
    if (names?.length) await writeSettingsList('knittingFactories', { remove: names });
  };
  // 기계 종류 · 계열 저장 (회사 공통 — 통째로 바꿈)
  const saveKnitConfig = async (config) => {
    if (!DEV_BYPASS && !settingsLoaded) {
      showToast('설정을 불러오는 중이에요. 잠시 후 다시 해 주세요.', 'error');
      return false;
    }
    const prevRaw = knitConfigRaw;
    const next = { families: config.families, types: config.types };
    setKnitConfigRaw(next); // 낙관적 반영
    if (DEV_BYPASS) { setSyncStatus('saved'); return true; }
    setSyncStatus('syncing');
    try {
      await setDoc(doc(db, 'settings', 'general'), { knitMachineConfig: next }, { merge: true });
      setSyncStatus('saved');
      return true;
    } catch (e) {
      setKnitConfigRaw(prevRaw);
      setSyncStatus('error');
      showToast(`기계 종류 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };
  // 카카오맵 JavaScript 키 저장 (회사 공통)
  const saveKakaoMapKey = async (key) => {
    const k = String(key || '').trim();
    setKakaoMapKey(k);
    if (DEV_BYPASS) { showToast('카카오맵 키를 넣었어요 (DEV — 이 화면에서만).', 'success'); return true; }
    try {
      await setDoc(doc(db, 'settings', 'general'), { kakaoMapKey: k }, { merge: true });
      showToast('카카오맵 키를 저장했어요.', 'success');
      return true;
    } catch (e) {
      showToast(`카카오맵 키 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };
  const geocodeKnitFactory = kakaoMapKey ? (factory) => geocodeFactory(kakaoMapKey, factory) : null;
  // 시험 의뢰서 의뢰자 정보 저장 (회사 공통 — settings/general.testRequestSettings, 2026-11-29). 성공 true / 실패 false
  const saveTestRequestSettings = async (next) => {
    const prev = testRequestSettings;
    setTestRequestSettings(next);
    if (DEV_BYPASS) { showToast('의뢰자 정보를 저장했어요 (DEV — 이 화면에서만).', 'success'); return true; }
    try {
      await setDoc(doc(db, 'settings', 'general'), { testRequestSettings: next }, { merge: true });
      showToast('의뢰자 정보를 저장했어요.', 'success');
      return true;
    } catch (e) {
      setTestRequestSettings(prev);
      showToast(`의뢰자 정보 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };
  // FDS 설정 저장 (주의사항 목록 · LEAD TIME 기본 문구 — settings/general.fdsSettings, 2026-12-13). 성공 true / 실패 false
  const saveFdsSettings = async (next) => {
    const prev = fdsSettings;
    setFdsSettings(next);
    if (DEV_BYPASS) { showToast('FDS 설정을 저장했어요 (DEV — 이 화면에서만).', 'success'); return true; }
    try {
      await setDoc(doc(db, 'settings', 'general'), { fdsSettings: next }, { merge: true });
      showToast('FDS 설정을 저장했어요.', 'success');
      return true;
    } catch (e) {
      setFdsSettings(prev);
      showToast(`FDS 설정 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };
  //  설계서 '성적서 · FDS' 칸 (2026-12-13) — 시험성적서 화면과 같은 기록 · 저장 함수
  const sheetTestBag = {
    records: testReports, fdsDocs: fabricDataSheets, orders: productionOrders, buyers,
    saveRecord: testReportHook.saveRecord, saveFds: testReportHook.saveFds, showToast,
    fdsSettings, onSaveFdsSettings: saveFdsSettings,
  };
  // 편직처 이름을 바꾸면 그 이름으로 적힌 곳도 같이 (2026-11-24 빈틈 막기 — 예전엔 설계서가 옛 이름으로 남아 '기계 현황에 없음' 알람)
  //  설계서(변경 이력 '편직처 이름 변경') · 가설계서 · 생산 오더(편직처) · 설계서 편직처 목록의 옛 이름은 뺌
  const factoryRefCounts = (id, name) => ({
    sheets: designSheets.filter(s => sheetUsesFactory(s, id, name)).length,
    temps: tempDesignSheets.filter(s => sheetUsesFactory(s, id, name)).length,
    orders: orders.filter(o => orderUsesFactory(o, name)).length,
  });
  const renameFactoryRefs = async (id, oldName, newName) => {
    const now = new Date().toISOString();
    const fixSheet = (s, withHistory) => (s.knitting?.factory === newName && (!s.knitLink || s.knitLink.factoryName === newName) ? null : {
      ...s,
      knitting: { ...(s.knitting || {}), factory: newName },
      ...(s.knitLink ? { knitLink: { ...s.knitLink, factoryName: newName } } : {}),
      ...(withHistory && s.knitting?.factory !== newName
        ? { changeHistory: [{ date: now, fields: { 'knitting.factory': s.knitting?.factory || '' }, to: { 'knitting.factory': newName }, by: editorNameOf(user), reason: '편직처 이름 변경' }, ...(s.changeHistory || [])] } : {}),
      updatedAt: now,
    });
    const sheetDocs = designSheets.filter(s => sheetUsesFactory(s, id, oldName)).map(s => fixSheet(s, true)).filter(Boolean);
    const tempDocs = tempDesignSheets.filter(s => sheetUsesFactory(s, id, oldName)).map(s => fixSheet(s, false)).filter(Boolean);
    const orderDocs = orders.filter(o => orderUsesFactory(o, oldName) && o.steps.knitting.vendor !== newName)
      .map(o => ({ ...o, steps: { ...o.steps, knitting: { ...o.steps.knitting, vendor: newName } }, updatedAt: now }));
    if (sheetDocs.length && (await saveBatchToCloud('designSheets', sheetDocs)) === false) return false;
    if (tempDocs.length && (await saveBatchToCloud('tempDesignSheets', tempDocs)) === false) return false;
    if (orderDocs.length && (await saveBatchToCloud('orders', orderDocs)) === false) return false;
    const old = knittingFactories.filter(n => n === oldName);
    if (old.length) await removeKnittingFactoryNames(old);
    const n = sheetDocs.length + tempDocs.length + orderDocs.length;
    if (n) showToast(`설계서 ${sheetDocs.length}건 · 가설계서 ${tempDocs.length}건 · 생산 오더 ${orderDocs.length}건의 편직처 이름도 '${newName}'(으)로 바꿨어요.`, 'success');
    return true;
  };
  const knitFactoryHook = useKnitFactory({
    knitFactories, designSheets, orders, knittingFactories,
    saveDocToCloud, saveBatchToCloud, deleteDocFromCloud, showToast, user,
    addKnittingFactoryNames, removeKnittingFactoryNames, saveKnitConfig, geocode: geocodeKnitFactory,
    factoryRefCounts, renameFactoryRefs,
  });
  // [설계서 맞추기] — 예전 설계서 편직 사양을 편직처 기계 현황에 맞춤 (대표님 2026-11-24)
  //  바뀐 칸은 설계서 변경 이력에 '편직처 기계 현황에 맞춤' (syncEztexFromOrder 와 같은 방식) · knitLink = 연결한 기계
  //  가설계서(p.kind === 'temp')도 같이 — 가설계서는 변경 이력이 없어서 칸만 (2026-11-24 빈틈 막기)
  const alignSheetsToKnit = async (proposals) => {
    const now = new Date().toISOString();
    const build = (p, list, withHistory) => {
      const s = list.find(x => x.id === p.sheet.id) || p.sheet;
      const knitting = { ...(s.knitting || {}) };
      const fields = {};
      const toFields = {};
      Object.entries(p.changes || {}).forEach(([k, [from, to]]) => { knitting[k] = to; fields[`knitting.${k}`] = from; toFields[`knitting.${k}`] = to; });
      return {
        ...s,
        knitting,
        knitLink: { ...p.link, at: now },
        ...(withHistory && Object.keys(fields).length ? { changeHistory: [{ date: now, fields, to: toFields, by: editorNameOf(user), reason: '편직처 기계 현황에 맞춤' }, ...(s.changeHistory || [])] } : {}),
        updatedAt: now,
      };
    };
    const sheetDocs = (proposals || []).filter(p => p.kind !== 'temp').map(p => build(p, designSheets, true));
    const tempDocs = (proposals || []).filter(p => p.kind === 'temp').map(p => build(p, tempDesignSheets, false));
    if (sheetDocs.length && (await saveBatchToCloud('designSheets', sheetDocs)) === false) return false;
    if (tempDocs.length && (await saveBatchToCloud('tempDesignSheets', tempDocs)) === false) return false;
    if (sheetDocs.length + tempDocs.length) showToast(`설계서 ${sheetDocs.length}건 · 가설계서 ${tempDocs.length}건의 편직 사양을 기계 현황에 맞췄어요.`, 'success');
    return true;
  };
  // 기계 종류 설정 창 [저장] — 설정 저장 뒤, 이름을 바꾼 종류는 그 종류를 쓰는 편직처도 같이 바꿈
  const saveKnitConfigWithRenames = async (config, renames = []) => {
    if (!(await saveKnitConfig(config))) return false;
    for (const r of renames.filter(x => x.used)) {
      const ok = await knitFactoryHook.renameTypeInFactories(r.from, r.to);
      if (!ok) { showToast(`'${r.from}' → '${r.to}' 편직처 줄 바꾸기에 실패했어요. 다시 저장해 주세요.`, 'error'); return false; }
    }
    // 설계서 · 가설계서 기종도 같이 (2026-11-24 빈틈 막기 — 예전엔 설계서에 '기종이 달라요'가 떴음)
    const now = new Date().toISOString();
    const retype = (s, withHistory) => {
      const r = renames.find(x => x.from === s.knitting?.machineType || x.from === s.knitLink?.type);
      if (!r) return null;
      return {
        ...s,
        knitting: { ...(s.knitting || {}), machineType: s.knitting?.machineType === r.from ? r.to : s.knitting?.machineType },
        ...(s.knitLink?.type === r.from ? { knitLink: { ...s.knitLink, type: r.to } } : {}),
        ...(withHistory && s.knitting?.machineType === r.from
          ? { changeHistory: [{ date: now, fields: { 'knitting.machineType': r.from }, to: { 'knitting.machineType': r.to }, by: editorNameOf(user), reason: '기계 종류 이름 변경' }, ...(s.changeHistory || [])] } : {}),
        updatedAt: now,
      };
    };
    if (renames.length) {
      const sheetDocs = designSheets.map(s => retype(s, true)).filter(Boolean);
      const tempDocs = tempDesignSheets.map(s => retype(s, false)).filter(Boolean);
      if (sheetDocs.length && (await saveBatchToCloud('designSheets', sheetDocs)) === false) return false;
      if (tempDocs.length && (await saveBatchToCloud('tempDesignSheets', tempDocs)) === false) return false;
    }
    showToast('기계 종류 목록을 저장했어요.', 'success');
    return true;
  };

  // ⚓️ 거래처(Partner) 훅 — 모든 거래처 선택/등록 공통
  const { makeEmptyPartner, savePartner, deletePartner } =
    usePartner(partners, buyers, saveDocToCloud, saveBatchToCloud, deleteDocFromCloud, showToast, partnersLoaded);
  // 거래처 선택 필드/모달에 넘길 공통 묶음 (견적/PI/개발/오더 공용)
  const partnerBag = { partners, savePartner, deletePartner, makeEmptyPartner };

  // PI 인쇄 (견적/컬렉션과 동일한 native window.print() 방식, body.printing-pi 토글)
  const handlePrintPI = (targetPI = null) => {
    const pi = (targetPI && targetPI.id) ? targetPI : piInput;
    if (!pi || !(pi.items || []).some(it => String(it.article).trim() || String(it.description).trim() || Number(it.qty) > 0)) {
      showToast('인쇄할 품목이 없습니다.', 'error');
      return;
    }
    setSelectedPIForPrint(pi); // 인쇄 대상 확정 (PIPrintSheet 렌더)
    showToast("인쇄 다이얼로그에서 '대상 = PDF로 저장'을 선택해 주세요.", 'info');
    const oldTitle = document.title;
    const safeNo = String(pi.piNo || 'PI').replace(/[^a-zA-Z0-9가-힣\s-]/g, '').trim() || 'PI';
    document.body.classList.add('printing-pi');
    setTimeout(() => {
      try {
        document.title = safeNo;
        window.print();
      } finally {
        document.title = oldTitle;
        document.body.classList.remove('printing-pi');
      }
    }, 200);
  };

  // L/D 인쇄 (PI/컬렉션과 동일한 native window.print() 방식, body.printing-labdip 토글)
  //  sheet = buildBuyerSheet(바이어 시트 — 공장 안 찍힘) 또는 buildFactorySheet(공장 의뢰서 — 바이어 안 찍힘)
  //  파일 이름도 같은 규칙: 바이어 시트엔 공장 이름, 공장 의뢰서엔 바이어 이름을 넣지 않음
  const handlePrintLabdip = (sheet) => {
    if (!sheet || !(sheet.rows || []).length) { showToast('인쇄할 컬러가 없어요.', 'error'); return; }
    setLabdipPrint(sheet); // 인쇄 대상 확정 (LabdipPrintSheet / LabdipRequestSheet 렌더)
    showToast("인쇄 다이얼로그에서 '대상 = PDF로 저장'을 선택해 주세요.", 'info');
    const oldTitle = document.title;
    const part = (s) => String(s || '').replace(/[^a-zA-Z0-9가-힣\s-]/g, '').trim();
    const parts = sheet.kind === 'factory'
      ? ['LD의뢰서', sheet.ldNo, sheet.factory, sheet.article]
      : ['LABDIP', sheet.ldNo, sheet.buyerName, sheet.article];
    const safeName = parts.map(part).filter(Boolean).join('_') || 'LABDIP';
    document.body.classList.add('printing-labdip');
    setTimeout(() => {
      try {
        document.title = safeName;
        window.print();
      } finally {
        document.title = oldTitle;
        document.body.classList.remove('printing-labdip');
      }
    }, 200);
  };

  // PI 설정(은행정보/약관) 저장 — settings/general.piSettings 에 merge (DEV 우회 시 로컬만)
  const savePISettings = async (next) => {
    setPiSettings(next); // 낙관적 반영 (DEV 우회 모드에서도 즉시 화면 반영)
    if (DEV_BYPASS) { setSyncStatus('saved'); return; }
    setSyncStatus('syncing');
    try {
      await setDoc(doc(db, 'settings', 'general'), { piSettings: next }, { merge: true });
      setSyncStatus('saved');
    } catch (e) {
      setSyncStatus('error');
      showToast(`PI 설정 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
    }
  };

  // 생산 현황 추가 공정 저장 — settings/general.productionSteps 통째로 교체 (DEV 우회 시 로컬만, 대표님 요청 2026-10-11)
  //  반환: 성공 true / 실패 false (실패하면 화면도 이전 목록으로 되돌림)
  const saveProductionSteps = async (next) => {
    const clean = normalizeCustomSteps(next);
    const prev = productionSteps;
    setProductionSteps(clean); // 낙관적 반영
    if (DEV_BYPASS) { setSyncStatus('saved'); return true; }
    setSyncStatus('syncing');
    try {
      await setDoc(doc(db, 'settings', 'general'), { productionSteps: clean }, { merge: true });
      setSyncStatus('saved');
      return true;
    } catch (e) {
      setProductionSteps(prev);
      setSyncStatus('error');
      showToast(`공정 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };

  // 헹거 스티커 설정 저장 — CATEGORY · CARE 목록 중 하나(key)를 통째로 바꿈 (settings/general.hangerStickerOptions, 2026-10-14)
  //  최신 설정(ref)에 얹어서 저장 → 두 목록을 이어서 바꿔도 앞의 것이 덮이지 않음. DEV 우회 시 로컬만
  //  반환: 성공 true / 실패 false (실패하면 화면도 이전 목록으로 되돌림)
  const saveHangerStickerOptions = async (key, list) => {
    // 회사 설정을 아직 받기 전이면 막음 — 기본 목록 + 새 항목으로 이미 저장된 목록을 덮어쓰지 않게
    if (!DEV_BYPASS && !settingsLoaded) {
      showToast('설정을 불러오는 중이에요. 잠시 후 다시 해 주세요.', 'error');
      return false;
    }
    const prevRaw = stickerOptionsRef.current;
    const next = resolveStickerOptions({ ...resolveStickerOptions(prevRaw), [key]: list });
    stickerOptionsRef.current = next;
    setHangerStickerOptionsRaw(next); // 낙관적 반영
    if (DEV_BYPASS) { setSyncStatus('saved'); return true; }
    setSyncStatus('syncing');
    try {
      await setDoc(doc(db, 'settings', 'general'), { hangerStickerOptions: next }, { merge: true });
      setSyncStatus('saved');
      return true;
    } catch (e) {
      stickerOptionsRef.current = prevRaw;
      setHangerStickerOptionsRaw(prevRaw);
      setSyncStatus('error');
      showToast(`헹거 스티커 설정 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };

  // 공통 환율 저장 (DEV 우회 시 로컬만) — 화면 위 환율 칸에서 확인 후 호출
  //  market: 'domestic' 내수 환율 → settings/general.exchangeRate / 'export' 수출 환율 → exportExchangeRate
  //  모든 직원의 원단 원가·새 견적에 바로 적용. 이미 저장한 견적은 그 견적의 환율 그대로.
  //  수출 환율을 아직 따로 저장하기 전이면 내수 환율을 바꿀 때 같이 따라감 (스냅샷 규칙과 같음)
  const saveExchangeRate = async (market, value) => {
    const isExport = market === 'export';
    const label = rateLabel(market);
    const v = Math.round(Number(value) * 100) / 100;
    if (!(v > 0)) { showToast('환율은 0보다 커야 해요.', 'error'); return false; }
    const prevRates = exchangeRates;
    const prevMeta = exchangeRatesMeta;
    const meta = { updatedAt: new Date().toISOString(), updatedBy: user?.displayName || user?.email || '' };
    setExchangeRates(isExport
      ? { ...prevRates, export: v }
      : { domestic: v, export: prevMeta.export ? prevRates.export : v });
    setExchangeRatesMeta({ ...prevMeta, [isExport ? 'export' : 'domestic']: meta });
    if (DEV_BYPASS) { setSyncStatus('saved'); showToast(`${label}을 ₩${v.toLocaleString()}로 바꿨어요.`, 'success'); return true; }
    setSyncStatus('syncing');
    try {
      await setDoc(doc(db, 'settings', 'general'), { [isExport ? 'exportExchangeRate' : 'exchangeRate']: { value: v, ...meta } }, { merge: true });
      setSyncStatus('saved');
      showToast(`${label}을 ₩${v.toLocaleString()}로 바꿨어요. 모든 직원에게 적용됩니다.`, 'success');
      return true;
    } catch (e) {
      setExchangeRates(prevRates); // 실패 시 이전 값으로 되돌림
      setExchangeRatesMeta(prevMeta);
      setSyncStatus('error');
      showToast(`${label} 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };

  // 원가 설정 저장 — settings/general.costSettings 통째로 교체 (DEV 우회 시 로컬만)
  //   저장 즉시 모든 품목 원가가 새 설정으로 다시 계산됨. 저장된 견적서 단가(basePrice)는 그대로.
  //   반환: 성공 true / 실패 false (모달이 성공했을 때만 닫히도록)
  const saveCostSettings = async (next) => {
    const stamped = {
      ...next,
      updatedAt: new Date().toISOString(),
      updatedBy: user?.displayName || user?.email || '',
    };
    if (DEV_BYPASS) { setCostSettingsRaw(stamped); setSyncStatus('saved'); return true; }
    setSyncStatus('syncing');
    try {
      await updateDoc(doc(db, 'settings', 'general'), { costSettings: stamped });
      setSyncStatus('saved');
      return true;
    } catch (e) {
      setSyncStatus('error');
      showToast(`원가 설정 저장 실패: ${e?.message || '네트워크 오류'}`, 'error');
      return false;
    }
  };

  // PI 엑셀 내보내기 (품목표 중심 — 화면 폼 또는 보관함 문서)
  const handleDownloadPIExcel = (targetPI = null) => {
    if (!isXlsxReady || !window.XLSX) { showToast('엑셀 모듈을 불러오는 중입니다. 잠시 후 다시 시도해주세요.', 'error'); return; }
    const pi = (targetPI && targetPI.id) ? targetPI : piInput;
    const items = (pi.items || []).filter(it => String(it.article).trim() || String(it.description).trim() || Number(it.qty) > 0);
    if (items.length === 0) { showToast('내용이 없습니다.', 'error'); return; }
    const isExport = pi.marketType !== 'domestic';
    const cur = isExport ? 'USD' : 'KRW';
    const rows = items.map((it, idx) => ({
      'No': idx + 1,
      '품번': it.article || '',
      '사양': it.description || '',
      'HS Code': it.hsCode || '',
      '컬러': it.color || '',
      '수량': Number(it.qty) || 0,
      '단위': it.unit || '',
      [`단가(${cur})`]: Number(it.unitPrice) || 0,
      [`금액(${cur})`]: (Number(it.qty) || 0) * (Number(it.unitPrice) || 0),
    }));
    const meta = [
      [isExport ? 'GRUBIG PROFORMA INVOICE' : 'GRUBIG 거래확인서'],
      [`${isExport ? 'P/I No.' : '문서번호'}: ${pi.piNo || ''}    ${isExport ? 'Buyer' : '바이어'}: ${pi.buyerCompany || ''}`],
      [`${isExport ? 'Date' : '발행일'}: ${pi.date || ''}    ${isExport ? 'Currency' : '통화'}: ${cur}`],
      [],
    ];
    const ws = window.XLSX.utils.aoa_to_sheet(meta);
    window.XLSX.utils.sheet_add_json(ws, rows, { origin: 'A5' });
    ws['!cols'] = [{ wch: 5 }, { wch: 16 }, { wch: 40 }, { wch: 14 }, { wch: 16 }, { wch: 10 }, { wch: 8 }, { wch: 14 }, { wch: 16 }];
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, isExport ? 'PI' : '거래확인서');
    const safeNo = String(pi.piNo || 'PI').replace(/[^a-zA-Z0-9가-힣\s-]/g, '').trim() || 'PI';
    window.XLSX.writeFile(wb, `${safeNo}.xlsx`);
    showToast(`${rows.length}개 품목을 엑셀로 내보냈습니다.`, 'success');
  };


  const [selectedFabricIdForQuote, setSelectedFabricIdForQuote] = useState('');

  const [editingCategoryOld, setEditingCategoryOld] = useState(null);
  const [editingCategoryNew, setEditingCategoryNew] = useState('');

  // OLD CALCULATION LOGICS MOVED TO HOOKS

  // 원단·원사 엑셀 (백업 · 양식 · 일괄 등록) — hooks/domains/useExcelIO.js
  const {
    handleBackupFabrics, handleBackupYarns,
    handleDownloadTemplate, handleFileUpload,
    handleDownloadYarnTemplate, handleYarnFileUpload,
  } = useExcelIO({
    isXlsxReady, costSettings, showToast, saveBatchToCloud,
    savedFabrics, yarnLibrary, setYarnLibrary,
    fileInputRef, yarnFileInputRef, setIsBulkModalOpen, setIsYarnBulkModalOpen,
  });

  // OLD SUPPLIER LOGICS MOVED TO HOOKS

  const handleSaveCategoryEdit = async (oldName, newName) => {
    const safeNewName = String(newName || '').trim();
    if (!safeNewName) { alert("카테고리 이름을 입력해주세요."); return; }
    const upperNew = safeNewName.toUpperCase();
    const upperOld = oldName ? String(oldName).toUpperCase() : null;

    try {
      setSyncStatus('syncing');
      let updatedCats = [...categories];

      if (upperOld) {
        updatedCats = updatedCats.map(c => String(c).toUpperCase() === upperOld ? upperNew : c);
        const yarnsToUpdate = yarnLibrary.filter(y => String(y.category).toUpperCase() === upperOld);

        // Y1: 부분 실패 처리 — 청크 단위 결과 수신 후 사용자에게 명확히 안내
        const result = await updateYarnCategories(yarnsToUpdate, upperNew);
        if (result.failed.length > 0) {
          alert(
            `⚠️ 카테고리 일괄 변경 중 ${result.failed.length}/${result.totalAttempted}건 실패\n\n` +
            `성공: ${result.success}건\n실패: ${result.failed.length}건\n\n` +
            `실패한 원사 ID 일부:\n${result.failed.slice(0, 5).join(', ')}${result.failed.length > 5 ? ` 외 ${result.failed.length - 5}건` : ''}\n\n` +
            `네트워크 상태 확인 후 다시 시도해주세요. 카테고리 자체는 저장됩니다.`
          );
        }
      } else {
        if (!updatedCats.map(c => String(c).toUpperCase()).includes(upperNew)) updatedCats.push(upperNew);
      }

      await writeSettingsList('yarnCategories', { set: [...new Set(updatedCats)] });
      setEditingCategoryOld(null); setEditingCategoryNew(''); setIsCategoryModalOpen(false);
      setSyncStatus('saved'); showToast('카테고리가 저장되었습니다.', 'success');
    } catch (e) {
      setSyncStatus('error'); alert(`오류 발생: ${e.message}`);
    }
  };

  const handleDeleteCategory = async (catName) => {
    const isUsed = yarnLibrary.some(y => String(y.category).toUpperCase() === String(catName).toUpperCase());
    if (isUsed) { alert("🚨 이 카테고리를 사용 중인 원사가 있어서 삭제할 수 없습니다. 원사를 먼저 다른 카테고리로 변경하세요."); return; }
    if (window.confirm(`'${catName}' 카테고리를 삭제하시겠습니까?`)) {
      const newCats = categories.filter(c => String(c).toUpperCase() !== String(catName).toUpperCase());
      await writeSettingsList('yarnCategories', { set: newCats });
      showToast('카테고리가 삭제되었습니다.', 'success');
    }
  };

  // 카테고리 합치기: sources(없앨 카테고리들)의 원사를 target(남길 카테고리)으로 일괄 재분류 후 sources 삭제
  const handleMergeCategories = async (sources, target) => {
    const upperTarget = String(target || '').trim().toUpperCase();
    const upperSources = [...new Set((sources || []).map(s => String(s).trim().toUpperCase()))]
      .filter(s => s && s !== upperTarget);
    if (!upperTarget) { alert('남길(대상) 카테고리를 선택해주세요.'); return; }
    if (upperSources.length === 0) { alert('합칠 카테고리를 1개 이상 선택해주세요.'); return; }
    if (!window.confirm(
      `[${upperSources.join(', ')}] → [${upperTarget}] (으)로 합칩니다.\n\n` +
      `해당 카테고리의 원사가 모두 '${upperTarget}'(으)로 바뀌고, 합쳐진 카테고리는 목록에서 삭제됩니다.\n계속하시겠습니까?`
    )) return;

    try {
      setSyncStatus('syncing');
      const yarnsToUpdate = yarnLibrary.filter(y => upperSources.includes(String(y.category || '').toUpperCase()));
      if (yarnsToUpdate.length > 0) {
        const result = await updateYarnCategories(yarnsToUpdate, upperTarget);
        if (result.failed.length > 0) {
          alert(
            `⚠️ 카테고리 합치기 중 ${result.failed.length}/${result.totalAttempted}건 실패\n\n` +
            `성공: ${result.success}건 / 실패: ${result.failed.length}건\n\n` +
            `네트워크 상태 확인 후 다시 시도해주세요. (카테고리 목록 정리는 진행됩니다)`
          );
        }
      }
      // categories 목록에서 sources 제거, target 유지
      const remaining = categories.filter(c => !upperSources.includes(String(c).toUpperCase()));
      if (!remaining.map(c => String(c).toUpperCase()).includes(upperTarget)) remaining.push(upperTarget);
      await writeSettingsList('yarnCategories', { set: [...new Set(remaining)] });

      // 현재 보고 있던 필터가 합쳐져 사라진 카테고리면 전체로 되돌림
      if (upperSources.includes(String(yarnFilterCategory).toUpperCase())) setYarnFilterCategory('All');

      setIsCategoryModalOpen(false);
      setSyncStatus('saved');
      showToast(`${upperSources.length}개 카테고리를 '${upperTarget}'(으)로 합쳤습니다.`, 'success');
    } catch (e) {
      setSyncStatus('error'); alert(`오류 발생: ${e.message}`);
    }
  };

  const handleSaveBuyer = async (newName) => {
    const safeNewName = String(newName || '').trim().toUpperCase();
    if (!safeNewName) { alert("바이어 상호명을 입력해주세요."); return; }
    if (buyers.includes(safeNewName)) { alert("이미 등록된 바이어입니다."); return; }
    try {
      setSyncStatus('syncing');
      // arrayUnion: 서버에서 원자적으로 추가 — 로컬 state 무관, 다른 기기 동시 추가도 안전
      await writeSettingsList('buyers', { add: [safeNewName] });
      setSyncStatus('saved'); showToast('새로운 바이어가 추가되었습니다.', 'success');
    } catch (e) {
      setSyncStatus('error'); alert(`오류 발생: ${e.message}`);
    }
  };

  const handleDeleteBuyer = async (buyerName) => {
    const isUsed = savedQuotes.some(q => String(q.buyerName).toUpperCase() === String(buyerName).toUpperCase());
    if (isUsed) { if (!window.confirm("이미 이 바이어로 작성된 견적 히스토리가 있습니다. 그래도 목록에서 삭제하시겠습니까? (기존 히스토리는 유지됩니다)")) return; }
    else if (!window.confirm(`'${buyerName}' 바이어를 목록에서 삭제하시겠습니까?`)) return;

    // arrayRemove: 서버에서 해당 항목만 원자적으로 제거 (다른 항목 보호)
    await writeSettingsList('buyers', { remove: [buyerName] });
    showToast('바이어가 삭제되었습니다.', 'success');
  };

  // OLD QUOTATION LOGICS MOVED TO HOOKS

  // 바이어 견적서 내보내기 (PDF 인쇄 · 엑셀) — hooks/domains/useQuoteExport.js
  const { isPdfGenerating, pdfKind, pdfQuote, handleDownloadPDF, handleDownloadQuoteExcel } =
    useQuoteExport({ quoteInput, isXlsxReady, showToast });

  // [R1] 견적 판매가·표기(calcQuotePrice / formatQuotePrice 등)는 utils/quoteModel.js 에 있음.
  //   각 자식 컴포넌트(PDFRenderer/QuotationPage/QuoteHistoryPage)가 직접 import해서 사용

  const uniqueSuppliers = ['All', ...new Set(yarnLibrary.flatMap(y => (y.suppliers || []).map(s => String(s.name).toUpperCase())).filter(Boolean))];
  const dynamicCategories = [...new Set([...(categories || [])])].filter(Boolean);

  const filteredYarns = yarnLibrary.filter(y => {
    const matchCategory = yarnFilterCategory === 'All' || String(y.category || '').toUpperCase() === yarnFilterCategory;
    const matchSupplier = yarnFilterSupplier === 'All' || (y.suppliers || []).some(s => String(s.name || '').toUpperCase() === yarnFilterSupplier);
    const matchSearch = String(y.name || '').toLowerCase().includes(String(yarnSearchTerm || '').toLowerCase()) ||
      String(y.remarks || '').toLowerCase().includes(String(yarnSearchTerm || '').toLowerCase());
    return matchCategory && matchSupplier && matchSearch;
  });

  const uniqueAuthors = ['All', ...new Set(savedQuotes.map(q => String(q.authorName || 'Unknown')))];
  const filteredQuotesList = savedQuotes.filter(q => {
    const matchAuthor = quoteAuthorFilter === 'All' || String(q.authorName || 'Unknown') === quoteAuthorFilter;
    const matchBuyer = quoteBuyerFilter === '' || String(q.buyerName || '').toLowerCase().includes(String(quoteBuyerFilter || '').toLowerCase());
    const matchDate = quoteDateFilter === '' || q.date === quoteDateFilter;
    const matchMarket = quoteMarketFilter === 'All' || q.marketType === quoteMarketFilter;
    return matchAuthor && matchBuyer && matchDate && matchMarket;
  });

  const yarnSelectOptions = yarnLibrary.map(y => {
    const defSup = y.suppliers?.find(s => s.isDefault) || y.suppliers?.[0] || {};
    return { id: y.id, name: `${y.name} [${defSup.name || '기본'}]`, price: defSup.price, currency: defSup.currency };
  });

  if (authLoading) return <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white font-bold animate-pulse">GRUBIG 시스템 접속 중...</div>;
  if (!user) return <LoginScreen handleLogin={handleLogin} handleEmailLogin={handleEmailLogin} />;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col print:bg-white relative">
      <Toast notification={notification} setNotification={setNotification} />

      {/* ✅ 상단 가로 네비게이션 (TopNav, Sidebar.jsx에 정의) */}
      <Sidebar
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        activeTab={activeTab}
        setActiveTab={requestSetActiveTab}
        viewMode={viewMode}
        setViewMode={setViewMode}
        syncStatus={syncStatus}
        handleLogout={handleLogout}
        exchangeRates={exchangeRates}
        exchangeRatesMeta={exchangeRatesMeta}
        onCommitExchangeRate={saveExchangeRate}
      />

      <div className="flex-1 p-4 md:p-8 print:p-0 print:overflow-visible relative w-full overflow-x-hidden">

        {/* TAB: 원단 관리 — 원단 + 설계서 보관함 합침 (2026-12-13), 고치기 · 새 원단은 늘 설계서 창 (2026-12-18 원가 계산기 없앰)
            예전 'calculator' 탭 이름으로 와도 원단 관리 */}
        {(activeTab === 'calculator' || activeTab === 'list') && (
          <FabricListPage
            fabrics={savedFabrics}
            viewMode={viewMode}
            fabricSearchTerm={fabricSearchTerm}
            setFabricSearchTerm={setFabricSearchTerm}
            handleBackupFabrics={handleBackupFabrics}
            setIsBulkModalOpen={setIsBulkModalOpen}
            expandedFabricId={expandedFabricId}
            setExpandedFabricId={setExpandedFabricId}
            calculateCost={calculateCost}
            handleDeleteFabric={handleDeleteFabric}
            designSheets={designSheets}
            devRequests={devRequests}
            knitFactories={knitFactories}
            knitConfig={knitConfig}
            handleEditSheet={handleEditSheet}
            setIsDesignSheetModalOpen={setIsDesignSheetModalOpen}
            resetSheetForm={resetSheetForm}
            startSheetFromFabric={startSheetFromFabric}
            startItemSheet={startItemSheet}
            restoreFromDrop={restoreFromDrop}
            handleDeleteSheet={handleDeleteSheet}
            exchangeRates={exchangeRates}
            yarnLibrary={yarnLibrary}
            costSettings={costSettings}
            onOpenCostSettings={openCostSettings}
            onOpenTagImport={() => setTagImportOpen(true)}
          />
        )}

        {/* YARNS */}
        {activeTab === 'yarns' && (
          <YarnLibraryPage
            filteredYarns={filteredYarns}
            editingYarnId={editingYarnId}
            resetYarnForm={resetYarnForm}
            handleBackupYarns={handleBackupYarns}
            setIsYarnBulkModalOpen={setIsYarnBulkModalOpen}
            yarnInput={yarnInput}
            setYarnInput={setYarnInput}
            dynamicCategories={dynamicCategories}
            handleAddSupplier={handleAddSupplier}
            handleSupplierChange={handleSupplierChange}
            handleDeleteHistoryItem={handleDeleteHistoryItem}
            handleRemoveSupplier={handleRemoveSupplier}
            handleSaveYarn={handleSaveYarn}
            yarnFilterCategory={yarnFilterCategory}
            setYarnFilterCategory={setYarnFilterCategory}
            setIsCategoryModalOpen={setIsCategoryModalOpen}
            yarnSearchTerm={yarnSearchTerm}
            setYarnSearchTerm={setYarnSearchTerm}
            yarnFilterSupplier={yarnFilterSupplier}
            setYarnFilterSupplier={setYarnFilterSupplier}
            uniqueSuppliers={uniqueSuppliers}
            handleEditYarn={handleEditYarn}
            handleDeleteYarn={handleDeleteYarn}
            yarnLibrary={yarnLibrary}
            setYarnLibrary={setYarnLibrary}
            exchangeRates={exchangeRates}
            yarnSuppliers={yarnSuppliers}
            setActiveMasterModal={setActiveMasterModal}
            yarnPage={yarnPage}
            setYarnPage={setYarnPage}
            costSettings={costSettings}
            onOpenCostSettings={openCostSettings}
            saveBatchToCloud={saveBatchToCloud}
          />
        )}

        {/* QUOTATION */}
        {/* TAB: 견적서 (작성 + 히스토리 병합 워크스페이스) */}
        {(activeTab === 'quotation' || activeTab === 'quoteHistory') && (
          <QuotationWorkspacePage
            navGuardRef={navGuardRef}
            // ── 작성 폼(QuotationPage)용 ──
            quoteInput={quoteInput}
            setQuoteInput={setQuoteInput}
            handleSaveQuote={handleSaveQuote}
            savedQuotes={savedQuotes}
            setSavedQuotes={setSavedQuotes}
            handleDownloadPDF={handleDownloadPDF}
            handleDownloadQuoteExcel={handleDownloadQuoteExcel}
            handleNewQuote={handleNewQuote}
            handleQuoteSettingChange={handleQuoteSettingChange}
            handleRecalcQuote={handleRecalcQuote}
            handleQuoteMarginChange={handleQuoteMarginChange}
            handleBulkMarginRateChange={handleBulkMarginRateChange}
            handleQuoteItemMarginChange={handleQuoteItemMarginChange}
            handleToggleShownTier={handleToggleShownTier}
            handleResetTierDefaults={handleResetTierDefaults}
            handleQuoteExcludeChange={handleQuoteExcludeChange}
            handleRemoveItemsFromQuote={handleRemoveItemsFromQuote}
            handleCopyToCustom={handleCopyToCustom}
            handleAddCustomFabric={handleAddCustomFabric}
            handleCustomItemChange={handleCustomItemChange}
            handleRemoveCustomItems={handleRemoveCustomItems}
            handleCustomExcludeChange={handleCustomExcludeChange}
            previewRunningRow={previewRunningRow}
            handleSaveRunningRow={handleSaveRunningRow}
            handleReleaseRunningRow={handleReleaseRunningRow}
            previewSmallLotRow={previewSmallLotRow}
            handleSaveSmallLotRow={handleSaveSmallLotRow}
            handleReleaseSmallLotRow={handleReleaseSmallLotRow}
            selectedFabricIdForQuote={selectedFabricIdForQuote}
            setSelectedFabricIdForQuote={setSelectedFabricIdForQuote}
            savedFabrics={savedFabrics}
            handleAddFabricToQuote={handleAddFabricToQuote}
            handleRemoveItemFromQuote={handleRemoveItemFromQuote}
            createQuoteItem={createQuoteItem}
            showToast={showToast}
            handleGridPaste={handleGridPaste}
            exchangeRates={exchangeRates}
            buyers={buyers}
            setIsBuyerModalOpen={setIsBuyerModalOpen}
            yarnLibrary={yarnLibrary}
            // ── 히스토리 목록(QuoteHistoryPage)용 ──
            quoteBuyerFilter={quoteBuyerFilter}
            setQuoteBuyerFilter={setQuoteBuyerFilter}
            quoteDateFilter={quoteDateFilter}
            setQuoteDateFilter={setQuoteDateFilter}
            quoteMarketFilter={quoteMarketFilter}
            setQuoteMarketFilter={setQuoteMarketFilter}
            quoteAuthorFilter={quoteAuthorFilter}
            setQuoteAuthorFilter={setQuoteAuthorFilter}
            uniqueAuthors={uniqueAuthors}
            filteredQuotesList={filteredQuotesList}
            setActiveTab={setActiveTab}
            handleDeleteQuote={handleDeleteQuote}
            handleDuplicateQuote={handleDuplicateQuote}
            {...partnerBag}
          />
        )}

        {/* TAB: 컬렉션 관리 (영업 - 아티클 묶음) */}
        {activeTab === 'collection' && (
          <CollectionPage
            collections={collections}
            savedFabrics={savedFabrics}
            yarnLibrary={yarnLibrary}
            isXlsxReady={isXlsxReady}
            showToast={showToast}
            collectionInput={collectionInput}
            editingCollectionId={editingCollectionId}
            handleCollectionChange={handleCollectionChange}
            resetCollectionForm={resetCollectionForm}
            handleSaveCollection={handleSaveCollection}
            handleEditCollection={handleEditCollection}
            handleDeleteCollection={handleDeleteCollection}
            addArticlesToCollection={addArticlesToCollection}
            removeArticleFromCollection={removeArticleFromCollection}
            updateArticleMemo={updateArticleMemo}
            moveArticle={moveArticle}
            sortCollectionArticles={sortCollectionArticles}
          />
        )}

        {/* TAB: 고객 상담 관리 (영업) — 상담 · 상담 원단 · 스와치 발송 · 견적 연결 (EZ-TEX 상담을 GRP로, 2026-12-13) */}
        {activeTab === 'counsel' && (
          <CounselPage
            {...counselHook}
            counsels={counsels}
            savedFabrics={savedFabrics}
            yarnLibrary={yarnLibrary}
            collections={collections}
            quotes={savedQuotes}
            onPrintQuote={(q) => handleDownloadPDF(q, 'standard')}
            onDownloadSwatchTags={tagHook.downloadSwatches}
            navGuardRef={navGuardRef}
            user={user}
            showToast={showToast}
            {...partnerBag}
          />
        )}

        {/* TAB: PI / 거래확인서 (영업) */}
        {activeTab === 'proformaInvoice' && (
          <ProformaInvoicePage
            piInput={piInput}
            setPIInput={setPIInput}
            editingPIId={editingPIId}
            handlePIChange={handlePIChange}
            setMarketType={setMarketType}
            handleNewPI={handleNewPI}
            handleRegeneratePINo={handleRegeneratePINo}
            resetPIForm={resetPIForm}
            addPIItem={addPIItem}
            removePIItem={removePIItem}
            handleItemChange={handleItemChange}
            addItemFromFabric={addItemFromFabric}
            handleSavePI={handleSavePI}
            handleEditPI={handleEditPI}
            handleDuplicatePI={handleDuplicatePI}
            handleDeletePI={handleDeletePI}
            handlePrintPI={handlePrintPI}
            handleDownloadPIExcel={handleDownloadPIExcel}
            proformaInvoices={proformaInvoices}
            savedFabrics={savedFabrics}
            buyers={buyers}
            setIsBuyerModalOpen={setIsBuyerModalOpen}
            onOpenSettings={() => setIsPISettingsOpen(true)}
            {...partnerBag}
          />
        )}

        {/* TAB: LAB-DIP (생산) — 공장 의뢰 + 바이어 발송 (예전 영업 ▾ Lab-Dip 발송) */}
        {/* TAB: 홈 — 생산 대시보드 (첫 화면 · 2026-12-20) */}
        {activeTab === 'home' && (
          <DashboardPage
            orders={productionOrders}
            labdips={labdips}
            stockYarns={stockYarns}
            stepDefs={productionStepDefs}
            designSheets={designSheets}
            savedFabrics={savedFabrics}
            yarnLibrary={yarnLibrary}
            masters={{ knittingFactories, dyeingFactories, yarnSuppliers }}
            orderActions={orderActions}
            stockActions={stockHook}
            labdipActions={labdipHook}
            onOpenOrder={openProductionOrder}
            onOpenLabdip={openLabdipFromHome}
            onOpenStock={openStockFromHome}
            onOpenClosing={openProductionClosing}
            onMakeTestRequest={openTestRequestFromOrder}
            user={user}
            showToast={showToast}
          />
        )}

        {/* TAB: 생산 ▾ 비축사 (2026-12-20) */}
        {activeTab === 'stockYarn' && (
          <StockYarnPage
            stockYarns={stockYarns}
            orders={productionOrders}
            yarnLibrary={yarnLibrary}
            yarnSuppliers={yarnSuppliers}
            stockActions={stockHook}
            onOpenOrder={openProductionOrder}
            openRequest={stockFocus}
            onOpenHandled={() => setStockFocus(null)}
          />
        )}

        {activeTab === 'labdip' && (
          <LabdipPage
            {...labdipHook}
            labdips={labdips}
            labdipSamples={labdipSamples}
            sampleActions={labdipSampleHook}
            savedFabrics={savedFabrics}
            yarnLibrary={yarnLibrary}
            dyeingFactories={dyeingFactories}
            devRequests={devRequests}
            designSheets={designSheets}
            onOpenFactoryMaster={() => setActiveMasterModal({ key: 'dyeingFactories', title: '염가공처 사전 등록 관리', description: '자주 거래하는 염색소 및 후가공 업체를 미리 등록해 관리할 수 있습니다. (LAB-DIP 공장 목록도 여기서)', icon: Droplets })}
            onPrint={handlePrintLabdip}
            openRequest={labdipFocus}
            onOpenHandled={() => setLabdipFocus(null)}
            navGuardRef={navGuardRef}
            user={user}
            {...partnerBag}
          />
        )}

        {/* TAB: 시험성적서 (생산) — KOTITI 의뢰서 · 성적서 PDF 읽기 · FDS (2026-11-29) */}
        {activeTab === 'testReport' && (
          <TestReportPage
            records={testReports}
            fdsDocs={fabricDataSheets}
            orders={productionOrders}
            fabrics={savedFabrics}
            designSheets={designSheets}
            yarnLibrary={yarnLibrary}
            user={user}
            testSettings={testRequestSettings}
            onSaveTestSettings={saveTestRequestSettings}
            fdsSettings={fdsSettings}
            onSaveFdsSettings={saveFdsSettings}
            buyers={buyers}
            calculateCost={calculateCost}
            {...testReportHook}
            showToast={showToast}
            pendingRequest={pendingTestRequest}
            onPendingHandled={() => setPendingTestRequest(null)}
          />
        )}

        {/* TAB: 개발 현황 (의뢰 등록 + 진행현황 통합) */}
        {activeTab === 'devStatus' && (
          <DevStatusPage
            knitFactories={knitFactories}
            knitConfig={knitConfig}
            getBlankDevInput={getBlankDevInput}
            devRequests={devRequests}
            designSheets={designSheets}
            devInput={devInput}
            editingDevId={editingDevId}
            handleDevChange={handleDevChange}
            handleSpecChange={handleSpecChange}
            handleSaveDevRequest={handleSaveDevRequestSynced}
            handleEditDevRequest={handleEditDevRequest}
            handleDeleteDevRequest={handleDeleteDevRequest}
            resetDevForm={resetDevForm}
            createDesignSheetFromDev={createDesignSheetFromDev}
            initFromDevRequest={initFromDevRequest}
            updateDevStatus={updateDevStatus}
            handleEditSheet={(sheet) => { handleEditSheet(sheet); setIsDesignSheetModalOpen(true); }}
            handleDeleteSheet={handleDeleteSheet}
            linkSheetToDevRequest={linkSheetToDevRequest}
            unlinkSheetFromDevRequest={unlinkSheetFromDevRequest}
            saveDocToCloud={saveDocToCloud}
            setStage={setStage}
            dropDesignSheet={dropDesignSheet}
            // 샘플 진행은 생산 현황에서 (대표님 요청 2026-10-10) — 개발 의뢰 현황 한 표: EZ-TEX 등록 → 샘플 오더(표에서 빠짐)
            registerEztexOrderNo={registerEztexOrderNo}
            productionOrders={productionOrders}
            onOpenProductionOrder={openProductionOrder}
            labdips={labdips}
            extendDevDeadline={extendDevDeadline}
            analysisBag={analysisBag}
            onNewSelfSheet={() => { resetSheetForm(); setIsDesignSheetModalOpen(true); }}
            setActiveTab={setActiveTab}
            user={user}
            buyers={buyers}
            generateDevOrderNo={generateDevOrderNo}
            setIsBuyerModalOpen={setIsBuyerModalOpen}
            setIsDesignSheetModalOpen={setIsDesignSheetModalOpen}
            dropDevWithSheet={dropDevWithSheet}
            restoreFromDrop={restoreFromDrop}
            {...partnerBag}
          />
        )}

        {/* TAB: 설계서 작성 (팝업 모달 형태) */}
        {isDesignSheetModalOpen && (
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 md:p-8 overflow-x-hidden">
            <div className="w-full max-w-[1800px] relative bg-transparent mx-auto" onClick={e => e.stopPropagation()}>
              <DesignSheetPage
                mainDetails={mainDetails}
                sheetInput={sheetInput}
                editingSheetId={editingSheetId}
                handleSheetChange={handleSheetChange}
                handleSectionChange={handleSectionChange}
                handleSheetYarnChange={handleSheetYarnChange}
                handleCostInputChange={handleCostInputChange}
                handleSaveSheet={handleSaveSheet}
                handleDeleteSheet={handleDeleteSheet}
                resetSheetForm={resetSheetForm}
                setStage={setStage}
                restoreFromDrop={restoreFromDrop}
                // 단계 바를 누를 때 저장 안 한 변경이 있으면 저장부터 (저장본으로 단계 이동 — 2026-10-10)
                isSheetDirty={sheetGuard.isDirty}
                onSavedKeepOpen={keepSheetOpen}
                getDesignCost={getDesignCost}
                yarnSelectOptions={yarnSelectOptions}
                yarnLibrary={yarnLibrary}
                user={user}
                viewMode={viewMode}
                setActiveTab={(tab) => { if (tab === 'devStatus' || tab === 'list') setIsDesignSheetModalOpen(false); }}
                exchangeRates={exchangeRates}
                devRequests={devRequests}
                setSheetInput={setSheetInput}
                linkAndConfirm={linkAndConfirm}
                closeModal={() => setIsDesignSheetModalOpen(false)}
                sampleOrder={editingSheetId ? sheetOrderOf(editingSheetId) : null}
                labdips={labdips}
                onOpenProductionOrder={openOrderFromSheet}
                onRequestClose={requestCloseSheet}
                designSheets={designSheets}
                knittingFactories={knittingFactories}
                knitFactories={knitFactories}
                knitConfig={knitConfig}
                onAddKnitCylinder={knitFactoryHook.addCylinderFromSheet}
                dyeingFactories={dyeingFactories}
                machineTypes={machineTypes}
                structures={structures}
                setActiveMasterModal={setActiveMasterModal}
                savedFabrics={savedFabrics}
                saveSheetAndRegisterFabric={saveSheetAndRegisterFabric}
                tempDesignSheets={tempDesignSheets}
                onLoadTempSheet={loadTempToSheet}
                onLoadDesignSheet={loadSheetAsTemplate}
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
                costSettings={costSettings}
                onOpenCostSettings={openCostSettings}
                // 성적서 · FDS 칸 (아이템화된 설계서 — 2026-12-13)
                testBag={sheetTestBag}
                // TAG · 부가 정보 — SWATCH TAG · 헹거 스티커 (2026-12-13)
                tagOptions={hangerStickerOptions}
                onOpenTagSettings={() => setTagSettingsOpen(true)}
                onDownloadSwatch={downloadSwatchOne}
                onDownloadHanger={tagHook.downloadHangerForItem}
                // 분석표 — 설계서 옆 칸 (번수 바꿔보기 · 분석표 값으로 채우기, 2026-12-20)
                analysisBag={analysisBag}
              />
            </div>
          </div>
        )}
        <UnsavedChangesDialog
          open={sheetLeavePending}
          message="작성 중인 설계서에 저장하지 않은 변경사항이 있어요. 저장할까요?"
          onSave={saveSheetAndClose}
          onDiscard={closeSheetEditor}
          onKeepEditing={() => setSheetLeavePending(false)}
        />
        {/* 설계서 저장할 때 '바꾼 칸 사유' 창 — 저장 버튼 · 단계 이동 · 인쇄 · 원단 등록 · 닫을 때 저장 모두 (2026-11-30) */}
        <SpecReasonDialog ask={specReasonAsk} onAnswer={answerSpecReasons} />
        {/* TAG 목록 설정 (CATEGORY · WEIGHT 구분 · CARE · FUNCTION) — 설계서 · 원가 계산기 'TAG · 부가 정보' 칸 [목록 고치기] (2026-12-13) */}
        {tagSettingsOpen && (
          <StickerSettingsModal
            options={hangerStickerOptions}
            stickers={hangerStickers}
            fabrics={savedFabrics}
            onSave={saveHangerStickerOptions}
            onClose={() => setTagSettingsOpen(false)}
          />
        )}
        {/* EZ-TEX TAG 가져오기 — 원단 관리 머리줄 (2026-12-13) */}
        {tagImportOpen && (
          <TagImportModal
            fabrics={savedFabrics}
            designSheets={designSheets}
            stickers={hangerStickers}
            options={hangerStickerOptions}
            onSaveOptions={saveHangerStickerOptions}
            onSave={tagHook.saveFabricTagInfos}
            onClose={() => setTagImportOpen(false)}
            showToast={showToast}
          />
        )}

        {/* TAB: 가설계서(레시피) 관리 */}
        {activeTab === 'tempDesign' && (
          <TempDesignSheetListPage
            getBlankTempInput={getBlankTempInput}
            yarnLibrary={yarnLibrary}
            tempDesignSheets={tempDesignSheets}
            tempInput={tempInput}
            setTempInput={setTempInput}
            editingTempId={editingTempId}
            handleTempChange={handleTempChange}
            handleTempSectionChange={handleTempSectionChange}
            handleTempYarnChange={handleTempYarnChange}
            handleTempCostInputChange={handleTempCostInputChange}
            handleTempCostNestedChange={handleTempCostNestedChange}
            handleSaveTemp={handleSaveTemp}
            handleEditTemp={handleEditTemp}
            handleDeleteTemp={handleDeleteTemp}
            resetTempForm={resetTempForm}
            getTempDesignCost={getTempDesignCost}
            yarnSelectOptions={yarnSelectOptions}
            user={user}
            viewMode={viewMode}
            exchangeRates={exchangeRates}
            knittingFactories={knittingFactories}
            knitFactories={knitFactories}
            knitConfig={knitConfig}
            onAddKnitCylinder={knitFactoryHook.addCylinderFromSheet}
            dyeingFactories={dyeingFactories}
            machineTypes={machineTypes}
            structures={structures}
            addMasterItem={addMasterItem}
            setActiveMasterModal={setActiveMasterModal}
            isTempModalOpen={isTempDesignSheetModalOpen}
            setIsTempModalOpen={setIsTempDesignSheetModalOpen}
            DesignSheetPage={DesignSheetPage}
            resetSheetForm={resetSheetForm}
            setIsDesignSheetModalOpen={setIsDesignSheetModalOpen}
            setSheetInput={setSheetInput}
            loadTempToSheet={loadTempToSheet}
            designSheets={designSheets}
            loadSheetToTemp={loadSheetToTemp}
            costSettings={costSettings}
            onOpenCostSettings={openCostSettings}
            onDownloadPDF={handleDownloadPDF}
            onDownloadQuoteExcel={handleDownloadQuoteExcel}
          />
        )}

        {activeTab === 'mainDetail' && (
          <MainDetailPage
            getBlankDetailInput={getBlankDetailInput}
            mainDetails={mainDetails}
            savedFabrics={savedFabrics}
            detailInput={detailInput} setDetailInput={setDetailInput}
            editingDetailId={editingDetailId} setEditingDetailId={setEditingDetailId}
            handleDetailChange={handleDetailChange} handleTestChange={handleTestChange}
            addTest={addTest} removeTest={removeTest}
            handleSaveDetail={handleSaveDetail} handleEditDetail={handleEditDetail}
            handleDeleteDetail={handleDeleteDetail} resetDetailForm={resetDetailForm}
            handleQuickStatusChange={handleQuickStatusChange}
            handleBulkPaste={handleBulkPaste}
            productionOrders={productionOrders}
          />
        )}


        {/* TAB: 생산 현황 (v8 — 엑셀형 현황표 / 오더별 간트, 상세창·LOT 편집 포함) */}
        {activeTab === 'orderList' && (
          <OrderListPage
            onMakeTestRequest={openTestRequestFromOrder}
            orders={productionOrders}
            drafts={productionDrafts}
            actions={orderActions}
            masters={{ knittingFactories, dyeingFactories, yarnSuppliers }}
            stepDefs={productionStepDefs}
            customSteps={productionSteps}
            onSaveCustomSteps={saveProductionSteps}
            savedFabrics={savedFabrics}
            yarnLibrary={yarnLibrary}
            {...partnerBag}
            // 설계서 샘플 오더 (대표님 요청 2026-10-10) — 설계서 열기 · 아이템화(개발/설계 현황과 같은 함수) · Drop · 복원
            designSheets={designSheets}
            mainDetails={mainDetails}
            devRequests={devRequests}
            sheetActions={{
              open: openSheetEditor,
              itemize: (sheetId) => setStage(sheetId, 'articled', { confirmed: true }), // 확인 창은 생산 현황에서 이미 띄움
              drop: dropDesignSheet,
              dropWithDev: dropDevWithSheet, // 개발 의뢰가 있는 샘플 → Drop 사유 창 → 의뢰·설계서·샘플 오더 같이
              restore: restoreFromDrop,
              syncEztex: syncEztexFromOrder, // 샘플 오더 order# 를 고치면 설계서 EZ-TEX O/D NO.도 같이
              // 설계서 없는 신제품 샘플 (대표님 요청 2026-10-19): 새 설계서 작성 / 작성 중인 설계서 연결
              //  연결 = 그 설계서에 이 오더 번호를 EZ-TEX O/D NO.로 [등록] (개발/설계 현황 [등록]과 같은 함수 → '샘플 진행' + 연결)
              //  strict: 샘플 오더 연결까지 돼야 성공 — 실패하면 연결 창이 닫히지 않고 그대로 (2026-10-19 검토)
              create: openNewSheetForOrder,
              link: (sheetId, orderNumber) => registerEztexOrderNo(sheetId, orderNumber, { strict: true }),
            }}
            stockYarns={stockYarns}
            focusRequest={productionFocus}
            onFocusHandled={() => setProductionFocus(null)}
          />
        )}

        {/* TAB: 리포트 */}
        {activeTab === 'orderReport' && (
          <ReportPage orders={productionOrders} stepDefs={productionStepDefs} />
        )}

        {/* TAB: 계산기 (생산 — 선염: 스트라이프 원사 배분 · 멜란지 수량 비율, 2026-10-07) */}
        {activeTab === 'productionCalc' && (
          <ProductionCalcPage
            calcs={yarnDyeCalcs}
            dyeCalcInput={dyeCalcInput}
            setDyeCalcInput={setDyeCalcInput}
            editingDyeCalcId={editingDyeCalcId}
            dyeCalcDirty={dyeCalcDirty}
            newDyeCalc={newDyeCalc}
            loadDyeCalc={loadDyeCalc}
            saveDyeCalc={saveDyeCalc}
            deleteDyeCalc={deleteDyeCalc}
            discardDyeCalc={discardDyeCalc}
            orders={productionOrders}
            savedFabrics={savedFabrics}
            yarnLibrary={yarnLibrary}
            navGuardRef={navGuardRef}
            showToast={showToast}
          />
        )}

        {/* TAB: 편직처 기계 현황 (개발 — 예전 편직처 엑셀을 옮김, 2026-11-23) */}
        {activeTab === 'knitFactory' && (
          <KnitFactoryPage
            knitFactories={knitFactories}
            designSheets={designSheets}
            orders={orders}
            knittingFactories={knittingFactories}
            knitConfig={knitConfig}
            onSaveKnitConfig={saveKnitConfigWithRenames}
            kakaoMapKey={kakaoMapKey}
            onSaveKakaoMapKey={saveKakaoMapKey}
            geocode={geocodeKnitFactory}
            navGuardRef={navGuardRef}
            onAlignSheets={alignSheetsToKnit}
            tempDesignSheets={tempDesignSheets}
            savedFabrics={savedFabrics}
            {...knitFactoryHook}
            onOpenSheet={(sheet) => { handleEditSheet(sheet); setIsDesignSheetModalOpen(true); }}
          />
        )}

        {/* TAB: 헹거 스티커 (기타 — TAG 엑셀 양식 그대로 뽑기, 2026-10-14) */}
        {activeTab === 'hangerSticker' && (
          <HangerStickerPage
            stickers={hangerStickers}
            savedFabrics={savedFabrics}
            yarnLibrary={yarnLibrary}
            stickerOptions={hangerStickerOptions}
            onSaveStickerOptions={saveHangerStickerOptions}
            saveSticker={saveSticker}
            deleteSticker={deleteSticker}
            downloadStickers={downloadStickers}
          />
        )}

        {/* 모달 3종 (엑셀 업로드 2 + 카테고리 관리) */}
        {isBulkModalOpen && (<div className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl p-6 relative"><button onClick={() => setIsBulkModalOpen(false)} className="absolute right-4 top-4 text-slate-400 hover:text-slate-600"><X className="w-6 h-6" /></button><h3 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2"><FileSpreadsheet className="w-6 h-6 text-emerald-600" /> 원단 엑셀 일괄 등록</h3><div className="space-y-4"><div className="p-4 bg-slate-50 rounded-xl border border-slate-200"><p className="text-sm font-bold text-slate-700 mb-2">1. 양식 다운로드 (원사정보 포함됨)</p><button onClick={handleDownloadTemplate} className="w-full flex justify-center items-center gap-2 bg-white border border-slate-300 py-2 rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"><Download className="w-4 h-4" /> 양식 다운로드 (.xlsx)</button></div><div className="p-4 bg-slate-50 rounded-xl border border-slate-200"><p className="text-sm font-bold text-slate-700 mb-2">2. 파일 업로드</p><label className="w-full flex flex-col items-center justify-center h-32 border-2 border-dashed border-slate-300 rounded-lg cursor-pointer bg-white hover:bg-slate-50 transition-colors"><Upload className="w-8 h-8 text-slate-400 mb-2" /><span className="text-sm text-slate-500 font-medium">클릭하여 엑셀 파일 선택</span><input type="file" className="hidden" accept=".xlsx, .xls" onChange={handleFileUpload} ref={fileInputRef} /></label></div></div></div></div>)}
        {isYarnBulkModalOpen && (<div className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl p-6 relative"><button onClick={() => setIsYarnBulkModalOpen(false)} className="absolute right-4 top-4 text-slate-400 hover:text-slate-600"><X className="w-6 h-6" /></button><h3 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2"><FileSpreadsheet className="w-6 h-6 text-emerald-600" /> 원사 엑셀 일괄 등록</h3><div className="space-y-4"><div className="p-4 bg-slate-50 rounded-xl border border-slate-200"><p className="text-sm font-bold text-slate-700 mb-2">1. 양식 다운로드</p><button onClick={handleDownloadYarnTemplate} className="w-full flex justify-center items-center gap-2 bg-white border border-slate-300 py-2 rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"><Download className="w-4 h-4" /> 원사 양식 다운로드 (.xlsx)</button><p className="text-[11px] text-slate-500 mt-2 leading-relaxed">수입 원사는 <b>Import</b> 열에 <b>Y</b>, <b>ImportCountry</b> 열에 나라 이름(예: 중국)을 넣어 주세요. 나라를 비우면 중국으로 등록돼요. 기본 공급처는 <b>IsDefault</b> 열에 <b>Y</b>.</p><p className="text-[11px] text-slate-500 mt-1 leading-relaxed">이미 있는 원사 이름이면 새로 만들지 않고 그 원사의 공급처를 더하거나 값을 고쳐요 (빈 칸은 그대로, 수입을 끄려면 Import에 <b>N</b>). 원사 백업 파일을 고쳐서 다시 올려도 돼요.</p><p className="text-[11px] text-slate-500 mt-1 leading-relaxed">섬유 조성은 <b>Fibers</b> 열에 <b>Merino Wool 87 / Nylon 13</b>처럼 (합계 100%). 비우면 그대로예요.</p></div><div className="p-4 bg-slate-50 rounded-xl border border-slate-200"><p className="text-sm font-bold text-slate-700 mb-2">2. 파일 업로드</p><label className="w-full flex flex-col items-center justify-center h-32 border-2 border-dashed border-slate-300 rounded-lg cursor-pointer bg-white hover:bg-slate-50 transition-colors"><Upload className="w-8 h-8 text-slate-400 mb-2" /><span className="text-sm text-slate-500 font-medium">클릭하여 엑셀 파일 선택</span><input type="file" className="hidden" accept=".xlsx, .xls" onChange={handleYarnFileUpload} ref={yarnFileInputRef} /></label></div></div></div></div>)}

        {/* Category Manager Modal */}
        <CategoryModal
          isOpen={isCategoryModalOpen}
          onClose={() => setIsCategoryModalOpen(false)}
          categories={categories}
          editingCategoryOld={editingCategoryOld}
          setEditingCategoryOld={setEditingCategoryOld}
          editingCategoryNew={editingCategoryNew}
          setEditingCategoryNew={setEditingCategoryNew}
          handleSaveCategoryEdit={handleSaveCategoryEdit}
          handleDeleteCategory={handleDeleteCategory}
          handleMergeCategories={handleMergeCategories}
          yarnLibrary={yarnLibrary}
        />

        {/* Master Data Manager Modal */}
        {activeMasterModal && (
          <MasterDataModal
            isOpen={true}
            onClose={() => setActiveMasterModal(null)}
            title={activeMasterModal.title}
            description={activeMasterModal.description}
            icon={activeMasterModal.icon}
            items={
              activeMasterModal.key === 'knittingFactories' ? knittingFactories :
              activeMasterModal.key === 'dyeingFactories' ? dyeingFactories :
              activeMasterModal.key === 'machineTypes' ? machineTypes :
              activeMasterModal.key === 'structures' ? structures :
              activeMasterModal.key === 'yarnSuppliers' ? yarnSuppliers : []
            }
            onAdd={(name) => addMasterItem(activeMasterModal.key, name)}
            onDelete={(name) => removeMasterItem(activeMasterModal.key, name)}
          />
        )}

        {/* Buyer Manager Modal (Reusing MasterDataModal) */}
        <MasterDataModal
          isOpen={isBuyerModalOpen}
          onClose={() => setIsBuyerModalOpen(false)}
          title="바이어 사전 등록 관리"
          description={<span>ℹ️ 이곳에 바이어를 등록해 두면 견적서 작성 시 <b>오타 없이 정확하고 빠르게</b> 바이어를 선택할 수 있습니다.</span>}
          icon={Users}
          items={buyers}
          onAdd={handleSaveBuyer}
          onDelete={handleDeleteBuyer}
        />

        {/* PDF Document */}
        <PDFRenderer
          isPdfGenerating={isPdfGenerating}
          printRef={printRef}
          quoteInput={pdfQuote || quoteInput}
          kind={pdfKind}
        />

        {/* PI / 거래확인서 인쇄 문서 (off-screen, body.printing-pi 일 때만 노출) */}
        <PIPrintSheet pi={selectedPIForPrint} piSettings={piSettings} />

        {/* PI 설정(은행정보/약관) 모달 — 열릴 때만 마운트해 설정값 재시드 */}
        {isPISettingsOpen && (
          <PISettingsModal
            onClose={() => setIsPISettingsOpen(false)}
            piSettings={piSettings}
            onSave={savePISettings}
            showToast={showToast}
          />
        )}

        {/* 원가 설정 모달 — 열릴 때만 마운트해 설정값 재시드 (원단 관리·원가 표의 ⚙ 버튼) */}
        {isCostSettingsOpen && (
          <CostSettingsModal
            onClose={() => setIsCostSettingsOpen(false)}
            costSettings={costSettings}
            onSave={saveCostSettings}
            showToast={showToast}
            savedFabrics={savedFabrics}
            designSheets={designSheets}
            tempDesignSheets={tempDesignSheets}
            yarnLibrary={yarnLibrary}
            initialFocus={costSettingsFocus}
          />
        )}

        {/* L/D 인쇄 문서 (off-screen, body.printing-labdip 일 때만 노출) — 바이어 시트 / 공장 의뢰서 중 하나만 그려짐 */}
        <LabdipPrintSheet sheet={labdipPrint} />
        <LabdipRequestSheet sheet={labdipPrint} />
      </div>
    </div>
  );
};

export default App;