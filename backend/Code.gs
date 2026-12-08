/** Atlas YMS v0.5 — Google Sheets journal backend. Bound to a dedicated spreadsheet. */
const TAB='MOVIMENTACOES';
const HEAD=['Revisão','Data/hora UTC','Operação','Contêiner(es)','Detalhe','Responsável informado','Evento JSON','Alterações JSON'];
const TYPE_ROLES=['VIX','Origem','Outro'];
function defaultTypes(){return [{name:'VIX',role:'VIX'},{name:'Origem',role:'Origem'}];}
function typeKey(name){return name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function roleOf(db,name){const t=db.types.find(t=>t.name===name);return t?t.role:'';}
function cleanType(name){return typeof name==='string'?name.trim().replace(/\s+/g,' '):'';}
function validateTypeEvent(db,e,changes){
  const name=cleanType(e.typeName);
  must(Array.isArray(changes)&&changes.length===0&&Array.isArray(e.ids)&&e.ids.length===0&&Array.isArray(e.cargo)&&e.cargo.length===0&&txt(e.user,150)&&e.user.trim(),'Cadastro de tipo inválido.');
  must(name.length>0&&name.length<=60&&TYPE_ROLES.includes(e.role),'Informe um nome de até 60 caracteres e um fluxo válido.');
  must(db.types.length<500,'Limite de 500 tipos atingido.');
  must(!db.types.some(t=>typeKey(t.name)===typeKey(name)),'Tipo de contêiner já cadastrado.');
  return {time:'',action:'Cadastro de tipo',ids:[],detail:name+' · Fluxo: '+roleLabel(e.role),user:e.user.trim(),cargo:[],typeName:name,role:e.role};
}
const DESTS=['Entrada','Saída','Pátio','Doca','Fábrica'];
const LOCS=DESTS.concat(['Porto','Em trânsito','Devolvido']);
function hasCargo(c){return !!(c.cargo.length||c.cargoCategory);}
function receiver(db,c){return ['VIX','Outro'].includes(roleOf(db,c.type));}
function normalizedCategory(s){return typeof s==='string'?s.trim().replace(/\s+/g,' '):'';}
function roleLabel(role){return role==='Outro'?'Operador Logístico':role;}

function setup(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw Error('Execute em um projeto vinculado à planilha.');
  const p=PropertiesService.getScriptProperties();p.setProperty('ATLAS_SHEET_ID',ss.getId());
  let s=ss.getSheetByName(TAB);if(!s){s=ss.insertSheet(TAB);s.getRange(1,1,1,HEAD.length).setValues([HEAD]);s.setFrozenRows(1);s.getRange(1,1,1,HEAD.length).setBackground('#17324d').setFontColor('#ffffff').setFontWeight('bold');s.setColumnWidths(2,5,180);s.setColumnWidths(7,2,280);}
  if(JSON.stringify(s.getRange(1,1,1,HEAD.length).getValues()[0])!==JSON.stringify(HEAD))throw Error('Cabeçalho incompatível. Use uma planilha exclusiva.');
  let key=p.getProperty('ATLAS_KEY');if(!key){key=Utilities.getUuid()+Utilities.getUuid();p.setProperty('ATLAS_KEY',key);}
  console.log('Chave Atlas (guarde em segurança): '+key);console.log('Planilha configurada: '+ss.getName());
}
function rotateKey(){const key=Utilities.getUuid()+Utilities.getUuid();PropertiesService.getScriptProperties().setProperty('ATLAS_KEY',key);console.log('Nova chave Atlas: '+key);}
function reply(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return reply({ok:true,service:'Atlas YMS',version:'0.5',message:'API disponível. Operações autenticadas via POST.'});}
function doPost(e){
 let lock;try{
  const raw=e&&e.postData&&e.postData.contents||'';if(raw.length>180000)throw Error('Solicitação muito grande.');
  const q=JSON.parse(raw);const p=PropertiesService.getScriptProperties();const key=p.getProperty('ATLAS_KEY');
  if(!key||!equalKey(q.token,key))return reply({ok:false,code:'AUTH',message:'Chave inválida ou API não configurada.'});
  if(!['read','commit'].includes(q.action))throw Error('Ação inválida.');
  lock=LockService.getScriptLock();if(!lock.tryLock(15000))return reply({ok:false,code:'BUSY',message:'Base ocupada. Atualize e tente novamente.'});
  const sheet=SpreadsheetApp.openById(p.getProperty('ATLAS_SHEET_ID')).getSheetByName(TAB);if(!sheet)throw Error('Base não inicializada.');
  const state=readState(sheet);if(q.action==='read')return reply({ok:true,revision:state.revision,db:state.db});
  if(q.schema!==2)return reply({ok:false,code:'VERSION',message:'Atualize o site (Ctrl+F5).'});
  if(q.revision!==state.revision)return reply({ok:false,code:'CONFLICT',message:'Outro usuário alterou a base. Atualize e repita a operação.'});
  const event=q.event&&q.event.action==='Cadastro de tipo'?validateTypeEvent(state.db,q.event,q.changes):validateOperation(state.db,q.event,q.changes);event.time=new Date().toISOString();
  const ej=JSON.stringify(event),cj=JSON.stringify(q.changes);if(ej.length>45000||cj.length>45000)throw Error('Carga excede o limite por operação.');
  const rev=state.revision+1;
  const row=[rev,event.time,event.action,safeCell(event.ids.join(' → ')),safeCell(event.detail),safeCell(event.user),ej,cj];
  sheet.getRange(rev+1,1,1,HEAD.length).setValues([row]);SpreadsheetApp.flush();
  apply(state.db,q.changes,event);return reply({ok:true,revision:rev,db:state.db});
 }catch(err){return reply({ok:false,code:'ERROR',message:String(err.message||err)});}finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
function equalKey(a,b){if(typeof a!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<b.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
function safeCell(s){return /^[=+\-@\t\r]/.test(s)?"'"+s:s;}
function readState(s){const db={version:1,schema:2,demo:false,containers:[],events:[],types:defaultTypes()};const count=s.getLastRow()-1;if(count<=0)return {revision:0,db};const rows=s.getRange(2,1,count,8).getValues();for(let i=0;i<rows.length;i++){const r=rows[i];if(Number(r[0])!==i+1)throw Error('Histórico inconsistente. Não edite a aba diretamente.');apply(db,JSON.parse(r[7]),JSON.parse(r[6]));}return {revision:count,db};}
function apply(db,changes,event){if(event.action==='Cadastro de tipo'){db.types.push({name:event.typeName,role:event.role});}for(const original of changes){const c={...original,cargoCategory:original.cargoCategory||''};const i=db.containers.findIndex(x=>x.id===c.id);if(i===-1)db.containers.push(c);else db.containers[i]=c;}db.events.unshift(event);}
function eq(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const k=Object.keys(a),l=Object.keys(b);return k.length===l.length&&k.every(x=>Object.prototype.hasOwnProperty.call(b,x)&&eq(a[x],b[x]));}
function must(ok,msg){if(!ok)throw Error(msg);}
function txt(v,max=500){return typeof v==='string'&&v.length<=max;}
function date(v){return txt(v,10)&&(!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v));}
function cargo(v){return Array.isArray(v)&&v.length<=500&&v.every(i=>i&&Object.keys(i).length===4&&txt(i.code,100)&&i.code.trim()&&txt(i.desc,500)&&i.desc.trim()&&txt(i.um,30)&&i.um.trim()&&typeof i.qty==='number'&&Number.isFinite(i.qty)&&i.qty>0);}
function slot(p){const m=/^([AB])-(\d{2})-([1-4])$/.exec(p);return !!m&&+m[2]>=1&&+m[2]<=(m[1]==='A'?40:39);}
function validContainer(db,c){return c&&Object.keys(c).sort().join(',')==='cargo,cargoCategory,demDue,dock,id,loc,portDue,pos,ref,type'&&txt(c.id,100)&&c.id.trim()&&!!roleOf(db,c.type)&&LOCS.includes(c.loc)&&txt(c.pos,10)&&txt(c.dock,1)&&cargo(c.cargo)&&txt(c.cargoCategory,100)&&c.cargoCategory===normalizedCategory(c.cargoCategory)&&date(c.portDue)&&date(c.demDue)&&txt(c.ref,500)&&(c.loc==='Pátio'?slot(c.pos):c.pos==='')&&(c.loc==='Doca'?['1','2','3','4','5','6'].includes(c.dock):c.dock==='')&&(c.loc!=='Porto'||roleOf(db,c.type)==='Origem')&&(c.loc!=='Devolvido'||(roleOf(db,c.type)==='Origem'&&!hasCargo(c)));}
function placement(db,c){if(c.loc==='Doca'&&c.dock==='3')must(roleOf(db,c.type)==='Origem'&&hasCargo(c),'Doca 3: origem com carga.');if(c.loc==='Doca'&&c.dock==='4')must(receiver(db,c)&&!hasCargo(c),'Doca 4: VIX ou operador vazio.');}
function validateOperation(db,e,changes){
 must(e&&Array.isArray(e.ids)&&e.ids.length>=1&&e.ids.length<=2&&new Set(e.ids).size===e.ids.length&&e.ids.every(x=>txt(x,100)&&x.trim())&&txt(e.detail,3000)&&txt(e.user,150)&&e.user.trim()&&cargo(e.cargo),'Evento inválido.');
 must(Array.isArray(changes)&&changes.length===e.ids.length&&changes.every(c=>validContainer(db,c))&&new Set(changes.map(c=>c.id)).size===changes.length&&changes.every(c=>e.ids.includes(c.id)),'Contêineres inválidos.');
 const old=id=>db.containers.find(c=>c.id===id);const next=id=>changes.find(c=>c.id===id);const a=old(e.ids[0]),b=next(e.ids[0]);
 const unchanged=(a,b,except)=>Object.keys(a).filter(k=>!except.includes(k)).every(k=>eq(a[k],b[k]));
 switch(e.action){
 case 'Cadastro':must(e.ids.length===1&&!a&&['Entrada','Porto','Pátio','Doca','Fábrica'].includes(b.loc)&&eq(b.cargo,e.cargo),'Cadastro duplicado ou inválido.');placement(db,b);break;
 case 'Edição':must(e.ids.length===1&&a&&unchanged(a,b,['ref','portDue','demDue','cargoCategory'])&&!e.cargo.length,'Edição inválida.');if(hasCargo(a)!==hasCargo(b))placement(db,b);break;
 case 'Movimentação':must(e.ids.length===1&&a&&a.loc!=='Devolvido'&&DESTS.includes(b.loc)&&(a.loc!=='Saída'||b.loc==='Entrada')&&unchanged(a,b,['loc','pos','dock'])&&!e.cargo.length&&!eq([a.loc,a.pos,a.dock],[b.loc,b.pos,b.dock]),'Movimentação inválida.');placement(db,b);break;
 case 'Transbordo':{const c=old(e.ids[1]),d=next(e.ids[1]);must(e.ids.length===2&&a&&c&&roleOf(db,a.type)==='Origem'&&receiver(db,c)&&a.loc==='Doca'&&a.dock==='3'&&c.loc==='Doca'&&c.dock==='4'&&hasCargo(a)&&!hasCargo(c)&&unchanged(a,b,['cargo','cargoCategory'])&&unchanged(c,d,['cargo','cargoCategory','ref'])&&!hasCargo(b)&&eq(d.cargo,a.cargo)&&d.cargoCategory===a.cargoCategory&&eq(e.cargo,a.cargo),'Transbordo inválido.');break;}
 case 'Descarga':must(e.ids.length===1&&a&&hasCargo(a)&&(a.loc==='Fábrica'||(a.loc==='Doca'&&['5','6'].includes(a.dock)))&&unchanged(a,b,['cargo','cargoCategory','ref'])&&!hasCargo(b)&&eq(e.cargo,a.cargo)&&(receiver(db,a)?b.ref==='':b.ref===a.ref),'Descarga inválida.');break;
 default:throw Error('Operação não permitida.');
 }
 const occupied=new Set();const all=db.containers.filter(c=>!e.ids.includes(c.id)).concat(changes);for(const c of all){const p=c.loc==='Pátio'?'P'+c.pos:c.loc==='Doca'?'D'+c.dock:'';must(!p||!occupied.has(p),'Posição ou doca já ocupada.');if(p)occupied.add(p);}
 return {time:'',action:e.action,ids:e.ids,detail:e.detail,user:e.user,cargo:e.cargo,cargoCategory:['Transbordo','Descarga'].includes(e.action)?a.cargoCategory:b.cargoCategory};
}
