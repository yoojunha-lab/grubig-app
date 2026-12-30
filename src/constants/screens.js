import {
  Home, FileText, FileSignature, Boxes, Activity, FileSpreadsheet, Box, Factory, FileCheck, LayoutDashboard, FlaskConical,
  PackageCheck, SwatchBook, ClipboardCheck, TrendingUp, Calculator, Tag, MessagesSquare,
} from 'lucide-react';

// ============================================================
// 화면 목록 — 위 메뉴(Sidebar) · 화면 탭(ScreenTabs) · 새 창(?screen=) 이 같이 씀 (2026-12-30, 예전엔 Sidebar 안에만)
//  새 화면을 만들면 여기 한 줄 + App.jsx 에 <ScreenPane tab="…"> 한 덩이
//  tab: 화면 이름(코드) · label: 메뉴 · 탭에 보이는 이름
// ============================================================

// 그룹 정의: 활성 탭이 어느 그룹에 속하는지 판단 + 드롭다운 항목 렌더링
//  2026-12-13 대표님 '원단 카테고리 없애고 개발 쪽으로 모두 옮기자' — 원단 관리(설계서 보관함과 합침) · 원사 라이브러리는 개발 아래로
export const NAV_GROUPS = [
  {
    key: 'sales',
    label: '영업',
    color: 'indigo',
    items: [
      { tab: 'counsel',      label: '고객 상담 관리', icon: MessagesSquare }, // EZ-TEX 고객 상담을 GRP로 — 상담 · 스와치 발송 · 견적 연결 (2026-12-13)
      { tab: 'quotation',    label: '견적서', icon: FileText },
      { tab: 'proformaInvoice', label: 'PI / 거래확인서', icon: FileSignature },
      { tab: 'collection',   label: '컬렉션 관리', icon: Boxes },
    ],
  },
  {
    key: 'development',
    label: '개발',
    color: 'violet',
    items: [
      { tab: 'devStatus',  label: '개발/설계 현황', icon: Activity },
      { tab: 'list',       label: '원단 관리', icon: FileSpreadsheet },  // 원단 + 설계서 보관함 합침 (설계서 있는 원단 · 설계 없이 등록한 원단 — 2026-12-13)
      { tab: 'yarns',      label: '원사 라이브러리', icon: Box },
      { tab: 'knitFactory', label: '편직처 기계 현황', icon: Factory },   // 예전 편직처 엑셀 — 게이지·인치로 기계 찾기 (2026-11-23)
      { tab: 'mainDetail', label: '메인/QC 디테일 시트', icon: FileCheck },
    ],
  },
  {
    key: 'production',
    label: '생산',
    color: 'teal',
    items: [
      { tab: 'orderMain',   label: '생산 현황 · 메인', icon: LayoutDashboard }, // 메인 / 샘플 화면을 나눔 (2026-12-30 — constants/production PRODUCTION_SCREENS)
      { tab: 'orderSample', label: '생산 현황 · 샘플', icon: FlaskConical },
      { tab: 'stockYarn',   label: '비축사', icon: PackageCheck },     // 오더 없이 미리 발주한 원사 — 입고 예정 · 부분 입고 · 오더 연결 (2026-12-20)
      { tab: 'labdip',      label: 'LAB-DIP', icon: SwatchBook },      // 영업 ▾ 'Lab-Dip 발송'에서 옮김 — 공장 의뢰 + 바이어 발송 (2026-10-27)
      { tab: 'testReport',  label: '시험성적서', icon: ClipboardCheck }, // KOTITI 의뢰서 · 성적서 PDF 읽기 · FDS (2026-11-29)
      { tab: 'orderReport', label: '리포트', icon: TrendingUp },
      { tab: 'productionCalc', label: '계산기', icon: Calculator },   // 선염 계산기 (스트라이프 원사 배분·멜란지 수량 비율)
    ],
  },
  {
    key: 'etc',
    label: '기타',
    color: 'amber',
    items: [
      { tab: 'hangerSticker', label: '헹거 스티커', icon: Tag },     // TAG 엑셀 양식 그대로 스티커 뽑기 (2026-10-14)
    ],
  },
];

export const HOME_TAB = 'home';
const HOME_SCREEN = { tab: HOME_TAB, label: '홈', icon: Home, color: 'slate' };

/** 모든 화면 (홈이 맨 앞) — { tab, label, icon, color } */
export const SCREENS = [HOME_SCREEN, ...NAV_GROUPS.flatMap(g => g.items.map(it => ({ ...it, color: g.color })))];
export const screenOf = (tab) => SCREENS.find(s => s.tab === tab) || HOME_SCREEN;
export const isScreen = (tab) => SCREENS.some(s => s.tab === tab);
