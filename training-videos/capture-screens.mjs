import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('d:/Gazi');
const OUT_DIR = path.resolve('d:/Gazi/training-videos/public/screens');
fs.mkdirSync(OUT_DIR, { recursive: true });

function startPreviewServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn('npx.cmd', ['vite', 'preview', '--port', '4177', '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    proc.stdout.on('data', (d) => {
      const s = d.toString();
      if (s.includes('4177')) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (d) => {
      // keep alive
    });
  });
}

async function waitIdle(page, ms = 1400) {
  await page.waitForTimeout(ms);
}

async function main() {
  const server = await startPreviewServer();
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: [
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });

    // Prevent test actions in video capture from mutating the live production Google Sheet
    await context.route(/script\.google\.com/i, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: '' }),
      })
    );

    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4177/', { waitUntil: 'domcontentloaded' });
    await waitIdle(page, 1200);

    // 01. Login screen with Password Eye toggled visible
    const eyeBtn = page.locator('button[aria-label="Show password"]');
    if (await eyeBtn.count()) await eyeBtn.click();
    await waitIdle(page, 500);
    await page.screenshot({ path: path.join(OUT_DIR, '01-login-eye.png') });
    console.log('Saved 01-login-eye.png');

    // Approve current device in localStorage and sign in as Super Admin to capture Map + Admin/SuperAdmin flows
    await page.evaluate(() => {
      const devId = localStorage.getItem('gazi_device_id_v1') || 'DEV-MOBILE-DEMO';
      localStorage.setItem('gazi_device_id_v1', devId);
      const devs = JSON.parse(localStorage.getItem('gazi_devices_v1') || '[]');
      const users = JSON.parse(localStorage.getItem('gazi_users_v1') || '[]');
      for (const u of users) {
        if (!devs.some((d) => d.deviceId === devId && d.userId === u.id)) {
          devs.push({
            deviceId: devId,
            userId: u.id,
            userName: u.name,
            role: u.role,
            deviceLabel: 'Android Mobile (Demo)',
            status: 'approved',
            requestedAt: '2026-12-17',
            approvedAt: '2026-12-17',
          });
        }
      }
      localStorage.setItem('gazi_devices_v1', JSON.stringify(devs));
      const sa = users.find((u) => u.role === 'super_admin');
      if (sa) localStorage.setItem('gazi_session_user_v1', JSON.stringify(sa));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitIdle(page, 3800);

    // 02. India Map
    await page.screenshot({ path: path.join(OUT_DIR, '02-map-india.png') });
    console.log('Saved 02-map-india.png');

    // 03. Search Malegaon on mobile (toggle mobile search icon)
    const searchToggle = page.locator('button[aria-label="Toggle Search"]');
    if (await searchToggle.count()) await searchToggle.click();
    await waitIdle(page, 400);
    const searchInput = page.locator('input[placeholder*="Search State"]');
    await searchInput.fill('Maharashtra');
    await waitIdle(page, 700);
    await page.locator('button:has-text("Maharashtra")').first().click();
    await waitIdle(page, 3000);
    await page.screenshot({ path: path.join(OUT_DIR, '03-map-state-mh.png') });
    console.log('Saved 03-map-state-mh.png');

    // 04. Search Malegaon dropdown hit
    if (await searchToggle.count() && !(await searchInput.isVisible())) await searchToggle.click();
    await waitIdle(page, 300);
    await searchInput.fill('Malegaon');
    await waitIdle(page, 700);
    await page.screenshot({ path: path.join(OUT_DIR, '05-search-malegaon.png') });
    console.log('Saved 05-search-malegaon.png');

    // Click Malegaon hit to enter Zone/City view, then search Nashik to enter District Level Map
    await page.locator('button:has-text("Malegaon")').first().click();
    await waitIdle(page, 2200);
    if (await searchToggle.count() && !(await searchInput.isVisible())) await searchToggle.click();
    await waitIdle(page, 300);
    await searchInput.fill('Nashik');
    await waitIdle(page, 600);
    await page.locator('button:has-text("Nashik")').first().click();
    await waitIdle(page, 2800);
    await page.screenshot({ path: path.join(OUT_DIR, '04-map-district-nashik.png') });
    console.log('Saved 04-map-district-nashik.png');

    // 11 & 12. Open Details / Actions SlideInspector on Nashik District
    const detailsBtn = page.locator('button:has-text("Details / Actions")');
    if (await detailsBtn.count()) await detailsBtn.click();
    await waitIdle(page, 900);
    await page.screenshot({ path: path.join(OUT_DIR, '11-admin-zone-division.png') });
    console.log('Saved 11-admin-zone-division.png');

    // Scroll inside SlideInspector to show Zone cards with Move dropdown
    await page.evaluate(() => {
      const el = document.querySelector('.thin-scroll');
      if (el) el.scrollTop = 430;
    });
    await waitIdle(page, 500);
    await page.screenshot({ path: path.join(OUT_DIR, '12-admin-move-city.png') });
    console.log('Saved 12-admin-move-city.png');

    // 14. Mysuru-Style Map Poster PNG
    await page.evaluate(() => {
      const el = document.querySelector('.thin-scroll');
      if (el) el.scrollTop = 0;
    });
    await waitIdle(page, 400);
    const posterBtn = page.locator('button:has-text("Open Mysuru-Style Map Poster")');
    if (await posterBtn.count()) {
      await posterBtn.click();
      await waitIdle(page, 1800);
      await page.screenshot({ path: path.join(OUT_DIR, '14-admin-mysuru-poster.png') });
      console.log('Saved 14-admin-mysuru-poster.png');
      await page.locator('button[aria-label="Close modal"]').first().click().catch(async () => {
        await page.locator('button:has(svg.lucide-x)').last().click();
      });
      await waitIdle(page, 500);
    }

    // 13. Open Zone Studio (use button inside Territory Inspector or close inspector first)
    const studioBtn = page.locator('aside[aria-label="Territory Inspector"] button:has-text("Zone Studio")').first();
    if (await studioBtn.count()) {
      await studioBtn.scrollIntoViewIfNeeded();
      await studioBtn.click({ force: true });
      await waitIdle(page, 1500);
      await page.screenshot({ path: path.join(OUT_DIR, '13-admin-zone-studio.png') });
      console.log('Saved 13-admin-zone-studio.png');
      await page.locator('button:has(svg.lucide-x)').first().click();
      await waitIdle(page, 500);
    }

    // 06, 07, 08. Click a Zone card's Inspect -> Zone Inspector + Territory Certificate
    await page.evaluate(() => {
      const el = document.querySelector('aside[aria-label="Territory Inspector"] .thin-scroll');
      if (el) el.scrollTop = 520;
    });
    await waitIdle(page, 400);
    const inspectZoneBtn = page.locator('aside[aria-label="Territory Inspector"] button:has-text("Inspect")').first();
    if (await inspectZoneBtn.count()) {
      await inspectZoneBtn.click({ force: true });
      await waitIdle(page, 1600);
      await page.screenshot({ path: path.join(OUT_DIR, '06-inspector-zone.png') });
      console.log('Saved 06-inspector-zone.png');

      const certBtn = page.locator('aside[aria-label="Territory Inspector"] button:has-text("Area Certificate")').first();
      if (await certBtn.count()) {
        await certBtn.click({ force: true });
        await waitIdle(page, 1100);
        await page.screenshot({ path: path.join(OUT_DIR, '07-area-certificate-details.png') });
        console.log('Saved 07-area-certificate-details.png');

        const pngTabBtn = page.locator('button:has-text("Territory Certificate Map")');
        if (await pngTabBtn.count()) {
          await pngTabBtn.click({ force: true });
          await waitIdle(page, 1600);
          await page.screenshot({ path: path.join(OUT_DIR, '08-area-certificate-png.png') });
          console.log('Saved 08-area-certificate-png.png');
        }
        await page.locator('button[aria-label="Close modal"]').click();
        await waitIdle(page, 400);
      }
    }

    // Close SlideInspector if open
    const closeInsp = page.locator('button[aria-label="Close inspector"]');
    if (await closeInsp.count()) await closeInsp.click();
    await waitIdle(page, 400);

    // 15. Appoint / Multi-Zone modal via Quick Add
    const quickAddBtn = page.locator('button:has-text("Quick Add")');
    if (await quickAddBtn.count()) {
      await quickAddBtn.click({ force: true });
      await waitIdle(page, 700);
      await page.screenshot({ path: path.join(OUT_DIR, '15-admin-appoint-multizone.png') });
      console.log('Saved 15-admin-appoint-multizone.png');
      await page.locator('button:has(svg.lucide-x)').last().click();
      await waitIdle(page, 400);
    }

    // Switch to Manage (DashboardView)
    await page.locator('button:has-text("Manage")').first().click();
    await waitIdle(page, 900);

    // 10. Overview
    await page.locator('button:has-text("Overview")').first().click();
    await waitIdle(page, 700);
    await page.screenshot({ path: path.join(OUT_DIR, '10-admin-overview.png') });
    console.log('Saved 10-admin-overview.png');

    // 16. Orders Ledger
    await page.locator('button:has-text("Orders Ledger")').first().click();
    await waitIdle(page, 700);
    await page.screenshot({ path: path.join(OUT_DIR, '16-admin-orders-ledger.png') });
    console.log('Saved 16-admin-orders-ledger.png');

    // 17. Current vs Expired
    await page.locator('button:has-text("Current vs Expired")').first().click();
    await waitIdle(page, 700);
    await page.screenshot({ path: path.join(OUT_DIR, '17-admin-expiry-report.png') });
    console.log('Saved 17-admin-expiry-report.png');

    // 18. Telecaller Performance (Salary)
    await page.locator('button:has-text("Telecaller Performance")').first().click();
    await waitIdle(page, 700);
    await page.screenshot({ path: path.join(OUT_DIR, '18-admin-salary-report.png') });
    console.log('Saved 18-admin-salary-report.png');

    // 19. Team, Devices & Sheet (Super Admin)
    await page.locator('button:has-text("Team, Devices & Sheet")').first().click();
    await waitIdle(page, 800);
    await page.screenshot({ path: path.join(OUT_DIR, '19-superadmin-team-devices.png') });
    console.log('Saved 19-superadmin-team-devices.png');

    // 09. Switch session to Telecaller (Zaid Shaikh) and capture Telecaller Performance + Empty Zones
    await page.evaluate(() => {
      const users = JSON.parse(localStorage.getItem('gazi_users_v1') || '[]');
      const tc = users.find((u) => u.role === 'telecaller');
      if (tc) localStorage.setItem('gazi_session_user_v1', JSON.stringify(tc));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitIdle(page, 1800);
    await page.locator('button:has-text("Manage")').first().click();
    await waitIdle(page, 900);
    await page.screenshot({ path: path.join(OUT_DIR, '09-telecaller-performance.png') });
    console.log('Saved 09-telecaller-performance.png');
  } finally {
    await browser.close();
    server.kill();
    setTimeout(() => process.exit(0), 250);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
