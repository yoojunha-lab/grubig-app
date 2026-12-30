import React, { memo, useMemo } from 'react';
import { ScreenContext } from '../../hooks/useScreen';

// ============================================================
// 화면 한 칸 — 다른 화면 탭으로 옮겨도 없애지 않고 숨기기만 (대표님 요청 2026-12-30 '각각의 sheet가 유지되어 멀티태스킹')
//  · 검색어 · 펼친 줄 · 안쪽 스크롤 · 적던 내용 · 열어 둔 창이 그대로 남음
//  · 숨어 있는 동안은 다시 그리지 않음 (탭을 여러 개 열어도 느려지지 않게) → 다시 보일 때 최신 데이터로 한 번에 그림
//  · 안에서 띄운 팝업(ModalBackdrop · PopoverShell)은 ScreenContext 를 보고 같이 숨음
//  (React <Activity> 를 안 쓴 까닭: body 에 그린 팝업이 안 숨고, 다시 보일 때 effect 가 전부 다시 돌아 '저장할까요?' 기준 · 스크롤이 처음으로 돌아감)
// ============================================================
export const ScreenPane = memo(({ tab, active, children }) => {
  const screen = useMemo(() => ({ tab, active }), [tab, active]);
  return (
    <ScreenContext.Provider value={screen}>
      <div data-screen={tab} style={active ? undefined : { display: 'none' }}>{children}</div>
    </ScreenContext.Provider>
  );
}, (prev, next) => !prev.active && !next.active);
ScreenPane.displayName = 'ScreenPane';

/** 화면 탭의 화면 하나 — 한 번도 안 연 화면은 만들지 않음 (App 의 화면들이 모두 이 틀 — 2026-12-30) @param screens { visited, active } */
export const TabScreen = ({ tab, screens, children }) => (screens.visited.includes(tab)
  ? <ScreenPane tab={tab} active={screens.active === tab}>{children}</ScreenPane>
  : null);
