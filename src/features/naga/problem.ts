import { emptyContext, type Problem, type Meld, type MeldType, type MeldFrom, type TileCode, type Wind } from '@/domain/types';
import { isTileCode, tileSortKey } from '@/domain/tiles';
import { hasErrors, validateProblem } from '@/domain/validate';
import { type Candidate, tileName, winds } from './replay.mjs';

const WIND:Wind[]=['1z','2z','3z','4z'];
export function toTile(value:string):TileCode{
 const honors:Record<string,TileCode>={E:'1z',S:'2z',W:'3z',N:'4z',P:'5z',F:'6z',C:'7z'};
 const v=honors[value]??(value.endsWith('r')?'0'+value[1]:value);
 if(!isTileCode(v))throw Error('不明な牌を除外しました。');
 return v;
}
export function makeProblem(key:string,url:string,p:Candidate,model:string, useAnswer=true):Problem{
 const draw=p.draw===null?null:toTile(p.draw);
 const hand=p.hand.slice();if(draw&&hand.pop()!==p.draw)throw Error('ツモ牌が一致しません。');
 const concealed=hand.map(toTile).sort((a,b)=>tileSortKey(a)-tileSortKey(b));
 const tiles=p.hand.map(toTile);
 const best=toTile(p.best);
 const answers=tiles.includes(best)?[best]:[...new Set(tiles.filter(t=>t===('0'+best[1])&&best[0]==='5'||t===('5'+best[1])&&best[0]==='0'))];
 const types:Record<string,MeldType>={chi:'chi',pon:'pon',daiminkan:'openKan',ankan:'closedKan',kakan:'addedKan'};
 const id='naga_'+key+'_'+p.seat+'_'+p.ri+'_'+p.i;
 const melds:Meld[]=p.melds[p.seat]!.map((g,j)=>{
  const type=types[g.kind];if(!type)throw Error('副露の種類が一致しません。');
  const m=g.tiles.map(toTile);
  if(type==='closedKan')return {id:id+'_m'+j,type,tiles:m,from:null,calledIndex:null,addedIndex:null};
  const diff=((g.target??p.seat)-p.seat+4)%4;
  const from:MeldFrom|undefined=diff===3?'left':diff===2?'opposite':diff===1?'right':undefined;
  if(!from)throw Error('副露の取得元が確認できません。');
  const calledIndex=type==='chi'||from==='left'?0:from==='opposite'?1:type==='openKan'?3:2;
  const called=m.shift()!;const added=type==='addedKan'?m.pop():undefined;
  m.splice(calledIndex,0,called);if(added)m.push(added);
  return {id:id+'_m'+j,type,tiles:m,from,calledIndex,addedIndex:added?calledIndex:null};
 });
 const score=(k:number)=>p.scores[(p.oya+k)%4]??null;
 const ctx=emptyContext();const now=new Date().toISOString();
 const problem:Problem={id,title:`NAGA｜${p.round}${p.honba?` ${p.honba}本場`:''}・${p.turn}打目（${winds[p.initial]}家スタート）`,concealed,drawn:draw,melds,
  doraIndicators:p.dora.map(toTile),answerEnabled:useAnswer,acceptedDiscards:useAnswer?answers:[],tagIds:[],privateMemo:'',sourceUrl:url,
  context:{...ctx,roundWind:WIND[winds.indexOf(p.round[0]!) ]??null,handNumber:Number(p.round[1]),seatWind:WIND[(p.seat-p.oya+4)%4]??null,
   turn:p.turn,honba:p.honba,riichiSticks:p.kyotaku,scores:{east:score(0),south:score(1),west:score(2),north:score(3)}},
  attachments:[],createdAt:now,updatedAt:now,
  explanation:`NAGA（${model}）の最上位：${tileName(p.best)}（${(p.bestP/100).toFixed(1)}%）\n実際の打牌：${tileName(p.actual)}（${(p.realP/100).toFixed(1)}%）\n${useAnswer?'この正解はNAGAの推奨に基づく復習用の設定です。':'NAGAの推奨は参考情報です。テスト用の正解は設定していません。'}`};
 const issues=validateProblem(problem);if(hasErrors(issues))throw Error(issues.filter(x=>x.level==='error').map(x=>x.message).join(' / '));
 return problem;
}

/** Export this topic’s problems only: no learning history or other topics. */
export function topicBackup(store: import('@/domain/types').Store) {
 const problems=store.problems.filter(p=>p.id.startsWith('naga_'));
 const tagIds=new Set(problems.flatMap(p=>p.tagIds));
 return {schemaVersion:1,revision:0,problems,tags:store.tags.filter(t=>tagIds.has(t.id)),study:[],attempts:[],settings:{autoSort:true},daily:{}};
}
