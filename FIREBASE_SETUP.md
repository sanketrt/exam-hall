# Turning on Google sign-in

Without this the game runs in guest mode: coins, looks and history live in the browser.

1. Go to https://console.firebase.google.com and create a project (Analytics not needed).
2. **Build → Authentication → Get started → Sign-in method → Google → Enable**, pick a support email, save.
3. **Authentication → Settings → Authorized domains**: add the domain the game is served from (e.g. `sanketr.com`). `localhost` is there already.
4. **Build → Firestore Database → Create database**, production mode, pick a region near your players.
5. **Firestore → Rules**: paste the contents of `firestore.rules` and publish.
6. **Project settings (gear) → General → Your apps → Web (</>)**: register an app (no hosting), copy the `firebaseConfig` object.
7. Paste it into `js/firebase-config.js`:

```js
export default {
  apiKey: "…",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "…",
  appId: "…",
};
```

These values are public by design; the Firestore rules keep each player's data private to them.
On a player's first sign-in, their guest coins and items move into their account.
