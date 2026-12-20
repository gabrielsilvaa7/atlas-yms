// Doubles locais. Nenhum teste usa contas, conexões ou planilhas reais.
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');

class Sheet {
 constructor(name,rows=[]){this.name=name;this.rows=rows;this.max=Math.max(1000,rows.length);this.cols=26;this.reads=0}
 getLastRow(){return this.rows.length}
 getMaxRows(){return this.max}
 getMaxColumns(){return this.cols}
 deleteColumns(start,n){this.cols-=n}
 deleteRows(start,n){this.max-=n}
 insertRowsAfter(n,extra){this.max+=extra}
 setFrozenRows(){}
 setColumnWidths(){}
 setColumnWidth(){}
 hideColumns(){}
 hideSheet(){}
 getRange(first,col,h,w){
  const self=this;
  if(first<1||h<1||first+h-1>self.max)throw Error('Intervalo inválido');
  return {
   getValues(){
    self.reads+=h;
    return Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>self.rows[first+i-1]?.[col+j-1]??''));
   },
   setValues(rows){
    if(self.fail){self.fail=false;throw Error('Falha simulada')}
    if(rows.length!==h||rows.some(row=>row.length!==w))throw Error('Dimensões inválidas');
    rows.forEach((row,i)=>{
     const target=self.rows[first+i-1]??=[];
     row.forEach((v,j)=>{target[col+j-1]=v});
    });
    return this;
   },
   clearContent(){self.rows.splice(first-1,h);return this},
   setNumberFormat(){return this},setFontColor(){return this},setBackground(){return this},setFontWeight(){return this}
  };
 }
}
function createAtlas(legacy=[]){
 const source=fs.readFileSync(path.join(__dirname,'../backend/Code.gs'),'utf8');
 const props={ATLAS_SHEET_ID:'test'},sheets=new Map(),output={};
 const ss={
  getId:()=>props.ATLAS_SHEET_ID,getSheets:()=>[...sheets.values()],getSheetByName:n=>sheets.get(n),
  insertSheet(n){if(sheets.has(n))throw Error('Aba duplicada');const sh=new Sheet(n);sheets.set(n,sh);return sh}
 };
 const runtime={
  console:{log(){},error(...args){output.error=args}},
  Utilities:{getUuid:randomUUID,formatDate:d=>new Date(d.getTime()-14400000).toISOString().slice(0,19)},
  SpreadsheetApp:{openById:()=>ss,flush(){}},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],getProperties:()=>({...props}),setProperty:(k,v)=>{props[k]=v}})},
  LockService:{getScriptLock:()=>({tryLock:()=>true,waitLock(){},hasLock:()=>true,releaseLock(){}})},
  ContentService:{createTextOutput:s=>({setMimeType:()=>JSON.parse(s)}),MimeType:{JSON:1}}
 };
 const code=Function(...Object.keys(runtime),source+'\nreturn {HEAD,doPost,doGet,verificarAtlas,issueSession,openStore,fullJournal,replay,readManifest,operationalDB,currentDB,workflow,apply,registerYardEntry};')(...Object.values(runtime));
 sheets.set('MOVIMENTACOES',new Sheet('MOVIMENTACOES',[code.HEAD,...legacy]));
 const sessions={};
 for(const [login,role,scope] of [['admin','Administrador'],['operador','Operador'],['outro','Operador'],['patio','Solicitante','Pátio'],['doca','Solicitante','Doca']]){
  sessions[login]=code.issueSession({login,role,scope,name:login,active:true,mustChange:false}).session;
 }
 const post=(user,data)=>code.doPost({postData:{contents:JSON.stringify({session:sessions[user],schema:16,...data})}});
 const read=(u='admin')=>post(u,{action:'read'});
 const send=(user,event,changes=[],revision=read().revision)=>post(user,{action:'commit',event,changes,revision});
 const wf=(user,command)=>send(user,{action:'Fluxo de operação',command});
 return {ss,sheets,props,code,output,sessions,post,read,send,wf};
}
module.exports={createAtlas};
