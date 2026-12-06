import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { inputDay, metrics, type Entry } from './trends';
import { winds } from './replay.mjs';
import './history-ui.css';

export const NagaHistoryTrends = createContext<readonly Entry[]>([]);
type Report = {url:string;at:string;count:number};
export function ReportHistory({reports,memos,currentUrl,renderMemo}:{
 reports:readonly Report[];memos:ReadonlyMap<string,string>;currentUrl?:string;renderMemo:(url:string)=>ReactNode;
}){
 const records=useContext(NagaHistoryTrends);
 const [query,setQuery]=useState('');
 const [day,setDay]=useState('');
 const [copy,setCopy]=useState<{url:string;status:string;failed?:boolean}|null>(null);
 const groups=useMemo(()=>{
  const result=new Map<string,{report:Report;rows:Entry[]}>();
  for(const report of reports)result.set(report.url,{report,rows:[]});
  for(const entry of records){
   const group=result.get(entry.url);
   if(group)group.rows.push(entry);
   else result.set(entry.url,{report:{url:entry.url,at:'',count:0},rows:[entry]});
  }
  for(const url of memos.keys())if(!result.has(url))result.set(url,{report:{url,at:'',count:0},rows:[]});
  return [...result.values()].sort((a,b)=>(b.report.at||b.rows.map(x=>x.date).sort().at(-1)||'').localeCompare(a.report.at||a.rows.map(x=>x.date).sort().at(-1)||''));
 },[reports,records,memos]);
 const needle=query.normalize('NFKC').trim().toLocaleLowerCase('ja');
 const shown=groups.filter(({report,rows})=>{
  const imported=report.at?inputDay(new Date(report.at)):'';
  return (!day||day===imported||rows.some(r=>r.date===day)) &&
   (!needle||[memos.get(report.url)??'',report.url].some(s=>s.normalize('NFKC').toLocaleLowerCase('ja').includes(needle)));
 });
 async function copyUrl(url:string){
  try{await navigator.clipboard.writeText(url);setCopy({url,status:'URLをコピーしました。'});}
  catch{setCopy({url,status:'自動コピーできませんでした。下のURLを選択してコピーできます。',failed:true});}
 }
 return <details className="panel naga-report-history">
  <summary>読み込んだレポートのURL一覧（{groups.length}件）</summary>
  <p className="hint">このブラウザーの牌譜を、メモや日にちで探せます。</p>
  <div className="naga-history-filters">
   <label className="field">メモ・URLで検索<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="例：押し引き" /></label>
   <label className="field">読み込み日・記録日<input type="date" value={day} onInput={e=>setDay(e.currentTarget.value)} onChange={e=>setDay(e.currentTarget.value)} /></label>
   {(query||day)&&<button type="button" className="btn btn-sm" onClick={()=>{setQuery('');setDay('');}}>検索条件をクリア</button>}
  </div>
  {(query||day)&&<p className="hint" role="status">{shown.length}件が一致</p>}
  {shown.length?<ul className="naga-history naga-report-cards">{shown.map(({report:r,rows})=><li key={r.url}>
   <p className="hint">{r.at?'読み込み：'+new Date(r.at).toLocaleString('ja-JP'):'読み込み履歴なし'} · 登録済み {r.count}件</p>
   <div className="naga-saved">
    <a className="naga-report-link" href={r.url} target="_blank" rel="noopener noreferrer">NAGA公式レポートを開く</a>
    <button className="btn btn-sm" type="button" onClick={()=>void copyUrl(r.url)}>URLをコピー</button>
   </div>
   {copy?.url===r.url&&<p role={copy.failed?'alert':'status'} className="hint">{copy.status}</p>}
   {copy?.url===r.url&&copy.failed&&<label className="field">元レポートURL<input readOnly value={r.url} onFocus={e=>e.currentTarget.select()}/></label>}
   {currentUrl===r.url?<div><p className="naga-history-memo">{memos.get(r.url)||'メモはまだありません。'}</p><a href="#naga-current-memo" onClick={e=>{e.preventDefault();document.getElementById('naga-current-memo')?.focus();}}>読み込んだ牌譜のメモを開く</a></div>:renderMemo(r.url)}
   {rows.length>0&&<details>
    <summary>席・タイプごとの指標（{rows.length}件）</summary>
    {winds.map((wind,i)=>{
     const list=rows.filter(row=>Number(row.seat)===i).sort((a,b)=>b.date.localeCompare(a.date)||a.model.localeCompare(b.model,'ja'));
     return list.length>0&&<div key={wind} className="naga-history-seat"><strong>東1局 {wind}家</strong><ul>{list.map((row,j)=><li key={row.model+j}><strong>{row.model}</strong> <time dateTime={row.date}>{row.date}</time><br/>{metrics.map(([k,label,unit])=>label+' '+row[k].toFixed(1)+unit).join(' ／ ')}</li>)}</ul></div>;
    })}
   </details>}
  </li>)}</ul>:<p className="hint">{groups.length?'条件に合う牌譜がありません。':'まだ読み込み履歴はありません。'}</p>}
 </details>;
}
