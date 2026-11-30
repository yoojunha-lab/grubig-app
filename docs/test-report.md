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

→ **의뢰서도 FDS도 바이어마다 양식이 다름.** KOTITI 기본 의뢰서 · 그루빅 FDS부터 하고, 바이어 양식은 **받을 때마다 Claude와 하나씩** 넣음 (§8 — 첫 양식 코오롱스포츠 시험분석신청서 2026-11-30).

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
| Firestore `testReports` | `{ id, status: 'requested' \| 'received', articleNo, fabricId, orderId, orderNo, buyerName, samples: [{ key: 'A'~'E'(바이어 양식 'A'~'H'), colorId, colorName, reportColor, verdict, formRow?(바이어 양식 시료 줄 칸 — §8) }], request: { form('kotiti' \| 'kolonSport' \| 'other' — 없으면 KOTITI), buyerForm?, formName?, lab?, retestOf?, requestDate, sampleName, brandName, styleNo, composition, standards[], kolas, speed, originals[], copies{}, resultBy, returnSample, kcTarget, kcItems[], conformity, items: { [항목 key]: { on, count, method, option } }, extraItems[], fromLast } \| null, report: { institute, reportNo, receivedDate, issuedDate, overall, sampleName, buyer, styleNo, colorText, composition, summary: [{ name, verdict, remark }], sections: [{ name, unit, method, samples[], rows: [{ label, values: { A, B \| result }, standard }], notes[] }], fileName, readAt } \| null, memo, createdAt, createdBy, updatedAt, updatedBy }` |
| Firestore `fabricDataSheets` | `{ id: 'fds_<ARTICLE>', articleNo, fabricId, general: { fiberContent, description, width, weight, certifications, origin, minQty }, generalRemarks, colorGroup, rows: [{ id, key, method('이름\n(방법)'), detail, result, remark }], care[], note, updatedAt, updatedBy }` |
| `settings/general.testRequestSettings` | `{ company: { name, ceo, manager, hp, tel, fax, email, address(바이어 양식 '주소' 칸 — 2026-11-30) }, invoice: { name, bizNo, manager, email, hp } }` — 기본값 ㈜그루빅통상 · 031-389-2312 · 031-389-2315 |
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

## 6-A. 리팩토링 · 디버깅 (대표님 "리팩토링 및 디버깅 해줘" 2026-11-30 — 따로 맡긴 리뷰 15건 + 정리)

| 고친 것 | 예전 | 지금 |
|---|---|---|
| 시료 → 오더 컬러 찾기 | 이름을 '포함'만 봐서 'BLUE' 가 NAVY BLUE 에 붙어 그 컬러에 합격/불합격 | 같은 이름 먼저 · 없을 때 포함하는 컬러가 **하나뿐일 때만** (`matchColorId`) |
| 성적서 다시 저장 | 판정 하나만 바꿔도 모든 컬러에 판정을 또 기록 → 새 차수(재투입)가 닫히거나 '재합격'이 잘못 남음 | **판정이 바뀌었거나 새로 이은 컬러만** (`resultLinkVerdicts`) |
| 의뢰 다시 저장 | 저장할 때마다 '발행중'을 또 넣어 끝난 성적서가 다시 열림 | **새 의뢰 · 새로 고른 컬러만** (`requestLinkColors`) · 지운 컬러는 뺌 |
| 자동 판정 | SUMMARY 가 있으면 일단 모두 '합격' — FAIL · N/A 성적서도 합격 | 불합격 줄의 시료만 불합격, 합격은 **모든 줄을 읽었고 종합 판정이 FAIL · N/A 가 아닐 때만** — 아니면 빈칸(사람이 고름) |
| 생산 현황 기록 날짜 | 발행일 · 의뢰일이 비면 날짜 없는 기록 | 비면 오늘 |
| 마모 감량률 | '마모강도' 칸에 섞여 1.2(%)가 최저값으로 | 따로 (`abrasionLoss`) · 폼알데하이드 · 마모 감량률은 **높은 값**이 나쁜 값 |
| ±% 가장 나쁜 값 | 처음 값이 '-' · 빈칸이면 뒤의 숫자를 못 봄 | 숫자가 나오면 숫자로 |
| 색상 칸을 못 읽은 PDF | 의뢰의 시료 B~E 가 사라짐 | 의뢰 시료 그대로 |
| 의뢰서 오더 바꾸기 | 앞 오더의 시료명 · 조성섬유 · 바이어가 남아 인쇄됨 | 비었거나 앞 오더가 채운 값이면 새 오더 값 (직접 고친 글자는 그대로) · Article 을 바꾸면 원단도 그 Article 것만 |
| [성적서 직접 입력] | 빈 의뢰가 남아 목록에 오늘 의뢰일 · 빈 의뢰서 인쇄 버튼 | 의뢰 없음 |
| 영문 성적서 'Article이 달라요' | Item 에서 찾은 Article 을 안 남겨 헛 안내 | 읽을 때 찾은 Article(`report.article`)로 비교 |
| Article 찾기 | 글자 전체가 Article 일 때만 ('PW1001A(WOOL JERSEY)' 못 찾음) · 시료명이 오더 번호면 엉뚱한 Article | 글자 안에서도 찾음 · 시료명이 오더 번호(F-26S019-1)면 오더로 찾아 그 오더 Article |
| 시료 머리줄이 두 블록 | (C)(D) 값이 A · B 로 | 새 머리줄 아래는 그 시료로 |
| FDS · Article | 'PW1001A ' 처럼 띄어쓰기가 붙으면 표엔 보이고 FDS 엔 안 들어감 | Article 은 저장할 때 띄어쓰기 · 소문자 없이, 비교는 `articleKey` 한 곳 |
| FDS 아래 날짜 | 오전 9시 전 저장은 전날 (UTC) | 이 PC 날짜 · 케어 문구 빈 줄은 빼고 저장 |
| 정리 | 창 4개가 저장 잠금 · '저장할까요?'를 따로 · 원단 찾기 · 기록 정렬이 여러 벌 · FDS 만 있는 Article 이 맨 끝 · 항목을 빼면 다음 항목이 펼쳐짐 · 읽는 중에도 줄의 [성적서] 눌림 | `hooks/useGuardedModal` 한 곳 · `fabricOfArticle` · `byRecentRecord` · Article 순서 · 펼침 당김 · 읽는 중 잠금 |

**확인한 것**: node 20가지(위 표의 상황 그대로) 모두 통과 · 실제 성적서 '샘플/메인' 17장 다시 읽기 — 결과 그대로, F-25M030 자동 판정 A 합격 · B 불합격 · C · D 합격 · E 불합격, 영문(종합 판정 없음) → 빈칸. 미리보기: 의뢰서에서 오더 F-26M020 → F-26M030 으로 바꾸니 시료명 · 바이어 · Article · 조성섬유 · 시료 칩이 새 오더로, 닫기 → '저장할까요?' → 저장 안 함, [성적서 직접 입력] Article ' pw2099 ' → 'PW2099' · 의뢰일 '-' · 인쇄 버튼 없음. 콘솔 오류 없음 · `eslint .` · `vite build` 통과.

## 7. 다음 후보 (제안만)
- 바이어 양식 FDS — Deckers Material Sheet · Ten Thousand FDS(옛 .xls → .xlsx로 다시 저장해 주시면 헹거 스티커처럼 양식 그대로 채우기) — §8 '새 바이어 양식 넣는 법'과 같은 방식
- 원단 관리 줄에 [FDS] · 시험 결과 배지 / 의뢰 '결과 대기 N일' 알림을 생산 현황 컬러 칸에도

## 8. 바이어 양식 투입 · 코오롱스포츠 시험분석신청서 · 재투입 (2026-11-30)

> 대표님: "성적서는 바이어가 전달준 투입 양식도 있어, 바이어 양식으로 투입할 때는 따로 투입하게 돼" → "AI 없이 알아서 인식?" → **"여기서 양식 새로 줄 때마다 너랑 업데이트할래"** → 브리핑 "OK, 시작"
> 앱 안에서 양식을 알아보는 화면은 **만들지 않음** — 새 양식은 파일을 받아 Claude가 칸 지도를 코드로 넣음.

### 정한 것

| 질문 | 정한 것 |
|---|---|
| 투입 양식 | 의뢰서 창 맨 위 **[KOTITI 기본 양식 · 코오롱스포츠 · 기타 바이어 양식]** — 어느 양식이든 저장하면 생산 현황 '발행중', 성적서 · 합격/불합격 · FDS 는 똑같음 |
| 기본 양식 | 그 바이어가 **지난번에 쓴 양식** → 이름이 맞는 등록 양식(코오롱 · KOLON → 코오롱스포츠) → KOTITI 기본. 새 의뢰에서 양식을 직접 고르기 전까지는 오더(바이어)를 바꾸면 따라 바뀜 |
| 등록된 바이어 양식 | 바이어 **엑셀 양식 그대로**(글꼴 · 칸 · 로고 · 인쇄 설정) 글자 칸과 체크박스만 채워서 **[저장하고 엑셀 받기]** — 그대로 인쇄 · 메일 첨부. 목록 줄 엑셀 아이콘으로 다시 받기 |
| 기타 바이어 양식 | 아직 등록 안 된 양식 — 양식 이름(지난 이름 고르기) · 시험기관(KOTITI · FITI · KATRI · KTR · 직접) · 투입일 · 메모만 기록. **시험 항목은 안 골라도 저장** (양식은 따로 써서 냄) |
| 시료 수 | KOTITI 기본 5개(A~E) · 코오롱스포츠 8줄(A~H) · 기타 8개. 양식을 바꿔 칸이 모자라면 확인하고 뒤 시료를 뺌 |
| 코오롱 기본값 | 신청자(업체명 · **주소** · 담당자 · 전화 · 이메일) = [의뢰자 정보] (주소 칸 새로) · 결제업체 비우면 회사명 · 제시 혼용율 = 섬유 혼용률 · 제시중량 비우면 원단 g/㎡ · 시료 줄 컬러 = 고른 컬러 · 자재명 비우면 Article · 제품 코드 · 차수 · 자재코드 · PO No. · 코팅 · 부위 = 직접 ('모든 줄' 한 번 → 모든 시료, 줄마다 다르면 그 줄에) |
| 다음 코오롱 의뢰 | 지난 코오롱 의뢰의 체크(분석의뢰처 · 발급 · 세탁 방법 · 품종 · 선택 · 기능성 · KC …) · 결제업체 · 참조 · 코팅 · 부위를 미리 (재검사 체크 · 재투입 의뢰는 안 가져옴) · 같은 Article 이면 자재코드도. 처음이면 KOTITI · 보통 · 국문 · E-MAIL · 원단 이화학 · 손세탁/기계세탁 |
| 저장 전 확인 | KOTITI — 시료명 · 시험 항목 / 코오롱 — Article · 분석의뢰처 · 시험 하나 이상(검사 구분 · 기능성 · KC · 유해물질 · GB) · '재검사'면 재검사 항목 / 기타 — Article · 양식 이름 |
| **재투입** (추천해서 넣음) | 불합격 성적서 줄 **[재투입]** · 생산 현황 컬러 창 [시험 의뢰서 만들기]에서 고른 컬러가 모두 지금 '불합격'이면 → **불합격 컬러만 시료 · 불합격 항목만 시험**(SUMMARY 비고 '(B)'로 시료 가림). KOTITI — 불합격 항목만 체크(지난 시험 방법 그대로) · 목록에 없는 항목은 기타 줄 · 발급 조건 그대로. 코오롱 — **'재검사' + 재검사 항목**(치수변화율 · 세탁 · 물 · 마찰 · 땀 · 일광 · 땀일광 · 필링 · 혼용율 · 중량 · 인열강도) · pH → KC 재검사 · 기능성(건조 · 흡수 · 자외선 · 투습)은 지난번 체크한 품종 칸만 · 양식에 없는 항목은 '기타' 칸 글자 · 시료 줄 칸 그대로. 창 위 빨간 '재투입 — 성적서 번호 불합격 (항목)' · 메모 자동 · 저장하면 생산 현황 '재투입' |

### 코오롱스포츠 시험분석신청서 칸 지도 (`utils/buyerForms/kolonSport.js`)

- 양식 파일: `src/assets/buyer-forms/kolon-sport-test-request.xlsx` (= 대표님 `KS 시험의뢰서(24.07.15).xlsx` 그대로, 첫 시트 Sheet1 · 인쇄 영역 A1:N74)
- 글자 칸: L2 신청일 · C4 업체명 · C5 주소 · C9 담당자 · C10 전화 · C11 이메일 · C12 참조 · L9 결제업체 · L10 제시 혼용율 · L12 제시중량 · L14 기타(OTHER 의뢰처 이름도) · H30 부본 '( n ) 부' · M40 선택 기타 내용 · B60 기능성 기타
- 시료 줄 18~25행: C 제품 코드 · E 컬러 · F 차수 · G 자재코드 · I PO No. · L 자재명 · M 코팅여부 · N 부위
- 체크박스 123개 중 **122개** 지도(번호 = 엑셀 shapeId) — 분석의뢰처 · 소요 시간 · 성적서 구분 · 발송 / I. 검사 구분 · 세탁 방법 · 품종(의류 11 · 장비/신발/잡화 13) · 선택 · 재검사 항목 11 / II. 기능성(품종 칸 7개) / III. KC(완제품 · 원단 · pH 재검사) / IV. 유해물질 4 / V. 중국 GB 4. 30행 N칸 이름 없는 1개(1227)는 양식 실수로 보고 안 씀
- 안 채우는 칸: 접수번호(L7 — 시험소) · 다운 조성혼합률(L11)

### 새 바이어 양식 넣는 법 (Claude 작업 순서)

1. 대표님이 양식 파일(엑셀이면 .xlsx — 옛 .xls 는 .xlsx 로 다시 저장)을 주심
2. 원본 그대로 `src/assets/buyer-forms/<이름>.xlsx`
3. 칸 지도 파일 `src/utils/buyerForms/<양식>.js` — kolonSport.js 모양 그대로(`groups` 체크 묶음 · `fields` 글자 칸 · `rowFields` 시료 줄 · `makeData` · `error` · `retestPatch` · `toFill`). 체크박스 번호는 `listFormCheckboxes(양식)`로 뽑고 VML 글자 · 위치로 이름을 맞춤
4. `utils/buyerForms/index.js` `BUYER_FORMS` · `download.js` `TEMPLATE_URLS` 에 한 줄씩 → 의뢰서 창 버튼 · 칸 · 엑셀이 저절로
5. node로 `toFill` → `fillXlsxForm` 결과 확인(칸 글자 · 체크 수 · 지도에 없는 체크박스) + 대표님이 엑셀로 열어 확인
- 엑셀 채우기는 `utils/buyerForms/fillXlsxForm.js` (공통) — 첫 시트 칸에 글자(칸 모양 그대로) · 체크박스는 ctrlProps(`checked="Checked"`)와 VML(`<x:Checked>1</x:Checked>`) 두 곳. 양식에 없는 칸 · 체크박스 번호면 오류로 알려 줌

### 데이터 (추가)

- `request.form` · `request.buyerForm: { id, checks: ['lab:kotiti', 'inspect:fabric', …], fields: { payer, ref, weight, note, otherLab, copies, optionNote, funcNote }, common: { productCode, round, materialCode, poNo, materialName, coating, part } }` · `samples[].formRow` (그 줄만 다른 값)
- 기타 양식: `request.formName` · `request.lab`
- 재투입: `request.retestOf: { id(불합격 성적서 기록), reportNo, items[이름], failed[{ key, name }] }`
- 저장할 때 고른 양식이 아닌 칸(다른 양식으로 바꿨다 돌아온 흔적)은 `buyerForm: null`

### 확인한 것 (2026-11-30)

- node: 체크박스 지도 122개 = 양식 파일과 일치(빠진 번호 · 겹친 이름 없음) · 코오롱 바이어 → 코오롱 양식 · 시료 8개(A~H) · 지난 코오롱 의뢰 기억(재검사 빼고) · 기타 양식 '양식 이름' 확인 · 재투입(B · C 불합격 → B · C 만, 세탁 · 필링 → 재검사 체크, 건조속도 → 지난번 TB 칸, 스낵성 → 기타 글자) · KOTITI 재투입(불합격 항목만 · 시험 방법 · 규격 · 발급 그대로)
- 미리보기: [+ 시험 의뢰서] → [코오롱스포츠] → 오더 F-26M020 → 시료 A~E · 자재명 'PW1024A' 자리 글자 · '모든 줄' 제품 코드 · 티셔츠류 → [저장하고 엑셀 받기] → 파일 `코오롱스포츠_시험분석신청서_PW1024A_F-26M020_2026-11-30.xlsx` (L2 날짜 · C4 회사 · C18 제품 코드 · E18~E22 컬러 · L18 PW1024A · L9 결제업체 · 체크 7개) · 목록 '코오롱스포츠 양식' 칩 · '시험 1개'. 불합격 PDF(F-25M030) 올리고 [재투입] → NAVY2 · BLUEGREEN · 일광 · 땀일광 체크 · 빨간 재투입 표시 → [코오롱스포츠]로 바꾸면 재검사 + 일광 · 땀일광 체크
- 미리보기(macOS 미리 보기)로 글자 칸 위치 확인 — 양식 칸에 맞게 들어감
- ⚠️ **실제 Excel 에서 체크박스(☑)가 보이는지는 아직 못 봄** (이 PC 화면 기록 권한이 꺼져 있어 Claude가 Excel 화면을 못 봄) → 대표님이 첫 파일을 열어 확인
