#!/usr/bin/env node
/**
 * Strapi Full Backup Script
 *
 * Downloads ALL collection data as JSON + ALL referenced media files.
 * Produces a manifest.json that maps every media file back to its
 * source collection, entry (documentId + name/title), and field,
 * so the entire database can be restored from scratch.
 *
 * Destinations:
 *   1. Local:  Website/_Database_Backup/strapi-backup-DATE/  (JSON + media)
 *   2. Google Drive: CforC-Backups/DATE/            (JSON + media, via rclone if configured)
 *
 * ΟΧΙ GitHub. Ως τις 30/9/2026 έσπρωχνε τη βάση στο repo StrapiDBforCforC,
 * που ήταν ΔΗΜΟΣΙΟ — 116 μέλη με Email, Phone, TaxId, FatherName και hashes
 * κωδικών, αναγνώσιμα από οποιονδήποτε, από 21/5 ως 30/9/2026.
 *
 * Notifications:
 *   Sends email to it@cultureforchange.net on success or failure via Resend.
 *
 * Usage:  node scripts/backup-strapi-db.js
 * Cron:   Runs automatically every 10 days
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { execSync } = require('child_process');

// ─── Config ──────────────────────────────────────────────
const PROJECT_DIR = path.resolve(__dirname, '..');
const STRAPI_REPO_DIR = path.join(PROJECT_DIR, 'StrapiDBforCforC');
const BACKUP_ROOT = path.join(PROJECT_DIR, '_Database_Backup');
const MAX_LOCAL_BACKUPS = 5;
const NOTIFY_EMAIL = 'it@cultureforchange.net';
const RCLONE_REMOTE = 'CforC_WebsiteDB_BACKUP:CforC-Backups'; // rclone remote name

// Load .env.local
const envPath = path.join(PROJECT_DIR, '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL;
const TOKEN = process.env.STRAPI_API_TOKEN;
const RESEND_API_KEY = process.env.RESEND_API_KEY;

if (!STRAPI_URL || !TOKEN) {
  console.error('ERROR: Missing STRAPI_URL or STRAPI_API_TOKEN in .env.local');
  process.exit(1);
}

// Collections to back up.
// NOTE: do NOT include pagination[*] here — fetchAllPaginated handles paging.
// Strapi silently caps pagination[limit] at 100 regardless of the requested value,
// so any single fetch with limit=1000 will lose entries beyond the 100th.
const COLLECTIONS = [
  { endpoint: 'members?populate=*', name: 'members', labelField: 'Name' },
  { endpoint: 'activities?populate=*', name: 'activities', labelField: 'Title' },
  { endpoint: 'open-calls?populate=*', name: 'open-calls', labelField: 'Title' },
  { endpoint: 'projects?populate[cover_image]=true&populate[project_images]=true&populate[partners][populate]=logo&populate[external_links]=true&populate[project_entries][populate][cover_image]=true&populate[supporters_banner_light]=true&populate[supporters_banner_dark]=true', name: 'projects', labelField: 'title' },
  { endpoint: 'working-groups?populate=*', name: 'working-groups', labelField: 'Title' },
  { endpoint: 'coordination-teams?populate=*', name: 'coordination-teams', labelField: 'name' },
  { endpoint: 'newsletters?populate=*', name: 'newsletters', labelField: 'Title' },
];

// ─── Helpers ─────────────────────────────────────────────

/** Ο logger της main, ώστε οι επαναλήψεις να φαίνονται ΚΑΙ στο backup.log. */
let LOG = (msg) => console.log(msg);

/**
 * ΜΙΑ πολιτική επανάληψης για ΟΛΟ το δίκτυο αυτού του script.
 *
 * 1/12/2026: ο Mac ξύπνησε αργά, το DNS απάντησε στις 09:03:06, και οι δύο
 * πρώτες συλλογές πέθαναν μέσα στα επόμενα 63 δευτερόλεπτα — TLS socket
 * disconnected και ECONNRESET. Από τις 09:04:12 ΟΛΑ δούλευαν. Το κατέβασμα
 * πολυμέσων επέζησε δεύτερου μπλακάουτ στις 09:32 επειδή ΕΙΧΕ επανάληψη·
 * οι συλλογές δεν είχαν καμία, οπότε ένα τρεμόπαιγμα 63 δευτερολέπτων
 * κόστισε 120 μέλη, 69 δράσεις και ~1.500 αρχεία πολυμέσων.
 *
 * Δύο διαδρομές δικτύου στο ίδιο αρχείο δεν επιτρέπεται να έχουν άλλη
 * αντοχή. Το παράθυρο (1+3+8+20s συν ο χρόνος των προσπαθειών) καλύπτει
 * άνετα το μετρημένο τρεμόπαιγμα.
 */
async function withRetry(label, fn) {
  const delays = [1000, 3000, 8000, 20000];
  let lastErr;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      // Μόνιμη αποτυχία (404, 403, 401): η επανάληψη δεν αλλάζει τίποτα.
      if (/HTTP (4\d\d)/.test(err.message)) throw err;
      if (attempt < delays.length) {
        LOG(`  retry ${attempt + 1}/${delays.length} ${label}: ${err.message}`);
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
    }
  }
  throw lastErr;
}

function fetchJSONOnce(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, {
      headers: { Authorization: `Bearer ${TOKEN}` },
      timeout: 60000,
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(new Error(`Invalid JSON from ${url}: ${body.slice(0, 100)}`));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error(`Timeout: ${url}`)); });
  });
}

/** Ίδια αντοχή με το κατέβασμα αρχείων — δες withRetry. */
function fetchJSON(url) {
  const label = url.replace(/^https?:\/\/[^/]+\/api\//, '').slice(0, 70);
  return withRetry(label, () => fetchJSONOnce(url));
}

function downloadFileOnce(url, destPath) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, { timeout: 120000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        downloadFileOnce(res.headers.location, destPath).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} downloading ${url}`));
        return;
      }
      const file = fs.createWriteStream(destPath);
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
      file.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error(`Timeout downloading ${url}`)); });
  });
}

async function downloadFile(url, destPath) {
  const label = url.split('/').pop().slice(0, 50);
  await withRetry(label, () => downloadFileOnce(url, destPath));
}

/**
 * Fetch every entry from a Strapi collection by paging through start/limit.
 * Strapi caps pagination[limit] at 100 — must loop until meta.pagination.total is reached.
 */
async function fetchAllPaginated(endpoint, pageSize = 100) {
  const base = `${STRAPI_URL}/api/${endpoint}`;
  const sep = base.includes('?') ? '&' : '?';
  const collected = [];
  let start = 0;
  let total = Infinity;
  let lastMeta = null;
  while (start < total) {
    const url = `${base}${sep}pagination[start]=${start}&pagination[limit]=${pageSize}&pagination[withCount]=true`;
    const page = await fetchJSON(url);
    const rows = page?.data || [];
    collected.push(...rows);
    lastMeta = page?.meta || lastMeta;
    total = page?.meta?.pagination?.total ?? collected.length;
    if (rows.length === 0) break;
    start += rows.length;
  }
  return { data: collected, meta: lastMeta };
}

/**
 * Recursively find all media objects in a Strapi response.
 */
function extractMediaFromValue(value, currentPath = '') {
  const results = [];
  if (!value || typeof value !== 'object') return results;

  if (value.url && value.mime) {
    const entry = {
      url: value.url,
      fieldPath: currentPath,
      name: value.name || null,
      mime: value.mime,
      formats: {},
    };
    if (value.formats && typeof value.formats === 'object') {
      for (const [formatName, formatData] of Object.entries(value.formats)) {
        if (formatData && formatData.url) {
          entry.formats[formatName] = formatData.url;
        }
      }
    }
    results.push(entry);
    return results;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      results.push(...extractMediaFromValue(value[i], `${currentPath}[${i}]`));
    }
    return results;
  }

  for (const [key, val] of Object.entries(value)) {
    if (key === 'meta' || key === 'pagination') continue;
    results.push(...extractMediaFromValue(val, currentPath ? `${currentPath}.${key}` : key));
  }

  return results;
}

function absoluteUrl(url) {
  if (url.startsWith('http')) return url;
  return `${STRAPI_URL}${url}`;
}

function safeFilename(url) {
  const urlObj = new URL(absoluteUrl(url));
  return urlObj.pathname
    .replace(/^\/uploads\//, '')
    .replace(/\//g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * Send email notification via Resend
 */
/**
 * Ειδοποίηση ΧΩΡΙΣ δίκτυο.
 *
 * Την 1/9/2026 το αντίγραφο απέτυχε επειδή ο Mac δεν είχε δίκτυο — και η
 * ειδοποίηση αποτυχίας ταξίδευε από το ΙΔΙΟ δίκτυο, οπότε δεν έφυγε ποτέ.
 * Ένα σύστημα που σου λέει ότι χάλασε μέσω αυτού που χάλασε, δεν σου λέει
 * τίποτα. Αυτή η ειδοποίηση ζει στο μηχάνημα και δουλεύει χωρίς γραμμή.
 */
function notifyLocally(title, message) {
  try {
    const esc = (s) => String(s).replace(/[\\"]/g, '').replace(/[\r\n]+/g, ' ').slice(0, 200);
    execSync(
      `osascript -e 'display notification "${esc(message)}" with title "${esc(title)}" sound name "Basso"'`,
      { stdio: 'pipe', timeout: 10000 }
    );
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Το /_health του Strapi: 204 ΧΩΡΙΣ διακριτικό (επαληθευμένο 2/12/2026,
 * 204 σε 0,7s). Το /api/* θα γύριζε 403, άρα δεν κάνει για πύλη.
 */
function probeHealth(baseUrl) {
  return new Promise((resolve) => {
    const mod = baseUrl.startsWith('https') ? https : http;
    const req = mod.get(`${baseUrl}/_health`, { timeout: 20000 }, (res) => {
      res.resume();
      resolve(res.statusCode < 400 ? null : `HTTP ${res.statusCode}`);
    });
    req.on('error', (e) => resolve(e.code || e.message));
    req.on('timeout', () => { req.destroy(); resolve('TIMEOUT'); });
  });
}

/**
 * Περίμενε το δίκτυο αντί να τα παρατήσεις αμέσως.
 *
 * Ο Mac στις 10:00 μπορεί να μόλις ξύπνησε και το wifi να μην έχει πιάσει.
 * Την 1/9 όλες οι συλλογές απέτυχαν με ENOTFOUND μέσα σε 91 χιλιοστά του
 * δευτερολέπτου — δηλαδή ούτε καν προσπάθησε δεύτερη φορά. Συνολική
 * αναμονή ~30 λεπτά, που δεν κοστίζει τίποτα όταν όλα πάνε καλά.
 *
 * ΤΟ DNS ΔΕΝ ΕΙΝΑΙ ΠΡΟΣΒΑΣΙΜΟΤΗΤΑ. 1/12/2026: η πύλη άνοιξε στις 09:03:06
 * επειδή απάντησε το lookup — και οι δύο επόμενες συλλογές πέθαναν πριν
 * καν στηθεί το TLS («Client network socket disconnected before secure TLS
 * connection was established»). Η πύλη χτίστηκε για το ENOTFOUND της 1/9
 * και η αστοχία μετακόμισε ένα επίπεδο πιο πάνω, όπου περνούσε ανενόχλητη.
 * Τώρα ρωτάμε το ΙΔΙΟ πράγμα που θα ρωτήσει και η δουλειά: μια αληθινή
 * κλήση HTTPS που πρέπει να γυρίσει.
 */
async function waitForNetwork(host, log) {
  const dns = require('dns').promises;
  const waitsSec = [0, 60, 300, 600, 900];
  for (const wait of waitsSec) {
    if (wait) {
      log(`Network: waiting ${wait}s before retry...`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
    try {
      await dns.lookup(host);
    } catch (err) {
      log(`Network: ${host} does not resolve (${err.code || err.message})`);
      continue;
    }
    const probeErr = await probeHealth(STRAPI_URL);
    if (!probeErr) {
      if (wait) log('Network: /_health answers — continuing');
      return true;
    }
    log(`Network: ${host} resolves but /_health fails (${probeErr})`);
  }
  return false;
}

async function sendEmail(subject, htmlBody) {
  if (!RESEND_API_KEY) {
    console.log('WARN: No RESEND_API_KEY — skipping email notification');
    return;
  }

  const payload = JSON.stringify({
    from: 'CforC Backup <it@cultureforchange.net>',
    to: [NOTIFY_EMAIL],
    subject: subject,
    html: htmlBody,
  });

  return new Promise((resolve, reject) => {
    const req = https.request('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
      timeout: 15000,
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          console.log('Email notification sent successfully');
          resolve();
        } else {
          console.log(`Email send failed (HTTP ${res.statusCode}): ${body}`);
          reject(new Error(`Email failed: ${body}`));
        }
      });
    });
    req.on('error', (err) => {
      console.log(`Email send error: ${err.message}`);
      reject(err);
    });
    req.write(payload);
    req.end();
  });
}


/**
 * Sync full backup (with media) to Google Drive via rclone
 */
function syncToGoogleDrive(backupDir, dateStr) {
  // Use absolute path for rclone — LaunchAgent PATH doesn't include /opt/homebrew/bin
  const rcloneBin = fs.existsSync('/opt/homebrew/bin/rclone')
    ? '/opt/homebrew/bin/rclone'
    : 'rclone';

  try {
    // Check if rclone is installed and configured
    execSync(`${rcloneBin} listremotes`, { stdio: 'pipe' });
  } catch {
    console.log('WARN: rclone not installed or not configured — skipping Google Drive sync');
    return false;
  }

  try {
    const remotePath = `${RCLONE_REMOTE}/${dateStr}`;
    // Each backup uploads a full ~2GB snapshot to a new date-stamped folder.
    // 30 min wasn't enough on slow days — give it 3h and parallelise transfers.
    execSync(`${rcloneBin} copy "${backupDir}" "${remotePath}" --transfers=8 --checkers=16 --stats-one-line --quiet`, {
      stdio: 'pipe',
      timeout: 10800000, // 3h timeout for large uploads
      maxBuffer: 10 * 1024 * 1024,
    });

    // Clean old backups on Drive (keep last 5)
    try {
      const lsOutput = execSync(`${rcloneBin} lsd "${RCLONE_REMOTE}"`, { stdio: 'pipe' }).toString();
      const driveDirs = lsOutput
        .split('\n')
        .map(line => line.trim().split(/\s+/).pop())
        .filter(d => d && d.startsWith('2'))
        .sort()
        .reverse();

      for (let i = MAX_LOCAL_BACKUPS; i < driveDirs.length; i++) {
        execSync(`${rcloneBin} purge "${RCLONE_REMOTE}/${driveDirs[i]}"`, { stdio: 'pipe', timeout: 30000 });
      }
    } catch (cleanupErr) {
      console.log(`Google Drive cleanup warning: ${cleanupErr.message}`);
    }

    console.log('Google Drive: Backup synced successfully');
    return true;
  } catch (err) {
    console.log(`Google Drive sync failed: ${err.message}`);
    return false;
  }
}

// ─── Main ────────────────────────────────────────────────

async function main() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '');
  const backupDir = path.join(BACKUP_ROOT, `strapi-backup-${dateStr}`);
  const dataDir = path.join(backupDir, 'data');
  const mediaDir = path.join(backupDir, 'media');
  const logLines = [];
  const errors = [];

  function log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    logLines.push(line);
  }
  LOG = log;   // οι επαναλήψεις του withRetry γράφονται στο ίδιο ημερολόγιο

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(mediaDir, { recursive: true });

  log(`Starting full backup to ${backupDir}`);
  log(`Strapi URL: ${STRAPI_URL}`);

  // ── Phase 1: Download JSON data ──
  const manifest = {
    backupDate: now.toISOString(),
    strapiUrl: STRAPI_URL,
    collections: {},
    media: [],
  };

  let totalEntries = 0;
  let successCollections = 0;

  // ── Phase 0: υπάρχει δίκτυο; ──
  // Πριν χτυπήσουμε επτά φορές τον ίδιο τοίχο, ρωτάμε μία φορά και
  // περιμένουμε. Αν δεν έρθει ποτέ, η ειδοποίηση είναι ΤΟΠΙΚΗ — το email
  // θα ταξίδευε από τη γραμμή που λείπει.
  const strapiHost = new URL(STRAPI_URL).hostname;
  if (!(await waitForNetwork(strapiHost, log))) {
    log('ERROR: No network after ~30 minutes of retries. Backup aborted.');
    notifyLocally(
      'CforC backup FAILED',
      'Χωρίς δίκτυο μετά από 30 λεπτά. Δεν πάρθηκε αντίγραφο. Τρέξε το χειροκίνητα όταν συνδεθείς.'
    );
    const logFile = path.join(BACKUP_ROOT, 'backup.log');
    fs.appendFileSync(logFile, logLines.join('\n') + '\n---\n');
    process.exit(1);
  }

  for (const col of COLLECTIONS) {
    try {
      log(`Fetching ${col.name}...`);
      const json = col.isSingle
        ? await fetchJSON(`${STRAPI_URL}/api/${col.endpoint}`)
        : await fetchAllPaginated(col.endpoint);

      const filePath = path.join(dataDir, `${col.name}.json`);
      fs.writeFileSync(filePath, JSON.stringify(json, null, 2));

      const entries = col.isSingle ? (json.data ? [json.data] : []) : (json.data || []);
      totalEntries += entries.length;
      successCollections++;

      manifest.collections[col.name] = {
        entryCount: entries.length,
        file: `data/${col.name}.json`,
        labelField: col.labelField,
      };

      for (const entry of entries) {
        const entryId = entry.documentId || entry.id || 'unknown';
        const entryLabel = col.labelField ? (entry[col.labelField] || entryId) : entryId;
        const mediaItems = extractMediaFromValue(entry);

        for (const media of mediaItems) {
          const localName = safeFilename(media.url);
          const mediaEntry = {
            collection: col.name,
            entryDocumentId: entry.documentId || null,
            entryId: entry.id || null,
            entryLabel: entryLabel,
            field: media.fieldPath,
            originalUrl: absoluteUrl(media.url),
            localFile: `media/${localName}`,
            mime: media.mime,
            formats: {},
          };

          for (const [formatName, formatUrl] of Object.entries(media.formats)) {
            const formatLocalName = `${formatName}_${safeFilename(formatUrl)}`;
            mediaEntry.formats[formatName] = {
              originalUrl: absoluteUrl(formatUrl),
              localFile: `media/${formatLocalName}`,
            };
          }

          manifest.media.push(mediaEntry);
        }
      }

      log(`  OK ${col.name}: ${entries.length} entries`);
    } catch (err) {
      log(`  FAIL ${col.name}: ${err.message}`);
      errors.push(`${col.name}: ${err.message}`);
      manifest.collections[col.name] = { error: err.message };
    }
  }

  if (successCollections === 0) {
    log('ERROR: All collection downloads failed. Strapi may be down.');
    // ΠΡΩΤΑ η τοπική ειδοποίηση: αν φταίει το δίκτυο, το email δεν θα φύγει
    // και θα μείνεις να νομίζεις ότι όλα πήγαν καλά.
    notifyLocally('CforC backup FAILED', 'Καμία συλλογή δεν κατέβηκε. Δες το _Database_Backup/cron.log.');

    await sendEmail(
      '🔴 CforC Backup FAILED — Strapi is down',
      `<h2 style="color:#e53e3e;">Backup Failed</h2>
       <p><strong>Date:</strong> ${now.toISOString()}</p>
       <p><strong>Reason:</strong> All API requests failed. Strapi appears to be down.</p>
       <h3>Errors:</h3>
       <ul>${errors.map(e => `<li>${e}</li>`).join('')}</ul>
       <p>Please check Strapi Cloud dashboard immediately:<br>
       <a href="https://cloud.strapi.io">cloud.strapi.io</a></p>`
    ).catch(() => {});

    fs.rmSync(backupDir, { recursive: true, force: true });
    process.exit(1);
  }

  // ── Phase 2: Download media files ──
  const allUrls = new Map();
  for (const m of manifest.media) {
    allUrls.set(m.originalUrl, m.localFile);
    for (const fmt of Object.values(m.formats)) {
      allUrls.set(fmt.originalUrl, fmt.localFile);
    }
  }

  const totalMedia = allUrls.size;
  log(`Downloading ${totalMedia} media files...`);

  let mediaSuccess = 0;
  let mediaFailed = 0;
  let downloaded = 0;

  const urlEntries = [...allUrls.entries()];
  for (let i = 0; i < urlEntries.length; i += 5) {
    const batch = urlEntries.slice(i, i + 5);
    const promises = batch.map(async ([url, localFile]) => {
      const destPath = path.join(backupDir, localFile);
      try {
        await downloadFile(url, destPath);
        mediaSuccess++;
      } catch (err) {
        mediaFailed++;
        log(`  WARN: Failed to download ${url}: ${err.message}`);
      }
      downloaded++;
      if (downloaded % 100 === 0 || downloaded === totalMedia) {
        log(`  Media progress: ${downloaded}/${totalMedia}`);
      }
    });
    await Promise.all(promises);
  }

  log(`Media download complete: ${mediaSuccess} OK, ${mediaFailed} failed`);

  // ── Phase 3: Write manifest and summary ──
  fs.writeFileSync(
    path.join(backupDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  const summary = [
    `STRAPI BACKUP SUMMARY`,
    `=====================`,
    `Date: ${now.toISOString()}`,
    `Strapi: ${STRAPI_URL}`,
    ``,
    `COLLECTIONS:`,
    ...Object.entries(manifest.collections).map(([name, info]) =>
      info.error
        ? `  ${name}: FAILED (${info.error})`
        : `  ${name}: ${info.entryCount} entries`
    ),
    ``,
    `MEDIA: ${mediaSuccess} files downloaded (${mediaFailed} failed)`,
    ``,
    `MEDIA MAPPING (collection → entry → field → file):`,
    ``,
  ];

  const mediaByCollection = {};
  for (const m of manifest.media) {
    if (!mediaByCollection[m.collection]) mediaByCollection[m.collection] = [];
    mediaByCollection[m.collection].push(m);
  }

  for (const [colName, items] of Object.entries(mediaByCollection)) {
    summary.push(`── ${colName} ──`);
    for (const m of items) {
      summary.push(`  ${m.entryLabel}`);
      summary.push(`    documentId: ${m.entryDocumentId}`);
      summary.push(`    field: ${m.field}`);
      summary.push(`    file: ${m.localFile}`);
      if (Object.keys(m.formats).length > 0) {
        for (const [fmt, fmtData] of Object.entries(m.formats)) {
          summary.push(`    ${fmt}: ${fmtData.localFile}`);
        }
      }
    }
    summary.push(``);
  }

  fs.writeFileSync(path.join(backupDir, 'summary.txt'), summary.join('\n'));

  // ── Phase 4: Cleanup old local backups ──
  if (fs.existsSync(BACKUP_ROOT)) {
    const dirs = fs.readdirSync(BACKUP_ROOT)
      .filter(d => d.startsWith('strapi-backup-') && fs.statSync(path.join(BACKUP_ROOT, d)).isDirectory())
      .sort()
      .reverse();

    for (let i = MAX_LOCAL_BACKUPS; i < dirs.length; i++) {
      const oldDir = path.join(BACKUP_ROOT, dirs[i]);
      fs.rmSync(oldDir, { recursive: true, force: true });
      log(`Removed old local backup: ${dirs[i]}`);
    }
  }

  // ── Phase 5: ΚΑΤΑΡΓΗΘΗΚΕ — καμία ώθηση σε GitHub ──
  //
  // Ως τις 30/9/2026 αυτό το βήμα έσπρωχνε ΟΛΟΚΛΗΡΗ τη βάση στο repo
  // StrapiDBforCforC, που ήταν ΔΗΜΟΣΙΟ: πέντε ημερομηνίες, 116 μέλη με
  // Email, Phone, TaxId, FatherName και hashes κωδικών, αναγνώσιμα από
  // οποιονδήποτε. Το repo έγινε ιδιωτικό και τα αρχεία αφαιρέθηκαν.
  //
  // Δεν ξαναμπαίνει. Το ιστορικό ενός repo είναι για πάντα και ένα repo
  // μοιράζεται με συνεργάτες — είναι λάθος θέση για μητρώο μελών. Τα δύο
  // αντίγραφα που μένουν (τοπικό + Google Drive) είναι ΠΛΗΡΕΣΤΕΡΑ: έχουν
  // και τα ~1.977 αρχεία πολυμέσων, που στο GitHub δεν πήγαιναν ποτέ.

  // ── Phase 6: Sync to Google Drive (full backup with media) ──
  log('Syncing to Google Drive...');
  const gdriveOk = syncToGoogleDrive(backupDir, dateStr);

  // ── Phase 7: Append to persistent log ──
  const logFile = path.join(BACKUP_ROOT, 'backup.log');
  fs.appendFileSync(logFile, logLines.join('\n') + '\n---\n');

  log(`Backup complete! ${totalEntries} entries, ${mediaSuccess} media files.`);

  // ── Phase 8: Send email notification ──
  const collectionRows = Object.entries(manifest.collections)
    .map(([name, info]) => {
      if (info.error) return `<tr><td>${name}</td><td style="color:#e53e3e;">FAILED</td><td>${info.error}</td></tr>`;
      return `<tr><td>${name}</td><td style="color:#38a169;">${info.entryCount} entries</td><td>OK</td></tr>`;
    }).join('');

  const destinations = [];
  destinations.push('Local: ✅');
  destinations.push(`Google Drive: ${gdriveOk ? '✅' : '⚠️ Not configured or failed'}`);

  // ΜΙΑ ΧΑΜΕΝΗ ΣΥΛΛΟΓΗ ΔΕΝ ΕΙΝΑΙ ΠΡΟΕΙΔΟΠΟΙΗΣΗ.
  //
  // 1/12/2026 το γράμμα έλεγε «Completed with Warnings» για ένα αντίγραφο
  // που δεν είχε ΚΑΘΟΛΟΥ members.json και activities.json: 89 MB αντί για
  // 338, πέντε αρχεία από επτά, 514 πολυμέσα από 2.034. Έμοιαζε με επιτυχία
  // με υποσημειώσεις, ενώ το πιο πρόσφατο ΠΛΗΡΕΣ αντίγραφο ήταν δύο μηνών.
  // Όταν λείπει συλλογή, το λέμε ΑΠΟΤΥΧΙΑ και την ΟΝΟΜΑΖΟΥΜΕ στο θέμα.
  const missing = Object.entries(manifest.collections)
    .filter(([, info]) => info.error || !info.entryCount)
    .map(([name]) => name);
  const dataLoss = missing.length > 0;
  // Το Google Drive είναι πλέον το ΜΟΝΟ αντίγραφο εκτός αυτού του Mac —
  // άρα η αποτυχία του είναι σφάλμα, όχι υποσημείωση.
  const hasErrors = errors.length > 0 || mediaFailed > 0 || !gdriveOk;
  const stamp = now.toISOString().slice(0, 10);
  const emailSubject = dataLoss
    ? `🔴 CforC Backup ΑΠΟΤΥΧΙΑ — ${stamp} · λείπουν: ${missing.join(', ')}`
    : hasErrors
      ? `⚠️ CforC Backup completed with warnings — ${stamp}`
      : `✅ CforC Backup successful — ${stamp}`;

  await sendEmail(emailSubject,
    `<div style="font-family:sans-serif;max-width:600px;">
      <h2 style="color:${dataLoss ? '#e53e3e' : hasErrors ? '#d69e2e' : '#38a169'};">
        ${dataLoss ? 'ΑΠΟΤΥΧΙΑ — το αντίγραφο είναι ΕΛΛΙΠΕΣ' : hasErrors ? 'Backup Completed with Warnings' : 'Backup Successful'}
      </h2>
      ${dataLoss ? `<p style="background:#fff5f5;border-left:4px solid #e53e3e;padding:10px 14px;margin:0 0 16px 0;">
        <strong>Δεν αποθηκεύτηκε καμία εγγραφή για: ${missing.join(', ')}.</strong><br>
        Αυτό το αντίγραφο ΔΕΝ είναι πλήρες και δεν αντικαθιστά το προηγούμενο.
        Ξανατρέξε το χειροκίνητα:<br>
        <code>node "scripts/backup-strapi-db.js"</code>
      </p>` : ''}
      <p><strong>Date:</strong> ${now.toISOString()}</p>
      <p><strong>Total entries:</strong> ${totalEntries}</p>
      <p><strong>Media files:</strong> ${mediaSuccess} downloaded, ${mediaFailed} failed</p>

      <h3>Collections</h3>
      <table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:14px;">
        <tr style="background:#f7f7f7;"><th>Collection</th><th>Status</th><th>Details</th></tr>
        ${collectionRows}
      </table>

      <h3>Backup Destinations</h3>
      <ul>
        ${destinations.map(d => `<li>${d}</li>`).join('')}
      </ul>

      ${errors.length > 0 ? `<h3 style="color:#e53e3e;">Errors</h3><ul>${errors.map(e => `<li>${e}</li>`).join('')}</ul>` : ''}

      <hr>
      <p style="font-size:12px;color:#888;">
        Automated backup by CforC Website backup script.<br>
        Manifest: manifest.json maps every media file to its source entry for full restorability.
      </p>
    </div>`
  ).catch((err) => {
    log(`Failed to send email notification: ${err.message}`);
  });

  // Ελλιπές αντίγραφο = μη μηδενικός κωδικός εξόδου, ώστε να φαίνεται και
  // στο launchd/cron.log, όχι μόνο σε ένα γράμμα που μπορεί να μη διαβαστεί.
  if (dataLoss) process.exitCode = 1;
}

main().catch(async (err) => {
  console.error('Backup script failed:', err);

  // Try to send failure email
  if (RESEND_API_KEY) {
    await sendEmail(
      '🔴 CforC Backup FAILED — Script error',
      `<h2 style="color:#e53e3e;">Backup Script Crashed</h2>
       <p><strong>Error:</strong> ${err.message}</p>
       <pre>${err.stack}</pre>`
    ).catch(() => {});
  }

  process.exit(1);
});
