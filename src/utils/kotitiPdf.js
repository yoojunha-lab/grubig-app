import { parseKotitiReport } from './kotitiReport';

// ============================================================
// 브라우저에서 성적서 PDF → 글자 조각 → KOTITI 성적서 내용 (2026-11-29)
//  pdfjs-dist 는 PDF 를 올릴 때만 불러옴 (앱을 처음 열 때 무거워지지 않게)
//  PDF 파일 자체는 저장하지 않음 — 지금처럼 구글 드라이브 '시험 성적서' 폴더에 (대표님 결정 2026-11-29)
// ============================================================

let pdfjsPromise = null;
const loadPdfjs = () => {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    }).catch((e) => { pdfjsPromise = null; throw e; });
  }
  return pdfjsPromise;
};

/** PDF 파일 → [{ items: [{ str, x, y, w }] }] (쪽마다) */
export const readPdfPages = async (file) => {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  //  다 읽으면 불러오기 작업(task)을 닫음 — pdfjs 6판은 문서(doc)가 아니라 task.destroy() (2026-11-29 확인)
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  const doc = await task.promise;
  try {
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const tc = await (await doc.getPage(p)).getTextContent();
      pages.push({ items: tc.items.map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width })) });
    }
    return pages;
  } finally {
    if (typeof task.destroy === 'function') task.destroy();
  }
};

/** 성적서 PDF → 읽은 내용 (utils/kotitiReport.parseKotitiReport) — 글자가 없는 스캔본이면 ok: false */
export const readKotitiPdf = async (file) => {
  const pages = await readPdfPages(file);
  const textCount = pages.reduce((n, p) => n + p.items.filter(i => String(i.str || '').trim()).length, 0);
  if (textCount < 20) return { ok: false, scanned: true };
  return parseKotitiReport(pages);
};
