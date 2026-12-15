// Wählt das Backend. Beide Varianten haben dieselbe Schnittstelle (siehe lokal.js).

import { CONFIG } from '../config.js';
import { lokalesBackend } from './lokal.js';

function waehleBackend() {
  if (CONFIG.backend === 'supabase') {
    console.warn('Supabase ist noch nicht angebunden, nutze das lokale Backend.');
  }
  return lokalesBackend;
}

export const backend = waehleBackend();
