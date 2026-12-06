import {describe,it,expect,beforeEach} from 'vitest';
import {extract,inspectReport, type Candidate} from './replay.mjs';
import {makeProblem,topicBackup} from './problem';
import {LocalStorageRepository} from '@/storage/repository';
import {emptyStore} from '@/domain/types';
import {isInTest} from '@/domain/quiz';
const pos:Candidate={ri:0,i:2,turn:2,initial:1,seat:3,oya:2,round:'東1局',honba:1,kyotaku:0,remaining:55,
 hand:'1m 2m 3m 4m 5mr 6m 7p 8p 9p 1s 2s 3s E N'.split(' '),draw:'N',actual:'N',best:'5m',bestP:9100,realP:100,
 dora:['P'],scores:[25000,24900,26000,24100],rivers:[[],[],[],[]],melds:[[],[],[],[]]};
const book=()=>{const repo=new LocalStorageRepository();const r=repo.load();if(!r.ok)throw Error(r.reason);return [repo,r.store] as const;};
const path='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'0'.repeat(64)+'v2_2';
describe('NAGA native topic',()=>{
 beforeEach(()=>localStorage.clear());
 it('maps red and drawn tiles, correct answer, current seat and scores',()=>{
  const card=makeProblem('digest_0',path,pos,'ニシキ');
  expect(card.concealed).toContain('0m');expect(card.drawn).toBe('4z');
  expect(card.acceptedDiscards).toEqual(['0m']);expect(card.context.seatWind).toBe('2z');
  expect(card.context.scores).toEqual({east:26000,south:24100,west:25000,north:24900});
  expect(card.explanation).toContain('91.0%');expect(card.title).not.toContain('91.0%');
 });
 it('maps direction and both tiles for a red-five pon; model is a separate stable identity',()=>{
  const p={...pos,seat:0,hand:['1m','2m','3m','4m','6m','7p','8p','9p','1s','2s','N'],best:'7p',
    melds:[[{kind:'pon',target:1,tiles:['5pr','5p','5p']}],[],[],[]]};
  const a=makeProblem('digest_0',path,p,'ニシキ');
  expect(a.melds[0]).toMatchObject({from:'right',calledIndex:2,tiles:['5p','5p','0p']});
  expect(makeProblem('digest_1',path,p,'カガシ').id).not.toBe(a.id);
 });
 it('rotates East 1 positions according to the dealer',()=>{
  const draw='N',best='2m';const scores=Array(34).fill(0);scores[1]=10000;
  const row=(msg:unknown)=>({info:{msg}});
  const first=pos.hand.slice(0,-1);
  const raw={naga_types:['ニシキ'],pred:[[row({type:'start_kyoku',bakaze:'E',kyoku:1,oya:2,honba:0,tehais:[first,first,first,first],dora_marker:'P'}),
   {...row({type:'tsumo',actor:3,pai:draw,pred_dahai:[best],real_dahai:'N'}),dahai_pred:[scores]},row({type:'dahai',actor:3,pai:'N'})]]};
  const rep=inspectReport(raw);
  expect(extract(rep,0,0).decisions).toBe(0);expect(extract(rep,1,0).positions[0]?.seat).toBe(3);
 });
 it('keeps opposite explicit flags on identical river tiles and does not guess unknown or reveal the next discard',()=>{
  const row=(msg:unknown)=>({info:{msg}});
  const first=pos.hand.slice(0,-1), scores=Array(34).fill(0);scores[1]=10000;
  const report=inspectReport({naga_types:['ニシキ'],pred:[[
   row({type:'start_kyoku',bakaze:'E',kyoku:1,oya:2,honba:0,tehais:[first,first,first,first],dora_marker:'P'}),
   ...[true,false,undefined].map(tsumogiri=>row({type:'dahai',actor:2,pai:'3m',tsumogiri})),
   {...row({type:'tsumo',actor:3,pai:'N',pred_dahai:['2m'],real_dahai:'N'}),dahai_pred:[scores]},
   row({type:'dahai',actor:3,pai:'N',tsumogiri:true}),
  ]]});
  const p=extract(report,1,0).positions[0]!;
  expect(p.rivers[2]?.map(x=>[x.tile,x.tsumogiri])).toEqual([['3m',true],['3m',false],['3m',null]]);
  expect(p.rivers[3]).toEqual([]);
 });
 it('writes atomically and deduplicates without replacing edits; exported cards merge into an unchanged-format store',()=>{
  const [repo,base]=book();const first=makeProblem('digest_0',path,pos,'ニシキ');
  first.attachments=[{id:'img',dataUrl:'data:image/jpeg;base64,/9j/2Q==',width:900,height:700,role:'question'}];
  const written=repo.addProblems(base,[first],'NAGA',true);
  expect(written.ok).toBe(true);if(!written.ok)return;
  const edit=repo.saveProblem(written.store,{...written.store.problems.find(p=>p.id===first.id)!,privateMemo:'本人のメモ'},false);
  expect(edit.ok).toBe(true);if(!edit.ok)return;
  expect(repo.addProblems(base,[first],'NAGA',true).ok).toBe(false);
  const repeat=repo.addProblems(edit.store,[first],'NAGA',true);
  expect(repeat.ok).toBe(true);if(!repeat.ok)return;
  const backup=topicBackup(repeat.store);
  expect(backup.problems).toHaveLength(1);expect(backup.problems[0]?.privateMemo).toBe('本人のメモ');
  expect(backup.attempts).toHaveLength(0);
  localStorage.clear();
  const incoming=repo.importJson(emptyStore(),JSON.stringify(backup),'merge');
  expect(incoming.ok).toBe(true);if(!incoming.ok)return;
  const added=incoming.store.problems.find(p=>p.title.startsWith('NAGA'))!;
  expect(added.attachments[0]?.role).toBe('question');
  expect(isInTest(incoming.store.study.find(s=>s.problemId===added.id))).toBe(true);
 });
});
