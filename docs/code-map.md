# 그루빅 ERP 코드 지도

어디에 무엇이 있는지 찾는 문서입니다. 2026-12-30까지는 `CLAUDE.md`(§1 표 · §3 폴더 구조 · §8 목록)와 용어 사전 §5-E에 있던 내용을 옮겼습니다.

- **§1 폴더 구조** — 파일마다 하는 일
- **§2 데이터 연결** — Firestore 문서끼리 어떻게 이어지는지
- **§3 공용 부품 · 함수** — 새로 만들기 전에 여기서 먼저 찾기 (자세한 규칙은 §3-A)
- **§4 어느 문서 어느 절** — 대표님이 이렇게 말씀하시면 어디부터 읽을지

> 새 파일 · 공용 부품 · 문서 절이 생기면 **여기**에 적습니다. `CLAUDE.md`에는 길게 적지 않습니다. 화면 모양 규칙은 `docs/ui-guide.md`.

---

## 1. 폴더 구조

```
GRUBIG-APP/
├── src/
│   ├── apps/
│   │   ├── App.jsx              # 최상위 앱 (라우팅, 전역 상태, 훅 결합)
│   │   └── main.jsx             # React 진입점
│   │
│   ├── pages/                   # 화면 단위 페이지
│   │   ├── DashboardPage.jsx           # 홈 — 생산 대시보드 (첫 화면 · 공정 칸으로 묶은 엑셀형 표 · 칩 · 줄에서 상태 바꾸기 · [연장] · 줄 누르면 그 자리 입력 창(생산 현황 창 그대로) · order# → 생산 현황 — 2026-12-20)
│   │   ├── StockYarnPage.jsx           # 생산 ▾ 비축사 (오더 없이 미리 발주한 원사 — 진행중·입고완료·중지 탭 · 부분 입고 · 연결된 오더 · [연장])
│   │   ├── DevStatusPage.jsx           # 개발/설계 현황 — 제목 · 거르기 한 줄 + 단계 줄(바로 가기 · 지연 · 임박 · 오늘 신규) + 목록 하나(개발 건 하나 = 한 줄 ▸ 펼치기, 단계 이름 줄로 나눔 — 의뢰 4단계 · 설계서 작성 · 샘플 진행 · 칸 접기) · 분석표 · 보관함 · [더보기 ▾] 개발 통계 · 단계 안내 (컴팩트 2026-12-30 — 목록은 dashboard/DevList, 줄 계산은 utils/devRowModel)
│   │   ├── OrderListPage.jsx           # 생산 현황 (현황표·간트, 메인/샘플, 설계서 샘플 오더 — 샘플 끝내기·아이템화 대기·샘플 Drop)
│   │   ├── ReportPage.jsx              # 리포트 (생산 통계 — [전체·메인·샘플], Drop 샘플은 완료 통계에서 뺌)
│   │   ├── DesignSheetPage.jsx         # 원단 설계서 작성 문서 — 탭 [설계서 · 단가 · 정보] (2026-12-18 — 단가 탭 = 예전 원단 관리 원가 계산기) (새 설계서 위 [설계서 불러오기] — 기존 설계서 스펙 복사해서 시작)
│   │   ├── MainDetailPage.jsx          # 메인/QC 디테일 시트
│   │   ├── FabricListPage.jsx          # 개발 ▾ 원단 관리 — 원단 + 설계서 보관함 합침 (제목 · 거르기 한 줄 + 원단 하나 = 한 줄 ▸ 펼치기 · 30개씩 페이지 · 줄 · ✎ · [설계서 만들기] = 늘 설계서 창 · [새 원단 ▾] 설계서로 시작/아이템으로 바로 등록 · 찾기·편직처/기종/게이지·정렬 · [더보기 ▾] DROP 보관함·원가 설정·EZ-TEX TAG·엑셀·백업 — 2026-12-13, 원가 계산기 창은 2026-12-18 없앰, 컴팩트 2026-12-30)
│   │   ├── YarnLibraryPage.jsx         # 개발 ▾ 원사 라이브러리 (제목 · 거르기 한 줄 + 원사 하나 = 한 줄 ▸ 공급처 모두·단가 기록 · 30개씩 페이지 · 줄을 누르면 원사 창 · 분류/공급처 거르기 · 이름·공급처·섬유·번수로 찾기 · [더보기 ▾] 업체별 일괄변경·수입 운반비·업체 관리·분류 관리·엑셀·백업 — 컴팩트 2026-12-30)
│   │   ├── QuotationWorkspacePage.jsx  # 영업 ▾ 견적서 — 목록 한 줄 표 ▸ 펼치기 ↔ 왼쪽 견적 목록 + 견적서 · 이전/다음 · '저장할까요?' (2026-12-30 고객 상담 관리와 같은 짜임 — 예전 QuotationPage · QuoteHistoryPage를 합침, 화면 조각은 components/quote)
│   │   ├── ProformaInvoicePage.jsx     # 영업 ▾ PI(수출 Proforma Invoice) · 거래확인서(내수) 작성
│   │   ├── CollectionPage.jsx          # 영업 ▾ 컬렉션 관리 (시즌·전시회·바이어별 아티클 묶음 — 인쇄·엑셀)
│   │   ├── ProductionCalcPage.jsx      # 생산 ▾ 계산기 (선염 — 스트라이프 원사 배분·멜란지 수량 비율, 저장 목록)
│   │   ├── KnitFactoryPage.jsx         # 개발 ▾ 편직처 기계 현황 ([편직처] 목록 → 상세 / [기계로 찾기] / [지도] · 기계 종류 설정 · 정리본 가져오기)
│   │   ├── CounselPage.jsx             # 영업 ▾ 고객 상담 관리 (제목 · 거르기 한 줄 · 목록 한 줄 표 ▸ 펼치기 ↔ 왼쪽 상담 목록 + 상세(접는 칸) · 이전/다음 · '저장할까요?' — 2026-12-29 컴팩트)
│   │   ├── LabdipPage.jsx              # 생산 ▾ LAB-DIP (진행중·컨펌대기중·완료 탭 · 목록 · 작성 화면 · 진행 창 · [시료 관리])
│   │   ├── TestReportPage.jsx          # 생산 ▾ 시험성적서 (결과 대기·성적서 받음·아이템별 결과 · FDS 탭 · 의뢰서/FDS 인쇄 · 성적서 PDF 올리기)
│   │   └── HangerStickerPage.jsx       # 기타 ▾ 헹거 스티커 (저장된 스티커 목록 · 체크해서 엑셀 다운로드)
│   │
│   ├── hooks/
│   │   ├── useExternalScripts.js       # SheetJS 외부 스크립트 로더
│   │   ├── useUnsavedGuard.js          # 팝업 '저장 안 한 변경' 확인 (UnsavedChangesDialog와 같이)
│   │   ├── useGuardedModal.js          # 입력 팝업 공통 — 저장 중 잠금 + 닫을 때 '저장할까요?' (useUnsavedGuard 위에 — 새 의뢰 · 메인 디테일 · 원사 · 분석표 · 시험성적서 창들 · 원단기타견적 줄 창 · 원가 설정 · PI 설정 · 조직 고치기)
│   │   ├── useFloatingList.js          # 고르는 목록을 화면 기준으로 띄우기 (스크롤되는 창 안에서도 안 잘림 — SearchableSelect)
│   │   ├── useLiveDocs.js              # 저장소 목록에서 문서 찾기 — 늘 지금 것 · 방금 저장한 것까지 (고객 상담 · LAB-DIP · 설계서 · 견적서 · 원사 · 컬렉션 · 비축사 · PI · 계산기)
│   │   ├── useLeaveGuard.js            # 작성 화면을 떠날 때 '저장할까요?' (다른 문서 · 목록 · 화면 탭 닫기) — 저장되는 동안 [계속 편집]을 누르면 안 나감 (고객 상담 · LAB-DIP · 견적서 · PI · 계산기 · 편직처 기계 수정)
│   │   ├── useSheetWindow.js           # 설계서 창 — 열기 · [내려두기] · 갈아타기 · 닫을 때 '저장할까요?' · [생산 현황 열기] (App 에서 뺌 2026-12-30, 내용 저장은 useDesignSheet)
│   │   ├── useDialogForm.js            # 작은 입력 창 공통 값·저장 안 한 변경·저장 중 잠금 (LAB-DIP 진행 창·시료 창 — 틀은 labdip/LabdipDialogShell)
│   │   ├── useMarketRate.js            # 실시간 환율 (참고용 — 화면 위 내수·수출 환율 칸 옆)
│   │   ├── useFitToViewport.js         # 스크롤 상자 높이를 화면에 남은 높이로 (생산 현황 현황표·간트 — 가로 스크롤바 늘 화면 맨 아래)
│   │   ├── useScreenTabs.js            # 화면 탭 — 열어 둔 화면 · 옮기기 · 닫기('저장할까요?') · 새로고침 뒤 되살리기 · 새 창으로(openScreenWindow)
│   │   ├── useScreen.js                # 이 부품이 어느 화면에 있는지 · 지금 보이는지(useScreenActive) · 저장 안 함 알리기(useUnsavedMark · useUnsavedCheck)
│   │   ├── useWideScreen.js            # 탭 줄이 보이는 폭(768px 이상)인지
│   │   ├── useOrderEditHelpers.js      # 생산 현황 입력 창 보조 값 (원사 창 제안·염색소·검사처·외주처·예상 YD 스펙 yieldSpecOf · 설계서/원단 찾기) — 생산 현황 · 홈 공용 (2026-12-20)
│   │   ├── useColWidths.js             # 표 칸 폭 끌어서 조절 + 이 컴퓨터에 기억 (손잡이는 common/ColResizeHandle — 생산 현황 현황표)
│   │   ├── useListWorkspace.js         # 목록 ↔ 작성이 한 화면인 곳의 움직임 (열기 · 이전/다음 · 페이지 따라가기 · 나가기 확인 · 두 칸 높이 — 고객 상담 · 견적서)
│   │   ├── useOpenRows.js              # 목록 줄 ▸ 펼치기 — 펼친 줄 기억 · 모두 펼치기 (고객 상담 · 견적서 · 개발/설계 현황 · 원단 관리 · 원사 라이브러리)
│   │   ├── useWideBox.js               # 목록 상자 폭 재기 — 좁으면(좁은 PC · [글자 크기] 크게) 칸을 줄임 (개발/설계 현황 · 원단 관리 · 원사 라이브러리)
│   │   ├── useCurrentRowInView.js      # 왼쪽 목록에서 지금 연 줄이 보이게 스크롤 (고객 상담 · 견적서)
│   │   ├── useZoomPref.js              # [글자 크기] 보통·크게·아주 크게 고르기 + 이 컴퓨터에 기억 (생산 현황·개발/설계 현황·원단 관리·원사 라이브러리·견적서·고객 상담·설계서 창 설계서·단가 탭 등 — 키 목록은 ui-guide §5-D, 버튼은 common/ZoomToggle)
│   │   ├── useFoldPref.js              # 칸 펼침·접힘 + 이 컴퓨터에 기억 (원가 표 ③ 구간별 산출·소량 견적 칸 — 머리는 common/FoldHead)
│   │   ├── useSheetPrint.js            # A4 종이 인쇄 (body.printing-sheet — KOTITI 의뢰서·FDS, 시험성적서 화면·설계서 성적서 칸 공용)
│   │   └── domains/                    # 도메인별 비즈니스 로직 훅
│   │       ├── useDevRequest.js        # 개발 의뢰 CRUD + 상태 전이 + Drop 사유 (원가 견적은 2026-11-29 없앰 — 저장된 costQuote 는 문서에 남지만 안 씀)
│   │       ├── useDesignSheet.js       # 설계서 CRUD + 단계 전이 + 원단 연동 + EZ-TEX 등록 → 생산 현황 샘플 오더 (sampleOrderLink) + Drop·복원 + 기존 설계서 불러오기 (loadSheetAsTemplate — 스펙만 복사, copiedFrom)
│   │       ├── useOrder.js             # 생산 현황 오더 (칸 단위 즉시 저장·가납기·생지 출고(선염/후염)·상태 기록(성적서·컨펌)·LOT 외관검사 차수·마무리 체크·원사 사종 줄·재고 사용·설계서 샘플 오더 sheetOrderLink — Drop 표시 dropInfo·구분 잠금(메인/신제품/재샘플 — changeOrderKind 사유)·출고 끝 자동 완료(마무리와 상관없이 — completeShippedOrders [완료로 넘기기]))
│   │       ├── useMainDetail.js        # 메인/QC 디테일
│   │       ├── useFabric.js            # 원단 관리 — 원단 삭제 · 원가 계산 (원단 고치기 · [생지 러닝] 체크는 설계서 저장 — 2026-12-18 원가 계산기 폼 없앰)
│   │       ├── useYarn.js              # 원사 라이브러리 — 저장(단가 기록 · 다른 PC가 고친 칸은 그대로 — yarnDocModel.mergeYarn)·삭제(원단 · 설계서 · 안 끝난 고객 상담 견적이 쓰면 막음)·공급처 줄 (Firestore yarns)
│   │       ├── useExcelIO.js           # 원단·원사 엑셀 (백업·양식·한꺼번에 등록 — 결과를 돌려주고 창(common/ExcelUploadModal)이 보여 줌, 칸 이름은 utils/excelColumns)
│   │       ├── useQuoteExport.js       # 견적서 PDF 인쇄·엑셀 내보내기
│   │       ├── useYarnDyeCalc.js       # 생산 ▾ 계산기 — 선염 계산 저장·불러오기·삭제 (Firestore yarnDyeCalcs)
│   │       ├── useKnitFactory.js       # 개발 ▾ 편직처 기계 현황 — 저장·삭제·메모·확인일·지금 가마 바꾸기·지도 위치·종류 이름 바꾸기·정리본 가져오기 (Firestore knitFactories) + 설계서 편직처 목록 이름 넣기/빼기
│   │       ├── useTestReport.js        # 생산 ▾ 시험성적서 — 의뢰·성적서 저장(testReports) + 생산 현황 컬러 발행중·합격·불합격 · FDS 저장(fabricDataSheets)
│   │       ├── useSwatchAnalysis.js    # 개발 ▾ 분석표 — 저장(분석 번호 붙이기 · 의뢰 접수 → '분석 중')·설계안만 저장·삭제 (Firestore swatchAnalyses)
│   │       ├── useCounsel.js           # 영업 ▾ 고객 상담 관리 — 저장(상담 번호 붙이기)·삭제·즐겨찾기(사람마다)·복제·저장 안 한 변경 (Firestore counsels)
│   │       ├── useLabdip.js            # 생산 ▾ LAB-DIP — 저장(L/D NO. 붙이기)·진행 버튼(도착·발송·결과·2차 의뢰·Drop·되돌리기)·복제·삭제·납기 연장 extendLabdipDue(홈) (Firestore labdips)
│   │       ├── useLabdipSample.js      # LAB-DIP [시료 관리] — 넣기·쓰기·세어서 맞추기·메모·지우기 (Firestore labdipSamples — L/D 투입은 useLabdip 쪽)
│   │       ├── useStockYarn.js         # 생산 ▾ 비축사 — 저장·상태·연장·연결 풀기·삭제 (Firestore stockYarns — 저장하면 연결된 오더 사종 줄도 따라 저장)
│   │       ├── useHangerSticker.js     # 헹거 스티커 저장·삭제 (Firestore hangerStickers) + 엑셀 다운로드 (양식 그대로 — itemOf로 설계서 화면 값도)
│   │       ├── useTagInfo.js           # TAG · 부가 정보 — SWATCH TAG 엑셀(아이템 하나·고객 상담 한 번에) · 설계서 헹거 스티커 엑셀 · EZ-TEX TAG 가져오기 저장(원단 + 연결된 설계서)
│   │       ├── useCollection.js        # 영업 ▾ 컬렉션 — 묶음 저장·아티클 담기/빼기·ART 순서로 정렬 (Firestore collections)
│   │       ├── usePartner.js           # 거래처 — 상호·주소·담당자·연락처 저장 (Firestore partners, 예전 buyers 목록은 처음 한 번 옮김)
│   │       ├── useProformaInvoice.js   # PI·거래확인서 저장 (Firestore proformaInvoices)
│   │       └── useQuotation.js         # 견적
│   │
│   ├── components/
│   │   ├── common/              # 공통 UI (Toast, SearchableSelect(찾아서 고르는 칸 — 목록은 화면 기준 · 화살표 · Enter), **ModalFrame(새 팝업 창 틀 — 제목 줄 · 버튼 줄)** · modalStyle.js(창 버튼 · 입력 칸 모양) · ModalBackdrop(팝업 배경 — 늘 화면 기준) · modalStack.js(겹친 창 순서 — Esc는 맨 위 창만), **PickTableModal(하나 고르면 끝나는 창 — 찾기 + 표)** · PickSearch(그 찾기 줄), MasterDataModal(목록 고치기 — 편직처 · 염가공처 · 조직 …), ExcelUploadModal(엑셀로 한꺼번에 등록 — 양식 받기 · 올리기 · 결과), TitleCount(제목 옆 '10건 중 3건'), ListHead(목록 제목 줄 [지우기] · 찾기 칸 · 빈 목록 안내), UnsavedChangesDialog(저장할까요?), AttachField(작은 첨부파일 칸 — 고객 상담), ZoomToggle([글자 크기] '가 가 가'), Pager(페이지 버튼 '‹ 1 2 3 ›'), DropMenu(버튼 여러 개 → 드롭다운 '[+ 담기 ▾]' · 줄 끝 [⋯] · 제목 줄 [더보기 ▾]), FilterSelect(목록 위 거르기 칸 — 고르면 남색), ExpandButton(줄 앞 ▸) · ExpandRow(펼친 칸 '이름 | 내용' 한 줄), CheckAllBox(표 머리 '모두 고르기'), SearchPickField(등록해 둔 이름 고르는 칸 — 찾기 + 목록, 창 안에서도 안 잘림), FoldHead(접는 칸 머리 ▸/▾ · 접히면 요약), ColResizeHandle(표 머리글 경계선 — 끌어서 칸 폭), ExtendDateDialog(연장 창 — 사유·같이 미뤄요, 홈·비축사), autoCellStyle.js(자동 계산 칸 파랑 — ERP 전체) 등) + CategoryModal(원사 분류 관리 — 추가·이름 바꾸기·합치기·삭제), PartnerSelectField(거래처 고르는 칸 — 직접 적기·[거래처로 등록])·PartnerPickerModal(거래처 고르는 창 — 찾기·새 거래처·고치기·삭제)
│   │   ├── home/                # 홈 대시보드 (두 칸 화면) — DashSummary(위 두 칸: [공정 현황] 숫자 표 DashMatrix · [확인할 것] 카드 DashAlertCards · 거르기 중 표시 DashFilterBadge) · DashboardParts(줄 DashRow · 공정 묶음 작은 표 DashLanePanel(접기 · 이 칸만 크게) · 휴대폰 DashLaneCards · order# → 생산 현황) · dashTableStyle.js(칸 폭 DASH_COLS · 칸 모양 DASH_T · 두 칸 폭 DASH_TWO_COL) · DashEditPopover(줄 누르면 뜨는 생산 현황 입력 창 — 현황표와 같은 부품·저장)
│   │   ├── stockYarn/           # 비축사 — StockYarnEditModal(입력 창 — 입고 기록(부분 입고)·연결된 오더·연장 기록)
│   │   ├── layout/              # Sidebar(위 메뉴), ScreenTabs(화면 탭 줄), ScreenPane(화면 하나 — 안 보일 때 숨기기만 하고 살려 둠 · App 의 화면들은 모두 TabScreen), LoginScreen
│   │   ├── dashboard/           # 개발/설계 현황 — DevList(목록 — PC 한 줄 표 · 휴대폰 카드 · 단계 이름 줄 · ▸ 펼치기), DevRowParts(한 줄의 부품, PC · 휴대폰 같이 — 바이어 RowBuyer · 표시 RowChips(아이템 1/2 · L/D · ⚠ 기계 현황 · '← ○○에서' …) · 단계 칸 StageCell(고르기 · 며칠째 · 회신 대기) · 납기 DueDate · [연장] DueExtend · 다음 할 일 NextStep · 줄 끝 [⋯] RowMore), devTableStyle.js(칸 폭 devListCols · 줄 안 모양 DEV_ROW · 비축사/시료 관리 표가 쓰는 DEV_T), DevStageBar(단계 줄 — 바로 가기 · 지연 · 임박 · 오늘 신규), DevGuidePanel(단계 안내), DevStatsPanel(개발 통계), DevRequestFormModal(의뢰 창 — 폭/중량·바이어 특이사항 칸), DevLinkModal(설계서 · 분석표를 의뢰에 연결 — 고르는 창), DevArchiveModal(보관함·Drop 사유별 보기·아이템화 카드 걸린 날), DevDropModal(Drop 사유 — 타겟 단가), DevExtendDueModal(납기 연장 창 — 새 납기·사유·같이 미뤄요) · DevRequestPrintSheet(개발 의뢰서 인쇄 — 편직처 전달용/내부 전달용, 한 장에 맞추기)
│   │   ├── order/               # 생산 현황 — sheet/(현황표·⋯ 메뉴·입력 창: Process·ProvisionalDue·GreigeOut(선염/후염·kg)·LotEditor(염색소·배색량·예상 YD)·ColorPopovers(컨펌·성적서)·Inspection(LOT별 1차·2차)·Ship·Closing(마무리)·StepManager(공정 추가)·Yarn(원사 — 사종 줄·재고 사용·원사염색)), gantt/(간트·GanttAddMenu [+]·GanttDateMenu 날짜 → 그 날에 넣기), common/(SheetLinkChips '설계서' 표시·SampleCloseDialog 샘플 끝내기·OrderKindChip 구분 표시·AddOrderMenu [+ 오더 추가 ▾]·OrderKindDialog 구분 바꾸기·LinkSheetDialog 작성 중인 설계서 연결·SkipBar 컨펌/외관검사 '안 함'(SkippedPopover 창)·SkipChip 회색 '안 함·재고 사용·생지 재고'·PopoverShell(저장할까요?)·StatusSelect 상태 드롭다운·TrackEditor 상태 기록·StepChip(YarnDyeChip)·QcResultSection 상세창 '메인/QC 결과'), OrderDetailModal · MobileOrderList(휴대폰 오더 카드)
│   │   │   ├── sheet/           # ProductionSheet(현황표) · SheetCells(현황표 바로 고치는 칸) · OrderMenuPopover(⋯ 메뉴) · 입력 창: YarnPopover(원사)·ProcessPopover(공정)·ProvisionalDuePopover(가납기)·GreigeOutPopover(생지 출고)·LotEditor(LOT)·ColorPopovers(컨펌·성적서)·InspectionPopover(외관검사)·PpSwatchPopover(pp · 스와치)·ShipPopover(출고)·ClosingPopover(마무리)·StepManagerPopover(공정 추가) · popoverForm(입력 창 공용 — Enter 저장·수량 칸·출고 줄)
│   │   │   ├── gantt/           # OrderGantt(간트) · ganttLayout(막대 자리 계산) · GanttAddMenu([+]) · GanttDateMenu(날짜 → 그 날에 넣기) · DayNotePopover(날짜 메모)
│   │   │   └── common/          # 위 목록 + CellLine(칸 한 줄·bal. 글자) · OutLines(출고 줄) · QtyLines(수량 표시) · PopoverFooter([취소] [저장]) · usePopoverSave(창 저장·닫기) · YarnDyeChip(원사염색 한 줄)
│   │   ├── design/              # DesignStepper (진행 단계 바)
│   │   ├── analysis/            # 분석표 — AnalysisEditorModal(작성 창 — 원단·시료·루프장 51코·원사 표·특기사항·번수 바꿔보기), AnalysisPlanPanel(번수 바꿔보기 설계안 — 작성 창·설계서 옆 칸 공용), AnalysisPrintSheet('GRUBIG 분석표' A4 인쇄), AnalysisHub(보관함 + 작성 창 — body 포털), SheetAnalysisPanel(설계서 옆 분석표 칸 · [분석표 값으로 채우기] 창), AnalysisParts(번수 칸·뜻 줄·인쇄 고르기·의뢰 칩)
│   │   ├── main-detail/         # 메인/QC — MainDetailFormModal(작성 창·비고·저장 중 잠금), OrderLotPicker(생산 현황에서 고르기 — 오더·컬러·LOT, 폼 값 그대로), QcResultTable(QC 결과 표 — 설계서 칸·생산 현황 상세창 공용)
│   │   ├── design-sheet/        # 설계서 전용 (SheetCells(설계서 서식 칸 Th·Td·GroupRow·NoteCell·TInput·TTextarea·TSelect·SectionBar·SectionEn — 분석표도 같이) + sheetCellStyle.js(cellSpan·valueText·SHEET_CELL_GRID·SECTION_TITLE·CELL_ADD_BTN·HEAD_BTN · _MAIN · _PLAIN · _DANGER), SheetTabs(설계서 창 탭 — 설계서 · 단가 · 정보), DropSheetModal(원단 관리 [더보기 ▾] → DROP 보관함) · DropSheetCard(그 창의 카드), SheetTemplatePickerModal(설계서 불러오기 — 고르는 창), StructurePickerModal(조직 고르기 · 직접 적기), SheetQcModal(메인 디테일 시트 연동 현황), DesignSheetPrintSheet(편직처용·염색소용 인쇄), SheetSampleOrderPanel(샘플 오더 칸·실측 vs 설계), SheetTestFdsPanel(아이템화된 설계서 '성적서 · FDS' 칸 — 성적서 목록·올리기·FDS 상태·'다름'·바이어 전달 기록), HistoryFieldLine(변경 이력 옛 값→새 값·칸 사유), SpecReasonDialog(저장할 때 바꾼 칸 사유 창), FieldHistoryButton(칸 오른쪽 위 🕘 칸 이력))
│   │   ├── fabric/              # 원단 관리 — FabricList(목록 — PC 한 줄 표 · 휴대폰 카드) · FabricExpand(▸ 펼친 칸 — 설계서 띠 · 스펙 · 편직 · 가공 · 구간별 원가 · 생산 조건, 보기만) · fabricTableStyle.js(칸 폭 fabricListCols · 한 쪽 30개) · fabricRowModel.js(목록 줄 buildFabricRows · 찾기 · 원가 한 번만 fabricCostOf · 원단 ↔ 설계서 findLinkedSheet) · FabricLotQty(목록 MOQ · MCQ 값 — PC · 휴대폰) · FabricLotQtyInputs(MOQ·MCQ 직접 넣는 칸 — 설계서 단가 탭·원단기타견적 창 + [생지 러닝 아이템] 체크(설계서만 — 2026-12-18))
│   │   ├── yarn/                # 원사 라이브러리 — YarnList(목록 — PC 한 줄 표 · 휴대폰 카드) · YarnExpand(▸ 펼친 칸 — 공급처 모두 · 단가 기록, 보기만) · YarnParts(분류 칩 · 수입 표시 · 운반비 · 확인 배지) · yarnTableStyle.js(칸 폭 yarnListCols · 한 쪽 30개) · yarnRowModel.js(한 줄 계산 getYarnRowInfo · 찾기 · 거르기 · 정렬 filterYarnList · 거르기 목록 yarnFilterOptions · 섬유 조성 한 줄 YarnFiberLine) · YarnEditModal(원사 창 — 공급처마다 내수 단가 바로 보임 · '저장할까요?') · YarnFiberEditor(원사 창 '섬유 조성' 칸 · [이름에서 채우기]) · YarnBulkModal(업체별 일괄변경) · YarnPickerModal(원사 고르는 창 + 칸 YarnPickField — 분석표 · 설계서)
│   │   ├── quote/               # PDFRenderer (견적서 PDF — 소량 견적 방식 MOQ 칸·서차지 표·소량 견적 컬러별 표), QuoteList(견적 목록 — 표 · 왼쪽 목록 · 휴대폰 카드), QuoteForm(견적서 작성 화면 — 머리 줄 · 기본 정보 · 창들), QuoteStdSection('기준 견적' 칸 — 단가 조건 한 줄 · 품목 한 줄 표), QuoteCustomSection('별도 견적' 칸), QuoteExportMenu([PDF · 엑셀 ▾]), quoteTableStyle.js(칸 폭 · 접는 칸 키), QuoteParts (견적서 화면 공용 부품 — 서차지 줄 SurchargeLine · Article 붙여넣기 칸 ArticlePaste · 켜고 끄는 버튼 ToggleButton · 견적 표시 QuoteBadges · 배지들, 고객 상담 원단기타견적도 같이), FabricPickerModal(원단 추가 창 — 줄마다 [추가] · 20개씩 페이지 · Enter/[찾기] · 고객 상담도 같이), RunningGreigeModal (러닝 생지 견적 창), SmallLotModal (소량 견적 창 — 컬러별 수량 → 컬러마다 기본 단가 + MOQ·MCQ 서차지)
│   │   ├── cost/                # 원가 표·원가 설정·'원가 확인 필요' 경고 (CostBreakdownTable, CostSettingsModal + costSettingsForm·CostSettingsParts, CostWarnings)
│   │   ├── sticker/             # 헹거 스티커 — StickerEditModal(입력 창: 아이템·ART·아래 설명 — CATEGORY·CONTENT·TYPE·WIDTH/WEIGHT·CARE·QR은 아이템 값 잠금), StickerPreview(엑셀 칸 크기 그대로 미리보기), StickerSettingsModal(TAG 목록 설정 — CATEGORY·WEIGHT 구분·CARE·FUNCTION)
│   │   ├── tag/                 # TAG · 부가 정보 — TagInfoFields('TAG · 부가 정보' 칸 — 설계서 정보 탭, QR 그림 올리기), TagImportModal(원단 관리 [EZ-TEX TAG 가져오기] — 정리본 .json + EZ-TEX TAG 엑셀 QR · 채움/다름 미리보기)
│   │   ├── knitFactory/         # 편직처 기계 현황 — KnitFactoryList(전체 목록 — 편직처·기계 종류별·우리 작업/메모 줄), KnitFactoryDetail(상세·메모·작업 이력), KnitMachineSearch(기계로 찾기 — 보기·고르기 공용), KnitMapView(카카오 지도·방문 순서·키 안내), KnitFactoryEditModal(입력 창 — 기계·보유 가마), KnitTypeSettingsModal(기계 종류·계열), KnitImportModal(정리본 가져오기), KnitMachinePickerModal(설계서 [기계 현황에서 고르기] — body 포털), KnitParts(종류 칩·게이지 칩·침수·확인일·목록 요약·KnitBlocks 기계 현황·지금 가마 바꾸기) · KnitEquipmentEditor(상세 [기계 수정] — 그 자리에서 기계·보유 가마 고치기) · KnitSheetAlignModal([설계서 맞추기] — 예전 설계서 편직 사양을 기계 현황에 맞춤)
│   │   ├── testReport/          # 시험성적서 — useReportFdsActions(성적서 올리기·성적서 창·FDS 창·FDS 인쇄·FDS 설정 — 시험성적서 화면·설계서 성적서 칸 공용), FdsSettingsModal([⚙ FDS 설정] 주의사항 목록·LEAD TIME), TestRequestModal(의뢰서 작성 창 — 맨 위 투입 양식 고르기), BuyerFormSections(등록된 바이어 양식 칸 — 칸 지도대로), RequestParts(의뢰서 창 공용 부품 — 칸 묶음 Section · 단추 Chip · 조건 한 줄 ChoiceRow), KotitiRequestPrint(KOTITI 양식 A4 인쇄), ReportReviewModal(성적서 확인·고치기·직접 입력), FdsEditorModal(FDS 만들기·고치기), FdsPrintSheet(DATASHEET 인쇄), TestSettingsModal(의뢰자 정보)
│   │   ├── counsel/             # 고객 상담 관리 — CounselList(목록 표 · ▸ 펼치기 · 상세 왼쪽 목록 CounselSideList · 휴대폰 카드), counselTableStyle.js(칸 폭 · 작은 버튼 · 접는 칸 키), CounselForm(작성 화면 — 기본 정보·상담 원단·스와치 발송·원단기타견적·예전 견적 보기), CounselParts(접는 칸 CounselSection·내수/수출 배지·★·스와치 칸·견적 칸·원단 표), CounselKindSettingsModal([구분 설정] 창), CounselPickers([컬렉션에서 담기] 창·[예전 가설계서에서] 창), EtcQuoteSection(원단기타견적 칸 — 줄 넣기·판매가·견적서 PDF/엑셀), EtcLineModal(견적 줄 고치기 창 — 스펙·원사·원가 조건 | 결과), EtcQuoteParts(판매가 표·이익율/정액/구간 줄·바꾼 것 칩)
│   │   ├── labdip/              # LAB-DIP — LabdipForm(작성 화면·진행 상황), LabdipColorCard(컬러 칸·[기록]·되돌리기·Drop), LabdipDialogs(L/D 도착·바이어 발송·결과·2차 의뢰 창), LabdipParts(단계 칩·[+ 새 L/D ▾]), LabdipRequestSheet(공장 의뢰서 인쇄), LabdipPrintSheet(바이어 시트 인쇄), LabdipSamplePanel(시료 관리 목록), LabdipSampleDialogs(시료 넣기·쓰기·맞추기 / 기록 창), LabdipSampleParts(시료 재고 칩·L/D '시료 투입 YD' 칸), LabdipDialogShell(창 공용 틀)
│   │   ├── collection/          # 컬렉션 관리 — CollectionPrintSheet(바이어용 인쇄 — 단가 없이) · 원단 담기는 quote/FabricPickerModal
│   │   ├── pi/                  # PI · 거래확인서 — PIPrintSheet(A4 인쇄), PISettingsModal(은행 정보·약관 설정)
│   │   └── domain/              # (도메인 컴포넌트 - 현재 비어있음)
│   │
│   ├── services/
│   │   ├── firebase.js          # Firebase 초기화 (auth, firestore)
│   │   └── db.js                # Firestore 추상화 (saveDocToCloud, deleteDocFromCloud 등)
│   │
│   ├── utils/
│   │   ├── unsavedStore.js      # 저장 안 한 내용이 있는 화면 · 창 모음 (화면 탭 ● · 탭 닫기 · 새로고침 경고 · 로그아웃 확인 — 2026-12-30)
│   │   ├── screenPref.js        # 화면마다 따로 기억하는 설정 — 처음엔 예전 공용 값을 이어받음 (생산 현황 메인 / 샘플)
│   │   ├── helpers.js           # num, calculateGYd, todayLocalISO(오늘 날짜), compareArticle·sortByArticle(Article 순서 — PW1001 → PW1002 …) 등 순수 함수
│   │   ├── orderModel.js        # 생산 오더 데이터 구조 + 규칙 전부 (순수 함수 — 공정·원사·LOT·생지/출고·컨펌·성적서·외관검사·마무리·bal.·끝났는지·줄 색·설계서 → 샘플 오더)
│   │   ├── orderCalculations.js # 생산 화면 날짜·수량 헬퍼 (달력 기준)
│   │   ├── auditLog.js          # 오더 변경 기록 changeLog 한 줄 만들기 (내용 요약은 orderModel.summarizeOrderChange)
│   │   ├── quoteModel.js        # 견적 계산 (기준 견적 판가 / 별도 견적 / 외관검사·시험성적서 제외 / 예전 견적 정규화 / 출력 전 확인 / 견적 방식(구간·소량 견적 방식)·거래 구분·서차지 7절·소량 견적 7-A절 · kg 견적서 6-A절 · 단일단가 6-B절(원단기타견적만))
│   │   ├── quoteScreen.js       # 견적서 화면 세 칸(기본 정보 · 기준 · 별도)이 같이 쓰는 판단 · 글자 (아주 옛날 견적인지 · 단가 글자 · M 설명 · 정액 $ 환산) — 계산은 quoteModel
│   │   ├── quoteDocModel.js     # 견적서 목록 · 저장 규칙 (찾기 · 거르기 · 정렬 · 비교 모양 · 두 PC 합치기 mergeQuote · 바이어 → 담당자 자동 quoteBuyerPatch) — 단가 계산은 quoteModel
│   │   ├── surchargeModel.js    # 소량 견적 서차지 (원단 MOQ 자동(생지 로트) · MCQ 100kg 기준 autoMcqYd · 직접 넣은 값 fabricMcqInfo · MOQ·MCQ 서차지 원가 · 견적서 서차지 올림 · 정확한 수량 smallLotExact) — 원가 엔진 결과만 읽음
│   │   ├── etcQuoteModel.js     # 고객 상담 원단기타견적 (견적 줄 — 아티클·새 스펙·예전 가설계서 · 직접 넣는 조건 applyEtcAdjust · 스펙 바꾸면 자동 되돌리기 settleEtcLine · 단가 고정 priceEtcLine·repriceEtcQuote · 단일단가 etcSingleSpec → 견적서 모양 buildEtcQuote — 견적서 계산·PDF·엑셀 그대로 · 바꾼 것 etcChanges · 쓰는 곳 etcLinesOfCounsels)
│   │   ├── excelIO.js           # 엑셀 업로드 칸 읽기 (파일 → 줄 · 숫자·%·예/아니오·통화)
│   │   ├── excelColumns.js      # 원단 · 원사 엑셀 칸 이름 — 한국어 이름 ↔ 저장 칸 · 폭 · 꼭 적는 칸 · 적는 법 (예전 영어 이름 파일도 읽음, '(예시)' 줄은 건너뜀)
│   │   ├── costFields.js        # 원가 칸 초기값 (원단·설계서·원단기타견적 공통) + 원가 칸 옮기기 pickItemCostFields · 저장 동기화 syncItemCostFields (새 원가 칸은 여기 세 곳에만)
│   │   ├── sheetHistory.js      # 설계서 변경 이력 (피더 줄 요약·값 글자·숫자 비교·예전 원가 기본값·원가 목록 요약·원단 관리 수정 → 설계서 이력)
│   │   ├── sheetFieldLog.js     # 설계서 칸 사유·칸 이력 (사유 받는 칸 목록·바뀐 칸 찾기 specFieldChanges·칸 이력 fieldTimeline·빠른 사유·원가 · 번호 칸 바뀐 것 otherFieldChanges·사유 물을 원가 칸 costReasonChanges(사유 창 '원가 칸' 줄 — 2026-12-18) — 확인칸 대신 2026-11-30)
│   │   ├── sheetSpec.js         # 설계서 스펙 규칙 (최종 스펙 확인 finalSpecError·인쇄 판 번호 sheetRevision · 설계서 보강 빈 값 makeSheet*Extras·스판 투입·염색 방식·프리세팅 글자·리피트 feederRepeatInfo)
│   │   ├── kotitiReport.js      # KOTITI 성적서 PDF 글자 → 내용 (국문·영문 — 표지·SUMMARY·항목별 결과, 시료별 판정 sampleVerdicts) — 순수 함수
│   │   ├── kotitiPdf.js         # 브라우저 PDF → 글자 조각 (pdfjs-dist — 올릴 때만 불러옴)
│   │   ├── buyerForms/          # 시험 의뢰서 바이어 양식 — index(투입 양식 목록·기본 양식·지난 의뢰) · kolonSport(코오롱스포츠 칸 지도) · fillXlsxForm(양식 엑셀 글자·체크박스 채우기 — Node에서도) · download(양식 파일 받기 — 브라우저)
│   │   ├── fdsModel.js          # FDS (칸 목록·설계서/원단 → 원본 값 fdsSourceOf·'다름' fdsDiffs·재투입 합격 반영 retestSkipsOf·결과 fdsResultsOf·주의사항 추천·예전 FDS 정리·바이어 전달 기록·창 열기 fdsEditorStateFor)
│   │   ├── testReportModel.js   # 시험성적서 (KOTITI 의뢰 항목·빈 의뢰·같은 바이어 지난 의뢰·성적서 → 기록·오더 컬러 찾기·생산 현황 발행중/합격/불합격 · 항목 이름 TEST_CATALOG·가장 낮은 등급 worstResultsOf · FDS 일반 스펙·TECHNICAL DATA 줄)
│   │   ├── yarnPriceCheck.js    # 원사 공급처 단가 확인 (수입 체크 없는 관세 · 달러, 화폐가 뒤바뀐 것 같은 단가 · 새 공급처 관세 0% — 원사 목록 '원가 확인' · 저장 확인 · 엑셀 안내)
│   │   ├── yarnCount.js         # 원사 번수 읽기 · 바꾸기 (D · Nm · Ne · tex · dtex · 합사 2/48Nm · 필라멘트 75D/72F · '30수' = Ne · 실측 번수 measuredDenier · 원사 라이브러리 원사 번수) — 분석표 · 번수 바꿔보기
│   │   ├── swatchAnalysisModel.js # 분석표 계산 (빈 양식·정리·분석 번호·원사 표 yarnTable(사중량 → 사비률)·시료 GSM·루프장 51코·예상 침수·설계안 planResult·목표 중량 solveTargetCount·설계서 채우기 sheetFillItems·목록)
│   │   ├── fiberContent.js      # 섬유 혼용률 (원사 섬유 조성 정리·확인·엑셀 글자 · 이름에서 추측 · 원단 섬유 혼용률 fabricFiberBlend '59%Merino Wool 37%Nylon 4%PU' · 스판 원사 알아보기 베어/커버링)
│   │   ├── devFlowModel.js      # 개발 흐름 (+ 한 의뢰 → 아이템 여럿 liveSheetsOfDev·devItemNo·devDocAfterItems(의뢰 상태 한 곳) + 단계별 칸 DEV_STAGE_SECTIONS·devStageOf·devStageCounts·isSheetWithoutOrder · 납기 연장 extendTargetsOf·extendDueError·extensionsOfRow · QC 실측 qcActualOf·QC 찾기 qcDetailsFor·의뢰 아이템화/되돌리기 devArticledPatch·devReopenDoc·줄 글자 rowOdNo·rowTitle·rowBuyerName) (샘플 진행 줄 생산 상황·납기 / 회신 대기 N일 / 의뢰 결과·의뢰→아이템화 일수 / 개발 통계 / 의뢰 수정 → 설계서·샘플 오더 변경 계획)
│   │   ├── yarnDyeCalc.js       # 선염 계산 (스트라이프 원사 컬러 배분·같은 컬러 합치기 / 멜란지 수량 비율 / O/D·ARTICLE(원사) 불러오기 / 결과 복사 / 두 PC 합치기 mergeCalc)
│   │   ├── knitFactoryModel.js  # 편직처 기계 현황 (문서 모양·종류/계열 설정·종류+인치 묶음·침수 계산·기계로 찾기·설계서에 넣을 값·카카오 링크·정리본 읽기)
│   │   ├── kakaoMap.js          # 카카오맵 SDK 불러오기 · 편직처 주소 → 좌표 (브라우저 전용)
│   │   ├── counselModel.js      # 고객 상담 계산 (빈 상담·저장 모양·비교 모양·상담 번호·원단 줄 담기/빼기/지금 값·스와치 보낸 날 → 완료·상태·찾기·거르기·정렬·복제)
│   │   ├── devRowModel.js       # 개발/설계 현황 한 줄 계산 (납기 · 급한 정도 rowUrgency · 며칠째 · 정렬 sortDevRows · 찾기 · 담당자/지연 거르기 · 다음 단계 nextDevStep · 줄에서 할 수 있는 일 canAddItem·canLinkSheet) — 단계 · 연장 규칙은 devFlowModel
│   │   ├── mergeDocs.js         # 두 PC가 같은 문서를 고칠 때 합치기 — 안 고친 칸은 저장소 값 takeUntouched · 줄이 여럿인 칸은 한 줄씩 mergeRows · 둘 다 고쳤을 때 묻는 글 clashQuestion (고객 상담 · LAB-DIP · 설계서 sheetForm · 견적서 quoteDocModel · 원사 yarnDocModel · 비축사 stockYarnModel · PI piDocModel · 계산기 yarnDyeCalc)
│   │   ├── piDocModel.js        # PI / 거래확인서 문서 규칙 — 비교 모양 · 두 PC 합치기 mergePI (금액 계산은 constants/proformaInvoice)
│   │   ├── yarnDocModel.js      # 원사 문서 규칙 — 창 모양 yarnFormOf · 두 PC 합치기 mergeYarn(한 칸 · 한 공급처씩) · 단가 기록 withPriceHistory (2026-12-30)
│   │   ├── sheetForm.js         # 설계서 창 값 — 저장된 설계서 → 창 모양 sheetFormOf · 두 PC가 고칠 때 합치기 mergeSheetForm (2026-12-30)
│   │   ├── paging.js            # 긴 목록 페이지 나누기 (페이지 수·자르기·'1 … 8 9 10 … 20' — 버튼은 common/Pager)
│   │   ├── attachFiles.js       # 작은 첨부파일 규칙 (받는 종류·한 개 3MB·모두 500MB·사진 줄이기·900KB씩 나누기·저장 뒤 목록) — 고객 상담
│   │   ├── dashboardEdit.js     # 홈 줄 → 생산 현황 입력 창 (dashEditTargetOf — 원사·공정·생지 출고·LOT·외관검사·컨펌·pp/스와치·출고, 없으면 생산 현황으로)
│   │   ├── dashboardModel.js    # 홈 대시보드 줄 (오더·L/D·비축사 → 공정 칸 줄 · 정렬 · 거르기 칩 · 멈춤 기준 STALL_DAYS · 업체별 묶기 · 날짜 배지 · LOT 상태 applyLotStatus)
│   │   ├── dueExtension.js      # 연장 (날짜 규칙 extendDateError · 오더 날짜 읽기/바꾸기 · 오더 extensions · L/D dueExtensions · 빠른 사유)
│   │   ├── stockYarnModel.js    # 비축사 (문서 모양 · 상태 · 부분 입고 · 저장 정리 · 오더 연결 yarnRowFromStock·applyStockToOrder·stockAllocation · 풀기 · 두 PC 합치기 mergeStock)
│   │   ├── labdipModel.js       # LAB-DIP 계산 (L/D NO.·컬러 단계·탭·납기·울 종류(SW)·차수·예전 기록 읽기·공장 의뢰서/바이어 시트 인쇄 모양·개발 건 연결(labdipDevOptions·fieldsFromDev·labdipDevLink·labdipsOfDev·labdipDevSummary)·시료 투입 sampleUses·두 PC 합치기 mergeLabdip)
│   │   ├── labdipSampleModel.js # LAB-DIP 시료 재고 계산 (어느 아이템인지 sampleItemOf·기록 순서 sampleTimeline·상태 0.3 YD·목록·찾기·L/D 화면 '저장하면 N YD' labdipSampleStatus)
│   │   ├── hangerSticker.js     # 헹거 스티커 칸 계산 (WIDTH 내폭/외폭 · WEIGHT 실제 G/YD — 늘 아이템 값 · CATEGORY·CONTENT·TYPE·CARE·QR = 아이템 TAG 정보 stickerTagOf · TAG 목록 설정(CATEGORY·WEIGHT 구분·CARE·FUNCTION) · QR 번호 → EZ-TEX 주소 · 저장 모양)
│   │   ├── hangerStickerExcel.js # 헹거 스티커 엑셀 — 칸 위치 STICKER_CELLS·양식 설정만 (엔진은 xlsxTemplateBook)
│   │   ├── xlsxTemplateBook.js  # 양식 엑셀 장마다 복사 엔진 (첫 시트 복사·값 칸만 바꿈·QR 자리 그림 이름으로·로고 한 벌 — fflate, Node에서도) — 헹거 스티커·SWATCH TAG 공용
│   │   ├── swatchTagExcel.js    # SWATCH TAG 엑셀 — 칸 위치 SWATCH_CELLS·양식 설정 (양식 assets/swatch-tag-template.xlsx = AT2001_TAG.xlsx)
│   │   ├── tagInfo.js           # TAG · 부가 정보 (칸 목록·정리 cleanTagInfo·비교·설계서 → 아이템 tagItemFromSheet·SWATCH 칸 글자 swatchCellValues·EZ-TEX 정리본 읽기·가져오기 planTagImport/applyTagImport)
│   │   ├── eztexTagXlsx.js      # EZ-TEX TAG 엑셀 → ART + QR 그림 (QR 읽기는 hangerStickerQr)
│   │   ├── templateFile.js      # 양식 파일 불러오기·파일 이름 tagFileName·엑셀 저장 (헹거 스티커·SWATCH 공용)
│   │   ├── hangerStickerQr.js   # 헹거 스티커 QR (만들기: 미리보기 SVG·엑셀 PNG / 읽기: 올린 QR 그림 → 주소)
│   │   ├── xlsxXml.js           # 엑셀 파일 안 XML 공통 (글자 이스케이프 · 칸 글자 · zip 경로 · _rels) — 헹거 스티커 엑셀 · 바이어 양식 엑셀이 같이 씀
│   │   └── costModel.js         # 원단 원가 엔진 (수량 함수 computeCostAtQty / 원가 표 6구간 calculateCostTiers + 소량 견적 calc.smallLot / 염색 청구 kg dyeBillOf / 운임 이어 붙임 getFreightAmount)
│   │
│   ├── constants/
│   │   ├── screens.js           # 화면 목록 한 곳 — 메뉴 묶음 · 탭 이름 · 아이콘 · 색 (새 화면은 여기 한 줄)
│   │   ├── common.js            # DESIGN_STAGES, STAGE_COLORS 등 상수
│   │   ├── costing.js           # 원가 설정 기본값 (편직 정액·LOSS 구간·가공 유형·이화학·운임)
│   │   ├── production.js        # 생산 현황 상수 (상태·색 DONE_TONE·SKIP_TONE·ROW_TONES·BAL_STATES·성적서 줄 TEST_TRACKS·출고 종류·공정 목록)
│   │   ├── proformaInvoice.js   # PI·거래확인서 상수 (공급자·은행·약관 기본값·금액 영문 표기)
│   │   ├── devSamples.js        # [DEV 확인 전용] 미리보기 샘플 데이터 (실제 Firestore에는 안 들어감)
│   │   ├── devSamplesStock.js   # [DEV 확인 전용] 비축사 샘플
│   │   ├── devSamplesQuote.js   # [DEV 확인 전용] 견적서 샘플 (지금 방식 · M 견적서 · 예전 6구간 · 800YD · 아주 옛날 견적)
│   │   └── quote.js             # 견적 구간(300~5,000YD)·기본 이익율/정액·기본 표시 구간 · 소량 견적 방식 구간(1k·2k·3k·5k)·견적 방식·거래 구분
│   │
│   ├── assets/                  # 정적 자산 (hanger-sticker-template.xlsx = 헹거 스티커 양식 — 대표님 TAG.xlsx 첫 시트 · swatch-tag-template.xlsx = SWATCH TAG 양식 — EZ-TEX AT2001_TAG.xlsx · buyer-forms/ = 바이어 시험 의뢰서 양식 원본(kolon-sport-test-request.xlsx))
│   ├── App.css
│   └── index.css
│
├── dist/                        # 빌드 산출물 (firebase hosting 대상)
├── firebase.json                # Firebase Hosting 설정 (public: dist)
├── vite.config.js
└── package.json
```

---

## 2. 데이터 연결

- `devRequests` (개발의뢰) ↔ `designSheets` (설계서) ↔ `fabrics` (원단)
- 양방향 참조: `devReq.linkedDesignSheetId` ↔ `sheet.devRequestId`, `sheet.linkedFabricId` ↔ `fabric.linkedSheetId`
- 의뢰 하나에 설계서(아이템) 여럿 가능 (2026-12-18): 기준은 `sheet.devRequestId` — `devReq.linkedDesignSheetId`는 첫 아이템만 가리킴. 의뢰 '아이템화 완료'는 Drop 안 된 아이템이 다 아이템화됐을 때 (`devFlowModel.devDocAfterItems`)
- 설계서 단계: `draft → sampling → articled` (예전 `eztex`는 설계서 작성에 합침 — 2026-11-28, 목록 받을 때 `normalizeSheetStage`로 draft) (→ 원단 자동 등록 + 의뢰 `status: 'articled'` '아이템화 완료', 원단 `devSource`)
- `hangerStickers` (헹거 스티커) → `fabrics` (원단): `sticker.fabricId` 한쪽만 (원단을 지워도 스티커 값은 남음 — 목록에 '아이템 없음'). CATEGORY·CONTENT·TYPE·CARE·QR은 원단 `tagInfo` 값 (원단 TAG 정보가 하나도 없을 때만 스티커 예전 값)
- TAG · 부가 정보: 원단 `fabric.tagInfo` = 연결된 설계서 `sheet.tagInfo` (같은 값 — 원단 비고처럼 저장할 때 서로 옮김). 목록 = `settings/general.hangerStickerOptions` (categories·weightClasses·careItems·functions)
- `knitFactories` (편직처 기계 현황) ↔ 설계서 `knitting.factory` · 오더 `steps.knitting.vendor`: **이름으로만** 이어짐 (띄어쓰기·대소문자 무시). 저장하면 이름이 `settings/general.knittingFactories`에도 들어감
- `labdips` (LAB-DIP) → `devRequests`·`designSheets`: `labdip.devRequestId`·`designSheetId` 한쪽만 (원단 연결 `fabricId`와 둘 중 하나 — 2026-11-24)
- `testReports` (시험성적서) → `orders` · `fabrics`: `orderId` · `samples[].colorId` · `fabricId` 한쪽만 (Article 글자로도 묶음). 저장하면 그 오더 컬러 `testReport` 기록에 발행중 · 합격 · 불합격. `fabricDataSheets` (FDS) id = `fds_<ARTICLE>`
- `labdipSamples` (LAB-DIP 시료 재고) → `fabrics` · `devRequests` · `designSheets`: 시료 문서 한쪽만 (아이템마다 문서 하나). 재고는 저장하지 않고 시료 기록 + `labdips.sampleUses`(L/D 시료 투입)로 계산
- `labdips` (LAB-DIP) → `fabrics` (원단): `labdip.fabricId` 한쪽만 — ARTICLE·ITEM NAME·GSM·폭은 고를 때 복사 (의뢰서에 적은 값이 남게). 공장 = `settings/general.dyeingFactories`
- `stockYarns` (비축사) ← 오더 사종 줄 `yarnOrders[].stockYarnId` · `stockKg` (한쪽만 — **비축사가 기준**: 원사처·상태·입고 예정일이 따라옴, 오더 문서 v14)
- 오더 `extensions` · L/D `dueExtensions` · 비축사 `expectHistory` = 연장 기록 (옛 날짜 → 새 날짜 · 사유 · 누가 · 언제)
- `swatchAnalyses` (분석표) → `devRequests`: `analysis.devRequestId` 한쪽만 (없으면 참고 스와치 — 의뢰를 지워도 분석표는 남음, 번호 · 바이어 글자 남김). 설계서 옆 칸은 설계서 `devRequestId`로 그 의뢰 분석표를 찾음
- `counsels` (고객 상담) → `fabrics`: 원단 줄 `fabricId` · 원단기타견적 줄 `etcQuote.items[].fabricId` 한쪽만 (견적 줄은 불러온 값을 복사 — 원단이 바뀌어도 그대로 · 예전 견적 `quote.quoteIds` → `quotes`는 보기만) — 원단 값은 늘 지금 원단 값(저장할 때 다시 적어 둠 — 원단을 지우면 마지막 값 + '원단 없음'). 고객사 = 거래처(`partners`) 이름
- `counselFiles` (고객 상담 첨부파일 내용 — 900KB씩 나눈 조각) ← `counsels.attachments[].id` · `parts` (App에서 구독 안 함 — 누를 때만 받음)
- `tempDesignSheets` (예전 가설계서): 화면은 2026-12-28 없앰 · 문서는 남겨 둠 — 원단기타견적 [예전 가설계서에서] 불러오기만 (읽기)

---

## 3. 공용 부품 · 함수 — 이미 있는 것

새 화면 · 새 칸 · 새 계산을 만들기 전에 **여기 있는 것부터 그대로 씁니다** (`CLAUDE.md` §8). 경로는 `src/components/` · `src/utils/` 기준.

### 화면 모양 · 표

- 컴팩트 목록 표 모양(줄 · 글자 `CT` · 격자 `COUNSEL_GRID` · 작은 버튼 `MINI_BTN`) `counsel/counselTableStyle.js` — 목록마다 칸 폭만 `quote/quoteTableStyle` · `dashboard/devTableStyle` · `fabric/fabricTableStyle` · `yarn/yarnTableStyle`
- 글자 크기 `components/common/ZoomToggle` + `hooks/useZoomPref`
- 화면 탭 · 화면 유지 `constants/screens` + `layout/ScreenPane.TabScreen` + `hooks/useScreenTabs`(App — 여는 것은 모두 `openScreen`) · 이 화면이 보이는지 `useScreen.useScreenActive` · 저장 안 한 내용 모음 `utils/unsavedStore`(탭 ● · 새로고침 경고 · 로그아웃 확인) — 규칙은 `docs/ui-guide.md` §6
- 화면마다 따로 기억하는 설정(칸 숨김 · 정렬 · 보기)을 예전 공용 값에서 이어받기 `utils/screenPref.readPref(새 이름, 예전 이름)`
- 설계서 창 열기 App `openSheetWindow(값 채우기, 설계서 id?)` 한 곳 — 내려둔 설계서가 있으면 먼저 확인 (원단 관리 · 개발/설계 현황 · 생산 현황 · 편직처 공통)
- Article 순서 `helpers.compareArticle`
- 개발/설계 현황 정렬 `devRowModel.sortDevRows`
- 표 칸 폭 끌기 `hooks/useColWidths` + `common/ColResizeHandle`
- 접는 칸 `common/FoldHead` + `hooks/useFoldPref` (인쇄는 늘 펼침)
- 제목 줄로 접는 칸 여러 개(개수 · 상태 · 요약 · 버튼) `counsel/CounselParts.CounselSection`
- 목록 줄 ▸ 버튼 `common/ExpandButton` + 펼친 줄 `hooks/useOpenRows`(`openIds` · `toggle` · `setAll`) · 펼친 칸 한 줄('이름 | 내용') `common/ExpandRow` · 왼쪽 목록이 연 줄 따라가기 `hooks/useCurrentRowInView`
- 제목 옆 개수('10건 중 3건' · '7개') `common/TitleCount`
- 목록 위 거르기 칸(고르면 남색 · 사라진 이름도 풀 수 있게) `common/FilterSelect` · 모양만 `counselTableStyle.filterCls` · 흰 단추 `LIST_BTN`
- 목록 제목 줄의 [지우기] · 찾기 칸 · 빈 목록 안내 `common/ListHead`(`ClearFilters` · `ListSearch` · `ListEmpty`)
- 좁으면 칸 줄이기(화면이 아니라 목록 상자 폭) `hooks/useWideBox`
- 표 머리 '모두 고르기' 체크칸(일부만 고르면 –) `common/CheckAllBox`
- 버튼 여러 개 → 드롭다운 하나 `common/DropMenu` (줄 끝 [⋯]는 `label` + `caret={false}`)
- 긴 목록을 페이지로 `common/Pager` + 계산 `utils/paging`(`pageSlice` · `clampPage` · `pageOfIndex` — 찾기 · 거르기는 전체에서, 바꾸면 1페이지로)
- 창 머리판 · 머리 버튼 · 칸 묶음 제목 모양(`docs/ui-guide.md` §5-C — 설계서 창 `HEAD_BTN` · 주 버튼 `HEAD_BTN_MAIN` · 삭제 `HEAD_BTN_DANGER` · `SECTION_TITLE`)
- **자동 계산 칸 = 파랑**(비면 하늘색 '= 240' · 적으면 흰 칸 · 3% 넘게 다르면 구석 '자동 240') `common/autoCellStyle`(`AUTO_FILL` · `autoGapText`) · `SheetCells.TInput auto · autoGap` · `AnalysisParts.NumCell auto`
- 계산만 보여 주는 칸 하늘색 `autoCellStyle.AUTO_CALC_BG`
- 자동 칸 이름 칸 파랑 `SheetCells.Th auto` · 표 머리 `AUTO_LABEL` · 칸 위 이름 `AUTO_LABEL_PILL` · 안내 줄 `SheetCells.AutoLegend`
- 계산한 값 칸(하늘색) `AnalysisParts.NumCell auto`

### 팝업 · 입력 · 고르기

- **새 팝업 창 `common/ModalFrame`** + 버튼 · 칸 모양 `common/modalStyle`(`MODAL_CANCEL · SAVE · DELETE` · `MODAL_INPUT` · `MODAL_GRID_2 · 3`) · 고친 채 닫으면 묻기 `useGuardedModal`(값 비교만이면 `useUnsavedGuard`) · 배경만 `ModalBackdrop`
- 창 겹침 순서 · Esc는 맨 위 창만 `common/modalStack`(`isUnderModal` — 떠 있는 메뉴가 가려진 창의 것인지)
- 하나를 고르면 끝나는 창 `common/PickTableModal`(찾기 줄 `PickSearch` · 빈 값 `PickNone`) — 거래처 · 설계서 불러오기 · 의뢰 연결 `dashboard/DevLinkModal` · 가설계서
- 엑셀로 한꺼번에 등록하는 창 `common/ExcelUploadModal` + 칸 이름 `utils/excelColumns`(`FABRIC_EXCEL` · `YARN_EXCEL` · `columnKeyFinder`)
- 편직처 · 염가공처 · 조직 같은 목록 고치기 `common/MasterDataModal` · 조직 고르기 `design-sheet/StructurePickerModal`
- 목록과 작성이 한 화면일 때 떠나기 전 '저장할까요?' `useLeaveGuard`(`guard` · `dialog` — 고객 상담 · LAB-DIP · 견적서 · PI · 계산기 · 편직처 기계 수정) · 설계서 창은 `useSheetWindow`(여는 것은 모두 `openSheetWindow` · 저장된 설계서는 `openSavedSheet`)
- 목록 ↔ 작성 화면을 새로 만들 때는 `hooks/useListWorkspace` 하나로 (위 '저장할까요?' · 이전/다음 · 페이지 · 두 칸 높이까지 — 고객 상담 · 견적서)
- 작은 입력 창 틀(제목 · '저장할까요?' · ESC · 저장 중 잠금) `labdip/LabdipDialogShell` + `hooks/useDialogForm` · 창 안 버튼으로 다른 창에 갈 때 `leave(go)`
- 저장소의 지금 문서에 한 줄 붙이기(두 사람이 같이 적어도 안 사라짐) `services/db.mutateDocument`
- LAB-DIP 시료 재고 `labdipSampleModel.sampleInfoOf` · 칩 `LabdipSampleParts.SampleStockChip`
- 작은 첨부파일 칸 `common/AttachField` + 규칙 `utils/attachFiles`(3MB · 모두 500MB) · 저장 `App fileCloud`(`services/db.js` saveFileDocuments)
- 파일 내려받기 `templateFile.saveBlobFile`
- 거래처 칸에 직접 적기(일회성) `common/PartnerSelectField onTyped`
- 복사한 Article 여러 개 → 원단 `counselModel.fabricsFromPastedText` + 붙여넣기 칸 `QuoteParts.ArticlePaste`(못 찾은 Article을 칸 아래에 — `onAdd`가 돌려준 목록)
- 원단 추가 창(줄마다 [추가] · 추가됨 · [찾은 것 모두 추가]) `quote/FabricPickerModal` (견적서 · 고객 상담 · 컬렉션 · 설계서 [이미 있는 원단에 연결] — 창 이름 `title` · 버튼 글자 `pickLabel` · `doneLabel`)
- 원사 고르는 창 `yarn/YarnPickerModal`(`YarnPickerModal` · 칸 `YarnPickField` — 번수 바꿔보기 · 설계서 원사 칸)
- 등록해 둔 이름 고르는 칸(찾기 + 목록 · 스크롤되는 창에서도 안 잘림) `common/SearchPickField` (원사 창 공급처)
- 켜고 끄는 버튼(빼기 빨강 · 넣기 청록) `QuoteParts.ToggleButton tone`

### 설계서 · 원단

- 설계서 칸 배치(한 줄 '이름 | 값' 4쌍 · 휴대폰 2쌍) `.sheet-cell`(`--span` · `--span-sm`)
- 묶음 머리 줄 `GroupRow`
- 빈 칸 🕘 `FieldHistoryButton hoverEmpty`
- 원가 칸 사유(저장 때 사유 창 한 줄) `sheetFieldLog.costReasonChanges`
- 원단 ↔ 설계서 찾기 `fabricRowModel.findLinkedSheet` · 여러 개면 `linkedSheetLookup` (양쪽 연결 다 봄 — 설계서가 다른 원단을 가리키면 원단 쪽 예전 연결은 안 씀) · 설계서 → 원단 `fabricRowModel.findLinkedFabric` (같은 규칙 반대 방향 — 설계서 열기 · 저장 · 원가 계산 · 단가 탭)
- 원단 값 → 설계서 칸 `costFields.sheetPatchFromFabric`
- 원사 칸 수(4칸부터 · [+ 원사 추가]) `costModel.normalizeYarnSlots`
- 설계서 저장 두 번 막기 `useDesignSheet` `runSaving` · 저장이 끝났을 때 아직 그 창인지 `markSheetScreen`
- 저장된 설계서 → 창 값 `sheetForm.sheetFormOf` · 다른 PC가 고친 칸 합치기 `mergeSheetForm`(저장하면 들어갈 값은 `useDesignSheet.mergeOpenSheet`)
- 원단 폭 · 중량 글자 `hangerSticker.stickerFieldsFromFabric` (헹거 스티커 · 고객 상담 원단 표 · SWATCH TAG)
- 설계서 창 탭 `design-sheet/SheetTabs`
- 새 아이템 저장 규칙 `sheetSpec.isNewItemSheet`
- 설계서 서식 칸(분석표 · 새 의뢰 · 메인 디테일 창도) `design-sheet/SheetCells` · `sheetCellStyle`
- 메인 디테일 시트 연동 현황 창 `design-sheet/SheetQcModal` · 결과 표 `main-detail/QcResultTable`

### 견적서 · 원가

- 원가 칸 옮기기(원단 ↔ 설계서 · 원단기타견적 줄) `costFields.pickItemCostFields`
- 저장 동기화 `costFields.syncItemCostFields`
- 견적서 ↔ 원단기타견적 서차지 줄 `QuoteParts.SurchargeLine`
- [서차지 표 넣기] · [외관검사 제외] · [시험성적서 제외] `QuoteParts.ToggleButton`
- 견적 작은 표시(확인할 것 노랑 · 원가 확인 빨강 · 따로 고친 것 하늘) `QuoteParts.QuoteTag tone` · 이익율 % 칸 `QuoteParts.RateInput` · 아주 옛날 견적인지 `quoteModel.isLegacyQuote` (견적서 · 원단기타견적)
- 견적 표시(M · 6구간 · 도매) `QuoteParts.QuoteBadges` · 견적 [PDF · 엑셀 ▾] `quote/QuoteExportMenu` · 구간 값 한 줄 요약('20' / '30 · 25 · 20 · 20') `quoteModel.tierValuesText`
- 견적 열기 · 저장 · 삭제 · 복제 `useQuotation`(`openQuote` · `saveQuote` · `deleteQuote` · `duplicateQuote` — 저장소에서 된 것을 보고 알림)
- 서차지 계산 `utils/surchargeModel.js`(`smallLotBrackets` — 위험마진·시험성적서 포함까지)
- 서차지 표 넣을지 `quoteModel.hasSurchargeTable`
- 바이어 견적서 구간 이름(PDF · 엑셀 · 견적 이력 — 'MOQ –' · '2,000 YD') `quoteModel.tierUnitLabel` · 화면 구간 이름('기본 단가' / '2,000 M' — 화면 표 머리 · 소량 견적 창 · 확인 문구) `tierScreenName`
- M 견적서 숫자(화면 표 · PDF · 엑셀 · 견적 목록이 같은 값 — 화면만 따로 계산하지 말 것): 단가 `quoteModel.formatUnitPrice` · MOQ·MCQ·서차지 구간·최소 오더(50M 올림) `toUnitBreak` · `toUnitMcq` · 중량 `toUnitWeight` (단일단가 견적의 MOQ·MCQ는 직접 적은 숫자 그대로 `toUnitQty`)
- 빈 2,000YD = 3,000YD 값(예전 견적 → 소량 견적 방식) `quoteModel.withPriceModel`
- 소량 견적 줄 단가 구간(YD/M) `quoteModel.smallOrderTierKey`
- 원단 MOQ·MCQ 값(견적서·원단기타견적·원가 표·원단 목록 같은 값) 원가 엔진 `calc.smallLot`·`calc.mcq` (`surchargeModel.fabricMcqInfo`)
- 원단 목록 표시 `fabric/FabricLotQty`
- 직접 넣는 칸(설계서 단가 탭·원단기타견적 창) `fabric/FabricLotQtyInputs`
- 생지 러닝 아이템 — 켜고 끄기 설계서 '단가' 탭 [생지 러닝 아이템] 체크 한 곳(`fabric/FabricLotQtyInputs` — 설계서 저장 때 원단으로 `costFields.greigeRunningOf`) · 단가 칸 합치기 `quoteModel.itemTierCells` · 가격 구간 `quotePriceTierKey` · 글자 `greigeRunningLabels` · 칩 `QuoteParts.GreigeRunningBadge` · 숫자 · 설명 `constants/quote.GREIGE_RUNNING_START_QTY` · `GREIGE_RUNNING_HELP`
- 내수/수출 `marketType` 'domestic' · 'export'
- 원가 구간 칸(원가 표 ③·④ · 원단 관리(설계서 보관함 합침) · 원단기타견적 · 원가 설정 미리보기 = 견적서 단가 구간 기본·2K·3K·5K) `constants/costing.COST_TABLE_TIERS` · 값 `calc.tier1k·tier2k·tier3k·tier5k`
- 편직 단가 칸 값(빈칸은 빈칸 그대로) `costModel.knitKgRateInput`
- 원가 칸이 같은 값인지(편직 단가 · 염가공료는 빈칸 ≠ 0) `sheetHistory.sameCostValue`
- 염가공료 글자 `fabricRowModel.dyeingFeeText` · 원단 목록 원가(원단마다 한 번만 계산) `fabricRowModel.fabricCostOf`
- '원가 확인' 배지/칸 `cost/CostWarnings`
- 견적서 만들기 전 확인(이익율 10% 미만 · 60% 초과 등) `quoteModel.validateQuoteForExport`
- 원가 표(설계서 단가 탭 · 원단기타견적 창) `cost/CostBreakdownTable`(`showResult`)
- 아직 원가를 못 낼 때 '무엇을 채워야 하는지' `costModel.costMissingText`
- 품목마다 정액 · 견적서에 넣을 구간 `quoteModel.getTierAdd(quote, tier, item)` · `itemShowsTier`(안 고른 칸 '—')
- 단일단가(MOQ · MCQ · 컬러 수 → 단가 하나) `quoteModel.isSinglePriceQuote` · `calcSinglePrice`
- 단가가 하나인 견적서 표(kg · 단일단가) `PDFRenderer.OnePriceTable`
- kg 견적서 `quoteModel.isKgQuote` · `getKgRate` · `getKgAdd` · `calcKgBase` · `calcKgPrice`
- 견적 모양을 따로 만들어 PDF/엑셀로 `useQuoteExport`(`docLabel` · `fileName`)

### 개발 의뢰

- 개발 의뢰 아이템(설계서) 목록 `devFlowModel.liveSheetsOfDev` · 몇 번째 `devItemNo` · 아이템이 바뀐 뒤 의뢰 상태 `devDocAfterItems` (설계서 훅 `syncDevWithItems`) · 남은 아이템으로 의뢰가 닫히는지 `devClosesWith` · 확인 창 아이템 목록 `devItemListText` · 같이 Drop된 설계서 `droppedSheetsOfDev` · Drop 기록 빼기 `devWithoutDrop` · 줄 표시 `DevRowParts.RowChips` · [+ 아이템]은 줄 끝 [⋯] `DevRowParts.RowMore`
- 개발/설계 현황 한 줄의 납기 · 급한 정도 · 며칠째 · 다음 단계 `utils/devRowModel`(`rowDeadline` · `rowUrgency` · `rowStageDays` · `nextDevStep`) · 줄의 버튼은 `DevRowParts`(PC · 휴대폰 같이 — 한쪽에만 버튼을 더하지 말 것)

### 생산 현황

- 설계서 → 샘플 오더 `orderModel.applySheetFields`
- 완료된 오더 · 끝난 상태 칩 옅은 회색 `constants/production.DONE_TONE`
- 진행 중 오더의 끝난 칸 · 막대 + 진행 안 함 진한 회색 `SKIP_TONE` (칩 `order/common/SkipChip`)
- 생산 줄 색(편직 노랑 · 염색 초록 · 염색 완료 파랑) `ROW_TONES` + `orderModel.getColorRowTone` · `getOrderRowTone`
- 컬러 칸이 끝났는지(현황표 · 상세창 회색) `orderModel.getColorDoneFlags` · `isGreigeDone` · `isDyeingDone`
- 진행을 세는 컬러 줄(메모만 있는 줄은 뺌) `colorHasWork`(줄 삭제 확인만 `colorHasData`)
- 출고 안 끝난 컬러 `getUnshippedColors`
- 사가공 · 선가공 · 후가공 '안 함' `constants STEP_SKIPS` · `orderModel.isStepSkipped`
- 컬러 메모 + 고친 날 `orderModel.applyColorPatch`
- 날짜 글자(다른 해면 연도) `orderCalculations.shortDateYear`
- bal.(실적 − 목표 — 모자라면 −, 넘치면 + OVER) `orderModel.getBalance` · `describeBalance` · 색 `BAL_STATES` · 글자 부품 `order/common/CellLine.BalText`
- 생지 출고 bal. `getGreigeBalance` · `GreigeBalText`
- 현황표 칸 한 줄(왼쪽 무엇 · 오른쪽 끝 상태) `CellLine` · 아래 줄 `CellSub`
- 생산 현황 입력 창 보조 값(원사 창 제안 · 염색소 · 검사처 · 공정 외주처 · 예상 YD 스펙) `hooks/useOrderEditHelpers` (생산 현황 · 홈)
- 시험성적서 줄 KC · GB(한 목록) `constants/production.TEST_TRACKS` · 한 컬러 줄 상태 `orderModel.getTestLines(order, color)` · 다 끝났는지 `isTestReportPassed(color, order)`(order 꼭) · 합격으로 보는 상태 `TEST_PASSED_STATUSES`(바이어 승인 포함)
- 기록 → 줄 `testReportModel.testTracksOfRecord`
- pp · 수선감 · 스와치 저장 `orderModel.applyColorSamples`(`useOrder.setColorSamples`) · pp 글자 '7+3' `ppYdText`
- 칸 안 그 줄만 '안 함' 띠 `ProductionSheet.SkipStrip`
- 출고 줄(생지 출고 · 출고) 부품 `order/common/OutLines`(`OutEditRows` · `OutCellLines` · `OutCheckList`) · 색 `OUT_ACCENTS` · 종류 `SHIP_OUT_KINDS`
- 출고 balance(오더 YD − 출고 YD) 글자 `CellLine.ShipBalText` · `orderModel.describeShipBalance`
- 출고 바꾸기 `orderModel.applyShipOuts`(`useOrder.setShipOuts` · `setShipOutDone`) · 상태 `getShipState` · balance `getShipBalance` · 출고 > 염색 완료 `getShipOverDone` · 출고 입력 창 `sheet/ShipPopover`
- 오더 YD · 재요척 · 오더kg 자동 `orderModel.applyColorQty`(`useOrder.setColorQty`) · `getOrderKgInfo`
- 수선감 자동 `getRepairInfo`(`REPAIR_RATE` · `REPAIR_MIN_YD`)
- 염색 완료 bal. `getDyeDoneBalance`
- 생산 현황 수량 표시(자동 = 파랑 · '자동 N' · ↺ · 염색 완료 줄 — 현황표 · 상세창) `order/common/QtyLines` + 글자 `orderModel.describeOrderKg` · `describeDyeDone`
- 생산 현황 입력 창 Enter 저장 · 수량 칸 · 출고 줄 고치기 `order/sheet/popoverForm.js`
- 아래 [취소] [저장] `order/common/PopoverFooter`
- 출고 합계 줄(체크한 출고 · 예상 포함) `OutLines.OutTotals`
- pp · 스와치 '다른 컬러에도'(이름 있는 다른 컬러만) `orderModel.sampleFillTargets`

### 홈 · 비축사 · 연장

- 연장(사유 · 같이 미뤄요) 창 `common/ExtendDateDialog`
- 날짜 규칙 `dueExtension.extendDateError` · 오더 날짜 `orderTargetDate` · `applyOrderExtension` · L/D `applyLabdipExtension`
- 홈 줄(생산 현황과 같은 계산) `utils/dashboardModel`
- 홈 거르기(칩 · 진행중 · 대기) `filterDashRows`
- 칸 × 진행중 · 대기 · 늦음 숫자 `laneMatrix`
- [확인할 것] 카드 숫자 `countDashFlags`(찾기까지 거른 줄 — 표와 같은 줄)
- 거르기 중 '○○만 — N줄 [풀기]' `home/DashSummary.DashFilterBadge`
- 한 화면 대시보드 글자 · 칸 모양 `home/dashTableStyle.DASH_T` · 공정마다 칸 폭 `dashColsOf`(편직만 article 칸 넓게)
- 홈 article 칸(Article 없으면 원단명 · 편직 표는 번호 옆에도) `home/DashboardParts.ArticleText` · 줄이 어느 원단인지 한 글자 `dashboardModel.dashItemLabel`
- 비축사 ↔ 오더 사종 줄 `stockYarnModel.yarnRowFromStock` · `applyStockToOrder` · `stockAllocation`
- 홈 줄 → 입력 창 `dashboardEdit.dashEditTargetOf` + `home/DashEditPopover`
- 비축사 창 제안 `stockYarnModel.stockEditOptions`

### 시험성적서 · FDS · TAG · 엑셀

- TAG · 부가 정보 칸 `tag/TagInfoFields` (설계서 정보 탭)
- 정리 · 비교 `utils/tagInfo`
- 헹거 스티커 TAG 값 `hangerSticker.stickerTagOf`
- 양식 엑셀 장마다 복사 `xlsxTemplateBook.buildTemplateWorkbook` (헹거 스티커 · SWATCH TAG)
- 엑셀 파일 이름 `templateFile.tagFileName`
- 성적서 올리기 · 성적서 창 · FDS 창 · FDS 인쇄(시험성적서 화면 · 설계서 칸) `testReport/useReportFdsActions`
- A4 종이 인쇄 `hooks/useSheetPrint`
- FDS 원본 값(설계서 → 원단 · MOQ/MCQ) `fdsModel.fdsSourceOf`

### 분석표 · 원사

- 원사 번수 읽기 · 바꾸기(D · Nm · Ne) `utils/yarnCount`
- 가까운 시판 번수 `yarnCount.nearestStandardCount`
- 번수 + 단위 글자 `yarnCount.countLabelOf`
- 직접 적은 원사 이름 → 번수 `yarnCount.yarnCountOfTypedName`
- 설계 번수 단위 따라오는 순서 `swatchAnalysisModel.planUnitSource`
- 단위 배지 `AnalysisParts.UnitBadge` · `CountLabel`
- 번수 칸 `analysis/AnalysisParts.CountInput`
- 분석표 줄 버튼 `DevRowParts.NextStep`(의뢰만 있는 줄) · 설계서가 있는 줄은 [⋯] `RowMore`
- 분석표 보관함 + 작성 창 `analysis/AnalysisHub`
- 번수 바꿔보기 `analysis/AnalysisPlanPanel`
- 원사 공급처 단가 확인(수입 체크 · 관세 · 화폐 — 원사 목록 배지 · 저장 확인 창 · 엑셀 안내) `utils/yarnPriceCheck`
- 대표 공급처 찾기 `costModel.defaultSupplierOf`
- 원사 한 줄 계산(공급처 단가 · 내수 단가 · 배지) `yarnRowModel.getYarnRowInfo` · 공급처 한 줄만 `supplierPriceInfo` · 업체 이름 목록 `yarnSupplierNames`

### 고객 상담

- 고객사 담당자 · 이메일 · 전화번호 · 주소 자동 `counselModel.buyerPatch`(추천 `buyerInfoOptions`)
- 직접 적은 고객사 [거래처로 등록] `PartnerSelectField registerDraft`(값 `counselModel.partnerDraftOf`)
- 원단 표 줄 체크 `CounselParts.FabricRowsTable check`
- 고객 상담 원단기타견적 계산 `utils/etcQuoteModel`(견적서와 같은 엔진 · 판매가 — 원가 엔진은 안 고치고 설정만 바꿔 넘김 `applyEtcAdjust`)
- 견적 줄을 대표하는 단가 하나(견적서에 나가는 첫 구간) `etcQuoteModel.etcHeadPrice` · 견적에 쓸 환율 `etcQuoteRate` · 아직 견적에 없는 원단 `fabricsNotInQuote`
- 두 PC가 같은 문서를 고칠 때 안 고친 칸은 저장소 값으로 `utils/mergeDocs.takeUntouched` — 상담 `counselModel.mergeCounsel` · LAB-DIP `labdipModel.mergeLabdip` · 설계서 `sheetForm.mergeSheetForm` · 견적서 `quoteDocModel.mergeQuote` · 원사 `yarnDocModel.mergeYarn` · 비축사 `stockYarnModel.mergeStock` · PI `piDocModel.mergePI` · 계산기 `yarnDyeCalc.mergeCalc`(쓰는 법은 `useCounsel.saveCounsel` · `useLabdip.saveLabdip` · `useDesignSheet.saveSheetNow` · `useYarn.handleSaveYarn`)
- 줄이 여럿인 칸(견적 · PI 품목 · 원사 공급처 · 비축사 입고 기록 · 계산 줄)을 한 줄씩 합치기 `mergeDocs.mergeRows` — 둘 다 고친 줄은 `clashRows`로 돌려줘서 부르는 쪽이 물어봄 (묻는 글 `mergeDocs.clashQuestion` · 같이 남겼다는 알림 `TOOK_NOTE`)
- 저장소 문서를 늘 지금 것으로 찾기(방금 저장한 것 포함) `hooks/useLiveDocs`(`findDoc` · `listDocs` · `remember` · `forget`)
- 견적 줄 고치기 창 `counsel/EtcLineModal`
- 견적 줄 여러 개 넣기(앞 품목 조건 이어받기) `etcQuoteModel.appendEtcLines`
- 회사 공통 목록에서 지운 이름을 예전 기록에 남기기(`off`) `counselModel.resolveCounselKinds`
- 자동 값 · 염색 나누기 `etcQuoteModel.etcSingleSpec`
- 원사 · 등급 지우기 전 견적 확인 `etcLinesOfCounsels`

---

## 3-A. 기능 통일 — 자세한 규칙 (예전 용어 사전 §5-E)

- 같은 일은 같은 함수 한 곳에서 — 같은 목록 두 개는 같은 정렬 함수 · 같은 정렬 칸 (예: 개발/설계 현황의 단계 칸 여섯 = `devRowModel.sortDevRows`), Article 순서는 `docs/terminology.md` §3-A.
- **같은 값이 두 곳에 있으면 기준(원본) 하나** — 나머지는 따라오고(저장 · 연결 때), 따라오는 칸은 잠그고, 이미 다른 것은 '다름 N' + [맞추기] (확인 창에 옛 값 → 새 값).
  예: 설계서 → 생산 현황 샘플 오더 article# · detail · 폭 · GSM (`docs/production-schedule-plan.md` '설계서 → 샘플 오더' 절).
- 견적서 · 고객 상담 원단기타견적은 같은 계산(`quoteModel`) · 같은 출력(`PDFRenderer` · `handleDownloadQuoteExcel`) · 같은 부품(`components/quote/QuoteParts` — 서차지 줄 `SurchargeLine`, 켜고 끄는 버튼 `ToggleButton`, 배지 `TiersQuoteBadge` · `WholesaleBadge` · `SmallLotBadge`) — 한쪽만 고치지 말 것 (2026-12-13). 빈 2,000YD = 3,000YD 값은 `quoteModel.twoKFollowsThreeK` 한 곳 (견적서 방식 바꾸기), 소량 견적 줄 단가 구간은 `quoteModel.smallOrderTierKey` 한 곳 (M 견적서는 M 합계).
- 원단 MOQ · MCQ는 원가 엔진 한 곳(`calc.smallLot` · `calc.mcq` — `surchargeModel.fabricMcqInfo`)에서만 정함 — 견적서 · 원단기타견적 · 원가 표 · 원단 목록(`components/fabric/FabricLotQty`)이 같은 값. 직접 넣은 값은 '직접', 자동은 '자동' (2026-12-13).
  직접 넣는 칸은 `components/fabric/FabricLotQtyInputs` 하나 — 설계서 '단가' 탭 · 원단기타견적 고치기 창 (원가 계산기는 2026-12-18 없앰 · `compact` 모양도 그때 하나로 합침). [생지 러닝 아이템] 체크도 여기 (설계서만 — 원단기타견적은 2026-12-29부터 생지 러닝을 안 씀).
- 원단 ↔ 설계서 연결은 `fabricRowModel.findLinkedSheet` · 여러 개면 `linkedSheetLookup` 한 곳 (원단 관리 목록 · 원단 없음 알림 · 원단 저장 · 삭제 · [설계서 만들기] · 설계서 '기존 원단에서 연결' — 원단 `linkedSheetId` · 설계서 `linkedFabricId` 둘 다 보되, 설계서가 다른 원단을 가리키면 원단 쪽 연결은 예전 것이라 안 씀 — 2026-12-13).
  원단 값 → 설계서 칸은 `costFields.sheetPatchFromFabric` 한 곳 (설계서 창 '기존 원단에서 연결' · 원단 관리 [설계서 만들기]).
- **TAG · 부가 정보는 원단 하나에 한 값** — 칸은 `components/tag/TagInfoFields` 하나(설계서 · 원가 계산기), 정리 · 비교는 `utils/tagInfo`, 헹거 스티커 값은 `hangerSticker.stickerTagOf` (2026-12-13).
  양식 엑셀을 장마다 복사해 값만 바꾸는 엑셀(헹거 스티커 · SWATCH TAG)은 `utils/xlsxTemplateBook.buildTemplateWorkbook` 한 엔진 — 새 양식은 칸 위치 · 그림 이름만 적은 껍데기 파일로. 파일 이름은 `templateFile.tagFileName`. 저장 때 같이 넘어가는 원가 칸은 `costFields.ITEM_COST_SYNC_KEYS` (MOQ · MCQ 포함) + 원단 비고(`remarks` ↔ `fabricRemarks`) — 2026-12-13
- 서차지 값(견적서 · 원단기타견적 · 원가 표 소량 견적 칸)은 `surchargeModel.smallLotBrackets` 한 곳 — 위험마진(`surchargeRiskFactor`) · 시험성적서 포함(`chem`)도 여기서. 서차지 표를 넣을지는 `quoteModel.hasSurchargeTable` 하나로 PDF · 엑셀 · 약관이 같이 정함. 시험성적서는 바이어 견적서에 '시험성적서 비용 미포함'(제외일 때) 한 줄만 — 구간별 컬러수 글자 `chemIncludedParts`는 화면 안내만 (2026-12-13 4차).
- **원가 구간 칸은 견적서 단가 구간과 같은 4구간** — 기본 단가(1,000YD 원가) · 2,000 · 3,000(강조) · 5,000YD (`constants/costing.COST_TABLE_TIERS` · 묶음 머리 `COST_TABLE_GROUPS`).
  원가 표 ③·④ · 원단 관리(설계서 보관함 합침) · 원단기타견적 · 원가 설정 미리보기가 같이 씀 — 구간 칸을 새로 만들면 이 목록을 그대로 돌려 씀 (1k/3k/5k 따로 적지 않음).
  값은 원가 엔진 `calc.tier1k`·`tier2k`·`tier3k`·`tier5k` (= 견적서 `calc.smallLot.tiers` 같은 값). 그보다 적은 수량은 서차지 (`surchargeModel`) — 2026-12-13 (`docs/costing-model.md` §5-E 6차)
- **생지 러닝 아이템은 설계서 '단가' 탭 [생지 러닝 아이템] 체크 한 곳에서만 켜고 끔** (2026-12-18 — 설계서 저장 때 원단으로, `costFields.greigeRunningOf`. 원단 관리 목록은 칩 · MOQ '없음'만, 예전엔 목록 체크). 단가 칸 합치기는 `quoteModel.itemTierCells` · 가격 구간은 `quotePriceTierKey` 한 곳 — 견적서 화면 · PDF가 같이 씀. 글자(내수 한글 · 수출 영문)는 `greigeRunningLabels` · 칩은 `QuoteParts.GreigeRunningBadge` (원단 관리 · 견적서 기준 견적 · 별도 견적 줄 · 소량 견적 창) — 2026-12-13 (`docs/costing-model.md` §5-E 7차). 숫자(2,000 · 1,000)와 마우스 설명은 `constants/quote`의 `GREIGE_RUNNING_START_QTY` · `GREIGE_RUNNING_TEST_SEPARATE_MAX` · `GREIGE_RUNNING_HELP` 한 곳 — 화면 글자에 '2,000'을 따로 적지 말 것 (2026-12-14)
- **성적서 올리기 · 성적서 창 · FDS 창 · FDS 인쇄는 `components/testReport/useReportFdsActions` 한 곳** — 생산 ▾ 시험성적서 화면 · 설계서 '성적서 · FDS' 칸이 같이 씀 (2026-12-13). A4 종이 인쇄(body.printing-sheet)는 `hooks/useSheetPrint`.
  FDS 칸의 원본은 설계서(없으면 원단) · 원가 엔진 MOQ/MCQ (`fdsModel.fdsSourceOf`) — FDS 는 바이어용 글자라 고칠 수 있게 두고 다르면 '다름' + [맞추기] (`fdsDiffs`).
- **원사 번수 읽기 · 바꾸기(D · Nm · Ne · tex · dtex · 합사 · 필라멘트 · '수')는 `utils/yarnCount.js` 한 곳** (2026-12-20 — 분석표 · 번수 바꿔보기 · 실측 번수 · 가까운 시판 번수 `nearestStandardCount`). 계산한 값 칸은 하늘색(`AnalysisParts.NumCell auto` — 비워 두면 이 값) · 반쪽 네모 칸 머리 줄은 `GroupRow span={4}`.
- **원사 고르기는 `components/yarn/YarnPickerModal` 한 곳** (2026-12-20 — 번수 바꿔보기 · 설계서 원사 칸): 창 `YarnPickerModal` · 칸 `YarnPickField`(고른 원사 이름표 · ✕ / 직접 적기 + [고르기] / [원사 고르기…]) · 목록 계산 `yarnRowModel.yarnPickInfo` · `filterYarnPicks` · `thicknessVs`. 새로 원사를 고르는 곳은 이걸 씀 (검색 고르기 `SearchableSelect` 대신). 번수 단위 보이기는 `yarnCount.countLabelOf` · 배지 `AnalysisParts.UnitBadge`. 번수 칸은 `components/analysis/AnalysisParts`의 `CountInput`(글자 + 단위 고르기) · `CountMeaning`(읽은 뜻 · D · Nm · Ne 줄). 분석표 줄 버튼은 `DevRowParts.NextStep` · `RowMore`, 분석표 보관함 · 작성 창은 `AnalysisHub` 하나 (개발/설계 현황 · 설계서 옆 칸).
- **개발 의뢰 아이템(설계서) 목록은 `devFlowModel.liveSheetsOfDev` 한 곳** (만든 차례 · Drop 빼고 — 첫 아이템만 필요하면 `liveSheetOfDev`), 몇 번째는 `devItemNo`. 아이템이 바뀐 뒤 의뢰 상태(아이템화 완료 · 다시 개발 확정 · 가리키는 설계서)는 **`devDocAfterItems` 한 곳** (설계서 훅 `syncDevWithItems`) — 아이템화 · 되돌리기 · Drop · 복원 · 삭제 · 연결이 같이 씀. 칩 · 버튼은 `DevRowParts.RowChips` · `RowMore`(⋯) (2026-12-18, 자리는 2026-12-30). 확인 창에 "의뢰는 '아이템화 완료'로 닫혀요"를 붙일지는 `devClosesWith`, 아이템 목록 글자는 `devItemListText`, '의뢰 전체'로 같이 Drop된 설계서는 `droppedSheetsOfDev` (복원은 어느 화면에서든 같이 — `restoreFromDrop`).
- **연장(사유 쓰고 날짜 미루기) 창은 `components/common/ExtendDateDialog` 하나** (홈 · 비축사 — 2026-12-20). 날짜 규칙은 `dueExtension.extendDateError`(개발 의뢰 연장과 같은 규칙), 오더 날짜 읽기 · 바꾸기는 `orderTargetDate` · `applyOrderTargetDate`, 기록은 `applyOrderExtension` · `applyLabdipExtension`. 기록 한 줄 글자는 `devFlowModel.extensionLine`.
- **시험성적서 줄(KC · GB)은 `constants/production.TEST_TRACKS` 한 목록** — 현황표 · 상세창 · 컨펌 입력 창 · 간트 · 홈 · 연장 · 남은 일 · 변경 이력이 이 목록을 돌려 씀 (2026-12-20). 한 컬러의 줄 상태는 `orderModel.getTestLines(order, color)`(체크 · '안 함' · 지금 상태 · 합격인지), 다 끝났는지는 `isTestReportPassed(color, order)` — **order 를 꼭 넘길 것**(그 줄 '안 함'을 봄). 합격으로 보는 상태는 `TEST_PASSED_STATUSES`(합격 · 재합격 · 바이어 승인). 기록 → 줄은 `testReportModel.testTracksOfRecord`.
- **pp · 수선감 · 스와치 저장은 `orderModel.applyColorSamples` 한 곳** (`useOrder.setColorSamples` — 현황표 입력 창 · 상세창 컬러 카드), pp 글자 '7+3'은 `ppYdText` (2026-12-20).
- 칸 안 '그 줄만 안 함'(진한 회색 띠)은 `ProductionSheet.SkipStrip` — 칸 전체 '안 함'은 예전처럼 `SKIP_TONE.cell` (2026-12-20).
- **출고 줄(생지 출고 · 출고)은 `order/common/OutLines` 한 부품** (2026-12-20 3차) — 입력 창 줄 `OutEditRows` · 현황표 칸 줄 `OutCellLines` · 상세창 줄 `OutCheckList`, 색 `constants/production.OUT_ACCENTS`(생지 = 연두 · 출고 = 파랑), 종류 `GREIGE_OUT_KINDS` · `SHIP_OUT_KINDS`. 출고는 `orderModel.applyShipOuts` 한 곳에서만 바꿈(`shipDate` · `shipDone` 요약도 여기서 맞춤 — `applyColorPatch` 는 출고 칸을 안 받음), 상태 `getShipState` · bal. `getShipBalance` · 모자란 '전체' 묻기 `getShipFullShort`(`useOrder.confirmShipFull`). 출고 입력 창은 `sheet/ShipPopover` 하나(현황표 · 상세창 · 간트 · 홈).
- **오더 YD · 재요척 · 오더kg 자동은 `orderModel.applyColorQty` 한 곳** (`useOrder.setColorQty(id, colorId, patch, spec)` — spec 은 LOT 예상 YD 와 같은 `yieldSpecOf`), 자동/직접/다름은 `getOrderKgInfo`, 수선감 자동은 `getRepairInfo`, 염색 완료 bal. 은 `getDyeDoneBalance` (2026-12-20 3차).
- **홈 줄은 생산 현황과 같은 계산** (`utils/dashboardModel` — `orderModel`의 공정 · LOT · 원사 · 생지 함수를 그대로 부름) · 상태 바꾸기도 생산 현황과 같은 저장 함수(`useOrder` `setStep` · `addYarnEvent` · `addLotInspection` · `addTrackEvent`). 칸을 늘릴 때 따로 계산하지 말 것.
- **홈에서 줄을 눌러 뜨는 입력 창 = 생산 현황 창 그대로** (`home/DashEditPopover` — 현황표 · 간트와 같은 `ProcessPopover` · `YarnPopover` · `LotEditor` … · 같은 저장 함수). 어느 줄 → 어느 창은 `dashboardEdit.dashEditTargetOf` 한 곳, 창 보조 값(원사 창 제안 · 염색소 · 검사처 · 외주처 · 예상 YD 스펙)은 `hooks/useOrderEditHelpers` 한 곳 (생산 현황 · 홈 — 2026-12-20). 홈에 새 줄 종류를 넣으면 여기에도 이어 줄 것.
- **비축사 ↔ 오더 사종 줄은 비축사가 기준** — 줄 만들기 `stockYarnModel.yarnRowFromStock` · 따라오기 `applyStockToOrder` · 나눔/남음 `stockAllocation` (2026-12-20).
- **원단기타견적은 원가 엔진을 고치지 않음** (2026-12-28) — 직접 넣은 LOSS · 정액 · 운임 · 검사비는 '이 줄만 쓰는 원가 설정'(`etcQuoteModel.applyEtcAdjust`), 직접 적은 원사 단가는 '이 계산만 쓰는 원사'(`withYarnPrices`)로 바꿔 넘김. 원가 칸을 새로 만들면 여기도 따라옴 (`costFields.pickItemCostFields`).
  원가 표 `CostBreakdownTable`은 설계서 '단가' 탭 · 원단기타견적 창 공용 (`showResult={false}` = 맨 위 결과 카드 없이). 원사 · 등급을 지우기 전 '쓰는 곳' 확인은 `etcLinesOfCounsels` (미완료는 막고 · 보낸 견적은 알려만 줌).

---

## 4. 어느 문서 어느 절

대표님 말씀에 아래 낱말이 나오면 그 문서의 그 절부터 읽습니다. (짧은 표는 `CLAUDE.md` §1)

### 생산 스케줄 · 생산 현황 · 계산기

- **문서**: `docs/production-schedule-spec.md` (기획서 원본), `docs/production-schedule-plan.md` (구현 플랜 & 진행상황, **현황표 수정 12가지는 '현황표 수정 — 12가지' 절(최신)**, 엑셀 정리표 개편은 '엑셀 정리표 개편 — 10가지' 절, 구분 잠금은 '구분 잠금 · 샘플 종류' 절, 진행 안 함·마무리 안 됨은 '진행 안 함 · 마무리 안 됨 모아 보기 · 메모 칸' 절, v10은 '생산 현황 v10' 절, v9 개편은 '생산 현황 개편 v9' 절, 가납기는 '가납기 · 간트 메모' 절, 샘플 오더는 '설계서 ↔ 샘플 오더' 절 + '샘플 흐름 점검·디버깅' 절, 계산기는 '생산 ▾ 계산기' 절, 가로 스크롤바 고정·order# 정렬은 '가로 스크롤바 고정 · order# 정렬' 절, 출고 끝 = 완료(마무리는 [마무리 안 됨]에서)·[완료로 넘기기]는 '출고 끝 = 완료' 절, 샘플 오더 article#·detail(원단명)·폭·GSM이 설계서를 따라옴(잠금·detail 둘째 줄 폭·GSM·'설계서와 다름' [설계서대로 맞추기])은 '설계서 → 샘플 오더 article# · detail · 폭 · GSM' 절, 생산 현황 [글자 크기](보통·크게·아주 크게)는 '[글자 크기]' 절)
- "생산 스케줄 다음 단계 하자" / "오더 관련 기능 추가해줘" / "간트 차트 만들자" / "알람 붙이자" / "선염 계산기·원사 컬러 배분·멜란지 비율" / "가납기·간트 메모" / "가납기 일수·기준일" / "편직 예상 종료일·기계별 생산량·프리세팅·공정 추가" / "생지 부분출고·시험성적서·브랜드 컨펌·외관검사·LOT" / "배색량·예상 YD·프리세팅·외관검사 1차 2차·재가공" / "남은 배색량·생지kg(예전 작지kg)·와이드 모니터에서 현황표·간트 넓게" / "원사 사종·발주대기·발주완료·입고완료·중지·재고 사용·원사염색" / "오더 마무리·원사재고정리·EZTEX 종결·마무리 대기" / "선염/후염·생지 출고 한 번에·출고 kg" / "간트 날짜 눌러 공정 넣기" / "샘플 오더·메인/샘플·설계서 샘플 진행·생산 현황에서 아이템화" / "개발 의뢰 현황·EZ-TEX 등록·자체개발 설계서" / "샘플 Drop·복원·아이템화 대기·샘플 끝내기·리포트 메인/샘플" / "샘플/메인 바꾸기·구분 잠금·신제품/재샘플·종류 미정·설계서 없음·아이템 선택·구분 바꾸기" / "편직 재고 사용·생지 재고·컨펌/외관검사 안 함·진행 안 함·마무리 안 됨 모아 보기·메모 칸 위치" / "완료 탭으로 언제 가나·출고 끝 자동 완료·마무리 대기·완료로 넘기기" → `docs/production-schedule-spec.md` · `docs/production-schedule-plan.md` 먼저 읽고 작업 시작
- "생산 현황 엑셀 정리표·칸 순서·놓치기 쉬운 칸 왼쪽·가납기 납기 아래·안 함 진한 회색·bal.·+OVER·−kg·생지 출고 bal.·상태 위치 통일·pp sample·수선감·bulk swatch·color submit·KC/GB·바이어 승인·override·KC 안 함·GB 안 함·수선감 안 함·pp · 스와치 칸·오더 YD·재요척·검사소 PASS·출고 YD·염색 완료 kg/YD·재염" → `docs/production-schedule-plan.md` '엑셀 정리표 개편 — 10가지' 절 먼저 (색 · bal. 규칙 `docs/terminology.md` §2-J · KC/GB 줄 자동 고르기 `docs/test-report.md` §10)
- "생산 현황 메인 화면·샘플 화면 나누기·칸 보이기 숨기기 따로·샘플에서 보기" → `docs/production-schedule-plan.md` '메인 / 샘플 화면 나누기' 절 먼저
- "생산 현황 줄 색·노랑 초록 파랑·완료 진한 회색·상태 칸 위치·컬러별 메모·메모 날짜·염색처 표시·칸 폭 끌기·칸 폭 저장·balance·오더 − 출고·선가공·후가공·사가공 안 함" → `docs/production-schedule-plan.md` '현황표 수정 — 12가지' 절 먼저 (색 · balance 규칙 `docs/terminology.md` §2-J · 칸 폭 `docs/ui-guide.md` §5-C)

### 홈 · 비축사 · 연장

- **문서**: `docs/dashboard.md` (정한 것·칸마다 줄·멈춤 기준·비축사·연장·파일·확인한 것)
- "홈·대시보드·첫 화면·공정 칸·멈춤 기준·업체별 묶기·두 칸·공정 현황 숫자 표·확인할 것 카드·이 칸만 크게" / "비축사·부분 입고·비축사에서 가져오기·비축사 연결 풀기" / "연장·연장 사유·같이 미뤄요·L/D 납기 연장·입고 예정 연장" → `docs/dashboard.md` 먼저 읽고 작업 시작 (용어 `docs/terminology.md` §2-U)

### 원가 · 견적서

- **문서**: `docs/costing-model.md` (원가 모델 & 설정, 구간 800 → 700YD는 §1-D, 환율은 §5-A, 견적서는 §5-B(M 견적서도 §5-B), 개발 의뢰 원가 견적(없앰)·Drop 사유는 §5-C, 고객 상담 원단기타견적(예전 가설계서 자리)은 §5-D, **소량 견적 방식(MOQ·MCQ 서차지)·소량 견적·거래 구분은 §5-E**)
- "원가 계산 바꾸자" / "편직비·LOSS·운임 수정" / "외관검사 검사소·외관검사 옵션·검사소별 단가" / "후가공 단가 kg/YD·후가공 단위" / "원가 설정에 항목 추가" / "수량 직접 입력 칸 만들자" / "원사 운반비·수입사·수입 국가" / "환율·내수/수출 환율·실시간 환율·견적 다시 계산" / "원가 확인 경고·혼용률" / "견적서 구간·기준 견적·별도 견적" / "러닝 생지 견적·생지 짠 수량·컬러별 수량·소량 추가분(서차지)" / "개발 의뢰 Drop 사유·원가 견적 없앤 것" / "원가 표·견적 구간 바꾸기(800 → 700YD)·예전 구간 견적" / "M 견적서·미터 단가·견적서 단위 YD/M" → `docs/costing-model.md` 먼저 읽고 작업 시작
- "생지 러닝 아이템·생지 러닝 체크·MOQ 없음·2,000YD 단가부터·수량 무관·1,000YD 이하 시험성적서 별도" → `docs/costing-model.md` §5-E '생지 러닝 아이템 (7차)' 먼저 (예전 '러닝 생지 견적'과 다른 것 — `docs/terminology.md` §2-C)
- "MOQ·MCQ·서차지·소량 견적 방식·견적 방식·예전 6구간 견적" / "서차지 표 넣기·시험성적서 컬러당·시험성적서 포함/제외·단가 포함 약관" / "서차지 위험마진·판가 뒤집힘·2,000YD 빈칸" / "소량 견적·컬러별 단가" / "브랜드 직거래·도매상·거래 구분" / "원가 설정 ⑨·운임 이어 붙임·염색 최소 청구 완성 kg" / "기본 단가·2,000YD 구간" / "MCQ 100kg·MOQ·MCQ 직접 넣기·원단 목록 MOQ 칸·원단 엑셀 MoqYd" / "내수 견적 소량 견적 방식" → `docs/costing-model.md` §5-E 먼저 (용어 `docs/terminology.md` §2-C)

### 개발 의뢰 · 설계서 · 원단 관리 · 분석표

- **문서**: `docs/dev-flow.md` (정한 것·1단계 빈틈 표·2단계 ①~⑤·3단계 ①~⑩·단계별 칸·EZ-TEX 단계 합치기·설계서 보강·**한 개발 의뢰 → 아이템 여러 개**·**분석표**·4단계 후보·파일·확인한 것)
- "설계서 인쇄·편직처용·염색소용·판 번호" / "설계서 안 샘플 오더·실측 vs 설계" / "QC 오더·LOT 고르기·메인/QC 결과" / "변경 이력 옛 값 새 값" / "설계서 보관함 찾기·정렬·Drop 사유" → `docs/dev-flow.md` 3단계 먼저 읽고 작업 시작
- "개발 의뢰 현황 단계별로·단계별 칸·바로 가기·칸 접기" / "EZ-TEX 단계·설계서 단계 3칸" → `docs/dev-flow.md` '단계별 칸 · EZ-TEX 단계 합치기' 절 먼저
- "납기 연장·연장 사유·연장 N회·샘플 진행 표 접기" → `docs/dev-flow.md` '샘플 진행 표 접기 · 납기 연장' 절 먼저
- "한 개발건으로 두 EZ-TEX·1 개발넘버로 2아이템·아이템 추가·아이템 1/2·아이템화 1/2·이 아이템만 Drop·의뢰 전체 Drop·아이템 여럿 통계" → `docs/dev-flow.md` '한 개발 의뢰 → 아이템 여러 개' 절 먼저 (용어 `docs/terminology.md` §2-S)
- "설계서 칸 사유·칸 이력·사유 쓰고 바꾸기·처음 씀·체크 버튼·누가 바꿨는지" → `docs/dev-flow.md` '설계서 칸 사유 · 칸 이력' 절 먼저
- "분석표·스와치 분석·바이어 스와치·참고 스와치·루프장·51코·사중량·사비률·번수 바꿔보기·설계안·목표 중량·D Nm Ne 환산·실 풀어서 번수·설계서 옆 분석표·분석표 값으로 채우기·GRUBIG 분석표 인쇄" → `docs/dev-flow.md` '분석표' 절 먼저 (용어 `docs/terminology.md` §2-T)
- "실 길이 무게·가닥 수·한 가닥·실측 번수·시판 번수·검산·계산 풀이·원사마다 루프장·리브 코 수·드래프트 추정·분석표 칸 배치" → `docs/dev-flow.md` '분석표' 절 안 '실 재기 · 칸 배치 다시' 먼저
- "원사 고르는 창·원사 고르기 어려움·원사 직접 적기·번수 단위 Nm Ne 표시·설계서 원사 칸 고르기" → `docs/dev-flow.md` '분석표' 절 안 '원사 고르는 창 · 직접 적기 · 번수 단위' 먼저
- "개발 고도화·개발 메뉴 점검" / "메인/QC 저장·비고·중복" / "설계서 확인칸·폭/GSM 기본값·내폭 외폭" / "의뢰서 폭/중량·바이어 특이사항" / "원사 삭제 막기" / "샘플 진행 표·EZ-TEX 뒤에도 보기" / "의뢰 아이템화 완료·의뢰 닫기" / "개발 통계·Drop 비율·바이어별" / "의뢰 고치면 설계서·샘플 오더 납기" / "회신 대기('대기 중' 들어간 날부터)·담당자" / "설계서 인쇄·변경 이력(3단계)" → `docs/dev-flow.md` 먼저 읽고 작업 시작
- "섬유 혼용률·섬유 조성·생지 폭/중량·스판 투입·드래프트·침 배열·리피트·염색 방식·프리세팅(설계서)·가공 후 밀도·스와치 칸" → `docs/dev-flow.md` '설계서 보강' 절 먼저 (용어는 `docs/terminology.md` §2-N)
- "개발/설계 현황 한 줄 표·다음 할 일·⋯ 메뉴·단계 줄·더보기·원단 관리 한 줄 표·원사 라이브러리 한 줄 표·세 화면 컴팩트·좁은 화면 칸 줄이기·휴대폰 카드 크기·보관함 글자" → `docs/dev-flow.md` '세 화면을 고객 상담처럼 한눈에' 절 먼저 (화면 규칙은 `docs/ui-guide.md` §5-F)
- "설계서 창 머리판·휴대폰 설계서·저장 버튼 안 보임·원사 1(예전 Yarn #1)·단가 탭 번호·원가가 아직 안 나와요·원단 관리 연결·새 의뢰 창·분석 마감/샘플 납기·메인 디테일 작성·연동 현황·조직 고르기·의뢰 연결 창" → `docs/dev-flow.md` '설계서 창 · 팝업 창도 한눈에' 절 먼저 (용어 `docs/terminology.md` §2-X)
- "개발/설계 현황 ARTICLE 칸·[글자 크기] 버튼·예전 두 표" → `docs/dev-flow.md` '두 표 모양 맞추기 · [글자 크기]' 절 (표는 2026-12-30 하나로 합침)
- "원사 라이브러리·원사 창·공급처·수입 체크·대표 공급처·원사 단가 기록·업체별 일괄변경·원사 분류 관리·두 PC가 같은 원사" → `docs/dev-flow.md` '세 화면을 고객 상담처럼 한눈에' 절 '원사 라이브러리' 먼저 (단가 계산은 `docs/costing-model.md` · 용어 `docs/terminology.md` §2-W · 저장 규칙은 같은 문서 §3)
- "원단 관리·설계서 보관함 합침·설계서 없음·설계서 만들기·설계 없이 등록·새 원단 ▾·원단 비고·설계서 MOQ/MCQ·원가 표 접기(③ 구간별 산출·소량 견적)·원단 메뉴" → `docs/dev-flow.md` '원단 관리 · 설계서 보관함 합침' 절 먼저 (목록 모양은 '세 화면을 고객 상담처럼 한눈에' 절 · 용어 `docs/terminology.md` §2-P · 접기 `docs/ui-guide.md` §5-C)
- "원단 관리 ✎ 고치기·아이템 수정·원가 계산기(없앰)·아이템으로 바로 등록·설계서 탭(설계서 · 단가 · 정보)·단가 탭·① 재료비 보기·설계서 Article 고치기" → `docs/dev-flow.md` '원단 관리 고치기 = 설계서 창 · 설계서 탭' 절 먼저 (용어 `docs/terminology.md` §2-P)
- "개발 의뢰서 인쇄·편직처 전달용/내부 전달용·2장으로 넘어감·한 장에 맞추기" → `docs/dev-flow.md` '개발 의뢰서 인쇄 — 한 장에 맞추기' 절 먼저

### 고객 상담 · 원단기타견적

- **문서**: `docs/counsel.md` (요청·정한 것·화면·데이터·파일·확인한 것·다음 차례, **원단기타견적은 §8**)
- "고객 상담·상담 번호·상담 원단" / "스와치 발송·스와치 TAG·TAG 뽑기·미발송" / "상담 견적 미완료·예전 견적" / "컬렉션에서 담기·상담 복제·내 상담·즐겨찾기" / "EZ-TEX 상담 옮기기" → `docs/counsel.md` 먼저 읽고 작업 시작 (용어 `docs/terminology.md` §2-Q)
- "고객 상담 컴팩트·드롭다운·접는 칸·한 줄 목록·옆에 목록·왼쪽 목록·담당자·이전/다음 상담·상담 구분·전시회·스와치요청·고객사 직접 적기·일회성 고객사·Article 붙여넣기·비고 크게·이메일·전화번호·주소·거래처로 등록·체크한 것만 TAG·원단 추가 창·추가됨·상담 첨부파일·작은 파일만·3MB·파일 추가·상담 원단 체크·스와치 발송에 담기·구분 설정·구분 추가·페이지·30개씩·20개씩·Enter로 찾기" → `docs/counsel.md` §3 먼저 (모양 규칙 `docs/ui-guide.md` §5-C)
- "원단기타견적·상담 견적·아티클 불러와 조정·원사 단가 직접·새 스펙 견적·수기 견적·(수정)·(MOD)·KG 견적·기준 수량·단일단가·단가 방식·MOQ MCQ 컬러 수 직접·컬러 수까지·품목마다 이익율·판매가 조건·견적서에 넣을 구간·모든 품목에 똑같이·견적 비고·예전 가설계서·가설계서 없앤 것·가견적서" → `docs/counsel.md` §8 먼저 (원가 규칙 `docs/costing-model.md` §5-D · 용어 `docs/terminology.md` §2-Q)

### 시험성적서 · FDS

- **문서**: `docs/test-report.md` (대표님 양식 위치·모양·정한 것·흐름·데이터·PDF 읽기 규칙·확인한 것·다음 후보, 바이어 양식·재투입·새 양식 넣는 법은 §8, **설계서 성적서 · FDS 칸 · FDS 칸 추천 · 주의사항 · 바이어 전달 기록은 §9**)
- "KOTITI·시험 의뢰서·성적서 PDF·성적서 읽기·FDS·DATASHEET·아이템별 결과·의뢰자 정보·품질 목표치" → `docs/test-report.md` 먼저 (용어 `docs/terminology.md` §2-O)
- "설계서에 FDS·설계서 성적서 칸·FDS MOQ/MCQ·ARTICLE SPEC·주의사항·FDS 설정·FDS CARE·헹거 스티커 CARE 합침·바이어 전달 기록·보낸 뒤 바뀜·성적서 파일 저장(Storage)" → `docs/test-report.md` §9 먼저
- "바이어 양식·바이어 의뢰서·코오롱 시험분석신청서·새 양식 넣기·투입 양식·재투입·재검사" → `docs/test-report.md` §8 먼저

### LAB-DIP

- **문서**: `docs/labdip.md` (요청·정한 것·흐름·번호·상태·인쇄 규칙·데이터·예전 기록·확인한 것, 개발 건 연결은 §13)
- "L/D를 개발 의뢰·설계서에 연결" / "개발 건 칩·L/D 요약 배지" → `docs/labdip.md` §13 먼저
- "시료 관리·시료 재고·시료 투입·시료 넣기·쓰기·세어서 맞추기·LAB-DIP 시료 YD·얼마 안 남음" → `docs/labdip.md` §14 먼저 (용어 `docs/terminology.md` §2-L)
- "L/D·랩딥·LAB-DIP" / "L/D 의뢰서·공장 의뢰" / "바이어 시트·L/D 발송" / "L/D 번호·GB 번호" / "2차 의뢰 번호·B/T 번호 -2 -3(차수 번호)" / "슈퍼워시·울 종류" / "컨펌대기·리젝·2차 의뢰" / "EZ-TEX L/D" / "L/D를 생산 현황에 연결" → `docs/labdip.md` 먼저 읽고 작업 시작

### 편직처 기계 현황

- **문서**: `docs/knit-factory.md` (정한 것·화면·데이터·정리본 판단·확인한 것)
- "피더로 찾기·편직처 엑셀 내보내기·방문 기록·통화 기록·확인일 자동" → `docs/knit-factory.md` 먼저
- "편직처·편직처 기계·가마(지금/보유)·게이지로 편직처 찾기" / "기계 종류·계열" / "스판장치" / "편직처 지도·방문 순서·카카오맵 키" / "편직처 정리본 가져오기" / "설계서 기계 현황에서 고르기" / "편직처 메모·확인일" → `docs/knit-factory.md` 먼저 읽고 작업 시작

### 헹거 스티커

- **문서**: `docs/hanger-sticker.md` (양식 칸 위치·QR 규칙·칸 규칙·설정·엑셀 만드는 법·확인한 것)
- "헹거 스티커 칸 추가·양식 바꾸기" / "TAG 엑셀·스티커 QR" / "스티커 여러 장 뽑기" / "CATEGORY·CARE 목록·스티커 설정" / "스티커 WIDTH·WEIGHT·G/YD" → `docs/hanger-sticker.md` 먼저 읽고 작업 시작

### SWATCH TAG · TAG 정보

- **문서**: `docs/swatch-tag.md` (요청·정한 것·칸·화면·엑셀 만드는 법·EZ-TEX 정리본·파일·확인한 것)
- "SWATCH·스와치 TAG·TAG 뽑기" / "TAG 정보·부가 정보·WEIGHT 구분·FUNCTION·REMARK" / "EZ-TEX TAG 가져오기·TAG 정리본·EZ-TEX QR" / "설계서 TAG·TAG 목록 설정" / "양식 엑셀 엔진(xlsxTemplateBook)" → `docs/swatch-tag.md` 먼저 (헹거 스티커는 `docs/hanger-sticker.md`, 용어 `docs/terminology.md` §2-R)

### 화면 모양 · 용어

- **문서**: 화면 모양 · 팝업 규칙은 `docs/ui-guide.md`, 낱말 · 저장 규약 · 목록 정렬(§3-A)은 `docs/terminology.md` (용어 사전)
- "글자 크기 · 가독성 · UI 통일 · 싱크로나이즈" → `docs/ui-guide.md` 먼저
- "화면 탭 · 멀티태스킹 · 화면 유지 · 노란 점 · 내려두기 · 새 창으로 · 새로고침하면 사라짐 · 새 메뉴 추가" → `docs/ui-guide.md` §6 먼저
- "새 팝업 창 · 창 틀 · 고르는 창 · 거래처 고르기 · Esc · 창이 화면 밖에 뜸 · 저장할까요 · 창 버튼 자리" → `docs/ui-guide.md` §4 먼저 (부품은 이 문서 §3 '팝업 · 입력 · 고르기')
- "원단 · 원사 엑셀 등록 · 양식 칸 이름 · 백업 파일 다시 올리기 · (예시) 줄" → `docs/costing-model.md` §4-A 먼저 (칸 이름 `utils/excelColumns`)
- "자동 계산 칸 · 파랑 칸 · 비우면 자동 · 계산한 값 색" → `docs/ui-guide.md` §5-B '자동 계산 칸은 파랑' 먼저 (`components/common/autoCellStyle`)
