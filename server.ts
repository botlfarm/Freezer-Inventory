import express from 'express';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import module from 'module';

// Safely resolve app directory across ESM and CJS runtime bundles
const appDirname = typeof __dirname !== 'undefined' ? __dirname : process.cwd();

// Polyfill/patch createRequire for Node 22 compatibility where relative path '.' causes ERR_INVALID_ARG_VALUE in vite-plugin-pwa
if (module.createRequire) {
  const originalCreateRequire = module.createRequire;
  module.createRequire = function (filename: string | URL) {
    if (typeof filename === 'string' && !path.isAbsolute(filename) && !filename.startsWith('file://')) {
      filename = path.resolve(process.cwd(), filename);
    }
    return originalCreateRequire.call(this, filename);
  };
}
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import Database from 'better-sqlite3';
import { calculateHistoryRetention } from './utils/historyRetention';
import {
  buildHistoryDetails,
  buildOffSiteEntryPreviewItem,
  getHistoryUndoMode,
  isMovementOrderStatusMilestone,
  resolveHistoryScope,
  shouldSkipUndoSqlJournal,
  UNDO_JOURNAL_MAX_OPS
} from './utils/auditHistory';
import { HistoryEntryDetails, HistoryScope } from './types';
import { canNonAdminWriteAppConfig } from './utils/appConfigPermissions';
import {
  BUTCHER_DOC_LINK_TYPES_CONFIG_KEY,
  BUTCHER_ORDER_TAGS_CONFIG_KEY,
  BUTCHER_SPECIES_CONFIG_KEY,
  applyButcherDocumentTypeDelete,
  applyButcherDocumentTypeRename,
  applyButcherOrderTagDelete,
  applyButcherSpeciesRename,
  parseButcherDocumentLinkTypes,
  parseButcherOrderTags,
  parseButcherSpeciesList,
  upsertAppConfigItem,
} from './utils/butcherSettings';
import {
  applyAddSpeciesPrimal,
  applyDeleteSpeciesPrimal,
  applyEditSpeciesPrimal,
  applyRenameOrMergeSpecies,
  applyReorderSpeciesPrimals,
  makeSpeciesIdFromName,
  migrateLegacySpeciesIntoTable,
} from './utils/speciesPrimals';
import {
  assignPhotoToTargetInState,
  clearPhotoReferencesInState,
  collectPhotoAttachments,
  normalizeImageUrlValue,
  rewritePhotoReferencesInState,
} from './utils/photoManager';
import {
  buildInventoryMetricMaps,
  detectNewlyBreachedListItems,
  formatListItemsReport,
  getDateAndTimeInTz,
  isCustomScheduleDue,
  migrateLegacyNotificationData,
  normalizeNotificationChannel,
  resolveEffectiveDailyDigestMode,
  resolveListChannelIdsForTrigger,
} from './utils/notifications';
import {
  detectNewlyBreachedLabelAlerts,
  formatLabelCount,
  formatLabelLowStockDigestSection,
  parseLabelAlertSettings,
} from './utils/labelInventory';
import {
  applyLabelAction,
  applyOrderLabelReconciliationHooks,
} from './utils/labelReducer';
import { APP_VERSION } from './version';
import { ensurePublicIconsExist, pwaIconMiddleware, ICON_192_BUFFER, ICON_512_BUFFER, DEFAULT_ICON_SVG } from './publicIcons';
import {
  USER_SESSION_COOKIE_NAME,
  AuthError,
  PinRateLimiter,
  readRecoveryConfig,
  verifyRecoveryPin,
  parseCookies,
  ensureAuthSchema,
  getActiveAdminCount,
  isUsersConfigured,
  listUsersSummary,
  listAvailableUsers,
  getUserById,
  createUser,
  setupFirstAdmin,
  authenticateUserPin,
  createSession,
  resolveSessionToken,
  revokeSession,
  revokeSessionByToken,
  revokeAllSessionsForUser,
  revokeSessionsForDevice,
  listSessionsSummary,
  updateUser,
  resetUserPin,
  changeOwnPin,
  deleteUser,
  linkDeviceToUser,
  listDevicesForUser,
  assertDeviceOwnedByUser,
  normalizeUsername,
  getRequireLoginForEdits,
  setRequireLoginForEdits,
  listLegacyUnlinkedGroups,
  migrateLegacyOperatorToUser,
  linkLegacyOperatorToUser,
  assignDeviceToUser,
  isHttpsRequest,
  buildSessionCookieHeader
} from './utils/userAuthServer';
import { registerTempVoicePromptRoutes } from './utils/tempVoicePromptServer';
import { createDeferredViteMiddleware, parseServerListenArgs } from './utils/serverStartup';
import {
  HA_BACKUP_SYNC_STATE_FILENAME,
  readHaBackupRecoveryConfig,
  syncHaBackupSettingsToSnapshotConfig,
  listFailsafeSnapshots,
  validateBackupFilename,
  resolveSafeBackupPath,
  verifySqliteSnapshotFile
} from './utils/haBackupRecoveryConfig';

const { port: PORT, host: HOST } = parseServerListenArgs(process.argv.slice(2), process.env);

const app = express();
app.set('trust proxy', true);

// High-performance gzip/deflate compression for large database JSON states (6MB+ -> ~180KB)
app.use(compression({
  filter: (req, res) => {
    // Never buffer/compress Server-Sent Events stream
    if (req.headers.accept === 'text/event-stream' || req.url.includes('/stream')) {
      return false;
    }
    return compression.filter(req, res);
  },
  threshold: 1024 // Only compress responses above 1KB
}));

app.use(express.json({ limit: '150mb' }));
app.use(express.urlencoded({ limit: '150mb', extended: true }));

// Home Assistant Ingress path prefix stripper middleware.
// This allows the app to adapt dynamically to Home Assistant reverse proxying.
app.use((req, res, next) => {
  const ingressPath = req.headers['x-hassio-ingress-path'];
  if (ingressPath && typeof ingressPath === 'string') {
    if (req.url.startsWith(ingressPath)) {
      req.url = req.url.substring(ingressPath.length);
      if (!req.url.startsWith('/')) {
        req.url = '/' + req.url;
      }
    }
  }
  next();
});

// Top-level PWA Manifest endpoint with full CORS and compliance standards
function getDynamicManifest() {
  let appName = 'Freezer Inventory Tracker';
  let shortName = 'FreezerApp';
  let themeColor = '#0f172a';
  let hasCustomIcon = false;
  let iconUpdatedAt = '';

  try {
    if (!db) initDatabase();
    const nameRow = db.prepare("SELECT value FROM app_config WHERE key = 'pwa_app_name'").get() as any;
    if (nameRow?.value && nameRow.value.trim()) appName = nameRow.value.trim();

    const shortRow = db.prepare("SELECT value FROM app_config WHERE key = 'pwa_short_name'").get() as any;
    if (shortRow?.value && shortRow.value.trim()) shortName = shortRow.value.trim();

    const colorRow = db.prepare("SELECT value FROM app_config WHERE key = 'pwa_app_icon_color'").get() as any;
    if (colorRow?.value && colorRow.value.trim()) themeColor = colorRow.value.trim();

    const iconRow = db.prepare("SELECT value, updatedAt FROM app_config WHERE key = 'pwa_icon_192'").get() as any;
    if (iconRow?.value && iconRow.value.trim()) {
      hasCustomIcon = true;
      iconUpdatedAt = iconRow.updatedAt ? String(Date.parse(iconRow.updatedAt) || '') : '';
    }
  } catch (e) {
    console.error('Error fetching PWA config for manifest:', e);
  }

  const iconVersion = iconUpdatedAt ? `?v=${iconUpdatedAt}` : '';

  const icons = [
    {
      src: `pwa-192x192.png${iconVersion}`,
      sizes: "192x192",
      type: "image/png",
      purpose: "any"
    },
    {
      src: `pwa-512x512.png${iconVersion}`,
      sizes: "512x512",
      type: "image/png",
      purpose: "any"
    },
    {
      src: `pwa-maskable-512x512.png${iconVersion}`,
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable"
    },
    {
      src: `apple-touch-icon.png${iconVersion}`,
      sizes: "192x192",
      type: "image/png",
      purpose: "any"
    },
    {
      src: `favicon.ico${iconVersion}`,
      sizes: "192x192",
      type: "image/png",
      purpose: "any"
    },
    {
      src: `icon.svg${iconVersion}`,
      sizes: "any",
      type: "image/svg+xml",
      purpose: "any"
    }
  ];

  return {
    id: "./",
    name: appName,
    short_name: shortName,
    description: "Comprehensive freezer, butcher processing, and off-site cold storage inventory tracker with QR scanning.",
    start_url: "./",
    scope: "./",
    display: "standalone",
    display_override: ["standalone", "minimal-ui", "window-controls-overlay"],
    orientation: "any",
    theme_color: themeColor,
    background_color: "#0f172a",
    categories: ["utilities", "productivity", "food"],
    icons: icons
  };
}

// Explicit Service Worker and PWA Manifest handler supporting both direct root and nested ingress paths
app.use((req, res, next) => {
  const p = req.path;
  if (p.endsWith('/manifest.json') || p.endsWith('/manifest.webmanifest') || p.endsWith('/site.webmanifest')) {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    const dynamicManifest = getDynamicManifest();
    return res.type('application/manifest+json; charset=utf-8').send(JSON.stringify(dynamicManifest, null, 2));
  }
  if (p.endsWith('/sw.js')) {
    const swPaths = [
      path.join(process.cwd(), 'dist', 'sw.js'),
      path.join(appDirname, 'dist', 'sw.js'),
      path.join(process.cwd(), 'public', 'sw.js'),
      path.join(appDirname, 'public', 'sw.js')
    ];
    let swFile = swPaths.find(p => fs.existsSync(p));
    if (swFile) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      let content = fs.readFileSync(swFile, 'utf8');
      content = content.replace(/const CACHE_NAME = ['"][^'"]+['"];/, `const CACHE_NAME = 'freezer-tracker-v${APP_VERSION}';`);
      return res.send(content);
    }
  }
  next();
});

// Path to data directory for configs and fallbacks.
// Home Assistant Add-ons use the root /data directory for persistent volume mount.
let cachedHaTimezone: string | null = null;
async function fetchHomeAssistantTimezone(): Promise<string | null> {
  if (cachedHaTimezone) return cachedHaTimezone;
  const token = process.env.SUPERVISOR_TOKEN;
  if (!token) return null;
  try {
    const res = await fetch('http://supervisor/core/api/config', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      signal: AbortSignal.timeout(4000)
    });
    if (res.ok) {
      const data = await res.json() as any;
      if (data && data.time_zone && typeof data.time_zone === 'string' && data.time_zone.trim()) {
        cachedHaTimezone = data.time_zone.trim();
        console.log(`[Timezone] Auto-detected Home Assistant system timezone: ${cachedHaTimezone}`);
        return cachedHaTimezone;
      }
    }
  } catch (e) {
    // Non-blocking supervisor fetch
  }
  return null;
}

let DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR) && fs.existsSync(path.join(appDirname, 'data'))) {
  DATA_DIR = path.join(appDirname, 'data');
}
try {
  if (process.env.NODE_ENV === "production" && fs.existsSync('/data') && fs.lstatSync('/data').isDirectory()) {
    DATA_DIR = '/data';
  }
} catch (e) {
  console.warn('Could not test for root /data directory, fallback to localized cwd data.');
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Place uploaded files inside persistent DATA_DIR to survive supervisor image rebuilds or updates
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/images', express.static(UPLOADS_DIR));
app.use('/photos', express.static(UPLOADS_DIR));

// Public PWA assets & icons paths
const APP_PUBLIC_DIR = path.join(process.cwd(), 'public');
const LOCAL_PUBLIC_DIR = path.join(appDirname, 'public');
const APP_DIST_DIR = path.join(process.cwd(), 'dist');
const LOCAL_DIST_DIR = path.join(appDirname, 'dist');

// Defer non-blocking default PWA icon creation until after HTTP server boot
const PWA_ICON_DIRS =
  process.env.NODE_ENV === 'production'
    ? [APP_PUBLIC_DIR, LOCAL_PUBLIC_DIR, APP_DIST_DIR, LOCAL_DIST_DIR]
    : [APP_PUBLIC_DIR, LOCAL_PUBLIC_DIR];

function getPublicFilePath(filename: string): string | null {
  const p1 = path.join(APP_PUBLIC_DIR, filename);
  if (fs.existsSync(p1)) return p1;
  const p2 = path.join(LOCAL_PUBLIC_DIR, filename);
  if (fs.existsSync(p2)) return p2;
  const p3 = path.join(APP_DIST_DIR, filename);
  if (fs.existsSync(p3)) return p3;
  const p4 = path.join(LOCAL_DIST_DIR, filename);
  if (fs.existsSync(p4)) return p4;
  return null;
}

// Dedicated middleware intercepting all direct PWA icon requests (including Ingress subpaths)
app.use(pwaIconMiddleware);

// Dynamic PWA Icon endpoints serving custom or default icons
app.get(['/api/pwa/icon-192.png', '/api/pwa/icon-512.png', '/api/pwa/icon.png'], (req, res) => {
  const is512 = req.path.includes('512');
  try {
    if (!db) initDatabase();
    const configKey = is512 ? 'pwa_icon_512' : 'pwa_icon_192';
    const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get(configKey) as any;
    
    // Fallback to the other size if available
    const val = row?.value || (is512 
      ? (db.prepare("SELECT value FROM app_config WHERE key = 'pwa_icon_192'").get() as any)?.value 
      : (db.prepare("SELECT value FROM app_config WHERE key = 'pwa_icon_512'").get() as any)?.value);

    if (val && typeof val === 'string' && val.startsWith('data:image/')) {
      const match = val.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
      if (match) {
        const imageType = match[1] === 'svg+xml' ? 'image/svg+xml' : `image/${match[1]}`;
        const buffer = Buffer.from(match[2], 'base64');
        res.setHeader('Content-Type', imageType);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        return res.send(buffer);
      }
    }
  } catch (err) {
    console.error('Error fetching custom PWA icon:', err);
  }

  // Fallback to embedded default icon buffer
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.send(is512 ? ICON_512_BUFFER : ICON_192_BUFFER);
});

// Dynamic Apple Touch Icon support
app.get(['/apple-touch-icon.png', '/apple-touch-icon-precomposed.png'], (req, res, next) => {
  try {
    if (!db) initDatabase();
    const row = (db.prepare("SELECT value FROM app_config WHERE key = 'pwa_icon_192'").get() as any) 
             || (db.prepare("SELECT value FROM app_config WHERE key = 'pwa_icon_512'").get() as any);
    if (row?.value && typeof row.value === 'string' && row.value.startsWith('data:image/')) {
      const match = row.value.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
      if (match) {
        const buffer = Buffer.from(match[2], 'base64');
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        return res.send(buffer);
      }
    }
  } catch (e) {}
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.send(ICON_192_BUFFER);
});

// Public PWA assets & icons static serving (never serve dist/index.html in dev mode so Vite serves index.html)
if (fs.existsSync(APP_PUBLIC_DIR)) app.use(express.static(APP_PUBLIC_DIR, { index: false }));
if (fs.existsSync(LOCAL_PUBLIC_DIR)) app.use(express.static(LOCAL_PUBLIC_DIR, { index: false }));
if (process.env.NODE_ENV === 'production') {
  if (fs.existsSync(APP_DIST_DIR)) app.use(express.static(APP_DIST_DIR));
  if (fs.existsSync(LOCAL_DIST_DIR)) app.use(express.static(LOCAL_DIST_DIR));
} else {
  if (fs.existsSync(APP_DIST_DIR)) app.use(express.static(APP_DIST_DIR, { index: false }));
  if (fs.existsSync(LOCAL_DIST_DIR)) app.use(express.static(LOCAL_DIST_DIR, { index: false }));
}

// Production dist assets serving (ensures pre-cached production bundles resolve even in dev server mode)
const APP_DIST_ASSETS = path.join(process.cwd(), 'dist', 'assets');
const LOCAL_DIST_ASSETS = path.join(appDirname, 'dist', 'assets');
if (fs.existsSync(APP_DIST_ASSETS)) app.use('/assets', express.static(APP_DIST_ASSETS));
if (fs.existsSync(LOCAL_DIST_ASSETS)) app.use('/assets', express.static(LOCAL_DIST_ASSETS));

// Dedicated Service Worker endpoint ensuring JavaScript MIME type
app.get('/sw.js', (req, res) => {
  const swPaths = [
    path.join(process.cwd(), 'dist', 'sw.js'),
    path.join(appDirname, 'dist', 'sw.js'),
    path.join(process.cwd(), 'public', 'sw.js')
  ];
  for (const swPath of swPaths) {
    if (fs.existsSync(swPath)) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      let content = fs.readFileSync(swPath, 'utf8');
      content = content.replace(/const CACHE_NAME = ['"][^'"]+['"];/, `const CACHE_NAME = 'freezer-tracker-v${APP_VERSION}';`);
      return res.send(content);
    }
  }
  res.setHeader('Content-Type', 'application/javascript');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  return res.send(`self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', () => self.registration.unregister());`);
});

// Read-Only Live Preview Guard Middleware
app.use('/api', (req, res, next) => {
  if (isPreviewMode) {
    if (req.method === 'GET') {
      return next();
    }
    const cleanUrl = (req.originalUrl || req.url || '').toLowerCase();
    if (cleanUrl.includes('/backups/preview-mode/end') || cleanUrl.includes('/backups/preview-mode/status') || cleanUrl.includes('/failsafe/')) {
      return next();
    }
    return res.status(403).json({
      error: 'READ_ONLY_PREVIEW_MODE',
      isPreviewMode: true,
      previewBackupFilename,
      message: `You are currently viewing snapshot "${previewBackupFilename || 'Backup'}" in Live Preview Mode. All database modifications are disabled in preview mode.`
    });
  }
  next();
});

const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const HA_BACKUP_SYNC_PATH = path.join(DATA_DIR, HA_BACKUP_SYNC_STATE_FILENAME);
const FALLBACK_DB = path.join(DATA_DIR, 'inventory-db.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

// Interface definition matching client
interface AppInventoryState {
  freezers: any[];
  containers: any[];
  containerTemplates?: any[];
  products: any[];
  categories?: any[];
  speciesPrimals?: any[];
  meatCuts: any[];
  history: any[];
  offSiteEntries?: any[];
  pallets?: any[];
  boxes?: any[];
  butcherOrders?: any[];
  butcherRecords?: any[];
  customLists?: any[];
  tags?: any[];
  locations?: any[];
  movementOrders?: any[];
  voiceDictionary?: any[];
  isDemoMode?: boolean;
  isPreviewMode?: boolean;
  previewBackupFilename?: string;
  notificationChannels?: any[];
  notificationSettings?: any[];
  notificationLogs?: any[];
  appConfig?: any[];
  pwaDevices?: any[];
  undoJournal?: any[];
  labelTypes?: any[];
  labelProcessorConfigs?: any[];
  labelDefaults?: any[];
  labelBalances?: any[];
  labelTransactions?: any[];
}

/**
 * Calculates the UPC-A modulo-10 check digit from the first 11 digits.
 */
function calculateUpcACheckDigit(first11Digits: string): number {
  const digits = String(first11Digits).replace(/\D/g, '');
  if (digits.length < 11) return 0;
  let oddSum = 0;
  let evenSum = 0;
  for (let i = 0; i < 11; i++) {
    const digit = parseInt(digits[i], 10) || 0;
    if (i % 2 === 0) {
      oddSum += digit;
    } else {
      evenSum += digit;
    }
  }
  const total = oddSum * 3 + evenSum;
  return (10 - (total % 10)) % 10;
}

/**
 * Generates the default 0-lb weight-embedded UPC-A barcode for a product using its item number.
 * Example: Item number '15425' -> '215425000003'
 */
function generateDefaultUpcABarcode(itemNumber?: string | number): string | undefined {
  if (itemNumber === undefined || itemNumber === null) return undefined;
  const cleaned = String(itemNumber).replace(/\D/g, '');
  if (!cleaned) return undefined;
  const item5 = cleaned.padStart(5, '0').slice(-5);
  const first11 = `2${item5}00000`;
  const checkDigit = calculateUpcACheckDigit(first11);
  return `${first11}${checkDigit}`;
}

const defaultInitialState: AppInventoryState = {
  freezers: [],
  containers: [],
  products: [],
  categories: [],
  speciesPrimals: [],
  meatCuts: [],
  history: [],
  offSiteEntries: [],
  butcherOrders: [],
  tags: [],
  locations: [],
  voiceDictionary: [],
  labelTypes: [],
  labelProcessorConfigs: [],
  labelDefaults: [],
  labelBalances: [],
  labelTransactions: []
};

// Local Database storage
const SQLITE_DB_PATH = path.join(DATA_DIR, 'inventory.db');
let db: any;
let lastDbInitError: string | null = null;
let isDemoMode = false;
let isPreviewMode = false;
let previewBackupFilename: string | null = null;
let activeDbPathOverride: string | null = null;

function getDatabasePath(): string {
  if (isPreviewMode) {
    return path.join(DATA_DIR, 'inventory_preview.db');
  }
  if (activeDbPathOverride) {
    return activeDbPathOverride;
  }
  return isDemoMode ? path.join(DATA_DIR, 'inventory_demo.db') : SQLITE_DB_PATH;
}

const TABLE_SCHEMAS: Record<string, {
  createSql: string;
  columns: string[];
  primaryKey?: string;
  fromDb: (row: any) => any;
  toDb: (item: any) => any;
}> = {
  freezers: {
    createSql: `
      CREATE TABLE IF NOT EXISTS freezers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        isSpecial INTEGER DEFAULT 0,
        isLooseOnly INTEGER DEFAULT 0
      )
    `,
    columns: ['id', 'name', 'isSpecial', 'isLooseOnly'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      isSpecial: row.isSpecial === 1,
      isLooseOnly: row.isLooseOnly === 1
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      isSpecial: item.isSpecial ? 1 : 0,
      isLooseOnly: item.isLooseOnly ? 1 : 0
    })
  },
  container_templates: {
    createSql: `
      CREATE TABLE IF NOT EXISTS container_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT NOT NULL,
        imageUrl TEXT,
        createdAt TEXT
      )
    `,
    columns: ['id', 'name', 'icon', 'imageUrl', 'createdAt'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      icon: row.icon || 'Folder',
      imageUrl: row.imageUrl || undefined,
      createdAt: row.createdAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      icon: item.icon || 'Folder',
      imageUrl: item.imageUrl || null,
      createdAt: item.createdAt || new Date().toISOString()
    })
  },
  containers: {
    createSql: `
      CREATE TABLE IF NOT EXISTS containers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        freezerId TEXT,
        templateId TEXT,
        imageUrl TEXT,
        deleteOnEmpty INTEGER DEFAULT 0,
        icon TEXT,
        isBox INTEGER DEFAULT 0,
        color TEXT,
        isArchived INTEGER DEFAULT 0
      )
    `,
    columns: ['id', 'name', 'freezerId', 'templateId', 'imageUrl', 'deleteOnEmpty', 'icon', 'isBox', 'color', 'isArchived'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      freezerId: row.freezerId || undefined,
      templateId: row.templateId || undefined,
      imageUrl: row.imageUrl || undefined,
      deleteOnEmpty: row.deleteOnEmpty === 1,
      icon: row.icon || 'Folder',
      isBox: row.isBox === 1,
      color: row.color || undefined,
      isArchived: row.isArchived === 1
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      freezerId: item.freezerId || null,
      templateId: item.templateId || null,
      imageUrl: item.imageUrl || null,
      deleteOnEmpty: item.deleteOnEmpty ? 1 : 0,
      icon: item.icon || 'Folder',
      isBox: item.isBox ? 1 : 0,
      color: item.color || null,
      isArchived: item.isArchived ? 1 : 0
    })
  },
  products: {
    createSql: `
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        primaryCategory TEXT NOT NULL,
        subCategory TEXT NOT NULL,
        primalId TEXT,
        imageUrl TEXT,
        productNumbers TEXT,
        listThresholds TEXT,
        defaultTagIds TEXT,
        listControlSources TEXT,
        barcode TEXT,
        isArchived INTEGER DEFAULT 0,
        salePrice REAL DEFAULT 0,
        salePriceUnit TEXT DEFAULT 'lb'
      )
    `,
    columns: ['id', 'name', 'primaryCategory', 'subCategory', 'primalId', 'imageUrl', 'productNumbers', 'listThresholds', 'defaultTagIds', 'listControlSources', 'barcode', 'isArchived', 'salePrice', 'salePriceUnit'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      primaryCategory: row.primaryCategory,
      subCategory: row.subCategory,
      primalId: row.primalId || undefined,
      imageUrl: row.imageUrl || undefined,
      productNumbers: row.productNumbers ? JSON.parse(row.productNumbers) : [],
      barcode: row.barcode || undefined,
      listThresholds: row.listThresholds ? JSON.parse(row.listThresholds) : {},
      defaultTagIds: row.defaultTagIds ? JSON.parse(row.defaultTagIds) : [],
      listControlSources: row.listControlSources ? JSON.parse(row.listControlSources) : {},
      isArchived: row.isArchived === 1 || row.isArchived === true || row.isArchived === '1' ? true : false,
      salePrice: row.salePrice !== undefined && row.salePrice !== null ? Number(row.salePrice) : 0,
      salePriceUnit: row.salePriceUnit || 'lb'
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      primaryCategory: item.primaryCategory,
      subCategory: item.subCategory,
      primalId: item.primalId || null,
      imageUrl: item.imageUrl || null,
      productNumbers: item.productNumbers ? JSON.stringify(item.productNumbers) : null,
      barcode: item.barcode || null,
      listThresholds: item.listThresholds ? JSON.stringify(item.listThresholds) : null,
      defaultTagIds: item.defaultTagIds ? JSON.stringify(item.defaultTagIds) : null,
      listControlSources: item.listControlSources ? JSON.stringify(item.listControlSources) : null,
      isArchived: item.isArchived ? 1 : 0,
      salePrice: item.salePrice !== undefined && item.salePrice !== null ? Number(item.salePrice) : 0,
      salePriceUnit: item.salePriceUnit || 'lb'
    })
  },
  categories: {
    createSql: `
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        parentPrimary TEXT,
        icon TEXT
      )
    `,
    columns: ['id', 'name', 'type', 'parentPrimary', 'icon'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      parentPrimary: row.parentPrimary || undefined,
      icon: row.icon || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      type: item.type,
      parentPrimary: item.parentPrimary || null,
      icon: item.icon || null
    })
  },
  species_primals: {
    createSql: `
      CREATE TABLE IF NOT EXISTS species_primals (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        parentSpeciesId TEXT,
        icon TEXT,
        description TEXT,
        sortOrder INTEGER DEFAULT 0
      )
    `,
    columns: ['id', 'name', 'type', 'parentSpeciesId', 'icon', 'description', 'sortOrder'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      type: row.type === 'primal' ? 'primal' : 'species',
      parentSpeciesId: row.parentSpeciesId || undefined,
      icon: row.icon || undefined,
      description: row.description || undefined,
      sortOrder: row.sortOrder !== undefined && row.sortOrder !== null ? Number(row.sortOrder) : 0
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: String(item.name || '').trim(),
      type: item.type === 'primal' ? 'primal' : 'species',
      parentSpeciesId: item.type === 'primal' ? (item.parentSpeciesId || null) : null,
      icon: item.icon || null,
      description: item.description || null,
      sortOrder: typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder) ? item.sortOrder : 0
    })
  },
  meat_cuts: {
    createSql: `
      CREATE TABLE IF NOT EXISTS meat_cuts (
        id TEXT PRIMARY KEY,
        productId TEXT,
        quantity REAL,
        containerId TEXT,
        notes TEXT,
        tagIds TEXT,
        originalCutName TEXT,
        wrongLabel TEXT
      )
    `,
    columns: [
      'id', 'productId', 'quantity', 'containerId', 'notes', 'tagIds', 'originalCutName', 'wrongLabel'
    ],
    fromDb: (row: any) => {
      const wrongLabelVal = (row.wrongLabel && String(row.wrongLabel).trim().length > 0) ? String(row.wrongLabel).trim() : undefined;
      const isWrong = Boolean(wrongLabelVal);
      return {
        id: row.id,
        productId: row.productId,
        quantity: row.quantity ?? 0,
        containerId: row.containerId || '',
        notes: row.notes || undefined,
        tagIds: row.tagIds ? JSON.parse(row.tagIds) : [],
        originalCutName: row.originalCutName || undefined,
        wrongLabel: wrongLabelVal,
        isWrongLabel: isWrong || undefined
      };
    },
    toDb: (item: any) => ({
      id: item.id,
      productId: item.productId,
      quantity: item.quantity,
      containerId: item.containerId,
      notes: item.notes || null,
      tagIds: item.tagIds ? JSON.stringify(item.tagIds) : null,
      originalCutName: item.originalCutName || null,
      wrongLabel: (item.wrongLabel && typeof item.wrongLabel === 'string' && item.wrongLabel.trim()) ? item.wrongLabel.trim() : null
    })
  },
  history: {
    createSql: `
      CREATE TABLE IF NOT EXISTS history (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        description TEXT NOT NULL,
        targetId TEXT NOT NULL,
        user TEXT,
        clientDevice TEXT,
        clientInfo TEXT,
        undoData TEXT,
        scope TEXT,
        details TEXT
      )
    `,
    columns: ['id', 'timestamp', 'description', 'targetId', 'user', 'clientDevice', 'clientInfo', 'undoData', 'scope', 'details'],
    fromDb: (row: any) => {
      let parsedUndoData: any = undefined;
      if (row.undoData) {
        if (typeof row.undoData === 'string') {
          try { parsedUndoData = JSON.parse(row.undoData); } catch { parsedUndoData = undefined; }
        } else {
          parsedUndoData = row.undoData;
        }
      }
      let parsedDetails: any = undefined;
      if (row.details) {
        if (typeof row.details === 'string') {
          try { parsedDetails = JSON.parse(row.details); } catch { parsedDetails = undefined; }
        } else {
          parsedDetails = row.details;
        }
      }
      return {
        id: row.id,
        timestamp: row.timestamp,
        description: row.description,
        targetId: row.targetId,
        user: row.user || undefined,
        clientDevice: row.clientDevice || undefined,
        clientInfo: row.clientInfo || undefined,
        undoData: parsedUndoData,
        scope: row.scope || undefined,
        details: parsedDetails
      };
    },
    toDb: (item: any) => ({
      id: item.id,
      timestamp: item.timestamp,
      description: item.description,
      targetId: item.targetId,
      user: item.user || null,
      clientDevice: item.clientDevice || null,
      clientInfo: item.clientInfo || null,
      undoData: item.undoData ? JSON.stringify(item.undoData) : null,
      scope: item.scope || null,
      details: item.details ? JSON.stringify(item.details) : null
    })
  },
  
  
  pallets: {
    createSql: `
      CREATE TABLE IF NOT EXISTS pallets (
        id TEXT PRIMARY KEY,
        name TEXT,
        notes TEXT,
        storageLocationId TEXT,
        tagIds TEXT,
        isArchived INTEGER DEFAULT 0
      )
    `,
    columns: ['id', 'name', 'notes', 'storageLocationId', 'tagIds', 'isArchived'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      notes: row.notes || undefined,
      storageLocationId: row.storageLocationId || undefined,
      tagIds: row.tagIds ? JSON.parse(row.tagIds) : undefined,
      isArchived: row.isArchived === 1
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      notes: item.notes || null,
      storageLocationId: item.storageLocationId || null,
      tagIds: item.tagIds ? JSON.stringify(item.tagIds) : null,
      isArchived: item.isArchived ? 1 : 0
    })
  },
  boxes: {
    createSql: `
      CREATE TABLE IF NOT EXISTS boxes (
        id TEXT PRIMARY KEY,
        name TEXT,
        palletId TEXT,
        notes TEXT,
        tagIds TEXT,
        isArchived INTEGER DEFAULT 0
      )
    `,
    columns: ['id', 'name', 'palletId', 'notes', 'tagIds', 'isArchived'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      palletId: row.palletId || undefined,
      notes: row.notes || undefined,
      tagIds: row.tagIds ? JSON.parse(row.tagIds) : undefined,
      isArchived: row.isArchived === 1
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      palletId: item.palletId || null,
      notes: item.notes || null,
      tagIds: item.tagIds ? JSON.stringify(item.tagIds) : null,
      isArchived: item.isArchived ? 1 : 0
    })
  },
  off_site_entries: {
    createSql: `
      CREATE TABLE IF NOT EXISTS off_site_entries (
        id TEXT PRIMARY KEY,
        serial TEXT,
        productId TEXT,
        originalCutName TEXT,
        wrongLabel TEXT,
        packDate TEXT,
        lot TEXT,
        pieces INTEGER,
        netWeight REAL,
        box TEXT,
        notes TEXT,
        tagIds TEXT,
        orderId TEXT,
        archived INTEGER DEFAULT 0,
        staged INTEGER DEFAULT 0
      )
    `,
    columns: [
      'id', 'serial', 'productId', 'originalCutName', 'wrongLabel',
      'packDate', 'lot', 'pieces', 'netWeight', 'box',
      'notes', 'tagIds', 'orderId', 'archived', 'staged'
    ],
    fromDb: (row: any) => {
      const wrongLabelVal = (row.wrongLabel && String(row.wrongLabel).trim().length > 0) ? String(row.wrongLabel).trim() : undefined;
      const isWrong = Boolean(wrongLabelVal);
      return {
        id: row.id,
        serial: row.serial || '',
        productId: row.productId || undefined,
        originalCutName: row.originalCutName || '',
        wrongLabel: wrongLabelVal,
        isWrongLabel: isWrong,
        packDate: row.packDate || undefined,
        lot: row.lot || undefined,
        pieces: row.pieces || 0,
        netWeight: row.netWeight || 0,
        box: row.box || undefined,
        notes: row.notes || undefined,
        tagIds: row.tagIds ? JSON.parse(row.tagIds) : [],
        orderId: row.orderId || undefined,
        archived: row.archived === 1,
        staged: row.staged === 1
      };
    },
    toDb: (item: any) => ({
      id: item.id,
      serial: item.serial || null,
      productId: item.productId || null,
      originalCutName: item.originalCutName || null,
      wrongLabel: (item.wrongLabel && typeof item.wrongLabel === 'string' && item.wrongLabel.trim()) ? item.wrongLabel.trim() : null,
      packDate: item.packDate || null,
      lot: item.lot || null,
      pieces: item.pieces || 0,
      netWeight: item.netWeight || 0,
      box: item.box || null,
      notes: item.notes || null,
      tagIds: Array.isArray(item.tagIds) ? JSON.stringify(item.tagIds) : null,
      orderId: item.orderId || null,
      archived: item.archived ? 1 : 0,
      staged: item.staged ? 1 : 0
    })
  },
  custom_lists: {
    createSql: `
      CREATE TABLE IF NOT EXISTS custom_lists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        allowNotes INTEGER DEFAULT 1,
        isInventoryControlled INTEGER DEFAULT 0,
        controlType TEXT,
        controlCondition TEXT,
        items TEXT,
        notificationEnabled INTEGER DEFAULT 0,
        notificationType TEXT DEFAULT 'all_items',
        notificationChannelIds TEXT,
        notificationRecipientOverride TEXT,
        notificationDailyDigestMode TEXT,
        notificationDigestChannelIds TEXT,
        notificationCustomSchedule TEXT,
        notificationImmediate TEXT,
        lastNotifiedAt TEXT
      )
    `,
    columns: [
      'id',
      'name',
      'description',
      'allowNotes',
      'isInventoryControlled',
      'controlType',
      'controlCondition',
      'items',
      'notificationEnabled',
      'notificationType',
      'notificationChannelIds',
      'notificationRecipientOverride',
      'notificationDailyDigestMode',
      'notificationDigestChannelIds',
      'notificationCustomSchedule',
      'notificationImmediate',
      'lastNotifiedAt'
    ],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      description: row.description || '',
      allowNotes: row.allowNotes === 1,
      isInventoryControlled: row.isInventoryControlled === 1,
      controlType: row.controlType || undefined,
      controlCondition: row.controlCondition || undefined,
      items: row.items ? JSON.parse(row.items) : [],
      notificationEnabled: row.notificationEnabled === 1,
      notificationType: row.notificationType || 'all_items',
      notificationChannelIds: row.notificationChannelIds ? JSON.parse(row.notificationChannelIds) : [],
      notificationRecipientOverride: row.notificationRecipientOverride || undefined,
      notificationDailyDigestMode: row.notificationDailyDigestMode || undefined,
      notificationDigestChannelIds: row.notificationDigestChannelIds ? JSON.parse(row.notificationDigestChannelIds) : undefined,
      notificationCustomSchedule: row.notificationCustomSchedule ? JSON.parse(row.notificationCustomSchedule) : undefined,
      notificationImmediate: row.notificationImmediate ? JSON.parse(row.notificationImmediate) : undefined,
      lastNotifiedAt: row.lastNotifiedAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      description: item.description || '',
      allowNotes: item.allowNotes ? 1 : 0,
      isInventoryControlled: item.isInventoryControlled ? 1 : 0,
      controlType: item.controlType || null,
      controlCondition: item.controlCondition || null,
      items: item.items ? JSON.stringify(item.items) : null,
      notificationEnabled: item.notificationEnabled ? 1 : 0,
      notificationType: item.notificationType || 'all_items',
      notificationChannelIds: Array.isArray(item.notificationChannelIds) ? JSON.stringify(item.notificationChannelIds) : null,
      notificationRecipientOverride: item.notificationRecipientOverride || null,
      notificationDailyDigestMode: item.notificationDailyDigestMode || null,
      notificationDigestChannelIds: Array.isArray(item.notificationDigestChannelIds) ? JSON.stringify(item.notificationDigestChannelIds) : null,
      notificationCustomSchedule: item.notificationCustomSchedule ? JSON.stringify(item.notificationCustomSchedule) : null,
      notificationImmediate: item.notificationImmediate ? JSON.stringify(item.notificationImmediate) : null,
      lastNotifiedAt: item.lastNotifiedAt || null
    })
  },
  notification_channels: {
    createSql: `
      CREATE TABLE IF NOT EXISTS notification_channels (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        enabled INTEGER DEFAULT 1,
        config TEXT,
        createdAt TEXT,
        updatedAt TEXT,
        lastTestedAt TEXT,
        lastTestStatus TEXT
      )
    `,
    columns: ['id', 'name', 'type', 'enabled', 'config', 'createdAt', 'updatedAt', 'lastTestedAt', 'lastTestStatus'],
    fromDb: (row: any) => normalizeNotificationChannel({
      id: row.id,
      name: row.name,
      type: row.type,
      enabled: row.enabled === 1 || row.enabled === true,
      config: row.config ? JSON.parse(row.config) : {},
      createdAt: row.createdAt || undefined,
      updatedAt: row.updatedAt || undefined,
      lastTestedAt: row.lastTestedAt || undefined,
      lastTestStatus: row.lastTestStatus || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name || 'Notification Channel',
      type: item.type || 'in_app',
      enabled: item.enabled === false || item.enabled === 0 ? 0 : 1,
      config: item.config ? JSON.stringify(item.config) : '{}',
      createdAt: item.createdAt || null,
      updatedAt: item.updatedAt || null,
      lastTestedAt: item.lastTestedAt || null,
      lastTestStatus: item.lastTestStatus || null
    })
  },
  notification_settings: {
    createSql: `
      CREATE TABLE IF NOT EXISTS notification_settings (
        id TEXT PRIMARY KEY,
        digestEnabled INTEGER DEFAULT 0,
        digestMode TEXT DEFAULT 'combined',
        digestTime TEXT DEFAULT '20:00',
        timezone TEXT DEFAULT 'America/New_York',
        method TEXT DEFAULT 'in_app',
        defaultChannelIds TEXT,
        systemRoutes TEXT,
        smtpHost TEXT,
        smtpPort INTEGER DEFAULT 587,
        smtpUser TEXT,
        smtpPass TEXT,
        smtpFrom TEXT,
        smtpTo TEXT,
        smtpSecure INTEGER DEFAULT 0,
        webhookUrl TEXT,
        haNotifyService TEXT DEFAULT 'notify.notify',
        haUrl TEXT,
        haToken TEXT,
        lastDigestSentAt TEXT
      )
    `,
    columns: [
      'id', 'digestEnabled', 'digestMode', 'digestTime', 'timezone', 'method',
      'defaultChannelIds', 'systemRoutes',
      'smtpHost', 'smtpPort', 'smtpUser', 'smtpPass', 'smtpFrom',
      'smtpTo', 'smtpSecure', 'webhookUrl', 'haNotifyService', 'haUrl', 'haToken', 'lastDigestSentAt'
    ],
    fromDb: (row: any) => ({
      id: row.id,
      digestEnabled: row.digestEnabled === 1,
      digestMode: row.digestMode || 'combined',
      digestTime: row.digestTime || '20:00',
      timezone: row.timezone || 'America/New_York',
      method: row.method || 'in_app',
      defaultChannelIds: row.defaultChannelIds ? JSON.parse(row.defaultChannelIds) : [],
      systemRoutes: row.systemRoutes ? JSON.parse(row.systemRoutes) : { pinResetChannelIds: [], systemAlertChannelIds: [] },
      smtpHost: row.smtpHost || '',
      smtpPort: row.smtpPort || 587,
      smtpUser: row.smtpUser || '',
      smtpPass: row.smtpPass || '',
      smtpFrom: row.smtpFrom || '',
      smtpTo: row.smtpTo || '',
      smtpSecure: row.smtpSecure === 1,
      webhookUrl: row.webhookUrl || '',
      haNotifyService: row.haNotifyService || 'notify.notify',
      haUrl: row.haUrl || '',
      haToken: row.haToken || '',
      lastDigestSentAt: row.lastDigestSentAt || ''
    }),
    toDb: (item: any) => ({
      id: item.id || 'global',
      digestEnabled: item.digestEnabled ? 1 : 0,
      digestMode: item.digestMode || 'combined',
      digestTime: item.digestTime || '20:00',
      timezone: item.timezone || 'America/New_York',
      method: item.method || 'in_app',
      defaultChannelIds: Array.isArray(item.defaultChannelIds) ? JSON.stringify(item.defaultChannelIds) : null,
      systemRoutes: item.systemRoutes ? JSON.stringify(item.systemRoutes) : null,
      smtpHost: item.smtpHost || null,
      smtpPort: item.smtpPort || 587,
      smtpUser: item.smtpUser || null,
      smtpPass: item.smtpPass || null,
      smtpFrom: item.smtpFrom || null,
      smtpTo: item.smtpTo || null,
      smtpSecure: item.smtpSecure ? 1 : 0,
      webhookUrl: item.webhookUrl || null,
      haNotifyService: item.haNotifyService || 'notify.notify',
      haUrl: item.haUrl || null,
      haToken: item.haToken || null,
      lastDigestSentAt: item.lastDigestSentAt || null
    })
  },
  notification_logs: {
    createSql: `
      CREATE TABLE IF NOT EXISTS notification_logs (
        id TEXT PRIMARY KEY,
        sentAt TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        method TEXT NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        channelId TEXT,
        channelName TEXT,
        eventSource TEXT,
        listId TEXT,
        listName TEXT
      )
    `,
    columns: ['id', 'sentAt', 'title', 'message', 'method', 'status', 'error', 'channelId', 'channelName', 'eventSource', 'listId', 'listName'],
    fromDb: (row: any) => ({
      id: row.id,
      sentAt: row.sentAt,
      title: row.title,
      message: row.message,
      method: row.method,
      status: row.status,
      error: row.error || undefined,
      channelId: row.channelId || undefined,
      channelName: row.channelName || undefined,
      eventSource: row.eventSource || undefined,
      listId: row.listId || undefined,
      listName: row.listName || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      sentAt: item.sentAt,
      title: item.title,
      message: item.message,
      method: item.method,
      status: item.status,
      error: item.error || null,
      channelId: item.channelId || null,
      channelName: item.channelName || null,
      eventSource: item.eventSource || null,
      listId: item.listId || null,
      listName: item.listName || null
    })
  },
  tags: {
    createSql: `
      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        color TEXT,
        textColor TEXT,
        excludeFromDisplayRestock INTEGER DEFAULT 0,
        prioritizeItem INTEGER DEFAULT 0
      )
    `,
    columns: ['id', 'name', 'description', 'color', 'textColor', 'excludeFromDisplayRestock', 'prioritizeItem'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      description: row.description || undefined,
      color: row.color || undefined,
      textColor: row.textColor || undefined,
      excludeFromDisplayRestock: row.excludeFromDisplayRestock === 1 || row.excludeFromDisplayRestock === true,
      prioritizeItem: row.prioritizeItem === 1 || row.prioritizeItem === true
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      description: item.description || null,
      color: item.color || null,
      textColor: item.textColor || null,
      excludeFromDisplayRestock: item.excludeFromDisplayRestock ? 1 : 0,
      prioritizeItem: item.prioritizeItem ? 1 : 0
    })
  },
  locations: {
    createSql: `
      CREATE TABLE IF NOT EXISTS locations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        address TEXT,
        contact TEXT,
        notes TEXT,
        isHome INTEGER DEFAULT 0,
        type TEXT NOT NULL,
        hasPallets INTEGER DEFAULT 0
      )
    `,
    columns: ['id', 'name', 'address', 'contact', 'notes', 'isHome', 'type', 'hasPallets'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      address: row.address || undefined,
      contact: row.contact || undefined,
      notes: row.notes || undefined,
      isHome: row.isHome === 1,
      type: row.type,
      hasPallets: row.hasPallets === 1
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      address: item.address || null,
      contact: item.contact || null,
      notes: item.notes || null,
      isHome: item.isHome ? 1 : 0,
      type: item.type,
      hasPallets: item.hasPallets ? 1 : 0
    })
  },
  movement_orders: {
    createSql: `
      CREATE TABLE IF NOT EXISTS movement_orders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        date TEXT NOT NULL,
        status TEXT NOT NULL,
        palletsInPlay TEXT,
        locationsInPlay TEXT,
        targetDestinations TEXT,
        moves TEXT,
        executedAt TEXT,
        originalEntries TEXT,
        pickedBoxIds TEXT,
        deliveredBoxIds TEXT,
        pickedItemIds TEXT,
        deliveredItemIds TEXT,
        flags TEXT,
        confirmedPallets TEXT,
        confirmedMoveEntryIds TEXT
      )
    `,
    columns: [
      'id', 'name', 'description', 'date', 'status', 'palletsInPlay', 'locationsInPlay',
      'targetDestinations', 'moves', 'executedAt', 'originalEntries', 'pickedBoxIds',
      'deliveredBoxIds', 'pickedItemIds', 'deliveredItemIds', 'flags',
      'confirmedPallets', 'confirmedMoveEntryIds'
    ],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      description: row.description || undefined,
      date: row.date,
      status: row.status,
      palletsInPlay: row.palletsInPlay ? JSON.parse(row.palletsInPlay) : [],
      locationsInPlay: row.locationsInPlay ? JSON.parse(row.locationsInPlay) : [],
      targetDestinations: row.targetDestinations ? JSON.parse(row.targetDestinations) : undefined,
      moves: row.moves ? JSON.parse(row.moves) : [],
      executedAt: row.executedAt || undefined,
      originalEntries: row.originalEntries ? JSON.parse(row.originalEntries) : undefined,
      pickedBoxIds: row.pickedBoxIds ? JSON.parse(row.pickedBoxIds) : [],
      deliveredBoxIds: row.deliveredBoxIds ? JSON.parse(row.deliveredBoxIds) : [],
      pickedItemIds: row.pickedItemIds ? JSON.parse(row.pickedItemIds) : [],
      deliveredItemIds: row.deliveredItemIds ? JSON.parse(row.deliveredItemIds) : [],
      flags: row.flags ? JSON.parse(row.flags) : {},
      confirmedPallets: row.confirmedPallets ? JSON.parse(row.confirmedPallets) : [],
      confirmedMoveEntryIds: row.confirmedMoveEntryIds ? JSON.parse(row.confirmedMoveEntryIds) : []
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      description: item.description || null,
      date: item.date,
      status: item.status,
      palletsInPlay: item.palletsInPlay ? JSON.stringify(item.palletsInPlay) : null,
      locationsInPlay: item.locationsInPlay ? JSON.stringify(item.locationsInPlay) : null,
      targetDestinations: item.targetDestinations ? JSON.stringify(item.targetDestinations) : null,
      moves: item.moves ? JSON.stringify(item.moves) : null,
      executedAt: item.executedAt || null,
      originalEntries: item.originalEntries ? JSON.stringify(item.originalEntries) : null,
      pickedBoxIds: item.pickedBoxIds ? JSON.stringify(item.pickedBoxIds) : null,
      deliveredBoxIds: item.deliveredBoxIds ? JSON.stringify(item.deliveredBoxIds) : null,
      pickedItemIds: item.pickedItemIds ? JSON.stringify(item.pickedItemIds) : null,
      deliveredItemIds: item.deliveredItemIds ? JSON.stringify(item.deliveredItemIds) : null,
      flags: item.flags ? JSON.stringify(item.flags) : null,
      confirmedPallets: item.confirmedPallets ? JSON.stringify(item.confirmedPallets) : null,
      confirmedMoveEntryIds: item.confirmedMoveEntryIds ? JSON.stringify(item.confirmedMoveEntryIds) : null
    })
  },
  butcher_orders: {
    columns: ['id', 'orderNumber', 'species', 'speciesId', 'animalCount', 'killDate', 'pickupDate', 'liveWeight', 'hotWeight', 'coldWeight', 'locationId', 'createdAt', 'birthDate', 'notes', 'documents', 'butcherFee', 'weightAnomalies', 'estimatedWeights', 'reviewIgnoredFields', 'tagIds', 'auditClosed', 'auditClosedAt', 'useCustomLabels', 'labelTypeId', 'labelPackagesCount', 'labelWasteCount', 'labelTotalDeducted'],
    createSql: `CREATE TABLE IF NOT EXISTS butcher_orders (
      id TEXT PRIMARY KEY,
      orderNumber TEXT NOT NULL,
      species TEXT NOT NULL,
      speciesId TEXT,
      animalCount INTEGER,
      killDate TEXT NOT NULL,
      pickupDate TEXT,
      liveWeight REAL NOT NULL,
      hotWeight REAL NOT NULL,
      coldWeight REAL NOT NULL,
      locationId TEXT,
      createdAt INTEGER NOT NULL,
      birthDate TEXT,
      notes TEXT,
      documents TEXT,
      butcherFee REAL DEFAULT 0,
      weightAnomalies TEXT,
      estimatedWeights TEXT,
      reviewIgnoredFields TEXT,
      tagIds TEXT,
      auditClosed INTEGER DEFAULT 0,
      auditClosedAt TEXT,
      useCustomLabels INTEGER DEFAULT 0,
      labelTypeId TEXT,
      labelPackagesCount INTEGER,
      labelWasteCount INTEGER,
      labelTotalDeducted INTEGER
    )`,
    fromDb: (row: any) => {
      let documents: any[] = [];
      try { documents = row.documents ? JSON.parse(row.documents) : []; } catch { documents = []; }
      let weightAnomalies: any = undefined;
      try { weightAnomalies = row.weightAnomalies ? JSON.parse(row.weightAnomalies) : undefined; } catch { weightAnomalies = undefined; }
      let estimatedWeights: any = undefined;
      try { estimatedWeights = row.estimatedWeights ? JSON.parse(row.estimatedWeights) : undefined; } catch { estimatedWeights = undefined; }
      let reviewIgnoredFields: string[] | undefined = undefined;
      try { reviewIgnoredFields = row.reviewIgnoredFields ? JSON.parse(row.reviewIgnoredFields) : undefined; } catch { reviewIgnoredFields = undefined; }
      let tagIds: string[] | undefined = undefined;
      try {
        const parsedTags = row.tagIds ? JSON.parse(row.tagIds) : undefined;
        tagIds = Array.isArray(parsedTags) && parsedTags.length > 0 ? parsedTags : undefined;
      } catch {
        tagIds = undefined;
      }
      const auditClosed = row.auditClosed === 1 || row.auditClosed === true ? true : undefined;
      const auditClosedAt = auditClosed && typeof row.auditClosedAt === 'string' && row.auditClosedAt.trim() ? row.auditClosedAt : undefined;
      const useCustomLabels = row.useCustomLabels === 1 || row.useCustomLabels === true ? true : undefined;
      return {
        id: row.id,
        orderNumber: row.orderNumber,
        species: row.species,
        speciesId: row.speciesId || undefined,
        animalCount: row.animalCount,
        killDate: row.killDate || '',
        pickupDate: row.pickupDate || '',
        liveWeight: row.liveWeight,
        hotWeight: row.hotWeight,
        coldWeight: row.coldWeight,
        locationId: row.locationId || undefined,
        createdAt: row.createdAt,
        birthDate: row.birthDate || '',
        notes: row.notes || '',
        documents,
        butcherFee: row.butcherFee !== undefined && row.butcherFee !== null ? row.butcherFee : 0,
        weightAnomalies,
        estimatedWeights,
        reviewIgnoredFields,
        tagIds,
        auditClosed,
        auditClosedAt,
        useCustomLabels,
        labelTypeId: row.labelTypeId || undefined,
        labelPackagesCount: row.labelPackagesCount !== undefined && row.labelPackagesCount !== null ? Number(row.labelPackagesCount) : undefined,
        labelWasteCount: row.labelWasteCount !== undefined && row.labelWasteCount !== null ? Number(row.labelWasteCount) : undefined,
        labelTotalDeducted: row.labelTotalDeducted !== undefined && row.labelTotalDeducted !== null ? Number(row.labelTotalDeducted) : undefined
      };
    },
    toDb: (item: any) => ({
      id: item.id,
      orderNumber: item.orderNumber,
      species: item.species,
      speciesId: item.speciesId || null,
      animalCount: item.animalCount || null,
      killDate: item.killDate || '',
      pickupDate: item.pickupDate || '',
      liveWeight: item.liveWeight,
      hotWeight: item.hotWeight,
      coldWeight: item.coldWeight,
      locationId: item.locationId || null,
      createdAt: item.createdAt,
      birthDate: item.birthDate || '',
      notes: item.notes || '',
      documents: item.documents ? JSON.stringify(item.documents) : null,
      butcherFee: item.butcherFee !== undefined ? item.butcherFee : 0,
      weightAnomalies: item.weightAnomalies && Object.keys(item.weightAnomalies).length > 0 ? JSON.stringify(item.weightAnomalies) : null,
      estimatedWeights: item.estimatedWeights && Object.keys(item.estimatedWeights).length > 0 ? JSON.stringify(item.estimatedWeights) : null,
      reviewIgnoredFields: Array.isArray(item.reviewIgnoredFields) && item.reviewIgnoredFields.length > 0 ? JSON.stringify(item.reviewIgnoredFields) : null,
      tagIds: Array.isArray(item.tagIds) && item.tagIds.length > 0 ? JSON.stringify(item.tagIds) : null,
      auditClosed: item.auditClosed ? 1 : 0,
      auditClosedAt: item.auditClosed && typeof item.auditClosedAt === 'string' && item.auditClosedAt.trim() ? item.auditClosedAt : null,
      useCustomLabels: item.useCustomLabels ? 1 : 0,
      labelTypeId: item.labelTypeId || null,
      labelPackagesCount: item.labelPackagesCount !== undefined && item.labelPackagesCount !== null ? Math.round(Number(item.labelPackagesCount)) : null,
      labelWasteCount: item.labelWasteCount !== undefined && item.labelWasteCount !== null ? Math.round(Number(item.labelWasteCount)) : null,
      labelTotalDeducted: item.labelTotalDeducted !== undefined && item.labelTotalDeducted !== null ? Math.round(Number(item.labelTotalDeducted)) : null
    })
  },
  app_config: {
    primaryKey: 'key',
    createSql: `
      CREATE TABLE IF NOT EXISTS app_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updatedAt TEXT
      )
    `,
    columns: ['key', 'value', 'updatedAt'],
    fromDb: (row: any) => ({
      key: row.key,
      value: row.value,
      updatedAt: row.updatedAt
    }),
    toDb: (item: any) => ({
      key: item.key,
      value: item.value,
      updatedAt: item.updatedAt || new Date().toISOString()
    })
  },
  pwa_devices: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS pwa_devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        operator TEXT,
        userId TEXT,
        deviceType TEXT,
        clientDevice TEXT,
        clientInfo TEXT,
        isPwa INTEGER DEFAULT 0,
        firstSeen TEXT NOT NULL,
        lastSeen TEXT NOT NULL,
        lastIp TEXT,
        userAgent TEXT,
        status TEXT DEFAULT 'authorized',
        autoUpdateCache INTEGER DEFAULT 1,
        notes TEXT
      )
    `,
    columns: ['id', 'name', 'operator', 'userId', 'deviceType', 'clientDevice', 'clientInfo', 'isPwa', 'firstSeen', 'lastSeen', 'lastIp', 'userAgent', 'status', 'autoUpdateCache', 'notes'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      operator: row.operator || '',
      userId: row.userId || undefined,
      deviceType: row.deviceType || '',
      clientDevice: row.clientDevice || '',
      clientInfo: row.clientInfo || '',
      isPwa: Boolean(row.isPwa),
      firstSeen: row.firstSeen,
      lastSeen: row.lastSeen,
      lastIp: row.lastIp || '',
      userAgent: row.userAgent || '',
      status: row.status || 'authorized',
      autoUpdateCache: row.autoUpdateCache === undefined || row.autoUpdateCache === null ? true : Boolean(row.autoUpdateCache),
      notes: row.notes || ''
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name || 'Unnamed Device',
      operator: item.operator || null,
      userId: item.userId || null,
      deviceType: item.deviceType || null,
      clientDevice: item.clientDevice || null,
      clientInfo: item.clientInfo || null,
      isPwa: item.isPwa ? 1 : 0,
      firstSeen: item.firstSeen || new Date().toISOString(),
      lastSeen: item.lastSeen || new Date().toISOString(),
      lastIp: item.lastIp || null,
      userAgent: item.userAgent || null,
      status: item.status || 'authorized',
      autoUpdateCache: item.autoUpdateCache === undefined || item.autoUpdateCache === null ? 1 : (item.autoUpdateCache ? 1 : 0),
      notes: item.notes || null
    })
  },
  undo_sql_journal: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS undo_sql_journal (
        id TEXT PRIMARY KEY,
        historyId TEXT NOT NULL,
        description TEXT,
        inverseOps TEXT NOT NULL,
        createdAt TEXT NOT NULL
      )
    `,
    columns: ['id', 'historyId', 'description', 'inverseOps', 'createdAt'],
    fromDb: (row: any) => ({
      id: row.id,
      historyId: row.historyId,
      description: row.description || '',
      inverseOps: row.inverseOps,
      createdAt: row.createdAt
    }),
    toDb: (item: any) => ({
      id: item.id,
      historyId: item.historyId,
      description: item.description || null,
      inverseOps: typeof item.inverseOps === 'string' ? item.inverseOps : JSON.stringify(item.inverseOps),
      createdAt: item.createdAt || new Date().toISOString()
    })
  },
  voice_dictionary: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS voice_dictionary (
        id TEXT PRIMARY KEY,
        spokenPhrase TEXT NOT NULL,
        targetType TEXT NOT NULL,
        targetId TEXT,
        replacementText TEXT,
        bundleItems TEXT,
        notes TEXT,
        createdAt TEXT
      )
    `,
    columns: ['id', 'spokenPhrase', 'targetType', 'targetId', 'replacementText', 'bundleItems', 'notes', 'createdAt'],
    fromDb: (row: any) => {
      let bundleItems: Array<{ productId: string; quantity: number }> | undefined = undefined;
      if (row.bundleItems) {
        try {
          const parsed = typeof row.bundleItems === 'string' ? JSON.parse(row.bundleItems) : row.bundleItems;
          if (Array.isArray(parsed)) {
            bundleItems = parsed
              .filter((bi: any) => bi && bi.productId)
              .map((bi: any) => ({
                productId: String(bi.productId).trim(),
                quantity: Math.max(1, Math.round(Number(bi.quantity) || 1))
              }));
          }
        } catch {
          bundleItems = [];
        }
      }
      return {
        id: row.id,
        spokenPhrase: row.spokenPhrase,
        targetType: row.targetType || 'phrase',
        targetId: row.targetId || undefined,
        replacementText: row.replacementText || undefined,
        bundleItems,
        notes: row.notes || '',
        createdAt: row.createdAt || undefined
      };
    },
    toDb: (item: any) => ({
      id: item.id,
      spokenPhrase: String(item.spokenPhrase || '').trim(),
      targetType: item.targetType || 'phrase',
      targetId: item.targetId || null,
      replacementText: item.replacementText !== undefined && item.replacementText !== null ? String(item.replacementText) : null,
      bundleItems: Array.isArray(item.bundleItems) && item.bundleItems.length > 0 ? JSON.stringify(item.bundleItems) : null,
      notes: item.notes || null,
      createdAt: item.createdAt || new Date().toISOString()
    })
  },
  label_types: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS label_types (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        rollSize INTEGER NOT NULL DEFAULT 1000,
        supplier TEXT,
        sku TEXT,
        color TEXT,
        notes TEXT,
        globalLowStockThreshold INTEGER,
        homeLowStockThreshold INTEGER,
        restockListId TEXT,
        homeRestockListId TEXT,
        autoRemoveFromList INTEGER DEFAULT 1,
        isArchived INTEGER DEFAULT 0,
        createdAt TEXT,
        updatedAt TEXT
      )
    `,
    columns: [
      'id', 'name', 'rollSize', 'supplier', 'sku', 'color', 'notes',
      'globalLowStockThreshold', 'homeLowStockThreshold', 'restockListId',
      'homeRestockListId', 'autoRemoveFromList', 'isArchived', 'createdAt', 'updatedAt'
    ],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      rollSize: Math.max(1, Math.round(Number(row.rollSize) || 1000)),
      supplier: row.supplier || undefined,
      sku: row.sku || undefined,
      color: row.color || '#06b6d4',
      notes: row.notes || undefined,
      globalLowStockThreshold: row.globalLowStockThreshold !== undefined && row.globalLowStockThreshold !== null ? Number(row.globalLowStockThreshold) : undefined,
      homeLowStockThreshold: row.homeLowStockThreshold !== undefined && row.homeLowStockThreshold !== null ? Number(row.homeLowStockThreshold) : undefined,
      restockListId: row.restockListId || undefined,
      homeRestockListId: row.homeRestockListId || undefined,
      autoRemoveFromList: row.autoRemoveFromList === undefined || row.autoRemoveFromList === null ? true : Boolean(row.autoRemoveFromList),
      isArchived: row.isArchived === 1 || row.isArchived === true,
      createdAt: row.createdAt || undefined,
      updatedAt: row.updatedAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: String(item.name || '').trim(),
      rollSize: Math.max(1, Math.round(Number(item.rollSize) || 1000)),
      supplier: item.supplier || null,
      sku: item.sku || null,
      color: item.color || '#06b6d4',
      notes: item.notes || null,
      globalLowStockThreshold: item.globalLowStockThreshold !== undefined && item.globalLowStockThreshold !== null ? Math.round(Number(item.globalLowStockThreshold)) : null,
      homeLowStockThreshold: item.homeLowStockThreshold !== undefined && item.homeLowStockThreshold !== null ? Math.round(Number(item.homeLowStockThreshold)) : null,
      restockListId: item.restockListId || null,
      homeRestockListId: item.homeRestockListId || null,
      autoRemoveFromList: item.autoRemoveFromList === false || item.autoRemoveFromList === 0 ? 0 : 1,
      isArchived: item.isArchived ? 1 : 0,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString()
    })
  },
  label_processor_configs: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS label_processor_configs (
        id TEXT PRIMARY KEY,
        labelTypeId TEXT NOT NULL,
        locationId TEXT NOT NULL,
        wasteMode TEXT NOT NULL DEFAULT 'percentage',
        wasteValue REAL NOT NULL DEFAULT 0,
        lowStockThreshold INTEGER,
        restockListId TEXT,
        autoRemoveFromList INTEGER DEFAULT 1,
        notes TEXT,
        updatedAt TEXT
      )
    `,
    columns: [
      'id', 'labelTypeId', 'locationId', 'wasteMode', 'wasteValue',
      'lowStockThreshold', 'restockListId', 'autoRemoveFromList', 'notes', 'updatedAt'
    ],
    fromDb: (row: any) => ({
      id: row.id,
      labelTypeId: row.labelTypeId,
      locationId: row.locationId,
      wasteMode: row.wasteMode === 'fixed' ? 'fixed' : 'percentage',
      wasteValue: Number.isFinite(Number(row.wasteValue)) ? Number(row.wasteValue) : 0,
      lowStockThreshold: row.lowStockThreshold !== undefined && row.lowStockThreshold !== null ? Number(row.lowStockThreshold) : undefined,
      restockListId: row.restockListId || undefined,
      autoRemoveFromList: row.autoRemoveFromList === undefined || row.autoRemoveFromList === null ? true : Boolean(row.autoRemoveFromList),
      notes: row.notes || undefined,
      updatedAt: row.updatedAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      labelTypeId: item.labelTypeId,
      locationId: item.locationId,
      wasteMode: item.wasteMode === 'fixed' ? 'fixed' : 'percentage',
      wasteValue: Number.isFinite(Number(item.wasteValue)) ? Number(item.wasteValue) : 0,
      lowStockThreshold: item.lowStockThreshold !== undefined && item.lowStockThreshold !== null ? Math.round(Number(item.lowStockThreshold)) : null,
      restockListId: item.restockListId || null,
      autoRemoveFromList: item.autoRemoveFromList === false || item.autoRemoveFromList === 0 ? 0 : 1,
      notes: item.notes || null,
      updatedAt: item.updatedAt || new Date().toISOString()
    })
  },
  label_defaults: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS label_defaults (
        id TEXT PRIMARY KEY,
        locationId TEXT NOT NULL,
        speciesId TEXT,
        useCustomLabels INTEGER DEFAULT 1,
        labelTypeId TEXT,
        updatedAt TEXT
      )
    `,
    columns: ['id', 'locationId', 'speciesId', 'useCustomLabels', 'labelTypeId', 'updatedAt'],
    fromDb: (row: any) => ({
      id: row.id,
      locationId: row.locationId,
      speciesId: row.speciesId || undefined,
      useCustomLabels: row.useCustomLabels === 1 || row.useCustomLabels === true,
      labelTypeId: row.labelTypeId || undefined,
      updatedAt: row.updatedAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      locationId: item.locationId,
      speciesId: item.speciesId || null,
      useCustomLabels: item.useCustomLabels ? 1 : 0,
      labelTypeId: item.labelTypeId || null,
      updatedAt: item.updatedAt || new Date().toISOString()
    })
  },
  label_balances: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS label_balances (
        id TEXT PRIMARY KEY,
        labelTypeId TEXT NOT NULL,
        locationId TEXT NOT NULL,
        quantityLabels INTEGER NOT NULL DEFAULT 0,
        lastReconciledAt TEXT,
        updatedAt TEXT
      )
    `,
    columns: ['id', 'labelTypeId', 'locationId', 'quantityLabels', 'lastReconciledAt', 'updatedAt'],
    fromDb: (row: any) => ({
      id: row.id,
      labelTypeId: row.labelTypeId,
      locationId: row.locationId,
      quantityLabels: Math.round(Number(row.quantityLabels) || 0),
      lastReconciledAt: row.lastReconciledAt || undefined,
      updatedAt: row.updatedAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      labelTypeId: item.labelTypeId,
      locationId: item.locationId,
      quantityLabels: Math.round(Number(item.quantityLabels) || 0),
      lastReconciledAt: item.lastReconciledAt || null,
      updatedAt: item.updatedAt || new Date().toISOString()
    })
  },
  label_transactions: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS label_transactions (
        id TEXT PRIMARY KEY,
        labelTypeId TEXT NOT NULL,
        locationId TEXT NOT NULL,
        counterpartyLocationId TEXT,
        type TEXT NOT NULL,
        quantityDelta INTEGER NOT NULL,
        rollsDelta REAL,
        rollSizeSnapshot INTEGER NOT NULL DEFAULT 1000,
        orderId TEXT,
        packageCount INTEGER,
        wasteCount INTEGER,
        wasteMode TEXT,
        wasteValue REAL,
        balanceAfter INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        createdAt TEXT NOT NULL,
        createdBy TEXT
      )
    `,
    columns: [
      'id', 'labelTypeId', 'locationId', 'counterpartyLocationId', 'type',
      'quantityDelta', 'rollsDelta', 'rollSizeSnapshot', 'orderId',
      'packageCount', 'wasteCount', 'wasteMode', 'wasteValue',
      'balanceAfter', 'notes', 'createdAt', 'createdBy'
    ],
    fromDb: (row: any) => ({
      id: row.id,
      labelTypeId: row.labelTypeId,
      locationId: row.locationId,
      counterpartyLocationId: row.counterpartyLocationId || undefined,
      type: row.type || 'manual_adjustment',
      quantityDelta: Math.round(Number(row.quantityDelta) || 0),
      rollsDelta: row.rollsDelta !== undefined && row.rollsDelta !== null ? Number(row.rollsDelta) : undefined,
      rollSizeSnapshot: Math.max(1, Math.round(Number(row.rollSizeSnapshot) || 1000)),
      orderId: row.orderId || undefined,
      packageCount: row.packageCount !== undefined && row.packageCount !== null ? Number(row.packageCount) : undefined,
      wasteCount: row.wasteCount !== undefined && row.wasteCount !== null ? Number(row.wasteCount) : undefined,
      wasteMode: row.wasteMode === 'fixed' ? 'fixed' : row.wasteMode === 'percentage' ? 'percentage' : undefined,
      wasteValue: row.wasteValue !== undefined && row.wasteValue !== null ? Number(row.wasteValue) : undefined,
      balanceAfter: Math.round(Number(row.balanceAfter) || 0),
      notes: row.notes || undefined,
      createdAt: row.createdAt || new Date().toISOString(),
      createdBy: row.createdBy || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      labelTypeId: item.labelTypeId,
      locationId: item.locationId,
      counterpartyLocationId: item.counterpartyLocationId || null,
      type: item.type || 'manual_adjustment',
      quantityDelta: Math.round(Number(item.quantityDelta) || 0),
      rollsDelta: item.rollsDelta !== undefined && item.rollsDelta !== null ? Number(item.rollsDelta) : null,
      rollSizeSnapshot: Math.max(1, Math.round(Number(item.rollSizeSnapshot) || 1000)),
      orderId: item.orderId || null,
      packageCount: item.packageCount !== undefined && item.packageCount !== null ? Math.round(Number(item.packageCount)) : null,
      wasteCount: item.wasteCount !== undefined && item.wasteCount !== null ? Math.round(Number(item.wasteCount)) : null,
      wasteMode: item.wasteMode || null,
      wasteValue: item.wasteValue !== undefined && item.wasteValue !== null ? Number(item.wasteValue) : null,
      balanceAfter: Math.round(Number(item.balanceAfter) || 0),
      notes: item.notes || null,
      createdAt: item.createdAt || new Date().toISOString(),
      createdBy: item.createdBy || null
    })
  },
  app_users: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS app_users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        pinHash TEXT NOT NULL,
        pinSalt TEXT NOT NULL,
        isActive INTEGER DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        lastLoginAt TEXT
      )
    `,
    columns: ['id', 'name', 'role', 'pinHash', 'pinSalt', 'isActive', 'createdAt', 'updatedAt', 'lastLoginAt'],
    fromDb: (row: any) => ({
      id: row.id,
      name: row.name,
      role: row.role === 'admin' ? 'admin' : 'user',
      pinHash: row.pinHash,
      pinSalt: row.pinSalt,
      isActive: row.isActive === 1 || row.isActive === true,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      lastLoginAt: row.lastLoginAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      name: item.name,
      role: item.role === 'admin' ? 'admin' : 'user',
      pinHash: item.pinHash,
      pinSalt: item.pinSalt,
      isActive: item.isActive === false || item.isActive === 0 ? 0 : 1,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString(),
      lastLoginAt: item.lastLoginAt || null
    })
  },
  user_sessions: {
    primaryKey: 'id',
    createSql: `
      CREATE TABLE IF NOT EXISTS user_sessions (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        tokenHash TEXT NOT NULL UNIQUE,
        deviceId TEXT,
        deviceName TEXT,
        userAgent TEXT,
        ip TEXT,
        createdAt TEXT NOT NULL,
        lastSeenAt TEXT NOT NULL,
        expiresAt TEXT,
        revokedAt TEXT
      )
    `,
    columns: ['id', 'userId', 'tokenHash', 'deviceId', 'deviceName', 'userAgent', 'ip', 'createdAt', 'lastSeenAt', 'expiresAt', 'revokedAt'],
    fromDb: (row: any) => ({
      id: row.id,
      userId: row.userId,
      tokenHash: row.tokenHash,
      deviceId: row.deviceId || undefined,
      deviceName: row.deviceName || undefined,
      userAgent: row.userAgent || undefined,
      ip: row.ip || undefined,
      createdAt: row.createdAt,
      lastSeenAt: row.lastSeenAt,
      expiresAt: row.expiresAt || undefined,
      revokedAt: row.revokedAt || undefined
    }),
    toDb: (item: any) => ({
      id: item.id,
      userId: item.userId,
      tokenHash: item.tokenHash,
      deviceId: item.deviceId || null,
      deviceName: item.deviceName || null,
      userAgent: item.userAgent || null,
      ip: item.ip || null,
      createdAt: item.createdAt || new Date().toISOString(),
      lastSeenAt: item.lastSeenAt || new Date().toISOString(),
      expiresAt: item.expiresAt || null,
      revokedAt: item.revokedAt || null
    })
  }
};


let hasServerBooted = false;

function sanitizeStartupDemoState() {
  if (hasServerBooted) return;
  hasServerBooted = true;
  isDemoMode = false;
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const configData = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      if (configData && configData.isDemoMode) {
        console.warn('[Safety] Resetting persisted isDemoMode flag on server startup to guarantee live database access.');
        configData.isDemoMode = false;
        try {
          fs.writeFileSync(CONFIG_FILE, JSON.stringify(configData, null, 2), 'utf-8');
        } catch (writeErr) {}
      }
    } catch (e) {
      // ignore
    }
  }

  // Also clean up any abandoned demo database files from a previous ungraceful shutdown
  const demoPath = path.join(DATA_DIR, 'inventory_demo.db');
  const demoWal = `${demoPath}-wal`;
  const demoShm = `${demoPath}-shm`;
  try {
    if (fs.existsSync(demoPath)) fs.unlinkSync(demoPath);
    if (fs.existsSync(demoWal)) fs.unlinkSync(demoWal);
    if (fs.existsSync(demoShm)) fs.unlinkSync(demoShm);
  } catch (e) {}
}

function initDatabase() {
  sanitizeStartupDemoState();
  let dbPath = getDatabasePath();

  const tryInit = () => {
    dbPath = getDatabasePath();
    db = new Database(dbPath);
    (global as any).__FREEZER_SQLITE_DB__ = db;
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    
    // 1. Ensure all relational tables exist according to TABLE_SCHEMAS
    for (const table of Object.keys(TABLE_SCHEMAS)) {
      db.prepare(TABLE_SCHEMAS[table].createSql).run();
    }
    ensureAuthSchema(db);

    // Ensure persisted auto_snapshot_config in live database does not keep isDemoMode enabled across server restart
    if (!isDemoMode) {
      try {
        const autoCfg = db.prepare("SELECT value FROM app_config WHERE key = 'auto_snapshot_config'").get() as any;
        if (autoCfg && autoCfg.value) {
          const parsed = JSON.parse(autoCfg.value);
          if (parsed && parsed.isDemoMode) {
            parsed.isDemoMode = false;
            db.prepare("UPDATE app_config SET value = ? WHERE key = 'auto_snapshot_config'").run(JSON.stringify(parsed));
          }
        }
      } catch (e) {}
    }

    // 2. Ensure boxes and pallets tables have the isArchived column
    try {
      const palletCols = db.prepare("PRAGMA table_info(pallets)").all() as any[];
      if (!palletCols.some(col => col.name === 'isArchived')) {
        db.prepare("ALTER TABLE pallets ADD COLUMN isArchived INTEGER DEFAULT 0").run();
      }
    } catch (e) {
      console.error("Error adding isArchived to pallets:", e);
    }

    try {
      const boxCols = db.prepare("PRAGMA table_info(boxes)").all() as any[];
      if (!boxCols.some(col => col.name === 'isArchived')) {
        db.prepare("ALTER TABLE boxes ADD COLUMN isArchived INTEGER DEFAULT 0").run();
      }
    } catch (e) {
      console.error("Error adding isArchived to boxes:", e);
    }

    try {
      const offSiteCols = db.prepare("PRAGMA table_info(off_site_entries)").all() as any[];
      if (!offSiteCols.some(c => c.name === 'tagIds')) {
        console.log("Adding 'tagIds' column to off_site_entries table...");
        db.prepare("ALTER TABLE off_site_entries ADD COLUMN tagIds TEXT").run();
      }
      if (!offSiteCols.some(c => c.name === 'staged')) {
        db.prepare("ALTER TABLE off_site_entries ADD COLUMN staged INTEGER DEFAULT 0").run();
      }
      if (!offSiteCols.some(c => c.name === 'originalCutName')) {
        db.prepare("ALTER TABLE off_site_entries ADD COLUMN originalCutName TEXT").run();
      }
      if (!offSiteCols.some(c => c.name === 'wrongLabel')) {
        console.log("Adding 'wrongLabel' column to off_site_entries table...");
        db.prepare("ALTER TABLE off_site_entries ADD COLUMN wrongLabel TEXT").run();
      }
      if (offSiteCols.some(c => c.name === 'moveTo')) {
        console.log("Dropping deprecated 'moveTo' column from off_site_entries table (stored in movement_orders)...");
        try {
          db.prepare("ALTER TABLE off_site_entries DROP COLUMN moveTo").run();
        } catch (dropErr) {
          console.error("Could not drop moveTo column from off_site_entries table:", dropErr);
        }
      }
    } catch (e) {
      console.error("Error updating columns on off_site_entries:", e);
    }

    // Drop deprecated isPallet column from freezers table (pallets are stored in dedicated pallets table)
    try {
      const freezerCols = db.prepare("PRAGMA table_info(freezers)").all() as any[];
      if (freezerCols.some(c => c.name === 'isPallet')) {
        console.log("Dropping deprecated 'isPallet' column from freezers table (pallets now stored in dedicated pallets table)...");
        try {
          db.prepare("ALTER TABLE freezers DROP COLUMN isPallet").run();
        } catch (dropErr) {
          console.error("Could not drop isPallet column from freezers table:", dropErr);
        }
      }
    } catch (e) {
      console.error("Error updating columns on freezers:", e);
    }

    // Drop deprecated boxNotes column from containers table (box notes are stored in dedicated boxes table)
    try {
      const containerCols = db.prepare("PRAGMA table_info(containers)").all() as any[];
      if (containerCols.some(c => c.name === 'boxNotes')) {
        console.log("Dropping deprecated 'boxNotes' column from containers table (box notes now stored in dedicated boxes table)...");
        try {
          db.prepare("ALTER TABLE containers DROP COLUMN boxNotes").run();
        } catch (dropErr) {
          console.error("Could not drop boxNotes column from containers table:", dropErr);
        }
      }
    } catch (e) {
      console.error("Error updating columns on containers:", e);
    }

    // Clean up legacy off-site mirror rows from containers and freezers tables (offsite boxes & pallets live in dedicated boxes/pallets tables)
    try {
      db.prepare(`
        DELETE FROM containers 
        WHERE (isBox = 1 OR id LIKE 'box-%' OR (freezerId IS NOT NULL AND freezerId LIKE 'pallet-%')) 
          AND id NOT IN (SELECT DISTINCT containerId FROM meat_cuts WHERE containerId IS NOT NULL AND quantity > 0)
      `).run();
      db.prepare(`
        DELETE FROM freezers 
        WHERE id LIKE 'pallet-%'
      `).run();
    } catch (cleanupErr) {
      console.error("Error cleaning up legacy off-site box/pallet duplicates from containers/freezers tables:", cleanupErr);
    }

    // Ensure history table has undoData, clientDevice, clientInfo, scope, and details columns for audit history & undo
    try {
      const histCols = db.prepare("PRAGMA table_info(history)").all() as any[];
      if (!histCols.some(col => col.name === 'undoData')) {
        console.log("Adding 'undoData' column to history table...");
        db.prepare("ALTER TABLE history ADD COLUMN undoData TEXT").run();
      }
      if (!histCols.some(col => col.name === 'clientDevice')) {
        console.log("Adding 'clientDevice' column to history table...");
        db.prepare("ALTER TABLE history ADD COLUMN clientDevice TEXT").run();
      }
      if (!histCols.some(col => col.name === 'clientInfo')) {
        console.log("Adding 'clientInfo' column to history table...");
        db.prepare("ALTER TABLE history ADD COLUMN clientInfo TEXT").run();
      }
      if (!histCols.some(col => col.name === 'scope')) {
        console.log("Adding 'scope' column to history table...");
        db.prepare("ALTER TABLE history ADD COLUMN scope TEXT").run();
      }
      if (!histCols.some(col => col.name === 'details')) {
        console.log("Adding 'details' column to history table...");
        db.prepare("ALTER TABLE history ADD COLUMN details TEXT").run();
      }
    } catch (e) {
      console.error("Error adding audit columns to history table:", e);
    }

    // Ensure undo_sql_journal table exists for microsecond inverse SQL row-delta rollback
    try {
      db.prepare(`
        CREATE TABLE IF NOT EXISTS undo_sql_journal (
          id TEXT PRIMARY KEY,
          historyId TEXT NOT NULL,
          description TEXT,
          inverseOps TEXT NOT NULL,
          createdAt TEXT NOT NULL
        )
      `).run();
      db.prepare("CREATE INDEX IF NOT EXISTS idx_undo_sql_historyId ON undo_sql_journal(historyId)").run();
      db.prepare("CREATE INDEX IF NOT EXISTS idx_undo_sql_createdAt ON undo_sql_journal(createdAt)").run();
    } catch (e) {
      console.error("Error ensuring undo_sql_journal table:", e);
    }

    // 3. Ensure custom_lists and notification_settings have notification & timezone columns
    try {
      const listCols = db.prepare("PRAGMA table_info(custom_lists)").all() as any[];
      if (!listCols.some(col => col.name === 'notificationEnabled')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationEnabled INTEGER DEFAULT 0").run();
      }
      if (!listCols.some(col => col.name === 'notificationType')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationType TEXT DEFAULT 'all_items'").run();
      }
      if (!listCols.some(col => col.name === 'notificationChannelIds')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationChannelIds TEXT").run();
      }
      if (!listCols.some(col => col.name === 'notificationRecipientOverride')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationRecipientOverride TEXT").run();
      }
      if (!listCols.some(col => col.name === 'notificationDailyDigestMode')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationDailyDigestMode TEXT").run();
      }
      if (!listCols.some(col => col.name === 'notificationDigestChannelIds')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationDigestChannelIds TEXT").run();
      }
      if (!listCols.some(col => col.name === 'notificationCustomSchedule')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationCustomSchedule TEXT").run();
      }
      if (!listCols.some(col => col.name === 'notificationImmediate')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationImmediate TEXT").run();
      }
      if (!listCols.some(col => col.name === 'lastNotifiedAt')) {
        db.prepare("ALTER TABLE custom_lists ADD COLUMN lastNotifiedAt TEXT").run();
      }

      const categoryCols = db.prepare("PRAGMA table_info(categories)").all() as any[];
      if (categoryCols.some(col => col.name === 'color')) {
        console.log("Removing 'color' column from categories table...");
        try {
          db.prepare("ALTER TABLE categories DROP COLUMN color").run();
        } catch (dropErr) {
          console.error("Could not drop color column from categories table:", dropErr);
        }
      }

      const settingsCols = db.prepare("PRAGMA table_info(notification_settings)").all() as any[];
      if (!settingsCols.some(col => col.name === 'timezone')) {
        db.prepare("ALTER TABLE notification_settings ADD COLUMN timezone TEXT DEFAULT 'America/New_York'").run();
      }
      if (!settingsCols.some(col => col.name === 'defaultChannelIds')) {
        db.prepare("ALTER TABLE notification_settings ADD COLUMN defaultChannelIds TEXT").run();
      }
      if (!settingsCols.some(col => col.name === 'systemRoutes')) {
        db.prepare("ALTER TABLE notification_settings ADD COLUMN systemRoutes TEXT").run();
      }

      const logCols = db.prepare("PRAGMA table_info(notification_logs)").all() as any[];
      if (!logCols.some(col => col.name === 'channelId')) {
        db.prepare("ALTER TABLE notification_logs ADD COLUMN channelId TEXT").run();
      }
      if (!logCols.some(col => col.name === 'channelName')) {
        db.prepare("ALTER TABLE notification_logs ADD COLUMN channelName TEXT").run();
      }
      if (!logCols.some(col => col.name === 'eventSource')) {
        db.prepare("ALTER TABLE notification_logs ADD COLUMN eventSource TEXT").run();
      }
      if (!logCols.some(col => col.name === 'listId')) {
        db.prepare("ALTER TABLE notification_logs ADD COLUMN listId TEXT").run();
      }
      if (!logCols.some(col => col.name === 'listName')) {
        db.prepare("ALTER TABLE notification_logs ADD COLUMN listName TEXT").run();
      }

      const tagCols = db.prepare("PRAGMA table_info(tags)").all() as any[];
      if (!tagCols.some(col => col.name === 'excludeFromDisplayRestock')) {
        db.prepare("ALTER TABLE tags ADD COLUMN excludeFromDisplayRestock INTEGER DEFAULT 0").run();
      }
      if (!tagCols.some(col => col.name === 'prioritizeItem')) {
        db.prepare("ALTER TABLE tags ADD COLUMN prioritizeItem INTEGER DEFAULT 0").run();
      }

      const productCols = db.prepare("PRAGMA table_info(products)").all() as any[];
      if (!productCols.some(col => col.name === 'listControlSources')) {
        console.log("Adding 'listControlSources' column to products table...");
        db.prepare("ALTER TABLE products ADD COLUMN listControlSources TEXT").run();
      }
      if (!productCols.some(col => col.name === 'barcode')) {
        console.log("Adding 'barcode' column to products table...");
        db.prepare("ALTER TABLE products ADD COLUMN barcode TEXT").run();
      }
      if (!productCols.some(col => col.name === 'isArchived')) {
        console.log("Adding 'isArchived' column to products table...");
        db.prepare("ALTER TABLE products ADD COLUMN isArchived INTEGER DEFAULT 0").run();
      }
      if (!productCols.some(col => col.name === 'salePrice')) {
        console.log("Adding 'salePrice' column to products table...");
        db.prepare("ALTER TABLE products ADD COLUMN salePrice REAL DEFAULT 0").run();
      }
      if (!productCols.some(col => col.name === 'salePriceUnit')) {
        console.log("Adding 'salePriceUnit' column to products table...");
        db.prepare("ALTER TABLE products ADD COLUMN salePriceUnit TEXT DEFAULT 'lb'").run();
      }

      // Backfill missing default UPC-A barcodes for products with productNumbers
      try {
        const productsWithoutBarcode = db.prepare("SELECT id, productNumbers, barcode FROM products WHERE barcode IS NULL OR barcode = ''").all() as any[];
        if (productsWithoutBarcode && productsWithoutBarcode.length > 0) {
          const updateBarcodeStmt = db.prepare("UPDATE products SET barcode = ? WHERE id = ?");
          for (const pRow of productsWithoutBarcode) {
            if (pRow.productNumbers) {
              try {
                const nums = JSON.parse(pRow.productNumbers);
                if (Array.isArray(nums) && nums.length > 0 && nums[0]) {
                  const defaultBc = generateDefaultUpcABarcode(nums[0]);
                  if (defaultBc) {
                    updateBarcodeStmt.run(defaultBc, pRow.id);
                  }
                }
              } catch (parseErr) {}
            }
          }
        }
      } catch (bcMigrateErr) {
        console.error("Error backfilling product barcodes in SQLite:", bcMigrateErr);
      }

      const containerCols = db.prepare("PRAGMA table_info(containers)").all() as any[];
      if (!containerCols.some(col => col.name === 'templateId')) {
        console.log("Adding 'templateId' column to containers table...");
        db.prepare("ALTER TABLE containers ADD COLUMN templateId TEXT").run();
      }

      const meatCutCols = db.prepare("PRAGMA table_info(meat_cuts)").all() as any[];
      if (!meatCutCols.some(c => c.name === 'originalCutName')) {
        console.log("Adding 'originalCutName' column to meat_cuts table...");
        db.prepare("ALTER TABLE meat_cuts ADD COLUMN originalCutName TEXT").run();
      }
      if (!meatCutCols.some(c => c.name === 'wrongLabel')) {
        console.log("Adding 'wrongLabel' column to meat_cuts table...");
        db.prepare("ALTER TABLE meat_cuts ADD COLUMN wrongLabel TEXT").run();
      }
    } catch (e) {
      console.error("Error checking/adding notification columns:", e);
    }



    // 4. Ensure explicit custom indexes exist for highly-queried filtering columns
    console.log('Initializing database custom indexes...');
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_cuts_product ON meat_cuts(productId)`).run();
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_cuts_container ON meat_cuts(containerId)`).run();
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_containers_freezer ON containers(freezerId)`).run();
    db.prepare(`DROP INDEX IF EXISTS idx_offsite_location`).run();
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_offsite_box ON off_site_entries(box)`).run();
    
    // Explicitly drop deprecated butcher_records table if it exists
    try {
      db.prepare("DROP TABLE IF EXISTS butcher_records").run();
    } catch (e) {
      console.error("Error dropping obsolete 'butcher_records' table:", e);
    }

    // Ensure custom_lists has notification columns
    try {
      const listCols = db.prepare("PRAGMA table_info(custom_lists)").all() as any[];
      if (!listCols.some(col => col.name === 'notificationEnabled')) {
        console.log("Adding 'notificationEnabled' column to custom_lists table...");
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationEnabled INTEGER DEFAULT 0").run();
      }
      if (!listCols.some(col => col.name === 'notificationType')) {
        console.log("Adding 'notificationType' column to custom_lists table...");
        db.prepare("ALTER TABLE custom_lists ADD COLUMN notificationType TEXT DEFAULT 'all_items'").run();
      }
      if (!listCols.some(col => col.name === 'lastNotifiedAt')) {
        console.log("Adding 'lastNotifiedAt' column to custom_lists table...");
        db.prepare("ALTER TABLE custom_lists ADD COLUMN lastNotifiedAt TEXT").run();
      }

      const settingsCols = db.prepare("PRAGMA table_info(notification_settings)").all() as any[];
      if (!settingsCols.some(col => col.name === 'timezone')) {
        console.log("Adding 'timezone' column to notification_settings table...");
        db.prepare("ALTER TABLE notification_settings ADD COLUMN timezone TEXT DEFAULT 'America/New_York'").run();
      }
    } catch (e) {
      console.error("Error checking/adding notification columns:", e);
    }

    // Ensure butcher_orders has documents, butcherFee, weightAnomalies, estimatedWeights, reviewIgnoredFields columns
    try {
      const butcherOrderCols = db.prepare("PRAGMA table_info(butcher_orders)").all() as any[];
      if (!butcherOrderCols.some(col => col.name === 'documents')) {
        console.log("Adding 'documents' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN documents TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'butcherFee')) {
        console.log("Adding 'butcherFee' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN butcherFee REAL DEFAULT 0").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'weightAnomalies')) {
        console.log("Adding 'weightAnomalies' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN weightAnomalies TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'estimatedWeights')) {
        console.log("Adding 'estimatedWeights' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN estimatedWeights TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'reviewIgnoredFields')) {
        console.log("Adding 'reviewIgnoredFields' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN reviewIgnoredFields TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'tagIds')) {
        console.log("Adding 'tagIds' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN tagIds TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'auditClosed')) {
        console.log("Adding 'auditClosed' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN auditClosed INTEGER DEFAULT 0").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'auditClosedAt')) {
        console.log("Adding 'auditClosedAt' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN auditClosedAt TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'speciesId')) {
        console.log("Adding 'speciesId' column to butcher_orders table...");
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN speciesId TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'useCustomLabels')) {
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN useCustomLabels INTEGER DEFAULT 0").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'labelTypeId')) {
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN labelTypeId TEXT").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'labelPackagesCount')) {
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN labelPackagesCount INTEGER").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'labelWasteCount')) {
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN labelWasteCount INTEGER").run();
      }
      if (!butcherOrderCols.some(col => col.name === 'labelTotalDeducted')) {
        db.prepare("ALTER TABLE butcher_orders ADD COLUMN labelTotalDeducted INTEGER").run();
      }
    } catch (e) {
      console.error("Error checking/adding columns to butcher_orders:", e);
    }

    // Ensure products table has primalId column for 1-to-1 primal cut mapping
    try {
      const productCols = db.prepare("PRAGMA table_info(products)").all() as any[];
      if (!productCols.some(col => col.name === 'primalId')) {
        console.log("Adding 'primalId' column to products table...");
        db.prepare("ALTER TABLE products ADD COLUMN primalId TEXT").run();
      }
    } catch (e) {
      console.error("Error checking/adding primalId column to products:", e);
    }

    // Ensure movement_orders has confirmedPallets and confirmedMoveEntryIds columns
    try {
      const movementOrderCols = db.prepare("PRAGMA table_info(movement_orders)").all() as any[];
      if (!movementOrderCols.some(col => col.name === 'confirmedPallets')) {
        console.log("Adding 'confirmedPallets' column to movement_orders table...");
        db.prepare("ALTER TABLE movement_orders ADD COLUMN confirmedPallets TEXT").run();
      }
      if (!movementOrderCols.some(col => col.name === 'confirmedMoveEntryIds')) {
        console.log("Adding 'confirmedMoveEntryIds' column to movement_orders table...");
        db.prepare("ALTER TABLE movement_orders ADD COLUMN confirmedMoveEntryIds TEXT").run();
      }
    } catch (e) {
      console.error("Error checking/adding partial confirmation columns to movement_orders:", e);
    }

    // Ensure pwa_devices has autoUpdateCache column (defaults to 1 = Auto)
    try {
      const pwaDeviceCols = db.prepare("PRAGMA table_info(pwa_devices)").all() as any[];
      if (!pwaDeviceCols.some(col => col.name === 'autoUpdateCache')) {
        console.log("Adding 'autoUpdateCache' column to pwa_devices table...");
        db.prepare("ALTER TABLE pwa_devices ADD COLUMN autoUpdateCache INTEGER DEFAULT 1").run();
      }
    } catch (e) {
      console.error("Error checking/adding autoUpdateCache column to pwa_devices:", e);
    }

    // Ensure voice_dictionary has bundleItems column for 1-to-many pack rules
    try {
      const voiceDictCols = db.prepare("PRAGMA table_info(voice_dictionary)").all() as any[];
      if (!voiceDictCols.some(col => col.name === 'bundleItems')) {
        console.log("Adding 'bundleItems' column to voice_dictionary table...");
        db.prepare("ALTER TABLE voice_dictionary ADD COLUMN bundleItems TEXT").run();
      }
    } catch (e) {
      console.error("Error checking/adding bundleItems column to voice_dictionary:", e);
    }

    // Reclaim disk space and eliminate SSD write amplification by dropping legacy disk-based undo_snapshots table
    try {
      db.prepare(`DROP TABLE IF EXISTS undo_snapshots`).run();
    } catch (undoDropErr) {
      // Ignore if table does not exist
    }

    console.log('Custom indexes initialized successfully.');
  };

  try {
    tryInit();
    lastDbInitError = null;
  } catch (err: any) {
    console.warn('Initial SQLite database check reported issue (initiating automatic recovery flow):', err.message || err);
    
    // Attempt automatic recovery
    try {
      if (db) {
        db.close();
      }
    } catch (closeErr) {
      // ignore
    }
    db = null;

    console.warn(`Attempting automatic database recovery for ${dbPath}...`);
    
    // Move the malformed files to a backup location so they are not deleted permanently
    const timestamp = Date.now();
    const malformedBackup = `${dbPath}_malformed_${timestamp}`;
    let moveSuccess = false;
    
    try {
      if (fs.existsSync(dbPath)) {
        fs.renameSync(dbPath, malformedBackup);
        console.warn(`Moved malformed database file to ${malformedBackup}`);
      }
      if (fs.existsSync(dbPath + '-wal')) {
        fs.renameSync(dbPath + '-wal', malformedBackup + '-wal');
      }
      if (fs.existsSync(dbPath + '-shm')) {
        fs.renameSync(dbPath + '-shm', malformedBackup + '-shm');
      }
      moveSuccess = true;
    } catch (renameErr) {
      console.error('Failed to move malformed database files via rename. Trying to delete directly...', renameErr);
    }

    // If rename failed, try to directly unlink/delete the corrupt files
    if (!moveSuccess) {
      try {
        if (fs.existsSync(dbPath)) {
          fs.unlinkSync(dbPath);
          console.warn(`Successfully deleted malformed database file directly: ${dbPath}`);
        }
        if (fs.existsSync(dbPath + '-wal')) {
          fs.unlinkSync(dbPath + '-wal');
        }
        if (fs.existsSync(dbPath + '-shm')) {
          fs.unlinkSync(dbPath + '-shm');
        }
        moveSuccess = true;
      } catch (unlinkErr) {
        console.error('Failed to delete malformed database files directly:', unlinkErr);
      }
    }

    // If both rename and delete failed (database is locked permanently or inaccessible),
    // override the active database path with a fresh path to bypass the lock and keep the app running.
    if (!moveSuccess) {
      const recoveredDbPath = `${dbPath.slice(0, -3)}_recovered_${timestamp}.db`;
      console.warn(`Database files are permanently locked or inaccessible. Falling back to fresh database path: ${recoveredDbPath}`);
      activeDbPathOverride = recoveredDbPath;
      dbPath = recoveredDbPath;
    }

    // Attempt to restore from the latest valid db backup in BACKUPS_DIR
    let restoredFromBackup = false;
    try {
      if (fs.existsSync(BACKUPS_DIR)) {
        const files = fs.readdirSync(BACKUPS_DIR);
        const dbBackups = files
          .filter(f => f.endsWith('.db'))
          .map(f => {
            const fullPath = path.join(BACKUPS_DIR, f);
            const stat = fs.statSync(fullPath);
            return { filename: f, path: fullPath, mtime: stat.mtime.getTime() };
          })
          .sort((a, b) => b.mtime - a.mtime);

        for (const backup of dbBackups) {
          console.warn(`Attempting to restore from backup: ${backup.filename}`);
          try {
            fs.copyFileSync(backup.path, dbPath);
            
            // Clean up any stale wal/shm files from copying
            if (fs.existsSync(dbPath + '-wal')) {
              try { fs.unlinkSync(dbPath + '-wal'); } catch (e) {}
            }
            if (fs.existsSync(dbPath + '-shm')) {
              try { fs.unlinkSync(dbPath + '-shm'); } catch (e) {}
            }

            // Verify if the restored file can be opened and successfully queried
            const testDb = new Database(dbPath);
            testDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
            testDb.close();
            
            restoredFromBackup = true;
            console.log(`Successfully restored database from backup: ${backup.filename}`);
            break;
          } catch (restoreErr) {
            console.error(`Backup ${backup.filename} was invalid or failed integrity test:`, restoreErr);
            try {
              if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
              if (fs.existsSync(dbPath + '-wal')) fs.unlinkSync(dbPath + '-wal');
              if (fs.existsSync(dbPath + '-shm')) fs.unlinkSync(dbPath + '-shm');
            } catch (cleanupErr) {}
          }
        }
      }
    } catch (backupsErr) {
      console.error('Error scanning backups directory during recovery:', backupsErr);
    }

    if (!restoredFromBackup) {
      if (fs.existsSync(FALLBACK_DB)) {
        console.warn('No valid SQLite backups found. Re-initializing a fresh database; system will auto-restore from the fallback JSON.');
      } else {
        console.warn('No valid SQLite backups or fallback JSON found. Re-initializing a completely fresh database.');
      }
    }

    // Now initialize again. If this fails, we catch it and force a clean dynamic path.
    try {
      tryInit();
    } catch (secondInitErr) {
      console.error('Second database initialization failed. Forcing a completely fresh empty database...', secondInitErr);
      
      // Close the db if open
      try {
        if (db) db.close();
      } catch (e) {}
      db = null;
      
      // Delete the corrupt files at dbPath
      try {
        if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
        if (fs.existsSync(dbPath + '-wal')) fs.unlinkSync(dbPath + '-wal');
        if (fs.existsSync(dbPath + '-shm')) fs.unlinkSync(dbPath + '-shm');
      } catch (e) {}
      
      // Shift database path to a fresh timestamped path to avoid any locking or disk sector issues
      const finalDbPath = `${getDatabasePath().slice(0, -3)}_fresh_${Date.now()}.db`;
      console.warn(`Setting database path to clean empty database: ${finalDbPath}`);
      activeDbPathOverride = finalDbPath;
      
      // Try one last time to initialize a completely clean database
      try {
        tryInit();
        lastDbInitError = null;
      } catch (finalErr: any) {
        lastDbInitError = finalErr?.message || String(finalErr);
        db = null;
        console.error('Final database initialization failed (Failsafe recovery console remains available):', finalErr);
      }
    }
  }
}

function saveTableData(tableName: string, items: any[]) {
  const schema = TABLE_SCHEMAS[tableName];
  if (!schema) {
    console.error(`No schema defined for table ${tableName}`);
    return;
  }
  
  const pk = schema.primaryKey || (tableName === 'app_config' ? 'key' : 'id');
  const cols = schema.columns;
  const placeholders = cols.map(() => '?').join(', ');
  const insertStmt = db.prepare(`INSERT OR REPLACE INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`);
  
  for (const item of items) {
    if (item && item[pk] !== undefined && item[pk] !== null && String(item[pk]).trim() !== '') {
      const dbObj = schema.toDb(item);
      const values = cols.map(col => dbObj[col] === undefined ? null : dbObj[col]);
      insertStmt.run(...values);
    }
  }
}

function loadTableData(tableName: string): any[] {
  try {
    const schema = TABLE_SCHEMAS[tableName];
    if (!schema) {
      console.error(`No schema defined for table ${tableName}`);
      return [];
    }
    const rows = db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
    return rows.map(r => schema.fromDb(r));
  } catch (err) {
    console.error(`Error loading table ${tableName}:`, err);
    return [];
  }
}

interface InverseSqlOp {
  table: string;
  type: 'insert' | 'update' | 'delete';
  sql: string;
  params: any[];
}

function syncTableData(tableName: string, items: any[], inverseCollector?: InverseSqlOp[]) {
  const schema = TABLE_SCHEMAS[tableName];
  if (!schema) {
    console.error(`No schema defined for table ${tableName}`);
    return;
  }
  
  const pk = schema.primaryKey || (tableName === 'app_config' ? 'key' : 'id');
  const validItems = (items || []).filter(item => item && item[pk] !== undefined && item[pk] !== null && String(item[pk]).trim() !== '');
  const newIds = new Set(validItems.map(item => String(item[pk])));
  
  const existingRows = db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
  const existingMap = new Map<string, any>();
  const deleteStmt = db.prepare(`DELETE FROM ${tableName} WHERE ${pk} = ?`);
  
  const cols = schema.columns;
  const placeholders = cols.map(() => '?').join(', ');
  const insertStmt = db.prepare(`INSERT OR REPLACE INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`);

  for (const row of existingRows) {
    const rId = String(row[pk]);
    existingMap.set(rId, row);
    if (!newIds.has(rId)) {
      if (inverseCollector && tableName !== 'history') {
        const rowValues = cols.map(col => row[col] === undefined ? null : row[col]);
        inverseCollector.push({
          table: tableName,
          type: 'insert',
          sql: `INSERT OR REPLACE INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`,
          params: rowValues
        });
      }
      deleteStmt.run(row[pk]);
    }
  }

  // Fast path for history: audit records are immutable, only insert new ones
  if (tableName === 'history') {
    for (const item of validItems) {
      if (!existingMap.has(String(item[pk]))) {
        const dbObj = schema.toDb(item);
        const values = cols.map(col => dbObj[col] === undefined ? null : dbObj[col]);
        insertStmt.run(...values);
      }
    }
    return;
  }

  // Delta diffing for mutable tables: only insert/replace if row is new or column values changed
  for (const item of validItems) {
    const dbObj = schema.toDb(item);
    const existing = existingMap.get(String(item[pk]));
    
    if (existing) {
      let isChanged = false;
      for (const col of cols) {
        const newVal = dbObj[col] === undefined ? null : dbObj[col];
        const oldVal = existing[col] === undefined ? null : existing[col];
        if (newVal !== oldVal) {
          isChanged = true;
          break;
        }
      }
      if (!isChanged) {
        continue; // Row is completely unchanged, skip disk write!
      }
      if (inverseCollector && tableName !== 'history') {
        const oldValues = cols.map(col => existing[col] === undefined ? null : existing[col]);
        inverseCollector.push({
          table: tableName,
          type: 'update',
          sql: `INSERT OR REPLACE INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`,
          params: oldValues
        });
      }
    } else {
      if (inverseCollector && tableName !== 'history') {
        inverseCollector.push({
          table: tableName,
          type: 'delete',
          sql: `DELETE FROM ${tableName} WHERE ${pk} = ?`,
          params: [String(item[pk])]
        });
      }
    }

    const values = cols.map(col => dbObj[col] === undefined ? null : dbObj[col]);
    insertStmt.run(...values);
  }
}

let isDatabasePopulated = false;

function loadStateSync(): AppInventoryState {
  if (!db) {
    initDatabase();
  }
  if (!db || lastDbInitError) {
    throw new Error(lastDbInitError || 'Database failed to initialize.');
  }
  
  if (!isDatabasePopulated) {
    const tables = Object.keys(TABLE_SCHEMAS);
    let totalRows = 0;
    for (const table of tables) {
      const res = db.prepare(`SELECT count(*) as count FROM ${table}`).get() as { count: number };
      totalRows += res.count;
    }
    
    if (totalRows === 0 && !fs.existsSync(FALLBACK_DB)) {
      const transaction = db.transaction(() => {
        saveTableData('freezers', defaultInitialState.freezers || []);
        saveTableData('containers', defaultInitialState.containers || []);
        saveTableData('products', defaultInitialState.products || []);
        saveTableData('categories', defaultInitialState.categories || []);
        saveTableData('species_primals', defaultInitialState.speciesPrimals || []);
        saveTableData('meat_cuts', defaultInitialState.meatCuts || []);
        saveTableData('history', defaultInitialState.history || []);
        saveTableData('off_site_entries', defaultInitialState.offSiteEntries || []);
        saveTableData('butcher_orders', defaultInitialState.butcherOrders || []);
        saveTableData('custom_lists', defaultInitialState.customLists || []);
        saveTableData('tags', defaultInitialState.tags || []);
        saveTableData('locations', defaultInitialState.locations || []);
        saveTableData('movement_orders', defaultInitialState.movementOrders || []);
        saveTableData('voice_dictionary', defaultInitialState.voiceDictionary || []);
        saveTableData('label_types', defaultInitialState.labelTypes || []);
        saveTableData('label_processor_configs', defaultInitialState.labelProcessorConfigs || []);
        saveTableData('label_defaults', defaultInitialState.labelDefaults || []);
        saveTableData('label_balances', defaultInitialState.labelBalances || []);
        saveTableData('label_transactions', defaultInitialState.labelTransactions || []);
      });
      transaction();
      
      try {
        fs.writeFileSync(FALLBACK_DB, JSON.stringify(defaultInitialState, null, 2), 'utf-8');
      } catch (err) {
        console.error('Error saving initial fallback JSON:', err);
      }
      
      isDatabasePopulated = true;
      return defaultInitialState;
    } else {
      isDatabasePopulated = true;
    }
  }
  
  try {
    const products = loadTableData('products');
    const rawOffSiteEntries = loadTableData('off_site_entries');
    
    const offSiteEntries = rawOffSiteEntries.map((e: any) => {
      const wrongLabelVal = (e.wrongLabel && typeof e.wrongLabel === 'string' && e.wrongLabel.trim()) ? e.wrongLabel.trim() : undefined;
      const isWrong = Boolean(wrongLabelVal);
      return {
        ...e,
        wrongLabel: wrongLabelVal,
        isWrongLabel: isWrong,
        originalCutName: e.originalCutName || undefined
      };
    });

    const rawMeatCuts = loadTableData('meat_cuts');
    const meatCuts = rawMeatCuts.map((mc: any) => {
      const wrongLabelVal = (mc.wrongLabel && typeof mc.wrongLabel === 'string' && mc.wrongLabel.trim()) ? mc.wrongLabel.trim() : undefined;
      const isWrong = Boolean(wrongLabelVal);
      return {
        ...mc,
        wrongLabel: wrongLabelVal,
        isWrongLabel: isWrong ? true : undefined,
        originalCutName: mc.originalCutName || undefined
      };
    });
    
    // Dynamically derive butcherRecords from offSiteEntries where orderId is not null!
    const butcherRecords = offSiteEntries
      .filter((e: any) => e.orderId)
      .map((e: any) => ({
        id: e.id,
        orderId: e.orderId,
        serial: e.serial,
        originalCutName: e.originalCutName || e.cuts,
        normalizedCutName: e.normalizedCutName || e.cuts,
        packDate: e.packDate,
        lot: e.lot,
        pieces: e.pieces,
        netWeight: e.netWeight,
        box: e.box,
        importedToOffSite: !e.archived
      }));

    let notificationChannels = loadTableData('notification_channels');
    let notificationSettings = loadTableData('notification_settings');
    if (notificationSettings.length === 0) {
      const defaultSettings = {
        id: 'global',
        digestEnabled: false,
        digestMode: 'combined',
        digestTime: '20:00',
        timezone: 'America/New_York',
        method: 'in_app',
        defaultChannelIds: [],
        systemRoutes: { pinResetChannelIds: [], systemAlertChannelIds: [] },
        smtpHost: '',
        smtpPort: 587,
        smtpUser: '',
        smtpPass: '',
        smtpFrom: '',
        smtpTo: '',
        smtpSecure: false,
        webhookUrl: '',
        haNotifyService: 'notify.notify',
        haUrl: '',
        haToken: '',
        lastDigestSentAt: ''
      };
      saveTableData('notification_settings', [defaultSettings]);
      notificationSettings = [defaultSettings];
    }

    let customLists = loadTableData('custom_lists');
    const migration = migrateLegacyNotificationData(
      notificationSettings[0],
      notificationChannels,
      customLists
    );
    if (migration.migrated) {
      notificationChannels = migration.channels;
      notificationSettings = [migration.settings];
      customLists = migration.customLists;
      try {
        saveTableData('notification_channels', notificationChannels);
        saveTableData('notification_settings', notificationSettings);
        saveTableData('custom_lists', customLists);
      } catch (migErr) {
        console.error('Error persisting migrated notification channels:', migErr);
      }
    }

    let containerTemplates = loadTableData('container_templates') || [];
    const appConfig = loadTableData('app_config') || [];
    let butcherOrders = loadTableData('butcher_orders');
    let speciesPrimals = loadTableData('species_primals') || [];

    const speciesMig = migrateLegacySpeciesIntoTable(speciesPrimals, appConfig, butcherOrders);
    if (speciesMig.changedSpeciesPrimals || speciesMig.changedButcherOrders) {
      speciesPrimals = speciesMig.speciesPrimals;
      butcherOrders = speciesMig.butcherOrders;
      try {
        db.transaction(() => {
          if (speciesMig.changedSpeciesPrimals) {
            saveTableData('species_primals', speciesPrimals);
          }
          if (speciesMig.changedButcherOrders) {
            saveTableData('butcher_orders', butcherOrders);
          }
        })();
      } catch (migErr) {
        console.error('Error persisting migrated species_primals:', migErr);
      }
    }

    return {
      freezers: loadTableData('freezers'),
      containers: loadTableData('containers'),
      containerTemplates: containerTemplates,
      products: products,
      categories: loadTableData('categories'),
      speciesPrimals: speciesPrimals,
      meatCuts: meatCuts,
      history: loadTableData('history'),
      offSiteEntries: offSiteEntries,
      pallets: loadTableData('pallets') || [],
      boxes: loadTableData('boxes') || [],
      butcherOrders: butcherOrders,
      butcherRecords: butcherRecords,
      customLists: customLists,
      tags: loadTableData('tags'),
      locations: loadTableData('locations'),
      movementOrders: loadTableData('movement_orders'),
      voiceDictionary: loadTableData('voice_dictionary') || [],
      notificationChannels: notificationChannels,
      notificationSettings: notificationSettings,
      notificationLogs: loadTableData('notification_logs') || [],
      appConfig: appConfig,
      pwaDevices: loadTableData('pwa_devices') || [],
      undoJournal: loadTableData('undo_sql_journal') || [],
      labelTypes: loadTableData('label_types') || [],
      labelProcessorConfigs: loadTableData('label_processor_configs') || [],
      labelDefaults: loadTableData('label_defaults') || [],
      labelBalances: loadTableData('label_balances') || [],
      labelTransactions: loadTableData('label_transactions') || []
    };
  } catch (err: any) {
    console.error('Error loading state from SQLite:', err);
    lastDbInitError = err?.message || String(err);
    throw err;
  }
}

function saveStateSync(state: AppInventoryState, affectedTables?: string[], historyEntry?: any) {
  if (!db) {
    initDatabase();
  }
  
  try {
    const inverseCollector: InverseSqlOp[] = [];
    const undoMode = historyEntry?.details?.undoMode;
    const skipInverseCollection = undoMode === 'audit_only' || undoMode === 'order_revert';
    const collectInverse = Boolean(historyEntry && historyEntry.id && !skipInverseCollection);

    const transaction = db.transaction(() => {
      const shouldSync = (table: string) => !affectedTables || affectedTables.includes(table);

      // Filter out dynamically added virtual pallets before syncing to database!
      if (shouldSync('freezers')) {
        const pureFreezers = (state.freezers || []).filter((f: any) => !f.isPallet && !f.id.startsWith('pallet-'));
        syncTableData('freezers', pureFreezers, collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('containers')) {
        syncTableData('containers', state.containers || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('container_templates')) {
        syncTableData('container_templates', state.containerTemplates || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('products')) {
        syncTableData('products', state.products || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('categories')) {
        syncTableData('categories', state.categories || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('species_primals')) {
        syncTableData('species_primals', state.speciesPrimals || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('meat_cuts')) {
        syncTableData('meat_cuts', state.meatCuts || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('history')) {
        syncTableData('history', state.history || []);
      }
      if (shouldSync('pallets')) {
        syncTableData('pallets', state.pallets || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('boxes')) {
        syncTableData('boxes', state.boxes || [], collectInverse ? inverseCollector : undefined);
      }
      
      // Combine state.offSiteEntries and state.butcherRecords into off_site_entries table!
      if (shouldSync('off_site_entries')) {
        const mergedOffSiteEntriesMap = new Map<string, any>();
        for (const e of state.offSiteEntries || []) {
          mergedOffSiteEntriesMap.set(e.id, { ...e, archived: e.archived ? 1 : 0 });
        }
        for (const r of state.butcherRecords || []) {
          let existing = mergedOffSiteEntriesMap.get(r.id);
          if (!existing && r.serial && r.serial.trim()) {
            const serialLower = r.serial.trim().toLowerCase();
            for (const val of mergedOffSiteEntriesMap.values()) {
              if (val.serial && val.serial.trim().toLowerCase() === serialLower) {
                existing = val;
                break;
              }
            }
          }
          
          if (existing) {
            existing.orderId = r.orderId || existing.orderId;
            if (!existing.wrongLabelOriginal && r.originalCutName && r.originalCutName.trim() !== (existing.cuts || '').trim()) {
              existing.originalCutName = r.originalCutName;
            }
            if (r.normalizedCutName && r.normalizedCutName.trim() !== (existing.cuts || '').trim()) {
              existing.normalizedCutName = r.normalizedCutName;
            }
            // Preserve the existing entry's archived status as it represents active off-site inventory
            existing.archived = (existing.archived === 1 || existing.archived === true) ? 1 : 0;
          } else {
            mergedOffSiteEntriesMap.set(r.id, {
              id: r.id,
              serial: r.serial || '',
              cuts: r.normalizedCutName || r.originalCutName || '',
              originalCutName: r.originalCutName || '',
              normalizedCutName: r.normalizedCutName || '',
              packDate: r.packDate || '',
              lot: r.lot || '',
              pieces: r.pieces ?? 0,
              netWeight: r.netWeight ?? 0,
              box: r.box || '',
              location: r.location || '',
              pallet: r.pallet || '',
              currentLocation: r.currentLocation || '',
              notes: r.notes || '',
              storageLocationId: r.storageLocationId || '',
              boxNotes: r.boxNotes || '',
              tagIds: r.tagIds || [],
              orderId: r.orderId,
              archived: r.importedToOffSite ? 0 : 1
            });
          }
        }
        const finalOffSiteEntriesList = Array.from(mergedOffSiteEntriesMap.values());
        syncTableData('off_site_entries', finalOffSiteEntriesList, collectInverse ? inverseCollector : undefined);
      }
      
      if (shouldSync('butcher_orders')) {
        syncTableData('butcher_orders', state.butcherOrders || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('custom_lists')) {
        syncTableData('custom_lists', state.customLists || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('tags')) {
        syncTableData('tags', state.tags || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('locations')) {
        syncTableData('locations', state.locations || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('movement_orders')) {
        syncTableData('movement_orders', state.movementOrders || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('voice_dictionary')) {
        syncTableData('voice_dictionary', state.voiceDictionary || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('notification_channels') && state.notificationChannels) {
        syncTableData('notification_channels', state.notificationChannels);
      }
      if (shouldSync('notification_settings') && state.notificationSettings) {
        syncTableData('notification_settings', state.notificationSettings);
      }
      if (shouldSync('notification_logs') && state.notificationLogs) {
        syncTableData('notification_logs', state.notificationLogs);
      }
      if (shouldSync('app_config') && state.appConfig) {
        syncTableData('app_config', state.appConfig);
      }
      if (shouldSync('pwa_devices') && (state as any).pwaDevices) {
        syncTableData('pwa_devices', (state as any).pwaDevices);
      }
      if (shouldSync('undo_sql_journal') && (state as any).undoJournal) {
        syncTableData('undo_sql_journal', (state as any).undoJournal);
      }
      if (shouldSync('label_types')) {
        syncTableData('label_types', state.labelTypes || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('label_processor_configs')) {
        syncTableData('label_processor_configs', state.labelProcessorConfigs || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('label_defaults')) {
        syncTableData('label_defaults', state.labelDefaults || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('label_balances')) {
        syncTableData('label_balances', state.labelBalances || [], collectInverse ? inverseCollector : undefined);
      }
      if (shouldSync('label_transactions')) {
        syncTableData('label_transactions', state.labelTransactions || [], collectInverse ? inverseCollector : undefined);
      }

      // Record inverse SQL operations for instantaneous row-delta undo (skipped for bulk/audit-only/order-revert or large batches)
      if (collectInverse && !shouldSkipUndoSqlJournal(historyEntry, inverseCollector.length)) {
        try {
          db.prepare(`
            INSERT OR REPLACE INTO undo_sql_journal (id, historyId, description, inverseOps, createdAt)
            VALUES (?, ?, ?, ?, ?)
          `).run(
            crypto.randomUUID(),
            String(historyEntry.id),
            String(historyEntry.description || ''),
            JSON.stringify(inverseCollector),
            new Date().toISOString()
          );
          // Keep only last 50 journal actions for memory & disk safety
          db.prepare(`
            DELETE FROM undo_sql_journal 
            WHERE id NOT IN (
              SELECT id FROM undo_sql_journal ORDER BY createdAt DESC LIMIT 50
            )
          `).run();
        } catch (jErr) {
          console.error('Failed to write to undo_sql_journal:', jErr);
        }
      }
    });
    transaction();
  } catch (err) {
    console.error('Error saving state to SQLite:', err);
  }
}

// Top-level helper to consolidate identical meat cut variants inside a container
function consolidateMeatCutsInContainer(containerId: string, currentState: any): any {
  if (!containerId || !currentState || !currentState.meatCuts) return currentState;
  const cutsInContainer = (currentState.meatCuts || []).filter((mc: any) => mc.containerId === containerId && mc.quantity > 0);
  if (cutsInContainer.length <= 1) return currentState;

  const groupMap = new Map<string, any[]>();

  for (const cut of cutsInContainer) {
    const normNotes = (cut.notes || '').trim();
    const sortedTagIds = [...(cut.tagIds || [])].sort().join(',');
    const normOrig = (cut.originalCutName || '').trim();
    const normWrong = (cut.wrongLabel || '').trim();
    const key = `${cut.productId}|||${normNotes}|||${sortedTagIds}|||${normOrig}|||${normWrong}`;
    
    if (!groupMap.has(key)) {
      groupMap.set(key, []);
    }
    groupMap.get(key)!.push(cut);
  }

  let hasDuplicates = false;
  const otherCuts = (currentState.meatCuts || []).filter((mc: any) => mc.containerId !== containerId);
  const consolidatedContainerCuts: any[] = [];

  for (const [, group] of groupMap.entries()) {
    if (group.length === 1) {
      consolidatedContainerCuts.push(group[0]);
    } else {
      hasDuplicates = true;
      const primaryCut = group[0];
      const totalQuantity = group.reduce((sum: number, item: any) => sum + item.quantity, 0);
      consolidatedContainerCuts.push({
        ...primaryCut,
        quantity: totalQuantity
      });
    }
  }

  if (hasDuplicates) {
    return {
      ...currentState,
      meatCuts: [...otherCuts, ...consolidatedContainerCuts]
    };
  }
  return currentState;
}

// Helper to guarantee standard special containers exist in the system
function normalizeState(state: AppInventoryState): AppInventoryState {
  const stagingLoose = state.containers.find(c => c.id === 'staging_loose');
  let containers = [...state.containers];
  let changed = false;

  if (!stagingLoose) {
    containers.push({
      id: 'staging_loose',
      name: 'Loose',
      freezerId: undefined
    });
    changed = true;
  } else if (stagingLoose.name !== 'Loose') {
    containers = containers.map(c => c.id === 'staging_loose' ? { ...c, name: 'Loose' } : c);
    changed = true;
  }

  // Active freezer IDs set
  const activeFreezerIds = new Set<string>((state.freezers || []).map((f: any) => f.id));

  // If any non-loose container has lost its freezer (freezerId is set but does not exist in activeFreezerIds),
  // relocate the container to the Staging Area / Sorting Table (freezerId: undefined) so it can be found.
  let recoveredContainersCount = 0;
  containers = containers.map(c => {
    if (c.freezerId && !activeFreezerIds.has(c.freezerId) && !c.id.endsWith('_loose')) {
      changed = true;
      recoveredContainersCount++;
      return { ...c, freezerId: undefined };
    }
    return c;
  });

  // Clean up any obsolete freezer loose containers for freezers that no longer exist
  containers = containers.filter(c => {
    if (c.id.endsWith('_loose') && c.id !== 'staging_loose') {
      const pfxId = c.id.slice(0, -6);
      if (!activeFreezerIds.has(pfxId) && (!c.freezerId || !activeFreezerIds.has(c.freezerId))) {
        changed = true;
        return false;
      }
    }
    return true;
  });

  // Ensure every freezer always has its loose stock container
  state.freezers.forEach(f => {
    const looseId = f.id + "_loose";
    const exists = containers.some(c => c.id === looseId);
    if (!exists) {
      containers.push({
        id: looseId,
        name: "Loose",
        freezerId: f.id
      });
      changed = true;
    } else {
      // Ensure freezerId and name of existing loose container are kept correct
      const existing = containers.find(c => c.id === looseId);
      if (existing && (existing.freezerId !== f.id || existing.name !== "Loose")) {
        containers = containers.map(c => c.id === looseId ? { ...c, freezerId: f.id, name: "Loose" } : c);
        changed = true;
      }
    }
  });

  if (changed) {
    state.containers = containers;
    if (recoveredContainersCount > 0 && state.history) {
      state.history = [
        {
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          description: `Automatically relocated ${recoveredContainersCount} container(s) with missing or lost freezers to the Staging Area.`,
          targetId: 'staging_loose',
          user: 'System Safety'
        },
        ...state.history
      ].slice(0, 500);
    }
  }

  // Ensure categories strip deprecated color properties
  if (state.categories && Array.isArray(state.categories)) {
    state.categories = state.categories.map((c: any) => {
      if (c && typeof c === 'object' && ('color' in c)) {
        const { color, ...rest } = c;
        return rest;
      }
      return c;
    });
  }

  // Guarantee customLists exist and have valid controlSource defaults
  if (!state.customLists) {
    state.customLists = [];
  } else {
    state.customLists = state.customLists.map(cl => ({
      ...cl,
      items: (cl.items || []).map(item => ({
        ...item,
        controlSource: item.controlSource || 'onsite_count'
      }))
    }));
  }

  // Guarantee tags array exists without forcing hardcoded tag rules
  if (!state.tags) {
    state.tags = [];
  }

  // Guarantee speciesPrimals array exists and migrate any legacy species from app_config / butcherOrders
  const normalizedSpeciesMig = migrateLegacySpeciesIntoTable(
    state.speciesPrimals,
    state.appConfig,
    state.butcherOrders
  );
  state.speciesPrimals = normalizedSpeciesMig.speciesPrimals;
  if (normalizedSpeciesMig.changedButcherOrders) {
    state.butcherOrders = normalizedSpeciesMig.butcherOrders;
  }

  if (!Array.isArray(state.labelTypes)) state.labelTypes = [];
  if (!Array.isArray(state.labelProcessorConfigs)) state.labelProcessorConfigs = [];
  if (!Array.isArray(state.labelDefaults)) state.labelDefaults = [];
  if (!Array.isArray(state.labelBalances)) state.labelBalances = [];
  if (!Array.isArray(state.labelTransactions)) state.labelTransactions = [];

  if (!Array.isArray(state.voiceDictionary)) {
    state.voiceDictionary = [];
  } else {
    state.voiceDictionary = state.voiceDictionary.map((entry: any) => {
      if (!entry || typeof entry !== 'object') return entry;
      if (entry.targetType === 'bundle') {
        let parsedItems = entry.bundleItems;
        if (typeof parsedItems === 'string') {
          try {
            parsedItems = JSON.parse(parsedItems);
          } catch {
            parsedItems = [];
          }
        }
        return {
          ...entry,
          bundleItems: Array.isArray(parsedItems)
            ? parsedItems
                .filter((bi: any) => bi && bi.productId)
                .map((bi: any) => ({
                  productId: String(bi.productId).trim(),
                  quantity: Math.max(1, Math.round(Number(bi.quantity) || 1))
                }))
            : []
        };
      }
      return entry;
    });
  }

  // Ensure products have defaultTagIds and default UPC-A barcode
  if (state.products) {
    state.products = state.products.map(p => {
      let barcode = p.barcode;
      if (!barcode && p.productNumbers && p.productNumbers.length > 0 && p.productNumbers[0]) {
        barcode = generateDefaultUpcABarcode(p.productNumbers[0]);
      }
      return {
        ...p,
        defaultTagIds: p.defaultTagIds || [],
        barcode: barcode || undefined
      };
    });
  }

  // Migrate and align meatCuts tags and clean up false wrong-label assignments
  if (state.meatCuts) {
    state.meatCuts = state.meatCuts.map(mc => {
      const tagIds = mc.tagIds || [];
      const updatedTagIds = [...tagIds];
      
      if ((mc as any).workingFrom && !updatedTagIds.includes('use-first')) {
        updatedTagIds.push('use-first');
      }
      if ((mc as any).notForSale && !updatedTagIds.includes('not-for-sale')) {
        updatedTagIds.push('not-for-sale');
      }

      const wrongLabelVal = (mc.wrongLabel && typeof mc.wrongLabel === 'string' && mc.wrongLabel.trim().length > 0) ? mc.wrongLabel.trim() : undefined;
      const isWrong = Boolean(wrongLabelVal || mc.isWrongLabel);

      const { workingFrom, notForSale, ...rest } = mc as any;
      
      return {
        ...rest,
        originalCutName: isWrong ? (mc.originalCutName || undefined) : undefined,
        wrongLabel: wrongLabelVal,
        isWrongLabel: isWrong ? true : undefined,
        tagIds: updatedTagIds
      } as any;
    });
  }

  // Normalize offsite entries
  if (state.offSiteEntries) {
    const productsMap = new Map<string, any>((state.products || []).map(p => [p.id, p]));
    const productsByName = new Map<string, any>((state.products || []).map(p => [p.name.trim().toLowerCase(), p]));

    state.offSiteEntries = state.offSiteEntries.map(e => {
      const wrongLabelVal = (e.wrongLabel && typeof e.wrongLabel === 'string' && e.wrongLabel.trim().length > 0) ? e.wrongLabel.trim() : undefined;
      const isWrong = Boolean(wrongLabelVal);

      let shouldBeArchived = e.archived === true || e.archived === 1 || String(e.archived) === 'true';

      const tagIds = Array.isArray(e.tagIds) ? e.tagIds : [];
      
      return { 
        ...e, 
        tagIds,
        originalCutName: e.originalCutName || undefined,
        wrongLabel: wrongLabelVal,
        isWrongLabel: isWrong,
        archived: shouldBeArchived,
        ...(shouldBeArchived ? {
          location: '',
          currentLocation: '',
          pallet: '',
          storageLocationId: ''
        } : {})
      };
    });
  }
  
  if (!state.butcherOrders) {
    state.butcherOrders = [];
  } else {
    state.butcherOrders = state.butcherOrders.map(o => ({
      ...o,
      pickupDate: o.pickupDate || '',
      birthDate: o.birthDate || '',
      notes: o.notes || '',
      documents: o.documents || [],
      butcherFee: o.butcherFee !== undefined ? Number(o.butcherFee) : 0,
      weightAnomalies: o.weightAnomalies && typeof o.weightAnomalies === 'object' ? o.weightAnomalies : undefined,
      estimatedWeights: o.estimatedWeights && typeof o.estimatedWeights === 'object' ? o.estimatedWeights : undefined,
      reviewIgnoredFields: Array.isArray(o.reviewIgnoredFields) ? o.reviewIgnoredFields : undefined,
      auditClosed: o.auditClosed === true || (o.auditClosed as any) === 1 ? true : undefined,
      auditClosedAt: (o.auditClosed === true || (o.auditClosed as any) === 1) && typeof o.auditClosedAt === 'string' && o.auditClosedAt.trim() ? o.auditClosedAt : undefined,
    }));
  }
  if (!state.butcherRecords) {
    state.butcherRecords = [];
  }

  // Guarantee locations array exists
  if (!state.locations) {
    state.locations = [];
  } else {
    state.locations = state.locations.map(loc => ({
      ...loc,
      hasPallets: true
    }));
  }

  // Intercept and auto-synchronize relational offsite entries and boxNotes
  if (state.offSiteEntries) {
    if (!state.pallets) state.pallets = [];
    if (!state.boxes) state.boxes = [];
    if (!state.locations) state.locations = [];

    // Ensure default unpalletized pallet for non-palletized locations
    (state.locations || []).forEach((loc: any) => {
      if (!loc.isHome && !loc.hasPallets) {
        const defaultPalletName = `${loc.name} - Unpalletized`;
        let pObj = state.pallets.find((p: any) => p.id === defaultPalletName || p.name === defaultPalletName);
        if (!pObj) {
          pObj = {
            id: defaultPalletName,
            name: defaultPalletName,
            storageLocationId: loc.id,
            isArchived: false
          };
          state.pallets.push(pObj);
        } else if (pObj.storageLocationId !== loc.id) {
          pObj.storageLocationId = loc.id;
        }
      }
    });

    state.offSiteEntries = state.offSiteEntries.map(e => {
      if (e.staged) {
        return e;
      }
      const boxName = (e.box || '').trim();
      if (!boxName) {
        return {
          ...e,
          boxNotes: undefined
        };
      }

      // Determine if this entry belongs to a location that does not deal with pallets
      let resolvedLoc = undefined;
      if (e.storageLocationId) {
        resolvedLoc = state.locations.find((l: any) => l.id === e.storageLocationId);
      } else if (e.location) {
        resolvedLoc = state.locations.find((l: any) => l.name.toLowerCase().trim() === e.location?.toLowerCase().trim());
      }

      let defaultPalletForLoc = undefined;
      if (resolvedLoc && !resolvedLoc.isHome && !resolvedLoc.hasPallets) {
        defaultPalletForLoc = `${resolvedLoc.name} - Unpalletized`;
      }

      // 1. Resolve or create box in state.boxes
      let boxObj = state.boxes.find((b: any) => b.id === boxName || b.name === boxName);
      if (!boxObj) {
        let initialPalletId = (e.pallet || e.currentLocation || '').trim() || undefined;
        if (defaultPalletForLoc) {
          initialPalletId = defaultPalletForLoc;
        }
        boxObj = {
          id: boxName,
          name: boxName,
          palletId: initialPalletId,
          notes: e.boxNotes || undefined,
          isArchived: false
        };
        state.boxes.push(boxObj);
      } else {
        // Two-way sync: update box notes if entry has a different/newer value
        if (e.boxNotes !== undefined && e.boxNotes !== boxObj.notes) {
          boxObj.notes = e.boxNotes;
        }
        // Two-way sync: update box pallet reference if entry has a different/newer value
        let incomingPallet = (e.pallet || e.currentLocation || '').trim();
        if (defaultPalletForLoc) {
          incomingPallet = defaultPalletForLoc;
        }
        if (incomingPallet && boxObj.palletId !== incomingPallet) {
          boxObj.palletId = incomingPallet;
        }
      }

      // Sync with containers isArchived
      const boxId = 'box-' + boxName.replace(/\s+/g, '-').toLowerCase();
      const containerObj = state.containers.find(c => c.id === boxId);
      if (containerObj) {
        if (containerObj.isArchived) {
          boxObj.isArchived = true;
        } else if (boxObj.isArchived) {
          containerObj.isArchived = true;
        }
      }

      // 2. Resolve or create pallet in state.pallets
      const palletName = (boxObj.palletId || '').trim();
      let palletObj = palletName ? state.pallets.find((p: any) => p.id === palletName || p.name === palletName) : null;
      if (palletName && !palletObj) {
        palletObj = {
          id: palletName,
          name: palletName,
          storageLocationId: e.storageLocationId || (resolvedLoc ? resolvedLoc.id : undefined),
          isArchived: false
        };
        state.pallets.push(palletObj);
      } else if (palletObj) {
        // Two-way sync: update pallet location if entry has a different/newer value
        if (e.storageLocationId && palletObj.storageLocationId !== e.storageLocationId) {
          palletObj.storageLocationId = e.storageLocationId;
        } else if (e.location && !palletObj.storageLocationId) {
          const loc = state.locations.find((l: any) => l.name.toLowerCase().trim() === e.location?.toLowerCase().trim());
          if (loc) {
            palletObj.storageLocationId = loc.id;
          }
        }
        // If it is our default unpalletized pallet, ensure it has the correct storageLocationId
        if (defaultPalletForLoc && resolvedLoc && palletObj.storageLocationId !== resolvedLoc.id) {
          palletObj.storageLocationId = resolvedLoc.id;
        }
      }

      // Sync pallet isArchived with freezers representation
      if (palletObj) {
        const palletFreezerId = 'pallet-' + palletName.replace(/\s+/g, '-').toLowerCase();
        const freezerObj = state.freezers.find(f => f.id === palletFreezerId);
        if (freezerObj) {
          if ((freezerObj as any).isArchived) {
            palletObj.isArchived = true;
          } else if (palletObj.isArchived) {
            (freezerObj as any).isArchived = true;
          }
        }
      }

      // 3. Derive clean values from single source of truth
      const derivedBoxNotes = boxObj.notes || undefined;
      const derivedPallet = boxObj.palletId || undefined;
      const derivedCurrentLocation = boxObj.palletId || undefined;

      let derivedStorageLocationId = undefined;
      let derivedLocation = undefined;
      if (palletObj) {
        derivedStorageLocationId = palletObj.storageLocationId || undefined;
        if (derivedStorageLocationId) {
          const loc = state.locations.find((l: any) => l.id === derivedStorageLocationId);
          if (loc) {
            derivedLocation = loc.name;
          }
        }
      } else {
        // Fall back to the entry's own location/storageLocationId if no pallet
        derivedStorageLocationId = e.storageLocationId || undefined;
        if (derivedStorageLocationId) {
          const loc = state.locations.find((l: any) => l.id === derivedStorageLocationId);
          if (loc) {
            derivedLocation = loc.name;
          }
        } else if (e.location) {
          const loc = state.locations.find((l: any) => l.name.toLowerCase().trim() === e.location.toLowerCase().trim());
          if (loc) {
            derivedStorageLocationId = loc.id;
            derivedLocation = loc.name;
          } else {
            derivedLocation = e.location;
          }
        }
      }

      // 4. Derive sourceLocation from Butcher Order's locationId pointing to the locations table
      let derivedSourceLocation = undefined;
      if (e.orderId && state.butcherOrders) {
        const order = state.butcherOrders.find((o: any) => o.id === e.orderId);
        if (order && order.locationId && state.locations) {
          const loc = state.locations.find((l: any) => l.id === order.locationId);
          if (loc) {
            derivedSourceLocation = loc.name;
          }
        }
      }

      return {
        ...e,
        boxNotes: derivedBoxNotes,
        pallet: derivedPallet,
        currentLocation: derivedCurrentLocation,
        storageLocationId: derivedStorageLocationId,
        location: derivedLocation,
        sourceLocation: derivedSourceLocation
      };
    });

    // Identify active pallets and boxes across all non-archived off-site entries
    const activePalletNames = new Set<string>();
    const activeBoxNames = new Set<string>();

    state.offSiteEntries.forEach((e: any) => {
      if (!e.archived) {
        const pName = (e.pallet || e.currentLocation || '').trim();
        if (pName && pName.toLowerCase() !== 'home') {
          activePalletNames.add(pName.toLowerCase());
        }
        const boxName = (e.box || '').trim();
        if (boxName) {
          activeBoxNames.add(boxName.toLowerCase());
          const boxObj = state.boxes?.find((b: any) => b.id === boxName || b.name === boxName);
          const bPallet = (boxObj?.palletId || '').trim();
          if (bPallet && bPallet.toLowerCase() !== 'home') {
            activePalletNames.add(bPallet.toLowerCase());
          }
        }
      }
    });

    // Keep pallets/boxes active if they are in pending/draft/planned movement orders
    (state.movementOrders || []).forEach((mo: any) => {
      if (mo.status !== 'completed' && mo.status !== 'cancelled') {
        if (mo.targetDestinations) {
          mo.targetDestinations.forEach((dest: any) => {
            if (dest.palletName && dest.palletName.trim()) {
              activePalletNames.add(dest.palletName.trim().toLowerCase());
            }
          });
        }
        if (mo.moves) {
          mo.moves.forEach((m: any) => {
            if (m.targetLocation && m.targetLocation.trim()) {
              activePalletNames.add(m.targetLocation.trim().toLowerCase());
            }
          });
        }
      }
    });

    // Sync isArchived for pallets (automatically archive any empty ones, unarchive any active ones)
    if (state.pallets) {
      state.pallets = state.pallets.map((p: any) => {
        const pName = (p.id || p.name || '').trim().toLowerCase();
        // Skip default unpalletized placeholders
        if (pName.endsWith(' - unpalletized')) {
          return { ...p, isArchived: false };
        }
        const isActive = activePalletNames.has(pName);
        return {
          ...p,
          isArchived: !isActive
        };
      });
    }

    // Sync isArchived for boxes
    if (state.boxes) {
      state.boxes = state.boxes.map((b: any) => {
        const bName = (b.id || b.name || '').trim().toLowerCase();
        const isActive = activeBoxNames.has(bName);
        return {
          ...b,
          isArchived: !isActive
        };
      });
    }

    // Ensure freezers only contain actual on-site freezers (pallets live in state.pallets)
    if (state.freezers) {
      state.freezers = (state.freezers || []).filter((f: any) => !f.isPallet && !f.id?.startsWith('pallet-'));
    }

    if (state.containers) {
      const containerIdsWithCuts = new Set(
        (state.meatCuts || []).filter((mc: any) => mc.quantity > 0).map((mc: any) => mc.containerId)
      );
      state.containers = (state.containers || [])
        // Filter out legacy empty offsite box mirrors and pallet containers that have no on-site cuts
        .filter((c: any) => {
          const isOffsiteMirror = (c.isBox || c.id?.startsWith('box-') || (c.freezerId && c.freezerId.startsWith('pallet-')));
          if (isOffsiteMirror && !containerIdsWithCuts.has(c.id)) {
            return false;
          }
          return true;
        })
        .map((c: any) => {
          // Containers actively holding on-site meat cuts must NEVER be archived.
          // Note: containers without a freezerId are intentionally placed in the on-site Staging Area / Sorting Table
          // and must NEVER be forcibly reassigned to a freezer.
          if (containerIdsWithCuts.has(c.id)) {
            return { ...c, isArchived: false };
          }
          return c;
        });
    }
  }

  // ---------------- ORPHANED ITEM RECOVERY ----------------
  // Guarantee that any orphaned items (missing containerId, non-existent container,
  // archived container, or obsolete freezer loose container) are safely relocated to
  // the Sorting Table (staging_loose) so that inventory is NEVER lost or invisible.
  if (state.meatCuts && Array.isArray(state.meatCuts)) {
    const activeContainerIds = new Set<string>();
    (state.containers || []).forEach((c: any) => {
      if (!c.isArchived) {
        activeContainerIds.add(c.id);
      }
    });

    const activeFreezerIds = new Set<string>((state.freezers || []).map((f: any) => f.id));

    let rescuedCount = 0;
    const updatedMeatCuts = state.meatCuts.map((mc: any) => {
      const contId = (mc.containerId || '').trim();
      const isFreezerLoose = contId.endsWith('_loose') && contId !== 'staging_loose';
      let freezerExists = true;
      if (isFreezerLoose) {
        const prefixFreezerId = contId.slice(0, -6);
        freezerExists = activeFreezerIds.has(prefixFreezerId);
      }

      const isOrphaned = !contId || 
        contId === 'unassigned' || 
        !activeContainerIds.has(contId) || 
        (isFreezerLoose && !freezerExists);

      if (isOrphaned) {
        rescuedCount++;
        return {
          ...mc,
          containerId: 'staging_loose'
        };
      }
      return mc;
    });

    if (rescuedCount > 0) {
      state.meatCuts = updatedMeatCuts;
      state = consolidateMeatCutsInContainer('staging_loose', state);

      if (state.history) {
        state.history = [
          {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            description: `Automatically recovered ${rescuedCount} orphaned item(s) and placed them on the Sorting Table (Staging Area).`,
            targetId: 'staging_loose',
            user: 'System Safety'
          },
          ...state.history
        ].slice(0, 500);
      }
    }
  }

  return state;
}

// Helper function to maintain container templates and container properties without automated cleanups
function convertAndNormalizeContainerTemplates(state: AppInventoryState): AppInventoryState {
  if (!state || !state.containers) return state;

  const containerTemplates: any[] = [...(state.containerTemplates || [])];
  const containers: any[] = [...(state.containers || [])];

  // Do NOT run any automatic cleanup scripts on containerTemplates or containers.
  // The user manages box templates and container cleanups manually.
  // All active containers and templates are strictly preserved.

  const templateIdMap = new Map<string, any>();
  for (const tpl of containerTemplates) {
    if (tpl && tpl.id) {
      templateIdMap.set(tpl.id, tpl);
    }
  }

  let templateModified = false;
  // Ensure active containers linked to an existing template inherit template properties if applicable
  const normalizedContainers = containers.map(c => {
    if (!c) return c;
    if (c.templateId && templateIdMap.has(c.templateId)) {
      const tpl = templateIdMap.get(c.templateId);
      const name = tpl.name || c.name;
      const icon = tpl.icon || c.icon;
      const imageUrl = tpl.imageUrl !== undefined ? tpl.imageUrl : c.imageUrl;
      if (c.name !== name || c.icon !== icon || c.imageUrl !== imageUrl) {
        templateModified = true;
        return {
          ...c,
          name,
          icon,
          imageUrl
        };
      }
    }
    return c;
  });

  if (templateModified) {
    saveStateSync({ ...state, containers: normalizedContainers }, ['containers']);
  }

  return {
    ...state,
    containerTemplates,
    containers: normalizedContainers
  };
}

// Load inventory unified getter
async function loadState(): Promise<AppInventoryState> {
  const rawState = loadStateSync();
  const normalized = normalizeState(rawState);
  const converted = convertAndNormalizeContainerTemplates(normalized);
  return { ...converted, isDemoMode, isPreviewMode, previewBackupFilename: previewBackupFilename || undefined };
}

// Unified state saver with optional targeted tables for ultra-fast delta synchronization
async function saveState(state: AppInventoryState, affectedTables?: string[], historyEntry?: any) {
  const normalized = normalizeState(state);
  const converted = convertAndNormalizeContainerTemplates(normalized);
  saveStateSync(converted, affectedTables, historyEntry);
}

// ---------------- INVENTORY SYNC ENDPOINTS ----------------

app.post('/api/upload', requireEditAuth, async (req: any, res) => {
  try {
    const { base64, filename } = req.body;
    if (!base64 || !filename) {
      return res.status(400).json({ error: 'Missing base64 or filename.' });
    }

    let base64Data = base64;
    let fileExtension = 'jpg';
    if (base64.startsWith('data:')) {
      const semicolonIdx = base64.indexOf(';base64,');
      if (semicolonIdx !== -1) {
        const mimeType = base64.substring(5, semicolonIdx);
        base64Data = base64.substring(semicolonIdx + 8);
        fileExtension = mimeType.split('/')[1] || 'jpg';
        if (fileExtension === 'jpeg') fileExtension = 'jpg';
      } else {
        const ext = filename.split('.').pop();
        if (ext) fileExtension = ext;
      }
    } else {
      const ext = filename.split('.').pop();
      if (ext) fileExtension = ext;
    }

    const sanitizedFilename = `upload-${Date.now()}-${Math.random().toString(36).substring(2, 10)}.${fileExtension}`;
    const filePath = path.join(UPLOADS_DIR, sanitizedFilename);

    fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));

    res.json({ imageUrl: `uploads/${sanitizedFilename}` });
  } catch (err: any) {
    console.error('Upload API error:', err);
    res.status(500).json({ error: `File upload failed: ${err.message}` });
  }
});

// ---------------- BACKUP CONFIGURATION & AUTO-SNAP ----------------

interface AutoSnapshotSettings {
  rollingEnabled: boolean;
  rollingInterval: number;
  rollingMaxCount: number;
  lastBackupTimestamp?: string;

  dbRollingEnabled: boolean;
  dbRollingIntervalDays: number;
  dbRollingMaxCount: number;
  dbLastBackupTimestamp?: string;
  dbBackupHour?: number;

  fullZipRollingEnabled: boolean;
  fullZipRollingIntervalDays: number;
  fullZipRollingMaxCount: number;
  fullZipLastBackupTimestamp?: string;

  timezone?: string;
  isDemoMode?: boolean;
}

const defaultAutoSnapshotSettings: AutoSnapshotSettings = {
  rollingEnabled: false,
  rollingInterval: 7,
  rollingMaxCount: 5,
  lastBackupTimestamp: '',

  dbRollingEnabled: true,
  dbRollingIntervalDays: 1, // Nightly
  dbRollingMaxCount: 7, // 1 week retention
  dbBackupHour: 2, // 2:00 AM local

  fullZipRollingEnabled: true,
  fullZipRollingIntervalDays: 7, // Weekly
  fullZipRollingMaxCount: 2, // 2 weeks retention

  timezone: 'America/New_York',
  isDemoMode: false
};

function loadAutoSnapshotConfig(): AutoSnapshotSettings {
  let dbConfig: any = null;
  try {
    if (!db) initDatabase();
    if (db) {
      const row = db.prepare("SELECT value FROM app_config WHERE key = 'auto_snapshot_config'").get() as any;
      if (row && row.value) {
        dbConfig = JSON.parse(row.value);
      }
    }
  } catch (e) {
    // ignore
  }

  let diskConfig: any = null;
  if (!dbConfig && fs.existsSync(CONFIG_FILE)) {
    try {
      diskConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    } catch (err) {
      console.error('Error reading auto snapshot config file:', err);
    }
  }

  const hasExistingSnapshotConfig = Boolean(dbConfig || diskConfig);
  const baseMerged: AutoSnapshotSettings = {
    ...defaultAutoSnapshotSettings,
    ...(diskConfig || {}),
    ...(dbConfig || {})
  };

  // Sync duplicated Home Assistant Add-on Configure backup options when modified in HA UI
  const haSync = syncHaBackupSettingsToSnapshotConfig({
    syncStatePath: HA_BACKUP_SYNC_PATH,
    currentSnapshotConfig: baseMerged,
    hasExistingSnapshotConfig
  });

  if (haSync.changed) {
    saveAutoSnapshotConfig(haSync.nextConfig);
    return haSync.nextConfig;
  }

  if (dbConfig) {
    try {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(baseMerged, null, 2), 'utf-8');
    } catch (err) {}
    return baseMerged;
  }

  if (diskConfig) {
    saveAutoSnapshotConfig(baseMerged);
    return baseMerged;
  }

  saveAutoSnapshotConfig(baseMerged);
  return baseMerged;
}

function saveAutoSnapshotConfig(config: AutoSnapshotSettings) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving auto snapshot config to file:', err);
  }

  try {
    if (!db) initDatabase();
    db.prepare(`
      INSERT INTO app_config (key, value, updatedAt)
      VALUES ('auto_snapshot_config', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt
    `).run(JSON.stringify(config), new Date().toISOString());
  } catch (err) {
    console.error('Error saving auto snapshot config to database:', err);
  }
}

function getFullBackupConfigObject(): Record<string, any> {
  const autoSnapshotConfig = loadAutoSnapshotConfig();
  const appConfigs: Record<string, string> = {};
  try {
    if (!db) initDatabase();
    const rows = db.prepare('SELECT key, value FROM app_config').all() as any[];
    rows.forEach(r => {
      appConfigs[r.key] = r.value;
    });
  } catch (e) {}

  let notificationSettings: any = null;
  try {
    if (!db) initDatabase();
    notificationSettings = db.prepare('SELECT * FROM notification_settings WHERE id = "global"').get();
  } catch (e) {}

  return {
    ...autoSnapshotConfig,
    reportFromName: appConfigs['report-from-name'] || '',
    reportFromAddress: appConfigs['report-from-address'] || '',
    theoreticalBoxWeight: appConfigs['offsite-theoretical-box-weight'] ? (parseFloat(appConfigs['offsite-theoretical-box-weight']) || 40) : 40,
    theme: appConfigs['freezer-theme'] || '',
    reportBottomNotes: appConfigs['report-bottom-notes'] || '',
    appConfigs: appConfigs,
    notificationSettings: notificationSettings || undefined
  };
}

function restoreConfigObject(configObj: any) {
  if (!configObj || typeof configObj !== 'object') return;
  try {
    if (!db) initDatabase();
    const nowIso = new Date().toISOString();
    const upsertStmt = db.prepare(`
      INSERT INTO app_config (key, value, updatedAt)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt
    `);

    db.transaction(() => {
      // 1. Restore entire appConfigs map if present
      if (configObj.appConfigs && typeof configObj.appConfigs === 'object') {
        for (const [k, v] of Object.entries(configObj.appConfigs)) {
          if (typeof k === 'string' && k.trim()) {
            const valStr = typeof v === 'string' ? v : JSON.stringify(v);
            upsertStmt.run(k.trim(), valStr, nowIso);
          }
        }
      }

      // 2. Explicit top-level preference fields
      if (configObj.reportFromName) {
        upsertStmt.run('report-from-name', String(configObj.reportFromName), nowIso);
      }
      if (configObj.reportFromAddress) {
        upsertStmt.run('report-from-address', String(configObj.reportFromAddress), nowIso);
      }
      if (configObj.theoreticalBoxWeight !== undefined && configObj.theoreticalBoxWeight !== null) {
        upsertStmt.run('offsite-theoretical-box-weight', String(configObj.theoreticalBoxWeight), nowIso);
      }
      if (configObj.theme) {
        upsertStmt.run('freezer-theme', String(configObj.theme), nowIso);
      }
      if (configObj.reportBottomNotes) {
        upsertStmt.run('report-bottom-notes', String(configObj.reportBottomNotes), nowIso);
      }

      // 3. Auto snapshot schedules
      const snapshotKeys = [
        'rollingEnabled', 'rollingInterval', 'rollingMaxCount',
        'dbRollingEnabled', 'dbRollingIntervalDays', 'dbRollingMaxCount',
        'dbBackupHour', 'fullZipRollingEnabled', 'fullZipRollingIntervalDays',
        'fullZipRollingMaxCount', 'timezone', 'isDemoMode'
      ];
      const hasSnapshotKeys = snapshotKeys.some(k => k in configObj);
      if (hasSnapshotKeys) {
        const existing = loadAutoSnapshotConfig();
        const updatedSnapshot: any = { ...existing };
        for (const k of snapshotKeys) {
          if (configObj[k] !== undefined) {
            updatedSnapshot[k] = configObj[k];
          }
        }
        saveAutoSnapshotConfig(updatedSnapshot);
      }

      // 4. Notification settings if present
      if (configObj.notificationSettings && typeof configObj.notificationSettings === 'object') {
        try {
          syncTableData('notification_settings', [configObj.notificationSettings]);
        } catch (e) {}
      }
    })();
  } catch (err) {
    console.error('Error in restoreConfigObject:', err);
  }
}

function getUserTimezone(): string {
  try {
    if (!db) initDatabase();
    // 1. Check configured timezone in auto_snapshot_config
    const autoCfgRow = db.prepare("SELECT value FROM app_config WHERE key = 'auto_snapshot_config'").get() as any;
    if (autoCfgRow && autoCfgRow.value) {
      try {
        const parsed = JSON.parse(autoCfgRow.value);
        if (parsed && parsed.timezone && typeof parsed.timezone === 'string' && parsed.timezone.trim()) {
          return parsed.timezone.trim();
        }
      } catch (e) {}
    }
    // 2. Check notification_settings table
    const row = db.prepare("SELECT timezone FROM notification_settings WHERE id = 'global'").get() as any;
    if (row && row.timezone && typeof row.timezone === 'string' && row.timezone.trim()) {
      return row.timezone.trim();
    }
  } catch (e) {}

  // 3. Check Home Assistant system timezone if discovered
  if (cachedHaTimezone && typeof cachedHaTimezone === 'string' && cachedHaTimezone.trim()) {
    return cachedHaTimezone.trim();
  }

  // 4. Check system process.env.TZ (if set and not bare UTC)
  if (process.env.TZ && process.env.TZ.trim() && process.env.TZ !== 'UTC') {
    return process.env.TZ.trim();
  }

  return 'America/New_York';
}

async function runAutomaticRollingSnapshots() {
  if (isDemoMode || isPreviewMode) return;
  try {
    const config = loadAutoSnapshotConfig();
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const userTz = getUserTimezone();

    const currentInfo = getDateAndMinutesInTz(now, userTz);
    const currentHour = currentInfo.hour;

    // 1. Check Nightly / Scheduled DB Snapshot
    if (config.dbRollingEnabled) {
      const lastDb = config.dbLastBackupTimestamp ? new Date(config.dbLastBackupTimestamp) : null;
      const lastDbInfo = lastDb ? getDateAndMinutesInTz(lastDb, userTz) : null;

      let dayDiff = Infinity;
      if (lastDbInfo) {
        const currentDate = new Date(`${currentInfo.dateStr}T00:00:00Z`);
        const lastBackupDate = new Date(`${lastDbInfo.dateStr}T00:00:00Z`);
        dayDiff = Math.floor((currentDate.getTime() - lastBackupDate.getTime()) / (24 * 60 * 60 * 1000));
      }

      const backupHour = config.dbBackupHour !== undefined ? config.dbBackupHour : 2; // Default to 2 AM local
      const intervalDays = config.dbRollingIntervalDays || (config as any).dbRollingInterval || 1;

      if (!lastDb || (dayDiff >= intervalDays && currentHour >= backupHour)) {
        console.log(`[Auto-Snapshot] Running automatic rolling DB snapshot (Scheduled hour: ${backupHour}:00 in ${userTz}, Current Local Time: ${currentInfo.dateStr} ${currentInfo.hour}:${currentInfo.minute.toString().padStart(2, '0')} ${userTz}, Days elapsed: ${dayDiff})...`);
        const dbFilename = `auto_rolling_db_${timestamp}.db`;
        const dbFilepath = path.join(BACKUPS_DIR, dbFilename);
        if (!db) initDatabase();
        db.prepare('VACUUM INTO ?').run(dbFilepath);

        config.dbLastBackupTimestamp = now.toISOString();
        saveAutoSnapshotConfig(config);

        // Retention cleanup for auto_rolling_db_*.db
        const files = fs.readdirSync(BACKUPS_DIR)
          .filter(f => f.startsWith('auto_rolling_db_') && f.endsWith('.db'))
          .map(f => ({ name: f, time: fs.statSync(path.join(BACKUPS_DIR, f)).mtime.getTime() }))
          .sort((a, b) => b.time - a.time);

        if (files.length > (config.dbRollingMaxCount || 7)) {
          const toDelete = files.slice(config.dbRollingMaxCount || 7);
          toDelete.forEach(f => {
            try {
              fs.unlinkSync(path.join(BACKUPS_DIR, f.name));
              console.log(`Pruned old automatic DB snapshot: ${f.name}`);
            } catch (e) {}
          });
        }
      }
    }

    // 2. Check Weekly / Scheduled Full Package (DB + Photos ZIP) Snapshot
    if (config.fullZipRollingEnabled) {
      const intervalMs = (config.fullZipRollingIntervalDays || 7) * 24 * 60 * 60 * 1000;
      const lastZip = config.fullZipLastBackupTimestamp ? new Date(config.fullZipLastBackupTimestamp) : null;

      if (!lastZip || (now.getTime() - lastZip.getTime() >= intervalMs)) {
        console.log(`[Auto-Snapshot] Running automatic rolling Full Package ZIP snapshot in ${userTz}...`);
        const zipFilename = `auto_rolling_full_${timestamp}.zip`;
        const zipFilepath = path.join(BACKUPS_DIR, zipFilename);

        const zip = new AdmZip();
        
        // Add DB
        const tempDbPath = path.join(BACKUPS_DIR, `temp_auto_${timestamp}.db`);
        if (!db) initDatabase();
        db.prepare('VACUUM INTO ?').run(tempDbPath);
        zip.addLocalFile(tempDbPath, '', 'inventory.db');

        // Add config
        const fullBackupConfig = getFullBackupConfigObject();
        zip.addFile('config.json', Buffer.from(JSON.stringify(fullBackupConfig, null, 2), 'utf-8'));

        // Add Photos
        if (fs.existsSync(UPLOADS_DIR)) {
          const imgFiles = fs.readdirSync(UPLOADS_DIR);
          imgFiles.forEach(img => {
            const fullImgPath = path.join(UPLOADS_DIR, img);
            if (fs.statSync(fullImgPath).isFile()) {
              zip.addLocalFile(fullImgPath, 'images');
            }
          });
        }

        fs.writeFileSync(zipFilepath, zip.toBuffer());
        if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);

        config.fullZipLastBackupTimestamp = now.toISOString();
        saveAutoSnapshotConfig(config);

        // Retention cleanup for auto_rolling_full_*.zip
        const files = fs.readdirSync(BACKUPS_DIR)
          .filter(f => f.startsWith('auto_rolling_full_') && f.endsWith('.zip'))
          .map(f => ({ name: f, time: fs.statSync(path.join(BACKUPS_DIR, f)).mtime.getTime() }))
          .sort((a, b) => b.time - a.time);

        if (files.length > (config.fullZipRollingMaxCount || 2)) {
          const toDelete = files.slice(config.fullZipRollingMaxCount || 2);
          toDelete.forEach(f => {
            try {
              fs.unlinkSync(path.join(BACKUPS_DIR, f.name));
              console.log(`Pruned old automatic Full ZIP snapshot: ${f.name}`);
            } catch (e) {}
          });
        }
      }
    }
  } catch (err) {
    console.error('Failed to run automatic rolling snapshots:', err);
  }
}

// Start auto snapshot checks periodically (every 30 minutes)
setInterval(() => {
  runAutomaticRollingSnapshots().catch(err => console.error(err));
}, 30 * 60 * 1000);

// ---------------- VERSATILE NOTIFICATION PLATFORM ----------------

async function sendNotificationPayload(title: string, message: string, settings: any): Promise<{ success: boolean; error?: string }> {
  try {
    const { method, webhookUrl, haNotifyService, haUrl, haToken, smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom, smtpTo, smtpSecure } = settings || {};

    if (method === 'in_app') {
      return { success: true };
    }

    if (method === 'ha_persistent' || method === 'ha_notify') {
      let finalUrl = (haUrl || '').trim();
      let finalToken = (haToken || '').trim();

      if (!finalToken && process.env.SUPERVISOR_TOKEN) {
        finalToken = process.env.SUPERVISOR_TOKEN;
      }

      if (!finalUrl && process.env.SUPERVISOR_TOKEN) {
        finalUrl = 'http://supervisor/core/api';
      }

      if (!finalUrl) {
        finalUrl = 'http://localhost:8123/api';
      }

      let cleanBase = finalUrl.replace(/\/+$/, '');
      if (!cleanBase.endsWith('/api') && !cleanBase.includes('/api/')) {
        cleanBase = `${cleanBase}/api`;
      }

      let serviceUrl = '';
      let payload: any = {};

      if (method === 'ha_persistent') {
        serviceUrl = `${cleanBase}/services/persistent_notification/create`;
        payload = { title, message };
      } else {
        let rawSvc = (haNotifyService || 'notify.notify').trim();
        if (rawSvc.startsWith('notify.')) {
          rawSvc = rawSvc.substring(7);
        }
        let domain = 'notify';
        let service = 'notify';

        if (rawSvc.includes('.')) {
          const parts = rawSvc.split('.');
          domain = parts[0] || 'notify';
          service = parts[1] || 'notify';
        } else if (rawSvc === 'persistent_notification' || rawSvc === 'persistent_notification.create') {
          domain = 'persistent_notification';
          service = 'create';
        } else if (rawSvc) {
          domain = 'notify';
          service = rawSvc;
        }

        serviceUrl = `${cleanBase}/services/${domain}/${service}`;
        payload = { title, message };
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (finalToken) {
        headers['Authorization'] = `Bearer ${finalToken}`;
        headers['X-Supervisor-Token'] = finalToken;
      }

      const response = await fetch(serviceUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000)
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Home Assistant API returned status ${response.status}: ${errText || response.statusText}`);
      }
      return { success: true };
    }

    if (method === 'smtp_email') {
      if (!smtpHost || !smtpTo) {
        throw new Error('SMTP host and recipient (To) address must be configured.');
      }

      let nodemailerModule: any = null;
      try {
        const nm = await import('nodemailer');
        nodemailerModule = nm.default || nm;
      } catch {
        throw new Error('Nodemailer package is not available on this system.');
      }

      const transporter = nodemailerModule.createTransport({
        host: smtpHost,
        port: Number(smtpPort || 587),
        secure: !!smtpSecure,
        auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined
      });

      const htmlBody = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #0f172a; border-bottom: 2px solid #cbd5e1; padding-bottom: 8px;">${title}</h2>
          <div style="color: #334155; line-height: 1.6; margin-top: 16px; white-space: pre-wrap;">${message.replace(/\n/g, '<br/>')}</div>
          <p style="color: #64748b; font-size: 12px; margin-top: 32px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
            This is an automated notification from your Freezer Inventory Tracker.
          </p>
        </div>
      `;

      await transporter.sendMail({
        from: smtpFrom || smtpUser || 'freezer-tracker@local',
        to: smtpTo,
        subject: title,
        text: message,
        html: htmlBody
      });

      return { success: true };
    }

    if (method === 'webhook') {
      if (!webhookUrl) {
        throw new Error('Webhook URL must be configured.');
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          message,
          timestamp: new Date().toISOString()
        }),
        signal: AbortSignal.timeout(10000)
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Webhook returned status ${response.status}: ${errText}`);
      }

      return { success: true };
    }

    return { success: true };
  } catch (err: any) {
    console.error('Notification dispatch error:', err);
    return { success: false, error: err.message || String(err) };
  }
}

interface NotificationDispatchContext {
  eventSource?: string;
  listId?: string;
  listName?: string;
  recipientOverride?: string;
  metadata?: Record<string, any>;
}

async function dispatchToChannel(
  channel: any,
  title: string,
  message: string,
  context?: NotificationDispatchContext
): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeNotificationChannel(channel);
  const cfg = normalized.config || {};

  if (normalized.type === 'in_app') {
    return { success: true };
  }

  if (normalized.type === 'smtp_email') {
    const targetTo = (context?.recipientOverride || cfg.smtpTo || '').trim();
    return sendNotificationPayload(title, message, {
      method: 'smtp_email',
      smtpHost: cfg.smtpHost,
      smtpPort: cfg.smtpPort,
      smtpUser: cfg.smtpUser,
      smtpPass: cfg.smtpPass,
      smtpFrom: cfg.smtpFrom,
      smtpTo: targetTo,
      smtpSecure: cfg.smtpSecure
    });
  }

  if (normalized.type === 'webhook') {
    if (!cfg.webhookUrl) {
      return { success: false, error: 'Webhook URL must be configured.' };
    }
    try {
      const response = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          message,
          eventSource: context?.eventSource || 'system',
          channelId: normalized.id,
          channelName: normalized.name,
          listId: context?.listId,
          listName: context?.listName,
          timestamp: new Date().toISOString(),
          metadata: context?.metadata
        }),
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        return { success: false, error: `Webhook returned status ${response.status}: ${errText}` };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || String(err) };
    }
  }

  return { success: false, error: `Unsupported channel type: ${normalized.type}` };
}

async function dispatchToChannels(
  channelIds: string[],
  title: string,
  message: string,
  state: AppInventoryState,
  context?: NotificationDispatchContext
): Promise<{ logs: any[]; results: Array<{ channelId: string; channelName: string; method: string; success: boolean; error?: string }> }> {
  const allChannels = state.notificationChannels || [];
  const channelMap = new Map<string, any>(allChannels.map((c: any) => [c.id, c]));
  const nowStr = new Date().toISOString();

  let targetChannels = (channelIds || [])
    .map(id => channelMap.get(id))
    .filter(c => c && c.enabled !== false);

  if (targetChannels.length === 0) {
    const fallbackInApp = allChannels.find((c: any) => c.type === 'in_app' && c.enabled !== false);
    if (fallbackInApp) {
      targetChannels = [fallbackInApp];
    } else {
      targetChannels = [
        {
          id: 'channel-default-in-app',
          name: 'System In-App Log',
          type: 'in_app',
          enabled: true,
          config: {}
        }
      ];
    }
  }

  const logs: any[] = [];
  const results: Array<{ channelId: string; channelName: string; method: string; success: boolean; error?: string }> = [];

  for (const ch of targetChannels) {
    const dispatchResult = await dispatchToChannel(ch, title, message, context);
    const logEntry = {
      id: crypto.randomUUID(),
      sentAt: nowStr,
      title,
      message,
      method: ch.type,
      status: dispatchResult.success ? 'success' : 'failed',
      error: dispatchResult.error,
      channelId: ch.id,
      channelName: ch.name,
      eventSource: context?.eventSource || 'system',
      listId: context?.listId,
      listName: context?.listName
    };
    logs.push(logEntry);
    results.push({
      channelId: ch.id,
      channelName: ch.name,
      method: ch.type,
      success: dispatchResult.success,
      error: dispatchResult.error
    });
  }

  state.notificationLogs = [...logs, ...(state.notificationLogs || [])].slice(0, 500);
  return { logs, results };
}

async function triggerNotification(
  customListIds?: string[],
  forceNow: boolean = false,
  mode: 'digest' | 'list' | 'all' = 'digest'
): Promise<{ success: boolean; results: any[]; messagesSent: number }> {
  const state = await loadState();
  const settings = state.notificationSettings?.[0];
  if (!settings) {
    console.warn('No notification settings found.');
    return { success: false, results: [], messagesSent: 0 };
  }

  const isExplicitListTrigger = Array.isArray(customListIds) && customListIds.length > 0;
  if (!isExplicitListTrigger && mode === 'digest' && !settings.digestEnabled && !forceNow) {
    return { success: true, results: [], messagesSent: 0 };
  }

  let lists = state.customLists || [];
  if (isExplicitListTrigger) {
    lists = lists.filter(l => customListIds!.includes(l.id));
  } else {
    lists = lists.filter(l => l.notificationEnabled);
  }

  const labelDigestSection = !isExplicitListTrigger ? formatLabelLowStockDigestSection(state) : { text: '', count: 0 };

  if (lists.length === 0 && labelDigestSection.count === 0) {
    return { success: true, results: [], messagesSent: 0 };
  }

  const channels = state.notificationChannels || [];
  const productsMap = new Map<string, any>();
  for (const p of state.products || []) {
    productsMap.set(p.id, p);
  }
  const metricMaps = buildInventoryMetricMaps(state);

  const results: any[] = [];
  const nowStr = new Date().toISOString();
  const dateLabel = new Date().toLocaleDateString();
  const notifiedListIds = new Set<string>();
  let messagesSent = 0;

  if (isExplicitListTrigger) {
    for (const list of lists) {
      const { text, hasItems } = formatListItemsReport(list, productsMap, state, metricMaps);
      if (!hasItems) continue;

      const resolvedDigest = resolveListChannelIdsForTrigger(list, 'digest', settings, channels);
      const resolvedCustom = resolveListChannelIdsForTrigger(list, 'custom_schedule', settings, channels);
      const resolvedImmediate = resolveListChannelIdsForTrigger(list, 'immediate', settings, channels);
      const targetChannelIds =
        resolvedDigest.length > 0
          ? resolvedDigest
          : resolvedCustom.length > 0
          ? resolvedCustom
          : resolvedImmediate;

      const title = `Freezer Tracker: ${list.name} (${dateLabel})`;
      const fullMessage = `Here is your requested report for list "${list.name}":\n\n` + text;

      const dispatchOut = await dispatchToChannels(targetChannelIds, title, fullMessage, state, {
        eventSource: mode === 'digest' ? 'daily_digest_separate' : 'manual_send_now',
        listId: list.id,
        listName: list.name,
        recipientOverride: list.notificationRecipientOverride
      });

      notifiedListIds.add(list.id);
      messagesSent += dispatchOut.results.filter(r => r.success).length;
      dispatchOut.results.forEach(r => results.push({ title, ...r }));
    }
  } else {
    const combinedBuckets = new Map<
      string,
      { channelId: string; recipientOverride?: string; sections: string[]; listIds: string[]; listNames: string[] }
    >();

    for (const list of lists) {
      const digestMode = resolveEffectiveDailyDigestMode(list);
      if (digestMode === 'none') continue;

      const { text, hasItems } = formatListItemsReport(list, productsMap, state, metricMaps);
      if (!hasItems) continue;

      const targetChannelIds = resolveListChannelIdsForTrigger(list, 'digest', settings, channels);
      const effectiveChannelIds = targetChannelIds.length > 0 ? targetChannelIds : ['__fallback_in_app__'];

      if (digestMode === 'combined') {
        for (const chId of effectiveChannelIds) {
          const override = (list.notificationRecipientOverride || '').trim();
          const bucketKey = `${chId}::${override}`;
          if (!combinedBuckets.has(bucketKey)) {
            combinedBuckets.set(bucketKey, {
              channelId: chId,
              recipientOverride: override || undefined,
              sections: [],
              listIds: [],
              listNames: []
            });
          }
          const bucket = combinedBuckets.get(bucketKey)!;
          bucket.sections.push(text);
          bucket.listIds.push(list.id);
          bucket.listNames.push(list.name);
        }
      } else {
        const title = `Freezer Tracker Digest: ${list.name} (${dateLabel})`;
        const fullMessage = `Here is your daily digest for list "${list.name}":\n\n` + text;
        const dispatchOut = await dispatchToChannels(targetChannelIds, title, fullMessage, state, {
          eventSource: 'daily_digest_separate',
          listId: list.id,
          listName: list.name,
          recipientOverride: list.notificationRecipientOverride
        });
        notifiedListIds.add(list.id);
        messagesSent += dispatchOut.results.filter(r => r.success).length;
        dispatchOut.results.forEach(r => results.push({ title, ...r }));
      }
    }

    // Append low-stock label alerts to Daily Digest when enabled
    if (labelDigestSection.count > 0) {
      const labelAlertCfg = parseLabelAlertSettings(state.appConfig);
      const enabledChannelSet = new Set(channels.filter((c: any) => c.enabled).map((c: any) => c.id));
      const candidateIds: string[] =
        labelAlertCfg.channelIds.length > 0
          ? labelAlertCfg.channelIds
          : (settings.defaultChannelIds || []);
      const resolvedIds: string[] = Array.from(new Set(candidateIds.filter(Boolean))).filter((id: string) =>
        enabledChannelSet.has(id)
      );
      const effectiveIds: string[] = resolvedIds.length > 0 ? resolvedIds : ['__fallback_in_app__'];
      const override = (labelAlertCfg.recipientOverride || '').trim();

      for (const chId of effectiveIds) {
        const bucketKey = `${chId}::${override}`;
        if (!combinedBuckets.has(bucketKey)) {
          combinedBuckets.set(bucketKey, {
            channelId: chId,
            recipientOverride: override || undefined,
            sections: [],
            listIds: [],
            listNames: []
          });
        }
        const bucket = combinedBuckets.get(bucketKey)!;
        bucket.sections.push(labelDigestSection.text);
        bucket.listNames.push('Label Inventory');
      }
    }

    for (const bucket of combinedBuckets.values()) {
      const title = `Freezer Tracker: Daily Combined Digest (${dateLabel})`;
      const fullMessage =
        `Daily Combined Inventory List Digest (${bucket.listNames.join(', ')}):\n\n` +
        bucket.sections.join('\n\n');
      const targetIds = bucket.channelId === '__fallback_in_app__' ? [] : [bucket.channelId];
      const dispatchOut = await dispatchToChannels(targetIds, title, fullMessage, state, {
        eventSource: 'daily_digest_combined',
        recipientOverride: bucket.recipientOverride,
        metadata: { listIds: bucket.listIds, listNames: bucket.listNames }
      });
      bucket.listIds.forEach(id => notifiedListIds.add(id));
      messagesSent += dispatchOut.results.filter(r => r.success).length;
      dispatchOut.results.forEach(r => results.push({ title, ...r }));
    }
  }

  if (notifiedListIds.size > 0 || results.length > 0) {
    state.customLists = (state.customLists || []).map(cl =>
      notifiedListIds.has(cl.id) ? { ...cl, lastNotifiedAt: nowStr } : cl
    );
    saveStateSync(state, ['custom_lists', 'notification_logs']);
    notifyInventoryUpdate();
  }

  if (!forceNow && !isExplicitListTrigger) {
    try {
      db.prepare(`UPDATE notification_settings SET lastDigestSentAt = ? WHERE id = 'global'`).run(nowStr);
    } catch (e) {
      console.error('Failed updating lastDigestSentAt:', e);
    }
  }

  return { success: true, results, messagesSent };
}

function getDateAndMinutesInTz(date: Date, timeZone: string) {
  return getDateAndTimeInTz(date, timeZone);
}

async function checkAndTriggerScheduledNotifications() {
  if (isDemoMode) return;
  try {
    let state = await loadState();
    const settings = state.notificationSettings?.[0];
    if (!settings) return;

    const now = new Date();
    const nowStr = now.toISOString();
    const userTz = settings.timezone || 'America/New_York';
    const currentInfo = getDateAndTimeInTz(now, userTz);

    // 1. Check Global Daily Digest Window
    if (settings.digestEnabled) {
      const digestTime = settings.digestTime || '20:00';
      const [targetHour, targetMinute] = digestTime.split(':').map(Number);
      const targetMinutes = (targetHour || 0) * 60 + (targetMinute || 0);

      let lastSentDateStr = '';
      if (settings.lastDigestSentAt) {
        const lastSentDate = new Date(settings.lastDigestSentAt);
        if (!isNaN(lastSentDate.getTime())) {
          lastSentDateStr = getDateAndTimeInTz(lastSentDate, userTz).dateStr;
        }
      }

      if (currentInfo.totalMinutes >= targetMinutes && currentInfo.dateStr !== lastSentDateStr) {
        console.log(`Daily digest scheduled time reached (${digestTime} ${userTz}). Triggering daily digest...`);
        settings.lastDigestSentAt = nowStr;
        try {
          db.prepare(`UPDATE notification_settings SET lastDigestSentAt = ? WHERE id = 'global'`).run(nowStr);
        } catch (e) {
          console.error('Failed to record lastDigestSentAt:', e);
        }
        await triggerNotification(undefined, false, 'digest');
        state = await loadState();
      }
    }

    // 2. Check Per-List Custom Schedules (Daily / Weekly / Interval)
    const channels = state.notificationChannels || [];
    const dueLists = (state.customLists || []).filter(
      (list: any) => list.notificationEnabled && isCustomScheduleDue(list.notificationCustomSchedule, now, userTz)
    );

    if (dueLists.length > 0) {
      const productsMap = new Map<string, any>();
      for (const p of state.products || []) {
        productsMap.set(p.id, p);
      }
      const metricMaps = buildInventoryMetricMaps(state);
      const updatedScheduleListIds = new Set<string>();
      const notifiedListIds = new Set<string>();
      let anyLogsCreated = false;

      for (const list of dueLists) {
        updatedScheduleListIds.add(list.id);
        const { text, hasItems } = formatListItemsReport(list, productsMap, state, metricMaps);
        if (!hasItems) continue;

        const targetChannelIds = resolveListChannelIdsForTrigger(list, 'custom_schedule', settings, channels);
        const dateLabel = now.toLocaleDateString();
        const title = `Freezer Tracker Scheduled Report: ${list.name} (${dateLabel})`;
        const fullMessage = `Scheduled notification for list "${list.name}":\n\n` + text;

        const dispatchOut = await dispatchToChannels(targetChannelIds, title, fullMessage, state, {
          eventSource: 'custom_schedule',
          listId: list.id,
          listName: list.name,
          recipientOverride: list.notificationRecipientOverride
        });
        if (dispatchOut.logs.length > 0) {
          anyLogsCreated = true;
        }
        notifiedListIds.add(list.id);
      }

      state.customLists = (state.customLists || []).map((cl: any) => {
        if (!updatedScheduleListIds.has(cl.id)) return cl;
        return {
          ...cl,
          ...(notifiedListIds.has(cl.id) ? { lastNotifiedAt: nowStr } : {}),
          notificationCustomSchedule: cl.notificationCustomSchedule
            ? { ...cl.notificationCustomSchedule, lastSentAt: nowStr }
            : cl.notificationCustomSchedule
        };
      });

      const tablesToSave = anyLogsCreated ? ['custom_lists', 'notification_logs'] : ['custom_lists'];
      saveStateSync(state, tablesToSave);
      notifyInventoryUpdate();
    }
  } catch (err) {
    console.error('Failed to run scheduled notifications check:', err);
  }
}

async function processImmediateNotificationsForAction(
  action: any,
  prevState: AppInventoryState,
  nextState: AppInventoryState
): Promise<void> {
  if (!action || !action.type || isDemoMode) return;
  try {
    const settings = nextState.notificationSettings?.[0];
    const channels = nextState.notificationChannels || [];
    const productsMap = new Map<string, any>((nextState.products || []).map((p: any) => [p.id, p]));
    const metricMaps = buildInventoryMetricMaps(nextState);
    let logsCreated = false;

    // 1. Immediate Item Added triggers
    if (action.type === 'TOGGLE_PRODUCT_ON_LIST' || action.type === 'BATCH_TOGGLE_PRODUCTS_ON_LIST') {
      const updates: Array<{ listId: string; productId: string }> =
        action.type === 'TOGGLE_PRODUCT_ON_LIST'
          ? [{ listId: action.payload?.listId, productId: action.payload?.productId }]
          : Array.isArray(action.payload?.updates)
          ? action.payload.updates
          : [];

      const newlyAddedByList = new Map<string, string[]>();
      const prevListsMap = new Map<string, any>((prevState.customLists || []).map((l: any) => [l.id, l]));
      const nextListsMap = new Map<string, any>((nextState.customLists || []).map((l: any) => [l.id, l]));

      for (const u of updates) {
        if (!u.listId || !u.productId) continue;
        const prevList = prevListsMap.get(u.listId);
        const nextList = nextListsMap.get(u.listId);
        if (!nextList) continue;

        const wasInList = Boolean(prevList?.items?.some((i: any) => i.productId === u.productId));
        const isInList = Boolean(nextList.items?.some((i: any) => i.productId === u.productId));
        if (!wasInList && isInList) {
          const existing = newlyAddedByList.get(u.listId) || [];
          if (!existing.includes(u.productId)) {
            existing.push(u.productId);
            newlyAddedByList.set(u.listId, existing);
          }
        }
      }

      for (const [listId, addedProductIds] of newlyAddedByList.entries()) {
        const list = nextListsMap.get(listId);
        if (
          !list ||
          !list.notificationEnabled ||
          !list.notificationImmediate?.enabled ||
          !list.notificationImmediate?.onItemAdded
        ) {
          continue;
        }

        const itemLines = addedProductIds.map((pid, idx) => {
          const prod = productsMap.get(pid);
          const item = (list.items || []).find((i: any) => i.productId === pid);
          const stockQty = metricMaps.onsiteCount.get(pid) || 0;
          const noteSuffix = list.allowNotes && item?.notes ? ` — Note: ${item.notes}` : '';
          return `${idx + 1}. ${prod?.name || 'Unknown Product'} (${prod?.primaryCategory || 'Uncategorized'}) | On-Site: ${stockQty}${noteSuffix}`;
        });

        const title =
          addedProductIds.length === 1
            ? `Item Added to ${list.name}: ${productsMap.get(addedProductIds[0])?.name || 'Product'}`
            : `${addedProductIds.length} Items Added to ${list.name}`;
        const message =
          `The following item(s) were just added to "${list.name}":\n\n` +
          itemLines.join('\n');

        const targetChannelIds = resolveListChannelIdsForTrigger(list, 'immediate', settings, channels);
        const out = await dispatchToChannels(targetChannelIds, title, message, nextState, {
          eventSource: 'immediate_item_added',
          listId: list.id,
          listName: list.name,
          recipientOverride: list.notificationRecipientOverride,
          metadata: { productIds: addedProductIds }
        });
        if (out.logs.length > 0) logsCreated = true;
      }
    }

    // 2. Immediate Inventory Threshold Breach triggers (edge-triggered)
    const stockOrThresholdActions = new Set([
      'ADD_MEAT_CUT',
      'BULK_ADD_MEAT_CUTS',
      'UPDATE_MEAT_QUANTITY',
      'BATCH_UPDATE_MEAT_QUANTITY',
      'MOVE_MEAT_QUANTITY',
      'SPLIT_MEAT_CUT',
      'RECONCILE_QUANTITIES',
      'ADD_OFFSITE_ENTRY',
      'UPDATE_OFFSITE_ENTRY',
      'DELETE_OFFSITE_ENTRY',
      'BULK_DELETE_OFFSITE_ENTRIES',
      'BULK_EDIT_OFFSITE_ENTRIES',
      'EXECUTE_MOVEMENT_ORDER',
      'EDIT_PRODUCT',
      'TOGGLE_PRODUCT_ON_LIST',
      'BATCH_TOGGLE_PRODUCTS_ON_LIST',
      'UPDATE_LIST_ITEM_THRESHOLD',
      'UPDATE_LIST_ITEM_CONTROL_SOURCE'
    ]);

    if (stockOrThresholdActions.has(action.type)) {
      const triggeredLists = detectNewlyBreachedListItems(prevState, nextState);
      for (const { list, breaches } of triggeredLists) {
        const lines = breaches.map(({ product, evaluation, item }, idx) => {
          const name = product?.name || 'Unknown Product';
          const op = evaluation.condition === 'max' ? '>' : '<';
          const noteSuffix = list.allowNotes && item.notes ? ` — Note: ${item.notes}` : '';
          return `${idx + 1}. ${name}: Current ${evaluation.controlSource} is ${evaluation.currentValue} (${op} threshold ${evaluation.thresholdValue})${noteSuffix}`;
        });

        const title = `Threshold Alert (${list.name}): ${breaches.length} item${breaches.length === 1 ? '' : 's'}`;
        const message =
          `Inventory threshold alert triggered for controlled list "${list.name}":\n\n` +
          lines.join('\n');

        const targetChannelIds = resolveListChannelIdsForTrigger(list, 'immediate', settings, channels);
        const out = await dispatchToChannels(targetChannelIds, title, message, nextState, {
          eventSource: 'immediate_threshold_breach',
          listId: list.id,
          listName: list.name,
          recipientOverride: list.notificationRecipientOverride,
          metadata: { breachedProductIds: breaches.map(b => b.item.productId) }
        });
        if (out.logs.length > 0) logsCreated = true;
      }
    }

    // 3. Dedicated Label Inventory Low-Stock Alerts (Global, Home Base, & Per-Processor)
    const labelAlertActions = new Set([
      'ADD_BUTCHER_ORDER',
      'EDIT_BUTCHER_ORDER',
      'DELETE_BUTCHER_ORDER',
      'ADD_OFFSITE_ENTRY',
      'UPDATE_OFFSITE_ENTRY',
      'DELETE_OFFSITE_ENTRY',
      'BULK_DELETE_OFFSITE_ENTRIES',
      'BULK_EDIT_OFFSITE_ENTRIES',
      'RECEIVE_LABEL_STOCK',
      'TRANSFER_LABEL_STOCK',
      'ADJUST_LABEL_STOCK',
      'RECONCILE_LABEL_STOCK',
      'EDIT_LABEL_TYPE',
      'UPSERT_LABEL_PROCESSOR_CONFIG'
    ]);

    if (labelAlertActions.has(action.type)) {
      const labelBreaches = detectNewlyBreachedLabelAlerts(prevState, nextState);
      if (labelBreaches.length > 0) {
        const labelAlertCfg = parseLabelAlertSettings(nextState.appConfig);
        const enabledChannelSet = new Set(channels.filter((c: any) => c.enabled).map((c: any) => c.id));
        const candidateIds: string[] =
          labelAlertCfg.channelIds.length > 0
            ? labelAlertCfg.channelIds
            : (settings.defaultChannelIds || []);
        const targetChannelIds: string[] = Array.from(new Set(candidateIds.filter(Boolean))).filter((id: string) =>
          enabledChannelSet.has(id)
        );

        const lines = labelBreaches.map((b, idx) => {
          const scopeTag =
            b.scope === 'global'
              ? 'Global Reorder'
              : b.scope === 'home'
                ? 'Home Base Reserve'
                : b.locationName;
          const statusWord = b.currentLabels <= 0 ? 'OUT OF STOCK' : 'LOW STOCK';
          return `${idx + 1}. ${b.labelName} [${scopeTag}]: ${formatLabelCount(b.currentLabels)} labels (${b.rollsRemaining}) — Threshold ${formatLabelCount(b.thresholdLabels)} [${statusWord}]`;
        });

        const title =
          labelBreaches.length === 1
            ? `Label Alert: ${labelBreaches[0].labelName} (${labelBreaches[0].scope === 'global' ? 'Global' : labelBreaches[0].locationName})`
            : `Label Low-Stock Alert: ${labelBreaches.length} threshold(s) reached`;
        const message = `Low-stock label inventory alert:\n\n${lines.join('\n')}`;

        const out = await dispatchToChannels(targetChannelIds, title, message, nextState, {
          eventSource: 'label_low_stock_alert',
          recipientOverride: labelAlertCfg.recipientOverride || undefined,
          metadata: { breaches: labelBreaches }
        });
        if (out.logs.length > 0) logsCreated = true;
      }
    }

    if (logsCreated) {
      const freshState = loadStateSync();
      const existingIds = new Set((freshState.notificationLogs || []).map((l: any) => l.id));
      const newLogs = (nextState.notificationLogs || []).filter((l: any) => !existingIds.has(l.id));
      if (newLogs.length > 0) {
        freshState.notificationLogs = [...newLogs, ...(freshState.notificationLogs || [])].slice(0, 500);
        saveStateSync(freshState, ['notification_logs']);
        notifyInventoryUpdate();
      }
    }
  } catch (err) {
    console.error('Error processing immediate notifications for action:', err);
  }
}

// Check scheduled notifications every 5 minutes (supports daily digest & per-list custom schedules)
setInterval(() => {
  checkAndTriggerScheduledNotifications().catch(err => console.error('Error running scheduled notification checks:', err));
}, 5 * 60 * 1000);


// ---------------- AUTHENTICATION, SESSIONS, & RBAC HELPERS ----------------

const pinRateLimiter = new PinRateLimiter(5, 60_000, 10 * 60_000);
const RECOVERY_RUNTIME_SECRET = crypto.randomBytes(32).toString('hex');

function getRequestIp(req: any): string {
  return (req?.headers?.['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req?.socket?.remoteAddress || '';
}

function getRequestDeviceId(req: any): string {
  return String(
    req?.headers?.['x-device-id'] ||
    req?.body?.deviceId ||
    req?.body?.action?.deviceId ||
    req?.query?.deviceId ||
    ''
  ).trim();
}

function getRawSessionTokenFromReq(req: any): string {
  const headerToken = req?.headers?.['x-user-session'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const queryToken = req?.query?.userSession;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }
  const cookies = parseCookies(req?.headers?.cookie);
  if (cookies[USER_SESSION_COOKIE_NAME]) {
    return cookies[USER_SESSION_COOKIE_NAME];
  }
  return '';
}

function createRecoverySessionToken(recoveryPin: string): string {
  const issuedAt = String(Date.now());
  const hmacKey = `${RECOVERY_RUNTIME_SECRET}:${recoveryPin || 'no-pin'}`;
  const sig = crypto.createHmac('sha256', hmacKey).update(issuedAt).digest('hex');
  return `rec_${issuedAt}_${sig}`;
}

function isValidRecoverySessionToken(token: string, recoveryPin: string): boolean {
  if (!token || !token.startsWith('rec_')) return false;
  const parts = token.split('_');
  if (parts.length !== 3) return false;
  const issuedAt = parts[1];
  const sig = parts[2];
  const hmacKey = `${RECOVERY_RUNTIME_SECRET}:${recoveryPin || 'no-pin'}`;
  const expectedSig = crypto.createHmac('sha256', hmacKey).update(issuedAt).digest('hex');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function setSessionCookie(req: any, res: any, token: string) {
  res.setHeader(
    'Set-Cookie',
    buildSessionCookieHeader({
      token,
      isHttps: isHttpsRequest(req),
      maxAgeSeconds: 365 * 24 * 60 * 60
    })
  );
}

function clearSessionCookie(req: any, res: any) {
  res.setHeader(
    'Set-Cookie',
    buildSessionCookieHeader({
      token: '',
      isHttps: isHttpsRequest(req),
      maxAgeSeconds: 0
    })
  );
}

function setAuthNoStoreHeaders(res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

interface ResolvedUserAuthContext {
  usersConfigured: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isRecoverySession: boolean;
  recoveryModeActive: boolean;
  recoveryPinConfigured: boolean;
  recoverySource: 'none' | 'env' | 'ha_options';
  currentUser: any | null;
  currentSession: any | null;
}

function resolveUserContext(req: any): ResolvedUserAuthContext {
  if (!db) initDatabase();
  const usersConfigured = isUsersConfigured(db);
  const recovery = readRecoveryConfig();
  const rawToken = getRawSessionTokenFromReq(req);

  if (recovery.recoveryMode && rawToken && isValidRecoverySessionToken(rawToken, recovery.recoveryPin)) {
    return {
      usersConfigured,
      isAuthenticated: true,
      isAdmin: true,
      isRecoverySession: true,
      recoveryModeActive: true,
      recoveryPinConfigured: recovery.recoveryPinConfigured,
      recoverySource: recovery.source,
      currentUser: {
        id: '__recovery_admin__',
        name: 'Recovery Admin',
        role: 'admin',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      currentSession: {
        id: '__recovery_session__',
        userId: '__recovery_admin__',
        userName: 'Recovery Admin',
        userRole: 'admin',
        createdAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        isCurrentSession: true
      }
    };
  }

  if (rawToken) {
    const resolved = resolveSessionToken(db, rawToken);
    if (resolved) {
      return {
        usersConfigured,
        isAuthenticated: true,
        isAdmin: resolved.user.role === 'admin',
        isRecoverySession: false,
        recoveryModeActive: recovery.recoveryMode,
        recoveryPinConfigured: recovery.recoveryPinConfigured,
        recoverySource: recovery.source,
        currentUser: resolved.user,
        currentSession: resolved.session
      };
    }
  }

  // If HA/env emergency recovery mode is toggled on WITHOUT a separate PIN, unlock admin recovery access immediately
  const openRecoveryOverride = recovery.recoveryMode && !recovery.recoveryPinConfigured;

  return {
    usersConfigured,
    isAuthenticated: openRecoveryOverride,
    isAdmin: !usersConfigured || openRecoveryOverride,
    isRecoverySession: openRecoveryOverride,
    recoveryModeActive: recovery.recoveryMode,
    recoveryPinConfigured: recovery.recoveryPinConfigured,
    recoverySource: recovery.source,
    currentUser: openRecoveryOverride
      ? {
          id: '__recovery_admin__',
          name: 'Recovery Admin',
          role: 'admin',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      : null,
    currentSession: null
  };
}

function requireSignedIn(req: any, res: any, next: any) {
  if (!db) initDatabase();
  const auth = resolveUserContext(req);
  if (!auth.isAuthenticated || !auth.currentUser || auth.currentUser.id === '__recovery_admin__') {
    return res.status(401).json({
      error: 'AUTH_REQUIRED',
      message: 'Please sign in with your user PIN to continue.'
    });
  }
  req.userAuth = auth;
  return next();
}

function requireAdmin(req: any, res: any, next: any) {
  if (!db) initDatabase();
  const auth = resolveUserContext(req);
  if (!auth.usersConfigured || auth.isAdmin) {
    req.userAuth = auth;
    return next();
  }
  if (!auth.isAuthenticated) {
    return res.status(401).json({
      error: 'AUTH_REQUIRED',
      message: 'Please sign in with an administrator account to access this setting.'
    });
  }
  return res.status(403).json({
    error: 'ADMIN_REQUIRED',
    message: 'Administrator privileges are required to perform this action.'
  });
}

function requireEditAuth(req: any, res: any, next: any) {
  if (!db) initDatabase();
  const auth = resolveUserContext(req);
  if (auth.usersConfigured && getRequireLoginForEdits(db) && !auth.isAuthenticated) {
    return res.status(401).json({
      error: 'AUTH_REQUIRED',
      code: 'LOGIN_REQUIRED_FOR_EDITS',
      message: 'Sign in with your user PIN to make changes to inventory.'
    });
  }
  req.userAuth = auth;
  return next();
}

function terminateLiveUserSessions(opts: { userId?: string; sessionId?: string; reason?: string }) {
  for (const [cid, client] of activeClients.entries()) {
    const matchUser = Boolean(opts.userId && client.userId === opts.userId);
    const matchSession = Boolean(opts.sessionId && client.sessionId === opts.sessionId);
    if (matchUser || matchSession) {
      try {
        if (client.res) {
          client.res.write(
            `data: ${JSON.stringify({
              type: 'session_revoked',
              userId: opts.userId,
              sessionId: opts.sessionId,
              reason: opts.reason || 'SESSION_REVOKED'
            })}\n\n`
          );
          client.res.end();
        }
      } catch (e) {}
      activeClients.delete(cid);
    }
  }
  broadcastSSE({ type: 'auth_changed', userId: opts.userId, sessionId: opts.sessionId });
}

function handleAuthError(res: any, err: any) {
  if (err instanceof AuthError) {
    return res.status(err.statusCode).json({ error: err.code, message: err.message });
  }
  console.error('Auth/Admin endpoint error:', err);
  return res.status(500).json({ error: 'SERVER_ERROR', message: err?.message || 'Unexpected authentication error.' });
}

// Public Auth & Lockout Recovery Endpoints
app.get('/api/auth/status', (req, res) => {
  try {
    setAuthNoStoreHeaders(res);
    if (!db) initDatabase();
    if (!db || lastDbInitError) {
      const haCfg = readHaBackupRecoveryConfig();
      const recovery = readRecoveryConfig();
      return res.json({
        usersConfigured: false,
        isAuthenticated: false,
        isAdmin: false,
        requireLoginForEdits: false,
        currentUser: null,
        currentSessionId: null,
        recoveryModeActive: recovery.recoveryMode || haCfg.backupRecoveryMode,
        recoveryPinConfigured: recovery.recoveryPinConfigured || haCfg.recoveryPinConfigured,
        recoverySource: haCfg.source !== 'none' ? haCfg.source : recovery.source,
        availableUsers: [],
        dbHealthy: false,
        dbError: lastDbInitError || 'Database failed to initialize.'
      });
    }
    const auth = resolveUserContext(req);
    const deviceId = getRequestDeviceId(req);
    const availableUsers = listAvailableUsers(db);
    res.json({
      usersConfigured: auth.usersConfigured,
      isAuthenticated: auth.isAuthenticated,
      isAdmin: auth.isAdmin,
      requireLoginForEdits: getRequireLoginForEdits(db),
      currentUser: auth.currentUser,
      currentSessionId: auth.currentSession?.id || null,
      currentDeviceId: deviceId || undefined,
      recoveryModeActive: auth.recoveryModeActive,
      recoveryPinConfigured: auth.recoveryPinConfigured,
      recoverySource: auth.recoverySource,
      availableUsers
    });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/auth/setup-first-admin', (req, res) => {
  try {
    if (!db) initDatabase();
    const { name, pin, deviceName, requireLoginForEdits } = req.body || {};
    const deviceId = getRequestDeviceId(req) || (req.body?.deviceId ? String(req.body.deviceId).trim() : '');
    const ip = getRequestIp(req);
    const userAgent = (req.headers['user-agent'] as string) || '';
    const clientMeta = extractClientInfoFromReq(req);

    const created = setupFirstAdmin(db, {
      name,
      pin,
      requireLoginForEdits,
      deviceId: deviceId || undefined,
      deviceName: deviceName || clientMeta.deviceName,
      clientDevice: clientMeta.clientDevice,
      clientInfo: clientMeta.clientInfo,
      isPwa: clientMeta.isPwa,
      ip,
      userAgent
    });

    setAuthNoStoreHeaders(res);
    setSessionCookie(req, res, created.sessionToken);
    broadcastSSE({ type: 'auth_changed', userId: created.user.id });
    notifyInventoryUpdate();
    res.json({
      success: true,
      user: created.user,
      session: created.session,
      sessionToken: created.sessionToken,
      requireLoginForEdits: created.requireLoginForEdits
    });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    if (!db) initDatabase();
    const { name, pin, deviceName } = req.body || {};
    const deviceId = getRequestDeviceId(req) || (req.body?.deviceId ? String(req.body.deviceId).trim() : '');
    const ip = getRequestIp(req);
    const rateKey = deviceId ? `device:${deviceId}` : `ip:${ip || 'unknown'}`;

    const check = pinRateLimiter.check(rateKey);
    if (!check.allowed) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        retryAfterSeconds: check.retryAfterSeconds,
        message: `Too many failed PIN attempts. Try again in ${check.retryAfterSeconds}s.`
      });
    }

    const user = authenticateUserPin(db, { name, pin });
    if (!user) {
      const fail = pinRateLimiter.recordFailure(rateKey);
      if (fail.locked) {
        return res.status(429).json({
          error: 'RATE_LIMITED',
          retryAfterSeconds: fail.retryAfterSeconds,
          message: `Too many failed PIN attempts. Try again in ${fail.retryAfterSeconds}s.`
        });
      }
      return res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        remainingAttempts: fail.remaining,
        message: 'Invalid user name or PIN.'
      });
    }

    pinRateLimiter.reset(rateKey);

    if (deviceId && !isDeviceAuthorized(deviceId)) {
      return res.status(403).json({
        error: 'DEVICE_REVOKED',
        message: 'This device has been revoked. Sign in from an authorized device to re-authorize it.'
      });
    }

    const userAgent = (req.headers['user-agent'] as string) || '';
    const clientMeta = extractClientInfoFromReq(req);
    if (deviceId) {
      linkDeviceToUser(db, {
        deviceId,
        userId: user.id,
        deviceName: deviceName || clientMeta.deviceName,
        operatorName: user.name,
        clientDevice: clientMeta.clientDevice,
        clientInfo: clientMeta.clientInfo,
        isPwa: clientMeta.isPwa,
        ip,
        userAgent
      });
    }

    const { sessionToken, session } = createSession(db, {
      userId: user.id,
      deviceId: deviceId || undefined,
      deviceName: deviceName || clientMeta.deviceName,
      userAgent,
      ip
    });

    setAuthNoStoreHeaders(res);
    setSessionCookie(req, res, sessionToken);
    broadcastSSE({ type: 'auth_changed', userId: user.id });

    res.json({
      success: true,
      user,
      session,
      sessionToken
    });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/auth/recovery-login', (req, res) => {
  try {
    if (!db) initDatabase();
    const recovery = readRecoveryConfig();
    if (!recovery.recoveryMode) {
      return res.status(403).json({
        error: 'RECOVERY_DISABLED',
        message: 'Emergency recovery mode is not enabled on this server.'
      });
    }

    const deviceId = getRequestDeviceId(req);
    const ip = getRequestIp(req);
    const rateKey = `recovery:${deviceId || ip || 'unknown'}`;
    const check = pinRateLimiter.check(rateKey);
    if (!check.allowed) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        retryAfterSeconds: check.retryAfterSeconds,
        message: `Too many failed recovery attempts. Try again in ${check.retryAfterSeconds}s.`
      });
    }

    if (recovery.recoveryPinConfigured) {
      const entered = String(req.body?.pin || '').trim();
      if (!verifyRecoveryPin(entered, recovery.recoveryPin)) {
        const fail = pinRateLimiter.recordFailure(rateKey);
        return res.status(fail.locked ? 429 : 401).json({
          error: fail.locked ? 'RATE_LIMITED' : 'INVALID_RECOVERY_PIN',
          retryAfterSeconds: fail.retryAfterSeconds || undefined,
          message: fail.locked
            ? `Too many failed attempts. Try again in ${fail.retryAfterSeconds}s.`
            : 'Invalid Home Assistant recovery PIN.'
        });
      }
    }

    pinRateLimiter.reset(rateKey);
    const sessionToken = createRecoverySessionToken(recovery.recoveryPin);
    setAuthNoStoreHeaders(res);
    setSessionCookie(req, res, sessionToken);
    broadcastSSE({ type: 'auth_changed' });
    res.json({
      success: true,
      sessionToken,
      recoverySource: recovery.source
    });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/auth/logout', (req, res) => {
  try {
    setAuthNoStoreHeaders(res);
    if (!db) initDatabase();
    const rawToken = getRawSessionTokenFromReq(req);
    const resolved = rawToken ? resolveSessionToken(db, rawToken) : null;
    if (rawToken) {
      revokeSessionByToken(db, rawToken);
    }
    clearSessionCookie(req, res);
    if (resolved) {
      terminateLiveUserSessions({ sessionId: resolved.session.id, reason: 'USER_LOGOUT' });
    } else {
      broadcastSSE({ type: 'auth_changed' });
    }
    res.json({ success: true });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

// Self-Service Account & Owned Device Endpoints
app.post('/api/account/change-pin', requireSignedIn, (req: any, res) => {
  try {
    const auth = req.userAuth as ResolvedUserAuthContext;
    const deviceId = getRequestDeviceId(req);
    const ip = getRequestIp(req);
    const rateKey = `changepin:${auth.currentUser.id}:${deviceId || ip || 'unknown'}`;
    const check = pinRateLimiter.check(rateKey);
    if (!check.allowed) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        retryAfterSeconds: check.retryAfterSeconds,
        message: `Too many failed PIN attempts. Try again in ${check.retryAfterSeconds}s.`
      });
    }

    const { currentPin, newPin } = req.body || {};
    try {
      const updated = changeOwnPin(db, auth.currentUser.id, String(currentPin || ''), String(newPin || ''));
      pinRateLimiter.reset(rateKey);
      res.json({ success: true, user: updated });
    } catch (err: any) {
      if (err instanceof AuthError && err.code === 'INVALID_CURRENT_PIN') {
        pinRateLimiter.recordFailure(rateKey);
      }
      throw err;
    }
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.get('/api/account/devices', requireSignedIn, (req: any, res) => {
  try {
    const auth = req.userAuth as ResolvedUserAuthContext;
    const currentDeviceId = getRequestDeviceId(req);
    const onlineDeviceIds = new Set(
      Array.from(activeClients.values())
        .filter(c => c.deviceId && (Date.now() - c.lastActive < 20000))
        .map(c => c.deviceId as string)
    );
    const devices = listDevicesForUser(db, auth.currentUser.id, currentDeviceId, onlineDeviceIds);
    const sessions = listSessionsSummary(db, {
      userId: auth.currentUser.id,
      currentSessionId: auth.currentSession?.id || null
    });
    res.json({ success: true, devices, sessions });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.put('/api/account/devices/:id', requireSignedIn, (req: any, res) => {
  try {
    const auth = req.userAuth as ResolvedUserAuthContext;
    const deviceId = req.params.id;
    assertDeviceOwnedByUser(db, deviceId, auth.currentUser.id);
    const { name, notes } = req.body || {};
    db.prepare(`
      UPDATE pwa_devices
      SET name = COALESCE(?, name),
          notes = COALESCE(?, notes),
          lastSeen = ?
      WHERE id = ? AND userId = ?
    `).run(
      name !== undefined && String(name).trim() ? String(name).trim() : null,
      notes !== undefined ? String(notes) : null,
      new Date().toISOString(),
      deviceId,
      auth.currentUser.id
    );
    res.json({ success: true });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/account/devices/:id/revoke', requireSignedIn, (req: any, res) => {
  try {
    const auth = req.userAuth as ResolvedUserAuthContext;
    const deviceId = req.params.id;
    assertDeviceOwnedByUser(db, deviceId, auth.currentUser.id);
    db.prepare("UPDATE pwa_devices SET status = 'revoked' WHERE id = ? AND userId = ?").run(
      deviceId,
      auth.currentUser.id
    );
    revokeSessionsForDevice(db, deviceId, auth.currentUser.id);
    for (const [cid, client] of activeClients.entries()) {
      if (client.deviceId === deviceId) {
        try {
          if (client.res) {
            client.res.write(`data: ${JSON.stringify({ type: 'device_revoked', deviceId, error: 'DEVICE_REVOKED' })}\n\n`);
            client.res.end();
          }
        } catch (e) {}
        activeClients.delete(cid);
      }
    }
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    broadcastSSE({ type: 'auth_changed', userId: auth.currentUser.id });
    res.json({ success: true, status: 'revoked' });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/account/devices/:id/authorize', requireSignedIn, (req: any, res) => {
  try {
    const auth = req.userAuth as ResolvedUserAuthContext;
    const deviceId = req.params.id;
    assertDeviceOwnedByUser(db, deviceId, auth.currentUser.id);
    db.prepare("UPDATE pwa_devices SET status = 'authorized' WHERE id = ? AND userId = ?").run(
      deviceId,
      auth.currentUser.id
    );
    res.json({ success: true, status: 'authorized' });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.delete('/api/account/devices/:id', requireSignedIn, (req: any, res) => {
  try {
    const auth = req.userAuth as ResolvedUserAuthContext;
    const deviceId = req.params.id;
    assertDeviceOwnedByUser(db, deviceId, auth.currentUser.id);
    revokeSessionsForDevice(db, deviceId, auth.currentUser.id);
    db.prepare('DELETE FROM pwa_devices WHERE id = ? AND userId = ?').run(deviceId, auth.currentUser.id);
    broadcastSSE({ type: 'auth_changed', userId: auth.currentUser.id });
    res.json({ success: true });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

// Admin Master User & Session Management Endpoints
app.get('/api/admin/users', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const users = listUsersSummary(db);
    res.json({ success: true, users });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/admin/users', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const { name, role, pin, isActive } = req.body || {};
    const user = createUser(db, { name, role, pin, isActive });
    broadcastSSE({ type: 'auth_changed', userId: user.id });
    res.json({ success: true, user });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.put('/api/admin/users/:id', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const { name, role, isActive } = req.body || {};
    const user = updateUser(db, req.params.id, { name, role, isActive });
    if (isActive === false) {
      terminateLiveUserSessions({ userId: req.params.id, reason: 'USER_DEACTIVATED' });
    } else {
      broadcastSSE({ type: 'auth_changed', userId: req.params.id });
    }
    res.json({ success: true, user });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/admin/users/:id/reset-pin', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const { pin, revokeSessions } = req.body || {};
    const user = resetUserPin(db, req.params.id, String(pin || ''));
    if (revokeSessions) {
      revokeAllSessionsForUser(db, req.params.id);
      terminateLiveUserSessions({ userId: req.params.id, reason: 'PIN_RESET' });
    }
    res.json({ success: true, user });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/admin/users/:id/revoke-sessions', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const count = revokeAllSessionsForUser(db, req.params.id);
    terminateLiveUserSessions({ userId: req.params.id, reason: 'ADMIN_REVOKED' });
    res.json({ success: true, revokedCount: count });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    deleteUser(db, req.params.id);
    terminateLiveUserSessions({ userId: req.params.id, reason: 'USER_DELETED' });
    res.json({ success: true });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.get('/api/admin/sessions', requireAdmin, (req: any, res) => {
  try {
    if (!db) initDatabase();
    const auth = req.userAuth as ResolvedUserAuthContext;
    const sessions = listSessionsSummary(db, {
      userId: typeof req.query?.userId === 'string' && req.query.userId ? req.query.userId : undefined,
      currentSessionId: auth.currentSession?.id || null
    });
    res.json({ success: true, sessions });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/admin/sessions/:id/revoke', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const revoked = revokeSession(db, req.params.id);
    terminateLiveUserSessions({ sessionId: req.params.id, reason: 'ADMIN_REVOKED' });
    res.json({ success: true, revoked });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.put('/api/admin/auth-policy', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const { requireLoginForEdits } = req.body || {};
    if (typeof requireLoginForEdits !== 'boolean') {
      return res.status(400).json({ error: 'INVALID_POLICY', message: 'requireLoginForEdits boolean is required.' });
    }
    const updated = setRequireLoginForEdits(db, requireLoginForEdits);
    broadcastSSE({ type: 'auth_changed' });
    notifyInventoryUpdate();
    res.json({ success: true, requireLoginForEdits: updated });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.get('/api/admin/legacy-users', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const currentDeviceId = getRequestDeviceId(req);
    const onlineDeviceIds = new Set(
      Array.from(activeClients.values())
        .filter((c) => c.deviceId && (Date.now() - c.lastActive < 20000))
        .map((c) => c.deviceId as string)
    );
    const groups = listLegacyUnlinkedGroups(db, currentDeviceId, onlineDeviceIds);
    res.json({ success: true, groups });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.post('/api/admin/legacy-users/migrate', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const { mode, sourceOperatorKey, newName, role, pin, targetUserId, deviceIds } = req.body || {};
    let resultUser: any = null;
    let migratedCount = 0;

    if (mode === 'link') {
      if (!targetUserId) {
        return res.status(400).json({ error: 'TARGET_USER_REQUIRED', message: 'Select an existing user account to link devices to.' });
      }
      const linked = linkLegacyOperatorToUser(db, {
        sourceOperatorKey: sourceOperatorKey || '__unassigned__',
        targetUserId: String(targetUserId),
        deviceIds: Array.isArray(deviceIds) ? deviceIds : undefined
      });
      resultUser = linked.user;
      migratedCount = linked.linkedDeviceCount;
    } else {
      const migrated = migrateLegacyOperatorToUser(db, {
        sourceOperatorKey: sourceOperatorKey || '__unassigned__',
        newName,
        role: role === 'admin' ? 'admin' : 'user',
        pin: String(pin || ''),
        deviceIds: Array.isArray(deviceIds) ? deviceIds : undefined
      });
      resultUser = migrated.user;
      migratedCount = migrated.migratedDeviceCount;
    }

    if (resultUser) {
      for (const client of activeClients.values()) {
        if (client.deviceId) {
          const devRow = db.prepare('SELECT userId FROM pwa_devices WHERE id = ?').get(client.deviceId) as any;
          if (devRow?.userId === resultUser.id) {
            client.userId = resultUser.id;
            client.userName = resultUser.name;
            client.userRole = resultUser.role;
          }
        }
      }
    }

    broadcastSSE({ type: 'auth_changed', userId: resultUser?.id });
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    res.json({ success: true, user: resultUser, migratedCount });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});

app.put('/api/admin/devices/:id/assign-user', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const deviceId = req.params.id;
    const rawUserId = req.body?.userId;
    const targetUserId = rawUserId === null || rawUserId === '' || rawUserId === undefined ? null : String(rawUserId);
    const device = assignDeviceToUser(db, deviceId, targetUserId);

    for (const client of activeClients.values()) {
      if (client.deviceId === deviceId) {
        client.userId = device.userId;
        if (device.operator) client.userName = device.operator;
      }
    }
    broadcastSSE({ type: 'auth_changed', userId: device.userId });
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    res.json({ success: true, device });
  } catch (err: any) {
    handleAuthError(res, err);
  }
});


// [TEMP] Temporary voice prompt capture routes (delete when voice model is built out)
registerTempVoicePromptRoutes(app, DATA_DIR, requireEditAuth);

// ---------------- APP CONFIG DB TABLE ENDPOINTS ----------------

app.get('/api/app-config', (req, res) => {
  try {
    if (!db) initDatabase();
    const rows = db.prepare('SELECT key, value, updatedAt FROM app_config').all() as any[];
    const configs: Record<string, string> = {};
    const items: any[] = [];
    rows.forEach(r => {
      configs[r.key] = r.value;
      items.push({ key: r.key, value: r.value, updatedAt: r.updatedAt });
    });
    res.json({ configs, items });
  } catch (err: any) {
    console.error('Error fetching app_config:', err);
    res.status(500).json({ error: 'Failed to retrieve app config.', details: err.message });
  }
});

app.get('/api/app-config/:key', (req, res) => {
  try {
    if (!db) initDatabase();
    const key = req.params.key;
    const row = db.prepare('SELECT key, value, updatedAt FROM app_config WHERE key = ?').get(key) as any;
    if (row) {
      res.json({ key: row.key, value: row.value, updatedAt: row.updatedAt });
    } else {
      res.status(404).json({ error: `Config key "${key}" not found.`, key, value: null });
    }
  } catch (err: any) {
    console.error(`Error fetching app_config key "${req.params.key}":`, err);
    res.status(500).json({ error: 'Failed to retrieve app config key.', details: err.message });
  }
});

app.delete('/api/app-config/:key', requireAdmin, async (req, res) => {
  try {
    if (!db) initDatabase();
    const key = req.params.key;
    let deleted = false;
    if (key && typeof key === 'string' && key.trim()) {
      db.prepare('DELETE FROM app_config WHERE key = ?').run(key.trim());
      deleted = true;
    }
    const rows = db.prepare('SELECT key, value, updatedAt FROM app_config').all() as any[];
    const resultConfigs: Record<string, string> = {};
    rows.forEach(r => {
      resultConfigs[r.key] = r.value;
    });
    if (deleted) {
      try {
        const sourceClientId = (req.headers['x-client-id'] as string) || null;
        broadcastSSE({ type: 'app_config_updated', appConfig: rows, sourceClientId });
      } catch (sseErr) {
        console.error('Failed to broadcast app_config update on delete:', sseErr);
      }
    }
    res.json({ success: true, deletedKey: key, configs: resultConfigs, appConfig: rows });
  } catch (err: any) {
    console.error(`Error deleting app_config key "${req.params.key}":`, err);
    res.status(500).json({ error: 'Failed to delete app config key.', details: err.message });
  }
});

app.post('/api/app-config', async (req, res) => {
  try {
    if (!db) initDatabase();
    const auth = resolveUserContext(req);
    if (canNonAdminWriteAppConfig(req.body)) {
      if (auth.usersConfigured && getRequireLoginForEdits(db) && !auth.isAuthenticated) {
        return res.status(401).json({
          error: 'AUTH_REQUIRED',
          code: 'LOGIN_REQUIRED_FOR_EDITS',
          message: 'Sign in with your user PIN to update Operations Settings.'
        });
      }
    } else if (auth.usersConfigured && !auth.isAdmin) {
      if (!auth.isAuthenticated) {
        return res.status(401).json({
          error: 'AUTH_REQUIRED',
          message: 'Please sign in with an administrator account to access this setting.'
        });
      }
      return res.status(403).json({
        error: 'ADMIN_REQUIRED',
        message: 'Administrator privileges are required to perform this action.'
      });
    }
    (req as any).userAuth = auth;

    const { key, value, configs } = req.body;
    const nowIso = new Date().toISOString();

    const upsertStmt = db.prepare(`
      INSERT INTO app_config (key, value, updatedAt)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt
    `);

    const deleteStmt = db.prepare('DELETE FROM app_config WHERE key = ?');
    const updatedKeys: string[] = [];

    const tx = db.transaction(() => {
      if (configs && typeof configs === 'object') {
        for (const [k, v] of Object.entries(configs)) {
          if (typeof k === 'string' && k.trim()) {
            const cleanK = k.trim();
            if (cleanK === 'pwa_custom_url' && (!v || (typeof v === 'string' && !v.trim()))) {
              deleteStmt.run(cleanK);
              updatedKeys.push(cleanK);
            } else {
              const valStr = typeof v === 'string' ? v : JSON.stringify(v);
              upsertStmt.run(cleanK, valStr, nowIso);
              updatedKeys.push(cleanK);
            }
          }
        }
      }
      if (key && typeof key === 'string' && key.trim()) {
        const cleanKey = key.trim();
        if (cleanKey === 'pwa_custom_url' && (!value || (typeof value === 'string' && !value.trim()))) {
          deleteStmt.run(cleanKey);
          if (!updatedKeys.includes(cleanKey)) {
            updatedKeys.push(cleanKey);
          }
        } else {
          const valStr = typeof value === 'string' ? value : JSON.stringify(value ?? '');
          upsertStmt.run(cleanKey, valStr, nowIso);
          if (!updatedKeys.includes(cleanKey)) {
            updatedKeys.push(cleanKey);
          }
        }
      }
    });

    tx();

    // Return the latest complete configs and broadcast lightweight app_config update to all connected clients
    const rows = db.prepare('SELECT key, value, updatedAt FROM app_config').all() as any[];
    const resultConfigs: Record<string, string> = {};
    rows.forEach(r => {
      resultConfigs[r.key] = r.value;
    });

    try {
      const sourceClientId = (req.headers['x-client-id'] as string) || null;
      broadcastSSE({ type: 'app_config_updated', appConfig: rows, sourceClientId });
    } catch (sseErr) {
      console.error('Failed to broadcast app_config update:', sseErr);
    }

    res.json({ success: true, updatedKeys, configs: resultConfigs, appConfig: rows });
  } catch (err: any) {
    console.error('Error saving app_config:', err);
    res.status(500).json({ error: 'Failed to save app config.', details: err.message });
  }
});

app.get('/api/version', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    version: APP_VERSION,
    timestamp: new Date().toISOString()
  });
});

app.get('/api/config', (req, res) => {
  try {
    if (!db) initDatabase();
    const rows = db.prepare('SELECT key, value, updatedAt FROM app_config').all() as any[];
    const configs: Record<string, string> = {};
    const items: any[] = [];
    rows.forEach(r => {
      configs[r.key] = r.value;
      items.push({ key: r.key, value: r.value, updatedAt: r.updatedAt });
    });
    res.json({ configs, items, ...configs });
  } catch (err: any) {
    console.error('Error fetching config:', err);
    res.status(500).json({ error: 'Failed to retrieve config.', details: err.message });
  }
});

app.get('/api/config/:key', (req, res) => {
  try {
    if (!db) initDatabase();
    const key = req.params.key;
    const row = db.prepare('SELECT key, value, updatedAt FROM app_config WHERE key = ?').get(key) as any;
    if (row) {
      res.json({ key: row.key, value: row.value, updatedAt: row.updatedAt });
    } else {
      res.status(404).json({ error: `Config key "${key}" not found.`, key, value: null });
    }
  } catch (err: any) {
    console.error(`Error fetching config key "${req.params.key}":`, err);
    res.status(500).json({ error: 'Failed to retrieve config key.', details: err.message });
  }
});

app.post('/api/config', requireAdmin, (req, res) => {
  try {
    if (!db) initDatabase();
    const { key, value, configs } = req.body;
    const nowIso = new Date().toISOString();

    const upsertStmt = db.prepare(`
      INSERT INTO app_config (key, value, updatedAt)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt
    `);

    const updatedKeys: string[] = [];

    const tx = db.transaction(() => {
      if (configs && typeof configs === 'object') {
        for (const [k, v] of Object.entries(configs)) {
          if (typeof k === 'string' && k.trim()) {
            const valStr = typeof v === 'string' ? v : JSON.stringify(v);
            upsertStmt.run(k.trim(), valStr, nowIso);
            updatedKeys.push(k.trim());
          }
        }
      }
      if (key && typeof key === 'string' && key.trim()) {
        const valStr = typeof value === 'string' ? value : JSON.stringify(value ?? '');
        upsertStmt.run(key.trim(), valStr, nowIso);
        if (!updatedKeys.includes(key.trim())) {
          updatedKeys.push(key.trim());
        }
      }
    });

    tx();

    const rows = db.prepare('SELECT key, value, updatedAt FROM app_config').all() as any[];
    const resultConfigs: Record<string, string> = {};
    rows.forEach(r => {
      resultConfigs[r.key] = r.value;
    });

    res.json({ success: true, updatedKeys, configs: resultConfigs });
  } catch (err: any) {
    console.error('Error saving config:', err);
    res.status(500).json({ error: 'Failed to save config.', details: err.message });
  }
});





// ---------------- DEMO MODE ENDPOINTS ----------------

app.get('/api/demo/status', (req, res) => {
  try {
    res.json({ isDemoMode: !!isDemoMode });
  } catch (err: any) {
    res.status(500).json({ error: `Failed to get demo mode status: ${err.message}` });
  }
});

app.post('/api/demo/start', requireAdmin, async (req, res) => {
  try {
    console.log('Initiating demo mode...');
    if (isDemoMode && db) {
      return res.json({ success: true, isDemoMode: true, message: 'Already inside demo mode.' });
    }

    if (db) {
      try {
        db.pragma('wal_checkpoint(TRUNCATE)');
        db.close();
      } catch (e) {
        console.warn('Warning closing active database for demo clone:', e);
      }
      db = null;
    }

    const demoPath = path.join(DATA_DIR, 'inventory_demo.db');
    const demoWal = `${demoPath}-wal`;
    const demoShm = `${demoPath}-shm`;

    if (fs.existsSync(demoPath)) {
      try { fs.unlinkSync(demoPath); } catch (e) {}
    }
    if (fs.existsSync(demoWal)) {
      try { fs.unlinkSync(demoWal); } catch (e) {}
    }
    if (fs.existsSync(demoShm)) {
      try { fs.unlinkSync(demoShm); } catch (e) {}
    }

    // Copy the current active database to be the starting point of the demo playground
    if (fs.existsSync(SQLITE_DB_PATH)) {
      fs.copyFileSync(SQLITE_DB_PATH, demoPath);
    }

    // Update global flag and re-init with demo database
    isDemoMode = true;
    initDatabase();
    
    // Broadcast state update to everyone
    notifyInventoryUpdate();

    res.json({ success: true, isDemoMode: true, message: 'Entered demo mode. All changes are temporary.' });
  } catch (err: any) {
    console.error('Failed to start demo mode:', err);
    isDemoMode = false;
    try {
      initDatabase();
    } catch (revertErr) {
      console.error('Failed to revert to live database after demo error:', revertErr);
    }
    res.status(500).json({ error: `Failed to start demo: ${err.message}` });
  }
});

app.post('/api/demo/end', requireAdmin, async (req, res) => {
  try {
    console.log('Exiting demo mode...');

    if (db) {
      try {
        db.close();
      } catch (e) {
        // ignore
      }
      db = null;
    }

    const demoPath = path.join(DATA_DIR, 'inventory_demo.db');
    const demoWal = `${demoPath}-wal`;
    const demoShm = `${demoPath}-shm`;

    // Discard the temporary database
    try {
      if (fs.existsSync(demoPath)) fs.unlinkSync(demoPath);
      if (fs.existsSync(demoWal)) fs.unlinkSync(demoWal);
      if (fs.existsSync(demoShm)) fs.unlinkSync(demoShm);
    } catch (e) {
      console.warn('Failed to completely delete demo db files:', e);
    }

    // Update global flag and re-init live database
    isDemoMode = false;
    initDatabase();

    // Broadcast state update to everyone
    notifyInventoryUpdate();

    res.json({ success: true, isDemoMode: false, message: 'Exited demo mode. Restored live database.' });
  } catch (err: any) {
    console.error('Failed to end demo mode:', err);
    isDemoMode = false;
    try {
      initDatabase();
    } catch (revertErr) {}
    res.status(500).json({ error: `Failed to end demo: ${err.message}` });
  }
});


// ---------------- LAST-RESORT FAILSAFE BACKUP & RECOVERY ENDPOINTS ----------------
// These routes operate directly on /data/backups and /data/options.json so they
// remain functional even when SQLite initialization or database loading fails.

const failsafeChunkUploads: Record<string, {
  filename: string;
  tempPath: string;
  receivedChunks: Set<number>;
  totalChunks: number;
  lastActive: number;
}> = {};

setInterval(() => {
  const now = Date.now();
  for (const uploadId of Object.keys(failsafeChunkUploads)) {
    if (now - failsafeChunkUploads[uploadId].lastActive > 15 * 60 * 1000) {
      try {
        if (fs.existsSync(failsafeChunkUploads[uploadId].tempPath)) {
          fs.unlinkSync(failsafeChunkUploads[uploadId].tempPath);
        }
      } catch {}
      delete failsafeChunkUploads[uploadId];
    }
  }
}, 60 * 1000);

function checkDatabaseHealth(): { healthy: boolean; error: string | null; dbPath: string } {
  const dbPath = getDatabasePath();
  if (lastDbInitError) {
    return { healthy: false, error: lastDbInitError, dbPath };
  }
  try {
    if (!db) {
      initDatabase();
    }
    if (!db || lastDbInitError) {
      return { healthy: false, error: lastDbInitError || 'Database connection unavailable.', dbPath };
    }
    db.prepare('SELECT 1').get();
    return { healthy: true, error: null, dbPath };
  } catch (err: any) {
    return { healthy: false, error: err?.message || String(err), dbPath };
  }
}

function resolveFailsafeContext(req: any) {
  const haCfg = readHaBackupRecoveryConfig();
  const authRecovery = readRecoveryConfig();
  const dbHealth = checkDatabaseHealth();

  const backupRecoveryMode = haCfg.backupRecoveryMode;
  const adminRecoveryMode = authRecovery.recoveryMode;
  const effectivePin = authRecovery.recoveryPin || haCfg.recoveryPin;
  const recoveryPinConfigured = Boolean(effectivePin);
  const recoverySource = haCfg.source !== 'none' ? haCfg.source : authRecovery.source;
  const rawToken = getRawSessionTokenFromReq(req);

  let authorized = false;

  if (
    (backupRecoveryMode || adminRecoveryMode || !dbHealth.healthy) &&
    rawToken &&
    isValidRecoverySessionToken(rawToken, effectivePin)
  ) {
    authorized = true;
  } else if (dbHealth.healthy) {
    try {
      const auth = resolveUserContext(req);
      if (!auth.usersConfigured || auth.isAdmin) {
        authorized = true;
      } else if (backupRecoveryMode && !recoveryPinConfigured) {
        authorized = true;
      }
    } catch {
      if (backupRecoveryMode && !recoveryPinConfigured) {
        authorized = true;
      }
    }
  } else {
    // Database is unhealthy/unreachable: allow failsafe access unless admin_recovery_pin is set
    authorized = !recoveryPinConfigured;
  }

  return {
    backupRecoveryMode,
    adminRecoveryMode,
    effectivePin,
    recoveryPinConfigured,
    recoverySource,
    dbHealth,
    authorized,
  };
}

function requireFailsafeAuth(req: any, res: any, next: any) {
  const ctx = resolveFailsafeContext(req);
  if (!ctx.authorized) {
    return res.status(ctx.recoveryPinConfigured && (ctx.backupRecoveryMode || ctx.adminRecoveryMode || !ctx.dbHealth.healthy) ? 401 : 403).json({
      error: 'FAILSAFE_AUTH_REQUIRED',
      recoveryPinConfigured: ctx.recoveryPinConfigured,
      message: ctx.recoveryPinConfigured
        ? 'Enter your configured admin_recovery_pin to unlock Failsafe Backup & Recovery.'
        : 'Enable backup_recovery_mode in Home Assistant Add-on Configuration or sign in as an Administrator.'
    });
  }
  req.failsafeCtx = ctx;
  next();
}

function createPreRestoreSafetyBackup(): string | null {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    const sourcePath = fs.existsSync(SQLITE_DB_PATH) ? SQLITE_DB_PATH : getDatabasePath();
    if (!sourcePath || !fs.existsSync(sourcePath)) return null;
    const stats = fs.statSync(sourcePath);
    if (!stats.isFile() || stats.size < 16) return null;
    const ts = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const safetyFilename = `pre_failsafe_restore_${ts}.db`;
    fs.copyFileSync(sourcePath, path.join(BACKUPS_DIR, safetyFilename));
    return safetyFilename;
  } catch (err) {
    console.warn('[Failsafe] Could not create pre-restore safety backup:', err);
    return null;
  }
}

async function executeFailsafeFullRestore(filepath: string, safeFilename: string): Promise<{ message: string; safetyBackup?: string | null }> {
  const ext = path.extname(safeFilename).toLowerCase();

  if (ext === '.db') {
    const check = verifySqliteSnapshotFile(filepath);
    if (!check.valid) {
      throw new Error(check.error || 'Invalid SQLite backup file.');
    }

    const safetyBackup = createPreRestoreSafetyBackup();

    try {
      if (db) db.close();
    } catch {}
    db = null;
    isDemoMode = false;
    isPreviewMode = false;
    previewBackupFilename = null;
    activeDbPathOverride = null;
    isDatabasePopulated = false;

    const targetDbPath = SQLITE_DB_PATH;
    const walPath = `${targetDbPath}-wal`;
    const shmPath = `${targetDbPath}-shm`;
    if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
    if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);

    fs.copyFileSync(filepath, targetDbPath);
    lastDbInitError = null;
    initDatabase();
    if (lastDbInitError) {
      throw new Error(lastDbInitError);
    }
    loadAutoSnapshotConfig();
    notifyInventoryUpdate();
    return {
      message: `SQLite database restored from "${safeFilename}" (${check.tableCount} tables verified).`,
      safetyBackup
    };
  }

  if (ext === '.zip') {
    const zip = new AdmZip(filepath);
    const zipEntries = zip.getEntries();
    const dbEntry = zipEntries.find(
      e => !e.isDirectory && (e.entryName === 'inventory.db' || e.entryName.toLowerCase().endsWith('/inventory.db') || e.entryName.toLowerCase().endsWith('.db'))
    );
    const onSiteEntry = zipEntries.find(
      e => !e.isDirectory && (e.entryName === 'inventory-on-site.json' || e.entryName.toLowerCase().endsWith('/inventory-on-site.json') || e.entryName.toLowerCase().endsWith('.json'))
    );
    const configEntry = zipEntries.find(
      e => !e.isDirectory && (e.entryName === 'config.json' || e.entryName.toLowerCase().endsWith('/config.json'))
    );

    if (!dbEntry && !onSiteEntry) {
      throw new Error('ZIP archive does not contain an inventory.db or JSON inventory backup file.');
    }

    const safetyBackup = createPreRestoreSafetyBackup();

    if (dbEntry) {
      const tempDbPath = path.join(BACKUPS_DIR, `temp_failsafe_zip_${Date.now()}.db`);
      fs.writeFileSync(tempDbPath, dbEntry.getData());
      try {
        const check = verifySqliteSnapshotFile(tempDbPath);
        if (!check.valid) {
          throw new Error(check.error || 'SQLite database inside ZIP archive failed integrity verification.');
        }

        try {
          if (db) db.close();
        } catch {}
        db = null;
        isDemoMode = false;
        isPreviewMode = false;
        previewBackupFilename = null;
        activeDbPathOverride = null;
        isDatabasePopulated = false;

        const targetDbPath = SQLITE_DB_PATH;
        const walPath = `${targetDbPath}-wal`;
        const shmPath = `${targetDbPath}-shm`;
        if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
        if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);

        fs.copyFileSync(tempDbPath, targetDbPath);
        lastDbInitError = null;
        initDatabase();
      } finally {
        if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
      }
    } else if (onSiteEntry) {
      const parsed = JSON.parse(onSiteEntry.getData().toString('utf8'));
      try {
        if (db) db.close();
      } catch {}
      db = null;
      isDemoMode = false;
      isPreviewMode = false;
      previewBackupFilename = null;
      activeDbPathOverride = null;
      isDatabasePopulated = false;
      lastDbInitError = null;
      initDatabase();
      restoreFromJsonData(parsed, ['full']);
    }

    if (configEntry) {
      try {
        const configJson = JSON.parse(configEntry.getData().toString('utf8'));
        restoreConfigObject(configJson);
      } catch (cfgErr) {
        console.warn('[Failsafe] Failed to restore config.json from ZIP:', cfgErr);
      }
    }

    // Restore uploaded photos if present in ZIP
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const validImgExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
    let restoredPhotosCount = 0;
    for (const entry of zipEntries) {
      if (entry.isDirectory) continue;
      const entryLower = entry.entryName.toLowerCase();
      const imageName = path.basename(entry.entryName);
      const imgExt = path.extname(imageName).toLowerCase();
      if (imageName && validImgExts.includes(imgExt) && (entryLower.includes('images/') || entryLower.includes('photos/') || entryLower.includes('uploads/') || validImgExts.includes(imgExt))) {
        fs.writeFileSync(path.join(UPLOADS_DIR, imageName), entry.getData());
        restoredPhotosCount++;
      }
    }

    loadAutoSnapshotConfig();
    notifyInventoryUpdate();
    return {
      message: `Full ZIP package "${safeFilename}" restored (${restoredPhotosCount} photo(s) restored).`,
      safetyBackup
    };
  }

  if (ext === '.json') {
    const rawJson = fs.readFileSync(filepath, 'utf-8');
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('JSON backup file is invalid.');
    }

    const safetyBackup = createPreRestoreSafetyBackup();

    try {
      if (db) db.close();
    } catch {}
    db = null;
    isDemoMode = false;
    isPreviewMode = false;
    previewBackupFilename = null;
    activeDbPathOverride = null;
    isDatabasePopulated = false;
    lastDbInitError = null;
    initDatabase();
    restoreFromJsonData(parsed, ['full']);
    if (parsed.config) {
      restoreConfigObject(parsed.config);
    }
    loadAutoSnapshotConfig();
    notifyInventoryUpdate();
    return {
      message: `JSON backup "${safeFilename}" restored successfully.`,
      safetyBackup
    };
  }

  throw new Error('Unsupported backup file format for last-resort restore. Use .db, .zip, or .json.');
}

app.get('/api/failsafe/status', (req, res) => {
  setAuthNoStoreHeaders(res);
  const ctx = resolveFailsafeContext(req);
  const snapshots = listFailsafeSnapshots(BACKUPS_DIR);
  res.json({
    backupRecoveryMode: ctx.backupRecoveryMode,
    adminRecoveryMode: ctx.adminRecoveryMode,
    recoveryPinConfigured: ctx.recoveryPinConfigured,
    recoverySource: ctx.recoverySource,
    dbHealthy: ctx.dbHealth.healthy,
    dbError: ctx.dbHealth.error,
    dbPath: ctx.dbHealth.dbPath,
    authorized: ctx.authorized,
    snapshotsCount: snapshots.length,
    ...(ctx.authorized ? { snapshots } : {}),
  });
});

app.post('/api/failsafe/unlock', (req, res) => {
  const ctx = resolveFailsafeContext(req);
  if (!ctx.backupRecoveryMode && !ctx.adminRecoveryMode && ctx.dbHealth.healthy) {
    return res.status(403).json({
      error: 'FAILSAFE_LOCKED',
      message: 'Failsafe unlock is only available when backup_recovery_mode is enabled or the database cannot load.'
    });
  }

  const deviceId = getRequestDeviceId(req);
  const ip = getRequestIp(req);
  const rateKey = `failsafe:${deviceId || ip || 'unknown'}`;
  const check = pinRateLimiter.check(rateKey);
  if (!check.allowed) {
    return res.status(429).json({
      error: 'RATE_LIMITED',
      retryAfterSeconds: check.retryAfterSeconds,
      message: `Too many failed recovery PIN attempts. Try again in ${check.retryAfterSeconds}s.`
    });
  }

  if (ctx.recoveryPinConfigured) {
    const entered = String(req.body?.pin || '').trim();
    if (!verifyRecoveryPin(entered, ctx.effectivePin)) {
      const fail = pinRateLimiter.recordFailure(rateKey);
      return res.status(fail.locked ? 429 : 401).json({
        error: fail.locked ? 'RATE_LIMITED' : 'INVALID_RECOVERY_PIN',
        retryAfterSeconds: fail.retryAfterSeconds || undefined,
        message: fail.locked
          ? `Too many failed attempts. Try again in ${fail.retryAfterSeconds}s.`
          : 'Invalid admin_recovery_pin.'
      });
    }
  }

  pinRateLimiter.reset(rateKey);
  const sessionToken = createRecoverySessionToken(ctx.effectivePin);
  setAuthNoStoreHeaders(res);
  setSessionCookie(req, res, sessionToken);
  res.json({
    success: true,
    sessionToken,
    snapshots: listFailsafeSnapshots(BACKUPS_DIR),
  });
});

app.get('/api/failsafe/snapshots', requireFailsafeAuth, (req, res) => {
  setAuthNoStoreHeaders(res);
  res.json({
    snapshots: listFailsafeSnapshots(BACKUPS_DIR),
  });
});

app.get('/api/failsafe/download/:filename', requireFailsafeAuth, (req, res) => {
  const filepath = resolveSafeBackupPath(BACKUPS_DIR, req.params.filename);
  if (!filepath) {
    return res.status(400).json({ error: 'Invalid snapshot filename.' });
  }
  if (!fs.existsSync(filepath)) {
    return res.status(404).json({ error: 'Snapshot file not found.' });
  }
  res.download(filepath, path.basename(filepath));
});

app.post('/api/failsafe/upload', requireFailsafeAuth, (req: any, res) => {
  try {
    const { filename, base64 } = req.body || {};
    if (!filename || !base64) {
      return res.status(400).json({ error: 'Missing filename or base64 payload.' });
    }
    const check = validateBackupFilename(filename);
    if (!check.valid || !['.db', '.zip', '.json'].includes(check.ext)) {
      return res.status(400).json({ error: 'Only .db, .zip, and .json backup files are supported.' });
    }
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }

    let base64Data = String(base64);
    if (base64Data.startsWith('data:')) {
      const commaIdx = base64Data.indexOf(',');
      if (commaIdx !== -1) base64Data = base64Data.substring(commaIdx + 1);
    }

    let targetFilename = check.safeFilename;
    let filepath = path.join(BACKUPS_DIR, targetFilename);
    if (fs.existsSync(filepath)) {
      const baseName = path.basename(check.safeFilename, check.ext);
      const ts = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
      targetFilename = `${baseName}_${ts}${check.ext}`;
      filepath = path.join(BACKUPS_DIR, targetFilename);
    }

    fs.writeFileSync(filepath, Buffer.from(base64Data, 'base64'));
    res.json({ success: true, filename: targetFilename });
  } catch (err: any) {
    res.status(500).json({ error: `Failed to upload failsafe backup: ${err?.message || err}` });
  }
});

app.post('/api/failsafe/upload-chunk', requireFailsafeAuth, (req: any, res) => {
  try {
    const { uploadId, chunkIndex, totalChunks, filename, base64 } = req.body || {};
    if (!uploadId || chunkIndex === undefined || !totalChunks || !filename || !base64) {
      return res.status(400).json({ error: 'Missing chunk upload parameters.' });
    }
    const check = validateBackupFilename(filename);
    if (!check.valid || !['.db', '.zip', '.json'].includes(check.ext)) {
      return res.status(400).json({ error: 'Only .db, .zip, and .json backup files are supported.' });
    }
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }

    let entry = failsafeChunkUploads[uploadId];
    if (!entry) {
      const tempPath = path.join(BACKUPS_DIR, `temp_failsafe_chunk_${uploadId}_${Date.now()}.tmp`);
      entry = {
        filename: check.safeFilename,
        tempPath,
        receivedChunks: new Set<number>(),
        totalChunks,
        lastActive: Date.now()
      };
      failsafeChunkUploads[uploadId] = entry;
    }

    let base64Data = String(base64);
    if (base64Data.startsWith('data:')) {
      const commaIdx = base64Data.indexOf(',');
      if (commaIdx !== -1) base64Data = base64Data.substring(commaIdx + 1);
    }

    fs.appendFileSync(entry.tempPath, Buffer.from(base64Data, 'base64'));
    entry.receivedChunks.add(chunkIndex);
    entry.lastActive = Date.now();

    if (entry.receivedChunks.size >= totalChunks || chunkIndex === totalChunks - 1) {
      let targetFilename = entry.filename;
      let filepath = path.join(BACKUPS_DIR, targetFilename);
      if (fs.existsSync(filepath)) {
        const baseName = path.basename(entry.filename, check.ext);
        const ts = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
        targetFilename = `${baseName}_${ts}${check.ext}`;
        filepath = path.join(BACKUPS_DIR, targetFilename);
      }
      fs.renameSync(entry.tempPath, filepath);
      delete failsafeChunkUploads[uploadId];
      return res.json({ success: true, completed: true, filename: targetFilename });
    }

    res.json({ success: true, completed: false, chunkIndex });
  } catch (err: any) {
    res.status(500).json({ error: `Failed to upload chunk: ${err?.message || err}` });
  }
});

app.post('/api/failsafe/restore/:filename', requireFailsafeAuth, async (req: any, res) => {
  try {
    const filepath = resolveSafeBackupPath(BACKUPS_DIR, req.params.filename);
    if (!filepath) {
      return res.status(400).json({ error: 'Invalid snapshot filename.' });
    }
    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: 'Snapshot file not found.' });
    }

    const result = await executeFailsafeFullRestore(filepath, path.basename(filepath));
    res.json({
      success: true,
      message: result.message,
      safetyBackup: result.safetyBackup || undefined
    });
  } catch (err: any) {
    console.error('[Failsafe Restore Error]:', err);
    res.status(500).json({ error: err?.message || 'Failed to restore backup snapshot.' });
  }
});

function renderFailsafeHtmlPage(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Freezer Inventory Tracker — Failsafe Recovery</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; line-height: 1.5; }
    .wrap { max-width: 760px; margin: 32px auto; padding: 0 16px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 14px; padding: 20px; margin-bottom: 16px; }
    h1 { margin: 0 0 6px; font-size: 20px; color: #fff; }
    p { margin: 0 0 12px; font-size: 13px; color: #94a3b8; }
    .badge { display: inline-block; padding: 3px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; }
    .badge-warn { background: #451a03; color: #fcd34d; border: 1px solid #b45309; }
    .badge-ok { background: #064e3b; color: #6ee7b7; border: 1px solid #047857; }
    .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px; background: #0f172a; border: 1px solid #334155; border-radius: 10px; margin-bottom: 8px; }
    .btn { border: 0; border-radius: 8px; padding: 8px 14px; font-size: 12px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    .btn-primary { background: #0891b2; color: #fff; }
    .btn-restore { background: #059669; color: #fff; }
    .btn-muted { background: #334155; color: #e2e8f0; }
    input[type="password"] { background: #0f172a; border: 1px solid #475569; color: #fff; padding: 9px 12px; border-radius: 8px; font-size: 13px; width: 220px; }
    .msg { padding: 10px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 14px; display: none; }
    .msg-ok { background: #064e3b; border: 1px solid #10b981; color: #a7f3d0; display: block; }
    .msg-err { background: #4c0519; border: 1px solid #f43f5e; color: #fecdd3; display: block; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Last-Resort Backup &amp; Recovery Console</h1>
      <p>Direct filesystem recovery console for restoring a working snapshot when the database fails to load or <code>backup_recovery_mode</code> is enabled in Home Assistant Configure.</p>
      <div id="status-line" style="font-size:12px;">Loading status...</div>
    </div>
    <div id="feedback" class="msg"></div>
    <div id="confirm-card" class="card" style="display:none;border-color:#d97706;background:#291a05;">
      <h1 style="font-size:16px;color:#fde68a;">Confirm Full Database Restore</h1>
      <p id="confirm-text" style="color:#fef3c7;"></p>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button id="confirm-cancel-btn" class="btn btn-muted" type="button">Cancel</button>
        <button id="confirm-proceed-btn" class="btn btn-restore" type="button">Yes, Restore Snapshot</button>
      </div>
    </div>
    <div id="pin-card" class="card" style="display:none;">
      <h1 style="font-size:16px;">Unlock with Recovery PIN</h1>
      <p>Enter your configured <code>admin_recovery_pin</code> from Home Assistant Add-on Configuration.</p>
      <form id="unlock-form" style="display:flex;gap:8px;flex-wrap:wrap;">
        <input id="pin-input" type="password" placeholder="admin_recovery_pin" required />
        <button class="btn btn-primary" type="submit">Unlock Recovery</button>
      </form>
    </div>
    <div id="tools" style="display:none;">
      <div class="card">
        <h1 style="font-size:16px;">Upload &amp; Restore Backup File</h1>
        <p>Select a <code>.db</code>, <code>.zip</code>, or <code>.json</code> backup file from your computer to upload and inspect before restoring.</p>
        <input id="upload-input" type="file" accept=".db,.zip,.json" />
        <button id="upload-btn" class="btn btn-primary" type="button">Upload &amp; Prepare Restore</button>
      </div>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h1 style="font-size:16px;margin:0;">Snapshots on File</h1>
          <button id="refresh-btn" class="btn btn-muted" type="button">Refresh</button>
        </div>
        <div id="snapshots-list"></div>
      </div>
      <div style="text-align:right;">
        <a href="./" class="btn btn-muted">Return to Main App</a>
      </div>
    </div>
  </div>
  <script>
    const base = window.location.pathname.replace(/\\/failsafe\\/?$/, '').replace(/\\/$/, '');
    const api = (p) => (base ? base + '/' + p : p);
    let token = '';
    let pendingRestoreName = null;
    const hdrs = () => token ? { 'X-User-Session': token } : {};
    const showMsg = (ok, text) => {
      const el = document.getElementById('feedback');
      el.className = 'msg ' + (ok ? 'msg-ok' : 'msg-err');
      el.textContent = text;
    };
    const showConfirm = (filename, extraText) => {
      pendingRestoreName = filename;
      document.getElementById('confirm-text').textContent = (extraText ? extraText + ' ' : '') + 'Restore full backup "' + filename + '"? This will overwrite the active database.';
      document.getElementById('confirm-card').style.display = 'block';
    };
    const hideConfirm = () => {
      pendingRestoreName = null;
      document.getElementById('confirm-card').style.display = 'none';
    };
    async function executeRestore(name) {
      hideConfirm();
      showMsg(true, 'Restoring "' + name + '"...');
      const res = await fetch(api('api/failsafe/restore/' + encodeURIComponent(name)), { method: 'POST', headers: hdrs(), credentials: 'same-origin' });
      const data = await res.json();
      if (!res.ok) return showMsg(false, data.error || 'Restore failed.');
      showMsg(true, data.message || 'Restored successfully! You can now return to the main app.');
      load();
    }
    async function downloadSnapshot(name) {
      const res = await fetch(api('api/failsafe/download/' + encodeURIComponent(name)), { headers: hdrs(), credentials: 'same-origin' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        return showMsg(false, d.error || 'Download failed.');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    }
    async function load() {
      const res = await fetch(api('api/failsafe/status'), { headers: hdrs(), credentials: 'same-origin' });
      const data = await res.json();
      const statusEl = document.getElementById('status-line');
      statusEl.innerHTML = '';
      const dbBadge = document.createElement('span');
      dbBadge.className = 'badge ' + (data.dbHealthy ? 'badge-ok' : 'badge-warn');
      dbBadge.textContent = data.dbHealthy ? 'Database OK' : 'Database Error';
      statusEl.appendChild(dbBadge);
      if (data.backupRecoveryMode) {
        const modeBadge = document.createElement('span');
        modeBadge.className = 'badge badge-warn';
        modeBadge.style.marginLeft = '6px';
        modeBadge.textContent = 'backup_recovery_mode ON';
        statusEl.appendChild(modeBadge);
      }
      if (data.dbError) {
        const errDiv = document.createElement('div');
        errDiv.style.marginTop = '8px';
        errDiv.style.color = '#fda4af';
        errDiv.textContent = data.dbError;
        statusEl.appendChild(errDiv);
      }
      document.getElementById('pin-card').style.display = !data.authorized && data.recoveryPinConfigured ? 'block' : 'none';
      document.getElementById('tools').style.display = data.authorized ? 'block' : 'none';
      if (data.authorized) renderList(data.snapshots || []);
    }
    function renderList(items) {
      const el = document.getElementById('snapshots-list');
      el.innerHTML = '';
      if (!items.length) {
        const empty = document.createElement('p');
        empty.textContent = 'No snapshots found in backups directory.';
        el.appendChild(empty);
        return;
      }
      items.forEach(s => {
        const row = document.createElement('div');
        row.className = 'row';
        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.style.fontFamily = 'monospace';
        title.style.fontSize = '12px';
        title.style.color = '#fff';
        title.textContent = s.filename;
        const meta = document.createElement('div');
        meta.style.fontSize = '11px';
        meta.style.color = '#94a3b8';
        meta.textContent = s.type.toUpperCase() + ' • ' + (s.size / 1024).toFixed(1) + ' KB • ' + new Date(s.modifiedAt).toLocaleString();
        info.appendChild(title);
        info.appendChild(meta);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '6px';
        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn btn-muted';
        dlBtn.textContent = 'Download';
        dlBtn.addEventListener('click', () => downloadSnapshot(s.filename));

        const rsBtn = document.createElement('button');
        rsBtn.type = 'button';
        rsBtn.className = 'btn btn-restore';
        rsBtn.textContent = 'Restore';
        rsBtn.addEventListener('click', () => showConfirm(s.filename, ''));

        actions.appendChild(dlBtn);
        actions.appendChild(rsBtn);
        row.appendChild(info);
        row.appendChild(actions);
        el.appendChild(row);
      });
    }
    document.getElementById('confirm-cancel-btn').addEventListener('click', hideConfirm);
    document.getElementById('confirm-proceed-btn').addEventListener('click', () => {
      if (pendingRestoreName) executeRestore(pendingRestoreName);
    });
    document.getElementById('unlock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = document.getElementById('pin-input').value;
      const res = await fetch(api('api/failsafe/unlock'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }), credentials: 'same-origin' });
      const data = await res.json();
      if (!res.ok) return showMsg(false, data.message || data.error || 'Unlock failed.');
      token = data.sessionToken || '';
      showMsg(true, 'Recovery console unlocked.');
      load();
    });
    document.getElementById('refresh-btn').addEventListener('click', load);
    document.getElementById('upload-btn').addEventListener('click', async () => {
      const input = document.getElementById('upload-input');
      const file = input.files && input.files[0];
      if (!file) return showMsg(false, 'Choose a .db, .zip, or .json file first.');
      const CHUNK = 2 * 1024 * 1024;
      const toB64 = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.onerror = reject; r.readAsDataURL(blob); });
      let savedName = file.name;
      if (file.size <= CHUNK) {
        showMsg(true, 'Uploading ' + file.name + '...');
        const base64 = await toB64(file);
        const up = await fetch(api('api/failsafe/upload'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...hdrs() }, body: JSON.stringify({ filename: file.name, base64 }), credentials: 'same-origin' });
        const upData = await up.json();
        if (!up.ok) return showMsg(false, upData.error || 'Upload failed.');
        savedName = upData.filename;
      } else {
        const total = Math.ceil(file.size / CHUNK);
        const uploadId = 'fs_' + Date.now();
        for (let i = 0; i < total; i++) {
          showMsg(true, 'Uploading chunk ' + (i + 1) + ' of ' + total + '...');
          const b64 = await toB64(file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK)));
          const up = await fetch(api('api/failsafe/upload-chunk'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...hdrs() }, body: JSON.stringify({ uploadId, chunkIndex: i, totalChunks: total, filename: file.name, base64: b64 }), credentials: 'same-origin' });
          const upData = await up.json();
          if (!up.ok) return showMsg(false, upData.error || 'Chunk upload failed.');
          if (upData.filename) savedName = upData.filename;
        }
      }
      showMsg(true, 'Uploaded "' + savedName + '". Confirm below to restore.');
      await load();
      showConfirm(savedName, 'Upload completed.');
    });
    load();
  </script>
</body>
</html>`;
}

app.get('/failsafe', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.type('text/html; charset=utf-8').send(renderFailsafeHtmlPage());
});

// ---------------- BACKUP ENDPOINTS ----------------

app.use('/api/backups', requireAdmin);

app.get('/api/backups/config', (req, res) => {
  try {
    const config = loadAutoSnapshotConfig();
    const effectiveTz = getUserTimezone();
    const now = new Date();
    const nowInfo = getDateAndMinutesInTz(now, effectiveTz);
    res.json({
      ...config,
      timezone: config.timezone || effectiveTz,
      effectiveTimezone: effectiveTz,
      currentLocalTime: `${nowInfo.dateStr} ${nowInfo.hour.toString().padStart(2, '0')}:${nowInfo.minute.toString().padStart(2, '0')}`
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read auto backup config' });
  }
});

app.post('/api/backups/config', (req, res) => {
  try {
    const { 
      rollingEnabled, rollingInterval, rollingMaxCount,
      dbRollingEnabled, dbRollingIntervalDays, dbRollingInterval, dbRollingMaxCount, dbBackupHour,
      fullZipRollingEnabled, fullZipRollingIntervalDays, fullZipRollingInterval, fullZipRollingMaxCount,
      timezone
    } = req.body;
    
    const current = loadAutoSnapshotConfig();

    if (dbRollingEnabled !== undefined) current.dbRollingEnabled = !!dbRollingEnabled;
    
    const dbInterval = dbRollingIntervalDays !== undefined ? dbRollingIntervalDays : dbRollingInterval;
    if (typeof dbInterval === 'number') current.dbRollingIntervalDays = Math.max(1, dbInterval);
    
    if (typeof dbRollingMaxCount === 'number') current.dbRollingMaxCount = Math.max(1, dbRollingMaxCount);

    if (dbBackupHour !== undefined) {
      current.dbBackupHour = typeof dbBackupHour === 'number' ? Math.min(23, Math.max(0, dbBackupHour)) : 2;
    }

    if (fullZipRollingEnabled !== undefined) current.fullZipRollingEnabled = !!fullZipRollingEnabled;
    
    const zipInterval = fullZipRollingIntervalDays !== undefined ? fullZipRollingIntervalDays : fullZipRollingInterval;
    if (typeof zipInterval === 'number') current.fullZipRollingIntervalDays = Math.max(1, zipInterval);
    
    if (typeof fullZipRollingMaxCount === 'number') current.fullZipRollingMaxCount = Math.max(1, fullZipRollingMaxCount);

    if (rollingEnabled !== undefined) current.rollingEnabled = !!rollingEnabled;
    if (typeof rollingInterval === 'number') current.rollingInterval = Math.max(1, rollingInterval);
    if (typeof rollingMaxCount === 'number') current.rollingMaxCount = Math.max(1, rollingMaxCount);

    if (timezone && typeof timezone === 'string' && timezone.trim()) {
      current.timezone = timezone.trim();
      try {
        if (!db) initDatabase();
        db.prepare(`
          UPDATE notification_settings 
          SET timezone = ? 
          WHERE id = 'global'
        `).run(timezone.trim());
      } catch (e) {}
    }

    saveAutoSnapshotConfig(current);
    
    runAutomaticRollingSnapshots().catch(e => console.error(e));
    
    const effectiveTz = current.timezone || getUserTimezone();
    const now = new Date();
    const nowInfo = getDateAndMinutesInTz(now, effectiveTz);

    res.json({
      ...current,
      effectiveTimezone: effectiveTz,
      currentLocalTime: `${nowInfo.dateStr} ${nowInfo.hour.toString().padStart(2, '0')}:${nowInfo.minute.toString().padStart(2, '0')}`
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update auto backup config' });
  }
});

app.get('/api/backups', (req, res) => {
  try {
    runAutomaticRollingSnapshots().catch(e => console.error(e));

    const files = fs.readdirSync(BACKUPS_DIR);
    const backups = files
      .filter(f => f.endsWith('.json') || f.endsWith('.db') || f.endsWith('.csv') || f.endsWith('.zip'))
      .map(f => {
        const stats = fs.statSync(path.join(BACKUPS_DIR, f));
        let type = 'json';
        if (f.endsWith('.db')) type = 'sqlite';
        else if (f.endsWith('.csv')) type = 'csv';
        else if (f.endsWith('.zip')) type = 'zip';
        return {
          filename: f,
          size: stats.size,
          createdAt: stats.birthtime.toISOString(),
          type
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(backups);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list backups.' });
  }
});

app.post('/api/backups/create', async (req: any, res) => {
  try {
    const { name, type, formats } = req.body;
    const isZip = type === 'zip' || (formats && formats.includes('zip'));
    const isJson = type === 'json' || (formats && formats.includes('json'));
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const customName = name ? `_${name.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';
    const createdFiles: string[] = [];

    if (isZip) {
      const zipFilename = `backup_full${customName}_${timestamp}.zip`;
      const zipFilepath = path.join(BACKUPS_DIR, zipFilename);

      const zip = new AdmZip();
      
      // 1. Add SQLite Database
      const tempDbPath = path.join(BACKUPS_DIR, `temp_create_${timestamp}.db`);
      if (!db) initDatabase();
      db.prepare('VACUUM INTO ?').run(tempDbPath);
      zip.addLocalFile(tempDbPath, '', 'inventory.db');

      // 2. Add complete JSON state across all tables (plus auth backup tables)
      const fullState = await loadState();
      const backupState = {
        ...fullState,
        appUsers: loadTableData('app_users') || [],
        userSessions: loadTableData('user_sessions') || []
      };
      zip.addFile('inventory-on-site.json', Buffer.from(JSON.stringify(backupState, null, 2), 'utf-8'));

      // 3. Add Off-Site CSV
      const entries = fullState.offSiteEntries || [];
      const headers = 'Serial,cuts,Pack Date,Lot,# Pieces,Net Weight, Order Number,Box,location,Pallet,Notes';
      const rows = entries.map((e: any) => {
        const cleanCut = (e.cuts || '').includes(',') ? `"${e.cuts}"` : (e.cuts || '');
        const cleanNotes = (e.notes || '').includes(',') ? `"${e.notes}"` : (e.notes || '');
        return [
          e.serial || '',
          cleanCut,
          e.packDate || '',
          e.lot || '',
          e.pieces || '0',
          e.netWeight || '0',
          e.mwOrderNumber || '',
          e.box || '',
          e.location || '',
          e.currentLocation || e.pallet || '',
          cleanNotes
        ].join(',');
      });
      const csvContent = [headers, ...rows].join('\r\n');
      zip.addFile('inventory-off-site.csv', Buffer.from(csvContent, 'utf-8'));

      // 4. Add Config
      const currentConfig = getFullBackupConfigObject();
      zip.addFile('config.json', Buffer.from(JSON.stringify(currentConfig, null, 2), 'utf-8'));

      // 5. Add Photos
      if (fs.existsSync(UPLOADS_DIR)) {
        const imgFiles = fs.readdirSync(UPLOADS_DIR);
        imgFiles.forEach(img => {
          const fullImgPath = path.join(UPLOADS_DIR, img);
          if (fs.statSync(fullImgPath).isFile()) {
            zip.addLocalFile(fullImgPath, 'images');
          }
        });
      }

      fs.writeFileSync(zipFilepath, zip.toBuffer());
      if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
      createdFiles.push(zipFilename);
    } else if (isJson) {
      const filename = `backup${customName}_${timestamp}.json`;
      const filepath = path.join(BACKUPS_DIR, filename);
      const fullState = await loadState();
      const currentConfig = getFullBackupConfigObject();
      const exportJson = {
        ...fullState,
        appUsers: loadTableData('app_users') || [],
        userSessions: loadTableData('user_sessions') || [],
        config: currentConfig
      };
      fs.writeFileSync(filepath, JSON.stringify(exportJson, null, 2), 'utf-8');
      createdFiles.push(filename);
    } else {
      // Default SQLite DB snapshot
      const filename = `backup${customName}_${timestamp}.db`;
      const filepath = path.join(BACKUPS_DIR, filename);
      if (!db) initDatabase();
      db.prepare('VACUUM INTO ?').run(filepath);
      createdFiles.push(filename);
    }

    res.json({ success: true, files: createdFiles });
  } catch (err: any) {
    console.error('Backup creation error:', err);
    res.status(500).json({ error: err.message || 'Failed to create backup.' });
  }
});

app.get('/api/backups/preview-mode/status', (req, res) => {
  res.json({ isPreviewMode, previewBackupFilename });
});

app.post('/api/backups/preview-mode/start', async (req, res) => {
  try {
    const { filename } = req.body || {};
    if (!filename || typeof filename !== 'string') {
      return res.status(400).json({ error: 'Filename is required to start live preview mode.' });
    }

    const filepath = path.join(BACKUPS_DIR, filename);
    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: `Snapshot file "${filename}" does not exist.` });
    }

    const previewDbPath = path.join(DATA_DIR, 'inventory_preview.db');
    const previewWal = `${previewDbPath}-wal`;
    const previewShm = `${previewDbPath}-shm`;

    if (db) {
      try { db.close(); } catch (e) {}
      db = null;
    }

    if (fs.existsSync(previewDbPath)) { try { fs.unlinkSync(previewDbPath); } catch (e) {} }
    if (fs.existsSync(previewWal)) { try { fs.unlinkSync(previewWal); } catch (e) {} }
    if (fs.existsSync(previewShm)) { try { fs.unlinkSync(previewShm); } catch (e) {} }

    if (filename.endsWith('.db')) {
      fs.copyFileSync(filepath, previewDbPath);
    } else if (filename.endsWith('.zip')) {
      const zip = new AdmZip(filepath);
      const zipEntries = zip.getEntries();
      const dbEntry = zipEntries.find(e => e.entryName === 'inventory.db');
      if (dbEntry) {
        fs.writeFileSync(previewDbPath, dbEntry.getData());
      } else {
        const jsonEntry = zipEntries.find(e => e.entryName === 'inventory-on-site.json');
        if (jsonEntry) {
          const jsonText = jsonEntry.getData().toString('utf8');
          const parsed = JSON.parse(jsonText);
          isPreviewMode = true;
          previewBackupFilename = filename;
          initDatabase();
          if (parsed && typeof parsed === 'object') {
            saveStateSync(parsed);
          }
          return res.json({ success: true, isPreviewMode: true, previewBackupFilename: filename, message: `Started live snapshot preview for "${filename}".` });
        } else {
          return res.status(400).json({ error: `ZIP archive "${filename}" does not contain inventory.db or inventory-on-site.json.` });
        }
      }
    } else if (filename.endsWith('.json')) {
      isPreviewMode = true;
      previewBackupFilename = filename;
      initDatabase();
      const jsonText = fs.readFileSync(filepath, 'utf8');
      const parsed = JSON.parse(jsonText);
      if (parsed && typeof parsed === 'object') {
        saveStateSync(parsed);
      }
      return res.json({ success: true, isPreviewMode: true, previewBackupFilename: filename, message: `Started live snapshot preview for "${filename}".` });
    } else {
      return res.status(400).json({ error: 'Unsupported snapshot file format for live preview.' });
    }

    isPreviewMode = true;
    previewBackupFilename = filename;
    initDatabase();

    res.json({
      success: true,
      isPreviewMode: true,
      previewBackupFilename: filename,
      message: `Started live snapshot preview for "${filename}". All application views are now in read-only preview mode.`
    });
  } catch (err: any) {
    console.error('Failed to start preview mode:', err);
    res.status(500).json({ error: `Failed to start live preview mode: ${err.message}` });
  }
});

app.post('/api/backups/preview-mode/end', async (req, res) => {
  try {
    isPreviewMode = false;
    previewBackupFilename = null;

    if (db) {
      try { db.close(); } catch (e) {}
      db = null;
    }

    const previewDbPath = path.join(DATA_DIR, 'inventory_preview.db');
    const previewWal = `${previewDbPath}-wal`;
    const previewShm = `${previewDbPath}-shm`;

    if (fs.existsSync(previewDbPath)) { try { fs.unlinkSync(previewDbPath); } catch (e) {} }
    if (fs.existsSync(previewWal)) { try { fs.unlinkSync(previewWal); } catch (e) {} }
    if (fs.existsSync(previewShm)) { try { fs.unlinkSync(previewShm); } catch (e) {} }

    initDatabase();

    res.json({ success: true, isPreviewMode: false, message: 'Exited live snapshot preview mode. Restored live database.' });
  } catch (err: any) {
    console.error('Failed to end preview mode:', err);
    res.status(500).json({ error: `Failed to end live preview mode: ${err.message}` });
  }
});

export const DATABASE_TABLE_DEFINITIONS = [
  {
    name: 'freezers',
    label: 'Freezers & Storage Units',
    category: 'layout',
    categoryLabel: 'On-Site Physical Layout',
    iconName: 'FolderOpen',
    description: 'Freezers, walk-in coolers, and on-site refrigeration cabinets',
    dependents: ['containers']
  },
  {
    name: 'container_templates',
    label: 'Container Templates',
    category: 'layout',
    categoryLabel: 'On-Site Physical Layout',
    iconName: 'Layers',
    description: 'Catalog templates for reusable bins, shelves, and totes',
    dependents: ['containers']
  },
  {
    name: 'containers',
    label: 'Containers (Bins & Drawers)',
    category: 'layout',
    categoryLabel: 'On-Site Physical Layout',
    iconName: 'Box',
    description: 'Physical bins, drawers, boxes, and baskets assigned to freezers',
    dependsOn: [
      { table: 'freezers', foreignKey: 'freezerId', label: 'Freezers' },
      { table: 'container_templates', foreignKey: 'templateId', label: 'Container Templates' }
    ],
    dependents: ['meat_cuts']
  },
  {
    name: 'categories',
    label: 'Product Categories',
    category: 'catalog',
    categoryLabel: 'Product Catalog & Cuts',
    iconName: 'Folder',
    description: 'Primary and subcategory classifications for inventory products',
    dependents: ['products']
  },
  {
    name: 'species_primals',
    label: 'Species & Primal Cuts',
    category: 'catalog',
    categoryLabel: 'Product Catalog & Cuts',
    iconName: 'Layers',
    description: 'Livestock species and their primal cut breakdowns linked to products and butcher orders',
    dependents: ['products', 'butcher_orders']
  },
  {
    name: 'products',
    label: 'Product Catalog Items',
    category: 'catalog',
    categoryLabel: 'Product Catalog & Cuts',
    iconName: 'Library',
    description: 'Standardized product definitions, SKUs, barcodes, primals, and prices',
    dependsOn: [
      { table: 'categories', foreignKey: 'primaryCategory', label: 'Product Categories' },
      { table: 'species_primals', foreignKey: 'primalId', label: 'Species & Primal Cuts' }
    ],
    dependents: ['meat_cuts', 'off_site_entries']
  },
  {
    name: 'meat_cuts',
    label: 'On-Site Meat Cuts & Inventory',
    category: 'inventory',
    categoryLabel: 'On-Site Inventory',
    iconName: 'Layers',
    description: 'Active on-site meat cuts, package counts, weights, and bin placements',
    dependsOn: [
      { table: 'containers', foreignKey: 'containerId', label: 'Containers' },
      { table: 'products', foreignKey: 'productId', label: 'Product Catalog' }
    ]
  },
  {
    name: 'locations',
    label: 'Off-Site Hubs & Warehouses',
    category: 'offsite',
    categoryLabel: 'Off-Site & Logistics',
    iconName: 'MapPin',
    description: 'External commercial freezers, cold storage warehouses, and processing hubs',
    dependents: ['pallets', 'boxes', 'off_site_entries', 'movement_orders', 'butcher_orders']
  },
  {
    name: 'pallets',
    label: 'Pallets (Off-Site Storage)',
    category: 'offsite',
    categoryLabel: 'Off-Site & Logistics',
    iconName: 'Grid',
    description: 'Pallet groupings and identifiers in off-site facilities',
    dependsOn: [
      { table: 'locations', foreignKey: 'storageLocationId', label: 'Off-Site Locations' }
    ],
    dependents: ['boxes', 'off_site_entries']
  },
  {
    name: 'boxes',
    label: 'Storage Boxes & Cases',
    category: 'offsite',
    categoryLabel: 'Off-Site & Logistics',
    iconName: 'Package',
    description: 'Master boxes and cases containing off-site meat packages',
    dependsOn: [
      { table: 'pallets', foreignKey: 'palletId', label: 'Pallets' }
    ],
    dependents: ['off_site_entries']
  },
  {
    name: 'off_site_entries',
    label: 'Off-Site Meat Packages & Lots',
    category: 'offsite',
    categoryLabel: 'Off-Site & Logistics',
    iconName: 'FileText',
    description: 'Tracked cases, package barcodes, serials, weights, lots, and offsite cuts',
    dependsOn: [
      { table: 'boxes', foreignKey: 'box', label: 'Storage Boxes' },
      { table: 'products', foreignKey: 'productId', label: 'Product Catalog' },
      { table: 'butcher_orders', foreignKey: 'orderId', label: 'Butcher Orders' }
    ]
  },
  {
    name: 'movement_orders',
    label: 'Movement & Transfer Orders',
    category: 'offsite',
    categoryLabel: 'Off-Site & Logistics',
    iconName: 'Truck',
    description: 'Transfer manifests, dispatch logs, and box picking orders',
    dependsOn: [
      { table: 'locations', foreignKey: 'locationsInPlay', label: 'Off-Site Locations' }
    ]
  },
  {
    name: 'butcher_orders',
    label: 'Butcher Carcass & Cut Orders',
    category: 'catalog',
    categoryLabel: 'Product Catalog & Cuts',
    iconName: 'ClipboardCheck',
    description: 'Livestock processing orders, live/hanging weights, and harvest dates',
    dependsOn: [
      { table: 'locations', foreignKey: 'locationId', label: 'Off-Site Locations' },
      { table: 'species_primals', foreignKey: 'speciesId', label: 'Species & Primal Cuts' }
    ],
    dependents: ['off_site_entries', 'label_transactions']
  },
  {
    name: 'label_types',
    label: 'Butcher Label Types',
    category: 'catalog',
    categoryLabel: 'Product Catalog & Cuts',
    iconName: 'Tag',
    description: 'Pre-printed label roll definitions, roll sizes, suppliers, and global/home low-stock thresholds',
    dependents: ['label_processor_configs', 'label_defaults', 'label_balances', 'label_transactions']
  },
  {
    name: 'label_processor_configs',
    label: 'Processor Label Wastage & Threshold Rules',
    category: 'catalog',
    categoryLabel: 'Product Catalog & Cuts',
    iconName: 'Sliders',
    description: 'Per-processor wastage rates (% or fixed per order), low-stock thresholds, and restock list links',
    dependsOn: [
      { table: 'label_types', foreignKey: 'labelTypeId', label: 'Butcher Label Types' },
      { table: 'locations', foreignKey: 'locationId', label: 'Off-Site Locations' }
    ]
  },
  {
    name: 'label_defaults',
    label: 'Butcher & Species Default Labels',
    category: 'catalog',
    categoryLabel: 'Product Catalog & Cuts',
    iconName: 'ClipboardCheck',
    description: 'Automatic default label assignments per butcher/processor and species',
    dependsOn: [
      { table: 'locations', foreignKey: 'locationId', label: 'Off-Site Locations' },
      { table: 'label_types', foreignKey: 'labelTypeId', label: 'Butcher Label Types' }
    ]
  },
  {
    name: 'label_balances',
    label: 'Label Inventory Balances',
    category: 'inventory',
    categoryLabel: 'Inventory Stock',
    iconName: 'Layers',
    description: 'Current on-hand label and roll counts at Home Base and each processor',
    dependsOn: [
      { table: 'label_types', foreignKey: 'labelTypeId', label: 'Butcher Label Types' }
    ]
  },
  {
    name: 'label_transactions',
    label: 'Label Audit Ledger & History',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'Clock',
    description: 'Permanent audit trail of roll receipts, transfers, order deductions, on-site usage, and reconciliations',
    dependsOn: [
      { table: 'label_types', foreignKey: 'labelTypeId', label: 'Butcher Label Types' }
    ]
  },
  {
    name: 'custom_lists',
    label: 'Custom Shopping Lists',
    category: 'lists',
    categoryLabel: 'Lists & Tags',
    iconName: 'ListPlus',
    description: 'Custom pull lists, restock threshold monitors, and shopping agendas'
  },
  {
    name: 'tags',
    label: 'Quality & Status Tags',
    category: 'lists',
    categoryLabel: 'Lists & Tags',
    iconName: 'Tag',
    description: 'Custom colored badges (e.g. USDA Prime, Halal, Sample, Reserved)'
  },
  {
    name: 'app_config',
    label: 'Application Settings & Preferences',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'Sliders',
    description: 'Sender addresses, simulated box weights, auto-snapshot policies, and theme preferences'
  },
  {
    name: 'notification_channels',
    label: 'Notification Delivery Channels',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'Send',
    description: 'Named SMTP email, webhook POST, and in-app notification endpoints'
  },
  {
    name: 'notification_settings',
    label: 'Notification & Digest Settings',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'Bell',
    description: 'Daily digest windows, default delivery routes, and system notification preferences'
  },
  {
    name: 'notification_logs',
    label: 'Notification Event Logs',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'History',
    description: 'Historical record of delivered digests, webhooks, and alerts'
  },
  {
    name: 'history',
    label: 'Activity History & Audit Logs',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'Clock',
    description: 'Audit trail of all add, move, consume, and edit events with undo state'
  },
  {
    name: 'pwa_devices',
    label: 'Registered PWA Client Devices',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'Smartphone',
    description: 'Authorized standalone PWA client devices, operators, and active session tokens'
  },
  {
    name: 'undo_sql_journal',
    label: 'Undo Transaction SQL Journal',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'RotateCcw',
    description: 'Microsecond inverse SQL rollback operations for granular transaction undo',
    dependsOn: [
      { table: 'history', foreignKey: 'historyId', label: 'Activity History' }
    ]
  },
  {
    name: 'voice_dictionary',
    label: 'Voice Control Custom Dictionary',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'BookOpen',
    description: 'Custom spoken aliases and phrase rewrites mapping words to products, containers, freezers, or phrases'
  },
  {
    name: 'app_users',
    label: 'Local User Accounts & Roles',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'Users',
    description: 'Registered user names, roles (Admin/User), and salted PIN hashes'
  },
  {
    name: 'user_sessions',
    label: 'User Device Sessions',
    category: 'system',
    categoryLabel: 'System & Preferences',
    iconName: 'KeyRound',
    description: 'Persistent signed-in session tokens linked to user accounts and devices',
    dependsOn: [
      { table: 'app_users', foreignKey: 'userId', label: 'User Accounts' }
    ]
  }
];

export const TABLE_ALIAS_MAP: Record<string, string[]> = {
  freezers: ['freezers'],
  container_templates: ['container_templates'],
  containers: ['containers'],
  categories: ['categories'],
  species_primals: ['species_primals'],
  products: ['products'],
  meat_cuts: ['meat_cuts'],
  locations: ['locations'],
  pallets: ['pallets'],
  boxes: ['boxes'],
  off_site_entries: ['off_site_entries'],
  movement_orders: ['movement_orders'],
  butcher_orders: ['butcher_orders'],
  custom_lists: ['custom_lists'],
  tags: ['tags'],
  voice_dictionary: ['voice_dictionary'],
  app_config: ['app_config'],
  notification_channels: ['notification_channels'],
  notification_settings: ['notification_settings'],
  notification_logs: ['notification_logs'],
  history: ['history'],
  pwa_devices: ['pwa_devices'],
  undo_sql_journal: ['undo_sql_journal'],
  app_users: ['app_users'],
  user_sessions: ['user_sessions'],
  label_types: ['label_types'],
  label_processor_configs: ['label_processor_configs'],
  label_defaults: ['label_defaults'],
  label_balances: ['label_balances'],
  label_transactions: ['label_transactions'],

  // CamelCase aliases
  containerTemplates: ['container_templates'],
  speciesPrimals: ['species_primals'],
  primals: ['species_primals'],
  species: ['species_primals'],
  meatCuts: ['meat_cuts'],
  offSiteEntries: ['off_site_entries'],
  movementOrders: ['movement_orders'],
  butcherOrders: ['butcher_orders'],
  customLists: ['custom_lists'],
  voiceDictionary: ['voice_dictionary'],
  dictionary: ['voice_dictionary'],
  appConfig: ['app_config'],
  notificationChannels: ['notification_channels'],
  notificationSettings: ['notification_settings'],
  notificationLogs: ['notification_logs'],
  pwaDevices: ['pwa_devices'],
  undoJournal: ['undo_sql_journal'],
  undoSqlJournal: ['undo_sql_journal'],
  appUsers: ['app_users'],
  userSessions: ['user_sessions'],
  users: ['app_users'],
  sessions: ['user_sessions'],
  labelTypes: ['label_types'],
  labelProcessorConfigs: ['label_processor_configs'],
  labelDefaults: ['label_defaults'],
  labelBalances: ['label_balances'],
  labelTransactions: ['label_transactions'],
  labels: ['label_types', 'label_processor_configs', 'label_defaults', 'label_balances', 'label_transactions'],

  // Broad Section aliases
  layout: ['freezers', 'containers', 'container_templates'],
  catalog: ['products', 'categories', 'species_primals', 'butcher_orders', 'label_types', 'label_processor_configs', 'label_defaults'],
  inventory: ['meat_cuts', 'label_balances'],
  stock: ['meat_cuts', 'label_balances'],
  items: ['products', 'categories', 'species_primals'],
  offsite: ['locations', 'pallets', 'boxes', 'off_site_entries', 'movement_orders', 'label_types', 'label_processor_configs', 'label_defaults', 'label_balances', 'label_transactions'],
  lists: ['custom_lists', 'tags'],
  system: ['app_config', 'notification_channels', 'notification_settings', 'notification_logs', 'history', 'pwa_devices', 'undo_sql_journal', 'voice_dictionary', 'app_users', 'user_sessions', 'label_transactions'],
  settings: ['app_config', 'notification_channels', 'notification_settings', 'notification_logs', 'pwa_devices', 'undo_sql_journal', 'voice_dictionary', 'app_users', 'user_sessions'],
  audit: ['history', 'undo_sql_journal', 'label_transactions'],
  logs: ['history', 'notification_logs', 'undo_sql_journal', 'label_transactions'],
  devices: ['pwa_devices']
};

export function resolveTablesToRestore(targetSectionsOrTables: string[]): Set<string> {
  const result = new Set<string>();
  if (!targetSectionsOrTables || targetSectionsOrTables.length === 0 || targetSectionsOrTables.includes('full')) {
    Object.keys(TABLE_SCHEMAS).forEach(tbl => result.add(tbl));
    return result;
  }
  for (const item of targetSectionsOrTables) {
    if (TABLE_ALIAS_MAP[item]) {
      TABLE_ALIAS_MAP[item].forEach(t => result.add(t));
    } else if (TABLE_SCHEMAS[item]) {
      result.add(item);
    }
  }
  return result;
}

function checkDatabaseDependencies(srcDb: any, selectedTables: string[]) {
  const issues: any[] = [];
  const suggestedTables = new Set<string>();
  const resolvedTables = resolveTablesToRestore(selectedTables);

  const isTableSelected = (tbl: string) => resolvedTables.has(tbl);

  const getExistingIds = (targetDb: any, table: string, col = 'id') => {
    try {
      const rows = targetDb.prepare(`SELECT ${col} FROM ${table}`).all() as any[];
      return new Set(rows.map(r => String(r[col]).trim()).filter(Boolean));
    } catch {
      return new Set<string>();
    }
  };

  // Check meat_cuts dependencies
  if (isTableSelected('meat_cuts')) {
    // 1. containers
    if (!isTableSelected('containers')) {
      try {
        const activeContainerIds = getExistingIds(db, 'containers');
        const cutRows = srcDb.prepare("SELECT containerId, productId FROM meat_cuts WHERE containerId IS NOT NULL AND trim(containerId) != ''").all() as any[];
        const missingIds = new Set<string>();
        let missingCount = 0;
        for (const row of cutRows) {
          const cid = String(row.containerId).trim();
          if (cid && !activeContainerIds.has(cid)) {
            missingIds.add(cid);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'meat_cuts',
            sourceLabel: 'On-Site Meat Cuts',
            targetTable: 'containers',
            targetLabel: 'Containers (Bins)',
            missingCount,
            sampleIds: Array.from(missingIds).slice(0, 5),
            message: `${missingCount} meat cut(s) in the snapshot reference ${missingIds.size} container ID(s) missing from your active database.`,
            recommendation: 'containers'
          });
          suggestedTables.add('containers');
        }
      } catch (e) {}
    }

    // 2. products
    if (!isTableSelected('products')) {
      try {
        const activeProductIds = getExistingIds(db, 'products');
        const cutRows = srcDb.prepare("SELECT productId FROM meat_cuts WHERE productId IS NOT NULL AND trim(productId) != ''").all() as any[];
        const missingIds = new Set<string>();
        let missingCount = 0;
        for (const row of cutRows) {
          const pid = String(row.productId).trim();
          if (pid && !activeProductIds.has(pid)) {
            missingIds.add(pid);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'meat_cuts',
            sourceLabel: 'On-Site Meat Cuts',
            targetTable: 'products',
            targetLabel: 'Product Catalog Items',
            missingCount,
            sampleIds: Array.from(missingIds).slice(0, 5),
            message: `${missingCount} meat cut(s) in the snapshot reference ${missingIds.size} product ID(s) missing from your active database.`,
            recommendation: 'products'
          });
          suggestedTables.add('products');
        }
      } catch (e) {}
    }
  }

  // Check containers dependencies
  if (isTableSelected('containers')) {
    if (!isTableSelected('freezers')) {
      try {
        const activeFreezerIds = getExistingIds(db, 'freezers');
        const cRows = srcDb.prepare("SELECT freezerId FROM containers WHERE freezerId IS NOT NULL AND trim(freezerId) != ''").all() as any[];
        const missingIds = new Set<string>();
        let missingCount = 0;
        for (const row of cRows) {
          const fid = String(row.freezerId).trim();
          if (fid && !activeFreezerIds.has(fid)) {
            missingIds.add(fid);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'containers',
            sourceLabel: 'Containers (Bins)',
            targetTable: 'freezers',
            targetLabel: 'Freezers & Storage Units',
            missingCount,
            sampleIds: Array.from(missingIds).slice(0, 5),
            message: `${missingCount} container(s) in the snapshot reference ${missingIds.size} freezer ID(s) missing from your active database.`,
            recommendation: 'freezers'
          });
          suggestedTables.add('freezers');
        }
      } catch (e) {}
    }

    if (!isTableSelected('container_templates')) {
      try {
        const activeTplIds = getExistingIds(db, 'container_templates');
        const cRows = srcDb.prepare("SELECT templateId FROM containers WHERE templateId IS NOT NULL AND trim(templateId) != ''").all() as any[];
        const missingIds = new Set<string>();
        let missingCount = 0;
        for (const row of cRows) {
          const tid = String(row.templateId).trim();
          if (tid && !activeTplIds.has(tid)) {
            missingIds.add(tid);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'containers',
            sourceLabel: 'Containers (Bins)',
            targetTable: 'container_templates',
            targetLabel: 'Container Templates',
            missingCount,
            sampleIds: Array.from(missingIds).slice(0, 5),
            message: `${missingCount} container(s) in the snapshot reference template ID(s) missing from active database.`,
            recommendation: 'container_templates'
          });
          suggestedTables.add('container_templates');
        }
      } catch (e) {}
    }
  }

  // Check boxes dependencies
  if (isTableSelected('boxes')) {
    if (!isTableSelected('pallets')) {
      try {
        const activePalletIds = getExistingIds(db, 'pallets');
        const bRows = srcDb.prepare("SELECT palletId FROM boxes WHERE palletId IS NOT NULL AND trim(palletId) != ''").all() as any[];
        const missingIds = new Set<string>();
        let missingCount = 0;
        for (const row of bRows) {
          const pid = String(row.palletId).trim();
          if (pid && !activePalletIds.has(pid)) {
            missingIds.add(pid);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'boxes',
            sourceLabel: 'Storage Boxes',
            targetTable: 'pallets',
            targetLabel: 'Pallets',
            missingCount,
            sampleIds: Array.from(missingIds).slice(0, 5),
            message: `${missingCount} box(es) reference pallet ID(s) missing from active database.`,
            recommendation: 'pallets'
          });
          suggestedTables.add('pallets');
        }
      } catch (e) {}
    }
  }

  // Check pallets dependencies
  if (isTableSelected('pallets')) {
    if (!isTableSelected('locations')) {
      try {
        const activeLocIds = getExistingIds(db, 'locations');
        const pRows = srcDb.prepare("SELECT storageLocationId FROM pallets WHERE storageLocationId IS NOT NULL AND trim(storageLocationId) != ''").all() as any[];
        const missingIds = new Set<string>();
        let missingCount = 0;
        for (const row of pRows) {
          const lid = String(row.storageLocationId).trim();
          if (lid && !activeLocIds.has(lid)) {
            missingIds.add(lid);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'pallets',
            sourceLabel: 'Pallets',
            targetTable: 'locations',
            targetLabel: 'Off-Site Locations',
            missingCount,
            sampleIds: Array.from(missingIds).slice(0, 5),
            message: `${missingCount} pallet(s) reference location ID(s) missing from active database.`,
            recommendation: 'locations'
          });
          suggestedTables.add('locations');
        }
      } catch (e) {}
    }
  }

  // Check off_site_entries dependencies
  if (isTableSelected('off_site_entries')) {
    if (!isTableSelected('boxes')) {
      try {
        const activeBoxIds = getExistingIds(db, 'boxes');
        const activeBoxNames = getExistingIds(db, 'boxes', 'name');
        const eRows = srcDb.prepare("SELECT box FROM off_site_entries WHERE box IS NOT NULL AND trim(box) != ''").all() as any[];
        const missingBoxes = new Set<string>();
        let missingCount = 0;
        for (const row of eRows) {
          const b = String(row.box).trim();
          if (b && !activeBoxIds.has(b) && !activeBoxNames.has(b)) {
            missingBoxes.add(b);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'off_site_entries',
            sourceLabel: 'Off-Site Entries',
            targetTable: 'boxes',
            targetLabel: 'Storage Boxes',
            missingCount,
            sampleIds: Array.from(missingBoxes).slice(0, 5),
            message: `${missingCount} off-site entry package(s) reference Box name/ID(s) missing from active database.`,
            recommendation: 'boxes'
          });
          suggestedTables.add('boxes');
        }
      } catch (e) {}
    }

    if (!isTableSelected('butcher_orders')) {
      try {
        const activeOrderIds = getExistingIds(db, 'butcher_orders');
        const eRows = srcDb.prepare("SELECT orderId FROM off_site_entries WHERE orderId IS NOT NULL AND trim(orderId) != ''").all() as any[];
        const missingOrders = new Set<string>();
        let missingCount = 0;
        for (const row of eRows) {
          const oid = String(row.orderId).trim();
          if (oid && !activeOrderIds.has(oid)) {
            missingOrders.add(oid);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: 'off_site_entries',
            sourceLabel: 'Off-Site Entries',
            targetTable: 'butcher_orders',
            targetLabel: 'Butcher Orders',
            missingCount,
            sampleIds: Array.from(missingOrders).slice(0, 5),
            message: `${missingCount} off-site cut(s) reference butcher carcass orders missing from active database.`,
            recommendation: 'butcher_orders'
          });
          suggestedTables.add('butcher_orders');
        }
      } catch (e) {}
    }
  }

  // Check user_sessions dependencies
  if (isTableSelected('user_sessions') && !isTableSelected('app_users')) {
    try {
      const activeUserIds = getExistingIds(db, 'app_users');
      const sRows = srcDb.prepare("SELECT userId FROM user_sessions WHERE userId IS NOT NULL AND trim(userId) != ''").all() as any[];
      const missingUserIds = new Set<string>();
      let missingCount = 0;
      for (const row of sRows) {
        const uid = String(row.userId).trim();
        if (uid && !activeUserIds.has(uid)) {
          missingUserIds.add(uid);
          missingCount++;
        }
      }
      if (missingCount > 0) {
        issues.push({
          sourceTable: 'user_sessions',
          sourceLabel: 'User Login Sessions',
          targetTable: 'app_users',
          targetLabel: 'User Accounts',
          missingCount,
          sampleIds: Array.from(missingUserIds).slice(0, 5),
          message: `${missingCount} user session(s) reference user ID(s) missing from active app_users.`,
          recommendation: 'app_users'
        });
        suggestedTables.add('app_users');
      }
    } catch (e) {}
  }

  // Check products -> species_primals dependency
  if (isTableSelected('products') && !isTableSelected('species_primals')) {
    try {
      const activeSpIds = getExistingIds(db, 'species_primals');
      const pRows = srcDb.prepare("SELECT primalId FROM products WHERE primalId IS NOT NULL AND trim(primalId) != ''").all() as any[];
      const missingIds = new Set<string>();
      let missingCount = 0;
      for (const row of pRows) {
        const pid = String(row.primalId).trim();
        if (pid && !activeSpIds.has(pid)) {
          missingIds.add(pid);
          missingCount++;
        }
      }
      if (missingCount > 0) {
        issues.push({
          sourceTable: 'products',
          sourceLabel: 'Product Catalog Items',
          targetTable: 'species_primals',
          targetLabel: 'Species & Primal Cuts',
          missingCount,
          sampleIds: Array.from(missingIds).slice(0, 5),
          message: `${missingCount} product(s) reference primal cut ID(s) missing from active species_primals.`,
          recommendation: 'species_primals'
        });
        suggestedTables.add('species_primals');
      }
    } catch (e) {}
  }

  // Check butcher_orders -> species_primals dependency
  if (isTableSelected('butcher_orders') && !isTableSelected('species_primals')) {
    try {
      const activeSpIds = getExistingIds(db, 'species_primals');
      const oRows = srcDb.prepare("SELECT speciesId FROM butcher_orders WHERE speciesId IS NOT NULL AND trim(speciesId) != ''").all() as any[];
      const missingIds = new Set<string>();
      let missingCount = 0;
      for (const row of oRows) {
        const sid = String(row.speciesId).trim();
        if (sid && !activeSpIds.has(sid)) {
          missingIds.add(sid);
          missingCount++;
        }
      }
      if (missingCount > 0) {
        issues.push({
          sourceTable: 'butcher_orders',
          sourceLabel: 'Butcher Orders',
          targetTable: 'species_primals',
          targetLabel: 'Species & Primal Cuts',
          missingCount,
          sampleIds: Array.from(missingIds).slice(0, 5),
          message: `${missingCount} butcher order(s) reference species ID(s) missing from active species_primals.`,
          recommendation: 'species_primals'
        });
        suggestedTables.add('species_primals');
      }
    } catch (e) {}
  }

  // Check label child tables -> label_types dependency
  const labelChildTables = [
    { name: 'label_processor_configs', label: 'Processor Label Rules' },
    { name: 'label_defaults', label: 'Default Label Rules' },
    { name: 'label_balances', label: 'Label Balances' },
    { name: 'label_transactions', label: 'Label Audit Ledger' }
  ];
  if (!isTableSelected('label_types')) {
    const activeLabelTypeIds = getExistingIds(db, 'label_types');
    for (const child of labelChildTables) {
      if (!isTableSelected(child.name)) continue;
      try {
        const rows = srcDb.prepare(`SELECT labelTypeId FROM ${child.name} WHERE labelTypeId IS NOT NULL`).all() as any[];
        const missingIds = new Set<string>();
        let missingCount = 0;
        for (const r of rows) {
          const id = String(r.labelTypeId || '').trim();
          if (id && !activeLabelTypeIds.has(id)) {
            missingIds.add(id);
            missingCount++;
          }
        }
        if (missingCount > 0) {
          issues.push({
            sourceTable: child.name,
            sourceLabel: child.label,
            targetTable: 'label_types',
            targetLabel: 'Butcher Label Types',
            missingCount,
            sampleIds: Array.from(missingIds).slice(0, 5),
            message: `${missingCount} row(s) in ${child.label} reference label type ID(s) missing from active label_types.`,
            recommendation: 'label_types'
          });
          suggestedTables.add('label_types');
        }
      } catch (e) {}
    }
  }

  return {
    hasMissingDependencies: issues.length > 0,
    issues,
    suggestedTablesToAdd: Array.from(suggestedTables)
  };
}

function checkJsonDependencies(data: any, selectedTables: string[]) {
  const issues: any[] = [];
  const suggestedTables = new Set<string>();
  const resolvedTables = resolveTablesToRestore(selectedTables);

  const isTableSelected = (tbl: string) => resolvedTables.has(tbl);

  const getExistingIds = (targetDb: any, table: string, col = 'id') => {
    try {
      const rows = targetDb.prepare(`SELECT ${col} FROM ${table}`).all() as any[];
      return new Set(rows.map(r => String(r[col]).trim()).filter(Boolean));
    } catch {
      return new Set<string>();
    }
  };

  const meatCuts = data.meatCuts || data.meatcuts || data.inventory || data.stock || [];
  if (isTableSelected('meat_cuts') && Array.isArray(meatCuts)) {
    if (!isTableSelected('containers')) {
      const activeContainerIds = getExistingIds(db, 'containers');
      const missingIds = new Set<string>();
      let missingCount = 0;
      for (const mc of meatCuts) {
        const cid = String(mc.containerId || '').trim();
        if (cid && !activeContainerIds.has(cid)) {
          missingIds.add(cid);
          missingCount++;
        }
      }
      if (missingCount > 0) {
        issues.push({
          sourceTable: 'meat_cuts',
          sourceLabel: 'On-Site Meat Cuts',
          targetTable: 'containers',
          targetLabel: 'Containers (Bins)',
          missingCount,
          sampleIds: Array.from(missingIds).slice(0, 5),
          message: `${missingCount} meat cut(s) reference container ID(s) missing from active database.`,
          recommendation: 'containers'
        });
        suggestedTables.add('containers');
      }
    }

    if (!isTableSelected('products')) {
      const activeProductIds = getExistingIds(db, 'products');
      const missingIds = new Set<string>();
      let missingCount = 0;
      for (const mc of meatCuts) {
        const pid = String(mc.productId || '').trim();
        if (pid && !activeProductIds.has(pid)) {
          missingIds.add(pid);
          missingCount++;
        }
      }
      if (missingCount > 0) {
        issues.push({
          sourceTable: 'meat_cuts',
          sourceLabel: 'On-Site Meat Cuts',
          targetTable: 'products',
          targetLabel: 'Product Catalog Items',
          missingCount,
          sampleIds: Array.from(missingIds).slice(0, 5),
          message: `${missingCount} meat cut(s) reference product ID(s) missing from active database.`,
          recommendation: 'products'
        });
        suggestedTables.add('products');
      }
    }
  }

  const containers = data.containers || data.bins || [];
  if (isTableSelected('containers') && Array.isArray(containers)) {
    if (!isTableSelected('freezers')) {
      const activeFreezerIds = getExistingIds(db, 'freezers');
      const missingIds = new Set<string>();
      let missingCount = 0;
      for (const c of containers) {
        const fid = String(c.freezerId || '').trim();
        if (fid && !activeFreezerIds.has(fid)) {
          missingIds.add(fid);
          missingCount++;
        }
      }
      if (missingCount > 0) {
        issues.push({
          sourceTable: 'containers',
          sourceLabel: 'Containers (Bins)',
          targetTable: 'freezers',
          targetLabel: 'Freezers & Storage Units',
          missingCount,
          sampleIds: Array.from(missingIds).slice(0, 5),
          message: `${missingCount} container(s) reference freezer unit ID(s) missing from active database.`,
          recommendation: 'freezers'
        });
        suggestedTables.add('freezers');
      }
    }
  }

  const productsJson = data.products || data.catalog || data.items || [];
  if (isTableSelected('products') && !isTableSelected('species_primals') && Array.isArray(productsJson)) {
    const activeSpIds = getExistingIds(db, 'species_primals');
    const missingIds = new Set<string>();
    let missingCount = 0;
    for (const p of productsJson) {
      const pid = String(p?.primalId || '').trim();
      if (pid && !activeSpIds.has(pid)) {
        missingIds.add(pid);
        missingCount++;
      }
    }
    if (missingCount > 0) {
      issues.push({
        sourceTable: 'products',
        sourceLabel: 'Product Catalog Items',
        targetTable: 'species_primals',
        targetLabel: 'Species & Primal Cuts',
        missingCount,
        sampleIds: Array.from(missingIds).slice(0, 5),
        message: `${missingCount} product(s) reference primal cut ID(s) missing from active species_primals.`,
        recommendation: 'species_primals'
      });
      suggestedTables.add('species_primals');
    }
  }

  if (!isTableSelected('label_types')) {
    const activeLabelTypeIds = getExistingIds(db, 'label_types');
    const jsonLabelChildren: Array<{ table: string; label: string; rows: any[] }> = [
      { table: 'label_processor_configs', label: 'Processor Label Rules', rows: data.labelProcessorConfigs || data.label_processor_configs || [] },
      { table: 'label_defaults', label: 'Default Label Rules', rows: data.labelDefaults || data.label_defaults || [] },
      { table: 'label_balances', label: 'Label Balances', rows: data.labelBalances || data.label_balances || [] },
      { table: 'label_transactions', label: 'Label Audit Ledger', rows: data.labelTransactions || data.label_transactions || [] }
    ];
    for (const child of jsonLabelChildren) {
      if (!isTableSelected(child.table) || !Array.isArray(child.rows)) continue;
      const missingIds = new Set<string>();
      let missingCount = 0;
      for (const r of child.rows) {
        const lid = String(r?.labelTypeId || '').trim();
        if (lid && !activeLabelTypeIds.has(lid)) {
          missingIds.add(lid);
          missingCount++;
        }
      }
      if (missingCount > 0) {
        issues.push({
          sourceTable: child.table,
          sourceLabel: child.label,
          targetTable: 'label_types',
          targetLabel: 'Butcher Label Types',
          missingCount,
          sampleIds: Array.from(missingIds).slice(0, 5),
          message: `${missingCount} row(s) in ${child.label} reference label type ID(s) missing from active label_types.`,
          recommendation: 'label_types'
        });
        suggestedTables.add('label_types');
      }
    }
  }

  return {
    hasMissingDependencies: issues.length > 0,
    issues,
    suggestedTablesToAdd: Array.from(suggestedTables)
  };
}

function selectiveRestoreFromDb(srcDbPath: string, targetSections: string[]) {
  const srcDb = new Database(srcDbPath, { readonly: true });
  try {
    const copyTable = (tableName: string) => {
      try {
        const tableInSrc = srcDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(tableName);
        if (!tableInSrc) return;
        const tableInTarget = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(tableName);
        if (!tableInTarget) return;

        const srcCols = (srcDb.prepare(`PRAGMA table_info(${tableName})`).all() as any[]).map(c => c.name);
        const targetCols = new Set((db.prepare(`PRAGMA table_info(${tableName})`).all() as any[]).map(c => c.name));
        const commonCols = srcCols.filter(col => targetCols.has(col));

        if (commonCols.length === 0) return;

        const rows = srcDb.prepare(`SELECT ${commonCols.join(', ')} FROM ${tableName}`).all();
        db.prepare(`DELETE FROM ${tableName}`).run();
        if (rows.length > 0) {
          const placeholders = commonCols.map(() => '?').join(',');
          const stmt = db.prepare(`INSERT INTO ${tableName} (${commonCols.join(',')}) VALUES (${placeholders})`);
          for (const item of rows) {
            stmt.run(...commonCols.map(c => (item as any)[c]));
          }
        }
      } catch (err) {
        console.warn(`Selective restore copy table warning (${tableName}):`, err);
      }
    };

    const tablesToRestore = resolveTablesToRestore(targetSections);

    db.transaction(() => {
      for (const tbl of tablesToRestore) {
        copyTable(tbl);
      }
    })();

    if (tablesToRestore.has('app_config') || tablesToRestore.has('notification_settings')) {
      loadAutoSnapshotConfig();
    }
  } finally {
    srcDb.close();
  }
}

function restoreFromJsonData(backupData: any, targetSections?: string[]): AppInventoryState {
  const isFull = !targetSections || targetSections.length === 0 || targetSections.includes('full');
  const tablesToRestore = resolveTablesToRestore(targetSections || ['full']);
  const currentState = loadStateSync();

  const srcFreezers = backupData.freezers || backupData.cabinets;
  const srcContainerTemplates = backupData.containerTemplates || backupData.container_templates || backupData.templates;
  const srcContainers = backupData.containers || backupData.bins || backupData.boxes;
  const srcCategories = backupData.categories;
  const srcSpeciesPrimals = backupData.speciesPrimals || backupData.species_primals;
  const srcProducts = backupData.products || backupData.catalog || backupData.items;
  const srcMeatCuts = backupData.meatCuts || backupData.meat_cuts || backupData.inventory || backupData.stock || backupData.stockCounts || backupData.counts;
  const srcLocations = backupData.locations || backupData.hubs || backupData.offSiteLocations;
  const srcPallets = backupData.pallets || backupData.appPallets;
  const srcBoxes = backupData.boxes || backupData.appBoxes;
  const srcOffSite = backupData.offSiteEntries || backupData.off_site_entries || backupData.offsiteEntries || backupData.offsite || backupData.offSite;
  const srcMovementOrders = backupData.movementOrders || backupData.movement_orders;
  const srcButcherOrders = backupData.butcherOrders || backupData.butcher_orders;
  const srcCustomLists = backupData.customLists || backupData.custom_lists || backupData.lists;
  const srcTags = backupData.tags;
  const srcAppConfig = backupData.appConfig || backupData.app_config || backupData.config || backupData.configs;
  const srcNotificationChannels = backupData.notificationChannels || backupData.notification_channels;
  const srcNotificationSettings = backupData.notificationSettings || backupData.notification_settings;
  const srcNotificationLogs = backupData.notificationLogs || backupData.notification_logs;
  const srcHistory = backupData.history || backupData.logs || backupData.audit;
  const srcPwaDevices = backupData.pwaDevices || backupData.pwa_devices || backupData.devices;
  const srcUndoJournal = backupData.undoJournal || backupData.undo_sql_journal || backupData.undo_journal || backupData.undoSqlJournal;
  const srcVoiceDictionary = backupData.voiceDictionary || backupData.voice_dictionary || backupData.customDictionary;
  const srcAppUsers = backupData.appUsers || backupData.app_users;
  const srcUserSessions = backupData.userSessions || backupData.user_sessions;
  const srcLabelTypes = backupData.labelTypes || backupData.label_types;
  const srcLabelProcessorConfigs = backupData.labelProcessorConfigs || backupData.label_processor_configs;
  const srcLabelDefaults = backupData.labelDefaults || backupData.label_defaults;
  const srcLabelBalances = backupData.labelBalances || backupData.label_balances;
  const srcLabelTransactions = backupData.labelTransactions || backupData.label_transactions;

  if (isFull) {
    const rawSettings = srcNotificationSettings || currentState.notificationSettings || [];
    const migration = migrateLegacyNotificationData(
      rawSettings[0],
      srcNotificationChannels,
      srcCustomLists || []
    );
    const nextState: any = {
      freezers: srcFreezers || [],
      containerTemplates: srcContainerTemplates || [],
      containers: srcContainers || [],
      categories: srcCategories || [],
      speciesPrimals: srcSpeciesPrimals || [],
      products: srcProducts || [],
      meatCuts: srcMeatCuts || [],
      locations: srcLocations || [],
      pallets: srcPallets || [],
      boxes: srcBoxes || [],
      offSiteEntries: srcOffSite || [],
      movementOrders: srcMovementOrders || [],
      butcherOrders: srcButcherOrders || [],
      customLists: migration.migrated ? migration.customLists : (srcCustomLists || []),
      tags: srcTags || [],
      voiceDictionary: srcVoiceDictionary || [],
      labelTypes: srcLabelTypes || [],
      labelProcessorConfigs: srcLabelProcessorConfigs || [],
      labelDefaults: srcLabelDefaults || [],
      labelBalances: srcLabelBalances || [],
      labelTransactions: srcLabelTransactions || [],
      history: srcHistory || [],
      notificationChannels: migration.migrated ? migration.channels : (srcNotificationChannels || []),
      notificationSettings: migration.migrated ? [migration.settings] : rawSettings,
      notificationLogs: srcNotificationLogs || [],
      appConfig: Array.isArray(srcAppConfig) ? srcAppConfig : (srcAppConfig && typeof srcAppConfig === 'object' ? Object.entries(srcAppConfig).map(([key, value]) => ({ key, value: typeof value === 'string' ? value : JSON.stringify(value) })) : (currentState.appConfig || [])),
      pwaDevices: srcPwaDevices || currentState.pwaDevices || [],
      undoJournal: srcUndoJournal || currentState.undoJournal || []
    };
    saveStateSync(nextState);
    if (Array.isArray(srcAppUsers)) {
      db.transaction(() => {
        saveTableData('app_users', srcAppUsers);
      })();
    }
    if (Array.isArray(srcUserSessions)) {
      db.transaction(() => {
        saveTableData('user_sessions', srcUserSessions);
      })();
    }
    return nextState;
  }

  const affectedTablesList: string[] = [];

  if (tablesToRestore.has('freezers') && srcFreezers) {
    currentState.freezers = srcFreezers;
    affectedTablesList.push('freezers');
  }
  if (tablesToRestore.has('container_templates') && srcContainerTemplates) {
    currentState.containerTemplates = srcContainerTemplates;
    affectedTablesList.push('container_templates');
  }
  if (tablesToRestore.has('containers') && srcContainers) {
    currentState.containers = srcContainers;
    affectedTablesList.push('containers');
  }
  if (tablesToRestore.has('categories') && srcCategories) {
    currentState.categories = srcCategories;
    affectedTablesList.push('categories');
  }
  if (tablesToRestore.has('species_primals') && srcSpeciesPrimals) {
    currentState.speciesPrimals = srcSpeciesPrimals;
    affectedTablesList.push('species_primals');
  }
  if (tablesToRestore.has('products') && srcProducts) {
    currentState.products = srcProducts;
    affectedTablesList.push('products');
  }
  if (tablesToRestore.has('meat_cuts') && srcMeatCuts) {
    currentState.meatCuts = srcMeatCuts;
    affectedTablesList.push('meat_cuts');
  }
  if (tablesToRestore.has('locations') && srcLocations) {
    currentState.locations = srcLocations;
    affectedTablesList.push('locations');
  }
  if (tablesToRestore.has('pallets') && srcPallets) {
    currentState.pallets = srcPallets;
    affectedTablesList.push('pallets');
  }
  if (tablesToRestore.has('boxes') && srcBoxes) {
    currentState.boxes = srcBoxes;
    affectedTablesList.push('boxes');
  }
  if (tablesToRestore.has('off_site_entries') && srcOffSite) {
    currentState.offSiteEntries = srcOffSite;
    affectedTablesList.push('off_site_entries');
  }
  if (tablesToRestore.has('movement_orders') && srcMovementOrders) {
    currentState.movementOrders = srcMovementOrders;
    affectedTablesList.push('movement_orders');
  }
  if (tablesToRestore.has('butcher_orders') && srcButcherOrders) {
    currentState.butcherOrders = srcButcherOrders;
    affectedTablesList.push('butcher_orders');
  }
  if (tablesToRestore.has('custom_lists') && srcCustomLists) {
    currentState.customLists = srcCustomLists;
    affectedTablesList.push('custom_lists');
  }
  if (tablesToRestore.has('tags') && srcTags) {
    currentState.tags = srcTags;
    affectedTablesList.push('tags');
  }
  if (tablesToRestore.has('voice_dictionary') && srcVoiceDictionary) {
    currentState.voiceDictionary = srcVoiceDictionary;
    affectedTablesList.push('voice_dictionary');
  }
  if (tablesToRestore.has('label_types') && srcLabelTypes) {
    currentState.labelTypes = srcLabelTypes;
    affectedTablesList.push('label_types');
  }
  if (tablesToRestore.has('label_processor_configs') && srcLabelProcessorConfigs) {
    currentState.labelProcessorConfigs = srcLabelProcessorConfigs;
    affectedTablesList.push('label_processor_configs');
  }
  if (tablesToRestore.has('label_defaults') && srcLabelDefaults) {
    currentState.labelDefaults = srcLabelDefaults;
    affectedTablesList.push('label_defaults');
  }
  if (tablesToRestore.has('label_balances') && srcLabelBalances) {
    currentState.labelBalances = srcLabelBalances;
    affectedTablesList.push('label_balances');
  }
  if (tablesToRestore.has('label_transactions') && srcLabelTransactions) {
    currentState.labelTransactions = srcLabelTransactions;
    affectedTablesList.push('label_transactions');
  }
  if (tablesToRestore.has('app_config') && srcAppConfig) {
    currentState.appConfig = Array.isArray(srcAppConfig) ? srcAppConfig : (srcAppConfig && typeof srcAppConfig === 'object' ? Object.entries(srcAppConfig).map(([key, value]) => ({ key, value: typeof value === 'string' ? value : JSON.stringify(value) })) : (currentState.appConfig || []));
    affectedTablesList.push('app_config');
  }
  if (tablesToRestore.has('notification_channels') && srcNotificationChannels) {
    currentState.notificationChannels = srcNotificationChannels;
    affectedTablesList.push('notification_channels');
  }
  if (tablesToRestore.has('notification_settings') && srcNotificationSettings) {
    currentState.notificationSettings = srcNotificationSettings;
    affectedTablesList.push('notification_settings');
    if (!srcNotificationChannels) {
      const mig = migrateLegacyNotificationData(srcNotificationSettings[0], [], currentState.customLists);
      if (mig.migrated) {
        currentState.notificationChannels = mig.channels;
        currentState.notificationSettings = [mig.settings];
        affectedTablesList.push('notification_channels');
      }
    }
  }
  if (tablesToRestore.has('notification_logs') && srcNotificationLogs) {
    currentState.notificationLogs = srcNotificationLogs;
    affectedTablesList.push('notification_logs');
  }
  if (tablesToRestore.has('history') && srcHistory) {
    currentState.history = srcHistory;
    affectedTablesList.push('history');
  }
  if (tablesToRestore.has('pwa_devices') && srcPwaDevices) {
    currentState.pwaDevices = srcPwaDevices;
    affectedTablesList.push('pwa_devices');
  }
  if (tablesToRestore.has('undo_sql_journal') && srcUndoJournal) {
    currentState.undoJournal = srcUndoJournal;
    affectedTablesList.push('undo_sql_journal');
  }

  saveStateSync(currentState, Array.from(new Set(affectedTablesList)));
  if (tablesToRestore.has('app_users') && Array.isArray(srcAppUsers)) {
    db.transaction(() => {
      saveTableData('app_users', srcAppUsers);
    })();
  }
  if (tablesToRestore.has('user_sessions') && Array.isArray(srcUserSessions)) {
    db.transaction(() => {
      saveTableData('user_sessions', srcUserSessions);
    })();
  }
  return currentState;
}


app.post('/api/backups/restore/:filename', async (req: any, res) => {
  try {
    const { filename } = req.params;
    const { sections, restoreImages } = req.body; // e.g. ['freezers', 'containers', 'products', 'meatCuts', 'offSiteEntries', 'customLists', 'tags', 'images'] or ['full']
    const filepath = path.join(BACKUPS_DIR, filename);

    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: 'Backup file not found.' });
    }

    const isFullRestore = !sections || sections.length === 0 || sections.includes('full');

    if (filename.endsWith('.db')) {
      if (isFullRestore) {
        db.close();
        const dbPath = getDatabasePath();
        const walPath = `${dbPath}-wal`;
        const shmPath = `${dbPath}-shm`;
        if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
        if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
        fs.copyFileSync(filepath, dbPath);
        initDatabase();
      } else {
        selectiveRestoreFromDb(filepath, sections);
      }
      loadAutoSnapshotConfig();
      notifyInventoryUpdate();
      return res.json({ success: true, message: 'SQLite database restored successfully.' });
    }

    if (filename.endsWith('.zip')) {
      const zip = new AdmZip(filepath);
      const zipEntries = zip.getEntries();
      const dbEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'inventory.db' || e.entryName.toLowerCase().endsWith('/inventory.db') || e.entryName.toLowerCase().endsWith('.db')));
      const onSiteEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'inventory-on-site.json' || e.entryName.toLowerCase().endsWith('/inventory-on-site.json') || e.entryName.toLowerCase().endsWith('.json')));
      const offSiteEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'inventory-off-site.csv' || e.entryName.toLowerCase().endsWith('/inventory-off-site.csv') || e.entryName.toLowerCase().endsWith('.csv')));

      let restoredAny = false;

      if (dbEntry) {
        const tempDbPath = path.join(BACKUPS_DIR, `temp_zip_restore_${Date.now()}.db`);
        fs.writeFileSync(tempDbPath, dbEntry.getData());
        try {
          if (isFullRestore) {
            db.close();
            const dbPath = getDatabasePath();
            const walPath = `${dbPath}-wal`;
            const shmPath = `${dbPath}-shm`;
            if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
            if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
            fs.copyFileSync(tempDbPath, dbPath);
            initDatabase();
          } else {
            selectiveRestoreFromDb(tempDbPath, sections);
          }
          restoredAny = true;
        } finally {
          if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
        }
      } else if (onSiteEntry || offSiteEntry) {
        let currentState = await loadState();
        if (onSiteEntry) {
          try {
            const text = onSiteEntry.getData().toString('utf8');
            const backupData = JSON.parse(text);
            if (backupData) {
              restoreFromJsonData(backupData, isFullRestore ? ['full'] : sections);
              restoredAny = true;
            }
          } catch (err) {
            console.error('Failed to parse on-site JSON in ZIP restore:', err);
          }
        }

        if (offSiteEntry && (isFullRestore || sections?.includes('offSiteEntries') || sections?.includes('offsite') || sections?.includes('off_site_entries'))) {
          try {
            const csvText = offSiteEntry.getData().toString('utf8');
            const lines = csvText.split(/\r?\n/).filter(line => line.trim());
            if (lines.length > 0) {
              const newEntries = [];
              for (let i = 1; i < lines.length; i++) {
                const line = lines[i];
                let cols: string[] = [];
                let currentField = '';
                let inQuotes = false;
                for (let charIndex = 0; charIndex < line.length; charIndex++) {
                  const char = line[charIndex];
                  if (char === '"') inQuotes = !inQuotes;
                  else if (char === ',' && !inQuotes) { cols.push(currentField); currentField = ''; }
                  else currentField += char;
                }
                cols.push(currentField);

                if (cols.length >= 2) {
                  const isNewLayout = cols.length >= 12 || (lines[0] && lines[0].toLowerCase().includes('location') && lines[0].toLowerCase().includes('pallet'));
                  const serial = cols[0] || '0';
                  const cuts = cols[1] || '';
                  const packDate = cols[2] || '';
                  const lot = cols[3] || '';
                  const pieces = parseFloat(String(cols[4] || 0).replace(/[^0-9.]/g, '')) || 0;
                  const netWeight = parseFloat(String(cols[5] || 0).replace(/[^0-9.]/g, '')) || 0;
                  const mwOrderNumber = cols[6] || '';
                  const box = cols[7] || '';
                  let notes = '';
                  let currentLocation = '';
                  let locationName = '';

                  if (isNewLayout) {
                    locationName = cols[8] || '';
                    currentLocation = cols[9] || '';
                    notes = cols[10] || '';
                  } else {
                    currentLocation = cols[9] || '';
                    notes = cols[10] || '';
                  }

                  let storageLocationId = undefined;
                  if (locationName) {
                    const matchedLocName = locationName.trim().toLowerCase();
                    const foundLoc = (currentState.locations || []).find(l => l.name.trim().toLowerCase() === matchedLocName);
                    if (foundLoc) storageLocationId = foundLoc.id;
                  }

                  newEntries.push({
                    id: crypto.randomUUID(),
                    serial,
                    cuts,
                    packDate,
                    lot,
                    pieces,
                    netWeight,
                    mwOrderNumber,
                    box,
                    location: locationName,
                    pallet: currentLocation,
                    currentLocation: currentLocation,
                    notes,
                    storageLocationId
                  });
                }
              }
              currentState.offSiteEntries = newEntries;
              restoredAny = true;
            }
          } catch (err) {
            console.error('Failed to parse off-site CSV in ZIP restore:', err);
          }
        }

        if (restoredAny) {
          await saveState(currentState);
        }
      }

      // Restore config.json if present
      const configEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'config.json' || e.entryName.toLowerCase().endsWith('/config.json')));
      if (configEntry && (isFullRestore || sections?.includes('settings') || sections?.includes('appConfig'))) {
        try {
          const configJson = JSON.parse(configEntry.getData().toString('utf8'));
          restoreConfigObject(configJson);
        } catch (cfgErr) {
          console.error('Failed to parse config.json in ZIP restore:', cfgErr);
        }
      }

      if (isFullRestore || restoreImages || sections?.includes('images')) {
        if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        const validImgExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
        zipEntries.forEach(entry => {
          if (!entry.isDirectory) {
            const entryLower = entry.entryName.toLowerCase();
            const imageName = path.basename(entry.entryName);
            const ext = path.extname(imageName).toLowerCase();
            if (imageName && (validImgExts.includes(ext) || entryLower.includes('images/') || entryLower.includes('photos/') || entryLower.includes('uploads/'))) {
              if (validImgExts.includes(ext)) {
                fs.writeFileSync(path.join(UPLOADS_DIR, imageName), entry.getData());
              }
            }
          }
        });
      }

      notifyInventoryUpdate();
      return res.json({ success: true, message: 'Full Package ZIP restored successfully.' });
    }

    if (filename.endsWith('.csv')) {
      const csvText = fs.readFileSync(filepath, 'utf-8');
      const lines = csvText.split(/\r?\n/);
      if (lines.length > 0) {
        const entries: any[] = [];
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;
          
          const cols: string[] = [];
          let current = '';
          let inQuotes = false;
          for (let j = 0; j < line.length; j++) {
            const char = line[j];
            if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              cols.push(current);
              current = '';
            } else {
              current += char;
            }
          }
          cols.push(current);

          if (cols.length >= 6) {
            entries.push({
              id: crypto.randomUUID(),
              serial: cols[0] || '',
              cuts: cols[1] || '',
              packDate: cols[2] || '',
              lot: cols[3] || '',
              pieces: parseInt(cols[4]) || 0,
              netWeight: parseFloat(cols[5]) || 0,
              mwOrderNumber: cols[6] || '',
              box: cols[7] || '',
              location: cols[8] || '',
              currentLocation: cols[9] || '',
              notes: cols[10] || ''
            });
          }
        }

        let currentState = await loadState();
        currentState.offSiteEntries = entries;
        await saveState(currentState);
        notifyInventoryUpdate();
        return res.json({ success: true, message: 'Offsite inventory entries CSV restored successfully.' });
      }
    }

    const backupData = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    restoreFromJsonData(backupData, isFullRestore ? ['full'] : sections);
    notifyInventoryUpdate();
    res.json({ success: true, message: 'Restore completed.' });
  } catch (err: any) {
    console.error('Restore error:', err);
    res.status(500).json({ error: 'Failed to restore backup.' });
  }
});

app.delete('/api/backups/:filename', (req, res) => {
  try {
    const filename = req.params.filename;
    // VERY Basic sanitization
    if (filename.includes('..') || filename.includes('/')) {
        return res.status(400).json({ error: 'Invalid file name' });
    }
    const filepath = path.join(BACKUPS_DIR, filename);
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete backup.' });
  }
});

app.get('/api/backups/download/:filename', (req, res) => {
  try {
    const filename = req.params.filename;
    // VERY Basic sanitization
    if (filename.includes('..') || filename.includes('/')) {
        return res.status(400).json({ error: 'Invalid file name' });
    }
    const filepath = path.join(BACKUPS_DIR, filename);
    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: 'Backup file not found.' });
    }
    res.download(filepath, filename);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to download backup.' });
  }
});

app.get('/api/backups/preview/:filename', async (req, res) => {
  try {
    const filename = req.params.filename;
    if (filename.includes('..') || filename.includes('/')) {
      return res.status(400).json({ error: 'Invalid file name' });
    }
    const filepath = path.join(BACKUPS_DIR, filename);
    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: 'Backup file not found.' });
    }

    const stats = fs.statSync(filepath);
    const summary: any = {
      filename,
      size: stats.size,
      createdAt: stats.birthtime.toISOString(),
      type: filename.endsWith('.db') ? 'sqlite' : filename.endsWith('.csv') ? 'csv' : filename.endsWith('.zip') ? 'zip' : 'json',
      counts: {},
      samples: {}
    };

    const parseOffSiteCsvData = (csvText: string) => {
      const lines = csvText.split(/\r?\n/).filter(l => l.trim());
      let piecesSum = 0;
      let weightSum = 0;
      const sampleCuts: string[] = [];
      let count = 0;

      if (lines.length > 1) {
        count = lines.length - 1;
        const headerLine = lines[0];
        let headerCols: string[] = [];
        let currentField = '';
        let inQuotes = false;
        for (let charIndex = 0; charIndex < headerLine.length; charIndex++) {
          const char = headerLine[charIndex];
          if (char === '"') inQuotes = !inQuotes;
          else if (char === ',' && !inQuotes) { headerCols.push(currentField.trim()); currentField = ''; }
          else currentField += char;
        }
        headerCols.push(currentField.trim());

        let piecesIdx = headerCols.findIndex(c => /piece|qty|count/i.test(c));
        let weightIdx = headerCols.findIndex(c => /weight|lbs/i.test(c));
        let cutIdx = headerCols.findIndex(c => /cut|item|name|product/i.test(c));

        if (piecesIdx === -1) piecesIdx = 4;
        if (weightIdx === -1) weightIdx = 5;
        if (cutIdx === -1) cutIdx = 1;

        for (let i = 1; i < lines.length; i++) {
          const line = lines[i];
          let cols: string[] = [];
          let field = '';
          let q = false;
          for (let cIdx = 0; cIdx < line.length; cIdx++) {
            const char = line[cIdx];
            if (char === '"') q = !q;
            else if (char === ',' && !q) { cols.push(field.trim()); field = ''; }
            else field += char;
          }
          cols.push(field.trim());

          if (cols.length >= 2) {
            const cutName = cols[cutIdx] || cols[1] || '';
            if (cutName && sampleCuts.length < 5) {
              sampleCuts.push(cutName.replace(/^"|"$/g, ''));
            }
            const rawPieces = cols[piecesIdx] ?? cols[4] ?? '0';
            const rawWeight = cols[weightIdx] ?? cols[5] ?? '0';

            const piecesVal = parseFloat(String(rawPieces).replace(/[^0-9.]/g, '')) || 0;
            const weightVal = parseFloat(String(rawWeight).replace(/[^0-9.]/g, '')) || 0;

            piecesSum += piecesVal;
            weightSum += weightVal;
          }
        }
      }

      return {
        count,
        sampleCuts,
        offSiteSumPieces: piecesSum,
        offSiteSumWeight: weightSum
      };
    };

    const inspectDbFile = (targetDbPath: string, targetSummary: any) => {
      let tempDb: any;
      try {
        tempDb = new Database(targetDbPath, { readonly: true });
        
        const getCount = (table: string) => {
          try {
            const row = tempDb.prepare(`SELECT count(*) as count FROM ${table}`).get();
            return row ? (row as any).count : 0;
          } catch (e) {
            return 0;
          }
        };

        const getNames = (table: string, limit = 5) => {
          try {
            const rows = tempDb.prepare(`SELECT name FROM ${table} LIMIT ${limit}`).all();
            return rows.map((r: any) => r.name);
          } catch (e) {
            return [];
          }
        };

        targetSummary.tableCounts = {};
        for (const def of DATABASE_TABLE_DEFINITIONS) {
          targetSummary.tableCounts[def.name] = getCount(def.name);
        }

        targetSummary.counts.freezers = targetSummary.tableCounts.freezers;
        targetSummary.counts.containers = targetSummary.tableCounts.containers;
        targetSummary.counts.products = targetSummary.tableCounts.products;
        targetSummary.counts.meatCuts = targetSummary.tableCounts.meat_cuts;
        targetSummary.counts.offSiteEntries = targetSummary.tableCounts.off_site_entries;
        targetSummary.counts.customLists = targetSummary.tableCounts.custom_lists;
        targetSummary.counts.tags = targetSummary.tableCounts.tags;
        targetSummary.counts.history = targetSummary.tableCounts.history;
        targetSummary.counts.butcherOrders = targetSummary.tableCounts.butcher_orders;
        targetSummary.counts.speciesPrimals = targetSummary.tableCounts.species_primals;
        targetSummary.counts.settings = targetSummary.tableCounts.app_config;
        targetSummary.counts.voiceDictionary = targetSummary.tableCounts.voice_dictionary;
        targetSummary.counts.labelTypes = targetSummary.tableCounts.label_types;
        targetSummary.counts.labelTransactions = targetSummary.tableCounts.label_transactions;

        let tempButcherRecordsCount = 0;
        try {
          const row = tempDb.prepare(`SELECT count(*) as count FROM off_site_entries WHERE orderId IS NOT NULL`).get() as any;
          tempButcherRecordsCount = row ? row.count : 0;
        } catch (e) {
          // ignore
        }
        targetSummary.counts.butcherRecords = tempButcherRecordsCount;

        targetSummary.samples.freezers = getNames('freezers');
        targetSummary.samples.containers = getNames('containers');
        targetSummary.samples.products = getNames('products');
        targetSummary.samples.customLists = getNames('custom_lists');
        targetSummary.samples.tags = getNames('tags');

        try {
          const onSiteSum = tempDb.prepare(`SELECT sum(quantity) as sumQty FROM meat_cuts WHERE productId IS NOT NULL`).get() as any;
          targetSummary.onSiteSumQty = onSiteSum ? (onSiteSum.sumQty || 0) : 0;

          const onSiteIndiv = tempDb.prepare(`SELECT sum(pieces) as sumPieces, sum(netWeight) as sumWeight FROM meat_cuts WHERE productId IS NULL`).get() as any;
          targetSummary.onSiteSumPieces = onSiteIndiv ? (onSiteIndiv.sumPieces || 0) : 0;
          targetSummary.onSiteSumWeight = onSiteIndiv ? (onSiteIndiv.sumWeight || 0) : 0;
        } catch (e) {
          // ignore
        }

        try {
          const offSiteRows = tempDb.prepare(`SELECT originalCutName, pieces, netWeight FROM off_site_entries`).all() as any[];
          let dbPieces = 0;
          let dbWeight = 0;
          const sampleCuts: string[] = [];
          for (const r of offSiteRows) {
            const cutName = r.originalCutName;
            if (cutName && sampleCuts.length < 5) sampleCuts.push(cutName);
            dbPieces += parseFloat(String(r.pieces || 0).replace(/[^0-9.]/g, '')) || 0;
            dbWeight += parseFloat(String(r.netWeight || 0).replace(/[^0-9.]/g, '')) || 0;
          }
          targetSummary.offSiteSumPieces = dbPieces;
          targetSummary.offSiteSumWeight = dbWeight;
          if (sampleCuts.length > 0) targetSummary.samples.offSiteCuts = sampleCuts;
        } catch (e) {
          // ignore
        }
      } finally {
        if (tempDb) {
          try { tempDb.close(); } catch (e) {}
        }
      }
    };

    if (filename.endsWith('.db')) {
      try {
        inspectDbFile(filepath, summary);
      } catch (dbErr: any) {
        return res.status(500).json({ error: `Failed to read SQLite backup: ${dbErr.message}` });
      }
    } else if (filename.endsWith('.json')) {
      try {
        const fileContent = fs.readFileSync(filepath, 'utf-8');
        const data = JSON.parse(fileContent);

        const getArrayLength = (arr: any) => Array.isArray(arr) ? arr.length : 0;
        const getNamesSample = (arr: any, limit = 5) => {
          if (!Array.isArray(arr)) return [];
          return arr.slice(0, limit).map((x: any) => x.name || x.id).filter(Boolean);
        };

        const meatCuts = data.meatCuts || data.meatcuts || data.inventory || data.stock || data.stockCounts || data.counts || [];
        const offSiteEntries = data.offSiteEntries || data.offsiteEntries || data.offsite || data.offSite || [];

        summary.tableCounts = {
          freezers: getArrayLength(data.freezers || data.locations || data.cabinets),
          container_templates: getArrayLength(data.containerTemplates || data.templates),
          containers: getArrayLength(data.containers || data.bins || data.boxes),
          categories: getArrayLength(data.categories),
          species_primals: getArrayLength(data.speciesPrimals || data.species_primals),
          products: getArrayLength(data.products || data.catalog || data.items),
          meat_cuts: getArrayLength(meatCuts),
          locations: getArrayLength(data.locations),
          pallets: getArrayLength(data.pallets),
          boxes: getArrayLength(data.boxes),
          off_site_entries: getArrayLength(offSiteEntries),
          movement_orders: getArrayLength(data.movementOrders),
          butcher_orders: getArrayLength(data.butcherOrders),
          custom_lists: getArrayLength(data.customLists || data.customlists || data.lists),
          tags: getArrayLength(data.tags),
          voice_dictionary: getArrayLength(data.voiceDictionary || data.voice_dictionary || data.customDictionary),
          app_config: data.config ? Object.keys(data.config).length : (data.appConfig ? Object.keys(data.appConfig).length : 0),
          notification_channels: getArrayLength(data.notificationChannels || data.notification_channels),
          notification_settings: getArrayLength(data.notificationSettings),
          notification_logs: getArrayLength(data.notificationLogs),
          history: getArrayLength(data.history || data.logs),
          pwa_devices: getArrayLength(data.pwaDevices || data.pwa_devices || data.devices),
          undo_sql_journal: getArrayLength(data.undoJournal || data.undo_sql_journal || data.undo_journal || data.undoSqlJournal),
          app_users: getArrayLength(data.appUsers || data.app_users),
          user_sessions: getArrayLength(data.userSessions || data.user_sessions),
          label_types: getArrayLength(data.labelTypes || data.label_types),
          label_processor_configs: getArrayLength(data.labelProcessorConfigs || data.label_processor_configs),
          label_defaults: getArrayLength(data.labelDefaults || data.label_defaults),
          label_balances: getArrayLength(data.labelBalances || data.label_balances),
          label_transactions: getArrayLength(data.labelTransactions || data.label_transactions)
        };

        summary.counts.freezers = summary.tableCounts.freezers;
        summary.counts.containers = summary.tableCounts.containers;
        summary.counts.products = summary.tableCounts.products;
        summary.counts.meatCuts = summary.tableCounts.meat_cuts;
        summary.counts.offSiteEntries = summary.tableCounts.off_site_entries;
        summary.counts.customLists = summary.tableCounts.custom_lists;
        summary.counts.tags = summary.tableCounts.tags;
        summary.counts.voiceDictionary = summary.tableCounts.voice_dictionary;
        summary.counts.labelTypes = summary.tableCounts.label_types;
        summary.counts.labelTransactions = summary.tableCounts.label_transactions;
        summary.counts.history = summary.tableCounts.history;
        summary.counts.butcherOrders = summary.tableCounts.butcher_orders;
        summary.counts.speciesPrimals = summary.tableCounts.species_primals;
        summary.counts.butcherRecords = getArrayLength(data.butcherRecords);

        summary.samples.freezers = getNamesSample(data.freezers || data.locations || data.cabinets);
        summary.samples.containers = getNamesSample(data.containers || data.bins || data.boxes);
        summary.samples.products = getNamesSample(data.products || data.catalog || data.items);
        summary.samples.customLists = getNamesSample(data.customLists || data.customlists || data.lists);
        summary.samples.tags = getNamesSample(data.tags);

        if (Array.isArray(meatCuts)) {
          let onSiteQty = 0;
          let onSitePieces = 0;
          let onSiteWeight = 0;
          meatCuts.forEach((mc: any) => {
            if ('productId' in mc) {
              onSiteQty += Number(mc.quantity || 0);
            } else {
              onSitePieces += Number(mc.pieces || 0);
              onSiteWeight += Number(mc.netWeight || 0);
            }
          });
          summary.onSiteSumQty = onSiteQty;
          summary.onSiteSumPieces = onSitePieces;
          summary.onSiteSumWeight = onSiteWeight;
        }

        if (Array.isArray(offSiteEntries)) {
          let offSitePieces = 0;
          let offSiteWeight = 0;
          const sampleCuts: string[] = [];
          offSiteEntries.forEach((e: any) => {
            const cutName = e.cuts || e.originalCutName || e.cutName || e.name || '';
            if (cutName && sampleCuts.length < 5) sampleCuts.push(cutName);
            offSitePieces += parseFloat(String(e.pieces || 0).replace(/[^0-9.]/g, '')) || 0;
            offSiteWeight += parseFloat(String(e.netWeight || 0).replace(/[^0-9.]/g, '')) || 0;
          });
          summary.offSiteSumPieces = offSitePieces;
          summary.offSiteSumWeight = offSiteWeight;
          if (sampleCuts.length > 0) summary.samples.offSiteCuts = sampleCuts;
        }
      } catch (jsonErr: any) {
        return res.status(500).json({ error: `Failed to read JSON backup: ${jsonErr.message}` });
      }
    } else if (filename.endsWith('.csv')) {
      try {
        const csvText = fs.readFileSync(filepath, 'utf-8');
        const parsedCsv = parseOffSiteCsvData(csvText);
        summary.tableCounts = { off_site_entries: parsedCsv.count };
        summary.counts.offSiteEntries = parsedCsv.count;
        summary.samples.offSiteCuts = parsedCsv.sampleCuts;
        summary.offSiteSumPieces = parsedCsv.offSiteSumPieces;
        summary.offSiteSumWeight = parsedCsv.offSiteSumWeight;
      } catch (csvErr: any) {
        return res.status(500).json({ error: `Failed to read CSV backup: ${csvErr.message}` });
      }
    } else if (filename.endsWith('.zip')) {
      try {
        const zip = new AdmZip(filepath);
        const zipEntries = zip.getEntries();
        summary.zipFiles = zipEntries.map(e => ({ name: e.entryName, size: e.header.size }));
        
        const dbEntry = zipEntries.find(e => e.entryName === 'inventory.db' || e.entryName.toLowerCase().endsWith('/inventory.db') || e.entryName.toLowerCase().endsWith('.db'));
        if (dbEntry) {
          const tempDbPath = path.join(BACKUPS_DIR, `temp_zip_preview_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.db`);
          fs.writeFileSync(tempDbPath, dbEntry.getData());
          try {
            inspectDbFile(tempDbPath, summary);
          } finally {
            if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
          }
        }

        const onSiteEntry = zipEntries.find(e => e.entryName === 'inventory-on-site.json' || e.entryName.toLowerCase().endsWith('/inventory-on-site.json'));
        if (onSiteEntry && !summary.tableCounts) {
          const text = onSiteEntry.getData().toString('utf8');
          const parsed = JSON.parse(text);
          if (parsed) {
            const getArrayLength = (arr: any) => Array.isArray(arr) ? arr.length : 0;
            const meatCuts = parsed.meatCuts || parsed.meatcuts || parsed.inventory || parsed.stock || [];
            const offSiteEntries = parsed.offSiteEntries || parsed.offsiteEntries || parsed.offsite || [];
            summary.tableCounts = {
              freezers: getArrayLength(parsed.freezers || parsed.locations || parsed.cabinets),
              container_templates: getArrayLength(parsed.containerTemplates || parsed.templates),
              containers: getArrayLength(parsed.containers || parsed.bins || parsed.boxes),
              categories: getArrayLength(parsed.categories),
              species_primals: getArrayLength(parsed.speciesPrimals || parsed.species_primals),
              products: getArrayLength(parsed.products || parsed.catalog || parsed.items),
              meat_cuts: getArrayLength(meatCuts),
              locations: getArrayLength(parsed.locations),
              pallets: getArrayLength(parsed.pallets),
              boxes: getArrayLength(parsed.boxes),
              off_site_entries: getArrayLength(offSiteEntries),
              movement_orders: getArrayLength(parsed.movementOrders),
              butcher_orders: getArrayLength(parsed.butcherOrders),
              custom_lists: getArrayLength(parsed.customLists || parsed.lists),
              tags: getArrayLength(parsed.tags),
              voice_dictionary: getArrayLength(parsed.voiceDictionary || parsed.voice_dictionary || parsed.customDictionary),
              app_config: parsed.config ? Object.keys(parsed.config).length : 0,
              notification_channels: getArrayLength(parsed.notificationChannels || parsed.notification_channels),
              notification_settings: getArrayLength(parsed.notificationSettings),
              notification_logs: getArrayLength(parsed.notificationLogs),
              history: getArrayLength(parsed.history || parsed.logs),
              pwa_devices: getArrayLength(parsed.pwaDevices || parsed.pwa_devices),
              undo_sql_journal: getArrayLength(parsed.undoJournal || parsed.undo_sql_journal),
              app_users: getArrayLength(parsed.appUsers || parsed.app_users),
              user_sessions: getArrayLength(parsed.userSessions || parsed.user_sessions),
              label_types: getArrayLength(parsed.labelTypes || parsed.label_types),
              label_processor_configs: getArrayLength(parsed.labelProcessorConfigs || parsed.label_processor_configs),
              label_defaults: getArrayLength(parsed.labelDefaults || parsed.label_defaults),
              label_balances: getArrayLength(parsed.labelBalances || parsed.label_balances),
              label_transactions: getArrayLength(parsed.labelTransactions || parsed.label_transactions)
            };
          }
        }

        const validImgExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
        const imagesFolder = zipEntries.filter(e => {
          if (e.isDirectory) return false;
          const lower = e.entryName.toLowerCase();
          const fname = path.basename(e.entryName);
          const ext = path.extname(fname).toLowerCase();
          return validImgExts.includes(ext) || lower.includes('images/') || lower.includes('photos/') || lower.includes('uploads/');
        });
        summary.counts.images = imagesFolder.length;
        if (summary.tableCounts) {
          summary.tableCounts.images = imagesFolder.length;
        }
      } catch (zipErr: any) {
        return res.status(500).json({ error: `Failed to parse ZIP backup: ${zipErr.message}` });
      }
    }

    // Live Database Counts across all tables
    const currentCounts: any = {};
    const currentTableCounts: any = {};
    if (db) {
      const getDbCount = (tbl: string) => {
        try {
          const row = db.prepare(`SELECT count(*) as c FROM ${tbl}`).get() as any;
          return row ? row.c : 0;
        } catch { return 0; }
      };

      for (const def of DATABASE_TABLE_DEFINITIONS) {
        currentTableCounts[def.name] = getDbCount(def.name);
      }
      currentTableCounts.images = fs.existsSync(UPLOADS_DIR) 
        ? fs.readdirSync(UPLOADS_DIR).filter(f => {
            try { return fs.statSync(path.join(UPLOADS_DIR, f)).isFile(); } catch { return false; }
          }).length 
        : 0;

      currentCounts.freezers = currentTableCounts.freezers;
      currentCounts.containers = currentTableCounts.containers;
      currentCounts.products = currentTableCounts.products;
      currentCounts.meatCuts = currentTableCounts.meat_cuts;
      currentCounts.offSiteEntries = currentTableCounts.off_site_entries;
      currentCounts.customLists = currentTableCounts.custom_lists;
      currentCounts.tags = currentTableCounts.tags;
      currentCounts.voiceDictionary = currentTableCounts.voice_dictionary;
      currentCounts.speciesPrimals = currentTableCounts.species_primals;
      currentCounts.labelTypes = currentTableCounts.label_types;
      currentCounts.labelTransactions = currentTableCounts.label_transactions;
      currentCounts.history = currentTableCounts.history;
      currentCounts.settings = currentTableCounts.app_config;
      currentCounts.images = currentTableCounts.images;
    }

    summary.currentCounts = currentCounts;
    summary.currentTableCounts = currentTableCounts;
    summary.tableDefinitions = DATABASE_TABLE_DEFINITIONS;

    res.json(summary);
  } catch (err: any) {
    console.error('Backup preview error:', err);
    res.status(500).json({ error: `Failed to fetch snapshot preview: ${err.message}` });
  }
});

app.post('/api/backups/check-dependencies/:filename', async (req: any, res) => {
  try {
    const { filename } = req.params;
    const { selectedTables } = req.body;
    if (filename.includes('..') || filename.includes('/')) {
      return res.status(400).json({ error: 'Invalid file name' });
    }
    const filepath = path.join(BACKUPS_DIR, filename);
    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: 'Backup file not found.' });
    }

    const tablesToCheck = Array.isArray(selectedTables) ? selectedTables : [];

    if (filename.endsWith('.db')) {
      let tempDb: any;
      try {
        tempDb = new Database(filepath, { readonly: true });
        const result = checkDatabaseDependencies(tempDb, tablesToCheck);
        return res.json(result);
      } finally {
        if (tempDb) {
          try { tempDb.close(); } catch (e) {}
        }
      }
    } else if (filename.endsWith('.zip')) {
      const zip = new AdmZip(filepath);
      const zipEntries = zip.getEntries();
      const dbEntry = zipEntries.find(e => e.entryName === 'inventory.db' || e.entryName.toLowerCase().endsWith('/inventory.db') || e.entryName.toLowerCase().endsWith('.db'));
      if (dbEntry) {
        const tempDbPath = path.join(BACKUPS_DIR, `temp_dep_check_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.db`);
        fs.writeFileSync(tempDbPath, dbEntry.getData());
        let tempDb: any;
        try {
          tempDb = new Database(tempDbPath, { readonly: true });
          const result = checkDatabaseDependencies(tempDb, tablesToCheck);
          return res.json(result);
        } finally {
          if (tempDb) {
            try { tempDb.close(); } catch (e) {}
          }
          if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
        }
      } else {
        const onSiteEntry = zipEntries.find(e => e.entryName === 'inventory-on-site.json' || e.entryName.toLowerCase().endsWith('/inventory-on-site.json'));
        if (onSiteEntry) {
          const text = onSiteEntry.getData().toString('utf8');
          const data = JSON.parse(text);
          const result = checkJsonDependencies(data, tablesToCheck);
          return res.json(result);
        }
      }
      return res.json({ hasMissingDependencies: false, issues: [], suggestedTablesToAdd: [] });
    } else if (filename.endsWith('.json')) {
      const content = fs.readFileSync(filepath, 'utf-8');
      const data = JSON.parse(content);
      const result = checkJsonDependencies(data, tablesToCheck);
      return res.json(result);
    }

    return res.json({ hasMissingDependencies: false, issues: [], suggestedTablesToAdd: [] });
  } catch (err: any) {
    console.error('Check dependencies error:', err);
    res.status(500).json({ error: `Dependency check failed: ${err.message}` });
  }
});


app.post('/api/backups/upload', async (req: any, res) => {
  try {
    const { filename, base64 } = req.body;
    if (!filename || !base64) {
      return res.status(400).json({ error: 'Missing filename or base64 data.' });
    }

    const safeFilename = path.basename(filename);
    if (safeFilename !== filename) {
      return res.status(400).json({ error: 'Invalid filename.' });
    }

    const ext = path.extname(safeFilename).toLowerCase();
    if (!['.db', '.json', '.csv', '.zip'].includes(ext)) {
      return res.status(400).json({ error: 'Only .db, .json, .csv, and .zip files are allowed.' });
    }

    let base64Data = base64;
    if (base64.startsWith('data:')) {
      const parts = base64.split(',');
      base64Data = parts[1] || parts[0];
    }

    const buffer = Buffer.from(base64Data, 'base64');
    
    let targetFilename = safeFilename;
    let filepath = path.join(BACKUPS_DIR, targetFilename);
    if (fs.existsSync(filepath)) {
      const baseName = path.basename(safeFilename, ext);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
      targetFilename = `${baseName}_${timestamp}${ext}`;
      filepath = path.join(BACKUPS_DIR, targetFilename);
    }

    fs.writeFileSync(filepath, buffer);
    res.json({ success: true, filename: targetFilename });
  } catch (err: any) {
    console.error('Backup upload error:', err);
    res.status(500).json({ error: `Failed to upload backup: ${err.message}` });
  }
});

app.post('/api/backups/export-zip', async (req: any, res) => {
  try {
    const { 
      includeOnSite, 
      includeOffSite, 
      includeImages,
      includeFreezers,
      includeContainers,
      includeProducts,
      includeMeatCuts,
      includeCustomLists,
      includeTags
    } = req.body;
    const zip = new AdmZip();

    // 1. Always include SQLite Database snapshot (inventory.db)
    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const tempDbPath = path.join(BACKUPS_DIR, `temp_export_${timestampStr}.db`);
    if (!db) initDatabase();
    db.prepare('VACUUM INTO ?').run(tempDbPath);
    zip.addLocalFile(tempDbPath, '', 'inventory.db');

    // 2. Add Off-Site CSV if requested
    if (includeOffSite) {
      const state = await loadState();
      const entries = state.offSiteEntries || [];
      const headers = 'Serial,cuts,Pack Date,Lot,# Pieces,Net Weight, Order Number,Box,location,Pallet,Notes';
      const rows = entries.map((e: any) => {
        const cleanCut = (e.cuts || '').includes(',') ? `"${e.cuts}"` : (e.cuts || '');
        const cleanNotes = (e.notes || '').includes(',') ? `"${e.notes}"` : (e.notes || '');
        return [
          e.serial || '',
          cleanCut,
          e.packDate || '',
          e.lot || '',
          e.pieces || '0',
          e.netWeight || '0',
          e.mwOrderNumber || '',
          e.box || '',
          e.location || '',
          e.currentLocation || e.pallet || '',
          cleanNotes
        ].join(',');
      });
      const csvContent = [headers, ...rows].join('\r\n');
      zip.addFile('inventory-off-site.csv', Buffer.from(csvContent, 'utf-8'));
    }

    // 3. Add Photos if requested
    if (includeImages) {
      if (fs.existsSync(UPLOADS_DIR)) {
        const files = fs.readdirSync(UPLOADS_DIR);
        files.forEach(f => {
          const fullPath = path.join(UPLOADS_DIR, f);
          const stat = fs.statSync(fullPath);
          if (stat.isFile()) {
            zip.addLocalFile(fullPath, 'images');
          }
        });
      }
    }

    // 4. Add Config
    const currentConfig = getFullBackupConfigObject();
    zip.addFile('config.json', Buffer.from(JSON.stringify(currentConfig, null, 2), 'utf-8'));

    const zipBuffer = zip.toBuffer();
    if (fs.existsSync(tempDbPath)) {
      try { fs.unlinkSync(tempDbPath); } catch (e) {}
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename=freezer_inventory_comprehensive_backup_${dateStr}.zip`);
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('Failed to export ZIP backup:', err);
    res.status(500).json({ error: 'Failed to generate ZIP backup.' });
  }
});

app.post('/api/backups/import-zip', async (req: any, res) => {
  try {
    const { 
      base64, 
      restoreOnSite, 
      restoreOffSite, 
      restoreImages,
      restoreFreezers,
      restoreContainers,
      restoreProducts,
      restoreMeatCuts,
      restoreCustomLists,
      restoreTags,
      restoreHistory,
      selectedTables,
      sections
    } = req.body;
    if (!base64) {
      return res.status(400).json({ error: 'No backup ZIP file provided.' });
    }

    // Decode zip
    let base64Data = base64;
    if (base64.startsWith('data:')) {
      const commaIdx = base64.indexOf(',');
      if (commaIdx !== -1) {
        base64Data = base64.substring(commaIdx + 1);
      }
    }
    const buffer = Buffer.from(base64Data, 'base64');

    const zip = new AdmZip(buffer);
    const zipEntries = zip.getEntries();

    let state = await loadState();
    let actionsDesc: string[] = [];

    // Resolve target tables to restore
    const explicitTables: string[] = [];
    if (Array.isArray(selectedTables) && selectedTables.length > 0) {
      explicitTables.push(...selectedTables);
    } else if (Array.isArray(sections) && sections.length > 0) {
      explicitTables.push(...sections);
    } else {
      if (restoreFreezers || (restoreOnSite && restoreFreezers !== false)) explicitTables.push('freezers');
      if (restoreContainers || (restoreOnSite && restoreContainers !== false)) explicitTables.push('containers', 'container_templates');
      if (restoreProducts || (restoreOnSite && restoreProducts !== false)) explicitTables.push('products', 'categories', 'species_primals');
      if (restoreMeatCuts || (restoreOnSite && restoreMeatCuts !== false)) explicitTables.push('meat_cuts');
      if (restoreOffSite) explicitTables.push('off_site_entries', 'locations', 'pallets', 'boxes', 'movement_orders', 'butcher_orders', 'species_primals', 'label_types', 'label_processor_configs', 'label_defaults', 'label_balances', 'label_transactions');
      if (restoreCustomLists || (restoreOnSite && restoreCustomLists !== false)) explicitTables.push('custom_lists');
      if (restoreTags || (restoreOnSite && restoreTags !== false)) explicitTables.push('tags');
      if (restoreOnSite) explicitTables.push('voice_dictionary');
      if (restoreHistory || (restoreOnSite && restoreHistory !== false)) explicitTables.push('history');
    }

    const isFullZipRestore = explicitTables.length === 0 || explicitTables.includes('full') || explicitTables.length >= 15;

    // Parse database entries from ZIP
    const dbEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'inventory.db' || e.entryName.toLowerCase().endsWith('/inventory.db') || e.entryName.toLowerCase().endsWith('.db')));
    const onSiteEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'inventory-on-site.json' || e.entryName.toLowerCase().endsWith('/inventory-on-site.json') || e.entryName.toLowerCase().endsWith('.json')));
    const offSiteEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'inventory-off-site.csv' || e.entryName.toLowerCase().endsWith('/inventory-off-site.csv') || e.entryName.toLowerCase().endsWith('.csv')));

    if (dbEntry) {
      const tempDbPath = path.join(BACKUPS_DIR, `temp_import_zip_${Date.now()}.db`);
      fs.writeFileSync(tempDbPath, dbEntry.getData());
      try {
        if (isFullZipRestore) {
          db.close();
          const dbPath = getDatabasePath();
          const walPath = `${dbPath}-wal`;
          const shmPath = `${dbPath}-shm`;
          if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
          if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
          fs.copyFileSync(tempDbPath, dbPath);
          initDatabase();
          state = await loadState();
          actionsDesc.push('All SQLite Database Tables');
        } else {
          selectiveRestoreFromDb(tempDbPath, explicitTables);
          state = await loadState();
          actionsDesc.push('Selected Database Tables');
        }
      } catch (err) {
        console.error('Failed to restore SQLite DB from ZIP in import-zip:', err);
      } finally {
        if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
      }
    } else if (onSiteEntry) {
      const text = onSiteEntry.getData().toString('utf8');
      try {
        const parsed = JSON.parse(text);
        if (parsed) {
          restoreFromJsonData(parsed, isFullZipRestore ? ['full'] : explicitTables);
          actionsDesc.push('JSON Inventory Tables');
        }
      } catch (e) {
        console.error('Failed to parse on-site JSON in ZIP import-zip:', e);
      }
    }

    // Parse Off-site inventory
    if (offSiteEntry && restoreOffSite) {
      const csvText = offSiteEntry.getData().toString('utf8');
      const lines = csvText.split(/\r?\n/).filter(line => line.trim());
      if (lines.length > 0) {
        const newEntries = [];
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i];
          // Handle simple CSV parse with potential quotes around columns
          let cols: string[] = [];
          let currentField = '';
          let inQuotes = false;
          for (let charIndex = 0; charIndex < line.length; charIndex++) {
            const char = line[charIndex];
            if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              cols.push(currentField);
              currentField = '';
            } else {
              currentField += char;
            }
          }
          cols.push(currentField);

          if (cols.length >= 2) {
            const isNewLayout = cols.length >= 12 || (lines[0] && lines[0].toLowerCase().includes('location') && lines[0].toLowerCase().includes('pallet'));
            
            const serial = cols[0] || '0';
            const cuts = cols[1] || '';
            const packDate = cols[2] || '';
            const lot = cols[3] || '';
            const pieces = parseInt(cols[4]) || 0;
            const netWeight = parseFloat(cols[5]) || 0;
            const mwOrderNumber = cols[6] || '';
            const box = cols[7] || '';
            
            let notes = '';
            let colors = '';
            let currentLocation = '';
            let locationName = '';
            
            if (isNewLayout) {
              locationName = cols[8] || '';
              currentLocation = cols[9] || '';
              notes = cols[10] || '';
              colors = cols[11] || '';
            } else {
              // Old layout: Serial,cuts,Pack Date,Lot,# Pieces,Net... move to,Current,Notes
              currentLocation = cols[9] || '';
              notes = cols[10] || '';
            }
            
            // Map locationName to a storageLocationId if matching catalog locations
            let storageLocationId = undefined;
            if (locationName) {
              const matchedLocName = locationName.trim().toLowerCase();
              const foundLoc = (state.locations || []).find(l => l.name.trim().toLowerCase() === matchedLocName);
              if (foundLoc) {
                storageLocationId = foundLoc.id;
              }
            }

            newEntries.push({
              id: crypto.randomUUID(),
              serial,
              cuts,
              packDate,
              lot,
              pieces,
              netWeight,
              mwOrderNumber,
              box,
              location: locationName,
              pallet: currentLocation,
              currentLocation: currentLocation,
              notes,
              storageLocationId
            });
          }
        }
        state.offSiteEntries = newEntries;
        actionsDesc.push('Off-Site Storage (CSV)');
      }
    }

    // Unzip images folder
    if (restoreImages) {
      let imageCount = 0;
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const validImgExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
      zipEntries.forEach(entry => {
        if (!entry.isDirectory) {
          const entryLower = entry.entryName.toLowerCase().replace(/\\/g, '/');
          const fname = path.basename(entry.entryName.replace(/\\/g, '/'));
          const ext = path.extname(fname).toLowerCase();
          if (fname && (validImgExts.includes(ext) || entryLower.includes('images/') || entryLower.includes('photos/') || entryLower.includes('uploads/'))) {
            if (validImgExts.includes(ext)) {
              const destPath = path.join(UPLOADS_DIR, fname);
              fs.writeFileSync(destPath, entry.getData());
              imageCount++;
            }
          }
        }
      });
      if (imageCount > 0) {
        actionsDesc.push(`${imageCount} Photos`);
      }
    }

    // Restore config.json if present
    const configEntry = zipEntries.find(e => !e.isDirectory && (e.entryName === 'config.json' || e.entryName.toLowerCase().endsWith('/config.json')));
    if (configEntry) {
      try {
        const configJson = JSON.parse(configEntry.getData().toString('utf8'));
        restoreConfigObject(configJson);
        actionsDesc.push('Configuration Settings');
      } catch (cfgErr) {
        console.error('Failed to parse config.json in import-zip:', cfgErr);
      }
    }

    // Add back to history log
    const zipClientMeta = extractClientInfoFromReq(req);
    state.history = [
      {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        description: `Imported comprehensive database ZIP with categories: ${actionsDesc.join(', ') || 'None'}`,
        targetId: 'system-restore',
        user: extractUserFromReq(req),
        clientDevice: zipClientMeta.clientDevice,
        clientInfo: zipClientMeta.clientInfo
      },
      ...(state.history || [])
    ].slice(0, 100);

    await saveState(state);
    notifyInventoryUpdate();

    res.json({ success: true, message: `Successfully restored: ${actionsDesc.join(', ') || 'no segments'}` });
  } catch (err: any) {
    console.error('Import ZIP backup error:', err);
    res.status(500).json({ error: `Failed to restore ZIP: ${err.message}` });
  }
});

app.post('/api/backups/upload-image', async (req: any, res) => {
  try {
    const { filename, base64 } = req.body;
    if (!filename || !base64) {
      return res.status(400).json({ error: 'Missing filename or base64 data.' });
    }

    // Safety check for filename to prevent directory traversal
    const safeFilename = path.basename(filename);
    if (!safeFilename || safeFilename === '.' || safeFilename === '..') {
      return res.status(400).json({ error: 'Invalid filename.' });
    }

    // Ensure it has an image extension
    const ext = path.extname(safeFilename).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'].includes(ext)) {
      return res.status(400).json({ error: 'Only image files are allowed.' });
    }

    let base64Data = base64;
    if (base64.startsWith('data:')) {
      const commaIdx = base64.indexOf(',');
      if (commaIdx !== -1) {
        base64Data = base64.substring(commaIdx + 1);
      }
    }

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    const destPath = path.join(UPLOADS_DIR, safeFilename);
    fs.writeFileSync(destPath, Buffer.from(base64Data, 'base64'));

    res.json({ success: true, message: `Uploaded ${safeFilename}` });
  } catch (err: any) {
    console.error('Failed to upload image during ZIP restore:', err);
    res.status(500).json({ error: `Image restoration failed: ${err.message}` });
  }
});

app.post('/api/backups/upload-images-batch', async (req: any, res) => {
  try {
    const { images } = req.body;
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'Missing images array.' });
    }

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    const validExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
    let savedCount = 0;

    for (const item of images) {
      const { filename, base64 } = item;
      if (!filename || !base64) continue;
      const safeFilename = path.basename(filename);
      if (!safeFilename || safeFilename === '.' || safeFilename === '..') continue;
      const ext = path.extname(safeFilename).toLowerCase();
      if (!validExts.includes(ext)) continue;

      let base64Data = base64;
      if (base64.startsWith('data:')) {
        const commaIdx = base64.indexOf(',');
        if (commaIdx !== -1) {
          base64Data = base64.substring(commaIdx + 1);
        }
      }

      const destPath = path.join(UPLOADS_DIR, safeFilename);
      fs.writeFileSync(destPath, Buffer.from(base64Data, 'base64'));
      savedCount++;
    }

    res.json({ success: true, count: savedCount });
  } catch (err: any) {
    console.error('Failed to upload image batch during restore:', err);
    res.status(500).json({ error: `Image batch upload failed: ${err.message}` });
  }
});

const activeChunkUploads: { [uploadId: string]: { filename: string; tempPath: string; receivedChunks: Set<number>; totalChunks: number; lastActive: number } } = {};

// Auto-cleanup stale chunk uploads after 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const uploadId of Object.keys(activeChunkUploads)) {
    const entry = activeChunkUploads[uploadId];
    if (now - entry.lastActive > 10 * 60 * 1000) {
      if (fs.existsSync(entry.tempPath)) {
        try { fs.unlinkSync(entry.tempPath); } catch (e) {}
      }
      delete activeChunkUploads[uploadId];
    }
  }
}, 60 * 1000);

app.post('/api/backups/upload-chunk', async (req: any, res) => {
  try {
    const { uploadId, chunkIndex, totalChunks, filename, base64 } = req.body;
    if (!uploadId || chunkIndex === undefined || !totalChunks || !filename || !base64) {
      return res.status(400).json({ error: 'Missing chunk upload parameters.' });
    }

    const safeFilename = path.basename(filename);
    if (!safeFilename || safeFilename === '.' || safeFilename === '..') {
      return res.status(400).json({ error: 'Invalid filename.' });
    }

    const ext = path.extname(safeFilename).toLowerCase();
    if (!['.db', '.json', '.csv', '.zip'].includes(ext)) {
      return res.status(400).json({ error: 'Only .db, .json, .csv, and .zip files are allowed.' });
    }

    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }

    let uploadEntry = activeChunkUploads[uploadId];
    if (!uploadEntry) {
      const tempPath = path.join(BACKUPS_DIR, `temp_chunk_${uploadId}_${Date.now()}.tmp`);
      uploadEntry = {
        filename: safeFilename,
        tempPath,
        receivedChunks: new Set<number>(),
        totalChunks,
        lastActive: Date.now()
      };
      activeChunkUploads[uploadId] = uploadEntry;
    }

    let base64Data = base64;
    if (base64.startsWith('data:')) {
      const commaIdx = base64.indexOf(',');
      if (commaIdx !== -1) base64Data = base64.substring(commaIdx + 1);
    }

    const buffer = Buffer.from(base64Data, 'base64');
    fs.appendFileSync(uploadEntry.tempPath, buffer);
    uploadEntry.receivedChunks.add(chunkIndex);
    uploadEntry.lastActive = Date.now();

    if (uploadEntry.receivedChunks.size >= totalChunks || chunkIndex === totalChunks - 1) {
      let targetFilename = uploadEntry.filename;
      let filepath = path.join(BACKUPS_DIR, targetFilename);
      if (fs.existsSync(filepath)) {
        const baseName = path.basename(uploadEntry.filename, ext);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
        targetFilename = `${baseName}_${timestamp}${ext}`;
        filepath = path.join(BACKUPS_DIR, targetFilename);
      }

      fs.renameSync(uploadEntry.tempPath, filepath);
      delete activeChunkUploads[uploadId];

      return res.json({ success: true, completed: true, filename: targetFilename });
    }

    res.json({ success: true, completed: false, chunkIndex });
  } catch (err: any) {
    console.error('Chunk upload error:', err);
    res.status(500).json({ error: `Failed to process chunk: ${err.message}` });
  }
});

// ---------------- SERVER-SENT EVENTS REAL-TIME SYNC ----------------

interface ActiveClient {
  id: string;
  userName: string;
  userId?: string;
  userRole?: string;
  sessionId?: string;
  device: string;
  browser: string;
  clientDevice?: string; // 'Desktop Browser' | 'Mobile Browser' | 'HA Companion App' | 'Standalone PWA'
  clientInfo?: string;
  deviceId?: string;
  deviceName?: string;
  isPwa?: boolean;
  ip: string;
  connectedAt: number;
  lastActive: number;
  zone?: 'onsite' | 'offsite';
  currentView?: string;
  res?: any;
}

const activeClients = new Map<string, ActiveClient>();
let currentVersion = 1;

function isDeviceAuthorized(deviceId?: string): boolean {
  if (!deviceId || !db) return true;
  try {
    const dev = db.prepare('SELECT status FROM pwa_devices WHERE id = ?').get(deviceId);
    if (dev && dev.status === 'revoked') {
      return false;
    }
  } catch (e) {}
  return true;
}

function trackOrRegisterDevice(params: {
  deviceId?: string;
  deviceName?: string;
  operator?: string;
  userId?: string;
  clientDevice?: string;
  clientInfo?: string;
  userAgent?: string;
  ip?: string;
  isPwa?: boolean;
}): { authorized: boolean; device?: any } {
  if (!params.deviceId || !db) return { authorized: true };
  try {
    const existing = db.prepare('SELECT * FROM pwa_devices WHERE id = ?').get(params.deviceId);
    const now = new Date().toISOString();
    if (existing) {
      if (existing.status === 'revoked') {
        return { authorized: false, device: existing };
      }
      const cleanName = params.deviceName && params.deviceName !== 'Unnamed Device' && params.deviceName.trim() ? params.deviceName.trim() : existing.name;
      // Do not allow unauthenticated heartbeats to overwrite operator on a device already owned by an app_users account
      const canUpdateOperator = !existing.userId || Boolean(params.userId);
      const cleanOp = canUpdateOperator && params.operator && params.operator.trim() && params.operator.trim() !== 'User' && params.operator.trim() !== 'Home Assistant'
        ? params.operator.trim()
        : existing.operator;
      const isPwaVal = params.isPwa !== undefined ? (params.isPwa ? 1 : 0) : existing.isPwa;
      const resolvedUserId = existing.userId || params.userId || null;

      db.prepare(`
        UPDATE pwa_devices 
        SET lastSeen = ?, 
            lastIp = COALESCE(?, lastIp),
            name = ?,
            operator = ?,
            userId = COALESCE(userId, ?),
            clientDevice = COALESCE(?, clientDevice),
            clientInfo = COALESCE(?, clientInfo),
            userAgent = COALESCE(?, userAgent),
            isPwa = ?
        WHERE id = ?
      `).run(
        now,
        params.ip || null,
        cleanName,
        cleanOp,
        params.userId || null,
        params.clientDevice || null,
        params.clientInfo || null,
        params.userAgent || null,
        isPwaVal,
        params.deviceId
      );
      const resolvedAutoUpdateCache = existing.autoUpdateCache === undefined || existing.autoUpdateCache === null ? true : Boolean(existing.autoUpdateCache);
      return { authorized: true, device: { ...existing, lastSeen: now, name: cleanName, operator: cleanOp, userId: resolvedUserId, autoUpdateCache: resolvedAutoUpdateCache } };
    } else {
      const newDevice = {
        id: params.deviceId,
        name: params.deviceName && params.deviceName.trim() ? params.deviceName.trim() : (params.isPwa ? 'Standalone PWA' : 'Web Device'),
        operator: params.operator && params.operator.trim() !== 'User' && params.operator.trim() !== 'Home Assistant' ? params.operator.trim() : null,
        userId: params.userId || null,
        deviceType: params.clientDevice || (params.isPwa ? 'Standalone PWA' : 'Web Browser'),
        clientDevice: params.clientDevice || (params.isPwa ? 'Standalone PWA' : 'Desktop Browser'),
        clientInfo: params.clientInfo || null,
        isPwa: params.isPwa ? 1 : 0,
        firstSeen: now,
        lastSeen: now,
        lastIp: params.ip || null,
        userAgent: params.userAgent || null,
        status: 'authorized',
        autoUpdateCache: 1,
        notes: null
      };
      db.prepare(`
        INSERT INTO pwa_devices (id, name, operator, userId, deviceType, clientDevice, clientInfo, isPwa, firstSeen, lastSeen, lastIp, userAgent, status, autoUpdateCache, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        newDevice.id, newDevice.name, newDevice.operator, newDevice.userId, newDevice.deviceType,
        newDevice.clientDevice, newDevice.clientInfo, newDevice.isPwa,
        newDevice.firstSeen, newDevice.lastSeen, newDevice.lastIp, newDevice.userAgent,
        newDevice.status, newDevice.autoUpdateCache, newDevice.notes
      );
      return { authorized: true, device: { ...newDevice, autoUpdateCache: true } };
    }
  } catch (err) {
    console.error('Error tracking device in SQLite:', err);
    return { authorized: true };
  }
}

function getZoneForView(view?: string): 'onsite' | 'offsite' {
  if (view === 'offsite' || view === 'butcher_records' || view === 'traceability') {
    return 'offsite';
  }
  return 'onsite';
}

function parseUserAgentInfo(
  userAgent?: string,
  clientDeviceHeader?: string,
  clientInfoHeader?: string
): { device: string; browser: string; clientDevice: string; clientInfo: string } {
  const ua = userAgent || '';

  // 1. Determine clientDevice category ('Desktop Browser', 'Mobile Browser', 'HA Companion App', 'Standalone PWA')
  let clientDevice = 'Desktop Browser';
  const isCompanion =
    /Home\s*Assistant|HomeAssistant|io\.robbie\.HomeAssistant|io\.homeassistant\.companion/i.test(ua) ||
    clientDeviceHeader === 'HA Companion App' ||
    clientDeviceHeader?.toLowerCase().includes('companion');

  const isStandalone =
    clientDeviceHeader === 'Standalone PWA' ||
    clientDeviceHeader?.toLowerCase().includes('pwa') ||
    clientDeviceHeader?.toLowerCase().includes('standalone');

  const isMobile = !isCompanion && (
    /iPhone|iPad|iPod|Android.*Mobile|Mobile.*Android|webOS|BlackBerry|IEMobile|Opera Mini|Windows Phone/i.test(ua) ||
    /Android|iPhone|iPad|iPod/i.test(ua) ||
    clientDeviceHeader === 'Mobile Browser' ||
    clientDeviceHeader?.toLowerCase().includes('mobile')
  );

  if (isCompanion) {
    clientDevice = 'HA Companion App';
  } else if (isStandalone) {
    clientDevice = 'Standalone PWA';
  } else if (isMobile) {
    clientDevice = 'Mobile Browser';
  } else {
    clientDevice = 'Desktop Browser';
  }

  // 2. Specific device / platform name
  let device = 'Desktop';
  if (isCompanion) {
    if (/iPhone|iPad|iOS/i.test(ua)) device = 'Home Assistant App (iOS)';
    else if (/Android/i.test(ua)) device = 'Home Assistant App (Android)';
    else device = 'Home Assistant Companion App';
  } else if (/iPhone/i.test(ua)) {
    device = 'iPhone';
  } else if (/iPad/i.test(ua)) {
    device = 'iPad';
  } else if (/Android/i.test(ua)) {
    device = 'Android Device';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    device = 'Mac';
  } else if (/Windows NT/i.test(ua)) {
    device = 'Windows PC';
  } else if (/CrOS/i.test(ua)) {
    device = 'Chromebook';
  } else if (/Linux/i.test(ua)) {
    device = 'Linux Workstation';
  }

  // 3. Browser name
  let browser = 'Browser';
  if (isCompanion) {
    browser = 'HA Companion';
  } else if (/Edg\//i.test(ua)) {
    browser = 'Microsoft Edge';
  } else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) {
    browser = 'Google Chrome';
  } else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) {
    browser = 'Apple Safari';
  } else if (/Firefox\//i.test(ua)) {
    browser = 'Mozilla Firefox';
  }

  // 4. Construct comprehensive clientInfo
  let clientInfo = clientInfoHeader;
  if (!clientInfo) {
    if (isCompanion) {
      const os = /iPhone|iPad|iOS/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : 'Mobile';
      clientInfo = `HA Companion App (${os})`;
    } else if (isStandalone) {
      clientInfo = `Standalone PWA (${browser} / ${device})`;
    } else if (isMobile) {
      clientInfo = `Mobile Browser (${browser} / ${device})`;
    } else {
      clientInfo = `Desktop Browser (${browser} / ${device})`;
    }
  }

  return { device, browser, clientDevice, clientInfo };
}

function cleanStaleClients(): boolean {
  const initialCount = activeClients.size;
  const now = Date.now();
  for (const [id, client] of activeClients.entries()) {
    const isSocketAlive = client.res && !client.res.writableEnded && !client.res.destroyed && !client.res.socket?.destroyed;
    if (client.res && !isSocketAlive) {
      client.res = undefined;
    }
    
    // Prune if client has had no heartbeat/activity for 20 seconds, or 15 seconds without socket
    const timeSinceActive = now - client.lastActive;
    if (timeSinceActive > 20000 || (timeSinceActive > 15000 && !isSocketAlive)) {
      if (client.res) {
        try {
          client.res.end();
        } catch (e) {}
        client.res = undefined;
      }
      activeClients.delete(id);
    }
  }
  return activeClients.size !== initialCount;
}

function registerOrTouchClient(
    clientId: string,
  options?: {
    userName?: string;
    userId?: string;
    userRole?: string;
    sessionId?: string;
    userAgent?: string;
    clientDevice?: string;
    clientInfo?: string;
    deviceId?: string;
    deviceName?: string;
    isPwa?: boolean;
    ip?: string;
    zone?: 'onsite' | 'offsite';
    currentView?: string;
    res?: any;
  }
): ActiveClient {
  const now = Date.now();
  let client = activeClients.get(clientId);
  const { device, browser, clientDevice, clientInfo } = parseUserAgentInfo(
    options?.userAgent,
    options?.clientDevice,
    options?.clientInfo
  );

  let zone = options?.zone;
  if (!zone && options?.currentView) {
    zone = getZoneForView(options.currentView);
  }

  const effectiveDevice = options?.deviceName || device;

  if (!client) {
    client = {
      id: clientId,
      userName: options?.userName || 'Home Assistant',
      userId: options?.userId,
      userRole: options?.userRole,
      sessionId: options?.sessionId,
      device: effectiveDevice,
      browser,
      clientDevice,
      clientInfo,
      deviceId: options?.deviceId,
      deviceName: options?.deviceName,
      isPwa: options?.isPwa,
      ip: options?.ip || '',
      connectedAt: now,
      lastActive: now,
      zone: zone || 'onsite',
      currentView: options?.currentView || 'product',
      res: options?.res
    };
    activeClients.set(clientId, client);
  } else {
    client.lastActive = now;
    if (options?.userId !== undefined) client.userId = options.userId;
    if (options?.userRole !== undefined) client.userRole = options.userRole;
    if (options?.sessionId !== undefined) client.sessionId = options.sessionId;
    if (options?.userName && (client.userName === 'User' || client.userName === 'Home Assistant' || (options.userName !== 'User' && options.userName !== 'Home Assistant'))) {
      client.userName = options.userName;
    }
    if (options?.deviceId) {
      client.deviceId = options.deviceId;
    }
    if (options?.deviceName) {
      client.deviceName = options.deviceName;
      client.device = options.deviceName;
    }
    if (options?.isPwa !== undefined) {
      client.isPwa = options.isPwa;
    }
    if (zone) {
      client.zone = zone;
    }
    if (options?.currentView) {
      client.currentView = options.currentView;
      if (!options?.zone) {
        client.zone = getZoneForView(options.currentView);
      }
    }
    if (options?.userAgent || options?.clientDevice || options?.clientInfo) {
      if (!options?.deviceName) client.device = device;
      client.browser = browser;
      client.clientDevice = clientDevice;
      client.clientInfo = clientInfo;
    }
    if (options?.ip) {
      client.ip = options.ip;
    }
    if (options?.res) {
      if (client.res && client.res !== options.res) {
        try {
          client.res.end();
        } catch (e) {}
      }
      client.res = options.res;
    }
  }

  // Auto-record / touch persistent device registry
  if (options?.deviceId) {
    trackOrRegisterDevice({
      deviceId: options.deviceId,
      deviceName: options.deviceName || effectiveDevice,
      operator: options.userName,
      clientDevice,
      clientInfo,
      userAgent: options.userAgent,
      ip: options.ip,
      isPwa: options.isPwa || clientDevice === 'Standalone PWA'
    });
  }

  // Also touch any single-user or forced-multi locks held by this client
  const scopesList: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
  for (const s of scopesList) {
    if (singleUserLocks[s]?.clientId === clientId) {
      singleUserLocks[s]!.lastActiveAt = now;
    }
    if (forcedMultiStates[s]?.setByClientId === clientId) {
      forcedMultiStates[s]!.lastActiveAt = now;
    }
  }

  return client;
}

function getConnectedClientsSummary() {
  cleanStaleClients();
  return Array.from(activeClients.values()).map(c => ({
    id: c.id,
    userName: c.userName || 'Home Assistant',
    device: c.deviceName || c.device || 'Desktop',
    browser: c.browser || 'Browser',
    clientDevice: c.clientDevice || (c.device?.includes('Home Assistant') ? 'HA Companion App' : (c.device?.includes('iPhone') || c.device?.includes('Android') || c.device?.includes('iPad') ? 'Mobile Browser' : 'Desktop Browser')),
    clientInfo: c.clientInfo || `${c.device} (${c.browser})`,
    deviceId: c.deviceId,
    deviceName: c.deviceName,
    isPwa: c.isPwa,
    ip: c.ip || '',
    connectedAt: c.connectedAt,
    lastActive: c.lastActive,
    zone: c.zone || 'onsite',
    currentView: c.currentView || (c.zone === 'offsite' ? 'offsite' : 'product')
  }));
}

function getActiveClientCount(): number {
  cleanStaleClients();
  return activeClients.size;
}

function getZoneClientCounts(): { total: number; onsite: number; offsite: number } {
  cleanStaleClients();
  let onsite = 0;
  let offsite = 0;
  for (const client of activeClients.values()) {
    if (client.zone === 'offsite') {
      offsite++;
    } else {
      onsite++;
    }
  }
  return { total: activeClients.size, onsite, offsite };
}

function notifyInventoryUpdate(excludeClientId?: string) {
  currentVersion++;
  if (excludeClientId) {
    const client = activeClients.get(excludeClientId);
    if (client) {
      client.lastActive = Date.now();
    }
  }
  const message = JSON.stringify({
    type: 'update',
    version: currentVersion,
    sourceClientId: excludeClientId
  });
  cleanStaleClients();
  for (const client of activeClients.values()) {
    if (excludeClientId && client.id === excludeClientId) {
      continue;
    }
    if (client.res && !client.res.writableEnded && !client.res.destroyed && !client.res.socket?.destroyed) {
      try {
        client.res.write(`data: ${message}\n\n`);
        if (typeof client.res.flush === 'function') {
          client.res.flush();
        }
      } catch (err) {
        client.res = undefined;
      }
    }
  }
}

function notifyInventoryEditing(excludeClientId?: string) {
  if (excludeClientId) {
    const client = activeClients.get(excludeClientId);
    if (client) {
      client.lastActive = Date.now();
    }
  }
  const message = JSON.stringify({ type: 'editing', sourceClientId: excludeClientId });
  cleanStaleClients();
  for (const client of activeClients.values()) {
    if (client.id === excludeClientId) {
      continue;
    }
    if (client.res && !client.res.writableEnded && !client.res.destroyed && !client.res.socket?.destroyed) {
      try {
        client.res.write(`data: ${message}\n\n`);
        if (typeof client.res.flush === 'function') {
          client.res.flush();
        }
      } catch (err) {
        client.res = undefined;
      }
    }
  }
}

interface SingleUserLock {
  clientId: string;
  holderName: string;
  acquiredAt: number;
  lastActiveAt: number;
  scope: 'all' | 'onsite' | 'offsite';
  breakInRequest?: {
    requestedByClientId: string;
    requestedByName: string;
    requestedAt: number;
  } | null;
}

interface ForcedMultiState {
  enabled: boolean;
  setByClientId: string;
  setByName: string;
  activatedAt: number;
  lastActiveAt: number;
  scope: 'all' | 'onsite' | 'offsite';
}

const singleUserLocks: Record<'all' | 'onsite' | 'offsite', SingleUserLock | null> = {
  all: null,
  onsite: null,
  offsite: null
};

const forcedMultiStates: Record<'all' | 'onsite' | 'offsite', ForcedMultiState | null> = {
  all: null,
  onsite: null,
  offsite: null
};

function getActiveSingleUserLockForScope(scope: 'all' | 'onsite' | 'offsite'): SingleUserLock | null {
  if (singleUserLocks.all) return singleUserLocks.all;
  if (scope === 'all') return singleUserLocks.onsite || singleUserLocks.offsite || null;
  return singleUserLocks[scope] || null;
}

function getActiveForcedMultiForScope(scope: 'all' | 'onsite' | 'offsite'): ForcedMultiState | null {
  if (forcedMultiStates.all) return forcedMultiStates.all;
  if (scope === 'all') return forcedMultiStates.onsite || forcedMultiStates.offsite || null;
  return forcedMultiStates[scope] || null;
}

function broadcastLockAndModeChange() {
  broadcastSSE({
    type: 'single_user_lock_changed',
    locks: { ...singleUserLocks },
    lock: singleUserLocks.all || singleUserLocks.onsite || singleUserLocks.offsite || null,
    forcedMultis: { ...forcedMultiStates },
    forcedMulti: forcedMultiStates.all || forcedMultiStates.onsite || forcedMultiStates.offsite || null
  });
}

function checkForcedMultiStaleness(): boolean {
  forcedMultiStates.all = null;
  forcedMultiStates.onsite = null;
  forcedMultiStates.offsite = null;
  return false;
}

function broadcastSSE(data: any, excludeClientId?: string) {
  cleanStaleClients();
  const payload = (typeof data === 'object' && data !== null)
    ? { appVersion: APP_VERSION, ...data }
    : data;
  const message = JSON.stringify(payload);
  for (const client of activeClients.values()) {
    if (!excludeClientId || client.id !== excludeClientId) {
      if (client.res && !client.res.writableEnded && !client.res.destroyed && !client.res.socket?.destroyed) {
        try {
          client.res.write(`data: ${message}\n\n`);
          if (typeof client.res.flush === 'function') {
            client.res.flush();
          }
        } catch (err) {
          client.res = undefined;
        }
      }
    }
  }
}

function isClientConnected(clientId: string): boolean {
  cleanStaleClients();
  return activeClients.has(clientId);
}

function checkSingleUserLockStaleness(): boolean {
  cleanStaleClients();
  let changed = false;
  const scopes: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
  const now = Date.now();

  for (const scope of scopes) {
    const lock = singleUserLocks[scope];
    if (lock) {
      const isHolderConnected = activeClients.has(lock.clientId);
      const inactiveDuration = now - lock.lastActiveAt;

      // 1. Auto-release if the lock holder is no longer connected in active clients and inactive for > 20s
      if (!isHolderConnected && inactiveDuration > 20000) {
        console.log(`Single-User lock (${scope}) for "${lock.holderName}" auto-released because lock owner is no longer connected.`);
        singleUserLocks[scope] = null;
        changed = true;
      }
      // 2. Auto-expire lock if holder has been inactive for over 60 seconds (no heartbeats or actions)
      else if (inactiveDuration > 60 * 1000) {
        console.log(`Single-User lock (${scope}) for "${lock.holderName}" auto-expired due to 60s inactivity.`);
        singleUserLocks[scope] = null;
        changed = true;
      }
    }
  }

  if (changed) {
    broadcastLockAndModeChange();
  }
  return changed;
}

app.get('/api/single-user/status', (req, res) => {
  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();
  const zone = ((req.query.zone as string) || (req.query.clientZone as string) || (req.headers['x-client-zone'] as string) || 'onsite') as 'onsite' | 'offsite';
  const lock = getActiveSingleUserLockForScope(zone);
  const forcedMulti = getActiveForcedMultiForScope(zone);
  res.json({ lock, locks: { ...singleUserLocks }, forcedMulti, forcedMultis: { ...forcedMultiStates } });
});

app.get('/api/operating-mode/status', (req, res) => {
  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();
  const zone = ((req.query.zone as string) || (req.query.clientZone as string) || (req.headers['x-client-zone'] as string) || 'onsite') as 'onsite' | 'offsite';
  const lock = getActiveSingleUserLockForScope(zone);
  res.json({
    operatingMode: lock ? 'single' : 'auto',
    lock,
    locks: { ...singleUserLocks },
    forcedMulti: null,
    forcedMultis: { ...forcedMultiStates }
  });
});

app.post('/api/operating-mode/set', requireEditAuth, (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const userName = extractUserFromReq(req);
  const zone = ((req.headers['x-client-zone'] as string) || req.body.zone || req.body.scope || 'onsite') as 'onsite' | 'offsite' | 'all';
  const { mode } = req.body || {};

  if (clientId) {
    registerOrTouchClient(clientId, { userName, zone: zone === 'all' ? 'onsite' : zone });
  }
  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();

  // If auto or legacy multi: release all single user locks and forced multi states held by this client across all scopes
  if (mode === 'auto' || mode === 'multi') {
    const scopesList: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
    for (const s of scopesList) {
      if (singleUserLocks[s]?.clientId === clientId) {
        singleUserLocks[s] = null;
      }
      forcedMultiStates[s] = null;
    }

    broadcastSSE({
      type: 'operating_mode_changed',
      mode: 'auto',
      scope: zone,
      forcedMultis: { ...forcedMultiStates },
      forcedMulti: null,
      locks: { ...singleUserLocks },
      lock: getActiveSingleUserLockForScope(zone === 'all' ? 'onsite' : zone)
    });
    return res.json({
      success: true,
      mode: 'auto',
      scope: zone,
      forcedMulti: null,
      forcedMultis: { ...forcedMultiStates },
      locks: { ...singleUserLocks },
      lock: getActiveSingleUserLockForScope(zone === 'all' ? 'onsite' : zone)
    });
  }

  const activeLock = getActiveSingleUserLockForScope(zone === 'all' ? 'onsite' : zone);
  res.json({
    success: true,
    mode: activeLock ? 'single' : 'auto',
    forcedMulti: null,
    forcedMultis: { ...forcedMultiStates },
    lock: activeLock,
    locks: { ...singleUserLocks }
  });
});

app.post('/api/single-user/claim', requireEditAuth, (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const userName = extractUserFromReq(req);
  const clientZone = ((req.headers['x-client-zone'] as string) || 'onsite') as 'onsite' | 'offsite';
  const scope: 'all' | 'onsite' | 'offsite' = req.body.scope || (clientZone === 'offsite' ? 'offsite' : 'onsite');

  if (!clientId) {
    return res.status(400).json({ error: 'Client ID is required.' });
  }

  registerOrTouchClient(clientId, { userName, zone: scope === 'all' ? clientZone : scope });
  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();

  // Clear forced multi state for this scope if held by this client
  if (scope === 'all') {
    forcedMultiStates.all = null;
    forcedMultiStates.onsite = null;
    forcedMultiStates.offsite = null;
  } else {
    forcedMultiStates[scope] = null;
  }

  // Check conflicts
  if (scope === 'all') {
    // If ANY scope has an active lock held by someone else who is connected
    const conflictingLock = [singleUserLocks.all, singleUserLocks.onsite, singleUserLocks.offsite].find(
      l => l && l.clientId !== clientId && isClientConnected(l.clientId)
    );
    if (conflictingLock) {
      return res.status(409).json({
        success: false,
        lock: conflictingLock,
        locks: { ...singleUserLocks },
        message: `Single-User Mode is currently locked by ${conflictingLock.holderName} (${conflictingLock.scope || 'global'}).`
      });
    }
    // Claim global lock and clear scoped locks
    singleUserLocks.all = {
      clientId,
      holderName: userName,
      acquiredAt: Date.now(),
      lastActiveAt: Date.now(),
      scope: 'all',
      breakInRequest: null
    };
    if (singleUserLocks.onsite?.clientId === clientId) singleUserLocks.onsite = null;
    if (singleUserLocks.offsite?.clientId === clientId) singleUserLocks.offsite = null;
  } else {
    // Scope is 'onsite' or 'offsite'
    // Check if global lock is held by someone else
    if (singleUserLocks.all && singleUserLocks.all.clientId !== clientId && isClientConnected(singleUserLocks.all.clientId)) {
      return res.status(409).json({
        success: false,
        lock: singleUserLocks.all,
        locks: { ...singleUserLocks },
        message: `Single-User Mode is globally locked by ${singleUserLocks.all.holderName}.`
      });
    }
    // Check if THIS specific zone is held by someone else
    const zoneLock = singleUserLocks[scope];
    if (zoneLock && zoneLock.clientId !== clientId && isClientConnected(zoneLock.clientId)) {
      return res.status(409).json({
        success: false,
        lock: zoneLock,
        locks: { ...singleUserLocks },
        message: `Single-User Mode for ${scope === 'offsite' ? 'Off-Site' : 'On-Site'} is locked by ${zoneLock.holderName}.`
      });
    }

    // Set lock for this zone
    singleUserLocks[scope] = {
      clientId,
      holderName: userName,
      acquiredAt: Date.now(),
      lastActiveAt: Date.now(),
      scope,
      breakInRequest: null
    };
  }

  const resultLock = singleUserLocks[scope];
  broadcastSSE({
    type: 'single_user_lock_changed',
    locks: { ...singleUserLocks },
    lock: resultLock,
    forcedMultis: { ...forcedMultiStates },
    forcedMulti: null
  });
  broadcastSSE({
    type: 'operating_mode_changed',
    mode: 'single',
    scope,
    locks: { ...singleUserLocks },
    lock: resultLock,
    forcedMultis: { ...forcedMultiStates },
    forcedMulti: null
  });
  res.json({
    success: true,
    lock: resultLock,
    locks: { ...singleUserLocks },
    forcedMulti: null,
    forcedMultis: { ...forcedMultiStates }
  });
});

app.post('/api/single-user/heartbeat', (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const clientZone = ((req.headers['x-client-zone'] as string) || req.body.zone || 'onsite') as 'onsite' | 'offsite';

  if (clientId) {
    registerOrTouchClient(clientId, { zone: clientZone });
  }
  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();

  const scopes: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
  for (const s of scopes) {
    if (singleUserLocks[s]?.clientId === clientId) {
      singleUserLocks[s]!.lastActiveAt = Date.now();
    }
    if (forcedMultiStates[s]?.setByClientId === clientId) {
      forcedMultiStates[s]!.lastActiveAt = Date.now();
    }
  }

  res.json({
    success: true,
    lock: getActiveSingleUserLockForScope(clientZone),
    locks: { ...singleUserLocks },
    forcedMulti: getActiveForcedMultiForScope(clientZone),
    forcedMultis: { ...forcedMultiStates }
  });
});

app.post('/api/single-user/release', (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const clientZone = ((req.headers['x-client-zone'] as string) || req.body.zone || req.body.scope || 'onsite') as 'onsite' | 'offsite' | 'all';

  let changed = false;
  const scopesList: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
  for (const s of scopesList) {
    if (singleUserLocks[s]?.clientId === clientId) {
      singleUserLocks[s] = null;
      changed = true;
    }
  }

  if (changed) {
    broadcastLockAndModeChange();
  }

  res.json({
    success: true,
    locks: { ...singleUserLocks },
    lock: getActiveSingleUserLockForScope(clientZone === 'all' ? 'onsite' : clientZone),
    forcedMultis: { ...forcedMultiStates },
    forcedMulti: getActiveForcedMultiForScope(clientZone === 'all' ? 'onsite' : clientZone)
  });
});

app.post('/api/single-user/force-release', requireEditAuth, (req, res) => {
  singleUserLocks.all = null;
  singleUserLocks.onsite = null;
  singleUserLocks.offsite = null;
  forcedMultiStates.all = null;
  forcedMultiStates.onsite = null;
  forcedMultiStates.offsite = null;
  broadcastSSE({
    type: 'single_user_lock_changed',
    locks: { ...singleUserLocks },
    lock: null,
    forcedMultis: { ...forcedMultiStates },
    forcedMulti: null
  });
  broadcastSSE({
    type: 'operating_mode_changed',
    mode: 'auto',
    locks: { ...singleUserLocks },
    lock: null,
    forcedMultis: { ...forcedMultiStates },
    forcedMulti: null
  });
  res.json({ success: true, lock: null, locks: { ...singleUserLocks }, forcedMulti: null, forcedMultis: { ...forcedMultiStates } });
});

app.post('/api/single-user/request-break-in', (req, res) => {
  checkSingleUserLockStaleness();
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const userName = extractUserFromReq(req);
  const clientZone = ((req.headers['x-client-zone'] as string) || req.body.zone || req.body.scope || 'onsite') as 'onsite' | 'offsite';

  const targetLock = getActiveSingleUserLockForScope(clientZone);
  if (!targetLock) {
    return res.json({ success: true, lock: null, locks: { ...singleUserLocks }, message: 'No active Single-User lock in this zone.' });
  }

  if (targetLock.clientId === clientId) {
    return res.json({ success: true, lock: targetLock, locks: { ...singleUserLocks } });
  }

  // If current lock holder is no longer connected to SSE, break in and claim immediately
  if (!isClientConnected(targetLock.clientId)) {
    console.log(`Lock holder "${targetLock.holderName}" (${targetLock.scope}) is disconnected. Automatically breaking in and assigning lock to "${userName}".`);
    const newLock: SingleUserLock = {
      clientId,
      holderName: userName,
      acquiredAt: Date.now(),
      lastActiveAt: Date.now(),
      scope: targetLock.scope || clientZone,
      breakInRequest: null
    };
    singleUserLocks[targetLock.scope || clientZone] = newLock;
    broadcastSSE({
      type: 'single_user_lock_changed',
      locks: { ...singleUserLocks },
      lock: newLock
    });
    return res.json({ success: true, lock: newLock, locks: { ...singleUserLocks } });
  }

  targetLock.breakInRequest = {
    requestedByClientId: clientId,
    requestedByName: userName,
    requestedAt: Date.now()
  };

  broadcastSSE({
    type: 'break_in_requested',
    scope: targetLock.scope,
    lock: targetLock,
    locks: { ...singleUserLocks },
    breakIn: targetLock.breakInRequest
  });

  res.json({ success: true, lock: targetLock, locks: { ...singleUserLocks } });
});

app.post('/api/single-user/cancel-break-in', (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const scopes: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
  for (const s of scopes) {
    const l = singleUserLocks[s];
    if (l && (l.clientId === clientId || l.breakInRequest?.requestedByClientId === clientId)) {
      l.breakInRequest = null;
    }
  }

  broadcastSSE({
    type: 'break_in_cancelled',
    locks: { ...singleUserLocks },
    lock: singleUserLocks.all || singleUserLocks.onsite || singleUserLocks.offsite || null
  });

  res.json({ success: true, locks: { ...singleUserLocks } });
});

app.post('/api/single-user/sync-state', requireEditAuth, async (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const { fullState } = req.body || {};

  if (fullState) {
    try {
      await saveState(fullState);
    } catch (err: any) {
      console.error('Failed to save full state in sync-state:', err);
    }
  }

  const scopes: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
  for (const s of scopes) {
    if (singleUserLocks[s]?.clientId === clientId) {
      singleUserLocks[s]!.lastActiveAt = Date.now();
    }
  }

  const finalState = await loadState();
  notifyInventoryUpdate(clientId);

  res.json({
    success: true,
    state: finalState,
    locks: { ...singleUserLocks },
    lock: singleUserLocks.all || singleUserLocks.onsite || singleUserLocks.offsite || null
  });
});

app.post('/api/single-user/sync-and-release', requireEditAuth, async (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
  const clientZone = ((req.headers['x-client-zone'] as string) || req.body.zone || req.body.scope || 'onsite') as 'onsite' | 'offsite' | 'all';
  const { fullState } = req.body || {};

  if (fullState) {
    try {
      await saveState(fullState);
    } catch (err: any) {
      console.error('Failed to save full state in sync-and-release:', err);
    }
  }

  if (clientZone === 'all') {
    if (singleUserLocks.all?.clientId === clientId) singleUserLocks.all = null;
    if (singleUserLocks.onsite?.clientId === clientId) singleUserLocks.onsite = null;
    if (singleUserLocks.offsite?.clientId === clientId) singleUserLocks.offsite = null;
  } else {
    if (singleUserLocks[clientZone]?.clientId === clientId) singleUserLocks[clientZone] = null;
    if (singleUserLocks.all?.clientId === clientId) singleUserLocks.all = null;
  }

  const finalState = await loadState();
  notifyInventoryUpdate();
  broadcastLockAndModeChange();

  res.json({ success: true, state: finalState, locks: { ...singleUserLocks } });
});

app.post('/api/inventory/editing', (req, res) => {
  const clientId = req.headers['x-client-id'] as string;
  notifyInventoryEditing(clientId);
  res.json({ success: true });
});

app.get('/api/inventory/stream', (req: any, res: any) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = (req.query.clientId as string) || (req.headers['x-client-id'] as string) || String(Date.now() + Math.random());
  const deviceId = (req.query.deviceId as string) || (req.headers['x-device-id'] as string) || '';
  const deviceName = req.headers['x-device-name'] ? decodeURIComponent(req.headers['x-device-name'] as string) : (req.query.deviceName as string) || '';
  const isPwa = req.headers['x-is-pwa'] === '1' || req.query.isPwa === '1';

  if (deviceId && !isDeviceAuthorized(deviceId)) {
    res.write(`data: ${JSON.stringify({ type: 'device_revoked', deviceId, error: 'DEVICE_REVOKED' })}\n\n`);
    res.end();
    return;
  }

  const authCtx = resolveUserContext(req);
  const userName = extractUserFromReq(req);
  const userAgent = (req.headers['user-agent'] as string) || '';
  const clientDevice = (req.query.clientDevice as string) || (req.headers['x-client-device'] as string) || (isPwa ? 'Standalone PWA' : '');
  const clientInfo = (req.query.clientInfo as string) || (req.headers['x-client-info'] as string) || '';
  const zone = ((req.query.zone as string) || (req.query.clientZone as string) || (req.headers['x-client-zone'] as string) || '') as 'onsite' | 'offsite' | undefined;
  const currentView = (req.query.currentView as string) || (req.query.clientView as string) || (req.headers['x-client-view'] as string) || undefined;
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';

  registerOrTouchClient(clientId, {
    userName,
    userId: authCtx.currentUser?.id,
    userRole: authCtx.currentUser?.role,
    sessionId: authCtx.currentSession?.id,
    userAgent,
    clientDevice,
    clientInfo,
    deviceId,
    deviceName,
    isPwa,
    ip,
    zone,
    currentView,
    res
  });

  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();

  const clientSummary = getConnectedClientsSummary();
  const count = getActiveClientCount();
  const zoneCounts = getZoneClientCounts();
  const clientZone = zone || 'onsite';
  const targetLock = getActiveSingleUserLockForScope(clientZone);
  const targetForcedMulti = getActiveForcedMultiForScope(clientZone);

  let deviceAutoUpdateCache = true;
  if (deviceId && db) {
    try {
      const devCfg = db.prepare('SELECT autoUpdateCache FROM pwa_devices WHERE id = ?').get(deviceId) as any;
      if (devCfg && devCfg.autoUpdateCache !== undefined && devCfg.autoUpdateCache !== null) {
        deviceAutoUpdateCache = Boolean(devCfg.autoUpdateCache);
      }
    } catch {}
  }

  // Send initial load details including current single user lock status, active client count, zone counts, clients list, and resolved user identity
  res.write(`data: ${JSON.stringify({ 
    type: 'init', 
    version: currentVersion, 
    appVersion: APP_VERSION,
    deviceAutoUpdateCache,
    authenticatedUser: userName,
    authRole: authCtx.currentUser?.role || null,
    lock: targetLock,
    locks: { ...singleUserLocks },
    forcedMulti: targetForcedMulti,
    forcedMultis: { ...forcedMultiStates },
    clientCount: count,
    zoneCounts,
    clients: clientSummary 
  })}\n\n`);
  if (typeof res.flush === 'function') {
    res.flush();
  }
  broadcastSSE({ type: 'clients_changed', count, zoneCounts, clients: clientSummary });
  
  // Keep connection alive with 5-second pings and active connection health checks
  const keepAliveInterval = setInterval(() => {
    try {
      if (res.writableEnded || res.destroyed || res.socket?.destroyed) {
        clearInterval(keepAliveInterval);
        const client = activeClients.get(clientId);
        if (client && client.res === res) {
          client.res = undefined;
        }
        if (cleanStaleClients()) {
          broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), zoneCounts: getZoneClientCounts(), clients: getConnectedClientsSummary() });
        }
        return;
      }
      res.write(': ping\n\n');
      if (typeof res.flush === 'function') {
        res.flush();
      }
      // Note: Do NOT update client.lastActive here. client.lastActive must only be refreshed by client heartbeats or active user requests.
    } catch (err) {
      clearInterval(keepAliveInterval);
      const client = activeClients.get(clientId);
      if (client && client.res === res) {
        client.res = undefined;
      }
      if (cleanStaleClients()) {
        broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), zoneCounts: getZoneClientCounts(), clients: getConnectedClientsSummary() });
      }
    }
  }, 5000);

  req.on('close', () => {
    clearInterval(keepAliveInterval);
    const client = activeClients.get(clientId);
    if (client && client.res === res) {
      client.res = undefined;
      activeClients.delete(clientId);
    }
    cleanStaleClients();
    checkSingleUserLockStaleness();
    checkForcedMultiStaleness();
    const newCount = getActiveClientCount();
    const summary = getConnectedClientsSummary();
    const zCounts = getZoneClientCounts();
    broadcastSSE({ type: 'clients_changed', count: newCount, zoneCounts: zCounts, clients: summary });
  });
});

// Endpoint for active client heartbeat ping (sent every 4s while client is visible)
app.post('/api/inventory/clients/heartbeat', (req, res) => {
  const reqClientId = (req.headers['x-client-id'] as string) || req.body?.clientId || (req.query?.clientId as string);
  const deviceId = (req.headers['x-device-id'] as string) || req.body?.deviceId || (req.query?.deviceId as string) || '';
  const deviceName = req.headers['x-device-name'] ? decodeURIComponent(req.headers['x-device-name'] as string) : req.body?.deviceName || (req.query?.deviceName as string) || '';
  const isPwa = req.headers['x-is-pwa'] === '1' || req.body?.isPwa === true;

  if (deviceId && !isDeviceAuthorized(deviceId)) {
    return res.status(403).json({
      error: 'DEVICE_REVOKED',
      message: 'This device access has been revoked by an administrator in the PWA Device Manager.'
    });
  }

  const authCtx = resolveUserContext(req);
  const userName = extractUserFromReq(req);
  const userAgent = (req.headers['user-agent'] as string) || '';
  const clientDevice = (req.headers['x-client-device'] as string) || req.body?.clientDevice || (req.query?.clientDevice as string) || (isPwa ? 'Standalone PWA' : '');
  const clientInfo = (req.headers['x-client-info'] as string) || req.body?.clientInfo || (req.query?.clientInfo as string) || '';
  const zone = ((req.headers['x-client-zone'] as string) || req.body?.zone || (req.query?.zone as string) || '') as 'onsite' | 'offsite' | undefined;
  const currentView = (req.headers['x-client-view'] as string) || req.body?.currentView || (req.query?.currentView as string) || undefined;
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';

  if (reqClientId) {
    const isNew = !activeClients.has(reqClientId);
    const existingClient = activeClients.get(reqClientId);
    const prevZone = existingClient?.zone;
    registerOrTouchClient(reqClientId, {
      userName,
      userId: authCtx.currentUser?.id,
      userRole: authCtx.currentUser?.role,
      sessionId: authCtx.currentSession?.id,
      userAgent,
      clientDevice,
      clientInfo,
      deviceId,
      deviceName,
      isPwa,
      ip,
      zone,
      currentView
    });
    if (isNew || (zone && prevZone && prevZone !== zone)) {
      broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), zoneCounts: getZoneClientCounts(), clients: getConnectedClientsSummary() });
    }
  } else {
    cleanStaleClients();
  }

  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();
  res.json({ success: true, count: getActiveClientCount(), zoneCounts: getZoneClientCounts(), authenticatedUser: userName });
});

// Periodic background cleanup: prunes inactive clients every 3 seconds and broadcasts updates
setInterval(() => {
  if (cleanStaleClients()) {
    checkSingleUserLockStaleness();
    checkForcedMultiStaleness();
    const count = getActiveClientCount();
    const clients = getConnectedClientsSummary();
    const zoneCounts = getZoneClientCounts();
    broadcastSSE({ type: 'clients_changed', count, zoneCounts, clients });
  }
}, 3000);

// Endpoint for instant client departure (called on pagehide / beforeunload / window close via sendBeacon)
app.post('/api/inventory/clients/leave', (req, res) => {
  const clientId = (req.headers['x-client-id'] as string) || req.body?.clientId || (req.query?.clientId as string);
  if (clientId) {
    const client = activeClients.get(clientId);
    if (client) {
      if (client.res) {
        try {
          client.res.end();
        } catch (e) {}
        client.res = undefined;
      }
      activeClients.delete(clientId);
    }
    cleanStaleClients();
    checkSingleUserLockStaleness();
    checkForcedMultiStaleness();
    const newCount = getActiveClientCount();
    const summary = getConnectedClientsSummary();
    const zoneCounts = getZoneClientCounts();
    broadcastSSE({ type: 'clients_changed', count: newCount, zoneCounts, clients: summary });
  }
  res.json({ success: true, count: getActiveClientCount(), zoneCounts: getZoneClientCounts() });
});

// Endpoint to fetch active connected clients
app.get('/api/inventory/clients', (req, res) => {
  const reqClientId = (req.headers['x-client-id'] as string) || (req.query.clientId as string);
  const deviceId = (req.headers['x-device-id'] as string) || (req.query.deviceId as string) || '';
  const deviceName = req.headers['x-device-name'] ? decodeURIComponent(req.headers['x-device-name'] as string) : (req.query.deviceName as string) || '';
  const isPwa = req.headers['x-is-pwa'] === '1' || req.query.isPwa === '1';

  const userName = extractUserFromReq(req);
  const userAgent = (req.headers['user-agent'] as string) || '';
  const clientDevice = (req.headers['x-client-device'] as string) || (req.query.clientDevice as string) || (isPwa ? 'Standalone PWA' : '');
  const clientInfo = (req.headers['x-client-info'] as string) || (req.query.clientInfo as string) || '';
  const zone = ((req.headers['x-client-zone'] as string) || (req.query.zone as string) || '') as 'onsite' | 'offsite' | undefined;
  const currentView = (req.headers['x-client-view'] as string) || (req.query.currentView as string) || undefined;
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';
  
  if (reqClientId) {
    const isNew = !activeClients.has(reqClientId);
    const existingClient = activeClients.get(reqClientId);
    const prevZone = existingClient?.zone;
    registerOrTouchClient(reqClientId, { userName, userAgent, clientDevice, clientInfo, deviceId, deviceName, isPwa, ip, zone, currentView });
    if (isNew || (zone && prevZone && prevZone !== zone)) {
      broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), zoneCounts: getZoneClientCounts(), clients: getConnectedClientsSummary() });
    }
  } else {
    cleanStaleClients();
  }

  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();
  
  const summary = getConnectedClientsSummary();
  const count = getActiveClientCount();
  const zoneCounts = getZoneClientCounts();
  const clientZone = zone || 'onsite';
  res.json({ 
    clients: summary, 
    count, 
    zoneCounts, 
    authenticatedUser: userName,
    lock: getActiveSingleUserLockForScope(clientZone),
    locks: { ...singleUserLocks },
    forcedMulti: getActiveForcedMultiForScope(clientZone),
    forcedMultis: { ...forcedMultiStates }
  });
});

// Endpoint to broadcast force sync / cache flush request to all active clients
app.post('/api/inventory/clients/force-sync', requireEditAuth, (req, res) => {
  cleanStaleClients();
  broadcastSSE({ type: 'force_flush' });
  setTimeout(() => {
    notifyInventoryUpdate();
  }, 350);
  res.json({ success: true, count: getActiveClientCount() });
});

// Endpoint to disconnect/purge a specific client session with pre-flush
app.post('/api/inventory/clients/disconnect/:id', requireEditAuth, (req, res) => {
  const targetId = req.params.id;
  const client = activeClients.get(targetId);
  if (client) {
    try {
      if (client.res) {
        // Send a targeted force_flush to this specific client so it commits unsaved memory cache
        client.res.write(`data: ${JSON.stringify({ type: 'force_flush', targetClientId: targetId })}\n\n`);
        if (typeof client.res.flush === 'function') {
          client.res.flush();
        }
        setTimeout(() => {
          try {
            client.res?.end();
          } catch (e) {}
        }, 600);
      }
    } catch (e) {}

    activeClients.delete(targetId);
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    res.json({ success: true, count: getActiveClientCount() });
  } else {
    res.json({ success: false, message: 'Client not found or already closed', count: getActiveClientCount() });
  }
});

// ---------------- PWA & DEVICE REGISTRY ENDPOINTS ----------------

// Fetch all registered devices with live online presence status
app.get('/api/devices', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  try {
    const devices = db.prepare('SELECT * FROM pwa_devices ORDER BY lastSeen DESC').all() as any[];
    const activeClientList = Array.from(activeClients.values());
    const result = devices.map(d => {
      const isOnline = activeClientList.some(c => 
        Boolean(c.deviceId && c.deviceId === d.id && (Date.now() - c.lastActive < 20000))
      );
      return {
        id: d.id,
        name: d.name,
        operator: d.operator || '',
        userId: d.userId || undefined,
        deviceType: d.deviceType || '',
        clientDevice: d.clientDevice || '',
        clientInfo: d.clientInfo || '',
        isPwa: Boolean(d.isPwa),
        firstSeen: d.firstSeen,
        lastSeen: d.lastSeen,
        lastIp: d.lastIp || '',
        status: d.status || 'authorized',
        autoUpdateCache: d.autoUpdateCache === undefined || d.autoUpdateCache === null ? true : Boolean(d.autoUpdateCache),
        notes: d.notes || '',
        isOnline
      };
    });
    res.json({ success: true, devices: result });
  } catch (err: any) {
    console.error('Error fetching devices:', err);
    res.status(500).json({ error: 'Failed to fetch devices.', details: err.message });
  }
});

// Explicit device registration / heartbeat endpoint
app.post('/api/devices/register', (req, res) => {
  const { deviceId, deviceName, operatorName, isPwa, clientDevice, clientInfo, notes } = req.body;
  if (!deviceId) {
    return res.status(400).json({ error: 'deviceId is required' });
  }
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';
  const userAgent = (req.headers['user-agent'] as string) || '';

  const auth = resolveUserContext(req);
  const authenticatedUserId = auth.isAuthenticated && !auth.isRecoverySession && auth.currentUser?.id && auth.currentUser.id !== '__recovery_admin__'
    ? auth.currentUser.id
    : undefined;

  const result = trackOrRegisterDevice({
    deviceId,
    deviceName,
    operator: auth.isAuthenticated && auth.currentUser?.name ? auth.currentUser.name : operatorName,
    userId: authenticatedUserId,
    clientDevice,
    clientInfo,
    userAgent,
    ip,
    isPwa
  });

  if (!result.authorized) {
    return res.status(403).json({
      error: 'DEVICE_REVOKED',
      message: 'This device access has been revoked by an administrator in the PWA Device Manager.'
    });
  }

  if (authenticatedUserId && result.device && !result.device.userId) {
    linkDeviceToUser(db, {
      deviceId,
      userId: authenticatedUserId,
      deviceName: deviceName || result.device.name,
      operatorName: auth.currentUser?.name || operatorName,
      clientDevice,
      clientInfo,
      isPwa,
      ip,
      userAgent
    });
  }

  res.json({ success: true, authorized: true, device: result.device });
});

// Update device name, operator, userId, autoUpdateCache, or notes
app.put('/api/devices/:id', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const deviceId = req.params.id;
  const { name, operator, notes, userId, autoUpdateCache } = req.body || {};
  try {
    const existing = db.prepare('SELECT * FROM pwa_devices WHERE id = ?').get(deviceId) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Device not found' });
    }
    const autoUpdateDbVal = autoUpdateCache !== undefined ? (autoUpdateCache ? 1 : 0) : null;
    db.prepare(`
      UPDATE pwa_devices
      SET name = COALESCE(?, name),
          operator = COALESCE(?, operator),
          notes = COALESCE(?, notes),
          autoUpdateCache = COALESCE(?, autoUpdateCache),
          lastSeen = ?
      WHERE id = ?
    `).run(
      name !== undefined ? name : null,
      operator !== undefined ? operator : null,
      notes !== undefined ? notes : null,
      autoUpdateDbVal,
      new Date().toISOString(),
      deviceId
    );
    let finalOperator = operator !== undefined ? operator : existing.operator;
    if (userId !== undefined) {
      const reassigned = assignDeviceToUser(db, deviceId, userId ? String(userId) : null);
      if (reassigned.operator) finalOperator = reassigned.operator;
    }
    // If active client has this deviceId, update its displayed operator/name
    for (const client of activeClients.values()) {
      if (client.deviceId === deviceId) {
        if (finalOperator) client.userName = finalOperator;
        if (name) client.device = name;
        if (userId !== undefined) client.userId = userId || undefined;
      }
    }
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    if (userId !== undefined) {
      broadcastSSE({ type: 'auth_changed', userId: userId || undefined });
    }
    if (autoUpdateCache !== undefined) {
      broadcastSSE({ type: 'device_config_changed', deviceId, autoUpdateCache: Boolean(autoUpdateCache) });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update device', details: err.message });
  }
});

// Revoke device access
app.post('/api/devices/:id/revoke', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const deviceId = req.params.id;
  try {
    db.prepare("UPDATE pwa_devices SET status = 'revoked' WHERE id = ?").run(deviceId);
    revokeSessionsForDevice(db, deviceId);
    // Instantly terminate any live SSE streams for this device
    for (const [clientId, client] of activeClients.entries()) {
      if (client.deviceId === deviceId) {
        try {
          if (client.res) {
            client.res.write(`data: ${JSON.stringify({ type: 'device_revoked', deviceId, error: 'DEVICE_REVOKED' })}\n\n`);
            client.res.end();
          }
        } catch (e) {}
        activeClients.delete(clientId);
      }
    }
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    res.json({ success: true, status: 'revoked' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to revoke device', details: err.message });
  }
});

// Authorize / restore device access
app.post('/api/devices/:id/authorize', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const deviceId = req.params.id;
  try {
    db.prepare("UPDATE pwa_devices SET status = 'authorized' WHERE id = ?").run(deviceId);
    res.json({ success: true, status: 'authorized' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to authorize device', details: err.message });
  }
});

// Delete device registration
app.delete('/api/devices/:id', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const deviceId = req.params.id;
  try {
    revokeSessionsForDevice(db, deviceId);
    db.prepare('DELETE FROM pwa_devices WHERE id = ?').run(deviceId);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete device', details: err.message });
  }
});

// Revoke all devices belonging to a specific operator/user
app.post('/api/devices/user/:operator/revoke', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const rawOperator = decodeURIComponent(req.params.operator || '').trim();
  const isUnassigned = rawOperator === '__unassigned__' || rawOperator === '' || rawOperator.toLowerCase() === 'unassigned';
  try {
    let affectedDevices: any[] = [];
    if (isUnassigned) {
      affectedDevices = db.prepare("SELECT id FROM pwa_devices WHERE operator IS NULL OR TRIM(operator) = ''").all() as any[];
      db.prepare("UPDATE pwa_devices SET status = 'revoked' WHERE operator IS NULL OR TRIM(operator) = ''").run();
    } else {
      affectedDevices = db.prepare("SELECT id FROM pwa_devices WHERE LOWER(TRIM(operator)) = LOWER(TRIM(?))").all(rawOperator) as any[];
      db.prepare("UPDATE pwa_devices SET status = 'revoked' WHERE LOWER(TRIM(operator)) = LOWER(TRIM(?))").run(rawOperator);
    }
    const affectedIds = new Set(affectedDevices.map(d => d.id));
    for (const devId of affectedIds) {
      revokeSessionsForDevice(db, devId);
    }

    // Instantly terminate any live SSE streams for affected devices or matching user
    for (const [clientId, client] of activeClients.entries()) {
      const matchDevice = client.deviceId && affectedIds.has(client.deviceId);
      const matchUser = !isUnassigned && client.userName && client.userName.toLowerCase().trim() === rawOperator.toLowerCase();
      if (matchDevice || matchUser) {
        try {
          if (client.res) {
            client.res.write(`data: ${JSON.stringify({ type: 'device_revoked', operator: rawOperator, error: 'USER_REVOKED' })}\n\n`);
            client.res.end();
          }
        } catch (e) {}
        activeClients.delete(clientId);
      }
    }
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    res.json({ success: true, count: affectedDevices.length, status: 'revoked' });
  } catch (err: any) {
    console.error('Failed to revoke user devices:', err);
    res.status(500).json({ error: 'Failed to revoke user devices', details: err.message });
  }
});

// Authorize / restore all devices belonging to a specific operator/user
app.post('/api/devices/user/:operator/authorize', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const rawOperator = decodeURIComponent(req.params.operator || '').trim();
  const isUnassigned = rawOperator === '__unassigned__' || rawOperator === '' || rawOperator.toLowerCase() === 'unassigned';
  try {
    let count = 0;
    if (isUnassigned) {
      const result = db.prepare("UPDATE pwa_devices SET status = 'authorized' WHERE operator IS NULL OR TRIM(operator) = ''").run();
      count = result.changes;
    } else {
      const result = db.prepare("UPDATE pwa_devices SET status = 'authorized' WHERE LOWER(TRIM(operator)) = LOWER(TRIM(?))").run(rawOperator);
      count = result.changes;
    }
    res.json({ success: true, count, status: 'authorized' });
  } catch (err: any) {
    console.error('Failed to authorize user devices:', err);
    res.status(500).json({ error: 'Failed to authorize user devices', details: err.message });
  }
});

// Delete all devices belonging to a specific operator/user
app.delete('/api/devices/user/:operator', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const rawOperator = decodeURIComponent(req.params.operator || '').trim();
  const isUnassigned = rawOperator === '__unassigned__' || rawOperator === '' || rawOperator.toLowerCase() === 'unassigned';
  try {
    let count = 0;
    if (isUnassigned) {
      const result = db.prepare("DELETE FROM pwa_devices WHERE operator IS NULL OR TRIM(operator) = ''").run();
      count = result.changes;
    } else {
      const result = db.prepare("DELETE FROM pwa_devices WHERE LOWER(TRIM(operator)) = LOWER(TRIM(?))").run(rawOperator);
      count = result.changes;
    }
    res.json({ success: true, count });
  } catch (err: any) {
    console.error('Failed to delete user devices:', err);
    res.status(500).json({ error: 'Failed to delete user devices', details: err.message });
  }
});

// Batch revoke devices by IDs
app.post('/api/devices/batch-revoke', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const { deviceIds } = req.body;
  if (!Array.isArray(deviceIds) || deviceIds.length === 0) {
    return res.status(400).json({ error: 'deviceIds array is required' });
  }
  try {
    const placeholders = deviceIds.map(() => '?').join(',');
    db.prepare(`UPDATE pwa_devices SET status = 'revoked' WHERE id IN (${placeholders})`).run(...deviceIds);
    for (const devId of deviceIds) {
      revokeSessionsForDevice(db, devId);
    }
    const affectedSet = new Set(deviceIds);
    for (const [clientId, client] of activeClients.entries()) {
      if (client.deviceId && affectedSet.has(client.deviceId)) {
        try {
          if (client.res) {
            client.res.write(`data: ${JSON.stringify({ type: 'device_revoked', error: 'DEVICE_REVOKED' })}\n\n`);
            client.res.end();
          }
        } catch (e) {}
        activeClients.delete(clientId);
      }
    }
    broadcastSSE({ type: 'clients_changed', count: getActiveClientCount(), clients: getConnectedClientsSummary() });
    res.json({ success: true, count: deviceIds.length, status: 'revoked' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to batch revoke devices', details: err.message });
  }
});

// Batch authorize devices by IDs
app.post('/api/devices/batch-authorize', requireAdmin, (req, res) => {
  if (!db) initDatabase();
  const { deviceIds } = req.body;
  if (!Array.isArray(deviceIds) || deviceIds.length === 0) {
    return res.status(400).json({ error: 'deviceIds array is required' });
  }
  try {
    const placeholders = deviceIds.map(() => '?').join(',');
    const result = db.prepare(`UPDATE pwa_devices SET status = 'authorized' WHERE id IN (${placeholders})`).run(...deviceIds);
    res.json({ success: true, count: result.changes, status: 'authorized' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to batch authorize devices', details: err.message });
  }
});

// Fetch entire visual freezer states
app.get('/api/inventory', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const state = await loadState();
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve inventory.' });
  }
});

// Notification endpoints (Admin only)
app.get('/api/notifications/config', requireAdmin, async (req, res) => {
  try {
    const state = await loadState();
    res.json({
      settings: state.notificationSettings?.[0] || {},
      channels: state.notificationChannels || []
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.get('/api/notifications/settings', requireAdmin, async (req, res) => {
  try {
    const state = await loadState();
    const settings = state.notificationSettings?.[0] || {};
    res.json({ ...settings, channels: state.notificationChannels || [] });
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.post('/api/notifications/channels', requireAdmin, async (req, res) => {
  try {
    const raw = req.body?.channel || req.body;
    if (!raw || !raw.type || !raw.name?.trim()) {
      return res.status(400).json({ error: 'Channel name and type are required.' });
    }
    const state = await loadState();
    const channels = [...(state.notificationChannels || [])];
    const nowStr = new Date().toISOString();
    const existingIdx = raw.id ? channels.findIndex((c: any) => c.id === raw.id) : -1;
    const channelId = existingIdx !== -1 ? raw.id : (raw.id || `channel-${crypto.randomUUID()}`);

    const savedChannel = normalizeNotificationChannel({
      ...raw,
      id: channelId,
      name: raw.name.trim(),
      createdAt: existingIdx !== -1 ? channels[existingIdx].createdAt || nowStr : nowStr,
      updatedAt: nowStr,
      lastTestedAt: existingIdx !== -1 ? channels[existingIdx].lastTestedAt : undefined,
      lastTestStatus: existingIdx !== -1 ? channels[existingIdx].lastTestStatus : undefined
    });

    if (existingIdx !== -1) {
      channels[existingIdx] = savedChannel;
    } else {
      channels.push(savedChannel);
    }

    state.notificationChannels = channels;
    saveStateSync(state, ['notification_channels']);
    notifyInventoryUpdate();
    res.json({ success: true, channel: savedChannel, channels });
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.delete('/api/notifications/channels/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const state = await loadState();
    const nextChannels = (state.notificationChannels || []).filter((c: any) => c.id !== id);
    state.notificationChannels = nextChannels;

    // Clean references from settings and custom lists
    const currentSettings = state.notificationSettings?.[0];
    if (currentSettings) {
      currentSettings.defaultChannelIds = (currentSettings.defaultChannelIds || []).filter((cid: string) => cid !== id);
      if (currentSettings.systemRoutes) {
        currentSettings.systemRoutes.pinResetChannelIds = (currentSettings.systemRoutes.pinResetChannelIds || []).filter((cid: string) => cid !== id);
        currentSettings.systemRoutes.systemAlertChannelIds = (currentSettings.systemRoutes.systemAlertChannelIds || []).filter((cid: string) => cid !== id);
      }
      state.notificationSettings = [currentSettings];
    }

    state.customLists = (state.customLists || []).map((cl: any) => ({
      ...cl,
      notificationChannelIds: Array.isArray(cl.notificationChannelIds)
        ? cl.notificationChannelIds.filter((cid: string) => cid !== id)
        : cl.notificationChannelIds,
      notificationDigestChannelIds: Array.isArray(cl.notificationDigestChannelIds)
        ? cl.notificationDigestChannelIds.filter((cid: string) => cid !== id)
        : cl.notificationDigestChannelIds,
      notificationCustomSchedule: cl.notificationCustomSchedule
        ? {
            ...cl.notificationCustomSchedule,
            channelIds: Array.isArray(cl.notificationCustomSchedule.channelIds)
              ? cl.notificationCustomSchedule.channelIds.filter((cid: string) => cid !== id)
              : cl.notificationCustomSchedule.channelIds
          }
        : cl.notificationCustomSchedule,
      notificationImmediate: cl.notificationImmediate
        ? {
            ...cl.notificationImmediate,
            channelIds: Array.isArray(cl.notificationImmediate.channelIds)
              ? cl.notificationImmediate.channelIds.filter((cid: string) => cid !== id)
              : cl.notificationImmediate.channelIds
          }
        : cl.notificationImmediate
    }));

    saveStateSync(state, ['notification_channels', 'notification_settings', 'custom_lists']);
    notifyInventoryUpdate();
    res.json({ success: true, channels: nextChannels });
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.post('/api/notifications/test-channel', requireAdmin, async (req, res) => {
  try {
    const { channelId, channel: inlineChannel, recipientOverride } = req.body || {};
    const state = await loadState();
    const existing = channelId
      ? (state.notificationChannels || []).find((c: any) => c.id === channelId)
      : undefined;
    const targetChannel = inlineChannel ? { ...(existing || {}), ...inlineChannel } : existing;

    if (!targetChannel) {
      return res.status(404).json({ error: 'Notification channel not found.' });
    }

    const title = `Freezer Tracker: Test Notification (${targetChannel.name || 'Channel'})`;
    const message = `This is a test notification verifying delivery through "${targetChannel.name || targetChannel.type}".`;
    const result = await dispatchToChannel(targetChannel, title, message, {
      eventSource: 'test_channel',
      recipientOverride
    });
    const nowStr = new Date().toISOString();

    const logEntry = {
      id: crypto.randomUUID(),
      sentAt: nowStr,
      title,
      message,
      method: targetChannel.type,
      status: result.success ? 'success' : 'failed',
      error: result.error,
      channelId: targetChannel.id,
      channelName: targetChannel.name,
      eventSource: 'test_channel'
    };
    state.notificationLogs = [logEntry as any, ...(state.notificationLogs || [])].slice(0, 500);

    const tablesToSave = ['notification_logs'];
    if (existing) {
      state.notificationChannels = (state.notificationChannels || []).map((c: any) =>
        c.id === existing.id
          ? { ...c, lastTestedAt: nowStr, lastTestStatus: result.success ? 'success' : 'failed' }
          : c
      );
      tablesToSave.push('notification_channels');
    }

    saveStateSync(state, tablesToSave);
    notifyInventoryUpdate();

    if (result.success) {
      res.json({ success: true, channels: state.notificationChannels || [] });
    } else {
      res.status(500).json({ success: false, error: result.error, channels: state.notificationChannels || [] });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.post('/api/notifications/test-settings', requireAdmin, async (req, res) => {
  try {
    const { settings } = req.body;
    if (!settings) {
      return res.status(400).json({ error: 'Settings object is required.' });
    }
    const title = `Freezer Tracker: Test Notification (${new Date().toLocaleDateString()})`;
    const message = `This is a test notification confirming your settings are configured correctly!`;
    const result = await sendNotificationPayload(title, message, settings);
    if (result.success) {
      res.json({ success: true });
    } else {
      res.status(500).json({ success: false, error: result.error });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.post('/api/notifications/save-settings', requireAdmin, async (req, res) => {
  try {
    const { settings } = req.body;
    if (!settings) {
      return res.status(400).json({ error: 'Settings are required.' });
    }
    const state = await loadState();
    const existing = state.notificationSettings?.[0] || {};
    const merged = { ...existing, ...settings, id: 'global' };
    state.notificationSettings = [merged];
    if (merged.timezone) {
      const cfg = loadAutoSnapshotConfig();
      cfg.timezone = merged.timezone;
      saveAutoSnapshotConfig(cfg);
    }
    saveStateSync(state, ['notification_settings']);
    notifyInventoryUpdate();
    res.json({ success: true, settings: merged });
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.post('/api/notifications/trigger-now', requireAdmin, async (req, res) => {
  try {
    const { listIds, mode } = req.body || {};
    const targetMode = mode || (Array.isArray(listIds) && listIds.length > 0 ? 'list' : 'digest');
    const result = await triggerNotification(listIds, true, targetMode);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

app.post('/api/notifications/clear-logs', requireAdmin, async (req, res) => {
  try {
    const state = await loadState();
    state.notificationLogs = [];
    saveStateSync(state, ['notification_logs']);
    notifyInventoryUpdate();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

function extractUserFromReq(req: any): string {
  // 0. Prioritize authenticated local PIN session user (prevents audit log spoofing)
  try {
    if (db) {
      const rawToken = getRawSessionTokenFromReq(req);
      if (rawToken) {
        const recovery = readRecoveryConfig();
        if (recovery.recoveryMode && isValidRecoverySessionToken(rawToken, recovery.recoveryPin)) {
          return 'Recovery Admin';
        }
        const resolved = resolveSessionToken(db, rawToken);
        if (resolved?.user?.name) {
          return resolved.user.name;
        }
      }
    }
  } catch (e) {}

  // 1. Prioritize authenticated Ingress / reverse proxy headers provided by Home Assistant core or authentication proxies
  const ingressUser =
    req?.headers?.['x-remote-user-name'] ||
    req?.headers?.['x-hass-user-name'] ||
    req?.headers?.['x-ingress-user-name'] ||
    req?.headers?.['x-remote-user'] ||
    req?.headers?.['x-ingress-user'] ||
    req?.headers?.['x-hass-user'] ||
    req?.headers?.['x-forwarded-user'] ||
    req?.headers?.['x-authentik-username'] ||
    req?.headers?.['x-authentik-name'] ||
    req?.headers?.['x-app-user'];

  if (ingressUser && String(ingressUser).trim() && String(ingressUser).trim() !== 'User') {
    let clean = String(ingressUser).trim();
    if (clean.startsWith('@')) clean = clean.substring(1).trim();
    if (clean) return clean;
  }

  // 2. Client-provided explicit user or operator name from custom headers or payload (ignore generic fallback 'User')
  const clientUser =
    req?.headers?.['x-user-name'] ||
    req?.headers?.['x-operator-name'] ||
    req?.body?.action?.user ||
    req?.body?.action?.operator ||
    req?.body?.userName ||
    req?.body?.operator ||
    req?.body?.user ||
    req?.query?.userName ||
    req?.query?.operator;

  if (clientUser && String(clientUser).trim() && String(clientUser).trim() !== 'User' && String(clientUser).trim() !== 'Home Assistant') {
    let clean = String(clientUser).trim();
    if (clean.startsWith('@')) clean = clean.substring(1).trim();
    if (clean) return clean;
  }

  // 3. Registered device operator lookup in SQLite if device ID is present
  const deviceId = (req?.headers?.['x-device-id'] as string) || req?.body?.deviceId || req?.body?.action?.deviceId || req?.query?.deviceId;
  if (deviceId && db) {
    try {
      const dev = db.prepare('SELECT operator FROM pwa_devices WHERE id = ?').get(deviceId);
      if (dev?.operator && String(dev.operator).trim() && String(dev.operator).trim() !== 'User' && String(dev.operator).trim() !== 'Home Assistant') {
        let clean = String(dev.operator).trim();
        if (clean.startsWith('@')) clean = clean.substring(1).trim();
        if (clean) return clean;
      }
    } catch (e) {}
  }

  // 4. If ingress had 'User' or generic fallback, check ingress again
  if (ingressUser && String(ingressUser).trim()) {
    let clean = String(ingressUser).trim();
    if (clean.startsWith('@')) clean = clean.substring(1).trim();
    if (clean) return clean;
  }

  return 'Home Assistant';
}

function extractClientInfoFromReq(req: any): { clientDevice: string; clientInfo: string; deviceId?: string; deviceName?: string; isPwa?: boolean } {
  const userAgent = (req?.headers?.['user-agent'] as string) || '';
  const headerDevice = (req?.headers?.['x-client-device'] as string) ||
                       req?.body?.clientDevice ||
                       req?.body?.action?.clientDevice;
  const headerInfo = (req?.headers?.['x-client-info'] as string) ||
                     req?.body?.clientInfo ||
                     req?.body?.action?.clientInfo;
  const deviceId = (req?.headers?.['x-device-id'] as string) || req?.body?.deviceId || req?.body?.action?.deviceId;
  const deviceName = req?.headers?.['x-device-name'] ? decodeURIComponent(req.headers['x-device-name'] as string) : req?.body?.deviceName || req?.body?.action?.deviceName;
  const isPwaHeader = req?.headers?.['x-is-pwa'];
  const isPwa = isPwaHeader === '1' || isPwaHeader === 'true' || req?.body?.isPwa === true || headerDevice === 'Standalone PWA';

  const parsed = parseUserAgentInfo(userAgent, headerDevice, headerInfo);
  let effectiveClientInfo = headerInfo || parsed.clientInfo;
  if (deviceName && !effectiveClientInfo.includes(deviceName)) {
    effectiveClientInfo = `${effectiveClientInfo} • ${deviceName}`;
  }
  return {
    clientDevice: headerDevice || (isPwa ? 'Standalone PWA' : parsed.clientDevice),
    clientInfo: effectiveClientInfo,
    deviceId,
    deviceName,
    isPwa
  };
}

// ---------------- AUDIT-LOG-BASED ACTION UNDO RECONSTRUCTION ENGINE ----------------

function reconstructUndoFromAuditLog(entry: any, state: AppInventoryState): { success: boolean; affectedTables: string[]; error?: string } {
  const affectedTables = new Set<string>(['history']);
  const undoData = entry.undoData;

  if (undoData && typeof undoData === 'object') {
    switch (undoData.type) {
      case 'RESTORE_MEAT_CUT_QUANTITY': {
        const { meatCutId, previousQuantity, productId, containerId, notes, tagIds, originalCutName, container } = undoData;
        const cuts = state.meatCuts || [];
        let cut = cuts.find((c: any) => c.id === meatCutId);
        if (cut) {
          if (previousQuantity <= 0) {
            state.meatCuts = cuts.filter((c: any) => c.id !== meatCutId);
          } else {
            cut.quantity = previousQuantity;
          }
        } else if (previousQuantity > 0) {
          state.meatCuts = [
            ...cuts,
            {
              id: meatCutId,
              productId: productId || entry.targetId,
              containerId: containerId || 'staging_loose',
              quantity: previousQuantity,
              notes: notes || undefined,
              tagIds: tagIds || [],
              originalCutName: originalCutName || undefined
            }
          ];
        }

        // Also restore/un-archive container if it was emptied or retired
        if (container) {
          const cont = (state.containers || []).find((c: any) => c.id === container.id);
          const targetFreezerId = container.previousFreezerId !== undefined ? container.previousFreezerId : container.freezerId;
          if (cont) {
            cont.freezerId = targetFreezerId !== undefined ? targetFreezerId : cont.freezerId;
            cont.isArchived = false;
          } else {
            state.containers = [...(state.containers || []), { ...container, freezerId: targetFreezerId, isArchived: false }];
          }
        } else if (containerId && containerId !== 'staging_loose' && !containerId.endsWith('_loose')) {
          const cont = (state.containers || []).find((c: any) => c.id === containerId);
          if (cont) {
            cont.isArchived = false;
          }
        }

        affectedTables.add('meat_cuts');
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'BATCH_RESTORE_MEAT_QUANTITY': {
        const { previousQuantities, previousCuts, previousContainers } = undoData;
        if (previousQuantities && typeof previousQuantities === 'object') {
          for (const [id, qty] of Object.entries(previousQuantities)) {
            const cut = (state.meatCuts || []).find((c: any) => c.id === id);
            if (cut) {
              if (Number(qty) <= 0) {
                state.meatCuts = (state.meatCuts || []).filter((c: any) => c.id !== id);
              } else {
                cut.quantity = Number(qty);
              }
            }
          }
        }
        if (previousCuts && Array.isArray(previousCuts)) {
          for (const pCut of previousCuts) {
            const exists = (state.meatCuts || []).some((c: any) => c.id === pCut.id);
            if (!exists && pCut.quantity > 0) {
              state.meatCuts = [...(state.meatCuts || []), { ...pCut }];
            }
          }
        }
        if (previousContainers && Array.isArray(previousContainers)) {
          for (const pCont of previousContainers) {
            const cont = (state.containers || []).find((c: any) => c.id === pCont.id);
            if (cont) {
              cont.freezerId = pCont.freezerId;
              cont.isArchived = false;
            } else {
              state.containers = [...(state.containers || []), { ...pCont, isArchived: false }];
            }
          }
        }
        affectedTables.add('meat_cuts');
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'DELETE_MEAT_CUT': {
        const { meatCutId } = undoData;
        state.meatCuts = (state.meatCuts || []).filter((c: any) => c.id !== meatCutId);
        affectedTables.add('meat_cuts');
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_MOVE_MEAT': {
        const { sourceCutId, prevSourceQuantity, destCutId, isNewDestCut, prevDestQuantity, sourceContainer } = undoData;
        const sourceCut = (state.meatCuts || []).find((c: any) => c.id === sourceCutId);
        if (sourceCut) {
          sourceCut.quantity = prevSourceQuantity;
        }
        if (isNewDestCut) {
          state.meatCuts = (state.meatCuts || []).filter((c: any) => c.id !== destCutId);
        } else {
          const destCut = (state.meatCuts || []).find((c: any) => c.id === destCutId);
          if (destCut) {
            if (prevDestQuantity <= 0) {
              state.meatCuts = (state.meatCuts || []).filter((c: any) => c.id !== destCutId);
            } else {
              destCut.quantity = prevDestQuantity;
            }
          }
        }
        if (sourceContainer) {
          const cont = (state.containers || []).find((c: any) => c.id === sourceContainer.id);
          const targetFreezerId = sourceContainer.previousFreezerId !== undefined ? sourceContainer.previousFreezerId : sourceContainer.freezerId;
          if (cont) {
            cont.freezerId = targetFreezerId !== undefined ? targetFreezerId : cont.freezerId;
            cont.isArchived = false;
          } else {
            state.containers = [...(state.containers || []), { ...sourceContainer, freezerId: targetFreezerId, isArchived: false }];
          }
        }
        affectedTables.add('meat_cuts');
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_MEAT_NOTES': {
        const { meatCutId, previousNotes, previousOriginalCutName } = undoData;
        const cut = (state.meatCuts || []).find((c: any) => c.id === meatCutId);
        if (cut) {
          cut.notes = previousNotes;
          cut.originalCutName = previousOriginalCutName;
        }
        affectedTables.add('meat_cuts');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_MEAT_LABEL': {
        const { meatCutId, previousProductId, previousWrongLabel, previousIsWrongLabel, previousOriginalCutName } = undoData;
        const cut = (state.meatCuts || []).find((c: any) => c.id === meatCutId);
        if (cut) {
          cut.productId = previousProductId;
          cut.wrongLabel = previousWrongLabel;
          cut.isWrongLabel = previousIsWrongLabel;
          cut.originalCutName = previousOriginalCutName;
        }
        affectedTables.add('meat_cuts');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_MEAT_TAGS': {
        const { meatCutId, previousTagIds } = undoData;
        const cut = (state.meatCuts || []).find((c: any) => c.id === meatCutId);
        if (cut) {
          cut.tagIds = previousTagIds || [];
        }
        affectedTables.add('meat_cuts');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_SPLIT_CUT': {
        const { originalCutId, prevOriginalQuantity, createdSplitCutId } = undoData;
        const origCut = (state.meatCuts || []).find((c: any) => c.id === originalCutId);
        if (origCut) {
          origCut.quantity = prevOriginalQuantity;
        }
        state.meatCuts = (state.meatCuts || []).filter((c: any) => c.id !== createdSplitCutId);
        affectedTables.add('meat_cuts');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_CONTAINER': {
        const { previousContainer } = undoData;
        if (previousContainer) {
          const exists = (state.containers || []).some((c: any) => c.id === previousContainer.id);
          if (exists) {
            state.containers = (state.containers || []).map((c: any) => c.id === previousContainer.id ? { ...c, ...previousContainer, isArchived: false } : c);
          } else {
            state.containers = [...(state.containers || []), { ...previousContainer, isArchived: false }];
          }
        }
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_DELETED_CONTAINER': {
        const { container, cutsMovedToStaging } = undoData;
        if (container) {
          const exists = (state.containers || []).some((c: any) => c.id === container.id);
          if (exists) {
            state.containers = (state.containers || []).map((c: any) => c.id === container.id ? { ...c, ...container, isArchived: false } : c);
          } else {
            state.containers = [...(state.containers || []), { ...container, isArchived: false }];
          }
          affectedTables.add('containers');

          if (cutsMovedToStaging && Array.isArray(cutsMovedToStaging)) {
            for (const cutRef of cutsMovedToStaging) {
              const cut = (state.meatCuts || []).find((mc: any) => mc.id === cutRef.id);
              if (cut) {
                cut.containerId = cutRef.previousContainerId || container.id;
              }
            }
            affectedTables.add('meat_cuts');
          }
        }
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_EMPTIED_CONTAINER': {
        const { containerId, previousFreezerId, container } = undoData;
        const exists = (state.containers || []).some((c: any) => c.id === containerId);
        const targetFreezerId = previousFreezerId !== undefined ? previousFreezerId : (container?.previousFreezerId !== undefined ? container.previousFreezerId : (container?.freezerId));
        if (exists) {
          state.containers = (state.containers || []).map((c: any) => {
            if (c.id === containerId) {
              return {
                ...c,
                freezerId: targetFreezerId !== undefined ? targetFreezerId : c.freezerId,
                isArchived: false
              };
            }
            return c;
          });
        } else if (container) {
          state.containers = [...(state.containers || []), { ...container, freezerId: targetFreezerId, isArchived: false }];
        }
        affectedTables.add('containers');

        // Check if there are cuts in this container. If empty, check for an adjacent history entry that emptied it so no empty container is left
        const hasCuts = (state.meatCuts || []).some((mc: any) => mc.containerId === containerId && mc.quantity > 0);
        if (!hasCuts) {
          const cutLog = (state.history || []).find((h: any) => 
            (h.undoData?.containerId === containerId || h.targetId === containerId) && 
            (h.undoData?.type === 'RESTORE_MEAT_CUT_QUANTITY' || Number(h.undoData?.previousQuantity) > 0)
          );
          if (cutLog && cutLog.undoData && cutLog.undoData.meatCutId) {
            const { meatCutId, previousQuantity, productId, notes, tagIds, originalCutName } = cutLog.undoData;
            const cuts = state.meatCuts || [];
            if (!cuts.some((c: any) => c.id === meatCutId) && previousQuantity > 0) {
              state.meatCuts = [
                ...cuts,
                {
                  id: meatCutId,
                  productId: productId || cutLog.targetId,
                  containerId: containerId,
                  quantity: previousQuantity,
                  notes: notes || undefined,
                  tagIds: tagIds || [],
                  originalCutName: originalCutName || undefined
                }
              ];
              affectedTables.add('meat_cuts');
            }
          }
        }
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'DELETE_CONTAINER': {
        const { containerId } = undoData;
        state.containers = (state.containers || []).filter((c: any) => c.id !== containerId);
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_MOVE_CONTAINER': {
        const { containerId, previousFreezerId, deletedCuts, restoredContainer } = undoData;
        let cont = (state.containers || []).find((c: any) => c.id === containerId);
        if (!cont && restoredContainer) {
          state.containers = [...(state.containers || []), restoredContainer];
          cont = restoredContainer;
        }
        if (cont) {
          cont.freezerId = previousFreezerId;
          cont.isArchived = false;
        }
        if (deletedCuts && Array.isArray(deletedCuts) && deletedCuts.length > 0) {
          const existingCutIds = new Set((state.meatCuts || []).map((mc: any) => mc.id));
          const cutsToRestore = deletedCuts.filter((c: any) => !existingCutIds.has(c.id));
          state.meatCuts = [...(state.meatCuts || []), ...cutsToRestore];
          affectedTables.add('meat_cuts');
        }
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_CONTAINER_ARCHIVE': {
        const { containerId, previousIsArchived, previousFreezerId } = undoData;
        const cont = (state.containers || []).find((c: any) => c.id === containerId);
        if (cont) {
          cont.isArchived = previousIsArchived;
          cont.freezerId = previousFreezerId;
        }
        affectedTables.add('containers');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_PRODUCT': {
        const { previousProduct } = undoData;
        if (previousProduct) {
          state.products = (state.products || []).map((p: any) => p.id === previousProduct.id ? previousProduct : p);
        }
        affectedTables.add('products');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'DELETE_PRODUCT': {
        const { productId } = undoData;
        state.products = (state.products || []).filter((p: any) => p.id !== productId);
        affectedTables.add('products');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_OFFSITE_ENTRY': {
        const { previousEntry } = undoData;
        if (previousEntry) {
          const exists = (state.offSiteEntries || []).some((e: any) => e.id === previousEntry.id);
          if (exists) {
            state.offSiteEntries = (state.offSiteEntries || []).map((e: any) => e.id === previousEntry.id ? previousEntry : e);
          } else {
            state.offSiteEntries = [...(state.offSiteEntries || []), previousEntry];
          }
        }
        affectedTables.add('off_site_entries');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'DELETE_OFFSITE_ENTRY':
      case 'DELETE_OFFSITE_ENTRY_BY_ID': {
        const { entryId } = undoData;
        state.offSiteEntries = (state.offSiteEntries || []).filter((e: any) => e.id !== entryId);
        affectedTables.add('off_site_entries');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_BUTCHER_ORDER': {
        const { previousOrder } = undoData;
        if (previousOrder) {
          const exists = (state.butcherOrders || []).some((o: any) => o.id === previousOrder.id);
          if (exists) {
            state.butcherOrders = (state.butcherOrders || []).map((o: any) => o.id === previousOrder.id ? previousOrder : o);
          } else {
            state.butcherOrders = [...(state.butcherOrders || []), previousOrder];
          }
          affectedTables.add('butcher_orders');
          return { success: true, affectedTables: Array.from(affectedTables) };
        }
        break;
      }

      case 'RESTORE_PALLET_RENAME': {
        const { oldName, newName } = undoData;
        if (oldName && newName) {
          const newLower = String(newName).trim().toLowerCase();
          state.offSiteEntries = (state.offSiteEntries || []).map((e: any) => {
            let changed = false;
            const copy = { ...e };
            if ((copy.currentLocation || '').trim().toLowerCase() === newLower) {
              copy.currentLocation = oldName.trim();
              changed = true;
            }
            if ((copy.pallet || '').trim().toLowerCase() === newLower) {
              copy.pallet = oldName.trim();
              changed = true;
            }
            return changed ? copy : e;
          });
          state.movementOrders = (state.movementOrders || []).map((mo: any) => {
            let changed = false;
            const copy = { ...mo };
            if (Array.isArray(copy.palletsInPlay)) {
              const idx = copy.palletsInPlay.findIndex((p: string) => p.trim().toLowerCase() === newLower);
              if (idx >= 0) {
                copy.palletsInPlay = [...copy.palletsInPlay];
                copy.palletsInPlay[idx] = oldName.trim();
                changed = true;
              }
            }
            const destIdMap = new Map<string, string>();
            if (Array.isArray(copy.targetDestinations)) {
              copy.targetDestinations = copy.targetDestinations.map((d: any) => {
                if ((d.palletName || '').trim().toLowerCase() === newLower) {
                  const nextId = `${d.locationId}::${oldName.trim()}`;
                  destIdMap.set(d.id, nextId);
                  changed = true;
                  return { ...d, palletName: oldName.trim(), id: nextId };
                }
                return d;
              });
            }
            if (Array.isArray(copy.moves) && destIdMap.size > 0) {
              copy.moves = copy.moves.map((m: any) => destIdMap.has(m.targetLocation) ? { ...m, targetLocation: destIdMap.get(m.targetLocation) } : m);
              changed = true;
            }
            return changed ? copy : mo;
          });
          affectedTables.add('off_site_entries');
          affectedTables.add('movement_orders');
          affectedTables.add('pallets');
          return { success: true, affectedTables: Array.from(affectedTables) };
        }
        break;
      }

      case 'RESTORE_PALLET_LOCATION': {
        const { previousEntryLocations } = undoData;
        if (Array.isArray(previousEntryLocations)) {
          const prevMap = new Map<string, { storageLocationId?: string; location?: string }>();
          for (const item of previousEntryLocations) {
            if (item?.id) prevMap.set(item.id, item);
          }
          state.offSiteEntries = (state.offSiteEntries || []).map((e: any) => {
            const prev = prevMap.get(e.id);
            if (!prev) return e;
            return {
              ...e,
              storageLocationId: prev.storageLocationId ?? '',
              location: prev.location ?? ''
            };
          });
          affectedTables.add('off_site_entries');
          affectedTables.add('pallets');
          return { success: true, affectedTables: Array.from(affectedTables) };
        }
        break;
      }

      case 'RESTORE_PALLET_NOTES': {
        const { palletId, existed, previousPallet } = undoData;
        if (existed && previousPallet) {
          state.pallets = (state.pallets || []).map((p: any) =>
            (p.id === previousPallet.id || p.name === previousPallet.name) ? previousPallet : p
          );
        } else if (palletId) {
          state.pallets = (state.pallets || []).filter((p: any) => p.id !== palletId && p.name !== palletId);
        }
        affectedTables.add('pallets');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'DELETE_MOVEMENT_ORDER_BY_ID': {
        const { orderId } = undoData;
        state.movementOrders = (state.movementOrders || []).filter((o: any) => o.id !== orderId);
        affectedTables.add('movement_orders');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      case 'RESTORE_MOVEMENT_ORDER_STATUS': {
        const { orderId, previousStatus } = undoData;
        if (orderId && previousStatus) {
          state.movementOrders = (state.movementOrders || []).map((o: any) =>
            o.id === orderId ? { ...o, status: previousStatus } : o
          );
          affectedTables.add('movement_orders');
          return { success: true, affectedTables: Array.from(affectedTables) };
        }
        break;
      }

      case 'RESTORE_TAG': {
        const { previousTag } = undoData;
        if (previousTag) {
          state.tags = (state.tags || []).map((t: any) => t.id === previousTag.id ? previousTag : t);
        }
        affectedTables.add('tags');
        return { success: true, affectedTables: Array.from(affectedTables) };
      }

      default:
        break;
    }
  }

  // Fallback: Reconstruct directly from audit log description and targetId
  const desc = entry.description || '';
  const targetId = entry.targetId || '';

  // Pattern A: "Quantity of ... changed from X to Y"
  const qtyChangedMatch = desc.match(/changed from (\d+) to (\d+)/i);
  if (qtyChangedMatch) {
    const prevQty = parseInt(qtyChangedMatch[1], 10);
    const cut = (state.meatCuts || []).find((c: any) => c.id === targetId);
    if (cut) {
      cut.quantity = prevQty;
      affectedTables.add('meat_cuts');
      return { success: true, affectedTables: Array.from(affectedTables) };
    }
  }

  // Pattern B: "Added Xx ... new total Y"
  const addedMatch = desc.match(/Added (\d+)x .*?, new total (\d+)/i);
  if (addedMatch) {
    const addedQty = parseInt(addedMatch[1], 10);
    const cut = (state.meatCuts || []).find((c: any) => c.id === targetId);
    if (cut) {
      cut.quantity = Math.max(0, cut.quantity - addedQty);
      if (cut.quantity === 0) {
        state.meatCuts = state.meatCuts.filter((c: any) => c.id !== targetId);
      }
      affectedTables.add('meat_cuts');
      return { success: true, affectedTables: Array.from(affectedTables) };
    }
  }

  // Pattern C: "Xx ... added in/to ..."
  const newCutAddedMatch = desc.match(/^(\d+)x .*? added/i);
  if (newCutAddedMatch) {
    const addedQty = parseInt(newCutAddedMatch[1], 10);
    const cut = (state.meatCuts || []).find((c: any) => c.id === targetId);
    if (cut) {
      if (cut.quantity <= addedQty) {
        state.meatCuts = state.meatCuts.filter((c: any) => c.id !== targetId);
      } else {
        cut.quantity -= addedQty;
      }
      affectedTables.add('meat_cuts');
      return { success: true, affectedTables: Array.from(affectedTables) };
    }
  }

  // Pattern D: "Moved Xx ... from ... to ... Source remaining: Y"
  const moveMatch = desc.match(/Moved (\d+)x .*? from .*? to .*?\. Source remaining: (\d+)/i);
  if (moveMatch) {
    const moveQty = parseInt(moveMatch[1], 10);
    const sourceCut = (state.meatCuts || []).find((c: any) => c.id === targetId);
    if (sourceCut) {
      sourceCut.quantity += moveQty;
      affectedTables.add('meat_cuts');
      return { success: true, affectedTables: Array.from(affectedTables) };
    }
  }

  // Pattern E: Container created
  if (desc.includes('created and placed in') || desc.includes('created as unassigned')) {
    state.containers = (state.containers || []).filter((c: any) => c.id !== targetId);
    affectedTables.add('containers');
    return { success: true, affectedTables: Array.from(affectedTables) };
  }

  // Pattern F: Container emptied, retired, or archived
  if (desc.includes('was emptied and archived') || desc.includes('was archived') || desc.includes('was emptied and retired')) {
    let cont = (state.containers || []).find((c: any) => c.id === targetId);
    let targetFreezerId: string | undefined = undefined;

    const match = desc.match(/\(removed from ([^)]+)\)/);
    if (match && match[1]) {
      const fName = match[1].trim();
      const targetFreezer = (state.freezers || []).find((f: any) => f.name.toLowerCase() === fName.toLowerCase());
      if (targetFreezer) {
        targetFreezerId = targetFreezer.id;
      }
    }

    if (cont) {
      cont.isArchived = false;
      if (!cont.freezerId && targetFreezerId) {
        cont.freezerId = targetFreezerId;
      }
      affectedTables.add('containers');
      return { success: true, affectedTables: Array.from(affectedTables) };
    } else {
      // Re-create basic container if it was retired/deleted
      const nameMatch = desc.match(/Container "([^"]+)"/);
      const containerName = nameMatch ? nameMatch[1] : 'Restored Container';
      const newCont = {
        id: targetId,
        name: containerName,
        freezerId: targetFreezerId,
        isArchived: false,
        createdAt: new Date().toISOString()
      };
      state.containers = [...(state.containers || []), newCont];
      affectedTables.add('containers');
      return { success: true, affectedTables: Array.from(affectedTables) };
    }
  }

  return {
    success: false,
    affectedTables: ['history'],
    error: `Cannot automatically reconstruct action from audit log: "${desc}"`
  };
}

function getRecentUndoEntriesFromState(state: AppInventoryState) {
  const list = (state.history || []).filter((h: any) =>
    h &&
    h.description &&
    !h.description.startsWith('Undid action:') &&
    !h.description.startsWith('Archived & purged') &&
    !h.description.startsWith('State restored') &&
    getHistoryUndoMode(h) === 'standard'
  );
  return list.slice(0, 15).map((h: any) => ({
    id: h.id,
    historyId: h.id,
    actionType: h.undoData?.type || h.details?.actionType || 'AUDIT_LOG_ACTION',
    description: h.description,
    timestamp: h.timestamp,
    user: h.user || 'User',
    targetId: h.targetId,
    createdAt: new Date(h.timestamp).getTime() || Date.now()
  }));
}

async function getRecentUndoSnapshots() {
  try {
    const currentState = await loadState();
    return getRecentUndoEntriesFromState(currentState);
  } catch (err) {
    console.error('Failed to fetch audit log undo snapshots:', err);
    return [];
  }
}

async function executeUndoInternal(target: {
  snapshotId?: string;
  historyId?: string;
  user?: string;
  clientDevice?: string;
  clientInfo?: string;
  clientId?: string;
}): Promise<{
  success: boolean;
  notFound?: boolean;
  undoneDescription?: string;
  message?: string;
  state?: any;
  error?: string;
}> {
  if (!db) {
    initDatabase();
  }
  const currentState = await loadState();
  const historyList = currentState.history || [];

  let targetEntry: any = null;
  if (target.historyId || target.snapshotId) {
    const searchId = target.historyId || target.snapshotId;
    targetEntry = historyList.find((h: any) => h.id === searchId || h.targetId === searchId);
  } else {
    // Pick the most recent standard undoable audit log entry
    targetEntry = historyList.find((h: any) =>
      h &&
      h.description &&
      !h.description.startsWith('Undid action:') &&
      !h.description.startsWith('Archived & purged') &&
      !h.description.startsWith('State restored') &&
      getHistoryUndoMode(h) === 'standard'
    );
  }

  if (!targetEntry) {
    return {
      success: false,
      notFound: true,
      error: 'No undoable action found in audit history log.'
    };
  }

  const targetUndoMode = getHistoryUndoMode(targetEntry);
  if (targetUndoMode === 'audit_only') {
    return {
      success: false,
      error: 'This bulk or maintenance log entry is Audit Only and cannot be undone automatically.'
    };
  }
  if (targetUndoMode === 'order_revert') {
    return {
      success: false,
      error: 'Use Revert Order on the movement order or audit entry to reverse an executed movement order.'
    };
  }

  const targetScope = targetEntry.scope || resolveHistoryScope(targetEntry, {
    offSiteEntryIds: new Set((currentState.offSiteEntries || []).map((e: any) => e.id)),
    butcherOrderIds: new Set((currentState.butcherOrders || []).map((o: any) => o.id)),
    movementOrderIds: new Set((currentState.movementOrders || []).map((o: any) => o.id)),
    palletIds: new Set((currentState.pallets || []).map((p: any) => p.id)),
    locationIds: new Set((currentState.locations || []).map((l: any) => l.id)),
    productIds: new Set((currentState.products || []).map((p: any) => p.id))
  });

  // 1. Check SQL Inverse Journal first for instant exact reconstruction
  let appliedSqlJournal = false;
  try {
    const journalRow: any = db.prepare(
      'SELECT * FROM undo_sql_journal WHERE historyId = ? ORDER BY createdAt DESC LIMIT 1'
    ).get(targetEntry.id);

    if (journalRow && journalRow.inverseOps) {
      const ops: InverseSqlOp[] = JSON.parse(journalRow.inverseOps);
      if (Array.isArray(ops) && ops.length > 0) {
        const undoTransaction = db.transaction(() => {
          // Execute inverse statements in reverse order
          for (let i = ops.length - 1; i >= 0; i--) {
            const op = ops[i];
            db.prepare(op.sql).run(...(op.params || []));
          }
          // Remove consumed journal entry
          db.prepare('DELETE FROM undo_sql_journal WHERE id = ?').run(journalRow.id);

          // Append undo entry to history table
          const undoAuditDesc = `Undid action: "${targetEntry.description}" (originally performed by ${targetEntry.user || 'User'})`;
          const undoHistory = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            description: undoAuditDesc,
            targetId: targetEntry.targetId || 'undo-action',
            user: String(target.user || 'User'),
            clientDevice: target.clientDevice || undefined,
            clientInfo: target.clientInfo || undefined,
            scope: targetScope,
            details: buildHistoryDetails({
              actionType: 'UNDO',
              undoMode: 'audit_only',
              relatedOrderId: targetEntry.details?.relatedOrderId
            })
          };
          const histSchema = TABLE_SCHEMAS.history;
          const dbHist = histSchema.toDb(undoHistory);
          const histCols = histSchema.columns;
          const placeholders = histCols.map(() => '?').join(', ');
          db.prepare(`INSERT OR REPLACE INTO history (${histCols.join(', ')}) VALUES (${placeholders})`)
            .run(...histCols.map(c => dbHist[c] === undefined ? null : dbHist[c]));
        });
        undoTransaction();
        appliedSqlJournal = true;
      }
    }
  } catch (sqlErr) {
    console.error('SQL journal undo attempt encountered an issue, falling back to audit log reconstruction:', sqlErr);
  }

  if (appliedSqlJournal) {
    notifyInventoryUpdate(target.clientId);
    const finalState = await loadState();
    return {
      success: true,
      undoneDescription: targetEntry.description,
      message: `Undid action: "${targetEntry.description}"`,
      state: finalState
    };
  }

  // 2. Fallback to audit log reconstruction if no SQL journal record exists
  const restoredState: any = { ...currentState };
  const reconstruction = reconstructUndoFromAuditLog(targetEntry, restoredState);

  if (!reconstruction.success) {
    return {
      success: false,
      error: reconstruction.error || 'Could not reconstruct previous state from audit log entry.'
    };
  }

  const undoAuditDesc = `Undid action: "${targetEntry.description}" (originally performed by ${targetEntry.user || 'User'})`;
  const undoHistory = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    description: undoAuditDesc,
    targetId: targetEntry.targetId || 'undo-action',
    user: String(target.user || 'User'),
    clientDevice: target.clientDevice || undefined,
    clientInfo: target.clientInfo || undefined,
    scope: targetScope,
    details: buildHistoryDetails({
      actionType: 'UNDO',
      undoMode: 'audit_only',
      relatedOrderId: targetEntry.details?.relatedOrderId
    })
  };

  // Add the undo event to the audit log
  restoredState.history = [undoHistory, ...(restoredState.history || [])];

  // Fast delta save: only sync the tables affected by the reconstructed undo directly to SQLite
  await saveState(restoredState, reconstruction.affectedTables);
  notifyInventoryUpdate(target.clientId);

  const finalState = await loadState();
  return {
    success: true,
    undoneDescription: targetEntry.description,
    message: undoAuditDesc,
    state: finalState
  };
}

app.get('/api/inventory/undo/recent', async (req, res) => {
  try {
    const recentSnapshots = await getRecentUndoSnapshots();
    res.json({
      recentSnapshots,
      count: recentSnapshots.length
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch undo snapshots.', details: err.message });
  }
});

app.post('/api/inventory/undo', requireEditAuth, async (req: any, res) => {
  try {
    const { snapshotId, historyId } = req.body || {};
    const ingressUser = extractUserFromReq(req);
    const clientMeta = extractClientInfoFromReq(req);
    const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;
    const result = await executeUndoInternal({
      snapshotId,
      historyId,
      user: String(ingressUser || 'User'),
      clientDevice: clientMeta.clientDevice,
      clientInfo: clientMeta.clientInfo,
      clientId
    });
    if (!result.success) {
      return res.status(result.notFound ? 404 : 400).json({
        error: result.error || 'Failed to undo action.'
      });
    }
    res.json(result);
  } catch (err: any) {
    console.error('Unexpected error in /api/inventory/undo:', err);
    res.status(500).json({
      error: err.message || 'Failed to undo action.'
    });
  }
});

function getAffectedTablesForAction(actionType: string): string[] | undefined {
  switch (actionType) {
    case 'ADD_MEAT_CUT':
    case 'BATCH_UPDATE_MEAT_QUANTITY':
    case 'UPDATE_MEAT_QUANTITY':
    case 'UPDATE_MEAT_NOTES':
    case 'SPLIT_MEAT_CUT':
    case 'CORRECT_MEAT_LABEL':
    case 'REVERT_MEAT_LABEL':
    case 'TOGGLE_MEAT_TAG':
    case 'RECONCILE_QUANTITIES':
    case 'MOVE_MEAT_QUANTITY':
    case 'BULK_ADD_MEAT_CUTS':
      return ['meat_cuts', 'containers', 'history'];

    case 'ADD_CONTAINER':
    case 'EDIT_CONTAINER':
    case 'DELETE_CONTAINER':
    case 'MOVE_CONTAINER':
    case 'TOGGLE_CONTAINER_ARCHIVED':
      return ['containers', 'freezers', 'meat_cuts', 'history'];

    case 'ADD_CONTAINER_TEMPLATE':
    case 'EDIT_CONTAINER_TEMPLATE':
    case 'DELETE_CONTAINER_TEMPLATE':
      return ['container_templates', 'containers', 'history'];

    case 'ADD_FREEZER':
    case 'EDIT_FREEZER':
    case 'DELETE_FREEZER':
      return ['freezers', 'containers', 'voice_dictionary', 'history'];

    case 'ADD_PRODUCT':
    case 'EDIT_PRODUCT':
    case 'DELETE_PRODUCT':
    case 'BULK_DELETE_PRODUCTS':
    case 'BULK_EDIT_PRODUCTS':
      return ['products', 'voice_dictionary', 'history'];

    case 'DELETE_CATEGORY':
    case 'RENAME_CATEGORY':
    case 'UPDATE_CATEGORY_DECORATION':
      return ['categories', 'products', 'history'];

    case 'ADD_SPECIES_PRIMAL':
    case 'EDIT_SPECIES_PRIMAL':
    case 'DELETE_SPECIES_PRIMAL':
    case 'REORDER_SPECIES_PRIMALS':
      return ['species_primals', 'products', 'butcher_orders', 'app_config', 'history'];

    case 'ADD_TAG':
    case 'EDIT_TAG':
    case 'DELETE_TAG':
      return ['tags', 'meat_cuts', 'history'];

    case 'ADD_VOICE_DICTIONARY_ENTRY':
    case 'EDIT_VOICE_DICTIONARY_ENTRY':
    case 'DELETE_VOICE_DICTIONARY_ENTRY':
      return ['voice_dictionary', 'history'];

    case 'CORRECT_OFFSITE_LABEL':
    case 'BULK_CORRECT_OFFSITE_LABEL':
    case 'REVERT_OFFSITE_LABEL':
    case 'BULK_REVERT_OFFSITE_LABEL':
    case 'ADD_OFFSITE_ENTRY':
    case 'UPDATE_OFFSITE_ENTRY':
    case 'UPDATE_OFFSITE_BOX_COLORS':
    case 'TOGGLE_OFFSITE_ENTRY_TAG':
    case 'CLEAR_OFFSITE_ENTRY_TAGS':
    case 'DELETE_OFFSITE_ENTRY':
    case 'BULK_DELETE_OFFSITE_ENTRIES':
    case 'BULK_EDIT_OFFSITE_ENTRIES':
    case 'IMPORT_OFFSITE_ENTRIES':
    case 'CLEAR_OFFSITE_ENTRIES':
    case 'MOVE_STAGING_TO_OFFSITE':
    case 'FINALIZE_OFFSITE_STAGING':
      return ['off_site_entries', 'pallets', 'boxes', 'containers', 'meat_cuts', 'history'];

    case 'RENAME_PALLET':
    case 'ASSIGN_PALLET_LOCATION':
    case 'UPDATE_PALLET_NOTES':
      return ['pallets', 'off_site_entries', 'boxes', 'history'];

    case 'ADD_BUTCHER_ORDER':
    case 'DELETE_BUTCHER_ORDER':
    case 'EDIT_BUTCHER_ORDER':
    case 'UPDATE_BUTCHER_STATUS':
    case 'LINK_BUTCHER_CONTAINER':
      return ['butcher_orders', 'species_primals', 'off_site_entries', 'containers', 'meat_cuts', 'label_balances', 'label_transactions', 'custom_lists', 'history'];

    case 'ADD_LABEL_TYPE':
    case 'EDIT_LABEL_TYPE':
    case 'DELETE_LABEL_TYPE':
      return ['label_types', 'label_processor_configs', 'label_defaults', 'label_balances', 'custom_lists', 'history'];

    case 'UPSERT_LABEL_PROCESSOR_CONFIG':
    case 'DELETE_LABEL_PROCESSOR_CONFIG':
      return ['label_processor_configs', 'custom_lists', 'history'];

    case 'UPSERT_LABEL_DEFAULT_RULE':
    case 'DELETE_LABEL_DEFAULT_RULE':
      return ['label_defaults', 'history'];

    case 'RECEIVE_LABEL_STOCK':
    case 'TRANSFER_LABEL_STOCK':
    case 'ADJUST_LABEL_STOCK':
      return ['label_balances', 'label_transactions', 'custom_lists', 'history'];

    case 'RECONCILE_LABEL_STOCK':
      return ['label_balances', 'label_transactions', 'label_processor_configs', 'custom_lists', 'history'];

    case 'RENAME_BUTCHER_SPECIES':
      return ['species_primals', 'products', 'butcher_orders', 'app_config', 'history'];

    case 'DELETE_BUTCHER_ORDER_TAG':
    case 'RENAME_BUTCHER_DOCUMENT_TYPE':
    case 'DELETE_BUTCHER_DOCUMENT_TYPE':
      return ['butcher_orders', 'app_config', 'history'];

    case 'ADD_MOVEMENT_ORDER':
    case 'UPDATE_MOVEMENT_ORDER':
    case 'DELETE_MOVEMENT_ORDER':
    case 'EXECUTE_MOVEMENT_ORDER':
    case 'REVERT_MOVEMENT_ORDER':
      return ['movement_orders', 'off_site_entries', 'pallets', 'boxes', 'meat_cuts', 'containers', 'history'];

    case 'ADD_CUSTOM_LIST':
    case 'EDIT_CUSTOM_LIST':
    case 'DELETE_CUSTOM_LIST':
    case 'TOGGLE_PRODUCT_ON_LIST':
    case 'BATCH_TOGGLE_PRODUCTS_ON_LIST':
    case 'UPDATE_LIST_ITEM_CONTROL_SOURCE':
    case 'UPDATE_LIST_ITEM_THRESHOLD':
    case 'UPDATE_LIST_ITEM_NOTE':
    case 'TOGGLE_LIST_ITEM_NOTIFICATION':
      return ['custom_lists', 'products', 'history'];

    case 'UPDATE_NOTIFICATION_SETTINGS':
      return ['notification_settings', 'notification_channels', 'history'];

    case 'ADD_LOCATION':
    case 'EDIT_LOCATION':
    case 'DELETE_LOCATION':
    case 'SET_HOME_LOCATION':
      return ['locations', 'history'];

    default:
      return undefined;
  }
}

// Process a single action on the backend and return the new unified database state safely
app.post('/api/inventory/action', requireEditAuth, async (req: any, res) => {
  const { action } = req.body;
  if (!action || !action.type) {
    return res.status(400).json({ error: 'Action type is required.' });
  }

  if (action.type === 'PURGE_HISTORY') {
    const auth = req.userAuth || resolveUserContext(req);
    if (auth.usersConfigured && !auth.isAdmin) {
      if (!auth.isAuthenticated) {
        return res.status(401).json({
          error: 'AUTH_REQUIRED',
          message: 'Please sign in with an administrator account to purge audit history.'
        });
      }
      return res.status(403).json({
        error: 'ADMIN_REQUIRED',
        message: 'Administrator privileges are required to purge audit history.'
      });
    }
  }

  const deviceId = (req.headers['x-device-id'] as string) || req.body?.deviceId || req.body?.action?.deviceId;
  if (deviceId && !isDeviceAuthorized(deviceId)) {
    return res.status(403).json({
      error: 'DEVICE_REVOKED',
      message: 'This device access has been revoked by an administrator in the PWA Device Manager.'
    });
  }

  checkSingleUserLockStaleness();
  checkForcedMultiStaleness();
  const clientId = (req.headers['x-client-id'] as string) || req.body.clientId;

  const offSiteActions = new Set([
    'UPDATE_MOVEMENT_ORDER',
    'APPEND_MOVEMENT_ORDER_IDS',
    'REMOVE_MOVEMENT_ORDER_IDS',
    'ADD_MOVEMENT_ORDER',
    'DELETE_MOVEMENT_ORDER',
    'EXECUTE_MOVEMENT_ORDER',
    'REVERT_MOVEMENT_ORDER',
    'ADD_OFFSITE_ENTRY',
    'ADD_OFF_SITE_ENTRY',
    'UPDATE_OFFSITE_ENTRY',
    'UPDATE_OFF_SITE_ENTRY',
    'DELETE_OFFSITE_ENTRY',
    'DELETE_OFF_SITE_ENTRY',
    'BULK_DELETE_OFFSITE_ENTRIES',
    'BULK_EDIT_OFFSITE_ENTRIES',
    'IMPORT_OFFSITE_ENTRIES',
    'CLEAR_OFFSITE_ENTRIES',
    'MOVE_STAGING_TO_OFFSITE',
    'FINALIZE_OFFSITE_STAGING',
    'TRANSFER_OFF_SITE_PALLET',
    'CORRECT_OFFSITE_LABEL',
    'BULK_CORRECT_OFFSITE_LABEL',
    'REVERT_OFFSITE_LABEL',
    'BULK_REVERT_OFFSITE_LABEL',
    'UPDATE_OFFSITE_BOX_COLORS',
    'TOGGLE_OFFSITE_ENTRY_TAG',
    'CLEAR_OFFSITE_ENTRY_TAGS',
    'RENAME_PALLET',
    'ASSIGN_PALLET_LOCATION',
    'UPDATE_PALLET_NOTES',
    'ADD_BUTCHER_ORDER',
    'EDIT_BUTCHER_ORDER',
    'DELETE_BUTCHER_ORDER',
    'UPDATE_BUTCHER_STATUS',
    'LINK_BUTCHER_CONTAINER',
    'RENAME_BUTCHER_SPECIES',
    'DELETE_BUTCHER_ORDER_TAG',
    'RENAME_BUTCHER_DOCUMENT_TYPE',
    'DELETE_BUTCHER_DOCUMENT_TYPE',
    'ADD_LABEL_TYPE',
    'EDIT_LABEL_TYPE',
    'DELETE_LABEL_TYPE',
    'UPSERT_LABEL_PROCESSOR_CONFIG',
    'DELETE_LABEL_PROCESSOR_CONFIG',
    'UPSERT_LABEL_DEFAULT_RULE',
    'DELETE_LABEL_DEFAULT_RULE',
    'RECEIVE_LABEL_STOCK',
    'TRANSFER_LABEL_STOCK',
    'ADJUST_LABEL_STOCK',
    'RECONCILE_LABEL_STOCK'
  ]);

  const isOffSiteAction = offSiteActions.has(action.type);
  const actionZone: 'onsite' | 'offsite' = isOffSiteAction ? 'offsite' : 'onsite';

  const relevantLock = getActiveSingleUserLockForScope(actionZone);

  if (relevantLock && relevantLock.clientId !== clientId && action.type !== 'REPLACE_STATE') {
    if (!isClientConnected(relevantLock.clientId)) {
      console.log(`Single-User lock (${relevantLock.scope}) for "${relevantLock.holderName}" auto-released during action because lock owner is disconnected.`);
      singleUserLocks[relevantLock.scope] = null;
      broadcastSSE({
        type: 'single_user_lock_changed',
        locks: { ...singleUserLocks },
        lock: null
      });
    } else {
      return res.status(409).json({
        error: 'SINGLE_USER_LOCKED',
        holderName: relevantLock.holderName,
        scope: relevantLock.scope,
        message: `Application is locked in Single-User Mode (${relevantLock.scope}) by ${relevantLock.holderName}.`
      });
    }
  }

  const scopesList: Array<'all' | 'onsite' | 'offsite'> = ['all', 'onsite', 'offsite'];
  for (const s of scopesList) {
    if (clientId && singleUserLocks[s] && singleUserLocks[s]?.clientId === clientId) {
      singleUserLocks[s]!.lastActiveAt = Date.now();
    }
    if (clientId && forcedMultiStates[s] && forcedMultiStates[s]?.setByClientId === clientId) {
      forcedMultiStates[s]!.lastActiveAt = Date.now();
    }
  }

  try {
    const state = await loadState();

    const ingressUser = extractUserFromReq(req);
    const clientMeta = extractClientInfoFromReq(req);

    const newHistoryEntry = (
      description: string,
      targetId: string,
      undoData?: any,
      scope?: HistoryScope,
      details?: HistoryEntryDetails
    ) => ({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      description,
      targetId,
      user: String(ingressUser),
      clientDevice: clientMeta.clientDevice,
      clientInfo: clientMeta.clientInfo,
      undoData: undoData || undefined,
      ...(scope ? { scope } : {}),
      ...(details ? { details } : {})
    });

    const productById = new Map<string, any>();
    for (const p of state.products || []) {
      if (p?.id) productById.set(p.id, p);
    }

    const getLocationPhrase = (containerId: string | undefined, currentState: any) => {
      if (!containerId || containerId === 'staging_loose' || containerId === 'unassigned') {
        return 'in Staging Area';
      }
      const container = (currentState.containers || []).find((c: any) => c.id === containerId);
      if (!container) return 'in Unknown Container';
      const freezer = (currentState.freezers || []).find((f: any) => f.id === container.freezerId);
      if (freezer) {
        return `in "${container.name}" in "${freezer.name}"`;
      }
      return `in "${container.name}" (Unassigned Staging)`;
    };
    
    const addHistory = (currentState: any, entry: any) => {
        // Keep permanent chain of custody logs without auto-truncation
        return [entry, ...(currentState.history || [])];
    };

    const handleEmptyContainer = (
      containerId: string,
      currentState: any,
      options?: { combineWithLatestHistory?: boolean }
    ) => {
        const isContainerEmpty = !(currentState.meatCuts || []).some((mc: any) => mc.containerId === containerId && mc.quantity > 0);
        if (!isContainerEmpty) {
            return currentState;
        }
        
        const container = (currentState.containers || []).find((c: any) => c.id === containerId);
        if (!container) return currentState;

        // If already archived with no freezer, nothing to do
        if (container.isArchived && !container.freezerId) {
            return currentState;
        }

        const isBuiltIn = container.id === 'staging_loose' || container.id.endsWith('_loose') ||
                          container.name.toLowerCase().includes('shelf') || 
                          container.name.toLowerCase().includes('bin1') || 
                          container.name.toLowerCase().includes('bin2') || 
                          container.name.toLowerCase().includes('bin3') ||
                          container.name.toLowerCase().includes('bin 1') || 
                          container.name.toLowerCase().includes('bin 2') || 
                          container.name.toLowerCase().includes('bin 3');

        const oldFreezer = (currentState.freezers || []).find((f: any) => f.id === container.freezerId);
        const freezerPhrase = oldFreezer ? ` (removed from ${oldFreezer.name})` : '';

        const shouldCombine = options?.combineWithLatestHistory !== false;
        const latestHistory = currentState.history && currentState.history.length > 0 ? currentState.history[0] : null;

        const canCombineWithLatest = shouldCombine && latestHistory && (
          latestHistory.targetId === containerId ||
          latestHistory.undoData?.containerId === containerId ||
          latestHistory.undoData?.type === 'RESTORE_MEAT_CUT_QUANTITY' ||
          latestHistory.undoData?.type === 'BATCH_RESTORE_MEAT_QUANTITY' ||
          latestHistory.undoData?.type === 'RESTORE_MOVE_MEAT' ||
          latestHistory.description.includes(`"${container.name}"`) ||
          latestHistory.targetId === 'bulk-product-delete' ||
          latestHistory.targetId === 'category-delete'
        );

        if (isBuiltIn) {
            if (canCombineWithLatest) {
                latestHistory.description = `${latestHistory.description.replace(/\.$/, '')} (container "${container.name}" is now empty).`;
                return currentState;
            } else {
                const history = newHistoryEntry(
                  `Container "${container.name}" is now empty.`,
                  containerId,
                  undefined,
                  'onsite',
                  buildHistoryDetails({ actionType: 'CONTAINER_EMPTY', undoMode: 'audit_only' })
                );
                return {
                    ...currentState,
                    history: addHistory(currentState, history)
                };
            }
        } else if (container.deleteOnEmpty) {
            // Container marked to delete/retire when empty
            if (canCombineWithLatest) {
                latestHistory.description = `${latestHistory.description.replace(/\.$/, '')} (container "${container.name}" emptied & retired${freezerPhrase}).`;
                latestHistory.undoData = {
                    ...(latestHistory.undoData || {}),
                    container: { ...container, previousFreezerId: container.freezerId, isArchived: false }
                };
                return {
                    ...currentState,
                    containers: currentState.containers.filter((c: any) => c.id !== containerId)
                };
            } else {
                const history = newHistoryEntry(
                    `Container "${container.name}" was emptied and retired${freezerPhrase}.`,
                    containerId,
                    {
                        type: 'RESTORE_DELETED_CONTAINER',
                        container: { ...container, previousFreezerId: container.freezerId, isArchived: false }
                    },
                    'onsite',
                    buildHistoryDetails({ actionType: 'CONTAINER_RETIRED', undoMode: 'standard' })
                );
                return {
                    ...currentState,
                    containers: currentState.containers.filter((c: any) => c.id !== containerId),
                    history: addHistory(currentState, history)
                };
            }
        } else {
            // Archive active container when emptied so history/rollback capability is preserved
            if (canCombineWithLatest) {
                latestHistory.description = `${latestHistory.description.replace(/\.$/, '')} (container "${container.name}" emptied & archived${freezerPhrase}).`;
                latestHistory.undoData = {
                    ...(latestHistory.undoData || {}),
                    container: { ...container, previousFreezerId: container.freezerId, isArchived: false }
                };
                return {
                    ...currentState,
                    containers: currentState.containers.map((c: any) => 
                        c.id === containerId ? { ...c, freezerId: undefined, isArchived: true } : c
                    )
                };
            } else {
                const history = newHistoryEntry(
                    `Container "${container.name}" was emptied and archived${freezerPhrase}.`,
                    containerId,
                    {
                        type: 'RESTORE_EMPTIED_CONTAINER',
                        containerId: container.id,
                        previousFreezerId: container.freezerId,
                        container: { ...container, previousFreezerId: container.freezerId, isArchived: false }
                    },
                    'onsite',
                    buildHistoryDetails({ actionType: 'CONTAINER_ARCHIVED', undoMode: 'standard' })
                );
                return {
                    ...currentState,
                    containers: currentState.containers.map((c: any) => 
                        c.id === containerId ? { ...c, freezerId: undefined, isArchived: true } : c
                    ),
                    history: addHistory(currentState, history)
                };
            }
        }
    };

    const isSameVariant = (
        cut: { productId: string; notes?: string; tagIds?: string[]; originalCutName?: string; wrongLabel?: string },
        productId: string,
        notes?: string,
        tagIds?: string[],
        originalCutName?: string,
        wrongLabel?: string
    ): boolean => {
        if (cut.productId !== productId) return false;
        
        const normCutNotes = (cut.notes || '').trim();
        const normTargetNotes = (notes || '').trim();
        if (normCutNotes !== normTargetNotes) return false;

        const normCutOrig = (cut.originalCutName || '').trim();
        const normTargetOrig = (originalCutName || '').trim();
        if (normCutOrig !== normTargetOrig) return false;

        const normCutWrong = (cut.wrongLabel || '').trim();
        const normTargetWrong = (wrongLabel || '').trim();
        if (normCutWrong !== normTargetWrong) return false;

        const cutTags = [...(cut.tagIds || [])].sort().join(',');
        const targetTags = [...(tagIds || [])].sort().join(',');
        if (cutTags !== targetTags) return false;

        return true;
    };

    let nextState = { ...state };

    switch (action.type) {
      case 'ADD_FREEZER': {
        const id = crypto.randomUUID();
        const newFreezer = { 
          id, 
          name: action.payload.name, 
          isSpecial: !!action.payload.isSpecial,
          isLooseOnly: !!action.payload.isLooseOnly,
          isPallet: !!action.payload.isPallet
        };
        nextState.freezers = [...nextState.freezers, newFreezer];
        const looseContainer = { id: id + "_loose", name: "Loose", typeId: "ct4", freezerId: id };
        nextState.containers = [...nextState.containers, looseContainer];
        break;
      }
      case 'EDIT_FREEZER': {
        nextState.freezers = nextState.freezers.map(f => {
          if (f.id === action.payload.id) {
            const isNowSpecial = action.payload.isSpecial !== undefined ? !!action.payload.isSpecial : !!f.isSpecial;
            const isNowLooseOnly = action.payload.isLooseOnly !== undefined ? !!action.payload.isLooseOnly : !!f.isLooseOnly;
            const isNowPallet = action.payload.isPallet !== undefined ? !!action.payload.isPallet : !!f.isPallet;
            
            const existingLoose = nextState.containers.find(c => c.id === f.id + "_loose");
            if (!existingLoose) {
              const looseContainer = { id: f.id + "_loose", name: "Loose", typeId: "ct4", freezerId: f.id };
              nextState.containers = [...nextState.containers, looseContainer];
            } else {
              nextState.containers = nextState.containers.map(c => c.id === f.id + "_loose" ? { ...c, freezerId: f.id } : c);
            }
            return { ...f, name: action.payload.name, isSpecial: isNowSpecial, isLooseOnly: isNowLooseOnly, isPallet: isNowPallet };
          }
          return f;
        });
        break;
      }
      case 'DELETE_FREEZER': {
        const freezerId = action.payload.id;
        const freezer = nextState.freezers.find(f => f.id === freezerId);
        const freezerName = freezer ? freezer.name : 'Unknown Freezer';
        
        // Move any cuts in the freezer's loose container (freezerId + "_loose") to the Sorting Table (staging_loose)
        const looseContId = freezerId + "_loose";
        const looseCuts = (nextState.meatCuts || []).filter(mc => mc.containerId === looseContId);
        if (looseCuts.length > 0) {
          nextState.meatCuts = nextState.meatCuts.map(mc => 
            mc.containerId === looseContId ? { ...mc, containerId: 'staging_loose' } : mc
          );
          nextState = consolidateMeatCutsInContainer('staging_loose', nextState);
        }

        // Remove the freezer's loose container and unassign other containers from this freezer
        nextState.containers = nextState.containers
          .filter(c => c.id !== looseContId)
          .map(c => c.freezerId === freezerId ? { ...c, freezerId: undefined } : c);

        nextState.freezers = nextState.freezers.filter(f => f.id !== freezerId);
        nextState.voiceDictionary = (nextState.voiceDictionary || []).filter(
          (e: any) => !(e.targetType === 'freezer' && e.targetId === freezerId) &&
                      !(e.targetType === 'container' && e.targetId === looseContId)
        );
        const looseDesc = looseCuts.length > 0 ? ` (${looseCuts.length} loose item(s) moved to the Sorting Table)` : '';
        const history = newHistoryEntry(`Freezer "${freezerName}" was permanently deleted. All containers inside were category-retired as unassigned${looseDesc}.`, freezerId, undefined, 'onsite', buildHistoryDetails({ actionType: 'DELETE_FREEZER', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'ADD_CONTAINER': {
        const { id = crypto.randomUUID(), name, freezerId, templateId, imageUrl, icon = 'Folder', deleteOnEmpty = false } = action.payload;
        const trimmedName = name.trim();

        const newContainer = {
          id,
          name: trimmedName,
          freezerId: freezerId || undefined,
          templateId: templateId || undefined,
          imageUrl: imageUrl || undefined,
          icon,
          deleteOnEmpty: !!deleteOnEmpty,
          isArchived: false
        };

        const freezerName = freezerId ? nextState.freezers.find(f => f.id === freezerId)?.name || 'Freezer' : 'Unassigned';
        const description = freezerId 
          ? `Container "${trimmedName}" created and placed in "${freezerName}".` 
          : `Container "${trimmedName}" created as unassigned active container.`;
        const history = newHistoryEntry(description, id, undefined, 'onsite', buildHistoryDetails({ actionType: 'ADD_CONTAINER', undoMode: 'standard' }));

        nextState.containers = [...nextState.containers, newContainer];
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'ADD_CONTAINER_TEMPLATE': {
        const { id = crypto.randomUUID(), name, icon = 'Folder', imageUrl } = action.payload;
        const trimmedName = name.trim();
        const templates = nextState.containerTemplates || [];
        const existing = templates.find((t: any) => t.name.toLowerCase().trim() === trimmedName.toLowerCase());
        if (existing) {
          return res.status(400).json({ error: `A container template named "${trimmedName}" already exists.` });
        }
        const newTemplate = {
          id,
          name: trimmedName,
          icon,
          imageUrl: imageUrl || undefined,
          createdAt: new Date().toISOString()
        };
        nextState.containerTemplates = [...templates, newTemplate];
        const history = newHistoryEntry(`Container Template "${trimmedName}" added to catalog.`, id, undefined, 'system', buildHistoryDetails({ actionType: 'ADD_CONTAINER_TEMPLATE', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'EDIT_CONTAINER_TEMPLATE': {
        const { id, updates } = action.payload;
        const normalizedUpdates = updates ? { ...updates } : {};
        if ('imageUrl' in normalizedUpdates) {
          normalizedUpdates.imageUrl = normalizeImageUrlValue(normalizedUpdates.imageUrl);
        }
        let updatedName = '';
        nextState.containerTemplates = (nextState.containerTemplates || []).map((t: any) => {
          if (t.id === id) {
            const merged = { ...t, ...normalizedUpdates };
            updatedName = merged.name;
            return merged;
          }
          return t;
        });

        if (updates) {
          nextState.containers = nextState.containers.map((c: any) => {
            if (c.templateId === id) {
              return {
                ...c,
                name: normalizedUpdates.name !== undefined ? normalizedUpdates.name : c.name,
                icon: normalizedUpdates.icon !== undefined ? normalizedUpdates.icon : c.icon,
                imageUrl: 'imageUrl' in normalizedUpdates ? normalizedUpdates.imageUrl : c.imageUrl
              };
            }
            return c;
          });
        }

        const history = newHistoryEntry(`Container Template "${updatedName || id}" updated in catalog.`, id, undefined, 'system', buildHistoryDetails({ actionType: 'EDIT_CONTAINER_TEMPLATE', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'DELETE_CONTAINER_TEMPLATE': {
        const { id } = action.payload;
        const template = (nextState.containerTemplates || []).find((t: any) => t.id === id);
        const tplName = template ? template.name : id;
        const tplNameLower = template ? template.name.trim().toLowerCase() : '';
        nextState.containerTemplates = (nextState.containerTemplates || []).filter((t: any) => t.id !== id);

        nextState.containers = nextState.containers.map((c: any) => {
          const matchesId = c.templateId === id;
          const matchesName = tplNameLower && c.name.trim().toLowerCase() === tplNameLower;
          if (matchesId || matchesName) {
            return { ...c, templateId: undefined, deleteOnEmpty: true };
          }
          return c;
        });

        const history = newHistoryEntry(`Container Template "${tplName}" deleted from catalog. Active containers converted to retire on empty.`, id, undefined, 'system', buildHistoryDetails({ actionType: 'DELETE_CONTAINER_TEMPLATE', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'TOGGLE_CONTAINER_ARCHIVED': {
        const { containerId, isArchived } = action.payload;
        const container = nextState.containers.find(c => c.id === containerId);
        if (!container) break;

        nextState.containers = nextState.containers.map(c => 
          c.id === containerId ? { ...c, isArchived: !!isArchived } : c
        );

        let cutsDesc = '';
        if (isArchived) {
          // Relocate cuts to Sorting Table so active inventory is never trapped inside an archived container
          const cutsInContainer = (nextState.meatCuts || []).filter(mc => mc.containerId === containerId);
          if (cutsInContainer.length > 0) {
            nextState.meatCuts = nextState.meatCuts.map(mc => 
              mc.containerId === containerId ? { ...mc, containerId: 'staging_loose' } : mc
            );
            nextState = consolidateMeatCutsInContainer('staging_loose', nextState);
            cutsDesc = ` (${cutsInContainer.length} item(s) moved to the Sorting Table)`;
          }
        }

        const statusText = isArchived ? 'archived' : 'restored/unarchived';
        const history = newHistoryEntry(
          `Container "${container.name}" was ${statusText}${cutsDesc}.`,
          containerId,
          {
            type: 'RESTORE_CONTAINER_ARCHIVE',
            containerId,
            previousIsArchived: container.isArchived,
            previousFreezerId: container.freezerId
          }
        );
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'DELETE_CONTAINER': {
        const { containerId } = action.payload;
        if (containerId === 'staging_loose' || containerId.endsWith('_loose')) {
          break;
        }
        const container = nextState.containers.find(c => c.id === containerId);
        if (!container) break;

        const containerName = container.name || 'Unknown Container';
        const oldFreezer = (nextState.freezers || []).find((f: any) => f.id === container.freezerId);
        const freezerPhrase = oldFreezer ? ` (removed from ${oldFreezer.name})` : '';

        // Relocate any cuts inside this container to the Sorting Table (staging_loose)
        const cutsInContainer = (nextState.meatCuts || []).filter(mc => mc.containerId === containerId);
        if (cutsInContainer.length > 0) {
          nextState.meatCuts = nextState.meatCuts.map(mc => 
            mc.containerId === containerId ? { ...mc, containerId: 'staging_loose' } : mc
          );
          nextState = consolidateMeatCutsInContainer('staging_loose', nextState);
        }

        const cutsDesc = cutsInContainer.length > 0 ? ` and ${cutsInContainer.length} item(s) moved to the Sorting Table (Staging Area)` : '';
        const history = newHistoryEntry(
          `Container "${containerName}" was archived${freezerPhrase}${cutsDesc}.`,
          containerId,
          {
            type: 'RESTORE_DELETED_CONTAINER',
            container: { ...container },
            cutsMovedToStaging: cutsInContainer.map(c => ({ id: c.id, previousContainerId: containerId }))
          }
        );
        nextState.history = addHistory(nextState, history);

        // Archive active container instead of hard deleting to preserve historical records and rollback support
        nextState.containers = nextState.containers.map(c => 
          c.id === containerId ? { ...c, freezerId: undefined, isArchived: true } : c
        );
        break;
      }
      case 'ADD_PRODUCT': {
        const product = { ...action.payload.product };
        if (!product.barcode && product.productNumbers && product.productNumbers.length > 0 && product.productNumbers[0]) {
          product.barcode = generateDefaultUpcABarcode(product.productNumbers[0]);
        }
        nextState.products = [...nextState.products, product];
        
        // Sync to customLists
        nextState.customLists = (nextState.customLists || []).map(cl => {
          let nextItems = [...(cl.items || [])];
          const hasItem = nextItems.some(item => item.productId === product.id);
          const shouldHave = product.listActive?.[cl.id] === true;

          if (shouldHave) {
            if (!hasItem) {
              const t = product.listThresholds?.[cl.id];
              const cs = product.listControlSources?.[cl.id];
              nextItems.push({
                productId: product.id,
                notes: product.listNotes?.[cl.id] || '',
                addedAt: new Date().toISOString(),
                controlSource: cs || 'onsite_count',
                threshold: t !== undefined && t !== null ? t : undefined
              });
            } else {
              nextItems = nextItems.map(item => {
                if (item.productId !== product.id) return item;
                const nextItem = { ...item };
                if (product.listThresholds) {
                  const t = product.listThresholds[cl.id];
                  nextItem.threshold = t !== undefined && t !== null ? t : undefined;
                }
                if (product.listControlSources) {
                  const cs = product.listControlSources[cl.id];
                  nextItem.controlSource = cs || 'onsite_count';
                }
                if (product.listNotes) {
                  nextItem.notes = product.listNotes[cl.id] || '';
                }
                return nextItem;
              });
            }
          } else {
            if (product.listActive?.[cl.id] === false) {
              nextItems = nextItems.filter(item => item.productId !== product.id);
            } else {
              nextItems = nextItems.map(item => {
                if (item.productId !== product.id) return item;
                const nextItem = { ...item };
                if (product.listThresholds) {
                  const t = product.listThresholds[cl.id];
                  nextItem.threshold = t !== undefined && t !== null ? t : undefined;
                }
                if (product.listControlSources) {
                  const cs = product.listControlSources[cl.id];
                  nextItem.controlSource = cs || 'onsite_count';
                }
                if (product.listNotes) {
                  nextItem.notes = product.listNotes[cl.id] || '';
                }
                return nextItem;
              });
            }
          }
          return { ...cl, items: nextItems };
        });
        break;
      }
      case 'EDIT_PRODUCT': {
        const { productId, updates } = action.payload;
        const normalizedUpdates = updates ? { ...updates } : {};
        if ('imageUrl' in normalizedUpdates) {
          normalizedUpdates.imageUrl = normalizeImageUrlValue(normalizedUpdates.imageUrl);
        }
        if ('primalId' in normalizedUpdates) {
          const rawPrimal = normalizedUpdates.primalId;
          normalizedUpdates.primalId = typeof rawPrimal === 'string' && rawPrimal.trim() ? rawPrimal.trim() : undefined;
        }
        nextState.products = nextState.products.map(p => {
          if (p.id === productId) {
            const updated = { ...p, ...normalizedUpdates };
            if (!updated.barcode && updated.productNumbers && updated.productNumbers.length > 0 && updated.productNumbers[0]) {
              updated.barcode = generateDefaultUpcABarcode(updated.productNumbers[0]);
            }
            return updated;
          }
          return p;
        });

        // Sync to customLists items
        nextState.customLists = (nextState.customLists || []).map(cl => {
          let nextItems = [...(cl.items || [])];
          const hasItem = nextItems.some(item => item.productId === productId);
          
          const shouldHave = updates.listActive?.[cl.id] === true;
          const isExplicitActiveSet = updates.listActive !== undefined && updates.listActive[cl.id] !== undefined;

          if (isExplicitActiveSet) {
            if (shouldHave) {
              if (!hasItem) {
                const t = updates.listThresholds?.[cl.id];
                const cs = updates.listControlSources?.[cl.id];
                nextItems.push({
                  productId: productId,
                  notes: updates.listNotes?.[cl.id] || '',
                  addedAt: new Date().toISOString(),
                  controlSource: cs || 'onsite_count',
                  threshold: t !== undefined && t !== null ? t : undefined
                });
              } else {
                nextItems = nextItems.map(item => {
                  if (item.productId !== productId) return item;
                  const nextItem = { ...item };
                  if (updates.listThresholds !== undefined) {
                    const t = updates.listThresholds[cl.id];
                    nextItem.threshold = t !== undefined && t !== null ? t : undefined;
                  }
                  if (updates.listControlSources !== undefined) {
                    const cs = updates.listControlSources[cl.id];
                    nextItem.controlSource = cs || 'onsite_count';
                  }
                  if (updates.listNotes !== undefined) {
                    nextItem.notes = updates.listNotes[cl.id] || '';
                  }
                  return nextItem;
                });
              }
            } else {
              nextItems = nextItems.filter(item => item.productId !== productId);
            }
          } else {
            nextItems = nextItems.map(item => {
              if (item.productId !== productId) return item;
              const nextItem = { ...item };
              if (updates.listThresholds !== undefined) {
                const t = updates.listThresholds[cl.id];
                nextItem.threshold = t !== undefined && t !== null ? t : undefined;
              }
              if (updates.listControlSources !== undefined) {
                const cs = updates.listControlSources[cl.id];
                nextItem.controlSource = cs || 'onsite_count';
              }
              if (updates.listNotes !== undefined) {
                nextItem.notes = updates.listNotes[cl.id] || '';
              }
              return nextItem;
            });
          }
          return { ...cl, items: nextItems };
        });
        break;
      }
      case 'DELETE_PRODUCT': {
        const { productId } = action.payload;
        const product = nextState.products.find(p => p.id === productId);
        const productName = product ? product.name : 'Unknown Product';
        const affectedContainers = Array.from(new Set(
          nextState.meatCuts
            .filter(mc => mc.productId === productId)
            .map(mc => mc.containerId)
        ));
        nextState.products = nextState.products.filter(p => p.id !== productId);
        nextState.meatCuts = nextState.meatCuts.filter(mc => mc.productId !== productId);
        nextState.voiceDictionary = (nextState.voiceDictionary || []).reduce((acc: any[], e: any) => {
          if (e.targetType === 'product' && e.targetId === productId) return acc;
          if (e.targetType === 'bundle' && Array.isArray(e.bundleItems)) {
            const remaining = e.bundleItems.filter((bi: any) => bi.productId !== productId);
            if (remaining.length === 0) return acc;
            acc.push({ ...e, bundleItems: remaining });
            return acc;
          }
          acc.push(e);
          return acc;
        }, []);
        const history = newHistoryEntry(`Product "${productName}" was permanently deleted along with its inventory cuts.`, productId, undefined, 'system', buildHistoryDetails({ actionType: 'DELETE_PRODUCT', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);

        // Process empty checks
        for (const containerId of affectedContainers) {
          nextState = handleEmptyContainer(containerId, nextState, { combineWithLatestHistory: true });
        }
        break;
      }
      case 'BULK_DELETE_PRODUCTS': {
        const { productIds } = action.payload;
        if (!productIds || productIds.length === 0) break;
        
        const affectedContainers = new Set<string>();
        const deletedNames: string[] = [];
        const deletedItems: any[] = [];
        
        for (const productId of productIds) {
          const product = nextState.products.find(p => p.id === productId);
          if (product) {
            deletedNames.push(product.name);
            deletedItems.push({ id: product.id, cut: product.name, action: 'Deleted' });
          }
          
          nextState.meatCuts
            .filter(mc => mc.productId === productId)
            .forEach(mc => affectedContainers.add(mc.containerId));
            
          nextState.products = nextState.products.filter(p => p.id !== productId);
          nextState.meatCuts = nextState.meatCuts.filter(mc => mc.productId !== productId);
        }

        const deletedIdSet = new Set(productIds);
        nextState.voiceDictionary = (nextState.voiceDictionary || []).reduce((acc: any[], e: any) => {
          if (e.targetType === 'product' && deletedIdSet.has(e.targetId)) return acc;
          if (e.targetType === 'bundle' && Array.isArray(e.bundleItems)) {
            const remaining = e.bundleItems.filter((bi: any) => !deletedIdSet.has(bi.productId));
            if (remaining.length === 0) return acc;
            acc.push({ ...e, bundleItems: remaining });
            return acc;
          }
          acc.push(e);
          return acc;
        }, []);
        
        const historyMessage = deletedNames.length > 2 
          ? `Bulk deleted ${deletedNames.length} products: ${deletedNames.slice(0, 2).join(', ')} and ${deletedNames.length - 2} other(s) along with their inventory cuts.`
          : `Bulk deleted products: ${deletedNames.join(', ')} along with their inventory cuts.`;
          
        const history = newHistoryEntry(
          historyMessage,
          'bulk-product-delete',
          undefined,
          'system',
          buildHistoryDetails({
            actionType: 'BULK_DELETE_PRODUCTS',
            undoMode: 'audit_only',
            itemCount: deletedNames.length,
            items: deletedItems
          })
        );
        nextState.history = addHistory(nextState, history);
        
        for (const containerId of Array.from(affectedContainers)) {
          nextState = handleEmptyContainer(containerId, nextState, { combineWithLatestHistory: true });
        }
        break;
      }
      case 'BULK_EDIT_PRODUCTS': {
        const { productIds, updates } = action.payload;
        if (!productIds || productIds.length === 0) break;
        
        const editedNames: string[] = [];
        const editedItems: any[] = [];
        nextState.products = nextState.products.map(p => {
          if (productIds.includes(p.id)) {
            editedNames.push(p.name);
            editedItems.push({ id: p.id, cut: p.name, action: 'Updated' });
            let nextTags = p.defaultTagIds || [];
            if (updates.defaultTagIds !== undefined) {
              if (updates.defaultTagsMode === 'replace') {
                nextTags = updates.defaultTagIds;
              } else { // append
                nextTags = Array.from(new Set([...nextTags, ...updates.defaultTagIds]));
              }
            }
            const nextPrimalPatch =
              updates.primalId !== undefined
                ? { primalId: typeof updates.primalId === 'string' && updates.primalId.trim() ? updates.primalId.trim() : undefined }
                : {};
            return {
              ...p,
              ...(updates.primaryCategory !== undefined ? { primaryCategory: updates.primaryCategory } : {}),
              ...(updates.subCategory !== undefined ? { subCategory: updates.subCategory } : {}),
              ...nextPrimalPatch,
              ...(updates.defaultTagIds !== undefined ? { defaultTagIds: nextTags } : {}),
              ...(updates.isArchived !== undefined ? { isArchived: updates.isArchived } : {})
            };
          }
          return p;
        });
        
        const updateDescriptionDetails: string[] = [];
        if (updates.primaryCategory !== undefined) updateDescriptionDetails.push(`primary category to "${updates.primaryCategory}"`);
        if (updates.subCategory !== undefined) updateDescriptionDetails.push(`subcategory to "${updates.subCategory}"`);
        if (updates.primalId !== undefined) {
          if (updates.primalId) {
            const matchedPrimal = (nextState.speciesPrimals || []).find((sp: any) => sp.id === updates.primalId);
            updateDescriptionDetails.push(`primal to "${matchedPrimal?.name || updates.primalId}"`);
          } else {
            updateDescriptionDetails.push('cleared primal cut');
          }
        }
        if (updates.defaultTagIds !== undefined) {
          const modeWord = updates.defaultTagsMode === 'append' ? 'appended' : 'replaced';
          const tagNames = updates.defaultTagIds.length > 0 ? updates.defaultTagIds.join(', ') : 'none';
          updateDescriptionDetails.push(`${modeWord} default tags (${tagNames})`);
        }
        
        const changeDesc = updateDescriptionDetails.join(' and ');
        const historyMessage = editedNames.length > 2
          ? `Bulk changed ${changeDesc} for ${editedNames.length} products: ${editedNames.slice(0, 2).join(', ')} and ${editedNames.length - 2} others.`
          : `Bulk changed ${changeDesc} for products: ${editedNames.join(', ')}.`;
          
        const history = newHistoryEntry(
          historyMessage,
          'bulk-product-edit',
          undefined,
          'system',
          buildHistoryDetails({
            actionType: 'BULK_EDIT_PRODUCTS',
            undoMode: 'audit_only',
            itemCount: editedNames.length,
            changedFields: Object.keys(updates || {}),
            items: editedItems
          })
        );
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'DELETE_CATEGORY': {
        const { name, type, parentPrimary } = action.payload;
        let productsToDelete: any[] = [];
        if (type === 'primary') {
          productsToDelete = nextState.products.filter(p => p.primaryCategory === name);
          nextState.products = nextState.products.filter(p => p.primaryCategory !== name);
          if (nextState.categories) {
            nextState.categories = nextState.categories.filter((c: any) => !(c.type === 'primary' && c.name === name) && !(c.type === 'sub' && c.parentPrimary === name));
          }
        } else {
          productsToDelete = nextState.products.filter(p => p.subCategory === name && (!parentPrimary || p.primaryCategory === parentPrimary));
          nextState.products = nextState.products.filter(p => !(p.subCategory === name && (!parentPrimary || p.primaryCategory === parentPrimary)));
          if (nextState.categories) {
            nextState.categories = nextState.categories.filter((c: any) => !(c.type === 'sub' && c.name === name && (!parentPrimary || c.parentPrimary === parentPrimary)));
          }
        }
        const deleteProductIds = productsToDelete.map(p => p.id);
        const affectedContainers = Array.from(new Set(
          nextState.meatCuts
            .filter(mc => deleteProductIds.includes(mc.productId))
            .map(mc => mc.containerId)
        ));
        nextState.meatCuts = nextState.meatCuts.filter(mc => !deleteProductIds.includes(mc.productId));
        const history = newHistoryEntry(
          `Category "${name}" (${type}) was permanently deleted along with its ${productsToDelete.length} products.`,
          'category-delete',
          undefined,
          'system',
          buildHistoryDetails({
            actionType: 'DELETE_CATEGORY',
            undoMode: 'audit_only',
            itemCount: productsToDelete.length,
            items: productsToDelete.map(p => ({ id: p.id, cut: p.name, action: 'Deleted' }))
          })
        );
        nextState.history = addHistory(nextState, history);

        // Process empty checks
        for (const containerId of affectedContainers) {
          nextState = handleEmptyContainer(containerId, nextState, { combineWithLatestHistory: true });
        }
        break;
      }
      case 'ADD_MEAT_CUT': {
        const { id, productId, quantity, containerId, notes, tagIds, originalCutName } = action.payload;
        const product = nextState.products.find(p => p.id === productId);
        if (!product) return res.status(400).json({ error: 'Product not found.' });

        const numericQuantity = Number(quantity);
        if (!Number.isFinite(numericQuantity) || numericQuantity <= 0) {
          return res.status(400).json({ error: 'Quantity must be greater than zero.' });
        }

        // Auto-provision missing loose container for valid freezers or staging
        if (typeof containerId === 'string' && containerId.endsWith('_loose') && !nextState.containers.some(c => c.id === containerId)) {
          if (containerId === 'staging_loose') {
            nextState.containers = [
              ...nextState.containers,
              { id: 'staging_loose', name: 'Loose', icon: 'loose' }
            ];
          } else {
            const targetFreezerId = containerId.slice(0, -'_loose'.length);
            const targetFreezer = nextState.freezers.find(f => f.id === targetFreezerId);
            if (targetFreezer) {
              nextState.containers = [
                ...nextState.containers,
                { id: containerId, name: 'Loose', freezerId: targetFreezer.id, icon: 'loose' }
              ];
            }
          }
        }

        const productDefaultTagIds = product.defaultTagIds || [];
        const finalTagIds = tagIds || productDefaultTagIds;

        const existingCut = nextState.meatCuts.find(mc => mc.containerId === containerId && isSameVariant(mc, productId, notes, finalTagIds, originalCutName));

        if (existingCut) {
          const newQuantity = existingCut.quantity + numericQuantity;
          const combinedTagIds = Array.from(new Set([...(existingCut.tagIds || []), ...finalTagIds]));
          const existingNotes = (existingCut.notes || '').trim();
          const newNotes = (notes || '').trim();
          let combinedNotes = existingCut.notes;
          if (newNotes) {
            if (!existingNotes) combinedNotes = newNotes;
            else if (!existingNotes.includes(newNotes)) combinedNotes = `${existingNotes} | ${newNotes}`;
          }
          const existingOriginal = (existingCut.originalCutName || '').trim();
          const newOriginal = (originalCutName || '').trim();
          let combinedOriginal = existingCut.originalCutName;
          if (newOriginal) {
            if (!existingOriginal) combinedOriginal = newOriginal;
            else if (!existingOriginal.includes(newOriginal)) combinedOriginal = `${existingOriginal} | ${newOriginal}`;
          }
          const locPhrase = getLocationPhrase(containerId, nextState);
          
          nextState.meatCuts = nextState.meatCuts.map(mc => mc.id === existingCut.id ? { ...mc, quantity: newQuantity, tagIds: combinedTagIds, notes: combinedNotes, originalCutName: combinedOriginal } : mc);
          const history = newHistoryEntry(`Added ${numericQuantity}x "${product.name}" ${locPhrase}, new total ${newQuantity}.`, existingCut.id);
          nextState.history = addHistory(nextState, history);
        } else {
          const combinedTagIds = [...finalTagIds];
          const requestedId =
            typeof id === 'string' &&
            id.trim().length > 0 &&
            !nextState.meatCuts.some(mc => mc.id === id.trim())
              ? id.trim()
              : crypto.randomUUID();

          const newMeatCut = { 
            id: requestedId, 
            productId, 
            quantity: numericQuantity, 
            containerId, 
            notes,
            tagIds: combinedTagIds,
            originalCutName: originalCutName || undefined
          };
          const locPhrase = getLocationPhrase(containerId, nextState);
          const history = newHistoryEntry(`${numericQuantity}x "${product.name}" added ${locPhrase}.`, newMeatCut.id);
          nextState.meatCuts = [...nextState.meatCuts, newMeatCut];
          nextState.history = addHistory(nextState, history);
        }
        break;
      }
      case 'BATCH_UPDATE_MEAT_QUANTITY': {
        const { updates } = action.payload; // Record<meatCutId, newQuantity>
        
        let anyChanges = false;
        const previousQuantities: Record<string, number> = {};
        const previousCuts: any[] = [];
        const affectedContainerIds = new Set<string>();

        for (const [meatCutId, newQuantity] of Object.entries(updates)) {
            const meatCut = nextState.meatCuts.find(m => m.id === meatCutId);
            if (!meatCut) continue;
            
            const product = nextState.products.find(p => p.id === meatCut.productId);
            if (!product) continue;

            if (meatCut.quantity !== newQuantity) {
                previousQuantities[meatCutId] = meatCut.quantity;
                previousCuts.push({ ...meatCut });
                if (meatCut.containerId) affectedContainerIds.add(meatCut.containerId);

                const contBefore = nextState.containers.find((c: any) => c.id === meatCut.containerId);
                const locPhrase = getLocationPhrase(meatCut.containerId, nextState);
                const history = newHistoryEntry(`Quantity of "${product.name}" ${locPhrase} changed from ${meatCut.quantity} to ${newQuantity} (batch).`, meatCutId, {
                    type: 'RESTORE_MEAT_CUT_QUANTITY',
                    meatCutId,
                    previousQuantity: meatCut.quantity,
                    productId: meatCut.productId,
                    containerId: meatCut.containerId,
                    notes: meatCut.notes,
                    tagIds: meatCut.tagIds,
                    originalCutName: meatCut.originalCutName,
                    container: contBefore ? { ...contBefore, previousFreezerId: contBefore.freezerId, isArchived: false } : undefined
                });
                nextState.history = addHistory(nextState, history);
                meatCut.quantity = newQuantity;
                anyChanges = true;
            }
        }
        
        if (anyChanges) {
            // Collect containers before possible empty cleanup
            const previousContainers = (nextState.containers || [])
              .filter((c: any) => affectedContainerIds.has(c.id))
              .map((c: any) => ({ ...c }));

            // Remove zero-quantity items and cleanup containers
            const emptyContainerIds = new Set<string>();
            nextState.meatCuts = nextState.meatCuts.filter(m => {
                if (m.quantity <= 0) {
                    emptyContainerIds.add(m.containerId);
                    return false;
                }
                return true;
            });

            // Cleanup containers that became empty (combined into latest history)
            for (const containerId of emptyContainerIds) {
                nextState = handleEmptyContainer(containerId, nextState, { combineWithLatestHistory: true });
            }
        }
        break;
      }
      case 'UPDATE_MEAT_QUANTITY': {
        const { meatCutId, newQuantity } = action.payload;
        const meatCut = nextState.meatCuts.find(m => m.id === meatCutId);
        if (!meatCut) return res.status(400).json({ error: 'Meat Cut not found.' });
        const product = nextState.products.find(p => p.id === meatCut.productId);
        if (!product) return res.status(400).json({ error: 'Product not found.' });

        const contBefore = nextState.containers.find((c: any) => c.id === meatCut.containerId);
        const locPhrase = getLocationPhrase(meatCut.containerId, nextState);
        const history = newHistoryEntry(
          `Quantity of "${product.name}" ${locPhrase} changed from ${meatCut.quantity} to ${newQuantity}.`,
          meatCutId,
          {
            type: 'RESTORE_MEAT_CUT_QUANTITY',
            meatCutId,
            previousQuantity: meatCut.quantity,
            productId: meatCut.productId,
            containerId: meatCut.containerId,
            notes: meatCut.notes,
            tagIds: meatCut.tagIds,
            originalCutName: meatCut.originalCutName,
            container: contBefore ? { ...contBefore, previousFreezerId: contBefore.freezerId, isArchived: false } : undefined
          }
        );
        const updatedMeatCuts = nextState.meatCuts.map(m => 
            m.id === meatCutId ? { ...m, quantity: newQuantity } : m
        ).filter(m => m.quantity > 0);
        
        nextState.meatCuts = updatedMeatCuts;
        nextState.history = addHistory(nextState, history);
        nextState = handleEmptyContainer(meatCut.containerId, nextState, { combineWithLatestHistory: true });
        break;
      }
      case 'UPDATE_MEAT_NOTES': {
        const { meatCutId, notes, originalCutName } = action.payload;
        const meatCut = nextState.meatCuts.find(m => m.id === meatCutId);
        if (!meatCut) return res.status(400).json({ error: 'Meat Cut not found.' });
        const product = nextState.products.find(p => p.id === meatCut.productId);
        
        meatCut.notes = notes;
        meatCut.originalCutName = originalCutName || undefined;
        const locPhrase = getLocationPhrase(meatCut.containerId, nextState);
        const history = newHistoryEntry(`Notes for "${product?.name || 'Item'}" ${locPhrase} updated.`, meatCutId);
        nextState.history = addHistory(nextState, history);
        
        nextState = consolidateMeatCutsInContainer(meatCut.containerId, nextState);
        break;
      }
      case 'SPLIT_MEAT_CUT': {
        const { meatCutId, splitQuantity, notes, tagIds } = action.payload;
        const sourceCut = nextState.meatCuts.find(m => m.id === meatCutId);
        if (!sourceCut) return res.status(400).json({ error: 'Source meat cut not found.' });

        const qtyToSplit = Math.floor(Number(splitQuantity) || 0);
        if (qtyToSplit <= 0 || qtyToSplit >= sourceCut.quantity) {
          return res.status(400).json({ error: 'Invalid split quantity.' });
        }

        const product = nextState.products.find(p => p.id === sourceCut.productId);
        const container = nextState.containers.find(c => c.id === sourceCut.containerId);
        if (!product || !container) return res.status(400).json({ error: 'Product or Container not found.' });

        // Reduce source cut quantity
        sourceCut.quantity -= qtyToSplit;

        const newNotes = notes !== undefined ? notes.trim() : (sourceCut.notes || '').trim();
        const newTagIds = tagIds !== undefined ? tagIds : (sourceCut.tagIds || []);

        const newSplitCut: any = {
          id: crypto.randomUUID(),
          productId: sourceCut.productId,
          quantity: qtyToSplit,
          containerId: sourceCut.containerId,
          notes: newNotes || undefined,
          tagIds: newTagIds.length > 0 ? newTagIds : undefined,
          originalCutName: sourceCut.originalCutName
        };

        nextState.meatCuts = [...nextState.meatCuts, newSplitCut];

        // Auto consolidate in case the target notes/tags match an existing row in this container
        nextState = consolidateMeatCutsInContainer(sourceCut.containerId, nextState);

        const locPhrase = getLocationPhrase(sourceCut.containerId, nextState);
        const history = newHistoryEntry(`Split ${qtyToSplit}x "${product.name}" in ${locPhrase}${newNotes ? ` (Note: "${newNotes}")` : ''}.`, newSplitCut.id);
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'CORRECT_MEAT_LABEL': {
        const { meatCutId, correctProductId, notes } = action.payload;
        const meatCut = nextState.meatCuts.find(m => m.id === meatCutId);
        if (!meatCut) return res.status(400).json({ error: 'Meat Cut not found.' });
        
        const oldProduct = nextState.products.find(p => p.id === meatCut.productId);
        const newProduct = nextState.products.find(p => p.id === correctProductId);
        if (!newProduct) return res.status(400).json({ error: 'Selected product not found.' });
        
        const oldName = oldProduct ? oldProduct.name : 'Unknown Cut';
        
        // Store original productId in wrongLabel column if not already set
        if (!meatCut.wrongLabel) {
          meatCut.wrongLabel = meatCut.productId;
        }
        meatCut.isWrongLabel = true;
        if (!meatCut.originalCutName) {
          meatCut.originalCutName = oldName;
        }
        
        // Set the meat cut's product to the new correct product ID
        meatCut.productId = correctProductId;
        if (notes !== undefined) {
          meatCut.notes = notes;
        }
        
        const locPhrase = getLocationPhrase(meatCut.containerId, nextState);
        const history = newHistoryEntry(`Label corrected: Changed from "${oldName}" to "${newProduct.name}" ${locPhrase}.`, meatCutId);
        nextState.history = addHistory(nextState, history);
        
        break;
      }
      case 'CORRECT_OFFSITE_LABEL': {
        const { entryId, correctProductId, notes } = action.payload;
        const entry = nextState.offSiteEntries.find(e => e.id === entryId);
        if (!entry) return res.status(400).json({ error: 'Offsite Entry not found.' });
        const priorEntry = { ...entry };
        
        let oldCutsName = '';
        if (entry.productId) {
          const product = nextState.products.find(p => p.id === entry.productId);
          if (product) {
            oldCutsName = product.name;
          }
        }
        if (!oldCutsName) {
          oldCutsName = entry.cuts || entry.originalCutName || 'Unknown Cut';
        }
        const newProduct = nextState.products.find(p => p.id === correctProductId);
        if (!newProduct) return res.status(400).json({ error: 'Selected product not found.' });
        
        // Store original productId in wrongLabel column if not already set
        if (!entry.wrongLabel) {
          let origProdId = entry.productId;
          if (!origProdId) {
            const matchedOrig = nextState.products.find(p => p.name.trim().toLowerCase() === oldCutsName.trim().toLowerCase());
            if (matchedOrig) origProdId = matchedOrig.id;
          }
          entry.wrongLabel = origProdId || oldCutsName;
        }
        entry.isWrongLabel = true;
        entry.productId = correctProductId;
        entry.cuts = newProduct.name;
        if (notes !== undefined) {
          entry.notes = notes;
        }
        
        const history = newHistoryEntry(
          `Offsite Label corrected: Changed from "${oldCutsName}" to "${newProduct.name}"${entry.serial ? ` (SN ${entry.serial})` : ''}.`,
          entryId,
          { type: 'RESTORE_OFFSITE_ENTRY', previousEntry: priorEntry },
          'offsite',
          buildHistoryDetails({
            actionType: 'CORRECT_OFFSITE_LABEL',
            undoMode: 'standard',
            locationName: entry.location,
            palletName: entry.currentLocation || entry.pallet,
            items: [buildOffSiteEntryPreviewItem(entry, productById, `${oldCutsName} -> ${newProduct.name}`)]
          })
        );
        nextState.history = addHistory(nextState, history);
        
        break;
      }
      case 'BULK_CORRECT_OFFSITE_LABEL': {
        const { entryIds, correctProductId, notes } = action.payload;
        const newProduct = nextState.products.find(p => p.id === correctProductId);
        if (!newProduct) return res.status(400).json({ error: 'Selected product not found.' });
        
        const correctedItems: any[] = [];
        for (const entryId of entryIds) {
          const entry = nextState.offSiteEntries.find(e => e.id === entryId);
          if (entry) {
            let oldCutsName = '';
            if (entry.productId) {
              const product = nextState.products.find(p => p.id === entry.productId);
              if (product) {
                oldCutsName = product.name;
              }
            }
            if (!oldCutsName) {
              oldCutsName = entry.cuts || entry.originalCutName || 'Unknown Cut';
            }
            if (!entry.wrongLabel) {
              let origProdId = entry.productId;
              if (!origProdId) {
                const matchedOrig = nextState.products.find(p => p.name.trim().toLowerCase() === oldCutsName.trim().toLowerCase());
                if (matchedOrig) origProdId = matchedOrig.id;
              }
              entry.wrongLabel = origProdId || oldCutsName;
            }
            entry.isWrongLabel = true;
            entry.productId = correctProductId;
            entry.cuts = newProduct.name;
            if (notes !== undefined) {
              entry.notes = notes;
            }
            correctedItems.push(buildOffSiteEntryPreviewItem(entry, productById, `${oldCutsName} -> ${newProduct.name}`));
          }
        }
        if (correctedItems.length > 0) {
          const history = newHistoryEntry(
            `Bulk corrected off-site label to "${newProduct.name}" across ${correctedItems.length} package(s).`,
            'offsite-bulk-edit',
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'BULK_CORRECT_OFFSITE_LABEL',
              undoMode: 'audit_only',
              itemCount: correctedItems.length,
              items: correctedItems
            })
          );
          nextState.history = addHistory(nextState, history);
        }
        break;
      }
      case 'REVERT_MEAT_LABEL': {
        const { meatCutId } = action.payload;
        const meatCut = nextState.meatCuts.find(m => m.id === meatCutId);
        if (!meatCut) return res.status(400).json({ error: 'Meat Cut not found.' });
        if (!meatCut.wrongLabel && !meatCut.originalCutName) return res.status(400).json({ error: 'This item does not have a wrong label correction to revert.' });

        let restoredProductId = meatCut.wrongLabel;
        let restoredName = '';

        if (restoredProductId) {
          const matchedProduct = nextState.products.find(p => p.id === restoredProductId);
          if (matchedProduct) {
            restoredName = matchedProduct.name;
          }
        }

        if (!restoredProductId && meatCut.originalCutName) {
          const originalName = meatCut.originalCutName;
          const matchedProduct = nextState.products.find(p => p.name.trim().toLowerCase() === originalName.trim().toLowerCase());
          if (matchedProduct) {
            restoredProductId = matchedProduct.id;
            restoredName = matchedProduct.name;
          }
        }

        if (!restoredProductId) {
          return res.status(400).json({ error: 'Could not resolve original product to revert to.' });
        }

        meatCut.productId = restoredProductId;
        meatCut.wrongLabel = undefined;
        meatCut.isWrongLabel = undefined;
        meatCut.originalCutName = undefined;

        const locPhrase = getLocationPhrase(meatCut.containerId, nextState);
        const history = newHistoryEntry(`Label correction reverted back to original product "${restoredName || 'Original'}" ${locPhrase}.`, meatCutId, undefined, 'onsite');
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'REVERT_OFFSITE_LABEL': {
        const { entryId } = action.payload;
        const entry = nextState.offSiteEntries.find(e => e.id === entryId);
        if (!entry) return res.status(400).json({ error: 'Offsite Entry not found.' });
        const priorEntry = { ...entry };
        
        let restoredProductId = entry.wrongLabel;
        let restoredName = '';

        if (restoredProductId) {
          const prod = nextState.products.find(p => p.id === restoredProductId);
          if (prod) {
            restoredName = prod.name;
          }
        }

        if (!restoredProductId || !restoredName) {
          const labelToRestore = (entry.originalCutName || entry.cuts || '').trim();
          let matchedProduct = nextState.products.find(p => p.name.trim().toLowerCase() === labelToRestore.toLowerCase());
          if (!matchedProduct && labelToRestore) {
            const cleanName = labelToRestore.replace(/^\d+[a-zA-Z0-9-]*\s+/, '').trim().toLowerCase();
            matchedProduct = nextState.products.find(p => p.name.trim().toLowerCase() === cleanName);
          }
          if (!matchedProduct && labelToRestore) {
            const matchNum = labelToRestore.match(/^(\d+[a-zA-Z0-9-]*)/);
            const num = matchNum ? matchNum[1] : null;
            if (num) {
              matchedProduct = nextState.products.find(p => p.productNumbers && p.productNumbers.some(n => n.toLowerCase() === num.toLowerCase()));
            }
          }
          if (matchedProduct) {
            restoredProductId = matchedProduct.id;
            restoredName = matchedProduct.name;
          }
        }

        entry.productId = restoredProductId || undefined;
        entry.cuts = restoredName || entry.originalCutName || entry.cuts;
        entry.wrongLabel = undefined;
        entry.isWrongLabel = false;

        const history = newHistoryEntry(
          `Offsite Label correction reverted back to original label "${entry.cuts}"${entry.serial ? ` (SN ${entry.serial})` : ''}.`,
          entryId,
          { type: 'RESTORE_OFFSITE_ENTRY', previousEntry: priorEntry },
          'offsite',
          buildHistoryDetails({
            actionType: 'REVERT_OFFSITE_LABEL',
            undoMode: 'standard',
            locationName: entry.location,
            palletName: entry.currentLocation || entry.pallet,
            items: [buildOffSiteEntryPreviewItem(entry, productById, 'Label reverted')]
          })
        );
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'BULK_REVERT_OFFSITE_LABEL': {
        const { entryIds } = action.payload;
        const revertedItems: any[] = [];
        for (const entryId of entryIds) {
          const entry = nextState.offSiteEntries.find(e => e.id === entryId);
          if (entry) {
            let restoredProductId = entry.wrongLabel;
            let restoredName = '';

            if (restoredProductId) {
              const prod = nextState.products.find(p => p.id === restoredProductId);
              if (prod) {
                restoredName = prod.name;
              }
            }

            if (!restoredProductId || !restoredName) {
              const labelToRestore = (entry.originalCutName || entry.cuts || '').trim();
              let matchedProduct = nextState.products.find(p => p.name.trim().toLowerCase() === labelToRestore.toLowerCase());
              if (!matchedProduct && labelToRestore) {
                const cleanName = labelToRestore.replace(/^\d+[a-zA-Z0-9-]*\s+/, '').trim().toLowerCase();
                matchedProduct = nextState.products.find(p => p.name.trim().toLowerCase() === cleanName);
              }
              if (!matchedProduct && labelToRestore) {
                const matchNum = labelToRestore.match(/^(\d+[a-zA-Z0-9-]*)/);
                const num = matchNum ? matchNum[1] : null;
                if (num) {
                  matchedProduct = nextState.products.find(p => p.productNumbers && p.productNumbers.some(n => n.toLowerCase() === num.toLowerCase()));
                }
              }
              if (matchedProduct) {
                restoredProductId = matchedProduct.id;
                restoredName = matchedProduct.name;
              }
            }

            entry.productId = restoredProductId || undefined;
            entry.cuts = restoredName || entry.originalCutName || entry.cuts;
            entry.wrongLabel = undefined;
            entry.isWrongLabel = false;
            revertedItems.push(buildOffSiteEntryPreviewItem(entry, productById, 'Label reverted'));
          }
        }
        if (revertedItems.length > 0) {
          const history = newHistoryEntry(
            `Bulk reverted off-site label corrections on ${revertedItems.length} package(s).`,
            'offsite-bulk-edit',
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'BULK_REVERT_OFFSITE_LABEL',
              undoMode: 'audit_only',
              itemCount: revertedItems.length,
              items: revertedItems
            })
          );
          nextState.history = addHistory(nextState, history);
        }
        break;
      }
      case 'TOGGLE_MEAT_TAG': {
        const { meatCutId, tagId } = action.payload;
        nextState.meatCuts = nextState.meatCuts.map(mc => {
          if (mc.id === meatCutId) {
            const currentTagIds = mc.tagIds || [];
            const isTagSet = currentTagIds.includes(tagId);
            const nextTagIds = isTagSet 
              ? currentTagIds.filter(id => id !== tagId) 
              : [...currentTagIds, tagId];
            
            return {
              ...mc,
              tagIds: nextTagIds
            };
          }
          return mc;
        });
        
        const mc = nextState.meatCuts.find(m => m.id === meatCutId);
        const product = nextState.products.find(p => p.id === mc?.productId);
        const tag = nextState.tags?.find(t => t.id === tagId);
        if (mc && product && tag) {
          const isSet = mc.tagIds?.includes(tagId);
          const tagStateStr = isSet ? 'assigned to' : 'removed from';
          const locPhrase = getLocationPhrase(mc.containerId, nextState);
          const history = newHistoryEntry(`Tag "${tag.name}" was ${tagStateStr} item "${product.name}" ${locPhrase}.`, mc.containerId, undefined, 'onsite');
          nextState.history = addHistory(nextState, history);
        }
        if (mc) {
          nextState = consolidateMeatCutsInContainer(mc.containerId, nextState);
        }
        break;
      }
      case 'ADD_TAG': {
        const { tag } = action.payload;
        nextState.tags = [...(nextState.tags || []), tag];
        const history = newHistoryEntry(`Created a new tag "${tag.name}".`, tag.id, undefined, 'system', buildHistoryDetails({ actionType: 'ADD_TAG', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'EDIT_TAG': {
        const { tagId, updates } = action.payload;
        nextState.tags = (nextState.tags || []).map(t => t.id === tagId ? { ...t, ...updates } : t);
        const tag = nextState.tags?.find(t => t.id === tagId);
        const history = newHistoryEntry(`Tag "${tag?.name || 'Tag'}" details updated.`, tagId, undefined, 'system', buildHistoryDetails({ actionType: 'EDIT_TAG', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'DELETE_TAG': {
        const { tagId } = action.payload;
        const tag = nextState.tags?.find(t => t.id === tagId);
        nextState.tags = (nextState.tags || []).filter(t => t.id !== tagId);
        // Unassign this tag from any products' defaults
        nextState.products = nextState.products.map(p => {
          if (p.defaultTagIds && p.defaultTagIds.includes(tagId)) {
            return { ...p, defaultTagIds: p.defaultTagIds.filter(id => id !== tagId) };
          }
          return p;
        });
        // Unassign this tag from any meat cuts
        nextState.meatCuts = nextState.meatCuts.map(mc => {
          if (mc.tagIds && mc.tagIds.includes(tagId)) {
            const nextTagIds = (mc.tagIds || []).filter(id => id !== tagId);
            return { ...mc, tagIds: nextTagIds };
          }
          return mc;
        });
        const history = newHistoryEntry(`Tag "${tag?.name || 'Tag'}" was permanently deleted.`, tagId, undefined, 'system', buildHistoryDetails({ actionType: 'DELETE_TAG', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'ADD_VOICE_DICTIONARY_ENTRY': {
        const rawEntry = action.payload?.entry;
        const spokenPhrase = String(rawEntry?.spokenPhrase || '').trim();
        const targetType = rawEntry?.targetType;
        if (!spokenPhrase) {
          return res.status(400).json({ error: 'Spoken word or phrase cannot be empty.' });
        }
        const isRewriteType = targetType === 'phrase' || targetType === 'command';
        const isBundleType = targetType === 'bundle';
        if (!['product', 'bundle', 'container', 'freezer', 'command', 'phrase'].includes(targetType)) {
          return res.status(400).json({ error: 'Invalid voice dictionary target type.' });
        }
        if (isRewriteType && !String(rawEntry?.replacementText || '').trim()) {
          return res.status(400).json({ error: 'Replacement command or phrase text is required.' });
        }
        let normalizedBundleItems: Array<{ productId: string; quantity: number }> | undefined;
        if (isBundleType) {
          const rawItems = Array.isArray(rawEntry?.bundleItems) ? rawEntry.bundleItems : [];
          const mergedMap = new Map<string, number>();
          for (const bi of rawItems) {
            const pid = String(bi?.productId || '').trim();
            if (!pid) continue;
            const qty = Math.max(1, Math.round(Number(bi?.quantity) || 1));
            mergedMap.set(pid, (mergedMap.get(pid) || 0) + qty);
          }
          normalizedBundleItems = Array.from(mergedMap.entries()).map(([productId, quantity]) => ({
            productId,
            quantity
          }));
          if (normalizedBundleItems.length === 0) {
            return res.status(400).json({ error: 'Select at least one product for this pack rule.' });
          }
        } else if (!isRewriteType && !String(rawEntry?.targetId || '').trim()) {
          return res.status(400).json({ error: 'Target entity selection is required.' });
        }
        const entry = {
          id: rawEntry.id || crypto.randomUUID(),
          spokenPhrase,
          targetType,
          targetId: isRewriteType || isBundleType ? undefined : String(rawEntry.targetId).trim(),
          replacementText: isRewriteType ? String(rawEntry.replacementText).trim() : undefined,
          bundleItems: isBundleType ? normalizedBundleItems : undefined,
          notes: rawEntry.notes ? String(rawEntry.notes).trim() : '',
          createdAt: rawEntry.createdAt || new Date().toISOString()
        };
        nextState.voiceDictionary = [...(nextState.voiceDictionary || []), entry];
        const history = newHistoryEntry(`Added voice dictionary rule "${spokenPhrase}" (${targetType}).`, entry.id, undefined, 'system', buildHistoryDetails({ actionType: 'ADD_VOICE_DICTIONARY_ENTRY', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'EDIT_VOICE_DICTIONARY_ENTRY': {
        const { id, updates } = action.payload || {};
        const list = nextState.voiceDictionary || [];
        const existing = list.find((e: any) => e.id === id);
        if (!existing) {
          return res.status(404).json({ error: 'Voice dictionary entry not found.' });
        }
        const nextPhrase = updates?.spokenPhrase !== undefined ? String(updates.spokenPhrase).trim() : existing.spokenPhrase;
        const nextType = updates?.targetType || existing.targetType;
        if (!nextPhrase) {
          return res.status(400).json({ error: 'Spoken word or phrase cannot be empty.' });
        }
        const nextIsRewrite = nextType === 'phrase' || nextType === 'command';
        const nextIsBundle = nextType === 'bundle';
        if (!['product', 'bundle', 'container', 'freezer', 'command', 'phrase'].includes(nextType)) {
          return res.status(400).json({ error: 'Invalid voice dictionary target type.' });
        }
        let nextBundleItems: Array<{ productId: string; quantity: number }> | undefined;
        if (nextIsBundle) {
          const rawItems = updates?.bundleItems !== undefined
            ? (Array.isArray(updates.bundleItems) ? updates.bundleItems : [])
            : (Array.isArray(existing.bundleItems) ? existing.bundleItems : []);
          const mergedMap = new Map<string, number>();
          for (const bi of rawItems) {
            const pid = String(bi?.productId || '').trim();
            if (!pid) continue;
            const qty = Math.max(1, Math.round(Number(bi?.quantity) || 1));
            mergedMap.set(pid, (mergedMap.get(pid) || 0) + qty);
          }
          nextBundleItems = Array.from(mergedMap.entries()).map(([productId, quantity]) => ({
            productId,
            quantity
          }));
          if (nextBundleItems.length === 0) {
            return res.status(400).json({ error: 'Select at least one product for this pack rule.' });
          }
        }
        const updatedEntry = {
          ...existing,
          ...updates,
          spokenPhrase: nextPhrase,
          targetType: nextType,
          targetId: nextIsRewrite || nextIsBundle ? undefined : (updates?.targetId !== undefined ? updates.targetId : existing.targetId),
          replacementText: nextIsRewrite
            ? String(updates?.replacementText !== undefined ? updates.replacementText : (existing.replacementText || '')).trim()
            : undefined,
          bundleItems: nextIsBundle ? nextBundleItems : undefined,
          notes: updates?.notes !== undefined ? String(updates.notes).trim() : existing.notes
        };
        if (nextIsRewrite && !updatedEntry.replacementText) {
          return res.status(400).json({ error: 'Replacement command or phrase text is required.' });
        }
        if (!nextIsRewrite && !nextIsBundle && !updatedEntry.targetId) {
          return res.status(400).json({ error: 'Target entity selection is required.' });
        }
        nextState.voiceDictionary = list.map((e: any) => e.id === id ? updatedEntry : e);
        const history = newHistoryEntry(`Updated voice dictionary rule "${updatedEntry.spokenPhrase}".`, id, undefined, 'system', buildHistoryDetails({ actionType: 'EDIT_VOICE_DICTIONARY_ENTRY', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'DELETE_VOICE_DICTIONARY_ENTRY': {
        const { id } = action.payload || {};
        const list = nextState.voiceDictionary || [];
        const existing = list.find((e: any) => e.id === id);
        nextState.voiceDictionary = list.filter((e: any) => e.id !== id);
        const history = newHistoryEntry(`Deleted voice dictionary rule "${existing?.spokenPhrase || id}".`, id, undefined, 'system', buildHistoryDetails({ actionType: 'DELETE_VOICE_DICTIONARY_ENTRY', undoMode: 'standard' }));
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'RECONCILE_QUANTITIES': {
        const { updates } = action.payload;
        if (!updates || !Array.isArray(updates)) {
          return res.status(400).json({ error: 'Invalid or missing updates array.' });
        }

        for (const update of updates) {
          const { meatCutId, newQuantity } = update;
          const meatCut = nextState.meatCuts.find(m => m.id === meatCutId);
          if (!meatCut) continue;
          
          const product = nextState.products.find(p => p.id === meatCut.productId);
          if (!product) continue;

          const contBefore = nextState.containers.find((c: any) => c.id === meatCut.containerId);
          const locPhrase = getLocationPhrase(meatCut.containerId, nextState);
          const history = newHistoryEntry(`Reconciliation: Quantity of "${product.name}" ${locPhrase} changed from ${meatCut.quantity} to ${newQuantity}.`, meatCutId, {
            type: 'RESTORE_MEAT_CUT_QUANTITY',
            meatCutId,
            previousQuantity: meatCut.quantity,
            productId: meatCut.productId,
            containerId: meatCut.containerId,
            notes: meatCut.notes,
            tagIds: meatCut.tagIds,
            originalCutName: meatCut.originalCutName,
            container: contBefore ? { ...contBefore, previousFreezerId: contBefore.freezerId, isArchived: false } : undefined
          });
          nextState.history = addHistory(nextState, history);

          const updatedMeatCuts = nextState.meatCuts.map(m => 
              m.id === meatCutId ? { ...m, quantity: newQuantity } : m
          ).filter(m => m.quantity > 0);
          
          nextState.meatCuts = updatedMeatCuts;
          nextState = handleEmptyContainer(meatCut.containerId, nextState, { combineWithLatestHistory: true });
        }
        break;
      }
      case 'MOVE_MEAT_QUANTITY': {
        const { meatCutId, productId, newContainerId, quantity, sourceContainerId, notes, tagIds, originalCutName } = action.payload;
        let sourceCut = nextState.meatCuts.find(m => m.id === meatCutId);

        // Fallback 1: if sourceCut is not found by ID, look up by sourceContainerId, productId, and variant details
        if (!sourceCut && sourceContainerId) {
          if (productId) {
            sourceCut = nextState.meatCuts.find(m => m.containerId === sourceContainerId && isSameVariant(m, productId, notes, tagIds, originalCutName));
            if (!sourceCut) {
              sourceCut = nextState.meatCuts.find(m => m.containerId === sourceContainerId && m.productId === productId);
            }
          } else {
            sourceCut = nextState.meatCuts.find(m => m.containerId === sourceContainerId);
          }
        }

        // Fallback 2: if sourceCut is still not found, search by variant anywhere
        if (!sourceCut && productId) {
          sourceCut = nextState.meatCuts.find(m => isSameVariant(m, productId, notes, tagIds, originalCutName));
          if (!sourceCut) {
            sourceCut = nextState.meatCuts.find(m => m.productId === productId);
          }
        }

        const moveQty = Math.min(Number(quantity) || 0, sourceCut ? sourceCut.quantity : 0);
        if (!sourceCut || moveQty <= 0) return res.status(400).json({ error: 'Invalid move source cut.' });

        const actualSourceContainerId = sourceContainerId || sourceCut.containerId;
        const product = nextState.products.find(p => p.id === sourceCut.productId);
        const oldContainer = nextState.containers.find(c => c.id === actualSourceContainerId);
        const newContainer = nextState.containers.find(c => c.id === newContainerId);
        if (!product || !oldContainer || !newContainer) return res.status(400).json({ error: 'Entities not found for move.' });

        const oldLoc = getLocationPhrase(actualSourceContainerId, nextState);
        const newLoc = getLocationPhrase(newContainerId, nextState);

        const newSourceQuantity = sourceCut.quantity - moveQty;
        const resolvedSourceCutId = sourceCut.id;
        nextState.meatCuts = nextState.meatCuts
          .map(mc => mc.id === resolvedSourceCutId ? { ...mc, quantity: newSourceQuantity } : mc)
          .filter(mc => mc.quantity > 0);
        
        const h1 = newHistoryEntry(`Moved ${moveQty}x "${product.name}" from ${oldLoc} to ${newLoc}. Source remaining: ${newSourceQuantity}.`, resolvedSourceCutId, {
          type: 'RESTORE_MOVE_MEAT',
          sourceCutId: resolvedSourceCutId,
          prevSourceQuantity: sourceCut.quantity,
          sourceContainer: oldContainer ? { ...oldContainer, previousFreezerId: oldContainer.freezerId, isArchived: false } : undefined
        });
        nextState.history = addHistory(nextState, h1);

        const destCut = nextState.meatCuts.find(mc => mc.containerId === newContainerId && isSameVariant(mc, sourceCut.productId, sourceCut.notes, sourceCut.tagIds, sourceCut.originalCutName));
        if (destCut) {
          const newDestQuantity = destCut.quantity + moveQty;
          nextState.meatCuts = nextState.meatCuts.map(mc => mc.id === destCut.id ? { ...mc, quantity: newDestQuantity } : mc);
          const h2 = newHistoryEntry(`Moved ${moveQty}x "${product.name}" to ${newLoc} from ${oldLoc}. Destination total: ${newDestQuantity}.`, destCut.id);
          nextState.history = addHistory(nextState, h2);
        } else {
          const newCutInDest = { 
            id: crypto.randomUUID(), 
            productId: sourceCut.productId, 
            containerId: newContainerId, 
            quantity: moveQty, 
            notes: sourceCut.notes,
            tagIds: sourceCut.tagIds ? [...sourceCut.tagIds] : [],
            originalCutName: sourceCut.originalCutName,
            isWrongLabel: (sourceCut as any).isWrongLabel,
            wrongLabel: (sourceCut as any).wrongLabel,
            wrongLabelOriginal: (sourceCut as any).wrongLabelOriginal || sourceCut.originalCutName,
            serial: (sourceCut as any).serial,
            packDate: (sourceCut as any).packDate,
            weight: (sourceCut as any).weight
          };
          nextState.meatCuts = [...nextState.meatCuts, newCutInDest];
          const h3 = newHistoryEntry(`Moved ${moveQty}x "${product.name}" to ${newLoc} from ${oldLoc}.`, newCutInDest.id);
          nextState.history = addHistory(nextState, h3);
        }
        
        // Maintain Staging Area location for target container intact (do not automatically assign it back to the source container's freezer)

        nextState = handleEmptyContainer(actualSourceContainerId, nextState, { combineWithLatestHistory: true });
        break;
      }
      case 'MOVE_CONTAINER': {
        const { containerId, newFreezerId, emptyCuts, deleteCuts } = action.payload;
        const container = nextState.containers.find(c => c.id === containerId);
        if (!container) return res.status(400).json({ error: 'Container not found.' });

        if (newFreezerId === undefined) {
          if (deleteCuts) {
            // Permanently delete all meat cuts inside this container from inventory
            const cutsInContainer = nextState.meatCuts.filter(mc => mc.containerId === containerId);
            const cutsCount = cutsInContainer.length;
            const piecesCount = cutsInContainer.reduce((acc, mc) => acc + (mc.quantity || 0), 0);
            nextState.meatCuts = nextState.meatCuts.filter(mc => mc.containerId !== containerId);

            const isDeleteType = !!container.deleteOnEmpty;
            if (isDeleteType) {
              const history = newHistoryEntry(`Container "${container.name}" was retired and deleted along with all its contents (${cutsCount} item(s), ${piecesCount} total piece(s)).`, containerId);
              const lowerName = container.name.toLowerCase().trim();
              nextState.containers = nextState.containers.filter(c => 
                c.id !== containerId &&
                !( !c.freezerId && c.name.toLowerCase().trim() === lowerName )
              );
              nextState.history = addHistory(nextState, history);
            } else {
              const oldFreezer = nextState.freezers.find(f => f.id === container.freezerId);
              const description = `Container "${container.name}" was retired and kept in the unused container list (moved from "${oldFreezer?.name || 'Unassigned'}"), and all its contents (${cutsCount} item(s), ${piecesCount} total piece(s)) were deleted.`;
              const history = newHistoryEntry(description, containerId);
              nextState.containers = nextState.containers.map(c => c.id === containerId ? { ...c, freezerId: undefined } : c);
              nextState.history = addHistory(nextState, history);
            }
          } else if (emptyCuts) {
            // Automatically empty all meat cuts inside this container to the Sorting Table (staging_loose)
            const cutsInContainer = nextState.meatCuts.filter(mc => mc.containerId === containerId);
            if (cutsInContainer.length > 0) {
              nextState.meatCuts = nextState.meatCuts.map(mc => 
                mc.containerId === containerId ? { ...mc, containerId: 'staging_loose' } : mc
              );
              nextState = consolidateMeatCutsInContainer('staging_loose', nextState);
              const emptyHistory = newHistoryEntry(`Container "${container.name}" was emptied, moving ${cutsInContainer.length} item(s) to the Sorting Table (Staging Area).`, containerId);
              nextState.history = addHistory(nextState, emptyHistory);
            }

            // Determine if it should be completely deleted/retired
            const isDeleteType = !!container.deleteOnEmpty;

            if (isDeleteType) {
              const history = newHistoryEntry(`Container "${container.name}" was emptied and retired.`, containerId);
              const lowerName = container.name.toLowerCase().trim();
              nextState.containers = nextState.containers.filter(c => 
                c.id !== containerId &&
                !( !c.freezerId && c.name.toLowerCase().trim() === lowerName )
              );
              nextState.history = addHistory(nextState, history);
            } else {
              const oldFreezer = nextState.freezers.find(f => f.id === container.freezerId);
              const description = `Container "${container.name}" was emptied and kept in the unused container list (moved from "${oldFreezer?.name || 'Unassigned'}").`;
              const history = newHistoryEntry(description, containerId);
              nextState.containers = nextState.containers.map(c => c.id === containerId ? { ...c, freezerId: undefined } : c);
              nextState.history = addHistory(nextState, history);
            }
          } else {
            // Simple move to Staging table with contents preserved intact
            const oldFreezer = nextState.freezers.find(f => f.id === container.freezerId);
            const description = `Container "${container.name}" moved from "${oldFreezer?.name || 'Unassigned'}" to the Staging/Sorting Area.`;
            const history = newHistoryEntry(description, containerId);
            nextState.containers = nextState.containers.map(c => c.id === containerId ? { ...c, freezerId: undefined } : c);
            nextState.history = addHistory(nextState, history);
          }
        } else {
          // Regular container freezer move
          const oldFreezer = nextState.freezers.find(f => f.id === container.freezerId);
          const newFreezer = newFreezerId ? nextState.freezers.find(f => f.id === newFreezerId) : undefined;
          
          if (newFreezer && newFreezer.isLooseOnly) {
            // Unpack full container into display case loose stocking automatically
            const cutsInContainer = nextState.meatCuts.filter(mc => mc.containerId === containerId);
            const targetLooseContainerId = newFreezerId + "_loose";
            
            cutsInContainer.forEach(cut => {
              if (cut.quantity <= 0) return;
              
              const existingLooseCutIndex = nextState.meatCuts.findIndex(mc => 
                mc.containerId === targetLooseContainerId && 
                isSameVariant(mc, cut.productId, cut.notes, cut.tagIds, cut.originalCutName)
              );
              
              if (existingLooseCutIndex > -1) {
                nextState.meatCuts[existingLooseCutIndex].quantity += cut.quantity;
                if (cut.notes) {
                  const existingNotes = nextState.meatCuts[existingLooseCutIndex].notes;
                  nextState.meatCuts[existingLooseCutIndex].notes = existingNotes 
                    ? `${existingNotes}; ${cut.notes}`
                    : cut.notes;
                }
              } else {
                nextState.meatCuts.push({
                  ...cut,
                  id: 'mc_' + Math.random().toString(36).substr(2, 9),
                  containerId: targetLooseContainerId
                });
              }
            });

            // Remove items of the original unpacked container
            nextState.meatCuts = nextState.meatCuts.filter(mc => mc.containerId !== containerId);

            // Delete or retire the container
            const isDeleteType = !!container.deleteOnEmpty;
            let finalActionDesc = "";

            if (isDeleteType) {
              const lowerName = container.name.toLowerCase().trim();
              nextState.containers = nextState.containers.filter(c => 
                c.id !== containerId &&
                !( !c.freezerId && c.name.toLowerCase().trim() === lowerName )
              );
              finalActionDesc = `Container "${container.name}" was unpacked/unboxed into "${newFreezer.name}" loose layers and retired.`;
            } else {
              nextState.containers = nextState.containers.map(c => c.id === containerId ? { ...c, freezerId: undefined } : c);
              finalActionDesc = `Container "${container.name}" was unboxed into "${newFreezer.name}" loose layers and kept in the unused container list.`;
            }

            const history = newHistoryEntry(finalActionDesc, containerId);
            nextState.history = addHistory(nextState, history);
          } else {
            const description = `Container "${container.name}" moved from "${oldFreezer?.name || 'Unassigned'}" to "${newFreezer?.name || 'Unknown'}".`;
            const history = newHistoryEntry(description, containerId);

            nextState.containers = nextState.containers.map(c => 
              c.id === containerId 
                ? { ...c, freezerId: newFreezerId, deleteOnEmpty: !c.freezerId ? true : c.deleteOnEmpty } 
                : c
            );
            nextState.history = addHistory(nextState, history);
          }
        }
        break;
      }
      case 'EDIT_CONTAINER': {
        const { containerId, updates, applyGlobally } = action.payload;
        const originalContainer = nextState.containers.find(c => c.id === containerId);
        if (!originalContainer) break;

        const normalizedUpdates = updates ? { ...updates } : {};
        if ('imageUrl' in normalizedUpdates) {
          normalizedUpdates.imageUrl = normalizeImageUrlValue(normalizedUpdates.imageUrl);
        }

        if (containerId === 'staging_loose' || containerId.endsWith('_loose') || originalContainer.name.toLowerCase().trim() === 'loose') {
          // Do not allow re-naming core "loose" containers
          if (normalizedUpdates.name) delete normalizedUpdates.name;
        }

        const originalNameLower = originalContainer.name.trim().toLowerCase();
        const originalTplId = originalContainer.templateId;

        if (applyGlobally) {
          // Update ALL active containers with same name or same templateId
          nextState.containers = nextState.containers.map(c => {
            const isSameName = c.name.trim().toLowerCase() === originalNameLower;
            const isSameTpl = originalTplId && c.templateId === originalTplId;
            if (c.id === containerId || isSameName || isSameTpl) {
              return { ...c, ...normalizedUpdates };
            }
            return c;
          });

          // Also update the linked container template in catalog if it exists
          if (nextState.containerTemplates) {
            nextState.containerTemplates = nextState.containerTemplates.map((t: any) => {
              if ((originalTplId && t.id === originalTplId) || t.name.trim().toLowerCase() === originalNameLower) {
                return {
                  ...t,
                  ...(normalizedUpdates.name ? { name: normalizedUpdates.name } : {}),
                  ...('imageUrl' in normalizedUpdates ? { imageUrl: normalizedUpdates.imageUrl } : {})
                };
              }
              return t;
            });
          }
        } else {
          // Update ONLY this single container and break/decouple from template
          const isTemplateContainer = !!originalTplId || (nextState.containerTemplates || []).some((t: any) => t.name.trim().toLowerCase() === originalNameLower);
          nextState.containers = nextState.containers.map(c => {
            if (c.id === containerId) {
              const updated = { ...c, ...normalizedUpdates };
              updated.templateId = undefined;
              if (isTemplateContainer) {
                updated.deleteOnEmpty = true;
              }
              return updated;
            }
            return c;
          });
        }

        const history = newHistoryEntry(`Updated container "${originalContainer.name}".`, containerId);
        nextState.history = addHistory(nextState, history);
        break;
      }
      case 'BULK_ADD_MEAT_CUTS': {
        const { items, containerId } = action.payload;
        const containerName = nextState.containers.find(c => c.id === containerId)?.name || 'Unknown Container';
    
        items.forEach((item: any) => {
            if (!item.productId || item.quantity <= 0) return;
            
            const product = nextState.products.find(p => p.id === item.productId);
            if (!product) return;
    
            const productDefaultTagIds = product.defaultTagIds || [];
            const finalTagIds = item.tagIds || productDefaultTagIds;

            const existingCutIndex = nextState.meatCuts.findIndex(mc => mc.containerId === containerId && isSameVariant(mc, item.productId, item.notes, finalTagIds, item.originalCutName));

            if (existingCutIndex > -1) {
                const existingCut = nextState.meatCuts[existingCutIndex];
                const newQuantity = existingCut.quantity + item.quantity;
                
                const combinedTagIds = Array.from(new Set([...(existingCut.tagIds || []), ...finalTagIds]));
                const existingNotes = (existingCut.notes || '').trim();
                const newNotes = (item.notes || '').trim();
                let combinedNotes = existingCut.notes;
                if (newNotes) {
                  if (!existingNotes) combinedNotes = newNotes;
                  else if (!existingNotes.includes(newNotes)) combinedNotes = `${existingNotes} | ${newNotes}`;
                }
                const existingOriginal = (existingCut.originalCutName || '').trim();
                const newOriginal = (item.originalCutName || '').trim();
                let combinedOriginal = existingCut.originalCutName;
                if (newOriginal) {
                  if (!existingOriginal) combinedOriginal = newOriginal;
                  else if (!existingOriginal.includes(newOriginal)) combinedOriginal = `${existingOriginal} | ${newOriginal}`;
                }
                const locPhrase = getLocationPhrase(containerId, nextState);
                
                nextState.meatCuts[existingCutIndex] = { ...existingCut, quantity: newQuantity, tagIds: combinedTagIds, notes: combinedNotes, originalCutName: combinedOriginal };
                const history = newHistoryEntry(`Added ${item.quantity}x "${product.name}" ${locPhrase}, new total ${newQuantity}.`, existingCut.id);
                nextState.history = addHistory(nextState, history);

            } else {
                const combinedTagIds = [...finalTagIds];

                const newMeatCut = { 
                    id: crypto.randomUUID(), 
                    productId: item.productId, 
                    containerId, 
                    quantity: item.quantity, 
                    notes: item.notes,
                    tagIds: combinedTagIds,
                    originalCutName: item.originalCutName || undefined
                };
                nextState.meatCuts.push(newMeatCut);
                const locPhrase = getLocationPhrase(containerId, nextState);
                const history = newHistoryEntry(`${item.quantity}x "${product.name}" added ${locPhrase}.`, newMeatCut.id);
                nextState.history = addHistory(nextState, history);
            }
        });
        break;
      }
      case 'RENAME_CATEGORY': {
        const { oldName, newName, type } = action.payload;
        if (!newName.trim()) return res.status(400).json({ error: 'New category name is required.' });
        nextState.products = nextState.products.map(p => {
            if (type === 'primary' && p.primaryCategory === oldName) {
                return { ...p, primaryCategory: newName };
            }
            if (type === 'sub' && p.subCategory === oldName) {
                return { ...p, subCategory: newName };
            }
            return p;
        });
        if (nextState.categories) {
          nextState.categories = nextState.categories.map((c: any) => {
            if (type === 'primary' && c.type === 'primary' && c.name === oldName) {
              return { ...c, name: newName };
            }
            if (type === 'sub' && c.type === 'sub' && c.name === oldName) {
              return { ...c, name: newName };
            }
            if (type === 'primary' && c.type === 'sub' && c.parentPrimary === oldName) {
              return { ...c, parentPrimary: newName };
            }
            return c;
          });
        }
        break;
      }
      case 'UPDATE_CATEGORY_DECORATION': {
        const { name, type, parentPrimary, icon } = action.payload;
        if (!nextState.categories) {
          nextState.categories = [];
        }
        
        const existingIdx = nextState.categories.findIndex((c: any) => {
          if (c.type !== type) return false;
          if (c.name.toLowerCase().trim() !== name.toLowerCase().trim()) return false;
          if (type === 'sub') {
            return c.parentPrimary?.toLowerCase().trim() === parentPrimary?.toLowerCase().trim();
          }
          return true;
        });

        const resolvedIcon = icon !== undefined ? (icon === '' || icon === null || icon === 'CLEAR_ICON' ? undefined : icon) : undefined;
        const iconWasProvided = icon !== undefined;

        if (existingIdx > -1) {
          const category = nextState.categories[existingIdx];
          const updatedCategory: any = {
            ...category
          };
          if (iconWasProvided) {
            if (resolvedIcon === undefined) {
              delete updatedCategory.icon;
            } else {
              updatedCategory.icon = resolvedIcon;
            }
          }
          nextState.categories[existingIdx] = updatedCategory;
        } else {
          const newCategory: any = {
            id: crypto.randomUUID(),
            name,
            type,
            parentPrimary
          };
          if (resolvedIcon !== undefined) {
            newCategory.icon = resolvedIcon;
          }
          nextState.categories.push(newCategory);
        }
        break;
      }
      case 'ADD_OFFSITE_ENTRY': {
        const entries = nextState.offSiteEntries || [];
        const entry = action.payload.entry;
        let matchedProduct = entry.productId ? nextState.products?.find(p => p.id === entry.productId) : undefined;
        if (!matchedProduct && (entry.cuts || entry.originalCutName)) {
          const cutName = (entry.cuts || entry.originalCutName || '').trim().toLowerCase();
          matchedProduct = nextState.products?.find(p => p.name.trim().toLowerCase() === cutName);
        }
        const defaultTagIds = matchedProduct?.defaultTagIds || [];
        const finalTagIds = (entry.tagIds && entry.tagIds.length > 0)
          ? entry.tagIds
          : [...defaultTagIds];
        const newEntry = {
          ...entry,
          ...(matchedProduct && !entry.productId ? { productId: matchedProduct.id } : {}),
          tagIds: finalTagIds
        };
        nextState.offSiteEntries = [...entries, newEntry];
        const itemLabel = matchedProduct?.name || newEntry.cuts || newEntry.originalCutName || 'Off-Site Item';
        const locPart = newEntry.location ? ` at "${newEntry.location}"` : '';
        const palletPart = (newEntry.currentLocation || newEntry.pallet) ? ` on pallet "${newEntry.currentLocation || newEntry.pallet}"` : '';
        const hist = newHistoryEntry(
          `Added off-site package "${itemLabel}"${newEntry.serial ? ` (SN ${newEntry.serial})` : ''}${palletPart}${locPart}.`,
          newEntry.id,
          { type: 'DELETE_OFFSITE_ENTRY', entryId: newEntry.id },
          'offsite',
          buildHistoryDetails({
            actionType: 'ADD_OFFSITE_ENTRY',
            undoMode: 'standard',
            locationName: newEntry.location,
            palletName: newEntry.currentLocation || newEntry.pallet,
            items: [buildOffSiteEntryPreviewItem(newEntry, productById, 'Added')]
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      
      case 'ADD_BUTCHER_ORDER': {
        const orders = nextState.butcherOrders || [];
        const offSiteEntries = nextState.offSiteEntries || [];
        const products = nextState.products || [];
        const boxes = nextState.boxes || [];
        
        const locId = action.payload.targetLocation || action.payload.order?.locationId || action.payload.order?.targetLocation;
        const selectedLoc = (nextState.locations || []).find((l: any) => l.id === locId || l.name === locId);
        const locationName = selectedLoc?.name || action.payload.targetLocation || action.payload.order?.targetLocation || '';
        const defaultPalletName = (action.payload.targetPallet || action.payload.order?.targetPallet || action.payload.order?.pallet || '').trim();
        const incomingRecords = action.payload.records || [];
        const previewItems: any[] = [];
        
        incomingRecords.forEach((r: any) => {
          // Find or create product
          const productName = (r.normalizedCutName || r.originalCutName || '').trim();
          let productId = null;
          let matchedProduct: any = undefined;
          if (productName) {
            matchedProduct = r.productId ? products.find((p: any) => p.id === r.productId) : undefined;
            if (!matchedProduct) {
              matchedProduct = products.find((p: any) => p.name.trim().toLowerCase() === productName.toLowerCase());
            }
            if (!matchedProduct) {
              matchedProduct = {
                id: crypto.randomUUID(),
                name: productName,
                primaryCategory: 'Uncategorized',
                subCategory: ''
              };
              products.push(matchedProduct);
            } else if (matchedProduct.isArchived) {
              matchedProduct.isArchived = false;
            }
            productId = matchedProduct.id;
          }
          
          let boxId = null;
          if (r.box && r.box.trim()) {
            const boxName = r.box.trim();
            let matchedBox = boxes.find((b: any) => b.name === boxName || b.id === boxName);
            if (!matchedBox) {
              matchedBox = {
                id: boxName,
                name: boxName
              };
              boxes.push(matchedBox);
            }
            boxId = matchedBox.id;
          }
          
          let existingEntry: any = null;
          if (r.serial && r.serial.trim()) {
            const serialLower = r.serial.trim().toLowerCase();
            existingEntry = offSiteEntries.find((e: any) => e.serial && e.serial.trim().toLowerCase() === serialLower);
          }
          
          const isArchived = !r.importedToOffSite;
          const rLoc = (r.location || locationName).trim();
          const rPallet = (r.pallet || r.targetPallet || r.currentLocation || defaultPalletName).trim();

          const defaultTagIds = matchedProduct?.defaultTagIds || [];
          const resolvedTagIds = (r.tagIds && r.tagIds.length > 0)
            ? r.tagIds
            : [...defaultTagIds];
          
          if (existingEntry) {
            existingEntry.orderId = action.payload.order.id;
            existingEntry.originalCutName = r.originalCutName || existingEntry.originalCutName || '';
            if (productId) existingEntry.productId = productId;
            if (!existingEntry.packDate) existingEntry.packDate = r.packDate || '';
            if (!existingEntry.lot) existingEntry.lot = r.lot || '';
            if (!existingEntry.pieces || existingEntry.pieces === 0) existingEntry.pieces = r.pieces ?? 0;
            if (!existingEntry.netWeight || existingEntry.netWeight === 0) existingEntry.netWeight = r.netWeight ?? 0;
            if (boxId && !existingEntry.box) existingEntry.box = boxId;
            if ((!existingEntry.tagIds || existingEntry.tagIds.length === 0) && resolvedTagIds.length > 0) {
              existingEntry.tagIds = resolvedTagIds;
            }
            
            const wasArchived = !!(existingEntry.archived === 1 || existingEntry.archived === true || String(existingEntry.archived) === 'true');
            const shouldBeArchivedNow = wasArchived || isArchived;
            
            if (shouldBeArchivedNow) {
              existingEntry.location = '';
              existingEntry.pallet = '';
              existingEntry.currentLocation = '';
              existingEntry.storageLocationId = '';
              existingEntry.archived = true;
            } else {
              if (!existingEntry.location || existingEntry.location === '') existingEntry.location = rLoc;
              if (!existingEntry.pallet || existingEntry.pallet === '') existingEntry.pallet = rPallet;
              if (!existingEntry.currentLocation || existingEntry.currentLocation === '') existingEntry.currentLocation = rPallet;
              if (!existingEntry.storageLocationId && selectedLoc?.id) existingEntry.storageLocationId = selectedLoc.id;
              existingEntry.archived = false;
            }
            previewItems.push(buildOffSiteEntryPreviewItem(existingEntry, productById, 'Linked/Updated'));
          } else {
            const createdEntry = {
              id: r.id || crypto.randomUUID(),
              serial: r.serial || '',
              productId,
              originalCutName: r.originalCutName || '',
              packDate: r.packDate || '',
              lot: r.lot || '',
              pieces: r.pieces ?? 0,
              netWeight: r.netWeight ?? 0,
              box: boxId || '',
              location: isArchived ? '' : rLoc,
              pallet: isArchived ? '' : rPallet,
              currentLocation: isArchived ? '' : rPallet,
              notes: r.notes || '',
              orderId: action.payload.order.id,
              archived: isArchived,
              storageLocationId: isArchived ? '' : (selectedLoc?.id || ''),
              tagIds: resolvedTagIds
            };
            offSiteEntries.push(createdEntry);
            previewItems.push(buildOffSiteEntryPreviewItem(createdEntry, productById, isArchived ? 'Logged (Butcher Only)' : 'Imported Off-Site'));
          }

          if (rPallet && !isArchived) {
            if (!nextState.pallets) nextState.pallets = [];
            let palletObj = nextState.pallets.find((p: any) => (p.id && p.id.toLowerCase() === rPallet.toLowerCase()) || (p.name && p.name.toLowerCase() === rPallet.toLowerCase()));
            if (!palletObj) {
              nextState.pallets.push({
                id: rPallet,
                name: rPallet,
                storageLocationId: selectedLoc?.id,
                isArchived: false
              });
            } else {
              palletObj.isArchived = false;
              if (selectedLoc?.id && !palletObj.storageLocationId) {
                palletObj.storageLocationId = selectedLoc.id;
              }
            }
          }
        });
        
        // Ensure species exists in species_primals and link speciesId on the butcher order
        const incomingOrder = { ...action.payload.order };
        const spList = [...(nextState.speciesPrimals || [])];
        const spNameTrimmed = String(incomingOrder.species || '').trim();
        let matchedSpecies = incomingOrder.speciesId
          ? spList.find((sp: any) => sp.type === 'species' && sp.id === incomingOrder.speciesId)
          : undefined;
        if (!matchedSpecies && spNameTrimmed) {
          matchedSpecies = spList.find(
            (sp: any) => sp.type === 'species' && String(sp.name || '').trim().toLowerCase() === spNameTrimmed.toLowerCase()
          );
        }
        if (!matchedSpecies && spNameTrimmed) {
          const existingIds = new Set<string>(spList.map((sp: any) => sp.id));
          const maxOrder = spList
            .filter((sp: any) => sp.type === 'species')
            .reduce((m: number, sp: any) => (typeof sp.sortOrder === 'number' && sp.sortOrder > m ? sp.sortOrder : m), -1);
          matchedSpecies = {
            id: makeSpeciesIdFromName(spNameTrimmed, existingIds),
            name: spNameTrimmed,
            type: 'species',
            sortOrder: maxOrder + 1
          };
          spList.push(matchedSpecies);
          nextState.speciesPrimals = spList;
        }
        if (matchedSpecies) {
          incomingOrder.speciesId = matchedSpecies.id;
          incomingOrder.species = matchedSpecies.name;
        }

        const existingOrderIdx = orders.findIndex((o: any) => o.id === incomingOrder.id);
        if (existingOrderIdx >= 0) {
          orders[existingOrderIdx] = {
            ...orders[existingOrderIdx],
            ...incomingOrder
          };
          nextState.butcherOrders = [...orders];
        } else {
          nextState.butcherOrders = [...orders, incomingOrder];
        }
        nextState.offSiteEntries = [...offSiteEntries];
        nextState.products = [...products];
        nextState.boxes = [...boxes];

        const orderLabel = action.payload.order?.orderNumber || action.payload.order?.id || 'Unknown';
        const butcherVerb = existingOrderIdx >= 0 ? 'Updated' : 'Created';
        const details = buildHistoryDetails({
          actionType: 'ADD_BUTCHER_ORDER',
          undoMode: 'audit_only',
          relatedOrderId: action.payload.order?.id,
          orderNumber: action.payload.order?.orderNumber,
          locationName: locationName || undefined,
          palletName: defaultPalletName || undefined,
          itemCount: incomingRecords.length,
          items: previewItems
        });
        const weightSuffix = details.totalWeight ? ` (${details.totalWeight} lbs)` : '';
        const locSuffix = locationName ? ` -> "${locationName}"${defaultPalletName ? ` / Pallet ${defaultPalletName}` : ''}` : '';
        const hist = newHistoryEntry(
          `${butcherVerb} butcher order #${orderLabel}: ${incomingRecords.length} cut(s)${weightSuffix}${locSuffix}.`,
          action.payload.order?.id || 'butcher',
          undefined,
          'butcher',
          details
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      
      case 'DELETE_BUTCHER_ORDER': {
        const orderId = action.payload.orderId;
        const orders = nextState.butcherOrders || [];
        const existingOrder = orders.find((o: any) => o.id === orderId);
        const linkedEntries = (nextState.offSiteEntries || []).filter((e: any) => e.orderId === orderId);
        const previewItems = linkedEntries.map((e: any) =>
          buildOffSiteEntryPreviewItem(e, productById, e.archived ? 'Deleted archived record' : 'Unlinked active cut')
        );
        nextState.butcherOrders = orders.filter((o: any) => o.id !== orderId);
        
        if (nextState.offSiteEntries) {
          nextState.offSiteEntries = nextState.offSiteEntries
            .filter((e: any) => !(e.orderId === orderId && e.archived))
            .map((e: any) => {
              if (e.orderId === orderId) {
                return { ...e, orderId: '' };
              }
              return e;
            });
        }
        const orderLabel = existingOrder?.orderNumber || orderId;
        const hist = newHistoryEntry(
          `Deleted butcher order #${orderLabel}${linkedEntries.length > 0 ? ` (${linkedEntries.length} linked cut(s))` : ''}.`,
          orderId,
          undefined,
          'butcher',
          buildHistoryDetails({
            actionType: 'DELETE_BUTCHER_ORDER',
            undoMode: 'audit_only',
            relatedOrderId: orderId,
            orderNumber: existingOrder?.orderNumber,
            itemCount: linkedEntries.length,
            items: previewItems
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'EDIT_BUTCHER_ORDER': {
        const orderId = action.payload.orderId;
        const rawUpdates = { ...(action.payload.updates || {}) };
        if ('weightAnomalies' in rawUpdates) {
          const wa = rawUpdates.weightAnomalies;
          rawUpdates.weightAnomalies = wa && typeof wa === 'object' && Object.keys(wa).length > 0 ? wa : undefined;
        }
        if ('estimatedWeights' in rawUpdates) {
          const ew = rawUpdates.estimatedWeights;
          rawUpdates.estimatedWeights = ew && typeof ew === 'object' && Object.keys(ew).length > 0 ? ew : undefined;
        }
        if ('reviewIgnoredFields' in rawUpdates) {
          const rif = rawUpdates.reviewIgnoredFields;
          rawUpdates.reviewIgnoredFields = Array.isArray(rif) && rif.length > 0 ? rif : undefined;
        }
        if ('tagIds' in rawUpdates) {
          const tids = rawUpdates.tagIds;
          rawUpdates.tagIds = Array.isArray(tids) && tids.length > 0
            ? Array.from(new Set(tids.filter((id: any) => typeof id === 'string' && id.trim())))
            : undefined;
        }
        const orders = nextState.butcherOrders || [];
        const existingOrder = orders.find((o: any) => o.id === orderId);
        if ('auditClosed' in rawUpdates) {
          if (rawUpdates.auditClosed) {
            rawUpdates.auditClosed = true;
            rawUpdates.auditClosedAt =
              typeof rawUpdates.auditClosedAt === 'string' && rawUpdates.auditClosedAt.trim()
                ? rawUpdates.auditClosedAt
                : existingOrder?.auditClosedAt || new Date().toISOString();
          } else {
            rawUpdates.auditClosed = undefined;
            rawUpdates.auditClosedAt = undefined;
          }
        }
        const updates = rawUpdates;
        if (updates.species !== undefined || updates.speciesId !== undefined) {
          const spList = [...(nextState.speciesPrimals || [])];
          const spName = String(updates.species ?? existingOrder?.species ?? '').trim();
          let matchedSp = updates.speciesId
            ? spList.find((sp: any) => sp.type === 'species' && sp.id === updates.speciesId)
            : undefined;
          if (!matchedSp && spName) {
            matchedSp = spList.find(
              (sp: any) => sp.type === 'species' && String(sp.name || '').trim().toLowerCase() === spName.toLowerCase()
            );
          }
          if (!matchedSp && spName) {
            const existingIds = new Set<string>(spList.map((sp: any) => sp.id));
            const maxOrder = spList
              .filter((sp: any) => sp.type === 'species')
              .reduce((m: number, sp: any) => (typeof sp.sortOrder === 'number' && sp.sortOrder > m ? sp.sortOrder : m), -1);
            matchedSp = {
              id: makeSpeciesIdFromName(spName, existingIds),
              name: spName,
              type: 'species',
              sortOrder: maxOrder + 1
            };
            spList.push(matchedSp);
            nextState.speciesPrimals = spList;
          }
          if (matchedSp) {
            updates.speciesId = matchedSp.id;
            updates.species = matchedSp.name;
          }
        }
        nextState.butcherOrders = orders.map(o => o.id === orderId ? { ...o, ...updates } : o);
        if (existingOrder) {
          const changedFields = Object.keys(updates).filter(k => {
            const nextVal = updates[k];
            const prevVal = (existingOrder as any)[k];
            return JSON.stringify(nextVal) !== JSON.stringify(prevVal);
          });
          if (changedFields.length > 0) {
            const orderLabel = updates.orderNumber || existingOrder.orderNumber || orderId;
            const hist = newHistoryEntry(
              `Updated butcher order #${orderLabel} (${changedFields.join(', ')}).`,
              orderId,
              { type: 'RESTORE_BUTCHER_ORDER', previousOrder: { ...existingOrder } },
              'butcher',
              buildHistoryDetails({
                actionType: 'EDIT_BUTCHER_ORDER',
                undoMode: 'standard',
                relatedOrderId: orderId,
                orderNumber: orderLabel,
                changedFields
              })
            );
            nextState.history = addHistory(nextState, hist);
          }
        }
        break;
      }
      case 'ADD_SPECIES_PRIMAL': {
        const entry = action.payload?.entry;
        if (!entry) break;
        const result = applyAddSpeciesPrimal(nextState.speciesPrimals || [], entry);
        if (result.error || !result.added) {
          return res.status(400).json({ error: result.error || 'Invalid species/primal entry.' });
        }
        nextState.speciesPrimals = result.nextList;
        if (result.added.type === 'species') {
          const allNames = nextState.speciesPrimals
            .filter((sp: any) => sp.type === 'species')
            .map((sp: any) => sp.name);
          nextState.appConfig = upsertAppConfigItem(
            nextState.appConfig,
            BUTCHER_SPECIES_CONFIG_KEY,
            JSON.stringify(allNames)
          );
        }
        const label = result.added.type === 'species' ? 'species' : 'primal cut';
        const hist = newHistoryEntry(
          `Added ${label} "${result.added.name}".`,
          result.added.id,
          undefined,
          'system',
          buildHistoryDetails({
            actionType: 'ADD_SPECIES_PRIMAL',
            undoMode: 'standard'
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'EDIT_SPECIES_PRIMAL': {
        const id = String(action.payload?.id || '').trim();
        const updates = action.payload?.updates || {};
        if (!id) break;
        const result = applyEditSpeciesPrimal(
          nextState.speciesPrimals || [],
          nextState.butcherOrders || [],
          id,
          updates
        );
        if (result.error || !result.updated) {
          return res.status(400).json({ error: result.error || 'Could not update species/primal.' });
        }
        nextState.speciesPrimals = result.nextList;
        nextState.butcherOrders = result.nextOrders;
        if (result.updated.type === 'species') {
          const allNames = nextState.speciesPrimals
            .filter((sp: any) => sp.type === 'species')
            .map((sp: any) => sp.name);
          nextState.appConfig = upsertAppConfigItem(
            nextState.appConfig,
            BUTCHER_SPECIES_CONFIG_KEY,
            JSON.stringify(allNames)
          );
        }
        const label = result.updated.type === 'species' ? 'species' : 'primal cut';
        const hist = newHistoryEntry(
          `Updated ${label} "${result.updated.name}"${result.affectedOrderCount > 0 ? ` (${result.affectedOrderCount} order${result.affectedOrderCount === 1 ? '' : 's'} synced)` : ''}.`,
          result.updated.id,
          undefined,
          'system',
          buildHistoryDetails({
            actionType: 'EDIT_SPECIES_PRIMAL',
            undoMode: 'standard',
            changedFields: Object.keys(updates)
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'DELETE_SPECIES_PRIMAL': {
        const id = String(action.payload?.id || '').trim();
        const reassignToPrimalId = action.payload?.reassignToPrimalId ?? null;
        if (!id) break;
        const result = applyDeleteSpeciesPrimal(
          nextState.speciesPrimals || [],
          nextState.products || [],
          nextState.butcherOrders || [],
          id,
          reassignToPrimalId
        );
        if (result.error || !result.deleted) {
          return res.status(400).json({ error: result.error || 'Could not delete species/primal.' });
        }
        nextState.speciesPrimals = result.nextList;
        nextState.products = result.nextProducts;
        if (result.deleted.type === 'species') {
          const allNames = nextState.speciesPrimals
            .filter((sp: any) => sp.type === 'species')
            .map((sp: any) => sp.name);
          nextState.appConfig = upsertAppConfigItem(
            nextState.appConfig,
            BUTCHER_SPECIES_CONFIG_KEY,
            JSON.stringify(allNames)
          );
        }
        const label = result.deleted.type === 'species' ? 'species' : 'primal cut';
        const productNote =
          result.affectedProductCount > 0
            ? reassignToPrimalId
              ? ` (reassigned ${result.affectedProductCount} product${result.affectedProductCount === 1 ? '' : 's'})`
              : ` (cleared from ${result.affectedProductCount} product${result.affectedProductCount === 1 ? '' : 's'})`
            : '';
        const hist = newHistoryEntry(
          `Deleted ${label} "${result.deleted.name}"${productNote}.`,
          result.deleted.id,
          undefined,
          'system',
          buildHistoryDetails({
            actionType: 'DELETE_SPECIES_PRIMAL',
            undoMode: 'standard',
            itemCount: result.affectedProductCount
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'REORDER_SPECIES_PRIMALS': {
        const orderedIds = Array.isArray(action.payload?.orderedIds) ? action.payload.orderedIds : [];
        const parentSpeciesId = action.payload?.parentSpeciesId;
        if (orderedIds.length === 0) break;
        nextState.speciesPrimals = applyReorderSpeciesPrimals(
          nextState.speciesPrimals || [],
          orderedIds,
          parentSpeciesId
        );
        break;
      }
      case 'RENAME_BUTCHER_SPECIES': {
        const oldName = String(action.payload?.oldName || '').trim();
        const newName = String(action.payload?.newName || '').trim();
        if (!oldName || !newName) break;
        const spResult = applyRenameOrMergeSpecies(
          nextState.speciesPrimals || [],
          nextState.products || [],
          nextState.butcherOrders || [],
          oldName,
          newName
        );
        nextState.speciesPrimals = spResult.nextList;
        nextState.products = spResult.nextProducts;
        nextState.butcherOrders = spResult.nextOrders;

        const allSpeciesNames = nextState.speciesPrimals
          .filter((sp: any) => sp.type === 'species')
          .map((sp: any) => sp.name);
        const currentSpecies = parseButcherSpeciesList(nextState.appConfig);
        const legacySync = applyButcherSpeciesRename([], currentSpecies, oldName, newName);
        const mergedConfigSpecies = Array.from(
          new Set([...allSpeciesNames, ...legacySync.nextSpeciesList])
        ).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

        nextState.appConfig = upsertAppConfigItem(
          nextState.appConfig,
          BUTCHER_SPECIES_CONFIG_KEY,
          JSON.stringify(mergedConfigSpecies)
        );
        const verb = spResult.mergedIntoExisting ? 'Merged' : 'Renamed';
        const hist = newHistoryEntry(
          `${verb} species "${oldName}" -> "${newName}" (${spResult.affectedOrderCount} order${spResult.affectedOrderCount === 1 ? '' : 's'} updated${spResult.affectedProductCount > 0 ? `, ${spResult.affectedProductCount} product${spResult.affectedProductCount === 1 ? '' : 's'} remapped` : ''}).`,
          spResult.targetSpeciesId || 'species_primals',
          undefined,
          'butcher',
          buildHistoryDetails({
            actionType: 'RENAME_BUTCHER_SPECIES',
            undoMode: 'audit_only',
            itemCount: spResult.affectedOrderCount,
            changedFields: ['species', 'speciesId']
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'DELETE_BUTCHER_ORDER_TAG': {
        const tagId = String(action.payload?.tagId || '').trim();
        if (!tagId) break;
        const currentTags = parseButcherOrderTags(nextState.appConfig);
        const result = applyButcherOrderTagDelete(
          nextState.butcherOrders || [],
          currentTags,
          tagId
        );
        nextState.butcherOrders = result.nextOrders;
        nextState.appConfig = upsertAppConfigItem(
          nextState.appConfig,
          BUTCHER_ORDER_TAGS_CONFIG_KEY,
          JSON.stringify(result.nextTags)
        );
        const label = result.deletedTag?.name || tagId;
        const hist = newHistoryEntry(
          `Deleted butcher order tag "${label}" (removed from ${result.affectedOrderCount} order${result.affectedOrderCount === 1 ? '' : 's'}).`,
          'butcher_settings',
          undefined,
          'butcher',
          buildHistoryDetails({
            actionType: 'DELETE_BUTCHER_ORDER_TAG',
            undoMode: 'audit_only',
            itemCount: result.affectedOrderCount,
            changedFields: ['tagIds']
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'RENAME_BUTCHER_DOCUMENT_TYPE': {
        const typeId = String(action.payload?.typeId || '').trim();
        const newName = String(action.payload?.newName || '').trim();
        const alsoMatchByName = action.payload?.alsoMatchByName !== false;
        if (!typeId || !newName) break;
        const currentTypes = parseButcherDocumentLinkTypes(nextState.appConfig);
        const result = applyButcherDocumentTypeRename(
          nextState.butcherOrders || [],
          currentTypes,
          typeId,
          newName,
          alsoMatchByName
        );
        nextState.butcherOrders = result.nextOrders;
        nextState.appConfig = upsertAppConfigItem(
          nextState.appConfig,
          BUTCHER_DOC_LINK_TYPES_CONFIG_KEY,
          JSON.stringify(result.nextLinkTypes)
        );
        const hist = newHistoryEntry(
          `Renamed butcher document link type "${result.oldName || typeId}" -> "${newName}" (${result.affectedDocumentCount} link${result.affectedDocumentCount === 1 ? '' : 's'} across ${result.affectedOrderCount} order${result.affectedOrderCount === 1 ? '' : 's'}).`,
          'butcher_settings',
          undefined,
          'butcher',
          buildHistoryDetails({
            actionType: 'RENAME_BUTCHER_DOCUMENT_TYPE',
            undoMode: 'audit_only',
            itemCount: result.affectedDocumentCount,
            changedFields: ['documents']
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'DELETE_BUTCHER_DOCUMENT_TYPE': {
        const typeId = String(action.payload?.typeId || '').trim();
        if (!typeId) break;
        const currentTypes = parseButcherDocumentLinkTypes(nextState.appConfig);
        const result = applyButcherDocumentTypeDelete(
          nextState.butcherOrders || [],
          currentTypes,
          typeId
        );
        nextState.butcherOrders = result.nextOrders;
        nextState.appConfig = upsertAppConfigItem(
          nextState.appConfig,
          BUTCHER_DOC_LINK_TYPES_CONFIG_KEY,
          JSON.stringify(result.nextLinkTypes)
        );
        const label = result.deletedType?.name || typeId;
        const hist = newHistoryEntry(
          `Deleted butcher document link type "${label}" (${result.detachedDocumentCount} existing link${result.detachedDocumentCount === 1 ? '' : 's'} kept as custom links).`,
          'butcher_settings',
          undefined,
          'butcher',
          buildHistoryDetails({
            actionType: 'DELETE_BUTCHER_DOCUMENT_TYPE',
            undoMode: 'audit_only',
            itemCount: result.detachedDocumentCount,
            changedFields: ['documents']
          })
        );
        nextState.history = addHistory(nextState, hist);
        break;
      }
      case 'UPDATE_OFFSITE_ENTRY': {
        const entries = nextState.offSiteEntries || [];
        const existingEntry = entries.find(e => e.id === action.payload.id);
        let updatedEntryRef: any = null;
        nextState.offSiteEntries = entries.map(e => {
          if (e.id === action.payload.id) {
            const updates = { ...action.payload.updates };
            if (updates.location !== undefined) {
              const matchedLoc = nextState.locations?.find((l: any) => l.name.toLowerCase().trim() === (updates.location || '').toLowerCase().trim());
              if (matchedLoc) {
                updates.storageLocationId = matchedLoc.id;
              } else if (updates.location === '') {
                updates.storageLocationId = undefined;
              }
            }
            updatedEntryRef = { ...e, ...updates };
            return updatedEntryRef;
          }
          return e;
        });
        if (existingEntry && updatedEntryRef) {
          const changedFields = Object.keys(action.payload.updates || {}).filter(
            k => JSON.stringify((existingEntry as any)[k]) !== JSON.stringify((updatedEntryRef as any)[k])
          );
          if (changedFields.length > 0) {
            const label = productById.get(updatedEntryRef.productId)?.name || updatedEntryRef.cuts || updatedEntryRef.originalCutName || 'Off-Site Item';
            const hist = newHistoryEntry(
              `Updated off-site package "${label}"${updatedEntryRef.serial ? ` (SN ${updatedEntryRef.serial})` : ''} (${changedFields.join(', ')}).`,
              updatedEntryRef.id,
              { type: 'RESTORE_OFFSITE_ENTRY', previousEntry: { ...existingEntry } },
              'offsite',
              buildHistoryDetails({
                actionType: 'UPDATE_OFFSITE_ENTRY',
                undoMode: 'standard',
                locationName: updatedEntryRef.location,
                palletName: updatedEntryRef.currentLocation || updatedEntryRef.pallet,
                changedFields,
                items: [buildOffSiteEntryPreviewItem(updatedEntryRef, productById, 'Updated')]
              })
            );
            nextState.history = addHistory(nextState, hist);
          }
        }
        break;
      }
      case 'UPDATE_OFFSITE_BOX_COLORS': {
        // Purged: No longer support colors
        break;
      }
      case 'TOGGLE_OFFSITE_ENTRY_TAG': {
        const { entryId, tagId } = action.payload;
        const entries = nextState.offSiteEntries || [];
        const existingEntry = entries.find(e => e.id === entryId);
        let updatedEntryRef: any = null;
        let isTagAdded = false;
        nextState.offSiteEntries = entries.map(e => {
          if (e.id === entryId) {
            const currentTagIds = e.tagIds || [];
            const isTagSet = currentTagIds.includes(tagId);
            isTagAdded = !isTagSet;
            const nextTagIds = isTagSet 
              ? currentTagIds.filter(id => id !== tagId) 
              : [...currentTagIds, tagId];
            updatedEntryRef = {
              ...e,
              tagIds: nextTagIds
            };
            return updatedEntryRef;
          }
          return e;
        });
        if (existingEntry && updatedEntryRef) {
          const tag = nextState.tags?.find((t: any) => t.id === tagId);
          const label = productById.get(updatedEntryRef.productId)?.name || updatedEntryRef.cuts || updatedEntryRef.originalCutName || 'Off-Site Item';
          const hist = newHistoryEntry(
            `Tag "${tag?.name || tagId}" was ${isTagAdded ? 'assigned to' : 'removed from'} off-site package "${label}"${updatedEntryRef.serial ? ` (SN ${updatedEntryRef.serial})` : ''}.`,
            entryId,
            { type: 'RESTORE_OFFSITE_ENTRY', previousEntry: { ...existingEntry } },
            'offsite',
            buildHistoryDetails({
              actionType: 'TOGGLE_OFFSITE_ENTRY_TAG',
              undoMode: 'standard',
              locationName: updatedEntryRef.location,
              palletName: updatedEntryRef.currentLocation || updatedEntryRef.pallet,
              items: [buildOffSiteEntryPreviewItem(updatedEntryRef, productById, isTagAdded ? `+Tag ${tag?.name || ''}` : `-Tag ${tag?.name || ''}`)]
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'CLEAR_OFFSITE_ENTRY_TAGS': {
        const { entryId } = action.payload;
        const entries = nextState.offSiteEntries || [];
        const existingEntry = entries.find(e => e.id === entryId);
        let updatedEntryRef: any = null;
        nextState.offSiteEntries = entries.map(e => {
          if (e.id === entryId) {
            updatedEntryRef = {
              ...e,
              tagIds: []
            };
            return updatedEntryRef;
          }
          return e;
        });
        if (existingEntry && updatedEntryRef && (existingEntry.tagIds || []).length > 0) {
          const label = productById.get(updatedEntryRef.productId)?.name || updatedEntryRef.cuts || updatedEntryRef.originalCutName || 'Off-Site Item';
          const hist = newHistoryEntry(
            `Cleared all tags from off-site package "${label}"${updatedEntryRef.serial ? ` (SN ${updatedEntryRef.serial})` : ''}.`,
            entryId,
            { type: 'RESTORE_OFFSITE_ENTRY', previousEntry: { ...existingEntry } },
            'offsite',
            buildHistoryDetails({
              actionType: 'CLEAR_OFFSITE_ENTRY_TAGS',
              undoMode: 'standard',
              locationName: updatedEntryRef.location,
              palletName: updatedEntryRef.currentLocation || updatedEntryRef.pallet,
              items: [buildOffSiteEntryPreviewItem(updatedEntryRef, productById, 'Cleared tags')]
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'RENAME_PALLET': {
        const { oldName, newName } = action.payload;
        if (!oldName || !newName || oldName === newName) break;
        const oldLower = oldName.trim().toLowerCase();
        let affectedCount = 0;
        
        // Update OffSiteEntries
        if (nextState.offSiteEntries) {
          nextState.offSiteEntries = nextState.offSiteEntries.map(e => {
            let updated = { ...e };
            let changed = false;
            if ((e.currentLocation || '').trim().toLowerCase() === oldLower) { updated.currentLocation = newName.trim(); changed = true; }
            if ((e.pallet || '').trim().toLowerCase() === oldLower) { updated.pallet = newName.trim(); changed = true; }
            if (changed) affectedCount++;
            return changed ? updated : e;
          });
        }

        // Update MovementOrders
        if (nextState.movementOrders) {
          nextState.movementOrders = nextState.movementOrders.map(mo => {
            let moUpdated = { ...mo };
            let moChanged = false;
            
            // palletsInPlay
            if (mo.palletsInPlay) {
              const pIdx = mo.palletsInPlay.findIndex(p => p.trim().toLowerCase() === oldLower);
              if (pIdx >= 0) {
                moUpdated.palletsInPlay = [...mo.palletsInPlay];
                moUpdated.palletsInPlay[pIdx] = newName.trim();
                moChanged = true;
              }
            }

            // targetDestinations & moves
            let destIdMap = new Map<string, string>(); // Map old targetLocation ID to new one
            
            if (mo.targetDestinations) {
              const newDests = mo.targetDestinations.map(d => {
                if ((d.palletName || '').trim().toLowerCase() === oldLower) {
                  const newId = `${d.locationId}::${newName.trim()}`;
                  destIdMap.set(d.id, newId);
                  return { ...d, palletName: newName.trim(), id: newId };
                }
                return d;
              });
              if (destIdMap.size > 0) {
                moUpdated.targetDestinations = newDests;
                moChanged = true;
              }
            }

            if (mo.moves && destIdMap.size > 0) {
              moUpdated.moves = mo.moves.map(m => {
                if (destIdMap.has(m.targetLocation)) {
                  return { ...m, targetLocation: destIdMap.get(m.targetLocation)! };
                }
                return m;
              });
              moChanged = true;
            }

            return moChanged ? moUpdated : mo;
          });
        }
        const canUndoPalletRename = affectedCount <= UNDO_JOURNAL_MAX_OPS;
        const renameHist = newHistoryEntry(
          `Renamed pallet "${oldName}" to "${newName.trim()}" (${affectedCount} package(s)).`,
          newName.trim(),
          canUndoPalletRename ? { type: 'RESTORE_PALLET_RENAME', oldName, newName: newName.trim() } : undefined,
          'offsite',
          buildHistoryDetails({
            actionType: 'RENAME_PALLET',
            undoMode: canUndoPalletRename ? 'standard' : 'audit_only',
            palletName: newName.trim(),
            itemCount: affectedCount
          })
        );
        nextState.history = addHistory(nextState, renameHist);
        break;
      }
      case 'ASSIGN_PALLET_LOCATION': {
        const { palletName, storageLocationId } = action.payload;
        const entries = nextState.offSiteEntries || [];
        const locs = nextState.locations || [];
        const matchedLoc = locs.find(l => l.id === storageLocationId);
        const resolvedName = matchedLoc ? matchedLoc.name : '';
        const previousEntryLocations: Array<{ id: string; storageLocationId?: string; location?: string }> = [];
        nextState.offSiteEntries = entries.map(e => {
          const ePallet = (e.currentLocation || '').trim().toLowerCase();
          const targetPallet = (palletName || '').trim().toLowerCase();
          if (ePallet === targetPallet) {
            previousEntryLocations.push({
              id: e.id,
              storageLocationId: e.storageLocationId,
              location: e.location
            });
            return { 
              ...e, 
              storageLocationId: storageLocationId || '',
              location: resolvedName
            };
          }
          return e;
        });
        const canUndoLocAssign = previousEntryLocations.length <= UNDO_JOURNAL_MAX_OPS;
        const assignHist = newHistoryEntry(
          `Assigned pallet "${palletName}" to "${resolvedName || 'Unassigned'}" (${previousEntryLocations.length} package(s)).`,
          palletName || 'pallet',
          canUndoLocAssign ? { type: 'RESTORE_PALLET_LOCATION', palletName, previousEntryLocations } : undefined,
          'offsite',
          buildHistoryDetails({
            actionType: 'ASSIGN_PALLET_LOCATION',
            undoMode: canUndoLocAssign ? 'standard' : 'audit_only',
            palletName,
            locationName: resolvedName || 'Unassigned',
            itemCount: previousEntryLocations.length
          })
        );
        nextState.history = addHistory(nextState, assignHist);
        break;
      }
      case 'UPDATE_PALLET_NOTES': {
        const { palletId, notes } = action.payload;
        if (!palletId) break;
        if (!nextState.pallets) nextState.pallets = [];
        
        const existingIdx = nextState.pallets.findIndex(p => p.id === palletId || p.name === palletId);
        const priorPallet = existingIdx >= 0 ? { ...nextState.pallets[existingIdx] } : undefined;
        const nextNotesVal = notes || undefined;
        if (existingIdx >= 0) {
          nextState.pallets[existingIdx] = {
            ...nextState.pallets[existingIdx],
            notes: nextNotesVal
          };
        } else {
          nextState.pallets.push({
            id: palletId,
            name: palletId,
            notes: nextNotesVal,
            isArchived: false
          });
        }
        if ((priorPallet?.notes || '') !== (nextNotesVal || '')) {
          const noteHist = newHistoryEntry(
            `Updated notes for pallet "${palletId}".`,
            palletId,
            {
              type: 'RESTORE_PALLET_NOTES',
              palletId,
              existed: existingIdx >= 0,
              previousPallet: priorPallet
            },
            'offsite',
            buildHistoryDetails({
              actionType: 'UPDATE_PALLET_NOTES',
              undoMode: 'standard',
              palletName: palletId
            })
          );
          nextState.history = addHistory(nextState, noteHist);
        }
        break;
      }
      case 'MOVE_STAGING_TO_OFFSITE': {
        const homeLocation = nextState.locations?.find(l => l.isHome);
        const homeLocationName = homeLocation?.name || 'Home Base';

        const stagedContainers = nextState.containers.filter(c => !c.isArchived && !c.freezerId && (!c.id.endsWith('_loose') || c.id === 'staging_loose'));
        const stagedContainerIds = new Set(stagedContainers.map(c => c.id));
        
        const stagingCuts = nextState.meatCuts.filter(mc => stagedContainerIds.has(mc.containerId) || mc.containerId === 'staging_loose');

        if (stagingCuts.length === 0) {
          console.log('MOVE_STAGING_TO_OFFSITE: stagingCuts.length is 0. Containers:', nextState.containers.length, 'MeatCuts:', nextState.meatCuts.length);
          break; // Nothing to move
        }
        console.log('MOVE_STAGING_TO_OFFSITE: Moving', stagingCuts.length, 'cuts.');

        const newOffSiteEntries: any[] = [];
        const movedItemIds = new Set<string>();

        for (const mc of stagingCuts) {
          const product = nextState.products.find(p => p.id === mc.productId);
          const cutsName = product?.name || mc.productId || 'Unknown Cut';
          const container = stagedContainers.find(c => c.id === mc.containerId);
          const boxName = container && !container.id.endsWith('_loose') ? container.name : '';

          const isActuallyWrongLabel = Boolean((mc as any).isWrongLabel || (mc as any).wrongLabel || (mc as any).wrongLabelOriginal);
          const originalName = isActuallyWrongLabel ? ((mc as any).wrongLabelOriginal || mc.originalCutName || cutsName) : cutsName;

          newOffSiteEntries.push({
            id: crypto.randomUUID(),
            serial: (mc as any).serial || '',
            cuts: cutsName,
            originalCutName: originalName,
            normalizedCutName: cutsName,
            productId: mc.productId,
            isWrongLabel: isActuallyWrongLabel,
            wrongLabel: isActuallyWrongLabel,
            wrongLabelOriginal: isActuallyWrongLabel ? (originalName || undefined) : undefined,
            packDate: (mc as any).packDate || '',
            lot: '',
            pieces: mc.quantity || 1,
            netWeight: (mc as any).weight || 0,
            box: boxName,
            location: homeLocationName,
            storageLocationId: homeLocation?.id,
            currentLocation: '', // No pallet
            pallet: '',
            notes: mc.notes || '',
            tagIds: mc.tagIds ? [...mc.tagIds] : [],
            staged: true
          });
          movedItemIds.add(mc.id);
        }

        // Add to offSiteEntries
        nextState.offSiteEntries = [...(nextState.offSiteEntries || []), ...newOffSiteEntries];

        // Remove the meat cuts from on-site
        nextState.meatCuts = nextState.meatCuts.filter(mc => !movedItemIds.has(mc.id));

        // Archive or remove empty containers that were in staging (except staging_loose)
        const emptyContainerIds = new Set<string>();
        stagedContainers.forEach(c => {
          if (c.id !== 'staging_loose') {
            const hasCuts = nextState.meatCuts.some(mc => mc.containerId === c.id);
            if (!hasCuts) {
              emptyContainerIds.add(c.id);
            }
          }
        });

        nextState.containers = nextState.containers.filter(c => !emptyContainerIds.has(c.id));

        const historyStr = `Moved ${stagingCuts.length} item(s) from Staging to Off-Site Staging Worksheet.`;
        nextState.history = addHistory(
          nextState,
          newHistoryEntry(
            historyStr,
            'staging_loose',
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'MOVE_STAGING_TO_OFFSITE',
              undoMode: 'audit_only',
              locationName: homeLocationName,
              itemCount: newOffSiteEntries.length,
              items: newOffSiteEntries.map(e => buildOffSiteEntryPreviewItem(e, productById, 'Transferred to Off-Site Staging'))
            })
          )
        );
        break;
      }
      case 'FINALIZE_OFFSITE_STAGING': {
        const { entries, movementOrderName } = action.payload;
        if (!entries || entries.length === 0) break;

        // 1. Remove all currently staged entries
        const currentEntries = nextState.offSiteEntries || [];
        nextState.offSiteEntries = currentEntries.filter((e: any) => !e.staged);

        // 2. Add the finalized entries (with staged set to false/0)
        const finalizedEntries = entries.map((e: any) => ({
          ...e,
          staged: false
        }));
        nextState.offSiteEntries = [...nextState.offSiteEntries, ...finalizedEntries];

        // 3. Create a Completed Movement Order for this move
        const uniquePallets = Array.from(new Set(finalizedEntries.map((e: any) => e.pallet || e.currentLocation).filter(Boolean))) as string[];
        const uniqueLocations = Array.from(new Set(finalizedEntries.map((e: any) => e.location).filter(Boolean))) as string[];

        const orderName = movementOrderName || `Moved from Staging (${new Date().toLocaleDateString()})`;
        const movementOrder: any = {
          id: crypto.randomUUID(),
          name: orderName,
          description: `Staging worksheet finalized. Moved ${finalizedEntries.length} item(s) to off-site storage.`,
          date: new Date().toISOString(),
          status: 'completed',
          palletsInPlay: uniquePallets,
          locationsInPlay: uniqueLocations,
          moves: finalizedEntries.map((e: any) => ({
            entryId: e.id,
            targetLocation: e.pallet || e.currentLocation || '',
            actualLocation: e.pallet || e.currentLocation || '',
            originalLocation: 'On-Site Staging',
            originalCurrentLocation: ''
          })),
          executedAt: new Date().toISOString()
        };
        nextState.movementOrders = [...(nextState.movementOrders || []), movementOrder];

        const historyStr = `Finalized Staging Worksheet "${orderName}": Moved ${finalizedEntries.length} item(s) off-site.`;
        nextState.history = addHistory(
          nextState,
          newHistoryEntry(
            historyStr,
            movementOrder.id,
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'FINALIZE_OFFSITE_STAGING',
              undoMode: 'audit_only',
              relatedOrderId: movementOrder.id,
              orderName,
              itemCount: finalizedEntries.length,
              items: finalizedEntries.map((e: any) => buildOffSiteEntryPreviewItem(e, productById, 'Moved Off-Site'))
            })
          )
        );
        break;
      }
      case 'DELETE_OFFSITE_ENTRY': {
        const entries = nextState.offSiteEntries || [];
        const existingEntry = entries.find(e => e.id === action.payload.id);
        nextState.offSiteEntries = entries.map(e => {
          if (e.id === action.payload.id) {
            if (e.orderId) {
              return { ...e, archived: true };
            }
            return null;
          }
          return e;
        }).filter(Boolean) as any[];
        if (existingEntry) {
          const label = productById.get(existingEntry.productId)?.name || existingEntry.cuts || existingEntry.originalCutName || 'Off-Site Item';
          const actionWord = existingEntry.orderId ? 'Archived' : 'Deleted';
          const hist = newHistoryEntry(
            `${actionWord} off-site package "${label}"${existingEntry.serial ? ` (SN ${existingEntry.serial})` : ''}.`,
            existingEntry.id,
            { type: 'RESTORE_OFFSITE_ENTRY', previousEntry: { ...existingEntry } },
            'offsite',
            buildHistoryDetails({
              actionType: 'DELETE_OFFSITE_ENTRY',
              undoMode: 'standard',
              locationName: existingEntry.location,
              palletName: existingEntry.currentLocation || existingEntry.pallet,
              items: [buildOffSiteEntryPreviewItem(existingEntry, productById, actionWord)]
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'BULK_DELETE_OFFSITE_ENTRIES': {
        const entries = nextState.offSiteEntries || [];
        const idsToDelete = new Set(action.payload.ids || []);
        const deletedEntries: any[] = [];
        nextState.offSiteEntries = entries.map(e => {
          if (idsToDelete.has(e.id)) {
            deletedEntries.push(e);
            if (e.orderId) {
              return { ...e, archived: true };
            }
            return null;
          }
          return e;
        }).filter(Boolean) as any[];
        if (deletedEntries.length > 0) {
          const hist = newHistoryEntry(
            `Bulk removed ${deletedEntries.length} off-site package(s).`,
            'offsite-bulk-delete',
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'BULK_DELETE_OFFSITE_ENTRIES',
              undoMode: 'audit_only',
              itemCount: deletedEntries.length,
              items: deletedEntries.map(e => buildOffSiteEntryPreviewItem(e, productById, e.orderId ? 'Archived' : 'Deleted'))
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'BULK_EDIT_OFFSITE_ENTRIES': {
        const entries = nextState.offSiteEntries || [];
        const idsToEdit = new Set(action.payload.ids || []);
        const updates = { ...(action.payload.updates || {}) };

        if (updates.location !== undefined) {
          const matchedLoc = nextState.locations?.find((l: any) => l.name.toLowerCase().trim() === (updates.location || '').toLowerCase().trim());
          if (matchedLoc) {
            updates.storageLocationId = matchedLoc.id;
          } else if (updates.location === '') {
            updates.storageLocationId = undefined;
          }
        }

        if (updates.boxNotes !== undefined) {
          const boxes = nextState.boxes || [];
          const boxNamesToUpdate = new Set<string>();
          entries.forEach(e => {
            if (idsToEdit.has(e.id) && e.box) {
              boxNamesToUpdate.add(e.box.trim());
            }
          });

          boxNamesToUpdate.forEach(bName => {
            let matchedBox = boxes.find(b => b.id === bName || b.name === bName);
            if (matchedBox) {
              matchedBox.notes = updates.boxNotes;
            } else {
              boxes.push({
                id: bName,
                name: bName,
                notes: updates.boxNotes
              });
            }
          });
          nextState.boxes = [...boxes];
        }

        const editedEntries: any[] = [];
        nextState.offSiteEntries = entries.map(e => {
          if (idsToEdit.has(e.id)) {
            const next = { ...e, ...updates };
            editedEntries.push(next);
            return next;
          }
          return e;
        });
        if (editedEntries.length > 0) {
          const changedFields = Object.keys(action.payload.updates || {});
          const hist = newHistoryEntry(
            `Bulk updated ${editedEntries.length} off-site package(s)${changedFields.length > 0 ? ` (${changedFields.join(', ')})` : ''}.`,
            'offsite-bulk-edit',
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'BULK_EDIT_OFFSITE_ENTRIES',
              undoMode: 'audit_only',
              itemCount: editedEntries.length,
              changedFields,
              items: editedEntries.map(e => buildOffSiteEntryPreviewItem(e, productById, 'Updated'))
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'IMPORT_OFFSITE_ENTRIES': {
        const isReplace = !!action.payload.replaceAll;
        const currentEntries = isReplace ? [] : (nextState.offSiteEntries || []);
        const newEntries = action.payload.entries;
        const importedPreviewItems: any[] = [];
        if (isReplace) {
          nextState.offSiteEntries = newEntries.map((incoming: any) => {
            if (incoming.tagIds && incoming.tagIds.length > 0) {
              importedPreviewItems.push(buildOffSiteEntryPreviewItem(incoming, productById, 'Imported'));
              return incoming;
            }
            const matchedProduct = incoming.productId 
              ? nextState.products?.find((p: any) => p.id === incoming.productId)
              : nextState.products?.find((p: any) => p.name.trim().toLowerCase() === (incoming.cuts || incoming.originalCutName || '').trim().toLowerCase());
            const defaultTags = matchedProduct?.defaultTagIds || [];
            const built = defaultTags.length > 0
              ? {
                  ...incoming,
                  ...(matchedProduct && !incoming.productId ? { productId: matchedProduct.id } : {}),
                  tagIds: [...defaultTags]
                }
              : incoming;
            importedPreviewItems.push(buildOffSiteEntryPreviewItem(built, productById, 'Imported'));
            return built;
          });
        } else {
          const nextEntries = currentEntries.map((e: any) => ({ ...e }));
          const newEntriesToPush: any[] = [];
          
          for (const incoming of newEntries) {
            // First try matching by ID
            let existing = incoming.id ? nextEntries.find(e => e.id === incoming.id) : undefined;
            
            // If not found by ID, try matching by serial (if present)
            if (!existing) {
              const incomingSerial = (incoming.serial || '').trim();
              if (incomingSerial && incomingSerial !== '0' && incomingSerial !== '') {
                existing = nextEntries.find(e => e.serial && e.serial.trim().toLowerCase() === incomingSerial.toLowerCase());
              }
            }
            
            if (existing) {
              // Merge info and bring over original names
              existing.originalCutName = incoming.originalCutName || existing.originalCutName || '';
              existing.normalizedCutName = incoming.normalizedCutName || existing.normalizedCutName || '';
              existing.cuts = incoming.cuts || existing.cuts || '';
              if (incoming.productId) {
                existing.productId = incoming.productId;
              }
              
              if (!existing.packDate) existing.packDate = incoming.packDate || '';
              if (!existing.lot) existing.lot = incoming.lot || '';
              if (!existing.pieces || existing.pieces === 0) {
                existing.pieces = incoming.pieces ?? 0;
              }
              if (!existing.netWeight || existing.netWeight === 0) {
                existing.netWeight = incoming.netWeight ?? 0;
              }
              if (!existing.mwOrderNumber) {
                existing.mwOrderNumber = incoming.mwOrderNumber || '';
              }
              if (!existing.box) existing.box = incoming.box || '';
              if (!existing.location) existing.location = incoming.location || '';
              if (!existing.currentLocation) existing.currentLocation = incoming.currentLocation || '';
              if (!existing.notes) existing.notes = incoming.notes || '';
              if (!existing.orderId) existing.orderId = incoming.orderId || '';

              if (!existing.tagIds || existing.tagIds.length === 0) {
                if (incoming.tagIds && incoming.tagIds.length > 0) {
                  existing.tagIds = incoming.tagIds;
                }
              }
              importedPreviewItems.push(buildOffSiteEntryPreviewItem(existing, productById, 'Merged'));
              continue;
            }
            
            const matchedProduct = incoming.productId 
              ? nextState.products?.find((p: any) => p.id === incoming.productId)
              : nextState.products?.find((p: any) => p.name.trim().toLowerCase() === (incoming.cuts || incoming.originalCutName || '').trim().toLowerCase());
            
            const defaultTags = matchedProduct?.defaultTagIds || [];
            const finalTagIds = (incoming.tagIds && incoming.tagIds.length > 0)
              ? incoming.tagIds
              : [...defaultTags];

            const pushed = {
              ...incoming,
              ...(matchedProduct && !incoming.productId ? { productId: matchedProduct.id } : {}),
              tagIds: finalTagIds
            };
            newEntriesToPush.push(pushed);
            importedPreviewItems.push(buildOffSiteEntryPreviewItem(pushed, productById, 'Imported'));
          }
          nextState.offSiteEntries = [...nextEntries, ...newEntriesToPush];
          const importedProductIds = new Set(newEntries.map((e: any) => e.productId).filter(Boolean));
          if (importedProductIds.size > 0) {
            nextState.products = nextState.products.map((p: any) => {
              if (importedProductIds.has(p.id) && p.isArchived) {
                return { ...p, isArchived: false };
              }
              return p;
            });
          }
        }
        const details = buildHistoryDetails({
          actionType: 'IMPORT_OFFSITE_ENTRIES',
          undoMode: 'audit_only',
          itemCount: newEntries.length,
          items: importedPreviewItems
        });
        const weightStr = details.totalWeight ? ` (${details.totalWeight} lbs)` : '';
        const importHist = newHistoryEntry(
          `${isReplace ? 'Replaced' : 'Imported'} ${newEntries.length} off-site package(s)${weightStr}.`,
          'offsite-import',
          undefined,
          'offsite',
          details
        );
        nextState.history = addHistory(nextState, importHist);
        break;
      }
      
      case 'ADD_MOVEMENT_ORDER': {
        const orders = nextState.movementOrders || [];
        const newOrder = action.payload.order;
        nextState.movementOrders = [...orders, newOrder];
        if (newOrder) {
          const hist = newHistoryEntry(
            `Created movement order "${newOrder.name}" (${newOrder.moves?.length || 0} planned cut(s)).`,
            newOrder.id,
            { type: 'DELETE_MOVEMENT_ORDER_BY_ID', orderId: newOrder.id },
            'offsite',
            buildHistoryDetails({
              actionType: 'ADD_MOVEMENT_ORDER',
              undoMode: 'standard',
              relatedOrderId: newOrder.id,
              orderName: newOrder.name,
              itemCount: newOrder.moves?.length || 0
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'UPDATE_MOVEMENT_ORDER': {
        const orders = nextState.movementOrders || [];
        const existingOrder = orders.find(o => o.id === action.payload.id);
        const milestone = isMovementOrderStatusMilestone(existingOrder, action.payload.updates);
        nextState.movementOrders = orders.map(o => o.id === action.payload.id ? { ...o, ...action.payload.updates } : o);
        if (existingOrder && milestone.isMilestone && milestone.nextStatus) {
          const verb = milestone.nextStatus === 'finalized'
            ? 'Finalized'
            : milestone.nextStatus === 'planning'
              ? 'Reopened to planning'
              : `Changed status to ${milestone.nextStatus} for`;
          const hist = newHistoryEntry(
            `${verb} movement order "${existingOrder.name}" (${milestone.previousStatus} -> ${milestone.nextStatus}).`,
            existingOrder.id,
            {
              type: 'RESTORE_MOVEMENT_ORDER_STATUS',
              orderId: existingOrder.id,
              previousStatus: milestone.previousStatus
            },
            'offsite',
            buildHistoryDetails({
              actionType: 'UPDATE_MOVEMENT_ORDER_STATUS',
              undoMode: 'standard',
              relatedOrderId: existingOrder.id,
              orderName: existingOrder.name,
              itemCount: existingOrder.moves?.length || 0,
              changedFields: ['status']
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'DELETE_MOVEMENT_ORDER': {
        const orders = nextState.movementOrders || [];
        const existingOrder = orders.find(o => o.id === action.payload.id);
        nextState.movementOrders = orders.filter(o => o.id !== action.payload.id);
        if (existingOrder) {
          const hist = newHistoryEntry(
            `Deleted movement order "${existingOrder.name}".`,
            existingOrder.id,
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'DELETE_MOVEMENT_ORDER',
              undoMode: 'audit_only',
              relatedOrderId: existingOrder.id,
              orderName: existingOrder.name,
              itemCount: existingOrder.moves?.length || 0
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'EXECUTE_MOVEMENT_ORDER': {
        const orders = nextState.movementOrders || [];
        const order = orders.find(o => o.id === action.payload.id);
        if (order && nextState.offSiteEntries) {
          const { 
            moveToStaging = false, 
            stagingDestIds,
            removeFromInventoryDestIds = [], 
            palletNames, 
            destinationIds, 
            entryIds 
          } = action.payload as any;

          // Determine whether this is a full execution or a partial/pallet-level execution
          const isPartialExecution = !!(
            (palletNames && palletNames.length > 0) ||
            (destinationIds && destinationIds.length > 0) ||
            (entryIds && entryIds.length > 0)
          );

          // Record original entries and locations before executing so we can undo it
          if (!order.originalEntries || order.originalEntries.length === 0) {
            order.originalEntries = nextState.offSiteEntries.filter(e => 
              order.moves.some(m => m.entryId === e.id)
            ).map(e => ({ ...e }));
          } else {
            const existingOrigIds = new Set(order.originalEntries.map(e => e.id));
            const newOrigs = nextState.offSiteEntries.filter(e => 
              order.moves.some(m => m.entryId === e.id) && !existingOrigIds.has(e.id)
            ).map(e => ({ ...e }));
            if (newOrigs.length > 0) {
              order.originalEntries = [...order.originalEntries, ...newOrigs];
            }
          }

          order.moves = order.moves.map(m => {
            const entry = nextState.offSiteEntries?.find(e => e.id === m.entryId) || order.originalEntries?.find(e => e.id === m.entryId);
            return {
              ...m,
              originalLocation: m.originalLocation || entry?.location || '',
              originalCurrentLocation: m.originalCurrentLocation || entry?.currentLocation || ''
            };
          });

          // Determine which entries to execute in this execution turn
          const alreadyConfirmedSet = new Set(order.confirmedMoveEntryIds || []);
          let targetEntryIdsToExecute = new Set<string>();

          if (entryIds && entryIds.length > 0) {
            entryIds.forEach((id: string) => {
              if (!alreadyConfirmedSet.has(id)) targetEntryIdsToExecute.add(id);
            });
          } else if (destinationIds && destinationIds.length > 0) {
            const destIdSet = new Set(destinationIds);
            order.moves.forEach(m => {
              const dId = m.actualLocation || m.targetLocation;
              if (destIdSet.has(dId) && !alreadyConfirmedSet.has(m.entryId)) {
                targetEntryIdsToExecute.add(m.entryId);
              }
            });
          } else if (palletNames && palletNames.length > 0) {
            const palletLowerSet = new Set(palletNames.map((p: string) => (p || '').trim().toLowerCase()));
            order.moves.forEach(m => {
              const dId = m.actualLocation || m.targetLocation;
              const dest = order.targetDestinations?.find(d => d.id === dId);
              const pName = (dest?.palletName || '').trim().toLowerCase();
              const entry = nextState.offSiteEntries?.find(e => e.id === m.entryId) || order.originalEntries?.find(e => e.id === m.entryId);
              const sourcePallet = (entry?.currentLocation || entry?.pallet || '').trim().toLowerCase();
              if ((palletLowerSet.has(pName) || palletLowerSet.has(sourcePallet)) && !alreadyConfirmedSet.has(m.entryId)) {
                targetEntryIdsToExecute.add(m.entryId);
              }
            });
          } else {
            // Full execution: execute all unconfirmed moves
            order.moves.forEach(m => {
              if (!alreadyConfirmedSet.has(m.entryId)) {
                targetEntryIdsToExecute.add(m.entryId);
              }
            });
          }

          // If no new entries need execution, check if all moves are confirmed and finalize
          if (targetEntryIdsToExecute.size === 0) {
            const allConfirmed = order.moves.length > 0 && order.moves.every(m => alreadyConfirmedSet.has(m.entryId));
            if (allConfirmed) {
              order.status = 'completed';
              order.executedAt = order.executedAt || new Date().toISOString();
            }
            nextState.movementOrders = orders.map(o => o.id === order.id ? order : o);
            break;
          }

          // execute moves
          const movesMap = new Map<string, string>();
          order.moves.forEach(m => {
            if (targetEntryIdsToExecute.has(m.entryId)) {
              movesMap.set(m.entryId, m.actualLocation || m.targetLocation);
            }
          });

          // STEP 1: CREATE OR UPDATE PALLETS FOR ALL TARGET DESTINATIONS IN THE CORRECT LOCATIONS
          if (order.targetDestinations) {
            const relevantDestIds = new Set(Array.from(movesMap.values()));
            for (const dest of order.targetDestinations) {
              if (relevantDestIds.has(dest.id) && dest.palletName && dest.palletName.trim()) {
                const palletNameStr = dest.palletName.trim();
                let palletObj = nextState.pallets?.find(p => p.id === palletNameStr || p.name === palletNameStr);
                if (!palletObj) {
                  palletObj = {
                    id: palletNameStr,
                    name: palletNameStr,
                    storageLocationId: dest.locationId,
                    isArchived: false
                  };
                  nextState.pallets = [...(nextState.pallets || []), palletObj];
                } else {
                  palletObj.storageLocationId = dest.locationId;
                  palletObj.isArchived = false;
                }

                // Ensure the corresponding on-site freezer representation is also unarchived
                const palletFreezerId = 'pallet-' + palletNameStr.replace(/\s+/g, '-').toLowerCase();
                const freezerObj = nextState.freezers?.find(f => f.id === palletFreezerId);
                if (freezerObj) {
                  (freezerObj as any).isArchived = false;
                }
              }
            }
          }

          const nextOffSiteEntries: any[] = [];

          // Pre-calculate if any boxes are split and determine their new names/suffixes
          const newBoxNamesMap = new Map<string, string>();
          
          // 1. Group active entries of each box
          const activeEntriesByBox: Record<string, any[]> = {};
          for (const e of nextState.offSiteEntries) {
            if (e.archived) continue;
            const b = (e.box || '').trim();
            if (b && b.toLowerCase() !== 'unassigned-box') {
              if (!activeEntriesByBox[b]) activeEntriesByBox[b] = [];
              activeEntriesByBox[b].push(e);
            }
          }

          // 2. For each box, see if it is split across different destination keys
          for (const [boxName, boxCuts] of Object.entries(activeEntriesByBox)) {
            const destinationGroups: Record<string, any[]> = {};
            for (const cut of boxCuts) {
              const destId = movesMap.get(cut.id);
              let destKey = '';
              if (movesMap.has(cut.id)) {
                const dest = order.targetDestinations?.find(d => d.id === destId);
                if (dest && removeFromInventoryDestIds.includes(dest.id)) {
                  // Removed from inventory - doesn't count towards active/staged groups
                  continue;
                }
                const loc = dest ? nextState.locations?.find((l: any) => l.id === dest.locationId) : null;
                const isHomeLoc = !!(loc && loc.isHome);
                const isStaging = (stagingDestIds ? stagingDestIds.includes(dest.id) : moveToStaging) && isHomeLoc;
                if (isStaging) {
                  destKey = `staging::${destId}`;
                } else {
                  destKey = `offsite::${destId}`;
                }
              } else {
                destKey = `stay::${cut.location || ''}::${cut.currentLocation || ''}`;
              }

              if (!destinationGroups[destKey]) {
                destinationGroups[destKey] = [];
              }
              destinationGroups[destKey].push(cut);
            }

            const groupKeys = Object.keys(destinationGroups);
            if (groupKeys.length > 1) {
              // The box is split! Force a name change with suffix -A, -B, etc.
              groupKeys.forEach((gKey, idx) => {
                const suffix = String.fromCharCode(65 + idx); // A, B, C...
                const splitBoxName = `${boxName}-${suffix}`;
                for (const cut of destinationGroups[gKey]) {
                  newBoxNamesMap.set(cut.id, splitBoxName);
                }
              });
            }
          }

          // STEP 2 & 3: UPDATE OFF SITE TABLE AND CONVERT STAGING ITEMS TO ON SITE INVENTORY
          const executedPreviewItems: any[] = [];
          for (let e of nextState.offSiteEntries) {
            // Apply new box name if it was split
            if (newBoxNamesMap.has(e.id)) {
              e = { ...e, box: newBoxNamesMap.get(e.id)! };
            }

            if (movesMap.has(e.id)) {
              const destId = movesMap.get(e.id) as string;
              const dest = order.targetDestinations?.find(d => d.id === destId);

              // A) Remove from inventory?
              if (dest && removeFromInventoryDestIds.includes(dest.id)) {
                executedPreviewItems.push(
                  buildOffSiteEntryPreviewItem(e, productById, `Removed -> ${dest.locationName || 'Delivered'}`)
                );
                nextOffSiteEntries.push({ ...e, archived: true, currentLocation: undefined });
                continue;
              }

              // B) Move to staging?
              const loc = dest ? nextState.locations?.find((l: any) => l.id === dest.locationId) : null;
              const isHomeLoc = !!(loc && loc.isHome);
              const isStaging = (stagingDestIds ? stagingDestIds.includes(dest.id) : moveToStaging) && isHomeLoc;

              if (isStaging) {
                const rawBox = (e.box || '').trim();
                let boxName = 'Staging Box';
                if (rawBox) {
                  boxName = /^box\s+/i.test(rawBox) ? rawBox : `Box ${rawBox}`;
                } else if (e.currentLocation) {
                  boxName = `Staging Pallet ${e.currentLocation.trim()}`;
                }

                let container = nextState.containers?.find(c => !c.freezerId && c.name.trim().toLowerCase() === boxName.trim().toLowerCase());
                if (!container) {
                  container = {
                    id: 'container-' + crypto.randomUUID(),
                    name: boxName.trim(),
                    freezerId: undefined,
                    deleteOnEmpty: true,
                    isBox: true,
                    icon: 'package'
                  };
                  nextState.containers = [...(nextState.containers || []), container];
                } else {
                  container.deleteOnEmpty = true;
                  container.isBox = true;
                  delete container.templateId;
                }

                let prod = e.productId ? nextState.products?.find(p => p.id === e.productId) : null;
                if (!prod) {
                  const cutsStr = e.cuts || '';
                  let itemNumber = '';
                  let namePart = cutsStr;
                  const match = cutsStr.match(/^(\d+)\s+(.*)$/);
                  if (match) {
                    itemNumber = match[1];
                    namePart = match[2];
                  }

                  prod = nextState.products?.find(p => 
                    (itemNumber && p.productNumbers?.includes(itemNumber)) || 
                    p.name.toLowerCase() === namePart.toLowerCase() ||
                    p.name.toLowerCase() === cutsStr.toLowerCase()
                  );
                }
                if (!prod) {
                  const cutsStr = e.cuts || '';
                  let itemNumber = '';
                  let namePart = cutsStr;
                  const match = cutsStr.match(/^(\d+)\s+(.*)$/);
                  if (match) {
                    itemNumber = match[1];
                    namePart = match[2];
                  }

                  const fallbackId = 'prod-' + crypto.randomUUID();
                  prod = {
                    id: fallbackId,
                    name: namePart || cutsStr || 'Unmapped Offsite Cut',
                    primaryCategory: 'Off-Site',
                    subCategory: 'Unmapped',
                    productNumbers: itemNumber ? [itemNumber] : [],
                    barcode: generateDefaultUpcABarcode(itemNumber) || undefined
                  };
                  nextState.products = [...(nextState.products || []), prod];
                }

                const wrongLabelVal = (e.wrongLabel && typeof e.wrongLabel === 'string' && e.wrongLabel.trim()) ? e.wrongLabel.trim() : undefined;
                const isActuallyWrongLabel = Boolean(wrongLabelVal || e.isWrongLabel || (e as any).wrongLabelOriginal);

                let resolvedWrongLabelName: string | undefined = undefined;
                if (isActuallyWrongLabel) {
                  if (wrongLabelVal) {
                    const origP = nextState.products?.find((p: any) => p.id === wrongLabelVal);
                    resolvedWrongLabelName = origP ? origP.name : wrongLabelVal;
                  }
                  if (!resolvedWrongLabelName && (e as any).wrongLabelOriginal) {
                    resolvedWrongLabelName = (e as any).wrongLabelOriginal;
                  }
                  if (!resolvedWrongLabelName && e.originalCutName) {
                    resolvedWrongLabelName = e.originalCutName;
                  }
                }
                const finalOriginalCutName = isActuallyWrongLabel ? resolvedWrongLabelName : undefined;

                const existingCut = nextState.meatCuts?.find(mc => mc.containerId === container.id && isSameVariant(mc, prod.id, e.notes, e.tagIds, finalOriginalCutName, isActuallyWrongLabel ? wrongLabelVal : undefined));
                const piecesCount = e.pieces || 1;

                if (existingCut) {
                  existingCut.quantity += piecesCount;
                  if (isActuallyWrongLabel) {
                    if (!existingCut.wrongLabel && wrongLabelVal) {
                      existingCut.wrongLabel = wrongLabelVal;
                    }
                    existingCut.isWrongLabel = true;
                    if (!existingCut.originalCutName && finalOriginalCutName) {
                      existingCut.originalCutName = finalOriginalCutName;
                    }
                  }
                } else {
                  const tagIds = e.tagIds || [];
                  const newMeatCut: any = {
                    id: crypto.randomUUID(),
                    productId: prod.id,
                    quantity: piecesCount,
                    containerId: container.id,
                    notes: e.notes || '',
                    tagIds: tagIds,
                    originalCutName: finalOriginalCutName,
                    wrongLabel: isActuallyWrongLabel ? wrongLabelVal : undefined,
                    isWrongLabel: isActuallyWrongLabel ? true : undefined,
                    wrongLabelOriginal: isActuallyWrongLabel ? (resolvedWrongLabelName || undefined) : undefined,
                    serial: e.serial || undefined,
                    packDate: e.packDate || undefined,
                    weight: e.netWeight || undefined
                  };
                  nextState.meatCuts = [...(nextState.meatCuts || []), newMeatCut];
                }
                executedPreviewItems.push(
                  buildOffSiteEntryPreviewItem(e, productById, `Staged in "${container.name}"`)
                );
                nextOffSiteEntries.push({ ...e, archived: true, currentLocation: undefined });
                continue;
              }

              // C) Standard offsite move
              if (dest) {
                // Find target location and derive target pallet name
                const targetPalletName = dest.palletName ? dest.palletName.trim() : (loc ? (loc.hasPallets ? 'Unassigned' : `${loc.name} - Unpalletized`) : destId);
                
                // Create or update target pallet
                let palletObj = nextState.pallets?.find(p => p.id === targetPalletName || p.name === targetPalletName);
                if (!palletObj) {
                  palletObj = {
                    id: targetPalletName,
                    name: targetPalletName,
                    storageLocationId: dest.locationId,
                    isArchived: false
                  };
                  nextState.pallets = [...(nextState.pallets || []), palletObj];
                } else {
                  palletObj.storageLocationId = dest.locationId;
                  palletObj.isArchived = false;
                }

                // Ensure corresponding on-site freezer is unarchived
                const palletFreezerId = 'pallet-' + targetPalletName.replace(/\s+/g, '-').toLowerCase();
                const freezerObj = nextState.freezers?.find(f => f.id === palletFreezerId);
                if (freezerObj) {
                  (freezerObj as any).isArchived = false;
                }

                // Create or update box with its new pallet relation
                if (e.box && e.box.trim()) {
                  const boxNameStr = e.box.trim();
                  let boxObj = nextState.boxes?.find((b: any) => b.id === boxNameStr || b.name === boxNameStr);
                  if (!boxObj) {
                    boxObj = {
                      id: boxNameStr,
                      name: boxNameStr,
                      palletId: targetPalletName,
                      isArchived: false
                    };
                    nextState.boxes = [...(nextState.boxes || []), boxObj];
                  } else {
                    boxObj.palletId = targetPalletName;
                    boxObj.isArchived = false;
                  }

                  // Unarchive matching container
                  const boxId = 'box-' + boxNameStr.replace(/\s+/g, '-').toLowerCase();
                  const containerObj = nextState.containers?.find(c => c.id === boxId);
                  if (containerObj) {
                    containerObj.isArchived = false;
                  }
                }

                const movedEntry = { 
                  ...e, 
                  currentLocation: targetPalletName,
                  pallet: targetPalletName,
                  storageLocationId: dest.locationId,
                  location: dest.locationName,
                  archived: false
                };
                executedPreviewItems.push(
                  buildOffSiteEntryPreviewItem(
                    movedEntry,
                    productById,
                    `Moved -> ${dest.locationName || ''}${targetPalletName ? ` / ${targetPalletName}` : ''}`.trim()
                  )
                );
                nextOffSiteEntries.push(movedEntry);
              } else {
                const movedEntry = { 
                  ...e, 
                  currentLocation: destId, 
                  pallet: destId,
                  archived: false
                };
                executedPreviewItems.push(buildOffSiteEntryPreviewItem(movedEntry, productById, `Moved -> ${destId}`));
                nextOffSiteEntries.push(movedEntry);
              }
            } else {
              nextOffSiteEntries.push(e);
            }
          }

          nextState.offSiteEntries = nextOffSiteEntries;

          // STEP 4: RETROACTIVE SANITY CHECK & EXPLICIT UNARCHIVING OF ITEMS NOT DESIGNATED FOR REMOVAL/STAGING
          // For all off-site entries, if they should be active, make absolutely sure their box, container, and pallet are unarchived too.
          for (const e of nextState.offSiteEntries) {
            const isMoved = movesMap.has(e.id);
            if (isMoved) {
              const destId = movesMap.get(e.id);
              const dest = order.targetDestinations?.find(d => d.id === destId);
              
              const isRemoved = !!(dest && removeFromInventoryDestIds.includes(dest.id));
              const loc = dest ? nextState.locations?.find((l: any) => l.id === dest.locationId) : null;
              const isStaged = !!((stagingDestIds && dest ? stagingDestIds.includes(dest.id) : moveToStaging) && loc && loc.isHome);

              if (!isRemoved && !isStaged) {
                e.archived = false;

                const targetPalletName = dest && dest.palletName ? dest.palletName.trim() : (loc ? (loc.hasPallets ? 'Unassigned' : `${loc.name} - Unpalletized`) : undefined);
                if (targetPalletName) {
                  e.currentLocation = targetPalletName;
                  e.pallet = targetPalletName;
                }
                if (dest) {
                  e.storageLocationId = dest.locationId;
                  e.location = dest.locationName;
                }

                // Ensure the box and container is unarchived
                if (e.box && e.box.trim()) {
                  const boxNameStr = e.box.trim();
                  let boxObj = nextState.boxes?.find((b: any) => b.id === boxNameStr || b.name === boxNameStr);
                  if (boxObj) {
                    boxObj.isArchived = false;
                    if (targetPalletName) {
                      boxObj.palletId = targetPalletName;
                    }
                  }

                  const boxId = 'box-' + boxNameStr.replace(/\s+/g, '-').toLowerCase();
                  const containerObj = nextState.containers?.find(c => c.id === boxId);
                  if (containerObj) {
                    containerObj.isArchived = false;
                  }
                }

                // Ensure the pallet and freezer is unarchived
                if (targetPalletName) {
                  const palletObj = nextState.pallets?.find((p: any) => p.id === targetPalletName || p.name === targetPalletName);
                  if (palletObj) {
                    palletObj.isArchived = false;
                    if (dest) {
                      palletObj.storageLocationId = dest.locationId;
                    }
                  }

                  const palletFreezerId = 'pallet-' + targetPalletName.replace(/\s+/g, '-').toLowerCase();
                  const freezerObj = nextState.freezers?.find(f => f.id === palletFreezerId);
                  if (freezerObj) {
                    (freezerObj as any).isArchived = false;
                  }
                }
              }
            }
          }

          // STEP 5: Update confirmation and delivery tracking
          const newlyExecutedIds = Array.from(targetEntryIdsToExecute);
          const updatedConfirmedMoveEntryIds = Array.from(new Set([...(order.confirmedMoveEntryIds || []), ...newlyExecutedIds]));
          order.confirmedMoveEntryIds = updatedConfirmedMoveEntryIds;

          const updatedConfirmedPallets = new Set<string>(order.confirmedPallets || []);
          if (order.targetDestinations) {
            for (const dest of order.targetDestinations) {
              const destMoves = order.moves.filter(m => (m.actualLocation || m.targetLocation) === dest.id);
              if (destMoves.length > 0 && destMoves.every(m => updatedConfirmedMoveEntryIds.includes(m.entryId))) {
                if (dest.palletName) updatedConfirmedPallets.add(dest.palletName);
                updatedConfirmedPallets.add(dest.id);
              }
            }
          }
          if (palletNames && palletNames.length > 0) {
            palletNames.forEach((p: string) => updatedConfirmedPallets.add(p));
          }
          order.confirmedPallets = Array.from(updatedConfirmedPallets);

          // Update delivered tracking for scanner
          const executedBoxes = new Set<string>();
          newlyExecutedIds.forEach(id => {
            const e = nextState.offSiteEntries?.find(x => x.id === id) || order.originalEntries?.find(x => x.id === id);
            if (e?.box) executedBoxes.add(e.box);
          });
          order.deliveredItemIds = Array.from(new Set([...(order.deliveredItemIds || []), ...newlyExecutedIds]));
          order.deliveredBoxIds = Array.from(new Set([...(order.deliveredBoxIds || []), ...Array.from(executedBoxes)]));

          // Check whether all moves have now been confirmed
          const allMovesConfirmed = order.moves.length > 0 && order.moves.every(m => updatedConfirmedMoveEntryIds.includes(m.entryId));

          if (allMovesConfirmed || !isPartialExecution) {
            order.status = 'completed';
            order.executedAt = order.executedAt || new Date().toISOString();
            const details = buildHistoryDetails({
              actionType: 'EXECUTE_MOVEMENT_ORDER',
              undoMode: 'order_revert',
              relatedOrderId: order.id,
              orderName: order.name,
              itemCount: executedPreviewItems.length || newlyExecutedIds.length,
              items: executedPreviewItems
            });
            const weightStr = details.totalWeight ? `, ${details.totalWeight} lbs` : '';
            const histDesc = `Executed movement order "${order.name}" (${executedPreviewItems.length || newlyExecutedIds.length} cut(s)${weightStr}).`;
            const hist = newHistoryEntry(histDesc, 'movement-completed', undefined, 'offsite', details);
            nextState.history = addHistory(nextState, hist);
          } else {
            order.status = 'finalized';
            const details = buildHistoryDetails({
              actionType: 'EXECUTE_MOVEMENT_ORDER',
              undoMode: 'order_revert',
              relatedOrderId: order.id,
              orderName: order.name,
              itemCount: newlyExecutedIds.length,
              items: executedPreviewItems
            });
            const histDesc = `Confirmed drop-off for movement order "${order.name}" (${newlyExecutedIds.length} cut(s) processed, ${order.moves.length - updatedConfirmedMoveEntryIds.length} remaining).`;
            const hist = newHistoryEntry(histDesc, 'movement-partial', undefined, 'offsite', details);
            nextState.history = addHistory(nextState, hist);
          }

          nextState.movementOrders = orders.map(o => o.id === order.id ? order : o);
        }
        break;
      }
      case 'REVERT_MOVEMENT_ORDER': {
        const orders = nextState.movementOrders || [];
        const order = orders.find(o => o.id === action.payload.id);
        if (order && (order.status === 'completed' || order.status === 'finalized') && nextState.offSiteEntries) {
          const { palletNames, destinationIds, entryIds } = (action.payload || {}) as any;
          const isPartialRevert = !!(
            (palletNames && palletNames.length > 0) ||
            (destinationIds && destinationIds.length > 0) ||
            (entryIds && entryIds.length > 0)
          );

          // Determine which entries to revert
          const confirmedIds = new Set<string>(order.confirmedMoveEntryIds || (order.moves || []).map(m => m.entryId));
          let targetEntryIdsToRevert = new Set<string>();

          if (entryIds && entryIds.length > 0) {
            entryIds.forEach((id: string) => {
              if (confirmedIds.has(id)) targetEntryIdsToRevert.add(id);
            });
          } else if (destinationIds && destinationIds.length > 0) {
            const destIdSet = new Set(destinationIds);
            order.moves.forEach(m => {
              const dId = m.actualLocation || m.targetLocation;
              if (destIdSet.has(dId) && confirmedIds.has(m.entryId)) {
                targetEntryIdsToRevert.add(m.entryId);
              }
            });
          } else if (palletNames && palletNames.length > 0) {
            const palletLowerSet = new Set(palletNames.map((p: string) => (p || '').trim().toLowerCase()));
            order.moves.forEach(m => {
              const dId = m.actualLocation || m.targetLocation;
              const dest = order.targetDestinations?.find(d => d.id === dId);
              const pName = (dest?.palletName || '').trim().toLowerCase();
              const entry = nextState.offSiteEntries?.find(e => e.id === m.entryId) || order.originalEntries?.find(e => e.id === m.entryId);
              const sourcePallet = (entry?.currentLocation || entry?.pallet || '').trim().toLowerCase();
              if ((palletLowerSet.has(pName) || palletLowerSet.has(sourcePallet)) && confirmedIds.has(m.entryId)) {
                targetEntryIdsToRevert.add(m.entryId);
              }
            });
          } else {
            // Full revert: revert all confirmed moves
            confirmedIds.forEach(id => targetEntryIdsToRevert.add(id));
          }

          const originalBoxNames = new Set<string>();

          if (order.originalEntries && order.originalEntries.length > 0) {
            const { originalEntries } = order;

            for (const oe of originalEntries) {
              const b = (oe.box || '').trim();
              if (b) {
                originalBoxNames.add(b);
              }
            }

            const entriesToRevert = originalEntries.filter(oe => targetEntryIdsToRevert.has(oe.id));

            for (const e of entriesToRevert) {
              const move = order.moves.find(m => m.entryId === e.id);
              if (move) {
                const destId = move.actualLocation || move.targetLocation;
                const dest = order.targetDestinations?.find(d => d.id === destId);
                const loc = dest ? nextState.locations?.find((l: any) => l.id === dest.locationId) : null;
                const isHomeLoc = !!(loc && loc.isHome);

                if (isHomeLoc) {
                  // Check if the box name was suffix-split or original
                  const rawBox = (e.box || '').trim();
                  let boxName = 'Staging Box';
                  if (rawBox) {
                    boxName = /^box\s+/i.test(rawBox) ? rawBox : `Box ${rawBox}`;
                  } else if (e.currentLocation) {
                    boxName = `Staging Pallet ${e.currentLocation.trim()}`;
                  }
                  
                  // Also support checking the suffix container if it was split
                  let container = nextState.containers?.find(c => !c.freezerId && c.name.trim().toLowerCase() === boxName.trim().toLowerCase());
                  if (!container && e.box) {
                    // Try to find container matching any split suffix (e.g., Box 24-A, Box 24-B, etc.)
                    const searchPattern = `box ${e.box.trim()}-`;
                    container = nextState.containers?.find(c => !c.freezerId && c.name.trim().toLowerCase().startsWith(searchPattern));
                  }

                  if (container) {
                    const cutsStr = e.cuts || '';
                    let itemNumber = '';
                    let namePart = cutsStr;
                    const match = cutsStr.match(/^(\d+)\s+(.*)$/);
                    if (match) {
                      itemNumber = match[1];
                      namePart = match[2];
                    }
                    const prod = nextState.products?.find(p => 
                      (itemNumber && p.productNumbers?.includes(itemNumber)) || 
                      p.name.toLowerCase() === namePart.toLowerCase() ||
                      p.name.toLowerCase() === cutsStr.toLowerCase()
                    );
                    if (prod) {
                      const wrongLabelVal = (e.wrongLabel && typeof e.wrongLabel === 'string' && e.wrongLabel.trim()) ? e.wrongLabel.trim() : undefined;
                      const isActuallyWrongLabel = Boolean(wrongLabelVal || e.isWrongLabel || (e as any).wrongLabelOriginal);
                      let resolvedWrongLabelName: string | undefined = undefined;
                      if (isActuallyWrongLabel) {
                        if (wrongLabelVal) {
                          const origP = nextState.products?.find((p: any) => p.id === wrongLabelVal);
                          resolvedWrongLabelName = origP ? origP.name : wrongLabelVal;
                        }
                        if (!resolvedWrongLabelName && (e as any).wrongLabelOriginal) {
                          resolvedWrongLabelName = (e as any).wrongLabelOriginal;
                        }
                        if (!resolvedWrongLabelName && e.originalCutName) {
                          resolvedWrongLabelName = e.originalCutName;
                        }
                      }
                      const finalOriginalCutName = isActuallyWrongLabel ? resolvedWrongLabelName : undefined;
                      const existingCut = nextState.meatCuts?.find(mc => mc.containerId === container.id && isSameVariant(mc, prod.id, e.notes, e.tagIds, finalOriginalCutName, isActuallyWrongLabel ? wrongLabelVal : undefined));
                      if (existingCut) {
                        existingCut.quantity -= e.pieces || 1;
                        if (existingCut.quantity <= 0) {
                          nextState.meatCuts = nextState.meatCuts.filter(mc => mc.id !== existingCut.id);
                        }
                      }
                    }
                    const isContainerEmpty = !nextState.meatCuts.some(mc => mc.containerId === container.id);
                    if (isContainerEmpty && container.deleteOnEmpty) {
                      nextState.containers = nextState.containers.filter(c => c.id !== container.id);
                    }
                  }
                }
              }

              if (!nextState.offSiteEntries.some(oe => oe.id === e.id)) {
                nextState.offSiteEntries.push(e);
              }
            }
          }

          nextState.offSiteEntries = nextState.offSiteEntries.map(e => {
            if (!targetEntryIdsToRevert.has(e.id)) return e;
            const move = order.moves.find(m => m.entryId === e.id);
            const currentBox = (e.box || '').trim();
            let restoredBox = e.box;

            if (currentBox) {
              for (const origBox of originalBoxNames) {
                if (currentBox === origBox || currentBox.startsWith(origBox + '-')) {
                  restoredBox = origBox;
                  break;
                }
              }
            }

            if (move && move.originalLocation !== undefined) {
              const origEntry = order.originalEntries?.find(oe => oe.id === e.id);
              
              // Relational Revert: restore original box and pallet relations
              if (restoredBox && restoredBox.trim()) {
                const boxNameStr = restoredBox.trim();
                const originalPalletName = (origEntry?.pallet || origEntry?.currentLocation || '').trim();
                
                if (originalPalletName) {
                  let boxObj = nextState.boxes?.find((b: any) => b.id === boxNameStr || b.name === boxNameStr);
                  if (boxObj) {
                    boxObj.palletId = originalPalletName;
                    boxObj.isArchived = false;
                  }
                  
                  // Restore original pallet location if possible
                  if (origEntry?.storageLocationId) {
                    let palletObj = nextState.pallets?.find(p => p.id === originalPalletName || p.name === originalPalletName);
                    if (palletObj) {
                      palletObj.storageLocationId = origEntry.storageLocationId;
                      palletObj.isArchived = false;
                    }
                  }
                }
              }

              return {
                ...e,
                box: restoredBox,
                currentLocation: origEntry ? origEntry.currentLocation : e.currentLocation,
                pallet: origEntry ? origEntry.pallet : e.pallet,
                storageLocationId: origEntry ? origEntry.storageLocationId : e.storageLocationId,
                location: origEntry ? origEntry.location : e.location,
                archived: origEntry ? !!origEntry.archived : false
              };
            }

            if (restoredBox !== e.box) {
              return { ...e, box: restoredBox };
            }
            return e;
          });

          // Update confirmed sets after revert
          const remainingConfirmedIds = (order.confirmedMoveEntryIds || []).filter(id => !targetEntryIdsToRevert.has(id));
          order.confirmedMoveEntryIds = remainingConfirmedIds;

          // Re-calculate confirmed pallets
          const remainingConfirmedPallets: string[] = [];
          if (order.targetDestinations) {
            for (const dest of order.targetDestinations) {
              const destMoves = order.moves.filter(m => (m.actualLocation || m.targetLocation) === dest.id);
              if (destMoves.length > 0 && destMoves.every(m => remainingConfirmedIds.includes(m.entryId))) {
                if (dest.palletName) remainingConfirmedPallets.push(dest.palletName);
                remainingConfirmedPallets.push(dest.id);
              }
            }
          }
          order.confirmedPallets = remainingConfirmedPallets;

          if (!isPartialRevert || remainingConfirmedIds.length === 0) {
            order.status = 'finalized';
            delete order.executedAt;
            delete order.originalEntries;
            order.confirmedPallets = [];
            order.confirmedMoveEntryIds = [];
            order.moves = order.moves.map(m => {
              const { originalLocation, originalCurrentLocation, ...rest } = m;
              return rest;
            });
          } else {
            order.status = 'finalized';
          }

          const revertedPreviewItems = nextState.offSiteEntries
            .filter(e => targetEntryIdsToRevert.has(e.id))
            .map(e => buildOffSiteEntryPreviewItem(e, productById, 'Reverted'));

          const histDesc = `Reverted movement execution for order "${order.name}" (${targetEntryIdsToRevert.size} cut(s) restored).`;
          const hist = newHistoryEntry(
            histDesc,
            'movement-revert',
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'REVERT_MOVEMENT_ORDER',
              undoMode: 'audit_only',
              relatedOrderId: order.id,
              orderName: order.name,
              itemCount: targetEntryIdsToRevert.size,
              items: revertedPreviewItems
            })
          );
          nextState.history = addHistory(nextState, hist);

          nextState.movementOrders = orders.map(o => o.id === order.id ? order : o);
        }
        break;
      }

      case 'CLEAR_OFFSITE_ENTRIES': {
        const prevCount = (nextState.offSiteEntries || []).length;
        nextState.offSiteEntries = [];
        if (prevCount > 0) {
          const hist = newHistoryEntry(
            `Cleared all ${prevCount} off-site inventory package(s).`,
            'offsite-clear',
            undefined,
            'offsite',
            buildHistoryDetails({
              actionType: 'CLEAR_OFFSITE_ENTRIES',
              undoMode: 'audit_only',
              itemCount: prevCount
            })
          );
          nextState.history = addHistory(nextState, hist);
        }
        break;
      }
      case 'ADD_CUSTOM_LIST': {
        const {
          name,
          description,
          allowNotes,
          isInventoryControlled,
          controlType,
          controlCondition,
          notificationEnabled,
          notificationType,
          notificationChannelIds,
          notificationRecipientOverride,
          notificationDailyDigestMode,
          notificationDigestChannelIds,
          notificationCustomSchedule,
          notificationImmediate
        } = action.payload;
        const listId = 'custom-list-' + crypto.randomUUID();
        const lists = nextState.customLists || [];
        const newList = {
          id: listId,
          name: name.trim(),
          description: description ? description.trim() : '',
          allowNotes,
          isInventoryControlled,
          controlType: isInventoryControlled ? (controlType || 'prompt') : undefined,
          controlCondition: isInventoryControlled ? (controlCondition || 'min') : undefined,
          notificationEnabled: !!notificationEnabled,
          notificationType: notificationType || 'all_items',
          notificationChannelIds: Array.isArray(notificationChannelIds) ? notificationChannelIds : undefined,
          notificationRecipientOverride: notificationRecipientOverride ? String(notificationRecipientOverride).trim() : undefined,
          notificationDailyDigestMode: notificationDailyDigestMode || undefined,
          notificationDigestChannelIds: Array.isArray(notificationDigestChannelIds) ? notificationDigestChannelIds : undefined,
          notificationCustomSchedule: notificationCustomSchedule || undefined,
          notificationImmediate: notificationImmediate || undefined,
          lastNotifiedAt: null,
          items: []
        };
        nextState.customLists = [...lists, newList];
        break;
      }
      case 'EDIT_CUSTOM_LIST': {
        const { listId, updates } = action.payload;
        const lists = nextState.customLists || [];
        nextState.customLists = lists.map(cl => cl.id === listId ? { ...cl, ...updates } : cl);
        break;
      }
      case 'DELETE_CUSTOM_LIST': {
        const { listId } = action.payload;
        nextState.customLists = (nextState.customLists || []).filter(cl => cl.id !== listId);
        nextState.products = nextState.products.map(p => {
          if (p.listThresholds && p.listThresholds[listId] !== undefined) {
            const copy = { ...p.listThresholds };
            delete copy[listId];
            return { ...p, listThresholds: copy };
          }
          return p;
        });
        break;
      }
      case 'TOGGLE_PRODUCT_ON_LIST': {
        const { listId, productId, notes, forceState, controlSource, threshold } = action.payload;
        const lists = nextState.customLists || [];
        nextState.customLists = lists.map(cl => {
          if (cl.id !== listId) return cl;
          const exists = cl.items.some(item => item.productId === productId);
          const shouldHave = forceState !== undefined ? forceState : !exists;
          
          let nextItems = [...cl.items];
          if (shouldHave) {
            if (!exists) {
              const prod = nextState.products?.find(p => p.id === productId);
              const defaultThreshold = prod?.listThresholds?.[listId];
              const defaultCS = prod?.listControlSources?.[listId] || 'onsite_count';
              nextItems.push({
                productId,
                notes: notes || '',
                addedAt: new Date().toISOString(),
                controlSource: controlSource || defaultCS,
                threshold: threshold !== undefined ? threshold : defaultThreshold
              });
            } else {
              nextItems = nextItems.map(item => {
                if (item.productId !== productId) return item;
                const updated = { ...item };
                if (notes !== undefined) updated.notes = notes;
                if (controlSource !== undefined) updated.controlSource = controlSource;
                if (threshold !== undefined) updated.threshold = threshold;
                return updated;
              });
            }
          } else {
            nextItems = nextItems.filter(item => item.productId !== productId);
          }
          
          return { ...cl, items: nextItems };
        });

        if (threshold !== undefined) {
          nextState.products = (nextState.products || []).map(p => {
            if (p.id !== productId) return p;
            const existingThresholds = { ...(p.listThresholds || {}) };
            if (threshold === null || threshold === undefined) {
              delete existingThresholds[listId];
            } else {
              existingThresholds[listId] = threshold;
            }
            return { ...p, listThresholds: existingThresholds };
          });
        }
        break;
      }
      case 'BATCH_TOGGLE_PRODUCTS_ON_LIST': {
        const { updates } = action.payload;
        for (const update of updates) {
          const { listId, productId, notes, forceState, controlSource, threshold } = update;
          const lists = nextState.customLists || [];
          nextState.customLists = lists.map(cl => {
            if (cl.id !== listId) return cl;
            const exists = cl.items.some(item => item.productId === productId);
            const shouldHave = forceState !== undefined ? forceState : !exists;
            
            let nextItems = [...cl.items];
            if (shouldHave) {
              if (!exists) {
                const prod = nextState.products?.find(p => p.id === productId);
                const defaultThreshold = prod?.listThresholds?.[listId];
                const defaultCS = prod?.listControlSources?.[listId] || 'onsite_count';
                nextItems.push({
                  productId,
                  notes: notes || '',
                  addedAt: new Date().toISOString(),
                  controlSource: controlSource || defaultCS,
                  threshold: threshold !== undefined ? threshold : defaultThreshold
                });
              } else {
                nextItems = nextItems.map(item => {
                  if (item.productId !== productId) return item;
                  const updated = { ...item };
                  if (notes !== undefined) updated.notes = notes;
                  if (controlSource !== undefined) updated.controlSource = controlSource;
                  if (threshold !== undefined) updated.threshold = threshold;
                  return updated;
                });
              }
            } else {
              nextItems = nextItems.filter(item => item.productId !== productId);
            }
            
            return { ...cl, items: nextItems };
          });

          if (threshold !== undefined) {
            nextState.products = (nextState.products || []).map(p => {
              if (p.id !== productId) return p;
              const existingThresholds = { ...(p.listThresholds || {}) };
              if (threshold === null || threshold === undefined) {
                delete existingThresholds[listId];
              } else {
                existingThresholds[listId] = threshold;
              }
              return { ...p, listThresholds: existingThresholds };
            });
          }
        }
        break;
      }
      case 'UPDATE_LIST_ITEM_CONTROL_SOURCE': {
        const { listId, productId, controlSource } = action.payload;
        const lists = nextState.customLists || [];
        nextState.customLists = lists.map(cl => {
          if (cl.id !== listId) return cl;
          return {
            ...cl,
            items: cl.items.map(item => item.productId === productId ? { ...item, controlSource } : item)
          };
        });
        break;
      }
      case 'UPDATE_LIST_ITEM_THRESHOLD': {
        const { listId, productId, threshold } = action.payload;
        const lists = nextState.customLists || [];
        nextState.customLists = lists.map(cl => {
          if (cl.id !== listId) return cl;
          return {
            ...cl,
            items: cl.items.map(item => item.productId === productId ? {
              ...item,
              threshold: threshold !== null && threshold !== undefined ? threshold : undefined
            } : item)
          };
        });
        nextState.products = (nextState.products || []).map(p => {
          if (p.id !== productId) return p;
          const copy = { ...(p.listThresholds || {}) };
          if (threshold === null || threshold === undefined) {
            delete copy[listId];
          } else {
            copy[listId] = threshold;
          }
          return { ...p, listThresholds: copy };
        });
        break;
      }
      case 'UPDATE_LIST_ITEM_NOTE': {
        const { listId, productId, notes } = action.payload;
        const lists = nextState.customLists || [];
        nextState.customLists = lists.map(cl => {
          if (cl.id !== listId) return cl;
          return {
            ...cl,
            items: cl.items.map(item => item.productId === productId ? { ...item, notes } : item)
          };
        });
        break;
      }
      case 'TOGGLE_LIST_ITEM_NOTIFICATION': {
        const { listId, productId, notifyEnabled } = action.payload;
        const lists = nextState.customLists || [];
        nextState.customLists = lists.map(cl => {
          if (cl.id !== listId) return cl;
          return {
            ...cl,
            items: cl.items.map(item => item.productId === productId ? { ...item, notifyEnabled: !!notifyEnabled } : item)
          };
        });
        break;
      }
      case 'UPDATE_NOTIFICATION_SETTINGS': {
        const payload = action.payload || {};
        const currentSettings = (nextState.notificationSettings && nextState.notificationSettings[0]) || {
          id: 'global',
          enabled: false,
          digestEnabled: false,
          digestTime: '20:00',
          digestMode: 'combined',
          method: 'homeassistant',
          timezone: getUserTimezone()
        };
        const updated = { ...currentSettings, ...payload };
        nextState.notificationSettings = [updated];

        // Also synchronize with auto_snapshot_config if timezone provided
        if (payload.timezone) {
          const cfg = loadAutoSnapshotConfig();
          cfg.timezone = payload.timezone;
          saveAutoSnapshotConfig(cfg);
        }
        break;
      }
      case 'ADD_LOCATION': {
        const { id, name, address, contact, notes, isHome, type } = action.payload;
        const locs = nextState.locations || [];
        const isCurrentlyHome = !!isHome;
        const newLoc = {
          id: id || ('loc-' + crypto.randomUUID()),
          name: name.trim(),
          address: address ? address.trim() : '',
          contact: contact ? contact.trim() : '',
          notes: notes ? notes.trim() : '',
          isHome: isCurrentlyHome,
          type,
          hasPallets: true
        };
        let updatedLocs = [...locs];
        if (isCurrentlyHome) {
          updatedLocs = updatedLocs.map(l => ({ ...l, isHome: false }));
        }
        nextState.locations = [...updatedLocs, newLoc];
        const auditDesc = `Location "${newLoc.name}" was created.`;
        nextState.history = addHistory(nextState, newHistoryEntry(auditDesc, newLoc.id, undefined, 'system', buildHistoryDetails({ actionType: 'ADD_LOCATION', undoMode: 'standard', locationName: newLoc.name })));
        break;
      }
      case 'EDIT_LOCATION': {
        const { locationId, updates } = action.payload;
        const locs = nextState.locations || [];
        let updatedLocs = [...locs];
        if (updates.isHome) {
          updatedLocs = updatedLocs.map(l => ({ ...l, isHome: false }));
        }
        const forcedUpdates = { ...updates, hasPallets: true };
        nextState.locations = updatedLocs.map(l => l.id === locationId ? { ...l, ...forcedUpdates } : l);
        const editedLocName = locs.find(l => l.id === locationId)?.name || 'Unknown Location';
        const auditDesc = `Location "${editedLocName}" was updated.`;
        nextState.history = addHistory(nextState, newHistoryEntry(auditDesc, locationId || 'location', undefined, 'system', buildHistoryDetails({ actionType: 'EDIT_LOCATION', undoMode: 'standard', locationName: editedLocName })));
        break;
      }
      case 'DELETE_LOCATION': {
        const { locationId } = action.payload;
        const locs = nextState.locations || [];
        const deletedLocName = locs.find(l => l.id === locationId)?.name || 'Unknown Location';
        nextState.locations = locs.filter(l => l.id !== locationId);
        const auditDesc = `Location "${deletedLocName}" was permanently deleted.`;
        nextState.history = addHistory(nextState, newHistoryEntry(auditDesc, locationId || 'location', undefined, 'system', buildHistoryDetails({ actionType: 'DELETE_LOCATION', undoMode: 'standard', locationName: deletedLocName })));
        break;
      }
      case 'SET_HOME_LOCATION': {
        const { locationId } = action.payload;
        const locs = nextState.locations || [];
        const newHomeLocName = locs.find(l => l.id === locationId)?.name || 'Unknown';
        nextState.locations = locs.map(l => ({
          ...l,
          isHome: l.id === locationId
        }));
        const auditDesc = `Location "${newHomeLocName}" is now set as the primary Home/On-Site location.`;
        nextState.history = addHistory(nextState, newHistoryEntry(auditDesc, locationId || 'location', undefined, 'system', buildHistoryDetails({ actionType: 'SET_HOME_LOCATION', undoMode: 'standard', locationName: newHomeLocName })));
        break;
      }
      case 'REPLACE_STATE': {
        nextState = { ...action.payload };
        break;
      }
      case 'UNDO': {
        const { snapshotId, historyId } = action.payload || {};
        const undoResult = await executeUndoInternal({
          snapshotId,
          historyId,
          user: String(ingressUser || 'User'),
          clientDevice: clientMeta.clientDevice,
          clientInfo: clientMeta.clientInfo
        });
        if (!undoResult.success) {
          return res.status(undoResult.notFound ? 404 : 400).json({
            error: undoResult.error || 'No undoable action found in memory history.'
          });
        }
        return res.json(undoResult.state);
      }
      case 'PURGE_HISTORY': {
        const { olderThanDays } = action.payload || {};
        // Enforce multi-year threshold (minimum 365 days / 1 year)
        // CRITICAL RULE: History is preserved while a package is in the system.
        // It is only purged when the package has been departed/out of custody for > olderThanDays.
        if (typeof olderThanDays === 'number' && olderThanDays >= 365) {
          const retentionResult = calculateHistoryRetention(nextState.history || [], nextState, olderThanDays);
          const auditEntry = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            description: `Archived & purged ${retentionResult.purgedCount} historical audit entries for packages/records departed >${olderThanDays} days (${retentionResult.keptCount} entries retained; active packages in system protected 100%).`,
            targetId: 'history-maintenance',
            user: String(ingressUser),
            clientDevice: clientMeta.clientDevice,
            clientInfo: clientMeta.clientInfo,
            scope: 'system' as HistoryScope,
            details: buildHistoryDetails({
              actionType: 'PURGE_HISTORY',
              undoMode: 'audit_only',
              itemCount: retentionResult.purgedCount
            })
          };
          nextState.history = [auditEntry, ...retentionResult.toKeep];
        }
        break;
      }
      case 'ADD_LABEL_TYPE':
      case 'EDIT_LABEL_TYPE':
      case 'DELETE_LABEL_TYPE':
      case 'UPSERT_LABEL_PROCESSOR_CONFIG':
      case 'DELETE_LABEL_PROCESSOR_CONFIG':
      case 'UPSERT_LABEL_DEFAULT_RULE':
      case 'DELETE_LABEL_DEFAULT_RULE':
      case 'RECEIVE_LABEL_STOCK':
      case 'TRANSFER_LABEL_STOCK':
      case 'ADJUST_LABEL_STOCK':
      case 'RECONCILE_LABEL_STOCK': {
        const labelResult = applyLabelAction(nextState as any, action, String(ingressUser));
        if (labelResult && labelResult.changed) {
          nextState = labelResult.nextState as any;
          if (labelResult.historyDescription) {
            const hist = newHistoryEntry(
              labelResult.historyDescription,
              labelResult.targetId,
              undefined,
              'butcher',
              buildHistoryDetails({
                actionType: action.type,
                undoMode: 'standard'
              })
            );
            nextState.history = addHistory(nextState, hist);
          }
        }
        break;
      }
      default:
        return res.status(400).json({ error: 'Unsupported action type.' });
    }

    // Automatic idempotent order label consumption reconciliation for butcher orders & cuts
    let labelHooksMutated = false;
    const orderLabelHookActions = new Set([
      'ADD_BUTCHER_ORDER',
      'EDIT_BUTCHER_ORDER',
      'DELETE_BUTCHER_ORDER',
      'ADD_OFFSITE_ENTRY',
      'UPDATE_OFFSITE_ENTRY',
      'DELETE_OFFSITE_ENTRY',
      'BULK_DELETE_OFFSITE_ENTRIES',
      'BULK_EDIT_OFFSITE_ENTRIES'
    ]);
    if (orderLabelHookActions.has(action.type)) {
      const candidateOrderIds = new Set<string>();
      if (action.type === 'ADD_BUTCHER_ORDER' && action.payload?.order?.id) {
        candidateOrderIds.add(action.payload.order.id);
      } else if ((action.type === 'EDIT_BUTCHER_ORDER' || action.type === 'DELETE_BUTCHER_ORDER') && action.payload?.orderId) {
        candidateOrderIds.add(action.payload.orderId);
      } else {
        const prevEntryById = new Map<string, any>((state.offSiteEntries || []).map((e: any) => [e.id, e]));
        const nextEntryById = new Map<string, any>((nextState.offSiteEntries || []).map((e: any) => [e.id, e]));
        const idsToInspect = new Set<string>([...prevEntryById.keys(), ...nextEntryById.keys()]);
        for (const eid of idsToInspect) {
          const p = prevEntryById.get(eid);
          const n = nextEntryById.get(eid);
          if (p !== n && (p?.orderId || n?.orderId)) {
            if (p?.orderId) candidateOrderIds.add(p.orderId);
            if (n?.orderId) candidateOrderIds.add(n.orderId);
          }
        }
      }
      if (candidateOrderIds.size > 0) {
        const hookRes = applyOrderLabelReconciliationHooks(
          nextState as any,
          Array.from(candidateOrderIds),
          String(ingressUser)
        );
        if (hookRes.changed) {
          nextState = hookRes.nextState as any;
          labelHooksMutated = true;
        }
      }
    }

    // Ensure newly created audit log entry has clientDevice, clientInfo, and scope populated
    const createdFreshHistory =
      action.type !== 'REPLACE_STATE' &&
      action.type !== 'UNDO' &&
      nextState.history?.[0] &&
      nextState.history[0].id !== state.history?.[0]?.id;

    if (createdFreshHistory) {
      const newHistory = nextState.history[0];
      if (newHistory) {
        if (!newHistory.clientDevice) {
          newHistory.clientDevice = clientMeta.clientDevice;
        }
        if (!newHistory.clientInfo) {
          newHistory.clientInfo = clientMeta.clientInfo;
        }
        if (!newHistory.scope) {
          newHistory.scope = resolveHistoryScope(newHistory, {
            offSiteEntryIds: new Set((nextState.offSiteEntries || []).map((e: any) => e.id)),
            butcherOrderIds: new Set((nextState.butcherOrders || []).map((o: any) => o.id)),
            movementOrderIds: new Set((nextState.movementOrders || []).map((o: any) => o.id)),
            palletIds: new Set((nextState.pallets || []).map((p: any) => p.id)),
            locationIds: new Set((nextState.locations || []).map((l: any) => l.id)),
            productIds: new Set((nextState.products || []).map((p: any) => p.id))
          });
        }
      }
    }

    // Enrich new audit log entry with undo reconstruction data if not already set
    if (action.type !== 'REPLACE_STATE' && action.type !== 'UNDO' && action.type !== 'PURGE_HISTORY') {
      const newHistory = nextState.history?.[0];
      if (newHistory && !newHistory.undoData) {
        if (action.type === 'UPDATE_MEAT_QUANTITY') {
          const priorCut = (state.meatCuts || []).find((c: any) => c.id === action.payload?.meatCutId);
          if (priorCut) {
            newHistory.undoData = {
              type: 'RESTORE_MEAT_CUT_QUANTITY',
              meatCutId: priorCut.id,
              previousQuantity: priorCut.quantity,
              productId: priorCut.productId,
              containerId: priorCut.containerId,
              notes: priorCut.notes,
              tagIds: priorCut.tagIds,
              originalCutName: priorCut.originalCutName
            };
          }
        } else if (action.type === 'MOVE_CONTAINER') {
          const priorContainer = (state.containers || []).find((c: any) => c.id === action.payload?.containerId);
          if (priorContainer) {
            const priorCuts = action.payload?.deleteCuts 
              ? (state.meatCuts || []).filter((mc: any) => mc.containerId === priorContainer.id) 
              : undefined;
            newHistory.undoData = {
              type: 'RESTORE_MOVE_CONTAINER',
              containerId: priorContainer.id,
              previousFreezerId: priorContainer.freezerId,
              deletedCuts: priorCuts,
              restoredContainer: priorContainer
            };
          }
        } else if (action.type === 'EDIT_CONTAINER') {
          const priorContainer = (state.containers || []).find((c: any) => c.id === action.payload?.id);
          if (priorContainer) {
            newHistory.undoData = {
              type: 'RESTORE_CONTAINER',
              previousContainer: { ...priorContainer }
            };
          }
        } else if (action.type === 'EDIT_PRODUCT') {
          const priorProduct = (state.products || []).find((p: any) => p.id === action.payload?.productId);
          if (priorProduct) {
            newHistory.undoData = {
              type: 'RESTORE_PRODUCT',
              previousProduct: { ...priorProduct }
            };
          }
        } else if (action.type === 'DELETE_CONTAINER') {
          const priorContainer = (state.containers || []).find((c: any) => c.id === action.payload?.containerId);
          if (priorContainer) {
            newHistory.undoData = {
              type: 'RESTORE_DELETED_CONTAINER',
              container: { ...priorContainer }
            };
          }
        }
      }
    }

    // Determine targeted tables for fast SQLite delta sync
    let affectedTables = getAffectedTablesForAction(action.type);
    if (labelHooksMutated && Array.isArray(affectedTables)) {
      affectedTables = Array.from(
        new Set([...affectedTables, 'butcher_orders', 'label_balances', 'label_transactions', 'custom_lists'])
      );
    }
    const latestHistoryRecord = nextState.history?.[0];
    await saveState(nextState, affectedTables, latestHistoryRecord);

    // Broadcast change to other active restockers in real-time (exclude sender to prevent double-refresh race conditions)
    notifyInventoryUpdate(clientId);

    // Trigger immediate item-added and threshold-breach notifications asynchronously without delaying UI response
    void processImmediateNotificationsForAction(action, state, nextState).catch(notifErr => {
      console.error('Async immediate notification error:', notifErr);
    });

    // Return the updated state directly to avoid unnecessary disk re-reads and ensure instant response
    (nextState as any)._affectedTables = affectedTables;
    res.json(nextState);

  } catch (err: any) {
    console.error('Error applying inventory action backend:', err);
    res.status(500).json({
      error: 'Failed to process inventory action.',
      details: err.message || String(err),
      message: `Failed to process inventory action: ${err.message || String(err)}`
    });
  }
});

// ---------------- PHOTO MANAGER ENDPOINTS ----------------

app.get('/api/photos', async (req, res) => {
  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      return res.json([]);
    }
    const state = await loadState();
    const files = fs.readdirSync(UPLOADS_DIR);
    const photos = files
      .map(f => {
        const fullPath = path.join(UPLOADS_DIR, f);
        if (!fs.existsSync(fullPath)) return null;
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) return null;

        const urlPath = `uploads/${f}`;
        const attachments = collectPhotoAttachments(state, f);

        return {
          filename: f,
          url: urlPath,
          size: stat.size,
          mtime: stat.mtime.toISOString(),
          attachments
        };
      })
      .filter(Boolean);

    res.json(photos);
  } catch (err: any) {
    console.error('Error fetching photos:', err);
    res.status(500).json({ error: 'Failed to retrieve photos' });
  }
});

app.post('/api/photos/delete-bulk', requireEditAuth, async (req, res) => {
  try {
    const { filenames } = req.body;
    if (!filenames || !Array.isArray(filenames)) {
      return res.status(400).json({ error: 'filenames array is required.' });
    }

    const state = await loadState();

    filenames.forEach(f => {
      // Basic sanitization to prevent directory traversal
      if (typeof f !== 'string' || f.includes('..') || f.includes('/') || f.includes('\\')) {
        return;
      }

      const filePath = path.join(UPLOADS_DIR, f);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (e) {
          console.error(`Failed to delete file from disk: ${f}`, e);
        }
      }
    });

    const dbChanged = clearPhotoReferencesInState(state, filenames);

    if (dbChanged) {
      await saveState(state, ['products', 'containers', 'container_templates']);
      notifyInventoryUpdate();
    }

    res.json({ success: true });
  } catch (err: any) {
    console.error('Error deleting photos bulk:', err);
    res.status(500).json({ error: 'Failed to delete photos bulk.' });
  }
});

app.post('/api/photos/deduplicate', requireEditAuth, async (req, res) => {
  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      return res.json({ merged: 0, savedBytes: 0 });
    }

    const state = await loadState();
    const files = fs.readdirSync(UPLOADS_DIR);
    
    // Group files by hash
    const groupsByHash: { [hash: string]: Array<{ filename: string; path: string; size: number }> } = {};

    files.forEach(f => {
      const fullPath = path.join(UPLOADS_DIR, f);
      if (!fs.existsSync(fullPath)) return;
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) return;

      try {
        const fileBuffer = fs.readFileSync(fullPath);
        const hash = crypto.createHash('md5').update(fileBuffer).digest('hex');
        if (!groupsByHash[hash]) {
          groupsByHash[hash] = [];
        }
        groupsByHash[hash].push({ filename: f, path: fullPath, size: stat.size });
      } catch (e) {
        console.error(`Failed to calculate hash for ${f}:`, e);
      }
    });

    let mergedCount = 0;
    let savedBytes = 0;
    let dbChanged = false;

    // Process groups with duplicates
    for (const hash of Object.keys(groupsByHash)) {
      const group = groupsByHash[hash];
      if (group.length <= 1) continue;

      // Canonical file is the first one
      const canonical = group[0];
      const canonicalUrl = `uploads/${canonical.filename}`;
      const dupeFilenames = group.slice(1).map(d => d.filename);

      if (rewritePhotoReferencesInState(state, dupeFilenames, canonicalUrl)) {
        dbChanged = true;
      }

      for (let i = 1; i < group.length; i++) {
        const dupe = group[i];
        // Delete duplicate file from disk
        try {
          if (fs.existsSync(dupe.path)) {
            fs.unlinkSync(dupe.path);
          }
          mergedCount++;
          savedBytes += dupe.size;
        } catch (e) {
          console.error(`Failed to delete duplicate file ${dupe.filename}:`, e);
        }
      }
    }

    if (dbChanged) {
      await saveState(state, ['products', 'containers', 'container_templates']);
      notifyInventoryUpdate();
    }

    res.json({ success: true, merged: mergedCount, savedBytes });
  } catch (err: any) {
    console.error('Deduplication failed:', err);
    res.status(500).json({ error: 'Failed to deduplicate photos.' });
  }
});

app.post('/api/photos/assign', requireEditAuth, async (req, res) => {
  try {
    const { imageUrl, targetId, targetType } = req.body;
    if (!targetId || !targetType) {
      return res.status(400).json({ error: 'targetId and targetType are required.' });
    }
    if (targetType !== 'product' && targetType !== 'container' && targetType !== 'container_template') {
      return res.status(400).json({ error: `Unsupported targetType: ${targetType}` });
    }

    const state = await loadState();
    const { found, updatedTables } = assignPhotoToTargetInState(state, {
      imageUrl,
      targetId,
      targetType,
    });

    if (!found) {
      return res.status(404).json({ error: `Target ${targetType} with ID ${targetId} not found.` });
    }

    await saveState(state, updatedTables);
    notifyInventoryUpdate();

    res.json({ success: true });
  } catch (err: any) {
    console.error('Failed to assign photo:', err);
    res.status(500).json({ error: 'Failed to assign photo.' });
  }
});


app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', version: APP_VERSION });
});

// Global error-handling middleware for Express
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('[Express Global Error]:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal Server Error', message: err?.message || 'Unknown error' });
  }
});

// ---------------- HOSTING SETUP & SERVER START ----------------

// Process-level resilience against unhandled rejections and async disconnects
process.on('uncaughtException', (err) => {
  console.error('[Process Uncaught Exception]:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.warn('[Process Unhandled Rejection]:', reason);
});

async function startServer() {
  // Proactively query Home Assistant system configuration to detect host timezone
  fetchHomeAssistantTimezone().catch(e => console.warn('Could not auto-fetch HA timezone:', e));

  let activeViteServer: { close: () => Promise<void> } | null = null;

  // Vite development integration when not running in production.
  // Initialize Vite asynchronously while binding the HTTP listener immediately so port probes
  // succeed right away and page requests smoothly await Vite readiness.
  if (process.env.NODE_ENV !== "production") {
    let finalRoot = process.cwd();
    if (fs.existsSync(path.join(appDirname, 'index.html'))) {
      finalRoot = appDirname;
    }
    const configFilePath = path.join(finalRoot, 'vite.config.ts');

    const viteMiddlewarePromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          root: finalRoot,
          configFile: fs.existsSync(configFilePath) ? configFilePath : false,
          server: {
            middlewareMode: true,
            hmr: false,
            ws: false as any
          },
          appType: "spa",
        })
      )
      .then((vite) => {
        activeViteServer = vite;
        return vite.middlewares;
      })
      .catch((err) => {
        console.error('[Vite Startup Error]:', err);
        throw err;
      });

    app.use(createDeferredViteMiddleware(viteMiddlewarePromise));
  } else {
    let distPath = path.join(process.cwd(), 'dist');
    if (!fs.existsSync(distPath) || !fs.existsSync(path.join(distPath, 'index.html'))) {
      if (fs.existsSync(path.join(appDirname, 'dist', 'index.html'))) {
        distPath = path.join(appDirname, 'dist');
      }
    }
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      }
    }));
    app.use((req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(503).type('text/html; charset=utf-8').send(renderFailsafeHtmlPage());
    });
  }

  const server = app.listen(PORT, HOST, () => {
    try {
      const tz = getUserTimezone();
      const nowInfo = getDateAndMinutesInTz(new Date(), tz);
      console.log(`Inventory tracker server is booted on port http://localhost:${PORT} (Timezone: ${tz}, Local Time: ${nowInfo.dateStr} ${nowInfo.hour}:${nowInfo.minute.toString().padStart(2, '0')})`);
    } catch (bootLogErr) {
      console.log(`Inventory tracker server is booted on port http://localhost:${PORT}`);
    }

    setImmediate(() => {
      ensurePublicIconsExist(PWA_ICON_DIRS);
    });

    // Sync HA Add-on Configure backup options, then run rolling backup & notification checks
    setTimeout(() => {
      try { loadAutoSnapshotConfig(); } catch (e) { console.error(e); }
      runAutomaticRollingSnapshots().catch(err => console.error(err));
      checkAndTriggerScheduledNotifications().catch(err => console.error('Error running initial notification check:', err));
    }, 3000);
  });

  server.on('error', (err: any) => {
    console.error('[Server Listen Error]:', err);
    if (err?.code === 'EADDRINUSE' || err?.code === 'EACCES') {
      process.exit(1);
    }
  });

  let shuttingDown = false;
  const gracefulShutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExitTimer = setTimeout(() => process.exit(0), 1500);
    forceExitTimer.unref?.();
    try {
      if (activeViteServer) {
        await activeViteServer.close().catch(() => {});
      }
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      if (db) {
        try {
          db.close();
        } catch {
          // ignore close errors
        }
      }
    } finally {
      clearTimeout(forceExitTimer);
      process.exit(0);
    }
  };

  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

startServer();

