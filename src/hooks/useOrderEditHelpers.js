import { useCallback, useMemo } from 'react';
import { collectVendorOptions, resolveYieldSpec } from '../utils/orderModel';
import { YARN_DYEING_KEY, YARN_ORDER_STATUSES, findStepMeta } from '../constants/production';
import { normalizeStockYarn, isStockOpen, stockStatusOf, isStockPartial, stockLabel, stockLinksOf, stockAllocation } from '../utils/stockYarnModel';
import { fabricYarnOptions } from '../utils/yarnDyeCalc';

// ============================================================
// 생산 현황 입력 창 보조 값 — 생산 현황(현황표 · 간트 · 상세창) · 홈 대시보드 공용 (2026-12-20)
//  예전엔 OrderListPage 안에만 있었음 → 홈에서 줄을 눌러 같은 창을 띄우려고 한 곳으로 옮김 (같은 제안 · 같은 스펙)
//  · sheetById · fabricById · fabricByArticle: 설계서 · 원단 찾기 (Article 은 대소문자 · 띄어쓰기 무시)
//  · yieldSpecOf(order): 배색량 → 예상 YD 환산 원단 스펙 (LOT 창)
//      ① 연결된 원단 → ② 오더에 저장된 값 → ③ 같은 Article 원단 → ④ 설계서 최종 스펙(샘플 오더) — resolveYieldSpec
//  · yarnHelpers.popoverProps(order): 원사 창(YarnPopover) 제안 목록 + 오더 article# 원단의 원사 + 진행중 비축사
//      원단: ① 연결된 원단 → ② 같은 Article 원단 → ③ 설계서(샘플 오더) 원사
//  · dyeVendorOptions: 염색소 (LOT 창) · inspectVendorOptions: 검사처 (외관검사 창)
//  · stepVendorOptions(stepKey, orderId, stepDefs): 공정 창 외주처 (마스터 + 다른 오더에서 쓴 값)
// 입력: { orders, drafts, designSheets, savedFabrics, yarnLibrary, stockYarns, masters{ knittingFactories, dyeingFactories, yarnSuppliers } }
// ============================================================
export const useOrderEditHelpers = ({
  orders = [], drafts = [], designSheets = [], savedFabrics = [], yarnLibrary = [], stockYarns = [], masters = {},
} = {}) => {
  const sheetById = useMemo(() => new Map((designSheets || []).map(s => [s.id, s])), [designSheets]);
  const fabricById = useMemo(() => new Map((savedFabrics || []).filter(f => f?.id).map(f => [f.id, f])), [savedFabrics]);
  const fabricByArticle = useMemo(() => {
    const map = new Map();
    (savedFabrics || []).forEach(f => {
      const k = String(f?.article || '').replace(/\s+/g, '').toLowerCase();
      if (k && !map.has(k)) map.set(k, f);
    });
    return map;
  }, [savedFabrics]);

  // ---------- 배색량 → 예상 YD 환산 원단 스펙 (gsm · 전폭) ----------
  const yieldSpecOf = useCallback((order) => {
    if (!order) return null;
    const artKey = String(order.articleNo || '').replace(/\s+/g, '').toLowerCase();
    return resolveYieldSpec(order, {
      linkedFabric: order.linkedFabricId ? fabricById.get(order.linkedFabricId) || null : null,
      articleFabric: artKey ? fabricByArticle.get(artKey) || null : null,
      sheet: order.linkedSheetId ? sheetById.get(order.linkedSheetId) || null : null,
    });
  }, [fabricById, fabricByArticle, sheetById]);

  // ---------- 원사 창 (v11) — 제안 목록 + 오더 article# 원단의 원사 ----------
  const yarnSupplierMaster = masters?.yarnSuppliers;
  const dyeFactoryMaster = masters?.dyeingFactories;
  const yarnHelpers = useMemo(() => {
    const all = [...(orders || []), ...(drafts || [])];
    const yarnNameOptions = [...new Set((yarnLibrary || []).map(y => String(y?.name || '').trim()).filter(Boolean))];
    const vendorOptions = collectVendorOptions(
      [...(yarnSupplierMaster || []), ...all.flatMap(o => (o.yarnOrders || []).map(y => y.vendor))],
    );
    const dyeVendorOptions = collectVendorOptions(dyeFactoryMaster || [], all, o => o.steps?.[YARN_DYEING_KEY]?.vendor);
    const sourceOf = (order) => {
      if (!order) return { articleYarns: [], articleLabel: '' };
      const artKey = String(order.articleNo || '').replace(/\s+/g, '').toLowerCase();
      const fabric = (order.linkedFabricId ? fabricById.get(order.linkedFabricId) : null)
        || (artKey ? fabricByArticle.get(artKey) : null);
      const sheet = !fabric && order.linkedSheetId ? sheetById.get(order.linkedSheetId) || null : null;
      const src = fabric || sheet;
      return {
        articleYarns: src ? fabricYarnOptions(src, yarnLibrary) : [],
        articleLabel: fabric ? String(fabric.article || '') : sheet ? (sheet.articleNo || sheet.devOrderNo || '설계서') : '',
      };
    };
    // 진행중 비축사 (원사 창 [비축사에서 가져오기] — 2026-12-20). remain = 발주 kg − 오더에 나눠 준 kg
    const stockYarnOptions = (stockYarns || []).map(normalizeStockYarn).filter(isStockOpen).map(st => {
      const meta = YARN_ORDER_STATUSES.find(x => x.key === stockStatusOf(st));
      return {
        stock: st,
        label: stockLabel(st),
        statusLabel: isStockPartial(st) ? '부분 입고' : (meta?.label || ''),
        remain: stockAllocation(st, stockLinksOf(all, st.id)).remain,
      };
    });
    const popoverProps = (order) => ({ vendorOptions, dyeVendorOptions, yarnNameOptions, stockYarnOptions, ...sourceOf(order) });
    return { popoverProps };
  }, [orders, drafts, yarnLibrary, yarnSupplierMaster, dyeFactoryMaster, fabricById, fabricByArticle, sheetById, stockYarns]);

  // ---------- 외주처 자동완성 (마스터 + 다른 오더에서 쓴 값) ----------
  const dyeVendorOptions = useMemo(
    () => collectVendorOptions(dyeFactoryMaster, orders, o => o.dyeVendor),
    [dyeFactoryMaster, orders]
  );
  const inspectVendorOptions = useMemo(() => collectVendorOptions([], orders, o => o.inspectVendor), [orders]);
  // 공정 창 외주처 — 현황표 공정 칸과 같은 규칙 (그 공정 마스터 + 다른 오더 같은 공정에서 쓴 값, 이 오더 값은 뺌)
  const stepVendorOptions = useCallback((stepKey, orderId, stepDefs) => {
    const meta = findStepMeta(stepDefs, stepKey);
    return collectVendorOptions(meta?.vendorMaster ? masters?.[meta.vendorMaster] : [], orders, o => o.steps?.[stepKey]?.vendor, orderId);
  }, [masters, orders]);

  return { sheetById, fabricById, fabricByArticle, yieldSpecOf, yarnHelpers, dyeVendorOptions, inspectVendorOptions, stepVendorOptions };
};

export default useOrderEditHelpers;
