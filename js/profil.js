// Das eigene Profil liegt im Browser. Mit ?slot=2 in der Adresse bekommt ein Tab ein eigenes
// Profil, so lassen sich mehrere Wichtel auf einem Rechner testen.

const slot = new URLSearchParams(location.search).get('slot');
const SCHLUESSEL = 'nan-profil' + (slot ? `-${slot}` : '');

export function ladeProfil() {
  try {
    const profil = JSON.parse(localStorage.getItem(SCHLUESSEL));
    return profil && profil.id && profil.name ? profil : null;
  } catch {
    return null;
  }
}

export function speichereProfil(profil) {
  localStorage.setItem(SCHLUESSEL, JSON.stringify(profil));
}

export function loescheProfil() {
  localStorage.removeItem(SCHLUESSEL);
}
