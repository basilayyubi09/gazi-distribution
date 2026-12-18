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
  'BASIC: 5 Color Rules, Villages ON/OFF & Map Filters',
  'INTERMEDIATE: 5-Level Drilldown & Call-Desk Search',
  'ADVANCED: Area Certificate, Empty Zones & Performance',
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
        durationSec: 6,
      },
      {
        id: 'tc-1-b',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Eye icon dabakar Password verify karein',
        tap: { xPct: 81, yPct: 58, label: 'Tap Eye Icon (Show/Hide)' },
        caption: 'Typing mistake check karne ke liye Eye button se password dekh sakte hain.',
        durationSec: 5,
      },
      {
        id: 'tc-1-c',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Device ID copy karke Approve karwayein',
        tap: { xPct: 50, yPct: 33, label: 'Share Device ID & Sign In' },
        caption: 'Naya phone hone par Device ID Super Admin se Approve karwayein, phir Sign In dabayein.',
        durationSec: 7,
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
        durationSec: 8,
      },
      {
        id: 'tc-2-b',
        image: 'screens/20-map-themes-villages.png',
        stepTitle: '3 Map Styles (Satellite/Night/Streets) + Villages ON/OFF',
        tap: { xPct: 90, yPct: 81, label: 'Villages ON/OFF & Map Style' },
        caption: 'Right side switcher se 3D Satellite, Night ya Streets map badlein aur Google Roads/Villages ON karein.',
        durationSec: 7,
      },
      {
        id: 'tc-2-c',
        image: 'screens/21-map-status-filter.png',
        stepTitle: 'Flame icon se High-Pop Untapped Districts dekhein',
        tap: { xPct: 74, yPct: 93, label: 'Untapped Market Flame' },
        caption: 'Flame icon dabane par 15 Lakh+ population wale khaali districts Yellow mein chamakte hain.',
        durationSec: 7,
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
        durationSec: 7,
      },
      {
        id: 'tc-3-b',
        image: 'screens/04-map-district-nashik.png',
        stepTitle: 'District ke andar Zones, Talukas & Top Telecaller Badge',
        tap: { xPct: 22, yPct: 22, label: 'District Telecaller Badge' },
        caption: 'District view mein saare Zones colors, Talukas strip aur upar District Telecaller pill show hoti hai.',
        durationSec: 7,
      },
      {
        id: 'tc-3-c',
        image: 'screens/22-map-pincode-villages.png',
        stepTitle: 'Taluka/Pincode par tap karke saare Villages dekhein',
        tap: { xPct: 50, yPct: 68, label: 'All Pincodes & Villages List' },
        caption: 'Kisi bhi Taluka ya Pincode dot par tap karne se uske saare gaon Details drawer mein khul jaate hain.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 3 Basic: Kisi bhi State par click karte hi saare Districts aur unke upar assigned Telecaller ka full naam dikh jaata hai. District ke andar click karne par saare Zones, Talukas aur Pincodes khul jaate hain. Kisi bhi Pincode dot par click karke aap uske andar ke saare villages dekh sakte hain.',
  },
  {
    id: 'tc-4-calldesk',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 4 of 8 · Call-Desk Workflow',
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
        durationSec: 6,
      },
      {
        id: 'tc-4-b',
        image: 'screens/05-search-malegaon.png',
        stepTitle: 'Top Search Icon se City / Pincode search karein',
        tap: { xPct: 48, yPct: 26, label: 'Type Malegaon or 423203' },
        caption: 'Caller bolein Malegaon ya 423203 — Search bar mein likhte hi instant Zone aur Status dikh jayega.',
        durationSec: 8,
      },
      {
        id: 'tc-4-c',
        image: 'screens/06-inspector-zone.png',
        stepTitle: 'Zone Card par Owner, PAN, Days Left & WhatsApp dekhein',
        tap: { xPct: 50, yPct: 76, label: 'Validity Progress & WhatsApp' },
        caption: 'Inspector mein distributor firm, PAN, ordered packets, validity bar aur 1-tap WhatsApp reminder milta hai.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 4 Intermediate: Sabse pehle My Zones filter se aap apne assigned Districts dekh sakte hain. Jab kisi customer ka call aaye — jaise Malegaon ya 423203 — upar Search icon dabakar naam ya pincode likhein. Click karte hi turant Zone card khul jayega jismein aap check kar sakte hain ke zone booked hai ya available, kitne din validity bachi hai, aur ek tap mein WhatsApp reminder bhej sakte hain.',
  },
  {
    id: 'tc-5-certificate',
    level: 'ADVANCED',
    stepLabel: 'Lesson 5 of 8 · Territory Proof',
    title: 'Area Sheet, Verify & Certificate PNG',
    subtitle: 'Spoken Script, Excluded Areas, Verify Village & Official PNG',
    proTip: 'Verify box mein koi bhi gaon ya pincode daal kar party ko 100% pakka jawaab dein.',
    steps: [
      {
        id: 'tc-5-a',
        image: 'screens/07-area-certificate-details.png',
        stepTitle: 'Call-Desk Spoken Script & Master Pincodes copy karein',
        tap: { xPct: 50, yPct: 48, label: 'Spoken Script & Pincodes' },
        caption: 'Area Sheet par ready-made Call Script aur Copy Only Pincodes + Copy Full List buttons milte hain.',
        durationSec: 8,
      },
      {
        id: 'tc-5-b',
        image: 'screens/07-area-certificate-details.png',
        stepTitle: 'Verify Village / Pincode Box mein inclusion check karein',
        tap: { xPct: 50, yPct: 86, label: 'Verify Village / Pincode Falls Inside' },
        caption: 'Neeche Verify box mein gaon ya pincode likhein — YES INCLUDED ya kis dusre zone mein hai turant batayega.',
        durationSec: 7,
      },
      {
        id: 'tc-5-c',
        image: 'screens/08-area-certificate-png.png',
        stepTitle: 'Territory Certificate PNG download & WhatsApp share karein',
        tap: { xPct: 24, yPct: 30, label: 'Download PNG / Send WhatsApp' },
        caption: 'Tab 2 par official Emerald-Gold Certificate PNG (Multi-Zone ho toh combined!) download karke bhejein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 5 Advanced: Area Certificate kholne par aapko ready-made Call Script milti hai jisse aap party ko exact cities, pincodes, villages aur population padh kar suna sakte hain. Neeche Verify box mein kisi bhi gaon ka naam daal kar confirm kar sakte hain ke woh is zone mein aata hai ya nahi. Phir Tab 2 se Official Territory Certificate PNG download karke party ko WhatsApp kar dein.',
  },
  {
    id: 'tc-6-performance',
    level: 'ADVANCED',
    stepLabel: 'Lesson 6 of 8 · Targets & Salary',
    title: 'My Performance & Empty Zones',
    subtitle: 'Monthly Orders, Repeat Renewals, Packets & Open Territories',
    proTip: 'Empty / Open Zones expand karke Map ya WhatsApp Pitch button se naye dealers close karein.',
    steps: [
      {
        id: 'tc-6-a',
        image: 'screens/09-telecaller-performance.png',
        stepTitle: 'Manage dabakar My Performance & Period filter lagayein',
        tap: { xPct: 52, yPct: 92, label: 'This Month / Last Month / Range' },
        caption: 'Manage par click karte hi Telecaller ko seedha apna Performance Dashboard aur Date Filter dikhta hai.',
        durationSec: 8,
      },
      {
        id: 'tc-6-b',
        image: 'screens/30-admin-salary-expanded.png',
        stepTitle: 'Monthly Orders, Packets Sold & Est. Salary Bonus dekhein',
        tap: { xPct: 30, yPct: 84, label: 'Monthly Payout & Packets' },
        caption: 'Apne New Appointments, Repeat Orders, total packets aur estimated salary payout live track karein.',
        durationSec: 8,
      },
      {
        id: 'tc-6-c',
        image: 'screens/30-admin-salary-expanded.png',
        stepTitle: 'Empty / Open Zones ▾ kholkar vacant zones pitch karein',
        tap: { xPct: 75, yPct: 92, label: 'Expand Empty Zones & Pitch' },
        caption: 'Empty/Open Zones box tap karein — aapke saare khaali zones Map aur WhatsApp Pitch link ke saath khulenge.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 6 Advanced: Upar Manage par tap karte hi Telecaller ko My Performance and Empty Zones khulta hai. Yahan This Month, Last Month ya kisi bhi date range mein aap apne New Appointments, Repeat Orders, total packets aur monthly bonus dekh sakte hain. Empty Open Zones par click karne par aapke saare khaali zones ki list aur WhatsApp Pitch buttons mil jaate hain.',
  },
  {
    id: 'tc-7-orders-expiry',
    level: 'ADVANCED',
    stepLabel: 'Lesson 7 of 8 · Tracking & Rules',
    title: 'Orders Ledger & Expiry Follow-Up',
    subtitle: 'Dispatch status track karein aur purani expired parties renew karein',
    proTip: 'Telecaller View-Only hota hai — naye distributor ki final entry aur edits Admin karta hai.',
    steps: [
      {
        id: 'tc-7-a',
        image: 'screens/16-admin-orders-ledger.png',
        stepTitle: 'Orders Ledger mein Confirmed / Dispatched / Delivered dekhein',
        tap: { xPct: 24, yPct: 48, label: 'Orders Status & LR Reference' },
        caption: 'Orders Ledger mein apne har order ki date, packets aur dispatch/transport status check karein.',
        durationSec: 7,
      },
      {
        id: 'tc-7-b',
        image: 'screens/17-admin-expiry-report.png',
        stepTitle: 'Current vs Expired tab se lapsed distributors ko call karein',
        tap: { xPct: 72, yPct: 42, label: 'Expired / Lapsed Parties Filter' },
        caption: 'Expired/Lapsed filter par tap karke purane inactive distributors ko wapas active karne ke liye follow-up karein.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 7 Advanced: Orders Ledger mein aap apne har order ka live status — Confirmed, Dispatched ya Delivered — track kar sakte hain. Current vs Expired tab mein purane lapsed distributors dikhte hain jinhe aap dobara renew karne ke liye call kar sakte hain. Yaad rakhein, Telecaller View-Only role hai; naya distributor add ya edit Admin karega.',
  },
];

// =====================================================================
// MODULE 2: ADMIN TRAINING (BASIC -> INTERMEDIATE -> ADVANCED)
// =====================================================================
export const ADMIN_INTRO_BULLETS = [
  'BASIC: KPIs Overview, District Map & Telecaller Assign',
  'INTERMEDIATE: 10k-10L Division, Move A->B, Studio & Poster',
  'ADVANCED: PAN/Multi-Zone Appoint & Combined Certificates',
  'ADVANCED: Orders Dispatch CRUD, Expiry & Salary Payroll',
] as const;

export const ADMIN_OUTRO_BULLETS = [
  '1. Assign entire Districts to Telecallers from Map or Planner',
  '2. Divide Zones cleanly (10k-10L) & Move Cities 1-click',
  '3. Appoint Multi-Zone Distributors & issue Combined Certs',
  '4. Track Dispatch, Re-Appoint Expired & Export Formatted Excel',
] as const;

export const ADMIN_SCENES: readonly TrainingSceneDef[] = [
  {
    id: 'ad-1-overview-assign',
    level: 'BASIC',
    stepLabel: 'Lesson 1 of 10 · Operations Overview',
    title: 'KPI Dashboard & Telecaller Assign',
    subtitle: 'Clickable KPIs aur Poora District Ek Telecaller ko Assign Karein',
    proTip: 'District assign karte hi Map par State/District labels mein Telecaller ka naam show hone lagta hai.',
    steps: [
      {
        id: 'ad-1-a',
        image: 'screens/10-admin-overview.png',
        stepTitle: 'Top KPI Cards par click karke instant filter lagayein',
        tap: { xPct: 26, yPct: 34, label: 'Clickable Red / Orange / Open Cards' },
        caption: 'Manage → Overview par 5 KPI Cards aur Active Zoned Districts table (Map/Studio/Poster shortcuts) milti hai.',
        durationSec: 7,
      },
      {
        id: 'ad-1-b',
        image: 'screens/04-map-district-nashik.png',
        stepTitle: 'Map Top Pill se 1-Click mein Poora District Assign Karein',
        tap: { xPct: 24, yPct: 22, label: 'District Telecaller Dropdown' },
        caption: 'Kisi bhi District mein jakar upar District Telecaller dropdown se poora District aur saare zones assign karein.',
        durationSec: 7,
      },
      {
        id: 'ad-1-c',
        image: 'screens/29-admin-planner-assign.png',
        stepTitle: 'Planner & Team mein ek saath 10–20 Districts assign karein',
        tap: { xPct: 50, yPct: 68, label: 'Bulk Multi-District Checkboxes' },
        caption: 'Planner & Team mein State chunein, multiple districts tick karein aur 1 click mein Telecaller ko allot karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Assalamu Alaikum! Admin Lesson 1 Basic: Manage ke Overview tab par aapko Red, Orange, Available, Green counts aur Active Packets dikhte hain. Kisi bhi Telecaller ko poora District assign karne ke 2 aasaan tareeke hain: Map ke andar upar District Telecaller pill se 1 click mein, ya Manage ke Planner and Team mein checkboxes se ek saath 10 se 20 districts assign kar sakte hain.',
  },
  {
    id: 'ad-2-zone-division',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 2 of 10 · Zone Engineering',
    title: '10k to 10L+ Smart Zone Division',
    subtitle: 'Taluka Mode (<= Talukas) vs Pincode/Village Micro-Split Mode',
    proTip: 'Pune jaise districts mein 14 se zyada zones (ya 10k-3L preset) chunne par Talukas auto-split ho jaati hain.',
    steps: [
      {
        id: 'ad-2-a',
        image: 'screens/11-admin-zone-division.png',
        stepTitle: 'Target Pop Presets (10k, 50k, 1L, 3L, 5L, 10L) chunein',
        tap: { xPct: 48, yPct: 48, label: '10k to 10L Target Pop Presets' },
        caption: 'District Details kholkar 10k se 10L+ presets ya custom population type karein — zone count auto calculate hoga.',
        durationSec: 8,
      },
      {
        id: 'ad-2-b',
        image: 'screens/11-admin-zone-division.png',
        stepTitle: 'Custom Zone Number (up to 300Z) daalkar Regroup karein',
        tap: { xPct: 72, yPct: 58, label: 'Custom Zones Input + Regroup' },
        caption: 'Taluka count se upar jaate hi software big Talukas ko Pincodes aur Villages mein split kar deta hai (existing dealers safe!).',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 2 Intermediate: District ko Zones mein divide karne ke liye Details panel ya Planner kholein. Yahan 10k, 50k, 1 Lakh, 3 Lakh, 5 Lakh aur 10 Lakh ke buttons ya custom population daal sakte hain. Taluka count tak poore Talukas intact rehte hain, aur usse zyada zones chunne par software automatic badi Talukas ko Pincodes aur Villages mein split karke naye micro-zones bana deta hai.',
  },
  {
    id: 'ad-3-move-rules',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 3 of 10 · Zone Editing',
    title: 'Move City (A → B) & Zone Rules',
    subtitle: '1-Click mein City shift karein, Zone Rename aur MOQ Edit karein',
    proTip: 'Kisi Zone mein kam se kam 1 City rehna zaroori hai; merge karne ke liye Zone Studio use karein.',
    steps: [
      {
        id: 'ad-3-a',
        image: 'screens/12-admin-move-city.png',
        stepTitle: 'City ke saamne Move ▾ dabakar Zone A se Zone B bhejein',
        tap: { xPct: 75, yPct: 52, label: 'Move ▾ -> Z2 / Z3' },
        caption: 'Kisi bhi Zone card mein city ke side wale Move dropdown se us city ko seedha dusre Zone mein shift karein.',
        durationSec: 8,
      },
      {
        id: 'ad-3-b',
        image: 'screens/25-admin-zone-rules-edit.png',
        stepTitle: 'Sliders icon se MOQ, Cycle Days, Red Alert ≤d edit karein',
        tap: { xPct: 50, yPct: 68, label: 'Edit MOQ, Days & Alert Threshold' },
        caption: 'Distributors tab mein Pencil se Zone Rename aur Sliders se MOQ packets, cycle days aur alert threshold badlein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 3 Intermediate: Agar Zone A mein 6 cities hain aur ek city Zone B mein bhejni hai, toh Inspector mein city ke saamne Move dropdown dabayein aur target zone chunein — population aur map border turant update ho jayega. Distributors tab mein Pencil se Zone Rename aur Sliders icon se har zone ka MOQ, Cycle Days aur Red Alert limit set kar sakte hain.',
  },
  {
    id: 'ad-4-studio-poster',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 4 of 10 · Studio & Poster',
    title: 'Zone Studio & Mysuru Poster PNG',
    subtitle: 'Live Map Preview, Missing City/Pin & District Infographic PNG',
    proTip: 'Zone Studio mein Coverage 100% verify karne ke baad Save & Sync dabayein.',
    steps: [
      {
        id: 'ad-4-a',
        image: 'screens/13-admin-zone-studio.png',
        stepTitle: 'Zone Studio mein Live Voronoi Map & Missing City/Pin jodein',
        tap: { xPct: 50, yPct: 40, label: 'Live Territory Borders + Audit' },
        caption: 'Zone Studio mein live borders dekhein, naya empty zone banayein, missing gaon/pincode jodein aur Save karein.',
        durationSec: 8,
      },
      {
        id: 'ad-4-b',
        image: 'screens/14-admin-mysuru-poster.png',
        stepTitle: 'Mysuru-Style Poster (Pop + Area + Cities/Villages) PNG lein',
        tap: { xPct: 24, yPct: 42, label: 'Download Poster PNG' },
        caption: 'Zone Colors ya Live Status Colors chunein — Population, Area km² aur Cities/Villages ke saath Poster PNG download karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 4 Intermediate: Zone Studio ke andar aapko live map border preview, coverage audit, naya empty zone banane aur missing village ya pincode add karne ke saare controls milte hain. Aur Mysuru-Style Map Poster button se poore District ka infographic PNG banta hai jismein har zone ka map, population, area square km aur cities/villages count saaf likha hota hai.',
  },
  {
    id: 'ad-5-appoint-multizone',
    level: 'ADVANCED',
    stepLabel: 'Lesson 5 of 10 · Dealer Onboarding',
    title: 'Appoint, PAN & Multi-Zone',
    subtitle: 'Optional PAN Card & Ek Hi Baar mein Multiple Zones Activate Karein',
    proTip: 'Multi-Zone tick karne par Packets per Zone × Selected Zones automatically calculate hota hai.',
    steps: [
      {
        id: 'ad-5-a',
        image: 'screens/26-admin-dist-appoint-modal.png',
        stepTitle: 'Firm, Owner, PAN Card (Optional) & GST bharein',
        tap: { xPct: 50, yPct: 33, label: 'Optional PAN Card (No Phone Field)' },
        caption: 'Appoint form mein Mobile field hata diya gaya hai; ab Optional PAN Card aur GST number enter kar sakte hain.',
        durationSec: 8,
      },
      {
        id: 'ad-5-b',
        image: 'screens/26-admin-dist-appoint-modal.png',
        stepTitle: 'Assign Multiple Zones Together par extra zones tick karein',
        tap: { xPct: 50, yPct: 87, label: 'Tick Multiple Zones + Nearby Districts' },
        caption: 'Usi district ke extra zones (ya Nearby Districts) par tick karein — ek Save mein saare zones GREEN ho jayenge.',
        durationSec: 8,
      },
      {
        id: 'ad-5-c',
        image: 'screens/15-admin-appoint-multizone.png',
        stepTitle: 'Quick Add Distributor se Search karke turant appoint karein',
        tap: { xPct: 50, yPct: 32, label: 'Quick Add City/PIN Lookup' },
        caption: 'Top Quick Add button se kahin se bhi City/Pincode search karke single ya multi-zone dealer bana sakte hain.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 5 Advanced: Naya dealer appoint karne ke liye Appoint ya Quick Add kholein. Yahan Firm aur Owner naam ke saath optional PAN Card aur GST field hai — mobile number hata diya gaya hai. Agar ek party ko multiple zones dene hain, toh niche Assign Multiple Zones Together mein extra zones tick karein aur Save kar dein — saare zones ek saath Green ho jayenge.',
  },
  {
    id: 'ad-6-combined-reorder',
    level: 'ADVANCED',
    stepLabel: 'Lesson 6 of 10 · Certificates & Renewals',
    title: 'Combined Certificate & Reorder',
    subtitle: 'All N Zones Combined PNG + Repeat Order vs Edit Profile Only',
    proTip: 'Sirf naam/PAN badalna ho toh Edit Profile Only chunein taaki purani validity dates na badlein.',
    steps: [
      {
        id: 'ad-6-a',
        image: 'screens/07-area-certificate-details.png',
        stepTitle: 'Multi-Zone Allotted Sheet mein Combined Scope dekhein',
        tap: { xPct: 50, yPct: 16, label: 'All N Zones Combined Switcher' },
        caption: 'Multi-zone appointment ke baad Area Sheet automatic saare allotted zones ko jod kar combined view dikhati hai.',
        durationSec: 7,
      },
      {
        id: 'ad-6-b',
        image: 'screens/08-area-certificate-png.png',
        stepTitle: 'Combined Territory Certificate PNG Download & Share karein',
        tap: { xPct: 24, yPct: 30, label: 'Download High-Res Certificate PNG' },
        caption: 'Certificate Map par saare allotted zones highlight hote hain — PNG download karke party ko WhatsApp bhejein.',
        durationSec: 7,
      },
      {
        id: 'ad-6-c',
        image: 'screens/27-admin-dist-reorder-profile.png',
        stepTitle: 'Renew / Reorder vs Edit Profile Only (Keep Dates)',
        tap: { xPct: 68, yPct: 24, label: 'Log Repeat Order vs Edit Profile' },
        caption: 'Repeat order par Extend from existing End Date tick karein; sirf profile update ke liye Edit Profile Only chunein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 6 Advanced: Multiple zones assign karte hi Territory Certificate automatic saare zones ko mila kar khulta hai jahan aap All Zones Combined aur Single Zone switch karke PNG download kar sakte hain. Jab kisi dealer ka repeat order aaye toh Renew Reorder use karein aur Extend from End Date tick kar dein; sirf naam ya PAN badalna ho toh Edit Profile Only chunein.',
  },
  {
    id: 'ad-7-orders-ledger',
    level: 'ADVANCED',
    stepLabel: 'Lesson 7 of 10 · Orders Management',
    title: 'Orders Ledger & Dispatch CRUD',
    subtitle: 'Manual Order Entry, Status Tracking & Formatted Excel (.xlsx) Reports',
    proTip: 'Confirmed badge par tap karne se status Confirmed -> Dispatched -> Delivered cycle hota hai.',
    steps: [
      {
        id: 'ad-7-a',
        image: 'screens/28-admin-log-order-modal.png',
        stepTitle: '+ Log / Add Order se manual order & LR/Invoice Ref daalein',
        tap: { xPct: 24, yPct: 78, label: '+ Log / Add Order' },
        caption: 'Orders Ledger tab mein + Log/Add Order dabayein, Zone, Packets, Dates, Dispatch Ref aur Status save karein.',
        durationSec: 8,
      },
      {
        id: 'ad-7-b',
        image: 'screens/16-admin-orders-ledger.png',
        stepTitle: 'Period Filter lagayein, Dispatch Status badlein & Excel (.xlsx) lein',
        tap: { xPct: 55, yPct: 78, label: 'Export Orders Excel (.xlsx)' },
        caption: 'Month ya Date Range filter lagakar Confirmed/Dispatched/Delivered update karein aur styled Orders Excel (.xlsx) export karein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 7 Advanced: Orders Ledger tab mein har order ka poora record rehta hai. Log Add Order se aap manual order, transport LR ya Invoice reference daal sakte hain. Status button par click karte hi order Confirmed, Dispatched aur Delivered mein update hota hai. Month ya date range ke hisaab se aap GAZI WELLNESS header aur SUM totals ke saath poori Orders Report Excel ya CSV export kar sakte hain.',
  },
  {
    id: 'ad-8-expiry-salary',
    level: 'ADVANCED',
    stepLabel: 'Lesson 8 of 10 · Expiry & Payroll',
    title: 'Current/Expired & Salary Payroll',
    subtitle: 'Expired Parties Re-Appoint aur Telecaller Salary Excel Sheet',
    proTip: 'Base Salary + New Zone Bonus + Repeat Bonus + Per 1k Packets daalte hi exact Payroll Excel (.xlsx) with Emp ID & =SUM() ready hota hai.',
    steps: [
      {
        id: 'ad-8-a',
        image: 'screens/17-admin-expiry-report.png',
        stepTitle: 'Current vs Expired tab mein active aur lapsed dealers dekhein',
        tap: { xPct: 68, yPct: 42, label: 'Current Active vs Expired Filter' },
        caption: 'Current Active aur Expired/Lapsed parties ko alag filter karke Re-Appoint ya Expiry Excel (.xlsx) download karein.',
        durationSec: 8,
      },
      {
        id: 'ad-8-b',
        image: 'screens/30-admin-salary-expanded.png',
        stepTitle: 'Monthly Salary Formula daal kar Telecaller Payout nikalein',
        tap: { xPct: 50, yPct: 58, label: 'Base Salary + Bonus Rates' },
        caption: 'Telecaller Performance tab mein Base Salary, New Zone, Repeat aur per 1k Packets bonus set karke Payout calculate karein.',
        durationSec: 9,
      },
      {
        id: 'ad-8-c',
        image: 'screens/18-admin-salary-report.png',
        stepTitle: 'Export Formatted Employee Salary Excel (.xlsx) & Check Open Zones',
        tap: { xPct: 45, yPct: 42, label: 'Export Employee Salary Excel (.xlsx)' },
        caption: 'Emp ID, Phone, Bonus breakup aur Total =SUM() ke saath formatted Employee Salary Excel (.xlsx) ek click mein download karein.',
        durationSec: 7,
      },
    ],
    voiceoverScript:
      'Lesson 8 Advanced: Current vs Expired tab mein aapko active aur expire ya lapse ho chuke distributors alag dikhte hain jahan se turant Re-Appoint aur Expiry Excel export ho jaata hai. Month end par Telecaller Performance Salary tab mein Base Salary, New Zone bonus, Repeat bonus aur per thousand packets rate daal kar aap Employee ID, Phone, full Bonus breakup aur SUM totals ke saath properly formatted Payroll Excel sheet download kar sakte hain.',
  },
];

// =====================================================================
// MODULE 3: SUPER ADMIN SECURITY & CLOUD (BASIC -> ADVANCED)
// =====================================================================
export const SUPERADMIN_INTRO_BULLETS = [
  'BASIC: Master Login & Exclusive Security Tab Access',
  'INTERMEDIATE: Team Accounts CRUD (Admin & Telecallers)',
  'ADVANCED: Device Whitelist (Approve & Instant Revoke)',
  'ADVANCED: Google Sheets Live Sync, Backup & Safe Reset',
] as const;

export const SUPERADMIN_OUTRO_BULLETS = [
  '1. Approve only verified employee Device IDs',
  '2. Revoke lost devices or ex-staff access immediately',
  '3. Use Sync Live Now / Push Local Zones regularly',
  '4. Only use Reset Test Data when starting fresh',
] as const;

export const SUPERADMIN_SCENES: readonly TrainingSceneDef[] = [
  {
    id: 'sa-1-access',
    level: 'BASIC',
    stepLabel: 'Lesson 1 of 4 · Master Access',
    title: 'Super Admin Exclusive Control',
    subtitle: 'All Map/Admin Tools + Exclusive Security & Cloud Tab',
    proTip: 'Team, Devices & Sheet tab sirf Super Admin login par hi dikhai deta hai.',
    steps: [
      {
        id: 'sa-1-a',
        image: 'screens/01-login-eye.png',
        stepTitle: 'Super Admin account (`superadmin`) se sign in karein',
        tap: { xPct: 50, yPct: 82, label: 'Verify Super Admin Device' },
        caption: 'Super Admin login karte hi aapka master device authenticate ho jaata hai.',
        durationSec: 7,
      },
      {
        id: 'sa-1-b',
        image: 'screens/10-admin-overview.png',
        stepTitle: 'Manage mein Team, Devices & Sheet tab kholein',
        tap: { xPct: 30, yPct: 72, label: 'Exclusive Super Admin Tab' },
        caption: 'Saare Admin tabs ke saath aakhri tab Team, Devices & Sheet sirf Super Admin ke liye unlocked rehta hai.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Assalamu Alaikum! Super Admin Lesson 1 Basic: Super Admin ke paas poore Map aur Admin tools ke saath Manage mein ek exclusive tab hota hai — Team, Devices and Sheet — jo kisi Admin ya Telecaller ko nahi dikhta.',
  },
  {
    id: 'sa-2-team-crud',
    level: 'INTERMEDIATE',
    stepLabel: 'Lesson 2 of 4 · Team Management',
    title: 'Team Accounts Full CRUD',
    subtitle: 'Create Admins & Telecallers, Edit Passwords & Toggle Access',
    proTip: 'Telecaller sirf view/share kar sakta hai; Admin appoint/orders kar sakta hai.',
    steps: [
      {
        id: 'sa-2-a',
        image: 'screens/19-superadmin-team-devices.png',
        stepTitle: 'Existing Team Accounts ka Role, Password & Status edit karein',
        tap: { xPct: 76, yPct: 58, label: 'Edit / Disable User Account' },
        caption: 'Team Accounts list mein kisi bhi Admin ya Telecaller ka naam, password ya active status edit kar sakte hain.',
        durationSec: 8,
      },
      {
        id: 'sa-2-b',
        image: 'screens/19-superadmin-team-devices.png',
        stepTitle: 'Staff add karein & Export Staff Excel (.xlsx) sheet nikaalein',
        tap: { xPct: 72, yPct: 32, label: 'Export Staff Excel (.xlsx)' },
        caption: 'Naye staff ke liye account banayein aur Export Staff Excel (.xlsx) se Emp ID, Phone, Districts aur Zone Counts ki master sheet lein.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 2 Intermediate: Team Accounts section mein aap naye Admin ya Telecaller accounts bana sakte hain, kisi bhi user ka password ya status update kar sakte hain, aur Export Staff Excel button se poori employee directory with Emp ID, phone, assigned districts aur zone summary download kar sakte hain.',
  },
  {
    id: 'sa-3-device-whitelist',
    level: 'ADVANCED',
    stepLabel: 'Lesson 3 of 4 · Zero-Trust Security',
    title: 'Device Whitelist: Approve / Revoke',
    subtitle: 'Har employee ka mobile aur laptop Super Admin ki permission se chalega',
    proTip: 'Revoke dabate hi us device par agle second data access aur edits lock ho jaate hain.',
    steps: [
      {
        id: 'sa-3-a',
        image: 'screens/31-superadmin-sheet-reset.png',
        stepTitle: 'Pending Device ID verify karke Approve par tap karein',
        tap: { xPct: 74, yPct: 48, label: 'Approve Pending Device' },
        caption: 'Jab naya employee login try karega, uska Device ID Pending mein dikhega — verify karke Approve dabayein.',
        durationSec: 9,
      },
      {
        id: 'sa-3-b',
        image: 'screens/31-superadmin-sheet-reset.png',
        stepTitle: 'Phone gum hone ya staff leave par 1-Click Revoke karein',
        tap: { xPct: 80, yPct: 56, label: 'Instant Revoke Lockout' },
        caption: 'Kisi purane device ka access band karne ke liye Revoke button dabayein — data turant safe ho jayega.',
        durationSec: 8,
      },
    ],
    voiceoverScript:
      'Lesson 3 Advanced: Data security ke liye har naye mobile ya laptop ko Device Security Whitelist se Approve hona zaroori hai. Pending list mein employee ka Device ID match karke Approve dabayein. Agar kisi ka phone chori ho jaye ya staff kaam chhod de, toh ek tap mein Revoke kar dein.',
  },
  {
    id: 'sa-4-sheets-reset',
    level: 'ADVANCED',
    stepLabel: 'Lesson 4 of 4 · Cloud & Reset',
    title: 'Google Sheets Sync & Clean Reset',
    subtitle: 'Live Cloud Sync, Initial Zone Push & Safe Test Reset',
    proTip: 'Reset All Data aapke Approved Devices ko safe rakhte hue clean starter data load karta hai.',
    steps: [
      {
        id: 'sa-4-a',
        image: 'screens/31-superadmin-sheet-reset.png',
        stepTitle: 'Google Sheets Web App URL set karke Sync Live Now chalayein',
        tap: { xPct: 34, yPct: 78, label: 'Sync Live Now / Push Zones' },
        caption: 'Apps Script URL paste karke Sync Live Now se cloud data pull karein aur Push Zones se backup upload karein.',
        durationSec: 9,
      },
      {
        id: 'sa-4-b',
        image: 'screens/31-superadmin-sheet-reset.png',
        stepTitle: 'Fresh start ke liye Reset All Test Data use karein',
        tap: { xPct: 50, yPct: 91, label: 'Reset All Data (Devices Stay Safe)' },
        caption: 'Testing ke baad purana data saaf karne ke liye Reset button dabayein — clean demo data load ho jayega.',
        durationSec: 9,
      },
    ],
    voiceoverScript:
      'Lesson 4 Advanced: Google Sheets Backend panel mein Apps Script URL set karke Sync Live Now se live data pull aur Push Local Zones se cloud backup upload hota hai. Agar testing ke baad fresh setup chahiye, toh Reset All Data button aapke approved devices ko bina hataye clean starter data load kar deta hai. Shukriya!',
  },
];
