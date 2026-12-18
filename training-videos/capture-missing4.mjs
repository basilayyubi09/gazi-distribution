import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve('d:/Gazi');
const OUT_DIR = path.resolve('d:/Gazi/training-videos/public/screens');

function startPreviewServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn('npx.cmd', ['vite', 'preview', '--port', '4178', '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    proc.stdout.on('data', (d) => {
      if (d.toString().includes('4178')) {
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
    await page.goto('http://127.0.0.1:4178/', { waitUntil: 'domcontentloaded' });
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
    await page.waitForTimeout(2000);

    // 1. Go to Manage -> Distributors & Zones -> Area Sheet -> Details & Certificate PNG
    await page.locator('button:has-text("Manage")').first().click();
    await page.waitForTimeout(800);
    await page.locator('button:has-text("Distributors & Zones")').first().click();
    await page.waitForTimeout(700);
    await page.locator('button:has-text("Area Sheet")').first().click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(OUT_DIR, '07-area-certificate-details.png') });
    console.log('Saved 07-area-certificate-details.png');

    await page.locator('button:has-text("Territory Certificate Map")').first().click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(OUT_DIR, '08-area-certificate-png.png') });
    console.log('Saved 08-area-certificate-png.png');
    await page.locator('button[aria-label="Close modal"]').click();
    await page.waitForTimeout(400);

    // 2. Open Zone Studio from Overview -> Studio button
    await page.locator('button:has-text("Overview")').first().click();
    await page.waitForTimeout(600);
    await page.locator('button:has-text("Studio")').first().click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT_DIR, '13-admin-zone-studio.png') });
    console.log('Saved 13-admin-zone-studio.png');
    await page.locator('button:has(svg.lucide-x)').first().click();
    await page.waitForTimeout(400);

    // 2b. Open Mysuru-Style Map Poster from Overview -> Poster button -> 14-admin-mysuru-poster.png
    const ovPoster = page.locator('button:has-text("Poster")').first();
    if (await ovPoster.count()) {
      await ovPoster.click();
      await page.waitForTimeout(1800);
      await page.screenshot({ path: path.join(OUT_DIR, '14-admin-mysuru-poster.png') });
      console.log('Saved 14-admin-mysuru-poster.png');
      await page.locator('button[aria-label="Close modal"]').first().click().catch(async () => {
        await page.locator('button:has(svg.lucide-x)').last().click();
      });
      await page.waitForTimeout(400);
    }

    // 3. Jump to a Zone on Map + open Details/Actions -> 06-inspector-zone.png
    await page.locator('button:has-text("Distributors & Zones")').first().click();
    await page.waitForTimeout(600);
    await page.locator('button:has-text("Map")').nth(1).click();
    await page.waitForTimeout(2600);
    const det = page.locator('button:has-text("Details / Actions")');
    if (await det.count()) await det.click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT_DIR, '06-inspector-zone.png') });
    console.log('Saved 06-inspector-zone.png');
  } finally {
    await browser.close();
    server.kill();
    process.exit(0);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
