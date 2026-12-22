'use strict';
(()=>{
const $=id=>document.getElementById(id);
const {names,asns,links,scenarios,stateHelp,stages,build}=Lab;
const colors={TCP:'#81bdff',OPEN:'#81bdff',KEEPALIVE:'#81bdff',FSM:'#81bdff',UPDATE:'#5de5be',WITHDRAW:'#ff8587',FAILURE:'#ff8587',REPLACE:'#ffcf78',DATA:'#c5a4ff',DROP:'#ff8587',DECISION:'#ffcf78',NOTIFICATION:'#ff8587'};
const stories=scenarios.map((_,i)=>build(i));
let mode=0,events=stories[0],index=0,timer=null,playing=false,animation=null;
const nav=$('nav');
function button(parent,label,fn){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.appendChild(b);return b;
}
scenarios.forEach(([label],i)=>button(nav,label,()=>choose(i)));
function pause(){
 clearTimeout(timer);timer=null;playing=false;$('play').textContent='Play';
}
function choose(n,start=0){
 pause();mode=n;events=stories[n];index=start;$('wire').open=false;$('jump').open=false;
 $('stepList').innerHTML='';
 events.forEach((e,i)=>{
  const label=names[e.from]+(e.from!==e.to?' → '+names[e.to]:'')+' · '+e.title;
  const b=button($('stepList'),label,()=>{seek(i);$('jump').open=false});
  const number=document.createElement('span');number.textContent=i===0?'↺':String(i+1);
  b.prepend(number);if(!i)b.setAttribute('aria-label','Restart this scenario');
 });
 render();
}
function seek(i,auto=false){
 if(!auto)pause();
 index=Math.max(0,Math.min(i,events.length-1));render();
}
function advance(){
 if(index===events.length-1)choose((mode+1)%stories.length);
 else seek(index+1);
}
function schedule(){
 clearTimeout(timer);
 if(!playing)return;
 if(index===events.length-1){pause();return}
 timer=setTimeout(()=>{seek(index+1,true);schedule()},Number($('speed').value));
}
$('play').onclick=()=>{
 if(playing){pause();return}
 if(index===events.length-1)seek(0);
 playing=true;$('play').textContent='Pause';seek(index+1,true);schedule();
};
$('back').onclick=()=>seek(index-1);
$('next').onclick=advance;
$('reset').onclick=()=>seek(0);
$('replay').onclick=()=>{pause();draw(events[index],true)};
$('progress').oninput=e=>seek(+e.target.value);
$('speed').onchange=()=>{if(playing)schedule()};
$('normal').onclick=()=>choose(0);
$('fail').onclick=()=>choose(5);
$('expire').onclick=()=>choose(5,stories[5].length-3);
$('map').addEventListener('click',advance);
$('map').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();advance()}});
document.addEventListener('keydown',e=>{
 if($('plans').open)return;
 if(['INPUT','SELECT','BUTTON','SUMMARY'].includes(e.target.tagName))return;
 if(e.key==='ArrowLeft'){e.preventDefault();seek(index-1)}
 if(e.key==='ArrowRight'){e.preventDefault();advance()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
const {circuits,interfaces,loopback}=Lab;
const order=[1,2,3,7,8,9,4,5,6];
$('addresses').innerHTML=circuits.map(({a,b,mask,type})=>{
 const cell=p=>'<td>'+p.label+'<code>'+p.ip+'/'+mask+'</code></td>';
 return '<tr>'+cell(a)+cell(b)+'<td>'+type+'</td></tr>';
}).join('');
$('loopbackRows').innerHTML=order.map(i=>'<tr><td>'+names[i]+'</td><td>'+asns[i]+'</td><td>'+loopback[i]+'/32</td></tr>').join('');
const plans=$('plans'),drawing=$('drawing'),photo=$('planImg');
const drawings=[
 ['BGP-Interface-Topology.png','Five-AS lab showing router interfaces, host gateways and Loopback0 addresses. The full address list is below the packet walk.','Loopback0 identifies each router. BGP sessions use the link IPs.']
];
let zoom=1,pictureHeight=1930;
const minScale=()=>Math.min(1,Math.max(.1,(drawing.clientHeight-2)*1400/(drawing.clientWidth*pictureHeight)));
function setZoom(value,point,reset=false){
 const old=photo.getBoundingClientRect(),area=drawing.getBoundingClientRect();
 const x=point?point.clientX-area.left:drawing.clientWidth/2;
 const y=point?point.clientY-area.top:drawing.clientHeight/2;
 const u=(x+area.left-old.left)/(old.width||1),v=(y+area.top-old.top)/(old.height||1);
 zoom=Math.min(5,Math.max(minScale(),value));
 photo.style.width=(100*zoom)+'%';
 photo.style.cursor=zoom<=1?'zoom-in':'zoom-out';
 $('smaller').disabled=zoom<=minScale()+0.001;$('bigger').disabled=zoom>=5;
 $('zoomValue').textContent=Math.round(zoom*100)+'%';
 drawing.scrollLeft=reset?0:photo.offsetWidth*u-x;
 drawing.scrollTop=reset?0:photo.offsetHeight*v-y;
}
function selectPlan(n){
 const [file,alt,base]=drawings[n],event=events[index];
 const hop=interfaces(event.from,event.to);
 let context='';
 if(n===0){
  const label=val=>val.label+' ('+val.ip+')';
  context=hop?label(hop.out)+' → '+label(hop.into)+'. ':loopback[event.from]?names[event.from]+' · Lo0 '+loopback[event.from]+'/32. ':'';
 }
 $('planSummary').textContent=context+base;
 $('savePlan').href=file;$('savePlan').download=file;
 pictureHeight=1930;photo.alt=alt;photo.width=1400;photo.style.aspectRatio='1400 / '+pictureHeight;
 photo.src=file;setZoom(1,null,true);
}
$('interfaces').onclick=()=>{pause();plans.showModal();selectPlan(0)};
$('closePlans').onclick=()=>plans.close();
$('bigger').onclick=()=>setZoom(zoom*1.5);
$('smaller').onclick=()=>setZoom(zoom/1.5);
$('fit').onclick=()=>setZoom(0,null,true);
photo.onclick=e=>setZoom(zoom>1?1:zoom<1?1:Math.max(1.6,Math.min(4,1130/drawing.clientWidth)),e);
plans.addEventListener('click',e=>{
 if(e.target!==plans)return;
 const box=plans.getBoundingClientRect();
 if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)plans.close();
});
function deviceConfig(id){
 const lines=['! '+names[id],'interface Loopback0',' description BGP_ROUTER_ID',' ip address '+loopback[id]+' 255.255.255.255','!'];
 for(const {a,b,mask} of circuits){
  if(a.id!==id&&b.id!==id)continue;
  const [local,remote]=a.id===id?[a,b]:[b,a];
  lines.push('interface '+local.port.replace('Gi','GigabitEthernet'),' description TO_'+names[remote.id]+'_'+remote.port,' ip address '+local.ip+' '+(mask===24?'255.255.255.0':'255.255.255.252'),' no shutdown','!');
 }
 if(id===9)lines.push('ip prefix-list CUSTOMER-A permit 10.1.1.0/24','route-map PREFER-P2 permit 10',' match ip address prefix-list CUSTOMER-A',' set local-preference 200','route-map PREFER-P2 permit 20','!');
 lines.push('router bgp '+asns[id],' bgp router-id '+loopback[id]);
 for(const [a,b,x,y] of links){
  if(a!==id&&b!==id)continue;
  const peer=a===id?b:a,addr=a===id?y:x;
  if(!asns[peer])continue;
  lines.push(' neighbor '+addr+' remote-as '+asns[peer]);
  if(id===9&&peer===7)lines.push(' neighbor '+addr+' route-map PREFER-P2 in');
  if(id===4&&asns[peer]===65005)lines.push(' neighbor '+addr+' next-hop-self');
 }
 if(id===1)lines.push(' network 10.1.1.0 mask 255.255.255.0');
 return lines.concat('!').join('\n');
}
for(const id of order)$('configPick').add(new Option(names[id]+' · AS '+asns[id],String(id)));
$('configPick').add(new Option('All routers','all'));
function updateConfig(){
 const id=$('configPick').value;
 $('config').textContent=id==='all'?order.map(deviceConfig).join('\n\n'):deviceConfig(Number(id));
}
$('configPick').onchange=updateConfig;
updateConfig();
function showEndpointFields(e){
 const h=interfaces(e.from,e.to);
 if(h){
  const label=p=>p.label+' · '+p.ip+'/'+h.mask;
  return [['From interface',label(h.out)],['To interface',label(h.into)]];
 }
 return loopback[e.from]?[['Loopback0',loopback[e.from]+'/32']]:[];
}
stages.forEach(([name],i)=>button($('pipeline'),name,()=>showStage(i)));
function showStage(i){
 [...$('pipeline').children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 $('pipeText').textContent=i>=0?stages[i][1]:'Select a stage to see how a router processes a route after the BGP session is established.';
}
function draw(e,animate=true){
 if(animation!==null)cancelAnimationFrame(animation);
 animation=null;
 const svg=$('map'),small=svg.getBoundingClientRect().width<650;
 const w=small?370:860,h=small?392:356;
 const pt=small?[[326,34],[182,47],[65,82],[305,82],[185,310],[264,357],[67,357],[65,167],[305,167],[185,238],[335,357]]:[[96,267],[96,177],[206,94],[206,264],[685,177],[795,94],[795,264],[375,94],[375,264],[544,177],[795,178]];
 const areas=small?[[7,6,356,104,21,26,'AS 65001 · Customer A'],[7,136,116,87,65,211,'AS 65002'],[247,136,116,87,305,211,'AS 65003'],[129,184,112,86,185,203,'AS 65004'],[7,287,356,100,20,308,'AS 65005 · B']]:[[10,12,249,330,29,40,'AS 65001 · Customer A'],[302,12,146,140,375,40,'AS 65002'],[302,204,146,138,375,233,'AS 65003'],[478,104,132,148,544,133,'AS 65004'],[631,12,219,330,650,40,'AS 65005 · Customer B']];
 const cols=['#53ddbe','#8ab5fa','#8ab5fa','#d0b1ff','#ffcb7f'],owner=[0,0,0,0,4,4,4,1,2,3,4];
 const rad=small?18:23,c=colors[e.kind],r=e.route;
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 svg.setAttribute('aria-label',e.title+'. Tap to advance.');
 let out='<title>'+e.title+'</title><desc>'+e.description+'</desc>';
 const text=(x,y,str,size,col,anchor='middle',weight=500)=>'<text x="'+x+'" y="'+y+'" fill="'+col+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+str+'</text>';
 for(const [j,[x,y,b,d,tx,ty,n]] of areas.entries()){
  out+='<rect x="'+x+'" y="'+y+'" width="'+b+'" height="'+d+'" rx="16" fill="'+cols[j]+'" fill-opacity=".055" stroke="'+cols[j]+'" stroke-opacity=".45" stroke-width="1.3"/>';
  out+=text(tx,ty,n,small?13.3:16.5,cols[j],j===0||j===4?'start':'middle',650);
 }
 const same=(a,b,i,j)=>a===i&&b===j||a===j&&b===i;
 const selected=r.best===2?[[1,2],[2,7],[7,9]]:r.best===3?[[1,3],[3,8],[8,9]]:[];
 if(r.r4)selected.push([9,4]);
 if(r.r5)selected.push([4,5]);
 if(r.r6)selected.push([4,6]);
 function line(x,y,u,v,col,width,opacity,dashed=''){
  return '<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+col+'" stroke-width="'+width+'" opacity="'+opacity+'" stroke-linecap="round" '+(dashed?'stroke-dasharray="'+dashed+'"':'')+'/>';
 }
 for(const [a,b] of links){
  const [x,y]=pt[a],[u,v]=pt[b];
  const active=same(a,b,e.from,e.to);
  const down=r.broken&&same(a,b,2,7)||r.lost&&same(a,b,0,1);
  const best=selected.some(([i,j])=>same(a,b,i,j));
  const base=down?'#ff737c':active?c:best?'#44b99d':'#647e9a';
  out+=line(x,y,u,v,base,active?3.7:best?2.7:1.8,down?0.85:active?1:best?0.77:0.82,down?'5 5':'');
  if(down){
   const mx=(x+u)/2,my=(y+v)/2;
   out+='<circle cx="'+mx+'" cy="'+my+'" r="10" fill="#431d2e" stroke="#ff8181"/>';
   out+=line(mx-4,my-4,mx+4,my+4,'#ff8181',2.4,1)+line(mx-4,my+4,mx+4,my-4,'#ff8181',2.4,1);
  }
 }
 if(!small){
  out+=text(96,311,'10.1.1.10',15,'#a3dcca')+text(795,222,'10.5.5.20',15,'#e7c68c')+text(375,136,'Provider A',15,'#adcaee')+text(375,307,'Provider B',15,'#adcaee')+text(544,222,'Transit',15,'#cfb9e6');
  out+=text(291,77,'eBGP',14,'#a8bdd4')+text(291,247,'eBGP',14,'#a8bdd4')+text(613,160,'eBGP',14,'#a8bdd4')+text(108,113,'iBGP',14,'#92b4bc')+text(708,111,'iBGP',14,'#c9af85');
 }
 pt.forEach(([x,y],i)=>{
  const host=i===0||i===10,focus=i===e.from||i===e.to;
  const bg=focus?c:cols[owner[i]];
  out+='<g><title>'+names[i]+(host?' · Host':' · AS '+asns[i])+'</title>';
  if(focus)out+='<circle cx="'+x+'" cy="'+y+'" r="'+(rad+5)+'" fill="'+bg+'" fill-opacity=".09" stroke="'+bg+'" stroke-opacity=".48" stroke-width="1.6"/>';
  if(host){
   const ww=small?42:55;
   out+='<rect x="'+(x-ww/2)+'" y="'+(y-15)+'" width="'+ww+'" height="30" rx="8" fill="#142a3d" stroke="'+bg+'" stroke-width="'+(focus?2.5:1.5)+'"/>';
  }else out+='<circle cx="'+x+'" cy="'+y+'" r="'+rad+'" fill="'+(focus?'#21394b':'#14253c')+'" stroke="'+bg+'" stroke-width="'+(focus?2.8:1.7)+'"/>';
  out+=text(x,y+(small?4.8:5.5),names[i],small?13.5:16.8,focus?bg:'#e6f1ff','middle',700)+'</g>';
 });
 const [ax,ay]=pt[e.from],[bx,by]=pt[e.to];
 const reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 let position;
 if(e.from!==e.to){
  const d=Math.hypot(bx-ax,by-ay),dx=(bx-ax)/d,dy=(by-ay)/d;
  const start=rad+5,end=d-rad-6,angle=Math.atan2(dy,dx)*180/Math.PI;
  out+='<g id="packet" data-src="'+names[e.from]+'" data-dst="'+names[e.to]+'"><circle r="15" fill="'+c+'" opacity=".18"/><g transform="rotate('+angle+')"><path d="M-10 -7H3L12 0L3 7H-10Z" fill="'+c+'" stroke="#081423" stroke-width="1.5"/><path d="M-6 -3 L0 1 L4 -3" fill="none" stroke="#10233a" stroke-width="1.6"/></g></g>';
  svg.innerHTML=out;
  const marker=$('packet');
  position=t=>{
   const len=start+(end-start)*t;
   marker.setAttribute('transform','translate('+(ax+dx*len)+' '+(ay+dy*len)+')');
  };
 }else{
  out+='<circle id="pulse" cx="'+ax+'" cy="'+ay+'" r="'+(rad+4)+'" stroke="'+c+'" fill="none" stroke-width="2" opacity=".65"/>';
  svg.innerHTML=out;
  const pulse=$('pulse');
  position=t=>{pulse.setAttribute('r',rad+4+11*t);pulse.setAttribute('opacity',0.8*(1-t))};
 }
 if(!animate||reduce){position(1);return}
 position(0);
 let start;
 function frame(now){
  if(start===undefined)start=now;
  const t=Math.min(1,(now-start)/(e.from===e.to?720:1050));
  position(t*t*(3-2*t));
  if(t<1)animation=requestAnimationFrame(frame);
  else animation=null;
 }
 animation=requestAnimationFrame(frame);
}
function showRoute(r){
 function row(peer,available,path,lp){
  const best=r.best===peer;
  const status=typeof available==='string'?available:available?(best?'Best':'Backup'):'Absent';
  return '<tr class="'+(best?'best':!available?'gone':'')+'"><td>P'+peer+'</td><td><code>'+(available?path:'—')+'</code></td><td>'+(available&&available!=='Received'?lp:'—')+'</td><td>'+status+'</td></tr>';
 }
 $('rib').innerHTML=row(2,r.p2,'65002 65001',200)+row(3,r.p3,'65003 65001',100);
 $('routeNote').textContent=r.best===2?'Selected next hop 192.0.2.9 via P2.':r.best===3?'Selected next hop 192.0.2.13 via P3.':r.p2||r.p3?'Best-path decision pending.':'No selected path to this /24.';
 const aspath=n=>n===2?'65004 65002 65001':n===3?'65004 65003 65001':'No route';
 const peer=n=>n?'Via R4':'No route';
 $('downstream').innerHTML='<div>R4 AS_PATH &nbsp; <strong class="mono">'+aspath(r.r4)+'</strong></div><div>R5 &nbsp; <strong>'+peer(r.r5)+'</strong> &nbsp; · &nbsp; R6 &nbsp; <strong>'+peer(r.r6)+'</strong></div>';
 if(r.broken&&r.best===2)$('downstream').innerHTML+='<div style="color:#ffcf78">P4 has not learned of the failure yet.</div>';
 if(r.lost&&r.best)$('downstream').innerHTML+='<div style="color:#ffcf78">Origin lost · convergence in progress</div>';
}
function render(){
 const e=events[index],r=e.route;
 document.documentElement.style.setProperty('--accent',colors[e.kind]);
 [...nav.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
 $('wideTitle').textContent=scenarios[mode][1];
 $('phoneTitle').textContent=e.kind==='TCP'?'TCP '+e.fields[0][1]:e.kind==='DATA'?e.fields[0][1]:e.kind==='REPLACE'?'Replacement UPDATE':e.kind==='WITHDRAW'?'Withdraw 10.1.1.0/24':e.kind==='UPDATE'?'UPDATE 10.1.1.0/24':e.from===e.to?e.title:e.kind;
 $('phonePath').textContent=names[e.from]+(e.from===e.to?' · Local':' → '+names[e.to]);
 $('widePlane').textContent=e.kind==='DATA'||e.kind==='DROP'?'Data plane':e.from===e.to?'Local event':'Control plane';
 $('stepCount').textContent='Step '+(index+1)+' / '+events.length;
 $('progress').max=events.length-1;$('progress').value=index;
 $('back').disabled=index===0;
 const next=events[index+1];
 $('next').textContent=!next?(mode===5?'Restart FSM':scenarios[mode+1][0]):next.from===next.to?'Next step':'Next packet';
 $('kind').textContent=({WITHDRAW:'EXPLICIT WITHDRAWAL',REPLACE:'IMPLICIT WITHDRAWAL',DECISION:'ROUTING DECISION'})[e.kind]||e.kind;
 $('hop').textContent=names[e.from]+(e.from===e.to?' · Local':' → '+names[e.to]);
 $('title').textContent=e.title;$('description').textContent=e.description;$('note').textContent=e.note;
 $('inspectTitle').textContent=e.from===e.to?'Router state':e.kind==='DATA'?'IP packet inspector':'Message inspector';
 $('fields').innerHTML=e.fields.concat(showEndpointFields(e)).map(([key,val])=>'<div class="field"><dt>'+key+'</dt><dd>'+val+'</dd></div>').join('');
 $('wire').hidden=!e.wire;
 if(e.wire){
  $('hex').textContent=e.wire.hex;
  $('wireDesc').textContent='Illustrative '+e.wire.length+'-byte UPDATE excluding TCP and IP headers. The 16-byte marker is followed by the two-byte length and message type 02.';
  $('wireEnd').textContent=e.kind==='WITHDRAW'?'00 04 gives the withdrawn-routes length. 18 0A 01 01 encodes 10.1.1.0/24. The final 00 00 means zero path-attribute bytes.':'The final 18 0A 01 01 encodes the /24. The speakers support four-octet AS numbers.';
 }
 $('stateName').textContent=r.fsm;
 $('stateName').style.color=r.fsm==='Established'?'#5de5be':r.fsm==='Active'?'#ffcf78':'#81bdff';
 $('fsm').innerHTML=['Idle','Connect','OpenSent','OpenConfirm','Established'].map(x=>'<span class="'+(x===r.fsm?'chosen':'')+'">'+x+'</span>').join('')+'<span class="branch '+(r.fsm==='Active'?'chosen':'')+'">Retry branch · Active → Connect</span>';
 $('stateHelp').textContent=stateHelp[r.fsm];
 $('hold').textContent=r.hold?r.hold+' s':r.fsm==='OpenSent'?'Pending':'Off';
 $('keep').textContent=r.hold?'30 s':'Off';
 $('retry').textContent=['Active','Connect'].includes(r.fsm)?'120 s':'Off';
 showRoute(r);showStage(e.stage);
 [...$('stepList').children].forEach((b,i)=>b.setAttribute('aria-current',String(i===index)));
 draw(e);
}
choose(0);
let lastWidth=$('map').getBoundingClientRect().width;
function resize(){
 const width=$('map').getBoundingClientRect().width;
 if(Math.abs(width-lastWidth)>1){lastWidth=width;draw(events[index],false)}
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe($('map'));
else window.addEventListener('resize',resize);
})();
