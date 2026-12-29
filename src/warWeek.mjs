// Polish calendar weeks shared by weekly views and WALKI statistics.
const dateFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Warsaw",year:"numeric",month:"2-digit",day:"2-digit"});
const isoDate=ts=>{const parts=Object.fromEntries(dateFmt.formatToParts(ts).map(p=>[p.type,p.value]));return parts.year+"-"+parts.month+"-"+parts.day;};
export const shiftDay=(day,n)=>new Date(Date.parse(day+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
export function weekKey(ts){const day=isoDate(ts);return shiftDay(day,-((new Date(day+"T00:00:00Z").getUTCDay()+6)%7));}
