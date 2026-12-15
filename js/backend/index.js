// Wählt das Backend. Beide Varianten haben dieselbe Schnittstelle (siehe lokal.js).
// Mit ?backend=lokal in der Adresse lässt sich das lokale Backend erzwingen, etwa zum Testen
// mehrerer Tabs ohne Internet.

import { CONFIG } from '../config.js';
import { lokalesBackend } from './lokal.js';
import { supabaseBackend } from './supabase.js';

function waehleBackend() {
  const wunsch = new URLSearchParams(location.search).get('backend') || CONFIG.backend;
  if (wunsch === 'supabase') {
    if (CONFIG.supabaseUrl && CONFIG.supabaseKey) return supabaseBackend;
    console.warn('Supabase-URL oder -Schlüssel fehlt in js/config.js, nutze das lokale Backend.');
  }
  return lokalesBackend;
}

export const backend = waehleBackend();
