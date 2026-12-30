import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { registerModal } from './modalStack';
import { useScreenActive } from '../../hooks/useScreen';

// ============================================================
// 팝업 뒤 어두운 배경 — 모든 팝업 창의 바탕 (공용)
//  - 늘 화면 맨 위(body)에 그림 → 어디에서 열어도, 화면을 얼마나 내렸어도 창이 화면 한가운데에 뜸 (2026-12-30)
//    (예전: 흐린 배경 + 스크롤이 있는 창 안에서 다른 창을 열면, 내린 만큼 위로 밀려 화면 밖에 떠 있었음
//     — 설계서 '조직 고르기', 시험 의뢰서 · 분석표의 '저장할까요?'. 눌러도 아무 일도 없는 것처럼 보임)
//    겹치는 순서는 z 숫자, 같으면 나중에 연 창이 위 — 창 안에서 여는 창은 z 를 같거나 크게
//  - onClose 를 안 주면 배경을 눌러도 · Esc 를 눌러도 안 닫힘 (설계서 창 · 사유 창)
//  - Esc = 맨 위 창 하나만 onClose (modalStack.js — 창마다 따로 만들지 않음, 2026-12-30)
//  - 배경을 눌렀다가 배경에서 뗐을 때만 onClose
//  - 입력칸에서 글자를 드래그해 선택하다가 창 밖에서 마우스를 떼도 닫히지 않음
//    (브라우저는 이런 경우를 '배경 클릭'으로 보내서, 그냥 onClick 이면 창이 닫혀 버림)
//  - 배경에서 눌렀다가 창 안에서 떼도 닫히지 않음
//  - 창을 띄운 화면이 다른 화면 탭 뒤로 숨으면 창도 같이 숨고(없어지지 않음) Esc 도 안 받음 — 그 탭으로 돌아오면 그대로 (2026-12-30)
//  - 그 밖의 div 속성(className, style 등)은 그대로 전달
// ============================================================
export const ModalBackdrop = ({ onClose, children, className = '', style, ...rest }) => {
  const active = useScreenActive();
  const pressedOnBackdrop = useRef(false);
  const releasedOnBackdrop = useRef(false);
  const boxRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => (active ? registerModal(boxRef.current, () => closeRef.current) : undefined), [active]);

  return createPortal(
    <div
      {...rest}
      ref={boxRef}
      className={`text-slate-800 ${className}`}
      style={active ? style : { ...style, display: 'none' }}
      onMouseDown={e => { pressedOnBackdrop.current = e.target === e.currentTarget; }}
      onMouseUp={e => { releasedOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={e => {
        const fromBackdrop = pressedOnBackdrop.current && releasedOnBackdrop.current && e.target === e.currentTarget;
        pressedOnBackdrop.current = false;
        releasedOnBackdrop.current = false;
        if (fromBackdrop && onClose) onClose();
      }}
    >
      {children}
    </div>,
    document.body,
  );
};
