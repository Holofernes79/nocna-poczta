import './style.css';
import { Game } from './game/game.js';

let gone; const box = document.querySelector('#err'); box.addEventListener('click', () => { box.hidden = true; });
const show = (e) => { const b = box; clearTimeout(gone); gone = setTimeout(() => { b.hidden = true; }, 15000); /* it must not cover the race for good */ b.hidden = false; b.textContent = `Błąd: ${e?.message || e} ${(e?.stack || '').split('\n')[1] || ''}`; };
addEventListener('error', (e) => show(e.error || e.message));
addEventListener('unhandledrejection', (e) => show(e.reason));

window.game = new Game();
