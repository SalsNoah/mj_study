import { parseUrl } from './replay.mjs';

export const NAGA_MEMOS_KEY='mahjong-study:naga-memos:v1';
export const MEMO_LIMIT=1000;
export type ReportMemos=ReadonlyMap<string,string>;

export function readReportMemos(storage:Storage):ReportMemos{
 const serialized=storage.getItem(NAGA_MEMOS_KEY);
 if(serialized===null)return new Map();
 const rows:unknown=JSON.parse(serialized);
 if(!Array.isArray(rows))throw Error('メモを読み出せません。元のデータは変更していません。');
 const memos=new Map<string,string>();
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||typeof row[1]!=='string'||
     row[1].length>MEMO_LIMIT||!row[1].trim())throw Error('メモに読み出せない内容があります。');
  const {url}=parseUrl(row[0]);
  if(memos.has(url))throw Error('同じレポートのメモが重複しています。');
  memos.set(url,row[1]);
 }
 return memos;
}

export function saveReportMemo(storage:Storage,reportUrl:string,value:string,expected:string):ReportMemos{
 const {url}=parseUrl(reportUrl);
 if(value.length>MEMO_LIMIT)throw Error('メモは1000文字以内にしてください。');
 const next=new Map(readReportMemos(storage));
 if((next.get(url)??'')!==expected)throw Error('別の画面でメモが更新されています。最新のメモを確認してください。');
 const memo=value.trim();
 if(memo===expected)return next;
 if(memo)next.set(url,memo);
 else next.delete(url);
 storage.setItem(NAGA_MEMOS_KEY,JSON.stringify([...next]));
 return next;
}
