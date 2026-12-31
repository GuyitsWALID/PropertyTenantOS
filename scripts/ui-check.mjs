import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PLAYWRIGHT_CANDIDATES = [
  process.env.PLAYWRIGHT_PATH,
  'C:/Users/walid/.codex/skills/gstack/node_modules/playwright/index.mjs',
  'C:/Users/walid/.codex/skills/gstack/node_modules/playwright/index.js',
].filter(Boolean);

const CHROME_CANDIDATES = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  'C:\\Users\\walid\\AppData\\Local\\ms-playwright\\chromium-1234\\chrome-win64\\chrome.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    for (const candidate of PLAYWRIGHT_CANDIDATES) {
      if (fs.existsSync(candidate)) {
        return await import(pathToFileURL(candidate).href);
      }
    }
    throw new Error('Could not locate Playwright. Set PLAYWRIGHT_PATH or install playwright.');
  }
}

function findChromeExecutable() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function findPgBinary(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const dirs = process.platform === 'win32'
    ? [
        'C:\\Program Files\\PostgreSQL\\18\\bin',
        'C:\\Program Files\\PostgreSQL\\17\\bin',
        'C:\\Program Files\\PostgreSQL\\16\\bin',
      ]
    : ['/usr/lib/postgresql/18/bin', '/usr/lib/postgresql/17/bin', '/usr/local/bin', '/usr/bin'];
  for (const dir of dirs) {
    const full = path.join(dir, exe);
    if (fs.existsSync(full)) return full;
  }
  return exe;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForHttp(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.status >= 200 && res.status < 500) return;
    } catch {
      // Server still booting.
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function parseRgb(str) {
  const match = String(str).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance([r, g, b]) {
  const chan = [r, g, b].map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseMoneyText(text) {
  const match = String(text).match(/\$([\d,]+\.\d{2})/);
  assert.ok(match, `Expected formatted USD money in "${text}"`);
  return Math.round(Number(match[1].replaceAll(',', '')) * 100);
}

async function readDownloadText(download) {
  const tmpPath = path.join(os.tmpdir(), `propertyos-dl-${randomUUID()}`);
  await download.saveAs(tmpPath);
  try {
    return fs.readFileSync(tmpPath, 'utf8');
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
}

async function main() {
  assert.ok(fs.existsSync(path.join(ROOT, '.next', 'BUILD_ID')), 'Run `npm run build` before `node scripts/ui-check.mjs`.');

  const pgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'propertyos-ui-pg-'));
  const pgLog = path.join(pgDir, 'postgres.log');
  const pgPort = await getFreePort();
  const appPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${appPort}`;
  const databaseUrl = `postgresql://postgres@127.0.0.1:${pgPort}/postgres`;

  const initdb = findPgBinary('initdb');
  const pgCtl = findPgBinary('pg_ctl');
  let pgStarted = false;
  let serverProc = null;
  let browser = null;
  let pool = null;
  let diagnostics = null;

  try {
    console.log(`[ui-check] Initializing disposable PostgreSQL 18 cluster in ${pgDir} on port ${pgPort}...`);
    execFileSync(initdb, ['-D', pgDir, '-U', 'postgres', '--auth=trust', '--encoding=UTF8', '--no-locale'], {
      stdio: 'pipe',
    });
    execFileSync(pgCtl, ['-D', pgDir, '-l', pgLog, '-o', `-p ${pgPort} -h 127.0.0.1`, '-w', 'start'], {
      stdio: 'ignore',
    });
    pgStarted = true;

    const appEnv = {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: databaseUrl,
      BETTER_AUTH_URL: baseUrl,
      BETTER_AUTH_SECRET: 'propertyos-ui-check-secret-0123456789abcdef',
      PORT: String(appPort),
      HOSTNAME: '127.0.0.1',
    };
    appEnv.PROPERTYOS_AUTH_PROVIDER = 'local';

    console.log('[ui-check] Running database migrations...');
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'migrate.mjs')], {
      cwd: ROOT,
      env: appEnv,
      stdio: 'pipe',
    });

    console.log(`[ui-check] Starting production Next.js server at ${baseUrl}...`);
    const nextCli = path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
    serverProc = spawn(process.execPath, [nextCli, 'start', '-H', '127.0.0.1', '-p', String(appPort)], {
      cwd: ROOT,
      env: appEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let serverErr = '';
    serverProc.stderr.on('data', chunk => { serverErr += chunk.toString(); });
    await waitForHttp(`${baseUrl}/sign-in`);

    pool = new pg.Pool({ connectionString: databaseUrl });

    const { chromium } = await loadPlaywright();
    const executablePath = findChromeExecutable();
    browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

    const consoleErrors = [];
    const pageErrors = [];
    const externalRequests = [];
    let allowSignOutError = false;
    let expecting404Route = false;

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    await context.addInitScript(() => {
      window.__promptCalls = 0;
      window.prompt = () => {
        window.__promptCalls += 1;
        throw new Error('window.prompt must never be called');
      };
    });

    const page = await context.newPage();
    page.on('console', msg => {
      if (msg.type() === 'error') {
        if (allowSignOutError && /500|sign-out/i.test(msg.text())) return;
        if (expecting404Route && /404 \(Not Found\)/i.test(msg.text()) && msg.location()?.url?.endsWith('/unknown-route')) {
          return;
        }
        consoleErrors.push(`${msg.text()} (${msg.location()?.url || 'unknown'})`);
      }
    });
    page.on('pageerror', err => pageErrors.push(err.message));
    diagnostics = { page, consoleErrors, pageErrors, serverErr: () => serverErr };
    page.on('request', req => {
      const url = req.url();
      if (url.startsWith('http') && !url.startsWith(baseUrl)) {
        externalRequests.push(url);
      }
    });

    // 1. Styled 404 check (/unknown-route)
    console.log('[ui-check] Checking styled 404 boundary...');
    expecting404Route = true;
    const res404 = await page.goto(`${baseUrl}/unknown-route`, { waitUntil: 'networkidle' });
    expecting404Route = false;
    assert.equal(res404.status(), 404);
    await page.getByRole('heading', { name: 'Page not found' }).waitFor();
    await page.getByRole('link', { name: 'Return to PropertyOS' }).waitFor();

    // 2. /sign-in accessibility, Classic Newsreader + Source Sans 3 typography, blank signup name guard (AT-07, AT-10)
    console.log('[ui-check] Checking /sign-in accessibility, Newsreader + Source Sans 3 typography, and onboarding...');
    await page.goto(`${baseUrl}/sign-in`, { waitUntil: 'networkidle' });

    const fontInfo = await page.evaluate(async () => {
      await document.fonts.ready;
      const bodyStyle = getComputedStyle(document.body);
      const h1Style = getComputedStyle(document.querySelector('h1'));
      const inputStyle = getComputedStyle(document.querySelector('input[type="email"]'));
      const buttonInsideLabel = document.querySelectorAll('label button').length;
      const loadedFaces = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family);
      return {
        bodyFont: bodyStyle.fontFamily,
        h1Font: h1Style.fontFamily,
        inputBorderColor: inputStyle.borderColor,
        buttonInsideLabel,
        loadedFaces,
      };
    });
    assert.equal(fontInfo.buttonInsideLabel, 0, 'Zero <button> allowed inside <label>');
    assert.match(fontInfo.bodyFont, /Source Sans 3/i, `Expected Source Sans 3 body font, got ${fontInfo.bodyFont}`);
    assert.match(fontInfo.h1Font, /Newsreader/i, `Expected Newsreader H1 display font, got ${fontInfo.h1Font}`);
    assert.doesNotMatch(fontInfo.bodyFont, /Aptos|Geist/i, `Legacy font must be replaced, got ${fontInfo.bodyFont}`);
    assert.equal(externalRequests.length, 0, `Expected zero external font/asset requests, got ${externalRequests.join(', ')}`);

    const inputBorderContrast = contrastRatio(parseRgb(fontInfo.inputBorderColor), [255, 255, 255]);
    assert.ok(inputBorderContrast >= 3.0, `Expected input border contrast >= 3.0, got ${inputBorderContrast.toFixed(2)}`);

    // Verify Password input accessible name is strictly "Password"
    const pwdInput = page.getByLabel('Password', { exact: true });
    assert.equal(await pwdInput.count(), 1, 'Password input must have exact accessible label "Password"');
    const pwdToggle = page.getByRole('button', { name: 'Show password' });
    assert.equal(await pwdToggle.count(), 1);

    // Switch to signup and verify whitespace-only name is blocked inline with role="alert"
    await page.getByRole('button', { name: 'Create an account' }).click();
    const email = `owner-${randomUUID().slice(0, 8)}@example.com`;
    await page.getByLabel('Name', { exact: true }).fill('   ');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill('CorrectHorseBattery99');
    await page.getByRole('button', { name: 'Create account' }).click();
    const alertText = await page.locator('main').getByRole('alert').textContent();
    assert.match(alertText, /Enter your name/i);

    // Complete signup + portfolio setup
    await page.getByLabel('Name', { exact: true }).fill('Jordan Landlord');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByRole('heading', { name: 'Name your portfolio' }).waitFor();
    await page.getByLabel('Business or portfolio name').fill('Harbor Residential');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.getByRole('heading', { name: 'Add your first property' }).waitFor();

    // Verify cold-start prerequisite guards on Leases & Maintenance
    await page.locator('nav').getByRole('link', { name: 'Leases' }).click();
    assert.equal(await page.locator('.page-header').getByRole('button', { name: '+ Add lease' }).isDisabled(), true);
    await page.getByText('Complete setup before adding a lease.').waitFor();

    await page.locator('nav').getByRole('link', { name: 'Maintenance' }).click();
    assert.equal(await page.locator('.page-header').getByRole('button', { name: '+ New work order' }).isDisabled(), true);

    // 3. Create 4 properties (verify .property-grid wrapped-row border fix + unreferenced delete)
    console.log('[ui-check] Testing properties, units, tenants, leases, and dialog a11y (AT-07)...');
    await page.locator('nav').getByRole('link', { name: 'Properties' }).click();
    assert.equal(await page.locator('.page-header').getByRole('button', { name: '+ Add unit' }).isDisabled(), true);

    const addProperty = async (name, address, type = 'Apartment complex', setup = 'later') => {
      await page.locator('.page-header').getByRole('button', { name: '+ Add property' }).click();
      // AT-07: check <dialog> has zero banner/contentinfo roles and focuses first interactive control
      const dialogA11y = await page.evaluate(() => {
        const dlg = document.querySelector('dialog[open]');
        return {
          hasHeaderOrFooter: dlg.querySelectorAll('header, footer, [role="banner"], [role="contentinfo"]').length,
          activeTag: document.activeElement?.tagName,
          activeName: document.activeElement?.getAttribute('name'),
        };
      });
      assert.equal(dialogA11y.hasHeaderOrFooter, 0, 'Dialog must not contain stray header/footer landmarks');
      assert.equal(dialogA11y.activeTag, 'INPUT', 'Dialog must focus first form input, not Close button');
      assert.equal(dialogA11y.activeName, 'name');

      await page.getByLabel('Property name').fill(name);
      const dialog = page.locator('dialog[open]');
      await dialog.getByLabel('Address').fill(address);
      await dialog.getByRole('combobox', { name: /^Property type/ }).selectOption(type);
      if (setup === 'mixed') {
        await dialog.getByLabel('Description').fill('Courtyard building');
        await dialog.getByLabel('Year built').fill('2010');
        await dialog.getByLabel('Elevator').check();
      }
      await dialog.getByRole('button', { name: 'Continue to units' }).click();
      if (setup === 'later') {
        await dialog.getByRole('button', { name: 'Add units later' }).click();
      } else if (setup === 'mixed') {
        await dialog.getByLabel('Number of units').fill('2');
        await dialog.getByLabel('First unit name or number').fill('A01');
        await dialog.getByLabel('Unit type').selectOption('Studio');
        await dialog.getByLabel('Floor area').fill('45');
        await dialog.getByLabel('Area unit').selectOption('m²');
        await dialog.getByRole('button', { name: '+ Add another layout' }).click();
        const top = dialog.getByRole('group', { name: 'Layout 2' });
        await top.getByLabel('Unit type').selectOption('Penthouse');
        await top.getByLabel('Bathrooms').fill('2.5');
        await top.getByLabel('Unit name or number').fill('A02');
        await dialog.getByRole('button', { name: 'Review' }).click();
        assert.match(await dialog.getByRole('alert').innerText(), /already exists/);
        await top.getByLabel('Unit name or number').fill('PH');
      } else {
        assert.equal(await dialog.getByLabel('Unit type').inputValue(), 'Penthouse');
        assert.equal(await dialog.getByLabel('Unit name or number').inputValue(), 'Entire home');
      }
      await dialog.getByRole('button', { name: 'Review' }).click();
      if (setup === 'mixed') {
        await dialog.getByText('Apartment complex · 3 units').waitFor();
        const photos = await Promise.all(['red', 'blue'].map(async background => ({
          name: background + '.png', mimeType: 'image/png',
          buffer: await sharp({ create: { width: 80, height: 60, channels: 3, background } }).png().toBuffer(),
        })));
        await dialog.locator('input[type=file]').setInputFiles(photos);
        await dialog.getByRole('button', { name: 'Make photo 2 the cover' }).click();
      }
      await dialog.getByRole('button', { name: 'Save property' }).click();
      await dialog.waitFor({ state: 'detached' });
    };

    await addProperty('Harbor House', '100 Bay St');
    await addProperty('Cedar Lofts', '200 Cedar Ave', 'Apartment complex', 'mixed');
    await addProperty('Oak Terrace', '300 Oak Rd', 'Penthouse', 'single');
    await addProperty('Maple Court', '400 Maple Way');
    assert.match(page.url(), /#properties$/, 'Saving must keep the #properties hash so a refresh stays on Properties');
    await page.reload({ waitUntil: 'networkidle' });
    const search = page.getByLabel('Search properties or units');
    await search.fill('Elevator');
    const cedar = page.locator('section.panel', { hasText: 'Cedar Lofts' });
    assert.match(await cedar.innerText(), /Built 2010 · 3 units/);
    assert.match(await cedar.innerText(), /Courtyard building/);
    assert.equal(await cedar.getByText(/Studio · 45 m²/).count(), 2);
    await cedar.getByText('Penthouse · 2.5 bath').waitFor();
    await page.locator('.property-cover img').evaluate(img => img.decode());
    await page.getByRole('button', { name: 'View photos of Cedar Lofts' }).click();
    const viewer = page.getByRole('dialog', { name: 'Photos of Cedar Lofts' });
    await viewer.getByRole('button', { name: 'Next' }).click();
    await viewer.getByText('2 of 2').waitFor();
    await viewer.getByRole('button', { name: 'Close photos' }).click();
    await search.clear();

    // Verify F-30: 4th property card in Overview .property-grid has no stray left border
    await page.locator('nav').getByRole('link', { name: 'Overview' }).click();
    await page.getByRole('heading', { name: 'Portfolio overview' }).waitFor();
    const fourthBorder = await page.evaluate(() => {
      const card = document.querySelector('.property-grid article:nth-child(4)');
      return card ? getComputedStyle(card).borderLeftWidth : null;
    });
    assert.equal(fourthBorder, '0px', '4th card in .property-grid must have no stray left border');

    // Delete unreferenced property Maple Court via DeleteDialog
    await page.locator('nav').getByRole('link', { name: 'Properties' }).click();
    await page.getByRole('button', { name: 'Delete Maple Court' }).click();
    await page.getByRole('button', { name: 'Delete property' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
    assert.equal(await page.getByRole('heading', { name: 'Maple Court' }).count(), 0);

    // Add units 101 and 102 under Harbor House
    const addUnit = async (unitName) => {
      const harborPanel = page.locator('section.panel', { hasText: 'Harbor House' });
      await harborPanel.getByRole('button', { name: '+ Add unit' }).first().click();
      await page.getByLabel('Unit name or number').fill(unitName);
      await page.getByLabel('Unit type').selectOption('Apartment');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
    };
    await addUnit('101');
    await addUnit('102');

    // Add tenants (including formula-injection name to verify CSV neutralization!)
    await page.locator('nav').getByRole('link', { name: 'Tenants' }).click();
    const addTenant = async (name, emailAddr, phone) => {
      await page.locator('.page-header').getByRole('button', { name: '+ Add tenant' }).click();
      await page.getByLabel('Full name').fill(name);
      await page.getByLabel('Email', { exact: true }).fill(emailAddr);
      await page.getByLabel('Phone', { exact: true }).fill(phone || '+1 202 555 0100');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
    };
    await addTenant('=SUM(A1:A2) Casey', 'casey@example.com', '555-0101');
    await addTenant('Taylor Quinn', 'taylor@example.com', '555-0102');

    // Add leases relative to today's local date so tests work on any date!
    const nowInfo = await page.evaluate(() => {
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      const todayIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const prevD = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const prevMonth = `${prevD.getFullYear()}-${pad(prevD.getMonth() + 1)}`;
      const curMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      const soonD = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 25);
      const soonIso = `${soonD.getFullYear()}-${pad(soonD.getMonth() + 1)}-${pad(soonD.getDate())}`;
      const farD = new Date(d.getFullYear(), d.getMonth() + 6, 28);
      const farIso = `${farD.getFullYear()}-${pad(farD.getMonth() + 1)}-${pad(farD.getDate())}`;
      return { todayIso, prevMonth, curMonth, soonIso, farIso };
    });

    await page.locator('nav').getByRole('link', { name: 'Leases' }).click();
    const addLease = async ({ unitLabel, tenantLabel, start, end, rent, dueDay }) => {
      await page.locator('.page-header').getByRole('button', { name: '+ Add lease' }).click();
      await page.getByLabel('Unit').selectOption({ label: unitLabel });
      await page.getByLabel('Primary tenant for rent').selectOption({ label: tenantLabel });
      await page.getByLabel('Lease start date').fill(start);
      await page.getByLabel('Lease end date').fill(end);
      await page.getByLabel('Monthly rent (USD)').fill(rent);
      await page.getByLabel('Monthly rent due day').fill(String(dueDay));
      await page.getByText('Scheduled rent preview', { exact: true }).waitFor();
      if (dueDay === 1) {
        await page.getByText(`$1,250.75 due ${start}`, { exact: true }).waitFor();
      }
      await page.getByLabel('Other lease signers (optional)').fill('Morgan Casey');
      await page.getByLabel('Other occupants (optional)').fill('Jamie Casey');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
    };

    const startIso = `${nowInfo.prevMonth}-01`;
    await addLease({
      unitLabel: 'Harbor House / 101',
      tenantLabel: '=SUM(A1:A2) Casey',
      start: startIso,
      end: nowInfo.farIso,
      rent: '1250.75',
      dueDay: 1,
    });
    await addLease({
      unitLabel: 'Harbor House / 102',
      tenantLabel: 'Taylor Quinn',
      start: startIso,
      end: nowInfo.soonIso,
      rent: '1200.00',
      dueDay: 25,
    });

    // 4. Expanded Maintenance lifecycle + filters + spend summary (AC-4)
    console.log('[ui-check] Testing expanded maintenance lifecycle and filters...');
    const openDialog = page.locator('dialog[open]');
    await page.locator('nav').getByRole('link', { name: 'Maintenance' }).click();
    await page.locator('.page-header').getByRole('button', { name: '+ New work order' }).click();
    await openDialog.waitFor();

    // Verify required defaulted enum selects omit blank <option value="">
    const blankEnumOptions = await page.evaluate(() => {
      const ids = ['maint-category', 'maint-priority', 'maint-status'];
      return ids.filter(id => document.querySelector(`#${id} option[value=""]`)).length;
    });
    assert.equal(blankEnumOptions, 0, 'Required defaulted enum selects must omit blank option');

    await openDialog.getByLabel('Work order title').fill('Leaking kitchen trap');
    await openDialog.getByLabel('Unit').selectOption({ label: 'Harbor House / 101' });
    await openDialog.getByLabel('Category').selectOption('Plumbing');
    await openDialog.getByLabel('Priority').selectOption('High');
    await openDialog.getByLabel('Repair cost (USD, optional)').fill('275.50');
    await openDialog.getByLabel('Vendor contact (optional)').fill('Acme Plumbing 555-0104');
    await openDialog.getByLabel('Description (optional)').fill('Under sink drip');
    await openDialog.getByRole('button', { name: 'Save' }).click();
    await openDialog.waitFor({ state: 'detached' });

    await page.getByText('$275.50').first().waitFor();
    await page.getByLabel('Filter by category').selectOption('Plumbing');
    await page.getByLabel('Search work orders').fill('Acme');
    assert.equal(await page.getByText('Leaking kitchen trap').count(), 1);
    await page.getByRole('button', { name: 'Clear filters' }).click();

    // Resolve work order with resolution notes
    await page.getByRole('button', { name: 'Edit Leaking kitchen trap' }).click();
    await openDialog.waitFor();
    await openDialog.getByLabel('Status').selectOption('Resolved');
    await openDialog.getByLabel('Resolution notes (optional)').fill('Replaced P-trap');
    await openDialog.getByRole('button', { name: 'Save' }).click();
    await openDialog.waitFor({ state: 'detached' });
    await page.getByText('Resolution: Replaced P-trap').waitFor();

    // Add an open High work order so Needs Attention surfaces it
    await page.locator('.page-header').getByRole('button', { name: '+ New work order' }).click();
    await openDialog.waitFor();
    await openDialog.getByLabel('Work order title').fill('Hallway light fixture');
    await openDialog.getByLabel('Unit').selectOption({ label: 'Harbor House / 102' });
    await openDialog.getByLabel('Category').selectOption('Electrical');
    await openDialog.getByLabel('Priority').selectOption('High');
    await openDialog.getByRole('button', { name: 'Save' }).click();
    await openDialog.waitFor({ state: 'detached' });

    // 5. Rent generation, partial payment ($850.50), AT-04 KPI & decimal check
    console.log('[ui-check] Testing Rent generation, partial payment, and AT-04...');
    await page.locator('nav').getByRole('link', { name: 'Rent' }).click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.locator('.page-header').getByRole('button', { name: /Generate charges/ }).click();
    await page.getByText(/Generated 2 charges/).waitFor();

    await page.getByRole('button', { name: 'Next month' }).click();
    await page.locator('.page-header').getByRole('button', { name: /Generate charges/ }).click();
    await page.getByText(/Generated 2 charges/).waitFor();

    // Verify dynamic primary CTA hierarchy: + Record payment is primary when missing === 0
    const recordBtnClass = await page.locator('.page-header').getByRole('button', { name: '+ Record payment' }).getAttribute('class');
    assert.match(recordBtnClass, /\bprimary\b/, '+ Record payment must be primary when all charges are generated');

    // Record partial payment $400.25 on current month Lease 1 -> leaves $850.50 balance
    await page.getByRole('button', { name: /Record payment for =SUM\(A1:A2\) Casey/ }).first().click();
    await page.getByLabel('Amount (USD)').fill('400.25');
    await page.getByLabel('Reference (optional)').fill('Cur partial');
    await page.locator('dialog[open]').getByRole('button', { name: 'Record payment' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
    await page.getByText('$850.50').first().waitFor();

    // AT-04: Overview KPI coherence (Total outstanding >= Total overdue) + zero truncated decimals + chart bar contrast
    await page.locator('nav').getByRole('link', { name: 'Overview' }).click();
    await page.getByRole('heading', { name: 'Portfolio overview' }).waitFor();
    const overviewAudit = await page.evaluate(() => {
      const bodyText = document.body.innerText;
      const truncated = bodyText.match(/\$\d[\d,]*\.\d(?!\d)/g) || [];
      const cards = [...document.querySelectorAll('.metrics .metric')];
      const outCard = cards.find(c => c.textContent.includes('Total outstanding'));
      const headline = outCard?.querySelector('strong')?.textContent || '';
      const subtext = outCard?.querySelector('small')?.textContent || '';
      const histBar = document.querySelector('.chart .bar:not(.current)');
      const barBg = histBar ? getComputedStyle(histBar).backgroundColor : null;
      return { truncated, headline, subtext, barBg };
    });
    assert.deepEqual(overviewAudit.truncated, [], `Found truncated USD decimals: ${overviewAudit.truncated}`);
    const totalOutCents = parseMoneyText(overviewAudit.headline);
    const totalOverdueCents = parseMoneyText(overviewAudit.subtext);
    assert.ok(
      totalOutCents >= totalOverdueCents,
      `Overview Total outstanding (${totalOutCents}) must be >= Total overdue (${totalOverdueCents})`,
    );
    const barContrast = contrastRatio(parseRgb(overviewAudit.barBg), [255, 255, 255]);
    assert.ok(barContrast >= 3.0, `Historical chart bar contrast must be >= 3.0, got ${barContrast.toFixed(2)}`);

    // Toggle 6-month chart basis and verify distinct H1 vs H2 font styles + gliding Apple segmented thumb
    const headingFonts = await page.evaluate(() => ({
      h1: getComputedStyle(document.querySelector('h1')).fontFamily,
      h2: getComputedStyle(document.querySelector('h2')).fontFamily,
      thumbWidth: parseFloat(getComputedStyle(document.querySelector('.segmented-thumb')).width),
    }));
    assert.match(headingFonts.h1, /Newsreader/i, `Overview H1 must use Newsreader, got ${headingFonts.h1}`);
    assert.match(headingFonts.h2, /Source Sans 3/i, `Overview H2 must use Source Sans 3, got ${headingFonts.h2}`);
    assert.notEqual(headingFonts.h1, headingFonts.h2, 'H1 and H2 must have distinct classic font styles');
    assert.ok(headingFonts.thumbWidth > 40, `Expected active spring segmented thumb width > 40px, got ${headingFonts.thumbWidth}`);

    await page.getByRole('button', { name: 'By cash received date' }).click();
    assert.equal(await page.getByRole('button', { name: 'By cash received date' }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'By rent month' }).click();

    await page.getByRole('tab', { name: /Rent \(/ }).click();
    await page.getByRole('tab', { name: /Leases \(/ }).click();
    await page.getByRole('tab', { name: /Maintenance \(/ }).click();
    await page.getByRole('tab', { name: /All \(/ }).click();

    // 6. AT-01: Browser Back while Record Payment dialog is open
    console.log('[ui-check] Testing AT-01 (Browser Back while Record Payment modal is open)...');
    // Currently on #overview; navigate to previous month on #rent so goBack returns to #overview
    await page.evaluate(prev => {
      window.location.hash = `#rent?month=${prev}`;
    }, nowInfo.prevMonth);
    await page.getByRole('heading', { name: 'Rent', exact: true }).waitFor();
    await page.getByRole('button', { name: /Record payment for =SUM\(A1:A2\) Casey/ }).first().click();
    await openDialog.waitFor();
    await openDialog.getByLabel('Amount (USD)').fill('150.00');
    await openDialog.getByLabel('Reference (optional)').fill('AT01 aborted');

    await page.goBack();
    await page.waitForTimeout(150);
    assert.equal(await openDialog.count(), 0, 'AT-01: Modal must close on Browser Back');
    const curPaymentsAfterBack = await pool.query(
      'select count(*)::int as cnt from propertyos_payments where month = $1 and "voidedAt" is null',
      [nowInfo.curMonth],
    );
    assert.equal(curPaymentsAfterBack.rows[0].cnt, 1, 'AT-01: Zero extra payments may post to current month');

    // 7. Cross-period receipt, URL hash persistence, multi-line typed charges, blocking-payment link, recoverable void
    console.log('[ui-check] Testing dual-basis cash receipts, URL hash persistence, typed charges, and recoverable void...');
    await page.evaluate(prev => {
      window.location.hash = `#rent?month=${prev}`;
    }, nowInfo.prevMonth);
    await page.getByRole('button', { name: /Record payment for =SUM\(A1:A2\) Casey/ }).first().click();
    await openDialog.waitFor();
    await openDialog.getByLabel('Payment date').fill(nowInfo.todayIso);
    await openDialog.getByLabel('Amount (USD)').fill('500.00');
    await openDialog.getByLabel('Reference (optional)').fill('+CROSS_PERIOD');
    await openDialog.getByRole('button', { name: 'Record payment' }).click();
    await openDialog.waitFor({ state: 'detached' });

    // Navigate to current month in Cash basis via URL hash & reload to test hash persistence
    await page.goto(`${baseUrl}/#rent?month=${nowInfo.curMonth}&basis=cash`, { waitUntil: 'networkidle' });
    assert.equal(
      await page.getByRole('button', { name: 'Cash received in selected month' }).getAttribute('aria-pressed'),
      'true',
      'URL hash ?basis=cash must persist across reload',
    );
    await page.getByText(/Applied to /).first().waitFor();
    await page.getByText('Recorded').first().waitFor();

    // Add typed Late fee + Credit on current month
    await page.locator('.page-header').getByRole('button', { name: '+ Add charge' }).click();
    await openDialog.waitFor();
    await openDialog.getByLabel('Lease').selectOption({ index: 1 });
    await openDialog.getByLabel('Type').selectOption('Late fee');
    await openDialog.getByLabel('Amount (USD)').fill('50.00');
    await openDialog.getByLabel('Description (optional)').fill('5 days late');
    await openDialog.getByRole('button', { name: 'Add charge' }).click();
    await openDialog.waitFor({ state: 'detached' });

    await page.locator('.page-header').getByRole('button', { name: '+ Add charge' }).click();
    await openDialog.waitFor();
    await openDialog.getByLabel('Lease').selectOption({ index: 1 });
    await openDialog.getByLabel('Type').selectOption('Credit');
    await openDialog.getByLabel('Amount (USD)').fill('25.00');
    await openDialog.getByLabel('Description (optional)').fill('Goodwill credit');
    await openDialog.getByRole('button', { name: 'Add credit' }).click();
    await openDialog.waitFor({ state: 'detached' });

    // Blocking-payment deep link on paid/partial charge (AT-08 / AC-1)
    await page.getByRole('button', { name: /Void .* rent charge for =SUM\(A1:A2\) Casey/i }).first().click();
    await page.getByText('Void active payments first.').waitFor();
    await page.getByRole('button', { name: 'Void payment first' }).click();
    // Clicking "Void payment first" transitions straight into VoidPaymentDialog (zero window.prompt!)
    await page.getByRole('heading', { name: 'Void payment' }).waitFor();
    await page.locator('dialog[open]').getByRole('button', { name: 'Cancel' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached' });

    // Recoverable void & regeneration on Taylor Quinn's unpaid current-month Rent charge
    await page.getByRole('button', { name: /Void .* rent charge for Taylor Quinn/i }).first().click();
    await page.getByLabel('Void reason').fill('Mistaken billing');
    await page.locator('dialog[open]').getByRole('button', { name: 'Void charge' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: 'Voided charges' }).waitFor();

    await page.locator('.page-header').getByRole('button', { name: 'Generate charges (1)' }).click();
    await page.getByText(/Generated 1 charge/).waitFor();

    // 8. CSV Exports & Formula Neutralization + Lease Ledger Drawer (AC-2, AC-3)
    console.log('[ui-check] Testing CSV exports, formula neutralization, and Lease Ledger drawer...');
    const [rentCsvDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Rent Roll CSV' }).click(),
    ]);
    const rentCsv = await readDownloadText(rentCsvDl);
    assert.ok(rentCsv.includes(`"'=SUM(A1:A2) Casey"`), 'Rent Roll CSV must neutralize leading = formula');
    assert.ok(rentCsv.includes('850.50'), 'Rent Roll CSV must include exact 2-decimal balance 850.50');

    const [cashCsvDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Cash Receipts CSV' }).click(),
    ]);
    const cashCsv = await readDownloadText(cashCsvDl);
    assert.ok(cashCsv.includes(`"'+CROSS_PERIOD"`), 'Cash Receipts CSV must neutralize leading + formula');

    const [backupJsonDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Portfolio JSON Backup' }).click(),
    ]);
    const backupJson = JSON.parse(await readDownloadText(backupJsonDl));
    assert.equal(backupJson.schemaVersion, 2);
    assert.equal(backupJson.organizationName, 'Harbor Residential');
    const [cover, second] = backupJson.portfolio.properties.find(p => p.name === 'Cedar Lofts').photoIds;
    assert.match(backupJson.portfolio.photos[second], /^data:image\/webp;base64,/);
    const pixel = await sharp(Buffer.from(backupJson.portfolio.photos[cover].split(',')[1], 'base64')).raw().toBuffer();
    assert.ok(pixel[2] > pixel[0], 'Selected blue cover should be first in the saved gallery');

    // Open Lease Ledger drawer for Lease 1
    await page.getByRole('button', { name: /Open lease ledger for =SUM\(A1:A2\) Casey/ }).first().click();
    await page.locator('dialog.ledger-drawer[open]').waitFor();
    await page.getByText('Late fee').first().waitFor();
    await page.getByText('Goodwill credit').first().waitFor();
    await page.getByLabel(/Include voided audit trail/).check();
    const [stmtCsvDl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('dialog.ledger-drawer[open]').getByRole('button', { name: 'Export CSV' }).click(),
    ]);
    const stmtCsv = await readDownloadText(stmtCsvDl);
    assert.ok(stmtCsv.includes('Late fee') && stmtCsv.includes('Credit'));
    await page.getByRole('button', { name: 'Close lease ledger' }).click();
    await page.locator('dialog.ledger-drawer[open]').waitFor({ state: 'detached' });

    // End Lease guided dialog (no window.prompt!) + live move-out due-date clamp preview
    await page.locator('nav').getByRole('link', { name: 'Leases' }).click();
    await page.getByRole('button', { name: 'End lease for Taylor Quinn' }).click();
    await page.getByLabel('New lease end date').fill(`${nowInfo.curMonth}-15`);
    await page.getByText(/due date will be clamped/i).waitFor();
    await page.locator('dialog[open]').getByRole('button', { name: 'End lease' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
    await page.getByText(/Lease ended.*move-out due date adjusted/i).waitFor();

    // Error notice check (AT-08): verify workspace error notice uses role="alert", crimson error styling, and dismiss ×
    allowSignOutError = true;
    await page.route('**/api/auth/sign-out', route =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Forced error' }) }),
    );
    await page.locator('.desktop-account').getByRole('button', { name: 'Sign out' }).click();
    const errorNotice = page.locator('.notice.error[role="alert"]');
    await errorNotice.waitFor();
    const errBg = await errorNotice.evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(errBg, 'rgb(138, 44, 28)', `Error notice must use #8a2c1c error tone, got ${errBg}`);
    await errorNotice.getByRole('button', { name: 'Dismiss notification' }).click();
    await errorNotice.waitFor({ state: 'detached' });
    await page.unroute('**/api/auth/sign-out');
    allowSignOutError = false;

    // Error notice check inside dialog: attempt invalid duplicate unit name -> inline role="alert"
    await page.locator('nav').getByRole('link', { name: 'Properties' }).click();
    await page.locator('section.panel', { hasText: 'Harbor House' }).getByRole('button', { name: '+ Add unit' }).first().click();
    await page.getByLabel('Unit name or number').fill('101');
    await page.getByLabel('Unit type').selectOption('Apartment');
    await page.getByRole('button', { name: 'Save' }).click();
    const dupAlert = await page.locator('dialog[open]').getByRole('alert').textContent();
    assert.match(dupAlert, /already has a unit/i);
    await page.locator('dialog[open]').getByRole('button', { name: 'Cancel' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached' });

    // Verify desktop interactive touch targets >= 24px (AT-07)
    await page.locator('nav').getByRole('link', { name: 'Rent' }).click();
    const desktopSmallTargets = await page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll('a, button, input, select')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        if (el.classList.contains('skip')) continue;
        if (rect.height < 24) {
          bad.push({ tag: el.tagName, text: el.textContent?.trim().slice(0, 30), h: Math.round(rect.height) });
        }
      }
      return bad;
    });
    assert.deepEqual(desktopSmallTargets, [], `Desktop interactive targets <24px: ${JSON.stringify(desktopSmallTargets)}`);

    // Verify zero window.prompt calls across all desktop flows
    assert.equal(await page.evaluate(() => window.__promptCalls), 0, 'window.prompt must never be invoked');

    // 9. AT-08 Mobile 375x812 geometry, zero overlap, zero clipping, >=44px touch targets
    console.log('[ui-check] Testing AT-08 at 375x812 mobile viewport...');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator('nav').getByRole('link', { name: 'Properties' }).click();
    await page.getByRole('button', { name: 'Edit Cedar Lofts', exact: true }).click();
    const edit = page.locator('dialog[open]');
    assert.equal(await edit.getByLabel('Description').inputValue(), 'Courtyard building');
    await edit.getByRole('button', { name: 'Continue to units' }).click();
    await edit.getByRole('button', { name: '+ Add units' }).click();
    assert.ok(await edit.evaluate(el => el.querySelector('.dialog-body').scrollWidth <= el.clientWidth + 1));
    await edit.getByRole('button', { name: 'Remove layout 1' }).click();
    await edit.getByRole('button', { name: 'Review' }).click();
    await edit.getByRole('button', { name: 'Remove photo 2' }).click();
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await edit.waitFor({ state: 'detached' });
    assert.equal(await cedar.getByText('2 photos').count(), 0);
    assert.match(await cedar.innerText(), /3 units/);

    for (const navLabel of ['Overview', 'Properties', 'Tenants', 'Leases', 'Rent', 'Maintenance']) {
      await page.locator('nav').getByRole('link', { name: navLabel }).click();
      await page.waitForTimeout(80);
      const mobileMetrics = await page.evaluate(() => {
        const brand = document.querySelector('.brand')?.getBoundingClientRect();
        const footer = document.querySelector('.sidebar-footer.mobile-account')?.getBoundingClientRect();
        const overlap = Boolean(
          brand &&
            footer &&
            !(brand.right <= footer.left + 1 || footer.right <= brand.left + 1 || brand.bottom <= footer.top + 1 || footer.bottom <= brand.top + 1),
        );
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;

        const clippedActions = [];
        for (const btn of document.querySelectorAll('table .actions button')) {
          const r = btn.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.left < -1 || r.right > window.innerWidth + 1) {
            clippedActions.push({ text: btn.textContent?.trim(), left: Math.round(r.left), right: Math.round(r.right) });
          }
        }

        const smallMobileTargets = [];
        for (const el of document.querySelectorAll('nav a, .button, .text-link, .workspace-switch, select, input:not([type="checkbox"])')) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const st = getComputedStyle(el);
          if (st.visibility === 'hidden' || st.display === 'none') continue;
          if (r.height < 43.5) {
            smallMobileTargets.push({ cls: el.className, text: el.textContent?.trim().slice(0, 24), h: Math.round(r.height) });
          }
        }
        return { overlap, overflow, scrollWidth: document.documentElement.scrollWidth, clippedActions, smallMobileTargets };
      });
      assert.equal(mobileMetrics.overlap, false, `${navLabel} @ 375px: .brand and .sidebar-footer must not overlap`);
      assert.equal(mobileMetrics.overflow, false, `${navLabel} @ 375px: horizontal overflow (${mobileMetrics.scrollWidth}px > 375px)`);
      assert.deepEqual(mobileMetrics.clippedActions, [], `${navLabel} @ 375px: clipped row actions: ${JSON.stringify(mobileMetrics.clippedActions)}`);
      assert.deepEqual(mobileMetrics.smallMobileTargets, [], `${navLabel} @ 375px: mobile targets <44px: ${JSON.stringify(mobileMetrics.smallMobileTargets)}`);
    }

    // Verify Lease Ledger bottom sheet + 1:1 pointer drag-to-dismiss at 375x812
    await page.locator('nav').getByRole('link', { name: 'Rent' }).click();
    await page.getByRole('button', { name: /Open lease ledger for =SUM\(A1:A2\) Casey/ }).first().click();
    await page.locator('dialog.ledger-drawer[open]').waitFor();
    const sheetVisible = await page.locator('.sheet-handle').isVisible();
    assert.equal(sheetVisible, true, 'Lease Ledger must render as mobile bottom sheet with drag handle at 375px');
    await page.waitForTimeout(380);
    const grabBox = await page.locator('.sheet-handle').boundingBox();
    assert.ok(grabBox, 'Mobile sheet drag handle must have a bounding box');
    await page.mouse.move(grabBox.x + grabBox.width / 2, grabBox.y + grabBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(grabBox.x + grabBox.width / 2, grabBox.y + 260, { steps: 8 });
    await page.mouse.up();
    await page.locator('dialog.ledger-drawer[open]').waitFor({ state: 'detached' });

    // 10. AT-05: Client timezone override America/New_York during UTC next-day evening
    console.log('[ui-check] Testing AT-05 (America/New_York local date vs UTC next day)...');
    const cookies = await context.cookies();
    // Seed a lease charge due exactly on 2026-11-30 directly in DB for deterministic AT-05 test
    const { rows: [ownerRow] } = await pool.query('select owner_id from propertyos_organizations limit 1');
    const { rows: [leaseRow] } = await pool.query('select id from propertyos_leases where owner_id = $1 limit 1', [ownerRow.owner_id]);
    await pool.query(
      `insert into propertyos_charges (owner_id, "leaseId", month, "dueDate", amount, kind, description)
       values ($1, $2, '2026-11', '2026-11-30', 9900, 'Utility', 'AT05 TZ Check')`,
      [ownerRow.owner_id, leaseRow.id],
    );

    const tzContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      timezoneId: 'America/New_York',
    });
    await tzContext.addCookies(cookies);
    const tzPage = await tzContext.newPage();
    tzPage.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(`[tz] ${msg.text()}`);
    });
    tzPage.on('pageerror', err => pageErrors.push(`[tz] ${err.message}`));

    // Freeze browser clock to 2026-12-01T02:00:00Z = 2026-11-30 21:00 EST in America/New_York!
    await tzPage.clock.install({ time: new Date('2026-12-01T02:00:00Z') });
    await tzPage.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await tzPage.getByText('November 2026 portfolio activity').waitFor();

    // Open Rent ledger for 2026-11 -> the 2026-11-30 Utility charge must be Open, NOT Overdue!
    await tzPage.goto(`${baseUrl}/#rent?month=2026-11`, { waitUntil: 'networkidle' });
    const tzChargeRow = tzPage.locator('table[aria-label="Rent ledger"] tbody tr', { hasText: 'AT05 TZ Check' });
    await tzChargeRow.waitFor();
    const tzStatus = await tzChargeRow.locator('.status').textContent();
    assert.equal(tzStatus.trim(), 'Open', `AT-05: Charge due 2026-11-30 at 21:00 EST must be Open, got ${tzStatus}`);
    await tzContext.close();

    assert.deepEqual(consoleErrors, [], `Browser console errors: ${consoleErrors.join('\n')}`);
    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join('\n')}`);
    assert.equal(serverErr.trim(), '', `Unexpected server stderr:\n${serverErr}`);

    console.log('[ui-check] ALL DESKTOP, MOBILE, A11Y, TIMEZONE, AND EXPORT ASSERTIONS PASSED!');
  } catch (error) {
    if (diagnostics) {
      const shot = path.join(os.tmpdir(), `propertyos-ui-check-failure-${Date.now()}.png`);
      await diagnostics.page.screenshot({ path: shot, fullPage: true }).catch(() => {});
      const text = await diagnostics.page.evaluate(() => document.body.innerText).catch(() => '');
      console.error(`[ui-check] Failure screenshot: ${shot}`);
      console.error(`[ui-check] URL: ${diagnostics.page.url()}`);
      console.error(`[ui-check] Visible text:\n${text.slice(0, 1500)}`);
      console.error(`[ui-check] Console errors: ${JSON.stringify(diagnostics.consoleErrors)}`);
      console.error(`[ui-check] Page errors: ${JSON.stringify(diagnostics.pageErrors)}`);
      console.error(`[ui-check] Server stderr:\n${diagnostics.serverErr().slice(-2000)}`);
    }
    throw error;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (pool) await pool.end().catch(() => {});
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    if (pgStarted) {
      try {
        execFileSync(pgCtl, ['-D', pgDir, '-m', 'fast', 'stop'], { stdio: 'ignore' });
      } catch {
        // Ignore stop errors during teardown.
      }
    }
    try {
      fs.rmSync(pgDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch (error) {
      console.warn(`[ui-check] Could not remove ${pgDir}: ${error.code}`);
    }
  }
}

main().catch(error => {
  console.error('[ui-check] FAILED:', error);
  process.exitCode = 1;
});
