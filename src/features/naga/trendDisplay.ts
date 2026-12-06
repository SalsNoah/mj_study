import { inputDay, periodStart, type Entry, type Group } from './trends';
export type PeriodCounts={label:string;included:number;excluded:number};
export function pairedSubset(rows:Entry[],models:readonly string[],group:Group){
 const wanted=new Set(models), buckets=new Map<string,Entry[]>();
 for(const row of rows){
  if(!wanted.has(row.model))continue;
  const key=JSON.stringify([row.url,row.seat,row.date]);
  const bucket=buckets.get(key)??[];
  bucket.push(row);
  buckets.set(key,bucket);
 }
 const includedRows:Entry[]=[], counts=new Map<string,PeriodCounts>();
 for(const bucket of buckets.values()){
  const label=periodStart(bucket[0]!.date,group);
  const count=counts.get(label)??{label,included:0,excluded:0};
  if(wanted.size>=2&&bucket.length===wanted.size&&new Set(bucket.map(row=>row.model)).size===wanted.size){
   count.included++;includedRows.push(...bucket);
  }else count.excluded++;
  counts.set(label,count);
 }
 return {rows:includedRows,periods:[...counts.values()].sort((a,b)=>b.label.localeCompare(a.label))};
}
export function inclusiveDateRange(days:number,now=new Date()){
 const start=new Date(now);
 start.setDate(start.getDate()-(days-1));
 return {from:inputDay(start),to:inputDay(now)};
}
const dayMs=86_400_000;
export function calendarCoordinate(label:string){
 return Date.parse((label.length===7?label+'-01':label)+'T00:00:00Z')/dayMs;
}
function nextPeriod(label:string,group:Group){
 if(group==='month'){
  const [y,m]=label.split('-').map(Number);
  return m===12?String(y!+1).padStart(4,'0')+'-01':String(y).padStart(4,'0')+'-'+String(m!+1).padStart(2,'0');
 }
 return new Date((calendarCoordinate(label)+(group==='week'?7:1))*dayMs).toISOString().slice(0,10);
}
export function uninterrupted<T extends {label:string}>(points:T[],group:Group):T[][]{
 const segments:T[][]=[];
 for(const point of points){
  const last=segments.at(-1);
  if(last&&nextPeriod(last.at(-1)!.label,group)===point.label)last.push(point);
  else segments.push([point]);
 }
 return segments;
}
