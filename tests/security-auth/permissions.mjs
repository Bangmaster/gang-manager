// Isolated policy contract; not production rules or a deployed API.
const common=['gang.read','collections.read','duplicates.read','exchanges.read','history.summary','battles.read','event.read','presence.self','notifications.self','chat.self','exchange.confirm.self'];
const staff=['collections.edit','event.edit','event.reset','scanner.import','decks.edit','exchange.generate','exchange.publish','exchange.close','exchange.edit','exchange.confirm.other','battles.edit','gangs.manage','report.read','roster.edit','calendar.manage','tactics.manage','notifications.broadcast','device.logs.read','device.block'];
const owner=['season.reset','backup.create','backup.list','backup.read','backup.export','backup.restore','backup.delete','accounts.manage','exchange.audit.read'];
export const OPERATIONS=Object.freeze([...common,...staff,...owner]);
const allowed={admin:new Set(OPERATIONS),deputy:new Set([...common,...staff]),member:new Set(common)};
export function allows(role,op){
 return typeof role==='string'&&typeof op==='string'&&Object.hasOwn(allowed,role)&&allowed[role].has(op);
}
export function requireOperation(actor,op,targetUid){
 if(!actor||!allows(actor.role,op))throw Error('forbidden');
 if(['exchange.confirm.self','presence.self','notifications.self','chat.self'].includes(op)&&(!targetUid||targetUid!==actor.uid))throw Error('forbidden');
}
export function validateConfirmation(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).sort().join(',')!=='roundId,senderUid,value,version'||typeof input.roundId!=='string'||!(/^[a-zA-Z0-9_-]{1,80}$/).test(input.roundId)||typeof input.senderUid!=='string'||!(/^[a-zA-Z0-9_-]{1,80}$/).test(input.senderUid)||typeof input.value!=='boolean'||!Number.isSafeInteger(input.version)||input.version<0)throw Error('invalid-command');
}
