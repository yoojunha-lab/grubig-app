import { useRef } from 'react';
import { swatchCellValues, swatchMissing, cleanTagInfo } from '../../utils/tagInfo';
import { buildSwatchWorkbook } from '../../utils/swatchTagExcel';
import { withQrPngs } from '../../utils/hangerStickerQr';
import { loadTemplateBytes, saveXlsxFile, tagFileName, artListText } from '../../utils/templateFile';
import { compareArticle, editorNameOf } from '../../utils/helpers';
import { linkedSheetLookup } from '../../components/fabric/fabricRowModel';
import swatchTemplateUrl from '../../assets/swatch-tag-template.xlsx?url';

// ============================================================
// GRUBIG ERP - TAG · 부가 정보 도메인 훅 (대표님 요청 2026-12-13)
//  - SWATCH TAG 엑셀 받기 — 설계서 · 원가 계산기 'TAG · 부가 정보' 칸 [SWATCH TAG 엑셀] (하나), 고객 상담 [TAG 뽑기] (스와치 원단 한 번에)
//    양식 = EZ-TEX TAG 엑셀 그대로 (utils/swatchTagExcel.js), 원단 하나 = 시트 하나, Article 순서
//  - 헹거 스티커 엑셀 받기 (설계서 · 원가 계산기에서 하나) — 헹거 스티커 엔진 그대로 (useHangerSticker.downloadStickers)
//    그 원단으로 저장된 헹거 스티커가 있으면 그 스티커의 ART · 아래 설명을 같이
//  - EZ-TEX TAG 가져오기 저장 — 원단 tagInfo + 연결된 설계서 tagInfo (같은 값)
//  - 칸 계산은 utils/tagInfo.js
// ============================================================

export const useTagInfo = ({ savedFabrics, designSheets, hangerStickers, tagOptions, saveDocToCloud, showToast, user, downloadStickers }) => {
  const busyRef = useRef(false);

  /**
   * SWATCH TAG 엑셀 받기
   * @param {object[]} items 원단 모양 (원단 문서 · utils/tagInfo.tagItemFromSheet)
   * @param {{ fileExtra?: string }} opts 여러 장일 때 파일 이름에 붙일 말 (예: 고객사)
   * @returns {Promise<boolean>} 받았으면 true
   */
  const downloadSwatches = async (items, { fileExtra = '' } = {}) => {
    if (busyRef.current) return false;
    const list = (items || []).filter(Boolean).sort((a, b) => compareArticle(a.article, b.article));
    if (list.length === 0) {
      showToast('SWATCH TAG를 뽑을 원단이 없어요.', 'error');
      return false;
    }
    const cells = list.map(it => ({ values: swatchCellValues(it) }));
    // 받기 전에 한 번에 확인 — 칸마다 빈 원단 (원단 하나면 '…이 비어 있어요', 여러 개면 '…이 빈 원단 n개 (PW1001, …)')
    //  디버깅 2026-12-14: 하나일 때 글자를 잘라 만들어서 'QR이 없는 — …'처럼 깨졌음 → 문장을 따로 둠
    const one = list.length === 1;
    const lines = [
      ['ART', 'Article 번호가 없어요', 'Article 번호가 없는 원단'],
      ['FABRICATION', 'FABRICATION이 비어 있어요', 'FABRICATION이 빈 원단'],
      ['CONTENT', 'CONTENT(혼용률)가 비어 있어요', 'CONTENT(혼용률)가 빈 원단'],
      ['WIDTH·WEIGHT', 'WIDTH·WEIGHT가 비어 있어요 — 폭 · gsm을 넣어 주세요', 'WIDTH·WEIGHT가 빈 원단'],
      ['QR', 'QR이 없어요 — QR 자리를 비워요', 'QR이 없는 원단 (QR 자리를 비워요)'],
    ].map(([key, oneText, manyText]) => {
      const hit = cells.filter(c => swatchMissing(c.values).includes(key));
      if (!hit.length) return '';
      return one ? `· ${oneText}` : `· ${manyText} ${hit.length}개 (${artListText(hit.map(c => c.values.art), '개')})`;
    }).filter(Boolean);
    if (lines.length > 0 && !window.confirm(`확인해 주세요${one && cells[0].values.art ? ` (${cells[0].values.art})` : ''}.\n${lines.join('\n')}\n\n그래도 엑셀로 받을까요?`)) return false;

    busyRef.current = true;
    try {
      const template = await loadTemplateBytes(swatchTemplateUrl, 'SWATCH TAG');
      const pages = await withQrPngs(cells);
      const arts = cells.map(c => c.values.art);
      saveXlsxFile(buildSwatchWorkbook(template, pages), tagFileName('SWATCH_TAG', arts, fileExtra));
      showToast(list.length === 1
        ? `'${arts[0] || '이름 없음'}' SWATCH TAG를 엑셀로 받았어요.`
        : `SWATCH TAG ${list.length}장을 엑셀로 받았어요. 한 번에 인쇄하려면 엑셀 인쇄 설정에서 '전체 통합 문서 인쇄'를 고르세요.`, 'success');
      return true;
    } catch (e) {
      console.error('SWATCH TAG 엑셀 만들기 실패', e);
      showToast(`엑셀을 만들지 못했어요: ${e?.message || e}`, 'error');
      return false;
    } finally {
      busyRef.current = false;
    }
  };

  /**
   * 헹거 스티커 엑셀 받기 — 아이템 하나 (설계서 · 원가 계산기 화면 값 그대로)
   *  그 원단으로 저장된 스티커가 있으면(가장 최근) 그 스티커의 ART · 아래 설명, 없으면 아이템 Article · 아래 설명 없이
   */
  const downloadHangerForItem = async (item) => {
    if (!item) return false;
    const fid = String(item.id || '');
    const saved = fid
      ? (hangerStickers || []).filter(s => String(s.fabricId || '') === fid)
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]
      : null;
    const sticker = saved || { fabricId: fid, art: String(item.article || '').trim().toUpperCase(), note: '' };
    return downloadStickers([sticker], { itemOf: () => item });
  };

  /**
   * 원단 여러 개 TAG 정보 저장 — 원단 문서 tagInfo + 연결된 설계서 tagInfo (EZ-TEX TAG 가져오기)
   * @param {Array<{ fabricId, tagInfo }>} updates
   * @param {(done: number, total: number) => void} [onProgress]
   * @returns {Promise<{ saved: number, failed: string[] }>}
   */
  const saveFabricTagInfos = async (updates, onProgress) => {
    const findSheet = linkedSheetLookup(designSheets);
    const fabricById = new Map((savedFabrics || []).map(f => [String(f.id), f]));
    const now = new Date().toISOString();
    const who = editorNameOf(user) || 'Unknown';
    const list = (updates || []).filter(u => fabricById.has(String(u.fabricId)));
    let saved = 0;
    const failed = [];
    // 열 개씩 같이 (한꺼번에 수백 개를 보내지 않게)
    for (let i = 0; i < list.length; i += 10) {
      await Promise.all(list.slice(i, i + 10).map(async ({ fabricId, tagInfo }) => {
        const fabric = fabricById.get(String(fabricId));
        const clean = cleanTagInfo(tagInfo, tagOptions);
        const ok = await saveDocToCloud('fabrics', { ...fabric, tagInfo: clean, tagInfoUpdatedAt: now, tagInfoUpdatedBy: who });
        if (ok === false) { failed.push(fabric.article || fabricId); return; }
        const sheet = findSheet(fabric);
        if (sheet) {
          const okSheet = await saveDocToCloud('designSheets', { ...sheet, tagInfo: clean });
          if (okSheet === false) { failed.push(`${fabric.article || fabricId} 설계서`); return; }
        }
        saved += 1;
      }));
      onProgress?.(Math.min(i + 10, list.length), list.length);
    }
    return { saved, failed };
  };

  return { downloadSwatches, downloadHangerForItem, saveFabricTagInfos };
};
