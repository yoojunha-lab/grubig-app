# 시험 의뢰서 → 성적서 → FDS (기획 중 — 2026-11-29)

> 대표님 요청 (2026-11-29): "품질 목표치는 KOTITI에 성적서 넣는 양식 저절로 프린트해 주고, 성적서를 여기다 저장하면 FDS까지 프린트해 주는 그런 시스템으로 만들어 줘"
> 설계서 보강(A — `docs/dev-flow.md` '설계서 보강')을 먼저 하고, 이 문서(B)는 아래 '여쭤볼 것'에 답을 받은 뒤 시작.
> A의 **섬유 혼용률**(`utils/fiberContent`)이 의뢰서 '조성섬유' · FDS 'FIBER CONTENT'에 그대로 들어감.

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

## 2. 제안한 흐름 (대표님 확인 전)

- **B1. 시험 의뢰서 인쇄 (KOTITI 기본 양식)** — 생산 현황 컬러 '시험성적서' 창 [의뢰서 인쇄] → 회사 정보(설정에 한 번) · 시료명 · 바이어 · 조성섬유(섬유 혼용률) · 컬러 자동, 시험 항목은 **바이어별 묶음**(설정)으로 미리 체크 → 인쇄하면 그 컬러 '발행중' 자동 기록.
- **B2. 성적서 저장 (PDF 자동 읽기)** — KOTITI 성적서 PDF를 올리면 결과 표 자동 채움(pdfjs, 올릴 때만 불러옴) → 확인 · 저장 → 생산 현황 그 컬러 합격/불합격 자동 기록 · 아이템별 '시험 결과 모아 보기'.
- **B3. FDS 인쇄 (그루빅 DATASHEET)** — 아이템을 고르면 스펙(섬유 혼용률 · 폭 · GSM · g/yd) + 저장된 성적서 결과 → 인쇄 전 고칠 수 있음 → 인쇄 · PDF.

## 3. 여쭤볼 것 (답 받으면 이 절을 '정한 것'으로)

1. 의뢰서 인쇄 방식 — 앱이 KOTITI 양식 모양 그대로 1장 **바로 인쇄**(추천) / 워드 원본에 채워 내려받기
2. 시료명 — 오더 번호(F-26S019-1, 예전 의뢰서) / Article(PW1001A, KOTITI 성적서에 찍힌 것)
3. 성적서 PDF — 구글 드라이브에 두고 앱엔 결과 · 성적서 번호만(추천 — 설정 · 비용 없음) / 앱에도 파일 보관(Firebase Storage를 켜야 함)
4. FDS 결과값 — 성적서가 여러 장이면 가장 낮은 등급(추천, 인쇄 전 고칠 수 있음) · 컬러 그룹(MEDIUM COLORS 등)은 고르게
