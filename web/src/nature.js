// Outdoor diorama: floating island with a winding river, wooden work deck,
// campfire with lying logs, open-air bar and a campsite.
// Exports buildNature(scene) -> helpers used by office.js (walk height, water, seats, mood).
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

export function buildNature(scene){
let seed=3;const R=()=>(seed=(seed*9301+49297)%233280)/233280;const rnd=(a,b)=>a+R()*(b-a);
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:o.r??.8,metalness:o.m??0,flatShading:o.f??false,...(o.x||{})});
const add=(g,m,x,y,z,o={})=>{const me=new THREE.Mesh(g,m);me.position.set(x,y,z);me.castShadow=o.cast!==false;me.receiveShadow=true;if(o.ry)me.rotation.y=o.ry;if(o.nonav)me.userData.nonav=1;(o.p||scene).add(me);return me};
const gc={};const rb=(w,h,d,rr=.04)=>{const k=[w,h,d,rr]+'';return gc[k]||(gc[k]=new RoundedBoxGeometry(w,h,d,2,Math.min(rr,w/2-.001,h/2-.001,d/2-.001)))};
const B=(w,h,d,m,x,y,z,o={})=>add(rb(w,h,d,o.r??.03),m,x,y+h/2,z,o);
const cyl=(a,b,h,m,x,y,z,seg=16,o={})=>add(new THREE.CylinderGeometry(a,b,h,seg),m,x,y+h/2,z,o);
const jitter=(geo,amt)=>{geo=geo.index?geo.toNonIndexed():geo;const P=geo.attributes.position,map=new Map(),v=new THREE.Vector3();
 for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);const k=v.x.toFixed(3)+','+v.y.toFixed(3)+','+v.z.toFixed(3);if(!map.has(k))map.set(k,[rnd(-amt,amt),rnd(-amt,amt),rnd(-amt,amt)]);const d=map.get(k);P.setXYZ(i,v.x+d[0],v.y+d[1],v.z+d[2])}
 geo.computeVertexNormals();return geo};
// ---------- soft, rounded look: smooth noise, puffy canopies with light tops ----------
const h3=(x,y,z)=>{const v=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return v-Math.floor(v)};
function vnoise(x,y,z){const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),fx=x-ix,fy=y-iy,fz=z-iz,u=t=>t*t*(3-2*t);let v=0;
 for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)v+=(a?u(fx):1-u(fx))*(b?u(fy):1-u(fy))*(c?u(fz):1-u(fz))*h3(ix+a,iy+b,iz+c);return v}
const smooth=g=>{g.deleteAttribute('normal');g.deleteAttribute('uv');return mergeVertices(g)};
const VC=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0});
function blob(rad,lumps,so){const g=smooth(new THREE.IcosahedronGeometry(rad,4)),p=g.attributes.position,v=new THREE.Vector3(),n=new THREE.Vector3(),l=new THREE.Vector3();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);n.copy(v).normalize();let d=0;for(const [lx,ly,lz,lr,la] of lumps){const dd=n.distanceTo(l.set(lx,ly,lz).normalize());d+=la*Math.exp(-dd*dd/(lr*lr))}
  d+=(vnoise(n.x*3+so,n.y*3,n.z*3)-.5)*.12;v.multiplyScalar(1+d);if(v.y<0)v.y*=.7;p.setXYZ(i,v.x,v.y,v.z)}g.computeVertexNormals();return g}
function shade(g,[base,hi,lo]){const p=g.attributes.position,nm=g.attributes.normal,c=[],B0=new THREE.Color(base),H=new THREE.Color(hi),L0=new THREE.Color(lo);g.computeBoundingBox();const bb=g.boundingBox;
 for(let i=0;i<p.count;i++){const ny=nm.getY(i),y=(p.getY(i)-bb.min.y)/(bb.max.y-bb.min.y||1),t=THREE.MathUtils.clamp(ny*.6+y*.5,0,1);const k=B0.clone();if(t>.55)k.lerp(H,(t-.55)/.45*.85);else k.lerp(L0,(.55-t)/.55*.75);
  if(vnoise(p.getX(i)*4,p.getY(i)*4,p.getZ(i)*4)>.72&&ny>.2)k.lerp(H,.35);c.push(k.r,k.g,k.b)}g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g}
const LEAF=[['#6fcf4f','#b6ee6e','#3f9a3c'],['#78d15a','#c4f07a','#46a043'],['#ffaecb','#ffe0ec','#e27a9e']],PINE=['#3f9a5c','#7fd07a','#2a7448'];
const EM=[],LT=[];// [material, dayIntensity, nightIntensity]
const glow=(c,e,d,n)=>{const m=new THREE.MeshStandardMaterial({color:c,emissive:e,emissiveIntensity:d});EM.push([m,d,n]);return m};
const plight=(c,d,n,dist,x,y,z)=>{const l=new THREE.PointLight(c,d,dist,1.6);l.position.set(x,y,z);scene.add(l);LT.push([l,d,n]);return l};

// ---------- island ----------
const grass=M('#86cc58',{r:1}),grass2=M('#6dbb48',{r:1}),soil=M('#c79563',{r:1}),soil2=M('#a8774c',{r:1}),rockM=M('#d6d3cc',{r:1}),rock2=M('#bdb8ae',{r:1});
const ground=B(37,.6,25,grass,18,-.6,12,{r:.25,nonav:1});
{const gg=new THREE.PlaneGeometry(36.4,24.4,120,80);gg.rotateX(-Math.PI/2);const gp=gg.attributes.position,gc2=[],G=['#86cc58','#9bd966','#73bd4c','#aee076'].map(c=>new THREE.Color(c));
 for(let i=0;i<gp.count;i++){const x=gp.getX(i)+18,z=gp.getZ(i)+12,n=vnoise(x*.35,1,z*.35),n2=vnoise(x*1.7,2,z*1.7);const c=G[0].clone().lerp(G[1],n).lerp(G[2],Math.max(0,n2-.55)*1.6).lerp(G[3],Math.max(0,n-.7)*2);gc2.push(c.r,c.g,c.b)}
 gg.setAttribute('color',new THREE.Float32BufferAttribute(gc2,3));const gm=add(gg,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}),18,.004,12,{cast:false,nonav:1});gm.renderOrder=-1}B(36.6,2.6,24.6,soil,18,-3.1,12,{r:.3,nonav:1});B(35.6,1.6,23.6,soil2,18,-4.6,12,{r:.3,nonav:1});
// ---------- river ----------
const riverPts=[[-1,10.2],[5,9.4],[10,10.6],[15,9.8],[20,10.4],[26,9.6],[31,10.5],[37,10]].map(([x,z])=>new THREE.Vector2(x,z));
const pts=new THREE.SplineCurve(riverPts).getPoints(120);const halfW=1.55;
const side=(hw)=>{const L=[],Rr=[];pts.forEach((p,i)=>{const q=pts[Math.min(i+1,pts.length-1)],p0=pts[Math.max(i-1,0)];const dx=q.x-p0.x,dz=q.y-p0.y,l=Math.hypot(dx,dz);const nx=-dz/l,nz=dx/l;L.push([p.x+nx*hw,p.y+nz*hw]);Rr.push([p.x-nx*hw,p.y-nz*hw])});return[L,Rr]};
const shape=hw=>{const [L,Rr]=side(hw);const S=new THREE.Shape();S.moveTo(...L[0]);L.forEach(a=>S.lineTo(...a));Rr.reverse().forEach(a=>S.lineTo(...a));return S};
const bed=add(new THREE.ShapeGeometry(shape(halfW+.35)),M('#7a6a48',{r:1,x:{side:THREE.DoubleSide}}),0,.012,0,{cast:false,nonav:1});bed.rotation.x=Math.PI/2;
const waterM=M('#5cc3e6',{r:.06,m:.15,x:{side:THREE.DoubleSide,emissive:'#0d3a4a',emissiveIntensity:.25}});
const water=add(new THREE.ShapeGeometry(shape(halfW)),waterM,0,.03,0,{cast:false,nonav:1});water.rotation.x=Math.PI/2;
const ripM=new THREE.MeshBasicMaterial({color:'#dff5ff',transparent:true,opacity:.6});const ripples=[];
for(let i=0;i<60;i++){const p=pts[Math.floor(R()*pts.length)];const m=add(new THREE.PlaneGeometry(rnd(.3,.7),.04),ripM,p.x+rnd(-.8,.8),.035,p.y+rnd(-.6,.6),{cast:false,nonav:1});m.rotation.x=-Math.PI/2;ripples.push(m)}
pts.forEach((p,i)=>{if(i%3)return;[1,-1].forEach(e=>{const q=pts[Math.min(i+1,pts.length-1)],p0=pts[Math.max(i-1,0)];const dx=q.x-p0.x,dz=q.y-p0.y,l=Math.hypot(dx,dz);const nx=-dz/l*e,nz=dx/l*e;const k=add(new THREE.DodecahedronGeometry(rnd(.12,.3),0),R()<.5?rockM:rock2,p.x+nx*(halfW+rnd(-.1,.2)),.02,p.y+nz*(halfW+rnd(-.1,.2)),{nonav:1});k.scale.y=.6;k.rotation.set(R()*3,R()*3,0)})});
const distRiver=(x,z)=>{let d=1e9;for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],vx=b.x-a.x,vz=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*vx+(z-a.y)*vz)/(vx*vx+vz*vz)));d=Math.min(d,Math.hypot(x-a.x-vx*t,z-a.y-vz*t))}return d};
// stepping stones (decor)
[[6.2,9.4],[6.9,9.9],[7.6,10.4]].forEach(([x,z])=>add(new THREE.CylinderGeometry(.38,.42,.18,9),rockM,x,0,z,{nonav:1}));
// ---------- wide wooden bridge (two can walk side by side) ----------
const wood=M('#d49a62',{r:.9}),wood2=M('#b0774a',{r:.9}),dark=M('#8a5a3a',{r:.8});
const BR={x0:15.6,x1:19.0,bz:10.1,half:2.25};const archY=z=>.2+Math.cos(Math.max(-1,Math.min(1,(z-BR.bz)/BR.half))*1.1)*.24;
{const bx=(BR.x0+BR.x1)/2,w=BR.x1-BR.x0;
 for(let z=BR.bz-BR.half;z<=BR.bz+BR.half+.01;z+=.27){const y=archY(z);const p=add(rb(w-.1,.07,.23,.02),R()<.5?wood:M('#9a6d43',{r:.75}),bx+rnd(-.04,.04),y,z,{nonav:1});p.rotation.x=Math.sin((z-BR.bz)/BR.half*1.1)*.18}
 [-1,1].forEach(e=>{const x=e<0?BR.x0+.06:BR.x1-.06;
  const beam=new THREE.CatmullRomCurve3([-1,-.5,0,.5,1].map(t=>new THREE.Vector3(x,archY(BR.bz+t*BR.half)-.12,BR.bz+t*BR.half)));add(new THREE.TubeGeometry(beam,24,.09,6),wood2,0,0,0,{nonav:1});
  for(let t=-1;t<=1.001;t+=.5){const z=BR.bz+t*BR.half;B(.11,.75,.11,wood2,x,archY(z)-.05,z,{r:.02});B(.15,.06,.15,wood,x,archY(z)+.7,z,{r:.02})}
  [.68,.38].forEach(h=>add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1,-.5,0,.5,1].map(t=>new THREE.Vector3(x,archY(BR.bz+t*BR.half)+h,BR.bz+t*BR.half))),24,h>.5?.045:.03,6),wood2,0,0,0))})}
// ---------- rocks & boulders ----------
const boulder=(x,z,sc)=>{const rg=smooth(new THREE.IcosahedronGeometry(sc,3)),rp=rg.attributes.position;for(let i=0;i<rp.count;i++){const q=1+(vnoise(rp.getX(i)*2/sc+x,rp.getY(i)*2/sc,rp.getZ(i)*2/sc)-.5)*.35;rp.setXYZ(i,rp.getX(i)*q,rp.getY(i)*q,rp.getZ(i)*q)}rg.computeVertexNormals();const k=add(rg,R()<.5?rockM:rock2,x,sc*.35,z);k.scale.set(1,rnd(.55,.8),rnd(.8,1.1));k.rotation.y=R()*3;add(new THREE.DodecahedronGeometry(sc*.35,0),rock2,x+sc*.9,sc*.1,z+sc*.3)};
[[1.5,2],[2.4,1.4],[35,4],[34.2,22.5],[12.5,13.4],[24.5,13.8],[1.2,22.4],[16,22.8],[29,1.2]].forEach(([x,z])=>boulder(x,z,rnd(.45,.95)));
// ---------- detailed trees ----------
const pineM=[M('#3f9a5c'),M('#5fb47c'),M('#7fd07a')],leaf=[M('#6fcf4f'),M('#86d65e'),M('#5cbf45'),M('#9be070')],trunkM=M('#9a6a43'),birchM=M('#9a6a43');
function trunk(x,z,sc,h){const tr=new THREE.CylinderGeometry(.3*sc,.5*sc,h*sc,16,6),tp=tr.attributes.position;for(let i=0;i<tp.count;i++){const y=tp.getY(i)/sc;tp.setX(i,tp.getX(i)+Math.sin(y*1.3+x)*.08*sc);if(y<-h/2+.25){tp.setX(i,tp.getX(i)*1.35);tp.setZ(i,tp.getZ(i)*1.35)}}tr.computeVertexNormals();return add(tr,trunkM,x,h*sc/2,z)}
function pine(x,z,sc=1){sc*=1.25;add(new THREE.CylinderGeometry(.22*sc,.34*sc,1.2*sc,12),trunkM,x,.6*sc,z);
 [[1.55,1.0],[1.25,1.85],[.95,2.6],[.6,3.25]].forEach(([rr,y],k)=>{const g=new THREE.SphereGeometry(rr,28,14),p=g.attributes.position;for(let i=0;i<p.count;i++){let py=p.getY(i);py=py>0?py*1.15:py*.3;const f=py>0?1-py/(rr*1.6):1,w=1+Math.sin(Math.atan2(p.getZ(i),p.getX(i))*7+k+x)*.04;p.setXYZ(i,p.getX(i)*w*f,py,p.getZ(i)*w*f)}g.computeVertexNormals();shade(g,PINE);const m=add(g,VC,x,y*sc,z);m.scale.setScalar(sc);m.position.y=y*sc})}
function leafy(x,z,sc=1,birch=false){sc*=.8;trunk(x,z,sc,2.2);const lumps=[];for(let k=0;k<7;k++){const a=k/7*Math.PI*2+R();lumps.push([Math.cos(a),rnd(-.1,.6),Math.sin(a),.55,rnd(.1,.2)])}lumps.push([0,1,0,.6,.18]);
 const c=add(shade(blob(1.7,lumps,x),birch?LEAF[2]:LEAF[Math.floor(x+z)%2]),VC,x,3.2*sc,z);c.scale.set(sc,sc*.82,sc);
 if(!birch&&(Math.floor(x*7)%3===0)){const fm=M('#ff6b5a');for(let k=0;k<8;k++){const a=k*2.39+.3,h=rnd(-.4,.6),rr=1.75*Math.sqrt(1-h*h*.6);add(new THREE.SphereGeometry(.15*sc,12,8),fm,x+Math.cos(a)*rr*sc,(3.2+h*1.4)*sc,z+Math.sin(a)*rr*sc,{cast:false})}}}
function tree(x,z,sc=1,t=0){if(t===0)pine(x,z,sc);else leafy(x,z,sc,t===2)}
[[1,6,1.2,0],[2.6,7.6,1,2],[1.2,13,1.3,0],[3,14.8,1,1],[9,1,1.2,1],[16.4,1,1.1,0],[35,13,1.1,1],[35.2,17.5,1.2,0],[22,23.2,1,2],[2.4,22.6,1.1,0],[13.5,14.2,.9,1],[33,1.2,1,1]].forEach(([x,z,sc,t])=>tree(x,z,sc,t));
// flowers, tufts, bushes (decor, not obstacles unless large)
const fl=[M('#ffd34a'),M('#ff8fb3'),M('#fffaf0'),M('#c69cff'),M('#7fc8ff')];
const okDecor=(x,z)=>distRiver(x,z)>halfW+.5&&!(x>17.5&&x<34.8&&z<8.2)&&Math.hypot(x-7,z-17.6)>4.3&&Math.hypot(x-10.5,z-3.3)>4.4&&!(x>15&&x<20&&z>7.5&&z<12.8);
for(let i=0;i<260;i++){const x=rnd(.6,35.4),z=rnd(.6,23.4);if(!okDecor(x,z))continue;add(new THREE.ConeGeometry(.06,rnd(.15,.3),4),R()<.5?grass2:grass,x,.1,z,{cast:false,nonav:1})}
for(let i=0;i<110;i++){const x=rnd(.8,35),z=rnd(.8,23);if(!okDecor(x,z))continue;{const f=fl[i%5];for(let p=0;p<5;p++){const a=p/5*Math.PI*2;const pe=add(new THREE.SphereGeometry(.07,8,6),f,x+Math.cos(a)*.07,.16,z+Math.sin(a)*.07,{cast:false,nonav:1});pe.scale.y=.55}add(new THREE.SphereGeometry(.045,8,6),fl[0],x,.18,z,{cast:false,nonav:1})}}
for(let i=0;i<22;i++){const x=rnd(1,35),z=rnd(1,23);if(!okDecor(x,z)||(x>20&&x<34.5&&z>14.5&&z<22.5))continue;const sc=rnd(.5,.85);const b=add(shade(blob(.7,[[1,0,0,.6,.15],[-1,0,.3,.6,.15],[0,.3,1,.6,.12]],x),LEAF[i%2]),VC,x,.42*sc,z);b.scale.set(1.25*sc,.75*sc,sc);const ff=fl[(i+1)%5];for(let k=0;k<8;k++){const a=k*2.39,h=rnd(.1,.8);add(new THREE.SphereGeometry(.07,8,6),ff,x+Math.cos(a)*.8*(1-h*.4)*sc,(.42+h*.5)*sc,z+Math.sin(a)*.6*(1-h*.4)*sc,{cast:false,nonav:1})}}

// ---------- work deck (north bank) ----------
const DECK={x0:17.9,x1:34.5,z0:.7,z1:7.7,top:.08};
B(DECK.x1-DECK.x0,.14,DECK.z1-DECK.z0,wood,(DECK.x0+DECK.x1)/2,-.06,(DECK.z0+DECK.z1)/2,{r:.03,nonav:1});
for(let x=DECK.x0+.3;x<DECK.x1;x+=.45)B(.02,.002,DECK.z1-DECK.z0-.1,wood2,x,DECK.top,(DECK.z0+DECK.z1)/2,{cast:false,r:.001,nonav:1});

// ---------- campfire circle with natural lying logs (south-west) ----------
const FIRE={x:7,z:17.5};
add(new THREE.CylinderGeometry(4,4,.05,40),M('#cdb48a',{r:1}),7,0,17.6,{cast:false,nonav:1});
for(let i=0;i<11;i++){const a=i/11*Math.PI*2;const sg=smooth(new THREE.IcosahedronGeometry(.17,2));sg.computeVertexNormals();const st=add(sg,rockM,FIRE.x+Math.cos(a)*.78,.1,FIRE.z+Math.sin(a)*.78);st.scale.set(1.2,.75,1);st.rotation.y=a}
for(let i=0;i<5;i++){const l=add(new THREE.CylinderGeometry(.08,.09,.95,10),M('#7a4a2a',{r:1}),FIRE.x+Math.cos(i*1.25)*.25,.25,FIRE.z+Math.sin(i*1.25)*.25);l.rotation.z=1.2;l.rotation.y=i*1.25}
// flame: layered teardrop tongues (red-orange outside, yellow, white-hot core) that flicker and sway, plus a soft glow
const tear=(()=>{const pts=[];for(let i=0;i<=16;i++){const y=i/16;pts.push(new THREE.Vector2(Math.max(.001,.5*Math.sin(Math.PI*Math.pow(y,.55))*(1-y*.35)),y))}return new THREE.LatheGeometry(pts,14)})();
const fm=(c,o)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
const fire=new THREE.Group();fire.position.set(FIRE.x,.18,FIRE.z);scene.add(fire);const fire2=new THREE.Object3D();const tongues=[];
[[0,0,.62,1.25,'#ff4a12',.75],[.13,.06,.42,.95,'#ff7a1a',.8],[-.12,-.05,.4,.85,'#ff7a1a',.8],[.05,-.14,.36,.8,'#ff5a1a',.7],[-.05,.13,.34,.75,'#ff6a1a',.7],
 [0,0,.4,.95,'#ff9a20',.8],[.06,-.04,.26,.7,'#ffc23a',.8],[0,0,.13,.38,'#fff0b0',.9]].forEach(([x,z,w,h,c,o],i)=>{const m=new THREE.Mesh(tear,fm(c,o));m.position.set(x,0,z);m.scale.set(w,h,w);m.renderOrder=5+i;m.userData={w,h,x,z,ph:i*1.7};fire.add(m);tongues.push(m)});
const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,200,120,1)');gr.addColorStop(.35,'rgba(255,140,60,.45)');gr.addColorStop(1,'rgba(255,100,40,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t})();
const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.55,toneMapped:false}));halo.scale.set(2.6,2.6,1);halo.position.set(0,.55,0);fire.add(halo);
const fireL=plight('#ff9a4a',6,12,9,FIRE.x,1.2,FIRE.z);
const logM=M('#8f6139',{r:.9}),endM=M('#e2c08d',{r:.9}),barkM=M('#5c3d24',{r:1});
const LOGS=[];
const logBench=(x,z,w,r0,ry,sd)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);
 const geo=new THREE.CylinderGeometry(r0*.9,r0,w,18,12);const P=geo.attributes.position,v=new THREE.Vector3();
 for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);const t=v.y/w,an=Math.atan2(v.z,v.x);
  const k=1+.07*Math.sin(an*3+sd)+.05*Math.sin(t*9+sd*2)+.04*Math.sin(an*5+t*6);v.x*=k;v.z*=k;v.x+=Math.sin(t*Math.PI+sd)*.08*w/4;P.setXYZ(i,v.x,v.y,v.z)}
 geo.computeVertexNormals();const l=add(geo,sd%2?logM:barkM,0,r0*.72,0,{p:g});l.rotation.z=Math.PI/2;
 const c=add(new THREE.CylinderGeometry(r0*.86,r0*.86,.02,18),endM,-w/2-.005,r0*.72,0,{p:g});c.rotation.z=Math.PI/2;
 const r2=add(new THREE.TorusGeometry(r0*.5,.012,4,16),barkM,-w/2-.02,r0*.72,0,{p:g,cast:false});r2.rotation.y=Math.PI/2;
 const br=add(new THREE.CylinderGeometry(.04,.07,.35+sd*.05,6),barkM,w*(.15+sd*.05),r0*1.3,-r0*.3,{p:g});br.rotation.z=-.9-sd*.1;br.rotation.x=-.4;
 for(let k=0;k<3;k++){const m=add(new THREE.IcosahedronGeometry(.07+R()*.05,0),leaf[0],rnd(-w/2,w/2),.05,-r0*.9,{p:g,cast:false,nonav:1});m.scale.y=.5}
 LOGS.push({x,z,w,ry,top:r0*.72+r0})};
logBench(7.4,20.1,4.3,.38,Math.PI+.12,1);logBench(4.5,17.1,3.2,.31,Math.PI/2+.28,2);logBench(9.8,17.9,3.8,.42,-Math.PI/2-.18,3);logBench(5.3,14.9,1.9,.27,.55,4);
cyl(.3,.33,.5,barkM,8.7,0,15.1,12);cyl(.3,.3,.02,endM,8.7,.5,15.1,12);
// hammock between two trees
leafy(16.4,22.2,1);leafy(20.2,22.5,1);{const c=new THREE.CatmullRomCurve3([new THREE.Vector3(16.5,1.6,22.2),new THREE.Vector3(18.3,.8,22.35),new THREE.Vector3(20.1,1.6,22.5)]);add(new THREE.TubeGeometry(c,20,.28,8),M('#e8875b',{r:.9}),0,0,0)}

// ---------- open-air bar (north-west) ----------
const stone=M('#e7a983',{r:.85}),stoneTop=M('#fff4e4',{r:.6}),gold=M('#f2c35a',{m:.2,r:.5});
add(new THREE.CylinderGeometry(4.2,4.2,.12,6),M('#b9a98c',{r:.9}),10.5,0,3.3,{cast:false,nonav:1});
B(5.4,1.05,.75,stone,10.5,.06,4.0,{r:.05});B(5.6,.08,.95,stoneTop,10.5,1.11,4.0,{r:.03});
B(5.2,.04,.04,glow('#ffd27a','#ffb347',1.2,1.4),10.5,.14,4.39,{cast:false});
B(5.6,2.6,.3,stone,10.5,.06,1.6,{r:.04});
for(let k=0;k<3;k++){B(5.0,.04,.26,glow('#fff1d0','#ffcf7a',.8,.9),10.5,.85+k*.55,1.8,{cast:false});
 for(let i=0;i<14;i++)cyl(.05,.06,.3,M(['#7a2e2a','#2d4a3a','#c9a046','#3b5a7a','#d9e8f0'][(i+k)%5],{r:.2,m:.1}),8.3+i*.33,.89+k*.55,1.8,8)}
const neon=glow('#ff5fa2','#ff3d8b',1.6,1.4);add(new THREE.TorusGeometry(.35,.04,8,24),neon,10.5,3.05,1.6,{cast:false});B(1.5,.06,.06,neon,10.5,3.05,1.62,{cast:false});
const BAR_STOOLS=[8.6,9.9,11.2,12.5];BAR_STOOLS.forEach(x=>{cyl(.2,.2,.07,gold,x,.82,4.85,14);cyl(.025,.025,.7,dark,x,.12,4.85,6)});
const HIGH=[[7.3,5.6],[13.8,5.6]];HIGH.forEach(([x,z])=>{cyl(.42,.42,.05,stoneTop,x,1.05,z,20);cyl(.04,.04,.95,dark,x,.12,z,8);[0,2.1,4.2].forEach(a=>{cyl(.17,.17,.06,gold,x+Math.cos(a)*.75,.78,z+Math.sin(a)*.75,12);cyl(.02,.02,.66,dark,x+Math.cos(a)*.75,.12,z+Math.sin(a)*.75,6)})});
const bulbs=glow('#fff3d6','#ffd27a',1,1.4);
{const ps=[[6.6,1.0],[14.4,1.0],[14.6,6.9],[6.4,6.9]];ps.forEach(([x,z])=>cyl(.05,.06,3.2,dark,x,.06,z,6));
 for(let i=0;i<4;i++){const [ax,az]=ps[i],[bx,bz]=ps[(i+1)%4];new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax,3.2,az),new THREE.Vector3((ax+bx)/2,2.6,(az+bz)/2),new THREE.Vector3(bx,3.2,bz)).getPoints(12).forEach(p=>add(new THREE.SphereGeometry(.06,8,6),bulbs,p.x,p.y,p.z,{cast:false}))}}
plight('#ff8fc0',0,5,7,10.5,2.6,2.6);

// ---------- campsite (south-east meadow) ----------
const canvas1=M('#fff1d6',{r:1}),canvas2=M('#f59a73',{r:1}),canvas3=M('#8fcf9a',{r:1}),inside=M('#3b2c22',{r:1,x:{side:THREE.DoubleSide}}),rope=M('#d8cfbf'),stake=M('#555');
const guy=(g,ax,ay,az,bx,bz)=>{const a=new THREE.Vector3(ax,ay,az),b=new THREE.Vector3(bx,.02,bz),d=b.clone().sub(a),m=add(new THREE.CylinderGeometry(.008,.008,d.length(),4),rope,(ax+bx)/2,(ay+.02)/2,(az+bz)/2,{p:g,cast:false,nonav:1});m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());add(new THREE.CylinderGeometry(.02,.01,.12,4),stake,bx,.04,bz,{p:g,cast:false,nonav:1})};
// A-frame ridge tent: two sloped canvas panels, back wall, open door flaps, poles, guy ropes, groundsheet
const TENTS=[];
const aTent=(x,z,ry,m,trim)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);TENTS.push({g,x:x+Math.sin(ry)*2.1,z:z+Math.cos(ry)*2.1,ry});
 const L=2.6,H=1.45,Wd=1.2,sl=Math.hypot(Wd,H),ang=Math.atan2(H,Wd);
 B(2.8,.02,3.0,M('#5b6b4a',{r:1}),0,0,.1,{p:g,cast:false,nonav:1});
 [-1,1].forEach(e=>{const p=add(new THREE.BoxGeometry(.04,sl,L+.3),m,e*Wd/2,H/2,0,{p:g});p.rotation.z=e*(Math.PI/2-ang);
  add(new THREE.BoxGeometry(.05,.08,L+.32),trim,e*(Wd+.02),.04,0,{p:g})});
 const tri=new THREE.Shape([new THREE.Vector2(-Wd,0),new THREE.Vector2(Wd,0),new THREE.Vector2(0,H)]);
 add(new THREE.ShapeGeometry(tri),m,0,0,-L/2,{p:g}).material.side=THREE.DoubleSide;
 add(new THREE.ShapeGeometry(tri),inside,0,0,-L/2+.05,{p:g,cast:false});
 add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-Wd*.6,0),new THREE.Vector2(Wd*.6,0),new THREE.Vector2(0,H*.62)])),inside,0,.01,L/2-.05,{p:g,cast:false});
 [-1,1].forEach(e=>{const f=add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0,0),new THREE.Vector2(e*Wd,0),new THREE.Vector2(0,H)])),m,0,0,L/2,{p:g});f.material=m.clone();f.material.side=THREE.DoubleSide;f.rotation.y=e*-1.0;f.position.x=e*.02});
 add(new THREE.CylinderGeometry(.025,.025,L+.7,6),wood2,0,H+.02,0,{p:g}).rotation.x=Math.PI/2;
 [-1,1].forEach(e=>{cyl(.025,.025,H+.12,wood2,0,0,e*(L/2+.3),6,{p:g});guy(g,0,H+.05,e*(L/2+.3),0,e*(L/2+1.0));guy(g,0,H*.5,e*(L/2+.1),e>0?1.0:-1.0,e*(L/2+.5))});
 [-1,1].forEach(e=>[-.8,.8].forEach(zz=>guy(g,e*Wd*.55,H*.45,zz,e*(Wd+.55),zz)));
 B(.7,.02,.45,M('#b5532f'),0,0,L/2+.4,{p:g,cast:false,nonav:1});
 [-.15,.15].forEach(dx=>B(.12,.08,.26,M('#3a3a3a'),dx,.01,L/2+.75,{p:g,r:.03}))};
aTent(23.2,17.4,0,canvas1,M('#b9a98c'));aTent(27.4,16.6,-.3,canvas2,M('#8a3f25'));
// dome tent with crossing poles, vestibule, window and guy lines
const dome=(x,z,ry,m)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);TENTS.push({g,x:x+Math.sin(ry)*2.0,z:z+Math.cos(ry)*2.0,ry});
 const d=add(new THREE.SphereGeometry(1.15,24,12,0,Math.PI*2,0,Math.PI/2),m,0,0,0,{p:g});d.scale.y=.82;
 const pole=M('#b0774a',{r:.8});[Math.PI/4,-Math.PI/4].forEach(a=>{const t=add(new THREE.TorusGeometry(1.165,.02,5,32,Math.PI),pole,0,0,0,{p:g,cast:false});t.rotation.y=a;t.scale.y=.82});
 const v=add(new THREE.SphereGeometry(.75,16,8,-Math.PI/2,Math.PI,0,Math.PI/2),M('#56704a',{r:.9,f:true,x:{side:THREE.DoubleSide}}),0,0,.75,{p:g});v.scale.set(1,1.15,1.1);
 const door=add(new THREE.CircleGeometry(.42,20,0,Math.PI),inside,0,.02,1.55,{p:g,cast:false});door.scale.y=1.4;
 const win=add(new THREE.CircleGeometry(.22,16),M('#2a3530',{r:.4}),0,.65,-1.04,{p:g,cast:false});win.rotation.y=Math.PI;win.scale.x=1.6;
 B(.9,.02,.04,M('#e7a63c'),0,.15,1.6,{p:g,cast:false,nonav:1});
 [0,1,2,3].forEach(k=>{const a=k*Math.PI/2+Math.PI/4;guy(g,Math.cos(a)*.85,.62,Math.sin(a)*.85,Math.cos(a)*1.75,Math.sin(a)*1.75)})};
dome(31.6,18.4,-.4,canvas3);
// camping chairs + small fire + lantern + picnic table
const CAMP={x:27.6,z:20.2},campSeats=[];
const campChair=(x,z,ry,c,seat=true)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);const cm=M(c,{r:.9});add(new THREE.BoxGeometry(.55,.04,.5),cm,0,.38,0,{p:g});const bk=add(new THREE.BoxGeometry(.55,.6,.04),cm,0,.7,-.27,{p:g});bk.rotation.x=-.2;
 [-1,1].forEach(e=>add(new THREE.BoxGeometry(.04,.04,.5),M('#333'),e*.3,.55,0,{p:g}));[[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([i,k])=>add(new THREE.CylinderGeometry(.015,.015,.5,5),M('#333'),i*.25,.2,k*.22,{p:g}));if(seat)campSeats.push({x,z,ry})};
const ring2=add(new THREE.TorusGeometry(.45,.12,6,10),rockM,CAMP.x,.08,CAMP.z);ring2.rotation.x=Math.PI/2;add(new THREE.ConeGeometry(.22,.55,7),glow('#ffb347','#ff7a1a',2.2,3),CAMP.x,.4,CAMP.z,{cast:false});
plight('#ff9a4a',4,14,8,CAMP.x,.9,CAMP.z);
// spots outside each tent for overflow sleepers (tent holds 3): a camp chair, then the grass
{const L2W=(T,lx,lz)=>{const p=T.g.position,r=T.g.rotation.y;return{x:p.x+lx*Math.cos(r)+lz*Math.sin(r),z:p.z-lx*Math.sin(r)+lz*Math.cos(r)}};
 const OUT=[[[1.75,2.7,2.6],[-1.6,2.6,.5],[-.6,3.4,-1.9]],[[1.75,2.7,2.6],[-1.6,2.6,.5],[-.6,3.4,-1.9]],[[1.55,2.4,2.6],[-1.45,2.3,.5],[-.5,3.0,-1.9]]];
 const A=[[-.55,.65,.05,.15],[0,.7,-.04,-.1],[.55,.62,.03,.2]],D=A.map(([x,z,y,r])=>[x*.62,z*.75,y,r]),IN=[A,A,D];
 TENTS.forEach((T,i)=>{const r=T.g.rotation.y;
  T.inside=IN[i].map(([lx,lz,yw,roll])=>({...L2W(T,lx,lz),ry:r+yw,roll,sc:IN[i]===D?.78:1}));
  T.out=OUT[i].map(([lx,lz,yw],k)=>{const w=L2W(T,lx,lz);if(k===0)campChair(w.x,w.z,r+yw,['#3d6b8a','#8a5a3d','#6b3d8a'][i],false);return{...w,ry:r+yw,chair:k===0,roll:k===2?.9:0}})})}
campChair(26.2,20.7,Math.PI*.62,'#2f5a46');campChair(29.0,20.9,-Math.PI*.62,'#c96f4a');campChair(27.6,21.75,Math.PI,'#e7a63c');
const PIC={x:22.8,z:20.8};B(1.8,.06,.8,wood,PIC.x,.72,PIC.z,{r:.02});[-1,1].forEach(e=>{B(1.8,.05,.3,wood,PIC.x,.42,PIC.z+e*.62,{r:.02});B(.06,.72,.06,wood2,PIC.x+e*.8,0,PIC.z);[-1,1].forEach(k=>B(.05,.42,.05,wood2,PIC.x+k*.8,0,PIC.z+e*.62))});
cyl(.1,.12,.3,M('#2a2a2a',{m:.6}),22.4,.78,20.8,8);add(new THREE.SphereGeometry(.09,10,8),glow('#fff3d6','#ffd27a',1.2,1.75),22.4,.95,20.8,{cast:false});
plight('#ffcf7a',0,10,6,22.4,1.2,20.8);
{const ps=[[21.5,15.4],[25,14.9],[29.5,15.0],[33.4,16.2]];ps.forEach(([x,z])=>cyl(.04,.05,2.6,wood2,x,0,z,6));for(let i=0;i<ps.length-1;i++){const [ax,az]=ps[i],[bx,bz]=ps[i+1];new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax,2.6,az),new THREE.Vector3((ax+bx)/2,2.0,(az+bz)/2),new THREE.Vector3(bx,2.6,bz)).getPoints(10).forEach(p=>add(new THREE.SphereGeometry(.06,8,6),bulbs,p.x,p.y,p.z,{cast:false}))}}
for(let i=0;i<9;i++){const l=add(new THREE.CylinderGeometry(.08,.08,.8,6),trunkM,33.6+(i%3)*.17,.08+Math.floor(i/3)*.15,21.6);l.rotation.z=Math.PI/2;l.rotation.y=Math.PI/2}
{const cn=add(new THREE.SphereGeometry(1,16,8,0,Math.PI*2,Math.PI/2,Math.PI/2),M('#b5532f',{r:.6}),30.5,.35,12.9);cn.scale.set(1.6,.35,.38);cn.rotation.y=.25}

// ---------- night decorations: string lights over the work deck, bridge lanterns, more bar lights ----------
{const bp=[];const sag=(a,b,h,dip,n)=>new THREE.QuadraticBezierCurve3(new THREE.Vector3(a[0],h,a[1]),new THREE.Vector3((a[0]+b[0])/2,h-dip,(a[1]+b[1])/2),new THREE.Vector3(b[0],h,b[1])).getPoints(n).forEach(p=>bp.push(p));
 // work deck: poles along both long edges, zig-zag strands across
 const F=[[18.15,.85],[22,.85],[26,.85],[30,.85],[34.25,.85]],K=[[18.15,7.55],[22,7.55],[26,7.55],[30,7.55],[34.25,7.55]];
 [...F,...K].forEach(([x,z])=>{cyl(.05,.06,3.0,wood2,x,.08,z,8);add(new THREE.SphereGeometry(.07,10,8),wood,x,3.1,z,{cast:false})});
 for(let i=0;i<F.length;i++){sag(F[i],K[i],3.05,.55,16);if(i<F.length-1){sag(F[i],K[i+1],3.05,.7,18);sag(F[i],F[i+1],3.05,.35,10);sag(K[i],K[i+1],3.05,.35,10)}}
 // bar: a second, lower canopy of lights criss-crossing
 sag([6.6,1.0],[14.6,6.9],3.0,.8,26);sag([14.4,1.0],[6.4,6.9],3.0,.8,26);
 // camp: extra strand between the tents
 sag([21.5,15.4],[22.4,20.6],2.6,.5,12);sag([29.5,15.0],[27.6,20.2],2.6,.5,12);
 const bm=new THREE.InstancedMesh(new THREE.SphereGeometry(.065,8,6),bulbs,bp.length),o=new THREE.Object3D();bp.forEach((p,i)=>{o.position.copy(p);o.updateMatrix();bm.setMatrixAt(i,o.matrix)});bm.userData.nonav=1;scene.add(bm);
 if(bm.instanceColor===null){const cs=['#fff1c9','#ffd27a','#ffb3c7','#bfe3ff'].map(c=>new THREE.Color(c));bp.forEach((p,i)=>bm.setColorAt(i,cs[i%4]))}
 // bridge lanterns on the four corner posts
 const lm=glow('#fff0c8','#ffb347',.6,2.2);[[BR.x0+.06,BR.bz-BR.half],[BR.x0+.06,BR.bz+BR.half],[BR.x1-.06,BR.bz-BR.half],[BR.x1-.06,BR.bz+BR.half]].forEach(([x,z])=>{const y=archY(z)+.75;B(.2,.03,.2,wood2,x,y,z,{r:.01,cast:false});add(new THREE.SphereGeometry(.13,14,10),lm,x,y+.16,z,{cast:false});add(new THREE.ConeGeometry(.15,.1,8),wood2,x,y+.33,z,{cast:false})});
 plight('#ffc27a',0,5,6,(BR.x0+BR.x1)/2,1.4,BR.bz);
 // deck: warm fill at night so desks are readable, and paper lanterns
 plight('#ffd9a8',0,7,12,22,3.4,4.2);plight('#ffd9a8',0,7,12,30,3.4,4.2);
 const pm=[glow('#ffd1dc','#ff8fb0',.4,1.6),glow('#fff0c0','#ffc04a',.4,1.6),glow('#d6ecff','#8fc8ff',.4,1.4)];
 [[20,2.6],[24,6],[28,2.6],[32,6]].forEach(([x,z],i)=>{const l=add(new THREE.SphereGeometry(.22,16,12),pm[i%3],x,2.55,z,{cast:false});l.scale.y=1.25;cyl(.006,.006,.45,dark,x,2.75,z,4)});
 [[8.2,3.2],[10.5,2.4],[12.8,3.2]].forEach(([x,z],i)=>{const l=add(new THREE.SphereGeometry(.22,16,12),pm[i%3],x,2.45,z,{cast:false});l.scale.y=1.25});
 plight('#ffb38a',0,6,9,10.5,2.2,5.2)}

// ---------- helpers for office.js ----------
const onBridge=(x,z)=>x>BR.x0&&x<BR.x1&&Math.abs(z-BR.bz)<BR.half+.05;
const groundY=(x,z)=>onBridge(x,z)?archY(z)+.04:(x>DECK.x0&&x<DECK.x1&&z>DECK.z0&&z<DECK.z1)?DECK.top:0;
const blockedWater=(x,z)=>!onBridge(x,z)&&distRiver(x,z)<halfW+.3;
// seats around the campfire (on the logs), camp chairs, bar stools, picnic benches, hammock, river bank
const spots=[];const face=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z);
LOGS.forEach((L,li)=>{const n=Math.max(1,Math.floor(L.w/1.15));for(let i=0;i<n;i++){const u=(i-(n-1)/2)*1.15,x=L.x+u*Math.cos(L.ry),z=L.z-u*Math.sin(L.ry),ry=face(x,z,FIRE.x,FIRE.z);
 spots.push({x,z,ry,y:L.top-.3,sit:1,sofa:'log'+li,si:i,where:'營火',app:{x:x+Math.sin(ry)*.85,z:z+Math.cos(ry)*.85}})}});
spots.push({x:8.7,z:15.1,ry:face(8.7,15.1,FIRE.x,FIRE.z),y:.2,sit:1,sofa:'log3',si:-1,where:'營火',app:{x:8.2,z:15.8}});
campSeats.forEach((c,i)=>spots.push({x:c.x,z:c.z,ry:c.ry,y:.08,sit:1,sofa:'camp',si:i,where:'露營區',app:{x:c.x+Math.sin(c.ry)*.7,z:c.z+Math.cos(c.ry)*.7}}));
BAR_STOOLS.forEach((x,i)=>spots.push({x,z:4.85,ry:Math.PI,y:.58,sit:1,sofa:'bar',si:i,where:'露天酒吧',app:{x,z:5.7}}));
HIGH.forEach(([hx,hz])=>[0,2.1].forEach(a=>{const x=hx+Math.cos(a)*.75,z=hz+Math.sin(a)*.75,ry=face(x,z,hx,hz);spots.push({x,z,ry,y:.52,sit:1,where:'露天酒吧',app:{x:x+Math.cos(a)*.55,z:z+Math.sin(a)*.55}})}));
[-1,1].forEach(e=>[-.45,.45].forEach(dx=>{const z=PIC.z+e*.62;spots.push({x:PIC.x+dx,z,ry:e>0?Math.PI:0,y:.17,sit:1,where:'野餐桌',app:{x:PIC.x+dx,z:z+e*.6}})}));
spots.push({x:18.3,z:22.35,ry:0,y:.55,sit:1,where:'吊床',app:{x:18.3,z:21.5}});
[[4.0,7.3,0],[13.0,12.4,Math.PI],[24.0,12.2,Math.PI],[30.5,8.2,0]].forEach(([x,z,ry])=>spots.push({x,z,ry,y:0,where:'河邊',app:{x,z}}));
spots.push({x:16.6,z:10.1,ry:-Math.PI/2,y:archY(10.1)+.04,where:'小橋',app:{x:16.9,z:9.0}});

// sparks rising from the campfire (more when more work is done today)
const sparkM=glow('#ffd27a','#ff9a3a',2,3);const sparks=[];for(let i=0;i<24;i++){const m=add(new THREE.SphereGeometry(.035,5,4),sparkM,FIRE.x,.5,FIRE.z,{cast:false,nonav:1});m.userData.p=R();sparks.push(m)}
let fireLv=.35;
function setFire(done){fireLv=Math.min(1,done/15);}
// ---------- animation + mood ----------
function tick(t){const k=.6+fireLv*.8;fire.scale.setScalar(k);tongues.forEach(m=>{const u=m.userData,f=1+Math.sin(t*9+u.ph)*.12+Math.sin(t*15.7+u.ph*2)*.07;m.scale.set(u.w*(1-(f-1)*.4),u.h*f,u.w*(1-(f-1)*.4));m.rotation.z=Math.sin(t*3.1+u.ph)*.12;m.rotation.x=Math.cos(t*2.7+u.ph)*.1;m.position.x=u.x+Math.sin(t*4+u.ph)*.03});halo.material.opacity=.45+Math.sin(t*11)*.06+Math.sin(t*6.3)*.05;fireL.intensity=fireL.userData.base*(.6+fireLv*.9)*(1+Math.sin(t*13)*.08+Math.sin(t*7)*.06);
 const ns=Math.round(4+fireLv*20);sparks.forEach((m,i)=>{m.visible=i<ns;if(!m.visible)return;const p=(t*.35+m.userData.p)%1;m.position.set(FIRE.x+Math.sin(i*3.1+t)*.25*p,.6+p*(1.6+fireLv*1.6),FIRE.z+Math.cos(i*2.3+t)*.25*p);m.scale.setScalar(1-p)});
 ripples.forEach((m,i)=>{m.position.x+=.004;if(m.position.x>36)m.position.x=0;m.material.opacity=.45+Math.sin(t*2+i)*.15})}
function setMood(f){EM.forEach(([m,d,n])=>m.emissiveIntensity=d+(n-d)*f);LT.forEach(([l,d,n])=>{l.intensity=d+(n-d)*f;l.userData.base=l.intensity;l.visible=l.intensity>0});waterM.emissiveIntensity=.25+f*.15}
setMood(0);
return{TENTS,setFire,groundY,blockedWater,spots,DECK,FIRE,BR,tick,setMood,ground,grassM:grass}}
