import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { metrics, summarize, type Entry, type Group } from './trends';
import { calendarCoordinate, inclusiveDateRange, pairedSubset, uninterrupted } from './trendDisplay';
import './trend-dashboard.css';

const fmt=(n:number)=>n.toLocaleString('ja-JP',{maximumFractionDigits:2});
const styles=[
 ['#00796e','','●'],['#a33a69','7 3','◆'],['#426cb4','2 3','▲'],['#9b5915','9 3 2 3','■'],
 ['#6654b4','5 4','✚'],['#36743e','10 4','✖'],['#af4742','6 2 2 2','⬟'],
] as const;
type SeriesStyle=typeof styles[number];
type ChartSeries={model:string;style:SeriesStyle;points:ReturnType<typeof summarize>};
type Metric=typeof metrics[number][0];
function Marker({x,y,style:[color,,mark],large=false}:{x:number;y:number;style:SeriesStyle;large?:boolean}){
 const r=large?5:3.8, stroke='var(--surface, white)';
 if(mark==='●')return <circle cx={x} cy={y} r={r} fill={color} stroke={stroke}/>;
 if(mark==='◆')return <path d={`M ${x} ${y-r} l ${r} ${r} l ${-r} ${r} l ${-r} ${-r} Z`} fill={color} stroke={stroke}/>;
 if(mark==='▲')return <path d={`M ${x} ${y-r} l ${r} ${2*r} h ${-2*r} Z`} fill={color} stroke={stroke}/>;
 if(mark==='■')return <rect x={x-r} y={y-r} width={r*2} height={r*2} fill={color} stroke={stroke}/>;
 return <text x={x} y={y} dominantBaseline="central" textAnchor="middle" fill={color} fontSize={r*2.7} fontWeight={700}>{mark}</text>;
}
function Symbol({style:[color,dash,mark]}:{style:SeriesStyle}){
 return <span className="naga-series-symbol" aria-hidden="true" style={{color}}>
  <svg width="22" height="12"><path d="M0 6 H22" stroke={color} strokeWidth="2" strokeDasharray={dash}/></svg>{mark}
 </span>;
}
function TrendChart({metric,label,unit,series,periods,group,active,select}:{metric:Metric;label:string;unit:string;series:ChartSeries[];periods:string[];group:Group;active:string;select:(period:string)=>void}){
 const values=series.flatMap(s=>s.points.map(p=>p[metric]));
 const lo=values.reduce((a,b)=>Math.min(a,b),100),hi=values.reduce((a,b)=>Math.max(a,b),0);
 const pad=Math.max(.25,(hi-lo)*.16);
 const min=Math.max(0,Math.floor((lo-pad)*10)/10),max=Math.min(100,Math.ceil((hi+pad)*10)/10);
 const ticks=Array.from({length:5},(_,i)=>min+(max-min)*i/4);
 const w=320,h=200,left=42,right=w-23, dates=periods.map(calendarCoordinate);
 const start=dates[0]!,end=dates.at(-1)!;
 const x=(p:string)=>start===end?(left+right)/2:left+(calendarCoordinate(p)-start)*(right-left)/(end-start);
 const y=(n:number)=>165-(n-min)*149/(max-min);
 const tickDate=(p:string)=>p.length===7?p.slice(2).replace('-','/'):p.slice(5);
 const labels=periods.filter((p,i)=>i===0||i===periods.length-1||x(p)-left>=48&&right-x(p)>=48).reduce<string[]>((list,p,i,choices)=>{
  if(i===choices.length-1||!list.length||x(p)-x(list.at(-1)!)>=60)list.push(p);
  return list;
 },[]);
 const focusKey=(e:KeyboardEvent<SVGRectElement>,p:string,i:number)=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();select(p);return;}
  const next=e.key==='ArrowLeft'?i-1:e.key==='ArrowRight'?i+1:e.key==='Home'?0:e.key==='End'?periods.length-1:undefined;
  if(next===undefined)return;
  e.preventDefault();
  const bounded=Math.max(0,Math.min(next,periods.length-1));
  select(periods[bounded]!);
  e.currentTarget.ownerSVGElement?.querySelectorAll<SVGRectElement>('.naga-chart-hit')[bounded]?.focus();
 };
 return <div className="naga-metric"><h3>{label}</h3>
  <svg className="naga-chart" role="group" aria-label={label+'のタイプ別推移（左が古い記録）'} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" width="100%" height={h}>
   {ticks.map(n=><g key={n} aria-hidden="true"><line x1={left} x2={right} y1={y(n)} y2={y(n)} stroke="currentColor" opacity=".22"/><text x={left-5} y={y(n)+4} textAnchor="end" fill="currentColor" fontSize="11">{fmt(n)}</text></g>)}
   {active&&<line x1={x(active)} x2={x(active)} y1="16" y2="169" stroke="currentColor" opacity=".55" pointerEvents="none"/>}
   {series.map(({model,style,points})=><g key={model} aria-label={model} pointerEvents="none">
    {uninterrupted(points,group).filter(s=>s.length>1).map(s=><polyline key={s[0]!.label} points={s.map(p=>`${x(p.label)},${y(p[metric])}`).join(' ')} fill="none" stroke={style[0]} strokeDasharray={style[1]} strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>)}
    {points.map(p=><Marker key={p.label} x={x(p.label)} y={y(p[metric])} style={style} large={p.label===active}/>)}
   </g>)}
   {labels.map(p=><text key={p} x={x(p)} y="187" textAnchor="middle" fontSize="11" fill="currentColor" pointerEvents="none">{tickDate(p)}</text>)}
   {periods.length<=18?periods.map((p,i)=>{
    const a=i===0?left-9:(x(periods[i-1]!)+x(p))/2,b=i===periods.length-1?right+9:(x(p)+x(periods[i+1]!))/2;
    return <rect key={p} className="naga-chart-hit" x={a} y="8" width={b-a} height="170" fill="transparent" role="button" tabIndex={p===(active||periods[0])?0:-1} aria-label={`${p}の${label}を表示`} aria-pressed={active===p} onClick={()=>select(p)} onKeyDown={e=>focusKey(e,p,i)}/>;
   }):<rect className="naga-chart-hit" x={left-9} y="8" width={right-left+18} height="170" fill="transparent" aria-hidden="true" onClick={e=>{
    const r=e.currentTarget.getBoundingClientRect();if(!r.width)return;
    const pointer=left-9+(e.clientX-r.left)*(right-left+18)/r.width;
    select(periods.reduce((best,p)=>Math.abs(x(p)-pointer)<Math.abs(x(best)-pointer)?p:best,periods[0]!));
   }}/>}
  </svg>
  <div className="naga-point-result" aria-label={label+'の選択期間の内訳'}>
   {active?<><strong>{active}</strong><ul>{series.map(({model,style,points})=>{
    const point=points.find(p=>p.label===active);
    return <li key={model}><Symbol style={style}/>{model} <b>{point?`${fmt(point[metric])}${unit}`:'記録なし'}</b>{point&&<small>（{point.count}件）</small>}</li>;
   })}</ul></>:<p className="hint">点をタップすると3指標が同じ期間に切り替わります。</p>}
  </div>
 </div>;
}
type Preset='all'|7|30|'custom';
export function TrendDashboard({rows,error,renderRecords}:{rows:Entry[];error?:string;renderRecords?:(rows:Entry[])=>ReactNode}){
 const title=useId(), selection=useId(), chartGroup=useId();
 const [hidden,setHidden]=useState<Set<string>>(()=>new Set());
 const [from,setFrom]=useState(''),[to,setTo]=useState(''),[preset,setPreset]=useState<Preset>('all');
 const [group,setGroup]=useState<Group>('day');
 const [paired,setPaired]=useState(false),[selected,setSelected]=useState(''),[showAll,setShowAll]=useState(false);
 const [allCounts,setAllCounts]=useState(false);
 const models=useMemo(()=>[...new Set(rows.map(r=>r.model))].sort((a,b)=>a.localeCompare(b,'ja')),[rows]);
 const chosen=useMemo(()=>models.filter(m=>!hidden.has(m)),[models,hidden]);
 const invalidRange=Boolean(from&&to&&from>to);
 const filtered=useMemo(()=>rows.filter(r=>!invalidRange&&!hidden.has(r.model)&&(!from||r.date>=from)&&(!to||r.date<=to)),[rows,hidden,from,to,invalidRange]);
 const compare=paired&&chosen.length>=2;
 const shared=useMemo(()=>compare?pairedSubset(filtered,chosen,group):null,[compare,filtered,chosen,group]);
 const data=shared?.rows??filtered;
 const series=useMemo(()=>chosen.map(model=>({model,style:styles[models.indexOf(model)%styles.length]!,points:summarize(data.filter(r=>r.model===model),group)})),[chosen,models,data,group]);
 const periods=[...new Set(series.flatMap(s=>s.points.map(p=>p.label)))].sort();
 const active=periods.includes(selected)?selected:'';
 const table=series.flatMap(s=>s.points.map(p=>({...p,model:s.model}))).sort((a,b)=>b.label.localeCompare(a.label)||a.model.localeCompare(b.model,'ja'));
 function pickPreset(value:'all'|7|30){
  const range=value==='all'?{from:'',to:''}:inclusiveDateRange(value);
  setFrom(range.from);setTo(range.to);setPreset(value);setSelected('');setShowAll(false);setAllCounts(false);
 }
 function toggle(model:string,checked:boolean){
  setHidden(s=>{const next=new Set(s);if(checked)next.delete(model);else next.add(model);return next;});setSelected('');
 }
 return <section className="panel naga-trends naga-trend-dashboard" aria-labelledby={title}>
  <h2 id={title} className="section-title">3指標の推移</h2>
  <p className="hint">初期表示は全期間・全タイプです。各タイプを期間ごとに単純平均します。横軸は実際の日付間隔で、線の切れ目は記録のない期間です。</p>
  {error&&<p role="alert" className="error">{error}</p>}
  {!!models.length&&<fieldset className="naga-model-filters">
   <legend>表示するNAGAタイプ</legend>
   {models.map((model,i)=>{const style=styles[i%styles.length]!;return <label key={model} className="naga-model-filter" style={{'--naga-series':style[0]} as CSSProperties}>
    <input type="checkbox" checked={!hidden.has(model)} onChange={e=>toggle(model,e.target.checked)}/><span>{model}</span><Symbol style={style}/>
   </label>;})}
   {!!hidden.size&&<button type="button" className="btn btn-sm" onClick={()=>{setHidden(new Set());setSelected('');}}>全タイプを表示</button>}
  </fieldset>}
  <div className="naga-trend-presets" role="group" aria-label="集計期間">
   {([['all','全期間'],[7,'直近7日'],[30,'直近30日']] as const).map(([value,label])=><button type="button" name="period-preset" className="btn btn-sm" key={value} aria-pressed={preset===value} onClick={()=>pickPreset(value)}>{label}</button>)}
  </div>
  <details><summary>期間・まとめ方を変更{(from||to||group!=='day')?'（設定あり）':''}</summary>
   <div className="naga-selectors">
    <label className="field">開始日<input type="date" value={from} onChange={e=>{setFrom(e.target.value);setPreset(e.target.value||to?'custom':'all');setSelected('');}}/></label>
    <label className="field">終了日<input type="date" value={to} onChange={e=>{setTo(e.target.value);setPreset(from||e.target.value?'custom':'all');setSelected('');}}/></label>
    <label className="field">まとめ方<select value={group} onChange={e=>{setGroup(e.target.value as Group);setSelected('');setAllCounts(false);}}><option value="day">日別</option><option value="week">週別（月曜開始）</option><option value="month">月別</option></select></label>
   </div>
   <p className="hint">日付を指定しなければ全期間を表示します。</p>
   {(from||to||group!=='day')&&<button type="button" className="btn btn-sm" onClick={()=>{pickPreset('all');setGroup('day');}}>全期間・日別に戻す</button>}
  </details>
  {models.length>=2&&<div className="naga-trend-compare">
   <label><input type="checkbox" checked={compare} disabled={chosen.length<2} onChange={e=>{setPaired(e.target.checked);setSelected('');setShowAll(false);setAllCounts(false);}}/> 同じ対局だけでタイプを比較</label>
   {chosen.length<2&&<p className="hint">タイプを2つ以上表示すると比較できます。</p>}
   {compare&&<p className="hint">選択中の全タイプに、同じ牌譜・席・記録日の記録がある組だけを集計します。日付違いや未記録の組は除外します。</p>}
  </div>}
  <p className="hint" role="status">{invalidRange?'開始日は終了日以前を指定してください。':!rows.length?'レポートを読み込むと、指標を自動で記録します。':!chosen.length?'表示するNAGAタイプにチェックを入れてください。':!filtered.length?'指定した期間に記録がありません。':!periods.length&&compare?'条件がそろった対局は0件です。タイプや期間を変えてください。':`表示中：${data.length}件 · ${periods[0]}${periods.length>1?' 〜 '+periods.at(-1):''}`}</p>
  {!!shared?.periods.length&&<div className="naga-summary">
   <table className="naga-metric-table naga-summary-table naga-pair-counts"><caption>比較対象の内訳（牌譜・席・記録日の組数）</caption>
    <thead><tr><th scope="col">期間</th><th scope="col">比較に入った組</th><th scope="col">除外した組</th></tr></thead>
    <tbody>{(allCounts?shared.periods:shared.periods.slice(0,10)).map(p=><tr key={p.label}><th scope="row"><time dateTime={p.label}>{p.label}</time></th><td>{p.included}</td><td>{p.excluded}</td></tr>)}</tbody>
   </table>
   {shared.periods.length>10&&<button type="button" className="btn btn-sm" aria-expanded={allCounts} onClick={()=>setAllCounts(!allCounts)}>{allCounts?'内訳を最新10行に戻す':`内訳をすべて表示（${shared.periods.length}行）`}</button>}
  </div>}
  {!!periods.length&&<>
   <label htmlFor={selection} className="naga-point-picker">3指標の詳細を表示する期間
    <select id={selection} aria-controls={chartGroup} value={active} onChange={e=>setSelected(e.target.value)}>
     <option value="">期間を選ぶ</option>{periods.map(date=><option key={date}>{date}</option>)}
    </select>
   </label>
   <p className="naga-chart-announcement" role="status">{active?`${active}の3指標を表示しました。`:null}</p>
   <div id={chartGroup} className="naga-metric-grid">{metrics.map(([key,label,unit])=><TrendChart key={key} metric={key} label={label} unit={unit} series={series} periods={periods} group={group} active={active} select={setSelected}/>)}</div>
   <div className="naga-summary">
    <table className="naga-metric-table naga-summary-table"><caption>期間・タイプごとの集計</caption><thead><tr><th scope="col">{group==='week'?'週の開始日':'期間'}</th><th scope="col">タイプ</th><th scope="col">件数</th>{metrics.map(([key,label])=><th key={key} scope="col">{label}</th>)}</tr></thead>
    <tbody>{(showAll?table:table.slice(0,10)).map(p=><tr key={JSON.stringify([p.label,p.model])}><th scope="row"><time dateTime={p.label}><span>{p.label.slice(0,4)}</span><strong>{p.label.slice(5)}</strong></time></th><td>{p.model}</td><td>{p.count}</td>{metrics.map(([key,,unit])=><td key={key}>{fmt(p[key])}{unit}</td>)}</tr>)}</tbody></table>
    {table.length>10&&<button type="button" className="btn btn-sm" aria-expanded={showAll} onClick={()=>setShowAll(v=>!v)}>{showAll?'最新10行に戻す':`すべて表示（${table.length}行）`}</button>}
   </div>
  </>}
  {renderRecords?.(filtered)}
 </section>;
}
