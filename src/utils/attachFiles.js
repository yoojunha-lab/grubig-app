// ============================================================
// GRUBIG ERP (GRP) - 작은 첨부파일 규칙 — 대표님 요청 2026-12-29 (고객 상담 관리, docs/counsel.md §3)
//  대표님이 고른 방법 '작은 파일만' — 요금제를 안 바꾸고 ERP 데이터(Firestore)에 넣음. 큰 PDF는 안 됨
//  - 한 개 3MB까지. 문서 하나에 1MB까지만 들어가서 900KB씩 나눠 적음 (services/db.js saveFileDocuments)
//  - 파일 내용은 상담 문서가 아니라 따로(counselFiles) — 상담 목록을 열 때 파일까지 다 내려받지 않게. 상담에는 이름 · 크기만
//  - ERP 데이터와 무료 1GB를 같이 써서, 첨부는 모두 합쳐 500MB까지만 (다 차면 ERP 저장이 막히므로)
//  - 3MB가 넘는 사진(jpg · png · webp)은 막지 않고 크기를 줄여서 넣음 (휴대폰 사진이 보통 3~8MB)
//  shrinkPhoto 만 브라우저에서 돌고 나머지는 순수 함수
// ============================================================

const MB = 1024 * 1024;
export const ATTACH_MAX_BYTES = 3 * MB;
export const ATTACH_TOTAL_BYTES = 500 * MB;
export const FILE_PART_BYTES = 900 * 1024;

// 받는 파일 — 확장자로 (열면 프로그램이 도는 파일 · 웹페이지 파일은 안 받음)
const TYPES = {
  jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'], png: ['image', 'image/png'], webp: ['image', 'image/webp'], gif: ['image', 'image/gif'],
  heic: ['photo', 'image/heic'], heif: ['photo', 'image/heif'],
  pdf: ['pdf', 'application/pdf'],
  xlsx: ['sheet', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], xls: ['sheet', 'application/vnd.ms-excel'], csv: ['sheet', 'text/csv'],
  docx: ['doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], doc: ['doc', 'application/msword'],
  pptx: ['doc', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'], ppt: ['doc', 'application/vnd.ms-powerpoint'],
  hwp: ['doc', 'application/x-hwp'], hwpx: ['doc', 'application/hwp+zip'], txt: ['doc', 'text/plain'], zip: ['zip', 'application/zip'],
};
export const ATTACH_ACCEPT = Object.keys(TYPES).map(e => `.${e}`).join(',');
export const ATTACH_TYPE_TEXT = '사진 · PDF · 엑셀 · 워드 · PPT · 한글 · 텍스트 · zip';

const str = (v) => String(v ?? '').trim();
const extOf = (name) => (str(name).match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
/** 종류 — 'image'(화면에서 바로 봄) | 'photo'(아이폰 heic — 내려받기만) | 'pdf' | 'sheet' | 'doc' | 'zip' | ''(안 받음) */
export const attachKind = (name) => TYPES[extOf(name)]?.[0] || '';
export const attachMime = (name) => TYPES[extOf(name)]?.[1] || 'application/octet-stream';

/** 크기 글자 — '850KB' · '2.4MB' */
export const fileSizeText = (bytes) => {
  const n = Number(bytes) || 0;
  return n >= MB ? `${(n / MB).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`;
};

const isBlob = (v) => typeof Blob !== 'undefined' && v instanceof Blob;

/** 첨부 줄 정리 — { id, name, size, parts(나눠 적은 수), addedAt, addedBy } · blob 이 있으면 아직 안 올린 파일(저장하면 올라감) */
export const normalizeAttachments = (list) => {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).map(a => ({
    id: str(a?.id), name: str(a?.name), size: Number(a?.size) || 0, parts: Number(a?.parts) || 0,
    addedAt: str(a?.addedAt), addedBy: str(a?.addedBy),
    ...(isBlob(a?.blob) ? { blob: a.blob } : {}),
  })).filter(a => {
    if (!a.id || !a.name || seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
};

/** 저장할 모양 — 파일 내용(blob)은 빼고 */
export const attachmentsForSave = (list) => normalizeAttachments(list).map(a => {
  const row = { ...a };
  delete row.blob;
  return row;
});

/** 모든 문서의 첨부 크기 합 (500MB까지) */
export const attachTotalBytes = (docs) => (docs || []).reduce((sum, d) => sum + normalizeAttachments(d?.attachments).reduce((s, a) => s + a.size, 0), 0);

/**
 * 넣기 전 확인 — 문제가 있으면 이유 글, 없으면 ''
 *  current: 이 상담에 이미 있는 첨부, totalBytes: 다른 것까지 모두 합친 크기
 */
export const attachProblem = ({ name, size }, { current = [], totalBytes = 0 } = {}) => {
  if (!attachKind(name)) return `넣을 수 없는 종류예요 (${ATTACH_TYPE_TEXT}만)`;
  if (!size) return '빈 파일이에요';
  if (size > ATTACH_MAX_BYTES) return `${fileSizeText(size)} — 한 개 ${fileSizeText(ATTACH_MAX_BYTES).replace('.0', '')}까지만 넣을 수 있어요`;
  if (current.some(a => a.name === name && a.size === size)) return '이미 있는 파일이에요';
  if (totalBytes + size > ATTACH_TOTAL_BYTES) return `첨부파일이 모두 합쳐 ${fileSizeText(ATTACH_TOTAL_BYTES).replace('.0', '')}를 넘어요 — 안 쓰는 첨부를 지워 주세요`;
  return '';
};

/** 줄일 수 있는 사진인지 (3MB가 넘는 jpg · png · webp) */
export const canShrink = ({ name, size }) => size > ATTACH_MAX_BYTES && ['jpg', 'jpeg', 'png', 'webp'].includes(extOf(name));

/** 사진 줄이기 (브라우저) — 긴 쪽 2,400 → 1,600px, jpg. 그래도 크거나 못 읽으면 null */
export const shrinkPhoto = async (file) => {
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { return null; }
  try {
    for (const [side, quality] of [[2400, 0.85], [1600, 0.8]]) {
      const ratio = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const g = canvas.getContext('2d');
      g.fillStyle = '#ffffff';                                  // 투명한 png 바탕이 검게 나오지 않게
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(done => { canvas.toBlob(done, 'image/jpeg', quality); });
      if (blob && blob.size <= ATTACH_MAX_BYTES) return { blob, name: file.name.replace(/\.[^.]+$/, '.jpg') };
    }
    return null;
  } finally {
    bitmap.close();
  }
};

/** 파일 내용 → 조각들 / 조각들 → 파일 내용 (문서 하나 1MB 한도 때문에) */
export const splitFileBytes = (bytes, partSize = FILE_PART_BYTES) => {
  const parts = [];
  for (let at = 0; at < bytes.length; at += partSize) parts.push(bytes.slice(at, at + partSize));
  return parts;
};
export const joinFileBytes = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  parts.forEach(p => { out.set(p, at); at += p.length; });
  return out;
};

/**
 * 저장할 첨부 목록 — 저장소에 있는 것(다른 PC가 그 사이 넣은 것도) − 이 화면에서 지운 것 + 방금 올린 것
 * @param {Array} stored 저장소 문서의 첨부, @param {string[]} removedIds 이 화면에서 지운 id, @param {Array} uploaded 방금 올린 첨부
 */
export const attachmentsAfterSave = (stored, removedIds, uploaded) => {
  const removed = new Set((removedIds || []).map(String));
  return attachmentsForSave([...normalizeAttachments(stored).filter(a => !removed.has(a.id)), ...(uploaded || [])]);
};
