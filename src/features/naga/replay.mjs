export const winds=['東','南','西','北'];
export const levels=['全','多','並','少'];
const letters=['E','S','W','N','P','F','C'];
const suits=['m','p','s'];
export const isTile=x=>typeof x==='string'&&/^(?:[1-9][mps]|5[mps]r|[ESWNPFC])$/.test(x);
const norm=x=>x.endsWith('r')?x.slice(0,-1):x;
export const tileIndex=x=>!isTile(x)?-1:x.length===1?27+letters.indexOf(x):9*suits.indexOf(x[1])+Number(x[0])-1;
const tileList=a=>Array.isArray(a)&&a.every(isTile);
export const tileName=x=>x.length===1?['東','南','西','北','白','發','中'][letters.indexOf(x)]:(x.endsWith('r')?'赤':'')+x[0]+['萬','筒','索'][suits.indexOf(x[1])];
const goodId=/^(?:[0-9a-f]{32,128}(?:v[0-9]+(?:_[0-9]+){0,4})?)$/;
export function parseUrl(value){
  let u;try{u=new URL(value.trim())}catch{throw Error('NAGAの解析レポートURLを貼ってください。')}
  if(u.origin!=='https://naga.dmv.nico'||u.username||u.password)throw Error('naga.dmv.nico の解析レポートURLのみ読み込めます。');
  const fromPath=u.pathname.match(/^\/(?:reports\/([^/]+)\.json|htmls\/([^/]+)\.html)$/);
  const query=u.searchParams.getAll('report_id');
  const isViewer=/^\/htmls\/report_viewer(?:_v2)?\.html$/.test(u.pathname);
  const id=isViewer&&query.length===1?query[0]:!isViewer&&!query.length?(fromPath?.[1]??fromPath?.[2]):null;
  if(!goodId.test(id??''))throw Error('レポートIDを確認できません。NAGAで開いた解析レポートのアドレスを貼ってください。');
  const origin=u.origin;
  return {id,json:origin+'/reports/'+id+'.json',url:origin+'/htmls/report_viewer.html?report_id='+id};
}
const seat=a=>Number.isInteger(a)&&a>=0&&a<4;
const NON_STATE=new Set(['none','reach','start_game','end_game','end_kyoku','hora','ryukyoku']);
function remove(h,t){
  const i=h.lastIndexOf(t);
  if(i<0)throw Error('手牌と牌譜のイベントが一致しません。');
  h.splice(i,1);
}
export function inspectReport(d){
  const rounds=d?.pred, start=rounds?.[0]?.[0]?.info?.msg;
  if(!Array.isArray(rounds)||!rounds.length||rounds.length>100||start?.type!=='start_kyoku'||start.bakaze!=='E'||start.kyoku!==1||!seat(start.oya))
    throw Error('東1局から始まる四麻のNAGAレポートを読み込んでください。');
  const first=rounds.flat().find(r=>Array.isArray(r?.dahai_pred)&&r.dahai_pred.length)?.dahai_pred;
  if(!first||first.length>20)throw Error('NAGAの打牌評価が含まれていません。');
  const types=Object.entries(d.naga_types??{});
  const names=types.length===first.length?types.map(([,v])=>typeof v==='string'?v.slice(0,36):''):Array(first.length).fill('');
  return {rounds,start,dataVersion:Array.isArray(d.data_version)?d.data_version.join('.'):null,nagaVersion:Array.isArray(d.naga_version)?d.naga_version.join('.'):null,seats:winds.map((_,i)=>(start.oya+i)%4),names:names.map((v,i)=>v||'タイプ '+(i+1))};
}
export function extract(report, initial, model){
  if(!seat(initial)||!Number.isInteger(model)||!report.names[model])throw Error('東1局の席とNAGAタイプを選んでください。');
  const a=report.seats[initial], out=[];
  let skipped=0, decisions=0, readRounds=0;
  report.rounds.forEach((round,ri)=>{
    const start=round?.[0]?.info?.msg;
    if(!Array.isArray(round)||round.length>1500||start?.type!=='start_kyoku'||!seat(start.oya)||!letters.slice(0,4).includes(start.bakaze)||
       !Number.isInteger(start.kyoku)||start.kyoku<1||start.kyoku>4||!Number.isInteger(start.honba)||start.honba<0||
       !Array.isArray(start.tehais)||start.tehais.length!==4||start.tehais.some(h=>!tileList(h)||h.length!==13)||!isTile(start.dora_marker)){
      skipped++;return;
    }
    const hand=start.tehais[a].slice(), rivers=[[],[],[],[]], melds=[[],[],[],[]], dora=[start.dora_marker];
    const scores=Array.isArray(start.scores)&&start.scores.length===4&&start.scores.every(Number.isFinite)?start.scores.slice():[];
    const reached=[false,false,false,false];
    let turn=0, kyotaku=Number.isInteger(start.kyotaku)?start.kyotaku:0, mismatch=false;
    const roundOut=[];let roundDecisions=0;
    try {
      for(let i=1;i<round.length;i++){
        const r=round[i], m=r?.info?.msg;
        if(!m||typeof m.type!=='string')throw Error('unknown');
        const t=m.type, who=m.actor;
        if(['tsumo','dahai','chi','pon','daiminkan','ankan','kakan','reach','reach_accepted'].includes(t)&&!seat(who))throw Error('seat');
        if(t==='tsumo'){
          if(who===a){if(!isTile(m.pai))throw Error('draw');hand.push(m.pai);}
        } else if(t==='dahai'){
          if(!isTile(m.pai))throw Error('discard');
          if(who===a)remove(hand,m.pai);
          rivers[who].push({tile:m.pai,reach:reached[who]==='declared',taken:false,tsumogiri:typeof m.tsumogiri==='boolean'?m.tsumogiri:null});
          if(reached[who]==='declared')reached[who]=true;
        } else if(['chi','pon','daiminkan','ankan','kakan'].includes(t)){
          if(!tileList(m.consumed)||(t!=='ankan'&&!isTile(m.pai))||m.consumed.length!==({chi:2,pon:2,daiminkan:3,ankan:4,kakan:3})[t])throw Error('meld');
          if(t==='kakan'){
            const group=melds[who].find(g=>g.kind==='pon'&&norm(g.tiles[0])===norm(m.pai));
            if(!group)throw Error('added kan');
            if(who===a)remove(hand,m.pai);
            group.kind=t;group.tiles.push(m.pai);
          }else{
            if(who===a)m.consumed.forEach(x=>remove(hand,x));
            if(t!=='ankan'){
              const item=seat(m.target)&&rivers[m.target].at(-1);
              if(!item||item.tile!==m.pai||item.taken)throw Error('claimed tile');
              item.taken=true;
            }
            melds[who].push({kind:t,target:t==='ankan'?null:m.target,tiles:t==='ankan'?m.consumed.slice():[m.pai,...m.consumed]});
          }
        } else if(t==='reach'){
          reached[who]='declared';
        } else if(t==='reach_accepted'){
          kyotaku++;
          if(scores.length&&Array.isArray(m.deltas)&&m.deltas.length===4&&m.deltas.every(Number.isFinite))m.deltas.forEach((x,k)=>scores[k]+=x);
        } else if(t==='dora'){
          if(!isTile(m.dora_marker))throw Error('dora');dora.push(m.dora_marker);
        } else if(!NON_STATE.has(t)){
          throw Error('unsupported event');
        }
        if(who!==a||!['tsumo','chi','pon'].includes(t)||!isTile(m.real_dahai))continue;
        turn++;
        if(!hand.includes(m.real_dahai)||hand.length+melds[a].length*3!==14)throw Error('pre-discard hand');
        const next=round.slice(i+1,i+5).map(x=>x?.info?.msg).find(x=>x?.type==='dahai'||x?.type==='tsumo'||['chi','pon','hora'].includes(x?.type));
        if(next?.type!=='dahai'||next.actor!==a||next.pai!==m.real_dahai)throw Error('pre-discard event');
        const ps=r.dahai_pred?.[model];
        const best=Array.isArray(m.pred_dahai)?m.pred_dahai[model]:model===0?m.pred_dahai:null;
        if(!isTile(best)||!Array.isArray(ps)||ps.length!==34||ps.some(v=>!Number.isInteger(v)||v<0||v>10000))continue;
        const actual=m.real_dahai, bestP=ps[tileIndex(best)], realP=ps[tileIndex(actual)];
        if(!hand.some(x=>norm(x)===norm(best))||bestP!==Math.max(...ps)||bestP<1)continue;
        roundDecisions++;
        if(norm(best)===norm(actual)||bestP===realP)continue;
        const remaining=Number.isInteger(m.left_hai_num)?m.left_hai_num:null;
        roundOut.push({ri,i,turn,initial,seat:a,oya:start.oya,round:winds[letters.indexOf(start.bakaze)]+start.kyoku+'局',
          honba:start.honba,kyotaku,remaining,hand:hand.slice(),draw:t==='tsumo'?m.pai:null,actual,best,bestP,realP,
          dora:dora.slice(),rivers:rivers.map(row=>row.map(x=>({...x}))),melds:melds.map(row=>row.map(g=>({kind:g.kind,target:g.target,tiles:g.tiles.slice()}))),scores:scores.slice()});
      }
    }catch{mismatch=true;skipped++;}
    if(!mismatch){readRounds++;decisions+=roundDecisions;out.push(...roundOut);}
  });
  return {positions:out,skipped,decisions,readRounds};
}
export function filtered(positions,level){
  if(!levels.includes(level))throw Error('検出レベルを選んでください。');
  return positions.filter(p=>level==='全'||(level==='多'&&p.bestP-p.realP>=1500)||(level==='並'&&p.bestP-p.realP>=3500)||(level==='少'&&p.realP<500&&p.bestP-p.realP>=3500));
}
