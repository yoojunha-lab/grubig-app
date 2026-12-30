// ============================================================
// 홈 대시보드 — 공정별 '지금 할 일' 줄 (대표님 요청 2026-12-20)
// ------------------------------------------------------------
//  '첫 화면에 생산 스케줄 — 원사 · 편직 · 염가공 · 외관검사 … 지금 진행 중인 것을 칸별로'
//  + '관리할 게 많을 때 하나씩 보기 힘들어서 한 줄에 칸 나눠서 엑셀처럼' (같은 날)
//  → 공정 칸(lane)마다 줄 하나 = 할 일 하나 (사종 한 줄 · 공정 하나 · LOT 하나 · 컬러 하나 · L/D 단계 · 비축사 하나)
//  · 오더 값은 생산 현황과 같은 함수(orderModel)로만 계산 — 현황표 · 간트와 늘 같은 답
//  · 완료 · 보류 · Drop 오더는 뺌 (보류는 개수만). '재고 사용' · '안 함'이면 그 칸은 안 나옴
//  · 늦음 = 예정일이 오늘보다 앞인데 아직 안 끝남 · 멈춤 = 다음으로 안 넘어가고 오래 머묾 (아래 STALL_DAYS)
//  · 화면은 pages/DashboardPage.jsx (줄을 거르기 · 묶기만 함)
// ============================================================
import {
  YARN_ORDER_STATUSES, PROGRESS_STATUS_OPTIONS, INSPECTION_STATUSES, TEST_REPORT_STATUSES, BRAND_CONFIRM_STATUSES,
  COLOR_STAGES, PROCESS_THEME, withSubSteps, normalizeStatus, findStatusMeta, isCustomStepKey,
  YARN_DYEING_KEY, PRESETTING_KEY, PRODUCTION_SCREENS, screenKeyOfOrder,
} from '../constants/production';
import {
  getYarnState, getYarnOrderStatus, getStepEnd, getKnittingPlan, isKnitStock, isStepSkipped, isStepUsed,
  getColorStage, getGreigeStateFor, isPieceDyed, getEffectiveInspection, applyLots,
  getRoundStatus, getRoundStatusDate, getTrackEvent, getTestLines, ppYdText, isConfirmSkipped, isDropClosed,
  getShipState, getShipBalance, describeShipBalance,
  isClosingOutstanding, getOrderTotals,
} from './orderModel';
import { diffDaysYmd, addDaysYmd, todayYmd, fmtKg, shortDate } from './orderCalculations';
import { LD_STAGES, WAITING_WARN_DAYS, realColors, colorStage, currentRound, roundFactoryDue, normalizeLabdip } from './labdipModel';
import {
  stockStatusOf, stockStatusDate, isStockOpen, isStockPartial, stockLabel, stockQtyText, stockLinksOf, stockArrivedKg,
} from './stockYarnModel';
import { orderExtensionsOf, labdipExtensionsOf } from './dueExtension';

const str = (v) => (v === null || v === undefined ? '' : String(v));

// 공정 칸 — 흐름 순서. dot · bar 색은 생산 현황 공정 색(PROCESS_THEME)과 같게 (L/D 는 공정이 아니라 따로)
export const DASH_LANES = [
  { key: 'yarn',    label: '원사',        hint: '사종 발주 · 원사염색 · 사가공 · 비축사', dot: PROCESS_THEME.yarn.dot,       bar: 'border-l-green-500' },
  { key: 'knit',    label: '편직',        hint: '편직 · 생지 출고 대기',                 dot: PROCESS_THEME.knitting.dot,   bar: 'border-l-yellow-400' },
  { key: 'labdip',  label: 'L/D',         hint: '공장 진행중 · L/D 도착 · 컨펌대기 · 리젝', dot: 'bg-rose-400',             bar: 'border-l-rose-400' },
  { key: 'dye',     label: '염가공',      hint: '선가공 · LOT · 재가공 · 후가공',          dot: PROCESS_THEME.dyeing.dot,     bar: 'border-l-orange-400' },
  { key: 'confirm', label: '컨펌·성적서', hint: '브랜드 컨펌 · 시험성적서(KC · GB) · 이화학검사 · pp sample · bulk swatch 보내기',  dot: PROCESS_THEME.confirm.dot,    bar: 'border-l-sky-400' },
  { key: 'inspect', label: '외관검사',    hint: 'LOT별 검사 (재가공은 염가공 칸)',        dot: PROCESS_THEME.inspection.dot, bar: 'border-l-violet-500' },
  { key: 'ship',    label: '출고',        hint: '출고대기',                               dot: PROCESS_THEME.ship.dot,       bar: 'border-l-blue-500' },
];

// 멈춤 기준 (대표님 OK 2026-12-20) — 이만큼 머물면 '멈춤'
export const STALL_DAYS = {
  greige: 3,                 // 편직 끝 → 생지 출고 전
  brandSent: 5,              // 브랜드 전달 → 회신 전
  shipReady: 3,              // 출고준비완료 → 출고 전
  ldWaiting: WAITING_WARN_DAYS, // L/D 바이어 발송 → 컨펌 전 (L/D 화면과 같은 7일)
};
// 편직 시작이 이만큼 남았는데 원사 입고 전이면 '원사 입고 전' 주의
export const KNIT_YARN_WARN_DAYS = 3;
// 납기 임박 (오더 납기 D-7 안 — 지난 것 포함)
export const DUE_SOON_DAYS = 7;
// '7일 안 예정' — 오늘부터 7일 뒤(D-7)까지
export const SOON_DAYS = 7;

// 거르기 칩
export const DASH_CHIPS = [
  { key: 'late',    label: '늦음',        tone: 'red',    help: '예정일이 지났는데 아직 안 끝난 줄 — [연장]으로 사유를 적고 미뤄요' },
  { key: 'stall',   label: '멈춤·주의',   tone: 'amber',  help: `생지 출고 ${STALL_DAYS.greige}일 · 브랜드 회신 ${STALL_DAYS.brandSent}일 · 출고준비완료 ${STALL_DAYS.shipReady}일 · L/D 컨펌대기 ${STALL_DAYS.ldWaiting}일 넘게 머묾, 시작일 지남, 편직 ${KNIT_YARN_WARN_DAYS}일 전 원사 입고 전` },
  { key: 'issue',   label: '불량·리젝',   tone: 'rose',   help: '문제 · 불량컨펌중 · 리젝 · 불합격' },
  { key: 'soon',    label: '7일 안 예정', tone: 'blue',   help: '오늘부터 7일 안에 끝나거나 들어올 예정' },
  { key: 'dueSoon', label: `납기 D-${DUE_SOON_DAYS}`, tone: 'violet', help: `오더 납기가 ${DUE_SOON_DAYS}일 안에 오거나 지난 오더의 줄` },
];

// 홈 위 '공정 현황' 숫자 표 줄 (칸 × 진행중 · 대기 · 늦음 — 숫자를 누르면 그 칸 · 그 줄만, 2026-12-20 두 칸 화면)
//  진행중 + 대기 = 그 칸 전체 (줄마다 waiting) · 늦음은 그 안에서 예정일이 지난 줄 (진행중 · 대기 어느 쪽이든)
export const DASH_STATE_ROWS = [
  { key: 'active',  label: '진행중', tone: 'blue',  help: '시작한 일 — 진행중 · 문제 · 발주완료 · 공장 진행중 · 컨펌대기 · 외관검사 진행중 …' },
  { key: 'waiting', label: '대기',   tone: 'slate', help: '아직 시작 안 한 일 — 발주대기 · ○○ 대기 · 생지출고대기 · 염색대기 · 성적서 의뢰 전 · 외관검사 대기 · 출고대기' },
  { key: 'late',    label: '늦음',   tone: 'red',   help: '예정일이 지났는데 아직 안 끝난 일 (진행중 · 대기 어느 쪽이든)' },
];

const kgText = (n) => (Number(n) > 0 ? `${fmtKg(n)}kg` : '');
const chip = (label, cls) => ({ label, cls });
const progressChip = (status) => {
  const opt = PROGRESS_STATUS_OPTIONS.find(o => o.key === status) || PROGRESS_STATUS_OPTIONS[0];
  return chip(opt.label, opt.cls);
};

// 추가 공정이 어느 칸에 들어가는지 — 설정의 '어디 다음에'(after)로
const LANE_BY_ANCHOR = {
  '#yarn': 'yarn', yarn_processing: 'yarn', [YARN_DYEING_KEY]: 'yarn',
  knitting: 'knit', '#greige': 'knit',
  [PRESETTING_KEY]: 'dye', '#dyeing': 'dye', finishing: 'dye',
  physical_test: 'confirm', '#confirm': 'confirm',
  '#inspection': 'inspect',
  '#ship': 'ship', '#closing': 'ship',
};
const laneOfStep = (meta, defsByKey, depth = 0) => {
  if (!meta) return 'dye';
  if (!isCustomStepKey(meta.key)) return LANE_BY_ANCHOR[meta.key] || 'dye';
  const after = meta.after;
  if (LANE_BY_ANCHOR[after]) return LANE_BY_ANCHOR[after];
  if (after && defsByKey.has(after) && depth < 8) return laneOfStep(defsByKey.get(after), defsByKey, depth + 1);
  return 'dye';
};

// ── 날짜 → 늦음 · D-n ──
const lateDaysOf = (date, today) => (date && date < today ? diffDaysYmd(date, today) : 0);
const daysTo = (date, today) => (date ? diffDaysYmd(today, date) : null);
// 앞으로 올 예정일인지 — 줄 날짜가 이미 지난 일(보낸 날 · 전달한 날 · 도착한 날 · 리젝한 날 = pastDate)이면 아님
const isUpcomingDate = (row, today) => !!row.date && row.date >= today && !row.pastDate;
// 원단명 (오더 detail · L/D ITEM NAME) — Article 과 같은 글자면 비움 (홈 article 칸 · 마우스 올림에 같은 글자가 두 번 나오지 않게)
const fabricNameOf = (name, article) => {
  const n = str(name).trim();
  return n && n.toUpperCase() !== str(article).trim().toUpperCase() ? n : '';
};
/** 줄이 어느 원단인지 한 글자 — Article, 없으면 원단명 (홈 article 칸과 같은 규칙 — 연장 창 제목) */
export const dashItemLabel = (row) => str(row?.article) || str(row?.fabricName);
// LOT 이름 — LOT 창 · 외관검사 줄이 같은 글자 (번호가 없으면 몇 번째)
const lotNameOf = (lot, index) => `LOT${lot?.no || index + 1}`;

/**
 * 오더 한 개 → 줄 목록
 *  row: { id, lane, source:'order', orderId, orderNumber, orderType, kindLabel, article, fabricName(원단명 = 오더 detail — Article 이 없으면 article 칸에), buyer, vendor, what, qty,
 *         status:{ label, cls }, edit(상태 바꾸기 — 없으면 null), date, dateLabel, late(지난 일수), stall(머문 일수 · 0),
 *         stallText, warn, issue, due, dueDays, extend(연장 대상 — 없으면 null), extCount, open:{ kind:'order', orderNumber },
 *         colorId · lotId(컬러 · LOT 줄 — 입력 창 dashboardEdit 이 씀, 후염 생지 출고는 colorId null), pastDate(날짜가 이미 지난 일) }
 */
export const orderRows = (order, { stepDefs = [], today = todayYmd() } = {}) => {
  if (!order || order.status === 'completed' || order.status === 'on_hold' || isDropClosed(order)) return [];
  const rows = [];
  const due = str(order.finalDueDate);
  const base = {
    source: 'order',
    orderId: order.id,
    orderNumber: str(order.orderNumber) || '(번호 없음)',
    orderType: order.type === 'sample' ? 'sample' : 'main',
    kindLabel: order.type === 'sample' ? '샘플' : '메인',
    article: str(order.articleNo).trim(),
    // 원단명 = 생산 현황 detail (샘플 오더는 설계서 원단명이 따라온 값) — 홈 article 칸: Article 이 없으면 이 글자 · 마우스를 올리면 같이 (대표님 요청 2026-12-21)
    fabricName: fabricNameOf(order.detail, order.articleNo),
    buyer: str(order.customer).trim(),
    due,
    dueDays: daysTo(due, today),
    open: { kind: 'order', orderNumber: str(order.orderNumber) },
  };
  const knitStock = isKnitStock(order);
  const yarn = getYarnState(order);
  const steps = order.steps || {};
  const knitStep = steps.knitting;
  const knitSt = normalizeStatus(knitStep?.status);
  const totals = getOrderTotals(order);
  const extCountOf = (target) => orderExtensionsOf(order, target).length;

  const push = (row) => {
    const late = row.late ?? lateDaysOf(row.lateDate ?? row.date, today);
    rows.push({ ...base, stall: 0, stallText: '', warn: '', issue: false, waiting: false, pastDate: false, colorId: null, lotId: null, edit: null, extend: null, extCount: 0, qty: '', vendor: '', what: '', ...row, late });
  };

  // 편직이 곧 시작인데 원사 입고 전 (원사 재고 사용 · 생지 재고는 빼고)
  const knitStart = str(knitStep?.startDate);
  const knitSoon = !knitStock && knitSt === 'pending' && !!knitStart && diffDaysYmd(today, knitStart) <= KNIT_YARN_WARN_DAYS;
  const yarnNotIn = !yarn.stock && !yarn.orderingDone;
  const knitYarnWarn = knitSoon && yarnNotIn
    ? (diffDaysYmd(today, knitStart) >= 0 ? `편직 ${diffDaysYmd(today, knitStart) === 0 ? '오늘' : `${diffDaysYmd(today, knitStart)}일 뒤`} 시작` : '편직 시작일 지남')
    : '';

  // ===== 원사 — 사종 줄 (비축사에 연결된 줄은 비축사 줄로 보여서 뺌) =====
  if (!knitStock && !yarn.stock) {
    (order.yarnOrders || []).forEach(y => {
      const status = getYarnOrderStatus(y);
      if (status === 'arrived' || status === 'stopped' || y.stockYarnId) return;
      const meta = findStatusMeta(YARN_ORDER_STATUSES, status);
      const target = { kind: 'yarn', yarnId: y.id };
      push({
        id: `${order.id}:yarn:${y.id}`, lane: 'yarn', kind: 'yarnRow',
        status: chip(meta.label, meta.cls),
        edit: { type: 'yarn', yarnId: y.id, options: YARN_ORDER_STATUSES, value: status },
        vendor: str(y.vendor), what: str(y.name) || '사종?', qty: '',
        date: str(y.expectedDate), dateLabel: '입고 예정',
        waiting: status === 'waiting', // 발주대기
        warn: knitYarnWarn,
        extend: y.expectedDate ? target : null, extCount: extCountOf(target),
      });
    });
    if (!(order.yarnOrders || []).some(y => getYarnOrderStatus(y) !== 'stopped') && knitYarnWarn) {
      push({
        id: `${order.id}:yarn:none`, lane: 'yarn', kind: 'yarnNone',
        status: chip('사종 없음', 'bg-white text-slate-500 border-slate-300 border-dashed'),
        what: '원사 사종이 아직 없어요', date: '', dateLabel: '', warn: knitYarnWarn,
      });
    }
  }

  // ===== 공정 (원사염색 · 사가공 · 편직 · 선가공 · 후가공 · 이화학검사 · 추가 공정) — 생지 재고 · [안 함]이면 없음 =====
  const flow = withSubSteps(stepDefs);
  const defsByKey = new Map(flow.map(m => [m.key, m]));
  flow.forEach(meta => {
    const key = meta.key;
    if (isStepSkipped(order, key, flow)) return;
    const step = steps[key];
    if (!isStepUsed(step)) return;
    const st = normalizeStatus(step.status);
    if (st === 'done') return;
    const lane = laneOfStep(meta, defsByKey);
    const end = str(getStepEnd(order, key));
    const start = str(step.startDate);
    const vendor = str(step.vendor);
    let what = meta.label;
    let qty = '';
    if (key === 'knitting') {
      const plan = getKnittingPlan(order);
      const machines = (step.machines || []).filter(m => m?.name || m?.dailyKg).length;
      what = ['편직', machines ? `기계 ${machines}대` : '', plan.daily ? `하루 ${fmtKg(plan.daily)}kg` : '', plan.days ? `${plan.days}일` : '']
        .filter(Boolean).join(' · ');
      qty = kgText(totals.workKg);
    }
    if (step.notes) what = `${what} · ${str(step.notes).trim()}`;
    // 시작 전인데 시작일이 지남 → 멈춤
    const startLate = st === 'pending' && start && start < today ? diffDaysYmd(start, today) : 0;
    const target = { kind: 'step', key };
    push({
      id: `${order.id}:step:${key}`, lane, kind: 'step', stepKey: key,
      status: st === 'pending' ? chip(`${meta.label} 대기`, PROGRESS_STATUS_OPTIONS[0].cls) : st === 'issue' ? chip('문제', progressChip('issue').cls) : chip(`${meta.label}중`, progressChip('in_progress').cls),
      edit: { type: 'step', key, options: PROGRESS_STATUS_OPTIONS, value: st },
      vendor, what, qty,
      date: end || (st === 'pending' ? start : ''),
      dateLabel: end ? '종료 예정' : st === 'pending' && start ? '시작 예정' : '',
      lateDate: end,
      stall: startLate, stallText: startLate ? `시작 ${startLate}일 지남` : '',
      issue: st === 'issue',
      waiting: st === 'pending', // ○○ 대기
      warn: key === 'knitting' && knitYarnWarn ? '원사 입고 전' : '',
      extend: end ? target : null, extCount: extCountOf(target),
    });
  });

  // ===== 컬러별 =====
  const colors = (order.colors || []).filter(c => str(c.name).trim() || Number(c.orderKg) > 0 || (c.lots || []).length);
  const skipConfirm = isConfirmSkipped(order);
  let pieceGreigeDone = false;
  colors.forEach((color, ci) => {
    if (color.shipDone) return;
    const stage = getColorStage(order, color);
    const cName = str(color.name).trim() || `컬러 ${ci + 1}`;
    const insp = getEffectiveInspection(order, color);

    // ── 생지 출고 대기 (편직 끝 · 생지 재고) — 후염은 오더에 한 줄 ──
    if (stage === 'greige_wait' || stage === 'greige_partial') {
      const piece = isPieceDyed(order);
      if (!(piece && pieceGreigeDone)) {
        if (piece) pieceGreigeDone = true;
        const g = getGreigeStateFor(order, color);
        const knitDone = str(knitStep?.doneDate || (knitSt === 'done' ? knitStep?.endDate : ''));
        const since = knitDone && knitDone <= today ? diffDaysYmd(knitDone, today) : 0;
        const stageMeta = COLOR_STAGES[stage];
        push({
          id: `${order.id}:greige:${piece ? 'order' : color.id}`, lane: 'knit', kind: 'greige', colorId: piece ? null : color.id,
          status: chip(stageMeta.label, stageMeta.cls),
          vendor: knitStock ? '생지 재고' : str(knitStep?.vendor),
          what: [piece ? '후염 · 오더 전체' : cName, g.partialDone ? `부분 출고 ${g.doneCount}건${g.doneKg ? ` ${fmtKg(g.doneKg)}kg` : ''}` : '', `→ ${str(order.dyeVendor) || '염색소 미정'}`]
            .filter(Boolean).join(' · '),
          qty: piece ? kgText(totals.workKg) : '',
          date: '', dateLabel: knitDone ? `편직 끝 ${shortDate(knitDone)}` : '',
          late: 0,
          stall: since >= STALL_DAYS.greige ? since : 0,
          stallText: since >= STALL_DAYS.greige ? `편직 끝 ${since}일째` : '',
          waiting: true, // 생지출고대기
        });
      }
    }

    // ── 염가공 LOT ──
    //  날짜 없는 염색대기 LOT 는 생지가 나간 뒤에만 (그 전엔 계획일 뿐 — 편직 · 생지 줄이 보임)
    //  생지가 나갔는데 날짜를 안 넣었으면 '투입일 미정'으로 보임 (예전엔 홈 어디에도 없었음 — 2026-12-20 검토)
    const lots = color.lots || [];
    const greigeOut = (() => { const g = getGreigeStateFor(order, color); return g.fullDone || g.partialDone; })();
    lots.forEach((lot, li) => {
      const st = normalizeStatus(lot.status);
      const lotName = lotNameOf(lot, li);
      const inspRow = insp.rows.find(r => r.lot.id === lot.id);
      // 재가공 중 (외관검사에서 다시 염가공소로) — 염가공 칸에
      if (inspRow?.redyeing) {
        const round = inspRow.round;
        const date = str(round?.endDate || round?.startDate);
        const target = round ? { kind: 'round', colorId: color.id, lotId: lot.id, roundId: round.id } : null;
        const status = getRoundStatus(round) || 'waiting';
        push({
          id: `${order.id}:redye:${color.id}:${lot.id}`, lane: 'dye', kind: 'redye', colorId: color.id, lotId: lot.id,
          status: chip('재가공', COLOR_STAGES.redye.cls),
          edit: round ? { type: 'round', colorId: color.id, lotId: lot.id, options: INSPECTION_STATUSES, value: status } : null,
          vendor: str(order.dyeVendor),
          what: `${cName} · ${lotName} · ${inspRow.roundNo}차 검사 전`,
          qty: kgText(lot.dyeKg),
          date, dateLabel: round?.endDate ? '검사 종료 예정' : round?.startDate ? '검사 시작 예정' : '',
          lateDate: str(round?.endDate),
          extend: round?.endDate ? target : null, extCount: target ? extCountOf(target) : 0,
        });
        return;
      }
      if (st === 'done') return;
      if (st === 'pending' && !lot.startDate && !lot.endDate && !greigeOut) return;
      const target = { kind: 'lot', colorId: color.id, lotId: lot.id };
      push({
        id: `${order.id}:lot:${color.id}:${lot.id}`, lane: 'dye', kind: 'lot', colorId: color.id, lotId: lot.id,
        status: st === 'pending' ? chip('염색대기', COLOR_STAGES.dye_wait.cls) : st === 'issue' ? chip('문제', progressChip('issue').cls) : chip('염색중', COLOR_STAGES.dyeing.cls),
        edit: { type: 'lot', colorId: color.id, lotId: lot.id, options: PROGRESS_STATUS_OPTIONS, value: st },
        vendor: str(order.dyeVendor),
        what: [cName, lotName, lot.notes ? str(lot.notes).trim() : ''].filter(Boolean).join(' · '),
        qty: kgText(lot.dyeKg),
        date: str(lot.endDate || lot.startDate),
        dateLabel: lot.endDate ? '완료 예정' : lot.startDate ? '투입 예정' : st === 'pending' ? '투입일 미정' : '',
        lateDate: str(lot.endDate),
        issue: st === 'issue',
        waiting: st === 'pending', // 염색대기
        extend: lot.endDate ? target : null, extCount: extCountOf(target),
      });
    });
    // 생지는 나갔는데 LOT 계획이 아직 없음
    if (stage === 'dye_wait' && !lots.length) {
      push({
        id: `${order.id}:dyewait:${color.id}`, lane: 'dye', kind: 'dyeWait', colorId: color.id,
        status: chip('염색대기', COLOR_STAGES.dye_wait.cls),
        vendor: str(order.dyeVendor), what: `${cName} · LOT 아직 없음`, qty: kgText(color.orderKg),
        date: '', dateLabel: '',
        waiting: true, // 염색대기
      });
    }

    // 의뢰 전 · 보내기 전 줄은 염가공 LOT 가 다 끝난 컬러만 (이른 단계에서 줄이 쌓이지 않게)
    const lotsAllDone = lots.length > 0 && lots.every(l => normalizeStatus(l.status) === 'done');
    // ── 컨펌 · 성적서 ('안 함'이면 없음) ──
    if (!skipConfirm) {
      const brand = getTrackEvent(color, 'brandConfirm');
      if (brand && (brand.status === 'sent' || brand.status === 'rejected')) {
        const meta = findStatusMeta(BRAND_CONFIRM_STATUSES, brand.status);
        const since = brand.date && brand.date <= today ? diffDaysYmd(brand.date, today) : 0;
        const stalled = brand.status === 'sent' && since >= STALL_DAYS.brandSent;
        push({
          id: `${order.id}:brand:${color.id}`, lane: 'confirm', kind: 'brand', colorId: color.id, pastDate: true,
          status: chip(brand.status === 'sent' ? '컨펌 전달' : '리젝', meta.cls),
          edit: { type: 'track', colorId: color.id, track: 'brandConfirm', options: BRAND_CONFIRM_STATUSES, value: brand.status },
          vendor: '', what: `${cName} · 브랜드 컨펌`, qty: '',
          date: str(brand.date), dateLabel: brand.status === 'sent' ? '전달한 날' : '리젝한 날',
          late: 0,
          stall: stalled ? since : 0, stallText: stalled ? `회신 ${since}일째` : '',
          issue: brand.status === 'rejected',
        });
      }
      // 시험성적서 — KC · GB 줄마다 (그 줄 '안 함'이면 없음 — 2026-12-20 엑셀 정리표 2차)
      getTestLines(order, color).filter(l => l.active && !l.passed).forEach(l => {
        const status = l.status;
        if (!status && !lotsAllDone) return;
        const meta = findStatusMeta(TEST_REPORT_STATUSES, status);
        // KC 연장 대상은 예전 모양 그대로 ({ kind: 'test', colorId } — 예전 연장 기록이 이어지게), GB 는 key 로 줄 구분
        const target = l.key === 'testReport' ? { kind: 'test', colorId: color.id } : { kind: 'test', colorId: color.id, key: l.key };
        push({
          id: `${order.id}:${l.key === 'testReport' ? 'test' : l.key}:${color.id}`, lane: 'confirm', kind: 'test', colorId: color.id,
          status: meta ? chip(meta.label, meta.cls) : chip('의뢰 전', 'bg-white text-slate-500 border-slate-300 border-dashed'),
          edit: { type: 'track', colorId: color.id, track: l.key, options: TEST_REPORT_STATUSES, value: status },
          vendor: '', what: `${cName} · ${l.label}`, qty: '',
          date: l.expectedDate, dateLabel: l.expectedDate ? '발행 예정' : '',
          issue: status === 'fail',
          waiting: !status, // 의뢰 전
          extend: l.expectedDate ? target : null, extCount: extCountOf(target),
        });
      });
    }
    // ── pp sample · bulk swatch 보내기 (2026-12-20 엑셀 정리표 2차 — 놓치기 쉬운 것) ──
    //  pp: pp YD 를 적었는데 보낸 날이 없음 / 스와치: pp 를 적은 컬러(바이어 진행 오더)인데 스와치 보낸 날이 없음
    //  염가공 LOT 가 다 끝난 컬러 · 출고 전만 (이른 단계에서 줄이 쌓이지 않게 — 시험성적서 '의뢰 전'과 같은 규칙)
    const ppText = ppYdText(color.ppSample);
    if (ppText && lotsAllDone && !color.shipDone) {
      const sendChip = chip('보내기 전', 'bg-white text-amber-800 border-amber-300 border-dashed');
      if (!color.ppSample?.sentDate) {
        push({
          id: `${order.id}:pp:${color.id}`, lane: 'confirm', kind: 'pp', colorId: color.id,
          status: sendChip, vendor: '', what: `${cName} · pp sample`, qty: `${ppText}yd`,
          date: '', dateLabel: '', waiting: true,
        });
      }
      if (!color.bulkSwatch?.sentDate) {
        push({
          id: `${order.id}:swatch:${color.id}`, lane: 'confirm', kind: 'swatch', colorId: color.id,
          status: sendChip, vendor: '', what: `${cName} · bulk swatch`, qty: '',
          date: '', dateLabel: '', waiting: true,
        });
      }
    }

    // ── 외관검사 (LOT별 지금 차수 — 재가공은 위 염가공 칸) ──
    insp.rows.forEach(r => {
      if (!r.used || r.done || r.redyeing) return;
      const status = r.status || 'waiting';
      // 투입 전은 염색이 끝난 LOT 만
      if (status === 'waiting' && normalizeStatus(r.lot.status) !== 'done') return;
      const meta = findStatusMeta(INSPECTION_STATUSES, status);
      const round = r.round;
      const start = str(round?.startDate);
      const startLate = status === 'waiting' && start && start < today ? diffDaysYmd(start, today) : 0;
      const target = round ? { kind: 'round', colorId: color.id, lotId: r.lot.id, roundId: round.id } : null;
      push({
        id: `${order.id}:insp:${color.id}:${r.lot.id}`, lane: 'inspect', kind: 'round', colorId: color.id, lotId: r.lot.id,
        status: chip(meta.label, meta.cls),
        edit: { type: 'round', colorId: color.id, lotId: r.lot.id, options: INSPECTION_STATUSES, value: status },
        vendor: str(order.inspectVendor),
        what: `${cName} · ${lotNameOf(r.lot, lots.findIndex(l => l.id === r.lot.id))}${r.roundNo > 1 ? ` · ${r.roundNo}차` : ''}`,
        qty: kgText(r.lot.dyeKg),
        date: str(round?.endDate || start), dateLabel: round?.endDate ? '종료 예정' : start ? '투입 예정' : '',
        lateDate: str(round?.endDate),
        stall: startLate, stallText: startLate ? `투입 ${startLate}일 지남` : '',
        issue: status === 'defect',
        waiting: status === 'waiting', // 외관검사 대기 (투입 전)
        extend: round?.endDate ? target : null, extCount: target ? extCountOf(target) : 0,
      });
    });

    // ── 출고 대기 ──
    if (stage === 'ship_wait') {
      const readyDates = insp.rows.filter(r => r.status === 'ready').map(r => getRoundStatusDate(r.round)).filter(Boolean).sort();
      const readySince = readyDates.length ? readyDates[readyDates.length - 1] : '';
      const since = readySince && readySince <= today ? diffDaysYmd(readySince, today) : 0;
      const stalled = since >= STALL_DAYS.shipReady && !color.shipDate;
      const target = { kind: 'ship', colorId: color.id };
      // 출고 줄 (부분 출고 · balance = 오더 YD − 체크한 출고 YD, 현황표 balance 칸과 같은 값 — 2026-12-29)
      const shipSt = getShipState(color);
      const shipBal = getShipBalance(color, shipSt);
      push({
        id: `${order.id}:ship:${color.id}`, lane: 'ship', kind: 'ship', colorId: color.id,
        status: chip(COLOR_STAGES.ship_wait.label, COLOR_STAGES.ship_wait.cls),
        vendor: str(order.inspectVendor || order.dyeVendor),
        what: [
          cName,
          shipSt.partialDone ? `부분 출고 ${shipSt.doneCount}건${shipSt.doneYd ? ` ${fmtKg(shipSt.doneYd)}yd` : ''}` : '',
          shipBal?.noYd ? `출고 YD 미입력 ${shipBal.noYd}건` : '', // 그만큼 balance 가 덜 빠짐 (현황표 balance 칸과 같은 안내)
          readySince ? `출고준비완료 ${shortDate(readySince)}` : '',
        ].filter(Boolean).join(' · '),
        qty: shipBal && shipBal.bal !== null && shipSt.doneCount > 0
          ? `balance ${describeShipBalance(shipBal)}`
          : color.orderYd ? `${fmtKg(color.orderYd)}yd` : kgText(color.orderKg),
        date: str(color.shipDate), dateLabel: color.shipDate ? '출고 예정' : '',
        stall: stalled ? since : 0, stallText: stalled ? `준비완료 ${since}일째` : '',
        waiting: true, // 출고대기
        extend: color.shipDate ? target : null, extCount: extCountOf(target),
      });
    }
  });

  return rows;
};

/**
 * L/D 한 건 → 줄 (단계마다 한 줄: 공장 진행중 · L/D 도착(바이어 발송 전) · 컨펌대기 · 리젝(2차 의뢰 전))
 *  예전 기록 · 끝난 컬러는 뺌
 */
export const labdipRows = (raw, { today = todayYmd() } = {}) => {
  if (!raw) return [];
  const ld = normalizeLabdip(raw);
  if (ld.legacyDone) return [];
  const groups = {};
  realColors(ld).forEach(c => {
    const s = colorStage(c, ld);
    if (!['factory', 'arrived', 'waiting', 'reject'].includes(s)) return;
    (groups[s] = groups[s] || []).push(c);
  });
  const rows = [];
  const base = {
    source: 'labdip', labdipId: raw.id, orderType: '',
    article: str(ld.article) || str(ld.devOrderNo),
    fabricName: fabricNameOf(ld.itemName, str(ld.article) || str(ld.devOrderNo)), // 원단명 = L/D ITEM NAME
    buyer: str(ld.buyerName), vendor: str(ld.factory),
    due: '', dueDays: null, kindLabel: 'L/D',
    open: { kind: 'labdip', id: raw.id },
    stall: 0, stallText: '', warn: '', issue: false, edit: null, extend: null, extCount: 0, qty: '',
  };
  const names = (cs) => cs.map(c => c.name || c.pantone).filter(Boolean);
  const noOf = (cs) => {
    const nos = [...new Set(cs.map(c => currentRound(c).no || 1))];
    const ldNo = str(ld.ldNo) || '번호 없음';
    return nos.length === 1 && nos[0] > 1 ? `${ldNo}-${nos[0]}` : ldNo;
  };
  // 바이어 납기는 1차 약속 — 1차 컬러가 있을 때만 (L/D 화면 labdipTiming 과 같은 규칙)
  const firstRoundDue = (cs) => (cs.some(c => (currentRound(c).no || 1) === 1) ? str(ld.buyerDue) : '');
  const whatOf = (cs, tail = '') => {
    const ns = names(cs);
    return [`${cs.length}컬러`, ns.slice(0, 3).join(', ') + (ns.length > 3 ? ` 외 ${ns.length - 3}` : ''), tail].filter(Boolean).join(' · ');
  };
  if (groups.factory) {
    const cs = groups.factory;
    const dues = cs.map(c => roundFactoryDue(currentRound(c), ld)).filter(Boolean).sort();
    const date = dues[0] || '';
    rows.push({
      ...base, id: `ld:${raw.id}:factory`, lane: 'labdip', kind: 'labdip', ldStage: 'factory',
      orderNumber: noOf(cs), status: chip(LD_STAGES.factory.label, LD_STAGES.factory.cls),
      what: whatOf(cs), date, dateLabel: date ? '공장 납기' : '', late: lateDaysOf(date, today),
      due: firstRoundDue(cs), dueDays: daysTo(firstRoundDue(cs), today),
      extend: date ? { colorIds: cs.map(c => c.id) } : null,
      extCount: labdipExtensionsOf(ld, 'factory').length,
    });
  }
  if (groups.arrived) {
    const cs = groups.arrived;
    const got = cs.map(c => str(currentRound(c).receivedDate)).filter(Boolean).sort();
    rows.push({
      ...base, id: `ld:${raw.id}:arrived`, lane: 'labdip', kind: 'labdip', ldStage: 'arrived',
      orderNumber: noOf(cs), status: chip(LD_STAGES.arrived.label, LD_STAGES.arrived.cls),
      what: whatOf(cs, '바이어 발송 전'), date: got[got.length - 1] || '', dateLabel: got.length ? '도착한 날' : '', late: 0, pastDate: true,
      due: firstRoundDue(cs), dueDays: daysTo(firstRoundDue(cs), today),
    });
  }
  if (groups.waiting) {
    const cs = groups.waiting;
    const sent = cs.map(c => str(currentRound(c).sentDate)).filter(Boolean).sort();
    const first = sent[0] || '';
    const since = first && first <= today ? diffDaysYmd(first, today) : 0;
    const stalled = since >= STALL_DAYS.ldWaiting;
    rows.push({
      ...base, id: `ld:${raw.id}:waiting`, lane: 'labdip', kind: 'labdip', ldStage: 'waiting',
      orderNumber: noOf(cs), status: chip(LD_STAGES.waiting.label, LD_STAGES.waiting.cls),
      what: whatOf(cs, '바이어 회신'), date: first, dateLabel: first ? '보낸 날' : '', late: 0, pastDate: true,
      stall: stalled ? since : 0, stallText: stalled ? `회신 ${since}일째` : '',
      due: '', dueDays: null,
    });
  }
  if (groups.reject) {
    const cs = groups.reject;
    rows.push({
      ...base, id: `ld:${raw.id}:reject`, lane: 'labdip', kind: 'labdip', ldStage: 'reject',
      orderNumber: noOf(cs), status: chip(LD_STAGES.reject.label, LD_STAGES.reject.cls),
      what: whatOf(cs, '2차 의뢰 전'), date: '', dateLabel: '', late: 0, issue: true,
      due: '', dueDays: null,
    });
  }
  return rows;
};

/** 비축사 한 건 → 줄 (진행중만 — 입고완료 · 중지는 뺌) */
export const stockRows = (stock, { orders = [], today = todayYmd() } = {}) => {
  if (!stock || !isStockOpen(stock)) return [];
  const status = stockStatusOf(stock);
  const meta = findStatusMeta(YARN_ORDER_STATUSES, status);
  const links = stockLinksOf(orders, stock.id).filter(l => l.order.status !== 'completed');
  const nos = [...new Set(links.map(l => l.order.orderNumber).filter(Boolean))];
  const date = str(stock.expectedDate);
  const partial = isStockPartial(stock);
  return [{
    id: `stock:${stock.id}`, lane: 'yarn', kind: 'stock', source: 'stock', stockId: stock.id, orderType: '',
    orderNumber: nos.length ? `${nos[0]}${nos.length > 1 ? ` 외 ${nos.length - 1}` : ''}` : '', // 오더 연결 전이면 비움 (표는 '비축사' 칩만)
    linkedOrders: nos, kindLabel: '비축사',
    article: '', fabricName: '', buyer: '',
    status: partial ? chip('부분 입고', 'bg-emerald-50 text-emerald-800 border-emerald-300 border-dashed') : chip(meta.label, meta.cls),
    edit: { type: 'stock', options: YARN_ORDER_STATUSES.filter(s => s.key !== 'arrived' || !partial), value: status },
    vendor: str(stock.vendor),
    what: [stockLabel(stock), str(stock.purpose).trim()].filter(Boolean).join(' · '),
    statusNote: partial ? `부분 입고 ${fmtKg(stockArrivedKg(stock))}kg` : '',
    qty: stockQtyText(stock),
    date, dateLabel: date ? '입고 예정' : '',
    late: lateDaysOf(date, today), stall: 0, stallText: '', warn: '', issue: false,
    waiting: status === 'waiting' && !partial, // 발주대기
    due: '', dueDays: null,
    extend: date ? { stock: true } : null, extCount: (stock.expectHistory || []).length,
    statusDate: stockStatusDate(stock),
    open: { kind: 'stock', id: stock.id },
  }];
};

// ── 줄 정렬 (칸 안) — 늦은 것(오래 늦은 순) → 문제 → 멈춤 → 예정일 빠른 순(없으면 뒤) → 번호 ──
export const compareDashRows = (a, b) => {
  if ((b.late || 0) !== (a.late || 0)) return (b.late || 0) - (a.late || 0);
  if (!!b.issue !== !!a.issue) return b.issue ? 1 : -1;
  if ((b.stall || 0) !== (a.stall || 0)) return (b.stall || 0) - (a.stall || 0);
  const da = a.date || '9999-99-99';
  const db = b.date || '9999-99-99';
  if (da !== db) return da < db ? -1 : 1;
  return String(a.orderNumber || '').localeCompare(String(b.orderNumber || ''));
};

/** 줄에 붙는 거르기 이름들 — ['late', 'stall', 'issue', 'soon', 'dueSoon'] */
export const rowFlags = (row, today = todayYmd()) => {
  const out = [];
  if (row.late > 0) out.push('late');
  if (row.stall > 0 || row.warn) out.push('stall');
  if (row.issue) out.push('issue');
  if (!row.late && isUpcomingDate(row, today) && row.date <= addDaysYmd(today, SOON_DAYS)) out.push('soon');
  if (row.dueDays !== null && row.dueDays !== undefined && row.dueDays <= DUE_SOON_DAYS) out.push('dueSoon');
  return out;
};

/**
 * [진행중만 보기]에서 빠지는 줄 — 아직 시작 안 한 '대기' 줄 중 문제가 없는 것
 *  (발주대기 · ○○ 대기 · 생지출고대기 · 염색대기 · 성적서 의뢰 전 · 외관검사 대기 · 출고대기 · 비축사 발주대기)
 *  늦음(예정일 지남) · 오더 납기 지남 · 멈춤·주의(⚠ 포함) · 불량·리젝 줄은 대기여도 늘 보임 (대표님 요청 2026-12-20)
 */
export const isQuietWaiting = (r) => !!r?.waiting && !(r.late > 0) && !(r.stall > 0) && !r.warn && !r.issue
  && !(r.dueDays !== null && r.dueDays !== undefined && r.dueDays < 0);

/** [확인할 것] 카드 숫자 — 거르기 이름(DASH_CHIPS)마다 줄 수 { late, stall, issue, soon, dueSoon } (찾기까지 거른 줄로 — 공정 현황 숫자와 같은 줄) */
export const countDashFlags = (rows) => {
  const counts = Object.fromEntries(DASH_CHIPS.map(c => [c.key, 0]));
  (rows || []).forEach(r => (r.flags || []).forEach(f => { counts[f] = (counts[f] || 0) + 1; }));
  return counts;
};

/**
 * 대시보드 전체
 *  typeFilter: 'all' | 'main' | 'sample' (오더 줄만 — L/D · 비축사는 늘 보임)
 *  activeOnly: true 면 [진행중만 보기] — isQuietWaiting 줄을 뺌 (quietWaiting = 뺄 수 있는 줄 수 — 켜든 끄든 같이 줌)
 *  반환: { rows(정렬 · 거르기 이름 붙음), counts{ late, stall, issue, soon, dueSoon }, quietWaiting,
 *          onHold(보류 오더 수), closing{ main, sample }(마무리 안 됨 오더 수 — 생산 현황 화면마다) }
 */
export const buildDashboard = ({ orders = [], labdips = [], stockYarns = [], stepDefs = [], today = todayYmd(), typeFilter = 'all', activeOnly = false } = {}) => {
  const typeOk = (o) => typeFilter === 'all' || (typeFilter === 'sample' ? o.type === 'sample' : o.type !== 'sample');
  const list = (orders || []).filter(o => o && typeOk(o));
  const all = [
    ...list.flatMap(o => orderRows(o, { stepDefs, today })),
    ...(stockYarns || []).flatMap(s => stockRows(s, { orders, today })),
    ...(labdips || []).flatMap(ld => labdipRows(ld, { today })),
  ].map(r => ({ ...r, flags: rowFlags(r, today) })).sort(compareDashRows);
  // [진행중만 보기] — 조용한 '대기' 줄을 뺌 (숫자 · 칸 · 칩 모두 뺀 뒤로 셈)
  const quietWaiting = all.filter(isQuietWaiting).length;
  const rows = activeOnly ? all.filter(r => !isQuietWaiting(r)) : all;
  return {
    rows,
    counts: countDashFlags(rows),
    quietWaiting,
    onHold: list.filter(o => o.status === 'on_hold').length,
    closing: Object.fromEntries(PRODUCTION_SCREENS.map(s => [s.key, list.filter(o => screenKeyOfOrder(o) === s.key && isClosingOutstanding(o)).length])),
  };
};

/** LOT 상태 바꾸기 (대시보드 LOT 줄 드롭다운 — 생산 현황 LOT 창과 같은 applyLots) */
export const applyLotStatus = (order, colorId, lotId, status) => {
  const color = (order?.colors || []).find(c => c.id === colorId);
  if (!color || !(color.lots || []).some(l => l.id === lotId)) return order;
  return applyLots(order, colorId, color.lots.map(l => (l.id === lotId ? { ...l, status } : l)));
};

/** 찾기 글자 (order# · article · 원단명 · 바이어 · 업체 · 내용) */
export const dashRowText = (r) => [r.orderNumber, ...(r.linkedOrders || []), r.kindLabel, r.article, r.fabricName, r.buyer, r.vendor, r.what, r.status?.label, r.statusNote]
  .map(v => str(v)).join(' ').toUpperCase();

/** 줄이 거르기 이름에 맞는지 — DASH_CHIPS key (늦음 · 멈춤 …) 또는 DASH_STATE_ROWS key ('active' 진행중 · 'waiting' 대기) */
const matchDashChip = (r, chip) => {
  if (chip === 'active') return !r.waiting;
  if (chip === 'waiting') return !!r.waiting;
  return (r.flags || []).includes(chip);
};

/** 줄 거르기 — chip: DASH_CHIPS · DASH_STATE_ROWS key | '' · lane: 칸 key | '' · term: 찾기 */
export const filterDashRows = (rows, { chip = '', lane = '', term = '' } = {}) => {
  const t = str(term).trim().toUpperCase();
  return (rows || []).filter(r => (!chip || matchDashChip(r, chip)) && (!lane || r.lane === lane) && (!t || dashRowText(r).includes(t)));
};

/**
 * '공정 현황' 숫자 표 — 칸마다 { total, active, waiting, late } + all(합계)
 *  rows: 찾기까지 거른 줄 (칸 · 칩 거르기 전 — 표 숫자를 눌러 거름)
 */
export const laneMatrix = (rows) => {
  const blank = () => ({ total: 0, active: 0, waiting: 0, late: 0 });
  const out = Object.fromEntries([...DASH_LANES.map(l => [l.key, blank()]), ['all', blank()]]);
  (rows || []).forEach(r => {
    [out[r.lane], out.all].forEach(c => {
      if (!c) return;
      c.total += 1;
      if (r.waiting) c.waiting += 1; else c.active += 1;
      if (r.late > 0) c.late += 1;
    });
  });
  return out;
};

/** 칸 안 업체별 묶음 — [{ vendor, rows, late }] (늦은 줄이 있는 업체 → 줄 많은 업체 → 이름) */
export const groupByVendor = (rows) => {
  const map = new Map();
  rows.forEach(r => {
    const v = str(r.vendor).trim() || '업체 미정';
    if (!map.has(v)) map.set(v, []);
    map.get(v).push(r);
  });
  return [...map.entries()]
    .map(([vendor, rs]) => ({ vendor, rows: rs, late: rs.filter(r => r.late > 0).length }))
    .sort((a, b) => (b.late - a.late) || (b.rows.length - a.rows.length) || (a.vendor === '업체 미정' ? 1 : b.vendor === '업체 미정' ? -1 : a.vendor.localeCompare(b.vendor)));
};

/** 줄 옆 날짜 칸 글자 — { text, tone: 'late' | 'stall' | 'soon' | 'ok' | '' } */
export const dayBadgeOf = (row, today = todayYmd()) => {
  if (row.late > 0) return { text: `${row.late}일 지남`, tone: 'late' };
  if (row.stall > 0 && row.stallText) return { text: row.stallText, tone: 'stall' };
  if (row.warn) return { text: row.warn, tone: 'stall' };
  if (isUpcomingDate(row, today)) {
    const d = diffDaysYmd(today, row.date);
    return { text: d === 0 ? '오늘' : `D-${d}`, tone: d <= 2 ? 'soon' : 'ok' };
  }
  return { text: '', tone: '' };
};
