import { todayLocalISO } from './helpers';

// ============================================================
// 양식 엑셀 파일 받아 두기 · 만든 엑셀 내려받기 — 헹거 스티커 · SWATCH TAG 공용 (2026-12-13 useHangerSticker에서 꺼냄, 브라우저 전용)
// ============================================================

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// 양식 파일은 주소마다 한 번만 받아 둠 — 엑셀(zip) 파일이 맞을 때만 ('PK'로 시작)
//  배포 뒤 예전 화면을 새로고침 안 하고 쓰면 옛 양식 주소가 없어서 호스팅이 첫 화면(HTML)을 돌려줌
//  → 그걸 담아 두면 그 창에서는 계속 실패하므로 담지 않고 새로고침을 안내
const cache = new Map();
export const loadTemplateBytes = async (url, label = '양식') => {
  if (cache.has(url)) return cache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${label} 양식 파일을 받지 못했어요.`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('프로그램이 새로 바뀌었어요. 새로고침(F5) 후 다시 받아 주세요.');
  cache.set(url, bytes);
  return bytes;
};

// 파일 이름에 못 쓰는 글자 빼기
export const safeFilePart = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();

/** 여러 장이면 '이름_N장_날짜.xlsx', 한 장이면 '이름_ART.xlsx' */
export const tagFileName = (prefix, arts, extra = '') => (arts.length === 1
  ? `${prefix}_${safeFilePart(arts[0]) || '이름없음'}.xlsx`
  : `${prefix}${extra ? `_${safeFilePart(extra)}` : ''}_${arts.length}장_${todayLocalISO()}.xlsx`);

/** 파일 내려받기 (엑셀 · 첨부파일) */
export const saveBlobFile = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
export const saveXlsxFile = (bytes, fileName) => saveBlobFile(new Blob([bytes], { type: XLSX_MIME }), fileName);

/** 확인 창에 보일 ART 목록 (5개까지) */
export const artListText = (arts, unit = '장') => arts.slice(0, 5).map(a => a || '이름 없음').join(', ') + (arts.length > 5 ? ` 외 ${arts.length - 5}${unit}` : '');
