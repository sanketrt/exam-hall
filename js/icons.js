// Hand-drawn item icons (viewBox 0 0 48 48).
const svg = body => `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" class="ico">${body}</svg>`;
export const ICONS = {
  skates: svg(`
    <path d="M12 6h13c2 0 3 1 3 3v13l9 3c3 1 5 3 5 6v3H8V9c0-2 2-3 4-3z" fill="#e8517a"/>
    <path d="M12 6h13c2 0 3 1 3 3v4H8V9c0-2 2-3 4-3z" fill="#f7f2ea"/>
    <path d="M15 17l6-2M15 22l7-2M15 27l8-2" stroke="#f7f2ea" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="7" y="33" width="36" height="4" rx="2" fill="#3b3f48"/>
    <circle cx="14" cy="40" r="5" fill="#f0c94a" stroke="#3b3f48" stroke-width="2"/><circle cx="35" cy="40" r="5" fill="#f0c94a" stroke="#3b3f48" stroke-width="2"/>`),
  drink: svg(`
    <path d="M14 7h20l2 4v28l-2 4H14l-2-4V11z" fill="#2c6be0"/>
    <path d="M14 7h20l2 4H12z" fill="#c9d2de"/><rect x="21" y="4" width="8" height="3" rx="1.2" fill="#9aa5b4"/>
    <path d="M12 39h24l-2 4H14z" fill="#c9d2de"/>
    <path d="M12 11h3v28h-3z" fill="#fff" opacity=".2"/>
    <path d="M27 13l-8 13h6l-3 11 9-14h-6l3-10z" fill="#ffe14a" stroke="#1d3f8a" stroke-width="1.2" stroke-linejoin="round"/>`),
  smog: svg(`
    <circle cx="33" cy="10" r="6" fill="#b9bcc4"/><circle cx="40" cy="15" r="5" fill="#c9ccd3"/><circle cx="27" cy="6" r="4" fill="#d4d6dc"/>
    <rect x="12" y="15" width="18" height="29" rx="6" fill="#4d6b3c"/>
    <path d="M12 23h18M12 30h18M12 37h18" stroke="#3a5230" stroke-width="2"/>
    <rect x="15" y="11" width="12" height="6" rx="1.5" fill="#8a9099"/>
    <path d="M27 13h5l3 9" stroke="#8a9099" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="13" cy="12" r="3.5" fill="none" stroke="#f0c94a" stroke-width="2"/>
    <rect x="16" y="18" width="3" height="22" rx="1.5" fill="#fff" opacity=".15"/>`),
  binoculars: svg(`
    <rect x="19" y="14" width="10" height="9" rx="2" fill="#4a505a"/>
    <path d="M8 18c0-3 2-5 5-5h4c2 0 3 1 3 3v22H6V24z" fill="#2b2f36"/>
    <path d="M40 18c0-3-2-5-5-5h-4c-2 0-3 1-3 3v22h14V24z" fill="#2b2f36"/>
    <rect x="11" y="8" width="7" height="7" rx="1.5" fill="#4a505a"/><rect x="30" y="8" width="7" height="7" rx="1.5" fill="#4a505a"/>
    <circle cx="13" cy="38" r="7.5" fill="#2b2f36"/><circle cx="35" cy="38" r="7.5" fill="#2b2f36"/>
    <circle cx="13" cy="38" r="5" fill="#5fb7ff"/><circle cx="35" cy="38" r="5" fill="#5fb7ff"/>
    <circle cx="11.5" cy="36.5" r="1.7" fill="#fff" opacity=".8"/><circle cx="33.5" cy="36.5" r="1.7" fill="#fff" opacity=".8"/>`),
  stun: svg(`
    <path d="M36 4l2 7 7-2-5 6 6 4-8 1 1 7-5-5-4 6" fill="#ffe36e" opacity=".95"/>
    <rect x="10" y="16" width="20" height="28" rx="4" fill="#7d8590"/>
    <rect x="10" y="16" width="20" height="5" rx="2" fill="#5b626c"/><rect x="10" y="39" width="20" height="5" rx="2" fill="#5b626c"/>
    <g fill="#2b2f36"><circle cx="15" cy="26" r="1.8"/><circle cx="20" cy="26" r="1.8"/><circle cx="25" cy="26" r="1.8"/><circle cx="15" cy="32" r="1.8"/><circle cx="20" cy="32" r="1.8"/><circle cx="25" cy="32" r="1.8"/></g>
    <rect x="14" y="11" width="10" height="6" rx="1.5" fill="#a3aab4"/>
    <path d="M24 13h5l2 10" stroke="#a3aab4" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="12" cy="10" r="3.2" fill="none" stroke="#f0c94a" stroke-width="2"/>`),
  trap: svg(`
    <g transform="rotate(-12 24 24)">
      <rect x="11" y="3" width="26" height="42" rx="3" fill="#8a5a2b"/>
      <rect x="11" y="3" width="26" height="40" rx="3" fill="#d9a35c"/>
      <path d="M15 8c3 6-1 12 1 18s-1 11 0 15M30 7c-2 7 2 12 0 19s2 10 1 15M22 9c1 4 0 7 1 10" stroke="#c18a45" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M15 25V7.5h18V25" fill="none" stroke="#5d6470" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M15 25V7.5h18V25" fill="none" stroke="#dfe4ec" stroke-width="2" stroke-linejoin="round"/>
      <path d="M12.5 25.5h23" stroke="#6b7380" stroke-width="2.2" stroke-linecap="round"/>
      <g fill="none" stroke="#c4cad4" stroke-width="1.5"><ellipse cx="15" cy="25.5" rx="2.4" ry="3.2"/><ellipse cx="18" cy="25.5" rx="2.4" ry="3.2"/><ellipse cx="30" cy="25.5" rx="2.4" ry="3.2"/><ellipse cx="33" cy="25.5" rx="2.4" ry="3.2"/></g>
      <path d="M24 8v25" stroke="#aeb5c0" stroke-width="1.6" stroke-linecap="round"/>
      <rect x="18.5" y="32" width="11" height="8" rx="1.6" fill="#e6c25a" stroke="#a5852b" stroke-width="1.3"/>
      <circle cx="24" cy="33" r="1.3" fill="#7d6420"/>
    </g>`),
};
export const icon = (id, cls = '') => { const s = document.createElement('span'); s.className = 'icw ' + cls; s.innerHTML = ICONS[id] || ''; return s; };
