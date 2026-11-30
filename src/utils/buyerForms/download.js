import { buyerFormOf } from './index';
import { fillXlsxForm } from './fillXlsxForm';
import kolonSportUrl from '../../assets/buyer-forms/kolon-sport-test-request.xlsx?url';

// ============================================================
// 바이어 양식 엑셀 받기 (브라우저 전용 — 양식 파일 주소는 Vite 가 정함)
//  새 양식을 넣으면 TEMPLATE_URLS 에 한 줄 (utils/buyerForms/index.js 맨 위 '새 바이어 양식 넣는 법')
// ============================================================

const TEMPLATE_URLS = {
  kolonSport: kolonSportUrl,
};
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// 양식 파일은 한 번만 받아 둠 — 엑셀(zip) 파일이 맞을 때만 ('PK'로 시작 — 헹거 스티커 양식과 같은 이유)
const cache = new Map();
const loadTemplate = async (formId) => {
  if (cache.has(formId)) return cache.get(formId);
  const url = TEMPLATE_URLS[formId];
  if (!url) throw new Error('이 양식 파일이 아직 없어요.');
  const res = await fetch(url);
  if (!res.ok) throw new Error('양식 파일을 받지 못했어요.');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('프로그램이 새로 바뀌었어요. 새로고침(F5) 후 다시 받아 주세요.');
  cache.set(formId, bytes);
  return bytes;
};

const safe = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();

/** 파일 이름 — 코오롱스포츠_시험분석신청서_PW1060_F-26M011_2026-11-30.xlsx */
export const buyerFormFileName = (rec) => {
  const form = buyerFormOf(rec?.request?.form);
  return `${[form?.fileName || '시험의뢰서', safe(rec?.articleNo), safe(rec?.orderNo), safe(rec?.request?.requestDate)].filter(Boolean).join('_')}.xlsx`;
};

/** 기록 → 양식 엑셀 파일 받기 — ctx { settings, fabric } */
export const downloadBuyerForm = async (rec, ctx = {}) => {
  const form = buyerFormOf(rec?.request?.form);
  if (!form) throw new Error('등록된 바이어 양식이 아니에요.');
  const bytes = fillXlsxForm(await loadTemplate(form.id), form.toFill(rec, ctx));
  const url = URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME }));
  const a = document.createElement('a');
  a.href = url;
  a.download = buyerFormFileName(rec);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
