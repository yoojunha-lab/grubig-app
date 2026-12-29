import { useState, useRef, useMemo, useEffect } from 'react';
import {
  makeBlankCounsel, normalizeCounsel, cleanCounselForSave, counselCompareShape, validateCounsel, nextCounselNo, counselDocId,
  duplicateCounsel, refreshFabricRows, fabricMapOf, defaultCounselKind, mergeCounsel,
} from '../../utils/counselModel';
import { attachmentsAfterSave, attachMime, attachTotalBytes, normalizeAttachments } from '../../utils/attachFiles';

// ============================================================
// GRUBIG ERP (GRP) - 영업 ▾ 고객 상담 관리 도메인 훅 — 2026-12-13 (docs/counsel.md)
//  - Firestore 컬렉션: counsels
//  - 작성 중인 상담은 이 훅(App)이 들고 있어서 다른 메뉴에 다녀와도 그대로 (LAB-DIP와 같음)
//  - 저장 안 한 변경(counselDirty): 저장될 모양으로 비교(counselCompareShape) — 즐겨찾기는 누르면 바로 저장이라 빠지고,
//    원단 줄은 담긴 원단만 봄 (폭 · 중량은 저장할 때 지금 원단 값으로 다시 적히는 칸이라)
//  - 상담 번호는 저장할 때 붙음 (상담일 '20261213-001'). 새 상담은 문서 id = 번호로 '없을 때만 만들기'
//    — 두 PC가 동시에 저장해도 번호가 겹치지 않음. 한 번 붙은 번호는 상담일을 고쳐도 그대로 (EZ-TEX와 같음)
//  - 원단 줄은 저장할 때마다 지금 원단 값(Article · 원단명 · 폭 · 중량)으로 다시 적어 둠 — 원단을 나중에 지워도 마지막 값이 남게
//  - 첨부파일(2026-12-29 — 한 개 3MB까지): [저장]할 때 파일을 먼저 올리고(counselFiles) 상담에는 이름 · 크기만. 상담 저장이 안 되면 올린 파일은 지움
//    지운 첨부는 상담이 저장된 뒤에 파일도 지움 · 상담을 지우면 파일도 같이 · 복제할 때는 안 가져감 (규칙은 utils/attachFiles.js)
//  - 두 PC가 같은 상담을 고치면(2026-12-30): 이 화면에서 안 고친 칸은 저장소 값 그대로 (mergeCounsel). 다른 곳에서 지운 상담은 물어보고 새 번호로
//  - 계산 규칙은 utils/counselModel.js
// ============================================================

const COLLECTION = 'counsels';
const FILES = 'counselFiles';
const GONE = '상담을 찾을 수 없어요. 다른 곳에서 지웠을 수 있어요.';
const SAVING = '저장하는 중이에요. 잠시만 기다려 주세요.';
const snapshotOf = (c) => JSON.stringify(counselCompareShape(c));

export const useCounsel = (counsels, savedFabrics, saveDocToCloud, createDocToCloud, deleteDocFromCloud, showToast, user, fileCloud, counselKinds) => {
  const userName = () => user?.displayName || user?.email?.split('@')[0] || 'Unknown';
  // 즐겨찾기는 사람마다 — 이메일로 (이름은 겹칠 수 있어서)
  const favoriteKey = String(user?.email || user?.uid || userName());

  const [counselInput, setCounselInput] = useState(() => makeBlankCounsel({ counselor: userName() }));
  const [editingCounselId, setEditingCounselId] = useState(null);
  // 마지막으로 불러오거나 저장했을 때의 모양 — 지금 값과 다르면 '저장 안 한 변경'
  const [baseline, setBaseline] = useState(() => snapshotOf(makeBlankCounsel({ counselor: userName() })));
  const savingRef = useRef(false); // 저장 · 삭제 중 잠금 (빠르게 두 번 눌러도 한 번만)
  const screenRef = useRef(0);     // 화면에 띄운 상담이 바뀔 때마다 +1 — 저장을 기다리는 동안 다른 상담을 열었는지

  const counselDirty = useMemo(() => snapshotOf(counselInput) !== baseline, [counselInput, baseline]);

  // 저장소 상담 — 늘 지금 것으로 (저장 · '저장할까요?'를 기다리는 동안 바뀐 것까지). 방금 저장한 것이 목록에 아직 안 왔으면 저장한 것으로
  const listRef = useRef(counsels);
  const lastSavedRef = useRef(null);
  const isNewer = (a, b) => String(a?.updatedAt || '') > String(b?.updatedAt || '');
  useEffect(() => {
    listRef.current = counsels;
    const mine = lastSavedRef.current;
    const listed = mine && (counsels || []).find(d => String(d.id) === String(mine.id));
    if (listed && !isNewer(mine, listed)) lastSavedRef.current = null;
  }, [counsels]);
  const findDoc = (id) => {
    const listed = (listRef.current || []).find(d => String(d.id) === String(id)) || null;
    const mine = lastSavedRef.current;
    return mine && String(mine.id) === String(id) && (!listed || isNewer(mine, listed)) ? mine : listed;
  };

  // 화면에 상담을 띄우고 그 모양을 기준으로
  const show = (c, id, base = c) => {
    screenRef.current += 1;
    setCounselInput(c);
    setEditingCounselId(id);
    setBaseline(snapshotOf(base));
  };

  /** 새 상담 — 새 문서는 빈 양식 기준 (팝업 규약 §4) */
  const newCounsel = () => show(makeBlankCounsel({ counselor: userName(), kind: defaultCounselKind(counselKinds) }), null);

  /** 저장된 상담 열기 — 반환: 열었으면 true */
  const openCounsel = (id) => {
    const found = findDoc(id);
    if (!found) return false;
    show(normalizeCounsel(found), found.id);
    return true;
  };

  /** 복제 — 같은 원단 · 스와치 원단으로 새 상담 (고객사 · 번호 · 진행 기록 없이). 저장 전에 나가면 물어봄 */
  const duplicateCounselById = (id) => {
    const src = findDoc(id);
    if (!src) { showToast(GONE, 'error'); return false; }
    show(duplicateCounsel(src, { counselor: userName() }), null, makeBlankCounsel({ counselor: userName() }));
    showToast('복제했어요. 고객사를 고르고 저장하면 번호가 붙어요.', 'success');
    return true;
  };

  /** 저장 안 한 변경 버리기 ('저장할까요?'의 [저장 안 함]) — 저장된 상담이면 저장된 모양으로, 새 상담이면 빈 양식으로 */
  const discardCounsel = () => {
    if (editingCounselId && openCounsel(editingCounselId)) return;
    newCounsel();
  };

  // 파일 지우기 — 상담은 이미 저장/삭제됐으므로 실패해도 알림 없이 기록만 (상담에는 안 보임)
  const dropFiles = (files) => Promise.all((files || []).map(a =>
    fileCloud.remove(FILES, a.id, a.parts).catch(e => console.error('첨부파일 지우기 실패', a.name, e))));

  /** 첨부파일 내용 — 아직 안 올린 파일은 화면에 있는 것, 저장된 파일은 받아 옴. 실패하면 오류를 던짐 */
  const loadAttachment = async (a) => {
    if (a.blob) return a.blob;
    const bytes = await fileCloud.load(FILES, a.id, a.parts);
    if (bytes.length !== a.size) throw new Error('파일이 온전하지 않아요');
    return new Blob([bytes], { type: attachMime(a.name) });
  };

  /**
   * 저장 — 반환: 저장된 문서 (확인에 막히거나 실패하면 null — 입력값은 그대로)
   */
  const saveCounsel = async () => {
    if (savingRef.current) { showToast(SAVING, 'info'); return null; }
    const src = counselInput;
    const screen = screenRef.current;
    const before = JSON.parse(baseline);
    const fabricMap = fabricMapOf(savedFabrics);
    const input = cleanCounselForSave(src);
    // 상담일은 적은 그대로 확인 (비우면 오늘로 채워진 값이 와서 말없이 오늘로 저장되던 것)
    const problem = validateCounsel({ ...input, counselDate: src.counselDate });
    if (problem) { showToast(problem, 'error'); return null; }

    const now = new Date().toISOString();
    const who = userName();
    const uploaded = [];

    savingRef.current = true;
    let saved = false;
    try {
      for (const a of normalizeAttachments(src.attachments).filter(x => x.blob)) {
        try {
          const parts = await fileCloud.save(FILES, a.id, new Uint8Array(await a.blob.arrayBuffer()));
          uploaded.push({ ...a, parts, addedAt: now, addedBy: who });
        } catch (e) {
          showToast(`첨부파일 '${a.name}'을(를) 올리지 못해서 상담을 저장하지 않았어요: ${e?.message || '네트워크 오류'}`, 'error');
          return null;
        }
      }

      // 저장소 상담은 파일을 다 올린 뒤에 봄 — 올리는 동안 다른 PC가 넣은 첨부 · 고친 칸까지
      let selfId = editingCounselId || '';
      let existing = selfId ? findDoc(selfId) : null;
      // 다른 곳에서 지웠거나, 지운 번호를 새 상담이 다시 쓴 것 (만든 때가 다름) — 그대로 저장하면 남의 상담을 덮어씀
      if (selfId && (!existing || (existing.createdAt && src.createdAt && existing.createdAt !== src.createdAt))) {
        if (!window.confirm(`상담 ${src.counselNo}은(는) 다른 곳에서 지워졌어요.\n지금 화면 내용으로 새 상담을 만들까요? (전에 올린 첨부파일은 같이 지워져서 빠져요)`)) return null;
        selfId = '';
        existing = null;
      }
      const { counsel: clean, took } = existing ? mergeCounsel(input, before, cleanCounselForSave(existing)) : { counsel: input, took: false };
      const storedFiles = normalizeAttachments(existing?.attachments);
      const removedFiles = storedFiles.filter(a => (src.attachRemoved || []).includes(a.id));
      const base = {
        // 폼에 없는 칸(즐겨찾기 · 나중에 생길 칸)은 저장소 값 유지 (저장 규약 §3)
        ...(existing || {}),
        ...clean,
        // 원단 줄은 지금 원단 값으로 다시 적어 둠 (화면은 원래 지금 값을 보여 주므로 비교에는 안 걸림)
        fabrics: refreshFabricRows(clean.fabrics, fabricMap),
        swatch: { ...clean.swatch, fabrics: refreshFabricRows(clean.swatch.fabrics, fabricMap) },
        // 첨부파일 — 저장소에 있는 것(다른 PC가 그 사이 넣은 것도 그대로) − 여기서 지운 것 + 새로 올린 것
        attachments: attachmentsAfterSave(storedFiles, src.attachRemoved, uploaded),
        favoriteBy: existing?.favoriteBy || src.favoriteBy || [],
        authorName: existing?.authorName || src.authorName || who,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        updatedBy: who,
      };

      let toSave;
      let bumpedNote = '';
      if (selfId) {
        toSave = { ...base, id: selfId, counselNo: String(existing.counselNo || clean.counselNo || nextCounselNo(listRef.current, clean.counselDate)) };
        const ok = await saveDocToCloud(COLLECTION, toSave);
        if (ok === false) return null; // 실패 알림은 saveDocToCloud가 띄움
      } else {
        // 새 상담 — 문서 id를 번호로 만들어 '없을 때만' 만듦. 다른 PC가 방금 그 번호를 썼으면 다음 번호로
        const taken = [];
        let counselNo = nextCounselNo(listRef.current, clean.counselDate);
        for (let tries = 0; ; tries += 1) {
          toSave = { ...base, id: counselDocId(counselNo), counselNo };
          const res = await createDocToCloud(COLLECTION, toSave);
          if (res === true) break;
          if (res === false) return null; // 실패 알림은 createDocToCloud가 띄움
          if (tries >= 4) {
            showToast(`상담 번호 ${counselNo} — 같은 번호 상담이 이미 있어요. 잠시 뒤 다시 저장해 주세요.`, 'error');
            return null;
          }
          taken.push({ counselNo });
          counselNo = nextCounselNo([...(listRef.current || []), ...taken], clean.counselDate);
          bumpedNote = ' (다른 곳에서 같은 번호를 먼저 써서 다음 번호를 붙였어요)';
        }
      }
      saved = true;
      lastSavedRef.current = toSave;
      dropFiles(removedFiles);
      const { id, counselNo } = toSave;
      const savedText = selfId ? `상담 ${counselNo} 저장했어요.${took ? ' (그 사이 다른 곳에서 고친 칸도 그대로 남겼어요)' : ''}` : `상담 ${counselNo} 새로 저장했어요.${bumpedNote}`;
      // 저장을 기다리는 동안 다른 상담을 열었으면 그 화면은 건드리지 않음 (앞 상담 번호 · 첨부가 섞여 다음 저장 때 앞 상담을 덮어쓰던 것 — 2026-12-30)
      if (screenRef.current !== screen) { showToast(savedText, 'success'); return toSave; }
      const uploadedIds = new Set(uploaded.map(a => a.id));
      const stored = normalizeCounsel(toSave);
      const sent = counselCompareShape(src);
      // 화면 입력은 그대로 — 저장을 기다리는 동안 더 넣은 값이 사라지지 않게 (번호 · id · 작성자 + 원단 줄 지금 값 + 다른 곳에서 고친 칸만 채움)
      setCounselInput(prev => {
        const { counsel: next } = mergeCounsel(prev, sent, stored);
        return {
          ...next, id, counselNo, authorName: toSave.authorName, createdAt: toSave.createdAt, updatedAt: now, updatedBy: who,
          // 저장하는 동안 더 넣은 파일은 '저장 전'으로, 더 지운 파일은 '지움'으로 남김
          attachments: [...stored.attachments.filter(a => !prev.attachRemoved.includes(a.id)), ...prev.attachments.filter(a => a.blob && !uploadedIds.has(a.id))],
          attachRemoved: prev.attachRemoved.filter(fid => stored.attachments.some(a => a.id === fid)),
          fabrics: refreshFabricRows(next.fabrics, fabricMap),
          swatch: { ...next.swatch, fabrics: refreshFabricRows(next.swatch.fabrics, fabricMap) },
        };
      });
      setEditingCounselId(id);
      setBaseline(snapshotOf(stored));
      showToast(savedText, 'success');
      return toSave;
    } finally {
      if (!saved) dropFiles(uploaded);   // 상담이 저장되지 않았으면 올린 파일도 지움 (화면에는 '저장 전'으로 남아 있어 다시 저장하면 올라감)
      savingRef.current = false;
    }
  };

  /** 삭제 — 되돌릴 수 없음 확인 후. 반환: 화면에 띄운 상담을 지워서 닫았으면 true */
  const deleteCounsel = async (id) => {
    const target = findDoc(id);
    if (!target) { showToast(GONE, 'error'); return false; }
    if (savingRef.current) { showToast(SAVING, 'info'); return false; }
    const label = [target.counselNo, target.buyerName].filter(Boolean).join(' · ') || '이 상담';
    const files = normalizeAttachments(target.attachments);
    if (!window.confirm(`상담 '${label}'을(를) 삭제할까요?${files.length ? `\n첨부파일 ${files.length}개도 같이 지워져요.` : ''}\n삭제하면 되돌릴 수 없어요.`)) return false;
    const screen = screenRef.current;
    savingRef.current = true;
    try {
      const ok = await deleteDocFromCloud(COLLECTION, id);
      if (!ok) return false; // 실패 알림은 deleteDocFromCloud가 띄움
      if (String(lastSavedRef.current?.id) === String(id)) lastSavedRef.current = null;
      dropFiles(files);
      showToast(`상담 ${target.counselNo || ''} 삭제했어요.`, 'success');
      // 지우는 동안 다른 상담을 열었으면 그 화면은 그대로
      if (String(editingCounselId) !== String(id) || screenRef.current !== screen) return false;
      newCounsel();
      return true;
    } finally {
      savingRef.current = false;
    }
  };

  /**
   * 즐겨찾기 — 누르면 바로 저장 (사람마다 따로. EZ-TEX '즐겨찾기한 상담만'과 같음)
   *  작성 화면에 열린 상담이면 화면 값도 같이 (다른 칸의 저장 안 한 변경은 그대로)
   */
  const toggleFavorite = async (id) => {
    const target = findDoc(id);
    if (!target) { showToast(GONE, 'error'); return false; }
    // 이 상담을 저장하는 중이면 서로 덮어써서 하나가 사라짐
    if (savingRef.current && String(editingCounselId) === String(id)) { showToast('저장하는 중이에요. 잠시 뒤 다시 눌러 주세요.', 'info'); return false; }
    const list = Array.isArray(target.favoriteBy) ? target.favoriteBy : [];
    const on = !list.includes(favoriteKey);
    const favoriteBy = on ? [...list, favoriteKey] : list.filter(k => k !== favoriteKey);
    const ok = await saveDocToCloud(COLLECTION, { ...target, favoriteBy });
    if (ok === false) return false;
    if (String(editingCounselId) === String(id)) setCounselInput(prev => ({ ...prev, favoriteBy }));
    return true;
  };

  const attachTotal = useMemo(() => attachTotalBytes(counsels), [counsels]);

  return {
    counselInput, setCounselInput, editingCounselId, counselDirty, favoriteKey,
    newCounsel, openCounsel, duplicateCounsel: duplicateCounselById, discardCounsel,
    saveCounsel, deleteCounsel, toggleFavorite, loadAttachment, attachTotal,
  };
};
