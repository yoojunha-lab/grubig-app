// ============================================================
// 개발/설계 현황 — 목록 한 줄의 계산 (화면과 무관한 순수 함수 · 2026-12-30 DevStatusPage 에서 모음)
//  row = { key, kind, dev, sheet, linkedDev, item?, itemsArticled?, others?, order?, state?, deadline?, done? }
//   kind 'dev'  = 의뢰만 (의뢰 접수 ~ 개발 확정 — 설계서 아직 없음)
//        'both' = 의뢰 + 설계서 (설계서 작성 — EZ-TEX 등록 전)
//        'self' = 설계서만 (자체개발 — 또는 의뢰가 Drop · 삭제된 설계서. linkedDev = 설계서가 가리키는 의뢰)
//        'prod' = 샘플 진행 (EZ-TEX 를 등록해 생산 현황 샘플 오더 order 가 생긴 설계서)
//  번호 · 품목명 · 바이어 · 단계 칸 · 연장 규칙은 devFlowModel (다른 화면과 같이 쓰는 것)
// ============================================================
import { compareArticle, formatMonthDay, todayLocalISO } from './helpers';
import {
  daysBetween, devStageMeta, dueKindOfRow, extendTargetsOf, extensionsOfRow, rowBuyerName, rowOdNo,
} from './devFlowModel';
import { labdipsOfDev } from './labdipModel';

const str = (v) => String(v ?? '').trim();

// ── 단계 고르기 칸 · [단계 안내]에 나오는 단계와 설명 ──
export const DEV_REQ_STAGES = [
  { key: 'pending', label: '의뢰 접수', dot: 'bg-amber-400', desc: '바이어 의뢰서를 받은 상태 — 아직 분석 전이에요.' },
  { key: 'analyzing', label: '분석 중', dot: 'bg-blue-400',
    desc: '맞는 원사 · 편직기 · 단가를 살펴봐요. 스와치를 받았으면 [+ 분석표]로 풀어 본 결과를 적어 두세요 (해도 되고 안 해도 돼요 · 의뢰 접수 의뢰에 저장하면 여기로).' },
  { key: 'hold', label: '대기 중', dot: 'bg-purple-400', desc: '분석을 마치고 바이어의 개발 진행 여부를 기다려요.' },
  { key: 'confirmed', label: '개발 확정', dot: 'bg-emerald-500', desc: '개발하기로 정했어요 — [설계 시작]을 눌러 설계서를 써요.' },
];
//  2026-10-10: EZ-TEX O/D NO.를 등록하면 '샘플 진행'으로 넘어가고 생산 현황(샘플)으로 → 맨 아래 '샘플 진행' 칸으로
//  2026-11-28: 'EZ-TEX O/D NO.' 단계는 설계서 작성에 합침 (대표님 결정 — 조건 없이 이름만 바뀌는 단계라 겹쳤음)
export const DESIGN_SHEET_STAGES = [
  { key: 'draft', label: '설계서 작성', dot: 'bg-slate-400',
    desc: "[설계 시작] 또는 [자체 설계서]로 스펙 · 원사 배합을 써요. EZ-TEX(그루빅 생산 ERP)에 오더를 만들면 줄의 번호 칸에 넣고 [등록] → '샘플 진행'" },
  { key: 'sampling', label: '샘플 진행', dot: 'bg-amber-400', desc: "생산 현황(샘플)에서 원사 · 편직 · 염가공을 진행해요 — 여기서는 맨 아래 '샘플 진행' 칸에서 보여요." },
  { key: 'articled', label: '아이템화', dot: 'bg-emerald-500', desc: '샘플이 끝나면 생산 현황에서 아이템화(원단 등록) — 또는 Drop' },
];

// ── 납기 · 급한 정도 ──
//  의뢰만 있는 줄 = 그 단계의 납기 (의뢰 접수 · 분석 중 = 분석 마감 / 대기 중 · 개발 확정 = 샘플 납기)
const devOnlyDeadline = (d) => (d?.status === 'pending' || d?.status === 'analyzing' ? d.targetSpec?.analysisDeadline
  : d?.status === 'hold' || d?.status === 'confirmed' ? d.targetSpec?.sampleDeadline
    : null);

/** 줄에 보이는 납기 — 샘플 진행 = 오더 · 설계서 · 의뢰 차례(sampleRowDeadline) / 설계서가 있으면 설계서 납기(없으면 의뢰 샘플 납기) / 의뢰만이면 그 단계의 납기
 *  설계서 줄은 의뢰 단계와 상관없이 늘 '샘플 납기' — Drop 복원으로 의뢰가 '의뢰 접수'인 설계서 줄이 분석 마감을 보여 주면
 *  납기 연장(샘플 납기만 바꿈)과 어긋났음 (리팩토링 2026-11-29) */
export const rowDeadline = (row) => (row.kind === 'prod' ? row.deadline
  : row.sheet ? row.sheet.deadline || row.dev?.targetSpec?.sampleDeadline
    : devOnlyDeadline(row.dev)) || null;

const urgencyOf = (deadline) => {
  const days = daysBetween(new Date(), deadline);
  if (days == null) return 'normal';
  return days < 0 ? 'overdue' : days <= 3 ? 'urgent' : 'normal';
};
/** 'overdue'(지연) · 'urgent'(임박 — 3일 안) · 'normal'. 끝난 샘플(아이템화 대기)은 세지 않음 */
export const rowUrgency = (row) => (row.done ? 'normal' : urgencyOf(rowDeadline(row)));

/** D-day 배지 — { day: 'D+3', word: '지연', cls } (좁은 화면은 day 만). 납기가 없거나 끝난 샘플이면 null */
export const rowDueBadge = (row) => {
  const days = row.done ? null : daysBetween(new Date(), rowDeadline(row));
  if (days == null) return null;
  if (days < 0) return { day: `D+${-days}`, word: '지연', cls: 'bg-red-500 text-white border-red-500' };
  if (days === 0) return { day: '오늘', word: '', cls: 'bg-red-500 text-white border-red-500' };
  if (days <= 3) return { day: `D-${days}`, word: '임박', cls: 'bg-orange-100 text-orange-800 border-orange-300' };
  return { day: `D-${days}`, word: '', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
};

/** 목록에 보이는 짧은 날짜 '12-30' (전체 날짜는 마우스를 올리거나 ▸에서) */
export const shortDay = (ymd) => (/^\d{4}-\d{2}-\d{2}/.test(str(ymd)) ? str(ymd).slice(5, 10) : str(ymd));

/** [연장]을 보일 줄 — 지연 · 임박이고, 실제로 바뀌는 곳(extendTargetsOf 의 main)의 날짜가 줄에 보이는 날짜와 같을 때 (리팩토링 2026-11-29) */
export const canExtendDue = (row) => {
  const shown = rowDeadline(row);
  if (!shown || rowUrgency(row) === 'normal') return false;
  return extendTargetsOf(row).find(t => t.main)?.from === shown;
};
/** 지금 보이는 납기(분석 마감 / 샘플 납기)의 연장 기록 */
export const rowExtensions = (row) => extensionsOfRow(row, dueKindOfRow(row));

/** ▸ 펼친 칸의 납기 — 이 개발 건에 적힌 날짜 전부 [{ label, day: '2026-12-30' }] */
export const rowDueDates = (row) => [
  { label: '분석 마감', day: str(row.dev?.targetSpec?.analysisDeadline) },
  { label: '의뢰 샘플 납기', day: str(row.dev?.targetSpec?.sampleDeadline) },
  { label: '설계서 납기', day: str(row.sheet?.deadline) },
  { label: '샘플 오더 납기', day: str(row.order?.finalDueDate) },
].filter(d => d.day);

// ── 단계에 들어온 날 ──
/** 지금 단계에 들어온 때 — 단계마다 적힌 시각, 없으면(예전 자료) 마지막으로 고친 때 */
export const rowEnteredAt = (row) => {
  const { dev, sheet, order } = row;
  if (row.kind === 'prod') return sheet.stageEnteredAt?.sampling || order?.createdAt || sheet.updatedAt || '';
  if (sheet) return sheet.stageEnteredAt?.[sheet.stage] || sheet.updatedAt || sheet.createdAt || '';
  return dev?.statusEnteredAt?.[dev.status] || dev?.updatedAt || dev?.createdAt || '';
};
/** 이 단계에 며칠째인지 (0 = 오늘). 끝난 샘플(아이템화 대기)은 세지 않음 → null */
export const rowStageDays = (row) => (row.done ? null : daysBetween(rowEnteredAt(row)));

/** ▸ 펼친 칸의 단계 기록 — 이 개발 건이 지나온 단계와 날 [{ key, label, day: '12/20' }]
 *  들어온 날 차례 — 단계를 되돌렸으면 되돌린 날 자리에. 같은 날이면 단계 차례 (설계서를 처음 저장할 때 '개발 확정'이 몇 초 늦게 적혀서) */
export const rowStageHistory = (row) => {
  const { dev, sheet } = row;
  const list = [];
  const add = (key, at) => {
    const day = formatMonthDay(at);
    if (day) list.push({ key, label: devStageMeta(key)?.label || key, day, ymd: todayLocalISO(new Date(at)) });
  };
  if (dev) {
    const at = dev.statusEnteredAt || {};
    add('pending', at.pending || dev.createdAt);
    ['analyzing', 'hold', 'confirmed'].forEach(k => add(k, at[k]));
  }
  if (sheet) {
    const at = sheet.stageEnteredAt || {};
    add('draft', at.draft || at.eztex || sheet.createdAt);
    if (row.kind === 'prod') add('sample', rowEnteredAt(row));
  }
  return list.sort((a, b) => a.ymd.localeCompare(b.ymd));
};

// ── 정렬 ──
const rowCreatedAt = (row) => row.dev?.createdAt || row.sheet?.createdAt || '';
const rowUpdatedAt = (row) => [row.dev?.updatedAt || row.dev?.createdAt, row.sheet?.updatedAt || row.sheet?.createdAt]
  .filter(Boolean).sort().pop() || '';
// 같은 의뢰의 아이템 줄은 아이템 1 · 2 차례로 (아이템이 여럿인 의뢰 — 2026-12-18)
const itemOrder = (a, b) => (a.dev && a.dev === b.dev ? (a.item?.no || 0) - (b.item?.no || 0) : 0);

export const DEV_SORTS = [
  { key: 'odno', label: 'O/D No.순 (최근 번호 위)' },
  { key: 'date', label: '최근 수정순' },
  { key: 'buyer', label: '바이어순' },
];

/** 정렬 칸대로 줄 세우기 (새 배열) — 모든 단계 칸이 같은 순서 (대표님 요청 2026-12-03 'F-26D045를 맨 위로') */
export const sortDevRows = (rows, sortBy) => {
  const sorted = [...rows];
  if (sortBy === 'odno') {
    // O/D No.(개발번호) 큰 번호가 위 — 최근 의뢰부터 (대표님 요청 2026-11-28 'F-26D016이 맨 밑으로', 예전엔 작은 번호가 위)
    //  숫자는 크기대로 비교 (Article 순서와 같은 compareArticle). 번호 없는 건(자체개발 등)은 맨 뒤, 그 안에서는 최근 순
    sorted.sort((a, b) => {
      const na = rowOdNo(a);
      const nb = rowOdNo(b);
      if (!!na !== !!nb) return na ? -1 : 1;
      if (na && nb) return compareArticle(nb, na) || itemOrder(a, b);
      return rowUpdatedAt(b).localeCompare(rowUpdatedAt(a));
    });
  } else if (sortBy === 'date') {
    sorted.sort((a, b) => rowUpdatedAt(b).localeCompare(rowUpdatedAt(a)));
  } else if (sortBy === 'buyer') {
    // 자체개발(바이어 없음)은 뒤로
    sorted.sort((a, b) => {
      const ba = rowBuyerName(a);
      const bb = rowBuyerName(b);
      if (!!ba !== !!bb) return ba ? -1 : 1;
      return ba.localeCompare(bb, 'ko') || itemOrder(a, b);
    });
  }
  return sorted;
};

// ── 찾기 · 거르기 ──
/** 검색어 — 비었으면 모두 통과 (의뢰 + 설계서 칸) */
export const rowMatchesSearch = (row, searchTerm) => {
  const q = str(searchTerm).toLowerCase();
  if (!q) return true;
  const { dev: d, sheet: s } = row;
  return [
    rowBuyerName(row), d?.devOrderNo, d?.devItem, d?.targetSpec?.composition, d?.assignee,
    s?.fabricName, s?.devOrderNo, s?.articleNo, s?.eztexOrderNo, row.order?.orderNumber,
  ].some(v => String(v || '').toLowerCase().includes(q));
};

// 담당자 거르기 (2026-11-24) — '' = 전체, '__none' = 담당자 없음 (자체개발 줄 포함)
export const NO_ASSIGNEE = '__none';
export const rowAssignee = (row) => str(row.dev?.assignee);
export const passesAssignee = (filter, row) => !filter || (filter === NO_ASSIGNEE ? !rowAssignee(row) : rowAssignee(row) === filter);

const isToday = (iso) => !!iso && daysBetween(iso) === 0;
/** 지연 · 임박 · 오늘 신규 거르기 — 'all' = 전체. '오늘 신규'는 오늘 등록한 의뢰 · 설계서 (샘플 진행 줄은 아님) */
export const passesPriority = (filter, row) => {
  if (filter === 'all') return true;
  if (filter === 'newToday') return row.kind !== 'prod' && isToday(rowCreatedAt(row));
  return rowUrgency(row) === filter;
};

// ── 줄에서 할 수 있는 일 ──
/** 설계서 줄의 [의뢰 연결] / [연결 해제]: 의뢰를 가리키지 않거나 그 의뢰가 없으면 연결, 아니면 해제 */
export const canLinkSheet = (row) => !row.sheet?.devRequestId || (!row.dev && !row.linkedDev);
/** [+ 아이템]을 보일 의뢰 — 설계서(아이템)가 이미 있고 아직 안 닫힌 의뢰 (Drop · 아이템화 완료는 안 보임) */
export const canAddItem = (row) => !!row.dev && !!row.sheet && row.dev.status !== 'rejected' && row.dev.status !== 'articled';
/** 의뢰만 있는 줄의 다음 단계 버튼 — { next, label } (개발 확정이면 [설계 시작]이라 null) */
export const nextDevStep = (status) => ({
  pending: { next: 'analyzing', label: '분석 시작' },
  analyzing: { next: 'hold', label: '분석 완료' },
  hold: { next: 'confirmed', label: '개발 확정' },
}[status] || null);

/** 줄의 L/D — 의뢰 id 또는 설계서 id 로 이어진 것. 아이템 줄은 다른 아이템 설계서로 이은 L/D 를 뺌 (2026-12-18) */
export const rowLabdips = (labdips, row) => labdipsOfDev(labdips, {
  devRequestId: row.dev?.id || row.sheet?.devRequestId || null,
  sheetId: row.sheet?.id || null,
  otherSheetIds: (row.others || []).map(o => o.sheet?.id),
});
