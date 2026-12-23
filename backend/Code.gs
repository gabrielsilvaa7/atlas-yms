/** Atlas YMS v1.22 — Google Sheets journal backend. Bound to a dedicated spreadsheet. */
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
  must(name.length>0&&plain(e.typeName,60)&&plain(name,60)&&TYPE_ROLES.includes(e.role),'Informe um nome de até 60 caracteres e um fluxo válido.');
  must(db.types.length<500,'Limite de 500 tipos atingido.');
  must(!db.types.some(t=>typeKey(t.name)===typeKey(name)),'Tipo de contêiner já cadastrado.');
  return {time:'',action:'Cadastro de tipo',ids:[],detail:name+' · Fluxo: '+roleLabel(e.role),user:e.user.trim(),cargo:[],typeName:name,role:e.role};
}

function validateDeleteType(db,e,changes,u){
 must(adminRequired(u),'Exclusão de tipo exclusiva do administrador.');
 must(Array.isArray(changes)&&changes.length===0&&Array.isArray(e.ids)&&e.ids.length===0&&Array.isArray(e.cargo)&&e.cargo.length===0&&plain(e.typeName,60),'Exclusão de tipo inválida.');
 const t=db.types.find(t=>t.name===e.typeName);
 must(t,'Tipo não encontrado.');
 must(!defaultTypes().some(x=>x.name===t.name),'VIX e Origem são tipos padrão protegidos.');
 must(!db.containers.some(c=>c.type===t.name),'Tipo vinculado a contêineres cadastrados, inclusive saídas e devolvidos.');
 return {time:'',action:'Exclusão de tipo',ids:[],detail:'Tipo excluído: '+t.name+' · Fluxo: '+roleLabel(t.role),user:u.name+' ('+u.login+')',cargo:[],typeName:t.name,role:t.role};
}
const DESTS=['Entrada','Saída','Pátio','Doca','Fábrica'];
const DOCK_IDS=['1','2','3','4','5','6'];
const LOCS=DESTS.concat(['Porto','Em trânsito','Devolvido','Área de transferência']);
function hasCargo(c){return !!(c.cargo.length||c.cargoCategory);}
function receiver(db,c){return ['VIX','Outro'].includes(roleOf(db,c.type));}
function normalizedCategory(s){return typeof s==='string'?s.trim().replace(/\s+/g,' '):'';}
function roleLabel(role){return role==='Outro'?'Operador Logístico':role;}

function setup(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw Error('Execute em um projeto vinculado à planilha.');
  const p=PropertiesService.getScriptProperties();p.setProperty('ATLAS_SHEET_ID',ss.getId());
  let s=ss.getSheetByName(TAB);if(!s){s=ss.insertSheet(TAB);s.getRange(1,1,1,HEAD.length).setValues([HEAD]);s.setFrozenRows(1);s.getRange(1,1,1,HEAD.length).setBackground('#17324d').setFontColor('#ffffff').setFontWeight('bold');s.setColumnWidths(2,5,180);s.setColumnWidths(7,2,280);}
  if(JSON.stringify(s.getRange(1,1,1,HEAD.length).getValues()[0])!==JSON.stringify(HEAD))throw Error('Cabeçalho incompatível. Use uma planilha exclusiva.');
  console.log('Planilha configurada: '+ss.getName());console.log('Execute setupAdmin para criar o primeiro administrador.');
}
function rotateKey(){throw Error('A chave compartilhada foi desativada. Use login individual.');}
function reply(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return reply({ok:true,service:'Atlas YMS',version:'1.22',message:'API disponível. Login individual obrigatório.'});}

/* Autenticação individual. Credenciais e sessões em Script Properties, nunca na planilha. */
const USER_PREFIX='ATLAS_USER_', AUTH_ROLES=['Administrador','Operador','Solicitante'];
const KDF_ROUNDS=600000, SESSION_MS=12*60*60*1000, SESSION_IDLE_MS=30*60*1000, SESSION_TOUCH_MS=60*1000, LOGIN_MAX=5, LOCK_MS=15*60*1000;
const SHA_K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const SHA_IV=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
function rotr(x,n){return (x>>>n)|(x<<(32-n));}
function shaBlock(state,words){
 for(let i=16;i<64;i++){const x=words[i-15],y=words[i-2];words[i]=(words[i-16]+(rotr(x,7)^rotr(x,18)^(x>>>3))+words[i-7]+(rotr(y,17)^rotr(y,19)^(y>>>10)))>>>0;}
 let a=state[0],b=state[1],c=state[2],d=state[3],e=state[4],f=state[5],g=state[6],h=state[7];
 for(let i=0;i<64;i++){const t1=(h+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+SHA_K[i]+words[i])|0,t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}
 state[0]=(state[0]+a)>>>0;state[1]=(state[1]+b)>>>0;state[2]=(state[2]+c)>>>0;state[3]=(state[3]+d)>>>0;state[4]=(state[4]+e)>>>0;state[5]=(state[5]+f)>>>0;state[6]=(state[6]+g)>>>0;state[7]=(state[7]+h)>>>0;
}
function utf8(s){const x=encodeURIComponent(s),out=[];for(let i=0;i<x.length;i++){if(x[i]==='%'){out.push(parseInt(x.slice(i+1,i+3),16));i+=2;}else out.push(x.charCodeAt(i));}return out;}
function wordBytes(words){const a=[];for(const w of words)a.push(w>>>24,(w>>>16)&255,(w>>>8)&255,w&255);return a;}
function shaFinish(initial,bytes,prefix=0){const a=bytes.slice();a.push(128);while(a.length%64!==56)a.push(0);const bits=(prefix+bytes.length)*8;for(let i=7;i>=0;i--)a.push(Math.floor(bits/Math.pow(256,i))&255);const state=new Uint32Array(initial),w=new Uint32Array(64);for(let p=0;p<a.length;p+=64){for(let j=0;j<16;j++){const i=p+j*4;w[j]=(a[i]<<24)|(a[i+1]<<16)|(a[i+2]<<8)|a[i+3];}shaBlock(state,w);}return state;}
function hexWords(w){return Array.from(w,x=>x.toString(16).padStart(8,'0')).join('');}
function digest(s){return hexWords(shaFinish(SHA_IV,utf8(s)));}
function pbkdf2(password,salt,rounds){
 let key=utf8(password);if(key.length>64)key=wordBytes(shaFinish(SHA_IV,key));
 const iw=new Uint32Array(64),ow=new Uint32Array(64),inner=new Uint32Array(SHA_IV),outer=new Uint32Array(SHA_IV);
 for(let i=0;i<64;i++){const k=key[i]||0,shift=24-(i%4)*8;iw[i>>>2]|=(k^0x36)<<shift;ow[i>>>2]|=(k^0x5c)<<shift;}
 shaBlock(inner,iw);shaBlock(outer,ow);
 let u=shaFinish(outer,wordBytes(shaFinish(inner,utf8(salt).concat([0,0,0,1]),64)),64);
 const out=new Uint32Array(u),w=new Uint32Array(64),state=new Uint32Array(8);
 for(let r=1;r<rounds;r++){w.fill(0,0,16);w.set(u,0);w[8]=0x80000000;w[15]=768;state.set(inner);shaBlock(state,w);w.fill(0,0,16);w.set(state,0);w[8]=0x80000000;w[15]=768;u.set(outer);shaBlock(u,w);for(let i=0;i<8;i++)out[i]^=u[i];}
 return hexWords(out);
}
function authProps(){return PropertiesService.getScriptProperties();}
function randomHex(){return (Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'').toLowerCase();}
function userLogin(s){return txt(s,40)?s.trim().toLowerCase():'';}
function validLogin(s){return /^[a-z0-9][a-z0-9._-]{2,39}$/.test(s);}
function readUser(login){const raw=authProps().getProperty(USER_PREFIX+login);return raw?JSON.parse(raw):null;}
function saveUser(u){authProps().setProperty(USER_PREFIX+u.login,JSON.stringify(u));}
function allUsers(){const p=authProps().getProperties();return Object.keys(p).filter(k=>k.startsWith(USER_PREFIX)).map(k=>JSON.parse(p[k]));}
function publicUser(u){return {login:u.login,name:u.name,role:u.role,scope:u.role==='Solicitante'?(u.scope||'Doca'):'',active:u.active&&AUTH_ROLES.includes(u.role),mustChange:!!u.mustChange,blockedUntil:u.blockUntil>Date.now()?u.blockUntil:0};}
function setPassword(u,password,temporary){u.salt=randomHex().slice(0,32);u.rounds=KDF_ROUNDS;u.hash=pbkdf2(password,u.salt,u.rounds);u.mustChange=temporary;u.sessionHash='';u.expires=0;u.failures=0;u.blockUntil=0;}
function temporaryPassword(){return randomHex().slice(0,24);}
function issueSession(u){const secret=randomHex();u.sessionHash=digest(secret);u.lastSeen=Date.now();u.expires=u.lastSeen+SESSION_MS;saveUser(u);return {ok:true,session:u.login+'.'+secret,user:publicUser(u),expires:u.expires};}
function getSession(token){if(typeof token!=='string'||token.length>110)return null;const split=token.lastIndexOf('.');if(split<0)return null;const login=token.slice(0,split),secret=token.slice(split+1);if(!validLogin(login)||!/^[a-f0-9]{64}$/.test(secret))return null;const u=readUser(login),now=Date.now();
 if(!u||u.login!==login||u.active!==true||!AUTH_ROLES.includes(u.role)||u.blockUntil>now||!Number.isFinite(u.expires)||u.expires<=now||!equalKey(digest(secret),u.sessionHash||''))return null;
 // Existing valid sessions migrate on first use. The absolute 12-hour limit is unchanged.
 const seen=Number.isFinite(u.lastSeen)&&u.lastSeen>0?u.lastSeen:now;
 if(seen>now||now-seen>=SESSION_IDLE_MS){u.sessionHash='';u.expires=0;u.lastSeen=0;saveUser(u);return null;}
 if(!u.lastSeen||now-seen>=SESSION_TOUCH_MS){u.lastSeen=now;saveUser(u);}
 return u;}
function badAuth(){return {ok:false,code:'AUTH',message:'Sessão inválida ou expirada. Entre novamente.'};}
function adminRequired(u){return u.role==='Administrador'&&!u.mustChange;}
function passwordValid(p){return safePasswordInput(p)&&p.length>=12&&p.trim().length>=12;}
function verifyPassword(u,password){return safePasswordInput(password)&&equalKey(pbkdf2(password,u.salt,u.rounds),u.hash);}
function authThrottle(){const p=authProps(),now=Date.now(),raw=p.getProperty('ATLAS_LOGIN_RATE'),r=raw?JSON.parse(raw):{start:0,count:0};if(now-r.start>=60000){r.start=now;r.count=0;}if(r.count>=60)return false;r.count++;p.setProperty('ATLAS_LOGIN_RATE',JSON.stringify(r));return true;}
function blockedResult(u){
 const minutes=Math.max(1,Math.ceil((u.blockUntil-Date.now())/60000));
 return {ok:false,code:'LOCKED',retryAfter:minutes*60,message:'Conta bloqueada por cinco tentativas incorretas. Tente novamente em '+minutes+' min ou solicite o desbloqueio ao administrador.'};
}
function failedPassword(u,code){
 u.failures=(Number(u.failures)||0)+1;
 if(u.failures>=LOGIN_MAX){u.blockUntil=Date.now()+LOCK_MS;u.failures=0;u.sessionHash='';u.expires=0;saveUser(u);return blockedResult(u);}
 saveUser(u);return {ok:false,code,message:code==='PASSWORD'?'Senha atual incorreta.':'Usuário ou senha inválidos.'};
}
function handleLogin(q){
 const login=userLogin(q.login),password=q.password;
 if(!validLogin(login)||!safePasswordInput(password)||!password)return {ok:false,code:'LOGIN',message:'Usuário ou senha inválidos.'};
 if(!authThrottle())return {ok:false,code:'RATE',message:'Muitas tentativas. Tente novamente em um minuto.'};
 const u=readUser(login);
 if(!u||!u.active||!AUTH_ROLES.includes(u.role))return {ok:false,code:'LOGIN',message:'Usuário ou senha inválidos.'};
 if(u.blockUntil>Date.now())return blockedResult(u);
 if(!verifyPassword(u,password))return failedPassword(u,'LOGIN');
 u.failures=0;u.blockUntil=0;return issueSession(u);
}
function setupAdmin(){
 const lock=LockService.getScriptLock();lock.waitLock(30000);try{
  const p=authProps();if(!p.getProperty('ATLAS_SHEET_ID'))throw Error('Execute setup primeiro.');
  if(allUsers().length){console.log('Usuários já cadastrados. Nenhuma senha alterada.');return;}
  const password=temporaryPassword(),u={login:'admin',name:'Administrador',role:'Administrador',active:true};setPassword(u,password,true);saveUser(u);console.log('Usuário inicial: admin');console.log('Senha temporária: '+password);console.log('Troque a senha no primeiro acesso.');
 }finally{lock.releaseLock();}
}
function unlockAdmin(){
 const lock=LockService.getScriptLock();lock.waitLock(30000);try{const u=readUser('admin');if(!u||u.role!=='Administrador')throw Error('Administrador inicial não encontrado.');u.failures=0;u.blockUntil=0;saveUser(u);console.log('Bloqueio de tentativas do admin removido. Senha preservada.');}finally{lock.releaseLock();}
}
function recoverAdmin(){
 const lock=LockService.getScriptLock();lock.waitLock(30000);try{const u=readUser('admin');if(!u||u.role!=='Administrador')throw Error('Administrador inicial não encontrado.');const password=temporaryPassword();u.active=true;setPassword(u,password,true);saveUser(u);console.log('Usuário: admin');console.log('Nova senha temporária: '+password);}finally{lock.releaseLock();}
}
function authAction(q,u){
 if(q.action==='logout'){u.sessionHash='';u.expires=0;saveUser(u);return {ok:true};}
 if(q.action==='changePassword'){
  if(!authThrottle())return {ok:false,code:'RATE',message:'Muitas tentativas. Tente novamente.'};
  if(u.blockUntil>Date.now())return blockedResult(u);
  if(!verifyPassword(u,q.currentPassword))return failedPassword(u,'PASSWORD');
  u.failures=0;u.blockUntil=0;saveUser(u);
  if(!passwordValid(q.newPassword)||q.newPassword===q.currentPassword)return {ok:false,code:'PASSWORD',message:'Use uma senha nova de 12 a 128 caracteres.'};
  setPassword(u,q.newPassword,false);return issueSession(u);
 }
 if(u.mustChange)return {ok:false,code:'CHANGE_PASSWORD',message:'Altere a senha temporária.'};
 if(!adminRequired(u))return {ok:false,code:'FORBIDDEN',message:'Acesso exclusivo do administrador.'};
 if(q.action==='listUsers')return {ok:true,users:allUsers().map(publicUser).sort((a,b)=>a.login.localeCompare(b.login))};
 if(q.action==='createUser'){
  const login=userLogin(q.login),name=typeof q.name==='string'?q.name.trim():'';
  if(!validLogin(login)||!name||!plain(q.name,80)||!plain(name,80)||!AUTH_ROLES.includes(q.role)||(q.role==='Solicitante'&&!['Pátio','Doca'].includes(q.scope)))return {ok:false,code:'USER',message:'Informe usuário, nome e perfil válidos.'};
  if(readUser(login))return {ok:false,code:'USER',message:'Usuário já cadastrado.'};
  if(allUsers().length>=200)return {ok:false,code:'USER',message:'Limite de 200 usuários atingido.'};
  const password=temporaryPassword(),v={login,name,role:q.role,scope:q.role==='Solicitante'?q.scope:'',active:true};setPassword(v,password,true);saveUser(v);return {ok:true,user:publicUser(v),temporaryPassword:password};
 }
 if(q.action==='resetUser'||q.action==='setUserActive'||q.action==='unlockUser'){
  const login=userLogin(q.login),v=validLogin(login)?readUser(login):null;
  if(!v||v.login===u.login)return {ok:false,code:'USER',message:'Use Minha conta para alterar sua senha. Não desative sua própria conta.'};
  if(!AUTH_ROLES.includes(v.role))return {ok:false,code:'USER',message:'Perfil descontinuado. Cadastre uma conta com um perfil atual.'};
  if(q.action==='unlockUser'){v.failures=0;v.blockUntil=0;saveUser(v);return {ok:true,user:publicUser(v)};}
  if(q.action==='resetUser'){const password=temporaryPassword();setPassword(v,password,true);saveUser(v);return {ok:true,user:publicUser(v),temporaryPassword:password};}
  if(typeof q.active!=='boolean')return {ok:false,code:'USER',message:'Status inválido.'};
  v.active=q.active;v.sessionHash='';v.expires=0;v.failures=0;v.blockUntil=0;saveUser(v);return {ok:true,user:publicUser(v)};
 }
 return {ok:false,code:'ERROR',message:'Ação inválida.'};
}

function doPost(e){
 let lock;
 try{
  const raw=e?.postData?.contents;
  must(typeof raw==='string'&&raw.length>0&&raw.length<=1500000,'Solicitação vazia ou muito grande.');
  let q;
  try{q=JSON.parse(raw);}catch(error){return reply({ok:false,code:'ERROR',message:'JSON inválido.'});}
  must(q&&typeof q==='object'&&!Array.isArray(q),'Solicitação inválida.');
  must(raw.length<=180000||q.action==='planImport','Solicitação muito grande.');
  const operations=['read','commit','history','health','planRead','planImport'];
  const account=['login','logout','changePassword','listUsers','createUser','resetUser','setUserActive','unlockUser'];
  must(operations.includes(q.action)||account.includes(q.action),'Ação inválida.');
  lock=LockService.getScriptLock();
  if(!lock.tryLock(15000))return reply({ok:false,code:'BUSY',message:'Base ocupada. Tente novamente.'});
  if(q.action==='login')return reply(handleLogin(q));
  const u=getSession(q.session);
  if(!u)return reply(badAuth());
  if(account.includes(q.action))return reply(authAction(q,u));
  if(u.mustChange)return reply({ok:false,code:'CHANGE_PASSWORD',message:'Altere a senha temporária.'});
  const p=authProps();
  if(q.action==='planRead'||q.action==='planImport')return reply(planAction(q,u,p));
  if(q.schema!==STORE_VERSION)return reply({ok:false,code:'VERSION',message:'Atualize o site com Ctrl+F5 para usar a nova versão.'});
  if(q.action==='history'&&!canManageOperations(u))return reply({ok:false,code:'FORBIDDEN',message:'Perfil sem acesso ao histórico.'});
  if(q.action==='health'&&!adminRequired(u))return reply({ok:false,code:'FORBIDDEN',message:'Consulta exclusiva do administrador.'});
  const ss=SpreadsheetApp.openById(p.getProperty('ATLAS_SHEET_ID')),meta=openStore(ss);
  if(q.action==='health')return reply({ok:true,...checkStore(ss,meta)});
  if(q.action!=='read'&&q.revision!==meta.revision)return reply({ok:false,code:'CONFLICT',message:'Outro usuário alterou a base. Atualize e repita a operação.'});
  if(q.action==='history')return reply(historyPage(ss,meta,q));
  const response={ok:true,revision:meta.revision,user:publicUser(u),expires:u.expires};
  if(q.action==='read'&&q.knownRevision===meta.revision)return reply({...response,unchanged:true});
  let db=currentDB(ss,meta);
  if(q.action==='commit'){
   const input=q.event;
   must(input&&typeof input==='object'&&!Array.isArray(input)&&plain(input.action,60),'Evento inválido.');
   input.user=u.name+' ('+u.login+')';
   let result;
   switch(input.action){
    case 'Estorno':{
     must(adminRequired(u),'Estorno exclusivo do administrador.');
     const rows=fullJournal(ss,meta.counts);
     const restored=replay(rows);
     must(eq(operationalDB(restored),db),'O diário diverge do estado atual. Confira a base antes de estornar.');
     db=restored;
     result=reverseRecord(rows,db,input.command,u);break;
    }
    case 'Exclusão de tipo':
     result={event:validateDeleteType(db,input,q.changes,u),changes:q.changes};break;
    case 'Entrada com solicitação':
     result=registerYardEntry(db,input,q.changes,u);break;
    case 'Fluxo de operação':
     result=workflow(db,input.command,u);break;
    default:{
     const changes=q.changes;
     must(canManageOperations(u)||input.action==='Cadastro'&&canRegisterEntry(u)&&Array.isArray(changes)&&changes.length===1&&['Entrada','Doca'].includes(changes[0]?.loc),'Perfil sem permissão para esta operação.');
     guardDirect(db,input,changes);
     const event=input.action==='Cadastro de tipo'?validateTypeEvent(db,input,changes):validateOperation(db,input,changes);
     result={event,changes};
    }
   }
   const {event,changes}=result;
   event.time=new Date().toISOString();event.login=u.login;event.revision=meta.revision+1;
   appendRevision(ss,meta,db,event,changes);
   response.revision=meta.revision;
  }
  return reply({...response,db:visibleState(db,u)});
 }catch(err){
  if(!err.atlas)console.error('Atlas: falha interna em '+String(err.name||'operação'));
  return reply({ok:false,code:'ERROR',message:err.atlas?err.message:'Não foi possível concluir. Atualize a base e confira o registro antes de repetir.'});
 }finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
function equalKey(a,b){if(typeof a!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<b.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
function safeCell(s){return /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s)?"'"+s:s;}

const YARD_RENUMBER_ACTION='Renumeração do pátio';
function migratedPosition(pos){
 const m=/^A-(\d{2})-([1-5])$/.exec(String(pos||''));if(!m)return pos;
 const n=+m[1],next=n===41?1:n===42?2:n>=1&&n<=35?n+2:n>=36&&n<=40?n+50:n;
 return 'A-'+String(next).padStart(2,'0')+'-'+m[2];
}
function migratedPlace(p){return p&&p.loc==='Pátio'?{...p,pos:migratedPosition(p.pos)}:p}
function migratedRequest(r){return {...r,from:migratedPlace(r.from),to:migratedPlace(r.to)}}
function renumberSnapshot(db){db.containers=db.containers.map(migratedPlace);db.requests=db.requests.map(migratedRequest);}
function renumberPlan(db){
 const changes=db.containers.filter(c=>c.loc==='Pátio'&&migratedPosition(c.pos)!==c.pos).map(migratedPlace),occupied=new Set(),reservations=new Set();
 for(const c of db.containers.map(migratedPlace)){const k=wfKey(c);must(!k||!occupied.has(k),'Renumeração bloqueada: endereço duplicado.');if(k)occupied.add(k);if(c.loc==='Pátio')must(slot(c.pos),'Renumeração bloqueada: endereço inválido.');}
 for(const r of db.requests.map(migratedRequest).filter(wfActive)){const k=wfKey(r.to);must(!k||!reservations.has(k),'Renumeração bloqueada: reserva duplicada.');if(k)reservations.add(k);}
 return changes;
}
/* Cada revisão existe em uma única aba de eventos. MOVIMENTACOES fica congelada.
   O estado atual pode ser descartado e refeito. O ScriptLock envolve todas as escritas. */
const CURRENT_TAB='ATLAS_ESTADO', STORE_VERSION=16, PAGE_SIZE=250;
const COLUMNS=['Revisão','Data/hora Manaus','Operação','Contêiner(es)','Origem','Destino','Doca','Solicitação','Responsável','Detalhe','Evento JSON','Alterações JSON'];
const EVENT_TABLES={
 'Cadastro de tipo':'CADASTRO_TIPOS','Exclusão de tipo':'EXCLUSAO_TIPOS',
 'Cadastro':'CADASTROS','Edição':'EDICOES','Entrada com solicitação':'ENTRADAS',
 'Solicitação criada':'SOLICITACOES','Operação iniciada':'INICIOS_OPERACAO',
 'Execução cancelada':'EXECUCOES_CANCELADAS','Solicitação cancelada':'SOLICITACOES_CANCELADAS',
 'Retirada pelo operador concluída':'RETIRADAS_OPERADOR','Saída do pátio confirmada':'SAIDAS_PATIO',
 'Recebimento na doca confirmado':'CHEGADAS_DOCA','Saída de doca registrada':'SAIDAS_DOCA',
 'Entrada no pátio confirmada':'RETORNOS_PATIO','Saída da fábrica confirmada':'SAIDAS_DEFINITIVAS',
 'Transbordo':'TRANSBORDOS','Descarga':'DESCARGAS','Estorno':'ESTORNOS',
 'Etapa manobrista concluída':'MANOBRAS_LEGADAS','Check Pátio confirmado':'CHECKS_LEGADOS',
 'Execução anterior revisada':'REVISOES_OPERACAO','Renumeração do pátio':'LAYOUT_PATIO'
};
function initialDB(){
 return {version:1,schema:STORE_VERSION,demo:false,containers:[],events:[],types:defaultTypes(),requests:[]};
}
function storeKey(ss){return 'ATLAS_V21_'+ss.getId();}
function readManifest(ss){
 const raw=authProps().getProperty(storeKey(ss));
 return raw?JSON.parse(raw):null;
}
function setManifest(ss,meta){authProps().setProperty(storeKey(ss),JSON.stringify(meta));}
function atlasTable(ss,name,header,create){
 let sheet=ss.getSheetByName(name);
 if(!sheet&&create){
  sheet=ss.insertSheet(name);
  // Somente a grade vazia recém-criada é reduzida.
  if(sheet.getMaxColumns()>header.length)sheet.deleteColumns(header.length+1,sheet.getMaxColumns()-header.length);
  if(sheet.getMaxRows()>100)sheet.deleteRows(101,sheet.getMaxRows()-100);
  sheet.getRange(1,1,1,header.length).setValues([header]).setBackground('#17324d').setFontColor('#ffffff').setFontWeight('bold');
  sheet.setFrozenRows(1);
  if(name!==CURRENT_TAB){
   sheet.setColumnWidths(2,9,180);
   sheet.setColumnWidth(10,380);
   sheet.hideColumns(11,2);
  }else sheet.hideSheet();
 }
 must(sheet&&eq(sheet.getRange(1,1,1,header.length).getValues()[0],header),'Confira a aba '+name+' e o cabeçalho antes de continuar.');
 return sheet;
}
function writeBlock(sheet,first,rows){
 if(!rows.length)return;
 const extra=first+rows.length-1-sheet.getMaxRows();
 if(extra>0)sheet.insertRowsAfter(sheet.getMaxRows(),Math.max(100,extra));
 const range=sheet.getRange(first,1,rows.length,rows[0].length);
 range.setNumberFormat('@').setValues(rows);
}
function eventRoutes(db,event,changes){
 if(event.action===YARD_RENUMBER_ACTION)return [];
 const routes=[];
 for(const id of event.ids){
  const old=db.containers.find(c=>c.id===id),next=changes.find(c=>c.id===id);
  const from=old?wfPlace(old):null,to=next?wfPlace(next):null;
  if(next&&!eq(from,to))routes.push({id,from,to});
 }
 return routes;
}
function tableFor(e){
 const route=(e.routes||[]).find(x=>x.id===e.ids[0]),to=route?.to?.loc,from=route?.from?.loc;
 if(e.action==='Cadastro'&&['Entrada','Pátio'].includes(to))return 'ENTRADAS';
 if(e.action==='Movimentação'||e.action==='Solicitação concluída'){
  if(to==='Saída'||to==='Devolvido')return 'SAIDAS_DEFINITIVAS';
  if(to==='Entrada')return 'ENTRADAS';
  if(to==='Doca')return 'CHEGADAS_DOCA';
  if(to==='Pátio')return from==='Pátio'?'REMANEJAMENTOS':'ARMAZENAGENS';
  return 'MOVIMENTOS_EXTERNOS';
 }
 return Object.prototype.hasOwnProperty.call(EVENT_TABLES,e.action)?EVENT_TABLES[e.action]:'OUTROS_LEGADOS';
}
function journalRow(e,changes){
 const payload=JSON.stringify(e),delta=JSON.stringify(changes),r=e.request;
 must(payload.length<=49000&&delta.length<=49000,'Carga excede o limite por operação.');
 const routes=e.routes||[],main=routes.find(x=>x.id===e.ids[0]);
 const from=main?.from||r?.from,to=main?.to||r?.to;
 const local=Utilities.formatDate(new Date(e.time),'America/Manaus','dd/MM/yyyy HH:mm:ss');
 return [e.revision,local,e.action,e.ids.join(' → '),from?wfLabel(from):'',to?wfLabel(to):'',
  to?.dock||from?.dock||r?.to?.dock||r?.from?.dock||'',r?.id||'',e.user,e.detail,payload,delta]
  .map(v=>typeof v==='string'?safeCell(v):v);
}
function parseRevision(rev,json,delta){
 const e=JSON.parse(json),changes=JSON.parse(delta);
 must(Number.isSafeInteger(rev)&&rev>0&&(!e.revision||e.revision===rev)&&Array.isArray(e.ids)&&
  Array.isArray(changes)&&Number.isFinite(Date.parse(e.time))&&typeof e.action==='string','Revisão inválida. Confira o diário.');
 return {event:{...e,revision:rev},changes};
}
function finishReplay(db){
 db.requests=db.requests.map(r=>upgradeRequest(r,db));
 return db;
}
function replay(rows,limit=rows.length){
 const db=initialDB();
 for(let i=0;i<limit;i++){
  const row=rows[i];
  must(row&&row.event.revision===i+1,'Revisão faltando ou em duplicidade.');
  // Estornos marcam o evento na cópia reconstruída, nunca no diário original.
  apply(db,row.changes,{...row.event});
 }
 if(limit<rows.length&&!db.events.some(e=>e.action===YARD_RENUMBER_ACTION))renumberSnapshot(db);
 return finishReplay(db);
}
function fullJournal(ss,counts){
 const rows=[];
 for(const [name,n] of Object.entries(counts)){
  const sheet=atlasTable(ss,name,COLUMNS,false);
  must(sheet.getLastRow()===n+1,'Quantidade de registros divergente em '+name+'.');
  if(!n)continue;
  const values=sheet.getRange(2,1,n,COLUMNS.length).getValues();
  for(const row of values){
   const entry=parseRevision(Number(row[0]),row[10],row[11]);
   must(tableFor(entry.event)===name,'Evento na aba incorreta. Confira '+name+'.');
   rows.push(entry);
  }
 }
 return rows.sort((a,b)=>a.event.revision-b.event.revision);
}
function operationalDB(db){
 return {...db,events:[],requests:db.requests.filter(wfActive)};
}
function visibleState(db,u){
 const view=operationalDB(db);
 if(adminRequired(u))return view;
 const own=u.role==='Operador'&&view.requests.find(r=>r.status==='Em operação'&&r.assignedTo===u.login);
 view.requests=view.requests.map(r=>{
  const visible=u.role==='Operador'?r.stage==='Operador'&&(!own||own.id===r.id):
   u.scope==='Doca'?['Saída Doca','Recebimento Doca','Entrada Pátio','Saída Fábrica'].includes(r.stage)||r.requestedBy===u.login&&r.from.loc!=='Pátio':
   r.stage==='Check Pátio'||r.requestedBy===u.login&&r.from.loc!=='Pátio'&&r.stage!=='Operador';
  if(visible)return r;
  // Ocupações e reservas continuam disponíveis para desenhar o mapa e impedir conflitos.
  const {id,containerId,from,to,status,stage,removalPlan}=r;
  return {id,containerId,from,to,status,stage,removalPlan:removalPlan||[],restricted:true};
 });
 return view;
}
const STATE_HEADER=['Revisão','Partes','Verificação','Estado JSON'];
function saveCurrent(ss,meta,db){
 const sheet=atlasTable(ss,CURRENT_TAB,STATE_HEADER,true);
 const data=JSON.stringify(operationalDB(db)),parts=[];
 // Prefixo textual impede que um fragmento seja interpretado como fórmula ou data.
 for(let start=0;start<data.length;){
  let end=Math.min(data.length,start+39000);
  if(/[\uD800-\uDBFF]/.test(data[end-1]))end--;
  parts.push(':'+data.slice(start,end));start=end;
 }
 const rows=parts.map((part,i)=>[meta.revision,parts.length,i?'':digest(data),part]);
 const last=sheet.getLastRow();
 writeBlock(sheet,2,rows);
 if(last>1+parts.length)sheet.getRange(2+parts.length,1,last-1-parts.length,4).clearContent();
 SpreadsheetApp.flush();
 setManifest(ss,meta);
}
function currentDB(ss,meta){
 const sheet=atlasTable(ss,CURRENT_TAB,STATE_HEADER,false),n=sheet.getLastRow()-1;
 must(n>0,'Estado atual ausente. Execute verificarAtlas.');
 const parts=sheet.getRange(2,1,n,4).getValues();
 must(parts.every(r=>Number(r[0])===meta.revision&&Number(r[1])===n&&String(r[3]).startsWith(':')),'Estado atual incompleto. Execute verificarAtlas.');
 const data=parts.map(r=>r[3].slice(1)).join('');
 must(digest(data)===parts[0][2],'Estado atual divergente. Confira o diário.');
 const db=JSON.parse(data);
 must(db.schema===STORE_VERSION&&db.events.length===0,'Estado atual incompatível.');
 return db;
}
function legacySheet(ss){
 const sheet=ss.getSheetByName(TAB);
 must(sheet&&eq(sheet.getRange(1,1,1,HEAD.length).getValues()[0],HEAD),'Base não inicializada ou cabeçalho legado incompatível.');
 return sheet;
}
function migrateJournal(ss,legacy){
 const n=legacy.getLastRow()-1,db=initialDB(),groups=new Map();
 function append(event,changes){
  event.routes=eventRoutes(db,event,changes);
  const name=tableFor(event);
  if(!groups.has(name))groups.set(name,[]);
  groups.get(name).push(journalRow(event,changes));
  apply(db,changes,event);
 }
 for(let start=0;start<n;start+=PAGE_SIZE){
  const values=legacy.getRange(start+2,1,Math.min(n-start,PAGE_SIZE),HEAD.length).getValues();
  values.forEach((r,j)=>{
   const rev=start+j+1;
   must(Number(r[0])===rev,'Histórico antigo fora de ordem. Migração suspensa.');
   const row=parseRevision(rev,r[6],r[7]);
   append(row.event,row.changes);
  });
 }
 if(!db.events.some(e=>e.action===YARD_RENUMBER_ACTION)){
  renumberPlan(db);
  append({time:new Date().toISOString(),action:YARD_RENUMBER_ACTION,ids:[],detail:'Adequação ao mapa oficial sem movimentação física.',user:'Sistema',login:'sistema',cargo:[],revision:n+1,layoutVersion:2},[]);
 }
 const counts={};
 for(const [name,rows] of groups){
  const sheet=atlasTable(ss,name,COLUMNS,true),done=sheet.getLastRow()-1;
  must(done<=rows.length,'Aba com revisões fora da migração. Confira '+name+'.');
  if(done){
   const prior=sheet.getRange(2,1,done,COLUMNS.length).getValues();
   for(let j=0;j<done;j++){
    const original=parseRevision(Number(prior[j][0]),prior[j][10],prior[j][11]);
    const expected=parseRevision(rows[j][0],rows[j][10],rows[j][11]);
    if(expected.event.revision>n&&expected.event.action===YARD_RENUMBER_ACTION)expected.event.time=original.event.time;
    must(eq(original,expected),'Aba já contém dados incompatíveis. Confira '+name+'.');
   }
  }
  writeBlock(sheet,done+2,rows.slice(done));counts[name]=rows.length;
 }
 SpreadsheetApp.flush();
 const meta={legacy:n,revision:db.events.length,counts};
 const copy=replay(fullJournal(ss,counts));
 must(legacy.getLastRow()===n+1&&eq(operationalDB(copy),operationalDB(finishReplay(db))),'Base alterada durante a migração. Confira as revisões.');
 saveCurrent(ss,meta,copy);
 return meta;
}
// Marcador persistente antes da única gravação oficial. Se houver interrupção,
// a próxima chamada verifica se a revisão entrou e recompõe o estado antes de prosseguir.
function recoverWrite(ss,meta){
 const {name,revision,checksum}=meta.pending,previous=meta.counts[name]||0;
 const sheet=atlasTable(ss,name,COLUMNS,false),last=sheet.getLastRow()-1;
 must(last===previous||last===previous+1,'Gravação interrompida. Confira '+name+'.');
 if(last===previous+1){
  const row=sheet.getRange(last+1,1,1,COLUMNS.length).getValues()[0];
  must(Number(row[0])===revision&&revision===meta.revision+1&&digest(row[10]+row[11])===checksum,'Revisão pendente divergente.');
  meta.counts[name]=last;meta.revision=revision;
 }
 delete meta.pending;
 const db=replay(fullJournal(ss,meta.counts));
 must(db.events.length===meta.revision,'Diário incompleto.');
 saveCurrent(ss,meta,db);
 return meta;
}
function openStore(ss){
 const legacy=legacySheet(ss);
 let meta=readManifest(ss);
 if(!meta){
  // Faltando as propriedades de uma instalação em uso, não substituir um estado existente pelo legado.
  const current=ss.getSheetByName(CURRENT_TAB);
  if(current&&current.getLastRow()>1){
   const rev=Number(current.getRange(2,1,1,1).getValues()[0][0]);
   must(rev<=legacy.getLastRow(),'Índice ausente. Verifique a cópia de segurança do projeto.');
  }
  return migrateJournal(ss,legacy);
 }
 must(legacy.getLastRow()===meta.legacy+1,'A aba antiga recebeu alterações. Suspenda implantações antigas e confira a base.');
 if(meta.pending)meta=recoverWrite(ss,meta);
 must(Object.values(meta.counts).reduce((sum,n)=>sum+n,0)===meta.revision,'Índice de revisões divergente.');
 return meta;
}
function appendRevision(ss,meta,db,e,changes){
 e.routes=eventRoutes(db,e,changes);
 const name=tableFor(e),row=journalRow(e,changes),n=meta.counts[name]||0;
 const sheet=atlasTable(ss,name,COLUMNS,!n);
 must(sheet.getLastRow()===n+1,'Número de registros divergente em '+name+'.');
 apply(db,changes,e);
 setManifest(ss,{...meta,pending:{name,revision:e.revision,checksum:digest(row[10]+row[11])}});
 writeBlock(sheet,n+2,[row]);SpreadsheetApp.flush();
 meta.revision=e.revision;meta.counts[name]=n+1;
 saveCurrent(ss,meta,db);
}
function historyPage(ss,meta,q){
 must(Number.isSafeInteger(q.offset)&&q.offset>=0&&q.offset<=meta.revision,'Página inválida.');
 let skip=q.offset;
 const events=[];
 for(const [name,count] of Object.entries(meta.counts)){
  if(skip>=count){skip-=count;continue;}
  const sheet=atlasTable(ss,name,COLUMNS,false),size=Math.min(PAGE_SIZE-events.length,count-skip);
  must(sheet.getLastRow()===count+1,'Confira a quantidade de eventos em '+name+'.');
  const values=sheet.getRange(skip+2,11,size,1).getValues();
  for(const [json] of values){
   const event=JSON.parse(json);
   must(tableFor(event)===name,'Histórico inconsistente.');
   events.push(event);
  }
  skip=0;if(events.length===PAGE_SIZE)break;
 }
 return {ok:true,revision:meta.revision,events};
}
function checkStore(ss,meta){
 const db=replay(fullJournal(ss,meta.counts));
 must(db.events.length===meta.revision&&eq(operationalDB(db),currentDB(ss,meta)),'Estado atual divergente do histórico.');
 const cells=ss.getSheets().reduce((n,s)=>n+s.getMaxRows()*s.getMaxColumns(),0);
 return {revisoes:meta.revision,legado:meta.legacy,porTabela:meta.counts,conteineres:db.containers.length,
  pendentes:db.requests.filter(wfActive).length,celulasAlocadas:cells,planejarArquivo:cells>=7000000};
}
function verificarAtlas(){
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try{
  const ss=SpreadsheetApp.openById(authProps().getProperty('ATLAS_SHEET_ID')),meta=openStore(ss);
  const result=checkStore(ss,meta);
  console.log(JSON.stringify(result));return result;
 }finally{lock.releaseLock();}
}

function apply(db,changes,event){if(event.action===YARD_RENUMBER_ACTION){must(event.layoutVersion===2&&!db.events.some(e=>e.action===YARD_RENUMBER_ACTION),'Renumeração histórica inconsistente.');renumberSnapshot(db);}if(event.action==='Estorno'){const original=db.events.find(e=>e.revision===event.reversalOf);must(original&&!original.reversedBy,'Estorno histórico inconsistente.');original.reversedBy=event.revision;const removed=new Set(event.removedIds||[]);db.containers=db.containers.filter(c=>!removed.has(c.id));}if(event.action==='Cadastro de tipo'){db.types.push({name:event.typeName,role:event.role});}if(event.action==='Exclusão de tipo'){db.types=db.types.filter(t=>t.name!==event.typeName);}if(event.request){const i=db.requests.findIndex(r=>r.id===event.request.id);if(i<0)db.requests.push(event.request);else db.requests[i]=event.request;}for(const original of changes){const c={...original,cargoCategory:original.cargoCategory||''};const i=db.containers.findIndex(x=>x.id===c.id);if(i===-1)db.containers.push(c);else db.containers[i]=c;}db.events.unshift(event);}
function eq(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const k=Object.keys(a),l=Object.keys(b);return k.length===l.length&&k.every(x=>Object.prototype.hasOwnProperty.call(b,x)&&eq(a[x],b[x]));}
function must(ok,msg){if(!ok){const err=Error(msg);err.atlas=true;throw err;}}
function txt(v,max=500){return typeof v==='string'&&v.length<=max;}
function validUnicode(v){try{encodeURIComponent(v);return true;}catch(e){return false;}}
function plain(v,max){return txt(v,max)&&validUnicode(v)&&!/[<>\x00-\x1f\x7f-\x9f]/.test(v);}
function safePasswordInput(v){return txt(v,128)&&validUnicode(v);}
function newFieldsSafe(c,old){for(const [k,max] of [['id',40],['type',60],['cargoCategory',100],['ref',500]])if(!old||!eq(c[k],old[k]))must(plain(c[k],max),'Campo '+k+' inválido: texto simples de até '+max+' caracteres.');if(!old||!eq(c.cargo,old.cargo)){must(c.cargo.every(i=>plain(i.code,100)&&plain(i.desc,500)&&plain(i.um,30)),'Materiais: use texto simples nos campos.');}}
function date(v){return txt(v,10)&&(!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v));}
function cargo(v){return Array.isArray(v)&&v.length<=500&&v.every(i=>i&&Object.keys(i).length===4&&txt(i.code,100)&&i.code.trim()&&txt(i.desc,500)&&i.desc.trim()&&txt(i.um,30)&&i.um.trim()&&typeof i.qty==='number'&&Number.isFinite(i.qty)&&i.qty>0);}

// The original 35 addresses of A and B remain valid. A41/A42 are new,
// so retired lateral addresses A36–40 and B36–39 never silently change location.
const YARD_PILES={A:Array.from({length:37},(_,i)=>i+1),B:Array.from({length:35},(_,i)=>i+1),C:[1,2,3,4,5]};
function yardAddress(pos){
 const m=/^([ABC])-(\d{2})-([1-5])$/.exec(String(pos||''));if(!m)return null;
 const b=m[1],n=+m[2],level=+m[3];return {b,n,level};
}
function legacySlot(pos){const a=yardAddress(pos);return !!a&&(a.b==='A'&&a.n>=86&&a.n<=90||a.b==='B'&&a.n>=36&&a.n<=39)}
function newSlot(pos){const a=yardAddress(pos);return !!a&&YARD_PILES[a.b].includes(a.n)}
function legacyYardPending(db){return db.containers.some(c=>c.loc==='Pátio'&&legacySlot(c.pos))||db.requests.some(r=>['Pendente','Em operação'].includes(r.status)&&r.to.loc==='Pátio'&&legacySlot(r.to.pos))}

function slot(p){return newSlot(p)||legacySlot(p);}

function validContainer(db,c){return c&&Object.keys(c).sort().join(',')==='cargo,cargoCategory,demDue,dock,id,loc,portDue,pos,ref,type'&&txt(c.id,100)&&c.id.trim()&&!!roleOf(db,c.type)&&LOCS.includes(c.loc)&&txt(c.pos,10)&&txt(c.dock,1)&&cargo(c.cargo)&&txt(c.cargoCategory,100)&&c.cargoCategory===normalizedCategory(c.cargoCategory)&&date(c.portDue)&&date(c.demDue)&&txt(c.ref,500)&&(c.loc==='Pátio'?slot(c.pos):c.pos==='')&&(c.loc==='Doca'?DOCK_IDS.includes(c.dock):c.dock==='')&&(c.loc!=='Porto'||roleOf(db,c.type)==='Origem')&&(c.loc!=='Devolvido'||(roleOf(db,c.type)==='Origem'&&!hasCargo(c)));}
function placement(db,c){
 // Toda doca pode receber carga para descarga. O transbordo tem validação própria.
 if(c.loc!=='Doca'||hasCargo(c))return;
 must(c.dock!=='3','A doca 3 recebe contêineres com carga.');
 if(c.dock==='4')must(receiver(db,c),'Contêiner vazio na doca 4 deve ser VIX ou do operador logístico.');
}
const ENTRY_CATEGORIES=['Matéria-Prima','Ativo','PCB','Produto Acabado'];
function validateEntryFields(db,c,old){
 if(!old||c.cargoCategory!==old.cargoCategory)must(ENTRY_CATEGORIES.includes(c.cargoCategory)||plain(c.cargoCategory,20),'Categoria de carga: outros aceita até 20 caracteres.');
 must(c.portDue===(old?old.portDue:''),'O limite free time portuário não pode ser alterado neste cadastro.');
 if(roleOf(db,c.type)!=='Origem')must(c.demDue===(old?old.demDue:''),'Demurrage é informado somente para contêiner de origem.');
}
function validateOperation(db,e,changes){
 must(e&&Array.isArray(e.ids)&&e.ids.length>=1&&e.ids.length<=2&&new Set(e.ids).size===e.ids.length&&e.ids.every(x=>txt(x,100)&&x.trim())&&plain(e.detail,3000)&&txt(e.user,150)&&e.user.trim()&&cargo(e.cargo),'Evento inválido.');
 must(Array.isArray(changes)&&changes.length===e.ids.length&&changes.every(c=>validContainer(db,c))&&new Set(changes.map(c=>c.id)).size===changes.length&&changes.every(c=>e.ids.includes(c.id)),'Contêineres inválidos.');
 const old=id=>db.containers.find(c=>c.id===id);const next=id=>changes.find(c=>c.id===id);const a=old(e.ids[0]),b=next(e.ids[0]);
 const unchanged=(a,b,except)=>Object.keys(a).filter(k=>!except.includes(k)).every(k=>eq(a[k],b[k]));
 switch(e.action){
 case 'Cadastro':newFieldsSafe(b,null);must(b.id===b.id.trim().toUpperCase()&&!db.containers.some(c=>c.id.trim().toUpperCase()===b.id),'Número de contêiner inválido ou duplicado.');validateEntryFields(db,b,null);must(e.ids.length===1&&!a&&['Entrada','Porto','Pátio','Doca','Fábrica'].includes(b.loc)&&eq(b.cargo,e.cargo),'Cadastro duplicado ou inválido.');placement(db,b);break;
 case 'Edição':if(a){newFieldsSafe(b,a);validateEntryFields(db,b,a);}must(e.ids.length===1&&a&&unchanged(a,b,['ref','portDue','demDue','cargoCategory'])&&!e.cargo.length,'Edição inválida.');if(hasCargo(a)!==hasCargo(b))placement(db,b);break;
 case 'Movimentação':must(e.ids.length===1&&a&&a.loc!=='Devolvido'&&DESTS.includes(b.loc)&&(a.loc!=='Saída'||b.loc==='Entrada')&&unchanged(a,b,['loc','pos','dock'])&&!e.cargo.length&&!eq([a.loc,a.pos,a.dock],[b.loc,b.pos,b.dock]),'Movimentação inválida.');placement(db,b);break;
 case 'Transbordo':{const c=old(e.ids[1]),d=next(e.ids[1]);if(c&&d&&!eq(d.ref,c.ref)&&!eq(d.ref,a?.ref))must(plain(d.ref,500),'Referência inválida.');must(e.ids.length===2&&a&&c&&roleOf(db,a.type)==='Origem'&&receiver(db,c)&&a.loc==='Doca'&&a.dock==='3'&&c.loc==='Doca'&&c.dock==='4'&&hasCargo(a)&&!hasCargo(c)&&unchanged(a,b,['cargo','cargoCategory'])&&unchanged(c,d,['cargo','cargoCategory','ref'])&&!hasCargo(b)&&eq(d.cargo,a.cargo)&&d.cargoCategory===a.cargoCategory&&eq(e.cargo,a.cargo),'Transbordo inválido.');break;}
 case 'Descarga':must(e.ids.length===1&&a&&hasCargo(a)&&(a.loc==='Fábrica'||(a.loc==='Doca'&&DOCK_IDS.includes(a.dock)))&&unchanged(a,b,['cargo','cargoCategory','ref'])&&!hasCargo(b)&&eq(e.cargo,a.cargo)&&(receiver(db,a)?b.ref==='':b.ref===a.ref),'Descarga inválida.');break;
 default:must(false,'Operação não permitida.');
 }
 const occupied=new Set();const all=db.containers.filter(c=>!e.ids.includes(c.id)).concat(changes);for(const c of all){const p=c.loc==='Pátio'?'P'+c.pos:c.loc==='Doca'?'D'+c.dock:'';must(!p||!occupied.has(p),'Posição ou doca já ocupada.');if(p)occupied.add(p);}
 return {time:'',action:e.action,ids:e.ids,detail:e.detail,user:e.user,cargo:e.cargo,cargoCategory:['Transbordo','Descarga'].includes(e.action)?a.cargoCategory:b.cargoCategory};
}


/* Workflow: server-authoritative, journaled atomically with container changes. */
const WF_PRIORITY=['Normal','Urgente','Crítico'];
function canManageOperations(u){return u.role==='Administrador'||u.role==='Solicitante'&&u.scope==='Pátio';}
// Use only confirmed physical occupants, never a reservation, as a support.

// Layout mapping mirrors y3pile. Depth 1 is adjacent to the central maneuver area.
function removalAddress(pos){
 const a=yardAddress(pos);if(!a||!slot(pos))return null;
 const {b,n,level}=a;
 if(legacySlot(pos)){const i=b==='A'?n-86:n-31,row=Math.floor(i/3)+1;return {sector:'LEGACY',col:i%3+1,row,depth:4-row,level};}
 if(b==='C')return {sector:n===5?'C_CORNER':'C_WALL',col:n,row:1,depth:1,level};
 if(b==='A'&&n<=2)return {sector:'A_GATE',col:n,row:1,depth:1,level};
 const index=b==='A'?n-3:n-1,rowIndex=Math.floor(index/7)+1,col=index%7+1;
 return {sector:b==='A'?'L128':'DIAG',col,row:b==='A'?6-rowIndex:rowIndex,depth:6-rowIndex,level};
}
function removalRelation(target,other){
 if(!target||!other||target.sector!==other.sector||target.col!==other.col)return '';
 if(other.depth===target.depth&&other.level>target.level)return 'Acima';
 if(other.depth<target.depth&&other.level>=target.level)return 'À frente';
 return '';
}
function removalEstimate(containers,c){
 if(!c||c.loc!=='Pátio')return {count:0,above:0,front:0,blockers:[]};
 const p=removalAddress(c.pos);if(!p)return {count:0,above:0,front:0,blockers:[]};
 const blockers=containers.filter(x=>x.id!==c.id&&x.loc==='Pátio').map(x=>{const q=removalAddress(x.pos),reason=removalRelation(p,q);return reason?{id:x.id,pos:x.pos,reason,depth:q.depth,level:q.level}:null}).filter(Boolean).sort((a,b)=>a.depth-b.depth||b.level-a.level||a.id.localeCompare(b.id)).map(({id,pos,reason})=>({id,pos,reason}));
 const above=blockers.filter(x=>x.reason==='Acima').length;
 return {count:blockers.length,above,front:blockers.length-above,blockers};
}

function stackAbove(p,q){return slot(p)&&slot(q)&&p.slice(0,-1)===q.slice(0,-1)&&+q.slice(-1)>+p.slice(-1);}
function stackDeparture(db,c,except=''){
 if(!c||c.loc!=='Pátio')return;
 must(!removalLock(db,c.id,except),'Contêiner vinculado a outra operação.');
 must(!removalEstimate(db.containers,c).count,'Existem contêineres bloqueando o acesso. Registre as remoções necessárias primeiro.');
 must(!db.requests.some(r=>wfActive(r)&&r.id!==except&&r.to.loc==='Pátio'&&removalRelation(removalAddress(c.pos),removalAddress(r.to.pos))),'Existe um destino reservado na área de acesso ao contêiner.');
}
function stackArrival(db,c,except=''){
 if(c.loc!=='Pátio')return;
 must(newSlot(c.pos),'Endereço da planta anterior: escolha uma posição do novo layout.');
 must(!c.pos.startsWith('C-')||!legacyYardPending(db),'Bloco C indisponível até regularizar os endereços da antiga lateral.');
 must(!db.requests.some(r=>r.id!==except&&(r.status==='Em operação'&&r.stage==='Operador'||wfActive(r)&&r.stage==='Revisão Pátio')&&(r.from.loc==='Pátio'&&removalRelation(removalAddress(r.from.pos),removalAddress(c.pos))||(r.removalPlan||[]).some(b=>removalRelation(removalAddress(b.pos),removalAddress(c.pos))))),'Destino interfere em uma retirada em execução.');
 const prefix=c.pos.slice(0,-1),level=+c.pos.slice(-1);
 for(let l=1;l<level;l++){
  const support=db.containers.find(x=>x.loc==='Pátio'&&x.pos===prefix+l&&x.id!==c.id);
  must(support,'Preencha todos os níveis inferiores antes de usar '+c.pos+'.');
  must(!wfSourceBusy(db,support.id,except),'Um contêiner de apoio possui movimentação ativa.');
 }
}
function wfActive(r){return r.status==='Pendente'||r.status==='Em operação';}
function wfPlace(c){return {loc:c.loc,pos:c.pos||'',dock:c.dock||''};}
function wfLabel(p){return p.loc+(p.loc==='Pátio'?' · '+(p.pos||'A definir pelo operador'):p.loc==='Doca'?' '+p.dock:'');}
function wfKey(p){return p.loc==='Pátio'&&p.pos?'P:'+p.pos:p.loc==='Doca'&&p.dock?'D:'+p.dock:'';}
function wfReserved(db,p,except=''){const k=wfKey(p);return !!k&&db.requests.some(r=>wfActive(r)&&r.id!==except&&wfKey(r.to)===k);}
function wfSourceBusy(db,id,except=''){return removalLock(db,id,except)||db.requests.some(r=>wfActive(r)&&r.id!==except&&r.containerId===id);}
function wfCanRequest(u,c){return u.role==='Administrador'||u.role==='Solicitante'&&(c.loc==='Doca'?u.scope==='Doca':['Entrada','Pátio'].includes(c.loc)||c.loc==='Área de transferência'&&u.scope==='Doca');}
function canRegisterEntry(u){return u.role==='Administrador'||u.role==='Solicitante';}
function canDockExit(u){return u.role==='Administrador'||u.role==='Solicitante'&&u.scope==='Doca';}
function wfStageAllowed(u,r){return r.stage==='Operador'&&u.role==='Operador';}
function wfDestination(db,c,to,except='',planning=false){
 must(to&&['Pátio','Doca','Saída'].includes(to.loc)&&txt(to.pos,10)&&txt(to.dock,1),'Destino inválido.');
 must(!wfReserved(db,to,except),'Destino reservado por outra solicitação.');
 const n={...c,loc:to.loc,pos:to.loc==='Pátio'?to.pos:'',dock:to.loc==='Doca'?to.dock:''};
 must(validContainer(db,n),'Endereço ou doca inválida.');
 must(!eq(wfPlace(c),wfPlace(n)),'O contêiner já está nesse local.');
 placement(db,n);
 must(!db.containers.some(x=>x.id!==c.id&&wfKey(x)&&wfKey(x)===wfKey(n)),'Posição ou doca ocupada.');
 if(!planning)stackDeparture(db,c,except);stackArrival(db,n,except);
 return n;
}
function guardDirect(db,e,changes){
 must(Array.isArray(changes),'Alterações inválidas.');
 if(e.action==='Cadastro de tipo')return;
 for(const id of e.ids||[])must(!wfSourceBusy(db,id),'Contêiner reservado por uma solicitação.');
 for(const c of changes){
  must(!wfReserved(db,c),'Destino reservado por uma solicitação.');
  if(e.action==='Cadastro'){must(c.loc!=='Pátio','Entrada no pátio exige uma solicitação de armazenagem.');stackArrival(db,c);}
  if(e.action==='Movimentação'){
   const old=db.containers.find(x=>x.id===c.id);
   must(old&&old.loc!=='Área de transferência'&&c.loc!=='Área de transferência','Use a fila de operação.');
   stackDeparture(db,old);stackArrival(db,c);
   must(!['Pátio','Doca'].includes(old.loc)&&!['Pátio','Doca'].includes(c.loc),'Solicite a movimentação pela aba Solicitações.');
  }
 }
}

/* Cadastro e solicitação de armazenagem: uma única revisão, sem ocupação prematura. */

function pendingStage(c,to){return c.loc==='Doca'?'Saída Doca':c.loc==='Área de transferência'?'Entrada Pátio':'Operador';}
function unassigned(r){r.assignedTo='';r.assignee='';r.startedAt='';}
function upgradeRequest(r,db){
 if(!wfActive(r)||r.flowVersion===3)return r;
 const c=db.containers.find(x=>x.id===r.containerId);if(!c)return r;
 const next={...r,flowVersion:3,legacy:true,to:{...r.to}};
 if(r.status==='Em operação'&&r.flowVersion===2&&r.stage==='Operador')return next;
 if(r.status==='Em operação'||r.stage==='Revisão Pátio'){next.stage='Revisão Pátio';next.status='Pendente';next.legacyExecution=r.legacyExecution||{stage:r.stage,assignedTo:r.assignedTo,assignee:r.assignee,startedAt:r.startedAt};unassigned(next);return next;}
 if(next.to.loc==='Pátio')next.to.pos='';
 next.stage=c.loc==='Área de transferência'?(next.to.loc==='Saída'?'Saída Fábrica':'Entrada Pátio'):pendingStage(c,next.to);unassigned(next);return next;
}
function registerYardEntry(db,e,changes,u){
 must(canRegisterEntry(u),'Perfil sem permissão para registrar entrada.');
 must(Array.isArray(changes)&&changes.length===1&&changes[0]?.loc==='Entrada','O novo contêiner deve aguardar na Entrada.');
 const c=changes[0];must(e.to&&e.to.loc==='Pátio'&&e.to.pos===''&&e.to.dock==='','A posição será definida pelo operador.');
 const cadastro=validateOperation(db,{...e,action:'Cadastro',detail:'Entrada',user:u.name+' ('+u.login+')'},changes);
 const staged={...db,containers:db.containers.concat(c)};
 const result=workflow(staged,{kind:'create',containerId:c.id,to:{loc:'Pátio',pos:'',dock:''},priority:e.priority||'Normal',note:''},u);
 return {changes,event:{...cadastro,action:'Entrada com solicitação',detail:'Entrada → Pátio · Aguardando alocação · '+result.event.request.id,request:result.event.request}};
}

function operationBlockers(db,c,r){
 const blockers=removalEstimate(db.containers,c).blockers;
 // A container in front can itself have blockers; include the transitive closure.
 const ids=new Map(blockers.map(b=>[b.id,b]));
 for(const b of ids.values()){const x=db.containers.find(x=>x.id===b.id);for(const y of removalEstimate(db.containers,x).blockers)if(y.id!==c.id&&!ids.has(y.id))ids.set(y.id,y);}
 return Array.from(ids.values());
}
function removalLock(db,id,except=''){
 return db.requests.some(r=>r.id!==except&&r.status==='Em operação'&&(r.removalPlan||[]).some(b=>b.id===id));
}
function checkRemovalStart(db,c,r){
 must(!removalLock(db,c.id,r.id),'Contêiner vinculado a outra operação de remoção.');
 const bs=operationBlockers(db,c,r);
 for(const x of [c,...bs.map(b=>db.containers.find(x=>x.id===b.id))]){
  must(!db.requests.some(q=>q.id!==r.id&&wfActive(q)&&q.to.loc==='Pátio'&&removalRelation(removalAddress(x.pos),removalAddress(q.to.pos))),'Existe reserva na área de acesso.');
  must(!removalLock(db,x.id,r.id),'Remoção vinculada a outra execução.');
  if(x.id!==c.id)must(!wfSourceBusy(db,x.id,r.id),'Um bloqueador possui solicitação ativa. Regularize antes de iniciar.');
 }
 return bs;
}
function finishWithRemovals(db,c,r,cmd){
 const bs=r.removalPlan||[],actual=operationBlockers(db,c,r);
 must(eq(bs.map(b=>[b.id,b.pos]).sort(),actual.map(b=>[b.id,b.pos]).sort()),'Lista de remoções alterada. Procure a supervisão.');
 const answers=cmd.removals||[];
 must(Array.isArray(answers)&&answers.length===bs.length,'Confirme o destino de todos os contêineres removidos.');
 const ids=new Set([c.id]),moves=[];
 for(const b of bs){
  const found=answers.filter(a=>a&&a.id===b.id),x=db.containers.find(x=>x.id===b.id);
  must(found.length===1&&x&&x.loc==='Pátio'&&x.pos===b.pos&&!wfSourceBusy(db,x.id,r.id),'Remoção inválida ou contêiner indisponível.');
  const a=found[0];must(newSlot(a.pos),'Informe uma posição válida para '+b.id+'.');
  const n={...x,pos:a.pos};ids.add(x.id);moves.push(n);
 }
 const final=wfDestination(db,c,r.to,r.id,true);
 const projected={...db,containers:db.containers.filter(x=>!ids.has(x.id)).concat(final,moves)};
 const occupied=new Set();
 for(const x of projected.containers){const k=wfKey(x);must(!k||!occupied.has(k),'Endereço final duplicado ou ocupado.');if(k)occupied.add(k);}
 for(const x of [final,...moves]){
  must(validContainer(projected,x),'Endereço final inválido.');
  must(!wfReserved(projected,x,r.id),'Endereço final reservado.');
  stackArrival(projected,x,r.id);
 }
 // No new unsupported stacks, including unrelated containers above a relocated blocker.
 for(const x of projected.containers.filter(x=>x.loc==='Pátio')){
  const old=db.containers.find(v=>v.id===x.id),missing=(state,y)=>Array.from({length:+y.pos.slice(-1)-1},(_,i)=>y.pos.slice(0,-1)+(i+1)).filter(p=>!state.containers.some(v=>v.loc==='Pátio'&&v.pos===p));
  const gaps=missing(projected,x),prior=old?.loc==='Pátio'&&old.pos===x.pos?missing(db,old):[];
  must(gaps.every(p=>prior.includes(p)),'Empilhamento sem apoio em '+x.pos+'.');
 }
 r.removalResults=bs.map((b,i)=>({id:b.id,from:b.pos,to:moves[i].pos}));
 return [final,...moves.filter((x,i)=>x.pos!==bs[i].pos)];
}

function workflow(db,cmd,u){
 must(cmd&&['create','start','finish','cancel','release','check','dockExit','dockReceive','yardEntry','factoryExit','reconcile'].includes(cmd.kind),'Comando inválido.');
 const now=new Date().toISOString(),person=u.name+' ('+u.login+')';let r,c,changes=[],action,detail;
 const yardCheck=canManageOperations(u);
 function transferOut(){
  must(c.loc==='Doca'&&canDockExit(u),'Saída da doca exclusiva do solicitante da doca ou administrador.');
  const n={...c,loc:'Área de transferência',pos:'',dock:''};must(validContainer(db,n),'Saída inválida.');
  changes=[n];r.handoverAt=now;r.dockExitBy=person;r.stage=r.to.loc==='Saída'?'Saída Fábrica':'Entrada Pátio';r.status='Pendente';unassigned(r);
  action='Saída de doca registrada';detail=wfLabel(wfPlace(c))+' → Área de transferência · Destino: '+wfLabel(r.to);
 }
 if(cmd.kind==='create'){
  c=db.containers.find(x=>x.id===cmd.containerId);
  must(c&&['Entrada','Pátio','Doca','Área de transferência'].includes(c.loc)&&wfCanRequest(u,c),'Você não pode solicitar este contêiner.');
  must(!wfSourceBusy(db,c.id),'Já existe uma solicitação ativa para este contêiner.');
  must(WF_PRIORITY.includes(cmd.priority)&&plain(cmd.note,500),'Informe a criticidade e uma observação válida.');
  const to=cmd.to;
  const allowed=c.loc==='Doca'||c.loc==='Área de transferência'?['Pátio','Saída']:c.loc==='Entrada'?['Pátio','Doca']:['Pátio','Doca','Saída'];
  must(to&&allowed.includes(to.loc)&&to.pos===''&&(to.loc==='Doca'?DOCK_IDS.includes(to.dock):to.dock===''),'Destino inválido; a posição será escolhida pelo operador.');
  if(to.loc==='Doca')wfDestination(db,c,to,'',true);
  const estimate=removalEstimate(db.containers,c);
  r={id:Utilities.getUuid(),flowVersion:3,containerId:c.id,from:wfPlace(c),to:{loc:to.loc,pos:'',dock:to.dock},priority:cmd.priority,note:cmd.note,createdAt:now,requestedBy:u.login,requester:person,stage:pendingStage(c,to),status:'Pendente',assignedTo:'',assignee:'',startedAt:'',updatedAt:now,handoverAt:'',completedAt:'',initialRemovals:estimate.count,initialAbove:estimate.above,initialFront:estimate.front};
  action='Solicitação criada';detail=wfLabel(r.from)+' → '+wfLabel(r.to)+' · '+r.priority+' · '+estimate.count+' remoções estimadas';
  // A dock request does not itself confirm physical departure.
 }else{
  const previous=db.requests.find(x=>x.id===cmd.id);
  must(previous&&wfActive(previous),'Solicitação não está ativa.');
  r={...previous,to:{...previous.to}};c=db.containers.find(x=>x.id===r.containerId);must(c,'Contêiner não encontrado.');
  const expected=r.handoverAt?{loc:'Área de transferência',pos:'',dock:''}:r.from;
  must(eq(wfPlace(c),expected),'Localização alterada; confira a operação.');
  if(cmd.kind==='reconcile'){
   must(u.role==='Administrador'&&r.stage==='Revisão Pátio','Revisão exclusiva do administrador.');
   if(r.to.loc==='Pátio')r.to.pos='';r.stage=pendingStage(c,r.to);unassigned(r);
   r.reviewedAt=now;r.reviewedBy=person;action='Execução anterior revisada';detail='Local de origem confirmado · '+wfLabel(expected);
  }else if(cmd.kind==='dockExit'){
   must(r.status==='Pendente'&&r.stage==='Saída Doca','Saída da doca indisponível.');transferOut();
  }else if(cmd.kind==='check'){
   must(yardCheck&&r.status==='Pendente'&&r.stage==='Check Pátio'&&r.operatorFinishedAt,'Check de saída somente após conclusão do operador.');
   r.checkedAt=now;r.checkedBy=person;
   if(r.to.loc==='Doca'){r.stage='Recebimento Doca';action='Saída do pátio confirmada';detail='Saída do pátio confirmada · '+wfLabel(r.to);}
   else{const n={...c,loc:'Saída',pos:'',dock:''};must(validContainer(db,n),'Saída inválida.');changes=[n];r.status='Concluída';r.completedAt=now;action='Saída da fábrica confirmada';detail=wfLabel(expected)+' → Saída';}
  }else if(cmd.kind==='dockReceive'){
   must(canDockExit(u)&&r.status==='Pendente'&&r.stage==='Recebimento Doca'&&r.to.loc==='Doca','Recebimento exclusivo do solicitante da doca.');
   const n=wfDestination(db,c,r.to,r.id,true);changes=[n];r.receivedAt=now;r.receivedBy=person;r.status='Concluída';r.completedAt=now;action='Recebimento na doca confirmado';detail=wfLabel(expected)+' → '+wfLabel(r.to);
  }else if(cmd.kind==='yardEntry'){
   must(canDockExit(u)&&r.status==='Pendente'&&r.stage==='Entrada Pátio'&&r.to.loc==='Pátio','Entrada exclusiva do solicitante da doca.');
   r.yardEntryAt=now;r.yardEntryBy=person;r.stage='Operador';action='Entrada no pátio confirmada';detail='Entrada confirmada · aguardando armazenagem';
  }else if(cmd.kind==='factoryExit'){
   must(canDockExit(u)&&r.status==='Pendente'&&r.stage==='Saída Fábrica'&&r.to.loc==='Saída','Confirmação exclusiva do solicitante da doca.');
   const n={...c,loc:'Saída',pos:'',dock:''};must(validContainer(db,n),'Saída inválida.');changes=[n];r.status='Concluída';r.completedAt=now;r.receivedAt=now;r.receivedBy=person;action='Saída da fábrica confirmada';detail=wfLabel(expected)+' → Saída';
  }else if(cmd.kind==='release'){
   must(r.status==='Em operação'&&r.stage==='Operador'&&(u.role==='Administrador'||u.role==='Operador'&&r.assignedTo===u.login),'Somente o responsável ou administrador pode cancelar a execução.');
   must(!(r.removalPlan||[]).length||cmd.restored===true,'Confirme que todos os removidos retornaram aos endereços originais.');r.removalPlan=[];r.status='Pendente';unassigned(r);if(r.to.loc==='Pátio')r.to.pos='';
   action='Execução cancelada';detail='Retorno à fila · '+wfLabel(expected)+' → '+wfLabel(r.to);
  }else if(cmd.kind==='cancel'){
   must(r.status==='Pendente'&&r.stage!=='Revisão Pátio'&&!r.handoverAt&&c.loc!=='Área de transferência'&&(u.role==='Administrador'||u.role==='Solicitante'&&u.login===r.requestedBy),'Solicitação não pode ser cancelada após saída da doca.');
   r.status='Cancelada';action='Solicitação cancelada';detail=wfLabel(r.from)+' → '+wfLabel(r.to);
  }else{
   must(wfStageAllowed(u,r),'Somente o operador pode executar esta etapa.');
   if(cmd.kind==='start'){
    must(r.status==='Pendente','Operação já iniciada.');
    must(!db.requests.some(x=>wfActive(x)&&x.status==='Em operação'&&x.assignedTo===u.login),'Conclua sua operação atual antes de iniciar outra.');
    if(r.to.loc==='Pátio'){must(slot(cmd.pos),'Selecione a posição de armazenagem.');r.to.pos=cmd.pos;}
    r.removalPlan=checkRemovalStart(db,c,r);wfDestination(db,c,r.to,r.id,true);r.status='Em operação';r.assignedTo=u.login;r.assignee=person;r.startedAt=now;r.allocatedBy=r.to.loc==='Pátio'?person:'';action='Operação iniciada';detail=wfLabel(expected)+' → '+wfLabel(r.to);
   }else{
    must(cmd.kind==='finish'&&r.status==='Em operação'&&r.assignedTo===u.login,'Somente o operador responsável pode concluir.');
    changes=finishWithRemovals(db,c,r,cmd);r.operatorFinishedAt=now;r.operatorFinishedBy=person;
    if(r.to.loc==='Doca'||r.to.loc==='Saída'){
     changes[0]={...changes[0],loc:'Área de transferência',pos:'',dock:''};r.handoverAt=now;r.status='Pendente';r.stage=c.loc==='Pátio'?'Check Pátio':r.to.loc==='Doca'?'Recebimento Doca':'Saída Fábrica';unassigned(r);action='Retirada pelo operador concluída';detail=wfLabel(expected)+' → Área de transferência · Destino: '+wfLabel(r.to);
    }else{r.status='Concluída';r.completedAt=now;action='Solicitação concluída';detail=wfLabel(expected)+' → '+wfLabel(r.to);}
   }
  }
  r.updatedAt=now;
 }
 return {event:{time:now,action,ids:[r.containerId,...(cmd.kind==='finish'?(r.removalResults||[]).filter(b=>b.from!==b.to).map(b=>b.id):[])],detail:detail+(cmd.kind==='finish'&&(r.removalResults||[]).length?' · Remoções: '+r.removalResults.map(b=>b.id+' '+b.from+' → '+b.to).join('; '):'')+' · '+r.id,user:person,cargo:[],request:r},changes};
}


/* Estorno append-only: server reconstructs prior state, never trusts client snapshots. */
const REVERSIBLE_ACTIONS=['Cadastro','Edição','Entrada com solicitação','Movimentação','Transbordo','Descarga','Saída de doca registrada','Saída da fábrica confirmada','Solicitação concluída','Etapa manobrista concluída','Check Pátio confirmado','Solicitação criada','Retirada pelo operador concluída','Saída do pátio confirmada','Recebimento na doca confirmado','Entrada no pátio confirmada'];
function reversalRelevant(e,requests){
 if(e.reversedBy||e.action==='Estorno'||e.action===YARD_RENUMBER_ACTION||['Operação iniciada','Execução cancelada','Solicitação cancelada'].includes(e.action))return false;
 if(['Solicitação criada','Check Pátio confirmado','Execução anterior revisada'].includes(e.action)&&e.request&&requests.some(r=>r.id===e.request.id&&r.status==='Cancelada'))return false;
 return true;
}
function reversalEligibility(db,e){
 if(!e||!REVERSIBLE_ACTIONS.includes(e.action)||e.reversedBy||!Number.isSafeInteger(e.revision)||!Array.isArray(e.ids)||!e.ids.length)return 'Registro não pode ser estornado.';
 const ids=new Set(e.ids),rid=e.request?.id;
 if(!e.ids.every(id=>db.containers.some(c=>c.id===id)))return 'Contêiner não está na base atual.';
 if(db.events.some(x=>x.revision>e.revision&&x.ids.some(id=>ids.has(id))&&reversalRelevant(x,db.requests)))return 'Há registros posteriores deste contêiner. Corrija-os primeiro, do mais recente ao mais antigo.';
 const pending=db.requests.filter(r=>wfActive(r)&&ids.has(r.containerId));
 if(pending.some(r=>r.status==='Em operação'||r.stage==='Revisão Pátio'))return 'Existe execução em andamento ou revisão pendente. Regularize antes de estornar.';
 if(pending.some(r=>r.id!==rid))return 'Existe outra solicitação ativa. Cancele-a antes de estornar.';
 if(['Solicitação criada','Check Pátio confirmado'].includes(e.action)&&!pending.some(r=>r.id===rid))return 'Solicitação não está mais pendente.';
 return '';
}
function reverseRecord(rows,db,cmd,u){
 must(adminRequired(u),'Estorno exclusivo do administrador.');
 must(cmd&&Number.isSafeInteger(cmd.targetRevision)&&cmd.targetRevision>0&&plain(cmd.reason,300)&&cmd.reason.trim().length>=3,'Informe o registro e um motivo de 3 a 300 caracteres.');
 const e=db.events.find(x=>x.revision===cmd.targetRevision),issue=reversalEligibility(db,e);must(!issue,issue);
 const before=replay(rows,e.revision-1),ids=new Set(e.ids),current=db.containers.filter(c=>ids.has(c.id));
 const restore=before.containers.filter(c=>ids.has(c.id)),removedIds=e.ids.filter(id=>!restore.some(c=>c.id===id)),rid=e.request?.id;
 const now=new Date().toISOString(),person=u.name+' ('+u.login+')';
 let request;
 if(rid){
  const actual=db.requests.find(r=>r.id===rid);must(actual,'Solicitação original não encontrada.');
  if(['Check Pátio confirmado','Saída do pátio confirmada','Recebimento na doca confirmado','Entrada no pátio confirmada','Saída da fábrica confirmada'].includes(e.action)||e.action==='Solicitação concluída'&&e.request.handoverAt){
   const previous=before.requests.find(r=>r.id===rid);
   must(previous&&['Pendente','Em operação'].includes(previous.status),'Etapa anterior não pode ser restaurada.');
   request={...previous,to:{...previous.to},status:'Pendente',updatedAt:now};unassigned(request);
   if(previous.status==='Em operação'){request.removalPlan=[];if(request.to.loc==='Pátio')request.to.pos='';}
  }else{
   request={...actual,status:'Cancelada',updatedAt:now,cancelledBy:person,cancelledAt:now,cancelReason:'Estorno da revisão '+e.revision};unassigned(request);
  }
 }
 const projected={...db,containers:db.containers.filter(c=>!ids.has(c.id)).concat(restore),requests:db.requests.filter(r=>r.id!==rid)};
 if(request)projected.requests.push(request);
 // Check all changing locations against current physical occupancy and reservations.
 for(const c of current){
  const old=restore.find(x=>x.id===c.id);
  if(!old||!eq(wfPlace(c),wfPlace(old)))stackDeparture(db,c,rid||'');
 }
 const occupied=new Set();
 for(const c of projected.containers){const key=wfKey(c);must(!key||!occupied.has(key),'Endereço de origem já ocupado. Não é possível estornar.');if(key)occupied.add(key);}
 for(const c of restore){
  const currentItem=current.find(x=>x.id===c.id);
  must(validContainer(projected,c),'Estado anterior incompatível com as regras atuais.');
  placement(projected,c);
  if(!currentItem||!eq(wfPlace(currentItem),wfPlace(c))){must(!wfReserved(projected,c,rid||''),'Endereço de origem reservado.');stackArrival(projected,c,rid||'');}
 }
 if(request&&wfActive(request)&&request.to.loc==='Doca'){
  const c=projected.containers.find(x=>x.id===request.containerId);wfDestination(projected,c,request.to,request.id,true);
 }
 const event={time:now,action:'Estorno',ids:e.ids.slice(),detail:'Estorno de '+e.action+' · revisão '+e.revision+' · Motivo: '+cmd.reason.trim(),user:person,cargo:[],reversalOf:e.revision,originalAction:e.action,reason:cmd.reason.trim(),removedIds};
 if(request)event.request=request;
 return {event,changes:restore};
}

/* Programação: independent append-only snapshots, one atomic row per import.
   No changes to container journal, requests, locations or user credentials. */
const PLAN_TAB='PROGRAMACAO',PLAN_HEAD=['Chave do período','Metadados JSON','Partes JSON','Dados JSON (1+)'],PLAN_MAX_ROWS=3000;
const PLAN_FIELDS=['date','line','impam','model','lot','origin','transfer','load','impamPriority','generalPriority'];
function planPeriod(kind,period){
 must(['daily','weekly','monthly'].includes(kind),'Tipo de programação inválido.');
 if(kind==='monthly'){must(typeof period==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(period)&&date(period+'-01')&&period.slice(0,4)>='1900','Mês inválido.');return {kind,period,start:period+'-01',end:period+'-31'};}
 must(typeof period==='string'&&period&&date(period)&&period.slice(0,4)>='1900','Data inválida.');
 const d=new Date(period+'T00:00:00Z');if(kind==='weekly')must(d.getUTCDay()===1,'Selecione a segunda-feira da semana.');
 d.setUTCDate(d.getUTCDate()+(kind==='weekly'?6:0));
 return {kind,period,start:period,end:d.toISOString().slice(0,10)};
}
function planPriority(value){
 if(value==='')return '';
 must(typeof value==='string'&&/^\d{1,9}$/.test(value)&&Number(value)>0,'Prioridade deve ser um inteiro positivo ou ficar em branco.');
 return String(Number(value));
}
function planNormalize(row,scope,index){
 must(row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).length===10&&PLAN_FIELDS.every(k=>Object.prototype.hasOwnProperty.call(row,k)),'Linha '+index+': estrutura inválida.');
 const o={};for(const k of PLAN_FIELDS){const v=row[k];must(plain(v,k==='load'?200:120),'Linha '+index+': campo '+k+' inválido.');o[k]=v.trim();}
 if(scope.kind==='daily')must(o.date===''||o.date===scope.period,'Linha '+index+': data diária incompatível.');
 else must(o.date&&date(o.date)&&o.date>=scope.start&&o.date<=scope.end,'Linha '+index+': DATA fora do período escolhido.');
 if(scope.kind==='daily')o.date=scope.period;
 must(o.origin||o.transfer,'Linha '+index+': informe pelo menos um número de contêiner.');
 o.impamPriority=planPriority(o.impamPriority);o.generalPriority=planPriority(o.generalPriority);
 return o;
}
function planSheet(ss,create){
 let sheet=ss.getSheetByName(PLAN_TAB);if(!sheet&&create){sheet=ss.insertSheet(PLAN_TAB);sheet.getRange(1,1,1,PLAN_HEAD.length).setValues([PLAN_HEAD]);sheet.setFrozenRows(1);}
 if(sheet)must(eq(sheet.getRange(1,1,1,PLAN_HEAD.length).getValues()[0],PLAN_HEAD),'Cabeçalho de PROGRAMACAO incompatível. Não edite a aba diretamente.');
 return sheet;
}
function planRead(sheet,scope){
 if(!sheet||sheet.getLastRow()<2)return {meta:null,rows:[]};
 const key=scope.kind+':'+scope.period,keys=sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues();
 let index=-1;for(let i=keys.length-1;i>=0;i--)if(keys[i][0]===key){index=i+2;break;}
 if(index<0)return {meta:null,rows:[]};
 const head=sheet.getRange(index,1,1,3).getValues()[0],meta=JSON.parse(head[1]),n=Number(head[2]);
 must(Number.isInteger(n)&&n>=1&&n<=60&&meta.kind===scope.kind&&meta.period===scope.period,'Programação inconsistente.');
 const rows=sheet.getRange(index,4,1,n).getValues()[0].flatMap(x=>JSON.parse(x));
 must(rows.length===meta.count,'Programação incompleta.');return {meta,rows};
}
function planChunks(rows){
 const chunks=[];let current=[],length=2;
 for(const row of rows){const encoded=JSON.stringify(row);if(length+encoded.length+1>40000){chunks.push('['+current.join(',')+']');current=[];length=2;}current.push(encoded);length+=encoded.length+1;}
 if(current.length)chunks.push('['+current.join(',')+']');must(chunks.length>=1&&chunks.length<=60,'Arquivo muito grande.');return chunks;
}
function planAction(q,u,p){
 const scope=planPeriod(q.kind,q.period),ss=SpreadsheetApp.openById(p.getProperty('ATLAS_SHEET_ID'));
 if(q.action==='planRead')return {ok:true,...planRead(planSheet(ss,false),scope)};
 if(!canManageOperations(u))return {ok:false,code:'FORBIDDEN',message:'Perfil autorizado somente para consulta.'};
 must(Array.isArray(q.rows)&&q.rows.length>=1&&q.rows.length<=PLAN_MAX_ROWS,'Importe entre 1 e '+PLAN_MAX_ROWS+' linhas.');
 must(plain(q.filename,200)&&q.filename.trim(),'Nome de arquivo inválido.');
 const rows=q.rows.map((r,i)=>planNormalize(r,scope,i+2)),chunks=planChunks(rows);
 const sheet=planSheet(ss,true),previous=planRead(sheet,scope);
 if((q.previousId||'')!==(previous.meta?.id||''))return {ok:false,code:'CONFLICT',message:'A programação foi atualizada por outro usuário. Atualize e importe novamente.'};
 const meta={id:Utilities.getUuid(),kind:scope.kind,period:scope.period,filename:q.filename,importedAt:new Date().toISOString(),user:u.name+' ('+u.login+')',count:rows.length};
 const data=[scope.kind+':'+scope.period,JSON.stringify(meta),chunks.length,...chunks],index=sheet.getLastRow()+1;
 if(sheet.getMaxColumns()<data.length)sheet.insertColumnsAfter(sheet.getMaxColumns(),data.length-sheet.getMaxColumns());
 if(sheet.getMaxRows()<index)sheet.insertRowsAfter(sheet.getMaxRows(),index-sheet.getMaxRows());
 sheet.getRange(index,1,1,data.length).setValues([data]);SpreadsheetApp.flush();
 return {ok:true,meta,rows};
}
