import { tileIndex, type Report } from './replay.mjs';

export type ReportMetrics = { count:number; bad:number; similar:number; match:number };
type EventMessage={actor?:number;type?:string;pai?:string;real_dahai?:string;reached?:boolean;tsumogiri?:boolean;pred_dahai?:unknown};
type EventRow={info?:{msg?:EventMessage};dahai_pred?:unknown[];dahai_detail?:unknown[];dahai_tsumogiri?:unknown[]};
export const classicTypes=['ニシキ','オメガ','ガンマ','ヒバカリ','カガシ'];
const classic=new Set(classicTypes);
const startTypes=new Set(['tsumo','chi','pon']);
const endTypes=new Set(['dahai','tsumo','chi','pon','hora','ryukyoku','daiminkan','ankan','kakan','end_kyoku','end_game']);
const safeGap=new Set(['reach','reach_accepted','dora','none']);
const oneDecimal=(n:number)=>Number(n.toFixed(1));

const advanced=new Set(['アナンタ','ウロボロス']);
const validVector=(p:unknown,length:number):p is number[]=>Array.isArray(p)&&p.length===length&&p.every(v=>Number.isInteger(v)&&v>=0&&v<=10000);
function detailedIndex(tile:unknown){
 if(typeof tile!=='string'||tileIndex(tile)<0)return -1;
 return tile.endsWith('r')?34+'mps'.indexOf(tile[1]!):tileIndex(tile);
}
/** Verified against 4 seats × 2 types on each of two NAGA Lite reports (formats 1.1 and 1.2).
 * The two vectors are combined as stored; the tsumogiri field is not additive.
 * For a large residual we only accept the observed case: the verified discard was the drawn tile.
 * These are empirical compatibility rules, not an official algorithm specification. */
function detailDecision(raw:unknown,tsumogiri:unknown,m:EventMessage,next:EventMessage,predicted:unknown){
 if(!Array.isArray(raw)||raw.length!==2||!validVector(raw[0],37)||!validVector(raw[1],37))return null;
 const p=raw[0].map((v,i)=>v+raw[1][i]);
 const a=detailedIndex(next.pai), z=m.type==='tsumo'?detailedIndex(m.pai):-1, q=detailedIndex(predicted);
 if(a<0||q<0||(m.type==='tsumo'&&z<0))return null;
 const total=p.reduce((s,v)=>s+v,0), originalMax=Math.max(...p);
 if(total>10000||p[q]!==originalMax)return null;
 const rest=10000-total;
 if(rest>74&&(z!==a||next.tsumogiri!==true||!validVector(tsumogiri,2)||tsumogiri[0]!+tsumogiri[1]!==p[z]))return null;
 if(z>=0)p[z]+=rest;
 const best=Math.max(...p), value=p[a];
 if(best<=0||(value===best&&p.filter(v=>v===best).length>1))return null;
 return {best,value,matched:value===best};
}

/** Replay verified against the NAGA Lite end-of-match report, not the candidate scan. */
export function reportMetrics(report:Report, initial:number, model:number):ReportMetrics|null {
 const name=report.names[model], actor=report.seats[initial];
 const detail=name!==undefined&&advanced.has(name);
 const version=report.dataVersion;
 // NAGA 2.2 format 1.1 may contain both split and classic vectors. Nishiki's
 // 34-slot vector in that format was checked against the official report.
 const classicVersion=version==='1.0'||version==='1.2'||(version==='1.1'&&name==='ニシキ');
 if(actor===undefined||!name||report.nagaVersion!=='2.2'||(detail?version!=='1.1'&&version!=='1.2':!classic.has(name)||!classicVersion))return null;
 let count=0, matches=0, bad=0, loss=0;
 for(const section of report.rounds){
  if(!Array.isArray(section)||!section.length||section.length>1500)return null;
  const rows=section as EventRow[];
  if(rows[0]?.info?.msg?.type!=='start_kyoku')return null;
  for(let i=1;i<rows.length;i++){
   const r=rows[i], m=r?.info?.msg;
   if(!m||typeof m.type!=='string')return null;
   if(m.actor!==actor||!startTypes.has(m.type)||m.reached===true)continue;
   const actual=tileIndex(m.real_dahai);
   const next=rows.slice(i+1,i+6).map(x=>x?.info?.msg).find(x=>!x?.type||!safeGap.has(x.type));
   if(!next?.type){if(actual>=0&&i+1<rows.length)return null;continue;}
   if(!endTypes.has(next.type))return null;
   if(next.type!=='dahai')continue;
   if(actual<0||next.actor!==actor||next.pai!==m.real_dahai||m.reached!==false)return null;
   const prediction=Array.isArray(m.pred_dahai)?m.pred_dahai[model]:model===0?m.pred_dahai:undefined;
   if(detail){
    const decision=detailDecision(r.dahai_detail?.[model],r.dahai_tsumogiri?.[model],m,next,prediction);
    if(!decision)return null;
    count++;matches+=Number(decision.matched);bad+=Number(decision.value<500);loss+=decision.best-decision.value;
   }else{
    const p=r.dahai_pred?.[model];
    if(!validVector(p,34))return null;
    const max=Math.max(...p), value=p[actual], predicted=tileIndex(prediction);
    if(!max||predicted<0||p[predicted]!==max||(value===max&&actual!==predicted))return null;
    count++;matches+=Number(actual===predicted);bad+=Number(value<500);loss+=max-value;
   }
  }
 }
 return count?{count,bad:oneDecimal(100*bad/count),similar:oneDecimal(100-loss/(100*count)),match:oneDecimal(100*matches/count)}:null;
}
