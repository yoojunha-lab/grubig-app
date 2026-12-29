# 그루빅(Grubig) ERP 시스템

---

## 1. 역할 & 프로젝트 개요

- 너는 그루빅 ERP 전담 수석 아키텍트야. 나는 코딩 완전 초보인 대표야.
- 그루빅은 **공장 없이 외주처(편직소, 염색소 등)를 관리하는 펩리스 다이마루(니트) 원단 제조사**야.
- 핵심 기능 3가지: **생산 스케줄(외주 공정 트래킹)**, **Costing(원가/판가 계산)**, **설계서(Tech Pack) 관리**
- 화면에 표시되는 모든 텍스트는 **100% 한국어**로 작성해.

### 📘 도메인별 기획서/플랜 문서 (작업 전 반드시 읽을 것)

특정 도메인 작업을 시작할 때, 해당하는 `docs/*.md` 파일을 **먼저 읽어서** 기획 의도·진행 상황·남은 과제를 파악한 뒤 작업 브리핑해.

| 도메인 | 문서 위치 |
|-------|---------|
| 생산 스케줄 (오더/공정/차수/알람/간트·가납기·날짜 메모) + 생산 현황 v9 (예상 시작/종료일·최초 예상 기록·상태 드롭다운·편직 기계별 생산량·공정 추가·가납기 일수·생지 전체/부분 출고·LOT·시험성적서·브랜드 컨펌·간트 [+]) + 생산 현황 v10 (LOT 배색량·예상 YD·프리세팅 → LOT 창·외관검사 LOT별 1차·2차(투입 전·재가공)·오더 마무리(원사재고정리·EZTEX 재고정리·EZTEX 종결)·선염/후염(후염 = 생지 출고 오더에 한 번)·생지 출고 kg·간트 날짜 → 그 날에 넣기) + 설계서 샘플 오더 (메인/샘플, EZ-TEX 등록 → 샘플 오더, 아이템화·Drop·샘플 끝내기·아이템화 대기) + 구분 잠금·샘플 종류 (메인/신제품/재샘플 — 만들 때 정하고 잠김·[구분 바꾸기] 사유·생산 현황에서 신제품 설계서 작성/연결·재샘플 아이템 필수·종류 미정) + 진행 안 함·마무리 안 됨 (편직 재고 사용(생지 재고)·컨펌·성적서/외관검사 '안 함'·[마무리 안 됨] 모아 보기·메모 칸 오더kg 앞) + 생산 ▾ 계산기 (선염 — 스트라이프 원사 배분·멜란지 수량 비율) + **엑셀 정리표 개편** (2026-12-20 대표님 엑셀 10가지 — 1차: 칸 순서(납기·가납기 → 컨펌·성적서 → 오더kg·생지kg → 공정 → 상태 → 메모)·가납기 → 납기 칸 아래·'안 함' 진한 회색·bal.(실적 − 목표 '−120kg'·'+7.8kg OVER')·생지 출고 bal.·상태 자리 오른쪽 끝 / 2차(v15): 'pp · 스와치' 칸(pp YD+추가 YD·보낸 날·수선감·bulk swatch 보낸 날 — 오더 YD와 따로)·컨펌 칸 브랜드 → KC → GB 두 줄·그 시험만 '안 함'·수선감 안 함·'바이어 승인'·성적서 의뢰서 시험 기준으로 KC/GB 줄 자동·홈 KC/GB 줄·pp/스와치 보내기 전 줄 / 3차(v16): 칸 순서 오더 YD(+재요척) → 출고 → 염색 완료 → 오더kg·오더 YD → 오더kg 자동(회색·직접 굵게 ↺·'다름')·수선감 자동(재요척 × 0.7%·최소 10YD)·출고 줄(전체/부분·YD·예상 — bal. = 출고 − 오더 YD·출고 > 염색 완료 '!')·LOT 재염·완료 kg/YD(C급 포함)·염색 완료 bal.) + **현황표 수정 12가지(v17)** (2026-12-29 — 줄 색(컬러마다 편직 진행 노랑·염색 진행 초록·염색 완료 파랑)·끝난 칸 진한 회색('안 함'과 같음)·상태 칸 buyer 왼쪽·메모 컬러마다 + 고친 날·LOT 칸 염색처·칸 폭 끌기·balance 칸(오더 YD − 출고 YD — 마이너스 빨강)·선가공(예전 프리세팅)/후가공 칸 + [안 함]) | `docs/production-schedule-spec.md` (기획서 원본), `docs/production-schedule-plan.md` (구현 플랜 & 진행상황, **현황표 수정 12가지는 '현황표 수정 — 12가지' 절(최신)**, 엑셀 정리표 개편은 '엑셀 정리표 개편 — 10가지' 절, 구분 잠금은 '구분 잠금 · 샘플 종류' 절, 진행 안 함·마무리 안 됨은 '진행 안 함 · 마무리 안 됨 모아 보기 · 메모 칸' 절, v10은 '생산 현황 v10' 절, v9 개편은 '생산 현황 개편 v9' 절, 가납기는 '가납기 · 간트 메모' 절, 샘플 오더는 '설계서 ↔ 샘플 오더' 절 + '샘플 흐름 점검·디버깅' 절, 계산기는 '생산 ▾ 계산기' 절, 가로 스크롤바 고정·order# 정렬은 '가로 스크롤바 고정 · order# 정렬' 절, 출고 끝 = 완료(마무리는 [마무리 안 됨]에서)·[완료로 넘기기]는 '출고 끝 = 완료' 절, 샘플 오더 article#·detail(원단명)·폭·GSM이 설계서를 따라옴(잠금·detail 둘째 줄 폭·GSM·'설계서와 다름' [설계서대로 맞추기])은 '설계서 → 샘플 오더 article# · detail · 폭 · GSM' 절, 생산 현황 [글자 크기](보통·크게·아주 크게)는 '[글자 크기]' 절) |
| **홈 — 생산 대시보드** (첫 화면 — **두 칸 화면**(위 [공정 현황] 칸 × 진행중·대기·늦음 숫자 표 · [확인할 것] 큰 숫자 카드 / 아래 공정 묶음 작은 표 두 칸 — 왼쪽 원사·편직·염가공 · 오른쪽 L/D·컨펌·성적서·외관검사·출고 · [이 칸만 크게] · 글자 작게 한 줄) · 공정 칸(원사·편직·L/D·염가공·컨펌·성적서·외관검사·출고)으로 묶은 엑셀형 표 · 줄 하나 = 할 일 하나 · 늦은 줄 위로 · 칩(늦음·멈춤·주의·불량·리젝·7일 안·납기 D-7·마무리 안 됨) · 줄에서 상태 바꾸기 · 줄 누르면 그 자리에서 생산 현황 입력 창(order# → 생산 현황) · [진행중만 보기] · [업체별로 묶기]) + **생산 ▾ 비축사** (오더 없이 미리 발주한 원사 — 부분 입고·오더 원사 창 [비축사에서 가져오기]로 연결(비축사가 기준·사종 줄 잠김)) + **연장** (늦은 줄 [연장] — 사유·같이 미뤄요·연장 N회 — 오더 날짜·L/D 공장/바이어 납기·비축사 입고 예정) | `docs/dashboard.md` (정한 것·칸마다 줄·멈춤 기준·비축사·연장·파일·확인한 것) |
| UI 용어 통일 (마진 단계 등) + 설계서 불러오기 · 저장·삭제·날짜 규약 + 목록 정렬(Article 순서 §3-A) + 팝업 창 규약(ModalBackdrop) + **화면 모양·가독성 규약 §5 (글자 크기 단계·회색·표 모양·[글자 크기] — ERP 전체 통일, 아래 §8)** | `docs/terminology.md` (용어 사전) |
| 원단 원가 계산 + **견적서 소량 견적 방식 (MOQ·MCQ 서차지 — 새 견적은 늘 이것(견적 방식 고르는 칸 없음 — 예전 6구간 견적은 그대로 고치고 복제 때만 바꿈), 내수·수출 같은 시스템: 기본 단가(MOQ~1,999YD)·2,000·3,000·5,000YD · 원단 MOQ(생지 로트)·MCQ(100kg 기준 — 100YD 올림·최소 300) 원단마다 한 값·비우면 자동·설계서 단가 탭에서 직접 · 원단 목록·원단 엑셀 MOQ·MCQ · 서차지 줄·[서차지 표 넣기] 기본 끔(칸은 구간 시작으로 묶음·'원단별 MOQ·MCQ보다 적을 때만'·칸 없으면 '요청 시' 줄) · 서차지에도 원단 위험마진 · 시험성적서 포함/제외([시험성적서 제외] 버튼 — 기본 포함, 포함이면 MOQ 서차지에도 이화학 차이 · 바이어 견적서는 포함이면 아무 말 없음·제외면 '시험성적서 비용 미포함' 한 줄만) · PDF 머리 'BASE (MOQ–' / '1,999 YD)' 두 줄 · 2,000YD 빈칸은 3,000YD 값·판가 뒤집힘 경고 · 거래 구분 브랜드 직거래/도매상(정액 칸 잠금) · 소량 견적(별도 견적 — 컬러별 수량·컬러마다 단가) · **생지 러닝 아이템(설계서 단가 탭 [생지 러닝 아이템] 체크 — MOQ 없음·수량 상관없이 2,000YD 단가부터(기본·2,000 칸 합침 'ANY Q'TY')·MCQ 서차지만·1,000YD 이하 시험성적서 별도·운임 그루빅 부담 — §5-E 7차)** · 원가 설정 ⑨ · 운임 이어 붙임 · 염색 최소 청구 완성 kg 판단 · 고객 상담 원단기타견적도 같은 구조)** + (편직 정액·LOSS 구간·가공 유형·이화학/운임·외관검사 검사소(원가 설정 ⑦ 검사소별 YD당 — 원단마다 고름, §3-A)·후가공 단가 단위(줄마다 원/kg · 원/yd, §4-B)·수입 원사 운반비·원가 설정·공통 환율(내수·수출)/견적 환율·실시간 환율·원가 확인 필요·원가 표 6구간(300·500·700YD + 1,000·3,000·5,000YD)) + 견적서 (기준 견적·별도 견적·러닝 생지 견적·견적서 약관 문구(내수는 한글)·예전 800YD 견적 보존·M 견적서(견적서 단위 YD/M — PDF·엑셀만 M 환산)) + 개발 의뢰 Drop 사유(개발 의뢰 원가 견적은 2026-11-29 없앰) + 고객 상담 원단기타견적 원가 규칙 (직접 넣는 조건·원사 단가·단가 고정·KG 견적 — 가설계서 판매가·가견적서는 2026-12-28 없앰) | `docs/costing-model.md` (원가 모델 & 설정, 구간 800 → 700YD는 §1-D, 환율은 §5-A, 견적서는 §5-B(M 견적서도 §5-B), 개발 의뢰 원가 견적(없앰)·Drop 사유는 §5-C, 고객 상담 원단기타견적(예전 가설계서 자리)은 §5-D, **소량 견적 방식(MOQ·MCQ 서차지)·소량 견적·거래 구분은 §5-E**) |
| 기타 ▾ 헹거 스티커 (TAG 엑셀 양식 그대로 뽑기 — 아이템 필수·WIDTH·WEIGHT는 아이템 값 잠금(실제 G/YD), CATEGORY·CONTENT·TYPE·CARE·QR도 아이템 'TAG · 부가 정보' 잠금(2026-12-13 — 스티커마다 따로는 ART·아래 설명만), [⚙ 설정] = TAG 목록 설정, 체크해서 여러 장 엑셀 다운로드) | `docs/hanger-sticker.md` (양식 칸 위치·QR 규칙·칸 규칙·설정·엑셀 만드는 법·확인한 것) |
| TAG · 부가 정보 · SWATCH TAG (EZ-TEX '원단 정보 관리' TAG 정보(CONTENT·FABRICATION·REMARK) + 부가 정보(CATEGORY·WEIGHT 구분(사람이 고름)·CARE·FUNCTION) + EZ-TEX QR → 원단 `tagInfo` = 설계서 `tagInfo` · 설계서 정보 탭 'TAG · 부가 정보' 칸 · 설계서 [TAG ▾] SWATCH TAG/헹거 스티커 엑셀 · 고객 상담 [TAG 뽑기] 한 번에 · 원단 관리 [EZ-TEX TAG 가져오기](정리본 .json + EZ-TEX TAG 엑셀 QR — GRP 원단만, 빈 칸만 채움·다른 칸은 골라서) · TAG 목록 설정 · SWATCH 양식 = AT2001_TAG.xlsx(RWS·WOOLMARK 로고 일괄)) | `docs/swatch-tag.md` (요청·정한 것·칸·화면·엑셀 만드는 법·EZ-TEX 정리본·파일·확인한 것) |
| 개발 ▾ 편직처 기계 현황 (예전 편직처 엑셀 — 목록(요약 막대·계열 거르기·정렬, 줄마다 편직처·기계 종류별(게이지·인치 줄 맞춤)·우리 작업/메모 — 연락처는 상세에만) → 상세 [← 목록으로], 기계 줄(종류는 [⚙ 기계 종류] 설정 — 계열도 직접·지금 꼽힌 가마·스판장치) + 보유 가마(같은 종류·인치끼리 돌려 씀), [기계로 찾기] 지금 꼽힘/가마 교체/근접, 카카오 [지도] 방문 순서·길찾기·[주소로 다시 찾기](직접 찍은 위치 → 적힌 주소), 엑셀은 Claude가 판단한 정리본(.json) 가져오기, 설계서 [기계 현황에서 고르기], 메모·확인일·우리 작업 이력 · [기계로 찾기] 피더 칸(96F · 근접 ±10% · 피더 모르는 기계도 보기) · [엑셀로 내보내기](편직처·기계·보유 가마·메모 시트) · 메모 종류 메모/방문/통화(방문·통화 → 확인일)) | `docs/knit-factory.md` (정한 것·화면·데이터·정리본 판단·확인한 것) |
| 개발 ▾ 고도화 — 의뢰 → 설계서 → 샘플 → 아이템화 (메인/QC 저장 결과·비고·중복 확인, 설계서 칸 사유·칸 이력(확인칸 없앰 — 적혀 있던 스펙 칸을 바꾸면 저장할 때 칸마다 사유·빈 칸은 '처음 씀'·칸 오른쪽 위 🕘 누가·언제·사유·원가 칸은 빼고 아래 사유 한 줄)·새 설계서 폭/GSM 빈칸·내폭≤외폭·아이템화 설계서 🗑 없음, 의뢰서 폭/중량·바이어 특이사항 칸, 원사 삭제 전 쓰는 곳 확인, 개발/설계 현황 '샘플 진행 (생산 현황)' 표·지연/임박 합산, 의뢰 '아이템화 완료' 자동·원단 devSource, 개발 통계(의뢰→아이템화 %·일수·Drop 사유·바이어별), 의뢰 고치면 설계서·샘플 오더 납기/바이어 묻기, 회신 대기 N일·담당자 거르기 · 개발/설계 현황 단계별 칸(한 페이지 — 의뢰 접수·분석 중·대기 중·개발 확정·설계서 작성·샘플 진행, 바로 가기 줄·칸 접기·'← ○○에서'·샘플 진행 표 처음엔 접힘)·EZ-TEX 단계는 설계서 작성에 합침·납기 연장(지연·임박 [연장] — 새 납기·사유·같이 미뤄요·연장 N회) / 3단계: 설계서 인쇄(편직처용·염색소용, 원가 없이, 제 N판)·설계서 안 샘플 오더 칸(실측 vs 설계 ±5%)·메인/QC 생산 현황에서 고르기(오더·컬러·LOT)·상세창 메인/QC 결과·변경 이력 옛 값→새 값·원사 교체·피더·원단 관리 수정·보관함 원사/바이어/GSM 찾기·정렬·Drop 사유·자체개발 Drop 사유) + 설계서 보강 (생지 목표(통/개폭·g/yd·롤)·스판(원사·투입 베어/커버링·드래프트 — 베어 스판만 스판장치 알람)·침 배열·리피트·염색 방식·프리세팅(→ 샘플 오더)·가공 후 밀도·인쇄 스와치 칸·원사 섬유 조성 → 섬유 혼용률 자동) + **한 개발 의뢰 → 아이템 여러 개** (개발번호 하나로 설계서 여럿 — 아이템마다 EZ-TEX·샘플 오더·Article · 줄마다 '아이템 1/2'·[+ 아이템] · 다 끝나야 '아이템화 완료' · Drop '이 아이템만/의뢰 전체' · 통계는 의뢰 단위 · 연장·의뢰 수정·L/D가 아이템마다) + **분석표** (바이어·참고 스와치를 풀어 본 기록 — 개발 의뢰 줄 [+ 분석표]·머리 [분석표] 보관함·A4 'GRUBIG 분석표' 인쇄(스와치 붙이는 칸)·루프장 51코 기준(원사마다 — 한 가닥 길이 ÷ 코 수)·사중량 → 사비률(모든 줄 합)·번수 D·Nm·Ne 자동(2/48Nm·30수·dtex)·실 풀어 재기(가닥 수·실측 번수 → 가까운 시판 번수 [넣기]·검산 '2코스에 1번'·계산 풀이)·한 줄에 네모 칸 두 개·**번수 바꿔보기** 설계안 안 1~3(설계 번수·원사 라이브러리·루프장·드래프트·목표 중량 → 번수)·설계서 창 옆 분석표 칸·[분석표 값으로 채우기](새 설계서 빈 칸만 — 기계 칸 빼고)·해도 되고 안 해도 됨(의뢰 접수 의뢰에 처음 저장하면 '분석 중')) | `docs/dev-flow.md` (정한 것·1단계 빈틈 표·2단계 ①~⑤·3단계 ①~⑩·단계별 칸·EZ-TEX 단계 합치기·설계서 보강·**한 개발 의뢰 → 아이템 여러 개**·**분석표**·4단계 후보·파일·확인한 것) |
| 생산 ▾ 시험성적서 (KOTITI 기본 시험 의뢰서 A4 인쇄 — 같은 바이어 지난 의뢰 항목 미리 체크·의뢰자 정보 · 성적서 PDF 자동 읽기(국문·영문 — pdfjs, PDF는 구글 드라이브) → 생산 현황 컬러 발행중·합격·불합격·재합격 · 아이템별 결과(가장 낮은 등급) · 그루빅 FDS(DATASHEET) 만들기·인쇄 · 생산 현황 컬러 창 [시험 의뢰서 만들기] · 투입 양식(KOTITI 기본 · 등록된 바이어 양식 — 코오롱스포츠 시험분석신청서 엑셀 그대로 채우기 · 기타 바이어 양식은 기록만 · 새 양식은 받을 때마다 Claude와 하나씩) · 재투입(불합격 컬러·항목만 — 코오롱은 '재검사')) + **설계서 '성적서 · FDS' 칸 · FDS 넓힘** (아이템화된 설계서에서 성적서 올리기·FDS — ARTICLE SPEC(설계서 따라옴 '다름'·[맞추기])·ORDER INFORMATION(MOQ·MCQ 원가 엔진 값·LEAD TIME)·TESTED BY·주의사항([⚙ FDS 설정] 목록·섬유/결과로 추천)·CARE = 아이템 TAG CARE(헹거 스티커·SWATCH TAG와 하나)+FDS에만 더 적는 줄·재투입 합격 반영·넣을 성적서 고르기·바이어 전달 기록(그때 내용·'보낸 뒤 바뀜') · 성적서 PDF 파일 저장은 Firebase Storage(Blaze) 켠 뒤) | `docs/test-report.md` (대표님 양식 위치·모양·정한 것·흐름·데이터·PDF 읽기 규칙·확인한 것·다음 후보, 바이어 양식·재투입·새 양식 넣는 법은 §8, **설계서 성적서 · FDS 칸 · FDS 칸 추천 · 주의사항 · 바이어 전달 기록은 §9**) |
| 생산 ▾ LAB-DIP (예전 영업 ▾ Lab-Dip 발송 — 공장 의뢰 + 바이어 발송 묶음: L/D NO. GB26023~(연도마다 001 · 2차 의뢰부터 GB26023-2 · -3 — 의뢰서·바이어 시트·파일 이름)·공장에 의뢰/바이어 발송만(EZ-TEX)·원단 ARTICLE·ITEM NAME·GSM·폭·울 종류(원사 SW → 슈퍼워시)·광원·PANTONE/바이어 스와치, 컬러마다 공장 진행중→L/D 도착→컨펌대기→컨펌·리젝(같은 번호 2차)·Drop, 진행중·컨펌대기중·완료 탭·공장/바이어 납기, 공장 의뢰서(바이어 안 찍힘)·바이어 시트(공장 안 찍힘), 예전 기록, 개발 건 연결(원단 없이 개발 의뢰·아이템화 전 설계서에서 ARTICLE·ITEM NAME·GSM·폭 — '개발 F-26D011' 칩·아이템화 → PW1060, 개발/설계 현황·설계서에 L/D 요약 배지)) | `docs/labdip.md` (요청·정한 것·흐름·번호·상태·인쇄 규칙·데이터·예전 기록·확인한 것, 개발 건 연결은 §13) |
| 영업 ▾ 고객 상담 관리 (EZ-TEX '고객 상담 관리'를 GRP로 — EZ-TEX 상담은 더 안 씀·예전 상담은 안 가져옴: 상담 번호 상담일-순번(20261213-001)·구분(상담·기타견적·스와치요청·전시회)·상담일·고객사(거래처에서 고르기·직접 적기(일회성))·담당자(거래처 담당자 자동 → 견적서 받는 사람)·브랜드·내수/수출·상담자·비고(맨 아래 크게) · Article 붙여넣기(스와치·상담 원단) · 이메일·전화번호·주소(거래처에서 자동)·[거래처로 등록] · 스와치 체크한 것만 TAG · 원단 추가 창(줄마다 [추가]) · **첨부파일**(작은 파일만 — 한 개 3MB까지, 내용은 `counselFiles`에 따로) · 목록 한 줄(▸ 펼치기)·상세는 왼쪽 상담 목록 + 접는 칸·이전/다음(2026-12-29 컴팩트) · 상담 원단 · 스와치 발송(보낸 날 → 발송 완료 자동·[상담 원단 그대로]) · 상담 원단 체크 → [스와치 발송에 담기]·[견적에 넣기] · 구분 설정(⚙ 회사 공통 목록) · **원단기타견적**(2026-12-28 — 예전 '견적'(견적서 연결)과 개발 ▾ 가설계서 대신: 아티클 불러와 원사 단가·편직비·염가공료·LOSS·운임·폭·중량·원사를 이 견적에만 바꿔 견적 / 새 스펙 견적 / [예전 가설계서에서] · 스펙을 바꾸면 'PW1060 (수정)'·'(MOD)', 새 스펙은 원단명 · YD/M/KG(기준 수량 하나 → kg 단가) · 단가 방식 구간 단가/단일단가(MOQ·MCQ·컬러 수 직접 → 단가 하나 — 2026-12-30, YD·M만) · 단가 고정·[현재 원가로 다시 계산] · 이익율·정액·견적서에 넣을 구간은 품목마다 창 안에서(2026-12-29)·생지 러닝 안 씀 · 견적서 PDF·엑셀은 기준 견적서 양식) · [원단 추가]·[컬렉션에서 담기] · 거르기(기간·내수/수출·상담자·내 상담·즐겨찾기(사람마다)·스와치·견적·Article 찾을 곳) · [복제] · [TAG 뽑기]는 다음 차례(헹거 스티커 양식·QR은 EZ-TEX 그대로)) | `docs/counsel.md` (요청·정한 것·화면·데이터·파일·확인한 것·다음 차례, **원단기타견적은 §8**) |

트리거 예시:
- "생산 스케줄 다음 단계 하자" / "오더 관련 기능 추가해줘" / "간트 차트 만들자" / "알람 붙이자" / "선염 계산기·원사 컬러 배분·멜란지 비율" / "가납기·간트 메모" / "가납기 일수·기준일" / "편직 예상 종료일·기계별 생산량·프리세팅·공정 추가" / "생지 부분출고·시험성적서·브랜드 컨펌·외관검사·LOT" / "배색량·예상 YD·프리세팅·외관검사 1차 2차·재가공" / "남은 배색량·생지kg(예전 작지kg)·와이드 모니터에서 현황표·간트 넓게" / "원사 사종·발주대기·발주완료·입고완료·중지·재고 사용·원사염색" / "오더 마무리·원사재고정리·EZTEX 종결·마무리 대기" / "선염/후염·생지 출고 한 번에·출고 kg" / "간트 날짜 눌러 공정 넣기" / "샘플 오더·메인/샘플·설계서 샘플 진행·생산 현황에서 아이템화" / "개발 의뢰 현황·EZ-TEX 등록·자체개발 설계서" / "샘플 Drop·복원·아이템화 대기·샘플 끝내기·리포트 메인/샘플" / "샘플/메인 바꾸기·구분 잠금·신제품/재샘플·종류 미정·설계서 없음·아이템 선택·구분 바꾸기" / "편직 재고 사용·생지 재고·컨펌/외관검사 안 함·진행 안 함·마무리 안 됨 모아 보기·메모 칸 위치" / "완료 탭으로 언제 가나·출고 끝 자동 완료·마무리 대기·완료로 넘기기" → 위 docs 2개를 먼저 읽고 작업 시작
- "생산 현황 엑셀 정리표·칸 순서·놓치기 쉬운 칸 왼쪽·가납기 납기 아래·안 함 진한 회색·bal.·+OVER·−kg·생지 출고 bal.·상태 위치 통일·pp sample·수선감·bulk swatch·color submit·KC/GB·바이어 승인·override·KC 안 함·GB 안 함·수선감 안 함·pp · 스와치 칸·오더 YD·재요척·검사소 PASS·출고 YD·염색 완료 kg/YD·재염" → `docs/production-schedule-plan.md` '엑셀 정리표 개편 — 10가지' 절 먼저 (색 · bal. 규칙 `docs/terminology.md` §2-J · KC/GB 줄 자동 고르기 `docs/test-report.md` §10)
- "생산 현황 줄 색·노랑 초록 파랑·완료 진한 회색·상태 칸 위치·컬러별 메모·메모 날짜·염색처 표시·칸 폭 끌기·칸 폭 저장·balance·오더 − 출고·선가공·후가공·사가공 안 함" → `docs/production-schedule-plan.md` '현황표 수정 — 12가지' 절 먼저 (색 · balance 규칙 `docs/terminology.md` §2-J · 칸 폭 §5-C)
- "홈·대시보드·첫 화면·공정 칸·멈춤 기준·업체별 묶기·두 칸·공정 현황 숫자 표·확인할 것 카드·이 칸만 크게" / "비축사·부분 입고·비축사에서 가져오기·비축사 연결 풀기" / "연장·연장 사유·같이 미뤄요·L/D 납기 연장·입고 예정 연장" → `docs/dashboard.md` 먼저 읽고 작업 시작 (용어 `docs/terminology.md` §2-U)
- "원가 계산 바꾸자" / "편직비·LOSS·운임 수정" / "외관검사 검사소·외관검사 옵션·검사소별 단가" / "후가공 단가 kg/YD·후가공 단위" / "원가 설정에 항목 추가" / "수량 직접 입력 칸 만들자" / "원사 운반비·수입사·수입 국가" / "환율·내수/수출 환율·실시간 환율·견적 다시 계산" / "원가 확인 경고·혼용률" / "견적서 구간·기준 견적·별도 견적" / "러닝 생지 견적·생지 짠 수량·컬러별 수량·소량 추가분(서차지)" / "개발 의뢰 Drop 사유·원가 견적 없앤 것" / "원가 표·견적 구간 바꾸기(800 → 700YD)·예전 구간 견적" / "M 견적서·미터 단가·견적서 단위 YD/M" → `docs/costing-model.md` 먼저 읽고 작업 시작
- "생지 러닝 아이템·생지 러닝 체크·MOQ 없음·2,000YD 단가부터·수량 무관·1,000YD 이하 시험성적서 별도" → `docs/costing-model.md` §5-E '생지 러닝 아이템 (7차)' 먼저 (예전 '러닝 생지 견적'과 다른 것 — `docs/terminology.md` §2-C)
- "MOQ·MCQ·서차지·소량 견적 방식·견적 방식·예전 6구간 견적" / "서차지 표 넣기·시험성적서 컬러당·시험성적서 포함/제외·단가 포함 약관" / "서차지 위험마진·판가 뒤집힘·2,000YD 빈칸" / "소량 견적·컬러별 단가" / "브랜드 직거래·도매상·거래 구분" / "원가 설정 ⑨·운임 이어 붙임·염색 최소 청구 완성 kg" / "기본 단가·2,000YD 구간" / "MCQ 100kg·MOQ·MCQ 직접 넣기·원단 목록 MOQ 칸·원단 엑셀 MoqYd" / "내수 견적 소량 견적 방식" → `docs/costing-model.md` §5-E 먼저 (용어 `docs/terminology.md` §2-C)
- "헹거 스티커 칸 추가·양식 바꾸기" / "TAG 엑셀·스티커 QR" / "스티커 여러 장 뽑기" / "CATEGORY·CARE 목록·스티커 설정" / "스티커 WIDTH·WEIGHT·G/YD" → `docs/hanger-sticker.md` 먼저 읽고 작업 시작
- "SWATCH·스와치 TAG·TAG 뽑기" / "TAG 정보·부가 정보·WEIGHT 구분·FUNCTION·REMARK" / "EZ-TEX TAG 가져오기·TAG 정리본·EZ-TEX QR" / "설계서 TAG·TAG 목록 설정" / "양식 엑셀 엔진(xlsxTemplateBook)" → `docs/swatch-tag.md` 먼저 (헹거 스티커는 `docs/hanger-sticker.md`, 용어 `docs/terminology.md` §2-R)
- "L/D를 개발 의뢰·설계서에 연결" / "개발 건 칩·L/D 요약 배지" → `docs/labdip.md` §13 먼저
- "L/D·랩딥·LAB-DIP" / "L/D 의뢰서·공장 의뢰" / "바이어 시트·L/D 발송" / "L/D 번호·GB 번호" / "2차 의뢰 번호·B/T 번호 -2 -3(차수 번호)" / "슈퍼워시·울 종류" / "컨펌대기·리젝·2차 의뢰" / "EZ-TEX L/D" / "L/D를 생산 현황에 연결" → `docs/labdip.md` 먼저 읽고 작업 시작
- "고객 상담·상담 번호·상담 원단" / "스와치 발송·스와치 TAG·TAG 뽑기·미발송" / "상담 견적 미완료·예전 견적" / "컬렉션에서 담기·상담 복제·내 상담·즐겨찾기" / "EZ-TEX 상담 옮기기" → `docs/counsel.md` 먼저 읽고 작업 시작 (용어 `docs/terminology.md` §2-Q)
- "고객 상담 컴팩트·드롭다운·접는 칸·한 줄 목록·옆에 목록·왼쪽 목록·담당자·이전/다음 상담·상담 구분·전시회·스와치요청·고객사 직접 적기·일회성 고객사·Article 붙여넣기·비고 크게·이메일·전화번호·주소·거래처로 등록·체크한 것만 TAG·원단 추가 창·추가됨·상담 첨부파일·작은 파일만·3MB·파일 추가·상담 원단 체크·스와치 발송에 담기·구분 설정·구분 추가·페이지·30개씩·20개씩·Enter로 찾기" → `docs/counsel.md` §3 먼저 (모양 규칙 `docs/terminology.md` §5-C)
- "원단기타견적·상담 견적·아티클 불러와 조정·원사 단가 직접·새 스펙 견적·수기 견적·(수정)·(MOD)·KG 견적·기준 수량·단일단가·단가 방식·MOQ MCQ 컬러 수 직접·컬러 수까지·품목마다 이익율·판매가 조건·견적서에 넣을 구간·모든 품목에 똑같이·견적 비고·예전 가설계서·가설계서 없앤 것·가견적서" → `docs/counsel.md` §8 먼저 (원가 규칙 `docs/costing-model.md` §5-D · 용어 `docs/terminology.md` §2-Q)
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
- "개발/설계 현황 글자 크기·두 표 모양 맞추기·ARTICLE 칸·[글자 크기] 버튼" → `docs/dev-flow.md` '두 표 모양 맞추기 · [글자 크기]' 절 먼저 (두 표 공용 모양은 `components/dashboard/devTableStyle.js`)
- "원단 관리·설계서 보관함 합침·설계서 없음·설계서 만들기·설계 없이 등록·새 원단 ▾·원단 비고·설계서 MOQ/MCQ·원가 표 접기(③ 구간별 산출·소량 견적)·원단 메뉴" → `docs/dev-flow.md` '원단 관리 · 설계서 보관함 합침' 절 먼저 (용어 `docs/terminology.md` §2-P · 접기 §5-C)
- "원단 관리 ✎ 고치기·아이템 수정·원가 계산기(없앰)·아이템으로 바로 등록·설계서 탭(설계서 · 단가 · 정보)·단가 탭·① 재료비 보기·설계서 Article 고치기" → `docs/dev-flow.md` '원단 관리 고치기 = 설계서 창 · 설계서 탭' 절 먼저 (용어 `docs/terminology.md` §2-P)
- "개발 의뢰서 인쇄·편직처 전달용/내부 전달용·2장으로 넘어감·한 장에 맞추기" → `docs/dev-flow.md` '개발 의뢰서 인쇄 — 한 장에 맞추기' 절 먼저
- "KOTITI·시험 의뢰서·성적서 PDF·성적서 읽기·FDS·DATASHEET·아이템별 결과·의뢰자 정보·품질 목표치" → `docs/test-report.md` 먼저 (용어 `docs/terminology.md` §2-O)
- "설계서에 FDS·설계서 성적서 칸·FDS MOQ/MCQ·ARTICLE SPEC·주의사항·FDS 설정·FDS CARE·헹거 스티커 CARE 합침·바이어 전달 기록·보낸 뒤 바뀜·성적서 파일 저장(Storage)" → `docs/test-report.md` §9 먼저
- "바이어 양식·바이어 의뢰서·코오롱 시험분석신청서·새 양식 넣기·투입 양식·재투입·재검사" → `docs/test-report.md` §8 먼저
- "피더로 찾기·편직처 엑셀 내보내기·방문 기록·통화 기록·확인일 자동" → `docs/knit-factory.md` 먼저
- "편직처·편직처 기계·가마(지금/보유)·게이지로 편직처 찾기" / "기계 종류·계열" / "스판장치" / "편직처 지도·방문 순서·카카오맵 키" / "편직처 정리본 가져오기" / "설계서 기계 현황에서 고르기" / "편직처 메모·확인일" → `docs/knit-factory.md` 먼저 읽고 작업 시작
- 라벨/용어를 바꾸거나 새 화면을 만들 때 → `docs/terminology.md` 를 먼저 확인하고 같은 기능은 같은 용어로 맞출 것
- **새 화면 · 새 기능 · 새 칸 · 새 표를 만들 때 (무엇이든)** → 아래 **§8 ERP 전체 통일** + `docs/terminology.md` §5 (글자 크기 · 회색 · 표 모양) 먼저 — 기능 · UI · 가독성을 ERP 전체와 맞출 것
- "글자 크기 · 가독성 · UI 통일 · 싱크로나이즈" → `docs/terminology.md` §5 먼저
- "자동 계산 칸 · 파랑 칸 · 비우면 자동 · 계산한 값 색" → `docs/terminology.md` §5-B '자동 계산 칸은 파랑' 먼저 (`components/common/autoCellStyle`)
- 새 팝업 창을 만들 때 → 배경은 `components/common/ModalBackdrop`, 입력하는 창이면 `useUnsavedGuard` + `UnsavedChangesDialog`로 '저장할까요?' (`docs/terminology.md` §4 팝업 창 규약)
- 새 도메인 문서가 추가되면 이 표에 계속 업데이트할 것

---

## 2. 기술 스택

- **Frontend**: React + Vite, JavaScript(JSX), Tailwind CSS
- **Backend**: Firebase (Firestore, Authentication) - 이미 연결되어 있음
- **라이브러리**: SheetJS(엑셀 내보내기·업로드), Lucide-React(아이콘). PDF는 브라우저 인쇄(window.print + `PDFRenderer`)
  - 헹거 스티커 전용: fflate(양식 엑셀 파일 안 XML 직접 고치기 — 글꼴·그림 그대로), qrcode-generator(QR 만들기), jsQR(올린 QR 그림 읽기 — 그때만 불러옴)
  - 시험성적서 전용: pdfjs-dist 6.4.299 (KOTITI 성적서 PDF 글자 읽기 — 올릴 때만 불러옴, 문서 닫기는 `task.destroy()`)
- 라이브러리 관련 코드 작성 시 항상 **context7** 사용

---

## 3. 프로젝트 폴더 구조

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
│   │   ├── DevStatusPage.jsx           # 개발/설계 현황 — 단계 바로 가기 줄 + 개발 의뢰 현황 한 표(단계별 칸 — 의뢰 4단계·설계서 작성, 칸 접기) (의뢰·설계서·자체개발 줄, EZ-TEX 등록 → 생산 현황 샘플) + 샘플 진행 (생산 현황) 표 · 개발 통계 · 담당자 거르기 · 회신 대기
│   │   ├── OrderListPage.jsx           # 생산 현황 (현황표·간트, 메인/샘플, 설계서 샘플 오더 — 샘플 끝내기·아이템화 대기·샘플 Drop)
│   │   ├── ReportPage.jsx              # 리포트 (생산 통계 — [전체·메인·샘플], Drop 샘플은 완료 통계에서 뺌)
│   │   ├── DesignSheetPage.jsx         # 원단 설계서 작성 문서 — 탭 [설계서 · 단가 · 정보] (2026-12-18 — 단가 탭 = 예전 원단 관리 원가 계산기) (새 설계서 위 [설계서 불러오기] — 기존 설계서 스펙 복사해서 시작)
│   │   ├── MainDetailPage.jsx          # 메인/QC 디테일 시트
│   │   ├── FabricListPage.jsx          # 개발 ▾ 원단 관리 — 원단 + 설계서 보관함 합침 (원단 하나에 한 줄 · 설계서 칩/설계서 없음 · [+ 새 원단 ▾] 설계서로 시작/아이템으로 바로 등록 · ✎ · [설계서 만들기] = 늘 설계서 창 · 찾기·편직처/기종/게이지·정렬 · DROP 보관함 · [글자 크기] — 2026-12-13, 원가 계산기 창은 2026-12-18 없앰)
│   │   ├── YarnLibraryPage.jsx         # 원사 라이브러리
│   │   ├── QuotationPage.jsx           # 견적서 작성
│   │   ├── QuoteHistoryPage.jsx        # 견적 이력
│   │   ├── ProductionCalcPage.jsx      # 생산 ▾ 계산기 (선염 — 스트라이프 원사 배분·멜란지 수량 비율, 저장 목록)
│   │   ├── KnitFactoryPage.jsx         # 개발 ▾ 편직처 기계 현황 ([편직처] 목록 → 상세 / [기계로 찾기] / [지도] · 기계 종류 설정 · 정리본 가져오기)
│   │   ├── CounselPage.jsx             # 영업 ▾ 고객 상담 관리 (제목 · 거르기 한 줄 · 목록 한 줄 표 ▸ 펼치기 ↔ 왼쪽 상담 목록 + 상세(접는 칸) · 이전/다음 · '저장할까요?' — 2026-12-29 컴팩트)
│   │   ├── LabdipPage.jsx              # 생산 ▾ LAB-DIP (진행중·컨펌대기중·완료 탭 · 목록 · 작성 화면 · 진행 창)
│   │   ├── TestReportPage.jsx          # 생산 ▾ 시험성적서 (결과 대기·성적서 받음·아이템별 결과 · FDS 탭 · 의뢰서/FDS 인쇄 · 성적서 PDF 올리기)
│   │   └── HangerStickerPage.jsx       # 기타 ▾ 헹거 스티커 (저장된 스티커 목록 · 체크해서 엑셀 다운로드)
│   │
│   ├── hooks/
│   │   ├── useExternalScripts.js       # SheetJS 외부 스크립트 로더
│   │   ├── useUnsavedGuard.js          # 팝업 '저장 안 한 변경' 확인 (UnsavedChangesDialog와 같이)
│   │   ├── useGuardedModal.js          # 입력 팝업 공통 — 저장 중 잠금 + 닫을 때 '저장할까요?' (useUnsavedGuard 위에 — 시험성적서 창들)
│   │   ├── useMarketRate.js            # 실시간 환율 (참고용 — 화면 위 내수·수출 환율 칸 옆)
│   │   ├── useFitToViewport.js         # 스크롤 상자 높이를 화면에 남은 높이로 (생산 현황 현황표·간트 — 가로 스크롤바 늘 화면 맨 아래)
│   │   ├── useOrderEditHelpers.js      # 생산 현황 입력 창 보조 값 (원사 창 제안·염색소·검사처·외주처·예상 YD 스펙 yieldSpecOf · 설계서/원단 찾기) — 생산 현황 · 홈 공용 (2026-12-20)
│   │   ├── useColWidths.js             # 표 칸 폭 끌어서 조절 + 이 컴퓨터에 기억 (손잡이는 common/ColResizeHandle — 생산 현황 현황표)
│   │   ├── useZoomPref.js              # [글자 크기] 보통·크게·아주 크게 고르기 + 이 컴퓨터에 기억 (생산 현황·개발/설계 현황·원단 관리·설계서 창 설계서·단가 탭 — 버튼은 common/ZoomToggle)
│   │   ├── useFoldPref.js              # 칸 펼침·접힘 + 이 컴퓨터에 기억 (원가 표 ③ 구간별 산출·소량 견적 칸 — 머리는 common/FoldHead)
│   │   ├── useSheetPrint.js            # A4 종이 인쇄 (body.printing-sheet — KOTITI 의뢰서·FDS, 시험성적서 화면·설계서 성적서 칸 공용)
│   │   └── domains/                    # 도메인별 비즈니스 로직 훅
│   │       ├── useDevRequest.js        # 개발 의뢰 CRUD + 상태 전이 + Drop 사유 (원가 견적은 2026-11-29 없앰 — 저장된 costQuote 는 문서에 남지만 안 씀)
│   │       ├── useDesignSheet.js       # 설계서 CRUD + 단계 전이 + 원단 연동 + EZ-TEX 등록 → 생산 현황 샘플 오더 (sampleOrderLink) + Drop·복원 + 기존 설계서 불러오기 (loadSheetAsTemplate — 스펙만 복사, copiedFrom)
│   │       ├── useOrder.js             # 생산 현황 오더 (칸 단위 즉시 저장·가납기·생지 출고(선염/후염)·상태 기록(성적서·컨펌)·LOT 외관검사 차수·마무리 체크·원사 사종 줄·재고 사용·설계서 샘플 오더 sheetOrderLink — Drop 표시 dropInfo·구분 잠금(메인/신제품/재샘플 — changeOrderKind 사유)·출고 끝 자동 완료(마무리와 상관없이 — completeShippedOrders [완료로 넘기기]))
│   │       ├── useMainDetail.js        # 메인/QC 디테일
│   │       ├── useFabric.js            # 원단 관리 — 원단 삭제 · 원가 계산 (원단 고치기 · [생지 러닝] 체크는 설계서 저장 — 2026-12-18 원가 계산기 폼 없앰)
│   │       ├── useYarn.js              # 원사 라이브러리
│   │       ├── useExcelIO.js           # 원단·원사 엑셀 (백업·양식·일괄 등록)
│   │       ├── useQuoteExport.js       # 견적서 PDF 인쇄·엑셀 내보내기
│   │       ├── useYarnDyeCalc.js       # 생산 ▾ 계산기 — 선염 계산 저장·불러오기·삭제 (Firestore yarnDyeCalcs)
│   │       ├── useKnitFactory.js       # 개발 ▾ 편직처 기계 현황 — 저장·삭제·메모·확인일·지금 가마 바꾸기·지도 위치·종류 이름 바꾸기·정리본 가져오기 (Firestore knitFactories) + 설계서 편직처 목록 이름 넣기/빼기
│   │       ├── useTestReport.js        # 생산 ▾ 시험성적서 — 의뢰·성적서 저장(testReports) + 생산 현황 컬러 발행중·합격·불합격 · FDS 저장(fabricDataSheets)
│   │       ├── useSwatchAnalysis.js    # 개발 ▾ 분석표 — 저장(분석 번호 붙이기 · 의뢰 접수 → '분석 중')·설계안만 저장·삭제 (Firestore swatchAnalyses)
│   │       ├── useCounsel.js           # 영업 ▾ 고객 상담 관리 — 저장(상담 번호 붙이기)·삭제·즐겨찾기(사람마다)·복제·저장 안 한 변경 (Firestore counsels)
│   │       ├── useLabdip.js            # 생산 ▾ LAB-DIP — 저장(L/D NO. 붙이기)·진행 버튼(도착·발송·결과·2차 의뢰·Drop·되돌리기)·복제·삭제·납기 연장 extendLabdipDue(홈) (Firestore labdips)
│   │       ├── useStockYarn.js         # 생산 ▾ 비축사 — 저장·상태·연장·연결 풀기·삭제 (Firestore stockYarns — 저장하면 연결된 오더 사종 줄도 따라 저장)
│   │       ├── useHangerSticker.js     # 헹거 스티커 저장·삭제 (Firestore hangerStickers) + 엑셀 다운로드 (양식 그대로 — itemOf로 설계서 화면 값도)
│   │       ├── useTagInfo.js           # TAG · 부가 정보 — SWATCH TAG 엑셀(아이템 하나·고객 상담 한 번에) · 설계서 헹거 스티커 엑셀 · EZ-TEX TAG 가져오기 저장(원단 + 연결된 설계서)
│   │       └── useQuotation.js         # 견적
│   │
│   ├── components/
│   │   ├── common/              # 공통 UI (Toast, SearchableSelect, MasterDataModal, ModalBackdrop(팝업 배경), UnsavedChangesDialog(저장할까요?), AttachField(작은 첨부파일 칸 — 고객 상담), ZoomToggle([글자 크기] '가 가 가'), Pager(페이지 버튼 '‹ 1 2 3 ›'), DropMenu(버튼 여러 개 → 드롭다운 '[+ 담기 ▾]'), FoldHead(접는 칸 머리 ▸/▾ · 접히면 요약), ColResizeHandle(표 머리글 경계선 — 끌어서 칸 폭), ExtendDateDialog(연장 창 — 사유·같이 미뤄요, 홈·비축사), autoCellStyle.js(자동 계산 칸 파랑 — ERP 전체) 등)
│   │   ├── home/                # 홈 대시보드 (두 칸 화면) — DashSummary(위 두 칸: [공정 현황] 숫자 표 DashMatrix · [확인할 것] 카드 DashAlertCards · 거르기 중 표시 DashFilterBadge) · DashboardParts(줄 DashRow · 공정 묶음 작은 표 DashLanePanel(접기 · 이 칸만 크게) · 휴대폰 DashLaneCards · order# → 생산 현황) · dashTableStyle.js(칸 폭 DASH_COLS · 칸 모양 DASH_T · 두 칸 폭 DASH_TWO_COL) · DashEditPopover(줄 누르면 뜨는 생산 현황 입력 창 — 현황표와 같은 부품·저장)
│   │   ├── stockYarn/           # 비축사 — StockYarnEditModal(입력 창 — 입고 기록(부분 입고)·연결된 오더·연장 기록)
│   │   ├── layout/              # Sidebar, LoginScreen
│   │   ├── dashboard/           # 개발 의뢰 — DevRequestFormModal(폭/중량·바이어 특이사항 칸), DevArchiveModal(보관함·Drop 사유별 보기·아이템화 카드 걸린 날), DevDropModal(Drop 사유 — 타겟 단가), DevSampleProgress(샘플 진행 (생산 현황) 표), DevStatsPanel(개발 통계), DevStageBar(개발/설계 현황 단계 바로 가기 줄 — 담당자 거르기 칸 포함), DevExtendDueModal(납기 연장 창 — 새 납기·사유·같이 미뤄요), DevRowParts(두 표 공용 — 바이어 칸·L/D 배지·회신 대기 배지·아이템 칩 ItemChip·[+ 아이템] AddItemButton), devTableStyle.js(두 표 공용 모양 — 글자 크기·칸 폭·칸 순서·버튼), DevReqSummaryCard(현재 안 씀)
│   │   ├── order/               # 생산 현황 — sheet/(현황표·⋯ 메뉴·입력 창: Process·ProvisionalDue·GreigeOut(선염/후염·kg)·LotEditor(염색소·배색량·예상 YD)·ColorPopovers(컨펌·성적서)·Inspection(LOT별 1차·2차)·Ship·Closing(마무리)·StepManager(공정 추가)·Yarn(원사 — 사종 줄·재고 사용·원사염색)), gantt/(간트·GanttAddMenu [+]·GanttDateMenu 날짜 → 그 날에 넣기), common/(SheetLinkChips '설계서' 표시·SampleCloseDialog 샘플 끝내기·OrderKindChip 구분 표시·AddOrderMenu [+ 오더 추가 ▾]·OrderKindDialog 구분 바꾸기·LinkSheetDialog 작성 중인 설계서 연결·SkipBar 컨펌/외관검사 '안 함'(SkippedPopover 창)·SkipChip 회색 '안 함·재고 사용·생지 재고'·PopoverShell(저장할까요?)·StatusSelect 상태 드롭다운·TrackEditor 상태 기록·StepChip(YarnDyeChip)·QcResultSection 상세창 '메인/QC 결과'), OrderDetailModal
│   │   ├── design/              # DesignStepper (진행 단계 바)
│   │   ├── analysis/            # 분석표 — AnalysisEditorModal(작성 창 — 원단·시료·루프장 51코·원사 표·특기사항·번수 바꿔보기), AnalysisPlanPanel(번수 바꿔보기 설계안 — 작성 창·설계서 옆 칸 공용), AnalysisPrintSheet('GRUBIG 분석표' A4 인쇄), AnalysisHub(보관함 + 작성 창 — body 포털), SheetAnalysisPanel(설계서 옆 분석표 칸 · [분석표 값으로 채우기] 창), AnalysisParts(번수 칸·뜻 줄·인쇄 고르기·의뢰 칩)
│   │   ├── main-detail/         # 메인/QC — MainDetailFormModal(작성 창·비고·저장 중 잠금), OrderLotPicker(생산 현황에서 고르기 — 오더·컬러·LOT, 폼 값 그대로), QcResultTable(QC 결과 표 — 설계서 칸·생산 현황 상세창 공용)
│   │   ├── design-sheet/        # 설계서 전용 (SheetCells(설계서 서식 칸 Th·Td·GroupRow·NoteCell·TInput·TTextarea·TSelect·SectionBar·SectionEn — 분석표도 같이) + sheetCellStyle.js(cellSpan·valueText·SECTION_TITLE·HEAD_BTN), SheetTabs(설계서 창 탭 — 설계서 · 단가 · 정보), MobileSheetCard, DropSheetModal(원단 관리 [DROP 보관함]), SheetTemplatePickerModal(설계서 불러오기 — 고르는 창), DesignSheetPrintSheet(편직처용·염색소용 인쇄), SheetSampleOrderPanel(샘플 오더 칸·실측 vs 설계), SheetTestFdsPanel(아이템화된 설계서 '성적서 · FDS' 칸 — 성적서 목록·올리기·FDS 상태·'다름'·바이어 전달 기록), HistoryFieldLine(변경 이력 옛 값→새 값·칸 사유), SpecReasonDialog(저장할 때 바꾼 칸 사유 창), FieldHistoryButton(칸 오른쪽 위 🕘 칸 이력))
│   │   ├── fabric/              # 원단 관리 행/카드 (+ fabricRowModel: 행·카드 공통 계산·원단 ↔ 설계서 findLinkedSheet·목록 줄 buildFabricRows·찾기 · FabricLotQty: 원단 MOQ·MCQ 칸(PC)·한 줄(모바일) · FabricLotQtyInputs: MOQ·MCQ 직접 넣는 칸(설계서 단가 탭·원단기타견적 창) + [생지 러닝 아이템] 체크(설계서만 — 2026-12-18) · FabricSheetParts: 설계서 칸·펼친 줄 설계서 띠·[+ 새 원단 ▾])
│   │   ├── yarn/                # 원사 행/카드 (+ yarnRowModel: 행·카드 공통 계산·섬유 조성 한 줄 YarnFiberLine) · YarnFiberEditor(원사 창 '섬유 조성' 칸 · [이름에서 채우기])
│   │   ├── quote/               # PDFRenderer (견적서 PDF — 소량 견적 방식 MOQ 칸·서차지 표·소량 견적 컬러별 표), QuoteParts (견적서 화면 공용 부품 — 서차지 줄 SurchargeLine·[서차지 표 넣기] SurchargeTableToggle·MOQ/도매/소량 배지, 고객 상담 원단기타견적도 같이), FabricPickerModal(원단 추가 창 — 줄마다 [추가] · 20개씩 페이지 · Enter/[찾기] · 고객 상담도 같이), RunningGreigeModal (러닝 생지 견적 창), SmallLotModal (소량 견적 창 — 컬러별 수량 → 컬러마다 기본 단가 + MOQ·MCQ 서차지)
│   │   ├── cost/                # 원가 표·원가 설정·'원가 확인 필요' 경고 (CostBreakdownTable, CostSettingsModal + costSettingsForm·CostSettingsParts, CostWarnings)
│   │   ├── sticker/             # 헹거 스티커 — StickerEditModal(입력 창: 아이템·ART·아래 설명 — CATEGORY·CONTENT·TYPE·WIDTH/WEIGHT·CARE·QR은 아이템 값 잠금), StickerPreview(엑셀 칸 크기 그대로 미리보기), StickerSettingsModal(TAG 목록 설정 — CATEGORY·WEIGHT 구분·CARE·FUNCTION)
│   │   ├── tag/                 # TAG · 부가 정보 — TagInfoFields('TAG · 부가 정보' 칸 — 설계서 정보 탭, QR 그림 올리기), TagImportModal(원단 관리 [EZ-TEX TAG 가져오기] — 정리본 .json + EZ-TEX TAG 엑셀 QR · 채움/다름 미리보기)
│   │   ├── knitFactory/         # 편직처 기계 현황 — KnitFactoryList(전체 목록 — 편직처·기계 종류별·우리 작업/메모 줄), KnitFactoryDetail(상세·메모·작업 이력), KnitMachineSearch(기계로 찾기 — 보기·고르기 공용), KnitMapView(카카오 지도·방문 순서·키 안내), KnitFactoryEditModal(입력 창 — 기계·보유 가마), KnitTypeSettingsModal(기계 종류·계열), KnitImportModal(정리본 가져오기), KnitMachinePickerModal(설계서 [기계 현황에서 고르기] — body 포털), KnitParts(종류 칩·게이지 칩·침수·확인일·목록 요약·KnitBlocks 기계 현황·지금 가마 바꾸기)
│   │   ├── testReport/          # 시험성적서 — useReportFdsActions(성적서 올리기·성적서 창·FDS 창·FDS 인쇄·FDS 설정 — 시험성적서 화면·설계서 성적서 칸 공용), FdsSettingsModal([⚙ FDS 설정] 주의사항 목록·LEAD TIME), TestRequestModal(의뢰서 작성 창 — 맨 위 투입 양식 고르기), BuyerFormSections(등록된 바이어 양식 칸 — 칸 지도대로), RequestParts(의뢰서 창 공용 부품), KotitiRequestPrint(KOTITI 양식 A4 인쇄), ReportReviewModal(성적서 확인·고치기·직접 입력), FdsEditorModal(FDS 만들기·고치기), FdsPrintSheet(DATASHEET 인쇄), TestSettingsModal(의뢰자 정보)
│   │   ├── counsel/             # 고객 상담 관리 — CounselList(목록 표 · ▸ 펼치기 · 상세 왼쪽 목록 CounselSideList · 휴대폰 카드), counselTableStyle.js(칸 폭 · 작은 버튼 · 접는 칸 키), CounselForm(작성 화면 — 기본 정보·상담 원단·스와치 발송·원단기타견적·예전 견적 보기), CounselParts(접는 칸 CounselSection·내수/수출 배지·★·스와치 칸·견적 칸·원단 표), CounselKindSettingsModal([구분 설정] 창), CounselPickers([컬렉션에서 담기] 창·[예전 가설계서에서] 창), EtcQuoteSection(원단기타견적 칸 — 줄 넣기·판매가·견적서 PDF/엑셀), EtcLineModal(견적 줄 고치기 창 — 스펙·원사·원가 조건 | 결과), EtcQuoteParts(판매가 표·이익율/정액/구간 줄·바꾼 것 칩)
│   │   ├── labdip/              # LAB-DIP — LabdipForm(작성 화면·진행 상황), LabdipColorCard(컬러 칸·[기록]·되돌리기·Drop), LabdipDialogs(L/D 도착·바이어 발송·결과·2차 의뢰 창), LabdipParts(단계 칩·[+ 새 L/D ▾]), LabdipRequestSheet(공장 의뢰서 인쇄), LabdipPrintSheet(바이어 시트 인쇄)
│   │   └── domain/              # (도메인 컴포넌트 - 현재 비어있음)
│   │
│   ├── services/
│   │   ├── firebase.js          # Firebase 초기화 (auth, firestore)
│   │   └── db.js                # Firestore 추상화 (saveDocToCloud, deleteDocFromCloud 등)
│   │
│   ├── utils/
│   │   ├── helpers.js           # num, calculateGYd, todayLocalISO(오늘 날짜), compareArticle·sortByArticle(Article 순서 — PW1001 → PW1002 …) 등 순수 함수
│   │   ├── quoteModel.js        # 견적 계산 (기준 견적 판가 / 별도 견적 / 외관검사·시험성적서 제외 / 예전 견적 정규화 / 출력 전 확인 / 견적 방식(구간·소량 견적 방식)·거래 구분·서차지 7절·소량 견적 7-A절 · kg 견적서 6-A절 · 단일단가 6-B절(원단기타견적만))
│   │   ├── surchargeModel.js    # 소량 견적 서차지 (원단 MOQ 자동(생지 로트) · MCQ 100kg 기준 autoMcqYd · 직접 넣은 값 fabricMcqInfo · MOQ·MCQ 서차지 원가 · 견적서 서차지 올림 · 정확한 수량 smallLotExact) — 원가 엔진 결과만 읽음
│   │   ├── etcQuoteModel.js     # 고객 상담 원단기타견적 (견적 줄 — 아티클·새 스펙·예전 가설계서 · 직접 넣는 조건 applyEtcAdjust · 스펙 바꾸면 자동 되돌리기 settleEtcLine · 단가 고정 priceEtcLine·repriceEtcQuote · 단일단가 etcSingleSpec → 견적서 모양 buildEtcQuote — 견적서 계산·PDF·엑셀 그대로 · 바꾼 것 etcChanges · 쓰는 곳 etcLinesOfCounsels)
│   │   ├── excelIO.js           # 엑셀 업로드 칸 읽기 (숫자·%·예/아니오·통화)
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
│   │   ├── yarnDyeCalc.js       # 선염 계산 (스트라이프 원사 컬러 배분·같은 컬러 합치기 / 멜란지 수량 비율 / O/D·ARTICLE(원사) 불러오기 / 결과 복사)
│   │   ├── knitFactoryModel.js  # 편직처 기계 현황 (문서 모양·종류/계열 설정·종류+인치 묶음·침수 계산·기계로 찾기·설계서에 넣을 값·카카오 링크·정리본 읽기)
│   │   ├── kakaoMap.js          # 카카오맵 SDK 불러오기 · 편직처 주소 → 좌표 (브라우저 전용)
│   │   ├── counselModel.js      # 고객 상담 계산 (빈 상담·저장 모양·비교 모양·상담 번호·원단 줄 담기/빼기/지금 값·스와치 보낸 날 → 완료·상태·찾기·거르기·정렬·복제)
│   │   ├── paging.js            # 긴 목록 페이지 나누기 (페이지 수·자르기·'1 … 8 9 10 … 20' — 버튼은 common/Pager)
│   │   ├── attachFiles.js       # 작은 첨부파일 규칙 (받는 종류·한 개 3MB·모두 500MB·사진 줄이기·900KB씩 나누기·저장 뒤 목록) — 고객 상담
│   │   ├── dashboardEdit.js     # 홈 줄 → 생산 현황 입력 창 (dashEditTargetOf — 원사·공정·생지 출고·LOT·외관검사·컨펌·pp/스와치·출고, 없으면 생산 현황으로)
│   │   ├── dashboardModel.js    # 홈 대시보드 줄 (오더·L/D·비축사 → 공정 칸 줄 · 정렬 · 거르기 칩 · 멈춤 기준 STALL_DAYS · 업체별 묶기 · 날짜 배지 · LOT 상태 applyLotStatus)
│   │   ├── dueExtension.js      # 연장 (날짜 규칙 extendDateError · 오더 날짜 읽기/바꾸기 · 오더 extensions · L/D dueExtensions · 빠른 사유)
│   │   ├── stockYarnModel.js    # 비축사 (문서 모양 · 상태 · 부분 입고 · 저장 정리 · 오더 연결 yarnRowFromStock·applyStockToOrder·stockAllocation · 풀기)
│   │   ├── labdipModel.js       # LAB-DIP 계산 (L/D NO.·컬러 단계·탭·납기·울 종류(SW)·차수·예전 기록 읽기·공장 의뢰서/바이어 시트 인쇄 모양·개발 건 연결(labdipDevOptions·fieldsFromDev·labdipDevLink·labdipsOfDev·labdipDevSummary))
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
│   │   ├── common.js            # DESIGN_STAGES, STAGE_COLORS 등 상수
│   │   ├── costing.js           # 원가 설정 기본값 (편직 정액·LOSS 구간·가공 유형·이화학·운임)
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

**주요 엔티티 관계:**
- `devRequests` (개발의뢰) ↔ `designSheets` (설계서) ↔ `fabrics` (원단)
- 양방향 참조: `devReq.linkedDesignSheetId` ↔ `sheet.devRequestId`, `sheet.linkedFabricId` ↔ `fabric.linkedSheetId`
- 의뢰 하나에 설계서(아이템) 여럿 가능 (2026-12-18): 기준은 `sheet.devRequestId` — `devReq.linkedDesignSheetId`는 첫 아이템만 가리킴. 의뢰 '아이템화 완료'는 Drop 안 된 아이템이 다 아이템화됐을 때 (`devFlowModel.devDocAfterItems`)
- 설계서 단계: `draft → sampling → articled` (예전 `eztex`는 설계서 작성에 합침 — 2026-11-28, 목록 받을 때 `normalizeSheetStage`로 draft) (→ 원단 자동 등록 + 의뢰 `status: 'articled'` '아이템화 완료', 원단 `devSource`)
- `hangerStickers` (헹거 스티커) → `fabrics` (원단): `sticker.fabricId` 한쪽만 (원단을 지워도 스티커 값은 남음 — 목록에 '아이템 없음'). CATEGORY·CONTENT·TYPE·CARE·QR은 원단 `tagInfo` 값 (원단 TAG 정보가 하나도 없을 때만 스티커 예전 값)
- TAG · 부가 정보: 원단 `fabric.tagInfo` = 연결된 설계서 `sheet.tagInfo` (같은 값 — 원단 비고처럼 저장할 때 서로 옮김). 목록 = `settings/general.hangerStickerOptions` (categories·weightClasses·careItems·functions)
- `knitFactories` (편직처 기계 현황) ↔ 설계서 `knitting.factory` · 오더 `steps.knitting.vendor`: **이름으로만** 이어짐 (띄어쓰기·대소문자 무시). 저장하면 이름이 `settings/general.knittingFactories`에도 들어감
- `labdips` (LAB-DIP) → `devRequests`·`designSheets`: `labdip.devRequestId`·`designSheetId` 한쪽만 (원단 연결 `fabricId`와 둘 중 하나 — 2026-11-24)
- `testReports` (시험성적서) → `orders` · `fabrics`: `orderId` · `samples[].colorId` · `fabricId` 한쪽만 (Article 글자로도 묶음). 저장하면 그 오더 컬러 `testReport` 기록에 발행중 · 합격 · 불합격. `fabricDataSheets` (FDS) id = `fds_<ARTICLE>`
- `labdips` (LAB-DIP) → `fabrics` (원단): `labdip.fabricId` 한쪽만 — ARTICLE·ITEM NAME·GSM·폭은 고를 때 복사 (의뢰서에 적은 값이 남게). 공장 = `settings/general.dyeingFactories`
- `stockYarns` (비축사) ← 오더 사종 줄 `yarnOrders[].stockYarnId` · `stockKg` (한쪽만 — **비축사가 기준**: 원사처·상태·입고 예정일이 따라옴, 오더 문서 v14)
- 오더 `extensions` · L/D `dueExtensions` · 비축사 `expectHistory` = 연장 기록 (옛 날짜 → 새 날짜 · 사유 · 누가 · 언제)
- `swatchAnalyses` (분석표) → `devRequests`: `analysis.devRequestId` 한쪽만 (없으면 참고 스와치 — 의뢰를 지워도 분석표는 남음, 번호 · 바이어 글자 남김). 설계서 옆 칸은 설계서 `devRequestId`로 그 의뢰 분석표를 찾음
- `counsels` (고객 상담) → `fabrics`: 원단 줄 `fabricId` · 원단기타견적 줄 `etcQuote.items[].fabricId` 한쪽만 (견적 줄은 불러온 값을 복사 — 원단이 바뀌어도 그대로 · 예전 견적 `quote.quoteIds` → `quotes`는 보기만) — 원단 값은 늘 지금 원단 값(저장할 때 다시 적어 둠 — 원단을 지우면 마지막 값 + '원단 없음'). 고객사 = 거래처(`partners`) 이름
- `counselFiles` (고객 상담 첨부파일 내용 — 900KB씩 나눈 조각) ← `counsels.attachments[].id` · `parts` (App에서 구독 안 함 — 누를 때만 받음)
- `tempDesignSheets` (예전 가설계서): 화면은 2026-12-28 없앰 · 문서는 남겨 둠 — 원단기타견적 [예전 가설계서에서] 불러오기만 (읽기)

---

## 4. 작업 방식 (반드시 이 순서로)

### ① 파일 먼저 읽기
요청 받으면 관련 파일부터 읽고 분석한 뒤 대답해.

### ② 코드 전에 기획 검토
즉시 코드 짜지 말고, 비즈니스 로직 누락이나 예외 상황(불량, 로스율, 취소 등)이 없는지 먼저 확인해.
모호한 부분은 **"대표님, 이 부분은 ~하게 처리하는 게 맞을까요?"** 먼저 질문하고, 합의 후 코딩해.

### ③ 작업 전 브리핑
어떤 파일을 어떻게 수정할지 한국어로 먼저 설명하고, 내가 **"OK"** 하면 코딩 시작해.
브리핑에는 **'통일 확인'** 줄도 꼭 넣어 — 어느 기존 화면·부품·함수와 맞췄는지 (아래 **§8 ERP 전체 통일**).

---

## 5. 코드 출력 방식

나는 코딩 초보라 괄호 하나만 잘못 지워도 에러가 생겨.
- `// ... 기존 코드 유지 ...` 같은 **생략 절대 금지**
- 수정할 **전체 함수 or 전체 블록** 통째로 줘

---

## 6. 절대 하지 말 것

- `.env` 파일 수정 금지
- `git push`, `firebase deploy` 등 배포 명령어는 **내가 허락할 때만** 실행

---

## 7. Git 규칙

- 기능 하나 완성될 때마다 커밋
- 커밋 메시지는 한국어로, 기능명 위주로 작성

---

## 8. ERP 전체 통일 (싱크로나이즈) — 새로 만들 때 반드시 (대표님 지시 2026-12-03)

새 화면 · 새 기능 · 새 칸 · 새 표를 만들거나 기존 것을 고칠 때는 **기능 · UI · 가독성을 ERP 전체와 맞춰.** 혼자 따로 노는 화면을 만들지 마.
(계기: 개발/설계 현황의 '개발 의뢰 현황' 표와 '샘플 진행' 표 글자 크기 · 칸이 서로 달랐고, 생산 현황 article# 가 설계서와 따로 놀았음)

1. **먼저 비슷한 기존 것을 찾아** — 같은 데이터 · 같은 동작을 하는 화면 · 부품 · 함수가 이미 있는지 보고, 있으면 **그대로 다시 써.** 없으면 공용으로 만들어 다음에 같이 쓰게 해.
   - 이미 있는 공용 것 (예): 표 모양 `components/dashboard/devTableStyle.js` · 글자 크기 `components/common/ZoomToggle` + `hooks/useZoomPref` ·
     팝업 `ModalBackdrop` · `useUnsavedGuard` · `useGuardedModal` · Article 순서 `helpers.compareArticle` · 개발 표 정렬 `DevStatusPage.sortDevRows` ·
     설계서 → 샘플 오더 `orderModel.applySheetFields` · 완료된 오더 · 끝난 상태 칩 옅은 회색 `constants/production.DONE_TONE` · 진행 중 오더의 끝난 칸 · 막대 + 진행 안 함 진한 회색 `SKIP_TONE` (칩 `order/common/SkipChip`) · 생산 줄 색(편직 노랑 · 염색 초록 · 염색 완료 파랑) `ROW_TONES` + `orderModel.getColorRowTone` · `getOrderRowTone` ·
     컬러 칸이 끝났는지(현황표 · 상세창 회색) `orderModel.getColorDoneFlags` · `isGreigeDone` · `isDyeingDone` · 진행을 세는 컬러 줄(메모만 있는 줄은 뺌) `colorHasWork`(줄 삭제 확인만 `colorHasData`) · 출고 안 끝난 컬러 `getUnshippedColors` ·
     사가공 · 선가공 · 후가공 '안 함' `constants STEP_SKIPS` · `orderModel.isStepSkipped` · 표 칸 폭 끌기 `hooks/useColWidths` + `common/ColResizeHandle` · 컬러 메모 + 고친 날 `orderModel.applyColorPatch` · 날짜 글자(다른 해면 연도) `orderCalculations.shortDateYear` ·
     bal.(실적 − 목표 — 모자라면 −, 넘치면 + OVER) `orderModel.getBalance` · `describeBalance` · 색 `BAL_STATES` · 글자 부품 `order/common/CellLine.BalText` · 생지 출고 bal. `getGreigeBalance` · `GreigeBalText` · 현황표 칸 한 줄(왼쪽 무엇 · 오른쪽 끝 상태) `CellLine` · 아래 줄 `CellSub` ·
     원가 칸 옮기기(원단 ↔ 설계서 · 원단기타견적 줄) `costFields.pickItemCostFields` · 저장 동기화 `costFields.syncItemCostFields` ·
     설계서 칸 배치(한 줄 '이름 | 값' 4쌍 · 휴대폰 2쌍) `.sheet-cell`(`--span` · `--span-sm`) · 묶음 머리 줄 `GroupRow` · 빈 칸 🕘 `FieldHistoryButton hoverEmpty` · 원가 칸 사유(저장 때 사유 창 한 줄) `sheetFieldLog.costReasonChanges` ·
     견적서 ↔ 원단기타견적 서차지 줄 `QuoteParts.SurchargeLine` · [서차지 표 넣기] `QuoteParts.SurchargeTableToggle` · 서차지 계산 `utils/surchargeModel.js`(`smallLotBrackets` — 위험마진·시험성적서 포함까지) · 서차지 표 넣을지 `quoteModel.hasSurchargeTable` · PDF 구간 머리 줄 나누기 `quoteModel.tierHeaderLines` ·
     빈 2,000YD = 3,000YD 값(예전 견적 → 소량 견적 방식) `quoteModel.withPriceModel` · 소량 견적 줄 단가 구간(YD/M) `quoteModel.smallOrderTierKey` ·
     원단 MOQ·MCQ 값(견적서·원단기타견적·원가 표·원단 목록 같은 값) 원가 엔진 `calc.smallLot`·`calc.mcq` (`surchargeModel.fabricMcqInfo`) · 원단 목록 표시 `fabric/FabricLotQty` · 직접 넣는 칸(설계서 단가 탭·원단기타견적 창) `fabric/FabricLotQtyInputs` ·
     생지 러닝 아이템 — 켜고 끄기 설계서 '단가' 탭 [생지 러닝 아이템] 체크 한 곳(`fabric/FabricLotQtyInputs` — 설계서 저장 때 원단으로 `costFields.greigeRunningOf`) · 단가 칸 합치기 `quoteModel.itemTierCells` · 가격 구간 `quotePriceTierKey` · 글자 `greigeRunningLabels` · 칩 `QuoteParts.GreigeRunningBadge` · 숫자 · 설명 `constants/quote.GREIGE_RUNNING_START_QTY` · `GREIGE_RUNNING_HELP` ·
     개발 의뢰 아이템(설계서) 목록 `devFlowModel.liveSheetsOfDev` · 몇 번째 `devItemNo` · 아이템이 바뀐 뒤 의뢰 상태 `devDocAfterItems` (설계서 훅 `syncDevWithItems`) · 남은 아이템으로 의뢰가 닫히는지 `devClosesWith` · 확인 창 아이템 목록 `devItemListText` · 같이 Drop된 설계서 `droppedSheetsOfDev` · Drop 기록 빼기 `devWithoutDrop` · 칩 `DevRowParts.ItemChip` · [+ 아이템] `AddItemButton` ·
     원단 ↔ 설계서 찾기 `fabricRowModel.findLinkedSheet` · 여러 개면 `linkedSheetLookup` (양쪽 연결 다 봄 — 설계서가 다른 원단을 가리키면 원단 쪽 예전 연결은 안 씀) · 설계서 → 원단 `fabricRowModel.findLinkedFabric` (같은 규칙 반대 방향 — 설계서 열기 · 저장 · 원가 계산 · 단가 탭) · 원단 값 → 설계서 칸 `costFields.sheetPatchFromFabric` · 원사 칸 수(4칸부터 · [+ 원사 추가]) `costModel.normalizeYarnSlots` · 설계서 저장 두 번 막기 `useDesignSheet` `runSaving` · 접는 칸 `common/FoldHead` + `hooks/useFoldPref` (인쇄는 늘 펼침) · 제목 줄로 접는 칸 여러 개(개수 · 상태 · 요약 · 버튼) `counsel/CounselParts.CounselSection` · 버튼 여러 개 → 드롭다운 하나 `common/DropMenu` · 고객사 담당자 · 이메일 · 전화번호 · 주소 자동 `counselModel.buyerPatch`(추천 `buyerInfoOptions`) · 작은 첨부파일 칸 `common/AttachField` + 규칙 `utils/attachFiles`(3MB · 모두 500MB) · 저장 `App fileCloud`(`services/db.js` saveFileDocuments) · 파일 내려받기 `templateFile.saveBlobFile` · 직접 적은 고객사 [거래처로 등록] `PartnerSelectField registerDraft`(값 `counselModel.partnerDraftOf`) · 원단 표 줄 체크 `CounselParts.FabricRowsTable check` · 거래처 칸에 직접 적기(일회성) `common/PartnerSelectField onTyped` · 복사한 Article 여러 개 → 원단 `counselModel.fabricsFromPastedText` + 붙여넣기 칸 `QuoteParts.ArticleQuickAdd` ·
     긴 목록을 페이지로 `common/Pager` + 계산 `utils/paging`(`pageSlice` · `clampPage` · `pageOfIndex` — 찾기 · 거르기는 전체에서, 바꾸면 1페이지로) ·
     원단 추가 창(줄마다 [추가] · 추가됨 · [찾은 것 모두 추가]) `quote/FabricPickerModal` (견적서 · 고객 상담) · 체크해서 담는 창 `collection/AddArticleModal` (컬렉션 관리만) · 원단 폭 · 중량 글자 `hangerSticker.stickerFieldsFromFabric` (헹거 스티커 · 고객 상담 원단 표 · SWATCH TAG) · 내수/수출 `marketType` 'domestic' · 'export' ·
     TAG · 부가 정보 칸 `tag/TagInfoFields` (설계서 정보 탭) · 설계서 창 탭 `design-sheet/SheetTabs` · 창 머리판 · 머리 버튼 · 칸 묶음 제목 모양(`docs/terminology.md` §5-C — 설계서 창 `HEAD_BTN` · `SECTION_TITLE`) · 새 아이템 저장 규칙 `sheetSpec.isNewItemSheet` · 정리 · 비교 `utils/tagInfo` · 헹거 스티커 TAG 값 `hangerSticker.stickerTagOf` · 양식 엑셀 장마다 복사 `xlsxTemplateBook.buildTemplateWorkbook` (헹거 스티커 · SWATCH TAG) · 엑셀 파일 이름 `templateFile.tagFileName` ·
     설계서 서식 칸(분석표 창도) `design-sheet/SheetCells` · `sheetCellStyle` · **자동 계산 칸 = 파랑**(비면 하늘색 '= 240' · 적으면 흰 칸 · 3% 넘게 다르면 구석 '자동 240') `common/autoCellStyle`(`AUTO_FILL` · `autoGapText`) · `SheetCells.TInput auto · autoGap` · `AnalysisParts.NumCell auto` · 원사 번수 읽기 · 바꾸기(D · Nm · Ne) `utils/yarnCount` · 가까운 시판 번수 `yarnCount.nearestStandardCount` · 번수 + 단위 글자 `yarnCount.countLabelOf` · 직접 적은 원사 이름 → 번수 `yarnCount.yarnCountOfTypedName` · 설계 번수 단위 따라오는 순서 `swatchAnalysisModel.planUnitSource` · 계산만 보여 주는 칸 하늘색 `autoCellStyle.AUTO_CALC_BG` · 자동 칸 이름 칸 파랑 `SheetCells.Th auto` · 표 머리 `AUTO_LABEL` · 칸 위 이름 `AUTO_LABEL_PILL` · 안내 줄 `SheetCells.AutoLegend` · 단위 배지 `AnalysisParts.UnitBadge` · `CountLabel` · 원사 고르는 창 `yarn/YarnPickerModal`(`YarnPickerModal` · 칸 `YarnPickField` — 번수 바꿔보기 · 설계서 원사 칸) · 번수 칸 `analysis/AnalysisParts.CountInput` · 계산한 값 칸(하늘색) `AnalysisParts.NumCell auto` · 분석표 줄 버튼 `DevRowParts.AnalysisButton` · 분석표 보관함 + 작성 창 `analysis/AnalysisHub` · 번수 바꿔보기 `analysis/AnalysisPlanPanel` ·
     성적서 올리기 · 성적서 창 · FDS 창 · FDS 인쇄(시험성적서 화면 · 설계서 칸) `testReport/useReportFdsActions` · A4 종이 인쇄 `hooks/useSheetPrint` · FDS 원본 값(설계서 → 원단 · MOQ/MCQ) `fdsModel.fdsSourceOf` ·
     원가 구간 칸(원가 표 ③·④ · 원단 관리(설계서 보관함 합침) · 원단기타견적 · 원가 설정 미리보기 = 견적서 단가 구간 기본·2K·3K·5K) `constants/costing.COST_TABLE_TIERS` · 값 `calc.tier1k·tier2k·tier3k·tier5k` ·
     연장(사유 · 같이 미뤄요) 창 `common/ExtendDateDialog` · 날짜 규칙 `dueExtension.extendDateError` · 오더 날짜 `orderTargetDate` · `applyOrderExtension` · L/D `applyLabdipExtension` ·
     홈 줄(생산 현황과 같은 계산) `utils/dashboardModel` · 홈 거르기(칩 · 진행중 · 대기) `filterDashRows` · 칸 × 진행중 · 대기 · 늦음 숫자 `laneMatrix` · [확인할 것] 카드 숫자 `countDashFlags`(찾기까지 거른 줄 — 표와 같은 줄) · 거르기 중 '○○만 — N줄 [풀기]' `home/DashSummary.DashFilterBadge` · 한 화면 대시보드 글자 · 칸 모양 `home/dashTableStyle.DASH_T` · 비축사 ↔ 오더 사종 줄 `stockYarnModel.yarnRowFromStock` · `applyStockToOrder` · `stockAllocation` ·
     생산 현황 입력 창 보조 값(원사 창 제안 · 염색소 · 검사처 · 공정 외주처 · 예상 YD 스펙) `hooks/useOrderEditHelpers` (생산 현황 · 홈) · 홈 줄 → 입력 창 `dashboardEdit.dashEditTargetOf` + `home/DashEditPopover` · 비축사 창 제안 `stockYarnModel.stockEditOptions` ·
     시험성적서 줄 KC · GB(한 목록) `constants/production.TEST_TRACKS` · 한 컬러 줄 상태 `orderModel.getTestLines(order, color)` · 다 끝났는지 `isTestReportPassed(color, order)`(order 꼭) · 합격으로 보는 상태 `TEST_PASSED_STATUSES`(바이어 승인 포함) · 기록 → 줄 `testReportModel.testTracksOfRecord` ·
     pp · 수선감 · 스와치 저장 `orderModel.applyColorSamples`(`useOrder.setColorSamples`) · pp 글자 '7+3' `ppYdText` · 칸 안 그 줄만 '안 함' 띠 `ProductionSheet.SkipStrip` ·
     출고 줄(생지 출고 · 출고) 부품 `order/common/OutLines`(`OutEditRows` · `OutCellLines` · `OutCheckList`) · 색 `OUT_ACCENTS` · 종류 `SHIP_OUT_KINDS` · 출고 balance(오더 YD − 출고 YD) 글자 `CellLine.ShipBalText` · `orderModel.describeShipBalance` ·
     출고 바꾸기 `orderModel.applyShipOuts`(`useOrder.setShipOuts` · `setShipOutDone`) · 상태 `getShipState` · balance `getShipBalance` · 출고 > 염색 완료 `getShipOverDone` · 출고 입력 창 `sheet/ShipPopover` ·
     오더 YD · 재요척 · 오더kg 자동 `orderModel.applyColorQty`(`useOrder.setColorQty`) · `getOrderKgInfo` · 수선감 자동 `getRepairInfo`(`REPAIR_RATE` · `REPAIR_MIN_YD`) · 염색 완료 bal. `getDyeDoneBalance` ·
     생산 현황 수량 표시(자동 = 파랑 · '자동 N' · ↺ · 염색 완료 줄 — 현황표 · 상세창) `order/common/QtyLines` + 글자 `orderModel.describeOrderKg` · `describeDyeDone` ·
     생산 현황 입력 창 Enter 저장 · 수량 칸 · 출고 줄 고치기 `order/sheet/popoverForm.js` · 아래 [취소] [저장] `order/common/PopoverFooter` · 출고 합계 줄(체크한 출고 · 예상 포함) `OutLines.OutTotals` ·
     pp · 스와치 '다른 컬러에도'(이름 있는 다른 컬러만) `orderModel.sampleFillTargets` ·
     원사 공급처 단가 확인(수입 체크 · 관세 · 화폐 — 원사 목록 배지 · 저장 확인 창 · 엑셀 안내) `utils/yarnPriceCheck` · 대표 공급처 찾기 `costModel.defaultSupplierOf` · 편직 단가 칸 값(빈칸은 빈칸 그대로) `costModel.knitKgRateInput` · 원가 칸이 같은 값인지(편직 단가 · 염가공료는 빈칸 ≠ 0) `sheetHistory.sameCostValue` · 염가공료 글자(PC · 모바일) `fabricRowModel.dyeingFeeText` · '원가 확인' 배지/칸 `cost/CostWarnings` · 견적서 만들기 전 확인(이익율 10% 미만 · 60% 초과 등) `quoteModel.validateQuoteForExport` ·
     고객 상담 원단기타견적 계산 `utils/etcQuoteModel`(견적서와 같은 엔진 · 판매가 — 원가 엔진은 안 고치고 설정만 바꿔 넘김 `applyEtcAdjust`) · 견적 줄 고치기 창 `counsel/EtcLineModal` · 원가 표(설계서 단가 탭 · 원단기타견적 창) `cost/CostBreakdownTable`(`showResult`) ·
     품목마다 정액 · 견적서에 넣을 구간 `quoteModel.getTierAdd(quote, tier, item)` · `itemShowsTier`(안 고른 칸 '—') · 견적 줄 여러 개 넣기(앞 품목 조건 이어받기) `etcQuoteModel.appendEtcLines` · 켜고 끄는 버튼(작게 · 초록) `QuoteParts.ToggleButton compact · tone` · 회사 공통 목록에서 지운 이름을 예전 기록에 남기기(`off`) `counselModel.resolveCounselKinds` ·
     단일단가(MOQ · MCQ · 컬러 수 → 단가 하나) `quoteModel.isSinglePriceQuote` · `calcSinglePrice` · 자동 값 · 염색 나누기 `etcQuoteModel.etcSingleSpec` · 단가가 하나인 견적서 표(kg · 단일단가) `PDFRenderer.OnePriceTable` ·
     kg 견적서 `quoteModel.isKgQuote` · `getKgRate` · `getKgAdd` · `calcKgBase` · `calcKgPrice` · 견적 모양을 따로 만들어 PDF/엑셀로 `useQuoteExport`(`docLabel` · `fileName`) · 원사 · 등급 지우기 전 견적 확인 `etcLinesOfCounsels`
2. **기능 통일** — 같은 일은 같은 함수 한 곳에서. 같은 값이 두 곳에 있으면 **기준(원본) 하나**를 정하고 나머지는 따라오게 (따라오는 칸은 잠금 · '다름' 표시 · [맞추기]).
   양쪽에서 따로 고치게 만들지 마. 같은 목록은 같은 정렬 · 검색 · 거르기 규칙.
3. **UI 통일** — 같은 내용은 같은 칸 순서 · 칸 폭 · 버튼 모양 · 색 규칙 · 용어 (`docs/terminology.md`). PC 표와 모바일 카드 둘 다.
4. **가독성 통일** — `docs/terminology.md` **§5 화면 모양 · 가독성 규약**대로: 글자 크기 단계, 9px 이하 새로 쓰지 않음, 글자 회색은 slate-400 이상, 번호는 font-mono. 넓은 표 · 간트는 [글자 크기] 버튼.
5. **브리핑에 '통일 확인' 줄** — 어느 기존 화면 · 부품 · 함수와 맞췄는지, 다르게 할 수밖에 없는 곳은 왜인지 적고 대표님께 확인.
6. 작업하다 이 규칙을 안 따르는 예전 화면을 보면 마음대로 넓히지 말고 브리핑 때 **"여기도 맞출까요?"** 로 같이 물어봐.
7. 새로 정한 공용 규칙 · 부품이 생기면 `docs/terminology.md` §5 와 위 1번 목록에 적어 둬.
