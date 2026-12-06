import { expect,it,vi } from 'vitest';
import { NAGA_MEMOS_KEY,readReportMemos,saveReportMemo } from './memo';

const id='d'.repeat(64)+'v2_2';
const url='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+id;
const other='https://naga.dmv.nico/htmls/report_viewer.html?report_id='+'a'.repeat(64)+'v2_2';
it('normalizes all report links, preserves other memos, and rejects stale same-report writes',()=>{
 localStorage.removeItem(NAGA_MEMOS_KEY);
 saveReportMemo(localStorage,url+'&rank=1','  南場\n見直す  ','');
 saveReportMemo(localStorage,other,'別の牌譜','');
 const alternative='https://naga.dmv.nico/reports/'+id+'.json';
 expect(()=>saveReportMemo(localStorage,alternative,'古い下書き','')).toThrow('別の画面');
 expect([...readReportMemos(localStorage)]).toEqual([[url,'南場\n見直す'],[other,'別の牌譜']]);
 expect([...saveReportMemo(localStorage,alternative,'','南場\n見直す')]).toEqual([[other,'別の牌譜']]);
 localStorage.removeItem(NAGA_MEMOS_KEY);
});
it('does not touch an unreadable memo store or lose the previous value on a failed write',()=>{
 const invalid='{"other":"preserve"}';
 localStorage.setItem(NAGA_MEMOS_KEY,invalid);
 expect(()=>saveReportMemo(localStorage,url,'メモ','')).toThrow();
 expect(localStorage.getItem(NAGA_MEMOS_KEY)).toBe(invalid);
 localStorage.removeItem(NAGA_MEMOS_KEY);
 saveReportMemo(localStorage,url,'元メモ','');
 const spy=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('full','QuotaExceededError');});
 try{expect(()=>saveReportMemo(localStorage,url,'新メモ','元メモ')).toThrow();}
 finally{spy.mockRestore();}
 expect(readReportMemos(localStorage).get(url)).toBe('元メモ');
 localStorage.removeItem(NAGA_MEMOS_KEY);
});
