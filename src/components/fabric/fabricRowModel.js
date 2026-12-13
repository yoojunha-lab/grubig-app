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

/** 연결된 설계서 — 원단의 linkedSheetId 우선, 없으면 그 원단을 가리키는 설계서 */
export const findLinkedSheet = (f, designSheets) => (f?.linkedSheetId
  ? (designSheets || []).find(s => String(s.id) === String(f.linkedSheetId))
  : (designSheets || []).find(s => String(s.linkedFabricId) === String(f?.id)));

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
