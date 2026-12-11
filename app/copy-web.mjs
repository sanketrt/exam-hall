// Copy the website into www/ so the app ships the game inside it (plays offline from the first launch).
import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url), out = new URL('www/', import.meta.url);
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const f of ['index.html', 'guide.html', 'privacy.html', 'terms.html', 'style.css', 'site.webmanifest', 'js', 'img']) cpSync(new URL(f, root), new URL(f, out), { recursive: true });
// The app compares this with the newest GitHub release to offer updates (same numbering as the APK workflow).
const env = process.env, version = env.APP_VERSION_NAME || (env.GITHUB_RUN_NUMBER ? `1.0.${env.GITHUB_RUN_NUMBER}` : 'dev');
const channel = env.APP_CHANNEL || 'github'; // 'play': installed from the Play Store, which handles updates itself
writeFileSync(new URL('version.json', out), JSON.stringify({ version, channel }) + '\n');
console.log(`copied the site into app/www (version ${version}, ${channel})`);
