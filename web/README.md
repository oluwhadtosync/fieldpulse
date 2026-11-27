# FieldPulse Web Client (#BuildHybridAI)

This directory contains the Progressive Web App (PWA) client for FieldPulse, built with Firebase AI Logic for hybrid on-device (Chrome built-in Gemini Nano) and cloud (Gemini 3.8 Flash / 3.5 Flash Lite) inference.

See the main repository [README.md](../README.md) for complete architecture diagrams, Firebase configuration instructions, and the Chrome Gemini Nano setup guide.

## Quick Start
```bash
npm install
npm run serve
```
Visit `http://localhost:5000` in Google Chrome (or the custom port specified by `PORT`).

## Configuration
Edit [`public/firebase-config.js`](public/firebase-config.js) to paste your web app credentials (`appId`, `apiKey`) and reCAPTCHA Enterprise site key from the Firebase Console. No private secrets are required.

## Cloud Run & Firebase Hosting Deployments
- **Main Production Deployment**: Google Cloud Run at `https://fieldpulse-web-948323998513.europe-west1.run.app`.
- **Alternative Firebase Hosting**: Configured via `firebase.json` for optional deployment to `https://fieldpulse-093d.web.app`.
