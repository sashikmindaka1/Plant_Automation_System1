import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import nodemailer from 'nodemailer';

const directory = dirname(fileURLToPath(import.meta.url));
const databasePath = process.env.PLANT_SPECIES_DB ?? join(directory, 'species.db');
const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const database = new DatabaseSync(databasePath);
database.exec(readFileSync(join(directory, 'species-api', 'schema.sql'), 'utf8'));

// Email-based simulator persistence table
database.exec(`
  CREATE TABLE IF NOT EXISTS simulator_states (
    owner_email TEXT PRIMARY KEY,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

const categories = new Set(['Succulents', 'Herbs', 'Indoor', 'Tropical']);
const fields = `
  id,
  code,
  name,
  scientific_name AS scientificName,
  category,
  description,
  min_moisture AS minMoisture,
  max_moisture AS maxMoisture,
  min_light_lux AS minLightLux,
  max_light_lux AS maxLightLux,
  min_temp_c AS minTempC,
  max_temp_c AS maxTempC
`;

// --- SIMULATOR RULES (Every 30 Minutes + Alerts ONLY when < 20%) ---
const LOW_ALERT_THRESHOLD = 20;
const CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const DEFAULT_EMAIL = 'guest@sproutflow.local';

// --- EMAIL ALERT MAILER (< 20% ONLY) ---
const alertEmailUser = process.env.ALERT_EMAIL_USER?.trim() ?? '';
const alertEmailPass = process.env.ALERT_EMAIL_PASS?.trim() ?? '';

const mailer =
  alertEmailUser && alertEmailPass
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: alertEmailUser,
          pass: alertEmailPass,
        },
      })
    : null;

async function processLowAlertEmails(state) {
  const { soilMoisture, waterTank } = state.telemetry;
  const isSoilBelow20 = soilMoisture < LOW_ALERT_THRESHOLD;
  const isTankBelow20 = waterTank < LOW_ALERT_THRESHOLD;

  // Reset sent flags once levels recover to >= 20%
  if (!isSoilBelow20) {
    state.alerts.soilEmailSent = false;
  }
  if (!isTankBelow20) {
    state.alerts.tankEmailSent = false;
  }

  const newIssues = [];
  if (isSoilBelow20 && !state.alerts.soilEmailSent) {
    newIssues.push(`Soil Moisture is low (${soilMoisture}% < ${LOW_ALERT_THRESHOLD}%)`);
  }
  if (isTankBelow20 && !state.alerts.tankEmailSent) {
    newIssues.push(`Water Tank is low (${waterTank}% < ${LOW_ALERT_THRESHOLD}%)`);
  }

  if (newIssues.length === 0) return;

  const recipient = state.ownerEmail;
  if (!recipient || recipient === DEFAULT_EMAIL || !recipient.includes('@')) {
    console.warn(`Low alert (<${LOW_ALERT_THRESHOLD}%) detected, but recipient email is invalid/guest: ${recipient}`);
    return;
  }

  if (!mailer) {
    console.warn(`Low alert (<${LOW_ALERT_THRESHOLD}%) for ${recipient}: set ALERT_EMAIL_USER and ALERT_EMAIL_PASS to send emails.`);
    return;
  }

  try {
    await mailer.sendMail({
      from: `"SproutFlow Alerts" <${alertEmailUser}>`,
      to: recipient,
      subject: `SproutFlow Alert: Sensor Level Below ${LOW_ALERT_THRESHOLD}%`,
      text: [
        `SproutFlow Low Threshold Alert for ${recipient}:`,
        ...newIssues.map((line) => `- ${line}`),
        `Time: ${new Date().toISOString()}`,
        'Please check your plant system or refill water.',
      ].join('\n'),
    });

    if (isSoilBelow20) state.alerts.soilEmailSent = true;
    if (isTankBelow20) state.alerts.tankEmailSent = true;
    saveSimulatorState(state);
    console.log(`Low alert email sent to ${recipient}:`, newIssues.join(' | '));
  } catch (err) {
    console.error('Failed to send low alert email:', err);
  }
}

function normalizeEmail(rawEmail) {
  if (typeof rawEmail !== 'string') return DEFAULT_EMAIL;
  const cleaned = rawEmail.trim().toLowerCase();
  return cleaned.length > 0 ? cleaned : DEFAULT_EMAIL;
}

function createDefaultState(email) {
  const now = new Date().toISOString();
  return {
    ownerEmail: email,
    isEngineActive: true,
    isMasterOverride: true,
    overrides: {
      soil: true,
      tank: true,
      temp: false,
    },
    telemetry: {
      soilMoisture: 56,
      waterTank: 78,
      temperature: 28,
      light: 650,
    },
    alerts: {
      soilMoistureAlert: false,
      waterTankAlert: false,
      soilEmailSent: false,
      tankEmailSent: false,
      activeBanner: null,
      history: [],
    },
    lastCheckedAt: now,
    updatedAt: now,
  };
}

function pushAlertIfNeeded(state, type, message, value, threshold) {
  const hasUnacked = state.alerts.history.some(
    (item) => item.type === type && !item.acknowledged
  );
  if (!hasUnacked) {
    state.alerts.history.unshift({
      id: `${type}-${Date.now()}`,
      type,
      message,
      value,
      threshold,
      createdAt: new Date().toISOString(),
      acknowledged: false,
    });
    if (state.alerts.history.length > 50) {
      state.alerts.history = state.alerts.history.slice(0, 50);
    }
  }
}

function evaluateLowAlerts(state) {
  const { soilMoisture, waterTank } = state.telemetry;
  const isSoilBelow20 = soilMoisture < LOW_ALERT_THRESHOLD;
  const isTankBelow20 = waterTank < LOW_ALERT_THRESHOLD;

  if (isSoilBelow20) {
    const msg = `Alert: Soil Moisture is ${soilMoisture}% (< ${LOW_ALERT_THRESHOLD}%)`;
    state.alerts.soilMoistureAlert = true;
    state.alerts.activeBanner = msg;
    pushAlertIfNeeded(state, 'SOIL_LOW', msg, soilMoisture, LOW_ALERT_THRESHOLD);
  } else {
    state.alerts.soilMoistureAlert = false;
    state.alerts.soilEmailSent = false;
  }

  if (isTankBelow20) {
    const msg = `Alert: Water Tank is ${waterTank}% (< ${LOW_ALERT_THRESHOLD}%)`;
    state.alerts.waterTankAlert = true;
    state.alerts.activeBanner = msg;
    pushAlertIfNeeded(state, 'TANK_LOW', msg, waterTank, LOW_ALERT_THRESHOLD);
  } else {
    state.alerts.waterTankAlert = false;
    state.alerts.tankEmailSent = false;
  }

  if (!isSoilBelow20 && !isTankBelow20) {
    state.alerts.activeBanner = null;
  }
}

const selectStateStmt = database.prepare(
  'SELECT owner_email, state_json, updated_at FROM simulator_states WHERE owner_email = ?'
);
const upsertStateStmt = database.prepare(`
  INSERT INTO simulator_states (owner_email, state_json, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(owner_email) DO UPDATE SET
    state_json = excluded.state_json,
    updated_at = excluded.updated_at
`);
const listAllStatesStmt = database.prepare(
  'SELECT owner_email, state_json FROM simulator_states'
);

function getOrCreateSimulatorState(rawEmail) {
  const email = normalizeEmail(rawEmail);
  const row = selectStateStmt.get(email);
  if (row) {
    try {
      const parsed = JSON.parse(row.state_json);
      return {
        ...createDefaultState(email),
        ...parsed,
        ownerEmail: email,
        overrides: { ...createDefaultState(email).overrides, ...(parsed.overrides ?? {}) },
        telemetry: { ...createDefaultState(email).telemetry, ...(parsed.telemetry ?? {}) },
        alerts: { ...createDefaultState(email).alerts, ...(parsed.alerts ?? {}) },
      };
    } catch {
      // Fall back to fresh state if JSON corrupted
    }
  }
  const fresh = createDefaultState(email);
  saveSimulatorState(fresh);
  return fresh;
}

function saveSimulatorState(state) {
  const email = normalizeEmail(state.ownerEmail);
  state.ownerEmail = email;
  state.updatedAt = new Date().toISOString();
  upsertStateStmt.run(email, JSON.stringify(state), state.updatedAt);
  return state;
}

// Every 30 minutes: drain & check < 20% for all saved user states in DB
const simulatorTimer = setInterval(async () => {
  const rows = listAllStatesStmt.all();
  for (const row of rows) {
    try {
      const state = getOrCreateSimulatorState(row.owner_email);
      if (!state.isEngineActive) continue;

      state.telemetry.soilMoisture = Math.max(0, state.telemetry.soilMoisture - 5);
      state.telemetry.waterTank = Math.max(0, state.telemetry.waterTank - 8);
      state.lastCheckedAt = new Date().toISOString();

      evaluateLowAlerts(state);
      saveSimulatorState(state);
      await processLowAlertEmails(state);
    } catch (err) {
      console.error('30-min simulator tick failed for', row.owner_email, err);
    }
  }
}, CHECK_INTERVAL_MS);

// --- HTTP HELPERS ---
function send(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(payload));
}

function parsePositiveInteger(value, name, defaultValue, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === null) return defaultValue;
  if (!/^\d+$/.test(value)) throw new Error(`${name} must be a positive integer.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`${name} must be between 1 and ${maximum}.`);
  }
  return parsed;
}

function findSpecies(column, value) {
  return database.prepare(`SELECT ${fields} FROM plant_species WHERE ${column} = ?`).get(value);
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Request body too large.'));
        request.destroy();
      }
    });
    request.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body.'));
      }
    });
    request.on('error', reject);
  });
}

// --- SERVER ---
const server = createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    send(response, 204, {});
    return;
  }

  let url;
  try {
    url = new URL(request.url ?? '/', 'http://localhost');
  } catch {
    send(response, 400, { error: 'Invalid request URL.' });
    return;
  }

  try {
    // 1. SIMULATOR ENDPOINTS (Email-scoped DB persistence)
    if (url.pathname === '/api/simulator/state' && request.method === 'GET') {
      const email = normalizeEmail(url.searchParams.get('email'));
      const data = getOrCreateSimulatorState(email);
      send(response, 200, {
        ok: true,
        thresholds: {
          lowAlertBelow: LOW_ALERT_THRESHOLD,
          checkIntervalMs: CHECK_INTERVAL_MS,
          checkIntervalMinutes: 30,
        },
        data,
      });
      return;
    }

    if (url.pathname.startsWith('/api/simulator/') && request.method === 'POST') {
      const body = await readJsonBody(request);
      const email = normalizeEmail(body.email ?? url.searchParams.get('email'));
      const state = getOrCreateSimulatorState(email);

      if (url.pathname === '/api/simulator/engine') {
        state.isEngineActive =
          typeof body.isEngineActive === 'boolean'
            ? body.isEngineActive
            : !state.isEngineActive;
        saveSimulatorState(state);
        send(response, 200, { ok: true, data: state });
        return;
      }

      if (url.pathname === '/api/simulator/telemetry') {
        if (typeof body.soilMoisture === 'number') {
          state.telemetry.soilMoisture = Math.min(100, Math.max(0, Math.round(body.soilMoisture)));
        }
        if (typeof body.waterTank === 'number') {
          state.telemetry.waterTank = Math.min(100, Math.max(0, Math.round(body.waterTank)));
        }
        if (typeof body.temperature === 'number') {
          state.telemetry.temperature = Math.min(60, Math.max(-10, Math.round(body.temperature)));
        }
        if (typeof body.light === 'number') {
          state.telemetry.light = Math.max(0, Math.round(body.light));
        }
        evaluateLowAlerts(state);
        saveSimulatorState(state);
        await processLowAlertEmails(state);
        send(response, 200, { ok: true, data: state });
        return;
      }

      if (url.pathname === '/api/simulator/overrides') {
        if (typeof body.isMasterOverride === 'boolean') {
          state.isMasterOverride = body.isMasterOverride;
          if (body.isMasterOverride) {
            state.isEngineActive = true;
            state.overrides.soil = true;
            state.overrides.tank = true;
          } else {
            state.overrides.soil = false;
            state.overrides.tank = false;
            state.overrides.temp = false;
          }
        }

        if (body.overrides && typeof body.overrides === 'object') {
          for (const key of ['soil', 'tank', 'temp']) {
            if (typeof body.overrides[key] === 'boolean') {
              state.overrides[key] = body.overrides[key];
              if (body.overrides[key]) {
                state.isMasterOverride = true;
                state.isEngineActive = true;
              }
            }
          }
        }

        saveSimulatorState(state);
        send(response, 200, { ok: true, data: state });
        return;
      }

      if (url.pathname === '/api/simulator/alerts') {
        if (typeof body.soilMoistureAlert === 'boolean') {
          if (body.soilMoistureAlert && state.telemetry.soilMoisture < LOW_ALERT_THRESHOLD) {
            const msg = `Alert: Soil Moisture is ${state.telemetry.soilMoisture}% (< ${LOW_ALERT_THRESHOLD}%)`;
            state.alerts.soilMoistureAlert = true;
            state.alerts.activeBanner = msg;
            pushAlertIfNeeded(state, 'SOIL_LOW', msg, state.telemetry.soilMoisture, LOW_ALERT_THRESHOLD);
          } else if (!body.soilMoistureAlert) {
            state.alerts.soilMoistureAlert = false;
          }
        }

        if (typeof body.waterTankAlert === 'boolean') {
          if (body.waterTankAlert && state.telemetry.waterTank < LOW_ALERT_THRESHOLD) {
            const msg = `Alert: Water Tank is ${state.telemetry.waterTank}% (< ${LOW_ALERT_THRESHOLD}%)`;
            state.alerts.waterTankAlert = true;
            state.alerts.activeBanner = msg;
            pushAlertIfNeeded(state, 'TANK_LOW', msg, state.telemetry.waterTank, LOW_ALERT_THRESHOLD);
          } else if (!body.waterTankAlert) {
            state.alerts.waterTankAlert = false;
          }
        }

        if (body.dismissBanner) {
          state.alerts.activeBanner = null;
        }

        if (body.acknowledgeAll) {
          state.alerts.history = state.alerts.history.map((a) => ({
            ...a,
            acknowledged: true,
          }));
          state.alerts.activeBanner = null;
        }

        saveSimulatorState(state);
        await processLowAlertEmails(state);
        send(response, 200, { ok: true, data: state });
        return;
      }

      if (url.pathname === '/api/simulator/refill') {
        state.telemetry.soilMoisture = 75;
        state.telemetry.waterTank = 85;
        state.alerts.soilMoistureAlert = false;
        state.alerts.waterTankAlert = false;
        state.alerts.soilEmailSent = false;
        state.alerts.tankEmailSent = false;
        state.alerts.activeBanner = null;
        state.isEngineActive = true;
        saveSimulatorState(state);
        send(response, 200, { ok: true, data: state });
        return;
      }

      if (url.pathname === '/api/simulator/disable-all') {
        state.isEngineActive = false;
        state.isMasterOverride = false;
        state.overrides = { soil: false, tank: false, temp: false };
        state.alerts.soilMoistureAlert = false;
        state.alerts.waterTankAlert = false;
        state.alerts.activeBanner = null;
        saveSimulatorState(state);
        send(response, 200, { ok: true, data: state });
        return;
      }
    }

    // 2. SPECIES ENDPOINTS (GET only)
    if (request.method !== 'GET') {
      send(response, 405, { error: 'Method not allowed.' });
      return;
    }

    if (url.pathname === '/api/species') {
      const category = url.searchParams.get('category');
      if (category && !categories.has(category)) {
        send(response, 400, {
          error: `category must be one of: ${Array.from(categories).join(', ')}.`,
        });
        return;
      }

      const query = url.searchParams.get('q')?.trim() ?? '';
      if (query.length > 100) {
        send(response, 400, { error: 'q must be 100 characters or fewer.' });
        return;
      }

      const page = parsePositiveInteger(url.searchParams.get('page'), 'page', 1);
      const pageSize = parsePositiveInteger(
        url.searchParams.get('pageSize'),
        'pageSize',
        10,
        50
      );
      const filters = [];
      const values = [];

      if (category) {
        filters.push('category = ?');
        values.push(category);
      }
      if (query) {
        filters.push('(name LIKE ? OR scientific_name LIKE ? OR code LIKE ?)');
        const searchTerm = `%${query}%`;
        values.push(searchTerm, searchTerm, searchTerm);
      }

      const where = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
      const total = database
        .prepare(`SELECT COUNT(*) AS total FROM plant_species ${where}`)
        .get(...values).total;
      const data = database
        .prepare(
          `SELECT ${fields} FROM plant_species ${where} ORDER BY name LIMIT ? OFFSET ?`
        )
        .all(...values, pageSize, (page - 1) * pageSize);

      send(response, 200, { data, total, page, pageSize });
      return;
    }

    const route = url.pathname.match(/^\/api\/species\/([^/]+)(?:\/([^/]+))?$/);
    if (!route) {
      send(response, 404, { error: 'Endpoint not found.' });
      return;
    }

    const [, rawIdentifier, action] = route;
    let identifier;
    try {
      identifier = decodeURIComponent(rawIdentifier);
    } catch {
      send(response, 400, { error: 'Invalid species identifier.' });
      return;
    }

    let species;
    if (identifier === 'lookup' && action) {
      let code;
      try {
        code = decodeURIComponent(action).toUpperCase();
      } catch {
        send(response, 400, { error: 'Invalid plant code.' });
        return;
      }
      species = findSpecies('code', code);
    } else if (action === 'thresholds' || action === undefined) {
      species = findSpecies('id', identifier);
    }

    if (!species) {
      send(response, 404, { error: 'Plant species not found.' });
      return;
    }

    if (action === 'thresholds') {
      send(response, 200, {
        id: species.id,
        code: species.code,
        minMoisture: species.minMoisture,
        maxMoisture: species.maxMoisture,
        minLightLux: species.minLightLux,
        maxLightLux: species.maxLightLux,
        minTempC: species.minTempC,
        maxTempC: species.maxTempC,
      });
      return;
    }

    send(response, 200, species);
  } catch (error) {
    if (error instanceof Error && /^(page|pageSize) /.test(error.message)) {
      send(response, 400, { error: error.message });
      return;
    }
    if (error instanceof Error && error.message === 'Invalid JSON body.') {
      send(response, 400, { error: error.message });
      return;
    }
    console.error('SproutFlow API request failed:', error);
    send(response, 500, { error: 'Could not process the request.' });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`SproutFlow API listening on http://localhost:${port}`);
  console.log(`DB-backed simulator check: every 30m | Alerts only < ${LOW_ALERT_THRESHOLD}%`);
  console.log(`SQLite database: ${databasePath}`);
});

function close() {
  clearInterval(simulatorTimer);
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on('SIGINT', close);
process.on('SIGTERM', close);