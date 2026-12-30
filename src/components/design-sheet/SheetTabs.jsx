import React from 'react';
import { FileText, Calculator, Info } from 'lucide-react';

// ============================================================
// 설계서 창 탭 — 설계서 · 단가 · 정보 (대표님 요청 2026-12-18 "설계서가 너무 정보가 많아지니 탭 — 설계서 탭, 단가 탭, 정보 탭.
//  일단 만들어 놓으면 차차 기능은 넣을게")
//  · 설계서: 공장에 가는 스펙 (문서 식별 · 원사 배합 · 편직 · 염가공 · 후가공)
//  · 단가: 원가 표 · 원단 MOQ · MCQ · 원가 칸 변경 사유 (원단 관리 ✎ 로 단가를 고치는 곳 — 예전 원가 계산기)
//  · 정보: 샘플 오더 · 성적서 · FDS · 메인/QC · 원단 비고 · TAG · 원단 연결 · 변경 이력
//  2026-12-18 화면 정리: 겉 상자 없이 설계서 창 머리판 아랫줄에 들어감 (오른쪽은 단계 표시)
//  고른 탭은 연한 보라 (2026-12-30 — 예전엔 진한 보라라 [설계서 저장]과 같은 버튼으로 보였음. 진한 색은 저장 하나만)
// ============================================================

const SHEET_TABS = [
  { key: 'spec', label: '설계서', icon: FileText, hint: '원사 배합 · 편직 · 염가공 · 후가공 — 공장에 가는 스펙 (인쇄 [편직처용 · 염색소용])' },
  { key: 'cost', label: '단가', icon: Calculator, hint: '영업 기준원가 · 편직 · 가공 조건 · 원단 MOQ · MCQ' },
  { key: 'info', label: '정보', icon: Info, hint: '샘플 오더 · 성적서 · FDS · 메인/QC · 원단 비고 · TAG · 원단 연결 · 변경 이력' },
];

/**
 * badges: { [탭]: { n, title } } — 탭 이름 옆 노란 숫자 (예: 단가 탭 '원가 확인 필요' N건)
 */
export const SheetTabs = ({ tab, onChange, badges = {} }) => {
  const cur = SHEET_TABS.find(t => t.key === tab) || SHEET_TABS[0];
  return (
    // md:min-w — 폭이 모자라면(태블릿) [글자 크기] · 단계 바가 다음 줄로. 예전엔 '정보' 탭 위에 겹쳤음 (2026-12-30)
    <div className="flex items-center gap-x-3 min-w-0 md:min-w-[340px] flex-1 print:hidden">
      <div className="flex shrink-0 rounded-xl border border-slate-200 bg-white p-1 gap-1 shadow-sm" role="tablist" aria-label="설계서 탭">
        {SHEET_TABS.map(t => {
          const on = t.key === cur.key;
          const b = badges[t.key];
          return (
            <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onChange(t.key)}
              className={`px-3 md:px-4 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${on ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-300' : 'text-slate-600 hover:bg-slate-100'}`}>
              <t.icon className="w-4 h-4 hidden sm:block" /> {t.label}
              {b?.n > 0 && (
                <span title={b.title} className="text-[11px] font-extrabold px-1.5 rounded-full bg-amber-100 text-amber-800">⚠ {b.n}</span>
              )}
            </button>
          );
        })}
      </div>
      {/* 안내 한 줄 — PC만. 넘치면 '…' (옆 [글자 크기] · 단계 바가 다음 줄로 안 밀리게 — 2026-12-18), 마우스를 올리면 전체
          휴대폰은 안 보임 — 머리판을 두 줄로 줄여서 늘 위에 붙여 두려고 (2026-12-30) */}
      <span title={cur.hint} className="hidden md:block text-[11px] text-slate-500 min-w-0 truncate">{cur.hint}</span>
    </div>
  );
};
