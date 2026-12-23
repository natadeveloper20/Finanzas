/* Utilidades de interfaz, formularios y módulos de Control. */
(function(){
const C=Core,D=C.D;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf={ARS:new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2}),USD:new Intl.NumberFormat('es-AR',{style:'currency',currency:'USD',maximumFractionDigits:2})};
const money=(v,m=C.cfg().moneda)=>(nf[m]||nf.ARS).format(v||0);
const pct=v=>v===null||v===undefined||!isFinite(v)?'—':v.toLocaleString('es-AR',{maximumFractionDigits:1})+' %';
const fecha=s=>s?s.split('-').reverse().join('/'):'—';
const MESES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const mesTxt=m=>MESES[+m.slice(5)-1]+' '+m.slice(0,4);
const signo=v=>v>0?'up':v<0?'down':'';
const opts=(l,sel)=>l.map(o=>{const[v,t]=Array.isArray(o)?o:[o,o];return`<option value="${esc(v)}"${String(v)===String(sel)?' selected':''}>${esc(t)}</option>`}).join('');
const vacio=(t,boton)=>`<p class="vacio">${t}${boton?'<br><br>'+boton:''}</p>`;
const btn=(act,txt,cls='',arg='')=>`<button type="button" class="${cls}" data-act="${act}" data-arg="${esc(arg)}">${txt}</button>`;
const kpi=(t,v,s='',cls='')=>`<div class="card kpi"><small>${t}</small><b class="${cls}">${v}</b><span>${s}</span></div>`;
const tabla=(head,rows,msg)=>rows.length?`<div class="scroll"><table><thead><tr>${head.map(h=>`<th class="${h.startsWith('>')?'num':''}">${h.replace('>','')}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:vacio(msg);

let view='resumen',charts=[],pending=[],filtros={},formState=null;
const App={views:{},actions:{},$,esc,money,pct,fecha,mesTxt,signo,opts,vacio,btn,kpi,tabla,filtros,
  get view(){return view}};

/* --- gráficos --- */
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
App.chart=(type,labels,datasets,extra={})=>{
  const id='g'+pending.length;
  pending.push({id,type,labels,datasets,extra});
  return`<div class="graf"><canvas id="${id}" role="img" aria-label="Gráfico"></canvas></div>`;
};
function drawCharts(){
  if(!window.Chart){pending.forEach(p=>{const e=$('#'+p.id);if(e)e.parentNode.innerHTML=vacio('No se pudo cargar la librería de gráficos.')});pending=[];return}
  const col=['--c1','--c2','--c3','--c4','--c5'].map(css);
  Chart.defaults.color=css('--mut');Chart.defaults.borderColor=css('--line');Chart.defaults.font.family="'IBM Plex Sans',sans-serif";
  for(const p of pending){
    const el=$('#'+p.id);if(!el)continue;
    const round=p.type==='doughnut';
    const ds=p.datasets.map((d,i)=>Object.assign({backgroundColor:round?p.labels.map((_,j)=>col[j%5]):col[i%5],borderColor:round?css('--card'):col[i%5],borderWidth:2,tension:0,pointRadius:2},d));
    charts.push(new Chart(el,{type:p.type,data:{labels:p.labels,datasets:ds},options:Object.assign({responsive:true,maintainAspectRatio:false,animation:{duration:350},plugins:{legend:{display:round||ds.length>1,position:'bottom',labels:{boxWidth:10}},tooltip:{callbacks:{label:c=>(c.dataset.label||c.label)+': '+money(round?c.raw:(p.extra.indexAxis==='y'?c.parsed.x:c.parsed.y))}}},
      scales:round?{}:{[p.extra.indexAxis==='y'?'x':'y']:{ticks:{callback:v=>new Intl.NumberFormat('es-AR',{notation:'compact'}).format(v)}}}},p.extra)}));
  }
  pending=[];
}

/* --- render --- */
const NAV=[['Control',[['resumen','Resumen'],['cuentas','Cuentas'],['ingresos','Ingresos'],['gastos','Gastos']]],
  ['Organización',[['presupuestos','Presupuestos'],['objetivos','Objetivos de ahorro'],['planificacion','Planificación'],['calendario','Calendario']]],
  ['Crecimiento',[['inversiones','Inversiones'],['informes','Informes']]],
  ['Sistema',[['datos','Datos y ajustes']]]];
const titulo=v=>NAV.flatMap(n=>n[1]).find(x=>x[0]===v)[1];
App.render=()=>{
  charts.forEach(c=>c.destroy());charts=[];pending=[];
  const c=C.cfg();C.missingRate=false;
  if(c.tema==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.dataset.theme=c.tema;
  $('#moneda').value=c.moneda;$('#tc').innerHTML=opts(C.TC.map(t=>[t,'TC '+t]),c.tc);
  $('#titulo').textContent=titulo(view);
  $('#nav').innerHTML=NAV.map(([g,l])=>`<h3>${g}</h3>`+l.map(([v,t])=>`<a href="#${v}" class="${v===view?'on':''}">${t}</a>`).join('')).join('');
  $('#tabs').innerHTML=[['resumen','Resumen'],['gastos','Gastos'],['+','＋ Cargar'],['inversiones','Inversión'],['menu','Menú']].map(([v,t])=>`<button data-tab="${v}" class="${v===view?'on':''}">${t}</button>`).join('');
  const f=document.activeElement&&document.activeElement.id;
  $('#view').innerHTML=App.views[view]();
  drawCharts();
  if(f&&$('#view #'+CSS.escape(f)))$('#'+CSS.escape(f)).focus();
  const av=[];
  if(C.missingRate)av.push(`<div class="aviso">Hay montos en otra moneda que <b>no se están sumando</b>: falta el tipo de cambio ${esc(c.tc)}. ${btn('tc','Cargar tipo de cambio','mini pri')}</div>`);
  let ult=0;try{ult=+localStorage.getItem('finanzas.backup')||0}catch(e){}
  if(D.cuentas.length&&Date.now()-ult>30*864e5)av.push(`<div class="aviso">Tus datos están solo en este dispositivo. Guardá una copia de seguridad. ${btn('backup','Guardar copia','mini pri')}</div>`);
  $('#avisos').innerHTML=av.join('');
};
App.go=v=>{if(!App.views[v])return;view=v;document.body.classList.remove('menu');if(location.hash!=='#'+v)location.hash=v;App.render();scrollTo(0,0)};

App.toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),3500)};

/* --- modales --- */
App.modal=(html)=>{$('#modal .caja').innerHTML=html;$('#modal').hidden=false};
App.close=()=>{$('#modal').hidden=true;formState=null};
App.confirm=(msg,yes,txt='Confirmar')=>{App.modal(`<h2>${msg}</h2><div class="pie">${btn('cerrar','Cancelar')}<button class="pri" id="si">${txt}</button></div>`);$('#si').onclick=()=>{App.close();yes()}};
/* campos: {n,l,t:'text|number|date|month|select|check|textarea',o,v,req,min,full,help} */
App.form=(title,fields,onSave,{extra=''}={})=>{
  const html=fields.map(f=>{
    const id='f_'+f.n,cl=f.full?'full':'',lab=esc(f.l);
    if(f.t==='select')return`<label class="${cl}">${lab}<select id="${id}">${opts(f.o,f.v)}</select></label>`;
    if(f.t==='check')return`<label class="${cl}">${lab}<input type="checkbox" id="${id}"${f.v?' checked':''}></label>`;
    const type=f.t||'text';
    return`<label class="${cl}">${lab}<input id="${id}" type="${type==='number'?'text':type}"${type==='number'?' inputmode="decimal"':''} value="${esc(type==='number'&&f.v!==undefined&&f.v!==''&&f.v!==null?String(f.v).replace('.',','):f.v??'')}"${f.list?` list="${id}l"`:''}>${f.list?`<datalist id="${id}l">${opts(f.list)}</datalist>`:''}${f.help?`<span>${f.help}</span>`:''}</label>`;
  }).join('');
  App.modal(`<h2>${title}</h2><form class="form" novalidate>${html}<div class="full">${extra}</div><p class="error full" hidden></p><div class="pie full">${btn('cerrar','Cancelar')}<button class="pri">Guardar</button></div></form>`);
  const form=$('#modal form'),err=m=>{const e=form.querySelector('.error');e.textContent=m;e.hidden=false};
  form.onsubmit=ev=>{
    ev.preventDefault();const v={};
    for(const f of fields){
      const el=$('#f_'+f.n);let x=f.t==='check'?el.checked:el.value.trim();
      if(f.req&&(x===''||x===false))return err(`Completá "${f.l}".`);
      if(f.t==='number'&&x!==''){
        x=parseNum(x);if(!isFinite(x))return err(`"${f.l}" tiene que ser un número.`);
        if(f.min!==null&&x<(f.min??0))return err(`"${f.l}" no puede ser menor que ${f.min??0}.`);
        if(f.pos&&x<=0)return err(`"${f.l}" tiene que ser mayor que cero.`);
        if(Math.abs(x)>1e15)return err(`"${f.l}" es demasiado grande.`);
      }
      if(f.t==='date'&&x!==''&&!C.validDate(x))return err(`"${f.l}" no es una fecha válida (entre 2000 y 2100).`);
      v[f.n]=x;
    }
    const r=onSave(v,err);if(r!==false&&r!=='keep')App.close();
  };
};
/* acepta 1.234,56 · 1234,56 · 1234.56 */
function parseNum(s){
  s=String(s).replace(/[\s$]/g,'');
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
  else if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  return /^-?\d*\.?\d+$/.test(s)?Number(s):NaN;
}
App.parseNum=parseNum;
App.borrar=(k,id,msg='¿Eliminar este registro?')=>App.confirm(msg,()=>{Store.remove(k,id);App.toast('Eliminado')},'Eliminar');

/* --- cuentas --- */
const cuentasOpt=m=>D.cuentas.filter(c=>!m||c.moneda===m).map(c=>[c.id,`${c.nombre} (${c.moneda})`]);
App.cuentasOpt=cuentasOpt;
App.needCuenta=()=>{if(D.cuentas.length)return false;App.toast('Primero creá una cuenta (efectivo, banco, billetera).');App.editCuenta();return true};
App.editCuenta=id=>{
  const r=Store.find('cuentas',id)||{};
  App.form(id?'Editar cuenta':'Nueva cuenta',[
    {n:'nombre',l:'Nombre',v:r.nombre,req:true,list:['Efectivo','Caja de ahorro','Billetera virtual','Dólares en efectivo']},
    {n:'moneda',l:'Moneda',t:'select',o:['ARS','USD'],v:r.moneda},
    {n:'saldo',l:'Saldo inicial',t:'number',v:r.saldo??'',req:true,min:null},
    {n:'fecha',l:'Saldo al comenzar el día',t:'date',v:r.fecha||C.today(),req:true,help:'Los movimientos anteriores no modifican el saldo.'}
  ],(v,err)=>{
    if(D.cuentas.some(c=>c.id!==id&&c.nombre.toLowerCase()===v.nombre.toLowerCase()&&c.moneda===v.moneda)){err('Ya existe una cuenta con ese nombre y moneda.');return false}
    if(id&&v.moneda!==r.moneda&&['ingresos','gastos','aportes','transf','inversiones'].some(k=>D[k].some(x=>[x.cuentaId,x.origen,x.destino,x.cierre&&x.cierre.cuentaId].includes(id)))){err('No se puede cambiar la moneda de una cuenta con movimientos.');return false}
    Store.save('cuentas',{...r,...v});
  });
};
App.transferir=id=>{
  const r=Store.find('transf',id)||{};
  if(D.cuentas.length<2){App.toast('Necesitás al menos dos cuentas.');return}
  App.form('Transferir o cambiar moneda',[
    {n:'origen',l:'Desde',t:'select',o:cuentasOpt(),v:r.origen},
    {n:'destino',l:'Hacia',t:'select',o:cuentasOpt(),v:r.destino||D.cuentas[1].id},
    {n:'monto',l:'Sale',t:'number',v:r.monto,req:true,pos:true},
    {n:'recibido',l:'Entra (si cambia la moneda)',t:'number',v:r.recibido??'',help:'Vacío = mismo importe.'},
    {n:'fecha',l:'Fecha',t:'date',v:r.fecha||C.today(),req:true}
  ],(v,err)=>{
    if(v.origen===v.destino){err('Elegí dos cuentas distintas.');return false}
    const distinta=C.cuenta(v.origen).moneda!==C.cuenta(v.destino).moneda;
    if(distinta&&!v.recibido){err('Las monedas son distintas: indicá cuánto entra.');return false}
    if(!distinta)v.recibido=v.monto;
    Store.save('transf',{...r,...v,concepto:C.cuenta(v.origen).nombre+' → '+C.cuenta(v.destino).nombre});
  });
};
App.views.cuentas=()=>{
  const p=C.patrimonio();
  const rows=D.cuentas.map(c=>{const b=C.balance(c);return`<tr><td>${esc(c.nombre)}<span class="sub">Desde ${fecha(c.fecha)}: ${money(c.saldo,c.moneda)}</span></td><td class="num ${b<0?'down':''}">${money(b,c.moneda)}</td><td class="num">${btn('cuenta','Editar','mini',c.id)} ${btn('borrarCuenta','Eliminar','mini danger',c.id)}</td></tr>`});
  const tr=[...D.transf].sort((a,b)=>b.fecha.localeCompare(a.fecha)).slice(0,50).map(t=>`<tr><td>${fecha(t.fecha)}</td><td>${esc(t.concepto)}</td><td class="num">${money(t.monto,(C.cuenta(t.origen)||{}).moneda)} → ${money(t.recibido,(C.cuenta(t.destino)||{}).moneda)}</td><td class="num">${btn('transfer','Editar','mini',t.id)} ${btn('borrar','×','mini danger','transf|'+t.id)}</td></tr>`);
  return`<div class="acciones">${btn('cuenta','Nueva cuenta','pri')}${btn('transfer','Transferir / cambiar moneda')}</div>
  <div class="grid kpis">${kpi('Dinero disponible',money(p.disp),'Suma de tus cuentas')}</div>
  <div class="card" style="margin-bottom:14px">${tabla(['Cuenta','>Saldo actual',''],rows,'Creá tu primera cuenta con el saldo que tenés hoy.')}</div>
  <div class="card"><h2>Transferencias</h2>${tabla(['Fecha','Detalle','>Importe',''],tr,'Sin transferencias.')}</div>`;
};

/* --- ingresos y gastos --- */
const MEDIOS=['Efectivo','Débito','Crédito','Transferencia','Billetera virtual','Débito automático'];
App.editMov=(k,id,pre={})=>{
  if(!id&&App.needCuenta())return;
  const ing=k==='ingresos',r=id?Store.find(k,id):pre;
  const f=[
    {n:'concepto',l:ing?'Concepto':'Descripción',v:r.concepto,req:true,full:true},
    {n:'monto',l:'Importe',t:'number',v:r.monto,req:true,pos:true},
    {n:'cuentaId',l:ing?'Cuenta donde entra':'Cuenta de donde sale',t:'select',o:cuentasOpt(),v:r.cuentaId},
    {n:'fecha',l:ing?'Fecha de cobro':'Fecha de pago o vencimiento',t:'date',v:r.fecha||C.today(),req:true},
    {n:'categoria',l:'Categoría',t:'select',o:ing?C.CAT_I:C.CAT_G,v:r.categoria},
    ...(ing?[{n:'fuente',l:'Fuente',v:r.fuente},{n:'tipo',l:'Tipo',t:'select',o:['fijo','variable','extraordinario'],v:r.tipo},{n:'estado',l:'Estado',t:'select',o:['recibido','pendiente'],v:r.estado}]
    :[{n:'medio',l:'Medio de pago',t:'select',o:MEDIOS,v:r.medio},{n:'tipo',l:'Tipo',t:'select',o:['variable','fijo'],v:r.tipo},{n:'estado',l:'Estado',t:'select',o:['pagado','pendiente'],v:r.estado}]),
    {n:'recurrente',l:'Se repite todos los meses',t:'check',v:r.recurrente}
  ];
  App.form((id?'Editar ':'Nuevo ')+(ing?'ingreso':'gasto'),f,v=>{
    const nid=r.id||Store.uid(),serie=r.serie||(v.recurrente?nid:'');
    const rec={...r,...v,id:nid,serie,dia:+v.fecha.slice(8),periodo:r.periodo||C.ym(v.fecha),moneda:C.cuenta(v.cuentaId).moneda};
    const guardar=()=>{Store.save(k,rec);if(serie&&!v.recurrente)D[k].filter(x=>x.serie===serie&&x.recurrente).forEach(x=>Store.save(k,{...x,recurrente:false}));App.toast('Guardado')};
    const dup=D[k].some(x=>x.id!==nid&&x.fecha===v.fecha&&x.monto===v.monto&&x.concepto.toLowerCase()===v.concepto.toLowerCase());
    if(dup){App.confirm('Ya hay un registro con la misma descripción, importe y fecha. ¿Guardar igual?',guardar,'Guardar igual');return'keep'}
    guardar();
  });
};
function movView(k){
  const ing=k==='ingresos',F=filtros[k]||(filtros[k]={anio:C.today().slice(0,4),mes:C.today().slice(5,7),cat:'',q:''});
  const anios=[...new Set([C.today().slice(0,4),...D[k].map(x=>x.fecha.slice(0,4))])].sort().reverse();
  const l=D[k].filter(x=>(!F.anio||x.fecha.startsWith(F.anio))&&(!F.mes||x.fecha.slice(5,7)===F.mes)&&(!F.cat||x.categoria===F.cat)&&(!F.q||(x.concepto+' '+(x.fuente||'')).toLowerCase().includes(F.q.toLowerCase()))).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const ok=ing?'recibido':'pagado';
  const tot=e=>C.sum(l,x=>x.estado===e?C.conv(x.monto,C.mon(x),x.fecha):0);
  const rows=l.map(x=>`<tr><td>${fecha(x.fecha)}</td><td>${esc(x.concepto)}<span class="sub">${esc(x.categoria)} · ${esc(x.tipo)}${x.fuente?' · '+esc(x.fuente):''}${x.medio?' · '+esc(x.medio):''}${x.recurrente?' · recurrente':''} · ${esc((C.cuenta(x.cuentaId)||{}).nombre||'sin cuenta')}</span></td><td><span class="tag ${x.estado===ok?'':'warn'}">${x.estado}</span></td><td class="num">${money(x.monto,C.mon(x))}</td><td class="num">${x.estado===ok?'':btn('marcar',ing?'Cobrado':'Pagado','mini pri',k+'|'+x.id)} ${btn('mov','Editar','mini',k+'|'+x.id)} ${btn('borrar','×','mini danger',k+'|'+x.id)}</td></tr>`);
  const cats=C.porCategoria(l,'0000','9999',ok);
  const sel=(n,o)=>`<select id="fl_${n}" data-filtro="${k}|${n}" aria-label="Filtrar por ${n}">${opts(o,F[n])}</select>`;
  let extra='';
  if(!ing&&D.gastos.length){
    const m=C.ym(C.today()),act=C.porCategoria(D.gastos,m+'-01',C.lastDay(m),'pagado');
    const h=[];
    for(const[c,v]of act){
      const prev=[1,2,3].map(n=>C.addM(m,-n)).filter(p=>D.gastos.some(x=>C.ym(x.fecha)===p));
      if(prev.length){const prom=C.sum(prev,p=>Object.fromEntries(C.porCategoria(D.gastos,p+'-01',C.lastDay(p),'pagado'))[c]||0)/prev.length;if(prom&&v>prom*1.2)h.push(`<b>${esc(c)}</b> va ${pct((v/prom-1)*100)} por encima de tu promedio reciente (${money(prom)}).`)}
    }
    const subs=C.series(D.gastos).filter(x=>x.categoria==='Suscripciones');
    if(subs.length){const s=C.sum(subs,x=>C.conv(x.monto,C.mon(x),C.today()));h.push(`Tenés ${subs.length} suscripciones activas: ${money(s)} por mes, ${money(s*12)} por año. Revisá cuáles usás.`)}
    const chicos=D.gastos.filter(x=>C.ym(x.fecha)===m&&x.tipo==='variable'&&['Entretenimiento','Compras personales','Otros'].includes(x.categoria));
    if(chicos.length>=5)h.push(`${chicos.length} gastos discrecionales este mes suman ${money(C.sum(chicos,x=>C.conv(x.monto,C.mon(x),x.fecha)))}.`);
    extra=`<div class="card"><h2>Gastos para revisar</h2>${h.length?'<div class="lista">'+h.map(t=>`<div><span>${t}</span></div>`).join('')+'</div>':vacio('Nada llamativo por ahora. Las comparaciones mejoran con más meses cargados.')}</div>`;
  }
  return`<div class="acciones">${btn('mov',ing?'Nuevo ingreso':'Nuevo gasto','pri',k+'|')}${sel('anio',[['','Todos los años'],...anios])}${sel('mes',[['','Todos los meses'],...MESES.map((n,i)=>[String(i+1).padStart(2,'0'),n])])}${sel('cat',[['','Todas las categorías'],...(ing?C.CAT_I:C.CAT_G)])}<input id="fl_q" data-filtro="${k}|q" placeholder="Buscar" aria-label="Buscar" value="${esc(F.q)}"></div>
  <div class="grid kpis">${kpi(ing?'Recibido':'Pagado',money(tot(ok)),'Según los filtros')}${kpi('Pendiente',money(tot('pendiente')),ing?'Por cobrar':'Por pagar')}</div>
  <div class="grid dos"><div class="card"><h2>Por categoría</h2>${cats.length?App.chart('bar',cats.map(c=>c[0]),[{label:ing?'Ingresos':'Gastos',data:cats.map(c=>c[1])}],{indexAxis:'y'}):vacio('Sin datos para estos filtros.')}</div>${extra}</div>
  <div class="card"><h2>Historial</h2>${tabla(['Fecha','Detalle','Estado','>Importe',''],rows,ing?'No hay ingresos con estos filtros.':'No hay gastos con estos filtros.')}</div>`;
}
App.views.ingresos=()=>movView('ingresos');
App.views.gastos=()=>movView('gastos');

/* --- resumen --- */
App.views.resumen=()=>{
  const hoy=C.today(),m=C.ym(hoy),a=C.mes(m),b=C.mes(C.addM(m,-1)),p=C.patrimonio(),port=C.portafolio();
  const delta=(x,y,inv)=>y?`<span class="${signo(inv?y-x:x-y)}">${x>=y?'▲':'▼'} ${pct(Math.abs((x-y)/Math.abs(y)*100))}</span> vs. mes anterior`:'Sin mes anterior para comparar';
  const meses=[5,4,3,2,1,0].map(n=>C.addM(m,-n)),per=meses.map(C.mes),pat=meses.map(x=>C.patrimonio(x===m?hoy:C.lastDay(x))),lab=meses.map(mesTxt);
  const patPrev=C.patrimonio(C.lastDay(C.addM(m,-1))).total;
  const hay=D.ingresos.length+D.gastos.length,dist=[['Disponible',p.disp],['Ahorros',p.aho],['Inversiones',p.inv]].filter(x=>x[1]>0);
  const al=C.alertas().slice(0,6),pres=C.presupuesto(m).filter(x=>x.nivel!=='ok');
  const pasos=!D.cuentas.length?`<div class="card" style="margin-bottom:14px"><h2>Empezá en tres pasos</h2><div class="lista"><div><span>1. Creá tus cuentas con el saldo que tenés hoy.</span>${btn('cuenta','Crear cuenta','pri mini')}</div><div><span>2. Cargá el tipo de cambio si usás dólares.</span>${btn('tc','Cargar','mini')}</div><div><span>3. Registrá ingresos, gastos e inversiones.</span>${btn('mov','Registrar gasto','mini','gastos|')}</div></div></div>`:'';
  return`${pasos}<div class="card hero"><small>Patrimonio neto total</small><b>${money(p.total)}</b><div><span>Disponible ${money(p.disp)}</span><span>Ahorros ${money(p.aho)}</span><span>Invertido ${money(p.inv)}</span>${patPrev?`<span>${p.total>=patPrev?'▲':'▼'} ${money(Math.abs(p.total-patPrev))} desde el mes pasado</span>`:''}</div></div>
  <div class="grid kpis">${kpi('Ingresos del mes',money(a.ing),delta(a.ing,b.ing))}${kpi('Gastos del mes',money(a.gas),delta(a.gas,b.gas,true))}${kpi('Ahorro del mes',pct(a.tasa),`${money(a.neto)} · mes anterior ${pct(b.tasa)}`,signo(a.neto))}${kpi('Ahorros acumulados',money(p.aho),'En tus objetivos')}${kpi('Total invertido',money(port.cap),`Valor actual ${money(port.val)}`)}${kpi('Rendimiento',pct(port.pct),port.pct===null?'Falta cargar cotizaciones':`${money(port.g)}${port.sinCot?` · ${port.sinCot} sin cotización`:''}`,signo(port.g))}</div>
  <div class="grid dos">
   <div class="card"><h2>Próximos vencimientos y alertas</h2>${al.length||pres.length?`<div class="lista">${pres.map(x=>`<div><span>Presupuesto de ${esc(x.categoria)}</span><span class="tag ${x.nivel}">${pct(x.pct)}</span></div>`).join('')}${al.map(e=>`<div><span>${esc(e.titulo)}<span class="sub">${esc(e.tipo)} · ${fecha(e.fecha)}${e.fecha<hoy?' · <b class="down">vencido</b>':''}</span></span><span>${e.monto?money(e.monto,e.moneda):''}</span></div>`).join('')}</div>`:vacio('Nada pendiente en los próximos días.')}</div>
   <div class="card"><h2>Distribución de tu dinero</h2>${dist.length?App.chart('doughnut',dist.map(x=>x[0]),[{data:dist.map(x=>x[1])}]):vacio('Aparece cuando cargues saldos.')}</div>
   <div class="card"><h2>Ingresos y gastos</h2>${hay?App.chart('bar',lab,[{label:'Ingresos',data:per.map(x=>x.ing)},{label:'Gastos',data:per.map(x=>x.gas)}]):vacio('Todavía no hay movimientos.')}</div>
   <div class="card"><h2>Evolución del patrimonio</h2>${p.total?App.chart('line',lab,[{label:'Patrimonio',data:pat.map(x=>x.total)}]):vacio('Todavía no hay saldos.')}</div>
   <div class="card"><h2>Ahorros e inversiones</h2>${p.aho||p.inv?App.chart('line',lab,[{label:'Ahorros',data:pat.map(x=>x.aho)},{label:'Inversiones',data:pat.map(x=>x.inv)}]):vacio('Creá un objetivo o registrá una inversión.')}</div>
  </div>`;
};
window.App=App;
})();
