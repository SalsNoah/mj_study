import { tileImageUrl } from '@/components/tileImages';
import { LIMITS, type Attachment, type Problem, type TileCode } from '@/domain/types';
import { toTile } from './problem';
import { type Candidate, winds } from './replay.mjs';
import { boardPanelHeight, meldRowOffset, riverTileOffset, visibleMeldFaces } from './boardLayout';

export async function boardImage(p:Candidate, problem:Problem):Promise<Attachment>{
 const rivers=p.rivers.map(r=>r.map(a=>({...a,tile:toTile(a.tile)})));
 const melds=p.melds.map((row,actor)=>row.map(m=>visibleMeldFaces(m,actor)));
 const hand=[...problem.concealed,...(problem.drawn?[problem.drawn]:[])];
 const codes=new Set<TileCode>([...hand,...problem.doraIndicators,...rivers.flat().map(x=>x.tile)]);
 for(const face of melds.flat(2)){
  if(face.tile)codes.add(toTile(face.tile));
  if(face.stacked)codes.add(toTile(face.stacked));
 }
 const images=new Map(await Promise.all([...codes].map(async code=>{
  const image=new Image();image.src=tileImageUrl(code);await image.decode();return [code,image] as const;
 })));
 const panelHeight=boardPanelHeight(p.rivers);
 const handTop=115+2*panelHeight+15+45;
 const c=document.createElement('canvas');c.width=900;c.height=handTop+110;
 const g=c.getContext('2d');if(!g)throw Error('局面画像を作成できませんでした。');
 const txt=(s:string,x:number,y:number,size=22,color='#ffffff')=>{g.fillStyle=color;g.font=`600 ${size}px sans-serif`;g.fillText(s,x,y);};
 const tile=(code:TileCode,x:number,y:number,w:number,h:number,opts:{reach?:boolean;taken?:boolean;gray?:boolean;sideways?:boolean}={})=>{
  g.save();
  if(opts.gray)g.filter='grayscale(0.78) brightness(0.76)';
  if(opts.sideways){g.translate(x+w/2,y+h/2);g.rotate(-Math.PI/2);g.drawImage(images.get(code)!,-h/2,-w/2,h,w);}
  else g.drawImage(images.get(code)!,x,y,w,h);
  g.restore();
  if(opts.reach){g.fillStyle='#fdd69c';g.fillRect(x+3,y+h-5,w-6,3);}
  if(opts.taken){g.lineWidth=3;g.strokeStyle='#f95454';g.strokeRect(x+1.5,y+1.5,w-3,h-3);}
 };
 g.fillStyle='#0e342b';g.fillRect(0,0,c.width,c.height);
 txt(`${p.round}  ${p.honba}本場  ·  ${p.turn}打目`,28,42,32);
 txt(`残り ${p.remaining??'—'}枚  ·  供託 ${p.kyotaku}`,30,81,20,'#d2e5d9');
 txt('ドラ表示牌',542,36,22);
 problem.doraIndicators.forEach((t,j)=>tile(t,540+j*40,50,34,43));
 for(let k=0;k<4;k++){
  const a=(p.oya+k)%4, x=28+k%2*431, y=115+Math.floor(k/2)*(panelHeight+15);
  g.fillStyle='#184a3e';g.fillRect(x,y,414,panelHeight);
  txt(`${winds[k]}家${a===p.seat?'（自分）':''}  ${p.scores[a]?.toLocaleString('ja-JP')??''}`,x+13,y+27,22);
  rivers[a]!.forEach((item,j)=>{
   const offset=riverTileOffset(j);
   tile(item.tile,x+offset.x,y+offset.y,29,34,{reach:item.reach,taken:item.taken,gray:item.tsumogiri===true});
  });
  if(melds[a]!.length){
   g.fillStyle='#75a694';g.fillRect(x+228,y+41,1,panelHeight-51);
   txt('副露',x+247,y+30,17,'#d2e5d9');
   melds[a]!.forEach((faces,index)=>{
    const bottom=y+meldRowOffset(panelHeight,index);
    let left=x+247;
    for(const face of faces){
     const w=face.sideways?30:23,h=face.sideways?19:29;
     if(face.tile)tile(toTile(face.tile),left,bottom-h,w,h,{sideways:face.sideways});
     else{
      g.fillStyle='#b8c4b9';g.fillRect(left,bottom-h,w,h);
      g.fillStyle='#819d8d';g.fillRect(left+3,bottom-h+3,w-6,h-6);
     }
     if(face.stacked)tile(toTile(face.stacked),left,bottom-h-21,w,h,{sideways:true});
     left+=w+5;
    }
   });
  }
 }
 txt('打牌前の手牌',30,handTop,24);
 const legends=[];
 if(rivers.some(r=>r.some(t=>t.tsumogiri===true)))legends.push('灰色：ツモ切り');
 if(rivers.some(r=>r.some(t=>t.taken)))legends.push('赤枠：鳴かれた牌');
 if(legends.length)txt(legends.join('　'),535,handTop,17,'#d2e5d9');
 hand.forEach((t,j)=>tile(t,30+j*47+(problem.drawn&&j===hand.length-1?12:0),handTop+16,41,54));
 txt('NAGA解析から再現',683,c.height-9,17,'#d2e5d9');
 for(const q of [.74,.60,.45,.32]){
  const data=c.toDataURL('image/jpeg',q);
  if(data.startsWith('data:image/jpeg;base64,')&&Math.ceil((data.length-23)*.75)<=LIMITS.attachmentTargetBytes)
   return {id:problem.id+'_board',dataUrl:data,width:c.width,height:c.height,role:'question'};
 }
 throw Error('局面画像が保存上限を超えました。');
}
