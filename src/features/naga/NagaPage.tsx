import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/app/store';
import { CandidateReview } from './CandidateReview';
import { ReportHistory } from './ReportHistory';
import { filtered, extract, inspectReport, parseUrl, levels, winds, type Report } from './replay.mjs';
import { makeProblem } from './problem';
import { reportEndpoint } from './reportEndpoint';
import { NagaTrends } from './NagaTrends';
import { classicTypes, reportMetrics, type ReportMetrics } from './reportMetrics';
import { entryKey, inputDay, registerTrends, validDate } from './trends';
import { boardImage } from './board';
import { markRead, readHistory, reportHistory } from './history';
import { NAGA_MEMOS_KEY, readReportMemos, saveReportMemo, type ReportMemos } from './memo';
import { ReportMemo } from './ReportMemo';
import { classifySaveIssue, connectionIssue, responseImportIssue, timedOut, unreadableReport, type ImportIssue, type SaveIssue } from './importErrors';
import './naga.css';
import './nagaImport.css';

type Loaded={report:Report;url:string; seat:string; digest:string; chosen:string; model:number; metrics:Array<{name:string;score:ReportMetrics|null;added:boolean}>; issued:number; requestedDate:string; saveFailed:boolean; saveIssue?:SaveIssue};
function loadMemos():{rows:ReportMemos;unavailable:boolean}{
 try{return {rows:readReportMemos(localStorage),unavailable:false};}
 catch{return {rows:new Map(),unavailable:true};}
}
const knownTypes=[...classicTypes,'アナンタ','ウロボロス'];
export function NagaPage(){
 const {store,addProblems,externalConflict}=useApp();
 const [url,setUrl]=useState('');
 const [today,setToday]=useState(()=>inputDay());
 const [dateOverride,setDateOverride]=useState<string|null>(null);
 const [memos,setMemos]=useState(loadMemos);
 const lastReadUrl=useRef<string|null>(null);
 const dateEditedSinceRead=useRef(false);
 useEffect(()=>{
  const refresh=()=>setToday(inputDay());
  const timer=window.setInterval(refresh,15000);
  window.addEventListener('focus',refresh);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);};
 },[]);
 useEffect(()=>{
  const update=(e:StorageEvent)=>{if(e.key===NAGA_MEMOS_KEY||e.key===null)setMemos(loadMemos());};
  window.addEventListener('storage',update);
  return()=>window.removeEventListener('storage',update);
 },[]);
 function memoFor(reportUrl:string){
  return <ReportMemo key={reportUrl} value={memos.rows.get(reportUrl)??''} unavailable={memos.unavailable}
   onSave={(draft,base)=>setMemos({rows:saveReportMemo(localStorage,reportUrl,draft,base),unavailable:false})}/>;
 }
 const [loaded,setLoaded]=useState<Loaded|null>(null);
 const [seat,setSeat]=useState('0');
 const [chosen,setChosen]=useState(knownTypes[0]!);
 const [reportTypes,setReportTypes]=useState<string[]>([]);
 const [manualTypes,setManualTypes]=useState<Set<string>|null>(null);
 const [level,setLevel]=useState('少');
 const [selected,setSelected]=useState<Set<string>>(new Set());
 const [noAnswer,setNoAnswer]=useState<Set<string>>(new Set());
 const [history,setHistory]=useState(()=>readHistory(localStorage));
 const [historyWarning,setHistoryWarning]=useState(false);
 const [done,setDone]=useState(0);
 const [total,setTotal]=useState(0);
 const [saving,setSaving]=useState(false);
 const [registrationError,setRegistrationError]=useState('');
 const [registrationMessage,setRegistrationMessage]=useState('');
 const feedbackRef=useRef<HTMLDivElement>(null);
 const [urlTouched,setUrlTouched]=useState(false);
 const [fieldError,setFieldError]=useState('');
 const [importIssue,setImportIssue]=useState<ImportIssue|null>(null);
 const [importPhase,setImportPhase]=useState<'idle'|'fetching'|'recording'>('idle');
 const [confirmContext,setConfirmContext]=useState<null|{run:()=>void}>(null);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [saved,setSaved]=useState<string[]>([]);
 const [fileHelp,setFileHelp]=useState('');
 const formRef=useRef<HTMLFormElement>(null);
 const job=useRef(0);
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>{job.current++;controller.current?.abort();},[]);
 const allTypes=[...new Set([...knownTypes,...reportTypes,chosen])];
 const saveTypes=manualTypes??new Set([chosen]);
 function toggleSave(name:string,checked:boolean){
  const next=new Set(saveTypes);
  if(checked)next.add(name);else next.delete(name);
  setManualTypes(next);
 }
 const detected=useMemo(()=>{
  if(!loaded||loaded.model<0)return null;
  const {model}=loaded;
  const result=extract(loaded.report,Number(loaded.seat),model);
  const ids=new Map(result.positions.flatMap(candidate=>{
   try{return [[candidate,makeProblem(loaded.digest+'_'+model,loaded.url,candidate,loaded.report.names[model]!)]] as const;}catch{return [];}
  }));
  return {...result,ids};
 },[loaded?.report,loaded?.seat,loaded?.model,loaded?.digest,loaded?.url]);
 const detection=useMemo(()=>{
  if(!detected)return null;
  const positions=filtered(detected.positions,level);
  const converted=positions.flatMap(candidate=>{
   const problem=detected.ids.get(candidate);
   return problem?[{problem,candidate}]:[];
  });
  return {...detected,converted,unsaved:positions.length-converted.length};
 },[detected,level]);
 const allSelectable=new Set([...detected?.ids.values()??[]].map(p=>p.id));
 const reports=useMemo(()=>reportHistory(history,store.problems),[history,store.problems]);
 const existing=new Set(store.problems.map(p=>p.id));
 useEffect(()=>{
  if(!saving&&!registrationError&&!registrationMessage)return;
  const feedback=feedbackRef.current;
  if(!feedback||!window.matchMedia?.('(max-width: 767px)').matches)return;
  const nav=document.querySelector('.bottom-nav');
  const bottom=Math.min(window.innerHeight,nav?.getBoundingClientRect().top??window.innerHeight);
  if(feedback.getBoundingClientRect().bottom>bottom-8)feedback.scrollIntoView?.({block:'end'});
 },[saving,registrationError,registrationMessage]);
 const hasPendingChoices=()=>[...selected,...noAnswer].some(id=>!existing.has(id));
 function resetChoice(){setSelected(new Set());setNoAnswer(new Set());setSaved([]);setRegistrationError('');setRegistrationMessage('');setDone(0);}
 function switchContext(run:()=>void){
  if(hasPendingChoices())setConfirmContext({run});
  else run();
 }
 function canonical(text:string){try{return parseUrl(text).url;}catch{return null;}}
 function changeCandidate(next:string){
  setConfirmContext(null);
  if(next===chosen)return;
  if(loaded&&canonical(url)===loaded.url&&seat===loaded.seat){
   const model=loaded.report.names.indexOf(next);
   if(model>=0){
    switchContext(()=>{resetChoice();setChosen(next);setLoaded({...loaded,chosen:next,model});});
    return;
   }
  }
  setChosen(next);
 }
 function record(run:Loaded):Loaded{
  const metrics=run.metrics.map(x=>({...x}));
  try{
   const entries=metrics.flatMap(x=>x.score?[{url:run.url,seat:run.seat,model:x.name,date:run.requestedDate,...x.score}]:[]);
   if(entries.length){
    const added=registerTrends(localStorage,entries);
    for(const x of metrics)x.added=added.has(entryKey({url:run.url,seat:run.seat,model:x.name}))||x.added;
   }
   return {...run,metrics,saveFailed:false,saveIssue:undefined};
  }catch(error){return {...run,metrics,saveFailed:true,saveIssue:classifySaveIssue(error)};}
 }
 function retrySave(){
  if(!loaded||busy||!loaded.saveFailed||loaded.saveIssue==='unreadable')return;
  // Reapply the exact previous selections and record date, without fetching again.
  setLoaded(record({...loaded,issued:++job.current}));
 }
 const urlIssue=useMemo(()=>{
  if(!urlTouched&&!url.trim())return '';
  try{parseUrl(url);return '';}catch(e){return url.trim()?(e as Error).message:'NAGAで開いた解析レポートのURLを貼り付けてください。';}
 },[url,urlTouched]);
 function cancelFetch(){
  if(!controller.current||importPhase!=='fetching')return;
  job.current++;controller.current.abort();controller.current=null;
  setBusy(false);setImportPhase('idle');setMessage('読み込みを取り消しました。新しい記録は追加していません。');
 }
 function load(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||controller.current)return;
  // Read the date from the actual field, including a native-picker change without a React event.
  const value=new FormData(e.currentTarget).get('naga-record-date');
  const visibleDate=typeof value==='string'?value:'';
  const addDay=inputDay();
  const date=visibleDate&&(dateOverride!==null||visibleDate!==today)?visibleDate:addDay;
  setUrlTouched(true);setFieldError('');setImportIssue(null);setMessage('');setFileHelp('');
  let parsed;try{parsed=parseUrl(url);}catch{formRef.current?.querySelector<HTMLInputElement>('input[type=url]')?.focus();return;}
  if(!validDate(date)){setFieldError('記録日を正しく指定してください。');return;}
  if(visibleDate!==(dateOverride??today))setDateOverride(visibleDate);
  setToday(addDay);
  const changed=!!loaded&&(parsed.url!==loaded.url||seat!==loaded.seat||chosen!==loaded.chosen);
  const run=()=>{
   if(loaded?.url===parsed.url){
    applyReport(loaded.report,parsed.url,loaded.digest,seat,chosen,[...saveTypes],date,changed,++job.current);
   }else void fetchReport(parsed,seat,chosen,[...saveTypes],date,changed);
  };
  if(changed)switchContext(run);else run();
 }
 async function fetchReport(parsed:ReturnType<typeof parseUrl>,currentSeat:string,currentModel:string,types:string[],date:string,changed:boolean){
  if(controller.current)return;
  const token=++job.current;const ctrl=new AbortController();controller.current=ctrl;
  setBusy(true);setImportPhase('fetching');setHistoryWarning(false);
  let timeout=false, responseAccepted=false;
  const timer=setTimeout(()=>{timeout=true;ctrl.abort();},18000);
  try{
   const endpoint=reportEndpoint();
   if(!endpoint)throw Error('NAGA endpoint not configured');
   const response=await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:parsed.id}),
    signal:ctrl.signal,cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
   if(!response.ok){
    if(token===job.current)setImportIssue(responseImportIssue(response.status));
    return;
   }
   responseAccepted=true;
   let report:Report;
   try{report=inspectReport(await response.json());}
   catch{if(token===job.current)setImportIssue(timeout?timedOut:unreadableReport);return;}
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(parsed.id))),b=>b.toString(16).padStart(2,'0')).join('');
   if(token!==job.current)return;
   if(ctrl.signal.aborted){if(timeout)setImportIssue(timedOut);return;}
   setImportPhase('recording');
   applyReport(report,parsed.url,digest,currentSeat,currentModel,types,date,changed,token,true);
  }catch{if(token===job.current){setImportIssue(timeout?timedOut:responseAccepted?unreadableReport:connectionIssue);}}
  finally{
   clearTimeout(timer);
   if(token===job.current){controller.current=null;setBusy(false);setImportPhase('idle');if(!ctrl.signal.aborted||timeout)setFileHelp(parsed.url);}
  }
 }
 function applyReport(report:Report,reportUrl:string,digest:string,currentSeat:string,currentModel:string,types:string[],date:string,changed:boolean,token:number,fetched=false){
   const model=report.names.indexOf(currentModel);
   const metrics=types.map(name=>{
    const index=report.names.indexOf(name);
    return {name,score:index<0?null:reportMetrics(report,Number(currentSeat),index),added:false};
   });
   if(changed)resetChoice();
   setReportTypes(report.names);
   if(fetched)try{setHistory(markRead(localStorage,reportUrl));}catch{setHistoryWarning(true);}
   lastReadUrl.current=reportUrl;dateEditedSinceRead.current=false;
   setLoaded(record({report,url:reportUrl,seat:currentSeat,digest,chosen:currentModel,model,metrics,issued:token,requestedDate:date,saveFailed:false}));
   setMessage(fetched?`NAGAから${report.rounds.length}局を読み込みました。`:`読み込み済みの${report.rounds.length}局を使用しました。`);
 }
 async function save(){
  if(!detection||busy||externalConflict)return;
  const rows=[...detected?.ids??[]].flatMap(([candidate,problem])=>selected.has(problem.id)&&!existing.has(problem.id)?[{candidate,problem}]:[]);
  if(!rows.length)return;
  setBusy(true);setSaving(true);setTotal(rows.length);setDone(0);setSaved([]);setRegistrationError('');setRegistrationMessage('');const token=++job.current;
  try{
   const batch=[];
   for(const item of rows){
    const problem=noAnswer.has(item.problem.id)&&loaded
     ?makeProblem(loaded.digest+'_'+loaded.model,loaded.url,item.candidate,loaded.chosen,false):item.problem;
    const image=await boardImage(item.candidate,problem);
    if(token!==job.current)return;
    batch.push({...problem,attachments:[image]});
    setDone(batch.length);
   }
   const result=addProblems(batch,'NAGA',true);
   if(!result.ok)throw Error(result.reason+(result.code==='size'||result.code==='quota'?' 選択件数を減らすか、既存の記録をバックアップしてから再度お試しください。':''));
   const ids=batch.filter(p=>result.store.problems.some(s=>s.id===p.id)).map(p=>p.id);
   const quiz=batch.filter(p=>p.answerEnabled&&ids.includes(p.id)).length;
   setSaved(ids);setRegistrationMessage(`${ids.length}件を登録しました（テスト対象 ${quiz}件／正解なし ${ids.length-quiz}件）。`);setSelected(new Set());setNoAnswer(new Set());
  }catch(e){if(token===job.current)setRegistrationError(e instanceof Error?e.message:'問題を保存できませんでした。');}
  finally{if(token===job.current){setBusy(false);setSaving(false);}}
 }
 return <div className="page naga-page">
  <header className="page-header"><div><h1>NAGA</h1></div><Link className="btn btn-sm" to="/library">学習帳へ</Link></header>
  <p className="hint">麻雀学習帳の非公式連携機能です。ご自身の解析レポートを取り込むと、NAGAからレポートを取得し、記録はこのブラウザー内に保存されます。レポートURLを共有すると同卓者名が見える場合があります。</p>
  <form ref={formRef} className="panel naga-controls" onSubmit={load} noValidate>
   <h2 className="section-title">解析レポートを取り込む</h2>
   <label className="field"><span>解析レポートURL</span><input type="url" required maxLength={2048} value={url} onBlur={()=>{if(url.trim())setUrlTouched(true);}}
    onChange={e=>{const next=e.target.value;if(lastReadUrl.current&&!dateEditedSinceRead.current){
     const canonicalNext=canonical(next);if(canonicalNext&&canonicalNext!==lastReadUrl.current){setDateOverride(null);setToday(inputDay());}
    }setUrl(next);setImportIssue(null);setFieldError('');setMessage('');setFileHelp('');setConfirmContext(null);}}
    disabled={busy} placeholder="NAGAの解析レポートのURL" aria-invalid={!!urlIssue} aria-describedby={urlIssue?'naga-url-error':'naga-url-hint'}/></label>
   {urlIssue?<p id="naga-url-error" className="error" role="alert">{urlIssue}<br/>NAGAの解析画面で共有URLをコピーしてください（naga.dmv.nico のレポート表示ページ）。</p>:<p id="naga-url-hint" className="hint">NAGAの解析レポートを開き、そのURLを貼り付けます。</p>}
   <div className="naga-import-date">
    <label className="field"><span>記録日（初期値：追加日）</span><input type="date" name="naga-record-date" value={dateOverride??today}
      onInput={e=>{dateEditedSinceRead.current=true;setDateOverride(e.currentTarget.value);setConfirmContext(null);}}
      onChange={e=>{dateEditedSinceRead.current=true;setDateOverride(e.target.value);setConfirmContext(null);}} disabled={busy} aria-describedby="naga-date-help"/></label>
    {dateOverride!==null&&<button className="btn btn-sm" type="button" disabled={busy} onClick={()=>{dateEditedSinceRead.current=true;setToday(inputDay());setDateOverride(null);setConfirmContext(null);}}>今日に戻す</button>}
    <p id="naga-date-help" className="hint">過去の対局を追加するときは変更できます。空欄の場合は追加日で記録します。</p>
   </div>
   <label className="field"><span>東1局で座っていた席</span><select value={seat} disabled={busy} onChange={e=>{setSeat(e.target.value);setConfirmContext(null);}}>
    {winds.map((w,i)=><option key={w} value={i}>{w}家{i===0?'（親）':''}</option>)}
   </select></label>
   <details className="naga-import-advanced">
    <summary>詳細設定・NAGAタイプ</summary>
    <div className="naga-selectors">
     <label className="field"><span>検出レベル</span><select value={level} disabled={busy} onChange={e=>setLevel(e.target.value)}>{levels.map(l=><option key={l}>{l}</option>)}</select></label>
     <label className="field"><span>NAGAタイプ（悪手候補）</span><select value={chosen} disabled={busy} onChange={e=>changeCandidate(e.target.value)}>
      {allTypes.map(n=><option key={n} value={n}>{n}</option>)}
     </select></label>
    </div>
    <fieldset className="naga-model-filters">
     <legend>3指標を記録するタイプ</legend>
     {allTypes.map(name=><label key={name} className="naga-save-type"><input type="checkbox" checked={saveTypes.has(name)} disabled={busy} onChange={e=>{toggleSave(name,e.target.checked);setConfirmContext(null);}}/>{name}</label>)}
     <button className="btn btn-sm" type="button" disabled={busy||allTypes.every(name=>saveTypes.has(name))} onClick={()=>{setManualTypes(new Set(allTypes));setConfirmContext(null);}}>全タイプにチェック</button>
    </fieldset>
    <p className="hint">検出レベルと候補タイプは、悪手候補に使います。3指標は記録するタイプのチェックで決まります。</p>
   </details>
   <p className="naga-import-receipt" aria-label="取り込み前の確認">東1局 {winds[Number(seat)]}家 · 記録日 {dateOverride||today} · 指標 {saveTypes.size}タイプ</p>
   <button className="btn btn-primary" type="submit" disabled={busy||!!confirmContext}>{saveTypes.size?'読み込んで記録':'悪手候補だけ読み込む'}</button>
   {importPhase==='fetching'&&<button className="btn btn-sm" type="button" onClick={cancelFetch}>読み込みを取り消す</button>}
   {confirmContext&&<div className="naga-import-warning">
    <p role="alert">牌譜・席・候補タイプが変わります。未登録の候補の選択を解除して進みますか？</p>
    <button className="btn btn-sm" type="button" onClick={()=>{const next=confirmContext.run;setConfirmContext(null);next();}}>選択を解除して進む</button>{' '}
    <button className="btn btn-sm" type="button" onClick={()=>setConfirmContext(null)}>戻る</button>
   </div>}
   {fieldError&&<p className="error" role="alert">{fieldError}</p>}
   {importIssue&&<div className="naga-import-warning">
    <p className="error" role="alert"><strong>{importIssue.title}</strong><br/>{importIssue.next}</p>
    {importIssue.retry&&<button className="btn btn-sm" type="button" onClick={()=>formRef.current?.requestSubmit()}>同じ設定で再試行</button>}{' '}
    {fileHelp&&<a className="btn btn-sm" href={fileHelp} target="_blank" rel="noreferrer">NAGA公式レポートを確認</a>}
   </div>}
   <p role="status" className="hint">{importPhase==='fetching'?'NAGAからレポートを取得中…':importPhase==='recording'?'このブラウザーへ記録中…':message}</p>
  </form>
  {loaded&&(!canonical(url)||canonical(url)!==loaded.url||seat!==loaded.seat||chosen!==loaded.chosen)&&<p className="hint naga-import-stale" role="status">入力欄の条件が変わっています。以下は最後に読み込んだ牌譜と席の結果です。</p>}
  <NagaTrends analysis={loaded?{url:loaded.url,seat:loaded.seat,model:loaded.chosen,available:loaded.report.names,metrics:loaded.metrics,issued:loaded.issued,requestedDate:loaded.requestedDate,saveFailed:loaded.saveFailed,saveIssue:loaded.saveIssue,retrySave}:null}>
  {loaded&&loaded.model<0&&<section className="panel" aria-label="読み込んだ牌譜の候補タイプ">
   <p role="status">悪手候補に選んだ{loaded.chosen}は、このレポートに含まれていません。</p>
   <label className="field"><span>このレポートで悪手候補に使うタイプ</span><select value="" disabled={busy}
    onChange={e=>{const next=e.target.value;const model=loaded.report.names.indexOf(next);if(model<0)return;switchContext(()=>{resetChoice();setChosen(next);setLoaded({...loaded,chosen:next,model});});}}>
    <option value="">含まれているタイプを選ぶ</option>{loaded.report.names.map(name=><option key={name}>{name}</option>)}
   </select></label>
   <p className="hint">選び直してもレポートを再取得せず、指標も追加で記録しません。</p>
  </section>}
  {loaded&&<section id="naga-current-memo" tabIndex={-1} className="panel naga-report-memo" aria-label="読み込んだ牌譜のメモ">
   <h2 className="section-title">読み込んだ牌譜のメモ</h2>
   {memoFor(loaded.url)}
  </section>}
  {detection&&<CandidateReview key={JSON.stringify([loaded?.url,loaded?.seat,loaded?.model])}
   detection={detection} allSelectable={allSelectable} existing={existing} selected={selected} setSelected={setSelected}
   noAnswer={noAnswer} setNoAnswer={setNoAnswer} busy={busy} externalConflict={externalConflict} save={save}
   feedbackRef={feedbackRef} saving={saving} done={done} total={total} registrationMessage={registrationMessage}
   registrationError={registrationError} saved={saved}/>}
  {historyWarning&&<p className="hint">レポートは読み込みましたが、このブラウザに履歴を保存できませんでした。</p>}
  <ReportHistory reports={reports} memos={memos.rows} currentUrl={loaded?.url} renderMemo={memoFor}/>
  </NagaTrends>
 </div>;
}
