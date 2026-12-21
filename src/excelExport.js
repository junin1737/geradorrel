const ExcelJS = require('exceljs');

const CURRENCY_FMT = '"R$ "#,##0.00;-"R$ "#,##0.00;"R$ "0,00';

const COLORS = {
  titleBg: '1F3864',
  tableHeaderBg: '2F5597',
  stripeBg: 'D9E1F2',
  white: 'FFFFFF',
  totalBg: 'E9EDF4',
  coOwnerBg: 'FFF8E7',
  coOwnerBorder: 'D97706',
  border: '8EA9DB',
  boxBorder: '7F7F7F',
  labelText: '1F2937',
};

function sanitizeSheetName(name, usedNames) {
  let clean = String(name || 'Imovel')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) clean = 'Imovel';
  if (clean.length > 31) clean = clean.slice(0, 31).trim();

  let finalName = clean;
  let counter = 2;
  while (usedNames.has(finalName.toLowerCase())) {
    const suffix = ` (${counter})`;
    finalName = clean.slice(0, 31 - suffix.length).trim() + suffix;
    counter++;
  }
  usedNames.add(finalName.toLowerCase());
  return finalName;
}

function applyBoxBorder(cell, color = COLORS.boxBorder) {
  cell.border = {
    top: { style: 'thin', color: { argb: color } },
    left: { style: 'thin', color: { argb: color } },
    bottom: { style: 'thin', color: { argb: color } },
    right: { style: 'thin', color: { argb: color } },
  };
}

function applyTableCellBorder(cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: COLORS.border } },
    left: { style: 'thin', color: { argb: COLORS.border } },
    bottom: { style: 'thin', color: { argb: COLORS.border } },
    right: { style: 'thin', color: { argb: COLORS.border } },
  };
}

function formatCoOwnersText(imovel) {
  if (!imovel.temCopropriedade) return '';
  const others = (imovel.coproprietarios || [])
    .map((c) => `${c.nome}${c.cpfCnpj ? ` (${c.cpfCnpj})` : ''} - ${c.percentualLabel}`)
    .join('; ');
  if (others) {
    return `Participação deste locador: ${imovel.percentualLabel}  |  Demais proprietários: ${others}`;
  }
  return `Participação deste locador no imóvel: ${imovel.percentualLabel}`;
}

/**
 * Renders one property report block starting at `startRow` on worksheet `ws`.
 * Returns the last row number written.
 */
function renderPropertyBlock(ws, report, imovel, startRow, enableAutoFilter = false) {
  const ownerNome = imovel.ownerNome || report.owner?.nome || '';
  const ownerCpf = imovel.ownerCpfCnpj || report.owner?.cpfCnpj || '';
  let r = startRow;

  // Title Bar
  ws.mergeCells(`A${r}:G${r}`);
  const titleCell = ws.getCell(`A${r}`);
  titleCell.value = 'RELATÓRIO RENDIMENTOS POR IMÓVEL';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.white } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.titleBg } };
  ws.getRow(r).height = 28;
  r += 1;

  ws.getRow(r).height = 8;
  r += 1;

  // Header Block 1 Labels
  ws.mergeCells(`A${r}:B${r}`);
  ws.getCell(`A${r}`).value = 'CPF/CNPJ do Locador\n(Beneficiário Rendimento)';
  ws.getCell(`A${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`A${r}`).alignment = { vertical: 'bottom', wrapText: true };

  ws.mergeCells(`C${r}:D${r}`);
  ws.getCell(`C${r}`).value = 'Nome do Locador\nNome Empresarial do Locador';
  ws.getCell(`C${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`C${r}`).alignment = { vertical: 'bottom', wrapText: true };

  ws.mergeCells(`E${r}:F${r}`);
  ws.getCell(`E${r}`).value = imovel.temCopropriedade ? 'Tipo do Imóvel / Participação' : 'Tipo do Imóvel';
  ws.getCell(`E${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`E${r}`).alignment = { vertical: 'bottom' };

  ws.getCell(`G${r}`).value = 'Período';
  ws.getCell(`G${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`G${r}`).alignment = { vertical: 'bottom' };
  ws.getRow(r).height = 28;
  r += 1;

  // Header Block 1 Values (rows r and r+1)
  ws.mergeCells(`A${r}:B${r}`);
  ws.getCell(`A${r}`).value = ownerCpf;
  ws.getCell(`A${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`A${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell(`A${r}`));
  applyBoxBorder(ws.getCell(`B${r}`));

  ws.mergeCells(`C${r}:D${r}`);
  ws.getCell(`C${r}`).value = ownerNome;
  ws.getCell(`C${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`C${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell(`C${r}`));
  applyBoxBorder(ws.getCell(`D${r}`));

  ws.mergeCells(`E${r}:F${r}`);
  const tipoText = imovel.temCopropriedade
    ? `${imovel.tipoImovel} — Participação: ${imovel.percentualLabel}`
    : imovel.tipoImovel;
  ws.getCell(`E${r}`).value = tipoText;
  ws.getCell(`E${r}`).font = { name: 'Calibri', size: 11, bold: imovel.temCopropriedade };
  ws.getCell(`E${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell(`E${r}`));
  applyBoxBorder(ws.getCell(`F${r}`));

  ws.getCell(`G${r}`).value = report.periodo.dataInicioBR;
  ws.getCell(`G${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`G${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell(`G${r}`));
  ws.getRow(r).height = 22;
  r += 1;

  ws.getCell(`G${r}`).value = report.periodo.dataFimBR;
  ws.getCell(`G${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`G${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell(`G${r}`));
  ws.getRow(r).height = 22;
  r += 1;

  ws.getRow(r).height = 8;
  r += 1;

  // Header Block 2 Labels
  ws.mergeCells(`A${r}:C${r}`);
  ws.getCell(`A${r}`).value = 'Endereço do Imóvel';
  ws.getCell(`A${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`A${r}`).alignment = { vertical: 'bottom' };

  ws.getCell(`D${r}`).value = 'UF';
  ws.getCell(`D${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`D${r}`).alignment = { vertical: 'bottom' };

  ws.getCell(`E${r}`).value = 'Município';
  ws.getCell(`E${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`E${r}`).alignment = { vertical: 'bottom' };

  ws.mergeCells(`F${r}:G${r}`);
  ws.getCell(`F${r}`).value = 'CEP';
  ws.getCell(`F${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell(`F${r}`).alignment = { vertical: 'bottom' };
  ws.getRow(r).height = 20;
  r += 1;

  // Header Block 2 Values
  ws.mergeCells(`A${r}:C${r}`);
  ws.getCell(`A${r}`).value = imovel.endereco;
  ws.getCell(`A${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`A${r}`).alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell(`A${r}`));
  applyBoxBorder(ws.getCell(`B${r}`));
  applyBoxBorder(ws.getCell(`C${r}`));

  ws.getCell(`D${r}`).value = imovel.uf;
  ws.getCell(`D${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`D${r}`).alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell(`D${r}`));

  ws.getCell(`E${r}`).value = imovel.municipio;
  ws.getCell(`E${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`E${r}`).alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell(`E${r}`));

  ws.mergeCells(`F${r}:G${r}`);
  ws.getCell(`F${r}`).value = imovel.cep;
  ws.getCell(`F${r}`).font = { name: 'Calibri', size: 11 };
  ws.getCell(`F${r}`).alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell(`F${r}`));
  applyBoxBorder(ws.getCell(`G${r}`));
  ws.getRow(r).height = 22;
  r += 1;

  // Co-ownership Identification Row (when property is shared / partial percentage)
  if (imovel.temCopropriedade) {
    ws.getRow(r).height = 6;
    r += 1;

    ws.mergeCells(`A${r}:G${r}`);
    const coLabel = ws.getCell(`A${r}`);
    coLabel.value = 'Copropriedade / Percentual de Participação no Imóvel';
    coLabel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: '92400E' } };
    coLabel.alignment = { vertical: 'bottom' };
    ws.getRow(r).height = 18;
    r += 1;

    ws.mergeCells(`A${r}:G${r}`);
    const coCell = ws.getCell(`A${r}`);
    coCell.value = formatCoOwnersText(imovel);
    coCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: '78350F' } };
    coCell.alignment = { vertical: 'middle', wrapText: true };
    for (let c = 1; c <= 7; c++) {
      const cell = ws.getRow(r).getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.coOwnerBg } };
      applyBoxBorder(cell, COLORS.coOwnerBorder);
    }
    ws.getRow(r).height = 24;
    r += 1;
  }

  ws.getRow(r).height = 12;
  r += 1;

  // Table Header (WITHOUT Imposto Retido)
  const tableHeaderRowNum = r;
  const headers = ['Mês', 'Locatário', 'CPF', 'Rend. Bruto', 'Valor Comissão', 'Despesas', 'Saldo'];
  const headerRow = ws.getRow(r);
  headerRow.height = 24;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.tableHeaderBg } };
    applyTableCellBorder(cell);
  });
  r += 1;

  const startDataRow = r;
  if (imovel.linhas.length === 0) {
    ws.mergeCells(`A${r}:G${r}`);
    const cell = ws.getRow(r).getCell(1);
    cell.value = 'Nenhum movimento registrado neste período.';
    cell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: '6B7280' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(r).height = 22;
    r += 1;
  } else {
    imovel.linhas.forEach((linha, idx) => {
      const row = ws.getRow(r);
      row.height = 21;
      const bg = idx % 2 === 0 ? COLORS.stripeBg : COLORS.white;

      const values = [
        linha.mesLabel,
        linha.locatario,
        linha.cpf,
        linha.rendBruto,
        linha.valorComissao,
        linha.despesas,
        { formula: `D${r}-E${r}-F${r}`, result: linha.saldo },
      ];

      values.forEach((v, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        cell.value = v;
        cell.font = { name: 'Calibri', size: 10.5 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        applyTableCellBorder(cell);

        if (cIdx === 0 || cIdx === 2) {
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else if (cIdx === 1) {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        } else {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = CURRENCY_FMT;
        }
      });
      r += 1;
    });

    const endDataRow = r - 1;

    if (enableAutoFilter) {
      ws.autoFilter = {
        from: { row: tableHeaderRowNum, column: 1 },
        to: { row: endDataRow, column: 7 },
      };
    }

    // Totals Row
    const totalRow = ws.getRow(r);
    totalRow.height = 24;

    ws.mergeCells(`A${r}:C${r}`);
    const lblCell = totalRow.getCell(1);
    lblCell.value = 'TOTAL DO IMÓVEL';
    lblCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
    lblCell.alignment = { horizontal: 'right', vertical: 'middle' };

    for (let c = 1; c <= 7; c++) {
      const cell = totalRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.totalBg } };
      cell.border = {
        top: { style: 'medium', color: { argb: COLORS.tableHeaderBg } },
        bottom: { style: 'double', color: { argb: COLORS.titleBg } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      };
    }

    [
      { col: 4, letter: 'D', result: imovel.totais.rendBruto },
      { col: 5, letter: 'E', result: imovel.totais.valorComissao },
      { col: 6, letter: 'F', result: imovel.totais.despesas },
      { col: 7, letter: 'G', result: imovel.totais.saldo },
    ].forEach(({ col, letter, result }) => {
      const cell = totalRow.getCell(col);
      cell.value = { formula: `SUM(${letter}${startDataRow}:${letter}${endDataRow})`, result };
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = CURRENCY_FMT;
    });
    r += 1;
  }

  return r - 1;
}

function buildPropertySheet(wb, report, imovel, usedNames) {
  const sheetName = sanitizeSheetName(imovel.descricao || `Imovel ${imovel.id}`, usedNames);
  const ws = wb.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  });

  ws.columns = [
    { width: 12 }, // A: Mês
    { width: 42 }, // B: Locatário
    { width: 22 }, // C: CPF
    { width: 18 }, // D: Rend. Bruto
    { width: 18 }, // E: Valor Comissão
    { width: 18 }, // F: Despesas
    { width: 18 }, // G: Saldo
  ];

  renderPropertyBlock(ws, report, imovel, 1, true);
}

function buildSummarySheet(wb, report, usedNames) {
  const isAll = report.mode === 'all';
  const ws = wb.addWorksheet(sanitizeSheetName('Resumo Geral', usedNames), {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  if (isAll) {
    ws.columns = [
      { width: 34 }, // A: Proprietário
      { width: 20 }, // B: CPF/CNPJ
      { width: 38 }, // C: Imóvel
      { width: 11 }, // D: Part. (%)
      { width: 32 }, // E: Coproprietários
      { width: 16 }, // F: Rend. Bruto
      { width: 16 }, // G: Valor Comissão
      { width: 16 }, // H: Despesas
      { width: 16 }, // I: Saldo
    ];

    ws.mergeCells('A1:I1');
    const title = ws.getCell('A1');
    title.value = 'RESUMO GERAL DE RENDIMENTOS — TODOS OS IMÓVEIS (ORDENADO POR PROPRIETÁRIO)';
    title.font = { name: 'Calibri', size: 13, bold: true, color: { argb: COLORS.white } };
    title.alignment = { horizontal: 'center', vertical: 'middle' };
    title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.titleBg } };
    ws.getRow(1).height = 28;

    ws.getCell('A3').value = `Período: ${report.periodo.dataInicioBR} a ${report.periodo.dataFimBR}`;
    ws.getCell('A3').font = { name: 'Calibri', size: 11, bold: true };
    ws.getCell('D3').value = `Proprietários: ${report.totaisGerais.qtdProprietarios} | Imóveis: ${report.totaisGerais.qtdImoveis}`;
    ws.getCell('D3').font = { name: 'Calibri', size: 11, bold: true };

    const headers = [
      'Proprietário (Locador)',
      'CPF/CNPJ',
      'Endereço do Imóvel',
      'Part. (%)',
      'Coproprietários',
      'Rend. Bruto',
      'Valor Comissão',
      'Despesas',
      'Saldo',
    ];
    const headerRow = ws.getRow(5);
    headerRow.height = 24;
    headers.forEach((h, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.tableHeaderBg } };
      applyTableCellBorder(cell);
    });

    const startRow = 6;
    report.imoveis.forEach((im, idx) => {
      const rNum = startRow + idx;
      const row = ws.getRow(rNum);
      row.height = 21;
      const bg = idx % 2 === 0 ? COLORS.stripeBg : COLORS.white;
      const coText = (im.coproprietarios || [])
        .map((c) => `${c.nome} (${c.percentualLabel})`)
        .join('; ');

      const vals = [
        im.ownerNome,
        im.ownerCpfCnpj,
        im.endereco,
        im.percentualLabel,
        coText,
        im.totais.rendBruto,
        im.totais.valorComissao,
        im.totais.despesas,
        { formula: `F${rNum}-G${rNum}-H${rNum}`, result: im.totais.saldo },
      ];
      vals.forEach((v, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        cell.value = v;
        cell.font = { name: 'Calibri', size: 10 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        applyTableCellBorder(cell);
        if (cIdx === 1 || cIdx === 3) cell.alignment = { horizontal: 'center', vertical: 'middle' };
        else if (cIdx < 5) cell.alignment = { horizontal: 'left', vertical: 'middle' };
        else {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = CURRENCY_FMT;
        }
      });
    });

    if (report.imoveis.length > 0) {
      const endRow = startRow + report.imoveis.length - 1;
      ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: endRow, column: 9 } };

      const totalRowNum = endRow + 1;
      const totalRow = ws.getRow(totalRowNum);
      totalRow.height = 25;
      ws.mergeCells(`A${totalRowNum}:E${totalRowNum}`);
      totalRow.getCell(1).value = `TOTAL GERAL (${report.totaisGerais.qtdProprietarios} PROPRIETÁRIOS / ${report.imoveis.length} IMÓVEIS)`;
      totalRow.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
      totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };

      for (let c = 1; c <= 9; c++) {
        const cell = totalRow.getCell(c);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.totalBg } };
        cell.border = {
          top: { style: 'medium', color: { argb: COLORS.tableHeaderBg } },
          bottom: { style: 'double', color: { argb: COLORS.titleBg } },
          left: { style: 'thin', color: { argb: COLORS.border } },
          right: { style: 'thin', color: { argb: COLORS.border } },
        };
      }

      [
        { col: 6, letter: 'F', result: report.totaisGerais.rendBruto },
        { col: 7, letter: 'G', result: report.totaisGerais.valorComissao },
        { col: 8, letter: 'H', result: report.totaisGerais.despesas },
        { col: 9, letter: 'I', result: report.totaisGerais.saldo },
      ].forEach(({ col, letter, result }) => {
        const cell = totalRow.getCell(col);
        cell.value = { formula: `SUM(${letter}${startRow}:${letter}${endRow})`, result };
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = CURRENCY_FMT;
      });
    }
    return;
  }

  // Single-owner Summary Sheet
  ws.columns = [
    { width: 42 }, // A: Imóvel
    { width: 15 }, // B: Tipo
    { width: 12 }, // C: Part. %
    { width: 28 }, // D: Coproprietários
    { width: 17 }, // E: Rend. Bruto
    { width: 17 }, // F: Valor Comissão
    { width: 17 }, // G: Despesas
    { width: 17 }, // H: Saldo
  ];

  ws.mergeCells('A1:H1');
  const title = ws.getCell('A1');
  title.value = 'RESUMO GERAL DE RENDIMENTOS POR PROPRIETÁRIO';
  title.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.white } };
  title.alignment = { horizontal: 'center', vertical: 'middle' };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.titleBg } };
  ws.getRow(1).height = 28;

  ws.getCell('A3').value = `Locador: ${report.owner.nome}`;
  ws.getCell('A3').font = { name: 'Calibri', size: 11, bold: true };
  ws.getCell('D3').value = `CPF/CNPJ: ${report.owner.cpfCnpj}`;
  ws.getCell('D3').font = { name: 'Calibri', size: 11, bold: true };
  ws.getCell('F3').value = `Período: ${report.periodo.dataInicioBR} a ${report.periodo.dataFimBR}`;
  ws.getCell('F3').font = { name: 'Calibri', size: 11, bold: true };

  const headers = [
    'Endereço do Imóvel',
    'Tipo do Imóvel',
    'Part. (%)',
    'Coproprietários',
    'Rend. Bruto',
    'Valor Comissão',
    'Despesas',
    'Saldo',
  ];
  const headerRow = ws.getRow(5);
  headerRow.height = 24;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.tableHeaderBg } };
    applyTableCellBorder(cell);
  });

  const startRow = 6;
  report.imoveis.forEach((im, idx) => {
    const rNum = startRow + idx;
    const row = ws.getRow(rNum);
    row.height = 22;
    const bg = idx % 2 === 0 ? COLORS.stripeBg : COLORS.white;
    const coText = (im.coproprietarios || [])
      .map((c) => `${c.nome} (${c.percentualLabel})`)
      .join('; ');

    const vals = [
      im.endereco,
      im.tipoImovel,
      im.percentualLabel,
      coText,
      im.totais.rendBruto,
      im.totais.valorComissao,
      im.totais.despesas,
      { formula: `E${rNum}-F${rNum}-G${rNum}`, result: im.totais.saldo },
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10.5 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      applyTableCellBorder(cell);
      if (cIdx === 0 || cIdx === 3) cell.alignment = { horizontal: 'left', vertical: 'middle' };
      else if (cIdx === 1 || cIdx === 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = CURRENCY_FMT;
      }
    });
  });

  const endRow = startRow + report.imoveis.length - 1;
  const totalRowNum = endRow + 1;
  const totalRow = ws.getRow(totalRowNum);
  totalRow.height = 25;

  ws.mergeCells(`A${totalRowNum}:D${totalRowNum}`);
  totalRow.getCell(1).value = `TOTAL GERAL (${report.imoveis.length} IMÓVEIS)`;
  totalRow.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
  totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };

  for (let c = 1; c <= 8; c++) {
    const cell = totalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.totalBg } };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.tableHeaderBg } },
      bottom: { style: 'double', color: { argb: COLORS.titleBg } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  }

  [
    { col: 5, letter: 'E', result: report.totaisGerais.rendBruto },
    { col: 6, letter: 'F', result: report.totaisGerais.valorComissao },
    { col: 7, letter: 'G', result: report.totaisGerais.despesas },
    { col: 8, letter: 'H', result: report.totaisGerais.saldo },
  ].forEach(({ col, letter, result }) => {
    const cell = totalRow.getCell(col);
    cell.value = { formula: `SUM(${letter}${startRow}:${letter}${endRow})`, result };
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
    cell.alignment = { horizontal: 'right', vertical: 'middle' };
    cell.numFmt = CURRENCY_FMT;
  });
}

function buildAllStackedSheet(wb, report, usedNames) {
  const ws = wb.addWorksheet(sanitizeSheetName('Relatorios por Imovel', usedNames), {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  });

  ws.columns = [
    { width: 12 }, // A: Mês
    { width: 42 }, // B: Locatário
    { width: 22 }, // C: CPF
    { width: 18 }, // D: Rend. Bruto
    { width: 18 }, // E: Valor Comissão
    { width: 18 }, // F: Despesas
    { width: 18 }, // G: Saldo
  ];

  let nextRow = 1;
  report.imoveis.forEach((imovel, idx) => {
    const lastRow = renderPropertyBlock(ws, report, imovel, nextRow, false);
    if (idx < report.imoveis.length - 1) {
      ws.getRow(lastRow).addPageBreak();
      nextRow = lastRow + 2;
    }
  });
}

async function generateReportWorkbook(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = report.agency?.nome || 'Gerador de Relatórios';
  wb.created = new Date();

  const usedNames = new Set();

  if (report.mode === 'all') {
    buildSummarySheet(wb, report, usedNames);
    buildAllStackedSheet(wb, report, usedNames);
    return wb;
  }

  if (report.imoveis.length > 1) {
    buildSummarySheet(wb, report, usedNames);
  }

  for (const imovel of report.imoveis) {
    buildPropertySheet(wb, report, imovel, usedNames);
  }

  return wb;
}

module.exports = {
  generateReportWorkbook,
};
