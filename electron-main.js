const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { spawn } = require('child_process');
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');

const GITHUB_REPO = 'junin1737/geradorrel';

let mainWindow = null;
let serverInstance = null;

app.setName('Gerador de Relatorios');

function compareVersions(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map(Number);
  const pb = String(b || '0').replace(/^v/i, '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function httpsGetJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `GeradorRelatorios/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return resolve(httpsGetJson(res.headers.location));
        }
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          if (res.statusCode === 404) {
            return resolve(null);
          }
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return reject(new Error(`GitHub retornou HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy(new Error('Tempo limite excedido ao consultar GitHub.'));
    });
  });
}

function downloadFile(url, destPath, onProgress) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `GeradorRelatorios/${app.getVersion()}`,
          Accept: 'application/octet-stream',
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return resolve(downloadFile(res.headers.location, destPath, onProgress));
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error(`Falha no download (HTTP ${res.statusCode})`));
        }
        const total = Number(res.headers['content-length'] || 0);
        let received = 0;
        const out = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          received += chunk.length;
          if (onProgress) {
            const percent = total > 0 ? Math.round((received / total) * 100) : 0;
            onProgress({ received, total, percent });
          }
        });
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve(destPath)));
        out.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.on('error', reject);
  });
}

function registerIpcHandlers() {
  ipcMain.handle('app-version', () => app.getVersion());

  ipcMain.handle('print-report', async () => {
    if (!mainWindow) return { ok: false, error: 'Janela indisponível.' };
    return new Promise((resolve) => {
      mainWindow.webContents.print(
        {
          silent: false,
          printBackground: true,
          landscape: true,
          pageSize: 'A4',
        },
        (success, failureReason) => {
          if (!success && failureReason && failureReason !== 'cancelled') {
            resolve({ ok: false, error: failureReason });
          } else {
            resolve({ ok: success });
          }
        }
      );
    });
  });

  ipcMain.handle('save-pdf', async (_event, suggestedName) => {
    if (!mainWindow) return { ok: false, error: 'Janela indisponível.' };
    const defaultFile = suggestedName || 'Relatorio_Rendimentos.pdf';
    const savePath = dialog.showSaveDialogSync(mainWindow, {
      title: 'Salvar Relatório em PDF (Paisagem)',
      defaultPath: path.join(app.getPath('downloads'), defaultFile),
      filters: [{ name: 'Documento PDF (*.pdf)', extensions: ['pdf'] }],
    });
    if (!savePath) return { ok: false, cancelled: true };

    const pdfData = await mainWindow.webContents.printToPDF({
      landscape: true,
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margins: { top: 0.35, bottom: 0.35, left: 0.35, right: 0.35 },
    });
    fs.writeFileSync(savePath, pdfData);
    shell.openPath(savePath);
    return { ok: true, path: savePath };
  });

  ipcMain.handle('check-updates', async () => {
    const currentVersion = app.getVersion();
    try {
      const release = await httpsGetJson(
        `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`
      );
      if (!release) {
        return {
          status: 'up-to-date',
          currentVersion,
          latestVersion: currentVersion,
          message: 'Nenhuma versão mais recente publicada ainda.',
        };
      }
      const latestVersion = String(release.tag_name || '').replace(/^v/i, '') || currentVersion;
      const exeAsset = (release.assets || []).find((a) =>
        String(a.name || '').toLowerCase().endsWith('.exe')
      );
      const isNewer = compareVersions(latestVersion, currentVersion) > 0;
      return {
        status: isNewer ? 'available' : 'up-to-date',
        currentVersion,
        latestVersion,
        releaseUrl: release.html_url || `https://github.com/${GITHUB_REPO}/releases`,
        assetUrl: exeAsset ? exeAsset.browser_download_url : null,
        assetName: exeAsset ? exeAsset.name : null,
        notes: release.body || '',
      };
    } catch (err) {
      return {
        status: 'error',
        currentVersion,
        error: err.message,
      };
    }
  });

  ipcMain.handle('download-install-update', async (_event, { assetUrl, assetName }) => {
    if (!assetUrl) return { ok: false, error: 'Instalador não encontrado na release.' };
    try {
      const safeName = (assetName || 'Instalador-Gerador-Relatorios.exe').replace(/[^a-zA-Z0-9._-]/g, '_');
      const destPath = path.join(os.tmpdir(), safeName);
      await downloadFile(assetUrl, destPath, (progress) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('update-progress', progress);
        }
      });
      // Launch installer detached and quit current app so it can overwrite cleanly
      const child = spawn(destPath, [], { detached: true, stdio: 'ignore' });
      child.unref();
      setTimeout(() => app.quit(), 400);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('open-external', async (_event, url) => {
    if (url && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });
}

async function createWindow() {
  process.env.APP_DATA_DIR = app.getPath('userData');
  const { startServer } = require('./server');
  const { server, port } = await startServer(0);
  serverInstance = server;

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: `Gerador de Relatórios — Rendimentos por Imóvel (v${app.getVersion()})`,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    backgroundColor: '#f1f5f9',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const menuTemplate = [
    {
      label: 'Arquivo',
      submenu: [
        {
          label: 'Imprimir (Paisagem)',
          accelerator: 'CmdOrCtrl+P',
          click: () =>
            mainWindow?.webContents.print({
              silent: false,
              printBackground: true,
              landscape: true,
              pageSize: 'A4',
            }),
        },
        { type: 'separator' },
        {
          label: 'Recarregar',
          accelerator: 'F5',
          click: () => mainWindow?.reload(),
        },
        { type: 'separator' },
        {
          label: 'Sair',
          accelerator: 'Alt+F4',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'Exibir',
      submenu: [
        { role: 'zoomIn', label: 'Aumentar Zoom' },
        { role: 'zoomOut', label: 'Diminuir Zoom' },
        { role: 'resetZoom', label: 'Zoom Padrão' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Tela Cheia' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));

  mainWindow.webContents.session.on('will-download', (_event, item) => {
    const defaultName = item.getFilename() || 'Relatorio_Rendimentos.xlsx';
    const savePath = dialog.showSaveDialogSync(mainWindow, {
      title: 'Salvar Relatório em Excel',
      defaultPath: path.join(app.getPath('downloads'), defaultName),
      filters: [{ name: 'Planilha Excel (*.xlsx)', extensions: ['xlsx'] }],
    });
    if (savePath) {
      item.setSavePath(savePath);
    } else {
      item.cancel();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}`);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpcHandlers();
    return createWindow();
  }).catch((err) => {
    dialog.showErrorBox('Erro ao iniciar', err.message || String(err));
    app.quit();
  });
}

app.on('window-all-closed', () => {
  if (serverInstance) {
    try {
      serverInstance.close();
    } catch (_) {}
  }
  app.quit();
});
