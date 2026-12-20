import React, { useState } from 'react';
import { FileCheck2, BadgeCheck, Ban, RotateCcw } from 'lucide-react';
import { PopoverShell } from '../common/PopoverShell';
import { TrackEditor } from '../common/TrackEditor';
import { SkipBar, SkippedPopover } from '../common/SkipBar';
import { usePopoverSave } from '../common/usePopoverSave';
import { BRAND_CONFIRM_STATUSES, TEST_REPORT_STATUSES, TEST_TRACKS, TEST_PASSED_STATUSES, SKIP_TONE } from '../../../constants/production';
import { createStatusEvent, isConfirmSkipped, isTestLineSkipped, getTrackStatus } from '../../../utils/orderModel';
import { shortDate, todayYmd } from '../../../utils/orderCalculations';

// ============================================================
// 컬러 줄 팝오버 모음
// ------------------------------------------------------------
// ConfirmPopover: 컨펌 칸 — 브랜드 컨펌 + 시험성적서 KC · GB (대표님 요청 2026-10-11 → KC · GB 두 줄 2026-12-20 엑셀 정리표 2차)
// - 브랜드 컨펌(엑셀 color submit): 상태(전달·컨펌·리젝) — 맨 위 (엑셀 순서 color submit → test)
// - 시험성적서 KC(국내) · GB(중국): 줄마다 [✓ 체크]한 컬러만 → 발행 예상일 + 상태(발행중·합격·불합격·재투입·재합격·바이어 승인)
//   줄 목록은 constants TEST_TRACKS. 줄마다 [이 오더는 GB 안 함] (오더 전체 — 바로 저장, 창은 그대로) · '안 함'이면 [다시 진행]
// - 상태 드롭다운을 바꿀 때마다 그날 날짜로 기록 한 줄 (날짜·상태 고치기 · 지우기 가능 — TrackEditor)
// - 로컬 draft 로 편집 → [저장] 시 바뀐 칸만 onSave({ testReport?: {바뀐 칸}, testReportGb?, brandConfirm? })
//   상태 기록은 열 때 기록(eventsBase)과 같이 보내서 지금 저장된 기록과 합침 (열어 둔 사이 현황표·다른 PC에서 고른 상태가 지워지지 않게)
// - Enter = 저장, ESC / 바깥 클릭 = 닫기 — 저장 안 한 변경이 있으면 '변경사항이 있습니다' 창 (PopoverShell)
// - prefill (간트에서 날짜를 눌러 연 경우): { brandSent: 날짜 } = 그 날 브랜드 '전달' 기록 / { testExpected: 날짜 } = KC 성적서 발행 예상일
//   (넣은 채로 열림 — [저장]해야 반영)
// - 맨 위 [이 오더는 컨펌 · 성적서 안 함] (대표님 요청 2026-10-19) — 오더 전체 '안 함'으로 바로 저장하고 창 닫힘
//   '안 함'인 오더는 안내 + [다시 진행]만 (기록은 지우지 않음 — 다시 진행하면 그대로)
// props: order, color, anchorRect(null=화면 가운데), onClose, onSave(patch) => Promise<boolean>, prefill,
//        onSetSkip(skip: boolean) => Promise<boolean> ('안 함' 켜고 끄기 — 없으면 버튼 숨김),
//        onSetTestSkip(skipKey('kc'|'gb'), on) => Promise<boolean> (그 시험만 '안 함' — 없으면 버튼 숨김),
//        onMakeTestRequest(track) (그 줄로 시험 의뢰서 — 없으면 버튼 숨김)
// ============================================================

const INPUT_CLS = 'w-full min-w-0 px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400/60 focus:border-teal-400';

const testDraftOf = (rec) => ({
  needed: !!rec?.needed,
  expectedDate: rec?.expectedDate || '',
  events: (rec?.events || []).map(e => ({ ...e })),
});
const toDraft = (color) => ({
  ...Object.fromEntries(TEST_TRACKS.map(t => [t.key, testDraftOf(color?.[t.key])])),
  brandConfirm: {
    events: (color?.brandConfirm?.events || []).map(e => ({ ...e })),
  },
});

const key = (v) => JSON.stringify(v);

// Enter 로 저장할지 (한글 조합 중 Enter · 버튼 · 고르기 칸은 제외)
const isSubmitEnter = (e) => {
  if (e.key !== 'Enter' || e.shiftKey) return false;
  if (e.nativeEvent.isComposing || e.keyCode === 229) return false;
  const tag = e.target?.tagName;
  return tag === 'INPUT' && e.target.type !== 'checkbox';
};

export const ConfirmPopover = ({
  order, color, anchorRect = null, onClose, onSave, prefill = null, onSetSkip = null, onSetTestSkip = null, onMakeTestRequest = null,
}) => {
  // 열 때 값과 비교해 바뀐 칸만 저장 (열어둔 사이 다른 칸의 변경을 덮어쓰지 않도록)
  const [initial] = useState(() => toDraft(color));
  const [draft, setDraft] = useState(() => {
    const d = toDraft(color);
    if (prefill?.brandSent) {
      const ev = d.brandConfirm.events;
      if (ev[ev.length - 1]?.status !== 'sent') d.brandConfirm.events = [...ev, createStatusEvent('sent', prefill.brandSent)];
    }
    if (prefill?.testExpected) d.testReport = { ...d.testReport, needed: true, expectedDate: prefill.testExpected };
    return d;
  });
  const [skipBusy, setSkipBusy] = useState('');
  const { saving, close, run } = usePopoverSave(onClose);

  if (!order || !color) return null;

  // ---------- '안 함' (오더 전체 — 2026-10-19) — 안내 + [다시 진행]만 (외관검사 창과 같은 화면) ----------
  if (isConfirmSkipped(order)) {
    return (
      <SkippedPopover
        kind="confirm"
        order={order}
        title={`${order.orderNumber || '새 오더'} · ${color.name || '컬러'} 컨펌`}
        anchorRect={anchorRect}
        onClose={close}
        onSetSkip={onSetSkip}
      />
    );
  }

  // 바뀐 칸만 (시험성적서는 줄마다 체크 · 발행 예상일 · 기록 따로)
  const patch = {};
  TEST_TRACKS.forEach(tr => {
    const t0 = initial[tr.key];
    const t1 = draft[tr.key];
    const testPatch = {};
    if (t1.needed !== t0.needed) testPatch.needed = t1.needed;
    if (t1.expectedDate !== t0.expectedDate) testPatch.expectedDate = t1.expectedDate;
    if (key(t1.events) !== key(t0.events)) Object.assign(testPatch, { events: t1.events, eventsBase: t0.events });
    if (Object.keys(testPatch).length) patch[tr.key] = testPatch;
  });
  if (key(draft.brandConfirm.events) !== key(initial.brandConfirm.events)) {
    patch.brandConfirm = { events: draft.brandConfirm.events, eventsBase: initial.brandConfirm.events };
  }
  const isDirty = Object.keys(patch).length > 0;

  // [이 오더는 컨펌 · 성적서 안 함] — 저장되면 창 닫힘. 이 창에서 고친 내용은 저장하지 않으니, 고친 게 있으면 먼저 물음
  const requestSkip = () => {
    if (!onSetSkip || saving) return;
    if (isDirty && !window.confirm('이 창에서 고친 내용은 저장하지 않고 이 오더를 \'컨펌 · 성적서 안 함\'으로 바꿀까요?')) return;
    run(() => onSetSkip(true));
  };
  // 그 시험만 '안 함' / [다시 진행] — 바로 저장, 창은 그대로 (이 창에서 고친 다른 칸은 그대로 남음)
  const toggleTestSkip = async (tr, on) => {
    if (!onSetTestSkip || skipBusy || saving) return;
    setSkipBusy(tr.key);
    try {
      await onSetTestSkip(tr.skip, on);
    } finally {
      setSkipBusy('');
    }
  };

  // ---------- 변경 ----------
  const setTest = (track, p) => setDraft(d => ({ ...d, [track]: { ...d[track], ...p } }));
  const setBrandEvents = (events) => setDraft(d => ({ ...d, brandConfirm: { ...d.brandConfirm, events } }));

  // ---------- 저장 / 닫기 ----------
  const handleSave = () => {
    if (saving) return;
    if (!isDirty) {
      close();
      return;
    }
    run(() => onSave?.(patch));
  };

  const onKeyDown = (e) => {
    if (!isSubmitEnter(e)) return;
    e.preventDefault();
    e.stopPropagation(); // 포털이어도 React 이벤트는 부모(표 칸)로 올라가므로 저장용 Enter 는 여기서 끝냄
    handleSave();
  };

  const footer = (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={close}
        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-50"
      >
        취소
      </button>
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-[11px] font-bold shadow-sm hover:from-teal-700 hover:to-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {saving ? '저장 중…' : '저장'}
      </button>
    </div>
  );

  const subtitle = [order.articleNo, order.customer].filter(Boolean).join(' · ');

  return (
    <PopoverShell
      anchorRect={anchorRect}
      width={420}
      title={`${order.orderNumber || '새 오더'} · ${color.name || '컬러'} 컨펌`}
      subtitle={subtitle || undefined}
      onClose={close}
      dirty={isDirty && !saving}
      onSaveDirty={handleSave}
      footer={footer}
    >
      {/* 열리면 이 영역에 포커스(data-autofocus) → Tab 으로 칸 이동, 날짜 칸에서 Enter = 저장 */}
      <div className="p-3 space-y-3 outline-none" tabIndex={-1} data-autofocus onKeyDown={onKeyDown}>
        {/* [이 오더는 컨펌 · 성적서 안 함] — 오더 전체 (2026-10-19) */}
        <SkipBar kind="confirm" skipped={false} busy={saving} onSkip={onSetSkip ? requestSkip : undefined} />
        {prefill && isDirty && (
          <p className="px-2 py-1.5 rounded-lg border border-teal-200 bg-teal-50 text-[11px] font-bold text-teal-800 leading-snug">
            간트에서 고른 날짜({shortDate(prefill.brandSent || prefill.testExpected)})를
            {prefill.brandSent ? ' 브랜드 컨펌 \'전달\' 기록으로' : ' KC 성적서 발행 예상일로'} 넣었어요 — [저장]하면 현황표에도 반영돼요.
          </p>
        )}
        {prefill?.brandSent && !isDirty && (
          <p className="px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-600 leading-snug">
            이미 브랜드 컨펌이 '전달' 상태예요 ({shortDate(initial.brandConfirm.events[initial.brandConfirm.events.length - 1]?.date) || '날짜 없음'}).
            날짜를 바꾸려면 아래 기록에서 고쳐 주세요.
          </p>
        )}
        {/* ---------- 브랜드 컨펌 (엑셀 color submit — 맨 위) ---------- */}
        <section className="rounded-lg border border-sky-200 bg-sky-50/40 p-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-sky-600" />
            <span className="text-xs font-extrabold text-slate-700">브랜드 컨펌</span>
            <span className="text-[10px] text-slate-500">가공지를 브랜드에 보내 승인받기 (color submit)</span>
          </div>
          <TrackEditor
            label="상태"
            statuses={BRAND_CONFIRM_STATUSES}
            events={draft.brandConfirm.events}
            onChange={setBrandEvents}
          />
        </section>

        {/* ---------- 시험성적서 KC · GB (엑셀 test 접수 — 2026-12-20 엑셀 정리표 2차) ---------- */}
        {TEST_TRACKS.map(tr => {
          const t = draft[tr.key];
          const skipped = isTestLineSkipped(order, tr.key);
          const done = TEST_PASSED_STATUSES.includes(t.events[t.events.length - 1]?.status);
          const expectedLate = t.needed && t.expectedDate && !done && t.expectedDate < todayYmd();
          const busy = skipBusy === tr.key;
          if (skipped) {
            return (
              <section key={tr.key} className={`rounded-lg border p-2.5 space-y-1.5 ${SKIP_TONE.box}`}>
                <p className="text-xs font-extrabold flex items-center gap-1.5">
                  <Ban className="w-4 h-4" /> 이 오더는 {tr.label} 안 함 (오더 전체)
                </p>
                <p className="text-[11px] text-white/85 leading-snug">
                  {tr.label}는 컬러 단계 · 남은 일 · 간트 · 홈에서 빠져요.
                  {t.events.length > 0 ? ` 이 컬러에 넣어 둔 기록 ${t.events.length}줄은 그대로 남아 있어요.` : ''}
                </p>
                {onSetTestSkip && (
                  <button
                    type="button"
                    onClick={() => toggleTestSkip(tr, false)}
                    disabled={busy}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/60 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-wait"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> {busy ? '바꾸는 중…' : '다시 진행'}
                  </button>
                )}
              </section>
            );
          }
          return (
            <section key={tr.key} className={`rounded-lg border p-2.5 space-y-2 ${t.needed ? 'border-fuchsia-200 bg-fuchsia-50/40' : 'border-dashed border-slate-200'}`}>
              <div className="flex items-center gap-2">
                <label className="flex-1 min-w-0 flex items-center gap-2 cursor-pointer select-none" title={tr.title}>
                  <input
                    type="checkbox"
                    checked={t.needed}
                    onChange={e => setTest(tr.key, { needed: e.target.checked })}
                    className="w-4 h-4 accent-fuchsia-600"
                  />
                  <FileCheck2 className="w-4 h-4 text-fuchsia-600" />
                  <span className="text-xs font-extrabold text-slate-700">{tr.label}</span>
                  <span className="min-w-0 truncate text-[10px] text-slate-500">{t.needed ? `이 컬러는 ${tr.code} 성적서를 받아요` : '필요한 컬러만 체크'}</span>
                </label>
                {onSetTestSkip && (
                  <button
                    type="button"
                    onClick={() => toggleTestSkip(tr, true)}
                    disabled={busy}
                    title={`이 오더는 ${tr.label}를 안 해요 (모든 컬러 — 바로 저장, 칸은 진한 회색 '안 함')`}
                    className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-300 bg-white text-[10px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-wait"
                  >
                    <Ban className="w-3 h-3" /> {busy ? '바꾸는 중…' : `이 오더는 ${tr.code} 안 함`}
                  </button>
                )}
              </div>
              {/* 생산 ▾ 시험성적서로 — 이 오더 · 컬러 · 이 줄로 시험 의뢰서 (2026-11-29 · 줄 2026-12-20). 저장 안 한 변경이 있으면 먼저 물음
                  양식은 바이어 기본 양식(KOTITI · 코오롱스포츠 …) · 지금 '불합격'이면 불합격 항목만으로 재투입 의뢰 (2026-11-30)
                  GB 줄은 의뢰서 시험 기준 'GB' — 저장하면 그 기준대로 이 줄에 '발행중' */}
              {onMakeTestRequest && (
                <button type="button"
                  onClick={() => { if (isDirty && !window.confirm('이 창에서 고친 내용은 저장하지 않고 시험 의뢰서로 넘어갈까요?')) return; onMakeTestRequest(tr.key); }}
                  className="w-full px-2 py-1.5 rounded-lg border border-fuchsia-300 bg-white text-[11px] font-bold text-fuchsia-700 hover:bg-fuchsia-50">
                  {getTrackStatus(color, tr.key) === 'fail'
                    ? `${tr.code} 재투입 의뢰서 만들기 → 저장하면 '재투입'`
                    : `${tr.code} 시험 의뢰서 만들기 → 저장하면 '발행중'`}
                </button>
              )}
              {t.needed ? (
                <>
                  <label className="grid grid-cols-[76px_1fr] items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500">발행 예상일</span>
                    <input
                      type="date"
                      value={t.expectedDate}
                      onChange={e => setTest(tr.key, { expectedDate: e.target.value })}
                      className={`${INPUT_CLS} ${expectedLate ? 'border-red-300 bg-red-50' : ''}`}
                    />
                  </label>
                  {expectedLate && (
                    <p className="text-[10px] font-bold text-red-600">발행 예상일({shortDate(t.expectedDate)})이 지났는데 아직 합격 전이에요.</p>
                  )}
                  <TrackEditor
                    label="상태"
                    statuses={TEST_REPORT_STATUSES}
                    events={t.events}
                    onChange={events => setTest(tr.key, { events })}
                  />
                  {t.events.some(e => e.status === 'fail') && (
                    <p className="text-[10px] text-slate-500 leading-snug">불합격인데 바이어가 받아 줬으면 상태 '바이어 승인' (진행은 끝 · 성적서 기록 · FDS 는 불합격 그대로)</p>
                  )}
                </>
              ) : (
                t.events.length > 0 && (
                  <p className="text-[10px] text-slate-500">체크를 풀면 성적서 기록({t.events.length}줄)은 남지만 진행 상태·간트에서 빠져요.</p>
                )
              )}
            </section>
          );
        })}
      </div>
    </PopoverShell>
  );
};

export default ConfirmPopover;
