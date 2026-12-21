const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const Firebird = require('node-firebird');
const iconv = require('iconv-lite');

const DEFAULT_CONFIG_PATH = path.join(__dirname, '..', 'config.json');
const CONFIG_PATH = process.env.APP_DATA_DIR
  ? path.join(process.env.APP_DATA_DIR, 'config.json')
  : DEFAULT_CONFIG_PATH;
const shortPathCache = new Map();

function ensureConfigFile() {
  if (!fs.existsSync(CONFIG_PATH)) {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    if (fs.existsSync(DEFAULT_CONFIG_PATH)) {
      fs.copyFileSync(DEFAULT_CONFIG_PATH, CONFIG_PATH);
    } else {
      fs.writeFileSync(
        CONFIG_PATH,
        JSON.stringify(
          {
            host: '127.0.0.1',
            port: 3050,
            database: 'C:\\Users\\junin\\OneDrive\\Área de Trabalho\\Oton\\oton.fdb',
            user: 'SYSDBA',
            password: 'masterkey',
            lowercase_keys: false,
            role: null,
            pageSize: 4096,
          },
          null,
          2
        ),
        'utf8'
      );
    }
  }
}

function resolveFirebirdPath(dbPath) {
  if (!dbPath || !/[^\x00-\x7F]/.test(dbPath) || process.platform !== 'win32') {
    return dbPath;
  }
  if (shortPathCache.has(dbPath)) {
    return shortPathCache.get(dbPath);
  }
  try {
    const escaped = dbPath.replace(/'/g, "''");
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `(New-Object -ComObject Scripting.FileSystemObject).GetFile('${escaped}').ShortPath`],
      { encoding: 'utf8', windowsHide: true }
    ).trim();
    if (out && !/[^\x00-\x7F]/.test(out)) {
      shortPathCache.set(dbPath, out);
      return out;
    }
  } catch (_) {}
  return dbPath;
}

function loadConfig() {
  ensureConfigFile();
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  return JSON.parse(raw);
}

function saveConfig(newConfig) {
  ensureConfigFile();
  const current = loadConfig();
  const merged = {
    ...current,
    host: newConfig.host || current.host || '127.0.0.1',
    port: Number(newConfig.port) || current.port || 3050,
    database: newConfig.database || current.database,
    user: newConfig.user || current.user || 'SYSDBA',
    password: newConfig.password !== undefined ? newConfig.password : current.password,
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

function decodeValue(val) {
  if (val === null || val === undefined) return val;
  if (Buffer.isBuffer(val)) {
    return iconv.decode(val, 'win1252').trim();
  }
  if (typeof val === 'string') {
    return val.trim();
  }
  return val;
}

function decodeRow(row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k.trim()] = decodeValue(v);
  }
  return out;
}

function getOptions(overrideConfig) {
  const cfg = overrideConfig ? { ...loadConfig(), ...overrideConfig } : loadConfig();
  return {
    host: cfg.host || '127.0.0.1',
    port: Number(cfg.port) || 3050,
    database: resolveFirebirdPath(cfg.database),
    user: cfg.user || 'SYSDBA',
    password: cfg.password || 'masterkey',
    lowercase_keys: false,
    role: cfg.role || null,
    pageSize: cfg.pageSize || 4096,
    retryConnectionInterval: 1000,
  };
}

function query(sql, params = [], overrideConfig = null) {
  const options = getOptions(overrideConfig);
  return new Promise((resolve, reject) => {
    Firebird.attach(options, (err, db) => {
      if (err) return reject(err);
      db.query(sql, params, (qErr, result) => {
        db.detach(() => {
          if (qErr) return reject(qErr);
          if (Array.isArray(result)) {
            resolve(result.map(decodeRow));
          } else {
            resolve(decodeRow(result));
          }
        });
      });
    });
  });
}

async function testConnection(overrideConfig = null) {
  const rows = await query('SELECT CURRENT_TIMESTAMP AS NOW_TS FROM RDB$DATABASE', [], overrideConfig);
  return { ok: true, timestamp: rows[0]?.NOW_TS || new Date().toISOString() };
}

module.exports = {
  loadConfig,
  saveConfig,
  query,
  testConnection,
};
