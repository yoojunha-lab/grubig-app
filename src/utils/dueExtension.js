// ============================================================
// 연장 (사유) — 대시보드 [연장] (대표님 요청 2026-12-20 '늦었으면 사유를 쓰고 연장시킬 수 있게')
// ------------------------------------------------------------
//  늦은 줄(예상 종료일 · 입고 예정일 · 공장 납기 …이 지남)에서 새 날짜 + 사유를 적고 미룸
//  · 실제 날짜 칸을 바꿈 (공정 예상 종료일은 applyStepPatch 가 예전 날짜를 endHistory 에 남김 — 현황표 '최초 예상')
//  · 연장 기록 한 건 = { id, target, label, from, to, reason, by, at } — 문서마다 목록 하나에 쌓음
//     오더: order.extensions / L/D: ld.dueExtensions / 비축사: stock.expectHistory (stockYarnModel)
//  · 변경 이력에도 '연장 사유: …'가 남음 (부르는 쪽이 updateOrder note 로)
//  · 개발/설계 현황 납기 연장(devFlowModel · DevExtendDueModal)과 같은 규칙 — 새 날짜는 지금 날짜보다 늦고 오늘 이후,
//    기록 한 줄 글자는 devFlowModel.extensionLine (같은 모양)
// ============================================================
import {
  applyStepPatch, applyOrderField, getStepEnd, getLotRounds, applyShipOuts,
} from './orderModel';
import { currentRound, roundFactoryDue, realColors, colorStage, normalizeLdNo, roundLdNo } from './labdipModel';
import { TEST_TRACK_KEYS } from '../constants/production';

const str = (v) => (v === null || v === undefined ? '' : String(v));
const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// 생산 쪽 빠른 사유 (개발 쪽 EXTEND_REASON_PRESETS 와 겹치는 건 같은 글자)
export const PROD_EXTEND_REASONS = ['원사 입고 지연', '편직 지연', '기계 고장', '염색·가공 지연', '재가공', '바이어 회신 대기', '공장 사정'];

/** [연장] 전 확인 — 틀리면 알림 글자 (devFlowModel.extendDueError 와 같은 규칙 · '납기' 대신 그 칸 이름) */
export const extendDateError = ({ from, to, reason, today, word = '날짜' }) => {
  const next = str(to);
  if (!next) return `새 ${word}를 골라 주세요.`;
  if (str(from) && next <= str(from)) return `새 ${word}는 지금 ${word}(${str(from)})보다 늦어야 해요.`;
  if (today && next < today) return `새 ${word}가 오늘보다 앞이에요 — 오늘 이후로 골라 주세요.`;
  if (str(reason).trim().length < 2) return '연장 사유를 적어 주세요.';
  return '';
};

// ── 오더 연장 대상 ──
//  { kind: 'yarn', yarnId } 사종 입고 예정일 · { kind: 'step', key } 공정 예상 종료일 · { kind: 'lot', colorId, lotId } LOT 완료예정 ·
//  { kind: 'round', colorId, lotId, roundId } 외관검사 차수 예상 종료일 · { kind: 'test', colorId, key? } 성적서 발행 예정
//   (key 없음 = KC 줄 testReport — 예전 기록 그대로 · key 'testReportGb' = GB 줄, 2026-12-20 엑셀 정리표 2차) ·
//  { kind: 'ship', colorId } 출고 예정일(아직 안 나간 출고 줄 중 가장 이른 날 — v16) · { kind: 'finalDue' } 오더 납기
export const targetKey = (t) => [t?.kind, t?.key, t?.yarnId, t?.colorId, t?.lotId, t?.roundId].filter(Boolean).join(':');

// 성적서 연장 대상의 줄 (KC · GB) — 모르는 key 는 KC
const testTrackOf = (t) => (TEST_TRACK_KEYS.includes(t?.key) ? t.key : 'testReport');

const colorOf = (order, colorId) => (order?.colors || []).find(c => c.id === colorId) || null;
const lotOf = (order, colorId, lotId) => (colorOf(order, colorId)?.lots || []).find(l => l.id === lotId) || null;

/** 대상의 지금 날짜 (없으면 '') */
export const orderTargetDate = (order, t) => {
  if (!order || !t) return '';
  switch (t.kind) {
    case 'yarn': return str((order.yarnOrders || []).find(y => y.id === t.yarnId)?.expectedDate);
    case 'step': return str(getStepEnd(order, t.key));
    case 'lot': return str(lotOf(order, t.colorId, t.lotId)?.endDate);
    case 'round': return str(getLotRounds(lotOf(order, t.colorId, t.lotId)).find(r => r.id === t.roundId)?.endDate);
    case 'test': return str(colorOf(order, t.colorId)?.[testTrackOf(t)]?.expectedDate);
    case 'ship': return str(colorOf(order, t.colorId)?.shipDate);
    case 'finalDue': return str(order.finalDueDate);
    default: return '';
  }
};

const mapColor = (order, colorId, fn) => ({
  ...order,
  colors: (order.colors || []).map(c => (c.id === colorId ? fn(c) : c)),
});
const mapLot = (order, colorId, lotId, fn) => mapColor(order, colorId, c => ({
  ...c,
  lots: (c.lots || []).map(l => (l.id === lotId ? fn(l) : l)),
}));

/** 대상 날짜를 to 로 바꾼 오더 */
export const applyOrderTargetDate = (order, t, to) => {
  if (!order || !t) return order;
  switch (t.kind) {
    case 'yarn':
      return { ...order, yarnOrders: (order.yarnOrders || []).map(y => (y.id === t.yarnId ? { ...y, expectedDate: to } : y)) };
    case 'step':
      return applyStepPatch(order, t.key, { endDate: to });
    case 'lot':
      return mapLot(order, t.colorId, t.lotId, l => ({ ...l, endDate: to }));
    case 'round':
      return mapLot(order, t.colorId, t.lotId, l => ({
        ...l,
        inspections: (l.inspections || []).map(r => (r.id === t.roundId ? { ...r, endDate: to } : r)),
      }));
    case 'test': {
      const track = testTrackOf(t);
      return mapColor(order, t.colorId, c => ({ ...c, [track]: { ...(c[track] || {}), expectedDate: to } }));
    }
    case 'ship': {
      // 아직 안 나간 출고 줄 중 가장 이른 날 (= 출고 예정일 shipDate) 을 미룸 — 출고 줄 (2026-12-20 v16)
      //  그날 예정 줄이 여럿이면 모두 (하나만 미루면 출고 예정일이 그대로라 계속 늦음 — 2026-12-20 검토)
      const color = colorOf(order, t.colorId);
      const from = str(color?.shipDate);
      const isTarget = (g) => !g.done && g.date && g.date === from;
      if (!(color?.shipOuts || []).some(isTarget)) return order;
      return applyShipOuts(order, t.colorId, color.shipOuts.map(g => (isTarget(g) ? { ...g, date: to } : g)));
    }
    case 'finalDue':
      return applyOrderField(order, 'finalDueDate', to);
    default:
      return order;
  }
};

/**
 * 오더 연장 — targets: [{ ...대상, label }] (첫 줄 = 연장 창을 연 줄)
 *  반환: 새 오더 (각 대상 날짜를 바꾸고 order.extensions 에 한 줄씩)
 */
export const applyOrderExtension = (order, { targets = [], to, reason, by = '', at = new Date().toISOString() }) => {
  if (!order || !to) return order;
  let next = order;
  const entries = [];
  targets.forEach(t => {
    const from = orderTargetDate(next, t);
    next = applyOrderTargetDate(next, t, to);
    // 날짜가 안 바뀐 대상(미룰 줄이 없음 — 예: 이미 출고한 컬러)은 기록을 남기지 않음 (2026-12-20 검토)
    if (orderTargetDate(next, t) === from) return;
    const { label = '', ...target } = t;
    entries.push({ id: newId('ext'), target, label, from, to, reason: str(reason).trim(), by, at });
  });
  return { ...next, extensions: [...(Array.isArray(order.extensions) ? order.extensions : []), ...entries] };
};

/** 이 대상의 연장 기록 (오래된 순) */
export const orderExtensionsOf = (order, t) => {
  const key = targetKey(t);
  return (Array.isArray(order?.extensions) ? order.extensions : []).filter(e => targetKey(e?.target) === key);
};

// ── L/D 연장 — 공장 진행중 컬러의 공장 납기 (지금 차수) · 바이어 납기 ──
//  기록 = ld.dueExtensions [{ id, kind: 'factory'|'buyer', colorIds, label, from, to, reason, by, at }]
//  1차 컬러는 차수 칸이 비어 있으면 의뢰 머리 공장 납기를 쓰므로(roundFactoryDue) 차수 칸에 새 날짜를 적어 둠

/** 공장 진행중 컬러 [{ color, round, due }] */
export const labdipFactoryColors = (ld) => realColors(ld)
  .filter(c => colorStage(c, ld) === 'factory')
  .map(c => { const round = currentRound(c); return { color: c, round, due: roundFactoryDue(round, ld) }; });

/**
 * L/D 연장 — colorIds: 공장 납기를 미룰 컬러 (공장 진행중만) / buyer: 바이어 납기도 같이
 *  반환: 새 L/D
 */
export const applyLabdipExtension = (ld, { colorIds = [], buyer = false, to, reason, by = '', at = new Date().toISOString() }) => {
  if (!ld || !to) return ld;
  const pick = new Set(colorIds);
  const entries = [];
  const factory = labdipFactoryColors(ld).filter(x => pick.has(x.color.id));
  let next = ld;
  if (factory.length) {
    const from = factory.map(x => x.due).filter(Boolean).sort()[0] || '';
    // 1차 공장 납기는 L/D 칸(ld.factoryDue)이 기준 — 공장에 있는 1차 컬러를 다 미루면 그 칸도 같이 미룸
    //  (공장에서 이미 온 1차 컬러는 지난 날짜를 그대로 남기려고 자기 차수에 옛 날짜를 적어 둠)
    const firstAtFactory = labdipFactoryColors(ld).filter(x => (x.round.no || 1) === 1);
    const moveMain = firstAtFactory.length > 0 && firstAtFactory.every(x => pick.has(x.color.id));
    const oldMain = str(ld.factoryDue);
    next = {
      ...next,
      ...(moveMain ? { factoryDue: to } : {}),
      colors: (next.colors || []).map(c => {
        const rs = Array.isArray(c.rounds) && c.rounds.length ? [...c.rounds] : [];
        if (!rs.length) return c;
        if (pick.has(c.id) && factory.some(x => x.color.id === c.id)) {
          rs[rs.length - 1] = { ...rs[rs.length - 1], factoryDue: to };
          return { ...c, rounds: rs };
        }
        // 기준 칸을 옮길 때 — 다른 컬러의 1차가 옛 기준 날짜를 따르고 있었으면 그 날짜를 적어 둠
        if (moveMain && oldMain && !str(rs[0].factoryDue)) {
          rs[0] = { ...rs[0], factoryDue: oldMain };
          return { ...c, rounds: rs };
        }
        return c;
      }),
    };
    const nos = [...new Set(factory.map(x => roundLdNo(ld.ldNo, x.round.no)))].filter(Boolean);
    entries.push({
      id: newId('ldx'), kind: 'factory', colorIds: factory.map(x => x.color.id),
      label: `공장 납기 ${factory.map(x => x.color.name || x.color.pantone).filter(Boolean).join(', ')}${nos.length ? ` (${nos.join(', ')})` : ''}`,
      from, to, reason: str(reason).trim(), by, at,
    });
  }
  if (buyer) {
    entries.push({ id: newId('ldx'), kind: 'buyer', colorIds: [], label: '바이어 납기', from: str(ld.buyerDue), to, reason: str(reason).trim(), by, at });
    next = { ...next, buyerDue: to };
  }
  if (!entries.length) return ld;
  return { ...next, dueExtensions: [...(Array.isArray(ld.dueExtensions) ? ld.dueExtensions : []), ...entries] };
};

/** L/D 연장 기록 (오래된 순) — kind 를 주면 그 납기만 */
export const labdipExtensionsOf = (ld, kind = null) => (Array.isArray(ld?.dueExtensions) ? ld.dueExtensions : [])
  .filter(e => e && (!kind || e.kind === kind));

/** L/D 번호 글자 (지금 차수가 하나면 -2 같은 차수 번호까지) */
export const labdipNoText = (ld, colors = realColors(ld)) => {
  const nos = [...new Set(colors.map(c => currentRound(c).no || 1))];
  const base = normalizeLdNo(ld?.ldNo);
  if (!base) return '번호 없음';
  return nos.length === 1 ? roundLdNo(base, nos[0]) : base;
};
