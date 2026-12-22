const {ok,equal,deepStrictEqual}=require('node:assert/strict');
const lab=require('./model.js');
const unique=new Set(),addrs=new Set();
const ip4=ip=>ip.split('.').reduce((n,i)=>n*256+(+i),0);
let hops=0,steps=0;
for(const {a,b,mask,type} of lab.circuits){
 const blockSize=2**(32-mask);
 equal(Math.floor(ip4(a.ip)/blockSize),Math.floor(ip4(b.ip)/blockSize));
 for(const p of [a,b]){
  ok(!unique.has(p.label));unique.add(p.label);
  ok(!addrs.has(p.ip));addrs.add(p.ip);
  ok(ip4(p.ip)%blockSize!==0&&ip4(p.ip)%blockSize!==blockSize-1);
 }
 deepStrictEqual(lab.interfaces(b.id,a.id),{out:b,into:a,mask,type});
}
for(const x of lab.loopback.filter(Boolean)){ok(!addrs.has(x));addrs.add(x);}
equal(unique.size,22);equal(addrs.size,31);
lab.scenarios.forEach((_,i)=>lab.build(i).forEach(e=>{
 steps++;
 if(e.from===e.to)return;
 const pair=lab.interfaces(e.from,e.to);ok(pair);
 deepStrictEqual([pair.out.ip,pair.into.ip],lab.link(e.from,e.to));hops++;
 if(e.kind==='OPEN')equal(e.fields.find(([k])=>k==='Router ID')[1],lab.loopback[e.from]);
}));
console.log({steps,hops,routers:lab.loopback.filter(Boolean).length,links:lab.circuits.length,endpoints:unique.size});
