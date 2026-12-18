import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve('d:/Gazi');
const OUT_DIR = path.resolve('d:/Gazi/training-videos/public/screens');

function startPreviewServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn('npx.cmd', ['vite', 'preview', '--port', '4179', '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    proc.stdout.on('data', (d) => {
      if (d.toString().includes('4179')) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
  });
}

async function main() {
  const server = await startPreviewServer();
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    await context.route(/script\.google\.com/i, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: '' }) })
    );
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4179/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    await page.evaluate(() => {
      const devId = localStorage.getItem('gazi_device_id_v1') || 'DEV-MOBILE-DEMO';
      localStorage.setItem('gazi_device_id_v1', devId);
      const users = JSON.parse(localStorage.getItem('gazi_users_v1') || '[]');
      const devs = users.map((u) => ({
        deviceId: devId,
        userId: u.id,
        userName: u.name,
        role: u.role,
        deviceLabel: 'Android Mobile (Demo)',
        status: 'approved',
        requestedAt: '2026-12-17',
        approvedAt: '2026-12-17',
      }));
      localStorage.setItem('gazi_devices_v1', JSON.stringify(devs));
      const sa = users.find((u) => u.role === 'super_admin');
      if (sa) localStorage.setItem('gazi_session_user_v1', JSON.stringify(sa));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2400);

    // 21. Status Filter + Whitespace active on India Map
    const flameBtn = page.locator('button:has(svg.lucide-flame)').first();
    await flameBtn.click({ force: true });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT_DIR, '21-map-status-filter.png') });
    console.log('Saved 21-map-status-filter.png');
    await flameBtn.click({ force: true });

    // Search Malegaon -> Enter City / Pincode view -> 20 & 22
    const searchToggle = page.locator('button[aria-label="Toggle Search"]');
    if (await searchToggle.count()) await searchToggle.click();
    await page.waitForTimeout(300);
    const searchInput = page.locator('input[placeholder*="Search State"]');
    await searchInput.fill('423203');
    await page.waitForTimeout(600);
    await page.locator('button:has-text("423203")').first().click();
    await page.waitForTimeout(2600);
    await page.screenshot({ path: path.join(OUT_DIR, '22-map-pincode-villages.png') });
    console.log('Saved 22-map-pincode-villages.png');

    // Close inspector & switch map theme to Streets with Villages ON -> 20
    const closeInsp = page.locator('button[aria-label="Close inspector"]');
    if (await closeInsp.count()) await closeInsp.click();
    await page.waitForTimeout(400);
    await page.locator('button[title="Streets"]').click({ force: true });
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(OUT_DIR, '20-map-themes-villages.png') });
    console.log('Saved 20-map-themes-villages.png');
    await page.locator('button[title="3D Satellite"]').click({ force: true });

    // Go to Nashik District & activate Tap Cities -> Zone -> 24
    if (await searchToggle.count() && !(await searchInput.isVisible())) await searchToggle.click();
    await page.waitForTimeout(300);
    await searchInput.fill('Nashik');
    await page.waitForTimeout(600);
    await page.locator('button:has-text("Nashik")').first().click();
    await page.waitForTimeout(2400);
    const tapCitiesBtn = page.locator('button:has-text("Tap Cities")').first();
    if (await tapCitiesBtn.count()) {
      await tapCitiesBtn.click({ force: true });
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT_DIR, '24-admin-tap-cities-mode.png') });
      console.log('Saved 24-admin-tap-cities-mode.png');
      await tapCitiesBtn.click({ force: true });
    }

    // Switch to Manage
    await page.locator('button:has-text("Manage")').first().click();
    await page.waitForTimeout(800);

    // 25. Distributors & Zones -> Inline Zone Rules Editor
    await page.locator('button:has-text("Distributors & Zones")').first().click();
    await page.waitForTimeout(600);
    const rulesBtn = page.locator('button[title*="Edit Zone Rules"]').first();
    if (await rulesBtn.count()) {
      await rulesBtn.click({ force: true });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT_DIR, '25-admin-zone-rules-edit.png') });
      console.log('Saved 25-admin-zone-rules-edit.png');
      await rulesBtn.click({ force: true });
    }

    // 26. Appoint Distributor Modal (from an Available zone) -> shows PAN & Multi-zone
    const appointBtn = page.locator('button:has-text("Appoint")').first();
    if (await appointBtn.count()) {
      await appointBtn.click({ force: true });
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT_DIR, '26-admin-dist-appoint-modal.png') });
      console.log('Saved 26-admin-dist-appoint-modal.png');
      await page.locator('button:has(svg.lucide-x)').last().click();
      await page.waitForTimeout(400);
    }

    // 27. Renew / Reorder Modal (shows Edit Profile Only & Extend from End Date)
    const renewBtn = page.locator('button:has-text("Renew / Reorder")').first();
    if (await renewBtn.count()) {
      await renewBtn.click({ force: true });
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT_DIR, '27-admin-dist-reorder-profile.png') });
      console.log('Saved 27-admin-dist-reorder-profile.png');
      await page.locator('button:has(svg.lucide-x)').last().click();
      await page.waitForTimeout(400);
    }

    // 28. Orders Ledger -> Log / Add Order drawer open
    await page.locator('button:has-text("Orders Ledger")').first().click();
    await page.waitForTimeout(600);
    const logOrdBtn = page.locator('button:has-text("Log / Add Order")').first();
    if (await logOrdBtn.count()) {
      await logOrdBtn.click({ force: true });
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT_DIR, '28-admin-log-order-modal.png') });
      console.log('Saved 28-admin-log-order-modal.png');
    }

    // 29. Planner & Team tab (scroll down to Telecaller District Assignment)
    await page.locator('button:has-text("Planner & Team")').first().click();
    await page.waitForTimeout(700);
    await page.evaluate(() => {
      const container = document.querySelector('.overflow-y-auto');
      if (container) container.scrollTop = 760;
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, '29-admin-planner-assign.png') });
    console.log('Saved 29-admin-planner-assign.png');

    // 30. Telecaller Performance -> Expand Empty Zones
    await page.locator('button:has-text("Telecaller Performance")').first().click();
    await page.waitForTimeout(700);
    const emptyZonesBtn = page.locator('button:has-text("Empty / Open Zones")').first();
    if (await emptyZonesBtn.count()) await emptyZonesBtn.click({ force: true });
    await page.evaluate(() => {
      const container = document.querySelector('.overflow-y-auto');
      if (container) container.scrollTop = 580;
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, '30-admin-salary-expanded.png') });
    console.log('Saved 30-admin-salary-expanded.png');

    // 31. Team, Devices & Sheet scrolled to Devices + Google Sheet + Reset
    await page.locator('button:has-text("Team, Devices & Sheet")').first().click();
    await page.waitForTimeout(700);
    await page.evaluate(() => {
      const container = document.querySelector('.overflow-y-auto');
      if (container) container.scrollTop = 980;
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, '31-superadmin-sheet-reset.png') });
    console.log('Saved 31-superadmin-sheet-reset.png');

    // 23. Telecaller logged in on Map with My Zones active
    await page.evaluate(() => {
      const users = JSON.parse(localStorage.getItem('gazi_users_v1') || '[]');
      const tc = users.find((u) => u.role === 'telecaller');
      if (tc) localStorage.setItem('gazi_session_user_v1', JSON.stringify(tc));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2400);
    await page.screenshot({ path: path.join(OUT_DIR, '23-map-my-zones-tc.png') });
    console.log('Saved 23-map-my-zones-tc.png');
  } catch (err) {
    console.error('CAPTURE ERROR:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
    setTimeout(() => process.exit(process.exitCode || 0), 300);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
