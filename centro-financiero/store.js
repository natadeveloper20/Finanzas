/* Persistencia. Cambiar de base de datos = reemplazar solo este archivo. */
(function(){
const C=Core,LS='finanzas.v1';
const raw={};             // bucket -> {items:{id:registro|null}}
let col=null,mode='cargando',queue=Promise.resolve(),onChange=()=>{},pending=0;
const MONTHLY=['ingresos','gastos','transf','aportes','log'];
const bucketOf=(k,r)=>MONTHLY.includes(k)?k+'~'+r.fecha.slice(0,7):k;

function rebuild(){
  C.KINDS.forEach(k=>C.D[k].length=0);
  for(const[b,doc]of Object.entries(raw)){
    const k=b.split('~')[0];if(!C.D[k])continue;
    for(const r of Object.values(doc.items||{}))if(r)C.D[k].push(r);
  }
}
function persist(bucket,patch){
  if(mode==='local'){try{localStorage.setItem(LS,JSON.stringify(raw))}catch(e){Store.onError('No se pudo guardar en este navegador.')}return}
  const full=JSON.parse(JSON.stringify(raw[bucket])),isNew=patch===null;
  pending++;
  queue=queue.then(async()=>{
    const ref=col.doc(bucket);
    try{ if(isNew)await ref.set(full); else await ref.update({items:patch}); }
    catch(e){
      try{await new Promise(r=>setTimeout(r,900));await ref.set(JSON.parse(JSON.stringify(raw[bucket])))}
      catch(e2){Store.onError('No se guardó el último cambio ('+(e2.code||'error')+'). Hacé una copia de seguridad y volvé a intentar.')}
    }
    pending--;
  });
}
function write(bucket,id,val){
  const isNew=!raw[bucket];
  if(isNew)raw[bucket]={items:{}};
  raw[bucket].items[id]=val;
  persist(bucket,isNew?null:{[id]:val});
}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function logIt(accion,k,detalle){
  if(k==='log')return;
  const r={id:uid(),fecha:C.today(),hora:new Date().toISOString(),accion,tipo:k,detalle:String(detalle||'').slice(0,160)};
  write(bucketOf('log',r),r.id,r);
  const b=raw[bucketOf('log',r)],keys=Object.keys(b.items).filter(x=>b.items[x]);
  if(keys.length>250){keys.sort().slice(0,keys.length-250).forEach(x=>delete b.items[x]);persist(bucketOf('log',r),null)}
}
const label=r=>r.concepto||r.nombre||r.titulo||r.categoria||r.tipo||r.id;
const Store={
  onError:()=>{},uid,
  get mode(){return mode},
  find(k,id){return C.D[k].find(r=>r.id===id)},
  save(k,rec,note){
    const r=Object.assign({},rec);if(!r.id)r.id=uid();
    const old=this.find(k,r.id);
    if(old){const ob=bucketOf(k,old);if(ob!==bucketOf(k,r))write(ob,r.id,null)}
    write(bucketOf(k,r),r.id,r);
    if(k!=='ajustes'){
      let d=label(r)+(r.monto!=null?' · '+r.monto:'');
      if(old&&old.monto!=null&&old.monto!==r.monto)d=label(r)+' · importe '+old.monto+' → '+r.monto;
      logIt(note||(old?'Modificado':'Creado'),k,d);
    }
    rebuild();onChange();return r;
  },
  remove(k,id){
    const r=this.find(k,id);if(!r)return;
    write(bucketOf(k,r),id,null);logIt('Eliminado',k,label(r)+(r.monto!=null?' · '+r.monto:''));
    rebuild();onChange();
  },
  backup(){
    const data={};C.KINDS.forEach(k=>data[k]=C.D[k]);
    return JSON.stringify({app:'finanzas',version:1,creado:new Date().toISOString(),data},null,1);
  },
  restore(text,replace){
    const j=JSON.parse(text);
    if(j.app!=='finanzas'||!j.data)throw new Error('El archivo no es una copia de seguridad de esta app.');
    const ok=r=>r&&typeof r==='object'&&typeof r.id==='string'&&r.id.length>0&&r.id.length<120&&!['__proto__','constructor','prototype'].includes(r.id);
    for(const k of C.KINDS){const l=j.data[k]||[];if(!Array.isArray(l)||!l.every(ok))throw new Error('Datos inválidos en "'+k+'".');
      if(MONTHLY.includes(k)&&!l.every(r=>C.validDate(r.fecha)))throw new Error('Hay fechas inválidas en "'+k+'".')}
    const touched=new Set();
    if(replace)for(const b in raw){if(b.startsWith('log~'))continue;for(const id in raw[b].items){raw[b].items[id]=null;touched.add(b)}}
    let n=0;
    for(const k of C.KINDS)for(const r of j.data[k]||[]){
      const b=bucketOf(k,r);
      if(!replace){const old=this.find(k,r.id);if(old)continue}
      (raw[b]||(raw[b]={items:{}})).items[r.id]=r;touched.add(b);n++;
    }
    touched.forEach(b=>persist(b,null));logIt('Restaurado','copia',n+' registros');rebuild();onChange();return n;
  },
  wipe(){for(const b in raw){const d={items:{}};raw[b]=d;persist(b,null)}rebuild();onChange()},
  async init(changed,status){
    onChange=changed;
    let db=null,uidU=null;
    if(window.claude&&claude.use){
      const lim=p=>Promise.race([p,new Promise(r=>setTimeout(()=>r(null),12000))]);
      try{db=await lim(claude.use("db"));const u=await lim(claude.use("user"));uidU=u&&await u.id()}catch(e){}
      if(!db||!uidU){mode='sin-acceso';status();return}
    }
    if(!db){
      mode='local';try{Object.assign(raw,JSON.parse(localStorage.getItem(LS)||'{}'))}catch(e){}
      rebuild();status();onChange();return;
    }
    col=db.collection('data/users/'+uidU);
    const timer=setTimeout(()=>{if(mode==='cargando'){mode='lento';status()}},12000);
    let last='';
    col.onSnapshot(s=>{
      const cached=s.metadata.fromCache;
      if(mode!=='nube'&&cached&&s.empty)return;      // no asumir "vacío" sin confirmación
      if(mode!=='nube'&&cached)return;
      clearTimeout(timer);
      const first=mode!=='nube';mode='nube';
      if((s.metadata.hasPendingWrites||pending)&&!first)return;
      const next={};s.docs.forEach(d=>next[d.id]=JSON.parse(JSON.stringify(d.data())));
      const sig=JSON.stringify(next);if(sig===last&&!first)return;last=sig;
      Object.keys(raw).forEach(k=>delete raw[k]);Object.assign(raw,next);
      rebuild();status();onChange();
    },e=>{mode='sin-acceso';status()});
  }
};
window.Store=Store;
})();
