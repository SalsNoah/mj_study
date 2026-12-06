import { afterEach, expect, it, vi } from 'vitest';
import { boardImage } from './board';
import { boardPanelHeight, meldRowOffset, riverTileOffset, visibleMeldFaces } from './boardLayout';
import { makeProblem } from './problem';
import type { Candidate } from './replay.mjs';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

it('wraps at 6, grows for a long river and puts the oldest call at the bottom',()=>{
 expect(riverTileOffset(5)).toEqual({x:178,y:46});
 expect(riverTileOffset(6)).toEqual({x:13,y:85});
 expect(boardPanelHeight([Array(25).fill({}),[],[],[]])).toBe(boardPanelHeight([[],[],[],[]])+39);
 expect(meldRowOffset(211,0)).toBeGreaterThan(meldRowOffset(211,1));
 expect(visibleMeldFaces({kind:'kakan',target:0,tiles:['5mr','5m','5m','5m']},1)).toEqual([
  {tile:'5mr',sideways:true,stacked:'5m'},{tile:'5m'},{tile:'5m'},
 ]);
 expect(visibleMeldFaces({kind:'ankan',target:null,tiles:['5mr','5m','5m','5m']},2).map(x=>x.tile)).toEqual([null,'5m','5m',null]);
});

it('renders gray only for explicit tsumogiri, strokes a called river tile after its face and places calls in each rotated seat box',async()=>{
 const paintEvents:{x:number;y:number;filter:string}[]=[];
 const labels:string[]=[];
 const context={
  filter:'none', save(){this.filter='none';},restore(){this.filter='none';},
  drawImage(_img:unknown,x:number,y:number){paintEvents.push({x,y,filter:this.filter});},
  fillText(text:string){labels.push(text);},fillRect:vi.fn(),strokeRect:vi.fn(),rotate:vi.fn(),translate:vi.fn(),
 };
 vi.stubGlobal('Image',class {async decode(){}});
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
 vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue('data:image/jpeg;base64,/9j/2Q==');
 const a={tile:'3m',reach:false,taken:false,tsumogiri:null};
 const candidate:Candidate={ri:0,i:9,turn:4,initial:1,seat:3,oya:2,round:'東1局',honba:0,kyotaku:0,remaining:51,
  hand:'1m 2m 3m 4m 5mr 6m 7p 8p 9p 1s 2s 3s E N'.split(' '),draw:'N',actual:'N',best:'2m',bestP:9800,realP:0,
  dora:['P'],scores:[25000,25000,25000,25000],
  rivers:[[],[],[{...a,tsumogiri:true},{...a,tsumogiri:false,taken:true},a,a,a,a,a],[]],
  melds:[[{kind:'pon',target:2,tiles:['3m','3m','3m']},{kind:'chi',target:3,tiles:['4p','5p','6p']}],[],[],[]],
 };
 const jpg=await boardImage(candidate,makeProblem('test_0','',candidate,'ニシキ'));
 expect(jpg).toMatchObject({role:'question',width:900,height:707});
 expect(paintEvents.find(v=>v.x===41&&v.y===161)?.filter).toBe('grayscale(0.78) brightness(0.76)');
 expect(paintEvents.find(v=>v.x===74&&v.y===161)?.filter).toBe('none');
 expect(paintEvents.find(v=>v.x===41&&v.y===200)).toBeDefined();
 expect(context.strokeRect).toHaveBeenCalledExactlyOnceWith(75.5,162.5,26,31);
 expect(context.translate.mock.calls.map(c=>c[1])).toEqual([557.5-28,557.5-28-42]);
 expect(labels).toContain('灰色：ツモ切り　赤枠：鳴かれた牌');
});
