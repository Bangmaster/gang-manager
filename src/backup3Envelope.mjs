// Candidate FAMILY BACKUP 3.0 encrypted file envelope.
// This module does not access Firestore, classify data, or authorize a restore.
const FORMAT = 'family-backup-encrypted';
const VERSION = 3;
const ITERATIONS = 600000;
const MAX_PAYLOAD_BYTES = 16 * 1024 * 1024; // candidate mobile bound; measure before integration
const MAX_FILE_CHARS = Math.ceil((MAX_PAYLOAD_BYTES + 16) / 3) * 4 + 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const aad = encoder.encode(`${FORMAT}|${VERSION}|PBKDF2-SHA256|${ITERATIONS}|AES-256-GCM`);
function cryptoApi() {
  // Modern secure-context browsers and Node >= 20 (offline tests).
  if (typeof crypto === 'undefined' || !crypto.subtle) throw new Error('Brak bezpiecznej kryptografii Web Crypto.');
  return crypto;
}
function passwordBytes(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024)
    throw new Error('Hasło musi mieć od 12 do 1024 znaków.');
  return encoder.encode(password);
}
function base64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(out);
}
function unbase64(value, expectedLength, maxLength) {
  if (typeof value !== 'string' || !value.length || value.length % 4 !== 0 || value.length > Math.ceil(maxLength / 3) * 4)
    throw new Error('Nieprawidłowy rozmiar pola kopii.');
  // Avoid running an unbounded regular expression on a large encrypted payload.
  const decoded = atob(value);
  const bytes = Uint8Array.from(decoded, c => c.charCodeAt(0));
  if ((expectedLength !== null && bytes.length !== expectedLength) || bytes.length > maxLength || base64(bytes) !== value)
    throw new Error('Nieprawidłowe kodowanie pola kopii.');
  return bytes;
}
async function derive(password, salt, usage) {
  const api = cryptoApi(), secret = passwordBytes(password);
  try {
    const key = await api.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
    return await api.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS}, key,
      {name:'AES-GCM',length:256}, false, [usage]);
  } finally { secret.fill(0); }
}
// Caller must provide the already validated, classified, type-preserving backup payload.
// Deliberately use raw text, not JSON.stringify on Firestore objects.
export async function encryptBackupText(payloadText, password) {
  if (typeof payloadText !== 'string' || !payloadText.length || payloadText.length > MAX_PAYLOAD_BYTES)
    throw new Error('Nieprawidłowa wielkość danych kopii.');
  const bytes = encoder.encode(payloadText);
  if (bytes.length > MAX_PAYLOAD_BYTES) throw new Error('Kopia przekracza limit rozmiaru.');
  try {
    const api = cryptoApi();
    const salt = api.getRandomValues(new Uint8Array(16));
    const iv = api.getRandomValues(new Uint8Array(12));
    const key = await derive(password, salt, 'encrypt');
    const ciphertext = new Uint8Array(await api.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,bytes));
    return JSON.stringify({format:FORMAT,version:VERSION,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,
      cipher:'AES-256-GCM',salt:base64(salt),iv:base64(iv),ciphertext:base64(ciphertext)});
  } finally { bytes.fill(0); }
}
export async function decryptBackupText(fileText, password) {
  if (typeof fileText !== 'string' || fileText.length > MAX_FILE_CHARS) throw new Error('Nieprawidłowy rozmiar pliku.');
  let e;
  try { e = JSON.parse(fileText); } catch { throw new Error('Nieprawidłowy format pliku.'); }
  if (!e || typeof e !== 'object' || Array.isArray(e) || Object.keys(e).sort().join(',') !== 'cipher,ciphertext,format,iterations,iv,kdf,salt,version' ||
    e.format !== FORMAT || e.version !== VERSION || e.kdf !== 'PBKDF2-SHA256' || e.iterations !== ITERATIONS || e.cipher !== 'AES-256-GCM')
    throw new Error('Nieobsługiwany format lub wersja zaszyfrowanej kopii.');
  const salt = unbase64(e.salt,16,16), iv = unbase64(e.iv,12,12);
  const ciphertext = unbase64(e.ciphertext,null,MAX_PAYLOAD_BYTES+16);
  if (ciphertext.length <= 16) throw new Error('Niepełny plik kopii.');
  const key = await derive(password,salt,'decrypt');
  let plain;
  try {
    plain = new Uint8Array(await cryptoApi().subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,ciphertext));
    return decoder.decode(plain);
  } catch { throw new Error('Nieprawidłowe hasło albo uszkodzona kopia.'); }
  finally { plain?.fill(0); }
}
