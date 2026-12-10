// UI boundary: only a manual read/export or a local file inspection. No restore writes.
import {captureBusinessPayload} from './backup3Capture.mjs';
import {encryptBackupText,decryptBackupText} from './backup3Envelope.mjs';
import {firestoreCodec,parseBusinessBackup,identifyLegacyBackup} from './backup3Data.mjs';

export const MAX_BACKUP_FILE_BYTES=23*1024*1024;
export function validateExportPassword(password,repeat,quiet){
  if(typeof password!=='string'||password.length<12||password.length>1024)throw Error('Hasło musi mieć od 12 do 1024 znaków.');
  if(password!==repeat)throw Error('Hasła muszą być identyczne.');
  if(quiet!==true)throw Error('Wstrzymaj zapisy innych urządzeń przed eksportem.');
}
export function backupFileName(createdAt){
  return 'FAMILY-backup-3.0-'+new Date(createdAt).toISOString().replace(/[:.]/g,'-')+'.json';
}
function summary(parsed){
  return {kind:'v3',createdAt:parsed.createdAt,...parsed.manifest};
}
export async function inspectBackup3Text(text,password,codec=firestoreCodec()){
  if(typeof text!=='string'||text.length>MAX_BACKUP_FILE_BYTES)throw Error('Nieprawidłowy rozmiar pliku.');
  const header=JSON.parse(text);
  if(header?.format==='family-backup-encrypted'){
    return summary(parseBusinessBackup(await decryptBackupText(text,password),codec));
  }
  return {kind:identifyLegacyBackup(text)};
}
export async function createBackup3File({adapter,password,repeat,quiet,codec=firestoreCodec(),createdAt=Date.now()}){
  validateExportPassword(password,repeat,quiet);
  const payload=await captureBusinessPayload(adapter,codec,createdAt);
  const fileText=await encryptBackupText(payload,password);
  const verified=await inspectBackup3Text(fileText,password,codec);
  return {fileText,filename:backupFileName(verified.createdAt),summary:verified};
}
