import { act, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CandidateReview } from './CandidateReview';
import { makeProblem } from './problem';
import type { Candidate } from './replay.mjs';

const url='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'a'.repeat(64)+'v2_2';
const candidate=(ri:number,i:number,turn:number):Candidate=>({
 ri,i,turn,round:ri?'南1':'東1',initial:0,seat:0,oya:0,honba:ri,kyotaku:1,remaining:40,
 hand:'1m 2m 3m 4m 5mr 6m 7p 8p 9p 1s 2s 3s E N'.split(' '),draw:'N',
 best:'2m',actual:'N',bestP:9857,realP:143,dora:['P'],scores:[25100,24000,25000,25000],
 rivers:[[{tile:'7s',reach:true,taken:true,tsumogiri:true}],[],[],[]],
 melds:[[],[{kind:'pon',target:0,tiles:['7s','7s','7s']}],[],[]],
});
const rows=[candidate(0,3,1),candidate(0,10,2),candidate(1,6,1)].map(c=>({candidate:c,problem:makeProblem('test',url,c,'ニシキ')}));
function TestScreen({saveSpy,level='all'}:{saveSpy:(ids:string[])=>void;level?:string}){
 const [selected,setSelected]=useState(new Set<string>());
 const [noAnswer,setNoAnswer]=useState(new Set<string>());
 const [registrationMessage,setMessage]=useState('');
 const feedbackRef=useRef<HTMLDivElement>(null);
 return <MemoryRouter><CandidateReview detection={{converted:level==='all'?rows:rows.slice(0,2),readRounds:2,skipped:0,unsaved:0}}
  selected={selected} setSelected={setSelected} noAnswer={noAnswer} setNoAnswer={setNoAnswer} existing={new Set()}
  allSelectable={new Set(rows.map(r=>r.problem.id))} busy={false} externalConflict={false} save={()=>{saveSpy([...selected]);setMessage('登録しました');}}
  feedbackRef={feedbackRef} saving={false} done={0} total={0} registrationMessage={registrationMessage} registrationError="" saved={[]}
 /></MemoryRouter>;
}
async function mount(){
 const el=document.createElement('div');document.body.append(el);
 const root=createRoot(el), save=vi.fn();
 const render=async(level?:string)=>act(async()=>root.render(<TestScreen saveSpy={save} level={level}/>));
 await render();
 const button=(title:string)=>[...el.querySelectorAll('button')].filter(b=>b.textContent===title);
 const change=async(i:number,value:string)=>act(async()=>{const select=el.querySelectorAll('select')[i]!;select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));});
 const click=async(target:HTMLElement)=>act(async()=>target.click());
 return {el,root,save,render,button,change,click,close:async()=>{await act(async()=>root.unmount());el.remove();}};
}
beforeEach(()=>vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true));
afterEach(()=>vi.unstubAllGlobals());
describe('candidate controls',()=>{
 it('selects only displayed unregistered candidates, keeps other choices, and saves from both buttons',async()=>{
  const p=await mount();
  try{
   await p.change(0,'1');
   await p.click(p.button('表示中の未登録をすべて選ぶ')[0]!);
   expect(p.el.querySelector('.naga-candidate-count')?.textContent).toContain('選択中 1件（表示中 1件／非表示 0件）');
   await p.change(0,'0');
   expect(p.el.querySelector('.naga-candidate-count')?.textContent).toContain('選択中 1件（表示中 0件／非表示 1件）');
   await p.click(p.button('表示中の未登録をすべて選ぶ')[0]!);
   await p.change(1,'late');
   expect(p.el.querySelector('.naga-row-select span')?.textContent).toContain('2打目');
   await p.change(2,rows[0]!.problem.id);
   expect(document.activeElement?.id).toBe('naga-position-'+rows[0]!.problem.id);
   await p.render('narrow');
   expect(p.el.querySelector('.naga-candidate-count')?.textContent).toContain('選択中 3件（表示中 2件／非表示 1件）');
   const btns=p.button('選んだ3件を問題に登録');
   expect(btns).toHaveLength(2);
   await p.click(btns[0]!);await p.click(btns[1]!);
   expect(p.save).toHaveBeenCalledTimes(2);
   for(const [ids] of p.save.mock.calls)expect(new Set(ids)).toEqual(new Set(rows.map(r=>r.problem.id)));
   expect(btns[1]!.parentElement?.querySelector('[role=status]')?.textContent).toBe('登録しました');
   expect(btns[0]!.parentElement?.querySelector('[role=status]')).toBeNull();
  }finally{await p.close();}
 });
 it('shows the full pre-discard board without exposing the answer or changing selection',async()=>{
  const p=await mount();
  try{
   const first=p.el.querySelector('.naga-row')!;
   const toggle=first.querySelector<HTMLButtonElement>('.naga-row-preview')!;
   await p.click(toggle);
   const board=first.querySelector('.naga-full-board');
   expect(board?.querySelectorAll('.naga-board-seat')).toHaveLength(4);
   expect(board?.querySelector('.naga-board-river .is-taken.is-tsumogiri.is-reach')).not.toBeNull();
   expect(board?.querySelector('.naga-board-meld .is-sideways')).not.toBeNull();
   expect(board?.querySelector('.naga-board-own')?.textContent).toContain('打牌前の手牌');
   expect(board?.querySelector('.naga-board-dora')?.textContent).toContain('ドラ表示牌');
   expect(board?.innerHTML).not.toMatch(/9857|98\.57|推奨|実際の打牌/);
   expect(first.querySelector<HTMLInputElement>('input')?.checked).toBe(false);
   expect(toggle.getAttribute('aria-expanded')).toBe('true');
   await p.click(toggle);
   expect(first.querySelector('.naga-preview')).toBeNull();
  }finally{await p.close();}
 });
});
