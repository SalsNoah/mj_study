import { expect, it } from 'vitest';
import { inspectReport } from './replay.mjs';
import { reportMetrics } from './reportMetrics';

const event=(msg:unknown)=>({info:{msg}});
const score=(a:number,b:number)=>[a,b,...Array(32).fill(0)];
const discard=(actor:number,pai:string)=>event({type:'dahai',actor,pai});
const deal=(actor:number,real:string,p:unknown,reached=false)=>({
 ...event({type:'tsumo',actor,reached,real_dahai:real,pred_dahai:['1m','1m']}),dahai_pred:[p,null],
});
function report(){
 return inspectReport({data_version:[1,2],naga_version:[2,2],naga_types:['ニシキ','アナンタ'],pred:[[
  event({type:'start_kyoku',bakaze:'E',kyoku:1,oya:2}),
  deal(2,'1m',score(9999,0)),discard(2,'1m'),
  deal(2,'2m',score(9500,500)),event({type:'reach',actor:2}),discard(2,'2m'),
  deal(2,'2m',score(9501,499)),discard(2,'2m'),
  deal(2,'2m',score(10000,0),true),discard(2,'2m'),
  deal(2,'2m',score(10000,0)),deal(3,'2m',score(10000,0)),discard(3,'2m')
 ]]});
}
it('uses the East 1 dealer mapping, excludes forced and unrealized discards and treats exactly 5% as not bad',()=>{
 const input=report();
 expect(reportMetrics(input,0,0)).toEqual({count:3,bad:33.3,similar:40,match:33.3});
 expect(reportMetrics(input,1,0)).toEqual({count:1,bad:100,similar:0,match:0});
 expect(reportMetrics(input,2,0)).toBeNull();
});
it('does not publish a partial value for a missing decision vector, unsupported format or split model',()=>{
 const input=report();
 expect(reportMetrics({...input,dataVersion:'1.3'},0,0)).toBeNull();
 expect(reportMetrics(input,0,1)).toBeNull();
 const round=input.rounds[0] as Array<{dahai_pred?:unknown}>;
 round[1]!.dahai_pred=undefined;
 expect(reportMetrics(input,0,0)).toBeNull();
});

it('accepts the verified 1.1 Nishiki classic vector at a nonzero model index for South',()=>{
 const input=report();
 input.dataVersion='1.1';
 input.names=['オメガ','ニシキ'];
 const expected={count:1,bad:100,similar:0,match:0};
 const baseline={...input,dataVersion:'1.2'};
 const round=input.rounds[0] as Array<{dahai_pred?:unknown[]}>;
 for(const row of round)if(row.dahai_pred)row.dahai_pred[1]=row.dahai_pred[0];
 expect(reportMetrics(baseline,1,1)).toEqual(expected);
 expect(reportMetrics(input,1,1)).toEqual(expected);
 expect(reportMetrics(input,1,0)).toBeNull();
 expect(reportMetrics({...input,dataVersion:'1.3'},1,1)).toBeNull();
 round[11]!.dahai_pred![1]=[0];
 expect(reportMetrics(input,1,1)).toBeNull();
});

const vec=(scores:Record<number,number>)=>Array.from({length:37},(_,i)=>scores[i]??0);
function advancedReport(version:number){
 const d=(draw:string,actual:string,preferred:string,a:number[],b:number[],ts:[number,number],tsumogiri:boolean)=>{
  return [{...event({type:'tsumo',actor:2,reached:false,pai:draw,real_dahai:actual,pred_dahai:[preferred,preferred]}),
   dahai_pred:[null,null],dahai_detail:[[a,b],[a,b]],dahai_tsumogiri:[ts,ts]},
   event({type:'dahai',actor:2,pai:actual,tsumogiri})];
 };
 return inspectReport({data_version:[1,version],naga_version:[2,2],naga_types:['アナンタ','ウロボロス'],pred:[[
  event({type:'start_kyoku',bakaze:'E',kyoku:1,oya:2}),
  ...d('3m','5mr','1m',vec({0:7000,4:500}),vec({0:2000,34:500}),[0,0],false),
  ...d('6s','6s','5m',vec({4:3364,23:2410,25:227}),vec({}),[2410,0],true),
  ...d('F','F','F',vec({}),vec({}),[0,0],true),
  ...d('4m','2m','1m',vec({0:9500,1:499}),vec({}),[0,0],false),
 ]]});
}
it('reconstructs the split vector, keeps red tiles separate and accounts for the verified residual tsumogiri',()=>{
 for(const version of [1,2])for(const model of [0,1]){
  expect(reportMetrics(advancedReport(version),0,model)).toEqual({count:4,match:50,bad:25,similar:56.2});
 }
});
it('does not record a split-model result for an unknown format, broken vector or unexplained residual',()=>{
 const report=advancedReport(2);
 expect(reportMetrics({...report,dataVersion:'1.3'},0,0)).toBeNull();
 const round=report.rounds[0] as Array<{dahai_tsumogiri?:unknown;dahai_detail?:unknown}>;
 round[3]!.dahai_tsumogiri=[[2,0],[3,0]];
 expect(reportMetrics(report,0,0)).toBeNull();
 round[1]!.dahai_detail=[[[0],[0]],null];
 expect(reportMetrics(report,0,0)).toBeNull();
});
