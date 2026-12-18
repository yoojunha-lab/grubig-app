import React from 'react';
import { FileText, Calculator, Info } from 'lucide-react';

// ============================================================
// 설계서 창 탭 — 설계서 · 단가 · 정보 (대표님 요청 2026-12-18 "설계서가 너무 정보가 많아지니 탭 — 설계서 탭, 단가 탭, 정보 탭.
//  일단 만들어 놓으면 차차 기능은 넣을게")
//  · 설계서: 공장에 가는 스펙 (문서 식별 · 원사 배합 · 편직 · 염가공 · 후가공)
//  · 단가: 원가 표 · 원단 MOQ · MCQ · 원가 칸 변경 사유 (원단 관리 ✎ 로 단가를 고치는 곳 — 예전 원가 계산기)
//  · 정보: 샘플 오더 · 성적서 · FDS · 메인/QC · 원단 비고 · TAG · 원단 연동 · 변경 이력 (가설계서는 없음)
//  모양은 LAB-DIP [진행중 · 컨펌대기중 · 완료] 탭과 같음 (흰 테두리 상자 안 버튼 — 고른 탭만 색)
//  2026-12-18 화면 정리: 겉 상자 없이 설계서 창 머리판 아랫줄에 들어감 (오른쪽은 단계 표시)
// ============================================================

const SHEET_TABS = [
  { key: 'spec', label: '설계서', icon: FileText, hint: '원사 배합 · 편직 · 염가공 · 후가공 — 공장에 가는 스펙 (인쇄 [편직처용 · 염색소용])',
    tempHint: '원사 배합(단가 직접 입력 가능) · 편직 · 염가공 · 후가공 — 정식 설계서로 옮길 스펙' },
  { key: 'cost', label: '단가', icon: Calculator, hint: '원가 표 · 원단 MOQ · MCQ — 저장하면 원단 관리 · 견적서 원가가 같이 바뀌어요. 원사 단가는 원사 라이브러리에서',
    tempHint: '원가 표 · 원단 MOQ · MCQ · 판매가 · 가견적서 — 시장 구분(내수/수출)은 오른쪽 위' },
  { key: 'info', label: '정보', icon: Info, hint: '샘플 오더 · 성적서 · FDS · 메인/QC · 원단 비고 · TAG · 원단 연동 · 변경 이력' },
];

/**
 * temp: 가설계서 — 설계서 · 단가 탭만 (정보 탭 없음) · 호박색
 * badges: { [탭]: { n, title } } — 탭 이름 옆 노란 숫자 (예: 단가 탭 '원가 확인 필요' N건)
 */
export const SheetTabs = ({ tab, onChange, badges = {}, temp = false }) => {
  const tabs = temp ? SHEET_TABS.filter(t => t.key !== 'info') : SHEET_TABS;
  const active = temp ? 'bg-amber-600 text-white' : 'bg-indigo-600 text-white';
  const cur = tabs.find(t => t.key === tab) || tabs[0];
  return (
    <div className="flex flex-wrap md:flex-nowrap items-center gap-x-3 gap-y-1 min-w-0 flex-1 print:hidden">
      <div className="flex shrink-0 rounded-xl border border-slate-200 bg-white p-1 gap-1 shadow-sm" role="tablist" aria-label="설계서 탭">
        {tabs.map(t => {
          const on = t.key === cur.key;
          const b = badges[t.key];
          return (
            <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onChange(t.key)}
              className={`px-3 md:px-4 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${on ? active : 'text-slate-600 hover:bg-slate-100'}`}>
              <t.icon className="w-4 h-4 hidden sm:block" /> {t.label}
              {b?.n > 0 && (
                <span title={b.title} className={`text-[11px] font-extrabold px-1.5 rounded-full ${on ? 'bg-white/25' : 'bg-amber-100 text-amber-800'}`}>⚠ {b.n}</span>
              )}
            </button>
          );
        })}
      </div>
      {/* 안내 한 줄 — PC는 넘치면 '…' (옆 [글자 크기] · 단계 바가 다음 줄로 안 밀리게 — 2026-12-18), 마우스를 올리면 전체 */}
      <span title={(temp && cur.tempHint) || cur.hint} className="text-[11px] text-slate-500 min-w-0 md:truncate">{(temp && cur.tempHint) || cur.hint}</span>
    </div>
  );
};
