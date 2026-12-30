import { useRef } from 'react';
import {
  cleanStickerForSave, sortStickers, stickerCellValues, stickerFieldsFromFabric, stickerTagOf, STICKER_CARE_MAX_LINES,
} from '../../utils/hangerSticker';
import { buildStickerWorkbook } from '../../utils/hangerStickerExcel';
import { withQrPngs } from '../../utils/hangerStickerQr';
import { loadTemplateBytes, saveXlsxFile, tagFileName, artListText } from '../../utils/templateFile';
import templateUrl from '../../assets/hanger-sticker-template.xlsx?url';

// ============================================================
// GRUBIG ERP - 헹거 스티커 (기타 ▾ 헹거 스티커) 도메인 훅 — 대표님 요청 2026-10-14
//  - Firestore 컬렉션: hangerStickers — 저장 · 삭제 (회사 공통, 다른 직원도 같이 봄)
//  - 저장: 아이템(원단 관리) 필수 — WIDTH·WEIGHT를 아이템에서만 가져오기 때문 (2차 요청: 고칠 수 없음)
//    저장할 때의 아이템 WIDTH·WEIGHT도 같이 저장 (아이템이 나중에 지워졌을 때 쓰는 마지막 값)
//  - 엑셀 다운로드: 양식(src/assets/hanger-sticker-template.xlsx = 대표님 TAG.xlsx 첫 시트) 그대로,
//    고른 스티커를 ART 순서로 1장 = 시트 1장. WIDTH·WEIGHT는 받는 순간의 아이템 값 (만드는 법은 utils/hangerStickerExcel.js)
//  - 칸 계산·저장 모양은 utils/hangerSticker.js, QR은 utils/hangerStickerQr.js
//  - CATEGORY · CONTENT · TYPE · CARE · QR = 아이템 'TAG · 부가 정보' (hangerSticker.stickerTagOf — 2026-12-13)
//  - TAG 목록 설정(CATEGORY · WEIGHT 구분 · CARE · FUNCTION)은 App.saveHangerStickerOptions (settings/general.hangerStickerOptions)
// ============================================================

const COLLECTION = 'hangerStickers';
const newStickerId = () => `hs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

// 양식 받기 · 파일 내려받기 · 파일 이름은 utils/templateFile.js (SWATCH TAG와 같이 씀 — 2026-12-13)
const fileNameFor = (items) => tagFileName('헹거스티커', items.map(s => s.art));
// 확인 창에 보일 ART 목록 (5개까지)
const artList = (list) => artListText(list.map(s => s.art));

export const useHangerSticker = (hangerStickers, savedFabrics, stickerOptions, saveDocToCloud, deleteDocFromCloud, showToast, user) => {
  const savingRef = useRef(false);      // 저장 중 잠금 (빠르게 두 번 눌러도 한 번만)
  const downloadingRef = useRef(false); // 엑셀 만드는 중 잠금

  const fabricOf = (sticker) => (sticker?.fabricId
    ? (savedFabrics || []).find(f => String(f.id) === String(sticker.fabricId)) || null
    : null);

  /** 저장 — editingId가 있으면 그 스티커를 고침. 반환: 저장한 문서 (못 했거나 취소하면 null) */
  const saveSticker = async (input, editingId = null) => {
    if (savingRef.current) return null;
    const clean = cleanStickerForSave(input, stickerOptions?.careItems);
    if (!clean.fabricId) {
      showToast('아이템을 골라 주세요. WIDTH·WEIGHT를 아이템에서 가져와요.', 'error');
      return null;
    }
    if (!clean.art) {
      showToast('ART를 넣어 주세요.', 'error');
      return null;
    }
    const existing = editingId ? (hangerStickers || []).find(s => s.id === editingId) : null;
    // 같은 ART 스티커가 또 생길 때만 한 번 물어봄 (고쳐 저장할 때 ART가 그대로면 묻지 않음)
    const artChanged = !existing || String(existing.art || '').toUpperCase() !== clean.art;
    const sameArt = (hangerStickers || []).filter(s => s.id !== editingId && String(s.art || '').toUpperCase() === clean.art);
    if (artChanged && sameArt.length > 0 && !window.confirm(
      `ART ${clean.art} 스티커가 이미 ${sameArt.length}장 있어요.\n그래도 저장할까요? (같은 ART 스티커가 ${sameArt.length + 1}장이 돼요)`,
    )) return null;

    // WIDTH·WEIGHT는 지금 아이템 값으로 (아이템이 지워졌으면 입력 창에 남아 있던 마지막 값 그대로)
    const fabric = fabricOf(clean);
    const fromFabric = fabric ? stickerFieldsFromFabric(fabric) : null;
    const spec = fromFabric ? { width: fromFabric.width, weight: fromFabric.weight } : {};
    // CATEGORY · CONTENT · TYPE · CARE · QR도 지금 아이템 TAG 정보로 적어 둠 (아이템이 지워졌을 때 쓰는 마지막 값 — 2026-12-13)
    const tag = fabric ? stickerTagOf(clean, fabric) : null;
    const tagFields = tag ? { title: tag.title, content: tag.content, type: tag.type, care: tag.care, qr: tag.qr } : {};

    const now = new Date().toISOString();
    const who = user?.displayName || user?.email?.split('@')[0] || 'Unknown';
    // 문서를 통째로 덮어쓰는 저장 — 기존 문서를 먼저 깔고 입력 값을 얹음 (입력 창에 없는 칸이 생겨도 지워지지 않게, 저장 규약)
    const docToSave = {
      ...(existing || {}),
      ...clean,
      ...spec,
      ...tagFields,
      id: editingId || newStickerId(),
      createdAt: existing?.createdAt || now,
      createdBy: existing?.createdBy || who,
      updatedAt: now,
      updatedBy: who,
    };
    savingRef.current = true;
    try {
      const ok = await saveDocToCloud(COLLECTION, docToSave);
      if (ok === false) return null; // 실패 알림은 saveDocToCloud가 띄움 — 입력값은 그대로
      showToast(`'${clean.art}' 스티커를 저장했어요.`, 'success');
      return docToSave;
    } finally {
      savingRef.current = false;
    }
  };

  /** 삭제 (되돌릴 수 없음 확인). 반환: 지웠으면 true */
  const deleteSticker = async (id) => {
    const target = (hangerStickers || []).find(s => s.id === id);
    if (!target) return false;
    if (!window.confirm(`'${target.art || '이름 없음'}' 스티커를 지울까요?\n지우면 되돌릴 수 없어요.`)) return false;
    const ok = await deleteDocFromCloud(COLLECTION, id);
    if (ok === false) return false;
    showToast('스티커를 지웠어요.', 'success');
    return true;
  };

  /**
   * 엑셀 다운로드 — 고른 스티커를 ART 순서로 (1장 = 시트 1장). WIDTH·WEIGHT는 지금 아이템 값
   *  받기 전에 한 번에 확인: QR 없음 · WIDTH/WEIGHT 빈 칸 · CATEGORY/CONTENT/TYPE 빈 칸 · CARE가 칸(2줄)보다 많음. 반환: 받았으면 true
   *  itemOf: 스티커 → 아이템을 직접 줄 때 (설계서 화면 [헹거 스티커 엑셀] — 저장 전 설계서 값 · 2026-12-13). 없으면 원단 관리에서 찾음
   */
  const downloadStickers = async (list, { itemOf = null } = {}) => {
    if (downloadingRef.current) return false;
    const items = sortStickers((list || []).filter(Boolean));
    if (items.length === 0) {
      showToast('엑셀로 받을 스티커를 골라 주세요.', 'error');
      return false;
    }
    const cells = items.map(s => ({ sticker: s, values: stickerCellValues(s, itemOf ? itemOf(s) : fabricOf(s)) }));
    //  Article 이 아직 없는 설계서에서 받을 때 (SWATCH TAG 와 같은 안내 · 이름 — 2026-12-30, 예전엔 알림이 "'' 스티커를…"로 나왔음)
    const noArt = items.filter(s => !String(s.art || '').trim());
    const noQr = cells.filter(c => !c.values.qr.trim()).map(c => c.sticker);
    const noSpec = cells.filter(c => !c.values.width.trim() || !c.values.weight.trim()).map(c => c.sticker);
    // CATEGORY · CONTENT · TYPE은 아이템 'TAG · 부가 정보' 값 — 아이템에 아직 안 넣었으면 빈 칸으로 찍힘 (디버깅 2026-12-14 더함)
    const noTag = cells.filter(c => !c.values.title.trim() || !c.values.content.trim() || !c.values.type.trim()).map(c => c.sticker);
    const careOver = cells.filter(c => c.values.care.split('\n').filter(Boolean).length > STICKER_CARE_MAX_LINES).map(c => c.sticker);
    const warnings = [
      noArt.length && `· Article 번호가 없는 스티커 ${noArt.length}장 — ART 자리를 비워요`,
      noQr.length && `· QR이 없는 스티커 ${noQr.length}장 (${artList(noQr)}) — QR 자리를 비워요`,
      noSpec.length && `· WIDTH·WEIGHT가 빈 스티커 ${noSpec.length}장 (${artList(noSpec)}) — 원단 관리에서 폭·gsm을 넣어 주세요`,
      noTag.length && `· CATEGORY·CONTENT·TYPE 중 빈 칸이 있는 스티커 ${noTag.length}장 (${artList(noTag)}) — 그 원단 'TAG · 부가 정보'에 넣어 주세요`,
      careOver.length && `· CARE가 ${STICKER_CARE_MAX_LINES}개보다 많은 스티커 ${careOver.length}장 (${artList(careOver)}) — 칸이 ${STICKER_CARE_MAX_LINES}줄이라 잘릴 수 있어요`,
    ].filter(Boolean);
    if (warnings.length > 0 && !window.confirm(`확인해 주세요.\n${warnings.join('\n')}\n\n그래도 엑셀로 받을까요?`)) return false;

    downloadingRef.current = true;
    try {
      const template = await loadTemplateBytes(templateUrl, '스티커');
      saveXlsxFile(buildStickerWorkbook(template, await withQrPngs(cells)), fileNameFor(items));
      showToast(items.length === 1
        ? `'${items[0].art || '이름 없음'}' 스티커를 엑셀로 받았어요.`
        : `스티커 ${items.length}장을 엑셀로 받았어요. 한 번에 인쇄하려면 엑셀 인쇄 설정에서 '전체 통합 문서 인쇄'를 고르세요.`, 'success');
      return true;
    } catch (e) {
      console.error('헹거 스티커 엑셀 만들기 실패', e);
      showToast(`엑셀을 만들지 못했어요: ${e?.message || e}`, 'error');
      return false;
    } finally {
      downloadingRef.current = false;
    }
  };

  return { saveSticker, deleteSticker, downloadStickers };
};
