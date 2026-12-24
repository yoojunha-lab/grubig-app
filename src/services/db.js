import { doc, setDoc, deleteDoc, writeBatch, runTransaction } from "firebase/firestore";
import { db } from "./firebase";

// GRUBIG ERP - 공통 파이어베이스 CRUD 모듈

/**
 * 객체 트리에서 undefined 값을 제거합니다. (Firestore는 undefined 필드를 거부하기 때문)
 * - 일반 객체/배열만 재귀 처리하고, Date·Timestamp 등 특수 객체는 그대로 보존합니다.
 * - 이렇게 하면 일부 필드가 undefined여도 문서 전체 저장이 실패하는 일을 방지합니다.
 */
const stripUndefinedDeep = (val) => {
  if (Array.isArray(val)) return val.map(stripUndefinedDeep);
  if (val && typeof val === 'object' && (val.constructor === Object || Object.getPrototypeOf(val) === null)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out;
  }
  return val; // 원시값 / Date / Firestore Timestamp 등은 변형 없이 통과
};

/**
 * 단일 문서를 컬렉션에 저장합니다. (Upsert)
 */
export const saveDocument = async (collectionName, item) => {
  try {
    await setDoc(doc(db, collectionName, String(item.id)), stripUndefinedDeep(item));
    return true;
  } catch (error) {
    console.error(`Error saving to ${collectionName}:`, error);
    throw error;
  }
};

/**
 * 새 문서를 만듭니다 — 같은 id 문서가 이미 있으면 만들지 않고 false (트랜잭션이라 두 PC가 동시에 만들어도 하나만 됨)
 *  · LAB-DIP 새 L/D: id를 L/D NO.로 만들어 같은 번호가 두 번 생기지 않게 (2026-10-27)
 */
export const createDocument = async (collectionName, item) => {
  const ref = doc(db, collectionName, String(item.id));
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) return false;
      tx.set(ref, stripUndefinedDeep(item));
      return true;
    });
  } catch (error) {
    console.error(`Error creating in ${collectionName}:`, error);
    throw error;
  }
};

/**
 * 저장소의 지금 문서를 읽어서 고쳐 씁니다 (트랜잭션 — 두 사람이 동시에 고쳐도 한쪽 기록이 안 사라짐)
 *  · change(지금 문서 | null) → 새 문서 / null = 지우기 / undefined = 그대로 둠. 여러 번 불릴 수 있으니 계산만 할 것
 *  · LAB-DIP 시료 재고: 넣기 · 쓰기 · 맞추기 기록을 한 문서에 이어 적음 (2026-12-24)
 */
export const mutateDocument = async (collectionName, id, change) => {
  const ref = doc(db, collectionName, String(id));
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const next = change(snap.exists() ? snap.data() : null);
      if (next === undefined) return false;
      if (next === null) tx.delete(ref);
      else tx.set(ref, stripUndefinedDeep({ ...next, id: String(id) }));
      return true;
    });
  } catch (error) {
    console.error(`Error updating ${collectionName}:`, error);
    throw error;
  }
};

/**
 * 단일 문서를 컬렉션에서 삭제합니다.
 */
export const deleteDocument = async (collectionName, id) => {
  try {
    await deleteDoc(doc(db, collectionName, String(id)));
    return true;
  } catch (error) {
    console.error(`Error deleting from ${collectionName}:`, error);
    throw error;
  }
};

/**
 * 다수의 문서를 한 번에 저장합니다. (Batch Write)
 * [Step 2] Firestore 500개 제한 방어: 450개 단위로 청크 분할 처리
 */
export const saveBatchDocuments = async (collectionName, items) => {
  try {
    const CHUNK_SIZE = 450;
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const chunk = items.slice(i, i + CHUNK_SIZE);
      chunk.forEach(item => {
        batch.set(doc(db, collectionName, String(item.id)), stripUndefinedDeep(item));
      });
      await batch.commit();
    }
    return true;
  } catch (error) {
    console.error(`Error batch saving to ${collectionName}:`, error);
    throw error;
  }
};

/**
 * 원사 카테고리 일괄 업데이트 (Batch Update)
 * - 카테고리명 변경 시, 연관된 모든 원사 문서의 카테고리 필드를 수정합니다.
 * - 청크별 try/catch로 부분 실패 처리: 실패한 yarn id 목록을 반환해 호출자에서 부분 실패 안내 가능
 *
 * @returns {Promise<{ success: number, failed: string[], totalAttempted: number }>}
 */
export const updateYarnCategoryBatch = async (yarnsToUpdate, newCategoryName) => {
  const total = yarnsToUpdate.length;
  let successCount = 0;
  const failedIds = [];

  // Firestore 배치 한 번 최대 500개 → 안전 마진 450개씩 청크
  for (let i = 0; i < total; i += 450) {
    const chunk = yarnsToUpdate.slice(i, i + 450);
    try {
      const batch = writeBatch(db);
      chunk.forEach(y => {
        batch.update(doc(db, 'yarns', String(y.id)), { category: newCategoryName });
      });
      await batch.commit();
      successCount += chunk.length;
    } catch (error) {
      console.error(`Error in chunk starting at index ${i}:`, error);
      // 이 청크 내 모든 yarn id를 실패 목록에 추가 (어느 게 실패했는지 정확히는 모르지만 청크 단위로 실패 처리)
      chunk.forEach(y => failedIds.push(String(y.id)));
    }
  }

  return { success: successCount, failed: failedIds, totalAttempted: total };
};
