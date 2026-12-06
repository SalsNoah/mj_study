import type { ReportMetrics } from './reportMetrics';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { winds } from './replay.mjs';
import { changeTrendDate, deleteTrends, entryKey, metrics, readTrends, validDate, type Entry, type ReportSeat } from './trends';
import { TrendDashboard } from './TrendDashboard';
import { NagaHistoryTrends } from './ReportHistory';

type Analysis=ReportSeat&{model:string;available:string[];metrics:Array<{name:string;score:ReportMetrics|null;added:boolean}>;issued:number;saveFailed:boolean;requestedDate?:string;retrySave?:()=>void;saveIssue?:'capacity'|'unreadable'|'unknown'};
const fmt=(n:number)=>n.toLocaleString('ja-JP',{maximumFractionDigits:2});
function initial(){
 try{return {rows:readTrends(localStorage),error:''};}
 catch{return {rows:[],error:'保存済みの指標を読み出せません。元データは変更していません。'};}
}
function ConfirmDeletion({label,description,onYes,onCancel}:{label:string;description:string;onYes:()=>void;onCancel:()=>void}){
 const cancel=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{cancel.current?.focus();},[]);
 return <div className="naga-delete-confirm" role="group" aria-label={label}>
  <p>{description}</p><div className="naga-saved">
   <button type="button" className="btn btn-sm naga-delete" onClick={onYes}>削除する</button>
   <button type="button" className="btn btn-sm" ref={cancel} onClick={onCancel}>キャンセル</button>
  </div>
 </div>;
}
function DateEditor({fallback,onSave,onCancel}:{fallback:string;onSave:(date:string)=>void;onCancel:()=>void}){
 const [date,setDate]=useState(fallback);
 const [error,setError]=useState('');
 return <form className="naga-saved" onSubmit={(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();
  const value=String(new FormData(e.currentTarget).get('date')||fallback);
  if(!validDate(value)){setError('記録日を選んでください。');return;}
  setError('');onSave(value);
 }}>
  <label className="field">記録日<input name="date" type="date" value={date} onInput={e=>setDate(e.currentTarget.value)} onChange={e=>setDate(e.currentTarget.value)} autoFocus/></label>
  <button className="btn btn-primary" type="submit">日付を保存</button>
  <button className="btn btn-sm" type="button" onClick={onCancel}>キャンセル</button>
  {error&&<p className="error" role="alert">{error}</p>}
 </form>;
}
type Alert={scope:string;text:string;error?:boolean};
export function NagaTrends({analysis,children}:{analysis:Analysis|null;children?:ReactNode}){
 const [stored,setStored]=useState(initial);
 const [editing,setEditing]=useState<Entry|null>(null);
 const [editingRun,setEditingRun]=useState<number|null>(null);
 const [deletion,setDeletion]=useState<{where:string;keys:string[];neighbors:string[]}|null>(null);
 const [feedback,setFeedback]=useState<Alert|null>(null);
 const [focus,setFocus]=useState<string[]|null>(null);
 const triggers=useRef(new Map<string,HTMLElement>());
 const issued=analysis?.issued;
 const metricsForRun=analysis?.metrics;
 useEffect(()=>{setStored(initial());},[issued,metricsForRun]);
 useEffect(()=>{setEditing(null);setEditingRun(null);setDeletion(null);setFeedback(null);},[issued]);
 useEffect(()=>{const update=()=>setStored(initial());window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update);},[]);
 useLayoutEffect(()=>{if(focus){for(const key of focus){const el=triggers.current.get(key);if(el?.isConnected){el.focus();break;}}setFocus(null);}},[focus]);
 function ref(key:string){return (el:HTMLElement|null)=>{if(el)triggers.current.set(key,el);else triggers.current.delete(key);};}
 const recorded=analysis?stored.rows.filter(r=>r.url===analysis.url&&r.seat===analysis.seat&&analysis.metrics.some(x=>x.name===r.model)):[];
 const sameRun=analysis?stored.rows.filter(r=>r.url===analysis.url&&r.seat===analysis.seat):[];
 const dates=[...new Set(recorded.map(r=>r.date))];
 function prepare(where:string,rows:Entry[],neighbors:string[]=[]){
  setFeedback(null);setEditing(null);setEditingRun(null);
  setDeletion({where,keys:rows.map(entryKey),neighbors});
 }
 function cancelDelete(){
  if(deletion)setFocus([deletion.where,'record-list']);
  setDeletion(null);
 }
 function confirm(){
  if(!deletion)return;
  const target=deletion.where==='run'?['run-heading']:deletion.neighbors;
  try{
   setStored({rows:deleteTrends(localStorage,deletion.keys),error:''});
   setDeletion(null);setFeedback({scope:deletion.where==='run'?'run':target[0]?.slice(4)??'record-list',text:'指標の記録を削除しました。登録済みの問題と牌譜メモはそのままです。'});
   setFocus([...target,'record-list']);
  }catch{setFeedback({scope:deletion.where,text:'記録を削除できませんでした。保存済みの記録は変更していません。',error:true});}
 }
 function show(scope:string){
  return feedback?.scope===scope?<p className={feedback.error?'error':'hint'} role={feedback.error?'alert':'status'}>{feedback.text}</p>:null;
 }
 function saveDay(source:ReportSeat,date:string,models:string[],scope:string){
  try{
   setStored({rows:changeTrendDate(localStorage,source,date,models),error:''});
   setEditing(null);setEditingRun(null);
   setFeedback({scope,text:'記録日を更新しました。'});setFocus([scope==='run'?'run-date':'date-'+scope,'record-list']);
  }catch{setFeedback({scope,text:'記録日を保存できませんでした。保存済みの記録は変更していません。',error:true});}
 }
 return <NagaHistoryTrends.Provider value={stored.rows}>
 {analysis&&<section className="panel naga-trends" aria-label="読み込んだレポートの3指標">
  <h2 className="section-title" ref={ref('run-heading')} tabIndex={-1}>この対局の3指標</h2>
  <p>東1局 {winds[Number(analysis.seat)]}家 · 悪手候補：{analysis.model}</p>
  {!analysis.available.includes(analysis.model)&&<p className="hint">悪手候補に選んだ{analysis.model}は、このレポートに含まれていません。含まれるタイプ：{analysis.available.join('・')}</p>}
  {analysis.saveFailed&&<div className="naga-receipt"><p className="error" role="alert">{analysis.saveIssue==='unreadable'?'牌譜は取得しましたが、既存の指標データを読めないため保存を止めました。元データは変更していません。':analysis.saveIssue==='capacity'?'牌譜は取得しましたが、ブラウザーの保存容量が足りず、指標を記録できませんでした。':'牌譜は取得しましたが、指標を記録できませんでした。ブラウザーの保存設定を確認してください。'}</p>
   {analysis.retrySave&&analysis.saveIssue!=='unreadable'&&<button className="btn btn-sm" type="button" onClick={analysis.retrySave}>指標の記録だけ再試行</button>}
  </div>}
  {!analysis.metrics.length?<p className="hint">悪手候補のみ。指標は保存していません。</p>:
   <div className="naga-table-scroll"><table className="naga-metric-table">
    <thead><tr><th scope="col">タイプ</th>{metrics.map(([key,label])=><th key={key} scope="col">{label}</th>)}<th scope="col">記録結果</th></tr></thead>
    <tbody>{analysis.metrics.map(x=>{
     const row=recorded.find(r=>r.model===x.name);
     const score=row??x.score;
     return <tr key={x.name}><th scope="row">{x.name}</th>{score?
      <>{metrics.map(([key,,unit])=><td key={key}>{score[key].toFixed(1)}{unit}</td>)}<td className="naga-receipt-state">
       {row?(x.added?'今回保存':'記録済み（既存維持）'):analysis.saveFailed?'保存失敗':'未記録'}
       {row&&<time dateTime={row.date}>{row.date}</time>}
      </td></>:
      <td colSpan={4}>{analysis.available.includes(x.name)?'この形式は自動算出できません':'レポートに含まれていません'}</td>}
     </tr>;
    })}</tbody>
   </table></div>}
  {!!recorded.length&&<div className="naga-saved">
   <span>記録日：{dates.length===1?dates[0]:'タイプごとに異なります'}</span>
   {editingRun!==analysis.issued&&<button ref={ref('run-date')} type="button" className="btn btn-sm" onClick={()=>{setEditing(null);setEditingRun(analysis.issued);setFeedback(null);}}>日付を変更</button>}
  </div>}
  {!!recorded.length&&editingRun===analysis.issued&&<div>
   <p className="hint">記録日を変えるタイプ：{recorded.map(r=>r.model).join('・')}</p>
   <DateEditor key={analysis.issued} fallback={dates.length===1?dates[0]! : ''} onSave={date=>saveDay(analysis,date,recorded.map(r=>r.model),'run')} onCancel={()=>{setEditingRun(null);setFocus(['run-date']);}}/>
  </div>}
  {!!sameRun.length&&deletion?.where!=='run'&&<button ref={ref('run')} type="button" className="btn btn-sm naga-delete" onClick={()=>prepare('run',sameRun)}>この対局の記録を取り消す</button>}
  {deletion?.where==='run'&&<ConfirmDeletion label="この対局の記録を取り消す" description={`このレポートの東1局・${winds[Number(analysis.seat)]}家の指標を${deletion.keys.length}件削除します。別の席の記録・登録済みの問題・牌譜メモは残ります。`} onYes={confirm} onCancel={cancelDelete}/>}
  {show('run')}
 </section>}
 {children}
 <TrendDashboard rows={stored.rows} error={stored.error} renderRecords={filtered=>{
  const ordered=[...filtered].sort((a,b)=>b.date.localeCompare(a.date)||a.model.localeCompare(b.model,'ja'));
  return <details><summary ref={ref('record-list')}>個別の記録と元レポート（{ordered.length}件）</summary>
   {show('record-list')}
   <ul className="naga-history">{ordered.map((r,i)=>{
    const key=entryKey(r);
    const next=[ordered[i+1],ordered[i-1]].filter((v):v is Entry=>!!v).map(entryKey);
    return <li key={key} className="naga-individual-row" tabIndex={-1} ref={ref('row-'+key)}>
     {r.date} · 東1局 {winds[Number(r.seat)]}家 · {r.model} · {metrics.map(([k,label,unit])=>`${label} ${fmt(r[k])}${unit}`).join(' / ')}{' '}
     <a href={r.url} target="_blank" rel="noopener noreferrer">公式レポート</a>{' '}
     <button ref={ref('date-'+key)} className="btn btn-sm" type="button" onClick={()=>{setEditing(r);setEditingRun(null);setFeedback(null);}}>この記録の日付を変更</button>
     {deletion?.where!==key&&<button ref={ref(key)} type="button" className="btn btn-sm naga-delete" onClick={()=>prepare(key,[r],next.map(n=>'row-'+n))}>この記録を削除</button>}
     {deletion?.where===key&&<ConfirmDeletion label="個別の記録を削除" description={`${r.date}・${winds[Number(r.seat)]}家・${r.model}の指標だけを削除します。問題とメモは残ります。`} onYes={confirm} onCancel={cancelDelete}/>}
     {editing&&entryKey(editing)===key&&<DateEditor key={key} fallback={editing.date} onSave={date=>saveDay(editing,date,[editing.model],key)} onCancel={()=>{setEditing(null);setFocus(['date-'+key]);}}/>}
     {show(key)}
    </li>;
   })}</ul>
  </details>;
 }}/>
 </NagaHistoryTrends.Provider>;
}
