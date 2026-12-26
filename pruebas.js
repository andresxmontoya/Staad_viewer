/* Compara analisis.js con soluciones exactas. Uso: node pruebas.js. Cada renglón: calculado, exacto. */
const {crearAnalisis,fuerzas}=require('./analisis.js');
const E=2e8,nu=.3,G=E/2/(1+nu),ax=[[1,0,0],[0,0,1],[0,-1,0]],ck=(n,a,b,tol=1e-6)=>{const ok=Math.abs(a-b)<=tol*Math.abs(b)+1e-9;console.log(ok?'ok   ':'FAIL ',n,a,b);if(!ok)process.exitCode=1;};
const sec={A:.01,I2:3e-5,I3:1e-4,J:1e-6,A2:.004,A3:.006,E,G,alpha:1.2e-5};
const mk=(n,fr,fix)=>{const f=new Uint8Array(6*n.length);fix.forEach(([i,a])=>a.forEach(k=>f[i*6+k]=1));return crearAnalisis({nodes:n,frames:fr.map(([a,b,rel])=>({...sec,a,b,ax,rel})),shells:[],fix:f,spring:new Float64Array(6*n.length)});};
const un=(q,L)=>({dist:[{a:0,b:L,q0:q,q1:q}],pt:[]}),L=6,all=[0,1,2,3,4,5];
let R,ld;
// simplemente apoyada, w=10 abajo
ld=un([0,-10,0],L);R=mk([[0,0,0],[L,0,0]],[[0,1]],[[0,[0,1,2,3]],[1,[1,2]]]).solve({nodal:[],frame:new Map([[0,ld]]),shell:new Map()});
ck('M3 midspan',fuerzas(R.end[0],ld,3).M3,45);ck('V2 start (SAP: negative)',fuerzas(R.end[0],ld,0).V2,-30);ck('reaction',R.react[2],30);
// biempotrada con cortante
R=mk([[0,0,0],[L,0,0]],[[0,1]],[[0,all],[1,all]]).solve({nodal:[],frame:new Map([[0,ld]]),shell:new Map()});ck('M3 fixed end',fuerzas(R.end[0],ld,0).M3,-30);ck('M3 midspan',fuerzas(R.end[0],ld,3).M3,15);
// puntual en 2 m
ld={dist:[],pt:[{a:2,F:[0,-12,0],M:[0,0,0]}]};R=mk([[0,0,0],[L,0,0]],[[0,1]],[[0,[0,1,2,3]],[1,[1,2]]]).solve({nodal:[],frame:new Map([[0,ld]]),shell:new Map()});ck('P at 2 m',fuerzas(R.end[0],ld,2).M3,16);
// voladizo punta: P/k con cortante, en dos ejes
R=mk([[0,0,0],[L,0,0]],[[0,1]],[[0,all]]).solve({nodal:[[1,[0,5,-7,2,0,0]]],frame:new Map(),shell:new Map()});ck('deflection',R.u[8],-7*(L**3/3/E/sec.I3+L/G/sec.A2));ck('lateral deflection',R.u[7],5*(L**3/3/E/sec.I2+L/G/sec.A3));ck('twist',R.u[9],2*L/G/sec.J);
ck('T',fuerzas(R.end[0],null,1).T,2);ck('M3 cantilever',fuerzas(R.end[0],null,0).M3,-42);
// liberación en un extremo de biempotrada: wL2/8
ld=un([0,-10,0],L);const rel=Array(12).fill(0);rel[11]=1;R=mk([[0,0,0],[L,0,0]],[[0,1,rel]],[[0,all],[1,all]]);let ph=12*E*sec.I3/(G*sec.A2*L*L);R=R.solve({nodal:[],frame:new Map([[0,ld]]),shell:new Map()});ck('fixed-pinned',fuerzas(R.end[0],ld,0).M3,-10*36/8/(1+ph/4));ck('M end',fuerzas(R.end[0],ld,L).M3,0);
// temperatura
R=mk([[0,0,0],[L,0,0]],[[0,1]],[[0,all],[1,all]]).solve({nodal:[],frame:new Map([[0,{dT:30}]]),shell:new Map()});ck('thermal P',fuerzas(R.end[0],null,1).P,-E*.01*1.2e-5*30);
// momento puntual y triangular
ld={dist:[],pt:[{a:2,F:[0,0,0],M:[0,0,9]}]};R=mk([[0,0,0],[L,0,0]],[[0,1]],[[0,[0,1,2,3]],[1,[1,2]]]).solve({nodal:[],frame:new Map([[0,ld]]),shell:new Map()});ck('moment jump',fuerzas(R.end[0],ld,2,true).M3-fuerzas(R.end[0],ld,2).M3,9);ck('M end',fuerzas(R.end[0],ld,L).M3,0);
// placa cuadrada simplemente apoyada: w=0.00406 q a4/D
{const n=16,a=4,t=.04,X=[],S=[];for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)X.push([i*a/n,j*a/n,0]);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*(n+1)+i;S.push({n:[k,k+1,k+n+2,k+n+1],t,E,nu});}const f=new Uint8Array(6*X.length);X.forEach((p,i)=>{if(p[0]%a===0||p[1]%a===0)f[i*6+2]=1;});f[0]=f[1]=f[n*6+1]=1;const q=new Map(S.map((_,i)=>[i,{q:[0,0,-5]}]));const r=crearAnalisis({nodes:X,frames:[],shells:S,fix:f,spring:new Float64Array(6*X.length)}).solve({nodal:[],frame:new Map(),shell:q});const D=E*t**3/12/(1-nu*nu);ck('plate, center deflection',-r.u[(n/2*(n+1)+n/2)*6+2]*D/5/a**4,.00406235,.005);}
