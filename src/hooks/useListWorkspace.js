import { useEffect, useRef, useState } from 'react';
import { useFitToViewport } from './useFitToViewport';
import { useLeaveGuard } from './useLeaveGuard';
import { clampPage, pageOfIndex, pageSlice } from '../utils/paging';

// ============================================================
// 목록 ↔ 작성이 한 화면인 곳의 움직임 — 고객 상담 · 견적서 공용 (2026-12-30, 예전엔 두 화면에 똑같이 적혀 있었음)
//  · 열기 · 새로 · 복제 · 목록으로 · 다른 메뉴: 저장 안 한 변경이 있으면 먼저 '저장할까요?' (useLeaveGuard)
//  · 이전/다음: 지금 거른 목록 순서 · 페이지: 연 문서가 있는 페이지로 따라감 (손으로 넘긴 페이지는 그대로)
//  · 왼쪽 목록 + 오른쪽 작성 화면 높이 (useFitToViewport) · 다른 문서를 열면 위에서부터
//
//  items: 모든 줄 · shown: 거르고 정렬한 줄 [{ id, … }] · currentId: 지금 연 문서 (새 문서면 null) · dirty: 저장 안 한 변경
//  dateOf(줄): 정렬에 쓰는 날짜 — 날짜를 바꿔 저장해 자리가 옮겨져도 따라가게
//  create() · open(id) · duplicate(id) · discard() · save() · remove(id): 그 도메인 훅의 함수 (open · duplicate · remove 는 됐으면 true, save 는 저장된 문서)
// ============================================================
export const useListWorkspace = ({ items, shown, currentId, dirty, dateOf, pageSize, navGuardRef, create, open, duplicate, discard, save, remove }) => {
  const [view, setView] = useState('list');      // 'list' | 'form'
  const [page, setPage] = useState(1);           // 거르기 · 찾기를 바꾸면 부르는 쪽에서 1페이지로
  const [followed, setFollowed] = useState('');  // 왼쪽 목록이 이미 따라간 문서 (아래 '페이지')
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);     // 다른 문서로 넘어가면 작성 화면을 새로 띄움 (체크 · 펼친 줄 같은 화면 안 상태가 앞 문서 것으로 남지 않게)
  const inForm = view === 'form';

  const handleSave = async () => {
    setBusy(true);
    try { return await save(); } finally { setBusy(false); }
  };
  const { guard, dialog } = useLeaveGuard({ dirty: inForm && dirty, save: handleSave, discard, busy, navGuardRef });

  // ── 화면 전환 ──
  const showForm = () => { setFormKey(k => k + 1); setView('form'); };
  const openNew = () => guard(() => { create(); showForm(); });
  // 이미 열려 있는 문서를 목록에서 다시 누르면 그대로 (다시 불러오면 고친 내용이 사라짐)
  const openEdit = (id) => {
    if (inForm && String(id) === String(currentId)) return;
    guard(() => { if (open(id)) showForm(); });
  };
  const backToList = () => guard(() => setView('list'));
  const duplicateOf = (id) => guard(() => { if (duplicate(id)) showForm(); });
  const removeOf = async (id) => { if (await remove(id)) setView('list'); };

  // ── 이전 · 다음 ── 새 문서이거나 거른 목록에 없으면 안 보임
  const at = currentId ? shown.findIndex(it => String(it.id) === String(currentId)) : -1;
  const nav = at < 0 ? null : {
    at: at + 1, total: shown.length,
    onPrev: at > 0 ? () => openEdit(shown[at - 1].id) : null,
    onNext: at < shown.length - 1 ? () => openEdit(shown[at + 1].id) : null,
  };

  // ── 페이지 ── 다른 문서를 열거나(이전 · 다음 포함) 새로 저장하거나 날짜를 바꿔 자리가 옮겨지면 그 문서가 있는 페이지로
  const opened = inForm && currentId ? items.find(it => String(it.id) === String(currentId)) : null;
  const followKey = opened ? `${opened.id}@${dateOf(opened)}` : '';
  if (followKey !== followed) {
    setFollowed(followKey);
    if (at >= 0 && followKey) setPage(pageOfIndex(at, pageSize));
  }
  const pageNow = clampPage(page, shown.length, pageSize);

  // ── 두 칸 ── 높이를 화면에 남은 높이로 (페이지는 안 움직이고 칸마다 스크롤)
  const splitRef = useRef(null);
  const splitHeight = useFitToViewport(splitRef, { active: inForm, gap: 32 });   // 32 = 본문 아래 여백
  const paneRef = useRef(null);
  useEffect(() => { if (paneRef.current) paneRef.current.scrollTop = 0; }, [formKey, view]);

  return {
    view, busy, formKey, leaveDialog: dialog, nav,
    handleSave, openNew, openEdit, backToList, duplicate: duplicateOf, remove: removeOf,
    page: pageNow, setPage, pageItems: pageSlice(shown, pageNow, pageSize),
    splitRef, splitHeight, paneRef,
  };
};
