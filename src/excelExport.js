const ExcelJS = require('exceljs');

const CURRENCY_FMT = '"R$ "#,##0.00;-"R$ "#,##0.00;"R$ "0,00';

const COLORS = {
  titleBg: '1F3864',
  tableHeaderBg: '2F5597',
  stripeBg: 'D9E1F2',
  white: 'FFFFFF',
  totalBg: 'E9EDF4',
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

function applyBoxBorder(cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: COLORS.boxBorder } },
    left: { style: 'thin', color: { argb: COLORS.boxBorder } },
    bottom: { style: 'thin', color: { argb: COLORS.boxBorder } },
    right: { style: 'thin', color: { argb: COLORS.boxBorder } },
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

function buildPropertySheet(wb, report, imovel, usedNames) {
  const sheetName = sanitizeSheetName(imovel.descricao || `Imovel ${imovel.id}`, usedNames);
  const ws = wb.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  });

  // Column widths (7 columns: A=Mês, B=Locatário, C=CPF, D=Rend. Bruto, E=Valor Comissão, F=Despesas, G=Saldo)
  ws.columns = [
    { width: 12 }, // A: Mês
    { width: 42 }, // B: Locatário
    { width: 22 }, // C: CPF
    { width: 18 }, // D: Rend. Bruto
    { width: 18 }, // E: Valor Comissão
    { width: 18 }, // F: Despesas
    { width: 18 }, // G: Saldo
  ];

  // Row 1: Dark Navy Title Bar
  ws.mergeCells('A1:G1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'RELATÓRIO RENDIMENTOS POR IMÓVEL';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.white } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.titleBg } };
  ws.getRow(1).height = 28;

  ws.getRow(2).height = 10;

  // Row 3: Header Block 1 Labels
  ws.mergeCells('A3:B3');
  ws.getCell('A3').value = 'CPF/CNPJ do Locador\n(Beneficiário Rendimento)';
  ws.getCell('A3').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('A3').alignment = { vertical: 'bottom', wrapText: true };

  ws.mergeCells('C3:D3');
  ws.getCell('C3').value = 'Nome do Locador\nNome Empresarial do Locador';
  ws.getCell('C3').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('C3').alignment = { vertical: 'bottom', wrapText: true };

  ws.mergeCells('E3:F3');
  ws.getCell('E3').value = 'Tipo do Imóvel';
  ws.getCell('E3').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('E3').alignment = { vertical: 'bottom' };

  ws.getCell('G3').value = 'Período';
  ws.getCell('G3').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('G3').alignment = { vertical: 'bottom' };
  ws.getRow(3).height = 28;

  // Row 4-5: Header Block 1 Values
  ws.mergeCells('A4:B4');
  const cpfBox = ws.getCell('A4');
  cpfBox.value = report.owner.cpfCnpj || '';
  cpfBox.font = { name: 'Calibri', size: 11 };
  cpfBox.alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell('A4'));
  applyBoxBorder(ws.getCell('B4'));

  ws.mergeCells('C4:D4');
  const nomeBox = ws.getCell('C4');
  nomeBox.value = report.owner.nome || '';
  nomeBox.font = { name: 'Calibri', size: 11 };
  nomeBox.alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell('C4'));
  applyBoxBorder(ws.getCell('D4'));

  ws.mergeCells('E4:F4');
  const tipoBox = ws.getCell('E4');
  const partSuffix = imovel.percentual < 100 ? ` (${imovel.percentual}%)` : '';
  tipoBox.value = `${imovel.tipoImovel}${partSuffix}`;
  tipoBox.font = { name: 'Calibri', size: 11 };
  tipoBox.alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(ws.getCell('E4'));
  applyBoxBorder(ws.getCell('F4'));

  const perIniBox = ws.getCell('G4');
  perIniBox.value = report.periodo.dataInicioBR;
  perIniBox.font = { name: 'Calibri', size: 11 };
  perIniBox.alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(perIniBox);

  const perFimBox = ws.getCell('G5');
  perFimBox.value = report.periodo.dataFimBR;
  perFimBox.font = { name: 'Calibri', size: 11 };
  perFimBox.alignment = { vertical: 'middle', horizontal: 'left' };
  applyBoxBorder(perFimBox);

  ws.getRow(4).height = 22;
  ws.getRow(5).height = 22;
  ws.getRow(6).height = 10;

  // Row 7: Header Block 2 Labels
  ws.mergeCells('A7:C7');
  ws.getCell('A7').value = 'Endereço do Imóvel';
  ws.getCell('A7').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('A7').alignment = { vertical: 'bottom' };

  ws.getCell('D7').value = 'UF';
  ws.getCell('D7').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('D7').alignment = { vertical: 'bottom' };

  ws.getCell('E7').value = 'Município';
  ws.getCell('E7').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('E7').alignment = { vertical: 'bottom' };

  ws.mergeCells('F7:G7');
  ws.getCell('F7').value = 'CEP';
  ws.getCell('F7').font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.labelText } };
  ws.getCell('F7').alignment = { vertical: 'bottom' };
  ws.getRow(7).height = 20;

  // Row 8: Header Block 2 Values
  ws.mergeCells('A8:C8');
  ws.getCell('A8').value = imovel.endereco;
  ws.getCell('A8').font = { name: 'Calibri', size: 11 };
  ws.getCell('A8').alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell('A8'));
  applyBoxBorder(ws.getCell('B8'));
  applyBoxBorder(ws.getCell('C8'));

  ws.getCell('D8').value = imovel.uf;
  ws.getCell('D8').font = { name: 'Calibri', size: 11 };
  ws.getCell('D8').alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell('D8'));

  ws.getCell('E8').value = imovel.municipio;
  ws.getCell('E8').font = { name: 'Calibri', size: 11 };
  ws.getCell('E8').alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell('E8'));

  ws.mergeCells('F8:G8');
  ws.getCell('F8').value = imovel.cep;
  ws.getCell('F8').font = { name: 'Calibri', size: 11 };
  ws.getCell('F8').alignment = { vertical: 'middle' };
  applyBoxBorder(ws.getCell('F8'));
  applyBoxBorder(ws.getCell('G8'));
  ws.getRow(8).height = 22;

  ws.getRow(9).height = 14;

  // Row 10: Table Header (WITHOUT Imposto Retido)
  const headers = ['Mês', 'Locatário', 'CPF', 'Rend. Bruto', 'Valor Comissão', 'Despesas', 'Saldo'];
  const headerRow = ws.getRow(10);
  headerRow.height = 24;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.tableHeaderBg } };
    applyTableCellBorder(cell);
  });

  // Data Rows
  const startDataRow = 11;
  if (imovel.linhas.length === 0) {
    const emptyRow = ws.getRow(startDataRow);
    ws.mergeCells(`A${startDataRow}:G${startDataRow}`);
    const cell = emptyRow.getCell(1);
    cell.value = 'Nenhum movimento registrado neste período.';
    cell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: '6B7280' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    emptyRow.height = 22;
  } else {
    imovel.linhas.forEach((linha, idx) => {
      const rNum = startDataRow + idx;
      const row = ws.getRow(rNum);
      row.height = 21;
      const isStriped = idx % 2 === 0;
      const bg = isStriped ? COLORS.stripeBg : COLORS.white;

      const values = [
        linha.mesLabel,
        linha.locatario,
        linha.cpf,
        linha.rendBruto,
        linha.valorComissao,
        linha.despesas,
        { formula: `D${rNum}-E${rNum}-F${rNum}`, result: linha.saldo },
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
    });

    const endDataRow = startDataRow + imovel.linhas.length - 1;

    // Enable Excel AutoFilter on table header
    ws.autoFilter = {
      from: { row: 10, column: 1 },
      to: { row: endDataRow, column: 7 },
    };

    // Totals Row
    const totalRowNum = endDataRow + 1;
    const totalRow = ws.getRow(totalRowNum);
    totalRow.height = 24;

    ws.mergeCells(`A${totalRowNum}:C${totalRowNum}`);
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

    const totalCols = [
      { col: 4, letter: 'D', result: imovel.totais.rendBruto },
      { col: 5, letter: 'E', result: imovel.totais.valorComissao },
      { col: 6, letter: 'F', result: imovel.totais.despesas },
      { col: 7, letter: 'G', result: imovel.totais.saldo },
    ];

    totalCols.forEach(({ col, letter, result }) => {
      const cell = totalRow.getCell(col);
      cell.value = { formula: `SUM(${letter}${startDataRow}:${letter}${endDataRow})`, result };
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = CURRENCY_FMT;
    });
  }
}

function buildSummarySheet(wb, report, usedNames) {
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

  ws.columns = [
    { width: 44 }, // A: Imóvel
    { width: 16 }, // B: Tipo
    { width: 12 }, // C: Part. %
    { width: 18 }, // D: Rend. Bruto
    { width: 18 }, // E: Valor Comissão
    { width: 18 }, // F: Despesas
    { width: 18 }, // G: Saldo
  ];

  ws.mergeCells('A1:G1');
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

  const headers = ['Endereço do Imóvel', 'Tipo do Imóvel', 'Part. (%)', 'Rend. Bruto', 'Valor Comissão', 'Despesas', 'Saldo'];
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

    const vals = [
      im.endereco,
      im.tipoImovel,
      `${im.percentual}%`,
      im.totais.rendBruto,
      im.totais.valorComissao,
      im.totais.despesas,
      { formula: `D${rNum}-E${rNum}-F${rNum}`, result: im.totais.saldo },
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10.5 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      applyTableCellBorder(cell);
      if (cIdx === 0) cell.alignment = { horizontal: 'left', vertical: 'middle' };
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

  ws.mergeCells(`A${totalRowNum}:C${totalRowNum}`);
  totalRow.getCell(1).value = `TOTAL GERAL (${report.imoveis.length} IMÓVEIS)`;
  totalRow.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
  totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };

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
    { col: 4, letter: 'D', result: report.totaisGerais.rendBruto },
    { col: 5, letter: 'E', result: report.totaisGerais.valorComissao },
    { col: 6, letter: 'F', result: report.totaisGerais.despesas },
    { col: 7, letter: 'G', result: report.totaisGerais.saldo },
  ].forEach(({ col, letter, result }) => {
    const cell = totalRow.getCell(col);
    cell.value = { formula: `SUM(${letter}${startRow}:${letter}${endRow})`, result };
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.titleBg } };
    cell.alignment = { horizontal: 'right', vertical: 'middle' };
    cell.numFmt = CURRENCY_FMT;
  });
}

async function generateReportWorkbook(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = report.agency?.nome || 'Gerador de Relatórios';
  wb.created = new Date();

  const usedNames = new Set();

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
