# Gazi Talbina Pvt. Ltd. — Google Sheets & GitHub Pages Setup Guide

## 1. Google Sheets + Apps Script Backend (5 Minutes)
1. Create a new Google Sheet named **Gazi Talbina Distribution DB**.
2. Open **Extensions → Apps Script**.
3. Delete any existing code in `Code.gs` and paste the entire contents of `backend/Code.gs`.
4. Save (`Ctrl+S`), then click **Deploy → New deployment**.
5. Select type: **Web app**.
   - **Description:** `Gazi Distribution API v1`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
6. Click **Deploy**, authorize permissions, and copy the **Web App URL** (`https://script.google.com/macros/s/.../exec`).
7. Open the Gazi app → click **Menu → Google Sheets Sync** → paste the Web App URL. It will automatically create all 7 database tabs (`Users`, `Approved_Devices`, `District_Assignments`, `Zones`, `Distributors`, `Orders`, `Distributor_History`) and seed default accounts!

## 2. Default Accounts (Pre-seeded)
| Role | Username | Password | Permissions |
| --- | --- | --- | --- |
| **Super Admin** | `superadmin` | `gazi@2026` | Full control + Device Approval/Revoke + Users |
| **Admin (Manager)** | `admin` | `admin@2026` | Add/Update/Delete Distributors, Orders, Zones & Telecaller Assignments |
| **Telecaller** | `zaid` / `imran` / `farhan` | `zaid@2026` / `imran@2026` / `farhan@2026` | **100% View-Only** (Map, Zone Details, Alerts) |

> **Device Whitelisting:** The very first device used by `superadmin` is auto-approved. Every other mobile or laptop generates a unique Device ID (`GAZI-XXXX-XXXX`) and must be approved by the Super Admin inside **Admin Drawer → Device Security**.

## 3. Deploy to GitHub Pages
1. Push this repository (`d:\Gazi`) to GitHub (`main` branch).
2. In your GitHub repository, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. Every push to `main` automatically builds and publishes to `https://<your-username>.github.io/<repo-name>/`.
