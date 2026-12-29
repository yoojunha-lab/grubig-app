import { useState, useRef, useMemo } from 'react';
import {
  makeBlankCounsel, normalizeCounsel, cleanCounselForSave, counselCompareShape, validateCounsel, nextCounselNo, counselDocId,
  duplicateCounsel, refreshFabricRows, fabricMapOf, defaultCounselKind,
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
//  - 계산 규칙은 utils/counselModel.js
// ============================================================

const COLLECTION = 'counsels';
const FILES = 'counselFiles';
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

  const counselDirty = useMemo(() => snapshotOf(counselInput) !== baseline, [counselInput, baseline]);
  const findDoc = (id) => (counsels || []).find(d => String(d.id) === String(id)) || null;

  // 화면에 상담을 띄우고 그 모양을 기준으로
  const show = (c, id) => {
    setCounselInput(c);
    setEditingCounselId(id);
    setBaseline(snapshotOf(c));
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
    if (!src) return false;
    const copy = duplicateCounsel(src, { counselor: userName() });
    setCounselInput(copy);
    setEditingCounselId(null);
    setBaseline(snapshotOf(makeBlankCounsel({ counselor: userName() })));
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
    if (savingRef.current) return null;
    const src = counselInput;
    const fabricMap = fabricMapOf(savedFabrics);
    const clean = cleanCounselForSave(src);
    const problem = validateCounsel(clean);
    if (problem) { showToast(problem, 'error'); return null; }
    // 원단 줄은 지금 원단 값으로 다시 적어 둠 (화면은 원래 지금 값을 보여 주므로 비교에는 안 걸림)
    clean.fabrics = refreshFabricRows(clean.fabrics, fabricMap);
    clean.swatch = { ...clean.swatch, fabrics: refreshFabricRows(clean.swatch.fabrics, fabricMap) };

    const selfId = editingCounselId || '';
    const existing = selfId ? findDoc(selfId) : null;
    const now = new Date().toISOString();
    const who = userName();
    const base = {
      // 폼에 없는 칸(즐겨찾기 · 나중에 생길 칸)은 저장소 값 유지 (저장 규약 §3)
      ...(existing || {}),
      ...clean,
      favoriteBy: existing?.favoriteBy || src.favoriteBy || [],
      authorName: existing?.authorName || src.authorName || who,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      updatedBy: who,
    };

    // 첨부파일 — 저장소에 있는 것(다른 PC가 그 사이 넣은 것도 그대로) − 여기서 지운 것 + 새로 올린 것
    const storedFiles = normalizeAttachments(existing?.attachments);
    const removedFiles = storedFiles.filter(a => (src.attachRemoved || []).includes(a.id));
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
      base.attachments = attachmentsAfterSave(storedFiles, src.attachRemoved, uploaded);

      let toSave;
      let bumpedNote = '';
      if (selfId) {
        toSave = { ...base, id: selfId, counselNo: String(existing?.counselNo || clean.counselNo || nextCounselNo(counsels, clean.counselDate)) };
        const ok = await saveDocToCloud(COLLECTION, toSave);
        if (ok === false) return null; // 실패 알림은 saveDocToCloud가 띄움
      } else {
        // 새 상담 — 문서 id를 번호로 만들어 '없을 때만' 만듦. 다른 PC가 방금 그 번호를 썼으면 다음 번호로
        const taken = [];
        let counselNo = nextCounselNo(counsels, clean.counselDate);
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
          counselNo = nextCounselNo([...(counsels || []), ...taken], clean.counselDate);
          bumpedNote = ' (다른 곳에서 같은 번호를 먼저 써서 다음 번호를 붙였어요)';
        }
      }
      saved = true;
      dropFiles(removedFiles);
      const { id, counselNo } = toSave;
      const uploadedIds = new Set(uploaded.map(a => a.id));
      // 화면 입력은 그대로 — 저장을 기다리는 동안 더 넣은 값이 사라지지 않게 (번호 · id · 작성자 + 원단 줄 지금 값만 채움)
      setCounselInput(prev => ({
        ...prev, id, counselNo, authorName: toSave.authorName, createdAt: toSave.createdAt, updatedAt: now, updatedBy: who,
        // 저장하는 동안 더 넣은 파일은 '저장 전'으로 남김
        attachments: [...toSave.attachments, ...prev.attachments.filter(a => a.blob && !uploadedIds.has(a.id))], attachRemoved: [],
        fabrics: refreshFabricRows(prev.fabrics, fabricMap),
        swatch: { ...prev.swatch, fabrics: refreshFabricRows(prev.swatch.fabrics, fabricMap) },
      }));
      setEditingCounselId(id);
      setBaseline(snapshotOf(normalizeCounsel(toSave)));
      showToast(selfId ? `상담 ${counselNo} 저장했어요.` : `상담 ${counselNo} 새로 저장했어요.${bumpedNote}`, 'success');
      return toSave;
    } finally {
      if (!saved) dropFiles(uploaded);   // 상담이 저장되지 않았으면 올린 파일도 지움 (화면에는 '저장 전'으로 남아 있어 다시 저장하면 올라감)
      savingRef.current = false;
    }
  };

  /** 삭제 — 되돌릴 수 없음 확인 후. 반환: 지웠으면 true */
  const deleteCounsel = async (id) => {
    const target = findDoc(id);
    if (!target) return false;
    const label = [target.counselNo, target.buyerName].filter(Boolean).join(' · ') || '이 상담';
    const files = normalizeAttachments(target.attachments);
    if (!window.confirm(`상담 '${label}'을(를) 삭제할까요?${files.length ? `\n첨부파일 ${files.length}개도 같이 지워져요.` : ''}\n삭제하면 되돌릴 수 없어요.`)) return false;
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      const ok = await deleteDocFromCloud(COLLECTION, id);
      if (!ok) return false; // 실패 알림은 deleteDocFromCloud가 띄움
      dropFiles(files);
      if (String(editingCounselId) === String(id)) newCounsel();
      showToast(`상담 ${target.counselNo || ''} 삭제했어요.`, 'success');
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
    if (!target) return false;
    const list = Array.isArray(target.favoriteBy) ? target.favoriteBy : [];
    const on = !list.includes(favoriteKey);
    const favoriteBy = on ? [...list, favoriteKey] : list.filter(k => k !== favoriteKey);
    const ok = await saveDocToCloud(COLLECTION, { ...target, favoriteBy });
    if (ok === false) return false;
    if (String(editingCounselId) === String(id)) setCounselInput(prev => ({ ...prev, favoriteBy }));
    return true;
  };

  return {
    counselInput, setCounselInput, editingCounselId, counselDirty, favoriteKey,
    newCounsel, openCounsel, duplicateCounsel: duplicateCounselById, discardCounsel,
    saveCounsel, deleteCounsel, toggleFavorite, loadAttachment, attachTotal: attachTotalBytes(counsels),
  };
};
