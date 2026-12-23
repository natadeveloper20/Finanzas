/* Informes, exportaciones, datos/ajustes y eventos globales. */
(function(){
const C=Core,D=C.D,{$,esc,money,pct,fecha,mesTxt,signo,opts,vacio,btn,kpi,tabla,filtros}=App;

/* --- tipo de cambio --- */
App.editTC=()=>{
  App.form('Cargar tipo de cambio',[
    {n:'tipo',l:'Cotización',t:'select',o:C.TC,v:C.cfg().tc},{n:'valor',l:'Pesos por 1 dólar',t:'number',req:true,pos:true},
    {n:'fecha',l:'Fecha',t:'date',v:C.today(),req:true},{n:'fuente',l:'Fuente',list:['Manual','BNA','Mi broker','Mi banco']}
  ],v=>{Store.save('cambios',{...v,fuente:v.fuente||'Manual',id:v.tipo+':'+v.fecha});Store.save('ajustes',{...C.cfg(),id:'main',tc:v.tipo})},{extra:'<p class="sub">Cargá el valor que ves en tu banco o broker. La app no lo inventa ni lo descarga sola.</p>'});
};

/* --- descargas --- */
async function guardar(filename,data){
  try{
    if(window.claude&&claude.use){const d=await claude.use('downloads');if(d){await d.save({filename,data});return true}}
    const file=new File([data],filename,{type:filename.endsWith('.ics')?'text/calendar':filename.endsWith('.pdf')?'application/pdf':'application/octet-stream'});
    if(/iPhone|iPad/.test(navigator.userAgent)&&navigator.canShare&&navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file]});return true}catch(e){if(e.name==='AbortError')return false}
    }
    const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));a.download=filename;a.click();return true;
  }catch(e){
    if(e.code!=='declined')App.toast('No se pudo descargar el archivo en esta vista. Probá desde una computadora.');
    return false;
  }
}
const libs={};
const cargar=src=>libs[src]||(libs[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete libs[src];no()};document.head.appendChild(s)}));
const CDN='https://cdnjs.cloudflare.com/ajax/libs/';

/* --- informes --- */
const F=()=>filtros.inf||(filtros.inf={tipo:'mensual',anio:+C.today().slice(0,4),n:+C.today().slice(5,7)});
const rango=(tipo,anio,n)=>{
  const len=tipo==='mensual'?1:tipo==='trimestral'?3:12,ini=(n-1)*len+1,m=anio+'-'+String(ini).padStart(2,'0');
  const meses=Array.from({length:len},(_,i)=>C.addM(m,i));
  return{meses,desde:meses[0]+'-01',hasta:C.lastDay(meses[len-1]),nombre:len===1?mesTxt(m):len===3?`Trimestre ${n} de ${anio}`:`Año ${anio}`};
};
function informe(){
  const f=F(),max=f.tipo==='mensual'?12:f.tipo==='trimestral'?4:1;if(f.n>max)f.n=max;
  const r=rango(f.tipo,f.anio,f.n),prev=f.tipo==='anual'?rango(f.tipo,f.anio-1,1):f.n>1?rango(f.tipo,f.anio,f.n-1):rango(f.tipo,f.anio-1,max);
  const hoy=C.today(),corte=d=>d>hoy?hoy:d;
  const datos=x=>{const p=C.periodo(x.desde,x.hasta),pt=C.patrimonio(corte(x.hasta));return{...p,pat:pt.total,inv:pt.inv}};
  const meses=f.tipo==='mensual'?[5,4,3,2,1,0].map(i=>C.addM(r.meses[0],-i)):r.meses;
  const serie=meses.filter(m=>m<=C.ym(hoy)).map(m=>{const pt=C.patrimonio(corte(C.lastDay(m)));return{mes:m,...C.mes(m),pat:pt.total,inv:pt.inv}});
  return{f,r,prev,a:datos(r),b:datos(prev),cats:C.porCategoria(D.gastos,r.desde,r.hasta,'pagado'),serie,max,mon:C.cfg().moneda};
}
const FILAS=[['Total de ingresos','ing'],['Total de gastos','gas'],['Diferencia','neto'],['Porcentaje de ahorro','tasa'],['Patrimonio al cierre','pat'],['Inversiones al cierre','inv']];
App.views.informes=()=>{
  const x=informe(),{f,r,a,b}=x,anios=[];for(let y=+C.today().slice(0,4);y>=+C.today().slice(0,4)-6;y--)anios.push(y);
  const sel=(n,o)=>`<select id="inf_${n}" data-inf="${n}" aria-label="${n}">${opts(o,f[n])}</select>`;
  const val=(k,v)=>k==='tasa'?pct(v):money(v);
  return`<div class="acciones">${sel('tipo',[['mensual','Mensual'],['trimestral','Trimestral'],['anual','Anual']])}${f.tipo==='anual'?'':sel('n',Array.from({length:x.max},(_,i)=>[i+1,f.tipo==='mensual'?mesTxt(f.anio+'-'+String(i+1).padStart(2,'0')).split(' ')[0]:'Trimestre '+(i+1)]))}${sel('anio',anios)}${btn('pdf','Exportar PDF','pri')}${btn('excel','Exportar Excel')}</div>
  <div class="card" style="margin-bottom:14px"><h2>${r.nombre} frente a ${x.prev.nombre}</h2>${tabla(['Concepto','>'+r.nombre,'>'+x.prev.nombre,'>Cambio'],FILAS.map(([t,k])=>{const d=a[k]===null||b[k]===null?null:a[k]-b[k];return`<tr><td>${t}</td><td class="num">${val(k,a[k])}</td><td class="num">${val(k,b[k])}</td><td class="num">${d===null?'—':(d>0?'+':'')+(k==='tasa'?pct(d).replace('%','pts'):money(d))}</td></tr>`}))}</div>
  <div class="grid dos"><div class="card"><h2>Distribución de gastos</h2>${x.cats.length?App.chart('bar',x.cats.map(c=>c[0]),[{label:'Gastos',data:x.cats.map(c=>c[1])}],{indexAxis:'y'}):vacio('Sin gastos en el período.')}</div>
  <div class="card"><h2>Ingresos y gastos</h2>${App.chart('bar',x.serie.map(s=>mesTxt(s.mes)),[{label:'Ingresos',data:x.serie.map(s=>s.ing)},{label:'Gastos',data:x.serie.map(s=>s.gas)}])}</div>
  <div class="card"><h2>Patrimonio e inversiones</h2>${App.chart('line',x.serie.map(s=>mesTxt(s.mes)),[{label:'Patrimonio',data:x.serie.map(s=>s.pat)},{label:'Inversiones',data:x.serie.map(s=>s.inv)}])}</div></div>`;
};
const movs=r=>[['Ingreso',D.ingresos],['Gasto',D.gastos]].flatMap(([t,l])=>l.filter(m=>m.fecha>=r.desde&&m.fecha<=r.hasta).map(m=>({Fecha:m.fecha,Tipo:t,Concepto:m.concepto,Categoría:m.categoria,Estado:m.estado,Importe:m.monto,Moneda:C.mon(m)}))).sort((a,b)=>a.Fecha.localeCompare(b.Fecha));
const n2=v=>v===null?'':Math.round(v*100)/100;
App.excel=async()=>{
  App.toast('Preparando Excel…');
  try{await cargar(CDN+'xlsx/0.18.5/xlsx.full.min.js')}catch(e){return App.toast('No se pudo cargar la librería de Excel.')}
  const x=informe(),wb=XLSX.utils.book_new(),add=(n,aoa)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),n);
  const obj=(n,l,h)=>add(n,[h,...l.map(o=>h.map(k=>o[k]))]);
  add('Resumen',[['Informe',x.r.nombre],['Moneda',x.mon],['Tipo de cambio',C.cfg().tc],[],['Concepto',x.r.nombre,x.prev.nombre],...FILAS.map(([t,k])=>[t,n2(x.a[k]),n2(x.b[k])])]);
  add('Gastos por categoría',[['Categoría','Importe '+x.mon],...x.cats.map(([c,v])=>[c,n2(v)])]);
  add('Evolución',[['Mes','Ingresos','Gastos','Patrimonio','Inversiones'],...x.serie.map(s=>[s.mes,n2(s.ing),n2(s.gas),n2(s.pat),n2(s.inv)])]);
  obj('Movimientos',movs(x.r),['Fecha','Tipo','Concepto','Categoría','Estado','Importe','Moneda']);
  add('Inversiones',[['Instrumento','Tipo','Moneda','Cantidad','Capital','Valor','Resultado','Rendimiento %','Fuente cotización','Fecha cotización'],...D.inversiones.map(i=>{const r=C.rend(i);return[i.nombre,i.tipo,i.moneda,i.cantidad,n2(r.cap),n2(r.val),n2(r.g),n2(r.pct),r.cerr?'Cierre':r.q?r.q.fuente:'Sin cotización (al costo)',r.cerr?i.cierre.fecha:r.q?r.q.fecha:'']})]);
  if(await guardar(`informe ${x.r.nombre}.xlsx`,XLSX.write(wb,{type:'array',bookType:'xlsx'})))App.toast('Excel generado.');
};
App.pdf=async()=>{
  App.toast('Preparando PDF…');
  try{await cargar(CDN+'jspdf/2.5.1/jspdf.umd.min.js');await cargar(CDN+'jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js')}catch(e){return App.toast('No se pudo cargar la librería de PDF.')}
  const x=informe(),doc=new jspdf.jsPDF(),txt=s=>String(s).replace(/[\u00a0\u202f]/g,' ').replace(/−/g,'-').replace(/→/g,'>');
  doc.setFontSize(16);doc.text('Informe financiero: '+x.r.nombre,14,17);doc.setFontSize(10);doc.text(`Moneda ${x.mon} · TC ${C.cfg().tc} · generado el ${fecha(C.today())}`,14,24);
  const t=(head,body,y)=>{doc.autoTable({head:[head],body:body.map(r=>r.map(txt)),startY:y,headStyles:{fillColor:[11,138,91]},styles:{fontSize:9}});return doc.lastAutoTable.finalY+8};
  let y=t(['Concepto',x.r.nombre,x.prev.nombre],FILAS.map(([n,k])=>[n,k==='tasa'?pct(x.a[k]):money(x.a[k]),k==='tasa'?pct(x.b[k]):money(x.b[k])]),30);
  if(x.cats.length)y=t(['Categoría de gasto','Importe'],x.cats.map(([c,v])=>[c,money(v)]),y);
  y=t(['Mes','Ingresos','Gastos','Patrimonio','Inversiones'],x.serie.map(s=>[mesTxt(s.mes),money(s.ing),money(s.gas),money(s.pat),money(s.inv)]),y);
  const m=movs(x.r);if(m.length)t(['Fecha','Tipo','Concepto','Estado','Importe'],m.map(o=>[fecha(o.Fecha),o.Tipo,o.Concepto,o.Estado,money(o.Importe,o.Moneda)]),y);
  if(await guardar(`informe ${x.r.nombre}.pdf`,doc.output('blob')))App.toast('PDF generado.');
};
App.ics=()=>{
  const hoy=C.today(),l=C.agenda(hoy,C.addDays(hoy,120));
  if(!l.length)return App.toast('No hay fechas futuras para exportar.');
  const e=s=>String(s).replace(/([\\;,])/g,'\\$1').replace(/\r?\n/g,' ');
  const ev=l.map((x,i)=>['BEGIN:VEVENT',`UID:${x.ref||x.serie}-${x.fecha}@centrofinanciero`,`DTSTAMP:${hoy.replace(/-/g,'')}T000000Z`,`DTSTART;VALUE=DATE:${x.fecha.replace(/-/g,'')}`,`SUMMARY:${e(x.tipo+': '+x.titulo)}`,'BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${e(x.titulo)}`,`TRIGGER:-P${Math.max(0,Math.round(x.aviso??1))}D`,'END:VALARM','END:VEVENT'].join('\r\n'));
  guardar('vencimientos.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Centro financiero//ES',...ev,'END:VCALENDAR'].join('\r\n'));
};

/* --- datos y ajustes --- */
App.views.datos=()=>{
  const log=[...D.log].sort((a,b)=>b.hora.localeCompare(a.hora)).slice(0,100);
  const n=C.KINDS.filter(k=>k!=='log').reduce((t,k)=>t+D[k].length,0);
  const tcs=[...D.cambios].sort((a,b)=>b.fecha.localeCompare(a.fecha)).slice(0,20);
  return`<div class="grid dos"><div class="card"><h2>Copia de seguridad</h2><p>${n} registros guardados. Descargá una copia cada mes.</p><div class="acciones">${btn('backup','Descargar copia (.json)','pri')}${btn('copiar','Copiar al portapapeles')}</div><label>Restaurar desde un archivo<br><input type="file" id="archivo" accept=".json,application/json"></label></div>
  <div class="card"><h2>Privacidad y almacenamiento</h2><p>${Store.mode==='nube'?'Tus datos se guardan en una base de datos asociada a tu cuenta de Claude, en un espacio privado de tu usuario. Si compartís la app, cada persona ve solo sus propios datos.':'Los datos se guardan solo en este dispositivo, sin cuentas ni servidores. Si borrás la app o los datos de Safari, se pierden: guardá copias.'}</p><p class="sub">Cotizaciones: carga manual o importación CSV. Una API de mercado requiere un servidor propio.</p>${btn('borrarTodo','Borrar todos mis datos','danger mini')}</div></div>
  <div class="card" style="margin-bottom:14px"><h2>Tipos de cambio cargados</h2>${btn('tc','Cargar','mini pri')}${tabla(['Fecha','Cotización','>ARS por USD','Fuente',''],tcs.map(c=>`<tr><td>${fecha(c.fecha)}</td><td>${esc(c.tipo)}</td><td class="num">${money(c.valor,'ARS')}</td><td>${esc(c.fuente)}</td><td class="num">${btn('borrar','×','mini danger','cambios|'+c.id)}</td></tr>`),'Sin tipos de cambio.')}</div>
  <div class="card"><h2>Historial de modificaciones</h2>${tabla(['Cuándo','Acción','Detalle'],log.map(l=>`<tr><td>${esc(new Date(l.hora).toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'}))}</td><td>${esc(l.accion)}<span class="sub">${esc(l.tipo)}</span></td><td>${esc(l.detalle)}</td></tr>`),'Sin cambios todavía.')}</div>`;
};
function restaurar(file){
  if(file.size>5e6)return App.toast('El archivo es demasiado grande.');
  file.text().then(t=>{
    App.modal(`<h2>Restaurar copia</h2><p>"Combinar" agrega lo que falta. "Reemplazar" borra tus datos actuales y deja los de la copia.</p><div class="pie">${btn('cerrar','Cancelar')}<button id="comb" class="pri">Combinar</button><button id="reem" class="danger">Reemplazar</button></div>`);
    const run=r=>{try{const n=Store.restore(t,r);App.close();App.toast(n+' registros restaurados.')}catch(e){App.close();App.toast(e instanceof SyntaxError?'El archivo no es un JSON válido.':e.message)}};
    $('#comb').onclick=()=>run(false);$('#reem').onclick=()=>run(true);
  });
}

/* --- acciones --- */
const A={
  cerrar:()=>App.close(),cuenta:a=>App.editCuenta(a),transfer:a=>App.transferir(a),tc:()=>App.editTC(),
  borrarCuenta:id=>{
    const usa=['ingresos','gastos','aportes','transf','inversiones'].some(k=>D[k].some(x=>[x.cuentaId,x.origen,x.destino,x.cierre&&x.cierre.cuentaId].includes(id)));
    usa?App.toast('Esta cuenta tiene movimientos. Eliminalos o reasignalos primero.'):App.borrar('cuentas',id,'¿Eliminar la cuenta?');
  },
  mov:a=>{const[k,id]=a.split('|');App.editMov(k,id)},
  marcar:a=>{const[k,id]=a.split('|'),r=Store.find(k,id);Store.save(k,{...r,estado:k==='ingresos'?'recibido':'pagado',fecha:r.fecha>C.today()?C.today():r.fecha},k==='ingresos'?'Marcado cobrado':'Marcado pagado');App.close()},
  borrar:a=>{const i=a.indexOf('|');App.borrar(a.slice(0,i),a.slice(i+1))},
  presup:a=>App.editPresup(a),copiarPresup:()=>App.copiarPresup(),
  objetivo:a=>App.editObjetivo(a),aportar:a=>App.aportar(a,1),retirar:a=>App.aportar(a,-1),borrarObjetivo:a=>App.borrarObjetivo(a),
  compra:a=>App.editCompra(a),recalcBase:()=>{delete filtros.plan;App.render()},
  evento:a=>{const[id,f]=(a||'').split('|');App.editEvento(id,f)},dia:a=>App.verDia(a),
  registrar:a=>App.registrar(...a.split('|')),
  hecho:a=>{const[id,f]=a.split('|'),e=Store.find('eventos',id);Store.save('eventos',{...e,hechos:{...e.hechos,[f]:true}},'Marcado como hecho');App.close()},
  calmes:a=>{filtros.cal=C.addM(filtros.cal,+a);App.render()},ics:()=>App.ics(),
  inv:a=>App.editInv(a),cotizar:a=>App.cotizar(a),cerrarInv:a=>App.cerrarInv(a),importCot:()=>App.importCot(),
  reabrir:id=>App.confirm('¿Reabrir la posición? Se anula el ingreso del cierre.',()=>Store.save('inversiones',{...Store.find('inversiones',id),cierre:null},'Posición reabierta')),
  pdf:()=>App.pdf(),excel:()=>App.excel(),
  backup:async()=>{if(await guardar(`copia finanzas ${C.today()}.json`,Store.backup())){try{localStorage.setItem('finanzas.backup',Date.now())}catch(e){}App.render();App.toast('Copia generada.')}},
  copiar:()=>navigator.clipboard.writeText(Store.backup()).then(()=>App.toast('Copia en el portapapeles.'),()=>App.toast('El navegador no permitió copiar.')),
  borrarTodo:()=>App.confirm('Se borran todos tus datos y no se puede deshacer. Descargá una copia antes.',()=>{Store.wipe();App.toast('Datos borrados.')},'Borrar todo'),
  cargarRapido:a=>{App.close();a==='inv'?App.editInv():App.editMov(a)}
};

App.start=()=>{
  const listo=()=>['nube','local'].includes(Store.mode);
  const estados={nube:'● Guardado en tu cuenta',local:'● Guardado en este navegador',lento:'Sin respuesta del servidor. Esperando…','sin-acceso':'Sin acceso a tus datos',cargando:'Conectando…'};
  const status=()=>{
    $('#estado').textContent=estados[Store.mode];
    if(Store.mode==='sin-acceso')$('#view').innerHTML=vacio('No se pudo abrir tu base de datos privada. Iniciá sesión en Claude y volvé a abrir la app.');
    if(Store.mode==='lento')$('#view').innerHTML=vacio('Todavía no se pueden leer tus datos. Se muestran apenas responda el servidor.');
  };
  Store.onError=m=>App.toast(m);
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]'),t=e.target.closest('[data-tab]');
    if(e.target.id==='burger')document.body.classList.add('menu');
    else if(e.target.id==='veil')document.body.classList.remove('menu');
    else if(e.target.id==='tema'){const dark=document.documentElement.dataset.theme?document.documentElement.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;if(listo())Store.save('ajustes',{...C.cfg(),id:'main',tema:dark?'light':'dark'})}
    else if(e.target.id==='modal')App.close();
    else if(t){
      const v=t.dataset.tab;
      if(v==='menu')document.body.classList.add('menu');
      else if(v==='+'){if(listo())App.modal(`<h2>Cargar</h2><div class="pie" style="justify-content:flex-start">${btn('cargarRapido','Gasto','pri','gastos')}${btn('cargarRapido','Ingreso','','ingresos')}${btn('cargarRapido','Inversión','','inv')}${btn('cerrar','Cancelar')}</div>`)}
      else if(listo())App.go(v);
    }
    else if(a&&listo())A[a.dataset.act](a.dataset.arg||undefined);
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')App.close()});
  document.addEventListener('change',e=>{
    const t=e.target,d=t.dataset;
    if(!listo())return;
    if(t.id==='moneda'){delete filtros.plan;Store.save('ajustes',{...C.cfg(),id:'main',moneda:t.value})}
    else if(t.id==='tc')Store.save('ajustes',{...C.cfg(),id:'main',tc:t.value});
    else if(t.id==='archivo'&&t.files[0])restaurar(t.files[0]);
    else if(d.filtro){const[k,n]=d.filtro.split('|');filtros[k][n]=t.value;App.render()}
    else if(d.inf){filtros.inf[d.inf]=d.inf==='tipo'?t.value:+t.value;if(d.inf==='tipo')filtros.inf.n=t.value==='mensual'?+C.today().slice(5,7):t.value==='trimestral'?Math.ceil(+C.today().slice(5,7)/3):1;App.render()}
    else if('presupmes'in d){if(C.validDate(t.value+'-01')){filtros.presup=t.value;App.render()}}
    else if(d.sim){const v=App.parseNum(t.value);if(isFinite(v)){filtros.plan[d.sim]=Math.max(-99,v);App.render()}else App.toast('Ingresá un número.')}
  });
  addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(listo()&&v!==App.view)App.go(v)});
  Store.init(()=>{
    if(!listo())return;
    const v=location.hash.slice(1);
    if(App.views[v]&&v!==App.view)App.go(v);else App.render();
  },status);
};
})();
