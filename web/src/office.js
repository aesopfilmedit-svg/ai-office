import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

export const TEAMS=['Claude','Gemini','GPT','Codex'],KINDS=['claude','gemini','gpt','codex'],TC=['#e8875b','#5b8def','#a07cff','#2fbf8f'];
import {FAMILIES,makeChar} from './chars.js';
import {buildNature} from './nature.js';
export {FAMILIES};
export const FICON=['🤖','🐱','🐶','🐻','🟢','🐧','🍄','🐰'];

export function createOffice(host,ov){
const RW=36,RD=24,WH=3.4,CX=RW/2,CZ=RD/2;
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];

/* ---------- renderer ---------- */
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.NeutralToneMapping;renderer.outputColorSpace=THREE.SRGBColorSpace;
host.prepend(renderer.domElement);
const scene=new THREE.Scene();
const cam=new THREE.OrthographicCamera(-20,20,12,-12,0.1,300);
const target=new THREE.Vector3(CX+.6,-.6,CZ+1.2);
const ISO=new THREE.Vector3(30,31,36);
cam.position.copy(target).add(ISO);cam.lookAt(target);
const controls=new OrbitControls(cam,renderer.domElement);
controls.target.copy(target);controls.enableDamping=true;controls.minZoom=.8;controls.maxZoom=3.5;
controls.maxPolarAngle=1.25;controls.minPolarAngle=0;controls.minAzimuthAngle=-.1;controls.maxAzimuthAngle=1.6;controls.screenSpacePanning=true;
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,cam));
// soft contact shadows (desktop only) and a gentle miniature (tilt-shift) blur at the top and bottom edges
const HQ=Math.min(innerWidth,innerHeight)>700;
const gtao=new GTAOPass(scene,cam,512,512);gtao.updateGtaoMaterial({radius:.9,distanceExponent:1,thickness:1.5,scale:1.1,samples:12});gtao.blendIntensity=.6;gtao.overrideVisibility=function(){const c=this._visibilityCache;this.scene.traverse(o=>{c.set(o,o.visible);if(o.isPoints||o.isLine||o.isSprite||o.material?.transparent||o.userData.noAO)o.visible=false})};gtao.enabled=HQ;composer.addPass(gtao);
const bloom=new UnrealBloomPass(new THREE.Vector2(512,512),.5,.5,.9);composer.addPass(bloom);composer.addPass(new OutputPass());
const tilt=new ShaderPass({uniforms:{tDiffuse:{value:null},res:{value:new THREE.Vector2(2,2)}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform sampler2D tDiffuse;uniform vec2 res;varying vec2 vUv;void main(){float d=smoothstep(.3,.6,abs(vUv.y-.5));vec4 c=vec4(0.);float t=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){float w=3.-length(vec2(i,j));c+=texture2D(tDiffuse,vUv+vec2(float(i),float(j))*d*2.6/res)*w;t+=w;}vec2 q=vUv-.5;gl_FragColor=vec4((c/t).rgb*(1.-dot(q,q)*.35),1.);}'});
tilt.enabled=HQ;composer.addPass(tilt);
// pixel-art pass: crisp outlines on depth edges, light rims on normal creases, limited palette
const nrmRT=new THREE.WebGLRenderTarget(2,2,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthTexture:new THREE.DepthTexture(2,2)});
const nrmMat=new THREE.MeshNormalMaterial(),noNormal=[];
const pixelPass=new ShaderPass({uniforms:{tDiffuse:{value:null},tNormal:{value:nrmRT.texture},tDepth:{value:nrmRT.depthTexture},res:{value:new THREE.Vector2(2,2)},span:{value:300},on:{value:1}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse,tNormal,tDepth;uniform vec2 res;uniform float span,on;varying vec2 vUv;
 float dep(vec2 u){return texture2D(tDepth,u).x*span;}
 vec3 nor(vec2 u){return texture2D(tNormal,u).xyz*2.-1.;}
 void main(){vec4 c=texture2D(tDiffuse,vUv);if(on<.5){gl_FragColor=c;return;}
  vec2 t=1./res;float d=dep(vUv);if(d>span*.999){gl_FragColor=c;return;}vec3 n=nor(vUv);float de=0.,ne=0.;
  vec2 o[4];o[0]=vec2(t.x,0.);o[1]=vec2(-t.x,0.);o[2]=vec2(0.,t.y);o[3]=vec2(0.,-t.y);
  for(int i=0;i<4;i++){float di=dep(vUv+o[i]);de+=clamp(di-d,0.,1.);vec3 ni=nor(vUv+o[i]);
   float dir=smoothstep(-.01,.01,dot(n-ni,vec3(1.,1.,1.)));ne+=(1.-dot(n,ni))*dir*(1.-step(.12,abs(di-d)));}
  vec3 col=c.rgb;
  if(de>.18)col=col*.32+vec3(.03,.02,.04);else if(ne>.35)col=min(vec3(1.),col*1.25+.04);
  col=floor(col*24.+.5)/24.;
  gl_FragColor=vec4(col,1.);}`});
composer.addPass(pixelPass);

/* ---------- materials ---------- */
const M={};const mat=(k,c,o={})=>M[k]=new THREE.MeshStandardMaterial({color:c,roughness:o.r??.75,metalness:o.m??0,...(o.x||{})});
['wall','trim','desk','deskLeg','chair','sofa','cushion','rugLounge','rugGame','kitchen','kitchenTop','wood','meetFloor','pot','leaf','leaf2','shelf','podRug','slab','crt'].forEach(k=>mat(k,'#888'));
mat('white','#f3f2ef',{r:.45});mat('dark','#1d2028',{r:.5});mat('metal','#a3a8b0',{r:.35,m:.6});mat('black','#14161c',{r:.3,m:.2});
mat('glass','#bfe0ff',{r:.05,m:.1,x:{transparent:true,opacity:.16,depthWrite:false}});
mat('beanA','#e7a63c',{r:.9});mat('beanB','#d45d53',{r:.9});mat('ppTable','#2d6f9c',{r:.5});mat('arcA','#6b3fc0',{r:.4});mat('arcB','#c83b5c',{r:.4});
mat('brass','#c9a046',{r:.28,m:.85});mat('walnut','#5b3a22',{r:.55});mat('leather','#8d4e2c',{r:.45});mat('pillowA','#d6a240',{r:.85});mat('pillowB','#bf5f3d',{r:.85});mat('pillowC','#eee4d3',{r:.9});mat('ceramic','#e9e1d4',{r:.35});
M.marble=new THREE.MeshPhysicalMaterial({color:'#eeeae3',roughness:.18,clearcoat:.6,clearcoatRoughness:.2});
M.sofa=new THREE.MeshPhysicalMaterial({color:'#888',roughness:.85,sheen:1,sheenRoughness:.5,sheenColor:new THREE.Color('#ffffff')});M.cushion=M.sofa.clone();
const emi=(k,c,i=1)=>M[k]=new THREE.MeshStandardMaterial({color:'#000',emissive:c,emissiveIntensity:i,roughness:.4});
emi('screenOn','#86ffb0');emi('screenOff','#1c2a22',0);M.screenOff.color.set('#1c2a22');emi('bulb','#ffd59a');emi('arcScr','#7ef0c8');emi('arcScr2','#ff7ad1');emi('tvOn','#8fb8ff');
const LED=TC.map((c,i)=>emi('led'+i,c,1.5));
const PAL={
studio:{floor:'#d2a066',fj:.06,wall:'#3a4170',trim:'#22264a',desk:'#b8662c',deskLeg:'#8a461c',chair:'#2b2d35',sofa:'#2f5a46',cushion:'#3a6a53',rugLounge:'#ffffff',rugGame:'#4a3858',kitchen:'#efe5d2',kitchenTop:'#3a2d24',wood:'#a3592a',meetFloor:'#c99a62',pot:'#c0663a',leaf:'#7a9a3c',leaf2:'#58752d',shelf:'#8a461c',podRug:'#3a3046',slab:'#3e2414',crt:'#d9ceb0'},

nordic:{floor:'#e7c597',fj:.06,wall:'#fff6ea',trim:'#f0d9b5',desk:'#f3dfbd',deskLeg:'#d4a877',chair:'#f2a37a',sofa:'#9fd0c4',cushion:'#bfe3d9',rugLounge:'#fbf6ee',rugGame:'#cfbea2',kitchen:'#f8f4ee',kitchenTop:'#b38f68',wood:'#b78959',meetFloor:'#ddd2bf',pot:'#c98f6a',leaf:'#5f944f',leaf2:'#47783d',shelf:'#b78959',podRug:'#e6d8c1',slab:'#a9865d',crt:'#ebe5d6'}};
/* ---------- builders ---------- */
const gc={};const rb=(w,h,d,r=.04)=>gc[[w,h,d,r]]||(gc[[w,h,d,r]]=new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2-.001,h/2-.001,d/2-.001)));
function add(geo,m,x,y,z,o={}){const me=new THREE.Mesh(geo,typeof m==='string'?M[m]:m);me.position.set(x,y,z);me.castShadow=o.cast!==false;me.receiveShadow=true;if(o.ry)me.rotation.y=o.ry;(o.p||scene).add(me);return me}
const B=(w,h,d,m,x,y,z,o={})=>add(rb(w,h,d,o.r??.03),m,x,y+h/2,z,o);
const cyl=(rt,rbm,h,m,x,y,z,o={})=>add(new THREE.CylinderGeometry(rt,rbm,h,o.seg||20),m,x,y+h/2,z,o);
// ---------- outdoor island ----------
const N=buildNature(scene);
// work area on the wooden deck: three rows of workstations (Claude, Gemini, Codex)
const ROWS=[{team:0,dz:1.4,cz:2.35},{team:1,dz:3.6,cz:4.55},{team:3,dz:5.8,cz:6.75}],SX=[20.0,24.0,28.0];
const seats={},deskLamps=[],PODS=[];const DY=N.DECK.top;
const curveGeo=(r,h,th)=>new THREE.CylinderGeometry(r,r,h,28,1,true,-th/2,th);
function execChair(x,z,ry){const g=new THREE.Group();g.position.set(x,DY,z);g.rotation.y=ry;scene.add(g);const P=(geo,m,px,py,pz)=>add(geo,m,px,py,pz,{p:g});
 for(let i=0;i<5;i++){const a=i*1.2566,l=P(new THREE.BoxGeometry(.06,.04,.36),'metal',Math.sin(a)*.18,.07,Math.cos(a)*.18);l.rotation.y=a;P(new THREE.SphereGeometry(.035,8,6),'black',Math.sin(a)*.34,.035,Math.cos(a)*.34)}
 P(new THREE.CylinderGeometry(.04,.05,.36,10),'metal',0,.27,0);P(rb(.56,.06,.5,.02),'black',0,.46,0);
 P(rb(.66,.15,.62,.07),'chair',0,.55,0);
 const back=P(rb(.62,.82,.14,.07),'chair',0,1.02,-.3);back.rotation.x=-.1;
 const hd=P(rb(.4,.2,.12,.05),'chair',0,1.53,-.36);hd.rotation.x=-.12;
 [-1,1].forEach(e=>{P(new THREE.BoxGeometry(.05,.24,.05),'metal',e*.33,.7,.02);P(rb(.1,.05,.36,.02),'black',e*.33,.84,.02)});return g}
ROWS.forEach(({team,dz,cz})=>{PODS[team]=[34.9,dz];seats[team]=[];
 SX.forEach((x,i)=>{
  B(2.5,.07,1.05,'desk',x,DY+.72,dz,{r:.02});[-1,1].forEach(e=>B(.07,.72,.95,'deskLeg',x+e*1.18,DY,dz,{r:.01}));
  const R=1.25,mz=dz-.28,cZ=mz+R;
  add(curveGeo(R+.012,.46,.78),'black',x,DY+1.2,cZ,{}).rotation.y=Math.PI;
  const sc=add(curveGeo(R,.42,.74),M.screenOff,x,DY+1.2,cZ,{cast:false});sc.rotation.y=Math.PI;
  cyl(.03,.03,.3,'metal',x,DY+.79,mz-.06,{seg:8});B(.34,.02,.2,'metal',x,DY+.79,mz-.06,{r:.01});
  B(.62,.025,.18,'dark',x-.05,DY+.79,dz+.2,{r:.01});B(.07,.03,.11,'dark',x+.42,DY+.79,dz+.18,{r:.015});
  const lx=x+1.0;cyl(.09,.11,.03,'brass',lx,DY+.79,dz-.2,{seg:14});cyl(.012,.012,.42,'brass',lx,DY+.79,dz-.2,{seg:6});const bulb=add(new THREE.CylinderGeometry(.06,.15,.14,16,1,true),M.bulb,lx,DY+1.25,dz-.2,{cast:false});deskLamps.push([lx,dz-.2]);const lampI=deskLamps.length-1;
  if(i%2)cyl(.1,.08,.18,'pot',x-1.0,DY+.79,dz-.25,{seg:12}),add(new THREE.IcosahedronGeometry(.17,0),'leaf',x-1.0,DY+1.06,dz-.25);else cyl(.045,.04,.11,pick(['white','beanB','ceramic']),x-.85,DY+.79,dz+.1,{seg:10});
  execChair(x,cz,Math.PI);
  seats[team].push({x,z:cz,y:DY+.32,ry:Math.PI,sit:1,pod:team,screen:sc,bulb,lampI,app:{x:x-2.0,z:cz}})});
 B(.4,.025,.12,LED[team],18.85,DY+.79,dz,{cast:false,r:.01}).userData.nonav=1});
mat('panel','#cdeee4',{r:.95});mat('panelFrame','#d4a877',{r:.8});
// big round table for the company account: 6 seats
const RT={x:32.4,z:4.1},ROUND=[];
cyl(1.0,1.0,.07,'desk',RT.x,DY+.72,RT.z,{seg:36});cyl(.09,.12,.72,'deskLeg',RT.x,DY,RT.z,{seg:12});cyl(.5,.55,.04,'deskLeg',RT.x,DY,RT.z,{seg:24});
cyl(.16,.12,.2,'pot',RT.x,DY+.79,RT.z,{seg:12});add(new THREE.IcosahedronGeometry(.22,0),'leaf',RT.x,DY+1.12,RT.z);
for(let k=0;k<6;k++){const a=k*Math.PI/3+Math.PI/6,sx=RT.x+Math.sin(a)*1.5,sz=RT.z+Math.cos(a)*1.5,ry=Math.atan2(RT.x-sx,RT.z-sz);
 execChair(sx,sz,ry);
 const lx=RT.x+Math.sin(a)*.6,lz=RT.z+Math.cos(a)*.6;const lg=new THREE.Group();lg.position.set(lx,DY+.79,lz);lg.rotation.y=ry+Math.PI;scene.add(lg);
 add(rb(.42,.02,.3,.01),'dark',0,.01,0,{p:lg});const lid=add(rb(.42,.28,.015,.01),'dark',0,.15,-.15,{p:lg});lid.rotation.x=-.25;
 const sc=add(new THREE.PlaneGeometry(.38,.24),M.screenOff,0,.15,-.14,{p:lg,cast:false});sc.rotation.x=-.25;sc.position.z=-.142;sc.rotation.y=Math.PI;
 ROUND.push({x:sx,z:sz,y:DY+.32,ry,sit:1,round:k,screen:sc,app:{x:RT.x+Math.sin(a)*2.2,z:RT.z+Math.cos(a)*2.2}})}
M.screenOn.side=M.screenOff.side=THREE.DoubleSide;
const allSeats=Object.values(seats).flat();
// lights
const lights=[];
const addL=(x,y,z,k,c='#ffc98a',d=14)=>{const l=new THREE.PointLight(c,10,d,1.6);l.position.set(x,y,z);l.userData.k=k;scene.add(l);lights.push(l)};
deskLamps.forEach(([x,z])=>addL(x,DY+1.15,z,.32,'#ffcf7a',7));
allSeats.forEach(s=>s.light=lights[s.lampI]);
mat('bulbOff','#cfc4b0',{r:.6});let lampLvl=0;
const hemi=new THREE.HemisphereLight('#fff','#444',1);scene.add(hemi);
const sun=new THREE.DirectionalLight('#fff',3);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);const sc_=sun.shadow.camera;sc_.left=-30;sc_.right=30;sc_.top=30;sc_.bottom=-30;sc_.near=1;sc_.far=120;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;sun.shadow.radius=4;
sun.target.position.copy(target);scene.add(sun,sun.target);

const eyeM=new THREE.MeshStandardMaterial({color:'#000',emissive:'#9ff6ff',emissiveIntensity:2});
const blobT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(0,0,0,.45)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const blobM=new THREE.MeshBasicMaterial({map:blobT,transparent:true,depthWrite:false});

const glassM=new THREE.MeshStandardMaterial({color:'#e9a93a',roughness:.15,metalness:.1,transparent:true,opacity:.85,emissive:'#5a3300',emissiveIntensity:.25}),foamM=new THREE.MeshStandardMaterial({color:'#fff6e0',roughness:.8});
function makeGlass(b){const g=new THREE.Group();const c=new THREE.Mesh(new THREE.CylinderGeometry(.07,.055,.2,10),glassM);g.add(c);const f=new THREE.Mesh(new THREE.CylinderGeometry(.072,.072,.035,10),foamM);f.position.y=.11;g.add(f);g.position.set(0,-.24,.08);g.rotation.x=.75;b.arms[1].add(g);return g}
const PERSON_C='#e9e4d8';
function makeBot(t,n,mine,col){const c=makeChar((FAMILIES[n]||FAMILIES[0]).id,col||TC[t]);const sh=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),blobM);sh.rotation.x=-Math.PI/2;sh.position.y=.012;scene.add(sh);scene.add(c.g);return{g:c.g,head:c.head,arms:c.arms,eyes:c.eyes,feet:c.feet,tail:c.tail,float:c.float,sh}}

/* ---------- places ---------- */
const SP=N.spots;
/* ---------- navigation grid: characters walk around furniture, never through it ---------- */
const NC=.25,NW=Math.ceil(RW/NC),ND=Math.ceil(RD/NC),RAD=.3,blocked=new Uint8Array(NW*ND);
{const bx=new THREE.Box3();scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(!o.isMesh||o.userData.nonav||o.material?.isMeshBasicMaterial||!o.visible)return;bx.setFromObject(o);
  if(bx.min.y>1.0||bx.max.y<.12||bx.max.y-bx.min.y<.03)return;
  const x0=Math.max(0,Math.floor((bx.min.x-RAD)/NC)),x1=Math.min(NW-1,Math.floor((bx.max.x+RAD)/NC)),z0=Math.max(0,Math.floor((bx.min.z-RAD)/NC)),z1=Math.min(ND-1,Math.floor((bx.max.z+RAD)/NC));
  // rotated things (logs, benches…) only block their real footprint, not their whole axis-aligned box
  const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();const lb=g.boundingBox,inv=new THREE.Matrix4().copy(o.matrixWorld).invert(),sc=new THREE.Vector3().setFromMatrixScale(o.matrixWorld),p=new THREE.Vector3();
  const ym=Math.max(bx.min.y,.12),yM=Math.min(bx.max.y,1.0),ys=[ym,(ym+yM)/2,yM];
  for(let i=x0;i<=x1;i++)for(let k=z0;k<=z1;k++){if(blocked[k*NW+i])continue;const cx=(i+.5)*NC,cz=(k+.5)*NC;
   for(const y of ys){p.set(cx,y,cz).applyMatrix4(inv);const rx=RAD/(sc.x||1),ry=RAD/(sc.y||1),rz=RAD/(sc.z||1);
    if(p.x>=lb.min.x-rx&&p.x<=lb.max.x+rx&&p.y>=lb.min.y-ry&&p.y<=lb.max.y+ry&&p.z>=lb.min.z-rz&&p.z<=lb.max.z+rz){blocked[k*NW+i]=1;break}}}});
 for(let i=0;i<NW;i++)for(let k=0;k<ND;k++){const x=(i+.5)*NC,z=(k+.5)*NC;if(x<RAD+.15||z<RAD+.15||x>RW-RAD||z>RD-RAD||N.blockedWater(x,z))blocked[k*NW+i]=1}}
const cellOf=(x,z)=>[Math.min(NW-1,Math.max(0,Math.floor(x/NC))),Math.min(ND-1,Math.max(0,Math.floor(z/NC)))];
function nearFree(i,k){if(!blocked[k*NW+i])return[i,k];for(let r=1;r<40;r++)for(let a=-r;a<=r;a++)for(const [di,dk] of [[a,-r],[a,r],[-r,a],[r,a]]){const x=i+di,z=k+dk;if(x>=0&&z>=0&&x<NW&&z<ND&&!blocked[z*NW+x])return[x,z]}return[i,k]}
function clear(ax,az,bx,bz){const d=Math.hypot(bx-ax,bz-az),n=Math.ceil(d/.08);for(let t=0;t<=n;t++){const [i,k]=cellOf(ax+(bx-ax)*t/n,az+(bz-az)*t/n);if(blocked[k*NW+i])return false}return true}
function navPath(from,to){
 const [si,sk]=nearFree(...cellOf(from.x,from.z)),[gi,gk]=nearFree(...cellOf(to.x,to.z)),S=sk*NW+si,G=gk*NW+gi;
 const g=new Float32Array(NW*ND).fill(Infinity),prev=new Int32Array(NW*ND).fill(-1),done=new Uint8Array(NW*ND),open=[S];g[S]=0;
 const h=c=>Math.hypot(c%NW-gi,Math.floor(c/NW)-gk);
 while(open.length){let bi=0,bf=Infinity;for(let j=0;j<open.length;j++){const f=g[open[j]]+h(open[j]);if(f<bf){bf=f;bi=j}}
  const c=open[bi];open[bi]=open[open.length-1];open.pop();if(c===G)break;if(done[c])continue;done[c]=1;const ci=c%NW,ck=Math.floor(c/NW);
  for(let di=-1;di<=1;di++)for(let dk=-1;dk<=1;dk++){if(!di&&!dk)continue;const ni=ci+di,nk=ck+dk;if(ni<0||nk<0||ni>=NW||nk>=ND)continue;const n=nk*NW+ni;if(blocked[n]||done[n])continue;
   if(di&&dk&&(blocked[ck*NW+ni]||blocked[nk*NW+ci]))continue;const ng=g[c]+(di&&dk?1.414:1);if(ng<g[n]){g[n]=ng;prev[n]=c;open.push(n)}}}
 const cells=[];for(let c=G;c!==-1;c=prev[c]){cells.push(c);if(c===S)break}cells.reverse();
 if(cells[0]!==S){navPath.fails=(navPath.fails||0)+1;
  // no route: walk to the reachable cell closest to the goal (never straight through the river); the caller then hops to the seat
  let best=S,bd=Infinity;for(let c=0;c<NW*ND;c++)if(done[c]){const d=h(c);if(d<bd){bd=d;best=c}}
  const cs=[];for(let c=best;c!==-1;c=prev[c]){cs.push(c);if(c===S)break}cs.reverse();
  const out=cs.slice(1).map(c=>({x:(c%NW+.5)*NC,z:(Math.floor(c/NW)+.5)*NC}));out.broken=true;return out}
 let pts=cells.map(c=>({x:(c%NW+.5)*NC,z:(Math.floor(c/NW)+.5)*NC}));pts[0]={x:from.x,z:from.z};pts[pts.length-1]={x:to.x,z:to.z};
 const out=[pts[0]];let a=0;while(a<pts.length-1){let b=pts.length-1;while(b>a+1&&!clear(pts[a].x,pts[a].z,pts[b].x,pts[b].z))b--;out.push(pts[b]);a=b}
 return out.slice(1)}
window.__nav={blocked,NW,ND,NC,SP,seats:allSeats,navPath,get dbg(){return{peekTent,controls,cam,list,THREE}}};

/* ---------- live bots (driven by real data) ---------- */
let now=0,convo=null,tc=0;
const bots=new Map();const list=()=>[...bots.values()];
function place(b,p){b.at=p;b.x=p.x;b.z=p.z;b.y=p.y||0;b.ry=p.ry;b.sit=!!p.sit}
const free=()=>SP.filter(s=>s.o==null);
function route(b,d){const atSpot=b.at&&Math.hypot(b.x-b.at.x,b.z-b.at.z)<.05&&!b.path.length;const start=atSpot?b.at.app:{x:b.x,z:b.z};
 const np=navPath(start,d.app);return[...(atSpot?[start]:[]),...np,{x:d.x,z:d.z,hop:np.broken?1:0}]}
function go(b,d,mode){if(b.spot){b.spot.o=null;b.spot=null}if(convo&&(convo.a===b||convo.b===b))endConvo();b.path=route(b,d);b.dest=d;b.mode=mode;b.sit=false;b.y=0}
// everyone sees the same picture: where idle characters hang out is decided by the clock (2-minute slots)
// and their ids, not by chance, so every screen puts the same character on the same spot
const SLOT=120,hsh=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
let planKey='',plan=new Map();
const restWanted=d=>d.person?!d.target&&!(d.sleepy&&d.bed):!['offline','working','queued'].includes(d.state)&&!(d.sleepy&&d.bed);
function planSpots(){const slot=Math.floor(Date.now()/1000/SLOT);const bs=list().filter(b=>restWanted(b.d)).sort((a,b)=>a.id<b.id?-1:1);
 const key=slot+'|'+bs.map(b=>b.id+(b.d.camp?'c':b.d.barfly?'b':'')).join(',');if(key===planKey)return plan;planKey=key;plan=new Map();const used=new Set();
 for(const b of bs){let cand=b.d.camp?SP.filter(s=>s.where==='營火'):b.d.barfly?SP.filter(s=>s.sofa==='bar'):SP;if(!cand.length)cand=SP;
  const h=hsh(b.id+':'+slot);let sp=null;for(let j=0;j<cand.length&&!sp;j++){const c=cand[(h+j)%cand.length];if(!used.has(c))sp=c}
  if(!sp)sp=SP.find(c=>!used.has(c))||null;if(sp){used.add(sp);plan.set(b.id,sp)}}
 return plan}
function pickSpot(b){return planSpots().get(b.id)||null}
function goSpot(b){const s=pickSpot(b);if(!s)return;if(b.spot===s&&(b.mode==='rest'||b.mode==='toSpot'))return;go(b,s,'toSpot');s.o=b.id;b.spot=s}
function goSeat(b){go(b,b.seat,'toSeat')}
function say(b,text,dur){b.msg={text,until:now+dur};b.bub.textContent=text;b.bub.className='bub on'}
function shortName(d){if(d.person)return d.mine?'你':d.ownerName;return d.mine?`你的 ${TEAMS[d.team]}`:`${d.ownerName}的 ${TEAMS[d.team]}`}
function addBot(d){
 const b={id:d.id,team:d.team,d,person:!!d.person,path:[],mode:'rest',timer:rnd(2,8),msg:null,fresh:true,...makeBot(d.team,d.accessory,d.mine,d.person?PERSON_C:null)};
 b.seat=d.person?{x:rnd(0,20),z:0,app:{x:0,z:0}}:d.seatRef;
 b.bub=document.createElement('div');b.bub.className='bub';
 b.pr=document.createElement('div');b.pr.className='pr';b.pr.innerHTML=`<i style="background:${TC[d.team]}"></i><span></span>`;
 b.lo=document.createElement('div');b.lo.className='lo';b.lo.textContent='額度低';
 b.nm=document.createElement('div');b.nm.className='nm';
 b.rl=document.createElement('div');b.rl.className='rl';
 ov.append(b.bub,b.pr,b.lo,b.nm,b.rl);
 if(d.person&&d.target&&!d.sleepy){place(b,N.TENTS[tentOf(b)]);b.snap=true}else if(d.state==='offline'||d.sleepy){b.hidden=true;b.mode='sleep';place(b,d.person?N.TENTS[tentOf(b)]:b.seat);tuck(b)}else if(!d.person&&(d.state==='working'||d.state==='queued')){place(b,b.seat);b.mode='seat'}else{const s=pickSpot(b);if(s){s.o=b.id;b.spot=s;place(b,s)}else place(b,b.seat)}
 bots.set(d.id,b);return b}
function removeBot(b){if(b.spot)b.spot.o=null;if(convo&&(convo.a===b||convo.b===b))endConvo();scene.remove(b.g,b.sh);[b.bub,b.pr,b.lo,b.nm,b.rl,b.zz].forEach(e=>e&&e.remove());if(b.link){scene.remove(b.link)}bots.delete(b.id)}
// which desk column belongs to whom; the company account sits at the round table
let COLS=[],COMPANY=null;
function helpSpot(b,T,rank){
 if(T.d.company){const fr=ROUND.find(s=>s.o===b.id)||ROUND.find(s=>!s.o&&s!==T.seat&&!list().some(x=>x.seat===s&&!x.person));return fr?{seat:fr}:null}
 const S=T.seat,O=[[-.8,.15],[.8,.15],[-.55,.85],[.55,.85],[0,1.05],[-1.05,.75],[1.05,.75],[-.3,1.45],[.3,1.45]][rank%9];
 const c=Math.cos(S.ry),sn=Math.sin(S.ry);
 const x=S.x-O[0]*c-O[1]*sn,z=S.z+O[0]*sn-O[1]*c;return{x,z,ry:S.ry,app:{x,z}}}
const bedPos=bd=>{const T=N.TENTS[bd.i];return bd.out?T.out[Math.min(bd.k,2)]:T.inside[bd.k]};
const bedGo=bd=>{const p=bedPos(bd);if(bd.out){const a=p.chair?{x:p.x+Math.sin(p.ry)*.75,z:p.z+Math.cos(p.ry)*.75}:{x:p.x,z:p.z};return{x:p.x,z:p.z,ry:p.ry,app:a}}const T=N.TENTS[bd.i];return{x:T.x,z:T.z,ry:T.ry,app:{x:T.x,z:T.z}}};
function tuck(b){const bd=b.d.bed;b.out=!!bd?.out;if(!bd)return;const p=bedPos(bd);b.x=p.x+(bd.out&&bd.k>2?(bd.k-2)*.5:0);b.z=p.z;b.ry=p.ry;b.y=p.chair?.12:.14;b.roll=p.roll||0;b.chair=!!p.chair;b.sc=p.sc||1}
// sleepers: first to fall asleep gets a spot inside (3 per tent), the rest sleep outside it
function beds(data){const cnt=N.TENTS.map(()=>0);
 data.filter(d=>{d.bed=null;const busy=d.person?!!d.target:(d.state==='working'||d.state==='queued');return d.sleepy&&!busy&&d.state!=='offline'})
  .sort((a,b)=>(a.sleepAt||0)-(b.sleepAt||0)||(a.id<b.id?-1:1))
  .forEach(d=>{const i=tentOf(d),n=cnt[i]++;d.bed=n<3?{i,k:n,out:false}:{i,k:n-3,out:true}})}
function sync(data){
 const seen=new Set();beds(data);
 COLS=[];COMPANY=null;for(const d of data){if(d.person)continue;if(d.company){COMPANY=COMPANY||d.ownerName;continue}if(!COLS.includes(d.ownerId))COLS.push(d.ownerId)}
 COLS=COLS.slice(0,3);
 for(const d of data){if(!d.person){const col=COLS.indexOf(d.ownerId);d.seatRef=d.company?ROUND[[0,2,0,4][d.team]]:col>=0&&seats[d.team]?seats[d.team][col]:null;if(!d.seatRef)continue}
  seen.add(d.id);let b=bots.get(d.id);
  if(b&&(b.d.accessory!==d.accessory||!!b.person!==!!d.person)){removeBot(b);b=null}
  if(!b)b=addBot(d);if(d.barfly&&!b.d?.barfly&&b.mode==='rest'&&b.at?.sofa!=='bar')b.timer=Math.min(b.timer||0,1.5);if(d.camp&&b.mode==='rest'&&b.at?.where!=='營火')b.timer=Math.min(b.timer||0,1.5);b.d=d;
  if(!d.person&&b.seat!==d.seatRef){b.seat=d.seatRef;if(b.mode==='seat'||b.mode==='toSeat')goSeat(b)}
  const busy=d.person?!!d.target:(d.state==='working'||d.state==='queued');
  if(d.state==='offline'){if(!b.hidden){if(b.spot){b.spot.o=null;b.spot=null}if(convo&&(convo.a===b||convo.b===b))endConvo();b.path=[];b.hidden=true;b.mode='sleep'}}
  else if(d.sleepy&&!busy&&d.bed){if(!b.hidden&&b.mode!=='toTent')go(b,bedGo(d.bed),'toTent');else if(b.hidden)tuck(b)}
  else if(b.hidden){b.hidden=false;b.out=false;b.sleepUntil=0;const t=N.TENTS[tentOf(b)];place(b,{x:t.x,z:t.z,ry:t.ry,app:{x:t.x,z:t.z}});b.mode='rest';if(!busy)goSpot(b)}
  b.nm.textContent=d.ownerName;b.nm.style.display=d.ownerName?'':'none';
  if(b.hidden)continue;
  if(d.person){if(!busy){if(b.mode==='help'||b.mode==='toHelp')goSpot(b)}else if(b.helpFor!==d.target||(b.mode!=='help'&&b.mode!=='toHelp'))b.wantHelp=true}
  else{if(busy&&b.mode!=='toSeat'&&b.mode!=='seat')goSeat(b);if(!busy&&(b.mode==='toSeat'||b.mode==='seat'))goSpot(b)}
  b.nm.textContent=d.ownerName;b.nm.style.display=d.ownerName?'':'none'}
 for(const b of list())if(!seen.has(b.id))removeBot(b);
 // characters that just appeared start right where everyone else sees them
 {const P=planSpots();for(const b of list()){if(!b.fresh)continue;b.fresh=false;const sp=P.get(b.id);if(b.mode!=='rest'||!sp)continue;if(b.spot)b.spot.o=null;sp.o=b.id;b.spot=sp;b.path=[];place(b,sp)}}
 // people helping someone's AI: walk to that desk (first come stands closest)
 const ranks={};for(const b of list()){if(!b.person||!b.wantHelp&&b.mode!=='help'&&b.mode!=='toHelp')continue;const T=bots.get(b.d.target);if(!T||T.hidden){b.wantHelp=false;continue}
  const r=ranks[T.id]=(ranks[T.id]??-1)+1;if(!b.wantHelp)continue;b.wantHelp=false;const sp=helpSpot(b,T,r);if(!sp)continue;b.helpFor=b.d.target;
  if(b.snap){b.snap=false;if(b.spot){b.spot.o=null;b.spot=null}b.path=[];place(b,sp.seat||sp);b.mode='help';if(sp.seat){sp.seat.o=b.id;b.spot=sp.seat}continue}
  if(sp.seat){go(b,sp.seat,'toHelp');sp.seat.o=b.id;b.spot=sp.seat}else go(b,sp,'toHelp')}
 drawPodNames()}
const podNm=[0,1,2].map(i=>{const e=document.createElement('div');e.className='podnm';ov.append(e);return e});
function drawPodNames(){podNm.forEach((e,i)=>{const id=COLS[i],d=id&&list().find(b=>!b.person&&b.d.ownerId===id)?.d;e.textContent=d?(d.mine?'你':d.ownerName):'';e.style.display=d?'':'none'});}
const TALK=[['欸，{w}已經盯著螢幕好久了','對啊，連咖啡都沒喝','是不是被派了超大的需求？','我看八成是'],['聽說{w}的 commit 只寫了「fix」','哈哈，又是那樣','噓，小聲一點'],['你覺得{w}這次會一次就過嗎？','我賭不會','賭一杯咖啡'],['{w}剛剛是不是偷偷重構了整個專案？','真的假的','進度看起來還早'],['今天做了幾件？','幾件而已，現在放空中','羨慕，我還在等派工'],['等等去打桌球嗎？','好啊，輸的去泡咖啡','成交']];
function endConvo(){if(!convo)return;[convo.a,convo.b].forEach(b=>{b.msg=null;b.bub.className='bub'});convo=null;tc=0}
function convoTick(dt){
 if(convo){if(now>=convo.next){if(convo.i>=convo.lines.length){endConvo();return}const s=convo.i%2?convo.b:convo.a,o=convo.i%2?convo.a:convo.b;o.msg=null;o.bub.className='bub';say(s,convo.lines[convo.i],2.9);convo.i++;convo.next=now+2.9;[convo.a,convo.b].forEach(b=>b.timer=Math.max(b.timer,4))}return}
 if((tc+=dt)<4)return;tc=0;
 const on=list().filter(b=>b.mode==='rest'&&b.at&&b.at.sofa);
 for(const kind of new Set(on.map(b=>b.at.sofa))){const g=on.filter(b=>b.at.sofa===kind).sort((x,y)=>x.at.si-y.at.si);if(g.length<2)continue;
  let a=g[0],b=g[1];for(let i=0;i+1<g.length;i++)if(g[i+1].at.si-g[i].at.si===1){a=g[i];b=g[i+1];break}
  const wk=list().filter(x=>x.mode==='seat'&&x.d.state==='working');let lines=TALK[hsh(a.id+b.id+Math.floor(Date.now()/1000/SLOT))%TALK.length];if(lines[0].includes('{w}')&&!wk.length)lines=TALK[5];
  const w=wk.length?shortName(wk.sort((x,y)=>x.id<y.id?-1:1)[0].d):'';convo={a,b,lines:lines.map(l=>l.replace('{w}',w)),i:0,next:now};return}}
/* ---------- easter eggs ---------- */
// 1) fishing: idle characters at the river bank cast a rod; now and then a fish jumps out
const rodM=new THREE.MeshStandardMaterial({color:'#6b4a2e',roughness:.6}),lineM=new THREE.LineBasicMaterial({color:'#f4f1ea'}),bobM=new THREE.MeshStandardMaterial({color:'#e2452f',roughness:.5}),fishM=new THREE.MeshStandardMaterial({color:'#f08a3c',roughness:.4,metalness:.2});
for(const s of SP){if(s.where!=='河邊')continue;const g=new THREE.Group();g.position.set(s.x,0,s.z);g.rotation.y=s.ry;g.visible=false;scene.add(g);
 const rod=new THREE.Mesh(new THREE.CylinderGeometry(.012,.025,1.9,6),rodM);rod.position.set(.28,1.05,.65);rod.rotation.x=1.05;g.add(rod);
 const tip=new THREE.Vector3(.28,1.5,1.45),bob=new THREE.Vector3(.28,.07,2.0);const ln=new THREE.Line(new THREE.BufferGeometry().setFromPoints([tip,bob]),lineM);g.add(ln);
 const bb=new THREE.Mesh(new THREE.SphereGeometry(.06,10,8),bobM);bb.position.copy(bob);g.add(bb);
 const fish=new THREE.Group();const fb=new THREE.Mesh(new THREE.SphereGeometry(.12,12,8),fishM);fb.scale.set(.55,.6,1.3);fish.add(fb);const ft=new THREE.Mesh(new THREE.ConeGeometry(.1,.16,4),fishM);ft.rotation.x=-Math.PI/2;ft.position.z=-.2;fish.add(ft);fish.visible=false;g.add(fish);
 s.rod={g,bb,fish,bob,next:rnd(6,14),jump:-1}}
function fishTick(dt){for(const s of SP){if(!s.rod)continue;const b=list().find(x=>x.at===s&&x.mode==='rest'&&!x.path.length&&!x.hidden);const r=s.rod;r.g.visible=!!b;if(!b){r.fish.visible=false;r.jump=-1;continue}
 r.bb.position.y=r.bob.y+Math.sin(now*3)*.02;
 if(r.jump<0){r.next-=dt;if(r.next<=0){r.jump=0;r.fish.visible=true;say(b,pick(['釣到了！🐟','哇，好大一條！','又是小魚…放回去吧','今晚加菜！']),2.6);b.timer=Math.max(b.timer,6)}}
 else{r.jump+=dt/1.1;const p=r.jump;r.fish.position.set(r.bob.x,.05+Math.sin(p*Math.PI)*1.1,r.bob.z-p*.9);r.fish.rotation.x=(p-.5)*2.4;if(p>=1){r.jump=-1;r.fish.visible=false;r.next=rnd(10,22)}}}}
// 2) tents: characters whose AI is offline sleep inside; click a tent to peek
const ZZ=N.TENTS.map(()=>{const e=document.createElement('div');e.className='zzz';e.innerHTML='<i>z</i><i>z</i><i>Z</i>';e.style.display='none';ov.append(e);return e});
const TL=N.TENTS.map(()=>{const e=document.createElement('div');e.className='tentlb';e.style.display='none';ov.append(e);return e});
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const tentOf=b=>{let h=0;for(const c of b.id)h=(h*31+c.charCodeAt(0))>>>0;return h%N.TENTS.length};
const tip=document.createElement('div');tip.className='bub';ov.append(tip);let tipUntil=0,tipAt=null;
let peek=null;
function seeThrough(t,on){t.g.traverse(o=>{if(!o.isMesh)return;if(on){if(!o.userData.m0){o.userData.m0=o.material;o.material=o.material.clone();o.material.transparent=true;o.material.opacity=.16;o.material.depthWrite=false}}else if(o.userData.m0){o.material.dispose();o.material=o.userData.m0;delete o.userData.m0}})}
function peekTent(i){if(peek)endPeek(true);const t=N.TENTS[i],c=t.g.position;const z=list().filter(b=>b.hidden&&b.d.bed&&b.d.bed.i===i&&!b.d.bed.out);
 peek={i,t,until:now+9,k:0,back:false,from:{tg:controls.target.clone(),pos:cam.position.clone(),zoom:cam.zoom},to:new THREE.Vector3(c.x,.5,c.z)};
 {const [ax,ay]=proj(c.x,0,c.z),[bx,by]=proj(c.x+1,0,c.z),[cx2,cy2]=proj(c.x,0,c.z+1),u=Math.max(Math.hypot(bx-ax,by-ay),Math.hypot(cx2-ax,cy2-ay));peek.zt=Math.min(30,Math.max(cam.zoom,cam.zoom*.85*Math.min(host.clientWidth,host.clientHeight)/(u*3.6)))}
 seeThrough(t,true);controls.maxZoom=Math.max(8,peek.zt);
 if(!z.length){peek.until=now+3;tip.textContent=pick(['帳篷裡沒有人','空空的，只有睡袋','裡面只有一盞手電筒']);tip.className='bub on';tipUntil=now+3;tipAt={x:c.x,z:c.z};return}
 const lines=['呼～嚕～ 💤','Zzz…','嗯…再五分鐘…','（夢到在寫程式）','（夢到被派了超大的需求）','（翻身）','（磨牙）'].sort(()=>Math.random()-.5);
 z.forEach((b,k)=>{tuck(b);b.sleepUntil=now+9;b.peekK=k;b.peekN=z.length;say(b,(b.d.person?(b.d.ownerName||''):shortName(b.d))+'：'+lines[k],8);b.bub.classList.add('slp')})}
function endPeek(now_){if(!peek)return;if(now_){seeThrough(peek.t,false);list().forEach(b=>{if(b.hidden)b.sleepUntil=0});const f=peek.from;controls.target.copy(f.tg);cam.position.copy(f.pos);cam.zoom=f.zoom;cam.updateProjectionMatrix();controls.maxZoom=3.5;peek=null;return}peek.back=true;peek.k=1}
function peekTick(dt){if(!peek)return;const p=peek;if(!p.back&&now>p.until){p.back=true;list().forEach(b=>{if(b.hidden)b.sleepUntil=0})}
 p.k=Math.max(0,Math.min(1,p.k+(p.back?-dt:dt)/.7));const e=p.k<.5?2*p.k*p.k:1-Math.pow(-2*p.k+2,2)/2;
 const off=p.from.pos.clone().sub(p.from.tg);controls.target.lerpVectors(p.from.tg,p.to,e);cam.position.copy(controls.target).add(off);cam.zoom=p.from.zoom+((p.zt||7)-p.from.zoom)*e;cam.updateProjectionMatrix();
 if(p.back&&p.k<=0){seeThrough(p.t,false);controls.maxZoom=3.5;peek=null}}
const ray=new THREE.Raycaster(),ptr=new THREE.Vector2();let downAt=null;
renderer.domElement.addEventListener('pointerdown',e=>downAt=[e.clientX,e.clientY]);
renderer.domElement.addEventListener('pointerup',e=>{if(!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>6)return;const r=renderer.domElement.getBoundingClientRect();ptr.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ptr,cam);
 const hit=ray.intersectObjects(N.TENTS.map(t=>t.g),true)[0];if(!hit){if(peek&&!peek.back){peek.back=true;list().forEach(b=>{if(b.hidden)b.sleepUntil=0})}return}let o=hit.object;while(o&&!N.TENTS.some(t=>t.g===o))o=o.parent;const i=N.TENTS.findIndex(t=>t.g===o);if(i>=0)peekTent(i)});
renderer.domElement.addEventListener('pointermove',e=>{if(e.buttons)return;const r=renderer.domElement.getBoundingClientRect();ptr.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ptr,cam);renderer.domElement.style.cursor=ray.intersectObjects(N.TENTS.map(t=>t.g),true).length?'pointer':''});
function step(dt){now+=dt;const P=planSpots();fishTick(dt);if(tipUntil&&now>tipUntil){tip.className='bub';tipUntil=0}
 for(const b of list()){if(b.hidden){if(b.msg&&now>b.msg.until){b.msg=null;b.bub.className='bub'}continue}
  if(b.path.length){const p=b.path[0],dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz),v=3.2*dt;if(d>1e-3)b.ry=Math.atan2(dx,dz);
   if(d<=v||p.hop){b.x=p.x;b.z=p.z;b.path.shift();if(!b.path.length){place(b,b.dest);if(b.mode==='toSeat')b.mode='seat';else if(b.mode==='toTent'){b.hidden=true;b.mode='sleep';tuck(b)}else if(b.mode==='toHelp'){b.mode='help'}else{b.mode='rest';b.timer=rnd(9,20)}}}
   else{b.x+=dx/d*v;b.z+=dz/d*v}}
  else if(b.mode==='rest'||b.mode==='toSpot'){const sp=P.get(b.id);if(sp&&b.spot!==sp)goSpot(b)}
  if(b.msg&&now>b.msg.until){b.msg=null;b.bub.className='bub'}}
 convoTick(dt)}
function animBots(t){
 for(const s of allSeats){s.screen.material=M.screenOff;s.used=false}for(const s of ROUND){s.screen.material=M.screenOff;s.used=false}
 for(const b of list()){const vis=!b.hidden||b.sleepUntil>now;b.g.visible=b.sh.visible=vis;if(b.hidden&&b.out){b.g.visible=b.sh.visible=true}if(b.hidden){if(b.g.visible){b.g.position.set(b.x,b.y,b.z);b.g.rotation.order='YXZ';const br=Math.sin(t*1.6+b.x)*.03;
   if(b.chair){b.g.rotation.set(-.42+br,b.ry,.22);b.head.rotation.set(.35,0,.3);b.feet.forEach(f=>f.visible=false)}
   else{b.g.rotation.set(-Math.PI/2+.12+br,b.ry,b.roll||0);b.head.rotation.set(0,0,.25);b.arms[0].rotation.x=-2.6;b.arms[1].rotation.x=.4;b.feet.forEach(f=>f.visible=true)}
   b.g.scale.setScalar(b.sc||1);b.eyes.forEach(e=>e.scale.y=.1);b.sh.position.set(b.x,.012,b.z)}continue}b.g.rotation.x=0;b.g.rotation.z=0;b.g.scale.setScalar(1);
 const walk=b.path.length>0,g=b.g;let y=b.y;const typing=b.mode==='seat'&&b.d.state==='working';
 if(walk)y=N.groundY(b.x,b.z);if(b.float){if(walk){const ph=(t*3.2+b.seat.x)%1,hop=Math.sin(ph*Math.PI);y+=hop*.32;const sq=ph<.12?1-(.12-ph)*2.2:ph>.88?1-(ph-.88)*2.2:1+hop*.12;g.scale.set(1/Math.sqrt(sq),sq,1/Math.sqrt(sq))}else{const w=Math.sin(t*2.4+b.seat.x);y+=.04+w*.02;g.scale.set(1-w*.03,1+w*.04,1-w*.03)}}else if(walk)y+=Math.abs(Math.sin(t*10+b.id.length))*.06;if(b.tail)b.tail.rotation.y=Math.sin(t*(walk?6:1.8)+b.seat.x)*.5;g.position.set(b.x,y,b.z);
 let ry=b.ry;if(convo&&(convo.a===b||convo.b===b)){const o=convo.a===b?convo.b:convo.a;let d=Math.atan2(o.x-b.x,o.z-b.z)-b.ry;d=Math.atan2(Math.sin(d),Math.cos(d));ry=b.ry+d*.4}g.rotation.y=ry;
 const ph=t*10+b.seat.x,sw=walk?Math.sin(ph)*.6:0,talking=b.msg!=null;
 if(typing){b.arms.forEach((a,i)=>a.rotation.x=-1.2+Math.sin(t*22+i*1.7)*.18);b.head.rotation.x=.12+Math.sin(t*2)*.03}
 else{b.arms[0].rotation.x=sw+(talking?-.5+Math.sin(t*6)*.3:0);b.arms[1].rotation.x=-sw;b.head.rotation.x=talking?Math.sin(t*8)*.05:0}
 const drink=!walk&&b.mode==='rest'&&b.d.barfly&&b.at?.sofa==='bar';if(drink&&!b.glass)b.glass=makeGlass(b);if(b.glass)b.glass.visible=drink;
 if(drink){const c=(t+b.seat.x*1.7)%7,sip=c<1.6?Math.sin(c/1.6*Math.PI):0;b.arms[1].rotation.x=-.75-sip*1.05;if(!talking)b.head.rotation.x=-sip*.35}
 b.head.rotation.z=b.d.state==='offline'&&!walk?.3:Math.sin(t*1.3+b.seat.x)*.04;
 b.feet.forEach((f,i)=>{f.visible=!b.sit;f.position.z=.03+(walk?(i?-1:1)*Math.sin(ph)*.12:0)});
 const bl=b.d.state==='offline'?true:((t+b.seat.x*.83)%4.2)<.13;b.eyes.forEach(e=>e.scale.y=bl?.1:1);
 b.sh.position.set(b.x,.012,b.z);
 if(b.mode==='seat'&&b.d.state==='working'){b.seat.screen.material=M.screenOn;b.seat.used=true}}

 // relay: dashed line from the current runner to the next one in line
 for(const b of list()){const f=b.d.relay?.from&&bots.get(b.d.relay.from);const show=!!f&&!b.hidden&&!f.hidden;
  if(show&&!b.link){b.link=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),new THREE.LineDashedMaterial({color:'#ffd27a',dashSize:.35,gapSize:.22,transparent:true,opacity:.95,depthTest:false}));b.link.renderOrder=9;b.link.frustumCulled=false;scene.add(b.link)}
  if(b.link){b.link.visible=show;if(show){const P=b.link.geometry.attributes.position;P.setXYZ(0,f.x,(f.y||0)+1.1,f.z);P.setXYZ(1,b.x,(b.y||0)+1.1,b.z);P.needsUpdate=true;b.link.computeLineDistances();b.link.material.dashOffset=-t*.8}}}
 for(const s of allSeats){if(!s.light)continue;s.light.intensity=s.used?lampLvl*11*.32:0;s.bulb.material=s.used?M.bulb:M.bulbOff}}

/* ---------- moods ---------- */
const MOODS={
day:{bg:'#bfe6f5',f:0,sun:'#fff4e0',sunI:3.2,sunPos:[-18,30,-6],hemi:['#f4f7ff','#6f8a4f',1.25],lamp:.35,bulb:.6,led:.5,scr:1.2,bloom:.22,exp:1},
dusk:{bg:'#f2b98c',f:.6,sun:'#ffb27a',sunI:2.2,sunPos:[-22,14,-10],hemi:['#ffd2b0','#4a3a2a',.9],lamp:.9,bulb:1.2,led:1,scr:1.4,bloom:.28,exp:1},
night:{bg:'#1d2547',f:1,sun:'#9fb0ff',sunI:.8,sunPos:[-18,30,-6],hemi:['#7d8acb','#2a3350',1.2],lamp:1,bulb:1.1,led:1,scr:1,bloom:.28,exp:1}};
const timeMood=()=>{const h=new Date().getHours();return h>=6&&h<16?'day':h>=16&&h<19?'dusk':'night'};let mood=timeMood(),pal='nordic';
setInterval(()=>{const m=timeMood();if(m!==mood){mood=m;applyMood()}},60000);
function applyPal(){const P=PAL.nordic;for(const k in P)if(M[k])M[k].color.set(P[k])}
function applyMood(){const m=MOODS[mood];document.documentElement.style.setProperty('--stage',m.bg);renderer.setClearColor(m.bg);
 sun.color.set(m.sun);sun.intensity=m.sunI;sun.position.copy(target).add(new THREE.Vector3(...m.sunPos));
 hemi.color.set(m.hemi[0]);hemi.groundColor.set(m.hemi[1]);hemi.intensity=m.hemi[2];N.setMood(m.f);
 lampLvl=m.lamp;M.bulb.emissiveIntensity=m.bulb;LED.forEach(l=>l.emissiveIntensity=m.led*.6);
 M.screenOn.emissiveIntensity=m.scr;bloom.strength=m.bloom*(pix?.6:1);renderer.toneMappingExposure=m.exp;document.body.dataset.mood=mood}

/* ---------- views / overlay ---------- */
let view='iso',pix=false;
function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;const pr=pix?.5:Math.min(2,devicePixelRatio||1);renderer.setPixelRatio(pr);composer.setPixelRatio(pr);renderer.setSize(w,h);composer.setSize(w,h);renderer.domElement.style.imageRendering=pix?'pixelated':'auto';{const bw=Math.max(2,Math.round(w*pr)),bh=Math.max(2,Math.round(h*pr));nrmRT.setSize(bw,bh);pixelPass.uniforms.res.value.set(bw,bh);pixelPass.uniforms.on.value=pix?1:0;pixelPass.enabled=pix;tilt.uniforms.res.value.set(bw,bh);tilt.enabled=HQ&&!pix;gtao.enabled=HQ&&!pix;pixelPass.uniforms.span.value=cam.far-cam.near}const a=w/h;let hh=view==='top'?15.8:15.5,hw=hh*a;const need=view==='top'?21:24.5;if(hw<need){hw=need;hh=hw/a}
 cam.left=-hw;cam.right=hw;cam.top=hh;cam.bottom=-hh;cam.updateProjectionMatrix()}
const ro=new ResizeObserver(resize);ro.observe(host);
function setView(v){view=v;cam.zoom=1;controls.target.copy(target);cam.position.copy(target).add(v==='top'?new THREE.Vector3(0,60,.01):ISO);cam.lookAt(target);resize();controls.update()}
const tags=TEAMS.map((n,p)=>{if(!seats[p])return null;const e=document.createElement('div');e.className='tag';e.style.background=TC[p];e.textContent=n+' 組';ov.append(e);return e});
const ZN=[['露天酒吧',10.5,6.6],['工作區',26,.4],['營火',7,13.2],['露營區',27,14.4],['小橋',17.3,12.8]].map(([n,x,z])=>{const e=document.createElement('div');e.className='zn';e.textContent=n;ov.append(e);return{e,x,z}});
const v3=new THREE.Vector3();
function proj(x,y,z){v3.set(x,y,z).project(cam);return[(v3.x+1)/2*host.clientWidth,(1-v3.y)/2*host.clientHeight]}
const mins=ms=>{const m=Math.floor(ms/60000);return m<1?'剛開始':m<60?m+' 分':Math.floor(m/60)+' 時 '+(m%60)+' 分'};
function overlay(){
 podNm.forEach((e,i)=>{const [x,y]=proj(SX[i],DY+1.45,.95);e.style.transform=`translate(${x}px,${y}px) translate(-50%,-100%)`});
 PODS.forEach(([cx,cz],p)=>{if(!tags[p])return;const [x,y]=proj(cx,0,cz);tags[p].style.transform=`translate(${x}px,${y}px) translate(0,-50%)`});
 ZN.forEach(z=>{const [x,y]=proj(z.x,.1,z.z);z.e.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`;z.e.style.opacity=view==='top'?1:0});
 if(tipUntil&&tipAt){const [x,y]=proj(tipAt.x,1.8,tipAt.z);tip.style.transform=`translate(${x}px,${y}px) translate(-50%,-100%)`}
 {const sl=list().filter(b=>b.hidden&&b.d.bed);N.TENTS.forEach((t,i)=>{const mine=sl.filter(b=>b.d.bed.i===i).sort((a,c)=>(a.d.sleepAt||0)-(c.d.sleepAt||0));const ins=mine.filter(b=>!b.d.bed.out);
  const on=ins.some(b=>!(b.sleepUntil>now));ZZ[i].style.display=on?'':'none';if(on){const [x,y]=proj(t.g.position.x,1.9,t.g.position.z);ZZ[i].style.transform=`translate(${x}px,${y}px) translate(-50%,-100%)`}
  const lb=TL[i];lb.style.display=mine.length?'':'none';if(mine.length){const h=mine.map(b=>`<div><b>${esc(b.d.person?(b.d.ownerName||''):shortName(b.d))}</b> ${mins(Date.now()-(b.d.sleepAt||Date.now()))}${b.d.bed.out?' <i>外面</i>':''}</div>`).join('');if(lb._h!==h){lb.innerHTML=`<p>💤 ${ins.length}/3</p>`+h;lb._h=h}
   const pk=!!(peek&&peek.i===i&&!peek.back);if(!pk){lb.style.display='none';lb._on=false}else if(!lb._on){lb._on=true;lb.classList.remove('pk');void lb.offsetWidth;lb.classList.add('pk')}}})}
 for(const b of list()){const hv=b.hidden&&!b.g.visible;b.nm.style.visibility=b.lo.style.visibility=hv?'hidden':'';
  if(b.hidden&&b.g.visible){// asleep and visible: name at the feet, words away from the face
   const [fx,fy]=proj(b.x+Math.sin(b.ry)*.2,.05,b.z+Math.cos(b.ry)*.2);b.nm.style.opacity=1;b.nm.style.transform=`translate(${fx}px,${fy}px) translate(-50%,0)`;
   if(!b.zz){b.zz=document.createElement('div');b.zz.className='zzz';b.zz.innerHTML='<i>z</i><i>z</i><i>Z</i>';ov.append(b.zz)}
   b.zz.style.display=b.out?'':'none';if(b.out){const [hx,hy]=proj(b.x-Math.sin(b.ry)*.9,.6,b.z-Math.cos(b.ry)*.9);b.zz.style.transform=`translate(${hx+26}px,${hy-10}px) translate(0,-100%)`}
   if(b.msg){const W=host.clientWidth,n=b.peekN||1,k=b.peekK||0;b.bub.style.transform=W<700?`translate(12px,${88+k*40}px)`:`translate(${W*(k+.5)/n}px,96px) translate(-50%,0)`}
   b.pr.style.display=b.lo.style.display=b.rl.style.display='none';continue}
  if(b.zz)b.zz.style.display='none';
  const [x,y]=proj(b.x,b.y+(view==='top'?.6:1.68),b.z);
  if(b.msg)b.bub.style.transform=`translate(${x}px,${y-4}px) translate(-50%,-100%)`;
  const w=b.mode==='seat'&&b.d.state==='working';b.pr.style.display=w?'flex':'none';
  if(w){b.pr.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`;b.pr.lastChild.textContent=b.d.startedAt?mins(Date.now()-b.d.startedAt):''}
  const low=b.d.mine&&b.d.lowQuota&&!b.msg;b.lo.style.display=low?'block':'none';if(low)b.lo.style.transform=`translate(${x}px,${y-(w?14:0)-(b.msg?0:17)}px) translate(-50%,-100%)`;
  const rl=b.d.relay&&!hv;b.rl.style.display=rl?'block':'none';if(rl){b.rl.textContent=b.d.relay.label;b.rl.classList.toggle('nx',!!b.d.relay.from);b.rl.style.transform=`translate(${x}px,${y-(w?22:b.msg?30:0)-(b.msg?0:17)-(low?20:0)}px) translate(-50%,-100%)`}
  b.nm.style.opacity=b.msg?0:1;b.nm.style.transform=`translate(${x}px,${y-(w?14:2)}px) translate(-50%,-100%)`}}

/* ---------- loop ---------- */
applyPal();applyMood();setView('iso');
let last=performance.now(),acc=0;
// dashed route to the desk while a bot walks to work
const DOTN=900,dotM=new THREE.InstancedMesh(new THREE.PlaneGeometry(.26,.09).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({transparent:true,opacity:1,depthWrite:false,toneMapped:false}),DOTN);dotM.frustumCulled=false;dotM.renderOrder=2;dotM.userData.nonav=1;dotM.setColorAt(0,new THREE.Color());scene.add(dotM);noNormal.push(dotM);
const ringM=[];function pathDots(t){const o=new THREE.Object3D(),c=new THREE.Color();let n=0,r=0;
 for(const b of list()){if(b.hidden||b.mode!=='toSeat'||!b.path.length)continue;c.set(TC[b.team]).lerp(new THREE.Color('#fff'),.2);const pts=[{x:b.x,z:b.z},...b.path];let carry=.45-((t*1.4)%.45);
  for(let i=0;i<pts.length-1&&n<DOTN;i++){const a=pts[i],e=pts[i+1],L=Math.hypot(e.x-a.x,e.z-a.z);let d=carry;
   for(;d<L&&n<DOTN;d+=.45){const u=d/L,x=a.x+(e.x-a.x)*u,z=a.z+(e.z-a.z)*u;if(Math.hypot(x-b.x,z-b.z)<.5)continue;o.position.set(x,N.groundY(x,z)+.07,z);o.rotation.set(0,-Math.atan2(e.z-a.z,e.x-a.x),0);o.updateMatrix();dotM.setMatrixAt(n,o.matrix);dotM.setColorAt(n,c);n++}
   carry=d-L}
  const e=pts[pts.length-1];let m=ringM[r];if(!m){m=new THREE.Mesh(new THREE.RingGeometry(.22,.3,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}));m.userData.nonav=1;scene.add(m);noNormal.push(m);ringM.push(m)}
  m.visible=true;m.material.color.copy(c);m.material.opacity=.6+Math.sin(t*5)*.3;m.scale.setScalar(1+Math.sin(t*5)*.12);m.position.set(e.x,N.groundY(e.x,e.z)+.035,e.z);r++}
 dotM.count=n;dotM.instanceMatrix.needsUpdate=true;if(dotM.instanceColor)dotM.instanceColor.needsUpdate=true;for(let i=r;i<ringM.length;i++)ringM[i].visible=false}
renderer.setAnimationLoop(ts=>{const dt=Math.min(.05,(ts-last)/1000);last=ts;step(dt);peekTick(dt);animBots(ts/1000);N.tick(ts/1000);pathDots(ts/1000);controls.update();if(pix){const sh=scene.background;noNormal.forEach(o=>o.visible=false);const blobs=[];scene.traverse(o=>{if(o.material===blobM&&o.visible){blobs.push(o);o.visible=false}});scene.overrideMaterial=nrmMat;renderer.setRenderTarget(nrmRT);renderer.render(scene,cam);renderer.setRenderTarget(null);scene.overrideMaterial=null;noNormal.forEach(o=>o.visible=true);blobs.forEach(o=>o.visible=true)}composer.render();overlay();});
return{setDone(n){N.setFire(n)},sync,setPix(v){pix=v==='on';resize();applyMood()},setMood(v){mood=v;applyMood()},setPal(v){pal=v;applyPal();applyMood()},setView,
 focus(id){const b=bots.get(id);if(!b)return;const off=cam.position.clone().sub(controls.target);controls.target.set(b.x,1,b.z);cam.position.copy(controls.target).add(off);cam.zoom=2.2;cam.updateProjectionMatrix();controls.update()}};
}
