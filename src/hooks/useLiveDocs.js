import { useEffect, useRef } from 'react';

// ============================================================
// 저장소 목록에서 문서 찾기 — 늘 지금 것으로 (고객 상담 · LAB-DIP 공용, 2026-12-30)
//  저장 · '저장할까요?'를 기다리는 동안 목록이 바뀌어도(다른 PC가 고침 · 방금 내가 저장함) 옛 값을 보지 않게.
//  방금 저장한 것이 목록에 아직 안 왔으면 저장한 것으로 (remember)
// ============================================================

const isNewer = (a, b) => String(a?.updatedAt || '') > String(b?.updatedAt || '');

export const useLiveDocs = (docs) => {
  const listRef = useRef(docs);
  const lastSavedRef = useRef(null);
  useEffect(() => {
    listRef.current = docs;
    const mine = lastSavedRef.current;
    const listed = mine && (docs || []).find(d => String(d.id) === String(mine.id));
    if (listed && !isNewer(mine, listed)) lastSavedRef.current = null;
  }, [docs]);

  const listDocs = () => listRef.current || [];
  const listedDoc = (id) => listDocs().find(d => String(d.id) === String(id)) || null;
  const findDoc = (id) => {
    const listed = listedDoc(id);
    const mine = lastSavedRef.current;
    return mine && String(mine.id) === String(id) && (!listed || isNewer(mine, listed)) ? mine : listed;
  };
  /** 저장이 끝난 문서 — 목록에 올 때까지만 이것으로 (이미 와 있으면 안 적음 — 뒤에 다른 PC가 고치거나 지운 것을 놓치지 않게) */
  const remember = (doc) => {
    const listed = listedDoc(doc.id);
    lastSavedRef.current = listed && !isNewer(doc, listed) ? null : doc;
  };
  /** 지운 문서 */
  const forget = (id) => { if (String(lastSavedRef.current?.id) === String(id)) lastSavedRef.current = null; };

  return { listDocs, findDoc, remember, forget };
};
