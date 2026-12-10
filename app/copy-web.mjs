// Copy the website into www/ so the app ships the game inside it (plays offline from the first launch).
import { cpSync, rmSync, mkdirSync } from 'node:fs';
const root = new URL('../', import.meta.url), out = new URL('www/', import.meta.url);
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const f of ['index.html', 'guide.html', 'style.css', 'site.webmanifest', 'js', 'img']) cpSync(new URL(f, root), new URL(f, out), { recursive: true });
console.log('copied the site into app/www');
