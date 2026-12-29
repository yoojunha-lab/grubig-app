import { findKnitGrade, findProcessType, findVisualInspector, knitKgRateInput, defaultSupplierOf, isImportSupplier, findImportCountry, sumYarnRatio, isYarnRatioComplete } from '../../utils/costModel';
import { DEFAULT_KNIT_GRADE_ID, DEFAULT_PROCESS_TYPE_ID, DEFAULT_VISUAL_INSPECTOR_ID } from '../../constants/costing';
import { readFirstSheetRows, isBlankCell, parseNumCell, parsePercentCell, parseYesCell, parseNoCell, parseCurrencyCell } from '../../utils/excelIO';
import { todayLocalISO, yarnNameKey, cleanYarnName } from '../../utils/helpers';
import { fibersText, parseFibersText, fibersError } from '../../utils/fiberContent';
import { finalSpecError } from '../../utils/sheetSpec';
import { DEFAULT_SUPPLIER_TARIFF, supplierPriceWarnings } from '../../utils/yarnPriceCheck';

// GRUBIG ERP - 원단·원사 엑셀 (백업 · 일괄 등록 양식 · 일괄 등록)
//  · App.jsx에서 그대로 옮김 (2026-10-06 — 동작 같음). 칸 읽기는 utils/excelIO.js
//  · 규칙: docs/costing-model.md §4-A (원사 업로드 = 등록 + 고치기, 원단 업로드 규칙)
export const useExcelIO = ({
  isXlsxReady, costSettings, showToast, saveBatchToCloud,
  savedFabrics, yarnLibrary, setYarnLibrary,
  fileInputRef, yarnFileInputRef, setIsBulkModalOpen, setIsYarnBulkModalOpen,
}) => {
  // 원단 원사 칸의 원사 이름 (엑셀 백업용) — 원사 이름만. 예전엔 '이름 [업체]'로 나가서 그 파일을 다시 올리면 원사를 못 찾았음.
  //  라이브러리에 없는 원사(엑셀 등록 때 못 찾은 원사)는 그때 적은 이름
  const yarnNameOfSlot = (slot) => {
    if (!slot?.yarnId) return '';
    const yId = String(slot.yarnId).split('::')[0];
    const yarn = yarnLibrary.find(y => String(y.id) === yId);
    return yarn ? yarn.name : (slot.tempName || yId.replace(/^UNREGISTERED_/, ''));
  };

  const handleBackupFabrics = () => {
    if (!isXlsxReady) return;
    const dataToExport = savedFabrics.map(f => {
      const slots = Array.isArray(f.yarns) ? f.yarns : [];
      const yarnCols = {};
      for (let i = 0; i < 4; i++) {
        yarnCols[`Yarn${i + 1}_Name`] = yarnNameOfSlot(slots[i]);
        yarnCols[`Yarn${i + 1}_Ratio`] = Number(slots[i]?.ratio) || 0;
      }
      return {
        Article: f.article, ItemName: f.itemName, WidthFull: f.widthFull, WidthCut: f.widthCut, GSM: f.gsm, CostGYd: f.costGYd,
        // [원가 개편] 편직 난이도·가공 유형은 이름으로 (엑셀 일괄 등록 양식과 같은 열)
        KnitGrade: findKnitGrade(costSettings, f.knitGrade).name, KnitKgRate: knitKgRateInput(f),
        ProcessType: findProcessType(costSettings, f.processType).name, DyeingFee: f.dyeingFee,
        // 외관검사 검사소도 이름으로 (2026-12-09 — 엑셀 일괄 등록 양식과 같은 열)
        VisualInspector: findVisualInspector(costSettings, f.visualInspector).name,
        RiskMarginPct: Number(f.riskMarginPct || 0),
        // 원단 MOQ · MCQ 직접 넣은 값 (2026-12-13 — 비어 있으면 자동, 다시 올리면 그대로 읽힘)
        MoqYd: Number(f.moqYd) > 0 ? Number(f.moqYd) : '', McqYd: Number(f.mcqYd) > 0 ? Number(f.mcqYd) : '',
        // 생지 러닝 아이템 'Y' (원단 관리 [생지 러닝] 체크 — 2026-12-13 7차, 다시 올리면 그대로 읽힘)
        GreigeRunning: f.greigeRunning === true ? 'Y' : '',
        Remarks: f.remarks || '',
        ...yarnCols,
      };
    });
    const ws = window.XLSX.utils.json_to_sheet(dataToExport); const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "원단백업"); window.XLSX.writeFile(wb, `Fabric_Backup_${todayLocalISO()}.xlsx`);
  };

  const handleBackupYarns = () => {
    if (!isXlsxReady) return;
    // Import: 수입사 'Y' / ImportCountry: 수입 국가 이름 (원가 설정) — 원사 엑셀 등록 양식과 같은 열
    const dataToExport = yarnLibrary.flatMap(y =>
      (y.suppliers || []).map(s => ({
        Category: y.category, Name: y.name, Supplier: s.name, Currency: s.currency, Price: s.price, Tariff: s.tariff, Freight: s.freight || 0,
        Import: isImportSupplier(s) ? 'Y' : '', ImportCountry: isImportSupplier(s) ? findImportCountry(costSettings, s.importCountry).name : '',
        IsDefault: s.isDefault ? 'Y' : '', Remarks: y.remarks,
        // 섬유 조성 'Merino Wool 87 / Nylon 13' (2026-11-29 — 다시 올리면 그대로 읽힘)
        Fibers: fibersText(y.fibers),
      }))
    );
    const ws = window.XLSX.utils.json_to_sheet(dataToExport); const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "원사백업"); window.XLSX.writeFile(wb, `Yarn_Backup_${todayLocalISO()}.xlsx`);
  };

  // [원가 개편 2026-10] 편직 난이도(KnitGrade: A/B…)·편직 kg단가·가공 유형(ProcessType: 일반/스판물/기모물…) 열.
  //   예전 양식(KnittingFee1k~5k·KnitLoss·DyeLoss 등)으로 올려도 등록됨 — kg단가는 KnittingFee5k로 대신 채움
  //   VisualInspector: 외관검사 검사소 이름 (원가 설정 ⑦, 2026-12-09) — 비우거나 없는 열이면 기본 검사소
  //   MoqYd · McqYd: 원단 MOQ(총수량) · MCQ(컬러당) 직접 넣는 값 (2026-12-13) — 비우거나 없는 열이면 자동 (원가 계산기와 같음)
  //   GreigeRunning: 생지 러닝 아이템이면 'Y' (2026-12-13 7차 — MOQ 없음 · 견적서 2,000YD 단가부터). 비우면 아님
  const EXCEL_HEADERS = ['Article', 'ItemName', 'WidthFull', 'WidthCut', 'GSM', 'CostGYd', 'KnitGrade', 'KnitKgRate', 'ProcessType', 'DyeingFee', 'VisualInspector', 'RiskMarginPct', 'MoqYd', 'McqYd', 'GreigeRunning', 'Remarks', 'Yarn1_Name', 'Yarn1_Ratio', 'Yarn2_Name', 'Yarn2_Ratio', 'Yarn3_Name', 'Yarn3_Ratio', 'Yarn4_Name', 'Yarn4_Ratio'];

  const handleDownloadTemplate = () => {
    if (!isXlsxReady) return;
    const exampleRow = ['SAMPLE-01', 'Cotton Jersey', 58, 56, 300, 320, 'A', 2000, '일반', 8800, findVisualInspector(costSettings).name, 0, '', '', '', '바이어 요청 샘플', 'CM 30S', 100, '', 0, '', 0, '', 0];
    const ws = window.XLSX.utils.aoa_to_sheet([EXCEL_HEADERS, exampleRow]);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "원단일괄등록");
    window.XLSX.writeFile(wb, '원단등록_양식_상세.xlsx', { bookType: 'xlsx', type: 'binary' });
  };

  const handleFileUpload = (e) => {
    if (!isXlsxReady || !e.target.files[0]) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        // 칸 읽기는 utils/excelIO — '320g'·'18,000'·'8%'·% 서식 칸도 읽음, 빈 칸은 null
        const rows = readFirstSheetRows(window.XLSX, evt.target.result);
        if (rows.length === 0) { showToast('데이터가 없습니다.', 'error'); return; }

        const newFabrics = []; let missingYarnNames = new Set();
        // [원가 개편] 편직 난이도·가공 유형은 이름(A, 스판물 …)으로 받아 원가 설정의 id로 바꿈. 모르는 이름은 기본값(A·일반)
        const unknownCostNames = new Set();
        const findIdByName = (list, name, fallbackId, label) => {
          const key = String(name ?? '').trim().toUpperCase();
          if (!key) return fallbackId;
          const hit = list.find(x => String(x.name).trim().toUpperCase() === key || String(x.id).toUpperCase() === key);
          if (!hit) unknownCostNames.add(`${label} '${String(name).trim()}'`);
          return hit ? hit.id : fallbackId;
        };
        // 원사 이름으로 찾기 — 예전 백업 파일의 '이름 [업체]'도 이름만 떼서 찾음
        //  대소문자·띄어쓰기 무시 ('2/48WOOL'도 '2/48 WOOL'을 찾음 — 원사 등록과 같은 기준, helpers.yarnNameKey)
        const findYarnByName = (name) => {
          const byName = (n) => {
            const k = yarnNameKey(n);
            return k ? yarnLibrary.find(y => yarnNameKey(y.name) === k) : undefined;
          };
          const plain = name.replace(/\s*\[[^\]]*\]$/, '');
          return byName(name) || (plain !== name ? byName(plain) : undefined);
        };
        const positiveOr = (v, fallback) => (v > 0 ? v : fallback);
        // [중복 차단] 기존 원단 + 이번 업로드 내 중복 Article 모두 건너뜀 (대소문자/공백 무시)
        const existingArticleKeys = new Set((savedFabrics || []).map(f => String(f.article || '').trim().toUpperCase()));
        const batchArticleKeys = new Set();
        let dupSkipped = 0;
        // [원가 확인] 혼용률 합계가 100%가 아닌 행은 등록하지 않음 (원단 등록 화면과 같은 규칙 — 대표님 결정 2026-10-03)
        const ratioSkipped = [];
        // [원가 확인] 외폭 · 내폭 · GSM이 비었거나 내폭 > 외폭인 행은 등록하지 않음 — 설계서 아이템화 · 원단 등록과 같은 규칙 (sheetSpec.finalSpecError)
        //  (예전엔 58" / 56" / 300g으로 몰래 채워 등록해서 원가가 틀렸음 — 대표님 결정 2026-12-29)
        const specSkipped = [];
        // 염가공료 · 편직 단가가 빈 채로 등록한 원단 (빈칸 그대로 · '원가 확인'으로 보임)
        const blankCostArticles = [];
        rows.forEach(({ raw: row, text }, idx) => {
          const artKey = String(row.Article ?? '').trim().toUpperCase();
          if (!artKey) return;
          if (existingArticleKeys.has(artKey) || batchArticleKeys.has(artKey)) { dupSkipped++; return; }
          batchArticleKeys.add(artKey);
          let mappedYarns = [];
          const rowMissingYarns = [];
          let ratioOutOfRange = false;
          for (let i = 1; i <= 4; i++) {
            const yName = String(row[`Yarn${i}_Name`] ?? '').trim().toUpperCase();
            // 혼용률: '35%'·% 서식 칸도 읽음. 0~100 밖이면 그 행은 등록 안 함 (-10 + 110 처럼 합계만 100이 되는 경우 막기)
            const yRatio = parsePercentCell(row[`Yarn${i}_Ratio`], text[`Yarn${i}_Ratio`]) ?? 0;
            if (yRatio < 0 || yRatio > 100) ratioOutOfRange = true;
            if (yName) {
              const found = findYarnByName(yName);
              if (found) {
                mappedYarns.push({ yarnId: found.id, ratio: yRatio });
              } else {
                rowMissingYarns.push(yName);
                // DB에 일단 가짜 yarn 이름 정보라도 쑤셔넣어서 나중에 '수정'할 때 매칭시킬 수 있게 배려
                mappedYarns.push({ yarnId: `UNREGISTERED_${yName}`, ratio: yRatio, tempName: yName });
              }
            } else { mappedYarns.push({ yarnId: '', ratio: 0 }); }
          }
          // 등록하지 않는 사유 — 혼용률 · 폭/GSM을 한 번에 다 알려 줌 (하나 고쳐 올리면 또 막히지 않게)
          const badRatio = ratioOutOfRange || !isYarnRatioComplete(mappedYarns);
          if (badRatio) ratioSkipped.push(`${artKey} (${ratioOutOfRange ? '0~100% 밖의 값' : `합계 ${sumYarnRatio(mappedYarns)}%`})`);
          const spec = { widthFull: parseNumCell(row.WidthFull), widthCut: parseNumCell(row.WidthCut), gsm: parseNumCell(row.GSM) };
          const badSpec = Boolean(finalSpecError(spec));
          if (badSpec) {
            const blanks = [['외폭', spec.widthFull], ['내폭', spec.widthCut], ['GSM', spec.gsm]].filter(([, v]) => !(v > 0)).map(([label]) => label);
            specSkipped.push(`${artKey} (${blanks.length ? `${blanks.join(' · ')} 값 없음` : `내폭 ${spec.widthCut}" > 외폭 ${spec.widthFull}"`})`);
          }
          if (badRatio || badSpec) {
            batchArticleKeys.delete(artKey); // 아래에 같은 Article이 올바른 값으로 또 있으면 그 행은 등록되게
            return;
          }
          rowMissingYarns.forEach(n => missingYarnNames.add(n));
          // 예전 양식 열(LOSS %) — 빈 칸이면 null → 기본값
          const getLoss = (field) => parsePercentCell(row[field], text[field]);
          const costGYd = parseNumCell(row.CostGYd);
          const dyeingFee = parseNumCell(row.DyeingFee);
          const numOr = (field, fallback) => parseNumCell(row[field]) ?? fallback;
          // 편직 kg단가 — 0은 0 그대로(염가공료와 같은 규칙 — '편직 단가 0원'으로 알림), 비었으면 예전 양식의 편직료(5k → 3k), 그것도 없으면 빈칸
          //  (예전엔 0도 빈칸처럼 봐서 0원 원단을 백업했다 되살리면 2,000원으로 계산됐음 — 디버깅 2026-12-30)
          const typedKgRate = parseNumCell(row.KnitKgRate);
          const knitKgRate = typedKgRate !== null ? Math.max(0, typedKgRate)
            : positiveOr(parseNumCell(row.KnittingFee5k), positiveOr(parseNumCell(row.KnittingFee3k), ''));
          const blankCosts = [dyeingFee === null && '염가공료', knitKgRate === '' && '편직 단가'].filter(Boolean);
          if (blankCosts.length) blankCostArticles.push(`${artKey} (${blankCosts.join(' · ')})`);
          // 원단 MOQ · MCQ — 0보다 큰 값만 (빈 칸·0은 '' = 자동)
          const lotQty = (field) => { const v = Math.round(parseNumCell(row[field]) ?? 0); return v > 0 ? v : ''; };

          newFabrics.push({
            // [기획오류 #10 수정] ID를 문자열(fab_)로 통일
            id: `fab_${Date.now()}_${idx}`, date: new Date().toLocaleDateString(),
            article: artKey, itemName: String(row.ItemName ?? '').trim(), remarks: String(row.Remarks ?? '').trim(),
            ...spec, costGYd: costGYd > 0 ? costGYd : '',
            knitGrade: findIdByName(costSettings.knitGrades, row.KnitGrade, DEFAULT_KNIT_GRADE_ID, '편직 난이도'),
            knitKgRate,
            knitKgRateTiers: [],
            processType: findIdByName(costSettings.processTypes, row.ProcessType, DEFAULT_PROCESS_TYPE_ID, '가공 유형'),
            visualInspector: findIdByName(costSettings.visualInspectors, row.VisualInspector, DEFAULT_VISUAL_INSPECTOR_ID, '외관검사 검사소'),
            riskMarginPct: Math.max(0, parsePercentCell(row.RiskMarginPct, text.RiskMarginPct) ?? 0),
            moqYd: lotQty('MoqYd'), mcqYd: lotQty('McqYd'),
            // 생지 러닝 — 켜고 끄는 건 원단 관리 체크 한 곳이지만, 새로 등록하는 원단(백업 되살리기 포함)은 엑셀 값 그대로 + 기록
            ...(parseYesCell(row.GreigeRunning) ? { greigeRunning: true, greigeRunningLog: { on: true, by: '엑셀 일괄 등록', at: new Date().toISOString() } } : {}),
            etcCosts: [],
            // 염가공료: 0(염색 없음)은 0 그대로, 빈 칸은 빈칸 그대로 (예전엔 8,800원을 몰래 넣었음 — 2026-12-29)
            dyeingFee: dyeingFee === null ? '' : Math.max(0, dyeingFee),
            knittingFee1k: positiveOr(parseNumCell(row.KnittingFee1k), 3000), knittingFee3k: positiveOr(parseNumCell(row.KnittingFee3k), 2000), knittingFee5k: positiveOr(parseNumCell(row.KnittingFee5k), 2000),
            extraFee1k: positiveOr(parseNumCell(row.ExtraFee1k), 900), extraFee3k: positiveOr(parseNumCell(row.ExtraFee3k), 700), extraFee5k: positiveOr(parseNumCell(row.ExtraFee5k), 500),
            losses: {
              tier1k: { knit: getLoss('KnitLoss1k') ?? 5, dye: getLoss('DyeLoss1k') ?? 10 },
              tier3k: { knit: getLoss('KnitLoss3k') ?? 3, dye: getLoss('DyeLoss3k') ?? 10 },
              tier5k: { knit: getLoss('KnitLoss5k') ?? 3, dye: getLoss('DyeLoss5k') ?? 9 }
            },
            marginTier: numOr('MarginTier', 3),
            brandExtra: {
              tier1k: numOr('BrandExtra1k', 1000),
              tier3k: numOr('BrandExtra3k', 700),
              tier5k: numOr('BrandExtra5k', 500)
            },
            yarns: mappedYarns
          });
        });

        const ratioNote = ratioSkipped.length > 0
          ? `\n\n⛔ 원사 혼용률이 맞지 않아(합계 100% 아님 · 0~100% 밖) 등록하지 않은 원단 ${ratioSkipped.length}건 (엑셀에서 비율을 고친 뒤 다시 올려 주세요):\n${ratioSkipped.join(', ')}`
          : '';

        const specNote = specSkipped.length > 0
          ? `\n\n⛔ 폭 · GSM이 맞지 않아 등록하지 않은 원단 ${specSkipped.length}건 (엑셀 WidthFull · WidthCut · GSM 칸을 채운 뒤 다시 올려 주세요):\n${specSkipped.join('\n')}`
          : '';
        const skippedNote = `${ratioNote}${specNote}`; // 등록하지 않은 행 안내

        // 유효 신규 건이 없으면 (전부 중복/빈값/혼용률 · 폭 · GSM 오류) 저장하지 않고 안내
        if (newFabrics.length === 0) {
          if (skippedNote) alert(`등록할 원단이 없습니다.${dupSkipped > 0 ? `\n\n⚠️ 중복 Article ${dupSkipped}건은 건너뛰었습니다.` : ''}${skippedNote}`);
          else showToast(dupSkipped > 0 ? `모든 행이 중복 Article이라 등록하지 않았습니다. (${dupSkipped}건)` : '등록할 데이터가 없습니다.', 'error');
          return;
        }

        // 저장 성공 여부 확인 후 UI 후처리 (await 누락으로 거짓 성공 방지)
        const ok = await saveBatchToCloud('fabrics', newFabrics);
        if (!ok) {
          // 실패: 모달 유지 + 로컬 state 롤백 (낙관적 업데이트 방지)
          return;
        }
        // 원단 목록은 저장소 구독(DEV는 로컬 저장)이 Article 순서로 넣어 줌 — 여기서 직접 앞에 붙이면
        //  엑셀 행 순서(_1, _10, _2 …)로 맨 위에 쌓여 정렬이 깨지고, 그사이 다른 사람이 고친 원단도 옛 값으로 덮였음 (2026-10-14)
        setIsBulkModalOpen(false);

        const dupNote = dupSkipped > 0 ? `\n\n⚠️ 중복 Article ${dupSkipped}건은 건너뛰었습니다.` : '';
        const costNameNote = unknownCostNames.size > 0
          ? `\n\n⚠️ 원가 설정에 없는 이름은 기본값(난이도 A · 가공 일반 · 기본 검사소)으로 등록했습니다:\n${[...unknownCostNames].join(', ')}`
          : '';
        const blankCostNote = blankCostArticles.length > 0
          ? `\n\n⚠️ 칸이 비어 있는 원단 ${blankCostArticles.length}건 — 빈칸 그대로 등록했고 원단 관리에 '원가 확인'으로 보여요:\n${blankCostArticles.join('\n')}`
          : '';
        if (missingYarnNames.size > 0) {
          alert(`✅ 총 ${newFabrics.length}건이 성공적으로 등록되었습니다.${dupNote}${costNameNote}${blankCostNote}${skippedNote}\n\n⚠️ 주의: 다음 원사 정보가 아직 라이브러리에 없어서 임시 텍스트로 등록되었습니다.\n해당 원단들은 '원가 확인 필요'로 표시되고 그 원사 값이 0원으로 계산되니,\n원사 라이브러리에 아래 원사들을 추가하시거나 원단을 수정해주세요.\n\n[미등록 원사 목록]\n${[...missingYarnNames].join(', ')}`);
        } else if (costNameNote || blankCostNote || skippedNote) {
          alert(`✅ 총 ${newFabrics.length}건이 등록되었습니다.${dupNote}${costNameNote}${blankCostNote}${skippedNote}`);
        } else {
          showToast(`${newFabrics.length}건이 등록되었습니다.${dupSkipped > 0 ? ` (중복 ${dupSkipped}건 건너뜀)` : ''}`, 'success');
        }
      } catch (err) {
        alert(`엑셀 업로드 중 오류가 발생했습니다: ${err.message}`);
      } finally {
        // 성공·실패 모두 파일 칸 비우기 — 같은 파일을 고쳐서 다시 고를 수 있게 (예전엔 실패하면 같은 파일 선택이 무시됐음)
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(e.target.files[0]);
  };

  // Import: 수입사면 'Y' (운반비는 원가 설정의 국가별 kg 구간 → Freight 열은 수입 해제 시에만 사용).
  //   이미 있는 공급처는 빈 칸이면 그대로, 'N'이면 국내로. 새 공급처는 빈 칸 = 국내
  // ImportCountry: 수입 국가 이름 (원가 설정) — 비우면 기본 국가(중국)·기존 나라 유지. 나라를 적으면 Import 칸이 비어도 수입사
  // IsDefault: 기본 공급처면 'Y' (원가 계산에 쓰는 공급처)
  // Fibers: 섬유 조성 'Merino Wool 87 / Nylon 13' (비우면 그대로 — 2026-11-29)
  const YARN_EXCEL_HEADERS = ['Category', 'Name', 'Supplier', 'Currency', 'Price', 'Tariff', 'Freight', 'Import', 'ImportCountry', 'IsDefault', 'Remarks', 'Fibers'];
  const handleDownloadYarnTemplate = () => {
    if (!isXlsxReady) return;
    const ws = window.XLSX.utils.aoa_to_sheet([YARN_EXCEL_HEADERS, ['소모', '2/48 WOOL', 'XINAO', 'KRW', 18000, 8, 0, 'Y', '중국', 'Y', 'Standard', 'Wool 100']]);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "원사일괄등록");
    window.XLSX.writeFile(wb, '원사등록_양식.xlsx', { bookType: 'xlsx', type: 'binary' });
  };
  const handleYarnFileUpload = (e) => {
    if (!isXlsxReady || !e.target.files[0]) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        // 칸 읽기는 utils/excelIO — '8%'·% 서식 관세, ' usd' 통화, TRUE·O·예 수입 표시도 읽음
        const rows = readFirstSheetRows(window.XLSX, evt.target.result);
        if (rows.length === 0) { showToast('데이터가 없습니다.', 'error'); return; }

        const defaultCountry = findImportCountry(costSettings); // 기본 수입 국가 (중국)
        const unknownCountries = new Set();
        const unknownCurrencies = new Set();
        const badFibers = new Set(); // 섬유 조성 칸을 못 읽은 원사 (안내용)
        const importNoTariff = []; // 새로 수입이 됐는데 관세 칸이 빈 공급처 [{ name, sup }] (안내용 — 원사 창의 관세 확인 알림과 같은 뜻)
        const today = todayLocalISO(); // 단가 이력 날짜 — 원사 화면에서 고칠 때와 같은 형식
        // [중복 방지] 같은 이름 원사는 한 문서 — 라이브러리에 이미 있으면 그 원사에 공급처를 더하거나 값을 고침
        //  (예전엔 올릴 때마다 새 원사가 생겨, 백업 파일을 고쳐 다시 올리면 모든 원사가 두 개씩 됐음)
        //  같은 이름 = 대소문자·띄어쓰기 무시 (원사 등록 창과 같은 기준 — 대표님 결정 2026-11-16, helpers.yarnNameKey)
        //  → '2/48WOOL' 줄도 라이브러리의 '2/48 WOOL'에 합침. 파일 안 같은 이름 줄끼리도 한 원사(공급처마다 한 줄)
        const libraryByName = new Map();
        const libraryDupNames = new Set(); // 라이브러리에 이미 같은 이름이 여러 개인 원사 (앞의 것에 넣었다고 안내)
        yarnLibrary.forEach(y => {
          const key = yarnNameKey(y.name);
          if (!key) return;
          if (libraryByName.has(key)) libraryDupNames.add(libraryByName.get(key).name);
          else libraryByName.set(key, y); // 이름이 겹치면 앞의 것 (원단 등록이 찾는 것과 같음)
        });
        const touched = new Map(); // 이름 키 → { yarn, isNew, changed }
        const mergedSpellings = new Map(); // 엑셀에 적은 이름 → 합친 라이브러리 원사 이름 (글자가 조금 다를 때만, 안내용)
        const usedLibraryDups = new Set(); // 이번 파일이 건드린 '라이브러리에 여러 개인 이름'
        let addedSuppliers = 0;
        let updatedSuppliers = 0;

        rows.forEach(({ raw: row, text }, idx) => {
          const name = cleanYarnName(row.Name); // 앞뒤 띄어쓰기 빼고, 여러 칸은 한 칸, 대문자
          const nameKey = yarnNameKey(name);
          if (!nameKey) return;
          let entry = touched.get(nameKey);
          if (!entry) {
            const existing = libraryByName.get(nameKey);
            entry = existing
              ? { yarn: { ...existing, suppliers: (existing.suppliers || []).map(s => ({ ...s })) }, isNew: false, changed: false }
              : { yarn: { id: `y${Date.now()}_${idx}`, category: '소모', name, remarks: '', suppliers: [] }, isNew: true, changed: true };
            touched.set(nameKey, entry);
            if (existing && libraryDupNames.has(existing.name)) usedLibraryDups.add(existing.name);
          }
          if (!entry.isNew && name !== cleanYarnName(entry.yarn.name) && !mergedSpellings.has(name)) mergedSpellings.set(name, entry.yarn.name);
          const { yarn } = entry;
          const category = String(row.Category ?? '').trim().toUpperCase();
          if (category && category !== String(yarn.category || '').toUpperCase()) { yarn.category = category; entry.changed = true; }
          const remarks = String(row.Remarks ?? '').trim();
          if (remarks && remarks !== String(yarn.remarks || '')) { yarn.remarks = remarks; entry.changed = true; }
          // 섬유 조성 — 적었으면 읽어 둠 (합계 100%가 아니거나 못 읽으면 안내). 원사에 넣는 건 줄을 다 읽은 뒤 (아래)
          //  백업 파일은 공급처마다 줄이 있어 같은 값이 여러 번 — 한 줄만 고쳐 올려도 고친 값이 들어가게 (리팩토링 · 디버깅 2026-11-30)
          const fiberCell = String(row.Fibers ?? '').trim();
          if (fiberCell) {
            const fibers = parseFibersText(fiberCell);
            const err = fibers ? fibersError(fibers) : '읽을 수 없는 글자';
            if (err) badFibers.add(`${name} (${fiberCell} — ${err})`);
            else (entry.fiberCells = entry.fiberCells || []).push(fibers);
          }

          // 수입사: Import 칸(Y·TRUE·O·예…)이거나 수입 국가를 적었으면. 기존 공급처는 Import 칸이 비면 그대로, N이면 국내로
          const countryText = String(row.ImportCountry ?? '').trim();
          const isImport = parseYesCell(row.Import) || countryText !== '';
          const importOff = !isImport && parseNoCell(row.Import);
          let importCountry = '';
          if (isImport) {
            const countryKey = countryText.toUpperCase();
            const hit = countryKey
              ? costSettings.importCountries.find(c => c.name.trim().toUpperCase() === countryKey || c.id.toUpperCase() === countryKey)
              : null;
            if (countryKey && !hit) unknownCountries.add(countryText);
            importCountry = (hit || defaultCountry).id;
          }
          // 통화: 비면 KRW(기존 공급처는 그대로), 모르는 값이면 KRW(기존 공급처는 그대로) + 안내
          const parsedCurrency = parseCurrencyCell(row.Currency);
          if (!parsedCurrency) unknownCurrencies.add(String(row.Currency).trim());
          const price = parseNumCell(row.Price);
          const tariff = parsePercentCell(row.Tariff, text.Tariff);
          const freight = parseNumCell(row.Freight);
          const supName = String(row.Supplier ?? '').trim().toUpperCase() || '기본업체';

          let sup = yarn.suppliers.find(s => String(s.name || '').trim().toUpperCase() === supName);
          const turnsImport = isImport && tariff === null && !isImportSupplier(sup);
          if (!sup) {
            const p = Math.max(0, price ?? 0);
            sup = {
              id: `sup_${Date.now()}_${idx}`, name: supName, currency: parsedCurrency || 'KRW', price: p,
              tariff: Math.max(0, tariff ?? DEFAULT_SUPPLIER_TARIFF), freight: Math.max(0, freight ?? 0),
              isImport, ...(isImport ? { importCountry } : {}),
              history: [{ date: today, price: p }],
              isDefault: false,
            };
            yarn.suppliers.push(sup);
            entry.changed = true;
            if (!entry.isNew) addedSuppliers++;
          } else {
            // 이미 있는 공급처 — 값을 적은 칸만 고침 (빈 칸은 그대로). 단가가 바뀌면 단가 이력에 한 줄
            const before = JSON.stringify(sup);
            if (!isBlankCell(row.Currency) && parsedCurrency) sup.currency = parsedCurrency;
            if (price !== null && Math.max(0, price) !== Number(sup.price)) {
              sup.price = Math.max(0, price);
              sup.history = [{ date: today, price: sup.price }, ...(sup.history || [])]; // 최근 순 (원사 화면과 같음)
            }
            if (tariff !== null) sup.tariff = Math.max(0, tariff);
            if (freight !== null) sup.freight = Math.max(0, freight);
            if (isImport) {
              sup.isImport = true;
              // 나라를 적었으면 그 나라, 비었으면 기존 나라 유지 (없으면 기본 국가)
              if (countryText || !sup.importCountry) sup.importCountry = importCountry;
            } else if (importOff && isImportSupplier(sup)) {
              sup.isImport = false;
              delete sup.importCountry;
            }
            if (JSON.stringify(sup) !== before) { entry.changed = true; if (!entry.isNew) updatedSuppliers++; }
          }
          if (turnsImport) importNoTariff.push({ name: yarn.name, sup });
          // 기본 공급처: IsDefault 칸이 Y면 그 공급처로 (예전엔 이 칸을 읽지 않고 늘 첫 공급처)
          if (parseYesCell(row.IsDefault) && !sup.isDefault) {
            yarn.suppliers.forEach(s => { s.isDefault = s === sup; });
            entry.changed = true;
          }
        });

        // 섬유 조성 넣기 — 지금 값과 다른 칸(고친 칸)을 씀. 고친 값이 줄마다 다르면 첫 줄 값 + 안내
        touched.forEach(entry => {
          const cells = entry.fiberCells || [];
          delete entry.fiberCells;
          if (!cells.length) return;
          const current = fibersText(entry.yarn.fibers);
          const edited = [...new Map(cells.map(f => [fibersText(f), f])).entries()].filter(([t]) => t !== current);
          if (!edited.length) return;
          if (edited.length > 1) badFibers.add(`${entry.yarn.name} (줄마다 다름: ${edited.map(([t]) => t).join(' · ')} — 첫 값으로 넣었어요)`);
          entry.yarn.fibers = edited[0][1];
          entry.changed = true;
        });

        // 기본 공급처가 하나도 없으면 첫 공급처 (새 원사, 또는 기본이 없던 기존 원사)
        touched.forEach(entry => {
          const sups = entry.yarn.suppliers;
          if (sups.length > 0 && !sups.some(s => s.isDefault)) { sups[0].isDefault = true; entry.changed = true; }
        });

        // 같은 이름 안내 — 글자가 조금 달라 합친 이름 · 라이브러리에 같은 이름이 여러 개라 앞의 것에 넣은 이름
        const sameNameNotes = [];
        if (mergedSpellings.size > 0) {
          sameNameNotes.push(`📎 띄어쓰기·대소문자만 다른 이름은 같은 원사로 보고 기존 원사에 합쳤습니다:\n${[...mergedSpellings].map(([from, to]) => `${from} → ${to}`).join('\n')}`);
        }
        if (usedLibraryDups.size > 0) {
          sameNameNotes.push(`⚠️ 라이브러리에 같은 이름 원사가 이미 여러 개라 그중 첫 번째 원사에 넣었습니다:\n${[...usedLibraryDups].join(', ')}\n(원사 라이브러리 제목 옆 [같은 이름 원사 · 모아 보기]에서 정리해 주세요)`);
        }

        if (badFibers.size > 0) {
          sameNameNotes.push(`⚠️ 섬유 조성(Fibers) 칸을 확인해 주세요 — 못 읽은 칸은 그 원사 섬유 조성을 그대로 뒀어요 (예: 'Merino Wool 87 / Nylon 13', 합계 100%):\n${[...badFibers].join('\n')}`);
        }

        const changedEntries = [...touched.values()].filter(en => en.changed);
        if (changedEntries.length === 0) {
          if (sameNameNotes.length > 0) alert(`바뀐 내용이 없어요. (이미 같은 원사·공급처 값)\n\n${sameNameNotes.join('\n\n')}`);
          else showToast('바뀐 내용이 없어요. (이미 같은 원사·공급처 값)', 'success');
          return;
        }
        const toSave = changedEntries.map(en => en.yarn);
        // 저장 성공 여부 확인 후 UI 후처리
        const ok = await saveBatchToCloud('yarns', toSave);
        if (!ok) return;
        const savedById = new Map(toSave.map(y => [String(y.id), y]));
        const newYarns = changedEntries.filter(en => en.isNew).map(en => en.yarn);
        setYarnLibrary([...newYarns, ...yarnLibrary.map(y => savedById.get(String(y.id)) || y)]);
        setIsYarnBulkModalOpen(false);

        const updatedCount = changedEntries.length - newYarns.length;
        const summary = `새 원사 ${newYarns.length}건 등록${updatedCount > 0 ? ` · 기존 원사 ${updatedCount}건 업데이트 (공급처 추가 ${addedSuppliers} · 값 변경 ${updatedSuppliers})` : ''}`;
        const notes = [...sameNameNotes];
        if (unknownCountries.size > 0) {
          notes.push(`⚠️ 원가 설정에 없는 수입 국가는 '${defaultCountry.name}'(으)로 등록했습니다:\n${[...unknownCountries].join(', ')}\n\n국가를 추가하려면 원가 설정 → 8. 수입 원사 운반비에서 [국가 추가] 후 원사의 수입 국가를 바꿔 주세요.`);
        }
        if (unknownCurrencies.size > 0) {
          notes.push(`⚠️ 모르는 통화는 원화(KRW)로 등록했습니다: ${[...unknownCurrencies].join(', ')}\n(통화는 KRW 또는 USD만 써요)`);
        }
        if (importNoTariff.length > 0) {
          const list = importNoTariff.map(({ name, sup }) => `${name} [${sup.name}] 관세 ${Number(sup.tariff) || 0}%`);
          notes.push(`⚠️ 수입 원사인데 관세(Tariff) 칸이 비어 있어요 — 관세가 맞는지 확인해 주세요:\n${list.slice(0, 15).join('\n')}${list.length > 15 ? `\n… 외 ${list.length - 15}건` : ''}`);
        }
        // 수입 체크 · 관세 · 화폐가 이상한 것 같은 원사 (대표 공급처 — 원사 목록 '원가 확인' 배지와 같은 규칙, 2026-12-29)
        const priceNotes = toSave.flatMap(y => supplierPriceWarnings(defaultSupplierOf(y)).map(w => `${y.name}: ${w}`));
        if (priceNotes.length > 0) {
          notes.push(`⚠️ 단가를 확인해 주세요 (원사 목록에 '원가 확인'으로 보여요):\n${priceNotes.slice(0, 15).join('\n')}${priceNotes.length > 15 ? `\n… 외 ${priceNotes.length - 15}건` : ''}`);
        }
        if (notes.length > 0) alert(`✅ ${summary}\n\n${notes.join('\n\n')}`);
        else showToast(summary, 'success');
      } catch (err) {
        alert(`엑셀 업로드 중 오류가 발생했습니다: ${err.message}`);
      } finally {
        // 성공·실패 모두 파일 칸 비우기 — 같은 파일을 고쳐서 다시 고를 수 있게
        if (yarnFileInputRef.current) yarnFileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(e.target.files[0]);
  };

  return {
    handleBackupFabrics, handleBackupYarns,
    handleDownloadTemplate, handleFileUpload,
    handleDownloadYarnTemplate, handleYarnFileUpload,
  };
};
