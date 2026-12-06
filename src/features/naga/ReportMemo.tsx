import { useState, type FormEvent } from 'react';
import { MEMO_LIMIT } from './memo';

export function ReportMemo({value,onSave,unavailable=false}:{
 value:string;onSave:(draft:string,expected:string)=>void;unavailable?:boolean;
}){
 const [editing,setEditing]=useState(false);
 const [draft,setDraft]=useState('');
 const [base,setBase]=useState('');
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 const stale=editing&&value!==base;
 const dirty=draft.trim()!==base;
 function open(){
  setBase(value);setDraft(value);setEditing(true);setError('');setNotice('');
 }
 function save(e:FormEvent){
  e.preventDefault();
  if(!editing||!dirty||unavailable||stale)return;
  try{
   onSave(draft,base);setEditing(false);setError('');
   setNotice(draft.trim()?'メモを保存しました。':'メモを削除しました。');
  }catch(err){setError(`メモを保存できませんでした。内容を控えてから再度お試しください。${err instanceof Error&&err.message.includes('別の画面')?' 別の画面でメモが更新されています。':''}`);}
 }
 return <div className="naga-memo">
  {unavailable?<p role="alert" className="error">保存済みのメモを読み出せません。既存データは変更していません。</p>:<>
   {!editing&&<>
    {!!value&&<p className="naga-memo-text">{value}</p>}
    <button type="button" className="btn btn-sm" onClick={open}>{value?'メモを編集':'メモを追加'}</button>
   </>}
   {editing&&<form onSubmit={save} className="naga-memo-form">
    <label className="field">この牌譜のメモ<textarea rows={3} maxLength={MEMO_LIMIT} value={draft}
      onChange={e=>{setDraft(e.target.value);setError('');}} placeholder="例：南場の押し引きを復習する"/></label>
    <p className="hint">このブラウザにだけ保存します。問題の書き出しには含まれません。{base?'空欄にして保存するとメモを削除します。':''}</p>
    {stale&&<p role="alert" className="error">別の画面でメモが更新されました。下書きを控え、キャンセルして最新のメモを確認してください。</p>}
    <div className="naga-saved">
     <button type="submit" className="btn btn-primary btn-sm" disabled={!dirty||stale}>メモを保存</button>
     <button type="button" className="btn btn-sm" onClick={()=>{setEditing(false);setError('');}}>キャンセル</button>
    </div>
    {!!error&&<p role="alert" className="error">{error}</p>}
   </form>}
   {!!notice&&<p role="status" className="hint">{notice}</p>}
  </>}
 </div>;
}
