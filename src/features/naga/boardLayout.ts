import type { Candidate } from './replay.mjs';

export const RIVER_COLUMNS=6;
const TILE_STEP_X=33, ROW_STEP_Y=39;
export function riverTileOffset(index:number){
 return {x:13+(index%RIVER_COLUMNS)*TILE_STEP_X,y:46+Math.floor(index/RIVER_COLUMNS)*ROW_STEP_Y};
}
export function boardPanelHeight(rivers:Candidate['rivers']){
 const rows=Math.max(4,...rivers.map(r=>Math.ceil(r.length/RIVER_COLUMNS)));
 return 46+rows*ROW_STEP_Y+9;
}
export function meldRowOffset(panelHeight:number,index:number){
 return panelHeight-13-index*42;
}
type Group=Candidate['melds'][number][number];
export type MeldFace={tile:string|null;sideways?:boolean;stacked?:string};
export function visibleMeldFaces(group:Group, actor:number):MeldFace[]{
 if(group.kind==='ankan')return [{tile:null},{tile:group.tiles[1]!},{tile:group.tiles[2]!},{tile:null}];
 const from=((group.target??actor)-actor+4)%4;
 const at=group.kind==='chi'||from===3?0:from===2?1:group.kind==='daiminkan'?3:2;
 const [called,...rest]=group.tiles;
 const stacked=group.kind==='kakan'?rest.pop():undefined;
 const result:MeldFace[]=rest.map(tile=>({tile}));
 result.splice(at,0,{tile:called!,sideways:true,stacked});
 return result;
}
