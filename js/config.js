// Einstellungen. Hier steht nur der öffentliche Schlüssel (anon/publishable key), niemals der
// service_role-Key.

export const CONFIG = {
  backend: 'supabase',
  supabaseUrl: 'https://afolkeiimtqzeckeyfok.supabase.co',
  supabaseKey: 'sb_publishable_NC5FN0vUJ0u8yT7WCrBwRw_57DDl_Xd',

  // Adresse des Spiels für „Einladen“. Ändert sie sich, auch qr.svg neu erzeugen:
  //   npx qrcode -t svg -o qr.svg -q 0 -d 0E1729 -l F3EEE3 <Adresse>
  adresse: 'https://jschulz91.github.io/Nachtschicht-am-Nordpol/',
};
