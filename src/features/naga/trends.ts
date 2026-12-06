import { nagaReportLink } from './history';

const KEY='mahjong-study:naga-trends:v1';
export const metrics=[['bad','悪手率','%'],['similar','類似度',''],['match','一致率','%']] as const;
export type Entry={url:string; date:string; seat:string; model:string; bad:number; similar:number; match:number};
export type Group='day'|'week'|'month';
export type ReportSeat=Pick<Entry,'url'|'seat'>;
const sameSeat=(a:ReportSeat,b:ReportSeat)=>a.url===b.url&&a.seat===b.seat;
export const entryKey=(r:Pick<Entry,'url'|'seat'|'model'>)=>JSON.stringify([r.url,r.seat,r.model]);
export function inputDay(now=new Date()){
 const pad=(n:number)=>String(n).padStart(2,'0');
 return [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
}
export function validDate(date:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const d=new Date(date+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===date;
}
export function parseEntry(row:unknown):Entry|null{
 if(typeof row!=='object'||row===null)return null;
 const r=row as Partial<Entry>;
 const url=typeof r.url==='string'?nagaReportLink(r.url):null;
 if(!url||typeof r.date!=='string'||!validDate(r.date)||!['0','1','2','3'].includes(r.seat??'')||
  typeof r.model!=='string'||!r.model.trim()||r.model.trim().length>36||
  !metrics.every(([k])=>typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]!>=0&&r[k]!<=100))return null;
 return {url,date:r.date,seat:r.seat!,model:r.model.trim(),bad:r.bad!,similar:r.similar!,match:r.match!};
}
export function readTrends(storage:Storage){
 const serialized=storage.getItem(KEY);
 if(serialized===null)return [];
 const raw:unknown=JSON.parse(serialized);
 if(!Array.isArray(raw))throw Error('指標の記録を読み出せません。元のデータは変更していません。');
 const records=raw.map(parseEntry);
 if(records.some(r=>r===null))throw Error('指標の記録に読み出せない内容があります。元のデータは変更していません。');
 return records as Entry[];
}
/** Remove only confirmed keys; retain the exact raw values of every other row. */
export function deleteTrends(storage:Storage,keys:readonly string[]){
 const raw:unknown=JSON.parse(storage.getItem(KEY)??'[]');
 if(!Array.isArray(raw))throw Error('保存済みの記録を読み出せません。');
 const parsed=raw.map(parseEntry);
 if(parsed.some(r=>r===null))throw Error('保存済みの記録を読み出せません。');
 const selected=new Set(keys);
 const retain=parsed.map(row=>!selected.has(entryKey(row!)));
 if(retain.includes(false))storage.setItem(KEY,JSON.stringify(raw.filter((_,i)=>retain[i])));
 return (parsed as Entry[]).filter((_,i)=>retain[i]);
}
export function saveTrend(storage:Storage,row:Entry){
 const validated=parseEntry(row);
 if(!validated)throw Error('レポートURL・対局日・席・NAGAタイプと、0〜100の指標をすべて確認してください。');
 const entries=[...readTrends(storage).filter(r=>entryKey(r)!==entryKey(validated)),validated];
 storage.setItem(KEY,JSON.stringify(entries));
 return entries;
}
/** A reload must not overwrite any saved date or score for this report, seat and model. */
export function registerTrends(storage:Storage,entries:Entry[]){
 const previous=readTrends(storage), rows=[...previous], keys=new Set(previous.map(entryKey)), added=new Set<string>();
 for(const entry of entries){
  const row=parseEntry(entry);
  if(!row)throw Error('指標を検証できませんでした。');
  const key=entryKey(row);
  if(!keys.has(key)){keys.add(key);added.add(key);rows.push(row);}
 }
 if(added.size)storage.setItem(KEY,JSON.stringify(rows));
 return added;
}
export function registerTrend(storage:Storage,entry:Entry){
 return registerTrends(storage,[entry]).size>0;
}
export function changeTrendDate(storage:Storage,report:ReportSeat,date:string,models:string[]){
 if(!validDate(date))throw Error('日付を確認してください。');
 const previous=readTrends(storage);
 const rows=previous.map(r=>sameSeat(r,report)&&models.includes(r.model)?{...r,date}:r);
 if(rows.some((r,i)=>r.date!==previous[i]?.date))storage.setItem(KEY,JSON.stringify(rows));
 return rows;
}
export function periodStart(date:string,group:Group){
 if(group==='day')return date;
 if(group==='month')return date.slice(0,7);
 const d=new Date(date+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
 return d.toISOString().slice(0,10);
}
export function summarize(rows:Entry[],group:Group){
 const buckets=new Map<string,{label:string;count:number;bad:number;similar:number;match:number}>();
 for(const row of rows){
  const label=periodStart(row.date,group);
  const b=buckets.get(label)??{label,count:0,bad:0,similar:0,match:0};
  b.count++;
  for(const [k] of metrics)b[k]+=row[k];
  buckets.set(label,b);
 }
 return [...buckets.values()].sort((a,b)=>a.label.localeCompare(b.label)).map(b=>({
  ...b,bad:b.bad/b.count,similar:b.similar/b.count,match:b.match/b.count,
 }));
}
