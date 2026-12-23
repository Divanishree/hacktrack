# HACKTRACK – IIT Madras Hackathon Team Journey & Productivity System

A full-stack team productivity and journey-tracking web application built with **React + TypeScript + Vite + Tailwind CSS + Framer Motion + Recharts + jsPDF** and a complete **Firebase backend** (Authentication, Cloud Firestore, Firebase Storage, Cloud Functions, Security Rules, and Hosting).

---

## Key Features

- **Branded Responsive Auth Experience** using the supplied IIT Madras sunset artwork (`public/assets/hacktrack-desktop.webp` and `public/assets/hacktrack-mobile.webp`).
- **Username-Based Self-Service Registration** (no activation codes) for the four predefined accounts:
  - **Admin:** `Hyprpranav` (`ADMIN`)
  - **Members:** `Divanishree`, `Sivasankari`, `Sujin` (`TEAM_MEMBER`)
- **Separate Admin & Team Member Dashboards** with animated metrics, circular progress rings, live clocks, and responsive sidebar/mobile bottom navigation.
- **Core Task Management** with interactive checkboxes, priority/status/category controls, edit & delete confirmation, task history logs, and real-time updates.
- **Automatic Overdue Detection** linked to original task records (never duplicated), overdue login banner, and daily scheduled Cloud Function reminders.
- **Structured Daily Reflections** with accomplishments, learnings, challenges, tomorrow's plan, 1–5 rating, date filters, and Admin team-wide review.
- **Immutable Activity History** distinguishing login timestamps, last active task timestamps, task events, reflections, uploads, and announcements.
- **Firebase Storage Attachments** with type/size validation (10 MB cap), previews, metadata tracking, and secure Storage Rules.
- **Interactive Monthly Productivity Calendar** (team & personal views).
- **Analytics Suite (Recharts)** with 6 real-data charts and date range filters (7d / 14d / 30d).
- **Fair Team Leaderboard** weighted across completion rate, on-time rate, reflections, and artifact sharing.
- **Branded PDF Report Export (jsPDF + AutoTable)** for Daily, Weekly, and Monthly individual or team reports.
- **In-App Notification Center** with unread counters, deduplication, and Admin broadcast announcements.

---

## Running Locally Right Now (UI Preview Mode)

Before connecting your Firebase project, HACKTRACK runs locally in a **clearly labeled Local Preview Mode** so you can explore and test both Admin and Team Member workflows interactively in memory:

```bash
npm install
npm run dev
```

Open the local URL shown by Vite (default: `http://localhost:5173`).

> **Important Honesty Note:** Until you add your real Firebase web keys in `.env`, the app clearly displays **"Firebase Not Connected · Local Preview Mode"** and stores preview changes only in browser memory (no fake localStorage passwords).

---

## Connecting Real Firebase Backend

Follow the full step-by-step guide in **[FIREBASE_SETUP.md](./FIREBASE_SETUP.md)** to:
1. Create your Firebase project (development & production).
2. Enable Authentication (Email/Password), Cloud Firestore, Firebase Storage, and Cloud Functions.
3. Configure `.env` from `.env.example`.
4. Deploy `firestore.rules`, `firestore.indexes.json`, `storage.rules`, and `functions/`.
5. Optionally run `scripts/provision-accounts.ts` if you prefer Admin SDK pre-provisioning over self-service password creation.
