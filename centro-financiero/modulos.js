/* Organización y Crecimiento: presupuestos, objetivos, planificación, calendario, inversiones. */
(function(){
const C=Core,D=C.D,{$,esc,money,pct,fecha,mesTxt,signo,opts,vacio,btn,kpi,tabla,filtros}=App;

/* --- presupuestos --- */
const mesSel=()=>filtros.presup||(filtros.presup=C.ym(C.today()));
App.editPresup=id=>{
  const r=Store.find('presup',id)||{};
  App.form('Presupuesto de '+mesTxt(r.mes||mesSel()),[
    {n:'categoria',l:'Categoría',t:'select',o:C.CAT_G,v:r.categoria},
    {n:'monto',l:'Límite mensual',t:'number',v:r.monto,req:true,pos:true},
    {n:'moneda',l:'Moneda',t:'select',o:['ARS','USD'],v:r.moneda||C.cfg().moneda}
  ],v=>{
    const mes=r.mes||mesSel(),nid=mes+':'+v.categoria;
    if(r.id&&r.id!==nid)Store.remove('presup',r.id);
    Store.save('presup',{...v,mes,id:nid});
  });
};
App.copiarPresup=()=>{
  const m=mesSel(),prev=D.presup.filter(p=>p.mes===C.addM(m,-1)&&!D.presup.some(x=>x.mes===m&&x.categoria===p.categoria));
  if(!prev.length)return App.toast('No hay presupuestos nuevos para copiar del mes anterior.');
  prev.forEach(p=>Store.save('presup',{...p,mes:m,id:m+':'+p.categoria}));
};
App.views.presupuestos=()=>{
  const m=mesSel(),l=C.presupuesto(m);
  const plan=C.sum(l,x=>C.conv(x.monto,x.moneda,C.today())),real=C.sum(l,x=>C.conv(x.gastado,x.moneda,C.today()));
  const sin=C.porCategoria(D.gastos,m+'-01',C.lastDay(m),'pagado').filter(([c])=>!l.some(x=>x.categoria===c));
  return`<div class="acciones">${btn('presup','Definir límite','pri')}${btn('copiarPresup','Copiar mes anterior')}<input type="month" id="fl_pm" data-presupmes value="${m}" aria-label="Mes"></div>
  <div class="grid kpis">${kpi('Presupuestado',money(plan))}${kpi('Gastado',money(real),plan?pct(real/plan*100)+' del total':'')}${kpi('Disponible',money(plan-real),'',plan-real<0?'down':'')}</div>
  <div class="grid dos">${l.map(x=>`<div class="card"><h2>${esc(x.categoria)} <span class="tag ${x.nivel==='ok'?'':x.nivel}">${x.nivel==='bad'?'Excedido':x.nivel==='warn'?'Cerca del límite':'En orden'}</span></h2><div class="bar ${x.nivel}"><i style="width:${Math.min(100,x.pct)}%"></i></div><p>Gastado <b>${money(x.gastado,x.moneda)}</b> de ${money(x.monto,x.moneda)} (${pct(x.pct)})<span class="sub">${x.resta>=0?'Te quedan '+money(x.resta,x.moneda):'Te pasaste '+money(-x.resta,x.moneda)}</span></p>${btn('presup','Editar','mini',x.id)} ${btn('borrar','Eliminar','mini danger','presup|'+x.id)}</div>`).join('')}</div>
  ${l.length?`<div class="card" style="margin-bottom:14px"><h2>Planificado vs. real</h2>${App.chart('bar',l.map(x=>x.categoria),[{label:'Límite',data:l.map(x=>C.conv(x.monto,x.moneda,C.today())),backgroundColor:'#8b959166'},{label:'Gastado',data:l.map(x=>C.conv(x.gastado,x.moneda,C.today()))}])}</div>`:`<div class="card" style="margin-bottom:14px">${vacio('No definiste límites para '+mesTxt(m)+'.')}</div>`}
  ${sin.length?`<div class="card"><h2>Gastos sin presupuesto</h2><div class="lista">${sin.map(([c,v])=>`<div><span>${esc(c)}</span><span>${money(v)}</span></div>`).join('')}</div></div>`:''}`;
};

/* --- objetivos --- */
const TIPOS_O=['Fondo de emergencia','Tecnología','Estudios','Viajes','Vehículo','Objetivo personal'];
App.editObjetivo=id=>{
  const r=Store.find('objetivos',id)||{};
  App.form(id?'Editar objetivo':'Nuevo objetivo',[
    {n:'nombre',l:'Nombre',v:r.nombre,req:true,list:TIPOS_O,full:true},
    {n:'meta',l:'Monto objetivo',t:'number',v:r.meta,req:true,pos:true},
    {n:'moneda',l:'Moneda',t:'select',o:['ARS','USD'],v:r.moneda||C.cfg().moneda},
    {n:'fecha',l:'Fecha estimada',t:'date',v:r.fecha||C.lastDay(C.addM(C.ym(C.today()),12)),req:true},
    {n:'inicial',l:'Ya apartado fuera de tus cuentas',t:'number',v:r.inicial??'',help:'No lo incluyas en el saldo de una cuenta.'}
  ],(v,err)=>{
    if(D.objetivos.some(o=>o.id!==id&&o.nombre.toLowerCase()===v.nombre.toLowerCase())){err('Ya existe un objetivo con ese nombre.');return false}
    if(id&&v.moneda!==r.moneda&&D.aportes.some(a=>a.objetivoId===id)){err('No se puede cambiar la moneda con aportes cargados.');return false}
    Store.save('objetivos',{...r,...v,inicial:+v.inicial||0,inicialFecha:r.inicialFecha||C.today()});
  });
};
App.aportar=(oid,signoA)=>{
  if(App.needCuenta())return;
  const o=Store.find('objetivos',oid),cs=App.cuentasOpt(o.moneda),ret=signoA<0;
  if(!cs.length)return App.toast('Necesitás una cuenta en '+o.moneda+'.');
  App.form((ret?'Retirar de ':'Aportar a ')+esc(o.nombre),[
    {n:'monto',l:'Importe',t:'number',req:true,pos:true},
    {n:'cuentaId',l:ret?'Vuelve a la cuenta':'Desde la cuenta',t:'select',o:cs},
    {n:'fecha',l:'Fecha',t:'date',v:C.today(),req:true}
  ],(v,err)=>{
    if(ret&&v.monto>C.ahorrado(o)){err('No podés retirar más de lo acumulado.');return false}
    Store.save('aportes',{...v,monto:ret?-v.monto:v.monto,objetivoId:oid,moneda:o.moneda,concepto:(ret?'Retiro de ':'Aporte a ')+o.nombre});
  });
};
App.borrarObjetivo=id=>App.confirm('¿Eliminar el objetivo? Sus aportes vuelven a las cuentas de origen.',()=>{D.aportes.filter(a=>a.objetivoId===id).forEach(a=>Store.remove('aportes',a.id));Store.remove('objetivos',id)},'Eliminar');
App.views.objetivos=()=>{
  const hist=[...D.aportes].sort((a,b)=>b.fecha.localeCompare(a.fecha)).slice(0,40);
  return`<div class="acciones">${btn('objetivo','Nuevo objetivo','pri')}</div>
  <div class="grid dos">${D.objetivos.map(o=>{const a=C.ahorrado(o),p=a/o.meta*100,falta=Math.max(0,o.meta-a),n=C.mesesHasta(o.fecha);return`<div class="card"><h2>${esc(o.nombre)} ${p>=100?'<span class="tag">Cumplido</span>':o.fecha<C.today()?'<span class="tag bad">Fecha vencida</span>':''}</h2><b>${money(a,o.moneda)}</b> de ${money(o.meta,o.moneda)}<div class="bar"><i style="width:${Math.max(0,Math.min(100,p))}%"></i></div><p>${pct(p)} · falta ${money(falta,o.moneda)}<span class="sub">Fecha estimada ${fecha(o.fecha)}. ${falta?`Necesitás ahorrar ${money(C.necesarioMensual(o),o.moneda)} por mes${n?` durante ${n} meses`:' este mes'}.`:'Meta alcanzada.'}</span></p>${btn('aportar','Aportar','mini pri',o.id)} ${btn('retirar','Retirar','mini',o.id)} ${btn('objetivo','Editar','mini',o.id)} ${btn('borrarObjetivo','Eliminar','mini danger',o.id)}</div>`}).join('')}</div>
  ${D.objetivos.length?'':`<div class="card">${vacio('Creá tu primer objetivo. Un fondo de emergencia de 3 a 6 meses de gastos es un buen comienzo.')}</div>`}
  ${hist.length?`<div class="card"><h2>Aportes</h2>${tabla(['Fecha','Detalle','>Importe',''],hist.map(a=>`<tr><td>${fecha(a.fecha)}</td><td>${esc(a.concepto)}</td><td class="num">${money(a.monto,a.moneda)}</td><td class="num">${btn('borrar','×','mini danger','aportes|'+a.id)}</td></tr>`),'')}</div>`:''}`;
};

/* --- planificación y simuladores --- */
const P=()=>{
  if(!filtros.plan){const b=C.base();filtros.plan={ing:Math.round(b.ing),gas:Math.round(b.gas),dIng:0,dGas:0,infl:0,sub:0,meses:12,ci:0,ca:100000,ct:0,ch:10,om:5000000,oi:0,ot:0,op:24}}
  return filtros.plan;
};
const campo=(n,l)=>`<label>${l}<input id="sim_${n}" data-sim="${n}" inputmode="decimal" value="${String(P()[n]).replace('.',',')}"></label>`;
App.simResultados=()=>{
  const s=P(),mon=C.cfg().moneda;
  const pr=C.proyectar({...s,meses:Math.min(120,Math.max(1,s.meses)),inicial:0,compras:D.compras});
  const esc3=[['Desfavorable',-10,10],['Base',0,0],['Favorable',10,-5]].map(([n,i,g])=>[n,C.proyectar({...s,dIng:s.dIng+i,dGas:s.dGas+g,meses:Math.min(120,Math.max(1,s.meses)),compras:D.compras})]);
  const ic=C.compuesto(s.ci,s.ca,s.ct,Math.min(60,Math.max(1,s.ch)));
  const fin=ic[ic.length-1],nec=C.aporteNecesario(s.om,s.oi,s.ot,Math.max(1,s.op)),mm=C.mesesParaMeta(s.om,s.oi,s.ca,s.ot);
  return{
    proy:`<div class="grid kpis">${kpi('Ahorro del primer mes',money(pr[0].ahorro),'',signo(pr[0].ahorro))}${kpi(`Acumulado en ${pr.length} meses`,money(pr[pr.length-1].acum),'Sin contar tus saldos actuales',signo(pr[pr.length-1].acum))}</div>
    ${tabla(['Escenario','>Ahorro total'],esc3.map(([n,l])=>`<tr><td>${n}<span class="sub">${n==='Base'?'Tus supuestos':n==='Favorable'?'Ingresos +10 %, gastos −5 %':'Ingresos −10 %, gastos +10 %'}</span></td><td class="num ${signo(l[l.length-1].acum)}">${money(l[l.length-1].acum)}</td></tr>`))}
    ${App.chart('line',pr.map(x=>mesTxt(x.mes)),esc3.map(([n,l])=>({label:n,data:l.map(x=>x.acum)})))}
    ${tabla(['Mes','>Ingresos','>Gastos','>Compras','>Ahorro'],pr.slice(0,24).map(x=>`<tr><td>${mesTxt(x.mes)}</td><td class="num">${money(x.ing)}</td><td class="num">${money(x.gas)}</td><td class="num">${x.compras?money(x.compras):'—'}</td><td class="num ${signo(x.ahorro)}">${money(x.ahorro)}</td></tr>`))}`,
    comp:`<p>Acumularías <b>${money(fin.valor)}</b><span class="sub">Aportado ${money(fin.aportado)} · interés ${money(fin.valor-fin.aportado)} (${mon})</span></p>${App.chart('line',ic.map(x=>'Año '+Math.round(x.anio*10)/10),[{label:'Valor',data:ic.map(x=>x.valor)},{label:'Aportado',data:ic.map(x=>x.aportado)}])}`,
    obj:`<p>Para llegar a ${money(s.om)} en ${s.op} meses necesitás <b>${money(nec)} por mes</b>.<span class="sub">Ahorrando ${money(s.ca)} por mes (aporte del simulador) ${mm===null?'no se alcanza en 100 años':'llegás en '+mm+' meses'}.</span></p>`
  };
};
App.editCompra=id=>{
  const r=Store.find('compras',id)||{};
  App.form('Compra importante',[{n:'nombre',l:'Qué vas a comprar',v:r.nombre,req:true,full:true},{n:'monto',l:'Importe',t:'number',v:r.monto,req:true,pos:true},{n:'moneda',l:'Moneda',t:'select',o:['ARS','USD'],v:r.moneda},{n:'mes',l:'Mes previsto',t:'month',v:r.mes||C.addM(C.ym(C.today()),1),req:true}],
    (v,err)=>{if(!C.validDate(v.mes+'-01')){err('Mes inválido (AAAA-MM).');return false}Store.save('compras',{...r,...v})});
};
App.views.planificacion=()=>{
  const r=App.simResultados();
  return`<div class="card" style="margin-bottom:14px"><h2>Proyección de ingresos y gastos (${C.cfg().moneda})</h2><form class="form" onsubmit="return false">${campo('ing','Ingresos mensuales')}${campo('gas','Gastos mensuales')}${campo('dIng','Variación de ingresos %')}${campo('dGas','Variación de gastos %')}${campo('sub','Aumento mensual de ingresos %')}${campo('infl','Inflación mensual de gastos %')}${campo('meses','Meses a proyectar')}<div>${btn('recalcBase','Recalcular desde mi historial')}</div></form><div id="r_proy">${r.proy}</div></div>
  <div class="card" style="margin-bottom:14px"><h2>Compras importantes</h2>${btn('compra','Planificar compra','mini pri')}<div class="lista">${D.compras.map(c=>`<div><span>${esc(c.nombre)}<span class="sub">${mesTxt(c.mes)}</span></span><span>${money(c.monto,c.moneda)} ${btn('compra','Editar','mini',c.id)} ${btn('borrar','×','mini danger','compras|'+c.id)}</span></div>`).join('')||vacio('Las compras que agregues se restan de la proyección.')}</div></div>
  <div class="grid dos"><div class="card"><h2>Interés compuesto y ahorro mensual</h2><form class="form" onsubmit="return false">${campo('ci','Capital inicial')}${campo('ca','Aporte mensual')}${campo('ct','Tasa anual % (la que vos supongas)')}${campo('ch','Años')}</form><div id="r_comp">${r.comp}</div></div>
  <div class="card"><h2>Objetivo de capital</h2><form class="form" onsubmit="return false">${campo('om','Capital objetivo')}${campo('oi','Capital actual')}${campo('ot','Tasa anual %')}${campo('op','Plazo en meses')}</form><div id="r_obj">${r.obj}</div><p class="sub">Las simulaciones son estimaciones con tus supuestos, no rendimientos garantizados.</p></div></div>`;
};

/* --- calendario --- */
const TIPOS_E=['Vencimiento de servicio','Cobro','Pago','Cuota','Suscripción','Vencimiento de inversión','Recordatorio'];
App.editEvento=(id,f)=>{
  const r=Store.find('eventos',id)||{};
  App.form(id?'Editar recordatorio':'Nuevo recordatorio',[
    {n:'titulo',l:'Título',v:r.titulo,req:true,full:true},{n:'tipo',l:'Tipo',t:'select',o:TIPOS_E,v:r.tipo},{n:'fecha',l:'Fecha',t:'date',v:r.fecha||f||C.today(),req:true},
    {n:'monto',l:'Importe (opcional)',t:'number',v:r.monto??''},{n:'moneda',l:'Moneda',t:'select',o:['ARS','USD'],v:r.moneda},
    {n:'repite',l:'Se repite',t:'select',o:[['no','No'],['mensual','Cada mes'],['anual','Cada año']],v:r.repite},
    {n:'cuotas',l:'Cantidad de cuotas',t:'number',v:r.cuotas??'',help:'Vacío si no es en cuotas.'},
    {n:'aviso',l:'Avisar días antes',t:'number',v:r.aviso??3}
  ],v=>{Store.save('eventos',{...r,...v,cuotas:Math.min(360,Math.round(+v.cuotas||0)),aviso:v.aviso===''?3:v.aviso})},{extra:'<p class="sub">Los recordatorios de la app se ven al abrirla. Para recibir una notificación en el celular, exportá el calendario (.ics).</p>'});
};
App.verDia=f=>{
  const l=C.agenda(f,f);
  App.modal(`<h2>${fecha(f)}</h2><div class="lista">${l.map(e=>`<div><span>${esc(e.titulo)}<span class="sub">${esc(e.tipo)}${e.monto?' · '+money(e.monto,e.moneda):''}</span></span><span>${accionEv(e)}</span></div>`).join('')||vacio('Sin eventos.')}</div><div class="pie">${btn('cerrar','Cerrar')}${btn('evento','Agregar recordatorio','pri','|'+f)}</div>`);
};
function accionEv(e){
  if(e.virtual)return btn('registrar','Registrar','mini',[e.kind,e.serie,e.fecha].join('|'));
  if(e.kind==='eventos')return btn('hecho','Hecho','mini',e.ref+'|'+e.fecha)+' '+btn('evento','Editar','mini',e.ref)+' '+btn('borrar','×','mini danger','eventos|'+e.ref);
  if(e.kind==='ingresos'||e.kind==='gastos')return btn('marcar',e.kind==='ingresos'?'Cobrado':'Pagado','mini pri',e.kind+'|'+e.ref);
  return'';
}
App.registrar=(k,serie,f)=>{
  const s=C.series(D[k]).find(x=>x.serie===serie),id=serie+'_'+C.ym(f);
  if(Store.find(k,id))return App.toast('Ese mes ya está registrado.');
  Store.save(k,{...s,id,fecha:f,periodo:C.ym(f),estado:'pendiente'});App.close();App.toast('Registrado como pendiente.');
};
App.views.calendario=()=>{
  const m=filtros.cal||(filtros.cal=C.ym(C.today())),first=new Date(m+'-01T12:00'),off=(first.getDay()+6)%7,n=+C.lastDay(m).slice(8),ev=C.agenda(m+'-01',C.lastDay(m));
  let cells=['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(d=>`<b>${d}</b>`).join('')+'<span></span>'.repeat(off);
  for(let d=1;d<=n;d++){const f=C.dayIn(m,d),l=ev.filter(e=>e.fecha===f);cells+=`<button class="dia ${f===C.today()?'hoy':''}" data-act="dia" data-arg="${f}" aria-label="${fecha(f)}, ${l.length} eventos">${d}${l.slice(0,3).map(e=>`<em>${esc(e.titulo)}</em>`).join('')}</button>`}
  return`<div class="acciones">${btn('evento','Nuevo recordatorio','pri')}${btn('calmes','‹','','-1')}<b>${mesTxt(m)}</b>${btn('calmes','›','','1')}${btn('ics','Exportar a mi calendario (.ics)')}</div>
  <div class="card" style="margin-bottom:14px"><div class="cal">${cells}</div></div>
  <div class="card"><h2>Agenda de ${mesTxt(m)}</h2><div class="lista">${ev.map(e=>`<div><span>${fecha(e.fecha)} · ${esc(e.titulo)}<span class="sub">${esc(e.tipo)}${e.monto?' · '+money(e.monto,e.moneda):''}</span></span><span class="num">${accionEv(e)}</span></div>`).join('')||vacio('No hay fechas cargadas este mes.')}</div></div>`;
};

/* --- inversiones --- */
App.editInv=id=>{
  const r=Store.find('inversiones',id)||{};
  App.form(id?'Editar inversión':'Registrar inversión',[
    {n:'tipo',l:'Tipo',t:'select',o:C.INSTR,v:r.tipo},{n:'nombre',l:'Instrumento o ticker',v:r.nombre,req:true},
    {n:'moneda',l:'Moneda',t:'select',o:['ARS','USD'],v:r.moneda},{n:'cantidad',l:'Cantidad',t:'number',v:r.cantidad,req:true,pos:true,help:'Plazo fijo: 1.'},
    {n:'precio',l:'Precio de compra',t:'number',v:r.precio,req:true,pos:true,help:'Plazo fijo: el capital. Dólares: pesos por dólar (moneda ARS).'},
    {n:'cada',l:'El precio es por',t:'select',o:[[1,'1 unidad'],[100,'100 nominales (bonos y ON)']],v:r.cada||1},
    {n:'comision',l:'Comisiones',t:'number',v:r.comision??''},{n:'fechaCompra',l:'Fecha de compra',t:'date',v:r.fechaCompra||C.today(),req:true},
    {n:'cuentaId',l:'Pagada desde',t:'select',o:[['','Ya la tenía (no descontar)'],...App.cuentasOpt()],v:r.cuentaId},
    {n:'vence',l:'Vencimiento (opcional)',t:'date',v:r.vence},{n:'tna',l:'TNA pactada % (plazo fijo)',t:'number',v:r.tna??''}
  ],(v,err)=>{
    if(v.cuentaId&&C.cuenta(v.cuentaId).moneda!==v.moneda){err('La cuenta tiene otra moneda. Primero hacé el cambio en Cuentas.');return false}
    if(v.fechaCompra>C.today()){err('La fecha de compra no puede ser futura.');return false}
    if(v.vence&&v.vence<v.fechaCompra){err('El vencimiento es anterior a la compra.');return false}
    const rec={...r,...v,cada:+v.cada,cot:r.cot||{}};
    const guardar=()=>Store.save('inversiones',rec);
    if(D.inversiones.some(x=>x.id!==id&&x.nombre.toLowerCase()===v.nombre.toLowerCase()&&x.fechaCompra===v.fechaCompra&&x.cantidad===v.cantidad&&x.precio===v.precio)){App.confirm('Parece que esta inversión ya está cargada. ¿Guardar igual?',guardar,'Guardar igual');return'keep'}
    guardar();
  });
};
App.cotizar=id=>{
  const i=Store.find('inversiones',id);
  App.form('Cotización de '+esc(i.nombre),[
    {n:'p',l:i.tipo==='Plazo fijo'?'Valor actual total':`Precio actual (${i.moneda}${i.cada===100?' cada 100':''})`,t:'number',req:true},
    {n:'fecha',l:'Fecha de la cotización',t:'date',v:C.today(),req:true},
    {n:'fuente',l:'Dónde la viste',v:'',list:['Mi broker','Mi banco','BYMA','Exchange']}
  ],(v,err)=>{
    if(v.fecha>C.today()||v.fecha<i.fechaCompra){err('La fecha debe estar entre la compra y hoy.');return false}
    Store.save('inversiones',{...i,cot:{...i.cot,[v.fecha]:{p:i.tipo==='Plazo fijo'?v.p/i.cantidad:v.p,fuente:'Manual'+(v.fuente?': '+v.fuente:'')}}},'Cotización actualizada');
  });
};
/* CSV externo: instrumento;fecha(AAAA-MM-DD);precio */
App.importCot=()=>{
  App.modal(`<h2>Importar cotizaciones</h2><p>Pegá líneas con <b>instrumento;fecha;precio</b>, por ejemplo <code>AL30;2026-12-18;precio</code>. El nombre tiene que coincidir con el que cargaste.</p><textarea id="csv" rows="7" style="width:100%" aria-label="Cotizaciones"></textarea><p class="error" id="csverr" hidden></p><div class="pie">${btn('cerrar','Cancelar')}<button class="pri" id="csvok">Importar</button></div>`);
  $('#csvok').onclick=()=>{
    let n=0,bad=0;const upd={};
    for(const line of $('#csv').value.split(/\n/).map(s=>s.trim()).filter(Boolean)){
      const[nom,f,pr]=line.split(';').map(s=>(s||'').trim());const p=App.parseNum(pr||'');
      const l=D.inversiones.filter(i=>i.nombre.toLowerCase()===(nom||'').toLowerCase()&&!i.cierre&&f>=i.fechaCompra);
      if(!l.length||!C.validDate(f)||f>C.today()||!(p>=0)){bad++;continue}
      l.forEach(i=>{upd[i.id]=upd[i.id]||{...i,cot:{...i.cot}};upd[i.id].cot[f]={p,fuente:'Importada'};n++});
    }
    Object.values(upd).forEach(i=>Store.save('inversiones',i,'Cotización importada'));
    if(!n){const e=$('#csverr');e.textContent='Ninguna línea coincide. Revisá nombre, fecha y precio.';e.hidden=false;return}
    App.close();App.toast(`${n} cotizaciones importadas${bad?`, ${bad} líneas descartadas`:''}.`);
  };
};
App.cerrarInv=id=>{
  const i=Store.find('inversiones',id),cs=App.cuentasOpt(i.moneda);
  App.form('Registrar cierre o vencimiento',[
    {n:'monto',l:'Importe que recibiste',t:'number',req:true},{n:'fecha',l:'Fecha',t:'date',v:C.today(),req:true},
    {n:'cuentaId',l:'Entró a',t:'select',o:[...cs,['','Ninguna cuenta']]}
  ],(v,err)=>{
    if(v.fecha>C.today()||v.fecha<i.fechaCompra){err('La fecha debe estar entre la compra y hoy.');return false}
    Store.save('inversiones',{...i,cierre:v},'Posición cerrada');
  },{extra:'<p class="sub">Solo anota lo que ya pasó. La app no compra ni vende nada.</p>'});
};
App.views.inversiones=()=>{
  const p=C.portafolio(),hoy=C.today(),m=C.ym(hoy),ab=D.inversiones.filter(i=>C.abierta(i)),cerr=D.inversiones.filter(i=>i.cierre);
  const tipos={};ab.forEach(i=>tipos[i.tipo]=(tipos[i.tipo]||0)+C.conv(C.valor(i),i.moneda,hoy));
  const meses=Array.from({length:12},(_,k)=>C.addM(m,k-11)),ev=meses.map(x=>C.patrimonio(x===m?hoy:C.lastDay(x)).inv);
  const rows=ab.map(i=>{const r=C.rend(i),q=r.q,vieja=q&&q.fecha<C.addDays(hoy,-7);
    const interes=i.tipo==='Plazo fijo'&&i.tna&&i.vence?r.cap*i.tna/100*((new Date(i.vence)-new Date(i.fechaCompra))/864e5)/365:0;
    return`<tr><td>${esc(i.nombre)}<span class="sub">${esc(i.tipo)} · ${i.cantidad.toLocaleString('es-AR')} a ${money(i.precio,i.moneda)}${i.cada===100?' c/100':''} · ${fecha(i.fechaCompra)}${i.vence?' · vence '+fecha(i.vence):''}${interes?` · interés estimado al vencimiento ${money(interes,i.moneda)}`:''}</span></td><td class="num">${money(r.cap,i.moneda)}</td><td>${q?`${money(i.tipo==='Plazo fijo'?q.p*i.cantidad:q.p,i.moneda)}<span class="sub ${vieja?'warnc':''}">${esc(q.fuente)} · ${fecha(q.fecha)}${vieja?' · desactualizada':''}</span>`:'<span class="tag warn">Actualizar cotización</span>'}</td><td class="num">${money(r.val,i.moneda)}${q?'':'<span class="sub">al costo</span>'}</td><td class="num ${signo(r.g)}">${r.g===null?'—':money(r.g,i.moneda)}<span class="sub ${signo(r.g)}">${pct(r.pct)}</span></td><td class="num">${btn('cotizar','Cotizar','mini pri',i.id)} ${btn('inv','Editar','mini',i.id)} ${btn('cerrarInv','Cerrar','mini',i.id)} ${btn('borrar','×','mini danger','inversiones|'+i.id)}</td></tr>`});
  const rc=cerr.map(i=>{const r=C.rend(i);return`<tr><td>${esc(i.nombre)}<span class="sub">${esc(i.tipo)} · cerrada ${fecha(i.cierre.fecha)}</span></td><td class="num">${money(r.cap,i.moneda)}</td><td class="num">${money(r.val,i.moneda)}</td><td class="num ${signo(r.g)}">${money(r.g,i.moneda)} (${pct(r.pct)})</td><td class="num">${btn('reabrir','Reabrir','mini',i.id)} ${btn('borrar','×','mini danger','inversiones|'+i.id)}</td></tr>`});
  const tc=C.rate();
  return`<div class="acciones">${btn('inv','Registrar inversión','pri')}${btn('importCot','Importar cotizaciones')}${btn('tc','Tipo de cambio')}</div>
  <div class="grid kpis">${kpi('Capital invertido',money(p.cap),`${p.n} posiciones abiertas`)}${kpi('Valor actual',money(p.val),p.sinCot?`${p.sinCot} valuadas al costo`:'')}${kpi('Ganancia o pérdida',p.pct===null?'—':money(p.g),pct(p.pct),signo(p.g))}${kpi('Tipo de cambio '+esc(C.cfg().tc),tc?money(tc.valor,'ARS'):'Sin cargar',tc?`${esc(tc.fuente||'Manual')} · ${fecha(tc.fecha)}`:'ARS por dólar')}</div>
  <div class="card" style="margin-bottom:14px"><h2>Portafolio</h2>${tabla(['Instrumento','>Capital','Precio actual','>Valor actual','>Resultado',''],rows,'Todavía no registraste inversiones.')}<p class="sub">Resultado calculado en la moneda de cada instrumento. No hay conexión a mercados: las cotizaciones son las que vos cargás o importás.</p></div>
  <div class="grid dos"><div class="card"><h2>Distribución</h2>${p.val?App.chart('doughnut',Object.keys(tipos),[{data:Object.values(tipos)}]):vacio('Sin posiciones abiertas.')}</div><div class="card"><h2>Evolución del valor</h2>${ev.some(Boolean)?App.chart('line',meses.map(mesTxt),[{label:'Valor',data:ev}]):vacio('Sin datos todavía.')}</div></div>
  ${rc.length?`<div class="card"><h2>Posiciones cerradas</h2>${tabla(['Instrumento','>Capital','>Recibido','>Resultado',''],rc,'')}</div>`:''}`;
};
})();
