import { Game } from './game.js';
import * as THREE from 'three';

window.__THREE = THREE;
const game = new Game();

// convenient for poking at the scene from the console
window.addEventListener('DOMContentLoaded', () => {
  window.__GAME = window.__GAME || game;
});
