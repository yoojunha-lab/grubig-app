import { findKnitGrade, findProcessType, findVisualInspector, knitKgRateInput, defaultSupplierOf, isImportSupplier, findImportCountry, sumYarnRatio, isYarnRatioComplete } from '../../utils/costModel';
import { DEFAULT_KNIT_GRADE_ID, DEFAULT_PROCESS_TYPE_ID, DEFAULT_VISUAL_INSPECTOR_ID } from '../../constants/costing';
import { readFileBinary, readFirstSheetRows, isBlankCell, parseNumCell, parsePercentCell, parseYesCell, parseNoCell, parseCurrencyCell } from '../../utils/excelIO';
import { EXAMPLE_MARK, FABRIC_EXCEL, YARN_EXCEL, isExampleCell } from '../../utils/excelColumns';
import { todayLocalISO, yarnNameKey, cleanYarnName } from '../../utils/helpers';
import { fibersText, parseFibersText, fibersError } from '../../utils/fiberContent';
import { finalSpecError } from '../../utils/sheetSpec';
import { DEFAULT_SUPPLIER_TARIFF, supplierPriceWarnings } from '../../utils/yarnPriceCheck';

// GRUBIG ERP - 원단·원사 엑셀 (백업 · 일괄 등록 양식 · 일괄 등록)
//  · App.jsx에서 그대로 옮김 (2026-10-06 — 동작 같음). 칸 읽기는 utils/excelIO.js · 칸 이름은 utils/excelColumns.js
//  · 규칙: docs/costing-model.md §4-A (원사 업로드 = 등록 + 고치기, 원단 업로드 규칙)
//  · 2026-12-30: 칸 이름 한국어 (예전 영어 파일도 읽음) · 결과는 긴 알림 대신 등록 창 안에 (common/ExcelUploadModal)
//    handleFileUpload · handleYarnFileUpload(파일) → { saved, failed, text, notes: [{ tone: 'stop' | 'warn' | 'info', title, lines, hint }] }
//    (saved: 저장했는지 · failed: 파일을 못 읽음 · text: 한 줄 결과 · notes: 줄마다 확인할 것 — stop 은 등록하지 않은 줄 / 저장 실패는 알림이 따로 뜨고 null)
export const useExcelIO = ({
  isXlsxReady, costSettings, showToast, saveBatchToCloud,
  savedFabrics, yarnLibrary,
}) => {
  const notReady = () => {
    if (isXlsxReady && window.XLSX) return false;
    showToast('엑셀 기능을 불러오는 중이에요. 잠시 뒤에 다시 눌러 주세요.', 'info');
    return true;
  };

  // 칸 목록대로 엑셀 파일 만들기 — 첫 줄은 한국어 칸 이름. guide = 양식: '적는 법' 시트도 같이
  const saveColumnsFile = ({ columns }, rows, sheetName, fileName, guide = false) => {
    const { utils, writeFile } = window.XLSX;
    const wb = utils.book_new();
    const ws = utils.aoa_to_sheet([columns.map(c => c.label), ...rows.map(r => columns.map(c => r[c.key] ?? ''))]);
    ws['!cols'] = columns.map(c => ({ wch: c.wch || 12 }));
    utils.book_append_sheet(wb, ws, sheetName);
    if (guide) {
      const help = utils.aoa_to_sheet([['칸 이름', '꼭 적기', '적는 방법'], ...columns.map(c => [c.label, c.must ? '꼭' : '', c.help || ''])]);
      help['!cols'] = [{ wch: 20 }, { wch: 9 }, { wch: 70 }];
      utils.book_append_sheet(wb, help, '적는 법');
    }
    writeFile(wb, fileName);
  };

  // 올린 파일 읽기 — 엑셀이 아니거나 · 꼭 있어야 하는 칸이 없거나(다른 파일) · 적은 줄이 없으면 { failed }
  const readUpload = async (file, { columns }, mainKey) => {
    let all;
    try {
      all = readFirstSheetRows(window.XLSX, await readFileBinary(file), columns);
    } catch (e) {
      console.error('엑셀 파일 읽기 실패', e);
      return { failed: '이 파일은 읽을 수 없어요. 엑셀 파일(.xlsx · .xls)인지, 암호가 걸려 있지 않은지 확인해 주세요.' };
    }
    const label = columns.find(c => c.key === mainKey).label;
    if (all.length > 0 && !(mainKey in all[0].raw)) return { failed: `이 파일에는 '${label}' 칸이 없어요. [양식 내려받기]로 받은 양식인지 확인해 주세요.` };
    const rows = all.filter(({ raw }) => !isExampleCell(raw[mainKey]));
    if (rows.length === 0) return { failed: '적은 줄이 없어요. 칸 이름 아래에 한 줄씩 적은 뒤 다시 올려 주세요.' };
    return { rows };
  };
  const nothing = (text, notes = []) => ({ saved: false, text, notes });           // 저장할 것이 없음
  const cannot = (text) => ({ saved: false, failed: true, text, notes: [] });      // 파일을 못 읽음
  const notesOf = (list) => list.map(n => ({ ...n, lines: [...n.lines] })).filter(n => n.lines.length > 0); // 해당하는 것만

  // 원단 원사 칸의 원사 이름 (엑셀 백업용) — 원사 이름만. 예전엔 '이름 [업체]'로 나가서 그 파일을 다시 올리면 원사를 못 찾았음.
  //  라이브러리에 없는 원사(엑셀 등록 때 못 찾은 원사)는 그때 적은 이름
  const yarnNameOfSlot = (slot) => {
    if (!slot?.yarnId) return '';
    const yId = String(slot.yarnId).split('::')[0];
    const yarn = yarnLibrary.find(y => String(y.id) === yId);
    return yarn ? yarn.name : (slot.tempName || yId.replace(/^UNREGISTERED_/, ''));
  };

  const handleBackupFabrics = () => {
    if (notReady()) return;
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
    saveColumnsFile(FABRIC_EXCEL, dataToExport, '원단 백업', `원단_백업_${todayLocalISO()}.xlsx`);
  };

  const handleBackupYarns = () => {
    if (notReady()) return;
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
    saveColumnsFile(YARN_EXCEL, dataToExport, '원사 백업', `원사_백업_${todayLocalISO()}.xlsx`);
  };

  // [원가 개편 2026-10] 편직 난이도(KnitGrade: A/B…)·편직 kg단가·가공 유형(ProcessType: 일반/스판물/기모물…) 열.
  //   예전 양식(KnittingFee1k~5k·KnitLoss·DyeLoss 등)으로 올려도 등록됨 — kg단가는 KnittingFee5k로 대신 채움
  //   VisualInspector: 외관검사 검사소 이름 (원가 설정 ⑦, 2026-12-09) — 비우거나 없는 열이면 기본 검사소
  //   MoqYd · McqYd: 원단 MOQ(총수량) · MCQ(컬러당) 직접 넣는 값 (2026-12-13) — 비우거나 없는 열이면 자동 (원가 계산기와 같음)
  //   GreigeRunning: 생지 러닝 아이템이면 'Y' (2026-12-13 7차 — MOQ 없음 · 견적서 2,000YD 단가부터). 비우면 아님
  const handleDownloadTemplate = () => {
    if (notReady()) return;
    const example = {
      Article: `${EXAMPLE_MARK} PW1001`, ItemName: 'COTTON SINGLE JERSEY', WidthFull: 58, WidthCut: 56, GSM: 300,
      KnitGrade: findKnitGrade(costSettings).name, KnitKgRate: 2000, ProcessType: findProcessType(costSettings).name, DyeingFee: 8800,
      VisualInspector: findVisualInspector(costSettings).name, RiskMarginPct: 0, Remarks: '바이어 요청 샘플', Yarn1_Name: 'CM 30S', Yarn1_Ratio: 95, Yarn2_Name: 'SP 40D', Yarn2_Ratio: 5,
    };
    saveColumnsFile(FABRIC_EXCEL, [example], '원단 등록', '원단_등록_양식.xlsx', true);
  };

  const handleFileUpload = async (file) => {
    if (notReady() || !file) return null;
    try {
      // 칸 읽기는 utils/excelIO — '320g'·'18,000'·'8%'·% 서식 칸도 읽음, 빈 칸은 null
      const { rows, failed } = await readUpload(file, FABRIC_EXCEL, 'Article');
      if (failed) return cannot(failed);

      const newFabrics = [];
      const missingYarnNames = new Set();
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
      const dupSkipped = [];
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
        if (existingArticleKeys.has(artKey) || batchArticleKeys.has(artKey)) { dupSkipped.push(batchArticleKeys.has(artKey) ? `${artKey} (파일 안에 두 번)` : artKey); return; }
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

      const notes = notesOf([
        { tone: 'stop', title: `등록하지 않은 원단 ${ratioSkipped.length}개 — 원사 비율이 맞지 않아요`, lines: ratioSkipped, hint: '비율을 모두 더해 100이 되게 고친 뒤 다시 올려 주세요.' },
        { tone: 'stop', title: `등록하지 않은 원단 ${specSkipped.length}개 — 폭 · GSM이 맞지 않아요`, lines: specSkipped, hint: '외폭 · 내폭 · GSM 칸을 고친 뒤 다시 올려 주세요.' },
        { tone: 'info', title: `건너뛴 원단 ${dupSkipped.length}개 — 이미 있는 Article이에요`, lines: dupSkipped },
        { tone: 'warn', title: `원사 라이브러리에 없는 원사 ${missingYarnNames.size}개`, lines: missingYarnNames, hint: '그 원사 값은 0원으로 계산돼요. 원사 라이브러리에 등록한 뒤, 그 원단의 설계서에서 원사를 골라 주세요.' },
        { tone: 'warn', title: `빈칸으로 등록한 원단 ${blankCostArticles.length}개`, lines: blankCostArticles, hint: "원단 관리에 '원가 확인'으로 보여요. 그 원단의 설계서 '단가' 탭에서 적어 주세요." },
        { tone: 'warn', title: '원가 설정에 없는 이름이라 기본값으로 등록했어요', lines: unknownCostNames, hint: '기본값: 편직 난이도 A · 가공 유형 일반 · 기본 검사소' },
      ]);

      // 새로 등록할 원단이 없으면 (전부 중복 · 빈 줄 · 혼용률 · 폭 · GSM 오류) 저장하지 않고 안내
      if (newFabrics.length === 0) return nothing('새로 등록한 원단이 없어요.', notes);

      // 저장이 됐는지 확인한 뒤에 결과를 보여 줌 — 실패하면 창 그대로 (알림은 saveBatchToCloud)
      const ok = await saveBatchToCloud('fabrics', newFabrics);
      if (!ok) return null;
      // 원단 목록은 저장소 구독(DEV는 로컬 저장)이 Article 순서로 넣어 줌 — 여기서 직접 앞에 붙이면
      //  엑셀 행 순서(_1, _10, _2 …)로 맨 위에 쌓여 정렬이 깨지고, 그사이 다른 사람이 고친 원단도 옛 값으로 덮였음 (2026-10-14)
      return { saved: true, text: `원단 ${newFabrics.length}개를 등록했어요.`, notes };
    } catch (err) {
      console.error('원단 엑셀 등록 실패', err);
      return cannot('등록하다가 문제가 생겨서 저장하지 않았어요. 파일 내용을 확인하고 다시 올려 주세요.');
    }
  };

  // Import: 수입사면 'Y' (운반비는 원가 설정의 국가별 kg 구간 → Freight 열은 수입 해제 시에만 사용).
  //   이미 있는 공급처는 빈 칸이면 그대로, 'N'이면 국내로. 새 공급처는 빈 칸 = 국내
  // ImportCountry: 수입 국가 이름 (원가 설정) — 비우면 기본 국가(중국)·기존 나라 유지. 나라를 적으면 Import 칸이 비어도 수입사
  // IsDefault: 기본 공급처면 'Y' (원가 계산에 쓰는 공급처)
  // Fibers: 섬유 조성 'Merino Wool 87 / Nylon 13' (비우면 그대로 — 2026-11-29)
  const handleDownloadYarnTemplate = () => {
    if (notReady()) return;
    const example = {
      Category: '소모', Name: `${EXAMPLE_MARK} 2/48 WOOL`, Supplier: 'XINAO', Currency: 'USD', Price: 13.5, Tariff: 8, Freight: '',
      Import: 'Y', ImportCountry: findImportCountry(costSettings).name, IsDefault: 'Y', Remarks: '', Fibers: 'Merino Wool 100',
    };
    saveColumnsFile(YARN_EXCEL, [example], '원사 등록', '원사_등록_양식.xlsx', true);
  };

  const handleYarnFileUpload = async (file) => {
    if (notReady() || !file) return null;
    try {
      // 칸 읽기는 utils/excelIO — '8%'·% 서식 관세, ' usd' 통화, TRUE·O·예 수입 표시도 읽음
      const { rows, failed } = await readUpload(file, YARN_EXCEL, 'Name');
      if (failed) return cannot(failed);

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

      // 이름 · 섬유 조성 안내 — 저장할 것이 없어도 보여 줌
      const nameNotes = [
        { tone: 'warn', title: '섬유 조성 칸을 확인해 주세요', lines: badFibers, hint: '못 읽은 칸은 그 원사의 섬유 조성을 그대로 뒀어요. 예: Merino Wool 87 / Nylon 13 (더해서 100)' },
        { tone: 'warn', title: '같은 이름 원사가 여러 개라 첫 번째 원사에 넣었어요', lines: usedLibraryDups, hint: '원사 라이브러리 위쪽 [같은 이름 N개]를 눌러 정리해 주세요.' },
        { tone: 'info', title: '띄어쓰기 · 대소문자만 다른 이름은 이미 있는 원사에 합쳤어요', lines: [...mergedSpellings].map(([from, to]) => `${from} → ${to}`) },
      ];

      const changedEntries = [...touched.values()].filter(en => en.changed);
      if (changedEntries.length === 0) {
        return nothing('바뀐 내용이 없어요 — 원사 라이브러리와 같은 값이에요.', notesOf(nameNotes));
      }
      const toSave = changedEntries.map(en => en.yarn);
      // 저장이 됐는지 확인한 뒤에 결과를 보여 줌 — 실패하면 창 그대로 (알림은 saveBatchToCloud). 목록은 저장소 구독이 고침
      const ok = await saveBatchToCloud('yarns', toSave);
      if (!ok) return null;

      const newCount = changedEntries.filter(en => en.isNew).length;
      const updatedCount = changedEntries.length - newCount;
      const updatedParts = [addedSuppliers > 0 && `공급처 추가 ${addedSuppliers}`, updatedSuppliers > 0 && `값 바뀜 ${updatedSuppliers}`].filter(Boolean).join(' · ');
      const text = [
        newCount > 0 && `새 원사 ${newCount}개를 등록했어요.`,
        updatedCount > 0 && `이미 있던 원사 ${updatedCount}개를 고쳤어요${updatedParts ? ` (${updatedParts})` : ''}.`,
      ].filter(Boolean).join(' ');
      return {
        saved: true,
        text,
        notes: notesOf([
          { tone: 'warn', title: '수입 원사인데 관세 칸이 비어 있어요', lines: importNoTariff.map(({ name, sup }) => `${name} [${sup.name}] 관세 ${Number(sup.tariff) || 0}%`), hint: '지금 관세가 맞는지 확인해 주세요.' },
          // 수입 체크 · 관세 · 화폐가 이상한 것 같은 원사 (대표 공급처 — 원사 목록 '원가 확인' 배지와 같은 규칙, 2026-12-29)
          { tone: 'warn', title: '단가를 확인해 주세요', lines: toSave.flatMap(y => supplierPriceWarnings(defaultSupplierOf(y)).map(w => `${y.name}: ${w}`)), hint: "원사 라이브러리에 '원가 확인'으로 보여요." },
          { tone: 'warn', title: `원가 설정에 없는 나라라 '${defaultCountry.name}'(으)로 등록했어요`, lines: unknownCountries, hint: '나라를 더하려면 원가 설정 8. 수입 원사 운반비에서 [국가 추가]를 누른 뒤, 원사의 수입 국가를 바꿔 주세요.' },
          { tone: 'warn', title: '모르는 화폐예요 (KRW · USD만 써요)', lines: unknownCurrencies, hint: '새 공급처는 원화(KRW)로 등록했고, 이미 있던 공급처는 그대로 뒀어요.' },
          ...nameNotes,
        ]),
      };
    } catch (err) {
      console.error('원사 엑셀 등록 실패', err);
      return cannot('등록하다가 문제가 생겨서 저장하지 않았어요. 파일 내용을 확인하고 다시 올려 주세요.');
    }
  };

  return {
    handleBackupFabrics, handleBackupYarns,
    handleDownloadTemplate, handleFileUpload,
    handleDownloadYarnTemplate, handleYarnFileUpload,
  };
};
