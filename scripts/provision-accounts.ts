/**
 * HACKTRACK – Optional Admin SDK Account Provisioning Script
 * ============================================================================
 * Use this script if you prefer to pre-provision accounts privately instead of
 * having members use the first-time self-service password creation screen.
 *
 * SECURITY:
 * - Reads service account credentials via GOOGLE_APPLICATION_CREDENTIALS.
 * - Reads initial passwords strictly from environment variables.
 * - NEVER stores plaintext passwords in Firestore or source code.
 * - Prevents duplicate creation safely.
 *
 * Usage:
 *   export GOOGLE_APPLICATION_CREDENTIALS="./service-account.json"
 *   export HACKTRACK_INIT_PW_HYPRPRANAV="..."
 *   export HACKTRACK_INIT_PW_DIVANISHREE="..."
 *   export HACKTRACK_INIT_PW_SIVASANKARI="..."
 *   export HACKTRACK_INIT_PW_SUJIN="..."
 *   npx tsx scripts/provision-accounts.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import * as admin from 'firebase-admin';

interface AccountEntry {
  username: string;
  displayName: string;
  role: 'ADMIN' | 'TEAM_MEMBER';
  title: string;
  passwordEnvVar: string;
}

interface ProvisionConfig {
  teamId: string;
  usernameEmailDomain: string;
  accounts: AccountEntry[];
}

async function main() {
  const configPath = fs.existsSync(path.join(__dirname, 'provision-config.json'))
    ? path.join(__dirname, 'provision-config.json')
    : path.join(__dirname, 'provision-config.example.json');

  const config: ProvisionConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
    });
  }

  const auth = admin.auth();
  const db = admin.firestore();

  for (const account of config.accounts) {
    const normalized = account.username.trim().toLowerCase();
    const email = `${normalized}@${config.usernameEmailDomain}`;
    const password = process.env[account.passwordEnvVar];

    if (!password) {
      console.warn(`[SKIP] ${account.username}: env var ${account.passwordEnvVar} is not set.`);
      continue;
    }

    const claimRef = db.collection('usernames').doc(normalized);
    const claimSnap = await claimRef.get();
    if (claimSnap.exists) {
      console.log(`[EXISTS] ${account.username} already provisioned (skipping duplicate).`);
      continue;
    }

    try {
      const userRecord = await auth.createUser({
        email,
        password,
        displayName: account.displayName,
      });

      await auth.setCustomUserClaims(userRecord.uid, {
        role: account.role,
        username: account.username,
        teamId: config.teamId,
      });

      const nowIso = new Date().toISOString();
      const batch = db.batch();
      batch.set(claimRef, {
        username: account.username,
        normalizedUsername: normalized,
        uid: userRecord.uid,
        role: account.role,
        status: 'CLAIMED',
        claimedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      batch.set(db.collection('users').doc(userRecord.uid), {
        uid: userRecord.uid,
        username: account.username,
        normalizedUsername: normalized,
        displayName: account.displayName,
        role: account.role,
        title: account.title,
        teamId: config.teamId,
        createdAt: nowIso,
        isActive: true,
        lastLoginAt: null,
        lastActiveAt: null,
      });
      await batch.commit();
      console.log(`[CREATED] ${account.username} (${account.role}) -> UID: ${userRecord.uid}`);
    } catch (err) {
      console.error(`[ERROR] Failed provisioning ${account.username}:`, err);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
