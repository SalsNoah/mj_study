export type ImportIssue={title:string; next:string; retry:boolean};
export function responseImportIssue(status:number):ImportIssue{
 if(status===403)return {title:'レポートの取得が許可されませんでした。',next:'元のNAGAレポートを開けるか確認してください。',retry:false};
 if(status===404||status===410)return {title:'NAGA公式にレポートが見つかりません。',next:'元レポートが開けるか確認し、正しいURLを貼り直してください。',retry:false};
 if(status===429)return {title:'ただいま混み合っています。',next:'少し待ってから再試行してください。',retry:true};
 if(status===413)return {title:'レポートが容量上限を超えています。',next:'このレポートは取り込めません。NAGA公式で確認してください。',retry:false};
 if(status===408||status===504)return timedOut;
 if(status===400||status===415)return {title:'レポート番号を受け付けられませんでした。',next:'NAGAで開いている解析レポートのURLをコピーし直してください。',retry:false};
 return {title:'NAGAのレポートを取得できませんでした。',next:'NAGAで元レポートが開けるか確認し、少し時間をおいて再試行してください。',retry:true};
}
export const timedOut:ImportIssue={title:'レポートの応答が時間内に届きませんでした。',next:'通信を確認してから再試行してください。',retry:true};
export const unreadableReport:ImportIssue={title:'レポートを読み取れませんでした。',next:'NAGA公式で開けるか確認してください。この形式のまま自動で取り込むことはできません。',retry:false};
export const connectionIssue:ImportIssue={title:'レポート取得中に通信が途切れました。',next:'接続を確認して再試行してください。日付、席、タイプはそのままです。',retry:true};
export type SaveIssue='capacity'|'unreadable'|'unknown';
export function classifySaveIssue(error:unknown):SaveIssue{
 if(error instanceof DOMException&&error.name==='QuotaExceededError')return 'capacity';
 if(error instanceof SyntaxError||error instanceof Error&&/読み出せない|読み出せませ/.test(error.message))return 'unreadable';
 return 'unknown';
}
