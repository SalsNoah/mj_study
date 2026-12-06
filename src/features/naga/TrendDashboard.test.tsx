import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { TrendDashboard } from './TrendDashboard';
import { calendarCoordinate, inclusiveDateRange, pairedSubset, uninterrupted } from './trendDisplay';
import type { Entry } from './trends';
const entry=(id:string,date:string,model:string,seat='0',bad=12):Entry=>({url:'https://naga.dmv.nico/htmls/report_viewer.html?report_id='+id.repeat(64)+'v2_2',date,model,seat,bad,similar:70,match:65});

it('groups pairs only by identical report, seat and exact saved day even in a larger period',()=>{
 const ar=entry('a','2026-11-30','A'),br=entry('b','2026-11-30','A'),cr=entry('c','2026-12-01','A');
 const rows=[ar,{...ar,model:'B'},br,{...br,model:'B',date:'2026-12-01'},cr,{...cr,model:'B',seat:'1'},entry('x','2026-12-01','C')];
 expect(pairedSubset(rows,['A','B'],'week')).toEqual({rows:rows.slice(0,2),periods:[{label:'2026-11-30',included:1,excluded:4}]});
 expect(pairedSubset(rows,['A','B','C'],'week').periods).toEqual([{label:'2026-11-30',included:0,excluded:6}]);
 expect(rows).toHaveLength(7);
});
it('uses elapsed calendar days, breaks lines across gaps, and computes inclusive local ranges',()=>{
 const days=['2026-01-01','2026-01-02','2026-01-16','2026-01-17'].map(label=>({label}));
 expect(calendarCoordinate('2026-01-16')-calendarCoordinate('2026-01-02')).toBe(14);
 expect(calendarCoordinate('2024-03')-calendarCoordinate('2024-02')).toBe(29);
 expect(uninterrupted(days,'day')).toEqual([days.slice(0,2),days.slice(2)]);
 expect(uninterrupted(['2025-12','2026-01','2026-03'].map(label=>({label})),'month').map(x=>x.length)).toEqual([2,1]);
 expect(inclusiveDateRange(7,new Date(2026,0,4,23,59))).toEqual({from:'2025-12-29',to:'2026-01-04'});
});
it('shares a single selection across all charts, distinguishes zero from missing and keeps actions read-only',async()=>{
 const dom=document.createElement('div');document.body.append(dom);
 const root=createRoot(dom);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.useFakeTimers();
 vi.setSystemTime(new Date(2026,11,4,14));
 const rows=[entry('a','2026-11-01','A'),entry('b','2026-12-03','A','0',0),entry('b','2026-12-03','B'),entry('c','2026-12-04','B')];
 const tap=(el:Element)=>act(async()=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
 const button=(text:string)=>[...dom.querySelectorAll('button')].find(b=>b.textContent===text)!;
 const summaries=()=>[...dom.querySelectorAll('.naga-point-result')].map(e=>e.textContent);
 const child=vi.fn(()=>null);
 try{
  await act(async()=>root.render(<TrendDashboard rows={rows} renderRecords={child}/>));
  expect(button('全期間').getAttribute('aria-pressed')).toBe('true');
  expect(child).toHaveBeenLastCalledWith(rows);
  expect(dom.querySelectorAll('svg.naga-chart')).toHaveLength(3);
  expect(dom.querySelectorAll('svg.naga-chart [aria-label=A] polyline')).toHaveLength(0);
  const date=dom.querySelector<HTMLSelectElement>('.naga-point-picker select')!;
  expect(dom.querySelectorAll('.naga-point-picker select')).toHaveLength(1);
  await tap(dom.querySelector('rect[aria-label="2026-12-03の悪手率を表示"]')!);
  expect(date.value).toBe('2026-12-03');
  expect(summaries().every(t=>t?.includes('2026-12-03'))).toBe(true);
  expect(summaries()[0]).toContain('A 0%');
  const focusPoint=dom.querySelector<SVGRectElement>('rect[aria-label="2026-12-03の悪手率を表示"]')!;
  expect(focusPoint.tabIndex).toBe(0);
  await act(async()=>focusPoint.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'ArrowRight'})));
  expect(date.value).toBe('2026-12-04');
  expect(document.activeElement?.getAttribute('aria-label')).toBe('2026-12-04の悪手率を表示');
  await act(async()=>{date.value='2026-11-01';date.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(summaries().every(t=>t?.includes('2026-11-01')&&t.includes('B 記録なし'))).toBe(true);
  await tap(button('直近7日'));
  expect(dom.querySelector<HTMLInputElement>('label.field input[type=date]')?.value).toBe('2026-11-28');
  expect(child).toHaveBeenLastCalledWith(rows.slice(1));
  const compare=dom.querySelector('.naga-trend-compare input')!;
  await tap(compare);
  expect(dom.querySelector('.naga-pair-counts tbody')?.textContent).toBe('2026-12-04012026-12-0310');
  expect(dom.querySelectorAll('.naga-summary-table:not(.naga-pair-counts) tbody tr')).toHaveLength(2);
  expect(child).toHaveBeenLastCalledWith(rows.slice(1));
 }finally{await act(async()=>root.unmount());vi.useRealTimers();vi.unstubAllGlobals();dom.remove();}
});
