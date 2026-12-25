/* mini_matlab.js — Ejecuta drag_procesar.m y drag_config.m sin MATLAB ni Octave: solo entiende lo que usan esos dos archivos.
   Lo usa igual.sh cuando no hay Octave (correr_mini.js). Se comprobó con el .m de la v2.4, que ya se había comparado en Octave:
   da lo mismo que dragcore.js a 1e-13 s. Si un cambio al .m usa algo nuevo, avisa ("falta <función>") y se agrega en B. */
'use strict';
const M=(r,c,d,t='n')=>({t,r,c,d}); const num=(x)=>M(1,1,[x]), bool=(x)=>M(1,1,[x?1:0],'l'), str=(s)=>({t:'s',s,r:1,c:s.length}); const E=()=>M(0,0,[]);
const len=(a)=>a.t==='s'?a.s.length:a.r*a.c; const esc=(a)=>{ if(a.t==='s') return a.s.charCodeAt(0); return a.d[0]; };
const verd=(a)=>{ if(len(a)===0) return false; if(a.t==='s') return true; return a.d.every(x=>x!==0&&!Number.isNaN(x)); };
function tok(src){ const T=[]; let i=0, prof=[]; const n=src.length; const pon=(k,v,sp)=>T.push({k,v,sp});
 while(i<n){ const ch=src[i]; const sp=i>0&&/\s/.test(src[i-1]);
  if(src.startsWith('...',i)){ while(i<n&&src[i]!=='\n')i++; i++; continue; }
  if(ch==='%'){ while(i<n&&src[i]!=='\n')i++; continue; }
  if(ch==='\n'){ const p=prof[prof.length-1]; if(p==='('){} else pon(';n','\n',sp); i++; continue; }
  if(/\s/.test(ch)){i++;continue;}
  const pr=T[T.length-1]; const op=pr&&(pr.k==='num'||pr.k==='id'||pr.k==='str'||[')',']','}',"'",".'"].includes(pr.v)&&pr.k==='op')&&!(sp&&(prof[prof.length-1]==='['||prof[prof.length-1]==='{'));
  if(ch==="'"&&!op){ let s='';i++; for(;;){ if(src[i]==="'"){ if(src[i+1]==="'"){s+="'";i+=2;continue;} i++;break;} s+=src[i++]; } pon('str',s,sp); continue; }
  let m; if((m=/^(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?)/.exec(src.slice(i,i+40)))){ let v=m[1]; if(v.endsWith('.')&&/[*\/^']/.test(src[i+v.length]))v=v.slice(0,-1); pon('num',parseFloat(v),sp); i+=v.length; continue; }
  if((m=/^[A-Za-z_]\w*/.exec(src.slice(i,i+80)))){ pon('id',m[0],sp); i+=m[0].length; continue; }
  const o=['==','~=','<=','>=','&&','||','.*','./','.^',".'"].find(o=>src.startsWith(o,i))||ch; if('([{'.includes(o))prof.push(o); if(')]}'.includes(o))prof.pop(); pon('op',o,sp); i+=o.length; if(o===']'||1){} T[T.length-1].nx=/\s/.test(src[i]||' '); }
 T.push({k:'fin'}); return T; }
const KW=new Set(['if','elseif','else','end','for','while','break','continue','return','function']);
function parse(src){ const T=tok(src); let p=0; const es=(v)=>T[p].v===v&&T[p].k!=='str', come=(v)=>{ if(!es(v)) throw new Error('esperaba '+v+' y hay '+JSON.stringify(T.slice(p,p+6).map(x=>x.v))); return T[p++]; };
 let mat=0;   // dentro de [] o {}
 const BIN=[['||'],['&&'],['|'],['&'],['<','<=','>','>=','==','~='],[':'],['+','-'],['*','/','.*','./','\\'],];
 function bin(n){ if(n===BIN.length) return un(); if(n===5){ let a=bin(6); if(es(':')&&!(T[p+1].v===')'||T[p+1].v===',')){ p++; let b=bin(6); if(es(':')){p++; const c=bin(6); return {k:'rng',a,s:b,b:c};} return {k:'rng',a,s:null,b}; } return a; }
  let a=bin(n+1); while(T[p].k==='op'&&BIN[n].includes(T[p].v)&&!(mat&&T[p].sp&&!T[p].nx&&'+-'.includes(T[p].v))){ const o=T[p++].v; a={k:'bin',o,a,b:bin(n+1)}; } return a; }
 function un(){ if(T[p].k==='op'&&['-','+','~'].includes(T[p].v)){ const o=T[p++].v; return {k:'un',o,a:un()}; } return pot(); }
 function pot(){ let a=post(); while(es('^')||es('.^')){ p++; let b; if(es('-')){p++; b={k:'un',o:'-',a:post()};} else b=post(); a={k:'bin',o:'.^',a,b}; } return a; }
 function args(c){ const A=[],m=mat; mat=0; while(!es(c)){ if(es(':')&&(T[p+1].v===c||T[p+1].v===',')){p++;A.push({k:'todo'});} else A.push(bin(0)); if(es(','))p++; } p++; mat=m; return A; }
 function post(){ let a=prim(); for(;;){ if(mat&&T[p].sp&&(es('(')||es('{')||es("'")))break; if(es('(')){p++;a={k:'ix',a,g:args(')')};} else if(es('{')){p++;a={k:'cx',a,g:args('}')};} else if(es('.')){p++; if(es('(')){p++;const e=bin(0);come(')');a={k:'dyn',a,e};} else a={k:'f',a,n:T[p++].v};} else if(es(".'")||es("'")){p++;a={k:'tr',a};} else break; } return a; }
 function prim(){ const t=T[p]; if(t.k==='num'){p++;return{k:'n',v:t.v};} if(t.k==='str'){p++;return{k:'s',v:t.v};} if(t.k==='id'){p++; return t.v==='end'?{k:'end'}:{k:'id',v:t.v};}
  if(es('(')){p++;const m=mat;mat=0;const e=bin(0);come(')');mat=m;return e;} if(es('[')||es('{')){ const c=t.v==='['?']':'}'; p++; const m=mat; mat=1; const F=[[]]; for(;;){ if(es(c)){p++;break;} if(es(';')||T[p].k===';n'){p++; if(F[F.length-1].length)F.push([]);continue;} if(es(',')){p++;continue;} F[F.length-1].push(bin(0)); } if(!F[F.length-1].length)F.pop(); mat=m; return {k:c===']'?'mat':'cel',F}; }
  throw new Error('no entiendo '+JSON.stringify(T.slice(p-3,p+6).map(x=>x.v))); }
 const sep=()=>{ while(T[p].k===';n'||es(';')||es(','))p++; };
 function bloque(fin){ const B=[]; for(sep();!(T[p].k==='id'&&fin.includes(T[p].v))&&T[p].k!=='fin';sep()) B.push(sent()); return B; }
 function sent(){ const t=T[p]; if(t.k==='id'&&KW.has(t.v)){ p++; switch(t.v){ case 'break':case 'continue':case 'return':return{k:t.v};
   case 'if':{ const R=[]; let c=bin(0); let b=bloque(['elseif','else','end']); R.push([c,b]); let e=null; for(;;){ const w=T[p++].v; if(w==='end')break; if(w==='else'){e=bloque(['end']);p++;break;} c=bin(0); R.push([c,bloque(['elseif','else','end'])]); } return{k:'if',R,e}; }
   case 'for':{ const v=T[p++].v; come('='); const e=bin(0); const b=bloque(['end']);p++; return{k:'for',v,e,b}; } case 'while':{ const e=bin(0),b=bloque(['end']);p++;return{k:'while',e,b}; } } }
  if(es('[')){ let q=p,d=0; do{ if(T[q].k==='op'&&T[q].v==='[')d++; if(T[q].k==='op'&&T[q].v===']')d--; q++; }while(d); if(T[q].v==='='&&T[q].k==='op'){ p++; const L=[]; while(!es(']')){ if(es('~')){p++;L.push(null);} else L.push(post()); if(es(','))p++; } p++; come('='); return{k:'asg',L,e:bin(0)}; } }
  const a=bin(0); if(es('=')){p++;return{k:'asg',L:[a],e:bin(0)};} return{k:'exp',e:a}; }
 const F={}; sep(); while(T[p].k!=='fin'){ if(T[p].v!=='function') throw new Error('fuera de función: '+T[p].v); p++; let out=[],nom; if(es('[')){p++;while(!es(']')){out.push(T[p++].v);if(es(','))p++;}p++;come('=');nom=T[p++].v;} else {nom=T[p++].v; if(es('=')){p++;out=[nom];nom=T[p++].v;}} const ps=[]; if(es('(')){p++;while(!es(')')){ps.push(T[p++].v);if(es(','))p++;}p++;} const b=bloque(['end']);p++; F[nom]={out,ps,b}; sep(); } return F; }
// ---- valores
const get=(a,i)=>a.t==='s'?a.s.charCodeAt(i):a.d[i];
function el(a,b,f,t='n'){ const A=len(a)===1,B=len(b)===1; if(A&&B) return M(1,1,[f(get(a,0),get(b,0))],t); const r=Math.max(a.r===1&&!(b.r===0)?b.r:a.r, b.r===1?a.r:b.r), c=Math.max(a.c===1?b.c:a.c,b.c===1?a.c:b.c); if((a.r!==r&&a.r!==1)||(b.r!==r&&b.r!==1)||(a.c!==c&&a.c!==1)||(b.c!==c&&b.c!==1)) { if(len(a)===0||len(b)===0) return M(Math.min(a.r,b.r),Math.min(a.c,b.c),[],t); throw new Error(`tamaños ${a.r}x${a.c} y ${b.r}x${b.c}`);} const R=(a.r===0||b.r===0)?0:r,C=(a.c===0||b.c===0)?0:c; const d=new Array(R*C); for(let j=0;j<C;j++)for(let i=0;i<R;i++) d[j*R+i]=f(get(a,(a.c===1?0:j)*a.r+(a.r===1?0:i)),get(b,(b.c===1?0:j)*b.r+(b.r===1?0:i))); return M(R,C,d,t); }
const mapa=(a,f,t='n')=>{ const n=len(a),d=new Array(n); for(let i=0;i<n;i++)d[i]=f(get(a,i)); return M(a.r,a.c,d,t); };
const tr=(a)=>{ if(a.t==='s')return a; const d=new Array(a.r*a.c); for(let i=0;i<a.r;i++)for(let j=0;j<a.c;j++)d[i*a.c+j]=a.d[j*a.r+i]; return {t:a.t,r:a.c,c:a.r,d}; };
function mul(a,b){ if(len(a)===1||len(b)===1) return el(a,b,(x,y)=>x*y); if(a.c!==b.r) throw new Error('producto'); const d=new Array(a.r*b.c).fill(0); for(let j=0;j<b.c;j++)for(let k=0;k<a.c;k++){const q=b.d[j*b.r+k]; for(let i=0;i<a.r;i++)d[j*a.r+i]+=a.d[k*a.r+i]*q;} return M(a.r,b.c,d); }
function solve(A,b){ const n=A.r,a=[...Array(n)].map((_,i)=>[...Array(n)].map((_,j)=>A.d[j*n+i])),y=b.d.slice(); for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(a[r][i])>Math.abs(a[p][i]))p=r;[a[i],a[p]]=[a[p],a[i]];[y[i],y[p]]=[y[p],y[i]];for(let r=i+1;r<n;r++){const f=a[r][i]/a[i][i];for(let c=i;c<n;c++)a[r][c]-=f*a[i][c];y[r]-=f*y[i];}} const x=new Array(n);for(let i=n-1;i>=0;i--){let q=y[i];for(let c=i+1;c<n;c++)q-=a[i][c]*x[c];x[i]=q/a[i][i];} return M(n,1,x); }
function cat(F,cel){ const hor=(L)=>{ L=L.filter(x=>!(len(x)===0&&(x.r===0||x.c===0)&&!(x.r>0))); if(!L.length)return E(); if(L.every(x=>x.t==='s'))return str(L.map(x=>x.s).join('')); const r=L[0].r; const d=[]; for(const x of L){ if(x.r!==r) throw new Error('hor'); for(let i=0;i<len(x);i++)d.push(get(x,i)); } return {t:L.every(x=>x.t==='l')?'l':L[0].t==='c'?'c':'n',r,c:d.length/r,d}; };
 if(cel){ const R=F.map(L=>L); if(!R.length)return{t:'c',r:0,c:0,d:[]}; const r=R.length,c=R[0].length,d=[]; for(let j=0;j<c;j++)for(let i=0;i<r;i++)d.push(R[i][j]); return{t:'c',r,c,d}; }
 const V=F.map(hor).filter(x=>x.c>0); if(!V.length){return E();} if(V.length===1)return V[0]; const c=V[0].c,r=V.reduce((s,x)=>s+x.r,0),d=[]; for(const x of V) if(x.c!==c) throw new Error('ver '+V.map(x=>x.r+'x'+x.c)); for(let j=0;j<c;j++)for(const x of V)for(let i=0;i<x.r;i++)d.push(get(x,j*x.r+i)); return M(r,c,d,V.every(x=>x.t==='l')?'l':'n'); }
const vec=(a,i)=>a.t==='l'?a.d.reduce((s,x,k)=>(x&&s.push(k),s),[]):a.d.map(x=>x-1);
function idx(a,g,ctx){ // devuelve lista de índices y tamaño
 if(g.length===1){ const n=len(a); if(g[0]===':')return{I:[...Array(n).keys()],r:n,c:1}; const v=vec(g[0]); let r,c; if(a.r===1&&a.c!==1&&(g[0].r===1||g[0].c===1)){r=1;c=v.length;} else if(a.c===1&&a.r!==1&&(g[0].r===1||g[0].c===1)){r=v.length;c=1;} else if(g[0].t==='l'&&(g[0].r!==1)) {r=v.length;c=1;} else if(g[0].t==='l'){r=1;c=v.length;} else {r=g[0].r;c=g[0].c;} return{I:v,r,c}; }
 const f=g[0]===':'?[...Array(a.r).keys()]:vec(g[0]),c=g[1]===':'?[...Array(a.c).keys()]:vec(g[1]); const I=[]; for(const j of c)for(const i of f)I.push(j*a.r+i); return{I,r:f.length,c:c.length,f,co:c}; }
const toma=(a,g)=>{ const q=idx(a,g); for(const i of q.I) if(!(i>=0&&i<len(a))) throw new Error('índice '+(i+1)+' de '+len(a)); if(a.t==='s') return str(q.I.map(i=>a.s[i]).join('')); return {t:a.t,r:q.r,c:q.c,d:q.I.map(i=>a.d[i])}; };
function pon(a,g,v){ a=a?{...a,d:a.d.slice()}:E(); if(g.length===1){ const n=len(a); const I=g[0]===':'?[...Array(n).keys()]:vec(g[0]); const mx=Math.max(-1,...I); if(mx>=n){ if(a.r===0||a.r===1){a.r=1;a.c=mx+1;} else a.r=mx+1; for(let i=n;i<=mx;i++)a.d[i]=0; } I.forEach((i,k)=>a.d[i]=len(v)===1?get(v,0):get(v,k)); if(a.t==='l'&&v.t!=='l'&&v.t!=='c')a.t='n'; return a; }
 const q=idx(a,g); q.I.forEach((i,k)=>{a.d[i]=len(v)===1?get(v,0):get(v,k)}); return a; }
const porDim=(a,dim,f)=>{ if(!dim) dim=a.r===1?2:1; if(dim===1){ const d=[]; for(let j=0;j<a.c;j++)d.push(f(a.d.slice(j*a.r,(j+1)*a.r))); return M(1,a.c,d); } const d=[]; for(let i=0;i<a.r;i++){const w=[];for(let j=0;j<a.c;j++)w.push(a.d[j*a.r+i]);d.push(f(w));} return M(a.r,1,d); };
const med=(w)=>{ if(w.some(Number.isNaN)||!w.length)return NaN; w=w.slice().sort((x,y)=>x-y);const m=w.length>>1;return w.length%2?w[m]:(w[m-1]+w[m])/2; };
const suma=(w)=>{let s=0;for(const x of w)s+=x;return s};
const lin=(x,y,q)=>{ const n=x.length; if(!(q>=x[0]&&q<=x[n-1]))return NaN; let a=0,b=n-1; while(b-a>1){const m=(a+b)>>1;if(x[m]<=q)a=m;else b=m;} return y[a]+(q-x[a])/(x[b]-x[a])*(y[b]-y[a]); };
function pchip(x,y,Q){ const n=x.length,h=[],m=[]; for(let i=0;i<n-1;i++){h.push(x[i+1]-x[i]);m.push((y[i+1]-y[i])/h[i]);} const d=new Array(n).fill(0); for(let k=1;k<n-1;k++) if(m[k-1]*m[k]>0){const a=2*h[k]+h[k-1],b=h[k]+2*h[k-1];d[k]=(a+b)/(a/m[k-1]+b/m[k]);} const e=(a,b,p,q)=>{let r=((2*a+b)*p-a*q)/(a+b);if(Math.sign(r)!==Math.sign(p))r=0;else if(Math.sign(p)!==Math.sign(q)&&Math.abs(r)>Math.abs(3*p))r=3*p;return r}; d[0]=e(h[0],h[1],m[0],m[1]);d[n-1]=e(h[n-2],h[n-3],m[n-2],m[n-3]); return Q.map(q=>{let j=0;while(j<n-2&&x[j+1]<=q)j++;const s=(q-x[j])/h[j];return (1+2*s)*(1-s)**2*y[j]+s*(1-s)**2*h[j]*d[j]+s*s*(3-2*s)*y[j+1]+s*s*(s-1)*h[j]*d[j+1]}); }
const mm=(s)=>(A,no)=>{ const [a,b]=A; if(A.length>=2&&len(b)) return [el(a,b,(x,y)=>Number.isNaN(x)?y:Number.isNaN(y)?x:s*x>=s*y?x:y)]; const v=a.d; if(!len(a))return[E(),E()]; let k=-1; v.forEach((x,i)=>{if(!Number.isNaN(x)&&(k<0||s*x>s*v[k]))k=i}); return [num(k<0?NaN:v[k]),num(Math.max(k,0)+1)]; };
const f1=(f,t)=>(A)=>[mapa(A[0],f,t)];
const dims=(A)=>A.length===1?(len(A[0])===2?[A[0].d[0],A[0].d[1]]:[esc(A[0]),esc(A[0])]):[esc(A[0]),esc(A[1])]; const lleno=(x,t)=>(A)=>{ if(!A.length)return[M(1,1,[x],t)]; const[r,c]=dims(A);return[M(r,c,new Array(r*c).fill(x),t)]; };
const B={ numel:A=>[num(len(A[0]))], isfinite:f1(x=>Number.isFinite(x)?1:0,'l'), isnan:f1(x=>Number.isNaN(x)?1:0,'l'), abs:f1(Math.abs),sqrt:f1(Math.sqrt),sin:f1(Math.sin),cos:f1(Math.cos),acos:f1(Math.acos),floor:f1(Math.floor),ceil:f1(Math.ceil),round:f1(x=>Math.sign(x)*Math.round(Math.abs(x))),double:f1(x=>x),deg2rad:f1(x=>x*Math.PI/180),
 hypot:A=>[el(A[0],A[1],Math.hypot)],atan2:A=>[el(A[0],A[1],Math.atan2)], isempty:A=>[bool(len(A[0])===0)], isstruct:A=>[bool(A[0].t==='st')], isfield:A=>[bool(A[0].t==='st'&&A[1].s in A[0].d[0])], strcmp:A=>[bool(A[0].t==='s'&&A[1].t==='s'&&A[0].s===A[1].s)],
 size:A=>A.length>1?[num(esc(A[1])===1?A[0].r:A[0].c)]:[M(1,2,[A[0].r,A[0].c])], zeros:lleno(0,'n'),nan:lleno(NaN,'n'),NaN:lleno(NaN,'n'),Inf:lleno(Infinity,'n'),true:lleno(1,'l'),false:lleno(0,'l'),pi:()=>[num(Math.PI)], cell:A=>{const[r,c]=dims(A);return[{t:'c',r,c,d:[...Array(r*c)].map(E)}]},
 max:mm(1),min:mm(-1), nnz:A=>[num(A[0].d.filter(x=>x).length)], any:A=>[bool(A[0].d.some(x=>x))], all:A=>A[1]?[{...porDim(A[0],esc(A[1]),w=>w.every(x=>x)?1:0),t:'l'}]:[bool(A[0].d.every(x=>x))],
 sum:A=>len(A[0])===0&&!A[1]?[num(0)]:[porDim(A[0],A[1]&&esc(A[1]),suma)], mean:A=>[porDim(A[0],A[1]&&esc(A[1]),w=>suma(w)/w.length)], median:A=>A[1]&&A[1].t==='s'?[num(med(A[0].d.filter(x=>!Number.isNaN(x))))]:[len(A[0])?porDim(A[0],A[1]&&esc(A[1]),med):num(NaN)], std:A=>[porDim(A[0],0,w=>{const m=suma(w)/w.length;return Math.sqrt(suma(w.map(x=>(x-m)**2))/(w.length-1))})],
 norm:A=>[num(Math.hypot(...A[0].d))], diff:A=>{const v=A[0].d,d=v.slice(1).map((x,i)=>x-v[i]);return[A[0].r===1?M(1,d.length,d):M(d.length,1,d)]},
 find:A=>{ let I=[];A[0].d.forEach((x,i)=>{if(x)I.push(i+1)}); if(A[1]){const n=esc(A[1]);I=A[2]&&A[2].s==='last'?I.slice(-n):I.slice(0,n);} if(!I.length)return[M(A[0].r===1?1:0,0,[])]; return[A[0].r===1?M(1,I.length,I):M(I.length,1,I)]; },
 unique:A=>{ const v=A[0].d,o=v.map((_,i)=>i).sort((a,b)=>v[a]-v[b]||a-b).filter((k,j,L)=>j===0||v[k]!==v[L[j-1]]); return[M(o.length,1,o.map(k=>v[k])),M(o.length,1,o.map(k=>k+1))]; },
 interp1:A=>{ const[x,Y,q,mt]=A; if(mt&&mt.s==='pchip')return[M(q.r,q.c,pchip(x.d,Y.d,q.d))]; if(Y.r>1&&Y.c>1){const d=[];for(let j=0;j<Y.c;j++){const y=Y.d.slice(j*Y.r,(j+1)*Y.r);for(const z of q.d)d.push(lin(x.d,y,z));}return[M(len(q),Y.c,d)];} return[M(q.r,q.c,q.d.map(z=>lin(x.d,Y.d,z)))]; },
 movmean:A=>{ const a=A[0],k=esc(A[1]),b=Math.floor(k/2),f=k%2?b:k-b-1,n=a.r,d=[]; for(let j=0;j<a.c;j++)for(let i=0;i<n;i++){const l=Math.max(0,i-b),h=Math.min(n,i+f+1);d.push(suma(a.d.slice(j*n+l,j*n+h))/(h-l));} return[M(a.r,a.c,d)]; },
 cumtrapz:A=>{ const t=A[0].d,y=A[1].d,d=[0];for(let i=1;i<t.length;i++)d.push(d[i-1]+(y[i]+y[i-1])/2*(t[i]-t[i-1]));return[M(A[1].r,A[1].c,d)]; }, gradient:A=>{const v=A[0].d,h=esc(A[1]),n=v.length;return[M(A[0].r,A[0].c,v.map((_,i)=>i===0?(v[1]-v[0])/h:i===n-1?(v[i]-v[i-1])/h:(v[i+1]-v[i-1])/(2*h)))]},
 rcond:()=>[num(1)], sprintf:A=>[str(A[0].s)],
 struct:A=>{ const n=A.reduce((m,x,i)=>i%2&&x.t==='c'&&len(x)>1?len(x):m,1); const d=[]; for(let i=0;i<n;i++){const o={};for(let k=0;k<A.length;k+=2)o[A[k].s]=A[k+1].t==='c'?(len(A[k+1])>1?A[k+1].d[i]:A[k+1].d[0]||A[k+1]):A[k+1];d.push(o);} return[{t:'st',r:n,c:1,d}]; } };
function cargar(srcs){ const F=Object.assign({},...srcs.map(parse));
 function llama(n,A,no){ if(F[n]){ const f=F[n],V={}; f.ps.forEach((p,i)=>{if(i<A.length)V[p]=A[i]}); V['#n']=A.length; corre(f.b,V); return f.out.slice(0,Math.max(1,no)).map(o=>V[o]); } if(B[n])return B[n](A,no); throw new Error('falta '+n); }
 const BR={},CO={},RE={};
 function corre(b,V){ for(const s of b){ let r; switch(s.k){ case 'break':return BR;case 'continue':return CO;case 'return':return RE;
   case 'if':{ let h=0; for(const[c,q]of s.R) if(verd(ev(c,V))){h=1;r=corre(q,V);if(r)return r;break;} if(!h&&s.e){r=corre(s.e,V);if(r)return r;} break; }
   case 'for':{ const e=ev(s.e,V); for(let j=0;j<(e.r?e.c:0);j++){ V[s.v]=M(e.r,1,e.d.slice(j*e.r,(j+1)*e.r)); r=corre(s.b,V); if(r===BR)break; if(r===RE)return r; } break; }
   case 'while': while(verd(ev(s.e,V))){r=corre(s.b,V);if(r===BR)break;if(r===RE)return r;} break;
   case 'exp': evm(s.e,V,0); break;
   case 'asg':{ const R=evm(s.e,V,s.L.length); s.L.forEach((L,i)=>{ if(L){ if(R[i]===undefined) throw new Error('sin salida '+i); asg(L,R[i],V); } }); } } } }
 function asg(L,v,V){ if(L.k==='id'){V[L.v]=v;return;} let b; try{b=L.a.k==='id'?V[L.a.v]:ev(L.a,V);}catch(e){b=undefined;}
   if(L.k==='f'){ b=b&&b.t==='st'?{...b,d:b.d.map(o=>({...o}))}:{t:'st',r:1,c:1,d:[{}]}; b.d[0][L.n]=v; asg(L.a,b,V); return; }
   const g=L.g.map(x=>x.k==='todo'?':':ev(x,V,b,L.g.length,L.g.indexOf(x)));
   if(L.k==='cx'){ b=b||{t:'c',r:0,c:0,d:[]}; const i=esc(g[0])-1; b={...b,d:b.d.slice()}; if(i>=len(b)){b.r=1;b.c=i+1;} b.d[i]=v; asg(L.a,b,V); return; }
   if(b&&b.t==='st'){ b={...b,d:b.d.slice()}; b.d[esc(g[0])-1]=v.d[0]; asg(L.a,b,V); return; }
   asg(L.a,pon(b,g,v),V); }
 function ev(e,V,b,n,k){ const r=evm(e,V,1,b,n,k); if(!r.length||r[0]===undefined) throw new Error('sin valor '+JSON.stringify(e).slice(0,120)); return r[0]; }
 function evm(e,V,no,b,n,k){ switch(e.k){ case 'n':return[num(e.v)];case 's':return[str(e.v)];
   case 'end':return[num(n===1?len(b):k===0?b.r:b.c)];
   case 'id': if(e.v==='nargin')return[num(V['#n'])]; if(e.v in V)return[V[e.v]]; return llama(e.v,[],no);
   case 'un':{ const a=ev(e.a,V,b,n,k); return[e.o==='-'?mapa(a,x=>-x):e.o==='~'?mapa(a,x=>x?0:1,'l'):a]; } case 'tr':return[tr(ev(e.a,V,b,n,k))];
   case 'rng':{ const a=esc(ev(e.a,V,b,n,k)),s=e.s?esc(ev(e.s,V,b,n,k)):1,z=esc(ev(e.b,V,b,n,k)); const m=Math.max(0,Math.floor((z-a)/s+1e-9)+1),d=new Array(m);for(let i=0;i<m;i++)d[i]=a+i*s; return[M(1,m,d)]; }
   case 'bin':{ if(e.o==='&&'){return[bool(verd(ev(e.a,V,b,n,k))&&verd(ev(e.b,V,b,n,k)))];} if(e.o==='||')return[bool(verd(ev(e.a,V,b,n,k))||verd(ev(e.b,V,b,n,k)))]; const x=ev(e.a,V,b,n,k),y=ev(e.b,V,b,n,k); switch(e.o){ case '+':return[el(x,y,(p,q)=>p+q)];case '-':return[el(x,y,(p,q)=>p-q)];case '*':return[mul(x,y)];case '.*':return[el(x,y,(p,q)=>p*q)];case '/':case './':return[el(x,y,(p,q)=>p/q)];case '.^':return[el(x,y,(p,q)=>p**q)];case '\\':return[solve(x,y)];
     case '<':return[el(x,y,(p,q)=>p<q?1:0,'l')];case '>':return[el(x,y,(p,q)=>p>q?1:0,'l')];case '<=':return[el(x,y,(p,q)=>p<=q?1:0,'l')];case '>=':return[el(x,y,(p,q)=>p>=q?1:0,'l')];case '==':return[el(x,y,(p,q)=>p===q?1:0,'l')];case '~=':return[el(x,y,(p,q)=>p!==q?1:0,'l')];case '&':return[el(x,y,(p,q)=>p&&q?1:0,'l')];case '|':return[el(x,y,(p,q)=>p||q?1:0,'l')]; } throw new Error(e.o); }
   case 'mat':return[cat(e.F.map(L=>L.flatMap(x=>evm(x,V,1,b,n,k))))]; case 'cel':return[cat(e.F.map(L=>L.map(x=>ev(x,V,b,n,k))),true)];
   case 'f':{ const a=ev(e.a,V,b,n,k); if(a.t!=='st')throw new Error('campo '+e.n); return a.d.map(o=>{ if(!(e.n in o)) throw new Error('no hay campo '+e.n); return o[e.n]; }); } case 'dyn':return[ev(e.a,V).d[0][ev(e.e,V).s]];
   case 'cx':{ const a=ev(e.a,V); const g=e.g.map((x,i)=>x.k==='todo'?':':ev(x,V,a,e.g.length,i)); return idx(a,g).I.map(i=>a.d[i]); }
   case 'ix':{ if(e.a.k==='id'&&!(e.a.v in V)) return llama(e.a.v,e.g.map(x=>ev(x,V,b,n,k)),no); const a=ev(e.a,V,b,n,k); return[toma(a,e.g.map((x,i)=>x.k==='todo'?':':ev(x,V,a,e.g.length,i)))]; } } throw new Error('ev '+e.k); }
 return llama; }
module.exports={cargar,M,str,num,bool};
