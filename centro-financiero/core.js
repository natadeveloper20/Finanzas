/* Motor de datos y cálculos. No toca el DOM: se puede probar en Node. */
(function(g){
const KINDS=['cuentas','ingresos','gastos','transf','aportes','presup','objetivos','inversiones','eventos','compras','cambios','ajustes','log'];
const CAT_G=['Alimentación','Transporte','Vivienda','Servicios','Educación','Salud','Iglesia y donaciones','Entretenimiento','Compras personales','Suscripciones','Otros'];
const CAT_I=['Sueldo','Honorarios','Ventas','Rentas','Intereses y dividendos','Regalos','Otros'];
const INSTR=['Dólares','Plazo fijo','Fondo común de inversión','Bono','Obligación negociable','Acción','CEDEAR','ETF','Criptomoneda'];
const TC=['MEP','Oficial','CCL','Blue','Cripto','Personalizado'];
const D={};KINDS.forEach(k=>D[k]=[]);
const C={D,KINDS,CAT_G,CAT_I,INSTR,TC};

const pad=n=>String(n).padStart(2,'0');
C.iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
C.today=()=>C.iso(new Date());
C.ym=s=>s.slice(0,7);
C.addM=(m,n)=>{let[y,mo]=m.split('-').map(Number);const d=new Date(y,mo-1+n,1);return d.getFullYear()+'-'+pad(d.getMonth()+1)};
C.lastDay=m=>{const[y,mo]=m.split('-').map(Number);return m+'-'+pad(new Date(y,mo,0).getDate())};
C.dayIn=(m,day)=>m+'-'+pad(Math.min(day,+C.lastDay(m).slice(8)));
C.addDays=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return C.iso(d)};
C.validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='2000-01-01'&&s<='2100-12-31'&&C.iso(new Date(s+'T12:00'))===s;
C.sum=(a,f)=>a.reduce((t,x)=>t+(f(x)||0),0);

C.cfg=()=>Object.assign({moneda:'ARS',tc:'MEP',tema:'auto'},D.ajustes.find(a=>a.id==='main')||{});

/* --- Tipo de cambio: ARS por 1 USD, el último cargado hasta la fecha --- */
C.rate=(date=C.today(),tipo=C.cfg().tc)=>{
  const l=D.cambios.filter(r=>r.tipo===tipo).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  if(!l.length)return null;
  let r=l[0];for(const x of l){if(x.fecha<=date)r=x;else break}
  return r;
};
C.missingRate=false;
C.conv=(v,from,date,to=C.cfg().moneda)=>{
  if(!v)return 0;if(from===to)return v;
  const r=C.rate(date);if(!r){C.missingRate=true;return 0}
  return from==='USD'?v*r.valor:v/r.valor;
};

/* --- Cuentas --- */
C.cuenta=id=>D.cuentas.find(c=>c.id===id);
C.mon=x=>(C.cuenta(x.cuentaId)||{}).moneda||x.moneda||'ARS';
C.balance=(c,d=C.today())=>{
  if(d<c.fecha)return 0;
  const ok=(id,f)=>id===c.id&&f>=c.fecha&&f<=d;
  let v=+c.saldo;
  v+=C.sum(D.ingresos,x=>x.estado==='recibido'&&ok(x.cuentaId,x.fecha)?x.monto:0);
  v-=C.sum(D.gastos,x=>x.estado==='pagado'&&ok(x.cuentaId,x.fecha)?x.monto:0);
  v-=C.sum(D.aportes,x=>ok(x.cuentaId,x.fecha)?x.monto:0);
  v-=C.sum(D.transf,x=>ok(x.origen,x.fecha)?x.monto:0);
  v+=C.sum(D.transf,x=>ok(x.destino,x.fecha)?x.recibido:0);
  for(const i of D.inversiones){
    if(ok(i.cuentaId,i.fechaCompra))v-=C.capital(i);
    if(i.cierre&&ok(i.cierre.cuentaId,i.cierre.fecha))v+=i.cierre.monto;
  }
  return v;
};

/* --- Objetivos --- */
C.ahorrado=(o,d=C.today())=>((o.inicialFecha||'2000-01-01')<=d?+o.inicial||0:0)+C.sum(D.aportes,a=>a.objetivoId===o.id&&a.fecha<=d?a.monto:0);
C.mesesHasta=(fecha,desde=C.today())=>{const[a,b]=[desde,fecha].map(s=>s.split('-').map(Number));return Math.max(0,(b[0]-a[0])*12+b[1]-a[1])};
C.necesarioMensual=o=>{const falta=Math.max(0,o.meta-C.ahorrado(o));return falta/Math.max(1,C.mesesHasta(o.fecha))};

/* --- Inversiones --- */
C.capital=i=>i.cantidad*i.precio/(i.cada||1)+(+i.comision||0);
C.quote=(i,d=C.today())=>{
  const k=Object.keys(i.cot||{}).filter(f=>i.cot[f]&&f<=d&&f>=i.fechaCompra).sort().pop();
  return k?{fecha:k,p:i.cot[k].p,fuente:i.cot[k].fuente}:null;
};
C.abierta=(i,d=C.today())=>d>=i.fechaCompra&&!(i.cierre&&i.cierre.fecha<=d);
C.valor=(i,d=C.today())=>{
  if(!C.abierta(i,d))return 0;
  const q=C.quote(i,d);return q?i.cantidad*q.p/(i.cada||1):C.capital(i);
};
C.rend=i=>{
  const cap=C.capital(i),cerr=i.cierre&&i.cierre.fecha<=C.today();
  const val=cerr?i.cierre.monto:C.valor(i),q=C.quote(i);
  const g=cerr||q?val-cap:null;
  return{cap,val,g,pct:g===null||!cap?null:g/cap*100,q,cerr};
};
C.portafolio=()=>{
  const l=D.inversiones.filter(i=>C.abierta(i)),t=C.today();
  const cap=C.sum(l,i=>C.conv(C.capital(i),i.moneda,t));
  const val=C.sum(l,i=>C.conv(C.valor(i),i.moneda,t));
  const con=l.filter(i=>C.quote(i));
  const capQ=C.sum(con,i=>C.conv(C.capital(i),i.moneda,t));
  const g=C.sum(con,i=>C.conv(C.valor(i)-C.capital(i),i.moneda,t));
  return{cap,val,g,pct:capQ?g/capQ*100:null,sinCot:l.length-con.length,n:l.length};
};

/* --- Resúmenes: todo sale de las mismas funciones --- */
C.patrimonio=(d=C.today())=>{
  const disp=C.sum(D.cuentas,c=>C.conv(C.balance(c,d),c.moneda,d));
  const aho=C.sum(D.objetivos,o=>C.conv(C.ahorrado(o,d),o.moneda,d));
  const inv=C.sum(D.inversiones,i=>C.conv(C.valor(i,d),i.moneda,d));
  return{disp,aho,inv,total:disp+aho+inv};
};
C.totMov=(lista,desde,hasta,estado)=>C.sum(lista,x=>x.estado===estado&&x.fecha>=desde&&x.fecha<=hasta?C.conv(x.monto,C.mon(x),x.fecha):0);
C.periodo=(desde,hasta)=>{
  const ing=C.totMov(D.ingresos,desde,hasta,'recibido'),gas=C.totMov(D.gastos,desde,hasta,'pagado');
  return{ing,gas,neto:ing-gas,tasa:ing?(ing-gas)/ing*100:null};
};
C.mes=m=>C.periodo(m+'-01',C.lastDay(m));
C.porCategoria=(lista,desde,hasta,estado)=>{
  const r={};lista.forEach(x=>{if(x.estado===estado&&x.fecha>=desde&&x.fecha<=hasta)r[x.categoria]=(r[x.categoria]||0)+C.conv(x.monto,C.mon(x),x.fecha)});
  return Object.entries(r).sort((a,b)=>b[1]-a[1]);
};
C.presupuesto=m=>D.presup.filter(p=>p.mes===m).map(p=>{
  const gastado=C.sum(D.gastos,x=>x.categoria===p.categoria&&x.estado==='pagado'&&C.ym(x.fecha)===m?C.conv(x.monto,C.mon(x),x.fecha,p.moneda):0);
  const pct=p.monto?gastado/p.monto*100:0;
  return{...p,gastado,resta:p.monto-gastado,pct,nivel:pct>100?'bad':pct>=80?'warn':'ok'};
});

/* --- Calendario: pendientes, recurrentes proyectados, eventos, vencimientos --- */
C.per=x=>x.periodo||C.ym(x.fecha);
C.series=lista=>{
  const s={};lista.filter(x=>x.serie).sort((a,b)=>C.per(a).localeCompare(C.per(b))).forEach(x=>s[x.serie]=x);
  return Object.values(s).filter(x=>x.recurrente);
};
C.agenda=(desde,hasta)=>{
  const out=[],add=o=>{if(o.fecha>=desde&&o.fecha<=hasta)out.push(o)};
  for(const[k,est,tipo]of[['ingresos','pendiente','Cobro'],['gastos','pendiente','Pago pendiente']]){
    D[k].forEach(x=>{if(x.estado===est)add({fecha:x.fecha,titulo:x.concepto,tipo,monto:x.monto,moneda:C.mon(x),ref:x.id,kind:k})});
    for(const s of C.series(D[k])){
      for(let m=C.addM(C.per(s),1),n=0;m<=C.ym(hasta)&&n<120;m=C.addM(m,1),n++){
        if(D[k].some(x=>x.serie===s.serie&&C.per(x)===m))continue;
        add({fecha:C.dayIn(m,s.dia||+s.fecha.slice(8)),titulo:s.concepto,tipo:k==='ingresos'?'Cobro previsto':s.categoria==='Suscripciones'?'Suscripción':'Pago recurrente',monto:s.monto,moneda:C.mon(s),serie:s.serie,kind:k,virtual:true});
      }
    }
  }
  for(const e of D.eventos){
    const day=+e.fecha.slice(8);
    const max=+e.cuotas||(e.repite==='no'?1:240),step=+e.cuotas?1:e.repite==='mensual'?1:e.repite==='anual'?12:0;
    for(let n=0;n<max;n++){
      const f=n?C.dayIn(C.addM(C.ym(e.fecha),n*step),day):e.fecha;
      if(f>hasta||(n&&!step))break;
      if(!(e.hechos||{})[f])add({fecha:f,titulo:e.titulo+(+e.cuotas?` (cuota ${n+1}/${e.cuotas})`:''),tipo:e.tipo,monto:e.monto,moneda:e.moneda,ref:e.id,kind:'eventos',aviso:e.aviso});
    }
  }
  D.inversiones.forEach(i=>{if(i.vence&&!i.cierre)add({fecha:i.vence,titulo:i.nombre,tipo:'Vence inversión',ref:i.id,kind:'inversiones'})});
  D.objetivos.forEach(o=>{if(o.meta>C.ahorrado(o))add({fecha:o.fecha,titulo:o.nombre,tipo:'Fecha de objetivo',ref:o.id,kind:'objetivos'})});
  return out.sort((a,b)=>a.fecha.localeCompare(b.fecha));
};
C.alertas=()=>{
  const t=C.today();
  return C.agenda(C.addDays(t,-60),C.addDays(t,30)).filter(e=>!e.virtual||e.fecha>=C.addDays(t,-31)).filter(e=>e.fecha<=C.addDays(t,e.aviso===0?0:+e.aviso||5));
};

/* --- Planificación y simuladores --- */
C.base=()=>{
  const m=C.ym(C.today()),prev=[1,2,3].map(n=>C.addM(m,-n));
  const calc=(k,est)=>{
    const fijo=C.sum(C.series(D[k]),x=>C.conv(x.monto,C.mon(x),C.today()));
    const variable=x=>x.estado===est&&!x.recurrente&&x.tipo!=='extraordinario';
    let ms=prev.filter(p=>D[k].some(x=>C.ym(x.fecha)===p));if(!ms.length)ms=[m];
    const v=C.sum(D[k],x=>variable(x)&&ms.includes(C.ym(x.fecha))?C.conv(x.monto,C.mon(x),x.fecha):0)/ms.length;
    return fijo+v;
  };
  return{ing:calc('ingresos','recibido'),gas:calc('gastos','pagado')};
};
C.proyectar=({ing,gas,dIng=0,dGas=0,infl=0,sub=0,meses=12,inicial=0,compras=[]})=>{
  let acum=inicial;const out=[],m0=C.ym(C.today());
  for(let n=1;n<=meses;n++){
    const m=C.addM(m0,n);
    const i=ing*(1+dIng/100)*Math.pow(1+sub/100,n-1),g=gas*(1+dGas/100)*Math.pow(1+infl/100,n-1);
    const c=C.sum(compras,x=>x.mes===m?C.conv(x.monto,x.moneda,C.today()):0);
    acum+=i-g-c;out.push({mes:m,ing:i,gas:g,compras:c,ahorro:i-g-c,acum});
  }
  return out;
};
/* tasa efectiva anual -> mensual; aportes al final de cada mes */
C.compuesto=(inicial,aporte,tasaAnual,anios)=>{
  const r=Math.pow(1+tasaAnual/100,1/12)-1;let v=inicial,p=inicial;const out=[{anio:0,valor:v,aportado:p}];
  for(let n=1;n<=Math.round(anios*12);n++){v=v*(1+r)+aporte;p+=aporte;if(n%12===0||n===Math.round(anios*12))out.push({anio:n/12,valor:v,aportado:p})}
  return out;
};
C.aporteNecesario=(meta,inicial,tasaAnual,meses)=>{
  const r=Math.pow(1+tasaAnual/100,1/12)-1,f=Math.pow(1+r,meses);
  const falta=meta-inicial*f;if(falta<=0)return 0;
  return r?falta*r/(f-1):falta/meses;
};
C.mesesParaMeta=(meta,inicial,aporte,tasaAnual)=>{
  const r=Math.pow(1+tasaAnual/100,1/12)-1;let v=inicial,n=0;
  while(v<meta&&n<1200){v=v*(1+r)+aporte;n++}
  return v>=meta?n:null;
};
g.Core=C;if(typeof module!=='undefined')module.exports=C;
})(typeof window!=='undefined'?window:globalThis);
