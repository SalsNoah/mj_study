import { parseUrl } from './replay.mjs';
import type { Problem } from '@/domain/types';

const KEY='mahjong-study:naga-imports:v1';
type HistoryRow={url:string; at:string};
export function nagaReportLink(value:string):string|null{
 try{return parseUrl(value).url;}catch{return null;}
}
export function readHistory(storage:Storage):HistoryRow[]{
 try{
  const entries:unknown=JSON.parse(storage.getItem(KEY)??'[]');
  if(!Array.isArray(entries))return [];
  return entries.flatMap(row=>{
   const url=typeof row?.url==='string'?nagaReportLink(row.url):null;
   return url&&typeof row.at==='string'&&Number.isFinite(Date.parse(row.at))?[{url,at:row.at}]:[];
  });
 }catch{return [];}
}
export function markRead(storage:Storage,url:string,at=new Date().toISOString()):HistoryRow[]{
 const canonical=parseUrl(url).url;
 const rows=[{url:canonical,at},...readHistory(storage).filter(r=>r.url!==canonical)];
 storage.setItem(KEY,JSON.stringify(rows));
 return rows;
}
export function reportHistory(rows:HistoryRow[],problems:Problem[]){
 const reports=new Map<string,{url:string;at:string;count:number}>();
 for(const row of rows)if(!reports.has(row.url))reports.set(row.url,{...row,count:0});
 for(const p of problems){
  if(!p.id.startsWith('naga_')&&!(p.title.startsWith('NAGA｜')&&p.explanation.startsWith('NAGA（')))continue;
  const url=nagaReportLink(p.sourceUrl);
  if(!url)continue;
  const entry=reports.get(url);
  if(entry)entry.count++;
  else reports.set(url,{url,at:p.createdAt,count:1});
 }
 return [...reports.values()].sort((a,b)=>b.at.localeCompare(a.at));
}
