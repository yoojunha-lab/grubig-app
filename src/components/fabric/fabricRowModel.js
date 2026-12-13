// ============================================================
// 원단 목록 — PC 행(DesktopFabricRow)·모바일 카드(MobileFabricCard) 공통 계산 (2026-10-06 모음)
// ============================================================
import { fabricYarnEntries } from '../../utils/helpers';
import { fabricFiberBlend } from '../../utils/fiberContent';

/** 사용 원사 목록 (혼용률 있는 칸만) — [{ name, ratio }]. 라이브러리에 없으면 '미등록 원사' */
export const fabricYarnMix = (f, yarnLibrary) => fabricYarnEntries(f, yarnLibrary)
  .map(e => ({ name: e.yarn?.name || '미등록 원사', ratio: e.ratio }));

/** 원단 섬유 혼용률 글자 — '59%Merino Wool 37%Nylon 4%PU' (원사 섬유 조성을 다 알 때만, 아니면 '' — 2026-11-29) */
export const fabricFiberLabel = (f, yarnLibrary) => fabricFiberBlend(f?.yarns, yarnLibrary).label;

/**
 * 연결된 설계서 — 원단의 linkedSheetId 우선, 없거나 못 찾으면 그 원단을 가리키는 설계서 (한쪽만 이어진 예전 자료도)
 *  원단 관리 목록 · 원단 저장(설계서로 넘기기) · 원단 삭제 확인이 같은 규칙 (2026-12-13 — 예전엔 저장 · 삭제가 linkedSheetId 만 봤음)
 */
export const findLinkedSheet = (f, designSheets) => {
  if (!f) return null;
  const list = designSheets || [];
  return (f.linkedSheetId && list.find(s => String(s.id) === String(f.linkedSheetId)))
    || list.find(s => s.linkedFabricId != null && String(s.linkedFabricId) === String(f.id))
    || null;
};

// ============================================================
// 원단 관리 목록 = 원단 + 설계서 (2026-12-13 원단 관리 · 설계서 보관함 합침 — 원단 하나에 한 줄)
//  설계서 있는 원단은 설계서 창에서, 설계서 없이 등록한 원단은 원가 계산기에서 고침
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
 *  devNo · buyer: 원단 devSource(아이템화 때 남김) → 설계서 → 의뢰 순
 */
export const buildFabricRows = (fabrics, designSheets, devBuyerOf = () => '') => (fabrics || []).map(f => {
  const sheet = findLinkedSheet(f, designSheets);
  return {
    f,
    sheet,
    devNo: sheet?.devOrderNo || f.devSource?.devOrderNo || '',
    buyer: f.devSource?.buyerName || (sheet ? devBuyerOf(sheet) || sheet.fromTemp?.buyerName || '' : ''),
    touchedAt: latest(f.updatedAt, sheet?.updatedAt, fabricCreatedAt(f)),
    articledAt: sheet?.stageEnteredAt?.articled || fabricCreatedAt(f),
  };
});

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

/** 설계서 편직 기종 · 게이지 · 인치 한 줄 — 'SJ · 28G · 30″' (PC 편직 칸 · 펼친 줄 설계서 띠) */
export const sheetKnitText = (sheet) => {
  const k = sheet?.knitting || {};
  return [k.machineType, k.gauge && `${k.gauge}G`, k.machineInch && `${k.machineInch}″`].filter(Boolean).join(' · ');
};

/** 아이템화됐는데 원단이 없는 설계서 (예전 자료 — 원단을 지웠거나 등록이 안 된 것). 목록에서 사라지지 않게 따로 알림 */
export const articledSheetsWithoutFabric = (designSheets, fabrics) => {
  const fabIds = new Set((fabrics || []).map(f => String(f.id)));
  const sheetIdsFromFabric = new Set((fabrics || []).map(f => String(f.linkedSheetId || '')).filter(Boolean));
  return (designSheets || []).filter(s => s.stage === 'articled' && s.status !== 'dropped' && !s.isArchived
    && !(s.linkedFabricId != null && fabIds.has(String(s.linkedFabricId)))
    && !sheetIdsFromFabric.has(String(s.id)));
};

/**
 * 원단 MOQ(총수량) · MCQ(컬러당) — 원가 엔진 값 그대로 (견적서·가견적서·원가 표와 같은 값, 내수·수출 같음 — 2026-12-13)
 *  c: calculateCost(원단) 결과. 원가 계산기 MOQ·MCQ 칸에 직접 넣은 값이면 manual (자동값은 autoYd)
 */
export const fabricLotQty = (c) => ({
  moqYd: Number(c?.smallLot?.moqYd) || 0,
  moqAutoYd: Number(c?.smallLot?.moqAutoYd) || 0,
  moqManual: Number(c?.smallLot?.moqManualYd) > 0,
  mcqYd: Number(c?.mcq?.yd) || 0,
  mcqAutoYd: Number(c?.mcq?.autoYd) || 0,
  mcqManual: Number(c?.mcq?.manualYd) > 0,
});
