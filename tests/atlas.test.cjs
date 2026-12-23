const test=require('node:test'),assert=require('node:assert/strict');
const {createAtlas}=require('./apps-script.cjs');
const {ui,script,html}=require('./frontend.cjs');
const number='YMSU0000001';
const yard=(pos='')=>({loc:'Pátio',pos,dock:''}),door=(dock='5')=>({loc:'Doca',dock,pos:''}),exit={loc:'Saída',pos:'',dock:''};
function container(id=number,loc='Entrada'){return {id,type:'VIX',loc,pos:'',dock:'',cargo:[],cargoCategory:'',portDue:'',demDue:'',ref:''}}
function ok(r){assert.equal(r.ok,true,r.message);return r}
function entry(a,id=number){
 const res=ok(a.send('patio',{action:'Entrada com solicitação',to:yard(),ids:[id],cargo:[]},[container(id)]));
 return res.db.requests.find(r=>r.containerId===id).id;
}
function task(a,u,to,id=number){
 const r=ok(a.wf(u,{kind:'create',containerId:id,to,priority:'Normal',note:''}));
 return r.db.requests.find(x=>x.containerId===id).id;
}
function step(a,u,kind,id,extra={}){return ok(a.wf(u,{kind,id,...extra}))}
function move(a,id,pos='A-01-1'){step(a,'operador','start',id,{pos});return step(a,'operador','finish',id)}
function stored(){const a=createAtlas();move(a,entry(a));return a}
function toDoor(a,dock='5'){
 const id=task(a,'doca',door(dock));move(a,id);
 step(a,'patio','check',id);step(a,'doca','dockReceive',id);return id;
}
function back(a,pos='B-01-1'){
 const id=task(a,'doca',yard());step(a,'doca','dockExit',id);step(a,'doca','yardEntry',id);move(a,id,pos);
 return id;
}
function history(a){
 const base=ok(a.read()),events=[];
 while(events.length<base.revision){
  const p=ok(a.post('patio',{action:'history',revision:base.revision,offset:events.length}));
  assert.ok(p.events.length&&p.events.length<=250);events.push(...p.events);
 }
 return {...base.db,...ui.joinHistory(events,base.revision)};
}
function undo(a,rev){return a.send('admin',{action:'Estorno',command:{targetRevision:rev,reason:'Correção de teste'}})}
test('política CSP corresponde ao script real e aos comandos da página',()=>{
 assert.ok(html.includes("script-src 'sha256-"+require('node:crypto').createHash('sha256').update(script).digest('base64')+"'"));new Function(script);
 assert.doesNotMatch(html,/\son(?:click|change|input)=/i);
 for(const [,key] of html.matchAll(/data-ui-\w+="([^"]+)"/g))assert.ok(ui.uiActions.has(key),key);
 assert.match(html,/script-src 'sha256-/);
});
test('sem sessão, com senha provisória e com perfil de consulta, acessos são limitados',()=>{
 const a=createAtlas();
 assert.equal(a.code.doGet().version,'1.22');
 for(const action of ['read','history','commit','listUsers','planRead'])assert.equal(a.post('',{action}).code,'AUTH');
 assert.equal(a.post('operador',{action:'history'}).code,'FORBIDDEN');
 assert.equal(a.post('doca',{action:'history'}).code,'FORBIDDEN');
 assert.equal(a.post('patio',{action:'listUsers'}).code,'FORBIDDEN');
 a.sessions.pending=a.code.issueSession({login:'temp',active:true,mustChange:true,role:'Administrador'}).session;
 assert.equal(a.read('pending').code,'CHANGE_PASSWORD');
 assert.equal(a.post('patio',{action:'read',schema:15}).code,'VERSION');
 assert.equal(a.code.doPost({postData:{contents:'{'}}).message,'JSON inválido.');
 assert.equal(a.read().db.events.length,0);
});
test('logout invalida acesso e expiração por inatividade bloqueia a leitura',()=>{
 const a=createAtlas();ok(a.post('doca',{action:'logout'}));assert.equal(a.read('doca').code,'AUTH');
 const u=JSON.parse(a.props.ATLAS_USER_patio);u.lastSeen-=31*60000;
 a.props.ATLAS_USER_patio=JSON.stringify(u);assert.equal(a.read('patio').code,'AUTH');
});
test('saída exige operador, check do pátio e recebimento da doca, em ordem',()=>{
 const a=stored(),id=task(a,'doca',door()),user=a.read('patio').user;
 const before=a.read('operador'),list=before.db.requests;
 assert.equal(ui.operationQueue(list,before.user,false,r=>r.stage==='Operador')[0].id,id);
 assert.equal(ui.visibleRequests(list,user,true,'').length,0);
 assert.equal(a.wf('patio',{id,kind:'check'}).ok,false);
 assert.equal(a.wf('doca',{id,kind:'dockReceive'}).ok,false);
 assert.equal(a.wf('admin',{id,kind:'start'}).ok,false);
 step(a,'operador','start',id);
 assert.equal(a.wf('outro',{id,kind:'finish'}).ok,false);
 const res=step(a,'operador','finish',id);
 assert.equal(res.db.containers[0].loc,'Área de transferência');
 assert.equal(ui.visibleRequests(ok(a.read('patio')).db.requests,user,true,'')[0].stage,'Check Pátio');
 assert.equal(a.wf('doca',{id,kind:'check'}).ok,false);
 step(a,'patio','check',id);
 assert.equal(a.wf('patio',{id,kind:'dockReceive'}).ok,false);
 assert.equal(step(a,'doca','dockReceive',id).db.containers[0].loc,'Doca');
 assert.equal(a.code.verificarAtlas().pendentes,0);
});
test('retorno exige solicitação da doca e confirmação antes da armazenagem',()=>{
 const a=stored();toDoor(a);
 assert.equal(a.wf('patio',{kind:'create',containerId:number,to:yard(),priority:'Normal',note:''}).ok,false);
 const id=task(a,'doca',yard());
 assert.equal(a.wf('doca',{kind:'yardEntry',id}).ok,false);
 step(a,'doca','dockExit',id);
 assert.equal(a.wf('patio',{kind:'yardEntry',id}).ok,false);
 assert.equal(a.wf('operador',{kind:'start',id,pos:'A-03-1'}).ok,false);
 const res=step(a,'doca','yardEntry',id);
 assert.equal(res.db.requests[0].stage,'Operador');
 assert.equal(res.db.containers[0].loc,'Área de transferência');
 assert.equal(move(a,id,'A-03-1').db.containers[0].pos,'A-03-1');
 assert.equal(a.code.verificarAtlas().pendentes,0);
});
test('visita com duas idas à doca, retorno, saída definitiva e nova entrada',()=>{
 const a=stored();toDoor(a);back(a);toDoor(a,'6');back(a,'A-05-1');
 const id=task(a,'patio',exit);move(a,id);step(a,'patio','check',id);
 ok(a.send('patio',{action:'Movimentação',detail:'Saída → Entrada',ids:[number],cargo:[]},[container()]));
 move(a,task(a,'patio',yard()));
 const db=history(a);assert.equal(ui.backupError(db),'');
 const rows=ui.journeyRows(db.events),[newVisit,second,first]=rows;
 assert.equal(rows.length,3);assert.equal(first.dock,'5');assert.equal(second.dock,'6');
 assert.equal(first.trip,1);assert.equal(first.visit,1);assert.equal(second.trip,2);
 assert.equal(newVisit.visit,2);assert.equal(newVisit.trip,1);
 assert.ok(first.entry&&first.stored&&first.lifted&&first.yardOut&&first.arrived&&first.dockOut&&first.returned&&first.storedAgain);
 assert.ok(second.final&&second.finalPickup);assert.ok(!first.final&&!newVisit.final);
 assert.equal(ui.journeyCSV(rows).split('\r\n').length,4);
 assert.equal(a.sheets.get('MOVIMENTACOES').getLastRow(),1);
 assert.equal(a.sheets.get('CHEGADAS_DOCA').getLastRow(),3);
 assert.equal(a.sheets.get('SAIDAS_PATIO').getLastRow(),3);
 assert.equal(a.sheets.get('RETORNOS_PATIO').getLastRow(),3);
 assert.equal(a.sheets.get('SAIDAS_DEFINITIVAS').getLastRow(),2);
 assert.equal(a.code.verificarAtlas().revisoes,db.events.length);
});
test('estorno de recebimento volta à etapa anterior e retira horário do relatório',()=>{
 const a=stored(),id=toDoor(a),rev=a.read().revision;
 const r=ok(undo(a,rev));
 assert.equal(r.db.requests[0].stage,'Recebimento Doca');
 const db=history(a);assert.equal(db.events[1].reversedBy,rev+1);
 assert.equal(ui.journeyRows(db.events)[0].arrived,undefined);
 assert.equal(undo(a,rev).ok,false);step(a,'doca','dockReceive',id);a.code.verificarAtlas();
});
test('estorno da saída final ou da rearmazenagem não deixa transferência sem tarefa',()=>{
 const a=stored();toDoor(a);const rid=back(a);
 const restored=ok(undo(a,a.read().revision)).db;
 assert.equal(restored.requests[0].stage,'Operador');assert.equal(restored.requests[0].to.pos,'');
 move(a,rid);toDoor(a);const id=task(a,'doca',exit);
 step(a,'doca','dockExit',id);step(a,'doca','factoryExit',id);
 assert.equal(ok(undo(a,a.read().revision)).db.requests[0].stage,'Saída Fábrica');
 step(a,'doca','factoryExit',id);assert.ok(ui.journeyRows(history(a).events)[0].final);a.code.verificarAtlas();
});
test('reserva exclusiva, tarefa exclusiva, cancelamento e apoio de pilha',()=>{
 const a=createAtlas(),first=entry(a),second=entry(a,'YMSU0000002');
 assert.equal(a.wf('operador',{kind:'start',id:first,pos:'A-01-2'}).ok,false);
 step(a,'operador','start',first,{pos:'A-01-1'});
 assert.equal(a.wf('outro',{kind:'start',id:second,pos:'A-01-1'}).ok,false);
 assert.equal(a.wf('operador',{kind:'start',id:second,pos:'A-03-1'}).ok,false);
 const r=a.read('operador');assert.equal(ui.operationQueue(r.db.requests,r.user,false,()=>true).length,1);
 step(a,'operador','release',first);step(a,'patio','cancel',first);move(a,second);
 assert.equal(ui.journeyRows(history(a).events).find(x=>x.id===number).stored,undefined);
});
test('conflito por revisão, bloqueio da rota direta e proteção do responsável',()=>{
 const a=stored(),old=a.read().revision;
 const fake={action:'Movimentação',ids:[number],detail:'Direta',user:'Terceiro',cargo:[]};
 assert.equal(a.send('patio',fake,[{...container(),...door()}]).ok,false);
 assert.equal(a.send('operador',fake,[]).ok,false);
 task(a,'patio',door());
 assert.equal(a.send('patio',fake,[],old).code,'CONFLICT');
 assert.equal(a.post('admin',{action:'history',offset:0,revision:old}).code,'CONFLICT');
 assert.equal(history(a).events[0].login,'patio');
});
test('interrupção após anexar o evento recupera a gravação uma única vez',()=>{
 const a=stored();a.sheets.get('ATLAS_ESTADO').fail=true;
 const rev=a.read().revision;
 const failure=a.wf('patio',{kind:'create',containerId:number,to:door(),note:'',priority:'Normal'});
 assert.equal(failure.ok,false);assert.doesNotMatch(failure.message,/simulada/);
 const read=ok(a.read());assert.equal(read.revision,rev+1);assert.equal(read.db.requests.length,1);
 assert.equal(a.sheets.get('SOLICITACOES').getLastRow(),2);a.code.verificarAtlas();
});
test('interrupção antes da escrita não acrescenta revisão',()=>{
 const a=stored();a.sheets.get('ENTRADAS').fail=true;const old=a.read().revision;
 const r=a.send('patio',{action:'Cadastro',ids:['TEST'],detail:'Entrada',cargo:[]},[container('TEST')]);
 assert.equal(r.ok,false);assert.equal(a.read().revision,old);a.code.verificarAtlas();
});
test('leituras comuns não percorrem o histórico e revisão conhecida evita recarga',()=>{
 const a=stored(),sh=a.sheets.get('ARMAZENAGENS'),count=sh.reads;
 const r=a.read('operador');assert.equal(sh.reads,count);
 const same=ok(a.post('operador',{action:'read',knownRevision:r.revision}));
 assert.equal(same.unchanged,true);assert.ok(!same.db);
 assert.equal(a.post('patio',{action:'history',offset:-1,revision:r.revision}).ok,false);
});
test('migração repetível, mais de uma página, falha se houver revisão legada faltando',()=>{
 const legacy=Array.from({length:270},(_,i)=>[i+1,'','','','','',JSON.stringify({action:'Edição',time:'2026-12-10T05:00:00Z',ids:['LEGADO'],cargo:[],detail:'aa',user:'teste'}),'[]']);
 const a=createAtlas(legacy);
 assert.equal(a.code.verificarAtlas().revisoes,271);
 assert.equal(a.code.verificarAtlas().legado,270);assert.equal(history(a).events.length,271);
 assert.equal(a.sheets.get('MOVIMENTACOES').getLastRow(),271);
 a.sheets.get('MOVIMENTACOES').rows.push(legacy[0]);assert.equal(a.read().ok,false);
 assert.equal(createAtlas(legacy.slice(1)).read().ok,false);
});
test('programação mantém dados, controle por perfil e revisão independente',()=>{
 const a=stored(),rev=a.read().revision;
 const row={date:'2026-12-10',line:'1',impam:'1',model:'2',lot:'3',origin:number,transfer:'',load:'PARTS',impamPriority:'1',generalPriority:'1'};
 const q={action:'planImport',kind:'daily',period:row.date,rows:[row],filename:'teste.xlsx'};
 assert.equal(a.post('operador',q).code,'FORBIDDEN');ok(a.post('patio',q));
 assert.equal(a.post('patio',q).code,'CONFLICT');
 assert.equal(ok(a.post('doca',{...q,action:'planRead'})).rows[0].origin,number);
 assert.equal(a.read().revision,rev);
});
test('horário Manaus, intervalo com etapa intermediária, campo vazio e CSV seguro',()=>{
 const data=history(stored());
 data.events.forEach((e,i)=>e.time=i===0?'2026-12-12T04:30:00Z':'2026-12-11T03:30:00Z');
 ui.open(data);ui.input('movementView','cycle');ui.input('movementFrom','2026-12-12');ui.input('movementTo','2026-12-12');
 ui.input('movementContainer','ymsu-0000');
 const rows=ui.selectedReport().rows;assert.equal(rows.length,1);
 assert.equal(ui.localStamp(rows[0].entry),'10/12/2026 23:30:00');assert.ok(!rows[0].arrived);
 ui.renderMovementReport();assert.match(ui.element('movementReportTable').innerHTML,/YMSU0000001/);
 ui.input('movementFrom','2026-12-13');assert.ok(ui.selectedReport().invalid);
 assert.equal(ui.csvCell('=1+2'),'"\'=1+2"');assert.equal(ui.csvCell('a";b'),'"a"";b"');
});
test('diagnóstico reservado ao administrador, detecta desvio na tabela de eventos',()=>{
 const a=stored();
 assert.equal(a.post('patio',{action:'health'}).code,'FORBIDDEN');
 const h=ok(a.post('admin',{action:'health'}));
 assert.equal(h.conteineres,1);assert.equal(h.revisoes,4);assert.ok(h.celulasAlocadas>0);
 a.sheets.get('ENTRADAS').rows.pop();
 assert.equal(a.post('admin',{action:'health'}).ok,false);
});
test('a fila entrega observações apenas ao perfil responsável pela etapa',()=>{
 const a=stored();
 ok(a.wf('doca',{kind:'create',containerId:number,to:door(),priority:'Normal',note:'Somente da etapa'}));
 const operator=ok(a.read('operador')),yardUser=ok(a.read('patio'));
 assert.equal(operator.db.requests[0].note,'Somente da etapa');assert.ok(yardUser.db.requests[0].restricted);
 assert.equal(yardUser.db.requests[0].note,undefined);
 assert.equal(ui.visibleRequests(yardUser.db.requests,yardUser.user,true,'').length,0);
});
test('remoção acessória jamais vira saída para a doca',()=>{
 const a=stored(),id2='YMSU0000002';move(a,entry(a,id2),'A-01-2');
 const id=task(a,'doca',door());
 step(a,'operador','start',id);step(a,'operador','finish',id,{removals:[{id:id2,pos:'B-01-1'}]});
 step(a,'patio','check',id);step(a,'doca','dockReceive',id);
 const data=history(a),journeys=ui.journeyRows(data.events);
 assert.equal(journeys.length,2);assert.equal(journeys.find(x=>x.id===id2).status,'No pátio');
 assert.equal(journeys.filter(x=>x.arrived).length,1);
 const csv=ui.movementCSV(ui.movementRows(data.events),'YMSU0000002');
 assert.match(csv,/Remanejamento/);assert.doesNotMatch(csv,/Recebimento na doca confirmado/);
});
test('compatibilidade temporária com o diário da API 1.20',()=>{
 const a=stored();toDoor(a);back(a);
 const data=history(a),rows=ui.journeyRows(data.events);
 const legacy=data.events.map(({routes,...e})=>e);assert.deepEqual(ui.journeyRows(legacy),rows);
});
test('prioridade e FIFO não misturam fila com execução em andamento',()=>{
 const make=(id,priority,createdAt)=>({id,priority,createdAt,status:'Pendente',stage:'Operador'});
 const tasks=[make(1,'Normal','2026-01-01'),make(2,'Crítico','2026-01-03'),make(3,'Crítico','2026-01-02'),make(4,'Urgente','2026-01-02')];
 assert.deepEqual(ui.operationQueue(tasks,{role:'Operador'},false,()=>true).map(x=>x.id),[3,2,4,1]);
});
test('3.100 registros, expansão de abas, estado em partes e 13 páginas de histórico',()=>{
 const old=Array.from({length:3100},(_,i)=>{
  const id='ATLAS'+String(i%350).padStart(6,'0'),c={...container(id),ref:'Exemplo '+i};
  const ev={ids:[id],time:new Date(Date.UTC(2026,11,19,4,0,i)).toISOString(),action:i<350?'Cadastro':'Edição',detail:'Teste',user:'operador',cargo:[]};
  return [i+1,ev.time,ev.action,id,ev.detail,ev.user,JSON.stringify(ev),JSON.stringify([c])];
 });
 const a=createAtlas(old),info=a.code.verificarAtlas(),reading=ok(a.read('patio'));
 assert.equal(info.revisoes,3101);assert.equal(reading.db.containers.length,350);
 const data=history(a);
 assert.equal(Math.ceil(data.events.length/250),13);
 assert.equal(ui.journeyRows(data.events).length,350);assert.equal(a.read('patio').db.events.length,0);
 assert.ok(a.sheets.get('ATLAS_ESTADO').rows.length>2);
});
test('transbordo 3 para 4 movimenta a carga sem alterar o endereço dos dois contêineres',()=>{
 const a=createAtlas();
 const orig={...container('T_ORIG'),...door('3'),type:'Origem',cargoCategory:'PCB'};
 const vix={...container('T_VIX'),...door('4')};
 for(const c of [orig,vix])ok(a.send('doca',{ids:[c.id],action:'Cadastro',detail:'Entrada',cargo:[]},[c]));
 const transfer=ok(a.send('patio',{ids:[orig.id,vix.id],action:'Transbordo',detail:'transbordo',cargo:[]},[{...orig,cargoCategory:''},{...vix,cargoCategory:'PCB'}]));
 assert.equal(transfer.db.containers.find(c=>c.id===vix.id).cargoCategory,'PCB');
 assert.equal(a.code.verificarAtlas().porTabela.TRANSBORDOS,1);
 assert.equal(history(a).events[0].routes.length,0);
});
function unload(a,c,user='patio'){
 return a.send(user,{ids:[c.id],action:'Descarga',detail:'Descarga de teste',cargo:c.cargo},
  [{...c,cargo:[],cargoCategory:'',ref:c.type==='Origem'?c.ref:''}]);
}
test('cada doca recebe carga do pátio pelo operador, confirma a chegada e permite uma descarga',()=>{
 for(const d of ['1','2','3','4','5','6']){
  const a=createAtlas(),c={...container(),type:d==='4'?'Origem':'VIX',cargoCategory:'PCB',ref:'Teste '+d};
  const r=ok(a.send('patio',{action:'Entrada com solicitação',to:yard(),ids:[number],cargo:[]},[c]));
  const stored=move(a,r.db.requests[0].id).db.containers[0];
  ui.open(a.read().db);
  for(const type of ['Origem','VIX']){
   assert.equal(ui.dockEligible({...stored,type},d),true);
   assert.doesNotThrow(()=>ui.checkPlace('Doca','',d,c.id,type,[],c.cargoCategory));
  }
  assert.equal(ui.canUnload(stored),false);
  assert.equal(unload(a,stored).ok,false);
  toDoor(a,d);
  const arrived=ok(a.read()).db.containers[0];assert.equal(arrived.dock,d);
  ui.open(a.read().db);assert.equal(ui.canUnload(arrived),true);
  assert.equal(unload(a,arrived,'operador').ok,false);
  const res=ok(unload(a,arrived)),empty=res.db.containers[0];
  assert.deepEqual(empty,{...arrived,cargoCategory:'',ref:c.type==='Origem'?c.ref:''});
  assert.equal(ui.canUnload(empty),false);assert.equal(unload(a,empty).ok,false);
  assert.equal(a.code.verificarAtlas().porTabela.DESCARGAS,1);
  const e=history(a).events[0];assert.equal(e.action,'Descarga');assert.equal(e.cargoCategory,'PCB');
  assert.deepEqual(ok(undo(a,res.revision)).db.containers[0],arrived);
 }
});
test('descarga integral preserva a fábrica, os materiais no histórico e a proteção da solicitação ativa',()=>{
 const a=createAtlas(),cargo=[{code:'P1',desc:'Material',um:'UN',qty:4}];
 const factory={...container('FAB','Fábrica'),cargo},atDock={...container(),...door('4'),cargo};
 for(const c of [factory,atDock])ok(a.send('patio',{ids:[c.id],action:'Cadastro',detail:'Entrada',cargo},[c]));
 ui.open(a.read().db);
 assert.equal(ui.canUnload(factory),true);ok(unload(a,factory));
 assert.deepEqual(history(a).events[0].cargo,cargo);
 assert.equal(ui.canUnload(atDock),true);
 assert.equal(ui.canUnload({...atDock,dock:'7'}),false);
 task(a,'doca',yard());ui.open(a.read().db);
 assert.equal(ui.canUnload(atDock),false);assert.equal(unload(a,atDock).ok,false);
 assert.equal(a.code.verificarAtlas().porTabela.DESCARGAS,1);
});
test('admitir carga nas docas 3 e 4 mantém as condições de transbordo e de entrada de vazios',()=>{
 const a=createAtlas(),vix={...container('VIX3'),...door('3')},orig={...container('ORIG4'),...door('4'),type:'Origem'};
 const register=c=>a.send('doca',{ids:[c.id],action:'Cadastro',detail:'Entrada',cargo:[]},[c]);
 ui.open(a.read().db);
 for(const c of [vix,orig]){
  assert.equal(register(c).ok,false);
  assert.equal(ui.dockEligible({...c,...yard('A-01-1')},c.dock),false);
  assert.throws(()=>ui.checkPlace('Doca','',c.dock,c.id,c.type,[]));
 }
 ok(register({...vix,cargoCategory:'PCB'}));
 const receiver={...container('VIX4'),...door('4')};ok(register(receiver));
 assert.equal(a.send('patio',{ids:[vix.id,receiver.id],action:'Transbordo',detail:'Teste',cargo:[]},[vix,{...receiver,cargoCategory:'PCB'}]).ok,false);
 assert.equal(a.read().db.containers.find(c=>c.id===receiver.id).cargoCategory,'');
});
function mapButtons(filters={}){
 for(const key of ['level','block','yardStatus','yardCargo','yardType'])ui.input(key,filters[key]||'');
 ui.renderYard();
 return new Map([...ui.element('map').innerHTML.matchAll(/<button [^>]*data-pos="([^"]+)"[^>]*>/g)].map(m=>[m[1],m[0]]));
}
test('abrir o mapa e limpar filtros mostram apenas o nível 1, sem desfazer escolhas durante a consulta',()=>{
 ui.open(stored().read().db);
 const levels=()=>Array.from(ui.element('map').innerHTML.matchAll(/data-level="(\d)"/g),m=>m[1]);
 ui.input('level','');ui.openYard();
 assert.equal(ui.element('level').value,'1');assert.deepEqual(levels(),['1']);
 ui.uiActions.get('findFreeSlots')();assert.deepEqual(levels(),['1']);
 ui.input('level','2');ui.renderYard();ui.uiActions.get('findFreeSlots')();
 assert.deepEqual(levels(),['2']);assert.equal(ui.element('yardStatus').value,'free');
 ui.uiActions.get('resetYardFilters')();assert.deepEqual(levels(),['1']);
 ui.input('level','');ui.renderYard();assert.deepEqual(levels(),['1','2','3','4','5']);
 ui.input('level','5');ui.renderYard();assert.deepEqual(levels(),['5']);
 ui.openYard();assert.deepEqual(levels(),['1']);
});
test('operador começa pelo nível 1 mesmo com todas as bases ocupadas',()=>{
 const a=createAtlas(),taskId=entry(a),{db,user}=a.read('operador');
 for(const {address} of ui.PLAN_PILES)db.containers.push({...container('TESTE-'+address),...yard(address+'-1')});
 ui.open(db,user);ui.input('level','4');ui.input('block','B');ui.openYard(taskId);
 assert.equal(ui.element('level').value,'1');assert.equal(ui.element('block').value,'');
 assert.match(ui.element('allocationHint').textContent,/Selecione o nível 2/);
 assert.doesNotMatch(ui.element('map').innerHTML,/data-level="[2345]"|allocation-eligible/);
 ui.input('level','2');ui.renderYard();
 assert.equal(ui.element('map').innerHTML.match(/allocation-eligible/g).length,77);
 assert.equal(ui.element('level').value,'2');
});
test('planta tem 77 pilhas, cinco níveis e a mesma orientação de setores da vista superior',()=>{
 const piles=ui.PLAN_PILES;
 assert.equal(piles.length,77);
 assert.equal(new Set(piles.map(p=>p.address)).size,77);
 assert.deepEqual(piles,ui.y3piles());
 const p=id=>piles.find(x=>x.address===id);
 assert.ok(p('A-01').x<p('A-02').x&&p('A-02').x<p('A-03').x);
 assert.ok(p('A-03').z>p('A-31').z);
 assert.ok(p('B-01').z>p('B-07').z&&p('B-01').z<p('B-29').z);
 assert.ok(p('C-01').x===p('C-04').x&&p('C-04').z<p('C-05').z&&p('C-05').angle<0);
 ui.open(createAtlas().read().db);
 const all=mapButtons();assert.equal(all.size,385);
 assert.equal(ui.element('map').innerHTML.match(/class="yard-level"/g).length,5);
 for(const pile of piles)for(let level=1;level<=5;level++){
  const id=pile.address+'-'+level;assert.ok(all.has(id),id);
  assert.match(all.get(id),level===1?/data-action="slot"/:/data-action="blocked-slot"/);
 }
 assert.equal(ui.element('yardDocks').innerHTML.match(/class="dock yarddock/g).length,6);
 assert.equal(mapButtons({block:'C',level:'1'}).size,5);
 assert.equal(mapButtons({level:'1',yardStatus:'blocked'}).size,0);
});
test('mapa de alocação só ativa destinos válidos e preserva as coordenadas ao filtrar',()=>{
 const a=stored(),resId=entry(a,'RESERVA');step(a,'outro','start',resId,{pos:'C-05-1'});
 const id=entry(a,'CARGA'),{user,db}=a.read('operador');
 ui.open(db,user,id);const all=mapButtons();
 assert.equal(ui.element('yardDockPanel').hidden,true);
 const enabled=[...all].filter(([,s])=>s.includes('data-action="allocation-slot"')&&!s.includes(' disabled')).map(([p])=>p);
 assert.deepEqual(enabled.sort(),ui.availablePositions('CARGA').sort());
 for(const [pos,button] of all){
  const action=pos==='A-01-1'?'yard-detail':'allocation-slot';
  assert.ok(button.includes('data-action="'+action+'" data-id="'+pos+'"'));
 }
 assert.doesNotMatch(all.get('A-01-1'),/ disabled|allocation-eligible/);
 assert.match(all.get('A-01-2'),/allocation-eligible/);
 const before=JSON.stringify(db);
 ui.inspectYardPosition('A-01-1');
 assert.equal(ui.element('detailTitle').textContent,number);
 assert.equal(JSON.stringify(db),before);
 ui.element('detailDialog').close();
 assert.match(all.get('A-01-3'),/ disabled/);assert.match(all.get('C-05-1'),/hold.* disabled/);
 const free=mapButtons({block:'A',yardStatus:'free'});
 assert.equal(free.size,37);assert.equal(free.get('A-01-2'),all.get('A-01-2'));
 assert.equal(mapButtons({yardStatus:'reserved'}).size,1);
 ui.open(db,user,id,false);assert.ok([...mapButtons().values()].every(s=>s.includes(' disabled')));
 ui.open(db);assert.match(mapButtons({yardStatus:'occupied'}).get('A-01-1'),/data-action="yard-detail"/);
 assert.match(mapButtons({yardStatus:'reserved'}).get('C-05-1'),/data-action="reserved"/);
 step(a,'operador','start',id,{pos:'A-01-2'});
 assert.equal(step(a,'operador','finish',id).db.containers.find(c=>c.id==='CARGA').pos,'A-01-2');
});
test('planta só revela a numeração após consulta e preserva as cores dos três tipos',()=>{
 const data=createAtlas().read().db;
 data.types.push({name:'Operador Logístico',role:'Outro'});
 const samples=[['VIX','vix','A-01-1'],['Origem','origin','B-15-1'],['Operador Logístico','other','C-04-1']];
 data.containers=samples.map(([type,_,pos],i)=>({...container('YMSU888888'+i),type,...yard(pos)}));
 ui.open(data);
 const buttons=mapButtons({level:'1'});
 for(const [i,[type,color,pos]] of samples.entries()){
  const c=data.containers[i],map=ui.element('map').innerHTML;
  assert.ok(!map.includes(c.id));
  assert.ok(buttons.get(pos).includes('class="yard-cell '+color+'"'));
  assert.ok(buttons.get(pos).includes('Ocupada · '+type));
  assert.ok(map.includes(buttons.get(pos)+pos+'</button>'));
  ui.inspectYardPosition(pos);
  assert.ok(ui.element('detailDialog').open);
  assert.equal(ui.element('detailTitle').textContent,c.id);
  ui.element('detailDialog').close();
 }
});
test('todas as pilhas têm o centro, ângulo e dimensões do 3D, inclusive no zoom para toque',()=>{
 ui.open(createAtlas().read().db);
 const buttons=mapButtons({level:'1'}),[x0,z0,w,h]=ui.PLAN_BOUNDS;
 const zoom=Number(html.match(/#map\.enlarged \.yard-level\{min-width:max\((\d+)px/)[1]);
 const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' ≠ '+b);
 for(const p of ui.y3piles()){
  const parts=buttons.get(p.address+'-1').match(/left:([.\d]+)%;top:([.\d]+)%;width:([.\d]+)%;height:([.\d]+)%;.*rotate\(([-.\d]+)rad\)/);
  const [,x,z,length,width,angle]=parts.map(Number);
  near(x*w/100+x0,p.x);near(z*h/100+z0,p.z);
  near(length*w/100,ui.Y3_LENGTH);near(width*h/100,ui.Y3_WIDTH);
  near(angle,p.angle);
  assert.ok(zoom*width/100*h/w>=44);
 }
 assert.doesNotMatch(ui.element('map').innerHTML,/ÁREA DE MANOBRA|road-name/);
});
test('ícone integrado à planta abre e fecha tela cheia com e sem suporte nativo',async()=>{
 const stage=ui.element('yardPlanStage'),b=ui.element('yardFull');
 const toggle=ui.uiActions.get('togglePlanFullscreen');
 ui.open(createAtlas().read().db);
 ui.element('yard3d').hidden=true;ui.element('yard').hidden=false;
 assert.match(html,/<div id="yardPlanStage"[\s\S]*?id="yardFull" data-ui-click="togglePlanFullscreen"[^>]*>\s*<svg/);
 for(const mode of ['ausente','negado','nativo']){
  stage.requestFullscreen=mode==='ausente'?undefined:async()=>{
   if(mode==='negado')throw Error('API indisponível');
   ui.document.fullscreenElement=stage;
  };
  ui.document.exitFullscreen=async()=>{ui.document.fullscreenElement=null};
  await toggle();
  assert.equal(ui.document.fullscreenElement,mode==='nativo'?stage:null);
  assert.ok(ui.planExpanded());assert.equal(b['aria-pressed'],'true');
  assert.ok(ui.document.body.classList.contains('plan-immersive'));
  await toggle();
  assert.equal(ui.document.fullscreenElement,null);
  assert.ok(!ui.planExpanded());assert.equal(b['aria-pressed'],'false');
  assert.ok(!ui.document.body.classList.contains('plan-immersive'));
 }
});
test('a miniatura leva às 77 pilhas em telas estreitas e conserva o setor na troca de nível',()=>{
 ui.open(createAtlas().read().db);
 const map=ui.element('map'),[,,w,h]=ui.PLAN_BOUNDS;
 const expanded=()=>map.classList.contains('enlarged');
 const width=()=>expanded()?3040:1100;
 const nodes=ui.PLAN_PILES.map(p=>({dataset:{pos:p.address+'-1'}}));
 const floor={
  querySelectorAll(){return nodes},
  getBoundingClientRect(){return {left:-map.scrollLeft,top:-map.scrollTop,width:width(),height:width()*h/w}}
 };
 const visible=p=>{
  const {x,y}=ui.planPoint(p),cx=x*width()-map.scrollLeft,cy=y*width()*h/w-map.scrollTop;
  assert.ok(cx>=22&&cy>=22&&cx<=map.clientWidth-22&&cy<=map.clientHeight-22,p.address);
 };
 let left=0,top=0;
 Object.defineProperties(map,{
  scrollWidth:{get:width},
  scrollLeft:{get:()=>left,set:x=>{left=Math.max(0,Math.min(width()-map.clientWidth,x))}},
  scrollTop:{get:()=>top,set:y=>{top=Math.max(0,Math.min(width()*h/w-map.clientHeight,y))}}
 });
 map.getBoundingClientRect=()=>({left:0,top:0});
 map.querySelectorAll=()=>[floor];map.querySelector=()=>floor;
 for(const [vw,vh] of [[264,380],[390,550],[780,250]]){
  map.clientWidth=vw;map.clientHeight=vh;
  mapButtons({level:'1'});
  for(const p of ui.PLAN_PILES){
   ui.zoomPlan(ui.planPoint(p));assert.ok(expanded());visible(p);
  }
  const b=ui.PLAN_PILES.find(p=>p.address==='B-24');
  ui.zoomPlan(ui.planPoint(b));mapButtons({level:'2'});visible(b);
  assert.ok(!ui.element('yardNavigator').hidden);
  ui.zoomPlan();assert.ok(!expanded());
 }
 map.clientWidth=0;
});
