'use strict';
// Generate the five-AS reference drawing with Node and sharp.
const sharp = require('sharp');
const lab = require('./model.js');
const ink='#102b43',muted='#476279',blue='#235ebd',teal='#007766',grey='#536d86',violet='#7443b4',ochre='#995405';
const colors={LAN:grey,iBGP:teal,eBGP:blue};
let svg='',height;
const add=s=>{svg+=s+'\n'};
function rect(x,y,w,h,r,fill,stroke='none',sw=1.5){
 add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
}
function txt(x,y,s,size=22,color=ink,weight=400,align='start',mono=false){
 add(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${align}" font-family="DejaVu Sans${mono?' Mono':''}">${s.replaceAll('&','&amp;').replaceAll('<','&lt;')}</text>`);
}
function path(d,c,w=4,dash=''){
 add(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${dash?'stroke-dasharray="'+dash+'"':''}/>`);
}
function dot(x,y,c){add(`<circle cx="${x}" cy="${y}" r="7" fill="${c}" stroke="#fff" stroke-width="2"/>`)}
function start(h,title,sub,key){
 height=h;svg='';
 add(`<svg width="1400" height="${h}" viewBox="0 0 1400 ${h}" xmlns="http://www.w3.org/2000/svg"><title>${title}</title>`);
 rect(0,0,1400,h,0,'#ffffff');
 txt(46,69,title,46,ink,700);
 txt(48,113,sub,23,muted);
 for(const [x,label,c,d] of key){
  path('M'+x+' 56h54',c,4,d);
  txt(x+67,64,label,22,c,700);
 }
}
async function save(name){
 add('</svg>');
 const img=sharp(Buffer.from(svg),{density:144});
 await img.png({compressionLevel:9}).toFile(require('path').join(__dirname,name+'.png'));
 if(process.env.REVIEW)await img.resize(1020).png().toFile(process.env.REVIEW+'/'+name+'-review.png');
}
function symbol(x,y,type,c){
 add(`<g transform="translate(${x} ${y})">`);
 const w='#ffffff';
 if(type==='router'){
  add(`<path d="M-33 -10a33 14 0 0 1 66 0v22a33 14 0 0 1 -66 0z" fill="${c}"/><ellipse cx="0" cy="-10" rx="33" ry="14" fill="${c}" stroke="#fff" stroke-width="1.5"/>`);
  path('M-18 -17L17 -3m-2 -6l3 6h-10M18 -17L-17 -3m10 0h-11l3 -6',w,2.8);
  path('M-23 12l5 1m6 1l5 1',w,2.6);
 }else if(type==='server'){
  for(let j=-1;j<=1;j++){
   rect(-24,16*j-7,48,14,3,c);
   path('M-15 '+16*j+'h6m19 0h3',w,2.5);
  }
 }else if(type==='pc'){
  rect(-29,-23,58,39,5,c);
  rect(-24,-18,48,27,1,w);
  path('M0 16v8m-14 0h28',c,5);
 }else if(type==='switch'){
  rect(-34,-20,68,40,6,c);
  path('M-21 -10h42l-5 -4M21 -3h-42l5 -4',w,2.5);
  for(let i=0;i<6;i++)rect(-26+i*9.2,6,6,6,1,w);
 }else{
  rect(-30,-23,60,46,5,c);
  path('M-30 -8h60M-30 8h60M0 -23v15M-15 -8v16m30 -16v16M0 8v15',w,3.4);
 }
 add('</g>');
}
function card(x,y,w,title,sub,type,c,ts=29,ss=20){
 const start=x-w/2;
 rect(start,y-44,w,94,15,'#deebf2');
 rect(start,y-47,w,94,15,'#fff',c,2);
 symbol(start+53,y,type,c);
 txt(start+103,y-4,title,ts,ink,700);
 txt(start+103,y+26,sub,ss,muted,500,'start',type==='router'||type==='pc'||type==='server');
}
function pair(x,y,l1,l2,c,align='start',sz=22){
 txt(x,y,l1,22,c,700,align);
 txt(x,y+29,l2,sz,ink,400,align,true);
}
function edge(x,y,x2,y2,c,dash='',d=''){
 path(d||`M${x} ${y} L${x2} ${y2}`,c,4.2,dash);
 dot(x,y,c);dot(x2,y2,c);
}
const M=700,L=250,R=1150;
async function five(){
 start(1930,'BGP interface topology','5 autonomous systems   /   9 routers   /   11 links   •   Lab prefix 10.1.1.0/24',[[858,'iBGP',teal,'10 8'],[1030,'eBGP',blue],[1210,'LAN',grey]]);
 rect(42,151,1316,586,24,'#f0faf7','#abdbce',2);
 rect(42,752,641,269,24,'#f1f6ff','#bdd2ef',2);
 rect(717,752,641,269,24,'#f1f6ff','#bdd2ef',2);
 rect(42,1042,1316,218,24,'#f7f4ff','#d4c7ec',2);
 rect(42,1300,1316,545,24,'#fff9ee','#ebcf9d',2);
 function zone(x,y,id,name,c){
  txt(x,y,'AS '+id,25,c,700);
  txt(x,y+32,name,22,muted);
 }
 zone(74,195,65001,'Customer A',teal);
 zone(74,791,65002,'Transit',blue);
 zone(750,791,65003,'Transit',blue);
 zone(74,1096,65004,'Transit',violet);
 zone(74,1354,65005,'Customer B',ochre);
 const pos=[[M,225],[M,425],[L,613],[R,613],[M,1423],[R,1597],[L,1597],[L,894],[R,894],[M,1137],[R,1775]];
 for(const [id,[x,y]] of pos.entries()){
  const c=[teal,teal,teal,teal,ochre,ochre,ochre,blue,blue,violet,ochre][id];
  if(lab.loopback[id])card(x,y,344,lab.names[id],'Lo0  '+lab.loopback[id]+'/32','router',c,30,20);
  else card(x,y,344,id===0?'Web server':'Client PC',id===0?'GW  10.1.1.1':'GW  10.5.5.1',id===0?'server':'pc',c,26,19);
 }
 const label=(i,n,x,y,align='start')=>{
  const link=lab.circuits[i],p=link[n];pair(x,y,p.port,p.ip+'/'+link.mask,colors[link.type],align);
 };
 function vertical(i){
  const {a,b,type}=lab.circuits[i], [x,y]=pos[a.id],v=pos[b.id][1];
  edge(x,y+47,x,v-47,colors[type]);
  if(x===M){
   label(i,'a',x+24,y+76);
   label(i,'b',x-24,v-92,'end');
  }else if(i===10){
   label(i,'a',x-24,y+76,'end');
   label(i,'b',x+24,v-92);
  }else{
   const left=x===L;
   label(i,'a',x+(left?24:-24),y+76,left?'start':'end');
   label(i,'b',x+(left?24:-24),v-93,left?'start':'end');
  }
 }
 function branch(i,reverse=false){
  const {a,b,type}=lab.circuits[i],v=reverse?-1:1;
  const [,y]=pos[reverse?b.id:a.id], [x,y2]=pos[reverse?a.id:b.id];
  const side=x===L?-1:1,px=M+side*172,py=y2-v*47;
  edge(px,y,x,py,colors[type],type==='iBGP'?'10 8':'',`M${px} ${y} H${x-side*21} Q${x} ${y} ${x} ${y+v*21} V${py}`);
  label(i,reverse?'b':'a',px+side*48,y+(reverse?33:-45),side<0?'end':'start');
  label(i,reverse?'a':'b',x-side*24,py+(reverse?31:-46),side<0?'start':'end');
 }
 [0,3,4,7,10].forEach(vertical);
 [1,2,8,9].forEach(i=>branch(i));branch(5,true);branch(6,true);
 txt(644,908,'Local pref. 200',20,blue,700,'end');txt(644,938,'Preferred at P4',19,muted,400,'end');
 txt(754,908,'Local pref. 100',20,blue,700);txt(754,938,'Backup at P4',19,muted);
 txt(76,1787,'Gi = GigabitEthernet     •     Lo0 = Loopback0     •     GW = gateway',20,muted);
 txt(44,1896,'Each router uses its Loopback0 address as its BGP router ID. Neighbours peer using the link IPs.',23,ink,500);
 await save('BGP-Interface-Topology');
}
five().catch(e=>{console.error(e);process.exitCode=1});
