# SWATCH TAG · TAG 정보 · 부가 정보 — 기획 · 구현

> EZ-TEX '원단 정보 관리'의 **TAG 정보 · 원단 부가 정보**를 GRP 원단 · 설계서로 옮기고, 그 값으로 **SWATCH TAG**(바이어에게 보내는 스와치 카드)와 **헹거 스티커**를 뽑아요. (2026-12-13)
> 헹거 스티커 자체는 `docs/hanger-sticker.md`, 고객 상담 [TAG 뽑기]는 `docs/counsel.md`.

---

## 1. 요청 (대표님, 2026-12-13)

- AT2001_TAG.xlsx(EZ-TEX에서 받은 TAG) 모양 그대로 SWATCH를 만들 것.
- EZ-TEX의 TAG 정보 · 원단 부가 정보 기능을 GRP로 — **GRP에 있는 원단만**, 설계서에도 같은 정보.
- 설계서에서 아이템 하나씩 받기, 고객 상담 관리에서 한 번에 뽑기.
- QR은 일단 EZ-TEX 것을 가져옴. 헹거 스티커도 설계서에서 뽑기.
- 기타 ▾ 헹거 스티커에 있던 내용(CATEGORY · CONTENT · TYPE · CARE · QR)이 곧 EZ-TEX TAG 정보 · 부가 정보임.

## 2. 정한 것 (브리핑 OK 2026-12-13)

| 질문 | 정함 |
|------|------|
| RWS · WOOLMARK 로고 | **모든 SWATCH TAG에 일괄** (양식 그림 그대로) |
| '원단으로 옮김' | 헹거 스티커에만 있던 값을 가져오기 때 그 원단 TAG 정보로 (원단 칸이 비어 있을 때만) |
| EZ-TEX 가져오기 | **GRP 원단만** (Article 같은 것). **빈 칸만 채움** — GRP 값과 다른 칸은 미리보기에서 **골라서** EZ-TEX 값으로 |
| WEIGHT 구분 | **사람이 고름** (gsm으로 자동 아님) |
| Firebase 용량 | 원단 하나에 글자 몇 KB — 충분 (QR은 주소 글자만 저장, 그림은 엑셀 만들 때 만듦) |

## 3. 칸 — `utils/tagInfo.js`

원단 하나에 하나: **원단 `tagInfo` = 연결된 설계서 `tagInfo`** (저장할 때 서로 옮김 — '원단 비고'와 같은 방식).

| 칸 | 데이터 | EZ-TEX | 쓰는 곳 |
|----|--------|--------|---------|
| CATEGORY | `category` (대문자) | 부가 정보 CATEGORY | 헹거 스티커 가운데 큰 글자 |
| WEIGHT 구분 | `weightClass` (글자 그대로) | 부가 정보 WEIGHT | (지금은 기록만 — EZ-TEX TAG 엑셀에도 안 찍힘) |
| FABRICATION | `fabrication` | TAG 정보 FABRICATION | SWATCH J4 · 헹거 스티커 TYPE |
| CONTENT | `content` | TAG 정보 CONTENT | SWATCH F6 · 헹거 스티커 CONTENT |
| REMARK | `remark` (줄 바꿈 허용) | TAG 정보 REMARK | SWATCH C8 (한 · 영 설명) |
| CARE | `care[]` (설정 순서) | 부가 정보 WASH | SWATCH O10 (빈 줄 하나로 띄움) · 헹거 스티커 CARE · **FDS 4. CARE 위 칸**(2026-12-13 합침 — `docs/test-report.md` §9) |
| FUNCTION | `functions[]` (설정 순서) | 부가 정보 FUNCTION | SWATCH O16 (빈 줄 둘로 띄움 — EZ-TEX 그대로) |
| QR | `qr` (EZ-TEX 주소) | — (원단 정보에 없음) | SWATCH · 헹거 스티커 QR |

- EZ-TEX는 CATEGORY · WEIGHT를 여러 개 고를 수 있지만 실제로 여러 개인 원단은 GB-IJ-0001 하나 → GRP는 **하나만** (가져올 때 첫 번째 + '여러 개였음' 안내).
- 목록(CATEGORY · WEIGHT 구분 · CARE · FUNCTION) = **TAG 목록 설정** `settings/general.hangerStickerOptions` (`categories` · `weightClasses` · `careItems` · `functions`) — 헹거 스티커 설정과 같은 문서 · 같은 창(`StickerSettingsModal`, 제목 'TAG 목록 설정').
  목록에서 지워도 이미 넣은 값은 그대로 ('(설정에 없음)'으로 보임). 쓰는 수 = '원단 n · 스티커 m'.
- 저장 정리 `cleanTagInfo`: CATEGORY · FUNCTION 대문자, CARE · FUNCTION 설정 순서, REMARK만 줄 바꿈, QR 번호 → 주소.

## 4. 화면

### 설계서 — `pages/DesignSheetPage.jsx` (+ `components/tag/TagInfoFields.jsx`)
- '정보' 탭 — '원단 관리 연결' 위 **'TAG · 부가 정보'** 칸 (인쇄에는 안 나옴). 칸 이름은 한국어 먼저 (2026-12-30).
  CATEGORY / WEIGHT 구분 고르기 · FABRICATION(자주 쓰는 값 목록) · CONTENT + [섬유 혼용률로 채우기] · REMARK · CARE / FUNCTION 체크 칩 · QR(주소 · 번호 · **QR 그림 올리기/끌어 놓기/붙여 넣기**) · [목록 고치기]
- 머리줄 **[TAG ▾]** → SWATCH TAG 엑셀 / 헹거 스티커 엑셀 (지금 화면 값 — 저장 전이어도). 칸 머리에도 같은 버튼 2개.
- 설계서를 저장하면 연결된 원단 `tagInfo`도 같이 (`useDesignSheet` — 원단 비고와 같은 자리).
  원단 관리 [설계서 만들기] · 원단 값으로 설계서 열기 때는 원단 `tagInfo`를 가져옴 (`costFields.sheetPatchFromFabric`).

### 원가 계산기 — `pages/CalculatorPage.jsx`
- 설계서 없이 등록한 원단: 기본 정보 카드 아래 같은 **'TAG · 부가 정보'** 카드 (같은 부품). 저장하면 연결된 설계서에도 (`useFabric`).

### 원단 관리 — [EZ-TEX TAG 가져오기] (`components/tag/TagImportModal.jsx`)
1. **① EZ-TEX TAG 정리본 (.json)** — Claude가 EZ-TEX에서 옮긴 파일 (`data-import/EZ-TEX_TAG_정리본_날짜.json` — git 안 올림)
2. **② EZ-TEX TAG 엑셀 (여러 개)** — 엑셀 안 QR 그림('Picture 1')을 읽어 QR 주소 · ART는 K2 칸(없으면 'ART' 이름표 오른쪽, 파일 이름 `AT2001_TAG.xlsx`) — `utils/eztexTagXlsx.js`
3. 미리보기 (`planTagImport`): 원단마다 **채움**(출처 칩 EZ-TEX / 스티커) · **다름**(체크하면 EZ-TEX 값으로 — [다른 칸 모두 EZ-TEX로] · [모두 GRP 그대로]) · 안내. 거르기 전체 / 다른 칸 있음 / 빈 칸 채움만.
   요약: EZ-TEX에 있는 GRP 원단 · 가져올 원단 · 채움 칸 · 다른 칸 · (EZ-TEX에 없는 GRP 원단 · GRP에 없는 EZ-TEX 원단 — 안 가져옴)
4. **[TAG 목록 설정에 없는 값 n개 더하기]** (기본 켬) → [가져오기 (원단 n개)] — 원단 `tagInfo` + 연결된 설계서 (`useTagInfo.saveFabricTagInfos`, 10개씩, 진행 표시).
   체크한 칸이 있는데 닫으면 '가져올까요?'.

### 고객 상담 — 스와치 발송 [TAG 뽑기 (n장)]
- 스와치 발송 원단을 **엑셀 하나로** (원단 하나 = 시트 하나, Article 순서). 원단 관리에서 지운 원단은 빼고 알려 줌. 파일 이름에 고객사.

### 헹거 스티커 — CATEGORY · CONTENT · TYPE · CARE · QR = 아이템 TAG 정보 (잠금)
- `hangerSticker.stickerTagOf` — 아이템에 TAG 정보가 하나도 없으면 스티커에 저장돼 있던 예전 값(노란 칸 '스티커 예전 값'), 하나라도 있으면 아이템 값만 (2026-12-14). 스티커마다 따로 고치는 건 ART · 아래 설명만.
- 새 스티커는 CATEGORY · CARE 기본값 없음 (기본값이 TAG 정보 빈 아이템에 몰래 들어가지 않게). 아이템을 바꾸면 앞 아이템의 예전 값은 비움.
- 목록 · 찾기도 같은 값.

## 5. 엑셀 만들기

- **공통 엔진** `utils/xlsxTemplateBook.js` (`buildTemplateWorkbook`) — 양식 첫 시트를 장마다 복사해 값 칸만 바꿈 (fflate · 글꼴 · 칸 크기 · 인쇄 설정 그대로).
  QR 자리는 그림 이름으로 찾음 (`qrAnchorNames` 'qrcode' 회색 자리 · `qrPictureName` 'Picture 1'). 로고 · 테두리 같은 다른 그림은 한 벌만 두고 같이 씀. QR 그림은 장마다 `xl/media/qr{n}.png`. QR이 없으면 QR 자리 둘 다 뺌.
  헹거 스티커(`hangerStickerExcel.js`)도 이 엔진의 껍데기로 바꿈 (결과 같음 — QR 그림 파일 이름만 `qr1.png`).
- **SWATCH** `utils/swatchTagExcel.js` — 양식 `src/assets/swatch-tag-template.xlsx` = 대표님 AT2001_TAG.xlsx 그대로 (A4 · 인쇄 영역 B2:P50).
  칸: ART K2 · FABRICATION J4 · CONTENT F6 · WIDTH K6 · WEIGHT K7 · REMARK C8 · CARE O10 · FUNCTION O16. WIDTH · WEIGHT 글자는 헹거 스티커와 같은 함수 (`stickerFieldsFromFabric`).
  양식에 바뀌는 값이 없는 그림(테두리 6 · 로고 · RWS · WOOLMARK)은 그대로.
- 받기 전 확인 (`useTagInfo.downloadSwatches`): ART · FABRICATION · CONTENT · WIDTH/WEIGHT 빈 원단, QR 없는 원단(자리 비움) → '그래도 엑셀로 받을까요?'
- 파일 이름 (`templateFile.tagFileName`): 1장 `SWATCH_TAG_PW1050.xlsx` / 여러 장 `SWATCH_TAG_고객사_3장_2026-12-13.xlsx`. 헹거 스티커도 같은 규칙(`헹거스티커_…`).
- 설계서 [헹거 스티커 엑셀] = 그 아이템의 마지막 저장 스티커(아래 설명 포함), 없으면 빈 스티커 + 아이템 TAG 정보 (`useTagInfo.downloadHangerForItem`).

## 6. EZ-TEX 정리본 (2026-12-13)

- EZ-TEX 원단 407개 중 388개에 TAG 정보 · 부가 정보 (19개는 비어 있음). 이 중 GRP 원단과 Article이 같은 것만 가져옴.
- 값 모양: `{ source, fetchedAt, total, emptyArts, fabrics:[{ art, name, content, fabrication, remark, category[], weight[], wash[], function[] }] }`
- EZ-TEX 오타도 그대로 (예: 'COTTON CAUSAL', 'FUNTIONAL LINEN') — 고치려면 가져온 뒤 TAG 목록 설정 + 원단에서.
  WEIGHT에 'C04'가 섞인 원단(GB-IJ-0001) 하나 — 가져오기 안내에 보임.

## 7. 파일

| 파일 | 하는 일 |
|------|---------|
| `utils/tagInfo.js` | 칸 목록 · 빈 값 · 정리 · 비교 · 설계서 → 아이템 · SWATCH 칸 글자 · 정리본 읽기 · 가져오기 계획/적용 · 설정에 없는 값 |
| `utils/xlsxTemplateBook.js` | 양식 엑셀 장마다 복사 엔진 (헹거 스티커 · SWATCH 공용) |
| `utils/swatchTagExcel.js` | SWATCH 칸 위치 · 양식 설정 |
| `utils/eztexTagXlsx.js` | EZ-TEX TAG 엑셀 → ART + QR 그림 |
| `utils/templateFile.js` | 양식 파일 불러오기 · 파일 이름 · 엑셀 저장 |
| `hooks/domains/useTagInfo.js` | SWATCH 받기 · 설계서 헹거 스티커 받기 · 가져오기 저장 |
| `components/tag/TagInfoFields.jsx` | 'TAG · 부가 정보' 칸 (설계서 · 원가 계산기 공용) |
| `components/tag/TagImportModal.jsx` | EZ-TEX TAG 가져오기 창 |
| `components/sticker/StickerSettingsModal.jsx` | TAG 목록 설정 (4개 목록) |
| `src/assets/swatch-tag-template.xlsx` | SWATCH 양식 (AT2001_TAG.xlsx) |

## 8. 확인한 것 (2026-12-13)

- Node: SWATCH 3장(QR 있음 · 없음 · 번호) 엑셀 → QuickLook 그림이 원본 AT2001과 같은 모양(REMARK · CARE · FUNCTION 자리 · 로고 · 테두리), QR 없는 장은 'Picture 1' 없음, 로고 그림 한 벌.
  헹거 스티커 엔진 바꾸기 전 · 뒤 결과 비교 — QR 그림 파일 이름 말고 같음. EZ-TEX TAG 엑셀 읽기 — AT2001 · AT1001 · NEW SWATCH · 만든 SWATCH에서 ART · QR 그림.
- 브라우저 (DEV 우회 · 다른 채팅 작업 중 파일을 뺀 사본 5180): 가져오기(정리본 + TAG 엑셀 2개 → PW1050 8칸 채움, QR 4383) · 원가 계산기 칸 값 · SWATCH 엑셀(ART · QR 다시 읽기) · 헹거 스티커 엑셀(아이템 값) ·
  [설계서 만들기] → 새 설계서에 TAG 값 · TAG 목록 설정 창이 설계서 위에 · FUNCTION 고쳐 설계서 저장 → 원단으로 따라감 → 다시 가져오기에서 '다른 칸 1' · 체크 후 닫기 '가져올까요?' ·
  고객 상담 [TAG 뽑기 (2장)] → 빈 칸 경고 · 시트 2장(QR 1장만) · 헹거 스티커 창 잠긴 칸 · 저장 · 목록 · 휴대폰 폭 · 콘솔 오류 없음.
- **아직 안 한 것**: 실제 엑셀 프로그램으로 SWATCH 열어 인쇄 모양 확인 (대표님 PC에서 한 번 봐 주세요).

### 리팩토링 · 디버깅 (2026-12-14)

- **SWATCH 확인 창 글자 깨짐 고침** (`useTagInfo.downloadSwatches`): 원단 하나(설계서 · 원가 계산기 [SWATCH TAG 엑셀])일 때 여러 개용 문장에서 ' 원단'만 잘라 써서
  'FABRICATION이 빈' · 'QR이 없는 — QR 자리를 비워요'처럼 나왔음 → 하나일 때 · 여러 개일 때 문장을 따로 둠 ('FABRICATION이 비어 있어요' · 'QR이 없어요 — …'), 하나면 머리에 ART.
- **헹거 스티커 받기 확인에 CATEGORY · CONTENT · TYPE 빈 칸 더함** (`useHangerSticker.downloadStickers`): 이 세 칸이 아이템 'TAG · 부가 정보' 값으로 잠기면서,
  아이템에 아직 안 넣었으면 스티커에 빈 칸으로 찍히는데 아무 말이 없었음 → '그 원단 TAG · 부가 정보에 넣어 주세요'.
- **엑셀 만드는 함수 모양 하나로** (`hangerStickerExcel.buildStickerWorkbook`): 헹거 스티커만 `{ sticker }`로 받고 엔진이 `page.sticker`를 따로 읽었음 →
  SWATCH(`buildSwatchWorkbook`)처럼 `{ values, qrPng }` 하나로. 같은 입력으로 바꾸기 전 · 뒤 엑셀 파일이 바이트까지 같음 (Node).
- **가져오기 창**: 정리본(.json)에서 난 오류 글이 그 뒤 TAG 엑셀을 올리면 사라졌음 → 그대로 둠 (엑셀 오류는 칸 아래 '못 읽은 파일'에).
- 확인: 5174 개발 화면 — 가져오기(PW1050 1개 · QR 1개) → [설계서 만들기] → [TAG ▾] SWATCH(ART · FABRICATION · CONTENT · 폭 · 중량 · CARE · FUNCTION 값) ·
  빈 칸 원단 GB-2401 확인 창 두 가지 글자 · SWATCH · 헹거 스티커 엑셀 실제로 만들어짐(시트 · 값) · 새 콘솔 오류 없음. 코드 검사(eslint) 통과.
- 그대로 둔 것 (괜찮음 확인): 원단 ↔ 설계서 TAG 옮기기(저장할 때 서로) · 설계서를 열 때 원단 값 채움(열자마자 '저장할까요?' 안 뜸) · 설정 목록 저장은 App 최신 설정(ref)에 얹음 ·
  가져오기 저장은 열 개씩 · 실패 원단 이름 알림.

**독립 검토 뒤 더 고친 것 (2026-12-14 둘째 커밋)**

- **헹거 스티커 '스티커 예전 값'은 아이템에 TAG 정보가 하나도 없을 때만** (`hangerSticker.stickerTagOf`): 스티커를 저장할 때 아이템 TAG 값을 적어 두는데,
  예전엔 칸마다 '아이템 칸이 비면 스티커 값'이라 아이템에서 지운 CATEGORY · CARE가 스티커 엑셀 · 목록에 계속 찍혔음 (SWATCH TAG에는 빈 칸 → 둘이 달라짐).
  이제 아이템 TAG가 하나라도 있으면 아이템 값만. 가져오기도 같은 규칙 — 스티커 값은 GRP 값이 하나도 없을 때만 채움 (지운 칸을 스티커 값으로 다시 안 채움).
- **가져오기 'GRP 값' = 연결된 설계서 TAG 정보** (설계서에 아직 없으면 원단 값 — `planTagImport` `sheetOf`): 설계서 창 · 설계서 저장과 같은 기준.
  예전엔 원단 값만 봐서, 설계서만 저장 실패한 원단은 다시 가져와도 '바뀐 것 없음' → 다음에 설계서를 저장하면 옛 값이 원단을 덮었음.
- **SWATCH 엑셀 회사 주소 굵은 글자 살림** (`xlsxTemplateBook`): 양식 글자 칸을 글자만 꺼내 다시 써서, B48의 굵은 'GRUBIG Co.,Ltd'가 보통 글씨가 됐음 →
  서식 있는 글자(<r> 묶음)는 양식 XML 그대로. 헹거 스티커 엑셀은 바이트까지 예전과 같음.
- **가져오기 '다른 칸' 비교를 너그럽게**: 띄어쓰기 · 대소문자 무시('Single Span' = 'SINGLE SPAN'), QR은 EZ-TEX 번호가 같으면 같음(주소 끝 '/' · http/https).
  EZ-TEX 정리본 FABRICATION 387개 중 25개가 대소문자 섞임 — 값은 EZ-TEX 그대로 넣음.
- **원단 TAG 칸이 다 비었으면 설계서 값을 안 지움** (`costFields.sheetPatchFromFabric` — '기존 원단에서 연결' · [설계서 만들기], 원단 등록과 같은 `isTagInfoEmpty`).
- **가져오기 창**: 고른 칸 수는 지금 보이는 '다른 칸'만 셈(일부 저장 뒤 · 파일 바꾼 뒤 남은 체크는 안 셈) · TAG 엑셀을 더 올리면 QR 칸 체크는 다시 고르게 ·
  정리본 없이 엑셀만 올렸을 때 'EZ-TEX 정리본에 없음' 안 붙임.
- **QR 그림 읽는 동안 고친 다른 칸이 되돌아가던 것** (`TagInfoFields` — 늘 지금 값에 얹음).
- 확인: Node 14가지(스티커 값 규칙 · 가져오기 스티커/설계서 기준 · 너그러운 비교 · 빈 원단 TAG) 모두 통과 · SWATCH B48이 양식 굵은 글자를 그대로 가리킴 · 헹거 스티커 엑셀 바이트 같음 ·
  5174 개발 화면 — 엑셀만 올리기 · 가져오기 → [설계서 만들기] → FUNCTION 고쳐 저장 → 다시 가져오기 'GRP: DURABLE / EZ-TEX: QUICK-DRY · DURABLE' · 체크 1개 → '가져올까요?' 1개 · 콘솔 오류 없음.
- 그대로 둔 것: EZ-TEX TAG 엑셀은 첫 시트만 읽음 (EZ-TEX는 원단 하나에 파일 하나) · 스티커 값과 EZ-TEX 값이 다를 때 처음엔 체크 안 됨(다른 칸 고르는 규칙 그대로) ·
  설계서 저장 때 원단 저장 실패는 '저장 실패' 알림만 (원가 칸 등 다른 칸과 같은 방식 — TAG만의 문제가 아님).

## 9. 다음 후보

- EZ-TEX TAG 엑셀을 원단마다 받아 두면 QR을 한 번에 채울 수 있음 (지금은 PW1050 같은 몇 개만 시험).
- WEIGHT 구분을 SWATCH에 찍을지 (EZ-TEX 양식에는 없음).
- QR을 GRP 주소로 바꾸는 것 — EZ-TEX를 안 쓰게 될 때.
