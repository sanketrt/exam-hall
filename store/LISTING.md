# Google Play listing: Exam Hall

Everything to paste into Play Console. Images are in this folder.

## Main store listing

**App name** (30 max): `Exam Hall`

**Short description** (80 max):
`One teacher, everyone else cheating. Sneak, copy answers and don't get caught.`

**Full description** (4000 max):

```
One teacher. Everyone else is cheating.

Exam Hall is a sneaky multiplayer party game for friends. One player is the teacher, patrolling the dark hall with a cone of vision. Everyone else is a cheater hiding among dozens of honest students, trying to copy every answer before the bell.

AS A CHEATER
• Find the topper, or another cheater who already has answers, and copy from them
• Stay out of the teacher's green vision cone: if they see you out of your seat, you're on their list
• Be back in your seat when the bell rings, or hand in early and slip out
• Throw smog to blind the teacher, stun them for a few seconds, or drink an energy drink to dash

AS THE TEACHER
• Patrol the dark hall and aim your vision
• Spot the students who move, turn their heads or wander from their desks
• Note their IDs: name enough real cheaters before the bell to win
• Set mousetraps in the aisles to catch sneaky runners

FEATURES
• Real-time multiplayer: share a 5-letter room code or invite link
• No internet? Play nearby by scanning QR codes, phone to phone
• Bots fill empty seats, so you can practise alone
• Earn coins every game and spend them on looks and tools
• Landscape controls built for phones: joystick, action buttons and a minimap
• Optional Google sign-in keeps your coins and history across devices
• Also plays in any browser at sanketr.com/exhall
• No ads, no tracking

Grab some friends, pick a teacher, and see who gets caught.
```

**App icon:** `icon-512.png`
**Feature graphic:** `feature-graphic.png`
**Phone screenshots** (in this order): `phone-1-cheater.png`, `phone-2-teacher.png`, `phone-3-home.png`, `phone-4-lobby.png`, `phone-5-shop.png`

**Category:** Game > Casual (or Party). **Tags:** Multiplayer, Party, Stealth, Casual.
**Website:** https://sanketr.com/exhall/
**Privacy policy:** https://sanketr.com/exhall/privacy
**Contact email:** your developer email (shown publicly on the listing).

## App content (Policy > App content)

**Privacy policy:** https://sanketr.com/exhall/privacy

**Ads:** No, the app does not contain ads.

**App access:** All functionality is available without special access (sign-in is optional; a reviewer can play as a guest with bots).

**Target audience and content:** ages 13 and over (13–15, 16–17, 18+). Not designed for children, so the Families policy doesn't apply. Choosing under-13 groups would add the Families requirements.

**Content rating (IARC questionnaire):** category "Game". Answer No to violence, blood, sexual content, profanity, drugs, gambling and fear. Notes:
- Users can interact: **Yes** (players in a room see each other's chosen names; there is no chat).
- Shares location: **No**. Digital purchases: **No** (coins can't be bought).
- Expected rating: Everyone / PEGI 3.

**Data safety:**
- Does the app collect or share user data? **Yes, collects** (shares: **No**).
- Encrypted in transit: **Yes**. Users can request deletion: **Yes** (in-app "Delete my account" and https://sanketr.com/exhall/privacy#delete).
- Data types, all **optional** (only when signing in), purpose **App functionality** and **Account management**, not used for ads or analytics:
  - Personal info > **Name**
  - Personal info > **Email address**
  - Personal info > **User IDs**
  - Photos and videos > none (the profile picture is a link from Google; answer Personal info > Other info if asked)
  - App activity > **Other actions** (game history, coins, items)
  - App info and performance > none
- Camera: used only on-device to scan QR codes; not collected.

**Account deletion URL:** https://sanketr.com/exhall/privacy#delete

**Government app / financial features / health / news:** No.

## Releases

Each push to `main` that changes the game builds `ExamHall-play-1.0.N.aab`. Download it from the GitHub Actions run
(Actions > Android APK > the run > Artifacts > `play-bundle-1.0.N`), unzip it and upload the `.aab`.
Play builds have the self-update check switched off; Play updates them.
