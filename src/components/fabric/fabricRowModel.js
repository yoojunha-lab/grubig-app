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
