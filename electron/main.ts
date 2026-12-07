import { app, BrowserWindow, ipcMain, dialog, protocol, net } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { initializeDatabase, restoreDatabaseFromFile } from './db';
import { runDataMigration } from './migration';
import { setupIpcHandlers } from './ipcHandlers';
import { setupRepairHandlers } from './repairHandlers';
import { registerIpcHandle } from './ipcSerialization';

// Register the local-img:// protocol BEFORE app ready
// This lets Electron serve images saved by the save-image IPC handler
protocol.registerSchemesAsPrivileged([
  { scheme: 'local-img', privileges: { secure: true, standard: true, bypassCSP: true } }
]);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let db: ReturnType<typeof initializeDatabase> | null = null;

let mainWindow: BrowserWindow | null = null;

// نسخة واحدة فقط: نسختان بتشتغل على نفس ملف SQLite بيكتبوا فوق بعض ويخرّبوا البيانات.
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

function isDevelopmentMode(): boolean {
  return !app.isPackaged;
}

function writeStartupLog(message: string, error?: unknown) {
  try {
    const logDir = app.isReady() ? app.getPath('userData') : path.join(process.cwd(), 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const logPath = path.join(logDir, 'startup.log');
    const details = error instanceof Error ? `${error.stack ?? error.message}` : error ? JSON.stringify(error) : '';
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${message}${details ? `\n${details}` : ''}\n`);
  } catch (logError) {
    console.error('Failed to write startup log', logError);
  }
}

function resolvePreloadPath() {
  const candidates = ['preload.js', 'preload.cjs', 'preload.mjs'];

  for (const fileName of candidates) {
    const candidate = path.join(__dirname, fileName);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return path.join(__dirname, 'preload.js');
}

function resolveWindowIconPath() {
  const candidates = isDevelopmentMode()
    ? [path.join(__dirname, '../public/logo.png')]
    : [path.join(__dirname, '../dist/logo.png'), path.join(process.resourcesPath, 'app.asar.unpacked/dist/logo.png')];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

function createWindow() {
  const preloadPath = resolvePreloadPath();
  const iconPath = resolveWindowIconPath();
  let revealFallbackTimer: NodeJS.Timeout | null = null;
  writeStartupLog(`Creating main window with preload at ${preloadPath}`);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    icon: iconPath,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: preloadPath,
    },
  });

  const isDev = isDevelopmentMode();

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    writeStartupLog(`Loading renderer URL ${process.env.VITE_DEV_SERVER_URL}`);
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    const rendererPath = path.join(__dirname, '../dist/index.html');
    writeStartupLog(`Loading renderer file ${rendererPath}`);
    mainWindow.loadFile(rendererPath);
  }

  mainWindow.once('ready-to-show', () => {
    writeStartupLog('Main window emitted ready-to-show');
    if (revealFallbackTimer) {
      clearTimeout(revealFallbackTimer);
      revealFallbackTimer = null;
    }
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    writeStartupLog('Main window emitted did-finish-load');
    if (revealFallbackTimer) {
      clearTimeout(revealFallbackTimer);
      revealFallbackTimer = null;
    }

    if (!mainWindow?.isVisible()) {
      mainWindow?.show();
      mainWindow?.focus();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error('Renderer failed to load', { errorCode, errorDescription, validatedURL });
    writeStartupLog(`Renderer failed to load (${errorCode}) ${validatedURL ?? 'unknown url'}: ${errorDescription}`);
    if (revealFallbackTimer) {
      clearTimeout(revealFallbackTimer);
      revealFallbackTimer = null;
    }
    if (!mainWindow?.isVisible()) {
      mainWindow?.show();
    }
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    writeStartupLog(`Renderer process gone: ${JSON.stringify(details)}`);
  });
  mainWindow.webContents.on('crashed', (_event, killed) => {
    writeStartupLog(`Renderer crashed: killed=${String(killed)}`);
  });
  mainWindow.on('unresponsive', () => writeStartupLog('Main window became unresponsive'));
  mainWindow.on('responsive', () => writeStartupLog('Main window became responsive'));

  mainWindow.on('closed', () => {
    writeStartupLog('Main window closed');
    if (revealFallbackTimer) {
      clearTimeout(revealFallbackTimer);
      revealFallbackTimer = null;
    }
    mainWindow = null;
  });

  revealFallbackTimer = setTimeout(() => {
    if (!mainWindow?.isVisible()) {
      console.warn('Renderer did not trigger ready-to-show in time, revealing window fallback.');
      writeStartupLog('Renderer did not trigger ready-to-show in time, revealing window fallback');
      mainWindow?.show();
      mainWindow?.focus();
    }
  }, 3000);

  // Hide menu bar to prevent tampering
  mainWindow.setMenuBarVisibility(false);
}

// ----------------------------------------------------
// IPC Database Handlers
// ----------------------------------------------------

// License reads cannot use the legacy null-on-error contract: null there
// conflates an absent key with an unavailable/corrupt database record.
ipcMain.on('store-get-checked', (event, key: string) => {
  if (!db) { event.returnValue = { ok: false }; return; }
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    event.returnValue = { ok: true, found: row !== undefined, value: row ? JSON.parse(row.value) : null };
  } catch (err) {
    console.error('store-get-checked error:', err);
    event.returnValue = { ok: false };
  }
});

// Fallback Key-Value store using settings table
ipcMain.on('store-get', (event, key: string) => {
  if (!db) { event.returnValue = null; return; }
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    event.returnValue = row ? JSON.parse(row.value) : null;
  } catch (err) {
    console.error('store-get error:', err);
    event.returnValue = null;
  }
});

ipcMain.on('store-set', (event, key: string, value: unknown) => {
  if (!db) { event.returnValue = false; return; }
  try {
    db.prepare(`
      INSERT INTO settings (key, value) 
      VALUES (?, ?) 
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(key, JSON.stringify(value));
    event.returnValue = true;
  } catch (err) {
    console.error('store-set error:', err);
    event.returnValue = false;
  }
});

ipcMain.on('store-delete', (event, key: string) => {
  if (!db) { event.returnValue = false; return; }
  try {
    db.prepare('DELETE FROM settings WHERE key = ?').run(key);
    event.returnValue = true;
  } catch (err) {
    console.error('store-delete error:', err);
    event.returnValue = false;
  }
});

if (hasSingleInstanceLock) app.whenReady().then(() => {
  try {
    writeStartupLog('Electron app is ready');
    db = initializeDatabase();
    writeStartupLog('Database initialized');
    runDataMigration(db);
    writeStartupLog('Data migration completed');
    setupIpcHandlers(db);
    writeStartupLog('IPC handlers registered');
    setupRepairHandlers(db);
    writeStartupLog('Repair handlers registered');

    // Register local-img:// to serve images saved by the save-image IPC handler
    const userDataPath = app.getPath('userData');
    const imagesDir = path.join(userDataPath, 'images');
    protocol.handle('local-img', (request) => {
      const fileName = request.url.slice('local-img://'.length).split('?')[0];
      const filePath = path.join(imagesDir, decodeURIComponent(fileName));
      return net.fetch(`file://${filePath}`);
    });
    writeStartupLog('local-img protocol handler registered');

    createWindow();

    // نسخة احتياطية تلقائية كل ساعة لو الإعداد مفعّل (تحترم الفاصل الزمني المختار)
    setTimeout(() => { runAutoBackupIfDue(); }, 30_000);
    setInterval(() => { runAutoBackupIfDue(); }, 60 * 60 * 1000);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        writeStartupLog('App activated with no windows, recreating main window');
        createWindow();
      }
    });
  } catch (error) {
    writeStartupLog('Fatal startup error', error);
    dialog.showErrorBox(
      'تعذر تشغيل البرنامج',
      error instanceof Error ? error.message : 'حدث خطأ غير متوقع أثناء تشغيل البرنامج.'
    );
    app.quit();
  }
});

app.on('before-quit', () => writeStartupLog('App before-quit'));
app.on('will-quit', () => writeStartupLog('App will-quit'));
app.on('quit', (_event, exitCode) => writeStartupLog(`App quit: exitCode=${String(exitCode)}`));

app.on('window-all-closed', () => {
  writeStartupLog(`All windows closed on ${process.platform}; requesting quit`);
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

process.on('uncaughtException', (error) => {
  writeStartupLog('Uncaught exception', error);
  dialog.showErrorBox('خطأ غير متوقع', error.message);
});

process.on('unhandledRejection', (reason) => {
  writeStartupLog('Unhandled rejection', reason);
});

// Synchronous final breadcrumb for a normal process exit. Native termination may
// bypass this hook; that distinction is itself useful in hosted packaged QA.
process.on('exit', (exitCode) => {
  writeStartupLog(`Node process exit: code=${String(exitCode)}`);
});

// IPC Handler example
registerIpcHandle('ping', () => 'pong');

// Save image handler
registerIpcHandle('save-image', async (event, base64Data: string) => {
  try {
    const userDataPath = app.getPath('userData');
    const imagesDir = path.join(userDataPath, 'images');
    
    if (!fs.existsSync(imagesDir)) {
      fs.mkdirSync(imagesDir, { recursive: true });
    }

    const matches = base64Data.match(/^data:([A-Za-z+/.-]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return { success: false, error: 'Invalid base64 format' };
    }
    const ext = matches[1].split('/')[1] || 'png';
    const buffer = Buffer.from(matches[2], 'base64');
    const fileName = `img_${Date.now()}.${ext}`;
    const filePath = path.join(imagesDir, fileName);

    fs.writeFileSync(filePath, buffer);
    return { success: true, path: `local-img://${fileName}` };
  } catch (error: unknown) {
    console.error('Error saving image:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Backup & Restore — SQLite database file
// ─────────────────────────────────────────────────────────────────────────────

registerIpcHandle('db:backup', async () => {
  try {
    const userDataPath = app.getPath('userData');
    const isDev = isDevelopmentMode();
    const dbFile = path.join(userDataPath, isDev ? 'retail_dev.sqlite' : 'retail_prod.sqlite');

    const { canceled, filePath: savePath } = await dialog.showSaveDialog({
      title: 'حفظ نسخة احتياطية من قاعدة البيانات',
      defaultPath: path.join(app.getPath('downloads'), `backup_${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`),
      filters: [{ name: 'SQLite Database', extensions: ['sqlite'] }],
    });

    if (canceled || !savePath) return { success: false, reason: 'canceled' };

    fs.copyFileSync(dbFile, savePath);
    return { success: true, path: savePath };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
});

registerIpcHandle('db:restore', async () => {
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'استعادة قاعدة البيانات من نسخة احتياطية',
      filters: [{ name: 'SQLite Database', extensions: ['sqlite'] }],
      properties: ['openFile'],
    });

    if (canceled || !filePaths.length) return { success: false, reason: 'canceled' };

    const userDataPath = app.getPath('userData');
    const isDev = isDevelopmentMode();
    const dbFile = path.join(userDataPath, isDev ? 'retail_dev.sqlite' : 'retail_prod.sqlite');
    const backupPath = dbFile + '.bak';
    if (!db) return { success: false, error: 'قاعدة البيانات غير مفتوحة' };

    // Keep a safety backup of current DB first
    if (fs.existsSync(dbFile)) {
      fs.copyFileSync(dbFile, backupPath);
    }

    // النسخ فوق الملف وهو مفتوح (WAL) كان بيخرّبه؛ ننسخ الصفوف جوه الاتصال نفسه.
    restoreDatabaseFromFile(db, filePaths[0]);
    BrowserWindow.getAllWindows().forEach((window) => window.webContents.reload());
    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
});

registerIpcHandle('db:getUserDataPath', () => app.getPath('userData'));

// ─────────────────────────────────────────────────────────────────────────────
// Automatic backups — في نسخة الديسكتوب لم يكن النسخ التلقائي يعمل أبداً:
// إعدادات الواجهة تعتمد على File System Access API (متصفح فقط)، فالبرنامج
// يبقى بلا أي نسخة احتياطية حتى لو المستخدم مفعّل النسخ التلقائي.
// هنا ننسخ قاعدة SQLite نفسها دورياً وبنحفظ آخر 7 نسخ.
// ─────────────────────────────────────────────────────────────────────────────
const MAX_AUTO_BACKUPS = 7;

function getLiveDbFile(): string {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, isDevelopmentMode() ? 'retail_dev.sqlite' : 'retail_prod.sqlite');
}

function getBackupsDir(): string {
  const dir = path.join(app.getPath('userData'), 'backups');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export interface BackupEntry {
  filename: string;
  createdAt: string;
  sizeBytes: number;
}

function listBackupFiles(): BackupEntry[] {
  const dir = getBackupsDir();
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.sqlite'))
    .map((filename) => {
      const full = path.join(dir, filename);
      const stat = fs.statSync(full);
      return { filename, createdAt: stat.mtime.toISOString(), sizeBytes: stat.size };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function readBackupSettings(): { autoBackupEnabled: boolean; intervalHours: number } {
  const fallback = { autoBackupEnabled: false, intervalHours: 12 };
  try {
    if (!db) return fallback;
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('gx_backup_settings') as { value: string } | undefined;
    if (!row) return fallback;
    const parsed = JSON.parse(row.value) as { autoBackupEnabled?: unknown; intervalHours?: unknown };
    const hours = Number(parsed.intervalHours);
    return {
      autoBackupEnabled: parsed.autoBackupEnabled === true,
      intervalHours: Number.isFinite(hours) && hours > 0 ? hours : 12,
    };
  } catch {
    return fallback;
  }
}

/** نسخة متسقة باستخدام VACUUM INTO بدل نسخ ملف مفتوح في وضع WAL. */
function createBackupFile(prefix = 'auto'): BackupEntry {
  if (!db) throw new Error('قاعدة البيانات غير مفتوحة');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${prefix}_${stamp}.sqlite`;
  const target = path.join(getBackupsDir(), filename);
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  const stat = fs.statSync(target);
  return { filename, createdAt: stat.mtime.toISOString(), sizeBytes: stat.size };
}

function pruneBackups(): void {
  const files = listBackupFiles();
  for (const file of files.slice(MAX_AUTO_BACKUPS)) {
    try { fs.unlinkSync(path.join(getBackupsDir(), file.filename)); } catch { /* ignore */ }
  }
}

export function runAutoBackupIfDue(): BackupEntry | null {
  try {
    const settings = readBackupSettings();
    if (!settings.autoBackupEnabled || !db) return null;
    const newest = listBackupFiles()[0];
    if (newest) {
      const hoursPassed = (Date.now() - new Date(newest.createdAt).getTime()) / 3_600_000;
      if (hoursPassed < settings.intervalHours) return null;
    }
    const entry = createBackupFile('auto');
    pruneBackups();
    writeStartupLog(`Auto backup created: ${entry.filename}`);
    return entry;
  } catch (error) {
    writeStartupLog('Auto backup failed', error);
    return null;
  }
}

registerIpcHandle('backup:list', () => listBackupFiles());

registerIpcHandle('backup:runNow', () => {
  try {
    const entry = createBackupFile('manual');
    pruneBackups();
    return { success: true, backup: entry };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'فشل إنشاء النسخة' };
  }
});

registerIpcHandle('backup:restore', async (_event, filename: unknown) => {
  try {
    if (typeof filename !== 'string' || !/^[\w.-]+\.sqlite$/.test(filename) || filename.includes('..')) {
      return { success: false, error: 'اسم ملف غير صالح' };
    }
    const source = path.join(getBackupsDir(), filename);
    if (!fs.existsSync(source)) return { success: false, error: 'النسخة الاحتياطية غير موجودة' };
    if (!db) return { success: false, error: 'قاعدة البيانات غير مفتوحة' };
    const dbFile = getLiveDbFile();
    if (fs.existsSync(dbFile)) {
      fs.copyFileSync(dbFile, `${dbFile}.before-restore.bak`);
    }
    restoreDatabaseFromFile(db, source);
    BrowserWindow.getAllWindows().forEach((window) => window.webContents.reload());
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'فشل استعادة النسخة' };
  }
});
