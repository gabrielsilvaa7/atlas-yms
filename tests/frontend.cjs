// Executa o JavaScript real do site, sem inicializar a página ou acessar a rede.
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
const fields=new Map();
const document={
 getElementById(id){
  if(!fields.has(id))fields.set(id,{id,addEventListener(){},value:'',hidden:false});
  return fields.get(id);
 },addEventListener(){},querySelectorAll(){return []}
};
const ui=Function('document','window',script.slice(0,script.indexOf("renderNav();$('nav').addEventListener"))+
 `return {joinHistory,journeyRows,journeyCSV,movementRows,movementCSV,movementDay,localStamp,operationQueue,
  dockEligible,canUnload,checkPlace,PLAN_PILES,y3piles,renderYard,availablePositions,
  visibleRequests,selectedReport,renderMovementReport,backupError,uiActions,csvCell,
  open(data,user={role:'Administrador'},taskId=null,connected=true){
   db=data;reportCache=null;remoteReady=connected;revision=db.events.length;currentUser=user;
   allocationMap=taskId?{id:taskId,login:user.login}:null;
  },
  input(id,text){$(id).value=text},element:$};`)(document,{matchMedia:()=>({matches:false})});
module.exports={ui,html,script};
