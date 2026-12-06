import { useEffect, useMemo, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { Link } from 'react-router-dom';
import { TileFace } from '@/components/TileFace';
import type { Problem } from '@/domain/types';
import { toTile } from './problem';
import { type Candidate, winds } from './replay.mjs';
import { visibleMeldFaces } from './boardLayout';
import './naga-candidates.css';

type Row={candidate:Candidate;problem:Problem};
type Detection={converted:Row[];readRounds:number;skipped:number;unsaved:number};
type SetIds=Dispatch<SetStateAction<Set<string>>>;
type Props={
 detection:Detection;existing:ReadonlySet<string>;allSelectable:ReadonlySet<string>;selected:ReadonlySet<string>;setSelected:SetIds;
 noAnswer:ReadonlySet<string>;setNoAnswer:SetIds;busy:boolean;externalConflict:boolean;save:()=>void|Promise<void>;
 feedbackRef:RefObject<HTMLDivElement|null>;saving:boolean;done:number;total:number;
 registrationMessage:string;registrationError:string;saved:readonly string[];
};

function BoardTile({code,sideways=false,taken=false,tsumogiri=false,reach=false}:{
 code:string|null;sideways?:boolean;taken?:boolean;tsumogiri?:boolean;reach?:boolean;
}){
 const cls=['naga-board-tile',sideways?'is-sideways':'',taken?'is-taken':'',tsumogiri?'is-tsumogiri':'',reach?'is-reach':''].filter(Boolean).join(' ');
 if(!code)return <span className={cls+' is-face-down'} role="img" aria-label="伏せ牌"/>;
 try {
  return <span className={cls} aria-label={[taken?'鳴かれた牌':'',tsumogiri?'ツモ切り':'',reach?'リーチ宣言牌':''].filter(Boolean).join('・')||undefined}>
   <TileFace code={toTile(code)} fluid rotated={sideways}/>
  </span>;
 } catch { return <span className={cls+' is-face-down'} role="img" aria-label="不明な牌"/>; }
}

export function CandidateBoard({candidate: p,problem}:Row){
 return <figure className="naga-full-board" aria-label="打牌前の卓況">
  <figcaption><strong>{p.round} {p.honba}本場・{p.turn}打目</strong><span>残り {p.remaining??'不明'}枚・供託 {p.kyotaku}本</span></figcaption>
  <div className="naga-board-dora"><span>ドラ表示牌</span><div className="naga-board-tiles">{p.dora.map((code,i)=><BoardTile key={i} code={code}/>)}</div></div>
  <div className="naga-board-seats">{winds.map((wind,i)=>{
   const actor=(p.oya+i)%4, river=p.rivers[actor]??[], melds=p.melds[actor]??[];
   const label=wind+'家'+(actor===p.seat?'（自分）':'');
   return <section className="naga-board-seat" key={actor} aria-label={label}>
    <div className="naga-board-seat-heading"><strong>{label}</strong><span>{p.scores[actor]?.toLocaleString('ja-JP')??'—'}点</span></div>
    <div className="naga-board-seat-content">
     <div><span className="naga-board-label">河</span>
      {river.length?<div className="naga-board-river">{river.map((item,j)=><BoardTile key={j} code={item.tile} taken={item.taken} reach={item.reach} tsumogiri={item.tsumogiri===true}/>)}</div>:<span className="naga-board-empty">なし</span>}
     </div>
     <div><span className="naga-board-label">副露</span>
      {melds.length?<div className="naga-board-melds">{melds.map((meld,m)=>
       <div className="naga-board-tiles naga-board-meld" key={m} aria-label={({chi:'チー',pon:'ポン',ankan:'暗槓',daiminkan:'明槓',kakan:'加槓'} as Record<string,string>)[meld.kind]??'副露'}>
        {visibleMeldFaces(meld,actor).map((face,j)=>face.stacked
         ?<span className="naga-board-stack" key={j}><BoardTile code={face.stacked} sideways/><BoardTile code={face.tile} sideways={face.sideways}/></span>
         :<BoardTile key={j} code={face.tile} sideways={face.sideways}/>)}
       </div>)}</div>:<span className="naga-board-empty">なし</span>}
     </div>
    </div>
   </section>;
  })}</div>
  <div className="naga-board-own"><strong>打牌前の手牌</strong>
   <div className="naga-board-tiles">{problem.concealed.map((code,i)=><BoardTile key={i} code={code}/>)}{problem.drawn&&<div className="naga-board-draw" aria-label="ツモ牌"><BoardTile code={problem.drawn}/></div>}</div>
  </div>
  <p className="naga-board-legend">灰色：ツモ切り、赤枠：鳴かれた牌、黄線：リーチ宣言牌</p>
 </figure>;
}

export function CandidateReview({detection,existing,allSelectable,selected,setSelected,noAnswer,setNoAnswer,busy,externalConflict,save,feedbackRef,saving,done,total,registrationMessage,registrationError,saved}:Props){
 const [round,setRound]=useState('');
 const [sort,setSort]=useState('early');
 const [preview,setPreview]=useState<string|null>(null);
 const [feedbackAt,setFeedbackAt]=useState<'top'|'bottom'>('top');
 const rounds=useMemo(()=>{
  const result=new Map<number,string>();
  for(const {candidate:c} of detection.converted)result.set(c.ri,c.round+(c.honba?' '+c.honba+'本場':''));
  return [...result].sort(([a],[b])=>a-b);
 },[detection.converted]);
 // A detection-level change may remove a round, without changing any checkmarks.
 const currentRound=rounds.some(([ri])=>String(ri)===round)?round:'';
 const visible=useMemo(()=>{
  const rows=detection.converted.filter(row=>currentRound===''||row.candidate.ri===Number(currentRound));
  return rows.sort((x,y)=>{
   const a=x.candidate,b=y.candidate;
   return (sort==='late'?-1:1)*(a.ri-b.ri||a.turn-b.turn||a.i-b.i);
  });
 },[detection.converted,currentRound,sort]);
 const totalSelected=[...selected].filter(id=>allSelectable.has(id)&&!existing.has(id)).length;
 const visibleSelected=visible.filter(({problem})=>selected.has(problem.id)&&!existing.has(problem.id)).length;
 const hiddenSelected=totalSelected-visibleSelected;
 const canRegister=!busy&&!externalConflict&&totalSelected>0;
 useEffect(()=>{
  if(!saving&&(registrationMessage||registrationError))feedbackRef.current?.focus({preventScroll:true});
 },[feedbackRef,registrationError,registrationMessage,saving]);
 function jump(id:string){
  if(!id)return;
  const target=document.getElementById('naga-position-'+id);
  target?.focus({preventScroll:true});
  target?.scrollIntoView?.({block:'center'});
 }
 function toggle(id:string){
  if(busy||existing.has(id))return;
  setSelected(curr=>{const next=new Set(curr);if(next.has(id))next.delete(id);else next.add(id);return next;});
 }
 function register(at:'top'|'bottom'){
  if(!canRegister)return;
  setFeedbackAt(at);
  void save();
 }
 function actions(at:'top'|'bottom'){
  return <div className="naga-candidate-actions">
   <button type="button" className="btn btn-primary naga-candidate-register" disabled={!canRegister} onClick={()=>register(at)}>選んだ{totalSelected}件を問題に登録</button>
   {feedbackAt===at&&<div className="naga-registration-feedback" ref={feedbackRef} tabIndex={-1}>
    <p className="hint" role="status">{saving?`局面画像を作成中：${done} / ${total}件`:registrationMessage}</p>
    {registrationError&&<p className="error" role="alert">{registrationError}</p>}
    {!!saved.length&&<div className="naga-saved"><Link className="btn" to={'/problems/'+saved[0]}>登録した問題を見る</Link><Link className="btn" to="/test">テストへ</Link></div>}
   </div>}
  </div>;
 }
 return <section aria-label="検出した局面" className="panel naga-candidates">
  <h2 className="section-title">悪手候補：{detection.converted.length}件</h2>
  <p className="hint">{detection.readRounds}局の打牌を確認しました。{detection.skipped||detection.unsaved?`牌譜との一致を確認できない${detection.skipped}局、保存形式に合わない${detection.unsaved}件を除外しました。`:''}</p>
  {rounds.length>0&&<div className="naga-candidate-nav">
   <label className="field">表示する局<select value={currentRound} disabled={busy} onChange={e=>setRound(e.target.value)}>
    <option value="">全局</option>{rounds.map(([ri,label])=><option key={ri} value={ri}>{label}</option>)}
   </select></label>
   <label className="field">局面の並び<select value={sort} disabled={busy} onChange={e=>setSort(e.target.value)}>
    <option value="early">局・巡目が早い順</option><option value="late">局・巡目が遅い順</option>
   </select></label>
   <label className="field naga-candidate-jump">巡目に移動<select value="" disabled={busy||!visible.length} onChange={e=>jump(e.target.value)}>
    <option value="">局面を選ぶ</option>{visible.map(({candidate:c,problem:p},i)=><option key={p.id} value={p.id}>{c.round}{c.honba?' '+c.honba+'本場':''}・{c.turn}打目（表示順{i+1}）</option>)}
   </select></label>
  </div>}
  <p className="naga-candidate-count" role="status">選択中 <strong>{totalSelected}件</strong>（表示中 {visibleSelected}件／非表示 {hiddenSelected}件）</p>
  {hiddenSelected>0&&<p className="hint">表示されていない{hiddenSelected}件も、今回の登録に含まれます。</p>}
  <div className="naga-saved">
   <button type="button" className="btn btn-sm" disabled={busy||!visible.some(r=>!existing.has(r.problem.id)&&!selected.has(r.problem.id))}
    onClick={()=>setSelected(curr=>new Set([...curr,...visible.flatMap(r=>existing.has(r.problem.id)?[]:[r.problem.id])]))}>表示中の未登録をすべて選ぶ</button>
   <button type="button" className="btn btn-sm" disabled={busy||!totalSelected} onClick={()=>setSelected(new Set())}>すべての選択を解除</button>
  </div>
  {actions('top')}
  <div className="naga-rows">
   {visible.map(({problem,candidate})=>{
    const registered=existing.has(problem.id),checked=selected.has(problem.id)&&!registered,expanded=preview===problem.id;
    const id='naga-position-'+problem.id;
    return <div className={`naga-row${checked?' is-selected':''}${registered?' is-registered':''}`} id={id} tabIndex={-1} key={problem.id} onClick={e=>{
     if(!(e.target as Element).closest('label,button,input,a,.naga-preview'))toggle(problem.id);
    }}>
     <label className="naga-row-select">
      <input type="checkbox" aria-label={problem.title+'を選択'} checked={checked} disabled={busy||registered} onChange={()=>toggle(problem.id)}/>
      <span>{problem.title}{registered&&<small className="naga-registered">登録済み</small>}</span>
     </label>
     <button type="button" className="btn btn-sm naga-row-preview" aria-expanded={expanded} aria-controls={expanded?id+'-preview':undefined} onClick={()=>setPreview(expanded?null:problem.id)}>{expanded?'局面を閉じる':'局面を見る'}</button>
     {!registered&&<label className="naga-answer">
      <input type="checkbox" aria-label={problem.title+'：NAGAの推奨を正解にする'} checked={!noAnswer.has(problem.id)} disabled={busy} onChange={e=>{const checked=e.target.checked;setNoAnswer(s=>{const n=new Set(s);if(checked)n.delete(problem.id);else n.add(problem.id);return n;});}} />
      NAGAの推奨を正解にする
     </label>}
     {expanded&&<div id={id+'-preview'} className="naga-preview"><CandidateBoard candidate={candidate} problem={problem}/></div>}
    </div>;
   })}
  </div>
  {!visible.length&&<p className="hint">現在の条件に悪手候補はありません。</p>}
  <p className="hint">正解設定を外した局面は、採点なしの復習用に保存します。打牌前の卓況を再現した画像が付きます。保存件数はブラウザの空き容量により変わります。</p>
  {actions('bottom')}
 </section>;
}
