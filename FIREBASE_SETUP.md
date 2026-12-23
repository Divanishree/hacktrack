# HACKTRACK – Firebase Integration & Deployment Guide

This guide walks you through connecting **HACKTRACK** to your real Firebase project (development and production environments), deploying security rules and Cloud Functions, and verifying the complete end-to-end workflow.

---

## 1. Security Trade-Off Notice (Self-Service Registration Without Activation Codes)

HACKTRACK implements **username-based first-time self-service password creation** with **no activation code, invitation code, or registration token** for the four predefined accounts:

- **ADMIN:** `Hyprpranav`
- **TEAM_MEMBER:** `Divanishree`, `Sivasankari`, `Sujin`

### Important Limitation to Understand
Because activation codes are intentionally excluded, **anyone who knows the URL and an unclaimed predefined username could claim that username slot first**.

### Mitigations Built Into HACKTRACK
- Cloud Function `claimAccount` uses an **atomic Firestore transaction** on `usernames/{normalizedUsername}` so each predefined username can be registered **only once**.
- Role assignment (`ADMIN` vs `TEAM_MEMBER`) happens **strictly server-side** via Firebase Admin SDK custom claims and Firestore — clients cannot choose or elevate roles.
- Passwords are handled **solely by Firebase Authentication** and are **never** stored in Firestore or exposed in client code.
- Once claimed, subsequent attempts to register that username are rejected by the server; users must use **Login** instead.
- **Recommendation:** Share the live app URL only with your team initially, and have all four members claim their accounts right after deployment (especially `Hyprpranav`).

---

## 2. Create Separate Development & Production Projects (Recommended)

In the [Firebase Console](https://console.firebase.google.com/):
1. Create `hacktrack-dev` (for testing) and `hacktrack-prod` (for live hackathon use).
2. In **each** project, enable:
   - **Authentication → Sign-in method → Email/Password** (used internally via `username@hacktrack.internal`).
   - **Cloud Firestore** (select region **`asia-south1` / Mumbai** for lowest latency to IIT Madras).
   - **Firebase Storage** (same region if available).
   - **Cloud Functions** (requires the Blaze pay-as-you-go plan, which includes a generous free tier).

---

## 3. Configure Frontend Environment Variables

1. Copy `.env.example` to `.env` (for dev) or `.env.production` (for prod):
   ```bash
   cp .env.example .env
   ```
2. Open **Firebase Console → Project Settings → Your apps → Web App (`</>`)** and fill in:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project
   VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_FIREBASE_MEASUREMENT_ID=...
   VITE_USERNAME_EMAIL_DOMAIN=hacktrack.internal
   VITE_FIREBASE_FUNCTIONS_REGION=asia-south1
   VITE_TEAM_ID=iitm-hackathon-2026
   ```
3. Restart `npm run dev`. As soon as valid keys are present, `isFirebaseConfigured` automatically switches to `true`, the Local Preview banner disappears, and the real Firebase Authentication & Firestore layers activate.

---

## 4. Deploy Rules, Indexes, and Cloud Functions

Install Firebase CLI globally if needed:
```bash
npm install -g firebase-tools
firebase login
```

Copy `.firebaserc.example` to `.firebaserc` and replace the project IDs:
```bash
cp .firebaserc.example .firebaserc
```

Install Cloud Functions dependencies and build:
```bash
npm --prefix functions install
npm --prefix functions run build
```

Deploy rules, indexes, and functions:
```bash
firebase use dev   # or: firebase use production
firebase deploy --only firestore:rules,firestore:indexes,storage,functions
```

---

## 5. First-Time Account Setup (Two Options)

### Option A – Self-Service Registration (Default, No Codes)
1. Open the deployed app URL.
2. Select **Create Account**.
3. Enter your assigned username (`Hyprpranav`, `Divanishree`, `Sivasankari`, or `Sujin`).
4. Choose a strong password (8+ chars with upper, lower, and number) and confirm it.
5. `claimAccount` atomically reserves the username, sets your role custom claim, creates your profile, and signs you straight into your dashboard.

### Option B – Optional Admin SDK Provisioning Script
If you prefer to create all four accounts privately ahead of time:
1. Download a Firebase Admin service account JSON key and save it **outside git** (e.g. `./service-account.json`, already gitignored).
2. Set private passwords via environment variables:
   ```bash
   export GOOGLE_APPLICATION_CREDENTIALS="./service-account.json"
   export HACKTRACK_INIT_PW_HYPRPRANAV="YourStrongPassword1!"
   export HACKTRACK_INIT_PW_DIVANISHREE="YourStrongPassword2!"
   export HACKTRACK_INIT_PW_SIVASANKARI="YourStrongPassword3!"
   export HACKTRACK_INIT_PW_SUJIN="YourStrongPassword4!"
   npx tsx scripts/provision-accounts.ts
   ```
   *(Never commit `service-account.json`, `.env`, or `scripts/provision-config.json`.)*

---

## 6. Deploy Frontend to Firebase Hosting

```bash
npm run build
firebase deploy --only hosting
```

---

## 7. End-to-End Verification Checklist

Before sharing with the team, verify the full workflow:
1. **Admin First-Time Claim / Login** as `Hyprpranav`.
2. **Create & Assign Task** to `Divanishree` with a due date and priority.
3. **Member Claim / Login** as `Divanishree` (separate browser profile/incognito).
4. **Verify Overdue Banner** by creating a task with yesterday's due date (without duplicating it).
5. **Complete Task** via the interactive checkbox → verify **Admin sees the update live** without refreshing.
6. **Submit Daily Reflection** → verify Admin sees it under Team Reflections.
7. **Upload Attachment** (PNG or PDF under 10 MB) → verify preview/download and Storage metadata.
8. **Unauthorized Check**: confirm a member cannot edit another member's task or view another member's private reflections.
9. **Generate Report PDF** for both an individual member and the complete team.
