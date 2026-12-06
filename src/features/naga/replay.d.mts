export type Report = { names: string[]; rounds: unknown[]; seats: number[]; dataVersion:string|null; nagaVersion:string|null };
export type Candidate = {
 ri:number; i:number; turn:number; initial:number; seat:number; oya:number; round:string;
 honba:number; kyotaku:number; remaining:number|null; hand:string[]; draw:string|null;
 actual:string; best:string; bestP:number; realP:number; dora:string[]; scores:number[];
 rivers:{tile:string;reach:boolean;taken:boolean;tsumogiri:boolean|null}[][];
 melds:{kind:string;target:number|null;tiles:string[]}[][];
};
export function tileIndex(tile: unknown):number;
export const winds: readonly string[];
export const levels: readonly string[];
export function tileName(code:string):string;
export function parseUrl(value:string):{id:string;url:string;json:string};
export function inspectReport(data:unknown):Report;
export function extract(report:Report, initial:number, model:number):{positions:Candidate[];skipped:number;decisions:number;readRounds:number};
export function filtered(positions:Candidate[],level:string):Candidate[];
