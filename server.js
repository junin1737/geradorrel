const express = require('express');
const path = require('path');
const { loadConfig, saveConfig, testConnection } = require('./src/db');
const { listOwners, getOwnerReport, getAllOwnersReport, getAgencyInfo } = require('./src/reportService');
const { generateReportWorkbook } = require('./src/excelExport');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', async (req, res) => {
  try {
    const status = await testConnection();
    const agency = await getAgencyInfo();
    res.json({ ok: true, agency, timestamp: status.timestamp });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/config', (req, res) => {
  try {
    const cfg = loadConfig();
    res.json({
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.user,
      hasPassword: Boolean(cfg.password),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/config', async (req, res) => {
  try {
    const { host, port, database, user, password } = req.body || {};
    const testCfg = {
      host: host || '127.0.0.1',
      port: Number(port) || 3050,
      database,
      user: user || 'SYSDBA',
      password: password !== undefined && password !== '' ? password : loadConfig().password,
    };
    await testConnection(testCfg);
    const saved = saveConfig(testCfg);
    res.json({ ok: true, config: { host: saved.host, port: saved.port, database: saved.database, user: saved.user } });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/owners', async (req, res) => {
  try {
    const owners = await listOwners();
    res.json({ owners });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/report-all', async (req, res) => {
  try {
    const { dataInicio, dataFim, regime, somentePagos, incluirCaucao, somenteComMovimento } = req.query;
    const report = await getAllOwnersReport({
      dataInicio,
      dataFim,
      regime,
      somentePagos: somentePagos !== 'false',
      incluirCaucao: incluirCaucao === 'true',
      somenteComMovimento: somenteComMovimento === 'true',
    });
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/report-all/excel', async (req, res) => {
  try {
    const { dataInicio, dataFim, regime, somentePagos, incluirCaucao, somenteComMovimento } = req.query;
    const report = await getAllOwnersReport({
      dataInicio,
      dataFim,
      regime,
      somentePagos: somentePagos !== 'false',
      incluirCaucao: incluirCaucao === 'true',
      somenteComMovimento: somenteComMovimento === 'true',
    });

    const wb = await generateReportWorkbook(report);
    const yearTag = (dataInicio || '2026').slice(0, 4);
    const filename = `Relatorio_Rendimentos_TODOS_IMOVEIS_${yearTag}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/report/:ownerId', async (req, res) => {
  try {
    const { dataInicio, dataFim, regime, somentePagos, incluirCaucao } = req.query;
    const report = await getOwnerReport(req.params.ownerId, {
      dataInicio,
      dataFim,
      regime,
      somentePagos: somentePagos !== 'false',
      incluirCaucao: incluirCaucao === 'true',
    });
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/report/:ownerId/excel', async (req, res) => {
  try {
    const { dataInicio, dataFim, regime, somentePagos, incluirCaucao } = req.query;
    const report = await getOwnerReport(req.params.ownerId, {
      dataInicio,
      dataFim,
      regime,
      somentePagos: somentePagos !== 'false',
      incluirCaucao: incluirCaucao === 'true',
    });

    const wb = await generateReportWorkbook(report);
    const safeOwner = report.owner.nome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const yearTag = (dataInicio || '2026').slice(0, 4);
    const filename = `Relatorio_Rendimentos_${safeOwner}_${yearTag}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function startServer(port = PORT) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      console.log(`Gerador de Relatorios rodando em http://127.0.0.1:${addr.port}`);
      resolve({ server, port: addr.port });
    });
    server.on('error', reject);
  });
}

if (require.main === module) {
  startServer(PORT).catch((err) => {
    console.error('Erro ao iniciar servidor:', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
