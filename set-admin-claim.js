#!/usr/bin/env node
/**
 * FieldPulse - Admin Custom Claim Grant Script
 *
 * Sets the Firebase Auth custom claim { admin: true } on a designated account.
 * This satisfies FieldPulse's Firestore security rule:
 *   function isAdmin() { return request.auth != null && request.auth.token.admin == true; }
 *
 * Usage:
 *   node set-admin-claim.js <user_email_or_uid>
 *
 * Credentials:
 *   Reads credentials from:
 *   1. FIREBASE_SERVICE_ACCOUNT environment variable (path to service account JSON), or
 *   2. GOOGLE_APPLICATION_CREDENTIALS environment variable, or
 *   3. Firebase/GCP Application Default Credentials (ADC).
 */

const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

const target = process.argv[2];
if (!target) {
  console.error('\nUsage: node set-admin-claim.js <user_email_or_uid>');
  console.error('Example: node set-admin-claim.js medic-commander@fieldpulse.io\n');
  process.exit(1);
}

// 1. Initialize Firebase Admin SDK
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT && fs.existsSync(process.env.FIREBASE_SERVICE_ACCOUNT)) {
    const serviceAccount = JSON.parse(fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT, 'utf8'));
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
  } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    admin.initializeApp();
  } else {
    // Attempt default initialization (ADC or emulator)
    admin.initializeApp();
  }
} catch (initErr) {
  console.error('Failed to initialize Firebase Admin SDK:', initErr.message);
  console.error('Ensure FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS is set.');
  process.exit(1);
}

// 2. Fetch User and Set Claim
async function grantAdminClaim() {
  try {
    let user;
    if (target.includes('@')) {
      user = await admin.auth().getUserByEmail(target);
    } else {
      user = await admin.auth().getUser(target);
    }

    const currentClaims = user.customClaims || {};
    const updatedClaims = { ...currentClaims, admin: true };

    await admin.auth().setCustomUserClaims(user.uid, updatedClaims);

    console.log('\n======================================================');
    console.log('✓ Successfully Granted Admin Claim in Firebase Auth:');
    console.log(`  Target:  ${user.email || 'N/A'}`);
    console.log(`  UID:     ${user.uid}`);
    console.log(`  Claims:  ${JSON.stringify(updatedClaims)}`);
    console.log('======================================================');
    console.log('IMPORTANT: The user must sign out and sign back in (or force-refresh');
    console.log('their ID token) on FieldPulse for the admin custom claim to take effect in security rules.\n');
  } catch (err) {
    console.error('\n[Error] Unable to set admin claim:', err.message);
    if (err.code === 'auth/user-not-found') {
      console.error(`User "${target}" was not found in the Firebase Authentication project.`);
    }
    process.exit(1);
  }
}

grantAdminClaim();
