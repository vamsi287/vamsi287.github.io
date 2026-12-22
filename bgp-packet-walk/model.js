'use strict';
const Lab=(()=>{
const names=['Web','R1','R2','R3','R4','R5','R6','P2','P3','P4','PC'];
const asns=[0,65001,65001,65001,65005,65005,65005,65002,65003,65004,0];
const prefix='10.1.1.0/24';
const links=[[0,1,'10.1.1.10','10.1.1.1'],[1,2,'10.0.12.1','10.0.12.2'],[1,3,'10.0.13.1','10.0.13.2'],[2,7,'192.0.2.1','192.0.2.2'],[3,8,'192.0.2.5','192.0.2.6'],[7,9,'192.0.2.9','192.0.2.10'],[8,9,'192.0.2.13','192.0.2.14'],[9,4,'192.0.2.17','192.0.2.18'],[4,5,'10.0.45.1','10.0.45.2'],[4,6,'10.0.46.1','10.0.46.2'],[5,10,'10.5.5.1','10.5.5.20']];
// Interfaces match the order and orientation of the physical links above.
const ports=[
 ['eth0','Gi0/0'],['Gi0/1','Gi0/0'],['Gi0/2','Gi0/0'],
 ['Gi0/1','Gi0/0'],['Gi0/1','Gi0/0'],['Gi0/1','Gi0/0'],
 ['Gi0/1','Gi0/1'],['Gi0/2','Gi0/0'],['Gi0/1','Gi0/0'],
 ['Gi0/2','Gi0/0'],['Gi0/1','eth0']
];
const loopback=asns.map((asn,i)=>asn?'10.255.0.'+i:null);
const circuits=links.map(([a,b,x,y],i)=>{
 const lan=!asns[a]||!asns[b];
 const end=(id,ip,port)=>({id,ip,port,label:names[id]+' '+port});
 return {a:end(a,x,ports[i][0]),b:end(b,y,ports[i][1]),mask:lan?24:30,type:lan?'LAN':asns[a]===asns[b]?'iBGP':'eBGP'};
});
function interfaces(src,dst){
 const circuit=circuits.find(({a,b})=>a.id===src&&b.id===dst||a.id===dst&&b.id===src);
 if(!circuit)return null;
 const {a,b,mask,type}=circuit;
 return a.id===src?{out:a,into:b,mask,type}:{out:b,into:a,mask,type};
}
function link(a,b){
 for(const [i,j,x,y] of links){
  if(i===a&&j===b)return[x,y];
  if(i===b&&j===a)return[y,x];
 }
 throw Error('Unknown link '+a+' to '+b);
}
const scenarios=[
 ['BGP FSM','Session establishment'],['UPDATE','Advertising the prefix'],['Packet flow','HTTPS request and reply'],['Link failure','Primary path fails'],['Withdraw','Origin prefix disappears'],['Retry & timers','TCP retry and hold expiry']
];
const stateHelp={
 Idle:'R2 waits for a start event. There is no established BGP session.',
 Connect:'R2 is attempting to establish TCP. A successful connection leads to OpenSent.',
 Active:'R2 listens for a connection and can retry TCP. A successful first attempt skips this state.',
 OpenSent:'R2 has sent its OPEN and is waiting to validate the peer’s OPEN.',
 OpenConfirm:'R2 accepted P2’s OPEN. It waits for P2’s KEEPALIVE.',
 Established:'Both speakers can exchange routes. A route can disappear while the BGP session stays up.'
};
const stages=[
 ['Input queue','TCP delivers BGP messages. The speaker checks message length, header, attributes and prefix encoding before using the route.'],
 ['Adj-RIB-In','Each neighbour has its own conceptual set of received routes. A withdrawal removes the matching path from that peer. Actual storage varies by implementation.'],
 ['Validation','Check for the local AS in AS_PATH and resolve NEXT_HOP. Optional RPKI origin validation separately tests whether the origin AS is authorised for the prefix.'],
 ['Import policy','Inbound policy accepts or rejects routes and assigns local attributes. P4 gives P2 a LOCAL_PREF of 200 and P3 a LOCAL_PREF of 100.'],
 ['Best path','P4 prefers the larger LOCAL_PREF when higher-priority factors tie. With equal preferences, AS_PATH length can help decide. MED plays no part in this lab.'],
 ['Loc-RIB / FIB','The Loc-RIB holds the selected BGP path. The system RIB compares route sources. The FIB holds resolved forwarding entries that user packets actually follow.'],
 ['Export policy','Policy controls which route a neighbour may learn. For regular eBGP here, the sender prepends its AS and sets NEXT_HOP. LOCAL_PREF stays inside the AS.'],
 ['Adj-RIB-Out','The router prepares a separate export for each neighbour. A change can produce an announcement, a replacement or a withdrawal. MRAI can pace transmission.']
];
function encode(path,nh,ib,withdraw){
 const p=[24,10,1,1],seq=path.length?[2,path.length,...path.flatMap(n=>[0,0,n>>8,n&255])]:[];
 const attrs=withdraw?[]:[64,1,1,0,64,2,seq.length,...seq,64,3,4,...nh.split('.').map(Number),...(ib?[64,5,4,0,0,0,100]:[])];
 const body=[0,withdraw?4:0,...(withdraw?p:[]),0,attrs.length,...attrs,...(withdraw?[]:p)];
 const bytes=[...Array(16).fill(255),0,19+body.length,2,...body];
 const lines=[];
 for(let i=0;i<bytes.length;i+=8)lines.push(bytes.slice(i,i+8).map(n=>n.toString(16).padStart(2,'0')).join(' ').toUpperCase());
 return{length:bytes.length,attr:attrs.length,hex:lines.join('\n')};
}
function build(mode){
 const events=[];
 const converged=mode>=2&&mode<=4,initial=converged?2:0;
 const state={fsm:mode===0?'Idle':'Established',p2:converged,p3:converged,best:initial,r4:initial,r5:initial,r6:initial,broken:false,lost:false,hold:mode===0?0:90};
 // Topology IDs never share a namespace with the routing snapshot.
 function step(from,to,kind,title,description,fields,note,stage=-1,wire=null){
  if(!Number.isInteger(from)||!Number.isInteger(to)||!names[from]||!names[to])throw Error('Invalid hop');
  if(from!==to)link(from,to);
  events.push({from,to,kind,title,description,fields,note,stage,wire,route:{...state}});
 }
 function local(id,kind,...rest){step(id,id,kind,...rest)}
 function update(a,b,path,desc,note,kind='UPDATE'){
  const [src,dst]=link(a,b),ib=asns[a]===asns[b],wd=kind==='WITHDRAW';
  const wire=encode(path,src,ib,wd);
  const fields=[['BGP message','UPDATE · Type 2'],['Session',ib?'iBGP':'eBGP'],['Source IP',src],['Destination IP',dst],['BGP length',wire.length+' bytes'],['Withdrawn length',wd?'4 bytes':'0 bytes'],['Withdrawn routes',wd?prefix:'None'],['Path attributes',wire.attr+' bytes']];
  if(!wd){
   fields.push(['ORIGIN','IGP (0)'],['AS_PATH',path.length?path.join(' '):'Empty'],['NEXT_HOP',src]);
   if(ib)fields.push(['LOCAL_PREF','100']);
  }
  fields.push(['Reachable NLRI',wd?'None':prefix]);
  step(a,b,kind,(wd?'Withdraw ':kind==='REPLACE'?'Replace the path to ':'Advertise ')+prefix,desc,fields,note,wd?1:7,wire);
 }
 function tcp(a,b,flag,title,desc){
  const [src,dst]=link(a,b);
  step(a,b,'TCP',title,desc,[['TCP flags',flag],['Source',src+':'+(a===2?'49152':'179')],['Destination',dst+':'+(b===7?'179':'49152')],['IP protocol','6 · TCP'],['R2 state',state.fsm]],'BGP relies on TCP for ordered, reliable delivery.');
 }
 function handshake(){
  state.fsm='Connect';
  tcp(2,7,'SYN','R2 starts a TCP connection','R2 can reach P2 on its connected subnet. It sends a SYN from an ephemeral port to P2 on TCP port 179.');
  tcp(7,2,'SYN, ACK','P2 responds','P2 acknowledges the first SYN and supplies its own initial sequence number.');
  tcp(2,7,'ACK','The TCP handshake completes','R2 acknowledges P2’s SYN. The next event shows BGP reacting to the successful connection.');
  state.fsm='OpenSent';
  step(2,7,'OPEN','R2 sends its OPEN','R2 identifies itself as AS 65001, proposes a hold time and lists its capabilities. It now waits for the peer’s OPEN.',[['Type','1 · OPEN'],['Version','4'],['My AS','65001'],['Router ID',loopback[2]],['Hold time','180 seconds'],['Capability','4-octet ASNs']],'The router ID can be different from the IP address used for the TCP session.');
  state.fsm='OpenConfirm';state.hold=90;
  step(7,2,'OPEN','R2 validates P2’s OPEN','P2 proposes a 90-second hold time. R2 checks the AS number, version and parameters. After accepting them, it enters OpenConfirm and sends a KEEPALIVE, shown next.',[['Type','1 · OPEN'],['My AS','65002'],['Router ID',loopback[7]],['Peer hold','90 seconds'],['Negotiated hold','min(180, 90) = 90 s'],['R2 state','OpenConfirm']],'The smaller hold time wins. A negotiated zero disables the hold and keepalive timers.');
  step(2,7,'KEEPALIVE','R2 confirms the OPEN','R2 sends a 19-byte KEEPALIVE to P2 and waits for the peer’s confirmation.',[['Type','4 · KEEPALIVE'],['Length','19 bytes'],['Source','192.0.2.1'],['Destination','192.0.2.2'],['Payload','No body']],'A KEEPALIVE carries no prefixes.');
  state.fsm='Established';
  step(7,2,'KEEPALIVE','BGP is Established','R2 receives P2’s KEEPALIVE. Both routers have completed their opening exchanges and can send UPDATE messages.',[['Type','4 · KEEPALIVE'],['R2 and P2','Established'],['Hold timer','90 seconds'],['Keepalive','30 seconds'],['Route exchange','Ready']],'A peer can be Established with zero accepted prefixes. Route availability and import policy determine what it learns.');
 }
 function dataWalk(backup,reverse){
  const path=backup?[10,5,4,9,8,3,1,0]:[10,5,4,9,7,2,1,0];
  if(reverse)path.reverse();
  const src=reverse?'10.1.1.10':'10.5.5.20',dst=reverse?'10.5.5.20':'10.1.1.10';
  for(let i=0;i<path.length-1;i++){
   const a=path[i],b=path[i+1],[out,nh]=link(a,b);
   let desc=names[a]+' looks up '+dst+' in its forwarding table. The longest matching route sends the packet to '+names[b]+' at '+nh+'.';
   if(a===10)desc='The server is outside the client’s subnet. The client sends an Ethernet frame to its gateway R5. The destination IP stays 10.1.1.10.';
   if(a===0)desc='The server sends a SYN-ACK through its gateway R1. This lab assumes a return route to the client LAN.';
   if(a===9&&!reverse)desc='P4’s FIB points to '+names[b]+' for 10.1.1.0/24. The packet now leaves towards AS '+asns[b]+' through '+out+'.';
   if(a===1&&!reverse)desc='R1 resolves the server’s MAC address on its directly connected LAN and delivers the SYN to 10.1.1.10.';
   if(a===5&&reverse)desc='R5 forwards the reply to the client on its local network. The client can acknowledge the SYN-ACK and begin TLS.';
   step(a,b,'DATA',reverse?'Returning the SYN-ACK':'Forwarding the HTTPS SYN',desc,[['Packet',reverse?'TCP SYN-ACK':'TCP SYN'],['Source IP',src],['Destination IP',dst],['TCP ports',reverse?'443 → 51514':'51514 → 443'],['Outgoing IP',out],['Next hop',nh],['Ethernet target',names[b]+' MAC'],['TTL on link',String(64-i)],['Hop',(i+1)+' of 7']],'Each router rewrites the Ethernet header and reduces TTL. The end-to-end IPs stay the same because there is no NAT in this lab.',5);
  }
 }
 if(mode===0){
  local(2,'FSM','Start in Idle','R2 in Customer A will establish an external BGP session with P2 in AS 65002. Tap Next packet or the topology to send the first SYN.',[['Local router','R2 · AS 65001'],['Local IP','192.0.2.1/30'],['Peer','P2 · AS 65002'],['Peer IP','192.0.2.2/30'],['Destination port','TCP 179'],['R2 state','Idle']],'Follow the blue packet. Other BGP sessions are assumed ready when you enter the UPDATE exercise.');
  handshake();
 }
 if(mode===1){
  local(1,'DECISION','R1 originates the prefix','R1 has a connected 10.1.1.0/24 route. Its BGP network statement originates this prefix. R2 and R3 are internal neighbours.',[['Origin AS','65001'],['Prefix',prefix],['Local IP','10.1.1.1/24'],['Web server','10.1.1.10'],['AS_PATH','Empty']],'The route advertisement travels away from the server. Client traffic later follows the route towards the server.',5);
  update(1,2,[],'R1 advertises the server network to R2 over iBGP. Its peering IP becomes NEXT_HOP.','The originating router sends an empty AS_PATH to its internal peers.');
  update(1,3,[],'R1 independently advertises the prefix to R3, creating the second potential exit from Customer A.','R2 and R3 learn the route directly from R1.');
  update(2,7,[65001],'R2 exports the route to P2 over eBGP. It prepends 65001 and changes NEXT_HOP to 192.0.2.1.','P2 now knows the origin AS and where to forward packets.');
  update(3,8,[65001],'R3 exports the prefix to P3 with its own address as NEXT_HOP.','Both transit providers now have a path to the customer.');
  state.p2='Received';
  update(7,9,[65002,65001],'P2 prepends its AS and sends a new message to P4. The path is now 65002 65001.','Every BGP speaker generates its own UPDATE for the next session. The incoming TCP packet terminates at the receiving peer.');
  local(9,'DECISION','P4 processes the message','P4 reads the UPDATE from TCP, checks the header and attributes and associates this route with P2.',[['Peer','192.0.2.9'],['NLRI',prefix],['AS_PATH','65002 65001'],['NEXT_HOP','192.0.2.9'],['Storage','P2 Adj-RIB-In']],'The Adj-RIB-In represents received routes. AS-loop detection is a separate check.',1);
  local(9,'DECISION','P4 checks eligibility','AS 65004 is absent from the AS_PATH. The next hop is reachable. This private lab does not use public RPKI validation.',[['Local AS','65004'],['AS loop','No'],['NEXT_HOP','Reachable'],['Origin AS','65001'],['RPKI','Not evaluated']],'RPKI origin validation checks origin authorisation. AS_PATH loop detection checks for the local AS.',2);
  state.p2='Accepted';
  local(9,'DECISION','Import policy assigns a preference','The inbound route map permits this /24 and sets LOCAL_PREF 200 for P2.',[['Neighbour','P2'],['Policy','PREFER-P2'],['LOCAL_PREF','200'],['Default','100']],'This preference is assigned inside AS 65004. It was absent from P2’s eBGP UPDATE.',3);
  state.p2=true;state.best=2;
  local(9,'DECISION','Install the first path','P4 selects P2. With no competing source in the system RIB, the FIB receives the resolved route.',[['Selected path','65002 65001'],['NEXT_HOP','192.0.2.9'],['Forwarding','Via P2']],'User packets use the forwarding table. They do not rerun BGP best-path selection at every hop.',5);
  state.p3=true;
  update(8,9,[65003,65001],'P3 sends the second path. P4 validates it and accepts it with LOCAL_PREF 100.','Both paths reach the same /24. The P3 route remains available for failover.');
  local(9,'DECISION','Compare the two paths','Both AS paths have the same length. LOCAL_PREF 200 wins over 100 with higher-priority criteria equal.',[['P2 path','65002 65001'],['P2 preference','200'],['P3 path','65003 65001'],['P3 preference','100'],['Best peer','P2']],'One path is installed. The backup stays eligible in the BGP table.',4);
  local(9,'DECISION','Prepare the outbound UPDATE','P4’s export policy permits the route towards R4. P4 prepends 65004 and sets itself as next hop.',[['Export to','R4 · AS 65005'],['Old path','65002 65001'],['New path','65004 65002 65001'],['NEXT_HOP','192.0.2.17'],['LOCAL_PREF','Omitted']],'The Adj-RIB-Out is specific to the peer. MRAI may pace the advertisement.',6);
  state.r4=2;
  update(9,4,[65004,65002,65001],'R4 learns the selected route from P4. R4 sees one external path.','P4 retains the second path locally.');
  state.r5=2;
  update(4,5,[65004,65002,65001],'R4 uses next-hop-self when sending this iBGP UPDATE to R5. It preserves AS_PATH.','R4 uses its own AS-local preference of 100. It does not prepend 65005 over iBGP.');
  state.r6=2;
  update(4,6,[65004,65002,65001],'R4 also sends the route to R6. Customer B can now reach the server network through R4.','Choose Packet flow to follow the HTTPS connection.');
 }
 if(mode===2){
  local(10,'DATA','The client opens a website','A client in Customer B connects to 10.1.1.10 in Customer A. The BGP routes are already installed.',[['Client','10.5.5.20/24'],['Gateway','10.5.5.1'],['Server','10.1.1.10'],['Service','TCP 443'],['Initial TTL','64'],['Transit','AS 65002']],'Follow the purple SYN to the server and the SYN-ACK back.',5);
  dataWalk(false,false);dataWalk(false,true);
 }
 if(mode===3){
  local(9,'DECISION','Both paths are available','P4 prefers P2 and keeps P3 as backup. R4, R5 and R6 have an AS_PATH through 65002.',[['Primary','65002 65001'],['Backup','65003 65001'],['R4 path','65004 65002 65001'],['R2 to P2','Established']],'Next step simulates a fibre failure between R2 and P2.',4);
  state.broken=true;state.fsm='Idle';state.hold=0;
  local(7,'FAILURE','The R2–P2 fibre fails','After TCP failure detection, the peers leave Established. P2 removes the route learned from R2.',[['Failed link','R2 to P2'],['Lost route',prefix],['Session','Down'],['P4','Still has old path']],'No withdrawal crosses the dead link. Other routers can temporarily forward towards the failure.',1);
  local(7,'DECISION','P2 checks for a replacement','P2 has no other eligible path to this customer. Its independent session to P4 still works.',[['P2 paths','0'],['Loc-RIB','Removed'],['P2 to P4','Established']],'P2 will send a withdrawal over the healthy session.',4);
  state.p2=false;state.best=0;
  update(7,9,[],'P2 lists 10.1.1.0/24 in Withdrawn Routes. P4 removes only the path learned from P2.','P3 remains available. The next step separates the local decision from message receipt.','WITHDRAW');
  state.best=3;
  local(9,'DECISION','P4 selects the backup','P3 is now the only eligible path. P4 changes its forwarding entry to 192.0.2.13.',[['Old next hop','192.0.2.9'],['New next hop','192.0.2.13'],['AS_PATH','65003 65001'],['LOCAL_PREF','100']],'P4 can forward over P3 before R4 receives the changed advertisement.',5);
  local(9,'DECISION','Prepare a replacement','P4 still reaches the prefix. The AS_PATH changes, while the next hop advertised to R4 remains 192.0.2.17.',[['Old export','65004 65002 65001'],['New export','65004 65003 65001'],['Withdrawn routes','None'],['MRAI','May pace export']],'The path behind a neighbour can change without changing that neighbour’s IP.',6);
  state.r4=3;
  update(9,4,[65004,65003,65001],'R4 receives the same prefix from the same peer with a different path. The new path replaces the old one. This implicitly withdraws the old path.','R4 still forwards to P4. The change of exit occurred inside P4.','REPLACE');
  state.r5=3;
  update(4,5,[65004,65003,65001],'R4 sends the changed AS_PATH to R5 through iBGP.','R5 retains the same next hop and replaces its old route.','REPLACE');
  state.r6=3;
  update(4,6,[65004,65003,65001],'R6 also receives the replacement. Customer B now sees AS 65003 in the path.','Next, follow the data packet over the backup path.','REPLACE');
  dataWalk(true,false);
 }
 if(mode===4){
  local(1,'DECISION','Start with two healthy paths','R1 will lose its server-facing LAN. Its BGP links to R2 and R3 remain healthy.',[['Origin','R1'],['Network',prefix],['Primary','AS 65002'],['Backup','AS 65003']],'This time the originating prefix itself disappears.',5);
  state.lost=true;
  local(1,'FAILURE','R1 loses the connected route','The server interface fails. Without an exact /24 route, R1 can no longer originate its BGP network statement.',[['Lost LAN',prefix],['R1 origin','Removed'],['R1 to R2','Established'],['R1 to R3','Established']],'If R1 itself died, its neighbours would detect session loss. Here R1 is alive and sends withdrawals.',5);
  update(1,3,[],'R1 explicitly withdraws the prefix from R3.','The backup branch is shown first. Actual messages may occur concurrently.','WITHDRAW');
  update(3,8,[],'R3 has lost the route and informs P3.','The withdrawn prefix needs no AS_PATH or NEXT_HOP attributes.','WITHDRAW');
  state.p3=false;
  update(8,9,[],'P4 removes the backup received from P3. Its P2 path is still present.','P4’s best path has not changed yet, so it sends no change to R4.','WITHDRAW');
  update(1,2,[],'R1 also withdraws the prefix from R2. Their iBGP session stays Established.','Both upstream branches are losing reachability to the same origin.','WITHDRAW');
  update(2,7,[],'R2 withdraws the route from P2 across their working BGP session.','Compare this with a fibre failure. Here R2 can send an actual message to P2.','WITHDRAW');
  state.p2=false;state.best=0;
  update(7,9,[],'P2 withdraws its route from P4. P4 has now lost both candidates.','No eligible path remains. P4 removes the /24 from its forwarding table.','WITHDRAW');
  local(9,'DECISION','No replacement is available','P4 cannot replace its previous advertisement with a path through P3. It must withdraw the prefix from R4.',[['Eligible paths','0'],['Loc-RIB','Removed'],['FIB','No specific /24'],['Export','Withdrawal']],'The absence of an alternative distinguishes this case from single-link failure.',6);
  state.r4=0;
  update(9,4,[],'R4 removes the path associated with P4 and reruns its decision process.','Customer B has no other upstream for this prefix.','WITHDRAW');
  state.r5=0;
  update(4,5,[],'R4 withdraws the network from R5 through iBGP. R5 removes its forwarding entry.','The client’s gateway no longer has the route.','WITHDRAW');
  state.r6=0;
  update(4,6,[],'R6 receives the withdrawal. The prefix loss has propagated across the five ASes.','All BGP sessions are still Established. Only their routing information changed.','WITHDRAW');
  step(10,5,'DATA','The client tries again','The client sends a new SYN to its gateway R5.',[['Source','10.5.5.20'],['Destination','10.1.1.10'],['Next hop','10.5.5.1'],['TCP port','443'],['TTL','64']],'The client has a working default gateway. It does not participate in BGP.',5);
  local(5,'DROP','R5 drops the packet','There is no covering route or default on R5 for this exercise. It drops the packet and may return an ICMP unreachable message.',[['Destination','10.1.1.10'],['Specific route','Absent'],['Fallback','None'],['Result','Dropped']],'A real router could use a less-specific route if present. Select UPDATE to restore the prefix.',5);
 }
 if(mode===5){
  state.fsm='OpenSent';state.hold=0;
  local(2,'FSM','Interrupt the opening exchange','R2 has sent its OPEN. The next event interrupts TCP before P2’s OPEN arrives.',[['Local state','OpenSent'],['Peer','192.0.2.2'],['Expected','OPEN']],'The normal handshake can skip Active completely.');
  state.fsm='Active';
  local(2,'FAILURE','TCP fails in OpenSent','R2 closes the failed connection, restarts ConnectRetryTimer and listens for an incoming connection.',[['Event','TCP failure'],['Old state','OpenSent'],['New state','Active'],['Retry timer','120 seconds']],'Active is a recovery state. The peer is not Established.');
  state.fsm='Connect';
  local(2,'FSM','ConnectRetryTimer expires','After the simulated interval, R2 enters Connect and makes a fresh TCP attempt.',[['Old state','Active'],['New state','Connect'],['Next action','Send SYN']],'The link is healthy again. The lab compresses timer intervals.');
  handshake();
  state.hold=60;
  local(2,'FSM','Messages stop arriving','Thirty seconds pass without a KEEPALIVE or UPDATE from P2. TCP has not signalled failure.',[['Hold time','90 seconds'],['Silence','30 seconds'],['Remaining','60 seconds']],'Received KEEPALIVEs and valid UPDATEs refresh the negotiated hold timer.');
  state.hold=30;
  local(2,'FSM','The session remains Established','After 60 seconds of silence, 30 seconds remain. The peer is still considered up.',[['Silence','60 seconds'],['Remaining','30 seconds'],['State','Established']],'Physical link status alone cannot prove that the remote BGP process is healthy.');
  state.hold=0;state.fsm='Idle';
  step(2,7,'NOTIFICATION','HoldTimer expires','After 90 seconds without a qualifying message, R2 attempts to send a NOTIFICATION, closes TCP and returns to Idle.',[['Message','NOTIFICATION · Type 3'],['Error code','4 · Hold Timer Expired'],['Subcode','0'],['TCP','Closed'],['R2 state','Idle']],'The transmission is an attempt. Delivery is not guaranteed. Routes from the failed session are normally removed.');
 }
 return events;
}
return{names,asns,links,link,loopback,circuits,interfaces,scenarios,stateHelp,stages,build};
})();
if(typeof module!=='undefined')module.exports=Lab;
