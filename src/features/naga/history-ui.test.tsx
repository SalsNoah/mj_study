import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {NagaHistoryTrends,ReportHistory} from './ReportHistory';
import {NagaTrends} from './NagaTrends';
import {readTrends,saveTrend,type Entry} from './trends';
const u='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+('b'.repeat(64))+'v2_2';
const v=u.replace('b'.repeat(64),'d'.repeat(64));
const a:Entry={url:u,date:'2026-11-21',seat:'0',model:'ニシキ',bad:0,similar:90,match:70};
const b:Entry={...a,url:v,date:'2026-11-25',seat:'1',model:'オメガ',bad:9};
const setValue=(el:HTMLInputElement,val:string)=>act(async()=>{
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,val);
 el.dispatchEvent(new Event('input',{bubbles:true}));
});
const click=(el:HTMLElement)=>act(async()=>el.click());
it('groups a canonical report once; finds it by memo or recorded date and copies the official URL',async()=>{
 const dom=document.createElement('div');document.body.append(dom);const root=createRoot(dom);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const writeText=vi.fn(async()=>{});
 const original=Object.getOwnPropertyDescriptor(navigator,'clipboard');
 Object.defineProperty(navigator,'clipboard',{value:{writeText},configurable:true});
 try{
  await act(async()=>root.render(<NagaHistoryTrends.Provider value={[a,{...a,model:'カガシ'},b]}>
   <ReportHistory reports={[{url:u,at:'2026-11-26T12:00:00Z',count:3}]} memos={new Map([[u,'押し引き ３巡目']])} renderMemo={x=><p>{x===u?'押し引き ３巡目':'メモなし'}</p>}/>
  </NagaHistoryTrends.Provider>));
  expect(dom.querySelectorAll('.naga-report-cards>li')).toHaveLength(2);
  expect(dom.querySelector('a')?.getAttribute('href')).toBe(u);
  await click([...dom.querySelectorAll('button')].find(x=>x.textContent==='URLをコピー')!);
  expect(writeText).toHaveBeenCalledWith(u);
  await setValue(dom.querySelector('input[type=search]')!,'押し引き 3');
  expect(dom.querySelectorAll('.naga-report-cards>li')).toHaveLength(1);
  expect(dom.textContent).toContain('席・タイプごとの指標（2件）');
  await click([...dom.querySelectorAll('button')].find(x=>x.textContent==='検索条件をクリア')!);
  await setValue(dom.querySelector('input[type=date]')!,'2026-11-25');
  expect(dom.querySelector('a')?.getAttribute('href')).toBe(v);
  expect(dom.querySelectorAll('.naga-report-cards>li')).toHaveLength(1);
 }finally{
  await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();
  if(original)Object.defineProperty(navigator,'clipboard',original);else Reflect.deleteProperty(navigator,'clipboard');
 }
});
it('uses actual saved dates and values, retries storage only, and returns focus after scoped deletion',async()=>{
 localStorage.clear();
 const dom=document.createElement('div');document.body.append(dom);const root=createRoot(dom);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const memoKey='mahjong-study:naga-memos:v1';
 const originalMemo=JSON.stringify([[u,'消さない']]);
 localStorage.setItem(memoKey,originalMemo);saveTrend(localStorage,a);saveTrend(localStorage,b);
 const retry=vi.fn();
 const button=(label:string,scope:ParentNode=dom)=>[...scope.querySelectorAll('button')].find(x=>x.textContent===label)!;
 try{
  await act(async()=>root.render(<NagaTrends analysis={{url:u,seat:'0',model:'ニシキ',available:['ニシキ','オメガ','ガンマ'],issued:1,saveFailed:true,saveIssue:'capacity',retrySave:retry,
   metrics:[{name:'ニシキ',score:{...a,count:3,bad:90},added:false},{name:'オメガ',score:{...a,count:3},added:false},{name:'ガンマ',score:null,added:false},{name:'カガシ',score:null,added:false}]}}/>));
  const receipt=dom.querySelector('[aria-label="読み込んだレポートの3指標"]')!;
  const rows=receipt.querySelectorAll('tbody tr');
  expect(rows[0]?.textContent).toContain('0.0%90.070.0%記録済み（既存維持）2026-11-21');
  expect(rows[1]?.textContent).toContain('保存失敗');
  expect(rows[2]?.textContent).toContain('この形式は自動算出できません');
  expect(rows[3]?.textContent).toContain('レポートに含まれていません');
  await click(button('指標の記録だけ再試行',receipt));
  expect(retry).toHaveBeenCalledTimes(1);
  const first=dom.querySelector('.naga-individual-row')!;
  await click(button('この記録を削除',first));
  expect(document.activeElement).toBe(button('キャンセル',first));
  await click(button('キャンセル',first));
  expect(document.activeElement).toBe(button('この記録を削除',first));
  await click(button('この記録を削除',first));
  await click(button('削除する',first));
  expect(readTrends(localStorage)).toEqual([a]);
  expect(localStorage.getItem(memoKey)).toBe(originalMemo);
  expect(document.activeElement).toBe(dom.querySelector('.naga-individual-row'));
  expect(dom.querySelector('.naga-individual-row')?.closest('details')?.textContent).toContain('指標の記録を削除しました');
 }finally{await act(async()=>root.unmount());dom.remove();vi.unstubAllGlobals();localStorage.clear();}
});
