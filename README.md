# Exam Hall

A browser multiplayer game: one teacher, everyone else a cheater hidden among NPC students, copying answers without getting caught.

No server: the host's browser runs the game and others join peer-to-peer (PeerJS/WebRTC) with a room code.

Run locally: `python3 -m http.server` in this folder, then open http://localhost:8000.

## Coins, shop and accounts

Players earn coins after each exam and spend them in the shop on looks (only other cheaters see a student's look; the teacher sees everyone alike) and tools: skates (either role), energy drinks, smog and stun grenades (cheaters), mouse traps and binoculars (teacher). The host can switch tools off in the rules.
Guests keep everything in the browser. Signed-in players get cloud saves through Firebase (config in `js/firebase-config.js`, security rules in `firestore.rules`).
