// ============================================================
// 원단 목록 — PC 행(DesktopFabricRow)·모바일 카드(MobileFabricCard) 공통 계산 (2026-10-06 모음)
// ============================================================
import { fabricYarnEntries, num, todayLocalISO } from '../../utils/helpers';
import { fabricFiberBlend } from '../../utils/fiberContent';

/** 사용 원사 목록 (혼용률 있는 칸만) — [{ name, ratio }]. 라이브러리에 없으면 '미등록 원사' */
export const fabricYarnMix = (f, yarnLibrary) => fabricYarnEntries(f, yarnLibrary)
  .map(e => ({ name: e.yarn?.name || '미등록 원사', ratio: e.ratio }));

/** 원단 섬유 혼용률 글자 — '59%Merino Wool 37%Nylon 4%PU' (원사 섬유 조성을 다 알 때만, 아니면 '' — 2026-11-29) */
export const fabricFiberLabel = (f, yarnLibrary) => fabricFiberBlend(f?.yarns, yarnLibrary).label;

/** 염가공료 글자 — 빈칸은 '-' ('원가 확인' 배지와 같이 보임), 0은 '￦0' (염색 없음). unit: 뒤에 붙일 단위 (모바일 '/kg') */
export const dyeingFeeText = (f, unit = '') => (String(f?.dyeingFee ?? '').trim() === '' ? '-' : `￦${num(f.dyeingFee)}${unit}`);

const hasId = (v) => v != null && String(v) !== '';

/**
 * 원단 → 연결된 설계서 찾기 (설계서가 많아도 빠르게 — id · 원단 id 이름표를 한 번 만들어 둠)
 *  · 원단의 linkedSheetId 우선 — 단, 그 설계서가 '다른 원단'을 가리키면 예전에 남은 연결이라 안 씀
 *    (디버깅 2026-12-13 — 예전엔 두 원단에 같은 설계서 칩이 보이고, 고치면 다른 원단으로 넘어갔음)
 *  · 없으면 이 원단을 가리키는 설계서 (설계서 쪽만 이어진 예전 자료도)
 *  원단 관리 목록 · 원단 없는 아이템화 설계서 알림 · 원단 저장 · 삭제 · [설계서 만들기] · 설계서 '기존 원단에서 연결'이 같은 규칙
 */
export const linkedSheetLookup = (designSheets) => {
  const byId = new Map();
  const byFabric = new Map();
  (designSheets || []).forEach(s => {
    if (!s) return;
    byId.set(String(s.id), s);
    if (hasId(s.linkedFabricId) && !byFabric.has(String(s.linkedFabricId))) byFabric.set(String(s.linkedFabricId), s);
  });
  return (f) => {
    if (!f) return null;
    const fid = String(f.id);
    const own = hasId(f.linkedSheetId) ? byId.get(String(f.linkedSheetId)) : null;
    if (own && (!hasId(own.linkedFabricId) || String(own.linkedFabricId) === fid)) return own;
    return byFabric.get(fid) || null;
  };
};

/** 원단 하나의 연결된 설계서 (규칙은 위 linkedSheetLookup) — 한 번만 찾을 때 */
export const findLinkedSheet = (f, designSheets) => linkedSheetLookup(designSheets)(f);

/**
 * 설계서 → 연결된 원단 (위 linkedSheetLookup 의 반대 방향 — 디버깅 2026-12-18)
 *  · 설계서의 linkedFabricId 가 있으면 그 원단 (지워졌으면 없음)
 *  · 없으면 이 설계서를 가리키는 원단 (원단 쪽만 이어진 예전 자료 — 원단 관리 목록에는 설계서 칩이 보이는 것)
 *  sheet: 설계서 또는 설계서 창 폼 ({ id, linkedFabricId })
 *  설계서 열기 · 저장(원단으로 넘기기 · 바뀌기 전 값) · 원가 계산 · 설계서 창 '단가' 탭이 같은 규칙
 *   (예전엔 네 곳이 따로 찾아서, 원단 쪽만 이어진 설계서는 생지 러닝 체크가 원단으로 안 넘어가거나 안 바꿨는데 사유를 물었음)
 */
export const findLinkedFabric = (sheet, fabrics) => {
  const list = fabrics || [];
  if (hasId(sheet?.linkedFabricId)) return list.find(f => String(f.id) === String(sheet.linkedFabricId)) || null;
  if (!hasId(sheet?.id)) return null;
  return list.find(f => String(f.linkedSheetId) === String(sheet.id)) || null;
};

// ============================================================
// 원단 관리 목록 = 원단 + 설계서 (2026-12-13 원단 관리 · 설계서 보관함 합침 — 원단 하나에 한 줄)
//  고치기는 늘 설계서 창 — 설계서 없는 원단은 원단 값으로 채운 새 설계서 (2026-12-18 원가 계산기를 설계서로 합침)
// ============================================================

/** 원단 만든 때 — id 'fab_<ms>' 에서 (예전 원단엔 만든 날짜 칸이 없음 · date 는 'YYYY. M. D.' 글자) */
export const fabricCreatedAt = (f) => {
  const m = /^fab_(\d{12,14})/.exec(String(f?.id || ''));
  return m ? new Date(Number(m[1])).toISOString() : '';
};

const latest = (...xs) => xs.map(x => String(x || '')).sort().pop() || '';

/**
 * 목록 한 줄 — { f, sheet, devNo, buyer, touchedAt, articledAt }
 *  devBuyerOf(sheet): 설계서의 개발 의뢰 바이어 (없으면 '')
 *  devNo: 설계서 개발번호 → 원단 devSource(아이템화 때 남김) · buyer: 원단 devSource → 설계서의 의뢰 → 가설계서 바이어
 */
export const buildFabricRows = (fabrics, designSheets, devBuyerOf = () => '') => {
  const sheetOf = linkedSheetLookup(designSheets);
  return (fabrics || []).map(f => {
    const sheet = sheetOf(f);
    return {
      f,
      sheet,
      devNo: sheet?.devOrderNo || f.devSource?.devOrderNo || '',
      buyer: f.devSource?.buyerName || (sheet ? devBuyerOf(sheet) || sheet.fromTemp?.buyerName || '' : ''),
      touchedAt: latest(f.updatedAt, sheet?.updatedAt, fabricCreatedAt(f)),
      articledAt: sheet?.stageEnteredAt?.articled || fabricCreatedAt(f),
    };
  });
};

/** 검색 — Article · 원단명 · 개발번호 · EZ-TEX · 바이어 · 원사 · GSM(300g) · 편직처 · 염색처 · 비고 (예전 설계서 보관함 검색 + 원단 관리 검색) */
export const fabricRowMatches = (row, term, yarnNameOf = () => '') => {
  const q = String(term || '').trim().toLowerCase();
  if (!q) return true;
  const { f, sheet } = row;
  const gsm = f.gsm != null && f.gsm !== '' ? `${f.gsm}g` : '';
  return [
    f.article, f.itemName, row.devNo, sheet?.eztexOrderNo, row.buyer, gsm,
    ...(f.yarns || []).map(y => yarnNameOf(y?.yarnId)),
    sheet?.knitting?.factory, sheet?.dyeing?.factory, f.remarks,
  ].some(v => String(v || '').toLowerCase().includes(q));
};

/**
 * 원단 관리 PC 한 줄 · 모바일 카드 다시 그릴지 (React.memo 비교 — 두 곳 같은 규칙, 리팩토링 2026-12-13)
 *  row 는 원단 · 설계서 · 의뢰가 바뀔 때만 새로 만들어짐 (FabricListPage useMemo) — 고치기 · 설계서 버튼도 그때 최신 함수로
 *  환율 · 원가 설정이 바뀌면 원가가 달라지므로 다시 그림 (calculateCost 가 둘을 안에 품음)
 */
export const sameFabricRowProps = (prev, next) =>
  prev.row === next.row
  && prev.knitAlarm === next.knitAlarm
  && prev.viewMode === next.viewMode
  && prev.isExpanded === next.isExpanded
  && prev.yarnLibrary === next.yarnLibrary
  && prev.exchangeRates === next.exchangeRates
  && prev.costSettings === next.costSettings;

/** 설계서 편직 기종 · 게이지 · 인치 한 줄 — 'SJ · 28G · 30″' (PC 편직 칸 · 펼친 줄 설계서 띠) */
export const sheetKnitText = (sheet) => {
  const k = sheet?.knitting || {};
  return [k.machineType, k.gauge && `${k.gauge}G`, k.machineInch && `${k.machineInch}″`].filter(Boolean).join(' · ');
};

/**
 * 아이템화됐는데 원단 줄에 안 붙은 설계서 (예전 자료 — 원단을 지웠거나 등록이 안 된 것). 목록에서 사라지지 않게 따로 알림
 *  원단 줄과 같은 찾기 규칙(linkedSheetLookup)으로 — 어느 원단 줄에도 안 보이는 설계서만 (리팩토링 2026-12-13)
 */
export const articledSheetsWithoutFabric = (designSheets, fabrics) => {
  const sheetOf = linkedSheetLookup(designSheets);
  const shown = new Set((fabrics || []).map(f => sheetOf(f)).filter(Boolean).map(s => String(s.id)));
  return (designSheets || []).filter(s => s && s.stage === 'articled' && s.status !== 'dropped' && !s.isArchived
    && !shown.has(String(s.id)));
};

/**
 * 원단 MOQ(총수량) · MCQ(컬러당) — 원가 엔진 값 그대로 (견적서·가견적서·원가 표와 같은 값, 내수·수출 같음 — 2026-12-13)
 *  c: calculateCost(원단) 결과. 원가 계산기 MOQ·MCQ 칸에 직접 넣은 값이면 manual (자동값은 autoYd)
 *  greigeRunning: 생지 러닝 아이템 (MOQ 없음 · moqYd 0, 2026-12-13 7차 — 켜고 끄는 곳은 2026-12-18부터 설계서 '단가' 탭)
 *   f(원단)를 주면 저장된 원단 값 그대로
 */
export const fabricLotQty = (c, f) => ({
  greigeRunning: f ? f.greigeRunning === true : c?.smallLot?.greigeRunning === true,
  moqYd: Number(c?.smallLot?.moqYd) || 0,
  moqAutoYd: Number(c?.smallLot?.moqAutoYd) || 0,
  moqManual: Number(c?.smallLot?.moqManualYd) > 0,
  mcqYd: Number(c?.mcq?.yd) || 0,
  mcqAutoYd: Number(c?.mcq?.autoYd) || 0,
  mcqManual: Number(c?.mcq?.manualYd) > 0,
});

/**
 * 생지 러닝 켜고 끈 기록 글자 — '켬 — 하유준 · 2026-12-13' (없으면 '')
 *  log: 원단 greigeRunningLog { on, by, at } — 설계서 저장 때 바뀌면 남김 (2026-12-18 — 예전엔 원단 관리 체크)
 *  원단 관리 MOQ 칸 · 설계서 '단가' 탭 [생지 러닝] 체크가 같이 씀
 */
export const greigeRunningLogText = (log) => {
  if (!log?.at) return '';
  const d = new Date(log.at);
  const day = Number.isNaN(d.getTime()) ? String(log.at).slice(0, 10) : todayLocalISO(d);
  return `${log.on ? '켬' : '끔'} — ${[log.by, day].filter(Boolean).join(' · ')}`;
};
