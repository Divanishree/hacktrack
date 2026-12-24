# HACKTRACK – Email Verification, EmailJS & Meeting Management Setup Guide

This guide covers every exact command and external configuration required to activate **Email OTP Verification**, **EmailJS Notifications (`@emailjs/nodejs`)**, **Scheduled Reminders (10-min + 5-min absent check)**, and **Jitsi Global Meeting Termination** on your existing **`hacktrack-iitm`** project.

---

## 1. Important Billing & External Service Notice

Your project **`hacktrack-iitm`** is currently on the **Firebase free Spark plan**.

To deploy **Firebase Cloud Functions v2**, **Secret Manager**, and **Cloud Scheduler** (`every 1 minutes` reminders & absent-member checks that run even when all browsers are closed), Firebase requires upgrading **`hacktrack-iitm`** to the **Blaze (pay-as-you-go) plan**:
- Includes generous free tiers (**2M Cloud Function invocations/month**, **3 free Cloud Scheduler jobs/month**, free Secret Manager active secret versions).
- No charges are enabled silently — **you** control whether to upgrade in Firebase Console.

---

## 2. Create Your EmailJS Account & Two Templates

1. Sign up at **[https://www.emailjs.com](https://www.emailjs.com)** (free tier: 200 emails/month).
2. Add an Email Service (e.g. **Gmail**) → copy your **Service ID**.
3. Open **Account → Security** → enable **"Allow EmailJS API for non-browser applications"** (required for `@emailjs/nodejs` backend calls!).
4. Open **Account → API Keys** → copy:
   - **Public Key**
   - **Private Key** *(store strictly in Firebase Secret Manager — NEVER in frontend code!)*
5. Create **2 Email Templates**:

### Template 1: `EMAILJS_TEMPLATE_OTP`
- **To Email:** `{{recipient_email}}`
- **Subject:** `{{subject}}`
- **Body:**
  ```text
  Hello {{recipient_name}},

  Your HACKTRACK email verification code is: {{verification_code}}

  {{notification_message}}

  This code expires in 10 minutes. If you did not request this, ignore this email.
  ```

### Template 2: `EMAILJS_TEMPLATE_MEETING`
- **To Email:** `{{recipient_email}}`
- **Subject:** `{{subject}}`
- **Body:**
  ```text
  Hello {{recipient_name}},

  {{notification_message}}

  Meeting: {{meeting_title}}
  Description: {{meeting_description}}
  Date: {{scheduled_date}}
  Time: {{scheduled_time}}
  Created By: {{creator_name}}
  Status: {{meeting_status}}
  Join Link (Permanent): {{meeting_url}}

  {{attendance_summary}}
  ```

*(This single dynamic template powers: Meeting Created, Scheduled, Rescheduled, Cancelled, 10-Minute Reminder, Meeting Started, 5-Minute Absent-Member Reminder, and Meeting Ended!)*

---

## 3. Configure Firebase Secret Manager & Environment

Run in your `HACKTRACK` folder after upgrading to Blaze and running `firebase login`:

```bash
# Store private secrets securely (NEVER commit these!)
firebase functions:secrets:set EMAILJS_PRIVATE_KEY

# Optional: For true moderator-enforced JaaS (8x8.vc) global endConference
firebase functions:secrets:set JAAS_PRIVATE_KEY
```

Create `functions/.env` (gitignored!) for non-secret function configuration:
```env
EMAILJS_SERVICE_ID=your_service_id
EMAILJS_PUBLIC_KEY=your_public_key
EMAILJS_TEMPLATE_OTP=your_otp_template_id
EMAILJS_TEMPLATE_MEETING=your_meeting_template_id

JITSI_DOMAIN=meet.jit.si
MEETING_ROOM_ID=hacktrack-iitm-permanent-room

# Optional (JaaS / 8x8.vc for guaranteed global endConference termination):
JAAS_APP_ID=
JAAS_KEY_ID=
```

---

## 4. Install Backend Dependencies & Deploy

```bash
npm --prefix functions install
npm --prefix functions run build
firebase deploy --only firestore:rules,firestore:indexes,functions
```

> **Also re-publish** [firestore.rules](./firestore.rules) in Firebase Console → **Firestore Database → Rules** (or via the `firebase deploy` command above).

---

## 5. Production Jitsi Global Termination (`endConference`) Note

- Public **`meet.jit.si`** does **NOT** provide guaranteed production SLA or unrestricted server-signed moderator privileges for `executeCommand('endConference')`.
- To enable **true moderator-enforced global termination** where clicking **End Meeting for Everyone** immediately terminates the conference for all 4 participants:
  1. Sign up for **JaaS (8x8.vc)** (free dev tier available) or deploy self-hosted Jitsi with JWT auth.
  2. Set `VITE_JITSI_DOMAIN=8x8.vc` and `VITE_JAAS_APP_ID=<your-vpaas-app-id>` in Vercel & `.env`.
  3. Set `JAAS_APP_ID`, `JAAS_KEY_ID` in `functions/.env` and store the RS256 PEM private key in Firebase Secret Manager (`JAAS_PRIVATE_KEY`).
  4. `getJitsiMeetingToken` automatically mints short-lived moderator JWTs for all 4 authenticated HACKTRACK users!

---

## 6. New Firestore Collections Added

| Collection | Purpose | Security |
|---|---|---|
| `config/meetingRoom` | Stores the ONE permanent shared Jitsi URL | Read: signed-in team; Write: Admin/backend |
| `meetings/{meetingId}` | Individual scheduled/live/ended/cancelled meeting records | Equal read/write for team; delete disabled |
| `meetingAttendance/{recordId}` | Real Jitsi join/leave timestamps & durations | Read: team; Write: owner/admin/backend |
| `emailVerification/{uid}` | Salted SHA-256 OTP hashes (10m expiry, max 5 tries) | **Strictly backend only (`read, write: false`)** |
| `emailNotifications/{id}` | Idempotent EmailJS delivery status & audit log | Read: Admin or recipient; Write: backend only |
