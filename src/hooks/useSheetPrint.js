import { useCallback, useState } from 'react';

// ============================================================
// A4 종이 인쇄 — body.printing-sheet 동안 .sheet-print-root 만 찍힘 (index.css)
//  시험성적서 화면(KOTITI 의뢰서 · FDS) · 설계서 '성적서 · FDS' 칸이 같이 씀 (2026-12-13 — 예전엔 시험성적서 화면 안에만 있었음)
//  startPrint(kind, data, title): printJob 을 세우고 → 그려진 뒤 인쇄 창 → 인쇄가 끝나면(afterprint · 1분 뒤) 정리
//  화면은 printJob.kind 를 보고 인쇄 종이(FdsPrintSheet · KotitiRequestPrint)를 그림
// ============================================================

/** 파일 이름에 쓸 글자만 (인쇄 창 '저장' 파일 이름 = document.title) */
export const printSafeName = (v) => String(v ?? '').replace(/[^a-zA-Z0-9가-힣\s-]/g, '').trim();

export const useSheetPrint = () => {
  const [printJob, setPrintJob] = useState(null); // { kind, data }

  const startPrint = useCallback((kind, data, title = '') => {
    setPrintJob({ kind, data });
    const oldTitle = document.title;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.title = oldTitle;
      document.body.classList.remove('printing-sheet');
      window.removeEventListener('afterprint', cleanup);
      setPrintJob(null);
    };
    document.body.classList.add('printing-sheet');
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      if (title) document.title = title;
      try { window.print(); } finally { setTimeout(cleanup, 60000); }
    }, 300);
  }, []);

  return { printJob, startPrint };
};
