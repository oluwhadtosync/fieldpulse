# FieldPulse AI's backend: Firebase

This app's data is on Firebase, set up by the phone app's Backend helper. Keep it there: never move it to another database, and never ask the user for Firebase keys or passwords.

## Firebase
1. Write `backend.json` at the project root:
   {"database": "firebase", "auth": ["email", "google"], "firestore": true, "rules": "firestore.rules", "rulesSummary": ["…"], "serviceAccount": false}
2. Write the Firestore rules with the least access that works: signed-in users reach only their own data; never `allow read, write: if true`, never test-mode dates. The admin is oluwhadtosync@gmail.com: `request.auth.token.email == "oluwhadtosync@gmail.com" && request.auth.token.email_verified == true`.
3. Add Firebase to the app (Google services plugin, Firebase BoM, firebase-auth, firebase-firestore; Credential Manager for Google sign-in). Backend puts app/google-services.json in place; don't create or edit it.
4. End your reply with this line on its own: [[backend]]
Backend then does the setup and reports back in the chat, in a message that starts with "Backend". Build and check the app after that report.
