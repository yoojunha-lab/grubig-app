# 생산 ▾ 시험성적서 — KOTITI 의뢰서 → 성적서 → FDS (2026-11-29 완료)

> 대표님 요청 (2026-11-29): "품질 목표치는 KOTITI에 성적서 넣는 양식 저절로 프린트해 주고, 성적서를 여기다 저장하면 FDS까지 프린트해 주는 그런 시스템으로 만들어 줘" → 추천안 4개 "추천대로 시작"
> 설계서 보강(A — `docs/dev-flow.md` '설계서 보강')의 **섬유 혼용률**(`utils/fiberContent`)이 의뢰서 '조성섬유' · FDS 'FIBER CONTENT'에 그대로 들어감.

---

## 1. 대표님 양식 (읽어 본 것)

| 파일 | 위치 | 모양 |
|---|---|---|
| `KOTITI_Test_request_form_basic_KC_20240404.docx` | 공유 드라이브 `그루빅/패브릭팀/생산/시험 성적서/` | KOTITI 기본 시험 의뢰서 (일반/KC) — 한 장 표 + 뒤에 약관. 신청자 · 세금계산서(회사명 · 사업자번호 · 담당자 · E-mail · H.P), 시료명 · 바이어명 · 브랜드명 · 조성섬유 · 스타일번호 · 색상, 결과 수령 · 시료 반환, KC 대상 · 적용품목, 시험규격(KS · GB · AATCC/ASTM · ISO · JIS), 성적서 발급(보통 4일 · 지급 2일 · 초지급 1일 · 장기), 원본 국문/영문 · 부본 수, 시험 항목마다 '시료수 · 시험방법' 칸(조성 · 염색견뢰도 · 치수변화율 · 물성 · KC 안전요건 · 다운 · 기능성 · 기타 수기), 시료 부착 A~E, 적합성 진술 필요/불필요 |
| `이화학 TESt 양식.docx` (사실은 RTF) | 같은 폴더 | 위 양식을 그루빅이 채운 예 — 회사명 ㈜그루빅통상 · 시료명 F-26S019-1(오더 번호) · 조성섬유 WOOL/NYLON 61/39 · 색상 WHITE · 'v' = 혼용률 · 필링(Random tumble) · 파열강도 · 스낵성 · 기타 수기 = 세탁 전/후 사행도 · 마모(Martindale ASTM D4966) · 세탁 후 외관 |
| `FDS/PW1012 DATASHEET.xlsx` 외 (PW1024A · PW1041 · PW1041A) | `시험 성적서/FDS/` | **그루빅 FDS** = 'PRODUCT INFORMATION' — ① GENERAL SPECIFICATIONS: ARTICLE · FIBER CONTENT · DESCRIPTION · WIDTH(Minimum Cuttable 52 inch / 52/54") · WEIGHT(245 g/m² (305 g/yd)) · CERTIFICATIONS · COUNTRY OF ORIGIN · MINIMUM QUANTITY ② TECHNICAL DATA(컬러 그룹 'MEDIUM COLORS'): 시험 방법(AATCC/ASTM) · Detail · Average Results · Remark ③ CARE INSTRUCTIONS · 로고 |
| `샘플/*.pdf` · `샘플/메인/*.PDF` (70여 장) | `시험 성적서/샘플/` | KOTITI 성적서 — 1쪽 표지(KOTITI No. · 접수일 · 발행일 · OVERALL RATING · 시료 · 시료명 · Buyer · Style Number · 색상 (A)(B)), 2쪽 SUMMARY(항목별 합격/불합격), 3쪽~ 항목별 결과(시험 방법 · (A)(B) 값 · 기준). **PDF 안에 글자가 있어서 자동으로 읽을 수 있음** |
| `그루빅 기능성 원단 이화학 테스트 간단 비교.xlsx` | `시험 성적서/` | Article별 파열강도 · 마모강도 · 필링 · 스낵성(웨일/코스) 손으로 모은 표 — 앱의 '시험 결과 모아 보기'로 대신할 수 있음 |
| `KS 시험의뢰서(24.07.15).xlsx` | 다운로드 | **코오롱스포츠 시험분석신청서** (KS = Kolon Sport) — 분석의뢰처 FITI/KOTITI/KATRI 체크, 시료 8줄, 체크박스 120여 개(엑셀 양식 컨트롤) |
| `Grubig FDS.xlsx` | 다운로드 | **Deckers(UGG · HOKA · TEVA) Material Sheet** — 혼용률 · 중량 · 폭 · 가격 · MCQ/MOQ · 리드타임 · 케어 · 품질 메모, 시트마다 Article |
| `Ten Thousand FDS Form-2026_GRUBIG.xls` | 다운로드 | Ten Thousand FDS (옛 .xls) — FIBER CONTENT · GR/M2 · OZ/YD2 · 폭 · YARN SIZE · COURSES/IN · WALES/IN · 염색 방식 · 수축률 % · 가격 · MOQ · 인증 |

→ **의뢰서도 FDS도 바이어마다 양식이 다름.** KOTITI 기본 의뢰서 · 그루빅 FDS부터 하고, 바이어 양식(코오롱 · Deckers · Ten Thousand)은 다음 단계.

## 2. 정한 것 (대표님 "추천대로 시작" 2026-11-29)

| 질문 | 정한 것 |
|---|---|
| 의뢰서 인쇄 방식 | 앱이 KOTITI 기본 양식 모양 그대로 **A4 한 장을 바로 인쇄** (약관 뒷장은 안 찍음) |
| 시료명 | **Article** (KOTITI 성적서에 찍히는 값) — 고칠 수 있음 |
| 성적서 PDF 파일 | 지금처럼 **구글 드라이브**에 두고, 앱에는 **결과 · 성적서 번호 · 파일 이름**만 (Firebase Storage 안 씀) |
| FDS 결과값 | 같은 아이템 성적서 중 **가장 낮은 등급** (±%는 0에서 가장 먼 값) — 인쇄 전에 고칠 수 있음 · 컬러 그룹(MEDIUM COLORS …) 고르기 |
| (제가 정한 기본값) | 시험 항목 · 규격 · 발급 조건은 **같은 바이어 지난 의뢰**로 미리 체크 (따로 설정 화면 없이 '바이어별 묶음') · 의뢰자 정보는 [의뢰자 정보]에 한 번 (회사 공통) · 한 장에 시료 A~E 5개 |

## 3. 흐름 · 화면 (생산 ▾ 시험성적서 — `pages/TestReportPage.jsx`)

1. **시험 의뢰서** — [+ 시험 의뢰서] 또는 생산 현황 컬러 '시험성적서' 창 **[시험 의뢰서 만들기 (KOTITI)]** (그 오더 · 컬러로 열림)
   - ① 오더 · 시료(컬러 칩 — A~E) · Article · 신청일 ② 시료명 · 바이어 · 브랜드 · 스타일번호 · 조성섬유([섬유 혼용률로 채우기]) ③ 시험규격 · KOLAS · 발급(보통/지급/초지급/장기) · 원본 · 부본 · 결과 수령 · 시료 반환 · KC 대상/품목 · 적합성 진술 ④ 시험 항목(KOTITI 양식 그대로 — 체크 · 시료수(비우면 'v') · 시험 방법 · 기계/손 같은 고르기) + 기타 항목(수기 줄)
   - [저장] / [저장하고 인쇄] → 생산 현황 그 컬러 '시험성적서' 체크 + **'발행중'**(불합격 다음이면 '재투입', 이미 발행중이면 그대로)
2. **성적서 PDF 올리기** — 머리 버튼(Article로 결과 대기 의뢰를 찾아 붙임) 또는 의뢰 줄 [성적서](그 의뢰에 붙임 — Article이 다르면 노란 안내)
   - PDF 글자를 읽어 성적서 번호 · 접수일 · 발행일 · 종합 판정 · 시료(색상) · SUMMARY · 항목별 결과를 채움 → **확인 · 고치기 창** → [저장]
   - 시료마다 생산 현황 컬러를 이음(의뢰 때 고른 컬러 → 이름 비슷한 컬러) · 판정은 SUMMARY(불합격 항목 비고 '(A)(B)')로 → 저장하면 생산 현황 **'합격'(전에 불합격이 있었으면 '재합격') · '불합격'** (발행일로)
   - 스캔본 · 다른 시험소 → [성적서 직접 입력] (빈 성적서 + [항목 추가])
3. **아이템별 결과 · FDS** 탭 — Article마다 수축(L/W) · 세탁 견뢰 · 마찰 · 일광 · 땀 · 필링 · 스낵(W/C) · 파열 · 마모 · 사행도 (가장 낮은 값, 불합격 있었던 항목 빨강) — 예전 '그루빅 기능성 원단 이화학 테스트 간단 비교.xlsx'를 대신
   - **[FDS 만들기 / FDS 열기]** → 1. GENERAL(원단 스펙 · 섬유 혼용률 · 폭 · g/m²(g/yd) · 인증 · 원산지 · 최소 수량 + Remark) 2. TECHNICAL DATA(성적서 결과 — 방법 · Detail · 결과 · Remark, 순서 바꾸기) 3. CARE → [저장] / [저장하고 인쇄]
4. 탭 — 결과 대기(의뢰일부터 N일째, 7일 넘으면 노랑) · 성적서 받음 · 아이템별 결과 · 전체 / 찾기(Article · 오더 · 바이어 · 성적서 번호 · 컬러)

## 4. 데이터

| 어디 | 모양 |
|---|---|
| Firestore `testReports` | `{ id, status: 'requested' \| 'received', articleNo, fabricId, orderId, orderNo, buyerName, samples: [{ key: 'A'~'E', colorId, colorName, reportColor, verdict }], request: { requestDate, sampleName, brandName, styleNo, composition, standards[], kolas, speed, originals[], copies{}, resultBy, returnSample, kcTarget, kcItems[], conformity, items: { [항목 key]: { on, count, method, option } }, extraItems[], fromLast } \| null, report: { institute, reportNo, receivedDate, issuedDate, overall, sampleName, buyer, styleNo, colorText, composition, summary: [{ name, verdict, remark }], sections: [{ name, unit, method, samples[], rows: [{ label, values: { A, B \| result }, standard }], notes[] }], fileName, readAt } \| null, memo, createdAt, createdBy, updatedAt, updatedBy }` |
| Firestore `fabricDataSheets` | `{ id: 'fds_<ARTICLE>', articleNo, fabricId, general: { fiberContent, description, width, weight, certifications, origin, minQty }, generalRemarks, colorGroup, rows: [{ id, key, method('이름\n(방법)'), detail, result, remark }], care[], note, updatedAt, updatedBy }` |
| `settings/general.testRequestSettings` | `{ company: { name, ceo, manager, hp, tel, fax, email }, invoice: { name, bizNo, manager, email, hp } }` — 기본값 ㈜그루빅통상 · 031-389-2312 · 031-389-2315 |
| 생산 현황 오더 | 컬러 `testReport.needed` · `events` (발행중 · 재투입 · 합격 · 불합격 · 재합격) — 원래 있던 칸 그대로 |

## 5. PDF 읽기 규칙 (`utils/kotitiReport.js` — 순수 함수, 브라우저 · node 둘 다)

- pdfjs-dist **6.4.299** (`utils/kotitiPdf.js` — 올릴 때만 불러옴, 따로 나뉜 파일). 6판은 `task.destroy()`로 닫음 (`doc.destroy` 없음)
- 글자 조각을 높이로 줄 · 가까운 조각끼리 칸으로 묶고, **칸의 x 위치**로 열을 가름 — 표지(라벨 칸 뒤 값) · SUMMARY(합격/불합격 열의 V) · 항목('이름, 단위' → '(방법)' → '구분/시험결과/기준' 또는 'Test Conducted/Test Results/Requirements' → '(A) (B)' → 결과 줄 → '주)'·'Note)' 메모)
- 국문(QPF-16-05) · 영문(QPF-16-06 — Date In/Out · 'Sep 18, 2025') 둘 다. PDF에 띄어쓰기가 빠져 있어서 이름은 `TEST_CATALOG`(국문 · 영문 → 한 이름 · FDS 영문 이름)로 맞추고 방법은 `prettyText`로 띄어 씀
- **시험 (2026-11-29)**: 공유 드라이브 '시험 성적서' 폴더 PDF 71장 → 글자가 든 KOTITI 성적서 **53장 모두** 성적서 번호 · 발행일 · 항목 결과를 읽음 (국문 SUMMARY 있는 6장은 종합 판정 · 시료 판정까지). 나머지 18장 = 스캔본 · 다른 시험소 · '집행 표준 변경 건' 안내문 → 직접 입력. 항균 · 소취처럼 표가 복잡한 항목은 줄이 어긋날 수 있어 확인 창에서 고침

## 6. 확인한 것 (DEV 2026-11-29)

- [의뢰자 정보] 저장 → 다시 열어 값 그대로. 생산 현황 F-26M020 ORANGE '시험성적서' 창 [시험 의뢰서 만들기] → 의뢰서 창(F-26M020 · A ORANGE · PW1024A · 바이어 · 같은 바이어 지난 의뢰 없음) → WHITE 추가 · 항목 8개 · 필링 'Random tumble' · 기타 'Skew after Washing' → [저장하고 인쇄]: 인쇄본(회사 · 시료 · ☑ 조건 · 항목 'v' · 방법 · 시료 부착 A ORANGE / B WHITE) A4 한 장(1006px/1123) · 생산 현황 WHITE '발행중'
- 그 의뢰 줄 [성적서] + F-26M011 PW1001A PDF → 'PW1024A 결과 대기 의뢰에 붙였어요' · 노란 'Article이 달라요' · (A)CHC→ORANGE · (B)BEI→WHITE 불합격(일광견뢰도 (A)(B)) → 저장 '합격 0 · 불합격 2' → 생산 현황 ORANGE · WHITE '불합격'
- 영문 PW1033 PDF(머리 버튼) → 새 기록 → 아이템별 결과 'PW1033 -2.0/-6.0 · 4/4-5 · … · 3/2 · 443 · 45000 · +2.6' → [FDS 만들기] AATCC 방법 10줄 → 스펙 넣고 [저장하고 인쇄] → PRODUCT INFORMATION 인쇄(로고 · GENERAL · TECHNICAL DATA MEDIUM COLORS · CARE) A4 한 장(1085px) · 버튼 'FDS 열기'로
- node: 합격 → 불합격 → 재투입 → 재합격 기록, 이름으로 컬러 찾기(CHC(CHARCOAL) → CHC), 가장 낮은 등급(4-5 · 3-4), 웨일/코스 ↔ 길이/폭 맞춤, 세액판정 FDS 제외. 콘솔 오류 없음 · eslint · `vite build` 통과
- ⚠️ 개발 미리보기에서 처음 PDF를 올릴 때 Vite가 pdfjs를 준비하며 페이지를 한 번 새로 고침 (운영 빌드엔 없음)

## 7. 다음 후보 (제안만)
- 바이어 양식 FDS — Deckers Material Sheet · Ten Thousand FDS(옛 .xls → .xlsx로 다시 저장해 주시면 헹거 스티커처럼 양식 그대로 채우기) · 코오롱스포츠 시험분석신청서(체크박스 120개 엑셀)
- 원단 관리 줄에 [FDS] · 시험 결과 배지 / 의뢰 '결과 대기 N일' 알림을 생산 현황 컬러 칸에도
