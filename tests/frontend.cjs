// Executa o JavaScript real do site, sem inicializar a página ou acessar a rede.
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
const fields=new Map();
function field(id){
 const classes=new Set();
 return {id,children:[],removeAttribute(k){delete this[k]},addEventListener(){},value:'',hidden:false,dataset:{},style:{},setAttribute(k,v){this[k]=v},
  classList:{contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k);return !!v}},
  focus(){document.activeElement=this},showModal(){this.open=true},close(){this.open=false}};
}
const document={
 body:field('body'),fullscreenElement:null,
 getElementById(id){
  if(!fields.has(id))fields.set(id,field(id));
  return fields.get(id);
 },addEventListener(){},querySelectorAll(){return []}
};
const ui=Function('document','window',script.slice(0,script.indexOf("renderNav();$('nav').addEventListener"))+
 `return {joinHistory,journeyRows,journeyCSV,movementRows,movementCSV,movementDay,localStamp,operationQueue,
  dockEligible,canUnload,checkPlace,PLAN_PILES,y3piles,renderYard,availablePositions,
  Y3_LENGTH,Y3_WIDTH,PLAN_BOUNDS,planPoint,inspectYardPosition,planExpanded,exitPlanFullscreen,zoomPlan,document,
  visibleRequests,selectedReport,renderMovementReport,backupError,uiActions,csvCell,
  open(data,user={role:'Administrador'},taskId=null,connected=true){
   db=data;reportCache=null;remoteReady=connected;revision=db.events.length;currentUser=user;
   allocationMap=taskId?{id:taskId,login:user.login}:null;
  },
  openYard(taskId){
   const renderPage=renderAll;
   try{
    renderAll=renderYard;
    if(taskId)openAllocationMap(taskId);else uiActions.get('go-yard')();
   }finally{renderAll=renderPage}
  },
  input(id,text){$(id).value=text},element:$};`)(document,{scrollTo(){},matchMedia:()=>({matches:false})});
module.exports={ui,html,script};
