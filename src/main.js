import './style.css';
import { Game } from './game/game.js';

const show = (e) => { const b = document.querySelector('#err'); b.hidden = false; b.textContent = `Błąd: ${e?.message || e} ${(e?.stack || '').split('\n')[1] || ''}`; };
addEventListener('error', (e) => show(e.error || e.message));
addEventListener('unhandledrejection', (e) => show(e.reason));

window.game = new Game();
