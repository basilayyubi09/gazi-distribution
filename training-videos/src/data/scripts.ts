import type { TrainingSceneDef } from '../types';

export const TRANSITION_FRAMES = 15; // 0.5s fade at 30fps
export const INTRO_SEC = 7;
export const OUTRO_SEC = 8;

export function getSceneDurationSec(scene: TrainingSceneDef): number {
  return scene.steps.reduce((sum, st) => sum + st.durationSec, 0);
}

export function computeTotalFrames(scenes: readonly TrainingSceneDef[], fps = 30): number {
  const totalClipSec =
    INTRO_SEC + scenes.reduce((s, sc) => s + getSceneDurationSec(sc), 0) + OUTRO_SEC;
  const numTransitions = scenes.length + 1;
  return Math.max(60, Math.round(totalClipSec * fps - numTransitions * TRANSITION_FRAMES));
}

// =====================================================================
// MODULE 1: TELECALLER TRAINING (BASIC -> INTERMEDIATE -> ADVANCED)
// =====================================================================
export const TELECALLER_INTRO_BULLETS = [
  'BASIC: Login, Eye Toggle, Device ID & Map Controls',
  'BASIC: 5 Color Rules, Villages ON/OFF & 5-Level Drilldown',
  'INTERMEDIATE: My Zones, Call-Desk Search & WhatsApp Alerts',
  'ADVANCED: Area Certificate, Performance & Empty Zones',
] as const;

export const TELECALLER_OUTRO_BULLETS = [
  'Daily 1: Check Red (≤15d) & Orange zones via filter bar',
  'Daily 2: Use Search (City/PIN) on every incoming call',
  'Daily 3: Open My Performance & pitch Empty/Open Zones',
  'Daily 4: Verify Villages & share Certificate on WhatsApp',
] as const;

export const TELECALLER_SCENES: readonly TrainingSceneDef[] = [
  {
    id: 'tc-1-login',
    level: 'BASIC',
    stepLabel: 'Lesson 1 of 8 · Getting Started',
    title: 'Login, Password & Device ID',
    subtitle: 'Mobile par pehli baar safe login kaise karein',
    proTip: 'Naye device par Device ID Super Admin ko bhej kar Approve karwayein.',
    steps: [
      {
        id: 'tc-1-a',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Apna Username & Password enter karein',
        tap: { xPct: 50, yPct: 47, label: 'Enter Username & Password' },
        caption: 'Login screen par apna Telecaller Username aur Password daalein.',
        durationSec: 7,
      },
      {
        id: 'tc-1-b',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Eye icon dabakar Password verify karein',
        tap: { xPct: 81, yPct: 58, label: 'Tap Eye Icon (Show/Hide)' },
        caption: 'Typing mistake check karne ke liye Eye button se password dekh sakte hain.',
        durationSec: 6,
      },
      {
        id: 'tc-1-c',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Device ID copy karke Approve karwayein',
        tap: { xPct: 50, yPct: 33, label: 'Share Device ID & Sign In' },
        caption: 'Naya phone hone par Device ID Super Admin se Approve karwayein, phir Sign In dabayein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Assalamu Alaikum! Lesson 1 Basic: Sabse pehle login screen par apna Telecaller Username aur Password daalein. Agar password verify karna ho toh side mein Eye icon par tap karein. Pehli baar naye mobile se login karte waqt upar dikhne wali Device ID Super Admin ko bhejein — unke Approve karte hi Verify Device and Sign In par tap karein.',
  },
  {
    id: 'tc-2-map-basics',
    level: 'BASIC',
    stepLabel: 'Lesson 2 of 8 · Map & Colors',
    title: '5 Color Rules & Map Controls',
    subtitle: 'Green, Orange, Red, Blue, Grey, Themes & Villages ON/OFF',
    proTip: 'Status dock par kisi bhi color dot par tap karne se sirf wahi zones highlight hote hain.',
    steps: [
      {
        id: 'tc-2-a',
        image: 'screens/02-map-india.png',
        stepTitle: 'Bottom Dock mein 5 Status Colors samjhein',
        tap: { xPct: 34, yPct: 93, label: '5 Color Status Filter Dots' },
        caption: 'Green = Active | Orange = 50% gone | Red = ≤15d Alert | Blue = Available | Grey = Unzoned.',
        durationSec: 9,
      },
      {
        id: 'tc-2-b',
        image: 'screens/20-map-themes-villages.png',
        stepTitle: '3 Map Styles (Satellite/Night/Streets) + Villages ON/OFF',
        tap: { xPct: 90, yPct: 81, label: 'Villages ON/OFF & Map Style' },
        caption: 'Right side switcher se 3D Satellite, Night ya Streets map badlein aur Google Roads/Villages ON karein.',
        durationSec: 8,
      },
      {
        id: 'tc-2-c',
        image: 'screens/21-map-status-filter.png',
        stepTitle: 'Flame icon se High-Pop Untapped Districts dekhein',
        tap: { xPct: 74, yPct: 93, label: 'Untapped Market Flame' },
        caption: 'Flame icon dabane par 15 Lakh+ population wale khaali districts Yellow mein chamakte hain.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 2 Basic: Map ke neeche 5 color dots ka matlab samjhein — Green matlab active dealer, Orange matlab aadha cycle nikal gaya, Red matlab 15 din ya kam bache hain turant call karein, Blue matlab Zone khaali hai, aur Grey matlab abhi zones nahi bane. Right side mein Globe icon se Google Roads aur Villages ON/OFF kar sakte hain aur Streets/Satellite mode switch kar sakte hain. Flame icon dabane par bade khaali districts Yellow mein dikhte hain.',
  },
  {
    id: 'tc-3-drilldown',
    level: 'BASIC',
    stepLabel: 'Lesson 3 of 8 · 5-Level Map',
    title: 'India → State → District → PIN',
    subtitle: 'Click karte hue har State, District, Taluka aur Villages dekhein',
    proTip: 'State aur District map par seedha assigned Telecaller ka poora naam dikhta hai.',
    steps: [
      {
        id: 'tc-3-a',
        image: 'screens/03-map-state-mh.png',
        stepTitle: 'State par tap karke Districts & Telecaller Names dekhein',
        tap: { xPct: 28, yPct: 39, label: 'Nashik · Zaid Shaikh' },
        caption: 'State kholte hi har District par population, area aur assigned Telecaller ka naam dikhta hai.',
        durationSec: 8,
      },
      {
        id: 'tc-3-b',
        image: 'screens/04-map-district-nashik.png',
        stepTitle: 'District ke andar Zones, Talukas & Top Telecaller Badge',
        tap: { xPct: 22, yPct: 22, label: 'District Telecaller Badge' },
        caption: 'District view mein saare Zones colors, Talukas strip aur upar District Telecaller pill show hoti hai.',
        durationSec: 8,
      },
      {
        id: 'tc-3-c',
        image: 'screens/22-map-pincode-villages.png',
        stepTitle: 'Taluka/Pincode par tap karke saare Villages dekhein',
        tap: { xPct: 50, yPct: 68, label: 'All Pincodes & Villages List' },
        caption: 'Kisi bhi Taluka ya Pincode dot par tap karne se uske saare gaon Details drawer mein khul jaate hain.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 3 Basic: Kisi bhi State par click karte hi saare Districts aur unke upar assigned Telecaller ka full naam dikh jaata hai. District ke andar click karne par saare Zones, Talukas aur Pincodes khul jaate hain. Kisi bhi Pincode dot par click karke aap uske andar ke saare villages dekh sakte hain.',
  },
  {
    id: 'tc-4-calldesk',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 4 of 8 · Call-Desk Search',
    title: 'My Zones & Instant Inquiry Search',
    subtitle: 'Customer call aaye toh Malegaon ya 423203 turant search karein',
    proTip: 'Search mein aap City, Pincode, Village, Zone ID, Firm Name ya PAN kuch bhi daal sakte hain.',
    steps: [
      {
        id: 'tc-4-a',
        image: 'screens/23-map-my-zones-tc.png',
        stepTitle: 'My Zones button se sirf apne Districts filter karein',
        tap: { xPct: 83, yPct: 93, label: 'Tap My Zones Filter' },
        caption: 'Bottom bar mein My Zones dabate hi map sirf aapke assigned Districts aur Zones dikhata hai.',
        durationSec: 7,
      },
      {
        id: 'tc-4-b',
        image: 'screens/05-search-malegaon.png',
        stepTitle: 'Top Search Icon se City / Pincode search karein',
        tap: { xPct: 48, yPct: 26, label: 'Type Malegaon or 423203' },
        caption: 'Caller bolein Malegaon ya 423203 — Search bar mein likhte hi instant Zone aur Status dikh jayega.',
        durationSec: 9,
      },
    ],
    voiceoverScript:
      'Lesson 4 Intermediate: Sabse pehle My Zones filter se aap apne assigned Districts dekh sakte hain. Jab kisi customer ka call aaye — jaise Malegaon ya 423203 — upar Search icon dabakar naam ya pincode likhein aur ek tap mein sahi Zone par jump karein.',
  },
  {
    id: 'tc-5-whatsapp-alerts',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 5 of 8 · Renewal Follow-Up',
    title: 'Zone Inspector & WhatsApp Alerts',
    subtitle: 'Validity Days Left check karein aur 1-Tap Renewal Reminder bhejein',
    proTip: 'Red Alert (≤15 days) wale dealers ko roz subah WhatsApp reminder zaroor bhejein.',
    steps: [
      {
        id: 'tc-5-a',
        image: 'screens/06-inspector-zone.png',
        stepTitle: 'Zone Card par Owner, PAN, Packets & Days Left dekhein',
        tap: { xPct: 50, yPct: 60, label: 'Distributor Firm, PAN & Validity' },
        caption: 'Inspector mein distributor firm, PAN, ordered packets aur cycle progress bar clear dikhti hai.',
        durationSec: 8,
      },
      {
        id: 'tc-5-b',
        image: 'screens/06-inspector-zone.png',
        stepTitle: '1-Tap WhatsApp Renewal Reminder / Pitch bhejein',
        tap: { xPct: 50, yPct: 80, label: 'Send WhatsApp Reminder' },
        caption: 'Active dealer ko renewal reminder aur vacant zone ke liye ready-made territory pitch WhatsApp karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 5 Intermediate: Zone Inspector khulte hi aapko dealer firm ka naam, PAN, packets aur bache hue validity din dikh jaate hain. Agar validity Red ya Orange mein hai, toh neeche WhatsApp Reminder button se ek tap mein dealer ko renewal message bhej sakte hain.',
  },
  {
    id: 'tc-6-certificate',
    level: 'ADVANCED',
    stepLabel: 'Lesson 6 of 8 · Territory Proof',
    title: 'Area Sheet, Verify & Certificate PNG',
    subtitle: 'Spoken Script, Excluded Areas, Verify Village & Official PNG',
    proTip: 'Verify box mein koi bhi gaon ya pincode daal kar party ko 100% pakka jawaab dein.',
    steps: [
      {
        id: 'tc-6-a',
        image: 'screens/07-area-certificate-details.png',
        stepTitle: 'Call-Desk Spoken Script & Master Pincodes copy karein',
        tap: { xPct: 50, yPct: 48, label: 'Spoken Script & Pincodes' },
        caption: 'Area Sheet par ready-made Call Script aur Copy Only Pincodes + Copy Full List buttons milte hain.',
        durationSec: 8,
      },
      {
        id: 'tc-6-b',
        image: 'screens/07-area-certificate-details.png',
        stepTitle: 'Verify Village / Pincode Box mein inclusion check karein',
        tap: { xPct: 50, yPct: 86, label: 'Verify Village / Pincode Falls Inside' },
        caption: 'Neeche Verify box mein gaon ya pincode likhein — YES INCLUDED ya kis dusre zone mein hai turant batayega.',
        durationSec: 8,
      },
      {
        id: 'tc-6-c',
        image: 'screens/08-area-certificate-png.png',
        stepTitle: 'Territory Certificate PNG download & WhatsApp share karein',
        tap: { xPct: 24, yPct: 30, label: 'Download PNG / Send WhatsApp' },
        caption: 'Tab 2 par official Emerald-Gold GAZI WELLNESS Certificate PNG download karke party ko bhejein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 6 Advanced: Area Certificate kholne par aapko ready-made Call Script milti hai jisse aap party ko exact cities, pincodes, villages aur population padh kar suna sakte hain. Neeche Verify box mein kisi bhi gaon ka naam daal kar confirm kar sakte hain ke woh is zone mein aata hai ya nahi. Phir Tab 2 se Official Territory Certificate PNG download karke party ko WhatsApp kar dein.',
  },
  {
    id: 'tc-7-performance',
    level: 'ADVANCED',
    stepLabel: 'Lesson 7 of 8 · Targets & Salary',
    title: 'My Performance & Empty Zones',
    subtitle: 'Monthly Orders, Repeat Renewals, Packets & Open Territories',
    proTip: 'Empty / Open Zones expand karke Map ya WhatsApp Pitch button se naye dealers close karein.',
    steps: [
      {
        id: 'tc-7-a',
        image: 'screens/09-telecaller-performance.png',
        stepTitle: 'Manage dabakar My Performance & Period filter lagayein',
        tap: { xPct: 52, yPct: 92, label: 'This Month / Last Month / Range' },
        caption: 'Manage par click karte hi Telecaller ko seedha apna Performance Dashboard aur Date Filter dikhta hai.',
        durationSec: 7,
      },
      {
        id: 'tc-7-b',
        image: 'screens/30-admin-salary-expanded.png',
        stepTitle: 'Monthly Orders, Packets Sold & Est. Salary Bonus dekhein',
        tap: { xPct: 30, yPct: 84, label: 'Monthly Payout & Packets' },
        caption: 'Apne New Appointments, Repeat Orders, total packets aur estimated salary payout live track karein.',
        durationSec: 7,
      },
      {
        id: 'tc-7-c',
        image: 'screens/30-admin-salary-expanded.png',
        stepTitle: 'Empty / Open Zones ▾ kholkar vacant zones pitch karein',
        tap: { xPct: 75, yPct: 92, label: 'Expand Empty Zones & Pitch' },
        caption: 'Empty/Open Zones box tap karein — aapke saare khaali zones Map aur WhatsApp Pitch link ke saath khulenge.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 7 Advanced: Upar Manage par tap karte hi Telecaller ko My Performance and Empty Zones khulta hai. Yahan This Month, Last Month ya kisi bhi date range mein aap apne New Appointments, Repeat Orders, total packets aur monthly bonus dekh sakte hain. Empty Open Zones par click karne par aapke saare khaali zones ki list aur WhatsApp Pitch buttons mil jaate hain.',
  },
  {
    id: 'tc-8-orders-expiry',
    level: 'ADVANCED',
    stepLabel: 'Lesson 8 of 8 · Tracking & Rules',
    title: 'Orders Ledger & Expiry Follow-Up',
    subtitle: 'Dispatch status track karein aur purani expired parties renew karein',
    proTip: 'Telecaller View-Only hota hai — naye distributor ki final entry aur edits Admin karta hai.',
    steps: [
      {
        id: 'tc-8-a',
        image: 'screens/16-admin-orders-ledger.png',
        stepTitle: 'Orders Ledger mein Confirmed / Dispatched / Delivered dekhein',
        tap: { xPct: 24, yPct: 48, label: 'Orders Status & LR Reference' },
        caption: 'Orders Ledger mein apne har order ki date, packets aur dispatch/transport status check karein.',
        durationSec: 7,
      },
      {
        id: 'tc-8-b',
        image: 'screens/17-admin-expiry-report.png',
        stepTitle: 'Current vs Expired tab se lapsed distributors ko call karein',
        tap: { xPct: 72, yPct: 42, label: 'Expired / Lapsed Parties Filter' },
        caption: 'Expired/Lapsed filter par tap karke purane inactive distributors ko wapas active karne ke liye follow-up karein.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 8 Advanced: Orders Ledger mein aap apne har order ka live status — Confirmed, Dispatched ya Delivered — track kar sakte hain. Current vs Expired tab mein purane lapsed distributors dikhte hain jinhe aap dobara renew karne ke liye call kar sakte hain. Yaad rakhein, Telecaller View-Only role hai; naya distributor add ya edit Admin karega. Shukriya!',
  },
];

// =====================================================================
// MODULE 2: ADMIN TRAINING (12 DETAILED LESSONS · BASIC -> ADVANCED)
// =====================================================================
export const ADMIN_INTRO_BULLETS = [
  'BASIC: KPIs Overview, Map Audit & Telecaller District Assign',
  'INTERMEDIATE: 10k-10L+ Zone Split, Table CRUD & Move City (A->B)',
  'INTERMEDIATE: Zone Studio Audit, Mysuru Poster & Master Excel',
  'ADVANCED: PAN/Multi-Zone Appoint, Orders Ledger & Payroll Excel',
] as const;

export const ADMIN_OUTRO_BULLETS = [
  '1. Assign entire Districts cleanly from Map or Planner & Team',
  '2. Divide Zones (10k-10L+), Move Cities & audit in Zone Studio',
  '3. Appoint Multi-Zone Dealers & issue Combined Certificate PNGs',
  '4. Manage Orders Dispatch, Expiry Re-Appoint & Salary Excel (.xlsx)',
] as const;

export const ADMIN_SCENES: readonly TrainingSceneDef[] = [
  {
    id: 'ad-1-overview-kpis',
    level: 'BASIC',
    stepLabel: 'Lesson 1 of 12 · Operations Overview',
    title: 'Login, KPIs & District Shortcuts',
    subtitle: 'Clickable KPI Cards, Active Packets & District Map/Studio/Poster Links',
    proTip: 'Kisi bhi Red, Orange ya Available KPI card par tap karne se neeche ki list turant filter ho jaati hai.',
    steps: [
      {
        id: 'ad-1-a',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Admin account se Device Verify & Sign In karein',
        tap: { xPct: 50, yPct: 68, label: 'Admin Sign In + Eye Check' },
        caption: 'Apne Admin credentials se login karein — Eye icon se password verify karke Verify Device & Sign In dabayein.',
        durationSec: 7,
      },
      {
        id: 'ad-1-b',
        image: 'screens/10-admin-overview.png',
        stepTitle: '5 Live KPI Cards & Top Excel (.xlsx) Export samjhein',
        tap: { xPct: 30, yPct: 38, label: 'Red / Orange / Open / Green / Pkts' },
        caption: 'Overview par Red (≤15d), Orange, Available, Green aur Total Active Packets ek saath dikhte hain.',
        durationSec: 9,
      },
      {
        id: 'ad-1-c',
        image: 'screens/03-map-state-mh.png',
        stepTitle: 'State Map par Districts, Population & Telecaller Check karein',
        tap: { xPct: 34, yPct: 45, label: 'State -> District Live Map' },
        caption: 'Map view mein har State ke andar Districts, population aur assigned Telecaller ka naam check kar sakte hain.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Assalamu Alaikum! Admin Lesson 1 Basic: Admin account se login karne ke baad Manage ke Overview tab par aapko 5 live KPI cards — Red alerts, Orange midway, Available open zones, Green active dealers aur Total Active Packets — ek saath dikhte hain. Har district row ke saamne Map, Studio aur Poster ke direct shortcut buttons milte hain.',
  },
  {
    id: 'ad-2-telecaller-assign',
    level: 'BASIC',
    stepLabel: 'Lesson 2 of 12 · Territory Allotment',
    title: 'Entire District Telecaller Assign',
    subtitle: 'Map Pill se Single District ya Planner se 10-20 Districts Ek Saath',
    proTip: 'District assign karte hi uske andar ke saare current aur future zones automatic usi Telecaller ke naam ho jaate hain.',
    steps: [
      {
        id: 'ad-2-a',
        image: 'screens/04-map-district-nashik.png',
        stepTitle: 'Tareeka 1: District Map par Top Telecaller Pill se 1-Click Assign',
        tap: { xPct: 24, yPct: 22, label: 'District Telecaller ▾ Dropdown' },
        caption: 'Map par kisi District mein jakar upar District Telecaller dropdown se poora District ek Telecaller ko dein.',
        durationSec: 9,
      },
      {
        id: 'ad-2-b',
        image: 'screens/29-admin-planner-assign.png',
        stepTitle: 'Tareeka 2: Planner & Team mein 10–20 Districts Bulk Tick karein',
        tap: { xPct: 50, yPct: 68, label: 'Bulk Multi-District Checkboxes' },
        caption: 'Manage → Planner & Team mein State chunein, multiple districts tick karein aur Telecaller ko Assign dabayein.',
        durationSec: 9,
      },
    ],
    voiceoverScript:
      'Lesson 2 Basic: Kisi bhi Telecaller ko poora District assign karne ke 2 tareeke hain. Pehla, Map par District kholkar upar District Telecaller dropdown se 1 click mein assign karein. Dusra, Manage ke Planner and Team tab mein ek saath 10 se 20 districts tick karke bulk assign karein — State aur District map par turant Telecaller ka naam show hone lagta hai.',
  },
  {
    id: 'ad-3-zone-division',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 3 of 12 · Zone Engineering',
    title: '10k to 10L+ Precision Zone Split',
    subtitle: 'Taluka Intact Mode vs Automatic Pincode/Village Micro-Split Mode',
    proTip: 'Re-divide karne par pehle se appointed Active Distributors aur unke Zones bilkul safe rehte hain!',
    steps: [
      {
        id: 'ad-3-a',
        image: 'screens/11-admin-zone-division.png',
        stepTitle: 'Inspector mein Target Pop Presets (10k, 50k, 1L, 3L, 5L, 10L)',
        tap: { xPct: 48, yPct: 48, label: '10k to 10L Target Pop Presets' },
        caption: 'District Details kholkar 10k se 10L+ preset dabate hi software auto-calculated Zone count dikha deta hai.',
        durationSec: 9,
      },
      {
        id: 'ad-3-b',
        image: 'screens/11-admin-zone-division.png',
        stepTitle: 'Custom Zone Count (up to 300Z) daalkar Micro-Split chalayein',
        tap: { xPct: 72, yPct: 58, label: 'Custom Zones Input + Regroup' },
        caption: 'Taluka count se upar jaane par software badi Talukas ko Pincodes aur Villages mein cleanly split kar deta hai.',
        durationSec: 9,
      },
      {
        id: 'ad-3-c',
        image: 'screens/34-admin-planner-division.png',
        stepTitle: 'Planner & Team se bhi kisi bhi District ke Zones re-divide karein',
        tap: { xPct: 50, yPct: 54, label: 'Planner District Zone Division' },
        caption: 'Manage → Planner & Team ke andar se bhi aap kisi bhi State/District ka Zone count aur division manage kar sakte hain.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 3 Intermediate: District ko Zones mein divide karne ke liye Map ke Details panel ya Planner and Team ka use karein. Yahan 10k, 50k, 1 Lakh, 3 Lakh, 5 Lakh aur 10 Lakh ke presets hain ya aap custom zone number — 300 zones tak — daal sakte hain. Taluka count tak poore Talukas intact rehte hain, aur usse zyada zones chunne par software automatic badi Talukas ko Pincodes aur Villages mein split kar deta hai, jabki existing dealers safe rehte hain.',
  },
  {
    id: 'ad-4-dist-zones-crud',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 4 of 12 · Zone Directory CRUD',
    title: 'Distributors & Zones Table Controls',
    subtitle: 'Search, Zone Rename (Pencil), Rules (Sliders) & Delete Zone',
    proTip: 'Sliders icon se aap har ek Zone ka alag MOQ packets, cycle days aur red alert threshold set kar sakte hain.',
    steps: [
      {
        id: 'ad-4-a',
        image: 'screens/32-admin-dist-zones-tab.png',
        stepTitle: 'Distributors & Zones tab mein Search & Action Buttons dekhein',
        tap: { xPct: 82, yPct: 51, label: 'Pencil Rename & Sliders Rules' },
        caption: 'Har Zone card par Pencil se Zone Rename, Sliders se Rules, Map, Area Sheet, WhatsApp aur Edit milta hai.',
        durationSec: 9,
      },
      {
        id: 'ad-4-b',
        image: 'screens/25-admin-zone-rules-edit.png',
        stepTitle: 'Sliders Editor mein MOQ, Cycle Days, Alert ≤d & Owner set karein',
        tap: { xPct: 50, yPct: 68, label: 'Save Zone Rules (MOQ / Days / Alert)' },
        caption: 'Target MOQ packets (e.g. 6000), Validity Days (e.g. 90), Red Alert Days (15) aur Managed By update karein.',
        durationSec: 9,
      },
    ],
    voiceoverScript:
      'Lesson 4 Intermediate: Distributors and Zones tab mein aap Pincode, City, Zone ID ya Firm naam se kisi bhi zone ko filter kar sakte hain. Har card ke upar Pencil icon se Zone ka naam change hota hai, aur Sliders icon se aap us zone ka Target MOQ packets, Validity days, Red Alert din aur assigned Telecaller customize kar sakte hain.',
  },
  {
    id: 'ad-5-move-city',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 5 of 12 · Territory Shifting',
    title: '1-Click Move City (Zone A → Zone B)',
    subtitle: 'Kisi ek City ya Taluka ko bina zone delete kiye dusre Zone mein bhejein',
    proTip: 'Kisi bhi Zone mein kam se kam 1 City rehni chahiye; khali hone par poora merge Zone Studio se karein.',
    steps: [
      {
        id: 'ad-5-a',
        image: 'screens/12-admin-move-city.png',
        stepTitle: 'Zone Card mein City ke saamne Move ▾ dropdown dabayein',
        tap: { xPct: 75, yPct: 52, label: 'Move ▾ -> Select Target Zone' },
        caption: 'Inspector ya Studio mein jis city ko shift karna ho, uske saamne Move dropdown se target zone chunein.',
        durationSec: 9,
      },
      {
        id: 'ad-5-b',
        image: 'screens/06-inspector-zone.png',
        stepTitle: 'Population, Area km² aur Map Border auto-recalculate dekhein',
        tap: { xPct: 50, yPct: 44, label: 'Live Updated Population & Map' },
        caption: 'Move karte hi dono zones ki population, share % aur 3D map border turant recalculate ho jaate hain.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 5 Intermediate: Agar kisi Zone mein 6 cities hain aur aapko ek city Zone A se Zone B mein shift karni hai, toh Inspector mein us city ke saamne Move dropdown par click karein aur target zone select karein. Dono zones ki population, area aur map boundary turant update ho jayegi.',
  },
  {
    id: 'ad-6-zone-studio',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 6 of 12 · Zone Creation Studio',
    title: 'Zone Studio: Live Map & Audit',
    subtitle: '100% Coverage Audit, Missing City/Pin Add & New Empty Zone Creation',
    proTip: 'Zone Studio ke niche Save & Sync dabane par poore district ka atomically backup Google Sheets par jaata hai.',
    steps: [
      {
        id: 'ad-6-a',
        image: 'screens/13-admin-zone-studio.png',
        stepTitle: 'Zone Studio mein Live Voronoi Borders preview dekhein',
        tap: { xPct: 50, yPct: 42, label: 'Live Interactive Voronoi Borders' },
        caption: 'Overview ya Inspector se Zone Studio kholein — upar har zone ka live colored boundary aur stats dikhta hai.',
        durationSec: 9,
      },
      {
        id: 'ad-6-b',
        image: 'screens/33-admin-zone-studio-audit.png',
        stepTitle: 'Coverage Audit, Unassigned Areas, +Missing Pin & +New Empty Zone',
        tap: { xPct: 74, yPct: 54, label: 'Assign Unassigned / + Missing City' },
        caption: 'Coverage % check karein, bache hue Talukas Assign karein, +Missing City/Pin ya +New Empty Zone banayein.',
        durationSec: 9,
      },
      {
        id: 'ad-6-c',
        image: 'screens/33-admin-zone-studio-audit.png',
        stepTitle: 'Save & Sync Zones dabakar changes live lock karein',
        tap: { xPct: 46, yPct: 94, label: 'Save & Sync Zones' },
        caption: 'Sab verify hone ke baad neeche hare button Save & Sync par tap karke changes save karein.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 6 Intermediate: Zone Studio Admin ka sabse powerful workbench hai. Ismein aapko live Voronoi territory borders dikhte hain, saath mein Coverage Audit percentage batata hai ke koi village ya taluka chhoota toh nahi. Aap unassigned areas ko kisi bhi zone mein Assign kar sakte hain, Missing City ya Pincode jodd sakte hain, naya Empty Zone bana sakte hain aur Save and Sync se sab lock kar sakte hain.',
  },
  {
    id: 'ad-7-poster-excel',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 7 of 12 · Presentations & Exports',
    title: 'Mysuru Poster PNG & Master Excel',
    subtitle: 'Commercial Pitch Infographic + Formatted Zones Excel (.xlsx)',
    proTip: 'Poster mein Zone Colors pitch karne ke liye aur Live Status Colors internal review ke liye best hai.',
    steps: [
      {
        id: 'ad-7-a',
        image: 'screens/14-admin-mysuru-poster.png',
        stepTitle: 'Zone Colors vs Live Status Colors switch karke Poster PNG lein',
        tap: { xPct: 24, yPct: 42, label: 'Download Poster PNG / Print' },
        caption: 'Mysuru-Style Poster par Pop, Area km², Cities/Villages count aur GAZI WELLNESS PVT LTD footer ke saath PNG banta hai.',
        durationSec: 9,
      },
      {
        id: 'ad-7-b',
        image: 'screens/10-admin-overview.png',
        stepTitle: 'Overview par Excel (.xlsx) button se Formatted Zones Sheet lein',
        tap: { xPct: 68, yPct: 24, label: 'Download Formatted Excel (.xlsx)' },
        caption: 'Excel (.xlsx) dabane par styled GAZI WELLNESS header, frozen headings, auto-widths aur =SUM() totals milte hain.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 7 Intermediate: Mysuru-Style Map Poster button se poore District ka commercial infographic PNG banta hai jismein Zone Colors ya Live Status Colors chune ja sakte hain, aur population, area aur villages count clear likha hota hai. Overview ke upar Excel button se poore zones ki properly formatted Excel sheet with SUM totals download hoti hai.',
  },
  {
    id: 'ad-8-appoint-multizone',
    level: 'ADVANCED',
    stepLabel: 'Lesson 8 of 12 · Dealer Onboarding',
    title: 'Appoint, PAN & Multi-Zone',
    subtitle: 'Optional PAN Card & Ek Hi Baar mein Multiple Zones Activate Karein',
    proTip: 'Multi-Zone tick karne par Packets per Zone × Selected Zones automatically calculate hota hai.',
    steps: [
      {
        id: 'ad-8-a',
        image: 'screens/26-admin-dist-appoint-modal.png',
        stepTitle: 'Firm, Owner, PAN Card (Optional) & GST bharein',
        tap: { xPct: 50, yPct: 33, label: 'Optional PAN Card (No Phone Field)' },
        caption: 'Appoint form mein Mobile field hata diya gaya hai; ab Optional PAN Card aur GST number enter kar sakte hain.',
        durationSec: 9,
      },
      {
        id: 'ad-8-b',
        image: 'screens/26-admin-dist-appoint-modal.png',
        stepTitle: 'Assign Multiple Zones Together par extra zones tick karein',
        tap: { xPct: 50, yPct: 87, label: 'Tick Multiple Zones + Nearby Districts' },
        caption: 'Usi district ke extra zones (ya Nearby Districts) par tick karein — ek Save mein saare zones GREEN ho jayenge.',
        durationSec: 9,
      },
      {
        id: 'ad-8-c',
        image: 'screens/15-admin-appoint-multizone.png',
        stepTitle: 'Quick Add Distributor se kahin se bhi Search karke Appoint karein',
        tap: { xPct: 50, yPct: 32, label: 'Quick Add City/PIN Lookup' },
        caption: 'Top Quick Add button se City/Pincode search karke turant single ya multi-zone dealer appoint karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 8 Advanced: Naya dealer appoint karne ke liye Appoint ya Quick Add kholein. Yahan Firm aur Owner naam ke saath optional PAN Card aur GST field hai — mobile number hata diya gaya hai. Agar ek party ko multiple zones dene hain, toh niche Assign Multiple Zones Together mein extra zones tick karein aur Save kar dein — saare zones ek saath Green ho jayenge.',
  },
  {
    id: 'ad-9-combined-cert',
    level: 'ADVANCED',
    stepLabel: 'Lesson 9 of 12 · Multi-Zone Certificates',
    title: 'Combined Territory Certificates',
    subtitle: 'All N Zones Combined Sheet & High-Res Official PNG Download',
    proTip: 'Combined view mein saare allotted zones ki total population aur combined cities/villages ek certificate mein aati hai.',
    steps: [
      {
        id: 'ad-9-a',
        image: 'screens/07-area-certificate-details.png',
        stepTitle: 'All N Zones Combined vs Single Zone Switcher check karein',
        tap: { xPct: 50, yPct: 16, label: 'All N Zones Combined Switcher' },
        caption: 'Multi-zone dealer ka Area Sheet kholte hi upar Combined switcher milta hai jo saare allotted zones ko jodta hai.',
        durationSec: 8,
      },
      {
        id: 'ad-9-b',
        image: 'screens/08-area-certificate-png.png',
        stepTitle: 'Official Combined Certificate PNG download & WhatsApp karein',
        tap: { xPct: 24, yPct: 30, label: 'Download High-Res Certificate PNG' },
        caption: 'Certificate Map par saare allotted zones highlight hote hain — GAZI WELLNESS seal ke saath PNG download karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 9 Advanced: Multiple zones assign karte hi Territory Certificate automatic saare zones ko mila kar khulta hai. Upar switcher se aap All Zones Combined ya kisi single zone ko dekh sakte hain, aur Tab 2 se GAZI WELLNESS PVT LTD ke official seal wala Combined Certificate PNG download kar sakte hain.',
  },
  {
    id: 'ad-10-reorder-profile',
    level: 'ADVANCED',
    stepLabel: 'Lesson 10 of 12 · Renewals & Lapses',
    title: 'Renew / Reorder vs Edit vs Remove',
    subtitle: 'Extend Validity Dates, Profile-Only Edits & Lapsed History',
    proTip: 'Sirf Firm naam ya PAN theek karna ho toh Edit Profile Only chunein taaki order history aur dates intact rahein.',
    steps: [
      {
        id: 'ad-10-a',
        image: 'screens/27-admin-dist-reorder-profile.png',
        stepTitle: 'Repeat Order aane par Renew / Reorder + Extend End Date chunein',
        tap: { xPct: 68, yPct: 24, label: 'Renew / Reorder vs Edit Profile Only' },
        caption: 'Repeat order par Extend from existing End Date tick karein taaki bache hue din waste na hon; zone wapas GREEN hoga.',
        durationSec: 9,
      },
      {
        id: 'ad-10-b',
        image: 'screens/32-admin-dist-zones-tab.png',
        stepTitle: 'Edit (Profile) ya Trash (Remove / Lapse) ka sahi istemal karein',
        tap: { xPct: 88, yPct: 72, label: 'Edit Profile / Remove to Expired' },
        caption: 'Edit button sirf Firm/PAN badalta hai. Trash icon dabane par dealer Expired history mein chala jaata hai aur zone Blue (Available) hota hai.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 10 Advanced: Jab kisi active dealer ka repeat order aaye, toh Renew Reorder chunein aur Extend from existing End Date tick kar dein taaki naye 90 din purani expiry ke baad se joodein. Agar sirf Firm name ya PAN sudhaarna ho toh Edit Profile Only chunein. Aur agar party order repeat na kare toh Trash button se remove karein — zone Available ho jayega aur purani party Expired report mein save rahegi.',
  },
  {
    id: 'ad-11-orders-ledger',
    level: 'ADVANCED',
    stepLabel: 'Lesson 11 of 12 · Orders Management',
    title: 'Orders Ledger, Filters & Excel',
    subtitle: 'Manual Order CRUD, Period/State Filters, Dispatch & Orders .xlsx',
    proTip: 'Status badge par tap karne se har order Confirmed -> Dispatched -> Delivered cycle hota hai.',
    steps: [
      {
        id: 'ad-11-a',
        image: 'screens/28-admin-log-order-modal.png',
        stepTitle: '+ Log / Add Order se manual order & LR/Dispatch Ref daalein',
        tap: { xPct: 24, yPct: 78, label: '+ Log / Add Order' },
        caption: 'Orders Ledger mein + Log/Add Order dabayein; New ya Renewal type, Packets, Dates, Dispatch Ref aur Notes save karein.',
        durationSec: 8,
      },
      {
        id: 'ad-11-b',
        image: 'screens/35-admin-orders-filters.png',
        stepTitle: 'Period (Month / Range), State, Telecaller & Status filter lagayein',
        tap: { xPct: 58, yPct: 68, label: 'Period & Multi-Filter Bar' },
        caption: 'This Month, Last Month ya Custom Date Range chunein aur Export Orders Excel (.xlsx) se styled report download karein.',
        durationSec: 8,
      },
      {
        id: 'ad-11-c',
        image: 'screens/16-admin-orders-ledger.png',
        stepTitle: 'Confirmed -> Dispatched -> Delivered status update & Edit/Delete',
        tap: { xPct: 24, yPct: 48, label: '1-Tap Dispatch Status Cycle' },
        caption: 'Order card par status badge dabakar dispatch update karein, ya Pencil/Trash se kisi bhi order ko edit/delete karein.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 11 Advanced: Orders Ledger tab mein har order ka poora hisaab rehta hai. Log Add Order se aap manual order aur transport LR ya Invoice reference daal sakte hain. Filter bar se This Month, Last Month ya Custom Date Range aur State/Telecaller filter lagakar Export Orders Excel button se GAZI WELLNESS header aur SUM packets total ke saath formatted Excel sheet download karein.',
  },
  {
    id: 'ad-12-expiry-salary',
    level: 'ADVANCED',
    stepLabel: 'Lesson 12 of 12 · Expiry & Payroll Excel',
    title: 'Current/Expired & Salary Excel',
    subtitle: 'Re-Appoint Expired Dealers & Exact Employee Salary (.xlsx) Sheet',
    proTip: 'Salary Excel mein Emp ID, Phone, Base Salary, New Zone Bonus, Repeat Bonus, Packet Commission aur =SUM() sab included rehta hai.',
    steps: [
      {
        id: 'ad-12-a',
        image: 'screens/17-admin-expiry-report.png',
        stepTitle: 'Current Active vs Expired / Lapsed filter & 1-Click Re-Appoint',
        tap: { xPct: 68, yPct: 42, label: 'Current vs Expired + Re-Appoint' },
        caption: 'Expired dealers ko turant Re-Appoint karein ya Export Distributors Excel (.xlsx) se audit sheet download karein.',
        durationSec: 8,
      },
      {
        id: 'ad-12-b',
        image: 'screens/30-admin-salary-expanded.png',
        stepTitle: 'Salary Formula (Base + New Zone + Repeat + Per 1k Pkts) set karein',
        tap: { xPct: 50, yPct: 58, label: 'Live Payroll Formula Calculator' },
        caption: 'Fixed Base Salary, New Zone bonus, Repeat bonus aur Per 1,000 Packets rate daalte hi har staff ka payout live calculate hota hai.',
        durationSec: 8,
      },
      {
        id: 'ad-12-c',
        image: 'screens/18-admin-salary-report.png',
        stepTitle: 'Export Employee Salary Excel (.xlsx) with Full Breakdown',
        tap: { xPct: 45, yPct: 42, label: 'Export Employee Salary Excel (.xlsx)' },
        caption: 'Ek click mein Emp ID, Mobile, Bonus breakup aur Total Payout =SUM() ke saath formatted Payroll Excel (.xlsx) download karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 12 Advanced: Current vs Expired tab mein active aur expired parties alag dikhti hain jahan se turant Re-Appoint aur Excel export ho jaata hai. Month end par Telecaller Performance Salary tab mein Base Salary, New Zone bonus, Repeat bonus aur per thousand packets rate daal kar Export Employee Salary Excel button dabayein — aapko Emp ID, Phone, har bonus ka breakup aur SUM totals ke saath properly formatted Payroll Excel sheet mil jayegi. Shukriya!',
  },
];

// =====================================================================
// MODULE 3: SUPER ADMIN SECURITY, STAFF & CLOUD (9 DETAILED LESSONS)
// =====================================================================
export const SUPERADMIN_INTRO_BULLETS = [
  'BASIC: Master Access, All Admin Controls & Company Audits',
  'INTERMEDIATE: Team Accounts CRUD & Staff Excel Directory',
  'ADVANCED: Zero-Trust Device Whitelist (Approve & Revoke)',
  'ADVANCED: Google Sheets Live Sync, Push & Clean Test Reset',
] as const;

export const SUPERADMIN_OUTRO_BULLETS = [
  '1. Export Staff, Zones, Orders & Salary Excel (.xlsx) regularly',
  '2. Verify every Device ID before tapping Approve in Whitelist',
  '3. Revoke lost phones or ex-employees immediately in 1 tap',
  '4. Sync Now / Push Starter Zones & only Reset for fresh tests',
] as const;

export const SUPERADMIN_SCENES: readonly TrainingSceneDef[] = [
  {
    id: 'sa-1-master-access',
    level: 'BASIC',
    stepLabel: 'Lesson 1 of 9 · Master Control',
    title: 'Super Admin Master Access',
    subtitle: 'All Map & Admin Features + Exclusive Team, Devices & Sheet Tab',
    proTip: 'Team, Devices & Sheet tab sirf Super Admin login par hi khulta hai — Admin ya Telecaller ise nahi dekh sakte.',
    steps: [
      {
        id: 'sa-1-a',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Super Admin credentials (`superadmin`) se sign in karein',
        tap: { xPct: 50, yPct: 68, label: 'Master Super Admin Login' },
        caption: 'Super Admin login par aapka master device automatically verified rehta hai aur poora system unlock hota hai.',
        durationSec: 8,
      },
      {
        id: 'sa-1-b',
        image: 'screens/10-admin-overview.png',
        stepTitle: 'Saare Admin Tabs + Exclusive Team, Devices & Sheet Tab',
        tap: { xPct: 30, yPct: 72, label: 'Exclusive Super Admin Tab' },
        caption: 'Super Admin ke paas Map, Studio, Appoint, Orders, Salary ke saath aakhri Security & Cloud tab bhi rehta hai.',
        durationSec: 9,
      },
    ],
    voiceoverScript:
      'Assalamu Alaikum! Super Admin Lesson 1 Basic: Super Admin is poore software ka master control hai. Aapko Map, Zone Studio, Distributor Appoint, Orders aur Salary ke saare Admin features milte hain, aur unke saath Manage mein ek exclusive tab — Team, Devices and Sheet — sirf Super Admin login par hi dikhta hai.',
  },
  {
    id: 'sa-2-company-excel-audit',
    level: 'BASIC',
    stepLabel: 'Lesson 2 of 9 · Executive Audits',
    title: 'Company KPIs & Excel Reports Audit',
    subtitle: 'Overview KPIs, Zones Master, Orders & Monthly Payroll .xlsx Sheets',
    proTip: 'Har Excel (.xlsx) download GAZI WELLNESS PVT LTD banner, frozen headings aur live =SUM() formulas ke saath aata hai.',
    steps: [
      {
        id: 'sa-2-a',
        image: 'screens/10-admin-overview.png',
        stepTitle: 'All-India Red/Orange/Open/Green KPIs & Zones Excel (.xlsx)',
        tap: { xPct: 68, yPct: 24, label: 'Export Master Zones Excel (.xlsx)' },
        caption: 'Overview par poore India ka live status aur top Excel (.xlsx) button se sabhi zones ki master sheet lein.',
        durationSec: 8,
      },
      {
        id: 'sa-2-b',
        image: 'screens/35-admin-orders-filters.png',
        stepTitle: 'Orders Ledger mein Monthly Dispatch & Packets Excel audit karein',
        tap: { xPct: 68, yPct: 35, label: 'Export Orders Excel (.xlsx)' },
        caption: 'Period aur State filter lagakar kisi bhi mahine ke confirmed/delivered orders aur packets ki Excel sheet check karein.',
        durationSec: 8,
      },
      {
        id: 'sa-2-c',
        image: 'screens/18-admin-salary-report.png',
        stepTitle: 'Month-End Employee Salary & Bonus Excel (.xlsx) approve karein',
        tap: { xPct: 45, yPct: 42, label: 'Export Employee Salary Excel (.xlsx)' },
        caption: 'Telecaller Performance tab se sabhi employees ki exact salary, bonus breakup aur =SUM() totals sheet download karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 2 Basic: Super Admin Overview se poore India ke Red alerts, Orange, Available, Green zones aur Active Packets monitor kar sakte hain. Saath hi Overview se Master Zones Excel, Orders Ledger se Orders Excel, aur Performance tab se Emp ID aur full bonus breakup wali Employee Salary Excel sheet ek click mein download hoti hai.',
  },
  {
    id: 'sa-3-edit-team',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 3 of 9 · Staff Lifecycle',
    title: 'Edit Team, Password & Disable',
    subtitle: 'Existing Admin/Telecaller ka Role, Phone, Password & Access Update',
    proTip: 'Agar kisi employee ko temporarily suspend karna ho toh Active Account checkbox uncheck karke Save User dabayein.',
    steps: [
      {
        id: 'sa-3-a',
        image: 'screens/19-superadmin-team-devices.png',
        stepTitle: 'Team Accounts list mein kisi bhi employee ka Pencil icon dabayein',
        tap: { xPct: 84, yPct: 80, label: 'Edit Existing Employee' },
        caption: 'Team Accounts card mein har user ke saamne Role badge aur Edit (Pencil) button milta hai.',
        durationSec: 8,
      },
      {
        id: 'sa-3-b',
        image: 'screens/37-superadmin-edit-user.png',
        stepTitle: 'Name, Phone, New Password (Eye), Role & Active Status Save karein',
        tap: { xPct: 76, yPct: 48, label: 'Update Fields & Save User' },
        caption: 'Password bhulne par New Password (Eye icon se check) daalein, Role badlein ya Active Account toggle karke Save User karein.',
        durationSec: 10,
      },
    ],
    voiceoverScript:
      'Lesson 3 Intermediate: Team Accounts card mein aap kisi bhi existing Admin ya Telecaller ke saamne Pencil button dabakar edit mode khol sakte hain. Yahan aap unka naam, phone number, naya password — Eye icon se check karte hue — ya role update kar sakte hain, aur Active Account uncheck karke kisi ka bhi login turant disable kar sakte hain.',
  },
  {
    id: 'sa-4-add-staff-excel',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 4 of 9 · Hiring & Staff Sheet',
    title: 'Add New Staff & Staff Directory .xlsx',
    subtitle: 'Naye Admin/Telecaller Banayein & Full Employee Directory Excel Lein',
    proTip: 'Export Staff Excel (.xlsx) mein har employee ka Emp ID, Phone, Assigned Districts, Zones aur Approved Devices count aata hai.',
    steps: [
      {
        id: 'sa-4-a',
        image: 'screens/36-superadmin-add-user.png',
        stepTitle: 'Full Name, Username, Password (Eye) & Role select karein',
        tap: { xPct: 50, yPct: 85, label: 'Create Team Account' },
        caption: 'Telecaller (View-Only) ya Admin (Full Operations) role chunein aur Create Team Account par tap karein.',
        durationSec: 9,
      },
      {
        id: 'sa-4-b',
        image: 'screens/19-superadmin-team-devices.png',
        stepTitle: 'Export Staff Excel (.xlsx) se Master Employee Sheet download karein',
        tap: { xPct: 45, yPct: 74, label: 'Export Staff Excel (.xlsx)' },
        caption: 'Team Accounts header par green Export Staff Excel button se Emp ID, Phone aur Territory summary sheet download karein.',
        durationSec: 9,
      },
    ],
    voiceoverScript:
      'Lesson 4 Intermediate: Naya staff add karne ke liye Add Admin or Telecaller card mein Full Name, Username aur Password daalein, Role mein Telecaller View-Only ya Admin chunein aur Create Team Account dabayein. Team Accounts ke upar Export Staff Excel button se aapko poore staff ki Emp ID, mobile number, assigned districts aur active zones ki formatted Excel directory mil jaati hai.',
  },
  {
    id: 'sa-5-planner-territory',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 5 of 9 · Territory Governance',
    title: 'Bulk District Allotment & Zone Audit',
    subtitle: 'Planner & Team se Telecallers ko Districts & Zones Allot Karein',
    proTip: 'Naya Telecaller banane ke turant baad Planner & Team mein jakar uske 10–20 Districts tick kar dein.',
    steps: [
      {
        id: 'sa-5-a',
        image: 'screens/29-admin-planner-assign.png',
        stepTitle: 'Planner & Team mein Telecaller chun kar 10–20 Districts tick karein',
        tap: { xPct: 50, yPct: 68, label: 'Bulk District Assignment' },
        caption: 'State filter lagakar multiple districts ek saath tick karein aur Telecaller ko assign kar dein.',
        durationSec: 8,
      },
      {
        id: 'sa-5-b',
        image: 'screens/34-admin-planner-division.png',
        stepTitle: 'District Zone Division (10k–10L+) check aur re-balance karein',
        tap: { xPct: 50, yPct: 54, label: 'Inspect & Re-Divide Zones' },
        caption: 'Zaroorat padne par Super Admin yahin se kisi bhi district ke zones ko 10k se 10L+ targets par divide kar sakte hain.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 5 Intermediate: Naya Telecaller account banane ke baad Planner and Team tab mein jakar aap ek saath 10 se 20 districts uske naam allot kar sakte hain, aur yahin se kisi bhi district ka 10k se 10L+ zone division control kar sakte hain.',
  },
  {
    id: 'sa-6-zero-trust-concept',
    level: 'ADVANCED',
    stepLabel: 'Lesson 6 of 9 · Zero-Trust Security',
    title: 'Device ID & Zero-Trust Protection',
    subtitle: 'Har Mobile/Laptop Login ke liye Device Whitelist Approval Kyun Zaroori Hai',
    proTip: 'Bina Super Admin ke Approve kiye koi bhi staff apne naye phone ya ghar ke laptop se company data nahi khol sakta.',
    steps: [
      {
        id: 'sa-6-a',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Har browser/phone apna unique GAZI-XXXX-XXXX Device ID banata hai',
        tap: { xPct: 50, yPct: 33, label: 'Unique Device ID Fingerprint' },
        caption: 'Jab staff pehli baar login karta hai, screen par uska Device ID dikhta hai aur request Pending mein aati hai.',
        durationSec: 8,
      },
      {
        id: 'sa-6-b',
        image: 'screens/38-superadmin-device-pending.png',
        stepTitle: 'Approved & Pending Devices mein Yours: GAZI-... badge dekhein',
        tap: { xPct: 32, yPct: 40, label: 'Yours: Master Device Badge' },
        caption: 'Aapka apna Super Admin device hamesha This Device mark ke saath protected rehta hai; Refresh se naye requests aate hain.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 6 Advanced: GAZI WELLNESS ka software Zero-Trust Device Security par chalta hai. Jab bhi koi employee naye phone ya laptop se login karta hai, uske screen par ek unique GAZI Device ID banti hai aur Super Admin ke Approved and Pending Devices panel mein Pending request aa jaati hai.',
  },
  {
    id: 'sa-7-approve-revoke',
    level: 'ADVANCED',
    stepLabel: 'Lesson 7 of 9 · Approve & Instant Revoke',
    title: 'Device Approve & Instant Revoke',
    subtitle: 'Pending Request 1-Tap Approve & Lost/Ex-Staff Device Turant Lockout',
    proTip: 'Revoke button dabate hi us device se agle sync par session band ho jaata hai — company data leak zero!',
    steps: [
      {
        id: 'sa-7-a',
        image: 'screens/38-superadmin-device-pending.png',
        stepTitle: 'Pending Device ID match karke green ✓ Approve button dabayein',
        tap: { xPct: 75, yPct: 49, label: '✓ Approve Pending Device' },
        caption: 'Employee se call/WhatsApp par Device ID confirm karein aur Pending card par ✓ Approve dabate hi login khul jayega.',
        durationSec: 9,
      },
      {
        id: 'sa-7-b',
        image: 'screens/38-superadmin-device-pending.png',
        stepTitle: 'Refresh se live sync check & phone gum/resign par Revoke karein',
        tap: { xPct: 52, yPct: 40, label: 'Refresh Requests / Revoke Access' },
        caption: 'Refresh dabakar naye device requests dekhein; kisi employee ke leave karne ya phone chori hone par turant Revoke karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 7 Advanced: Pending list mein employee ka naam aur GAZI Device ID match karke green Approve button dabayein — agle hi second uska login active ho jayega. Agar kisi staff ka phone gum ho jaye ya woh job chhod de, toh uske device ke saamne Revoke button dabakar aap turant access lock kar sakte hain.',
  },
  {
    id: 'sa-8-sheets-sync',
    level: 'ADVANCED',
    stepLabel: 'Lesson 8 of 9 · Google Sheets Cloud',
    title: 'Google Sheets Sync & Starter Push',
    subtitle: 'Apps Script Web App URL, Sync Now & Push Starter Zones Backup',
    proTip: 'Sabhi Admins aur Telecallers ka data ek hi Google Sheet Web App URL se real-time sync rehta hai.',
    steps: [
      {
        id: 'sa-8-a',
        image: 'screens/39-superadmin-sheets-sync.png',
        stepTitle: 'Google Apps Script Web App URL check ya update karein',
        tap: { xPct: 50, yPct: 70, label: 'Google Sheets Web App URL' },
        caption: 'Google Sheets Backend Sync card mein apna deployed `/exec` Apps Script URL paste rehta hai.',
        durationSec: 7,
      },
      {
        id: 'sa-8-b',
        image: 'screens/39-superadmin-sheets-sync.png',
        stepTitle: 'Sync Now (Pull) & Push Starter Zones (Upload) ka fark samjhein',
        tap: { xPct: 30, yPct: 76, label: 'Sync Now vs Push Starter Zones' },
        caption: 'Sync Now Google Sheet se latest orders/zones/devices laata hai; Push Starter Zones local demo zones ko cloud par upload karta hai.',
        durationSec: 9,
      },
    ],
    voiceoverScript:
      'Lesson 8 Advanced: Google Sheets Backend Sync panel mein aapka deployed Apps Script Web App URL save rehta hai. Sync Now button dabane par Google Sheet se saare zones, orders, team accounts aur device requests real-time pull ho jaate hain, aur Push Starter Zones local dataset ko cloud sheet par upload kar deta hai.',
  },
  {
    id: 'sa-9-clean-reset',
    level: 'ADVANCED',
    stepLabel: 'Lesson 9 of 9 · Safe Clean Reset',
    title: 'Safe Fresh Reset & Testing Recovery',
    subtitle: 'Purana Test Data Saaf Karein Bina Approved Devices Khoye',
    proTip: 'Reset All Data sirf zones, orders aur assignments reset karta hai — aapke Approved Devices aur Team Accounts safe rehte hain!',
    steps: [
      {
        id: 'sa-9-a',
        image: 'screens/39-superadmin-sheets-sync.png',
        stepTitle: 'Reset All Data & Load Fresh Test Dataset ka sahi waqt',
        tap: { xPct: 50, yPct: 89, label: 'Reset All Data & Load Fresh Dataset' },
        caption: 'Testing complete hone par fresh demo data (Green/Orange/Red/Available/Plain) load karne ke liye yeh button dabayein.',
        durationSec: 9,
      },
      {
        id: 'sa-9-b',
        image: 'screens/10-admin-overview.png',
        stepTitle: 'Reset ke baad Overview par clean KPIs & Sync verify karein',
        tap: { xPct: 50, yPct: 40, label: 'Verify Clean KPIs After Reset' },
        caption: 'Reset hote hi Overview par saaf test dataset aur green/orange/red/available counts ready milte hain.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 9 Advanced: Testing ke baad agar aapko purana dummy data saaf karke bilkul fresh shuruat karni ho, toh Reset All Data and Load Fresh Test Dataset button dabayein. Yeh aapke approved devices ko bina delete kiye saaf starter dataset load kar deta hai. Apna Super Admin password aur device whitelist hamesha secure rakhein. Shukriya!',
  },
];
