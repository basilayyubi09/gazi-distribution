import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve('d:/Gazi');
const OUT_DIR = path.resolve('d:/Gazi/training-videos/public/screens');

function startPreviewServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn('npx.cmd', ['vite', 'preview', '--port', '4180', '--strictPort', '--host', '127.0.0.1'], {
      cwd: ROOT,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    proc.stdout.on('data', (d) => {
      if (d.toString().includes('4180')) {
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
    await page.goto('http://127.0.0.1:4180/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    // Seed approved device + 1 realistic pending employee device for Super Admin training screenshot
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
      // Add a realistic pending device so Super Admin sees Approve & Revoke flow clearly
      devs.unshift({
        deviceId: 'GAZI-NEW9-M4K2',
        userId: users.find((u) => u.role === 'telecaller')?.id || 'u-tc-1',
        userName: 'Zaid Shaikh (New Phone)',
        role: 'telecaller',
        deviceLabel: 'Android Samsung A55 (Chrome)',
        status: 'pending',
        requestedAt: '2026-12-18',
      });
      localStorage.setItem('gazi_devices_v1', JSON.stringify(devs));
      const sa = users.find((u) => u.role === 'super_admin');
      if (sa) localStorage.setItem('gazi_session_user_v1', JSON.stringify(sa));
    });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Switch to Manage
    await page.locator('button:has-text("Manage")').first().click();
    await page.waitForTimeout(900);

    // 32. Distributors & Zones Tab -> scroll to first Zone Card showing Rename, Sliders, Appoint, Area Sheet
    await page.locator('button:has-text("Distributors & Zones")').first().click();
    await page.waitForTimeout(800);
    const zoneCardBtn = page.locator('button[title="Rename Zone"]').first();
    if (await zoneCardBtn.count()) {
      await zoneCardBtn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '32-admin-dist-zones-tab.png') });
    console.log('Saved 32-admin-dist-zones-tab.png');

    // 33. Zone Studio scrolled to Audit / Add Missing City or Empty Zone
    await page.locator('button:has-text("Overview")').first().click();
    await page.waitForTimeout(600);
    await page.locator('button:has-text("Studio")').first().click();
    await page.waitForTimeout(1400);
    await page.evaluate(() => {
      const scrollers = document.querySelectorAll('.thin-scroll, .overflow-y-auto');
      scrollers.forEach((el) => {
        if (el.scrollHeight > el.clientHeight + 80) el.scrollTop = 520;
      });
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, '33-admin-zone-studio-audit.png') });
    console.log('Saved 33-admin-zone-studio-audit.png');
    await page.locator('button:has(svg.lucide-x)').first().click();
    await page.waitForTimeout(400);

    // 34. Planner & Team -> Division & Bulk Assignment
    await page.locator('button:has-text("Planner & Team")').first().click();
    await page.waitForTimeout(700);
    const divHeading = page.locator('text=District Zone Division').first();
    if (await divHeading.count()) {
      await divHeading.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '34-admin-planner-division.png') });
    console.log('Saved 34-admin-planner-division.png');

    // 35. Orders Ledger Filters & Export Orders Excel
    await page.locator('button:has-text("Orders Ledger")').first().click();
    await page.waitForTimeout(700);
    const ordersBtn = page.locator('button:has-text("Export Orders Excel")').first();
    if (await ordersBtn.count()) {
      await ordersBtn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '35-admin-orders-filters.png') });
    console.log('Saved 35-admin-orders-filters.png');

    // 37. Super Admin -> Team Accounts Edit Mode
    await page.locator('button:has-text("Team, Devices & Sheet")').first().click();
    await page.waitForTimeout(800);
    const editUserBtn = page.locator('button:has(svg.lucide-pencil)').first();
    if (await editUserBtn.count()) {
      await editUserBtn.scrollIntoViewIfNeeded();
      await editUserBtn.click();
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '37-superadmin-edit-user.png') });
    console.log('Saved 37-superadmin-edit-user.png');

    // 36. Add Admin or Telecaller form
    const addUserHeading = page.locator('button:has-text("Create Team Account")').first();
    if (await addUserHeading.count()) {
      await addUserHeading.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '36-superadmin-add-user.png') });
    console.log('Saved 36-superadmin-add-user.png');

    // 38. Device Security Whitelist (Pending + Approved)
    const devHeading = page.locator('text=GAZI-NEW9-M4K2').first();
    if (await devHeading.count()) {
      await devHeading.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '38-superadmin-device-pending.png') });
    console.log('Saved 38-superadmin-device-pending.png');

    // 39. Google Sheets Backend + Sync + Reset
    const resetBtn = page.locator('button:has-text("Reset All Data")').first();
    if (await resetBtn.count()) {
      await resetBtn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '39-superadmin-sheets-sync.png') });
    console.log('Saved 39-superadmin-sheets-sync.png');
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
