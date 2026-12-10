// Home-screen demo: a real game played entirely by bots, drawn from a cheater's point of view.
import { Game, DEFAULTS } from './sim.js';
import { draw } from './render.js';
import { randomLook } from './looks.js';

let G = null, raf = 0, last = 0, acc = 0, on = false, io = null, visible = true;
function newGame() {
  const names = ['Mr. Bose', 'Maya', 'Leo', 'Zara'];
  const players = names.map((n, i) => ({ pid: 'd' + i, name: n, bot: true, looks: { student: randomLook('student'), teacher: { coat: 'green', hat: 'none', glasses: 'halfmoon', face: 'mustache' } } }));
  G = new Game(players, 'd0', { ...DEFAULTS, rows: 4, cols: 5, examMin: 1.4, copySecs: 3, range: 3.5 });
}
function view() {
  const T = G.teacher;
  return {
    L: G.L, S: G.S, role: 'cheater', teacher: { x: T.x, y: T.y, aim: T.aim }, teacherName: 'Mr. Bose', tlook: T.look,
    deskItems: G.students.filter(s => s.pid && s.look.desk !== 'none').map(s => [s.seat.x, s.seat.y, s.look.desk]),
    students: G.students.map(s => ({ num: s.num, x: s.x, y: s.y, face: s.face, walking: s.walking, copying: !!s.copy, writing: s.writing > 0, topper: s.topper, name: s.pid ? s.name : '', known: s.known.size, out: s.out, look: s.pid ? s.look : null })),
    danger: 0, copyFrac: 0, smog: 0,
  };
}
function loop(t) {
  if (!on) return;
  const cv = document.getElementById('demo');
  if (cv && !io) { io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(cv); }
  if (cv && cv.offsetParent && visible && !document.hidden) {
    acc += Math.min(0.1, (t - (last || t)) / 1000);
    let ticked = false;
    while (acc > 1 / 30) { G.tick(1 / 30); acc -= 1 / 30; ticked = true; }
    if (G.over) newGame();
    if (ticked) draw(cv, view(), t / 1000); // the sim runs at 30 Hz, so redrawing between ticks shows nothing new
  }
  last = t; raf = requestAnimationFrame(loop);
}
export function startDemo() { if (on) return; on = true; if (!G) newGame(); last = 0; raf = requestAnimationFrame(loop); }
export function stopDemo() { on = false; cancelAnimationFrame(raf); }
