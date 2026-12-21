const { query } = require('./db');

const MESES_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function formatDateISO(val) {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(val).slice(0, 10);
  return str;
}

function formatDateBR(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function classifyPropertyType(tipoRaw) {
  const upper = String(tipoRaw || '').toUpperCase();
  if (
    upper.includes('RURAL') ||
    upper.includes('FAZENDA') ||
    upper.includes('SITIO') ||
    upper.includes('SÍTIO') ||
    upper.includes('CHACARA') ||
    upper.includes('CHÁCARA') ||
    upper.includes('LOTE RURAL')
  ) {
    return 'Imóvel Rural';
  }
  return 'Imóvel Urbano';
}

function formatCep(cep) {
  if (!cep) return '';
  const digits = String(cep).replace(/\D/g, '');
  if (digits.length === 8) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return String(cep).trim();
}

function formatDoc(doc) {
  if (!doc) return '';
  const clean = String(doc).trim();
  const digits = clean.replace(/\D/g, '');
  if (digits.length === 11 && !clean.includes('.')) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 14 && !clean.includes('/')) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
  }
  return clean;
}

async function getAgencyInfo() {
  const rows = await query(`
    SELECT FIRST 1
      e.NOME,
      e.NOME_FANTA,
      e.CNPJ,
      e.END_CEP,
      cid.NOME AS CIDADE,
      cid.SIGLA_UF AS UF
    FROM TB_EMITENTE e
    LEFT JOIN TB_CIDADE_SIS cid ON cid.ID_CIDADE = e.ID_CIDADE
  `);
  const row = rows[0] || {};
  return {
    nome: row.NOME_FANTA || row.NOME || 'Imobiliária',
    cnpj: formatDoc(row.CNPJ || ''),
    cep: formatCep(row.END_CEP || '38880-000'),
    municipio: row.CIDADE || 'Tiros',
    uf: row.UF || 'MG',
  };
}

async function listOwners() {
  const rows = await query(`
    SELECT
      f.ID_FORNEC,
      f.NOME,
      f.CNPJ,
      f.STATUS,
      f.ID_REF_CLI,
      COUNT(DISTINCT imf.ID_PAI) AS QTD_IMOVEIS
    FROM TB_FORNECEDOR f
    JOIN (
      SELECT ID_FORNEC, ID_PAI FROM XX_TB_IMOVEL_FORNECEDOR WHERE ID_PAI IS NOT NULL
      UNION
      SELECT PROPRIETARIO AS ID_FORNEC, ID AS ID_PAI FROM XX_TB_IMOVEIS WHERE PROPRIETARIO IS NOT NULL
    ) imf ON imf.ID_FORNEC = f.ID_FORNEC
    GROUP BY f.ID_FORNEC, f.NOME, f.CNPJ, f.STATUS, f.ID_REF_CLI
    ORDER BY f.NOME
  `);

  return rows.map((r) => ({
    id: r.ID_FORNEC,
    nome: r.NOME || '',
    cpfCnpj: formatDoc(r.CNPJ || ''),
    status: r.STATUS || 'A',
    idRefCli: r.ID_REF_CLI,
    qtdImoveis: Number(r.QTD_IMOVEIS || 0),
  }));
}

async function getOwnerReport(ownerId, options = {}) {
  const id = Number(ownerId);
  if (!id) throw new Error('ID do proprietário inválido.');

  const dataInicio = options.dataInicio || '2026-01-01';
  const dataFim = options.dataFim || '2026-12-31';
  const regime = options.regime === 'competencia' ? 'competencia' : 'caixa';
  const somentePagos = options.somentePagos !== undefined ? Boolean(options.somentePagos) : true;
  const incluirCaucao = Boolean(options.incluirCaucao);

  const agency = await getAgencyInfo();

  const ownerRows = await query(
    `
    SELECT
      f.ID_FORNEC,
      f.NOME,
      f.CNPJ,
      f.END_CEP,
      f.ID_REF_CLI,
      cid.NOME AS CIDADE,
      cid.SIGLA_UF AS UF
    FROM TB_FORNECEDOR f
    LEFT JOIN TB_CIDADE_SIS cid ON cid.ID_CIDADE = f.ID_CIDADE
    WHERE f.ID_FORNEC = ?
    `,
    [id]
  );

  if (!ownerRows.length) {
    throw new Error(`Fornecedor/Proprietário #${id} não encontrado.`);
  }

  const o = ownerRows[0];
  const owner = {
    id: o.ID_FORNEC,
    nome: o.NOME || '',
    cpfCnpj: formatDoc(o.CNPJ || ''),
    idRefCli: o.ID_REF_CLI,
    uf: o.UF || agency.uf,
    municipio: o.CIDADE || agency.municipio,
    cep: formatCep(o.END_CEP || agency.cep),
  };

  // Get all properties linked to this owner (via XX_TB_IMOVEL_FORNECEDOR or XX_TB_IMOVEIS.PROPRIETARIO)
  const propRows = await query(
    `
    SELECT
      i.ID AS ID_IMOVEL,
      i.DESCRICAO,
      i.ENDERECO,
      i.TIPO,
      i.VALORALUGUEL,
      i.VLRCOMI,
      i.SITUACAO,
      i.STATUS,
      COALESCE(imf.PERCENT, 100.0) AS PERCENTUAL,
      cc.ID AS CC_ID
    FROM XX_TB_IMOVEIS i
    LEFT JOIN XX_TB_IMOVEL_FORNECEDOR imf
      ON imf.ID_PAI = i.ID AND imf.ID_FORNEC = ?
    LEFT JOIN TB_CENTRO_CUSTO cc
      ON cc.ID_IMOV = i.ID
    WHERE imf.ID_FORNEC = ?
       OR (i.PROPRIETARIO = ? AND NOT EXISTS (
            SELECT 1 FROM XX_TB_IMOVEL_FORNECEDOR x WHERE x.ID_PAI = i.ID AND x.ID_FORNEC = ?
          ))
    ORDER BY i.DESCRICAO, i.ID
    `,
    [id, id, id, id]
  );

  const dateCol = regime === 'caixa' ? 'cr.DT_RECEB' : 'cr.DT_VENCTO';
  const paidCondition =
    regime === 'caixa'
      ? 'AND cr.DT_RECEB IS NOT NULL AND cr.VLR_PAGO > 0'
      : somentePagos
      ? 'AND cr.VLR_PAGO > 0'
      : '';

  const imoveis = [];
  let grandRendBruto = 0;
  let grandComissao = 0;
  let grandDespesas = 0;
  let grandSaldo = 0;

  for (const p of propRows) {
    const ccId = p.CC_ID;
    const percentual = Number(p.PERCENTUAL || 100);
    const vlrComi = Number(p.VLRCOMI || 0);

    let rentRows = [];
    let expenseRows = [];
    const repasseByDoc = new Map();

    if (ccId) {
      // 1. Rent receipts: ID_CTAPLA = 124 (Aluguéis) OR misclassified ID_CTAPLA = 127 with HISTORICO = 'Aluguel'
      const ownerExclusion = owner.idRefCli ? `AND cr.ID_CLIENTE <> ${Number(owner.idRefCli)}` : '';
      rentRows = await query(
        `
        SELECT
          cr.ID_CTAREC,
          cr.DOCUMENTO,
          cr.HISTORICO,
          cr.DT_VENCTO,
          cr.DT_RECEB,
          cr.VLR_CTAREC,
          cr.VLR_PAGO,
          cr.ID_CLIENTE,
          c.NOME AS LOCATARIO_NOME,
          pf.CPF AS LOCATARIO_CPF,
          pj.CNPJ AS LOCATARIO_CNPJ
        FROM TB_CONTA_RECEBER cr
        LEFT JOIN TB_CLIENTE c ON c.ID_CLIENTE = cr.ID_CLIENTE
        LEFT JOIN TB_CLI_PF pf ON pf.ID_CLIENTE = cr.ID_CLIENTE
        LEFT JOIN TB_CLI_PJ pj ON pj.ID_CLIENTE = cr.ID_CLIENTE
        WHERE cr.CC_CUSTO = ?
          AND (cr.ID_CTAPLA = 124 OR (cr.ID_CTAPLA = 127 AND UPPER(TRIM(cr.HISTORICO)) = 'ALUGUEL'))
          ${ownerExclusion}
          AND COALESCE(cr.CANC, '') <> 'C'
          AND ${dateCol} >= ?
          AND ${dateCol} <= ?
          ${paidCondition}
        ORDER BY ${dateCol}, cr.ID_CTAREC
        `,
        [ccId, dataInicio, dataFim]
      );

      // 1b. Fetch actual paid Repasse Aluguel (ID_CTAPLA = 171) for this owner & property
      // so commission reflects exact realized values (including late fees, negotiated rates, or rounding).
      const repasseRows = await query(
        `
        SELECT
          cp.DOCUMENTO,
          SUM(COALESCE(b.VLR_PAGO, 0)) AS TOTAL_PAGO
        FROM TB_CONTA_PAGAR cp
        JOIN TB_CTAPAG_BAIXA b ON b.ID_CTAPAG = cp.ID_CTAPAG
        WHERE cp.CC_CUSTO = ?
          AND cp.ID_FORNEC = ?
          AND cp.ID_CTAPLA = 171
        GROUP BY cp.DOCUMENTO
        `,
        [ccId, id]
      );
      for (const rep of repasseRows) {
        const docKey = String(rep.DOCUMENTO || '').trim().toUpperCase();
        if (docKey) {
          repasseByDoc.set(docKey, Number(rep.TOTAL_PAGO || 0));
        }
      }

      // 2. Owner expenses charged to this owner (ID_CLIENTE = owner.idRefCli, ID_CTAPLA <> 124)
      if (owner.idRefCli) {
        const caucaoFilter = incluirCaucao ? '' : 'AND cr.ID_CTAPLA <> 185';
        expenseRows = await query(
          `
          SELECT
            cr.ID_CTAREC,
            cr.DOCUMENTO,
            cr.HISTORICO,
            cr.DT_VENCTO,
            cr.DT_RECEB,
            cr.VLR_CTAREC,
            cr.VLR_PAGO,
            cr.ID_CTAPLA,
            pc.DESCRICAO AS PLANO_DESCRICAO
          FROM TB_CONTA_RECEBER cr
          LEFT JOIN TB_PLANO_CONTAS pc ON pc.ID_CTAPLA = cr.ID_CTAPLA
          WHERE cr.CC_CUSTO = ?
            AND cr.ID_CLIENTE = ?
            AND cr.ID_CTAPLA <> 124
            ${caucaoFilter}
            AND COALESCE(cr.CANC, '') <> 'C'
            AND ${dateCol} >= ?
            AND ${dateCol} <= ?
            ${paidCondition}
          ORDER BY ${dateCol}, cr.ID_CTAREC
          `,
          [ccId, owner.idRefCli, dataInicio, dataFim]
        );
      }
    }

    // Group expenses by YYYY-MM
    const expensesByMonth = new Map();
    for (const exp of expenseRows) {
      const refDate = formatDateISO(regime === 'caixa' ? exp.DT_RECEB : exp.DT_VENCTO);
      if (!refDate) continue;
      const ym = refDate.slice(0, 7); // YYYY-MM
      const valor = Number(regime === 'caixa' || somentePagos ? exp.VLR_PAGO : exp.VLR_CTAREC) || 0;
      if (!expensesByMonth.has(ym)) {
        expensesByMonth.set(ym, { total: 0, items: [] });
      }
      const bucket = expensesByMonth.get(ym);
      bucket.total = round2(bucket.total + valor);
      bucket.items.push({
        id: exp.ID_CTAREC,
        documento: exp.DOCUMENTO || '',
        historico: exp.HISTORICO || exp.PLANO_DESCRICAO || 'Despesa',
        plano: exp.PLANO_DESCRICAO || '',
        data: formatDateBR(refDate),
        valor: round2(valor),
      });
    }

    // Helper to look up actual paid repasse for a rent document (handles both "DOC-01" and "DOC/ID_FORNEC-01")
    const repMap = typeof repasseByDoc !== 'undefined' ? repasseByDoc : new Map();
    const findRepassePago = (docStr) => {
      const doc = String(docStr || '').trim().toUpperCase();
      if (!doc) return null;
      if (repMap.has(doc)) return repMap.get(doc);
      const lastDash = doc.lastIndexOf('-');
      if (lastDash > 0) {
        const altDoc = `${doc.slice(0, lastDash)}/${id}${doc.slice(lastDash)}`;
        if (repMap.has(altDoc)) return repMap.get(altDoc);
      }
      return null;
    };

    // Group rent by (YYYY-MM + tenantId)
    const monthGroups = new Map(); // ym -> Array of tenant entries
    for (const r of rentRows) {
      const refDate = formatDateISO(regime === 'caixa' ? r.DT_RECEB : r.DT_VENCTO);
      if (!refDate) continue;
      const ym = refDate.slice(0, 7);
      const baseValor = Number(regime === 'caixa' || somentePagos ? r.VLR_PAGO : r.VLR_CTAREC) || 0;
      const rendBruto = round2(baseValor * (percentual / 100));

      // Use exact realized commission from Repasse Aluguel when available and valid; fallback to VLRCOMI%
      const repPago = findRepassePago(r.DOCUMENTO);
      let valorComissao;
      if (repPago !== null && repPago > 0 && repPago <= rendBruto + 0.01) {
        valorComissao = round2(Math.max(0, rendBruto - repPago));
      } else {
        valorComissao = round2(rendBruto * (vlrComi / 100));
      }
      const locatarioCpf = formatDoc(r.LOCATARIO_CPF || r.LOCATARIO_CNPJ || '');

      if (!monthGroups.has(ym)) {
        monthGroups.set(ym, new Map());
      }
      const tenantMap = monthGroups.get(ym);
      const tKey = String(r.ID_CLIENTE || '0');
      if (!tenantMap.has(tKey)) {
        tenantMap.set(tKey, {
          ym,
          ano: Number(ym.slice(0, 4)),
          mesNum: Number(ym.slice(5, 7)),
          mesLabel: MESES_PT[Number(ym.slice(5, 7)) - 1] || ym,
          locatario: r.LOCATARIO_NOME || 'Não informado',
          cpf: locatarioCpf,
          rendBruto: 0,
          valorComissao: 0,
          despesas: 0,
          despesasDetalhes: [],
          saldo: 0,
        });
      }
      const entry = tenantMap.get(tKey);
      entry.rendBruto = round2(entry.rendBruto + rendBruto);
      entry.valorComissao = round2(entry.valorComissao + valorComissao);
    }

    // Merge all months (rent months + expense-only months)
    const allMonths = Array.from(new Set([...monthGroups.keys(), ...expensesByMonth.keys()])).sort();
    const linhas = [];

    const multiYear = dataInicio.slice(0, 4) !== dataFim.slice(0, 4);

    for (const ym of allMonths) {
      const expBucket = expensesByMonth.get(ym);
      const mesNum = Number(ym.slice(5, 7));
      const ano = Number(ym.slice(0, 4));
      const mesLabel = multiYear
        ? `${MESES_PT[mesNum - 1]}/${String(ano).slice(2)}`
        : MESES_PT[mesNum - 1];

      if (monthGroups.has(ym)) {
        const entries = Array.from(monthGroups.get(ym).values());
        entries.forEach((entry, idx) => {
          entry.mesLabel = mesLabel;
          // Attach month's expenses to the first tenant row of that month (avoid double counting)
          if (idx === 0 && expBucket) {
            entry.despesas = expBucket.total;
            entry.despesasDetalhes = expBucket.items;
          }
          entry.saldo = round2(entry.rendBruto - entry.valorComissao - entry.despesas);
          linhas.push(entry);
        });
      } else if (expBucket) {
        // Expense in a month with no rent received
        linhas.push({
          ym,
          ano,
          mesNum,
          mesLabel,
          locatario: '— (Sem aluguel no mês)',
          cpf: '',
          rendBruto: 0,
          valorComissao: 0,
          despesas: expBucket.total,
          despesasDetalhes: expBucket.items,
          saldo: round2(-expBucket.total),
        });
      }
    }

    const totalRendBruto = round2(linhas.reduce((s, l) => s + l.rendBruto, 0));
    const totalComissao = round2(linhas.reduce((s, l) => s + l.valorComissao, 0));
    const totalDespesas = round2(linhas.reduce((s, l) => s + l.despesas, 0));
    const totalSaldo = round2(linhas.reduce((s, l) => s + l.saldo, 0));

    grandRendBruto = round2(grandRendBruto + totalRendBruto);
    grandComissao = round2(grandComissao + totalComissao);
    grandDespesas = round2(grandDespesas + totalDespesas);
    grandSaldo = round2(grandSaldo + totalSaldo);

    imoveis.push({
      id: p.ID_IMOVEL,
      ccId,
      descricao: p.DESCRICAO || p.ENDERECO || `Imóvel #${p.ID_IMOVEL}`,
      endereco: (p.ENDERECO || p.DESCRICAO || '').toUpperCase(),
      tipoRaw: p.TIPO || '',
      tipoImovel: classifyPropertyType(p.TIPO),
      uf: agency.uf,
      municipio: agency.municipio,
      cep: agency.cep,
      vlrComi,
      percentual,
      situacao: p.SITUACAO || '',
      status: p.STATUS || 'A',
      linhas,
      totais: {
        rendBruto: totalRendBruto,
        valorComissao: totalComissao,
        despesas: totalDespesas,
        saldo: totalSaldo,
      },
    });
  }

  return {
    agency,
    owner,
    periodo: {
      dataInicio,
      dataFim,
      dataInicioBR: formatDateBR(dataInicio),
      dataFimBR: formatDateBR(dataFim),
      regime,
      somentePagos,
      incluirCaucao,
    },
    imoveis,
    totaisGerais: {
      qtdImoveis: imoveis.length,
      rendBruto: grandRendBruto,
      valorComissao: grandComissao,
      despesas: grandDespesas,
      saldo: grandSaldo,
    },
  };
}

module.exports = {
  getAgencyInfo,
  listOwners,
  getOwnerReport,
};
