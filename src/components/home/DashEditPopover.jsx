import React from 'react';
import { ProcessPopover } from '../order/sheet/ProcessPopover';
import { YarnPopover } from '../order/sheet/YarnPopover';
import { GreigeOutPopover } from '../order/sheet/GreigeOutPopover';
import { LotEditor } from '../order/sheet/LotEditor';
import { InspectionPopover } from '../order/sheet/InspectionPopover';
import { ConfirmPopover } from '../order/sheet/ColorPopovers';
import { PpSwatchPopover } from '../order/sheet/PpSwatchPopover';
import { ShipPopover } from '../order/sheet/ShipPopover';
import { PRESETTING_KEY, YARN_DYEING_KEY, findStepMeta } from '../../constants/production';

// ============================================================
// 홈 대시보드 — 줄을 누르면 뜨는 생산 현황 입력 창 (대표님 요청 2026-12-20 '누르면 바로 수정 — 생산 현황 창처럼 띄워서')
//  · 창은 생산 현황 현황표 · 간트와 같은 부품 · 같은 저장 함수 (orderActions) — 홈에서 고쳐도 생산 현황과 똑같이 저장
//  · 어느 줄 → 어느 창: utils/dashboardEdit.dashEditTargetOf
//  · 보조 값(원사 창 제안 · 염색소 · 검사처 · 외주처 · 예상 YD 스펙): hooks/useOrderEditHelpers (생산 현황과 같은 훅)
//  · 창을 연 사이 줄이 홈에서 빠져도 (예: 완료로 바꿈) 창은 그 오더를 보고 그대로 — 저장 · 닫기는 창에서
// props: target{ kind, orderId, stepKey?, colorId?, anchorRect }, orders, stepDefs, actions(orderActions),
//        helpers(useOrderEditHelpers 결과), onClose, onSwitch(target) — 외관검사 창 [LOT 창 열기],
//        onMakeTestRequest(order, color, track) — 컨펌 · 성적서 창 [시험 의뢰서 만들기] (없으면 버튼 없음)
// ============================================================
export const DashEditPopover = ({ target, orders = [], stepDefs = [], actions, helpers, onClose, onSwitch, onMakeTestRequest = null }) => {
  if (!target || !actions || !helpers) return null;
  const order = orders.find(o => o.id === target.orderId) || null;
  if (!order) return null;
  const color = target.colorId ? (order.colors || []).find(c => c.id === target.colorId) || null : null;
  if (target.colorId && !color) return null;
  const anchorRect = target.anchorRect || null;
  const common = { order, anchorRect, onClose };

  switch (target.kind) {
    case 'process':
      return (
        <ProcessPopover
          key={`process_${order.id}_${target.stepKey}`}
          {...common}
          stepKey={target.stepKey}
          meta={findStepMeta(stepDefs, target.stepKey)}
          onSave={patch => actions.setStep(order.id, target.stepKey, patch)}
          vendorOptions={helpers.stepVendorOptions(target.stepKey, order.id, stepDefs)}
          simple={target.stepKey === PRESETTING_KEY}
          stepDefs={stepDefs}
        />
      );
    case 'yarn':
      return (
        <YarnPopover
          key={`yarn_${order.id}`}
          {...common}
          onSaveYarn={patch => actions.setYarn(order.id, patch)}
          onSaveYarnDyeing={patch => actions.setStep(order.id, YARN_DYEING_KEY, patch)}
          {...(helpers.yarnHelpers?.popoverProps?.(order) || {})}
        />
      );
    case 'greige':
      return (
        <GreigeOutPopover
          key={`greige_${order.id}_${target.colorId || 'order'}`}
          {...common}
          color={color}
          onSave={(entries, base, scope) => (scope === 'order'
            ? actions.setOrderGreigeOuts(order.id, entries, base)
            : actions.setGreigeOuts(order.id, color.id, entries, base))}
          onSetDyeMethod={m => actions.setDyeMethod(order.id, m)}
        />
      );
    case 'lots':
      return color && (
        <LotEditor
          key={`lots_${order.id}_${color.id}`}
          {...common}
          color={color}
          onSaveLots={(lots) => actions.setLots(order.id, color.id, lots)}
          onSaveDyeVendor={(vendor) => actions.setOrderField(order.id, 'dyeVendor', vendor)}
          dyeVendorOptions={helpers.dyeVendorOptions}
          onSavePresetting={(patch) => actions.setStep(order.id, PRESETTING_KEY, patch)}
          spec={helpers.yieldSpecOf(order)}
          onSaveSpec={(spec) => actions.setOrderSpec(order.id, spec)}
        />
      );
    case 'inspection':
      return color && (
        <InspectionPopover
          key={`inspection_${order.id}_${color.id}`}
          {...common}
          color={color}
          onSave={patchByLot => actions.setLotInspections(order.id, color.id, patchByLot)}
          onSaveVendor={v => actions.setOrderField(order.id, 'inspectVendor', v)}
          vendorOptions={helpers.inspectVendorOptions}
          onOpenLots={onSwitch ? () => onSwitch({ kind: 'lots', orderId: order.id, colorId: color.id, anchorRect }) : undefined}
          onSetSkip={actions.setSkip ? (skip => actions.setSkip(order.id, { inspection: skip })) : undefined}
        />
      );
    case 'confirm':
      return color && (
        <ConfirmPopover
          key={`confirm_${order.id}_${color.id}`}
          {...common}
          color={color}
          onSave={patch => actions.setColorTracks(order.id, color.id, patch)}
          onSetSkip={actions.setSkip ? (skip => actions.setSkip(order.id, { confirm: skip })) : undefined}
          onSetTestSkip={actions.setSkip ? ((k, on) => actions.setSkip(order.id, { [k]: on })) : undefined}
          onMakeTestRequest={onMakeTestRequest ? (track) => { onClose(); onMakeTestRequest(order, color, track); } : undefined}
        />
      );
    case 'pp':
      return color && (
        <PpSwatchPopover
          key={`pp_${order.id}_${color.id}`}
          {...common}
          color={color}
          onSave={(patch, opts) => actions.setColorSamples(order.id, color.id, patch, opts)}
          onSetRepairSkip={actions.setSkip ? (skip => actions.setSkip(order.id, { repair: skip })) : undefined}
        />
      );
    case 'ship':
      return color && (
        <ShipPopover
          key={`ship_${order.id}_${color.id}`}
          {...common}
          color={color}
          onSave={(entries, base) => actions.setShipOuts(order.id, color.id, entries, base)}
        />
      );
    default:
      return null;
  }
};

export default DashEditPopover;
