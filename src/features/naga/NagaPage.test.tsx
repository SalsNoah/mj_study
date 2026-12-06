import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AppProvider } from '@/app/store';
import { STORAGE_KEY, type Store } from '@/domain/types';
import { filterTestCandidates } from '@/domain/quiz';
import { NagaPage } from './NagaPage';
import { DetailPage } from '@/features/detail/DetailPage';
import { readHistory } from './history';
import { inputDay, readTrends } from './trends';

const boardGate=vi.hoisted(()=>({next:null as Promise<void>|null}));
vi.mock('./board',()=>({boardImage:async (_c:unknown,p:{id:string})=>{
 const waiting=boardGate.next;boardGate.next=null;if(waiting)await waiting;
 return {id:p.id+'_board',dataUrl:'data:image/jpeg;base64,/9j/2Q==',width:900,height:700,role:'question'};
}}));

it('loads a URL, records it before registration, saves 12 mixed cards, and links the source in the detail',async ()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);
 const root=createRoot(dom);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const r=(msg:unknown)=>({info:{msg}});
 const hand='1m 2m 3m 4m 5mr 6m 7p 8p 9p 1s 2s 3s E'.split(' ');
 const scores=Array(34).fill(0);scores[1]=10000;
 const nishiki=Array(34).fill(0);nishiki[1]=7500;nishiki[30]=2500;
 const report={data_version:[1,2],naga_version:[2,2],naga_types:['ニシキ','オメガ','アナンタ'],pred:[[
  r({type:'start_kyoku',bakaze:'E',kyoku:1,oya:2,honba:0,tehais:[hand,hand,hand,hand],dora_marker:'P'}),
  ...Array.from({length:12},()=>[
   {...r({type:'tsumo',actor:2,pai:'N',pred_dahai:['2m','2m','2m'],real_dahai:'N',reached:false}),dahai_pred:[nishiki,scores,null]},
   r({type:'dahai',actor:2,pai:'N',tsumogiri:true}),
  ]).flat()
 ]]};
 const url='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'a'.repeat(64)+'v2_2';
 vi.stubGlobal('fetch',vi.fn(async ()=>new Response(JSON.stringify(report))));
 vi.stubGlobal('crypto',{getRandomValues:globalThis.crypto.getRandomValues.bind(globalThis.crypto),randomUUID:()=> '7c5a1260-09ed-440d-b09f-61da6c06b625',subtle:{digest:async()=>new Uint8Array(32).buffer}});
 const click=async(el:HTMLElement)=>act(async()=>el.click());
 try{
  await act(async()=>root.render(<AppProvider><MemoryRouter initialEntries={['/topics/naga']}><Routes>
   <Route path="/topics/naga" element={<NagaPage/>}/><Route path="/problems/:id" element={<DetailPage/>}/>
  </Routes></MemoryRouter></AppProvider>));
  const input=dom.querySelector<HTMLInputElement>('input[type=url]')!;
  const seat=dom.querySelector('select')!;
  expect(seat.value).toBe('0');
  await act(async()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,url);
   input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const model=[...dom.querySelectorAll('select')].find(el=>el.parentElement?.textContent?.startsWith('NAGAタイプ'))!;
  expect(model.value).toBe('ニシキ');
  expect(model.disabled).toBe(false);
  const selectModel=async(name:string)=>act(async()=>{model.value=name;model.dispatchEvent(new Event('change',{bubbles:true}));});
  const submit=async()=>act(async()=>dom.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  await selectModel('オメガ');
  await submit();
  expect(dom.textContent).toContain('悪手候補：12件');
  const overview=dom.querySelector('[aria-label="読み込んだレポートの3指標"]')!;
  expect(overview.textContent).toContain('今回保存');
  expect(overview.textContent).toContain('オメガ');
  expect(overview.querySelector('tbody')?.textContent).toBe('オメガ100.0%0.00.0%今回保存'+inputDay());
  expect(overview.textContent).not.toContain('ニシキ');
  expect(dom.querySelectorAll('input[type=url]')).toHaveLength(1);
  expect(overview.textContent).toContain('記録日：'+inputDay());
  expect(overview.querySelector('input[type=date]')).toBeNull();
  const expected=[{url,date:inputDay(),seat:'0',model:'オメガ',bad:100,similar:0,match:0}];
  expect(readTrends(localStorage)).toEqual(expected);
  expect([...dom.querySelectorAll<HTMLInputElement>('.naga-model-filter input')].map(el=>el.checked)).toEqual([true]);
  expect(fetch).toHaveBeenCalledTimes(1);
  await click([...overview.querySelectorAll('button')].find(b=>b.textContent==='日付を変更')!);
  const day=overview.querySelector<HTMLInputElement>('input[type=date]')!;
  await act(async()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(day,'2026-01-02');
   day.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await click([...overview.querySelectorAll('button')].find(b=>b.textContent==='日付を保存')!);
  await act(async()=>dom.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  expect(readTrends(localStorage)).toEqual(expected.map(r=>({...r,date:'2026-01-02'})));
  expect(dom.querySelector('[aria-label="読み込んだレポートの3指標"] tbody')?.textContent).toContain('記録済み');
  await selectModel('ガンマ');await submit();
  expect(dom.textContent).toContain('悪手候補に選んだガンマは、このレポートに含まれていません。');
  expect(dom.querySelector('[aria-label="検出した局面"]')).toBeNull();
  await selectModel('アナンタ');await submit();
  expect(dom.textContent).toContain('この形式は自動算出できません');
  expect(readTrends(localStorage)).toEqual(expected.map(r=>({...r,date:'2026-01-02'})));
  await selectModel('オメガ');
  expect(fetch).toHaveBeenCalledTimes(1);
  const upgradedUrl=url.replace('a'.repeat(64),'c'.repeat(64));
  await act(async()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,upgradedUrl);
   input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const types=dom.querySelector<HTMLFieldSetElement>('form.naga-controls fieldset')!;
  expect([...types.querySelectorAll('input')].filter(x=>x.checked)).toHaveLength(1);
  const detail=Array(37).fill(0);detail[1]=8999;detail[30]=1000;
  const empty=Array(37).fill(0);
  const upgraded={...report,naga_types:[...report.naga_types,'ウロボロス'],pred:[report.pred[0]!.map(row=>{
   if(!('dahai_pred' in row))return row;
   return {...row,info:{msg:{...(row.info.msg as object),pai:'N',pred_dahai:['2m','2m','2m','2m']}},
    dahai_pred:[...row.dahai_pred as unknown[],null],dahai_detail:[null,null,[detail,empty],[detail,empty]]};
  })]};
  vi.mocked(fetch).mockImplementation(async()=>new Response(JSON.stringify(upgraded)));
  await click(types.querySelector('button')!);
  expect([...types.querySelectorAll('input')].every(x=>x.checked)).toBe(true);
  await submit();
  expect(fetch).toHaveBeenCalledTimes(2);
  const newEntry={...expected[0],url:upgradedUrl};
  expect(readTrends(localStorage)).toEqual([...expected.map(r=>({...r,date:'2026-01-02'})),{...newEntry,model:'ニシキ',bad:0,similar:50},newEntry,{...newEntry,model:'アナンタ',bad:0,similar:20},{...newEntry,model:'ウロボロス',bad:0,similar:20}]);
  expect(dom.textContent).toContain('レポートに含まれていません');
  expect(readHistory(localStorage)).toEqual([{url:upgradedUrl,at:expect.any(String)},{url,at:expect.any(String)}]);
  expect(dom.querySelector('.naga-history a')?.getAttribute('href')).toBe(upgradedUrl);
  const firstRow=dom.querySelector<HTMLElement>('.naga-row')!;
  const rowCheck=firstRow.querySelector<HTMLInputElement>('.naga-row-select input')!;
  await click(firstRow.querySelector<HTMLElement>('.naga-row-select span')!);
  expect(rowCheck.checked).toBe(true);
  expect(firstRow.classList.contains('is-selected')).toBe(true);
  await click(firstRow.querySelector('button')!);
  expect(rowCheck.checked).toBe(true);
  expect(firstRow.querySelector('.naga-preview')).not.toBeNull();
  await click(firstRow);
  expect(rowCheck.checked).toBe(false);
  await click([...dom.querySelectorAll('button')].find(b=>b.textContent==='表示中の未登録をすべて選ぶ')!);
  await click(dom.querySelector<HTMLInputElement>('.naga-answer input')!);
  const saveButton=[...dom.querySelectorAll('button')].find(b=>b.textContent==='選んだ12件を問題に登録')!;
  let release!:()=>void;
  boardGate.next=new Promise<void>(r=>{release=r;});
  const setItem=Storage.prototype.setItem;
  const quota=vi.spyOn(Storage.prototype,'setItem').mockImplementation(function(this:Storage,key,value){
   if(key===STORAGE_KEY)throw new DOMException('Synthetic quota','QuotaExceededError');
   setItem.call(this,key,value);
  });
  try{
   await click(saveButton);
   expect(dom.querySelector('.naga-registration-feedback [role=status]')?.textContent).toBe('局面画像を作成中：0 / 12件');
   expect(dom.querySelector('form [role=status]')?.textContent).toContain('局を読み込みました');
   await act(async()=>release());
   expect(dom.querySelector('.naga-registration-feedback [role=alert]')?.textContent).toContain('保存容量');
   expect(rowCheck.disabled).toBe(false);
  }finally{quota.mockRestore();}
  await click(saveButton);
  expect(dom.querySelector('.naga-registration-feedback [role=status]')?.textContent).toContain('テスト対象 11件／正解なし 1件');
  expect(dom.querySelector('.naga-registration-feedback a')?.textContent).toBe('登録した問題を見る');
  expect(rowCheck.disabled).toBe(true);
  expect(firstRow.textContent).toContain('登録済み');
  const loaded=JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Store;
  const cards=loaded.problems.filter(p=>p.id.startsWith('naga_'));
  expect(cards).toHaveLength(12);
  expect(cards.every(p=>p.sourceUrl===upgradedUrl&&p.attachments[0]?.role==='question')).toBe(true);
  expect(cards[0]).toMatchObject({answerEnabled:false,acceptedDiscards:[]});
  expect(filterTestCandidates(loaded.problems,loaded.study,loaded.attempts,{filters:['random'],tagIds:[]}).filter(x=>x.id.startsWith('naga_'))).toHaveLength(11);
  expect(dom.querySelector('.naga-history li')?.textContent).toContain('登録済み 12件');
  await click([...dom.querySelectorAll('a')].find(a=>a.textContent==='登録した問題を見る')!);
  expect(dom.querySelector('.naga-report-link')?.getAttribute('href')).toBe(upgradedUrl);
 }finally{
  await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();
 }
});

it('saves Nishiki for South from a NAGA 2.2 format 1.1 URL and still shows it after remount',async ()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);
 let root=createRoot(dom);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const event=(msg:unknown)=>({info:{msg}});
 const p=Array(34).fill(0);p[0]=9501;p[1]=499;
 const fixture={data_version:[1,1],naga_version:[2,2],naga_types:{0:'オメガ',1:'ニシキ'},pred:[[
  event({type:'start_kyoku',bakaze:'E',kyoku:1,oya:2}),
  {...event({type:'tsumo',actor:3,pai:'2m',reached:false,real_dahai:'2m',pred_dahai:['1m','1m']}),dahai_pred:[p,p]},
  event({type:'dahai',actor:3,pai:'2m',tsumogiri:true}),
 ]]};
 const url='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'b'.repeat(64)+'v2_2';
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(fixture))));
 vi.stubGlobal('crypto',{subtle:{digest:async()=>new Uint8Array(32).buffer}});
 const mount=()=>act(async()=>root.render(<AppProvider><MemoryRouter initialEntries={['/topics/naga']}><NagaPage/></MemoryRouter></AppProvider>));
 try{
  await mount();
  const seat=dom.querySelector('select')!;
  const input=dom.querySelector<HTMLInputElement>('input[type=url]')!;
  await act(async()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,url);
   input.dispatchEvent(new Event('input',{bubbles:true}));
   seat.value='1';seat.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await act(async()=>dom.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  expect(dom.querySelector('[aria-label="読み込んだレポートの3指標"] tbody')?.textContent).toBe('ニシキ100.0%10.00.0%今回保存'+inputDay());
  expect(readTrends(localStorage)).toEqual([{url,date:inputDay(),seat:'1',model:'ニシキ',bad:100,similar:10,match:0}]);
  await act(async()=>root.unmount());
  root=createRoot(dom);
  await mount();
  expect(dom.querySelector('.naga-trends tbody')?.textContent).toContain('ニシキ');
 }finally{
  await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();
 }
});

it('offers a local date before the request and keeps one editable memo per report across reload and report URL variants',async ()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);
 let root=createRoot(dom);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const id='c'.repeat(64)+'v2_2';
 const url='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+id;
 const p=Array(34).fill(0);p[0]=9501;p[1]=499;
 const fixture={data_version:[1,1],naga_version:[2,2],naga_types:{0:'ニシキ'},pred:[[
  {info:{msg:{type:'start_kyoku',bakaze:'E',kyoku:1,oya:2}}},
  {info:{msg:{type:'tsumo',actor:2,pai:'2m',reached:false,real_dahai:'2m',pred_dahai:['1m']}},dahai_pred:[p]},
  {info:{msg:{type:'dahai',actor:2,pai:'2m',tsumogiri:true}}},
 ]]};
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(fixture))));
 vi.stubGlobal('crypto',{subtle:{digest:async()=>new Uint8Array(32).buffer}});
 const mount=()=>act(async()=>root.render(<AppProvider><MemoryRouter initialEntries={['/topics/naga']}><NagaPage/></MemoryRouter></AppProvider>));
 const fill=async(el:HTMLInputElement|HTMLTextAreaElement,value:string)=>act(async()=>{
  Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value')!.set!.call(el,value);
  el.dispatchEvent(new Event('input',{bubbles:true}));
 });
 const press=async(area:ParentNode,name:string)=>act(async()=>[...area.querySelectorAll('button')].find(b=>b.textContent===name)!.click());
 const submit=()=>act(async()=>dom.querySelector('form.naga-controls')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 const trendKey='mahjong-study:naga-trends:v1', historyKey='mahjong-study:naga-imports:v1';
 try{
  await mount();
  const date=dom.querySelector<HTMLInputElement>('form.naga-controls input[type=date]')!;
  const input=dom.querySelector<HTMLInputElement>('input[type=url]')!;
  expect(date.value).toBe(inputDay());
  expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  await fill(date,'2026-11-24');
  await fill(input,url+'&rank=1');
  expect(date.value).toBe('2026-11-24');
  // Native picker or automation changes the field before its final change event.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(date,'2026-11-23');
  await submit();
  const metrics=localStorage.getItem(trendKey);
  const history=localStorage.getItem(historyKey);
  expect(readTrends(localStorage)).toEqual([{url,date:'2026-11-23',seat:'0',model:'ニシキ',bad:100,similar:10,match:0}]);
  const panel=dom.querySelector('[aria-label="読み込んだ牌譜のメモ"]')!;
  await press(panel,'メモを追加');
  await fill(panel.querySelector('textarea')!,'押し引き\n南場を復習 <b>太字ではない</b>');
  await press(panel,'メモを保存');
  expect(panel.textContent).toContain('南場を復習 <b>太字ではない</b>');
  expect(panel.querySelector('b')).toBeNull();
  expect(localStorage.getItem(trendKey)).toBe(metrics);
  expect(localStorage.getItem(historyKey)).toBe(history);
  await fill(input,'https://naga.dmv.nico/reports/'+id+'.json');
  expect(date.value).toBe('2026-11-23');
  await fill(date,'');
  await submit();
  expect(readTrends(localStorage)[0]?.date).toBe('2026-11-23');
  expect(dom.querySelector('.naga-report-memo')?.textContent).toContain('南場を復習');
  const nextUrl='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'e'.repeat(64)+'v2_2';
  await fill(date,'2026-11-25');
  await fill(input,nextUrl);
  expect(date.value).toBe('2026-11-25');
  await submit();
  expect(readTrends(localStorage).find(r=>r.url===nextUrl)?.date).toBe('2026-11-25');
  expect(dom.querySelector('.naga-report-memo')?.textContent).not.toContain('南場を復習');
  await fill(input,'https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'f'.repeat(64)+'v2_2');
  expect(date.value).toBe(inputDay());
  await act(async()=>root.unmount());root=createRoot(dom);
  await mount();
  const row=[...dom.querySelectorAll('.naga-history li')].find(li=>li.textContent?.includes('南場を復習'))!;
  expect(row.textContent).toContain('南場を復習');
  await press(row,'メモを編集');
  await fill(row.querySelector('textarea')!,'変更した下書き');
  await press(row,'キャンセル');
  expect(row.textContent).toContain('南場を復習');
  await press(row,'メモを編集');await fill(row.querySelector('textarea')!,'');
  await press(row,'メモを保存');
  expect(row.textContent).toContain('メモを削除しました。');
  expect(readTrends(localStorage)[0]?.date).toBe('2026-11-23');
 }finally{
  await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();
 }
});

it('validates before fetch, switches models locally, preserves same-context picks and cancels before writing',async ()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);
 const root=createRoot(dom);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const p=Array(34).fill(0);p[1]=8500;p[30]=1500;
 const hand='1m 2m 3m 4m 5mr 6m 7p 8p 9p 1s 2s 3s E'.split(' ');
 const event=(msg:unknown)=>({info:{msg}});
 const fixture={data_version:[1,1],naga_version:[2,2],naga_types:{0:'オメガ'},pred:[[
  event({type:'start_kyoku',bakaze:'E',kyoku:1,oya:2,honba:0,tehais:[hand,hand,hand,hand],dora_marker:'P'}),
  {...event({type:'tsumo',actor:2,pai:'N',reached:false,real_dahai:'N',pred_dahai:['2m']}),dahai_pred:[p]},
  event({type:'dahai',actor:2,pai:'N',tsumogiri:true}),
 ]]};
 const source=(s:string)=>'https://naga.dmv.nico/htmls/report_viewer.html?report_id='+s.repeat(64)+'v2_2';
 const request=vi.fn(async (_url:string,_init?:RequestInit)=>new Response(JSON.stringify(fixture)));
 vi.stubGlobal('fetch',request);
 vi.stubGlobal('crypto',{subtle:{digest:async()=>new Uint8Array(32).buffer}});
 const setInput=async(el:HTMLInputElement,v:string)=>act(async()=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,v);
  el.dispatchEvent(new Event('input',{bubbles:true}));
 });
 const setSelect=async(el:HTMLSelectElement,v:string)=>act(async()=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));});
 const press=async(name:string)=>act(async()=>[...dom.querySelectorAll('button')].find(b=>b.textContent===name)!.click());
 try{
  await act(async()=>root.render(<AppProvider><MemoryRouter><NagaPage/></MemoryRouter></AppProvider>));
  const form=dom.querySelector<HTMLFormElement>('form.naga-controls')!;
  const input=form.querySelector<HTMLInputElement>('input[type=url]')!;
  const date=form.querySelector<HTMLInputElement>('input[type=date]')!;
  const submit=()=>act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  const seat=form.querySelector('select')!;
  const level=form.querySelectorAll('select')[1]!;
  await setInput(input,'https://example.org/');
  await submit();
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(request).not.toHaveBeenCalled();
  await setInput(input,source('a'));
  await setInput(date,'2026-11-22');
  expect(form.querySelector('.naga-import-receipt')?.textContent).toContain('東家 · 記録日 2026-11-22 · 指標 1タイプ');
  await submit();
  expect(request).toHaveBeenCalledTimes(1);
  expect(readTrends(localStorage)).toEqual([]);
  const fallback=dom.querySelector<HTMLSelectElement>('[aria-label="読み込んだ牌譜の候補タイプ"] select')!;
  await setSelect(fallback,'オメガ');
  expect(request).toHaveBeenCalledTimes(1);
  expect(readTrends(localStorage)).toEqual([]);
  await setSelect(level,'全');
  const check=()=>dom.querySelector<HTMLInputElement>('.naga-row-select input');
  await act(async()=>check()?.click());
  expect(check()?.checked).toBe(true);
  await setSelect(level,'少');
  expect(check()).toBeNull();
  await setSelect(level,'全');
  expect(check()?.checked).toBe(true);
  await setSelect(seat,'1');
  await submit();
  expect(request).toHaveBeenCalledTimes(1);
  expect(check()?.checked).toBe(true);
  await press('戻る');
  expect(check()?.checked).toBe(true);
  await setSelect(seat,'0');
  await setInput(input,source('b'));
  let release!:()=>void;
  const wait=new Promise<void>(r=>{release=r;});
  request.mockImplementationOnce(async()=>{await wait;return new Response(JSON.stringify(fixture));});
  await submit();
  await press('選択を解除して進む');
  expect(request).toHaveBeenCalledTimes(2);
  const signal=request.mock.calls[1]?.[1]?.signal;
  await press('読み込みを取り消す');
  expect(signal?.aborted).toBe(true);
  await act(async()=>release());
  expect(check()?.checked).toBe(true);
  expect(readTrends(localStorage)).toEqual([]);
  expect(readHistory(localStorage).map(r=>r.url)).toEqual([source('a')]);
  expect(input.value).toBe(source('b'));
  expect(form.querySelector('[role=status]')?.textContent).toContain('新しい記録は追加していません');
 }finally{
  await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();
 }
});

it('retains fields after a transport error, retries the write without fetching, and supports candidates-only import',async ()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);
 const root=createRoot(dom);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const p=Array(34).fill(0);p[0]=9501;p[1]=499;
 const fixture={data_version:[1,1],naga_version:[2,2],naga_types:{0:'ニシキ'},pred:[[
  {info:{msg:{type:'start_kyoku',bakaze:'E',kyoku:1,oya:2}}},
  {info:{msg:{type:'tsumo',actor:3,pai:'2m',reached:false,real_dahai:'2m',pred_dahai:['1m']}},dahai_pred:[p]},
  {info:{msg:{type:'dahai',actor:3,pai:'2m',tsumogiri:true}}},
 ]]};
 const request=vi.fn(async()=>new Response(JSON.stringify(fixture)));
 request.mockImplementationOnce(async()=>new Response(JSON.stringify({message:'NAGA公式の応答が時間内に届きませんでした。'}),{status:504}));
 vi.stubGlobal('fetch',request);
 vi.stubGlobal('crypto',{subtle:{digest:async()=>new Uint8Array(32).buffer}});
 const val=async(el:HTMLInputElement,v:string)=>act(async()=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));
 });
 const press=async(name:string)=>act(async()=>[...dom.querySelectorAll('button')].find(b=>b.textContent===name)!.click());
 const trendsKey='mahjong-study:naga-trends:v1';
 try{
  await act(async()=>root.render(<AppProvider><MemoryRouter><NagaPage/></MemoryRouter></AppProvider>));
  const form=dom.querySelector<HTMLFormElement>('form.naga-controls')!;
  const url=form.querySelector<HTMLInputElement>('input[type=url]')!,date=form.querySelector<HTMLInputElement>('input[type=date]')!,seat=form.querySelector('select')!;
  const source='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'a'.repeat(64)+'v2_2';
  await val(url,source);await val(date,'2026-11-22');
  await act(async()=>{seat.value='1';seat.dispatchEvent(new Event('change',{bubbles:true}));});
  await press('読み込んで記録');
  expect(form.querySelector('[role=alert]')?.textContent).toContain('時間内');
  expect([url.value,date.value,seat.value]).toEqual([source,'2026-11-22','1']);
  expect(readHistory(localStorage)).toEqual([]);
  const setItem=Storage.prototype.setItem;
  const quota=vi.spyOn(Storage.prototype,'setItem').mockImplementation(function(this:Storage,key,value){
   if(key===trendsKey)throw new DOMException('Fixture quota','QuotaExceededError');
   setItem.call(this,key,value);
  });
  try{
   await press('同じ設定で再試行');
   expect(request).toHaveBeenCalledTimes(2);
   expect(readTrends(localStorage)).toEqual([]);
   expect(dom.querySelector('.naga-receipt [role=alert]')?.textContent).toContain('保存容量');
  }finally{quota.mockRestore();}
  await press('指標の記録だけ再試行');
  expect(request).toHaveBeenCalledTimes(2);
  expect(readTrends(localStorage)).toEqual([{url:source,date:'2026-11-22',seat:'1',model:'ニシキ',bad:100,similar:10,match:0}]);
  expect(dom.querySelector('.naga-receipt-state')?.textContent).toBe('今回保存2026-11-22');
  const before=localStorage.getItem(trendsKey);
  const check=form.querySelector<HTMLInputElement>('.naga-save-type input')!;
  await act(async()=>check.click());
  expect(form.querySelector('.naga-import-receipt')?.textContent).toContain('指標 0タイプ');
  // Preview-only reuses the loaded report and never registers metrics.
  await press('悪手候補だけ読み込む');
  expect(request).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem(trendsKey)).toBe(before);
 }finally{
  await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();
 }
});
