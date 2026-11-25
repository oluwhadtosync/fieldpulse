// FieldPulse AI - Multi-Platform Tactical Triage Web Server
// Zero-dependency pure Node.js HTTP server for maximum reliability in PRoot ARM64 & Cloud environments

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const https = require('https');

const PORT = parseInt(process.env.PORT, 10) || 5000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Helper to safely read secrets from environment or ~/.secrets
function getSecret(name) {
  if (process.env[name] && process.env[name].trim() !== '') {
    return process.env[name].trim();
  }
  try {
    const secretPath = path.join(process.env.HOME || '/root', '.secrets', name);
    if (fs.existsSync(secretPath)) {
      return fs.readFileSync(secretPath, 'utf8').trim();
    }
  } catch (e) {
    // Ignore error
  }
  return '';
}

function getGeminiApiKey() {
  return getSecret('GEMINI_API_KEY');
}

const FIREBASE_WEB_API_KEY = 'AIzaSyDy-3pqfPaBIpDTqxBXwM8j2icDyeJgPmA';

// Call Google Identity Platform (Firebase Auth) REST API
function callGoogleIdentity(endpoint, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = https.request(`https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${FIREBASE_WEB_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      },
      timeout: 10000
    }, (res) => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, body });
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Google Identity API timed out'));
    });
    req.write(data);
    req.end();
  });
}

// In-memory / persistent casualties store for mesh sync simulation
let casualtiesStore = [];

// In-memory verification codes store: email -> { code, expiresAt, name, phone, password }
const verificationCodesStore = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, statusCode, data) {
  const jsonStr = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Length': Buffer.byteLength(jsonStr)
  });
  res.end(jsonStr);
}

// Call Google Gemini REST API for clinical trauma synthesis
function callGeminiSynthesis(casualty, apiKey) {
  return new Promise((resolve, reject) => {
    if (!apiKey) {
      return reject(new Error('No Gemini API key available'));
    }

    const prompt = `You are a trauma surgeon at an emergency disaster base hospital receiving field triage telemetry.
Patient Profile:
- Tag: ${casualty.tagNumber || 'Unknown'}
- Demographics: ${casualty.approximateAge || 'Unknown'}, ${casualty.gender || 'Unknown'}
- Location: ${casualty.locationSector || 'Sector 04'}
- Triage Classification: ${casualty.category || 'IMMEDIATE'}
- Trauma Symptoms / Chief Complaint: ${casualty.chiefComplaint || 'None provided'}
- Frontline Vitals: Respiratory Rate: ${casualty.respiratoryRate || 'N/A'}/min, Radial Pulse: ${casualty.pulsePresent ? 'Present' : 'ABSENT'}, Mental Status: ${casualty.mentalStatus || 'Unknown'}
- Field Interventions Applied: ${(casualty.actionsApplied || []).join(', ') || 'None recorded yet'}
- On-Device First Aid Directive: ${casualty.nanoDirective || 'Standard trauma care'}

Provide an actionable, structured clinical trauma synthesis for field paramedics:
1. Surgical Threat Assessment: Pathophysiology, hemorrhage grading, and acute danger.
2. Resuscitation & Pharmacotherapy: Precise TXA (Tranexamic Acid), whole blood vs crystalloids, airway control, pain management.
3. Evacuation Routing: Priority level (Air Evac vs Ground Ambulance) and receiving trauma center preparation.
Keep it strictly focused and tailored to this specific patient.
Formatting rule: Do NOT use asterisks for bolding (no **). Use clean numbered lists 1., 2., 3. and bullet points with • symbol.`;

    const requestBody = JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        maxOutputTokens: 900,
        temperature: 0.2
      }
    });

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const parsedUrl = new URL(endpoint);

    const req = https.request(
      {
        hostname: parsedUrl.hostname,
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(requestBody)
        },
        timeout: 10000
      },
      (apiRes) => {
        let data = '';
        apiRes.on('data', (chunk) => { data += chunk; });
        apiRes.on('end', () => {
          try {
            if (apiRes.statusCode >= 200 && apiRes.statusCode < 300) {
              const parsed = JSON.parse(data);
              const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
              if (text) {
                resolve(text);
              } else {
                reject(new Error('Empty response from Gemini'));
              }
            } else {
              reject(new Error(`Gemini API error code: ${apiRes.statusCode}`));
            }
          } catch (e) {
            reject(e);
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Gemini API request timed out'));
    });

    req.write(requestBody);
    req.end();
  });
}

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  // API Endpoints
  if (pathname === '/health' || pathname === '/api/status') {
    return sendJson(res, 200, {
      status: 'ok',
      service: 'FieldPulse AI Multi-Platform',
      version: '1.0.1',
      hybridEngine: 'Active (On-Device Nano Matrix + Cloud Gemini 2.5 Flash)',
      meshNetwork: 'Sector 04 Tactical Relay (4 Connected Nodes)',
      hasCloudKey: getGeminiApiKey().length > 0,
      timestamp: new Date().toISOString()
    });
  }

  if (pathname === '/api/config') {
    return sendJson(res, 200, {
      firebase: {
        projectId: 'fieldpulse-093d',
        storageBucket: 'fieldpulse-093d.firebasestorage.app',
        authDomain: 'fieldpulse-093d.firebaseapp.com'
      },
      meshInfo: {
        sector: 'Sector 04',
        peers: 4,
        frequency: '433.92 MHz Mesh Relay'
      }
    });
  }

  // --- Google Identity Platform (Firebase Auth) Authentication Endpoints ---

  // 0. Anonymous Authentication (signInAnonymously via Google Identity Platform)
  if (pathname === '/api/auth/anonymous' && req.method === 'POST') {
    (async () => {
      try {
        const anonRes = await callGoogleIdentity('accounts:signUp', {
          returnSecureToken: true
        });
        if (anonRes.status === 200 && anonRes.data && anonRes.data.localId) {
          return sendJson(res, 200, {
            success: true,
            uid: anonRes.data.localId,
            idToken: anonRes.data.idToken,
            refreshToken: anonRes.data.refreshToken
          });
        } else {
          const errMsg = anonRes.data?.error?.message || 'Failed to initialize anonymous credentials';
          return sendJson(res, 400, { error: errMsg });
        }
      } catch (err) {
        return sendJson(res, 500, { error: 'Anonymous auth failed: ' + err.message });
      }
    })();
    return;
  }

  // 1. Register new responder & dispatch official Google verification email
  if ((pathname === '/api/auth/register' || pathname === '/api/auth/send-verification-code') && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const email = (payload.email || '').trim().toLowerCase();
        const password = (payload.password || '').trim();
        const responderName = (payload.name || '').trim() || email.split('@')[0];
        const phone = (payload.phone || '').trim();
        const anonymousIdToken = (payload.anonymousIdToken || '').trim();
        const previousGuestUid = (payload.previousGuestUid || '').trim();

        if (!email) {
          return sendJson(res, 400, { error: 'Email address is required.' });
        }
        if (!password || password.length < 6) {
          return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
        }

        console.log(`[AUTH REGISTER] Processing registration for ${email} with submitted name "${responderName}"...`);

        // Helper to update display name on Google Identity and dispatch verification email
        async function updateProfileAndSendVerification(idToken, uid) {
          let tokenToUse = idToken;
          try {
            console.log(`[AUTH REGISTER] Setting displayName to "${responderName}" on Google Identity Platform...`);
            const updRes = await callGoogleIdentity('accounts:update', {
              idToken: idToken,
              displayName: responderName,
              returnSecureToken: true
            });
            console.log(`[AUTH REGISTER] accounts:update result: status=${updRes.status}, displayName=${updRes.data?.displayName}`);
            if (updRes.status === 200 && updRes.data && updRes.data.idToken) {
              tokenToUse = updRes.data.idToken;
            }
          } catch (updErr) {
            console.warn('[AUTH REGISTER] Display name update error:', updErr.message);
          }

          // Trigger official Google verification email dispatch (from noreply@fieldpulse-093d.firebaseapp.com)
          const oobResult = await callGoogleIdentity('accounts:sendOobCode', {
            requestType: 'VERIFY_EMAIL',
            idToken: tokenToUse
          });

          console.log(`[AUTH REGISTER] Google verification email dispatched to ${email}:`, oobResult.status, oobResult.data);

          // Transfer casualties in memory store if user upgraded from a guest UID
          if (previousGuestUid && previousGuestUid !== uid) {
            for (const cas of casualtiesStore) {
              if (cas.filedByUid === previousGuestUid) {
                cas.filedByUid = uid;
                cas.filedByName = responderName;
              }
            }
          }

          return sendJson(res, 200, {
            success: true,
            email: email,
            name: responderName,
            phone: phone,
            uid: uid,
            message: `Official Google verification email dispatched to ${email}.`
          });
        }

        // Account linking: if anonymousIdToken is provided, upgrade the anonymous account using accounts:update
        if (anonymousIdToken) {
          console.log(`[AUTH REGISTER] Attempting to link anonymous account to ${email} via accounts:update...`);
          try {
            const linkRes = await callGoogleIdentity('accounts:update', {
              idToken: anonymousIdToken,
              email: email,
              password: password,
              displayName: responderName,
              returnSecureToken: true
            });
            if (linkRes.status === 200 && linkRes.data && linkRes.data.idToken) {
              console.log(`[AUTH REGISTER] Anonymous account successfully upgraded! Preserved UID: ${linkRes.data.localId}`);
              await callGoogleIdentity('accounts:sendOobCode', {
                requestType: 'VERIFY_EMAIL',
                idToken: linkRes.data.idToken
              });
              if (previousGuestUid && previousGuestUid !== linkRes.data.localId) {
                for (const cas of casualtiesStore) {
                  if (cas.filedByUid === previousGuestUid) {
                    cas.filedByUid = linkRes.data.localId;
                    cas.filedByName = responderName;
                  }
                }
              }
              return sendJson(res, 200, {
                success: true,
                email: email,
                name: responderName,
                phone: phone,
                uid: linkRes.data.localId,
                linked: true,
                message: `Official Google verification email dispatched to ${email}.`
              });
            } else {
              console.warn('[AUTH REGISTER] accounts:update link failed, falling back to standard sign-up:', linkRes.data?.error?.message);
            }
          } catch (linkErr) {
            console.warn('[AUTH REGISTER] accounts:update exception:', linkErr.message);
          }
        }

        // Call Google Identity Toolkit: accounts:signUp
        const signUpResult = await callGoogleIdentity('accounts:signUp', {
          email: email,
          password: password,
          returnSecureToken: true
        });

        if (signUpResult.status === 200 && signUpResult.data && signUpResult.data.idToken) {
          return await updateProfileAndSendVerification(signUpResult.data.idToken, signUpResult.data.localId);
        }

        // Handle existing account: update profile display name to the submitted name & dispatch verification
        if (signUpResult.data && signUpResult.data.error && signUpResult.data.error.message === 'EMAIL_EXISTS') {
          console.log(`[AUTH REGISTER] Email ${email} already exists. Authenticating to update display name to "${responderName}"...`);
          const signInRes = await callGoogleIdentity('accounts:signInWithPassword', {
            email: email,
            password: password,
            returnSecureToken: true
          });

          if (signInRes.status === 200 && signInRes.data && signInRes.data.idToken) {
            // Update displayName to the name submitted in the form, then dispatch verification email
            return await updateProfileAndSendVerification(signInRes.data.idToken, signInRes.data.localId);
          } else {
            return sendJson(res, 400, {
              error: 'An account with this email already exists. Please check your password or switch to the Sign In tab.'
            });
          }
        }

        const errMsg = signUpResult.data?.error?.message || 'Failed to create account with Google Identity.';
        return sendJson(res, 400, { error: errMsg });
      } catch (err) {
        return sendJson(res, 400, { error: 'Invalid request: ' + err.message });
      }
    });
    return;
  }

  // 1b. Google Account Linking (linkWithCredential via Google Identity Platform)
  if (pathname === '/api/auth/google-link' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const googleIdToken = payload.googleIdToken;
        const anonymousIdToken = payload.anonymousIdToken;
        const previousGuestUid = payload.previousGuestUid;

        if (!googleIdToken) {
          return sendJson(res, 400, { error: 'Google ID token is required' });
        }

        let result = null;
        // Attempt linking if anonymousIdToken is provided
        if (anonymousIdToken) {
          console.log('[AUTH GOOGLE-LINK] Attempting to link Google credential with anonymous account...');
          try {
            const linkRes = await callGoogleIdentity('accounts:signInWithIdp', {
              idToken: anonymousIdToken,
              postBody: `id_token=${googleIdToken}&providerId=google.com`,
              requestUri: 'http://localhost',
              returnSecureToken: true
            });
            if (linkRes.status === 200 && linkRes.data && linkRes.data.idToken) {
              result = linkRes.data;
              console.log(`[AUTH GOOGLE-LINK] Successfully linked Google credential to UID: ${result.localId}`);
            } else {
              console.warn('[AUTH GOOGLE-LINK] Linking returned status:', linkRes.status, linkRes.data?.error?.message);
            }
          } catch (linkErr) {
            console.warn('[AUTH GOOGLE-LINK] Error during link:', linkErr.message);
          }
        }

        // If linking wasn't attempted or failed (e.g. account already exists), sign in directly
        if (!result) {
          console.log('[AUTH GOOGLE-LINK] Signing in with Google IDP directly...');
          const signRes = await callGoogleIdentity('accounts:signInWithIdp', {
            postBody: `id_token=${googleIdToken}&providerId=google.com`,
            requestUri: 'http://localhost',
            returnSecureToken: true
          });
          if (signRes.status === 200 && signRes.data && signRes.data.idToken) {
            result = signRes.data;
          } else {
            const errMsg = signRes.data?.error?.message || 'Google sign-in failed';
            return sendJson(res, 400, { error: errMsg });
          }
        }

        const newUid = result.localId;
        const responderName = result.displayName || (result.email ? result.email.split('@')[0] : 'Responder');
        const email = result.email || '';

        // If casualties need transfer from previousGuestUid to newUid
        if (previousGuestUid && previousGuestUid !== newUid) {
          for (const cas of casualtiesStore) {
            if (cas.filedByUid === previousGuestUid) {
              cas.filedByUid = newUid;
              cas.filedByName = responderName;
            }
          }
        }

        return sendJson(res, 200, {
          success: true,
          user: {
            uid: newUid,
            name: responderName,
            email: email,
            emailVerified: true,
            provider: 'Google (Linked)'
          },
          idToken: result.idToken
        });
      } catch (err) {
        return sendJson(res, 500, { error: 'Google link failed: ' + err.message });
      }
    });
    return;
  }

  // 2. Check if responder email was verified via the Google link
  if (pathname === '/api/auth/check-verification' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const email = (payload.email || '').trim().toLowerCase();
        const password = (payload.password || '').trim();

        if (!email) {
          return sendJson(res, 400, { error: 'Email address is required.' });
        }

        // Authenticate with Google to retrieve fresh profile verification status
        const signInRes = await callGoogleIdentity('accounts:signInWithPassword', {
          email: email,
          password: password,
          returnSecureToken: true
        });

        if (signInRes.status !== 200 || !signInRes.data || !signInRes.data.idToken) {
          return sendJson(res, 400, {
            error: 'Authentication failed. Please check credentials or sign up again.'
          });
        }

        const idToken = signInRes.data.idToken;
        const lookupRes = await callGoogleIdentity('accounts:lookup', { idToken: idToken });
        const user = lookupRes.data?.users?.[0];

        if (user && user.emailVerified) {
          return sendJson(res, 200, {
            success: true,
            verified: true,
            user: {
              email: email,
              name: user.displayName || payload.name || email.split('@')[0],
              phone: payload.phone || '',
              uid: user.localId,
              emailVerified: true
            }
          });
        }

        return sendJson(res, 200, {
          success: true,
          verified: false,
          message: 'Email has not yet been verified. Please tap the verification link in the email from Google.'
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    });
    return;
  }

  // 3. Resend official Google verification email
  if (pathname === '/api/auth/resend-verification' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const email = (payload.email || '').trim().toLowerCase();
        const password = (payload.password || '').trim();

        if (!email) {
          return sendJson(res, 400, { error: 'Email address is required.' });
        }

        // Attempt password-based token refresh
        let idToken = '';
        if (password) {
          const signInRes = await callGoogleIdentity('accounts:signInWithPassword', {
            email: email,
            password: password,
            returnSecureToken: true
          });
          if (signInRes.status === 200 && signInRes.data && signInRes.data.idToken) {
            idToken = signInRes.data.idToken;
          }
        }

        if (idToken) {
          const responderName = (payload.name || '').trim();
          if (responderName) {
            try {
              const updRes = await callGoogleIdentity('accounts:update', {
                idToken: idToken,
                displayName: responderName,
                returnSecureToken: true
              });
              if (updRes.status === 200 && updRes.data && updRes.data.idToken) {
                idToken = updRes.data.idToken;
              }
            } catch (updErr) {
              console.warn('[AUTH RESEND] Display name update error:', updErr.message);
            }
          }

          await callGoogleIdentity('accounts:sendOobCode', {
            requestType: 'VERIFY_EMAIL',
            idToken: idToken
          });
          return sendJson(res, 200, {
            success: true,
            message: `New official Google verification email sent to ${email}.`
          });
        }

        // Fallback: send password reset email which also verifies email identity
        await callGoogleIdentity('accounts:sendOobCode', {
          requestType: 'PASSWORD_RESET',
          email: email
        });

        return sendJson(res, 200, {
          success: true,
          message: `Official Google security verification email sent to ${email}.`
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    });
    return;
  }

  // 4. Sign in with Email and Password via Google Identity
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const email = (payload.email || '').trim().toLowerCase();
        const password = (payload.password || '').trim();

        if (!email || !password) {
          return sendJson(res, 400, { error: 'Email and password are required.' });
        }

        const signInRes = await callGoogleIdentity('accounts:signInWithPassword', {
          email: email,
          password: password,
          returnSecureToken: true
        });

        if (signInRes.status !== 200 || !signInRes.data || !signInRes.data.idToken) {
          return sendJson(res, 400, {
            error: 'Invalid email or password. Please verify your credentials or create a new account.'
          });
        }

        const idToken = signInRes.data.idToken;
        const lookupRes = await callGoogleIdentity('accounts:lookup', { idToken: idToken });
        const user = lookupRes.data?.users?.[0];

        return sendJson(res, 200, {
          success: true,
          user: {
            email: email,
            name: user?.displayName || email.split('@')[0],
            uid: signInRes.data.localId,
            emailVerified: !!user?.emailVerified
          }
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    });
    return;
  }

  // 5. Send Password Reset via Google Identity
  if (pathname === '/api/auth/forgot-password' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const email = (payload.email || '').trim().toLowerCase();
        if (!email) {
          return sendJson(res, 400, { error: 'Email address is required.' });
        }
        await callGoogleIdentity('accounts:sendOobCode', {
          requestType: 'PASSWORD_RESET',
          email: email
        });
        return sendJson(res, 200, {
          success: true,
          message: `Google password reset link dispatched to ${email}.`
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    });
    return;
  }

  if (pathname === '/api/casualties' && req.method === 'GET') {
    return sendJson(res, 200, {
      casualties: casualtiesStore,
      count: casualtiesStore.length
    });
  }

  if (pathname === '/api/sync' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const incoming = payload.casualties || [];
        // Upsert casualties by id
        for (const item of incoming) {
          const idx = casualtiesStore.findIndex(c => c.id === item.id);
          if (idx >= 0) {
            casualtiesStore[idx] = { ...casualtiesStore[idx], ...item, syncState: 'SYNCED_TO_CLOUD' };
          } else {
            casualtiesStore.push({ ...item, syncState: 'SYNCED_TO_CLOUD' });
          }
        }
        return sendJson(res, 200, {
          success: true,
          syncedCount: incoming.length,
          totalInMesh: casualtiesStore.length,
          timestamp: new Date().toISOString()
        });
      } catch (e) {
        return sendJson(res, 400, { error: 'Invalid JSON payload' });
      }
    });
    return;
  }

  if (pathname === '/api/synthesize' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const casualty = payload.casualty || (payload.tagNumber ? payload : {});
        const apiKey = getGeminiApiKey();

        if (apiKey) {
          try {
            const synthesis = await callGeminiSynthesis(casualty, apiKey);
            return sendJson(res, 200, {
              success: true,
              source: 'Cloud Gemini 2.5 Flash',
              synthesis: synthesis
            });
          } catch (cloudErr) {
            console.warn('[FieldPulse] Cloud Gemini call failed, returning structured clinical protocol:', cloudErr.message);
          }
        }

        // Offline / Fallback Clinical Protocol
        const fallbackSynthesis = `[TACTICAL CLINICAL TRAUMA DIRECTIVE]
Generated via Frontline Trauma Emergency Matrix for ${casualty.tagNumber || 'Unknown'} (${casualty.approximateAge || 'Patient'}, ${casualty.gender || 'Unknown'}):

1. Surgical Threat Assessment:
• Priority: ${casualty.category || 'IMMEDIATE'}
• Acute Pathophysiology: ${casualty.chiefComplaint || 'Major trauma indicated'}
• Vitals at Intake: RR ${casualty.respiratoryRate || 'N/A'}/min | Radial Pulse: ${casualty.pulsePresent ? 'PALPABLE' : 'ABSENT'} | Mental Status: ${casualty.mentalStatus || 'Unknown'}

2. Resuscitation & Pharmacotherapy:
• Fluid Protocol: 1g TXA (Tranexamic Acid) IV push within 3 hours of trauma if bleeding.
• Shock Management: Warm crystalloids or whole blood per medevac protocol.
• Primary Directive: ${casualty.nanoDirective || 'Maintain airway and hemodynamic stabilization.'}

3. Evacuation Routing & Sector Disposition:
• Transit Priority: ${casualty.category === 'IMMEDIATE' ? 'URGENT AIR MEDEVAC' : 'Priority Ground Transport'} to Trauma Center Level 1.
• Receiving Facility: St. Jude Disaster Base Hospital (Sector 04 North Corridor).`;

        return sendJson(res, 200, {
          success: true,
          source: 'Edge Disaster Protocol (0ms Offline Matrix)',
          synthesis: fallbackSynthesis
        });

      } catch (e) {
        return sendJson(res, 400, { error: 'Invalid request' });
      }
    });
    return;
  }

  if (pathname === '/auth/callback') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });
    return res.end(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Authenticating with Google...</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0F172A; color: #fff;">
  <div style="text-align: center; padding: 24px;">
    <div style="font-size: 22px; font-weight: 700; margin-bottom: 8px;">FieldPulse AI</div>
    <div style="font-size: 14px; color: #94A3B8;">Connecting Google Account...</div>
  </div>
  <script>
    (function() {
      try {
        const hash = window.location.hash.substring(1);
        const search = window.location.search.substring(1);
        const params = new URLSearchParams(hash || search);
        const idToken = params.get('id_token');
        const accessToken = params.get('access_token');
        const error = params.get('error') || params.get('error_description');

        if (window.opener) {
          window.opener.postMessage({
            type: 'GOOGLE_AUTH_CALLBACK',
            idToken: idToken,
            accessToken: accessToken,
            error: error
          }, window.location.origin);
          setTimeout(function() { window.close(); }, 500);
        } else {
          window.location.href = '/';
        }
      } catch (e) {
        console.error(e);
      }
    })();
  </script>
</body>
</html>`);
  }

  // Static File Serving
  let safePath = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[\/\\])+/, '');
  if (safePath === '/' || safePath === '\\') {
    safePath = '/index.html';
  }

  const filePath = path.join(PUBLIC_DIR, safePath);

  // Security: prevent directory traversal
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Access Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // SPA Fallback: serve index.html for unrecognized routes
      const indexPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexPath, (indexErr, content) => {
        if (indexErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('404 Not Found');
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(content);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    const headers = {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    };

    if (pathname === '/sw.js') {
      headers['Service-Worker-Allowed'] = '/';
      headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
    }

    res.writeHead(200, headers);

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`FieldPulse Multi-Platform server running at http://localhost:${PORT}`);
  console.log(`Public directory: ${PUBLIC_DIR}`);
});
