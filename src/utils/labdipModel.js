import { todayLocalISO, fabricYarnEntries } from './helpers';
import { diffDaysYmd, isYmd } from './orderCalculations';
import { DONE_TONE } from '../constants/production';
import { DEV_REQUEST_STATUS_LABELS } from '../constants/common';
import { liveSheetOfDev, liveSheetsOfDev } from './devFlowModel';
import { sameValue, takeUntouched } from './mergeDocs';

// ============================================================
// GRUBIG ERP - LAB-DIP (생산 ▾ LAB-DIP) 계산 모음 — 대표님 요청 2026-10-27
//  · 의뢰 한 건 = L/D NO. 하나(GB26023) = 아티클 하나 + 컬러 여러 개
//  · 흐름: [공장에 의뢰] 의뢰서 인쇄 / [바이어 발송만] EZ-TEX에서 의뢰
//          → L/D 도착(공장 번호 25S038 · 낱장 A~) → 바이어 발송 → 컨펌 · 리젝(→ 같은 번호 2차 의뢰) · Drop
//  · 상태는 컬러마다 — 컬러의 차수(rounds) 중 마지막이 지금. 의뢰 줄은 컬러 상태를 모아 탭(진행중 · 컨펌대기중 · 완료)에 나눔
//  · 바이어 시트에는 공장을 절대 안 찍음 (buildBuyerSheet에 공장 칸이 아예 없음)
//    공장 의뢰서에는 바이어 · STYLE을 안 찍음 (대표님 결정 2026-10-27 — 공장에도 바이어를 숨김)
//  · 예전 'Lab-Dip 발송' 기록(schemaVersion 없음)은 normalizeLabdip이 새 모양으로 바꿔 읽음 → '완료'(예전 기록)
//  · 화면 · 인쇄 · 저장이 모두 이 함수들을 씀 (React 없음 — Node에서도 시험 가능)
//  · (2026-11-24, 개발 고도화 3단계) 원단 대신 '개발 건'(개발 의뢰 · 아이템화 전 설계서)에서도 ARTICLE · ITEM NAME · GSM · 폭을 가져옴
//    → devRequestId · designSheetId 로 연결 (아래 '개발 건 연결'). 다른 화면용: labdipsOfDev · labdipDevSummary
// ============================================================

export const LD_SCHEMA_VERSION = 2;

/** 해마다 이 화면 밖에서 이미 쓴 마지막 번호 — 26년은 22번까지 썼음 → GB26023부터 (대표님 2026-10-27). 다른 해는 001부터 */
export const LD_NO_USED_BEFORE = { 26: 22 };

/** 의뢰 방식 — 만들 때 [+ 새 L/D ▾]에서 고름 (작성 화면에서 바꿀 수 있음) */
export const LD_MODES = [
  { key: 'factory', label: '공장에 의뢰', short: '공장 의뢰', desc: '의뢰서를 인쇄해 공장에 보내요 — PANTONE 번호를 적거나 바이어 스와치를 붙여서' },
  { key: 'direct', label: '바이어 발송만 (EZ-TEX 의뢰)', short: 'EZ-TEX 의뢰', desc: '공장 의뢰는 EZ-TEX에서 했어요 — 여기서는 L/D가 오면 바이어 발송 · 결과만' },
];
export const ldModeOf = (key) => LD_MODES.find(m => m.key === key) || LD_MODES[0];

// ── 컬러 단계 ────────────────────────────────────────────────
//  tab: 이 단계 컬러가 있으면 의뢰 줄이 그 탭에 나옴 (완료 탭은 모든 컬러가 끝났을 때만)
//  색: 진행중 파랑 · 문제(리젝) 빨강 · 끝남 회색 (생산 현황 색 규칙과 같게 — DONE_TONE)
export const LD_STAGES = {
  factory: { label: '공장 진행중', tab: 'active', cls: 'bg-blue-100 text-blue-700 border-blue-300' },
  arrived: { label: 'L/D 도착', tab: 'active', cls: 'bg-indigo-100 text-indigo-700 border-indigo-300' },
  reject: { label: '리젝', tab: 'active', cls: 'bg-red-100 text-red-700 border-red-300' },
  waiting: { label: '컨펌대기', tab: 'waiting', cls: 'bg-amber-100 text-amber-800 border-amber-300' },
  confirm: { label: '컨펌', tab: 'done', cls: DONE_TONE.chip },
  drop: { label: 'Drop', tab: 'done', cls: 'bg-white text-slate-400 border-slate-300 border-dashed' },
  legacy: { label: '예전 기록', tab: 'done', cls: DONE_TONE.chip },
};
export const LD_STAGE_ORDER = ['factory', 'arrived', 'reject', 'waiting', 'confirm', 'drop', 'legacy'];
export const isFinishedStage = (stage) => stage === 'confirm' || stage === 'drop' || stage === 'legacy';

export const LD_TABS = [
  { key: 'active', label: '진행중', hint: '공장이 만드는 중 · 도착했는데 아직 바이어에게 안 보냄 · 리젝(2차 의뢰 전)' },
  { key: 'waiting', label: '컨펌대기중', hint: '바이어에게 보내고 결과를 기다리는 중' },
  { key: 'done', label: '완료', hint: '모든 컬러가 컨펌 또는 Drop' },
];

/** 광원 — 바이어가 색을 보는 조명 (공장 의뢰서에 찍힘) */
export const LIGHT_SOURCES = ['D65', 'TL84', 'CWF', 'A'];

/** 울 종류 — ITEM NAME에 슈퍼워시인지 안 써 있어서 따로 고름 (원사 이름에 SW가 있으면 슈퍼워시로 자동) */
export const WOOL_TYPES = [
  { key: 'superwash', label: '슈퍼워시 (SW)', sheet: '슈퍼워시 울 (SUPERWASH)' },
  { key: 'regular', label: '레귤러 울', sheet: '레귤러 울 (REGULAR WOOL)' },
  { key: 'none', label: '울 없음', sheet: '' },
];
export const woolTypeOf = (key) => WOOL_TYPES.find(w => w.key === key) || null;

/** 발송 방법 빠른 선택값 (자유 입력도 됨 — datalist) */
export const SENT_METHODS = ['퀵서비스', '택배', '방문 수령', '직접 전달', 'DHL', 'EMS', '이메일(스캔)'];

export const LD_LETTERS_DEFAULT = 2;  // 낱장 수 기본 (A~B)
export const LD_LETTERS_PICK = 8;     // 낱장 수 고르기 칸 (1~8장)
export const WAITING_WARN_DAYS = 7;   // 컨펌대기 — 보낸 지 이만큼 지나면 노랑 (바이어 재촉)

const str = (v) => (v === undefined || v === null ? '' : String(v));
const clampInt = (v, min, max, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};
let localSeq = 0;
const newLocalId = (prefix) => `${prefix}_${Date.now()}_${(localSeq++).toString(36)}${Math.floor(Math.random() * 1000)}`;

// ── 낱장 글자 ─────────────────────────────────────────────────
/** 낱장 수 → 글자 (3 → A B C, 시작 3이면 D E F) */
export const labdipLetters = (count, start = 0) => {
  const s = clampInt(start, 0, 25, 0);
  const n = clampInt(count, 0, 26 - s, 0);
  return Array.from({ length: n }, (_, i) => String.fromCharCode(65 + s + i));
};
export const letterOf = (idx) => String.fromCharCode(65 + clampInt(idx, 0, 25, 0));
export const roundLetters = (round) => labdipLetters(round?.letters, round?.startIdx);
/** 'A~C' (한 장이면 'A') */
export const letterRangeText = (round) => {
  const ls = roundLetters(round);
  if (!ls.length) return '';
  return ls.length === 1 ? ls[0] : `${ls[0]}~${ls[ls.length - 1]}`;
};
/** 바이어 시트 번호 — '25S038 "A" "B"' */
export const roundNoText = (round) => {
  const no = str(round?.factoryNo).trim();
  const ls = roundLetters(round).map(L => `"${L}"`).join(' ');
  return [no, ls].filter(Boolean).join(' ');
};

// ── 빈 모양 ───────────────────────────────────────────────────
/**
 * 차수 한 번 — 1차의 의뢰일 · 공장 납기는 의뢰(머리) 값을 씀, 2차부터는 차수에 따로
 *  letters: 낱장 수 (의뢰할 때는 몇 가지 받을지, 도착하면 실제 낱장 수)
 *  startIdx: 첫 낱장 글자 (0 = A) — 2차가 1차와 같은 공장 번호면 이어서 (1차 A~C → 2차 D~)
 */
export const makeRound = (no = 1, fields = {}) => ({
  no,
  requestDate: '',
  factoryDue: '',
  requestNote: '',       // 2차부터 — 공장에 전할 말 (바이어 리젝 코멘트에서 채움)
  letters: LD_LETTERS_DEFAULT,
  startIdx: 0,
  factoryNo: '',         // 공장 번호 (예: 25S038)
  receivedDate: '',      // L/D 도착일
  sentDate: '',          // 바이어 발송일
  sentMethod: '',
  result: '',            // '' | 'confirm' | 'reject'
  resultDate: '',
  confirmedLetter: '',   // 컨펌한 낱장 (예: 'B')
  buyerComment: '',      // 바이어 코멘트 (리젝이면 → 다음 차수 의뢰 메모)
  ...fields,
});

export const makeColor = (fields = {}) => ({
  id: newLocalId('c'),
  name: '',
  pantone: '',           // PANTONE 번호 (공장 의뢰서)
  swatch: false,         // 바이어 스와치 첨부 — 의뢰서에 붙이는 칸
  memo: '',              // 공장에 전할 말 (의뢰서)
  comment: '',           // 바이어 시트 컬러 코멘트 (예전 '컬러 코멘트' 그대로)
  droppedAt: '',         // Drop한 날 (바이어가 이 컬러를 안 하기로)
  rounds: [makeRound(1)],
  ...fields,
});

// ── 시료 투입 (2026-12-24 대표님 — LAB-DIP 시료 관리) ──────────────
//  L/D를 의뢰할 때 공장에 넣는 시료(염색 전 원단) YD. 재고는 여기 기록을 읽어 자동으로 빠짐 (utils/labdipSampleModel — 재고 쪽에 따로 안 적음)
//  · ld.sampleUses: [{ id, yd, date, colors: [{ id, no }], at, by }] — 의뢰 한 번에 한 줄 (컬러 합계)
//    1차 = id 'first' (날짜는 의뢰일, colors 빈 목록) / 2차부터는 [2차 의뢰] 창에서 한 줄씩 (그때 의뢰한 컬러 · 차수)
//    at = 처음 저장한 시각 — '세어서 맞추기'보다 먼저 쓴 것인지 가르는 기준 (yd를 고쳐도 그대로)
export const FIRST_SAMPLE_USE_ID = 'first';

/** 시료 YD — 0보다 큰 숫자만 (0.01 YD까지), 아니면 null */
export const sampleYdOrNull = (v) => {
  const n = Number(str(v).replace(/,/g, '').trim());
  if (!Number.isFinite(n)) return null;
  const yd = Math.round(n * 100) / 100;
  return yd > 0 ? yd : null;
};
const normalizeSampleUses = (list) => (Array.isArray(list) ? list : []).filter(Boolean).map((u, i) => ({
  id: str(u.id) || `use_${i}`,
  yd: u.yd ?? '',
  date: str(u.date),
  colors: (Array.isArray(u.colors) ? u.colors : []).map(c => ({ id: str(c?.id), no: Number(c?.no) || 2 })),
  at: str(u.at),
  by: str(u.by),
}));
/** 저장할 모양 — YD가 없는 줄은 뺌 */
export const cleanSampleUses = (list) => normalizeSampleUses(list)
  .map(u => ({ ...u, yd: sampleYdOrNull(u.yd) }))
  .filter(u => u.yd !== null);
/** 처음 저장하는 투입 줄에 시각 · 담당자 — 저장돼 있던 줄은 그때 것 그대로 (지워서 저장했다가 다시 적은 줄은 새로 쓴 것 — 화면에 남은 예전 시각은 안 씀) */
export const stampSampleUses = (list, savedList, { at = '', by = '' } = {}) => {
  const saved = new Map(normalizeSampleUses(savedList).map(u => [u.id, u]));
  return cleanSampleUses(list).map(u => ({
    ...u,
    at: saved.get(u.id)?.at || at,
    by: saved.get(u.id)?.by || by,
  }));
};
/** 시료 투입 칸에 숫자가 아닌 글자 · 마이너스 · 0.01보다 작은 숫자를 적었으면 알림 글자 (빈칸 · 0은 '안 넣음'), 괜찮으면 '' */
export const sampleYdIssue = (v) => {
  const text = str(v).replace(/,/g, '').trim();
  if (!text || Number(text) === 0) return '';
  if (!(Number(text) > 0)) return `시료 투입 YD는 숫자로 적어 주세요. (지금 '${str(v).trim()}')`;
  return sampleYdOrNull(v) === null ? `시료 투입 YD는 0.01부터 적을 수 있어요. (지금 '${str(v).trim()}')` : '';
};
/** 1차 시료 투입 줄 (없으면 null) */
export const firstSampleUse = (ld) => (ld?.sampleUses || []).find(u => u.id === FIRST_SAMPLE_USE_ID) || null;
/** 투입 YD 적기 — 1차 줄은 없으면 만듦 */
export const withSampleYd = (ld, useId, yd) => {
  const list = ld?.sampleUses || [];
  if (list.some(u => u.id === useId)) return { ...ld, sampleUses: list.map(u => (u.id === useId ? { ...u, yd } : u)) };
  if (useId !== FIRST_SAMPLE_USE_ID) return ld;
  return { ...ld, sampleUses: [...normalizeSampleUses([{ id: FIRST_SAMPLE_USE_ID, yd }]), ...list] };
};
/** 투입 줄 하나 더 — 2차부터 ([2차 의뢰] 창). YD가 없으면 그대로 */
export const withExtraSampleUse = (ld, yd, { date = '', colors = [] } = {}) => (sampleYdOrNull(yd) === null ? ld
  : { ...ld, sampleUses: [...(ld?.sampleUses || []), { id: newLocalId('use'), yd: sampleYdOrNull(yd), date: str(date), colors, at: '', by: '' }] });
/** 투입 줄의 차수 — 1차 · 2차 (한 번에 의뢰한 컬러 차수가 섞이면 가장 큰 차수) */
export const sampleUseRoundNo = (use) => Math.max(1, ...(use?.colors || []).map(c => Number(c.no) || 1));
/** 그 의뢰에 넣은 시료 합계 */
export const sampleUsedYd = (ld) => Math.round(cleanSampleUses(ld?.sampleUses).reduce((sum, u) => sum + u.yd, 0) * 100) / 100;
/**
 * 2차 의뢰를 되돌리면 그 컬러를 투입 줄에서 뺌 — 그때 의뢰한 컬러가 다 빠지면 투입 줄도 없어짐 (시료가 재고로 돌아감)
 *  L/D에서 칸째 뺀 컬러는 남은 컬러로 안 침
 */
const sampleUsesWithoutRound = (ld, colorId, no) => {
  const kept = new Set((ld?.colors || []).map(c => c.id));
  return (ld?.sampleUses || []).flatMap(u => {
    if (!(u.colors || []).some(c => c.id === colorId && c.no === no)) return [u];
    const colors = u.colors.filter(c => kept.has(c.id) && !(c.id === colorId && c.no === no));
    return colors.length ? [{ ...u, colors }] : [];
  });
};

export const makeBlankLabdip = (mode = 'factory', today = todayLocalISO()) => ({
  schemaVersion: LD_SCHEMA_VERSION,
  ldNo: '',              // 저장할 때 자동 (GB + 의뢰일 연도 2자리 + 3자리)
  mode: mode === 'direct' ? 'direct' : 'factory',
  eztexNo: '',           // EZ-TEX L/D 번호 (바이어 발송만)
  buyerName: '',
  factory: '',           // 염가공처 — 바이어 시트에는 절대 안 찍힘
  requestDate: today,    // 의뢰일 (번호 연도 기준)
  factoryDue: '',        // 공장 납기 (1차 — L/D가 와야 하는 날)
  buyerDue: '',          // 바이어 납기 (바이어에게 보내기로 한 날, 선택)
  fabricId: '',          // 원단 관리 연결 (고를 때 아래 값을 복사 — 의뢰서에 적은 값이 그대로 남게)
  devRequestId: null,    // 개발 의뢰 연결 (개발 건에서 골랐을 때 — 원단 연결과 둘 중 하나만, 2026-11-24 개발 고도화 3단계)
  designSheetId: null,   // 설계서 연결 (아이템화 전 설계서에서 골랐을 때 — 의뢰만 있으면 null)
  devOrderNo: '',        // 고를 때 복사한 개발번호 (F-26D011 — 의뢰 · 설계서를 지워도 칩 · 검색에 남게)
  article: '',
  itemName: '',
  gsm: '',
  widthCut: '',
  widthFull: '',
  style: '',             // 바이어 STYLE — 공장 의뢰서에는 안 찍힘
  woolType: '',          // 'superwash' | 'regular' | 'none' | '' (아직 모름)
  woolManual: false,     // 담당자가 직접 고름 → 원단 · ITEM NAME이 바뀌어도 자동으로 안 바꿈
  lightSources: [],
  remarks: '',           // 특이사항 (공장 의뢰서에 찍힘)
  memo: '',              // 내부 메모 (어디에도 안 찍힘)
  legacy: false,         // 예전 'Lab-Dip 발송' 기록에서 옴
  legacyDone: false,     // 예전 기록을 '완료'로 보관 중 ([컨펌대기로] 누르면 false)
  sampleUses: [],        // 시료 투입 YD (1차 · 2차 … — 시료 재고에서 자동으로 빠짐, 2026-12-24)
  colors: [makeColor()],
});

// ── 읽기 (저장된 문서 → 화면 모양) ─────────────────────────────
const normalizeRound = (r, i) => {
  const startIdx = clampInt(r?.startIdx, 0, 25, 0);
  return {
    ...makeRound(i + 1),
    ...(r || {}),
    no: i + 1,
    letters: clampInt(r?.letters, 1, 26 - startIdx, LD_LETTERS_DEFAULT),
    startIdx,
    result: r?.result === 'confirm' || r?.result === 'reject' ? r.result : '',
  };
};

//  id가 없는 옛 컬러는 자리로 이름 지음 — 읽을 때마다 같은 id라야 두 PC 합치기(mergeLabdip)가 같은 컬러로 봄
const normalizeColor = (c, i) => ({
  ...makeColor(),
  ...(c || {}),
  id: str(c?.id) || `c_${i + 1}`,
  swatch: !!c?.swatch,
  droppedAt: str(c?.droppedAt),
  rounds: (Array.isArray(c?.rounds) && c.rounds.length ? c.rounds : [{}]).map(normalizeRound),
});

/** 예전 'Lab-Dip 발송' 기록 (2026-08 ~ 10, 바이어 시트만 있던 기록) → 새 모양 */
const fromLegacy = (raw) => {
  const base = makeBlankLabdip('direct', str(raw.date) || todayLocalISO());
  const colors = (Array.isArray(raw.colors) ? raw.colors : []).map((c, i) => makeColor({
    id: str(c?.id) || `c_${i + 1}`,
    name: str(c?.name),
    comment: str(c?.comment),
    rounds: [makeRound(1, {
      factoryNo: str(c?.baseNo),
      letters: clampInt(c?.letters, 1, 26, LD_LETTERS_DEFAULT),
      receivedDate: str(raw.date),
      sentDate: str(raw.sentDate),
      sentMethod: str(raw.sentMethod),
    })],
  }));
  return {
    ...base,
    id: raw.id,
    buyerName: str(raw.buyerName),
    article: str(raw.article),
    style: str(raw.style),
    memo: str(raw.remarks),       // 예전 '특이사항'은 PDF에 안 찍히던 기록용 → 내부 메모
    legacy: true,
    legacyDone: true,             // 예전 기록은 '완료'로 보관 — 아직 회신을 기다리면 [컨펌대기로]
    colors: colors.length ? colors : [makeColor()],
    authorName: raw.authorName,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
};

/** 저장된 문서(새 모양 · 예전 기록) → 화면에서 쓰는 모양 */
export const normalizeLabdip = (raw) => {
  if (!raw) return makeBlankLabdip();
  if (!raw.schemaVersion) return fromLegacy(raw);
  const colors = (Array.isArray(raw.colors) ? raw.colors : []).map(normalizeColor);
  return {
    ...makeBlankLabdip(raw.mode),
    ...raw,
    mode: raw.mode === 'direct' ? 'direct' : 'factory',
    woolManual: !!raw.woolManual,
    lightSources: Array.isArray(raw.lightSources) ? raw.lightSources.filter(l => LIGHT_SOURCES.includes(l)) : [],
    legacy: !!raw.legacy,
    legacyDone: !!raw.legacyDone,
    sampleUses: normalizeSampleUses(raw.sampleUses),
    colors: colors.length ? colors : [makeColor()],
  };
};

// ── 컬러 상태 ─────────────────────────────────────────────────
export const currentRound = (color) => {
  const rs = color?.rounds;
  return Array.isArray(rs) && rs.length ? rs[rs.length - 1] : makeRound(1);
};
export const prevRound = (color) => {
  const rs = color?.rounds || [];
  return rs.length >= 2 ? rs[rs.length - 2] : null;
};

/** 칸이 다 빈 컬러 줄 (작성 중 새 줄) — 저장 · 상태 계산에서 뺌 */
export const isBlankColor = (c) => !str(c?.name).trim() && !str(c?.pantone).trim()
  && !(c?.rounds || []).some(r => str(r?.factoryNo).trim());
export const realColors = (ld) => (ld?.colors || []).filter(c => !isBlankColor(c));

/** 컬러의 지금 단계 — factory · arrived · reject · waiting · confirm · drop · legacy */
export const colorStage = (color, ld) => {
  if (color?.droppedAt) return 'drop';
  const r = currentRound(color);
  if (r.result === 'confirm') return 'confirm';
  if (r.result === 'reject') return 'reject';
  if (ld?.legacyDone) return 'legacy';
  if (r.sentDate) return 'waiting';
  if (r.receivedDate || str(r.factoryNo).trim()) return 'arrived';
  return 'factory';
};

/** 단계별 컬러 수 — { factory: 2, waiting: 1, … } */
export const stageCounts = (ld) => {
  const counts = {};
  realColors(ld).forEach(c => {
    const s = colorStage(c, ld);
    counts[s] = (counts[s] || 0) + 1;
  });
  return counts;
};

/** 이 의뢰가 나오는 탭 — 끝나지 않은 컬러의 탭 모두 (섞여 있으면 둘 다), 모든 컬러가 끝났으면 완료 */
export const labdipTabKeys = (ld) => {
  const stages = realColors(ld).map(c => colorStage(c, ld));
  if (!stages.length) return ['active'];
  const open = stages.filter(s => !isFinishedStage(s));
  if (!open.length) return ['done'];
  return [...new Set(open.map(s => LD_STAGES[s].tab))];
};
export const isAllDropped = (ld) => {
  const cs = realColors(ld);
  return cs.length > 0 && cs.every(c => !!c.droppedAt);
};
/** 리젝 컬러를 다시 의뢰하면 될 차수 — [2] · [2, 3] (리젝 컬러가 없으면 []) — 작성 화면 [2차 의뢰] 버튼 · 다시 의뢰 창 */
export const redipRoundNos = (ld) => [...new Set(realColors(ld)
  .filter(c => colorStage(c, ld) === 'reject')
  .map(c => (c.rounds || []).length + 1))].sort((a, b) => a - b); // withRedip이 붙이는 차수와 같은 계산

/** 차수의 의뢰일 · 공장 납기 — 1차는 의뢰(머리) 값 */
export const roundRequestDate = (round, ld) => (round?.no > 1 ? str(round.requestDate) : str(round?.requestDate) || str(ld?.requestDate));
export const roundFactoryDue = (round, ld) => (round?.no > 1 ? str(round.factoryDue) : str(round?.factoryDue) || str(ld?.factoryDue));

// ── 날짜 · 납기 ───────────────────────────────────────────────
/** from → to 며칠 ('YYYY-MM-DD' 둘 중 하나라도 없으면 null — 생산 현황과 같은 diffDaysYmd) */
export const daysFromTo = (from, to) => (isYmd(from) && isYmd(to) ? diffDaysYmd(from, to) : null);

/** 납기 배지 — { text: 'D-3' | 'D-day' | '2일 지남', tone: 'late' | 'soon' | 'ok' } (날짜가 없으면 null) */
export const dueBadge = (due, today = todayLocalISO()) => {
  const d = daysFromTo(today, due);
  if (d === null) return null;
  if (d < 0) return { text: `${-d}일 지남`, tone: 'late', days: d };
  if (d === 0) return { text: 'D-day', tone: 'soon', days: d };
  return { text: `D-${d}`, tone: d <= 2 ? 'soon' : 'ok', days: d };
};

/**
 * 의뢰 한 건의 납기 · 경과
 *  factoryDue: 공장 진행중 컬러 중 가장 이른 공장 납기
 *  buyerDue: 아직 바이어에게 안 보낸 **1차** 컬러(공장 진행중 · 도착)가 있을 때만
 *            — 의뢰 머리의 바이어 납기는 1차 약속이라 리젝 · 2차부터는 안 씀 (예전엔 2차 뒤에도 'N일 지남'이 계속 빨갛게 — 디버깅 2026-11-25)
 *  waitingSince / waitingDays: 컨펌대기 컬러 중 가장 먼저 보낸 날 · 그날부터 며칠
 *  doneDate: 컨펌 · Drop 날짜 중 가장 늦은 날
 */
export const labdipTiming = (ld, today = todayLocalISO()) => {
  const cs = realColors(ld).map(c => ({ c, s: colorStage(c, ld), r: currentRound(c) }));
  const factoryDues = cs.filter(x => x.s === 'factory').map(x => roundFactoryDue(x.r, ld)).filter(Boolean).sort();
  const notSent = cs.some(x => (x.s === 'factory' || x.s === 'arrived') && x.r.no === 1);
  const sent = cs.filter(x => x.s === 'waiting').map(x => str(x.r.sentDate)).filter(Boolean).sort();
  const ends = cs.map(x => (x.s === 'drop' ? x.c.droppedAt : x.s === 'confirm' ? x.r.resultDate : '')).filter(Boolean).sort();
  return {
    factoryDue: factoryDues[0] || '',
    buyerDue: notSent ? str(ld?.buyerDue) : '',
    waitingSince: sent[0] || '',
    waitingDays: sent[0] ? Math.max(0, daysFromTo(sent[0], today) ?? 0) : null, // 발송일을 앞날로 적어도 '보낸 지 0일'
    doneDate: ends[ends.length - 1] || '',
  };
};

// ── L/D NO. ──────────────────────────────────────────────────
const LD_NO_RE = /^GB(\d{2})(\d+)$/;
export const normalizeLdNo = (v) => str(v).trim().toUpperCase().replace(/\s+/g, '');
/** 의뢰일 → 번호 연도 2자리 ('2026-10-27' → '26', 없으면 오늘) */
export const ldYearOf = (ymd) => {
  const m = /^\d{2}(\d{2})-\d{2}-\d{2}$/.exec(str(ymd));
  return m ? m[1] : todayLocalISO().slice(2, 4);
};
/** 다음 L/D NO. — 그해 쓴 번호 중 가장 큰 번호 + 1 (26년은 22번까지 쓴 걸로 시작) */
export const nextLdNo = (labdips, requestDate) => {
  const yy = ldYearOf(requestDate);
  let max = LD_NO_USED_BEFORE[Number(yy)] || 0;
  (labdips || []).forEach(d => {
    const m = LD_NO_RE.exec(normalizeLdNo(d?.ldNo));
    if (m && m[1] === yy) max = Math.max(max, parseInt(m[2], 10));
  });
  return `GB${yy}${String(max + 1).padStart(3, '0')}`;
};
/** 같은 L/D NO.를 쓰는 다른 의뢰 (없으면 null) */
export const findLdNoOwner = (labdips, ldNo, selfId) => {
  const key = normalizeLdNo(ldNo);
  if (!key) return null;
  return (labdips || []).find(d => String(d?.id) !== String(selfId || '') && normalizeLdNo(d?.ldNo) === key) || null;
};

/** L/D NO. 끝이 차수 번호처럼 '-숫자'인지 (GB26026-2) — 차수 번호는 자동으로 붙어서 기본 번호만 넣음 */
const ROUND_SUFFIX_RE = /-\d+$/;
export const hasRoundSuffix = (ldNo) => ROUND_SUFFIX_RE.test(normalizeLdNo(ldNo));

/**
 * 넣은 L/D NO.의 문제 (없으면 null) — 작성 화면 칸 아래 빨간 글자(short) · 저장 막는 알림(text)이 같은 규칙
 *  ① 끝이 '-숫자' (새로 넣거나 바꾼 번호만 — 이미 저장된 번호는 그대로 둠) → 2차가 'GB26026-2-2'가 되고 GB26026의 2차와 헷갈려서 (디버깅 2026-11-25)
 *  ② 다른 의뢰가 쓰는 번호
 */
export const ldNoIssue = (labdips, ldNo, selfId) => {
  const key = normalizeLdNo(ldNo);
  if (!key) return null;
  const saved = selfId ? normalizeLdNo((labdips || []).find(d => String(d?.id) === String(selfId))?.ldNo) : '';
  if (key !== saved && hasRoundSuffix(key)) {
    const baseNo = key.replace(ROUND_SUFFIX_RE, '');
    return {
      kind: 'round',
      short: `'-2 · -3'은 2차 · 3차 때 자동으로 붙어요 — ${baseNo}만 넣어 주세요`,
      text: `L/D NO. 뒤 '-2 · -3'은 2차 · 3차 의뢰 때 자동으로 붙어요 — 기본 번호(${baseNo})만 넣어 주세요.`,
    };
  }
  const owner = findLdNoOwner(labdips, key, selfId);
  if (owner) {
    const who = `${owner.buyerName || '바이어 미입력'} · ${owner.article || '-'}`;
    return {
      kind: 'owner',
      short: `이미 있는 번호예요 (${who})`,
      text: `이미 있는 L/D NO.예요: ${key} (${who}). 다른 번호를 넣어 주세요.`,
    };
  }
  return null;
};

// ── 차수 L/D NO. (대표님 2026-11-25) ──────────────────────────
//  2차 의뢰부터 L/D NO. 뒤에 차수를 붙여 공장 의뢰서 · 바이어 시트 · 파일 이름 · 화면에 같이 씀
//  1차 'GB26026' (그대로 — 이미 보낸 번호와 같게) · 2차 'GB26026-2' · 3차 'GB26026-3'
//  저장하지 않고 L/D NO. + 차수로 그때그때 만듦 → L/D NO.를 고치면 뒤 번호도 같이 바뀜
/** 차수 붙은 L/D NO. (L/D NO.가 없으면 '') */
export const roundLdNo = (ldNo, roundNo) => {
  const base = normalizeLdNo(ldNo);
  if (!base) return '';
  const n = clampInt(roundNo, 1, 99, 1);
  return n > 1 ? `${base}-${n}` : base;
};
/** 인쇄 머리 L/D NO. — 컬러 차수가 모두 같으면 그 차수 번호, 섞이면 기본 번호 (컬러마다 자기 번호를 따로 찍음) */
const sheetLdNo = (ldNo, roundNos) => {
  const nos = [...new Set(roundNos)];
  return { ldNo: nos.length === 1 ? roundLdNo(ldNo, nos[0]) : normalizeLdNo(ldNo), ldNoPerRow: nos.length > 1 && !!normalizeLdNo(ldNo) };
};

// ── 원단 · 울 종류 ─────────────────────────────────────────────
const SW_RE = /(^|[^A-Z0-9])(SW|SUPER\s*WASH)(?![A-Z0-9])/i;
const WOOL_NAME_RE = /WOOL|MERINO|LAMB|울|양모/i;
const WOOL_CODE_RE = /(^|[^A-Z0-9])(W|WO)(?=[^A-Z0-9]|$)/i;  // ITEM NAME 혼용률 표기 (W/N=87/13 · W100)
const WOOL_CATEGORIES = ['소모', '방모'];

/** 원단의 원사 — [{ name, category, ratio }] (혼용률 있는 칸만) */
export const fabricYarnList = (fabric, yarnLibrary = []) => fabricYarnEntries(fabric, yarnLibrary)
  .map(e => ({ name: str(e.yarn?.name || e.tempName).trim(), category: str(e.yarn?.category), ratio: Number(e.ratio) }))
  .filter(y => y.name || y.category);

/**
 * 울 종류 자동 판단 — { type, reason }
 *  ① 원사 이름에 SW → 슈퍼워시 (대표님: '원사에 SW가 들어가면 슈퍼워시')  ② ITEM NAME에 SW → 슈퍼워시
 *  ③ 울 원사(소모 · 방모 · WOOL · MERINO)인데 SW 없음 → 레귤러 울  ④ ITEM NAME에 울(W/…)만 → 레귤러 울
 *  ⑤ 원사 · ITEM NAME은 있는데 울이 없음 → 울 없음  ⑥ 아무것도 없으면 '' (아직 모름)
 */
export const detectWoolType = ({ fabric = null, yarnLibrary = [], itemName } = {}) => {
  const yarns = fabricYarnList(fabric, yarnLibrary);
  const item = str(itemName ?? fabric?.itemName);
  const swYarn = yarns.find(y => SW_RE.test(y.name));
  if (swYarn) return { type: 'superwash', reason: `원사 '${swYarn.name}'에 SW가 있어 슈퍼워시로 체크했어요` };
  if (SW_RE.test(item)) return { type: 'superwash', reason: 'ITEM NAME에 SW가 있어 슈퍼워시로 체크했어요' };
  const woolYarn = yarns.find(y => WOOL_NAME_RE.test(y.name) || WOOL_CATEGORIES.includes(y.category));
  if (woolYarn) return { type: 'regular', reason: `원사 '${woolYarn.name || woolYarn.category}'에 SW가 없어 레귤러 울로 골랐어요 — 슈퍼워시면 바꿔 주세요` };
  if (WOOL_NAME_RE.test(item) || WOOL_CODE_RE.test(item)) return { type: 'regular', reason: 'ITEM NAME에 울(W)이 있고 SW가 없어 레귤러 울로 골랐어요 — 슈퍼워시면 바꿔 주세요' };
  if (yarns.length || item.trim()) return { type: 'none', reason: '원사 · ITEM NAME에 울이 없어요' };
  return { type: '', reason: '' };
};

/** GSM · 폭 칸 값 — 0보다 큰 숫자만 글자로, 아니면 빈칸 (원단 · 개발 건 같은 규칙) */
const positiveText = (v) => (Number(v) > 0 ? str(v) : '');

/** 원단 관리 원단 → 의뢰 칸 (고를 때 복사) — 개발 건 연결은 풂 (원단 · 개발 건 둘 중 하나만, 2026-11-24) */
export const fieldsFromFabric = (fabric) => ({
  fabricId: str(fabric?.id),
  devRequestId: null,
  designSheetId: null,
  devOrderNo: '',
  article: str(fabric?.article).trim(),
  itemName: str(fabric?.itemName).trim(),
  gsm: positiveText(fabric?.gsm),
  widthCut: positiveText(fabric?.widthCut),
  widthFull: positiveText(fabric?.widthFull),
});

/** [원단 관리에서 고르기] 목록 — L/D 작성 화면 · 시료 넣기 창 (App에서 이미 Article 순서로 정렬해 둔 목록) */
export const labdipFabricOptions = (savedFabrics) => (savedFabrics || [])
  .filter(f => str(f?.article).trim())
  .map(f => ({ id: str(f.id), name: `${f.article}${f.itemName ? ` · ${f.itemName}` : ''}` }));

// ── 개발 건 연결 (2026-11-24, 개발 고도화 3단계 — 대표님 OK) ──────────
//  L/D는 원단이 아직 개발 중일 때(Article이 생기기 전) 의뢰하는 일이 많아서 → 원단 대신 '개발 건'을 고를 수 있게
//  · 개발 건 = 개발 의뢰(Drop · 아이템화 완료 빼고) 또는 아이템화 전 설계서(Drop 빼고). 설계서가 있는 의뢰는 한 줄 (설계서 값)
//  · 고르면 ARTICLE · ITEM NAME · GSM · 폭을 복사 (원단과 같은 규칙 — 의뢰서에 적은 값이 그대로 남게) + devRequestId · designSheetId
//  · 원단을 고르면 개발 연결이 풀리고, 개발 건을 고르면 원단 연결이 풀림 (둘 중 하나만)
//  · 설계서가 그 뒤 아이템화되면(sheet.linkedFabricId) 목록 · 작성 화면 칩에 '→ PW1060'
//  · 예전 L/D (연결 칸이 없음) = 연결 안 됨
const sameId = (a, b) => !!str(a) && str(a) === str(b);
const SHEET_STAGE_TEXT = { draft: '설계서 작성', sampling: '샘플 진행', articled: '아이템화' };   // EZ-TEX 단계는 설계서 작성에 합침 (2026-11-28)
const isOpenDevSheet = (s) => !!s && s.status !== 'dropped' && s.stage !== 'articled';
const isOpenDevRequest = (d) => !!d && d.status !== 'rejected' && d.status !== 'articled';

/** 설계서의 개발 의뢰 — 설계서의 devRequestId, 없으면 의뢰의 linkedDesignSheetId (없으면 null — 자체개발) */
const devOfSheet = (sheet, devRequests = []) => {
  if (!sheet) return null;
  const list = (devRequests || []).filter(Boolean);
  return (sheet.devRequestId && list.find(d => sameId(d.id, sheet.devRequestId)))
    || list.find(d => sameId(d.linkedDesignSheetId, sheet.id)) || null;
};

/** 개발 건 한 줄의 글자 — 개발번호 · 바이어 · 품목명/원단명 · 단계 */
const devEntryOf = ({ dev = null, sheet = null }) => {
  const devNo = str(dev?.devOrderNo || sheet?.devOrderNo).trim();
  const eztex = str(sheet?.eztexOrderNo).trim();
  const buyer = str(dev?.buyerName).trim();
  const item = str(sheet?.fabricName || dev?.devItem || dev?.targetSpec?.composition).trim();
  const stageLabel = sheet
    ? (SHEET_STAGE_TEXT[sheet.stage] || '설계서')
    : `설계서 전 (${DEV_REQUEST_STATUS_LABELS[dev?.status] || '의뢰'})`;
  const head = [devNo || (sheet ? '자체개발' : '번호 없음'), eztex ? `EZ-TEX ${eztex}` : '', buyer, item || '품목명 없음'].filter(Boolean).join(' · ');
  return {
    id: sheet ? `sheet:${str(sheet.id)}` : `dev:${str(dev?.id)}`,
    kind: sheet ? 'sheet' : 'dev',
    dev, sheet, devNo, eztex, buyer, item, stageLabel, head,
    name: `${head} · ${stageLabel}`,
  };
};

// 개발번호 큰 순 (최근 의뢰가 위) → 번호 없는 건은 아래, 같으면 최근에 고친 순
const byDevNoDesc = (a, b) => {
  if (!!a.devNo !== !!b.devNo) return a.devNo ? -1 : 1;
  const c = b.devNo.localeCompare(a.devNo, 'en', { numeric: true });
  if (c) return c;
  const t = (e) => str(e.sheet?.updatedAt || e.dev?.updatedAt || e.sheet?.createdAt || e.dev?.createdAt);
  return t(b).localeCompare(t(a));
};

/**
 * 작성 화면 [개발 건에서 고르기] 목록
 *  current: { devRequestId, designSheetId, devOrderNo } — 지금 L/D에 연결된 건 (그 사이 아이템화 · Drop · 삭제돼 목록에서 빠졌으면
 *           맨 위에 '— 아이템화됨' 같은 줄로 넣어 칸에 계속 보이게, 그 줄은 다시 골라도 아무 일 없음 — closed: true)
 *  반환 { options: [{ id: 'sheet:…' | 'dev:…' | 'current:…', kind, dev, sheet, devNo, buyer, item, stageLabel, name, closed }], selectedId }
 */
export const labdipDevOptions = ({ devRequests = [], designSheets = [], current = null } = {}) => {
  const devs = (devRequests || []).filter(Boolean);
  const sheets = (designSheets || []).filter(Boolean);
  const options = [
    ...sheets.filter(isOpenDevSheet).map(sheet => devEntryOf({ sheet, dev: devOfSheet(sheet, devs) })),
    // 설계서가 있는 의뢰는 설계서 줄로만 (설계서가 아이템화됐으면 의뢰도 끝난 걸로 — 예전 '개발 확정'에 남은 의뢰)
    ...devs.filter(d => isOpenDevRequest(d) && !liveSheetOfDev(d, sheets)).map(dev => devEntryOf({ dev })),
  ].sort(byDevNoDesc);

  const sid = str(current?.designSheetId);
  const did = str(current?.devRequestId);
  if (!sid && !did) return { options, selectedId: '' };
  // 설계서로 연결 → 그 설계서 줄만 / 의뢰만 연결 → 그 의뢰 줄 (그 뒤 설계서가 생겼으면 그 설계서 줄)
  const hit = sid
    ? options.find(o => o.sheet && sameId(o.sheet.id, sid))
    : options.find(o => o.dev && sameId(o.dev.id, did));
  if (hit) return { options, selectedId: hit.id };

  const sheet = sid ? sheets.find(s => sameId(s.id, sid)) || null : null;
  const dev = (did ? devs.find(d => sameId(d.id, did)) : null) || devOfSheet(sheet, devs);
  const why = !sheet && !dev ? '찾을 수 없음'
    : (sheet?.stage === 'articled' || dev?.status === 'articled' || (dev && liveSheetOfDev(dev, sheets)?.stage === 'articled')) ? '아이템화됨'
      : (sheet?.status === 'dropped' || dev?.status === 'rejected') ? 'Drop' : '목록에 없음';
  const base = sheet || dev ? devEntryOf({ dev, sheet })
    : { kind: sid ? 'sheet' : 'dev', dev: null, sheet: null, devNo: str(current?.devOrderNo).trim(), buyer: '', item: '', stageLabel: '', head: str(current?.devOrderNo).trim() || '개발 건' };
  const closed = { ...base, id: `current:${sid || did}`, closed: true, name: `${base.head} — ${why}` };
  return { options: [closed, ...options], selectedId: closed.id };
};

/**
 * 개발 건 → 의뢰 칸 (고를 때 복사 — 원단과 같은 규칙) · 원단 연결은 풂
 *  ARTICLE = 설계서 Article → EZ-TEX O/D NO. → 개발번호 / ITEM NAME = 설계서 원단명 → 의뢰 품목명(→ 혼용률)
 *  GSM · 폭 = 설계서 원가 칸 (costInput — 의뢰만 있으면 빈칸)
 *  바이어는 여기서 안 넣음 — 작성 화면이 'L/D 바이어가 비어 있을 때만' 의뢰 바이어로 채움
 */
export const fieldsFromDev = ({ dev = null, sheet = null } = {}) => {
  const devNo = str(dev?.devOrderNo || sheet?.devOrderNo).trim();
  const ci = sheet?.costInput || {};
  return {
    fabricId: '',
    devRequestId: str(dev?.id) || null,
    designSheetId: str(sheet?.id) || null,
    devOrderNo: devNo,
    article: str(sheet?.articleNo || sheet?.eztexOrderNo || devNo).trim(),
    itemName: str(sheet?.fabricName || dev?.devItem || dev?.targetSpec?.composition).trim(),
    gsm: positiveText(ci.gsm),
    widthCut: positiveText(ci.widthCut),
    widthFull: positiveText(ci.widthFull),
  };
};

/**
 * L/D의 개발 건 연결 — 칩 · 작성 화면 안내용 (연결이 없으면 null)
 *  의뢰만 골랐는데 그 뒤 설계서가 생겼으면 그 설계서, 설계서만 있으면 그 설계서의 의뢰도 같이 찾음
 *  반환 {
 *    dev, sheet, fabric,       // 지금 찾은 문서 (없으면 null)
 *    devNo, label, title,      // 'F-26D011' · '개발 F-26D011' · 마우스를 올리면 보이는 글자
 *    buyer, stageLabel,        // 의뢰 바이어 · '샘플 진행' | '설계서 전 (분석 중)' | '아이템화' | 'Drop' | '찾을 수 없음'
 *    articled, articledArticle, // 설계서가 그 뒤 아이템화됐는지 (sheet.linkedFabricId) · 그 Article ('PW1060')
 *    dropped, missing,         // 의뢰 · 설계서 Drop / 둘 다 못 찾음 (지워짐)
 *    manyItems,                // 의뢰로만 이었는데 의뢰에 아이템(설계서)이 여럿 — sheet 는 안 끝난 아이템 (2026-12-18)
 *  }
 */
export const labdipDevLink = (ld, { devRequests = [], designSheets = [], savedFabrics = [] } = {}) => {
  const did = str(ld?.devRequestId);
  const sid = str(ld?.designSheetId);
  if (!did && !sid) return null;
  const devs = (devRequests || []).filter(Boolean);
  const sheets = (designSheets || []).filter(Boolean);
  let dev = did ? devs.find(d => sameId(d.id, did)) || null : null;
  let sheet = sid ? sheets.find(s => sameId(s.id, sid)) || null : null;
  //  설계서 id 로 이었는데 그 설계서가 지워졌으면 연결이 끊긴 것 (designSheetId 가 남아 있어도)
  //  의뢰로만 이었고 살아 있는 설계서가 없으면 — Drop된 설계서라도 보여 줌 (예전엔 '설계서 전'으로 보였음, 디버깅 2026-11-24)
  //  아이템이 여럿인 의뢰는 아직 안 끝난 아이템 (첫 아이템만 아이템화됐는데 L/D가 '아이템화'로 보이지 않게 — 디버깅 2026-12-18)
  //   이때는 어느 아이템 L/D인지 모르니 [설계서 값 다시 가져오기]는 안 함 (manyItems — [개발 건에서 고르기]로 아이템을 고름)
  let manyItems = false;
  if (!sheet && dev) {
    const items = liveSheetsOfDev(dev, sheets);
    manyItems = items.length > 1;
    sheet = items.find(s => s.stage !== 'articled') || items[0]
      || sheets.find(s => sameId(s.devRequestId, dev.id) && s.status === 'dropped') || null;
  }
  if (!dev && sheet) dev = devOfSheet(sheet, devs);

  const devNo = str(dev?.devOrderNo || sheet?.devOrderNo || ld?.devOrderNo).trim();
  const fabricId = str(sheet?.linkedFabricId || dev?.articledInfo?.fabricId);
  const fabric = fabricId ? (savedFabrics || []).find(f => sameId(f?.id, fabricId)) || null : null;
  const articled = !!str(sheet?.linkedFabricId) || dev?.status === 'articled';
  const articledArticle = articled ? str(fabric?.article || sheet?.articleNo || dev?.articledInfo?.articleNo).trim().toUpperCase() : '';
  const dropped = !articled && (sheet?.status === 'dropped' || dev?.status === 'rejected');
  const missing = !dev && !sheet;
  const label = devNo ? `개발 ${devNo}`
    : sheet ? `자체개발 ${str(sheet.eztexOrderNo || sheet.fabricName).trim()}`.trim() : '개발 건';
  const stageLabel = missing ? '찾을 수 없음'
    : articled ? '아이템화' : dropped ? 'Drop' : devEntryOf({ dev, sheet }).stageLabel;
  const buyer = str(dev?.buyerName).trim();
  const item = str(sheet?.fabricName || dev?.devItem || dev?.targetSpec?.composition).trim();
  const title = [
    [label, buyer, item].filter(Boolean).join(' · '),
    missing ? '연결된 개발 의뢰 · 설계서를 찾을 수 없어요 (지워졌어요)' : `지금: ${stageLabel}${articledArticle ? ` → Article ${articledArticle}` : ''}`,
  ].join('\n');
  return { dev, sheet, fabric, devNo, label, title, buyer, stageLabel, articled, articledArticle, dropped, missing, manyItems };
};

/**
 * 연결된 설계서 값이 L/D에 적힌 값과 다른 칸 — 작성 화면 [설계서 값 다시 가져오기] (설계서 값이 빈칸인 칸은 안 건드림)
 *  반환 { fields: { article, gsm, … , designSheetId }, labels: ['ARTICLE', 'GSM'] } (다른 칸이 없으면 null)
 */
export const devRefreshFields = (ld, link) => {
  // Drop된 설계서 · 찾을 수 없는 연결에서는 다시 가져오지 않음 (디버깅 2026-11-24)
  //  의뢰로만 이은 L/D인데 의뢰에 아이템이 여럿이면 어느 아이템 값인지 몰라서 안 가져옴 (디버깅 2026-12-18 — link.manyItems)
  if (!link?.sheet || link.dropped || link.missing || link.manyItems || link.sheet.status === 'dropped') return null;
  const fresh = fieldsFromDev({ dev: link.dev, sheet: link.sheet });
  const KEYS = [['article', 'ARTICLE'], ['itemName', 'ITEM NAME'], ['gsm', 'GSM'], ['widthCut', '내폭'], ['widthFull', '외폭']];
  const same = (k) => {
    const mine = str(ld?.[k]).trim();
    if (k === 'article') return mine.toUpperCase() === fresh[k].toUpperCase();
    if (k === 'itemName') return mine === fresh[k];
    return Number(mine) === Number(fresh[k]); // GSM · 폭은 숫자로 (145 = '145.0')
  };
  const diff = KEYS.filter(([k]) => fresh[k] && !same(k));
  if (!diff.length) return null;
  return {
    fields: { ...Object.fromEntries(diff.map(([k]) => [k, fresh[k]])), designSheetId: fresh.designSheetId, devRequestId: fresh.devRequestId || str(ld?.devRequestId) || null, devOrderNo: fresh.devOrderNo || str(ld?.devOrderNo) },
    labels: diff.map(([, label]) => label),
  };
};

/**
 * (다른 화면용) 개발 건에 연결된 L/D — 개발 의뢰 id 또는 설계서 id 중 하나라도 맞으면
 *  labdips: 저장소 문서 그대로 (예전 L/D는 연결 칸이 없어서 안 나옴) / 반환: 같은 문서들 (순서 그대로)
 *  otherSheetIds: 같은 의뢰의 다른 아이템(설계서) id — 그 설계서로 이은 L/D는 뺌 (아이템이 여럿인 의뢰 — 2026-12-18.
 *   의뢰로만 이은 L/D는 아이템 줄 모두에 보임)
 */
export const labdipsOfDev = (labdips, { devRequestId, sheetId, otherSheetIds = [] } = {}) => {
  const did = str(devRequestId);
  const sid = str(sheetId);
  if (!did && !sid) return [];
  const others = (otherSheetIds || []).map(str).filter(Boolean);
  return (labdips || []).filter(d => d
    && ((did && sameId(d.devRequestId, did)) || (sid && sameId(d.designSheetId, sid)))
    && !(str(d.designSheetId) && others.some(o => sameId(d.designSheetId, o))));
};

/**
 * (다른 화면용) L/D 여러 건의 컬러 요약 — colorStage 기준
 *  total: 컬러 수 (빈 줄 빼고) · confirmed: 컨펌 · waiting: 아직 결과 전 (공장 진행중 · L/D 도착 · 컨펌대기)
 *  rejectedOrDropped: 리젝(2차 의뢰 전) + Drop · (덤) ldCount · ldNos · rejected · dropped · legacy(예전 기록) · stages(단계별 수)
 *  label: '3컬러 · 컨펌 1 · 진행 2' (0인 칸은 빼고, 리젝 · Drop은 따로 — L/D가 없으면 '')
 */
export const labdipDevSummary = (list) => {
  const lds = (list || []).filter(Boolean).map(normalizeLabdip);
  const stages = {};
  lds.forEach(ld => realColors(ld).forEach(c => {
    const s = colorStage(c, ld);
    stages[s] = (stages[s] || 0) + 1;
  }));
  const n = (k) => stages[k] || 0;
  const confirmed = n('confirm');
  const waiting = n('factory') + n('arrived') + n('waiting');
  const rejected = n('reject');
  const dropped = n('drop');
  const legacy = n('legacy');
  const total = confirmed + waiting + rejected + dropped + legacy;
  const label = total ? [
    `${total}컬러`,
    confirmed ? `컨펌 ${confirmed}` : '',
    waiting ? `진행 ${waiting}` : '',
    rejected ? `리젝 ${rejected}` : '',
    dropped ? `Drop ${dropped}` : '',
    legacy ? `예전 기록 ${legacy}` : '',
  ].filter(Boolean).join(' · ') : '';
  return {
    ldCount: lds.length,
    ldNos: lds.map(ld => normalizeLdNo(ld.ldNo)).filter(Boolean),
    total, confirmed, waiting, rejectedOrDropped: rejected + dropped, rejected, dropped, legacy, stages, label,
  };
};

const fmtNum = (v) => {
  const t = str(v).trim();
  const n = Number(t);
  if (!t) return '';
  if (!Number.isFinite(n)) return t;
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
};
/** 폭 — '53/55"' (내폭/외폭, 하나만 있으면 그 값) */
export const widthText = (ld) => {
  const cut = fmtNum(ld?.widthCut);
  const full = fmtNum(ld?.widthFull);
  if (cut && full) return `${cut}/${full}"`;
  return full ? `${full}"` : cut ? `${cut}"` : '';
};
export const gsmText = (ld) => {
  const g = fmtNum(ld?.gsm);
  return g ? `${g} g/㎡` : '';
};

// ── 저장 모양 ─────────────────────────────────────────────────
const numOrText = (v) => {
  const t = str(v).trim();
  if (!t) return '';
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : t;
};

const cleanRound = (r, i) => {
  const startIdx = clampInt(r?.startIdx, 0, 25, 0);
  const result = r?.result === 'confirm' || r?.result === 'reject' ? r.result : '';
  return {
    no: i + 1,
    requestDate: str(r?.requestDate),
    factoryDue: str(r?.factoryDue),
    requestNote: str(r?.requestNote).trim(),
    letters: clampInt(r?.letters, 1, 26 - startIdx, LD_LETTERS_DEFAULT),
    startIdx,
    factoryNo: str(r?.factoryNo).trim().toUpperCase(),
    receivedDate: str(r?.receivedDate),
    sentDate: str(r?.sentDate),
    sentMethod: str(r?.sentMethod).trim(),
    result,
    resultDate: result ? str(r?.resultDate) : '',
    confirmedLetter: result === 'confirm' ? str(r?.confirmedLetter).trim().toUpperCase() : '',
    buyerComment: str(r?.buyerComment).trim(),
  };
};

/** 저장할 모양 — 빈 컬러 줄은 빼고 글자는 다듬음 (저장 안 한 변경 비교도 이 모양으로) */
export const cleanLabdipForSave = (ld) => ({
  schemaVersion: LD_SCHEMA_VERSION,
  ldNo: normalizeLdNo(ld?.ldNo),
  mode: ld?.mode === 'direct' ? 'direct' : 'factory',
  eztexNo: str(ld?.eztexNo).trim().toUpperCase(),
  buyerName: str(ld?.buyerName).trim(),
  factory: str(ld?.factory).trim(),
  requestDate: str(ld?.requestDate),
  factoryDue: str(ld?.factoryDue),
  buyerDue: str(ld?.buyerDue),
  fabricId: str(ld?.fabricId),
  // 개발 건 연결 (2026-11-24, 개발 고도화 3단계) — 없으면 null, 개발번호 글자는 연결이 있을 때만
  devRequestId: str(ld?.devRequestId) || null,
  designSheetId: str(ld?.designSheetId) || null,
  devOrderNo: str(ld?.devRequestId) || str(ld?.designSheetId) ? str(ld?.devOrderNo).trim().toUpperCase() : '',
  article: str(ld?.article).trim().toUpperCase(),
  itemName: str(ld?.itemName).trim(),
  gsm: numOrText(ld?.gsm),
  widthCut: numOrText(ld?.widthCut),
  widthFull: numOrText(ld?.widthFull),
  style: str(ld?.style).trim(),
  woolType: woolTypeOf(ld?.woolType) ? ld.woolType : '',
  woolManual: !!ld?.woolManual,
  lightSources: LIGHT_SOURCES.filter(l => (ld?.lightSources || []).includes(l)),
  remarks: str(ld?.remarks).trim(),
  memo: str(ld?.memo).trim(),
  legacy: !!ld?.legacy,
  legacyDone: !!ld?.legacyDone,
  sampleUses: cleanSampleUses(ld?.sampleUses),
  colors: (ld?.colors || []).filter(c => !isBlankColor(c)).map(c => ({
    id: str(c.id),
    name: str(c.name).trim(),
    pantone: str(c.pantone).trim(),
    swatch: !!c.swatch,
    memo: str(c.memo).trim(),
    comment: str(c.comment).trim(),
    droppedAt: str(c.droppedAt),
    rounds: (Array.isArray(c.rounds) && c.rounds.length ? c.rounds : [makeRound(1)]).map(cleanRound),
  })),
});

// ── 두 PC가 같은 L/D를 고칠 때 (2026-12-30 — 고객 상담 mergeCounsel과 같은 규칙) ──
const ONE_BY_ONE = (keys) => keys.map(k => [k]);
// 한 번에 같이 적히는 칸: 도착(공장 번호 · 도착일 · 낱장) / 발송 / 결과
const ROUND_GROUPS = [
  ['factoryNo', 'receivedDate', 'letters', 'startIdx'], ['sentDate', 'sentMethod'], ['result', 'resultDate', 'confirmedLetter'],
  ...ONE_BY_ONE(['requestDate', 'factoryDue', 'requestNote', 'buyerComment']),
];
const COLOR_GROUPS = ONE_BY_ONE(['name', 'pantone', 'swatch', 'memo', 'comment', 'droppedAt']);
const HEAD_GROUPS = ONE_BY_ONE(['ldNo', 'mode', 'eztexNo', 'buyerName', 'factory', 'requestDate', 'factoryDue', 'buyerDue', 'style', 'lightSources', 'remarks', 'memo', 'legacy', 'legacyDone']);
const FABRIC_LINK = ['fabricId', 'devRequestId', 'designSheetId', 'article'];
const FABRIC_SPEC = [['devOrderNo'], ['itemName'], ['gsm'], ['widthCut'], ['widthFull'], ['woolType', 'woolManual']];

// 차수 — 같은 차수끼리 칸 묶음마다. 한쪽만 차수를 늘리거나(2차 의뢰) 줄였으면(되돌리기) 그쪽대로
const mergeRounds = (rounds, mine, before, stored, values) => {
  let took = false;
  let out = rounds.map((r, i) => {
    if (!before[i] || !stored[i]) return r;
    const next = { ...r };
    if (takeUntouched(next, ROUND_GROUPS, { mine: mine[i], before: before[i], stored: stored[i], values: values[i] })) took = true;
    return next;
  });
  const changedFrom = (list, from) => list.slice(from).some((r, i) => !sameValue(r, before[from + i]));
  if (mine.length === before.length && stored.length > before.length) { out = [...out, ...values.slice(before.length)]; took = true; }
  else if (mine.length === before.length && stored.length < before.length && !changedFrom(mine, stored.length)) { out = out.slice(0, stored.length); took = true; }
  else if (mine.length < before.length && changedFrom(stored, mine.length)) { out = [...out, ...values.slice(mine.length)]; took = true; } // 여기서 지운 차수에 다른 쪽이 기록을 넣었음
  return { rounds: out, took };
};

// 시료 투입 줄 — 줄마다 YD · 날짜를 봄 (넣은 시각 · 담당자는 저장할 때 붙는 값이라 비교 안 함)
//  · 2차부터의 줄은 그때 의뢰한 컬러 · 차수에 딸림 → 합친 차수를 따라감: 되돌린 차수가 다른 쪽 기록 때문에 남으면 시료도 남고, 없어지면 시료도 돌아옴
//  · 같은 컬러의 같은 차수는 시료 줄 하나에만 (두 번 빠지지 않게) — 두 쪽이 따로 의뢰했으면 이 화면 것, 되돌렸다 다시 의뢰했으면 새 줄
//  m · before · s: 저장할 모양(cleanLabdipForSave) · onScreen: 화면에 적힌 줄 (적는 중인 글자는 그대로 둠) · colors: 합친 컬러
const USE_GROUPS = ONE_BY_ONE(['yd', 'date']);
const roundKeysOf = (colors) => new Set((colors || []).flatMap(c => (c.rounds || []).map((_, i) => `${str(c.id)}:${i + 1}`)));
const mergeSampleUses = (onScreen, m, before, s, colors) => {
  const byId = (ld) => new Map((ld?.sampleUses || []).map(u => [u.id, u]));
  const [mById, bById, sById] = [m, before, s].map(byId);
  const [mRounds, sRounds, alive] = [m.colors, s.colors, colors].map(roundKeysOf);
  const keyOf = (c) => `${c.id}:${c.no}`;
  const newKeys = (ld) => new Set(ld.sampleUses.filter(u => !bById.has(u.id)).flatMap(u => u.colors.map(keyOf)));   // 그쪽이 새로 의뢰한 컬러 · 차수
  const [newHere, newThere] = [m, s].map(newKeys);
  const moved = (c) => newHere.has(keyOf(c)) || newThere.has(keyOf(c));                              // 새 줄로 옮겨 감 — 예전 줄에서는 뺌
  const has = (use, c) => use.colors.some(x => keyOf(x) === keyOf(c));
  // 줄이 없는 까닭 — 그쪽이 그 차수를 되돌렸음 (되돌리고 다시 의뢰한 것도), 아니면 YD를 지움
  const stepped = (use, rounds, news) => use.colors.length > 0 && use.colors.every(c => !rounds.has(keyOf(c)) || news.has(keyOf(c)));
  const withColors = (use, ok) => { const left = use.colors.filter(ok); return use.colors.length && !left.length ? null : { ...use, colors: left }; };
  const onlyAlive = (use) => withColors(use, c => alive.has(keyOf(c)) && !moved(c));
  let took = false;
  const both = (use, mu, bu, su) => {
    const next = { ...use };
    if (takeUntouched(next, USE_GROUPS, { mine: mu, before: bu, stored: su, values: su })) took = true;
    const all = [...mu.colors, ...su.colors.filter(c => !has(mu, c)), ...(bu?.colors || []).filter(c => !has(mu, c) && !has(su, c))];
    next.colors = all.filter(c => !bu || (!moved(c) && (!has(bu, c) || (has(mu, c) && has(su, c)) || alive.has(keyOf(c)))));
    if (!sameValue(next.colors, mu.colors)) took = true;
    return all.length && !next.colors.length ? [] : [next];
  };
  const uses = (onScreen || []).flatMap(use => {
    const [mu, bu, su] = [mById.get(use.id), bById.get(use.id), sById.get(use.id)];
    if (!mu) {                                                    // 빈칸 (여기서 지움 · 적는 중) — 처음부터 빈칸이었는데 다른 쪽이 적었으면 그 값
      if (su && !bu && !sampleYdIssue(use.yd)) { took = true; return [su]; }
      const blank = onlyAlive(use);                               // 되돌렸거나 새 줄로 옮겨 간 차수는 빈칸 줄에서도 뺌 — 나중에 YD를 적으면 같은 시료가 두 번 빠지지 않게
      if (blank?.colors.length !== use.colors.length) took = true;
      return blank ? [blank] : [];
    }
    if (su) return both(use, mu, bu, su);
    if (!bu) return [use];                                        // 여기서 새로 넣음
    const edited = USE_GROUPS.flat().some(k => !sameValue(mu[k], bu[k]));
    const left = stepped(bu, sRounds, newThere) ? onlyAlive(use) : edited ? withColors(use, c => !moved(c)) : null;
    if (!left || left.colors.length !== use.colors.length) took = true;
    return left ? [left] : [];                                    // 다른 쪽이 지움 — 여기서 YD를 고쳤거나 차수가 살아 있으면 남김
  });
  const shown = new Set((onScreen || []).map(u => u.id));
  s.sampleUses.filter(su => !shown.has(su.id)).forEach(su => {
    const bu = bById.get(su.id);
    const left = !bu ? withColors(su, c => !newHere.has(keyOf(c)))   // 다른 쪽이 새로 넣음
      : stepped(bu, mRounds, newHere) ? onlyAlive(su) : null;        // 여기서 되돌렸는데 다른 쪽이 그 차수에 기록을 넣음 (여기서 YD를 지운 줄은 그대로 지움)
    if (left) { uses.push(left); took = true; }
  });
  // 1차 줄은 늘 맨 앞 (withSampleYd와 같은 순서)
  return { uses: [...uses.filter(u => u.id === FIRST_SAMPLE_USE_ID), ...uses.filter(u => u.id !== FIRST_SAMPLE_USE_ID)], took };
};

/**
 * 이 화면에서 안 고친 칸은 저장소 값(다른 PC가 그 사이 고친 것) 그대로 — 컬러마다 · 차수마다 · 시료 투입 줄마다 봄
 *  (한 사람은 NAVY 도착, 다른 사람은 BEIGE 결과를 넣어도 둘 다 남음)
 *  같은 칸을 둘 다 고쳤으면 나중에 저장한 쪽 · 한쪽이 지우고 다른 쪽이 고친 컬러는 남김 (진행 기록이 말없이 사라지지 않게)
 *  원단 · 개발 건이 서로 다르면 원단 칸(ARTICLE · GSM · 폭 · 울 종류)은 통째로 한쪽 것
 * @param mine 이 화면의 L/D (빈 컬러 줄은 그대로 둠)  @param before 불러왔을 때 모양 (cleanLabdipForSave)  @param stored 저장소 L/D (normalize한 것)
 * @returns {{ ld, took: boolean }} took = 다른 쪽 값을 받은 칸이 있음
 */
export const mergeLabdip = (mine, before, stored) => {
  const m = cleanLabdipForSave(mine);
  const s = cleanLabdipForSave(stored);
  const ld = { ...mine };
  const sameFabric = FABRIC_LINK.every(k => sameValue(m[k], s[k]));
  const fabric = sameFabric ? FABRIC_SPEC : [[...FABRIC_LINK, ...FABRIC_SPEC.flat()]];
  let took = takeUntouched(ld, [...HEAD_GROUPS, ...fabric], { mine: m, before, stored: s, values: stored });

  const byId = (colors) => new Map((colors || []).map(c => [str(c.id), c]));
  const [mById, bById, sById, storedById] = [m.colors, before?.colors, s.colors, stored.colors].map(byId);
  const onScreen = byId(mine.colors);
  const fromStored = (id) => { took = true; return storedById.get(id); };
  const colors = (mine.colors || []).flatMap(c => {
    const id = str(c.id);
    const [mc, bc, sc] = [mById.get(id), bById.get(id), sById.get(id)];
    if (!bc) return [c];                                                      // 여기서 새로 넣은 컬러 · 빈 줄
    if (!sc) { if (!mc || !sameValue(mc, bc)) return [c]; took = true; return []; }   // 다른 쪽이 지움 — 여기서 고쳤으면 남김
    if (!mc) return [sameValue(sc, bc) ? c : fromStored(id)];                 // 여기서 비움
    const next = { ...c };
    if (takeUntouched(next, COLOR_GROUPS, { mine: mc, before: bc, stored: sc, values: storedById.get(id) })) took = true;
    const merged = mergeRounds(Array.isArray(c.rounds) && c.rounds.length ? c.rounds : [makeRound(1)], mc.rounds, bc.rounds, sc.rounds, storedById.get(id).rounds);
    if (merged.took) { next.rounds = merged.rounds; took = true; }
    return [next];
  });
  // 여기 없는 컬러 — 다른 쪽이 새로 넣었거나, 여기서 뺀 사이 다른 쪽이 고친 것
  s.colors.forEach(sc => {
    if (!onScreen.has(sc.id) && !sameValue(sc, bById.get(sc.id))) colors.push(fromStored(sc.id));
  });
  // 두 쪽이 서로 다른 컬러를 빼서 하나도 안 남으면 이 화면의 컬러로 (컬러가 0개면 저장이 막힘)
  const keepMine = m.colors.length > 0 && colors.every(isBlankColor);
  const merged = keepMine ? mine.colors : colors;
  const samples = mergeSampleUses(mine.sampleUses, m, before, s, merged);
  if (samples.took) { ld.sampleUses = samples.uses; took = true; }
  return { ld: { ...ld, colors: merged }, took };
};

/** 저장 전 확인 — 문제가 있으면 알림 글자, 없으면 '' */
export const validateLabdip = (clean, { labdips = [], selfId = '' } = {}) => {
  if (!clean.buyerName) return '바이어(거래처)를 골라 주세요.';
  if (!clean.colors.length) return '컬러를 하나 이상 넣어 주세요. (컬러명 또는 PANTONE)';
  const ldNoProblem = ldNoIssue(labdips, clean.ldNo, selfId);
  if (ldNoProblem) return ldNoProblem.text;
  // [기록]에서 결과를 '컨펌'으로 고칠 때도 낱장은 꼭 (벌크 염색 기준이라 — 결과 넣기 창과 같은 규칙)
  const noLetter = clean.colors.filter(c => c.rounds.some(r => r.result === 'confirm' && !r.confirmedLetter));
  if (noLetter.length) return `컨펌한 낱장을 골라 주세요 — ${noLetter.map(c => c.name || c.pantone).join(', ')} (컬러 칸 [기록])`;
  return '';
};

/** 새 L/D 문서 id — L/D NO.로 만들어서, 두 PC가 같은 번호로 동시에 만들면 저장소에서 막힘 (createDocument) */
export const ldDocId = (ldNo) => `labdip_${normalizeLdNo(ldNo).replace(/[^A-Z0-9_-]/g, '_')}`;

// ── 진행 (도착 · 발송 · 결과 · 2차 의뢰 · Drop · 되돌리기) — 새 모양을 돌려줌 ──
const patchCurrentRound = (c, fields) => {
  const rs = Array.isArray(c.rounds) && c.rounds.length ? [...c.rounds] : [makeRound(1)];
  rs[rs.length - 1] = { ...rs[rs.length - 1], ...fields };
  return { ...c, rounds: rs };
};
const mapById = (ld, entries, fn) => {
  const byId = new Map((entries || []).map(e => [e.colorId, e]));
  return { ...ld, colors: (ld.colors || []).map(c => (byId.has(c.id) ? fn(c, byId.get(c.id)) : c)) };
};

/** 2차부터 도착할 때 첫 낱장 — 앞 차수와 같은 공장 번호면 글자를 이어서 (1차 A~C → 2차 D), 번호가 다르면 A */
export const arrivalStartIdx = (color, factoryNo) => {
  const prev = prevRound(color);
  if (!prev) return 0;
  const same = normalizeLdNo(prev.factoryNo) && normalizeLdNo(prev.factoryNo) === normalizeLdNo(factoryNo);
  return same ? Math.min(25, clampInt(prev.startIdx, 0, 25, 0) + clampInt(prev.letters, 1, 26, 1)) : 0;
};

/** L/D 도착 — entries: [{ colorId, factoryNo, letters, startIdx }] */
export const withArrival = (ld, entries, date) => mapById(ld, entries, (c, e) => patchCurrentRound(c, {
  factoryNo: str(e.factoryNo).trim().toUpperCase(),
  letters: clampInt(e.letters, 1, 26, LD_LETTERS_DEFAULT),
  startIdx: clampInt(e.startIdx, 0, 25, 0),
  receivedDate: date,
}));

/** 바이어 발송 — 고른 컬러의 지금 차수에 발송일 · 방법 */
export const withSend = (ld, colorIds, date, method) => mapById(ld, (colorIds || []).map(colorId => ({ colorId })),
  c => patchCurrentRound(c, { sentDate: date, sentMethod: str(method).trim() }));

/** 바이어 결과 — entries: [{ colorId, result: 'confirm' | 'reject' | 'drop', letter, comment }] */
export const withResults = (ld, entries, date) => mapById(ld, entries, (c, e) => {
  const comment = str(e.comment).trim();
  if (e.result === 'drop') return { ...patchCurrentRound(c, comment ? { buyerComment: comment } : {}), droppedAt: date };
  return patchCurrentRound(c, {
    result: e.result,
    resultDate: date,
    confirmedLetter: e.result === 'confirm' ? str(e.letter).toUpperCase() : '',
    buyerComment: comment,
  });
});

/** 다음 차수 의뢰 (리젝 → 2차) — entries: [{ colorId, requestNote, letters }], sampleYd: 이번에 넣는 시료 (컬러 합계, 없으면 빈칸) */
export const withRedip = (ld, entries, { requestDate, factoryDue, sampleYd = '' }) => {
  const next = mapById(ld, entries, (c, e) => ({
    ...c,
    rounds: [...(c.rounds || []), makeRound((c.rounds || []).length + 1, {
      requestDate,
      factoryDue,
      requestNote: str(e.requestNote).trim(),
      letters: clampInt(e.letters, 1, 26, LD_LETTERS_DEFAULT),
    })],
  }));
  const picked = new Set((entries || []).map(e => e.colorId));
  const colors = next.colors.filter(c => picked.has(c.id)).map(c => ({ id: c.id, no: c.rounds.length }));
  return withExtraSampleUse(next, sampleYd, { date: requestDate, colors });
};

/** 컬러 Drop (바이어가 이 컬러를 안 하기로) */
export const withColorDrop = (ld, colorId, date) => mapById(ld, [{ colorId }], c => ({ ...c, droppedAt: date }));
/** 아직 안 끝난 컬러 모두 Drop (의뢰를 그만둠) */
export const withDropOpen = (ld, date) => ({
  ...ld,
  colors: (ld.colors || []).map(c => (!isBlankColor(c) && !isFinishedStage(colorStage(c, ld)) ? { ...c, droppedAt: date } : c)),
});
/** Drop한 컬러 모두 되돌리기 */
export const withRestoreDropped = (ld) => ({ ...ld, colors: (ld.colors || []).map(c => (c.droppedAt ? { ...c, droppedAt: '' } : c)) });
/** 예전 기록을 다시 진행 — 보낸 컬러는 컨펌대기로 */
export const withLegacyReopen = (ld) => ({ ...ld, legacyDone: false });

/** 한 단계 되돌리기 — 무엇이 되돌려지는지 (되돌릴 게 없으면 '') */
export const stepBackText = (color, ld) => {
  const r = currentRound(color);
  switch (colorStage(color, ld)) {
    case 'drop': return 'Drop을 풀어요';
    case 'confirm': return `컨펌 결과(${r.confirmedLetter || '-'})를 지우고 컨펌대기로 되돌려요`;
    case 'reject': return '리젝 결과를 지우고 컨펌대기로 되돌려요';
    case 'waiting': return '바이어 발송 기록을 지우고 L/D 도착(발송 전)으로 되돌려요';
    case 'arrived': return `L/D 도착(공장 번호 ${r.factoryNo || '없음'})을 지우고 공장 진행중으로 되돌려요`;
    case 'factory': {
      if (r.no <= 1) return '';
      // 그때 넣은 시료도 같이 없던 일로 (같이 의뢰한 다른 컬러가 남아 있으면 시료는 그대로)
      const back = Math.round((sampleUsedYd(ld) - sampleUsedYd({ sampleUses: sampleUsesWithoutRound(ld, color.id, r.no) })) * 100) / 100;
      return `${r.no}차 의뢰를 지우고 ${r.no - 1}차 리젝으로 되돌려요${back > 0 ? ` (시료 투입 ${back} YD도 지워요)` : ''}`;
    }
    default: return '';
  }
};
export const withStepBack = (ld, colorId) => {
  const target = (ld.colors || []).find(c => c.id === colorId);
  const undoRound = target && colorStage(target, ld) === 'factory' ? currentRound(target).no : 0;
  const next = mapById(ld, [{ colorId }], c => {
    switch (colorStage(c, ld)) {
      case 'drop': return { ...c, droppedAt: '' };
      case 'confirm':
      case 'reject': return patchCurrentRound(c, { result: '', resultDate: '', confirmedLetter: '' });
      case 'waiting': return patchCurrentRound(c, { sentDate: '', sentMethod: '' });
      case 'arrived': return patchCurrentRound(c, { receivedDate: '', factoryNo: '' });
      case 'factory': return (c.rounds || []).length > 1 ? { ...c, rounds: c.rounds.slice(0, -1) } : c;
      default: return c;
    }
  });
  return undoRound > 1 ? { ...next, sampleUses: sampleUsesWithoutRound(ld, colorId, undoRound) } : next;
};

/** 복제 — 같은 바이어 · 원단 · 컬러로 새 의뢰 (번호 · 진행 기록은 빼고 1차부터) */
export const duplicateLabdip = (src, today = todayLocalISO()) => {
  const ld = normalizeLabdip(src);
  const colors = realColors(ld).map(c => makeColor({
    name: c.name, pantone: c.pantone, swatch: c.swatch, memo: c.memo, comment: c.comment,
    rounds: [makeRound(1, { letters: (c.rounds || [])[0]?.letters || LD_LETTERS_DEFAULT })],
  }));
  return {
    ...makeBlankLabdip(ld.mode, today),
    buyerName: ld.buyerName,
    factory: ld.factory,
    fabricId: ld.fabricId,
    devRequestId: ld.devRequestId || null,   // 개발 건 연결도 같이 (2026-11-24)
    designSheetId: ld.designSheetId || null,
    devOrderNo: ld.devOrderNo || '',
    article: ld.article,
    itemName: ld.itemName,
    gsm: ld.gsm,
    widthCut: ld.widthCut,
    widthFull: ld.widthFull,
    style: ld.style,
    woolType: ld.woolType,
    woolManual: ld.woolManual,
    lightSources: [...(ld.lightSources || [])],
    remarks: ld.remarks,
    colors: colors.length ? colors : [makeColor()],
  };
};

// ── 인쇄 모양 ─────────────────────────────────────────────────
const pickColors = (ld, colorIds) => {
  const ids = colorIds ? new Set(colorIds) : null;
  return realColors(ld).filter(c => !c.droppedAt && (!ids || ids.has(c.id)));
};

/**
 * 바이어 시트 (A4) — 공장 칸은 아예 없음 (바이어에게 공장을 밝히지 않음)
 *  L/D NO.는 차수 번호 (2차 'GB26026-2') — 차수가 섞이면 머리는 'GB26026', 컬러마다 자기 번호 (ldNoPerRow)
 */
export const buildBuyerSheet = (ld, colorIds, date) => {
  const rows = pickColors(ld, colorIds).map(c => {
    const r = currentRound(c);
    return {
      id: c.id, name: str(c.name).trim(), comment: str(c.comment).trim(), factoryNo: str(r.factoryNo).trim(), letters: roundLetters(r),
      roundNo: r.no, ldNo: roundLdNo(ld?.ldNo, r.no),
    };
  });
  return {
    kind: 'buyer',
    ...sheetLdNo(ld?.ldNo, rows.map(r => r.roundNo)),
    buyerName: str(ld?.buyerName).trim(),
    date: date || todayLocalISO(),
    article: str(ld?.article).trim(),
    style: str(ld?.style).trim(),
    rows,
  };
};

/**
 * 바이어 시트 다시 인쇄 (머리 [바이어 시트]) — 공장 번호가 있는 컬러 모두 (보낸 · 컨펌 · 예전 기록 포함, Drop 빼고)
 *  DATE = 그 컬러들 중 가장 늦은 발송일 (아직 안 보냈으면 오늘)
 */
export const buyerReprint = (ld, today = todayLocalISO()) => {
  const colors = pickColors(ld, null).filter(c => str(currentRound(c).factoryNo).trim());
  const sent = colors.map(c => str(currentRound(c).sentDate)).filter(Boolean).sort();
  return { colorIds: colors.map(c => c.id), date: sent[sent.length - 1] || today };
};

/** 공장 의뢰서에 넣을 컬러 — 지금 공장 진행중인 컬러, 없으면 Drop 안 한 컬러 모두 (다시 인쇄) */
export const factoryPrintColorIds = (ld) => {
  const pending = realColors(ld).filter(c => colorStage(c, ld) === 'factory').map(c => c.id);
  return pending.length ? pending : pickColors(ld, null).map(c => c.id);
};

/**
 * 공장 의뢰서 (A4) — 바이어 · STYLE은 안 찍음
 *  L/D NO.는 차수 번호 (2차 'GB26026-2') — 차수가 섞이면 머리는 'GB26026', 컬러마다 자기 번호 (ldNoPerRow)
 */
export const buildFactorySheet = (ld, colorIds, { author = '' } = {}) => {
  const rows = pickColors(ld, colorIds).map((c, i) => {
    const r = currentRound(c);
    const prev = prevRound(c);
    return {
      id: c.id,
      no: i + 1,
      name: str(c.name).trim(),
      pantone: str(c.pantone).trim(),
      swatch: !!c.swatch,
      memo: str(c.memo).trim(),
      letters: r.letters,
      roundNo: r.no,
      ldNo: roundLdNo(ld?.ldNo, r.no),
      requestDate: roundRequestDate(r, ld),
      due: roundFactoryDue(r, ld),
      requestNote: str(r.requestNote).trim(),
      prev: prev ? { no: prev.no, factoryNo: str(prev.factoryNo).trim(), range: letterRangeText(prev), comment: str(prev.buyerComment).trim() } : null,
    };
  });
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const dues = uniq(rows.map(r => r.due));
  const reqDates = uniq(rows.map(r => r.requestDate));
  const roundNos = uniq(rows.map(r => r.roundNo));
  const wool = woolTypeOf(ld?.woolType);
  return {
    kind: 'factory',
    ...sheetLdNo(ld?.ldNo, rows.map(r => r.roundNo)),
    factory: str(ld?.factory).trim(),
    author: str(author).trim(),
    requestDate: reqDates.length === 1 ? reqDates[0] : str(ld?.requestDate),
    due: dues.length === 1 ? dues[0] : '',
    duePerRow: dues.length > 1,
    roundLabel: roundNos.length === 1 ? `${roundNos[0]}차` : '컬러마다 다름',
    article: str(ld?.article).trim(),
    itemName: str(ld?.itemName).trim(),
    wool: wool?.sheet || '',
    gsm: gsmText(ld),
    width: widthText(ld),
    lightSources: (ld?.lightSources || []).join(' · '),
    remarks: str(ld?.remarks).trim(),
    rows,
  };
};

/** 검색용 글자 (대문자) — 2차부터는 차수 번호(GB26026-2)도 넣음 */
export const labdipSearchText = (ld) => [
  ld?.ldNo, ld?.buyerName, ld?.article, ld?.itemName, ld?.factory, ld?.style, ld?.eztexNo, ld?.remarks, ld?.memo, ld?.devOrderNo,
  ...(ld?.colors || []).flatMap(c => [
    c.name, c.pantone,
    ...(c.rounds || []).flatMap((r, i) => [r.factoryNo, i > 0 ? roundLdNo(ld?.ldNo, i + 1) : '']),
  ]),
].map(str).join(' ').toUpperCase();
