import { store } from './store.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import { fmtMoney } from './util.js';
import { COUNTRIES } from './data.js';

const d = store.load();
const audio = new Audio();
audio.setVolume(d.settings.volume);
const ui = new UI(store, audio);
let game;
try {
  game = new Game(document.getElementById('c'), ui, audio, store);
} catch (e) {
  document.getElementById('ui').innerHTML = '<div class="screen"><div class="panel"><h3>WebGL is not available on this device.</h3><p>' + e.message + '</p></div></div>';
  throw e;
}
ui.setGame(game);
window.__game = game;
ui.menu();

// offline earnings from hired drivers
const hours = Math.min(8, (Date.now() - (d.lastSeen || Date.now())) / 3600000);
if (d.drivers > 0 && d.driverRoutes.length > 0 && hours > 0.05) {
  const earn = Math.round(d.drivers * hours * 1500);
  d.money += earn; store.save();
  setTimeout(() => { ui.toast('Your drivers earned ' + fmtMoney(earn, COUNTRIES[d.country]) + ' while you were away', 5, 'good'); ui.menu(); }, 600);
}
store.save();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { store.save(); if (ui.hudEl && !game.paused) ui.togglePause(); if (audio.ctx) audio.ctx.suspend(); }
  else if (audio.ctx) audio.ctx.resume();
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
window.__pause = () => { store.save(); if (ui.hudEl && !game.paused) ui.togglePause(); };
