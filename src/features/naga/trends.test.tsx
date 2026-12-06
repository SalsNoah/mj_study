import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { expect,it,vi } from 'vitest';
import { BottomNav } from '@/components/BottomNav';
import { NagaTrends } from './NagaTrends';
import { changeTrendDate,deleteTrends,entryKey,inputDay,parseEntry,registerTrend,readTrends,saveTrend,summarize,type Entry } from './trends';

const a:Entry={url:'https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'a'.repeat(64)+'v2_2',date:'2026-11-30',
 seat:'0',model:'ニシキ',bad:12.5,similar:81.2,match:60};
const b:Entry={...a,url:a.url.replace('a'.repeat(64),'b'.repeat(64)),date:'2026-12-01',bad:0,similar:92.8,match:80};
it('does not invent numbers, preserves 0, validates dates, and updates the same report, seat and type without duplicating it',()=>{
 localStorage.clear();
 expect(parseEntry({...a,match:null})).toBeNull();
 expect(parseEntry({...a,date:'2026-02-29'})).toBeNull();
 expect(parseEntry({...a,bad:101})).toBeNull();
 saveTrend(localStorage,a);
 saveTrend(localStorage,{...a,url:a.url+'&tw=0',bad:5});
 saveTrend(localStorage,{...a,model:'カガシ'});
 saveTrend(localStorage,b);
 expect(readTrends(localStorage)).toMatchObject([{bad:5},{bad:12.5},{bad:0}]);
 expect(summarize([a,b],'week')).toEqual([{label:'2026-11-30',count:2,bad:6.25,similar:87,match:70}]);
 expect(summarize([a,b],'month').map(x=>x.label)).toEqual(['2026-11','2026-12']);
 localStorage.clear();
});
it('uses the browser calendar day instead of the UTC day',()=>{
 expect(inputDay(new Date(2026,11,1,0,2))).toBe('2026-12-01');
 expect(inputDay(new Date(2026,11,1,23,59))).toBe('2026-12-01');
});
it('adds only the selected type, retains prior dates and values, and does not write invalid data',()=>{
 localStorage.clear();
 saveTrend(localStorage,a);
 expect(registerTrend(localStorage,{...a,model:'オメガ',date:'2026-12-01'})).toBe(true);
 const before=localStorage.getItem('mahjong-study:naga-trends:v1');
 expect(()=>registerTrend(localStorage,{...b,model:'ガンマ',bad:NaN})).toThrow();
 expect(localStorage.getItem('mahjong-study:naga-trends:v1')).toBe(before);
 const date='2026-12-09';
 changeTrendDate(localStorage,a,date,['オメガ']);
 expect(readTrends(localStorage)).toEqual([a,{...a,date,model:'オメガ'}]);
 expect(registerTrend(localStorage,{...a,model:'オメガ',date:'2026-12-10',bad:77})).toBe(false);
 expect(readTrends(localStorage)).toEqual([a,{...a,date,model:'オメガ'}]);
 localStorage.clear();
});
it('shows all dates and types by default, then narrows them independently via checkboxes and optional date filters',async()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);
 const root=createRoot(dom);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const input=(name:string)=>[...dom.querySelectorAll('label')].find(x=>x.textContent?.startsWith(name))?.querySelector('input')!;
 const type=async(el:HTMLInputElement,value:string)=>act(async()=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,value);
  el.dispatchEvent(new Event('input',{bubbles:true}));
 });
 const click=async(el:HTMLElement)=>act(async()=>el.click());
 const table=()=>dom.querySelector('tbody')?.textContent;
 try{
  saveTrend(localStorage,a);saveTrend(localStorage,b);saveTrend(localStorage,{...a,model:'カガシ',bad:90});
  await act(async()=>root.render(<MemoryRouter initialEntries={['/topics/naga']}><BottomNav/><NagaTrends analysis={null}/></MemoryRouter>));
  expect(dom.querySelector('nav a[aria-current="page"]')?.textContent).toBe('NAGA');
  expect(dom.querySelector('input[type=url]')).toBeNull();
  expect(input('ニシキ').checked).toBe(true);
  expect(input('カガシ').checked).toBe(true);
  expect(table()).toBe('202612-01ニシキ10%92.880%202611-30カガシ190%81.260%202611-30ニシキ112.5%81.260%');
  expect(dom.querySelectorAll('svg.naga-chart')).toHaveLength(3);
  expect(dom.querySelectorAll('svg.naga-chart g[aria-label="カガシ"]')).toHaveLength(3);
  await click(input('カガシ'));
  expect(table()).not.toContain('カガシ');
  expect(dom.querySelector('svg.naga-chart g[aria-label="カガシ"]')).toBeNull();
  await click(input('ニシキ'));
  expect(table()).toBeUndefined();
  await click([...dom.querySelectorAll('button')].find(x=>x.textContent==='全タイプを表示')!);
  expect(table()).toContain('カガシ');
  const group=[...dom.querySelectorAll('select')].find(s=>s.parentElement?.textContent?.startsWith('まとめ方'))!;
  await act(async()=>{group.value='week';group.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(table()).toBe('202611-30カガシ190%81.260%202611-30ニシキ26.25%8770%');
  await type(input('開始日'),'2026-12-01');
  expect(table()).toBe('202611-30ニシキ10%92.880%');
  await type(input('開始日'),'');
  expect(table()).toContain('カガシ');
 }finally{await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();}
});

it('deletes keyed trends without rewriting other values, and refuses damaged storage',()=>{
 const key='mahjong-study:naga-trends:v1';
 const other={...a,seat:'1',extra:{keep:true},url:a.url+'&tw=1'};
 localStorage.setItem(key,JSON.stringify([a,other,b]));
 localStorage.setItem('unrelated','unchanged');
 deleteTrends(localStorage,[entryKey(a)]);
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual([other,b]);
 expect(localStorage.getItem('unrelated')).toBe('unchanged');
 const damaged=JSON.stringify([a,{...b,bad:901}]);
 localStorage.setItem(key,damaged);
 expect(()=>deleteTrends(localStorage,[entryKey(a)])).toThrow();
 expect(localStorage.getItem(key)).toBe(damaged);
 localStorage.clear();
});
it('confirms individual and seat-specific deletion, displays point values, and caps the newest-first summary',async()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);
 const root=createRoot(dom);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const row={...a,date:'2026-12-14'};
 const related={...row,model:'オメガ',bad:9};
 const otherSeat={...row,seat:'1',bad:13};
 const older=Array.from({length:13},(_,i)=>({...a,url:a.url.replace('a'.repeat(64),(i+100).toString(16).padStart(64,'0')),date:'2026-12-'+String(i+1).padStart(2,'0'),bad:5+i/5}));
 const analysis={...row,issued:1,available:[row.model,related.model],metrics:[{name:row.model,score:{...row,count:1},added:true}],saveFailed:false};
 const button=(label:string,parent:ParentNode=dom)=>[...parent.querySelectorAll('button')].find(x=>x.textContent===label)!;
 const click=async(el:HTMLElement|SVGElement)=>act(async()=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
 try{
  for(const x of [...older,row,related,otherSeat])saveTrend(localStorage,x);
  await act(async()=>root.render(<NagaTrends analysis={analysis}/>));
  const table=dom.querySelector('.naga-summary-table')!;
  expect(table.querySelectorAll('tbody tr')).toHaveLength(10);
  expect(table.querySelector('tbody time')?.getAttribute('datetime')).toBe('2026-12-14');
  await click(button('すべて表示（15行）'));
  expect(table.querySelectorAll('tbody tr')).toHaveLength(15);
  await click(dom.querySelector('rect[aria-label="2026-12-14の悪手率を表示"]')! as SVGElement);
  expect(dom.querySelector('.naga-point-result')?.textContent).toContain('2026-12-14');
  expect(dom.querySelector('.naga-point-result')?.textContent).toContain('オメガ 9%');
  const first=dom.querySelector('.naga-history li')!;
  await click(button('この記録を削除',first));
  await click(button('キャンセル',first));
  expect(readTrends(localStorage)).toHaveLength(16);
  await click(button('この記録を削除',first));
  await click(button('削除する',first));
  expect(readTrends(localStorage)).toHaveLength(15);
  await click(button('この対局の記録を取り消す'));
  const group=dom.querySelector('[aria-label="この対局の記録を取り消す"]')!;
  expect(group.textContent).toContain('1件削除');
  await click(button('削除する',group));
  expect(readTrends(localStorage)).toEqual([...older,otherSeat]);
  expect(button('この対局の記録を取り消す')).toBeUndefined();
  expect(dom.querySelector('[aria-label="読み込んだレポートの3指標"]')?.textContent).toContain('未記録');
 }finally{await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();}
});
