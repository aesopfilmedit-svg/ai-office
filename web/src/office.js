import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

export const TEAMS=['Claude','Gemini','GPT','Codex'],KINDS=['claude','gemini','gpt','codex'],TC=['#e8875b','#5b8def','#2fbf8f','#a07cff'];
export const ACC=['金色耳機','藍色棒球帽','粉紅蝴蝶結','灰色毛帽','綠色小芽'],OC=['#f4c542','#2f4f9a','#ff86b4','#9ba3ad','#7bd86b'];

export function createOffice(host,ov){
const RW=36,RD=24,WH=3.4,CX=RW/2,CZ=RD/2;
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];

/* ---------- renderer ---------- */
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputColorSpace=THREE.SRGBColorSpace;
host.prepend(renderer.domElement);
const scene=new THREE.Scene();
const cam=new THREE.OrthographicCamera(-20,20,12,-12,0.1,300);
const target=new THREE.Vector3(CX-1.2,1.3,CZ-.2);
const ISO=new THREE.Vector3(30,31,36);
cam.position.copy(target).add(ISO);cam.lookAt(target);
const controls=new OrbitControls(cam,renderer.domElement);
controls.target.copy(target);controls.enableDamping=true;controls.minZoom=.8;controls.maxZoom=3.5;
controls.maxPolarAngle=1.25;controls.minPolarAngle=0;controls.minAzimuthAngle=-.1;controls.maxAzimuthAngle=1.6;controls.screenSpacePanning=true;
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,cam));
const bloom=new UnrealBloomPass(new THREE.Vector2(512,512),.5,.5,.9);composer.addPass(bloom);composer.addPass(new OutputPass());

/* ---------- materials ---------- */
const M={};const mat=(k,c,o={})=>M[k]=new THREE.MeshStandardMaterial({color:c,roughness:o.r??.75,metalness:o.m??0,...(o.x||{})});
['wall','trim','desk','deskLeg','chair','sofa','cushion','rugLounge','rugGame','kitchen','kitchenTop','wood','meetFloor','pot','leaf','leaf2','shelf','podRug','slab'].forEach(k=>mat(k,'#888'));
mat('white','#f3f2ef',{r:.45});mat('dark','#1d2028',{r:.5});mat('metal','#a3a8b0',{r:.35,m:.6});mat('black','#14161c',{r:.3,m:.2});
mat('glass','#bfe0ff',{r:.05,m:.1,x:{transparent:true,opacity:.16,depthWrite:false}});
mat('beanA','#e7a63c',{r:.9});mat('beanB','#d45d53',{r:.9});mat('ppTable','#2d6f9c',{r:.5});mat('arcA','#6b3fc0',{r:.4});mat('arcB','#c83b5c',{r:.4});
const emi=(k,c,i=1)=>M[k]=new THREE.MeshStandardMaterial({color:'#000',emissive:c,emissiveIntensity:i,roughness:.4});
emi('screenOn','#9fe4ff');emi('screenOff','#1a2230',0);M.screenOff.color.set('#1a2230');emi('bulb','#ffd59a');emi('arcScr','#7ef0c8');emi('arcScr2','#ff7ad1');emi('tvOn','#8fb8ff');
const LED=TC.map((c,i)=>emi('led'+i,c,1.5));
const floorMat=new THREE.MeshStandardMaterial({roughness:.6,metalness:0});
const PAL={
studio:{floor:'#b77843',fj:.1,wall:'#41475a',trim:'#2a2e38',desk:'#eee8de',deskLeg:'#2b2e35',chair:'#30353f',sofa:'#3d5d7e',cushion:'#547aa0',rugLounge:'#2c7a58',rugGame:'#30356a',kitchen:'#f0ede7',kitchenTop:'#2f333b',wood:'#86552f',meetFloor:'#4f5664',pot:'#ece8e1',leaf:'#3f9a5a',leaf2:'#2b7a45',shelf:'#5b3d27',podRug:'#23272f',slab:'#5e3d22'},
nordic:{floor:'#dcbf98',fj:.06,wall:'#f1ebe1',trim:'#d8c9b2',desk:'#e8d6b6',deskLeg:'#c6aa84',chair:'#7f9174',sofa:'#a3b392',cushion:'#c2cbae',rugLounge:'#e4d7b9',rugGame:'#cfbea2',kitchen:'#f8f4ee',kitchenTop:'#b38f68',wood:'#b78959',meetFloor:'#ddd2bf',pot:'#c98f6a',leaf:'#5f944f',leaf2:'#47783d',shelf:'#b78959',podRug:'#e6d8c1',slab:'#a9865d'}};
const floorTex={};
function woodTex(base,j){const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d'),col=new THREE.Color(base),hsl={};col.getHSL(hsl);
 const rows=20,h=1024/rows;for(let r=0;r<rows;r++){let x=-Math.random()*300;while(x<1024){const w=rnd(200,520),cc=new THREE.Color().setHSL(hsl.h+rnd(-.01,.01),hsl.s*rnd(.85,1.1),hsl.l*(1+rnd(-j,j)));
  g.fillStyle='#'+cc.getHexString();g.fillRect(x,r*h,w,h);g.globalAlpha=.08;g.strokeStyle='#000';for(let k=0;k<4;k++){g.beginPath();const y=r*h+rnd(4,h-4);g.moveTo(x,y);g.bezierCurveTo(x+w*.3,y+rnd(-3,3),x+w*.6,y+rnd(-3,3),x+w,y);g.stroke()}g.globalAlpha=1;
  g.fillStyle='rgba(0,0,0,.28)';g.fillRect(x,r*h,2,h);x+=w}g.fillStyle='rgba(0,0,0,.22)';g.fillRect(0,r*h,1024,2)}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(RW/5,RD/5);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
for(const k in PAL)floorTex[k]=woodTex(PAL[k].floor,PAL[k].fj);

/* ---------- builders ---------- */
const gc={};const rb=(w,h,d,r=.04)=>gc[[w,h,d,r]]||(gc[[w,h,d,r]]=new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2-.001,h/2-.001,d/2-.001)));
function add(geo,m,x,y,z,o={}){const me=new THREE.Mesh(geo,typeof m==='string'?M[m]:m);me.position.set(x,y,z);me.castShadow=o.cast!==false;me.receiveShadow=true;if(o.ry)me.rotation.y=o.ry;(o.p||scene).add(me);return me}
const B=(w,h,d,m,x,y,z,o={})=>add(rb(w,h,d,o.r??.03),m,x,y+h/2,z,o);
const cyl=(rt,rbm,h,m,x,y,z,o={})=>add(new THREE.CylinderGeometry(rt,rbm,h,o.seg||20),m,x,y+h/2,z,o);
// floor + slab + walls
B(RW+.25,.35,RD+.25,'slab',CX-.125,-.36,CZ-.125,{r:.02});
const fl=add(new THREE.PlaneGeometry(RW,RD),floorMat,CX,0,CZ,{cast:false});fl.rotation.x=-Math.PI/2;
B(.25,WH,RD+.25,'wall',-.125,0,CZ-.125,{r:.01});B(.27,.12,RD,'trim',.0,0,CZ,{r:.01});
B(19.8,WH,.25,'wall',9.9,0,-.125,{r:.01});B(.2,WH,.25,'wall',35.9,0,-.125,{r:.01});
B(16,.7,.25,'wall',27.8,0,-.125,{r:.01});B(16,.45,.25,'wall',27.8,WH-.45,-.125,{r:.01});
for(let i=0;i<=8;i++)B(.12,2.25,.2,'black',19.86+i*1.985,.7,-.12,{r:.01});
B(16,.06,.2,'black',27.8,2.05,-.12,{r:.01});
const glassP=add(new THREE.PlaneGeometry(16,2.25),M.glass,27.8,1.825,-.05,{cast:false});
// outside view
const outC=document.createElement('canvas');outC.width=2048;outC.height=512;const outT=new THREE.CanvasTexture(outC);outT.colorSpace=THREE.SRGBColorSpace;
const outside=new THREE.Mesh(new THREE.PlaneGeometry(16.2,4.2),new THREE.MeshBasicMaterial({map:outT}));outside.position.set(27.8,1.15,-.7);scene.add(outside);
function drawOutside(md){const g=outC.getContext('2d'),gr=g.createLinearGradient(0,0,0,512);gr.addColorStop(0,md.sky[0]);gr.addColorStop(1,md.sky[1]);g.fillStyle=gr;g.fillRect(0,0,2048,512);
 if(md.sunDisk){g.fillStyle=md.sunDisk;g.beginPath();g.arc(1500,250,46,0,7);g.fill()}
 let s=7;const R=()=>(s=(s*9301+49297)%233280)/233280;
 for(let layer=0;layer<2;layer++){let x=0;while(x<2048){const w=60+R()*140,h=(layer?120:60)+R()*(layer?230:160);g.fillStyle=md.bld[layer];g.fillRect(x,512-h,w,h);
  if(md.lit){for(let yy=512-h+14;yy<500;yy+=20)for(let xx=x+10;xx<x+w-10;xx+=18)if(R()<md.lit*(layer?1:.6)){g.fillStyle=R()<.5?'#ffd98a':'#cfe6ff';g.fillRect(xx,yy,8,10)}}x+=w+4}}
 outT.needsUpdate=true}
function chair(x,z,ry){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);
 add(rb(.5,.09,.5,.04),'chair',0,.47,0,{p:g});add(rb(.5,.5,.07,.03),'chair',0,.78,-.24,{p:g});add(new THREE.CylinderGeometry(.03,.03,.42,8),'metal',0,.22,0,{p:g});add(new THREE.CylinderGeometry(.25,.25,.03,12),'black',0,.03,0,{p:g});return g}
// kitchen
B(6.4,.9,.65,'kitchen',12.2,0,.35);B(6.5,.05,.7,'kitchenTop',12.2,.9,.37,{r:.01});B(6.4,.8,.4,'kitchen',12.2,2.1,.22);
B(.95,2.1,.75,'white',8.45,0,.4);B(.5,.5,.35,'black',9.8,.95,.25);B(.7,.03,.05,'bulb',12.2,1.95,.3,{cast:false});
B(.25,.18,.2,'white',10.6,.95,.3);B(.3,.4,.3,'leaf2',13.6,.95,.3,{r:.12});
B(4.2,.95,1.1,'kitchen',12.2,0,3.2,{r:.05});B(4.4,.05,1.25,'kitchenTop',12.2,.95,3.2,{r:.02});
const STOOL=[10.8,12.2,13.6];STOOL.forEach(x=>{cyl(.22,.22,.06,'wood',x,.72,4.25);cyl(.03,.03,.72,'metal',x,0,4.25,{seg:8});cyl(.2,.2,.02,'metal',x,0,4.25)});
// task board
const boardC=document.createElement('canvas');boardC.width=1024;boardC.height=512;const boardT=new THREE.CanvasTexture(boardC);boardT.colorSpace=THREE.SRGBColorSpace;
B(3,1.75,.08,'black',18.2,1.05,.05);const boardM=new THREE.MeshStandardMaterial({color:'#000',emissive:'#fff',emissiveMap:boardT,emissiveIntensity:1});
add(new THREE.PlaneGeometry(2.85,1.6),boardM,18.2,1.925,.1,{cast:false});
// work area: two long benches, 5 roomy desks per team, clear aisles
const DX=[19.4,22.6,25.8,29,32.2],BENCH=[4.4,10.8],seats=[],screens=[];
const PODS=[[33.9,BENCH[0]-1.5],[33.9,BENCH[0]+1.5],[33.9,BENCH[1]-1.5],[33.9,BENCH[1]+1.5]];
function officeChair(x,z,ry){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);
 add(rb(.62,.1,.6,.05),'chair',0,.48,0,{p:g});add(rb(.6,.66,.08,.04),'chair',0,.86,-.3,{p:g});add(rb(.5,.16,.06,.03),'chair',0,1.22,-.31,{p:g});
 [-1,1].forEach(s=>{add(rb(.05,.04,.36,.02),'black',s*.32,.68,-.02,{p:g});add(new THREE.BoxGeometry(.03,.18,.03),'black',s*.32,.58,-.12,{p:g})});
 add(new THREE.CylinderGeometry(.035,.035,.4,8),'metal',0,.24,0,{p:g});
 for(let i=0;i<5;i++){const l=add(new THREE.BoxGeometry(.05,.03,.32),'black',Math.sin(i*1.2566)*.16,.05,Math.cos(i*1.2566)*.16,{p:g});l.rotation.y=i*1.2566}return g}
B(18.2,.012,13.6,'meetFloor',26.5,0,7.5,{cast:false,r:.004});
BENCH.forEach((bz,bi)=>{
 B(15.4,.42,.05,'glass',25.8,.76,bz,{cast:false,r:.01});
 [-1,1].forEach(side=>{const team=bi*2+(side<0?0:1);B(15.4,.04,.03,LED[team],25.8,1.17,bz+side*.03,{cast:false,r:.005});
  DX.forEach((x,i)=>{const dz=bz+side*.43;
   B(2.3,.05,.84,'desk',x,.72,dz,{r:.02});[-1,1].forEach(e=>B(.05,.72,.78,'deskLeg',x+e*1.1,0,dz));
   B(.42,.6,.62,'kitchen',x+.8,0,dz+side*.02,{r:.02});B(.02,.01,.2,'metal',x+.8,.45,dz+side*.33,{cast:false,r:.003});
   const fz=bz+side*.13;add(new THREE.BoxGeometry(.08,.22,.06),'black',x-.1,.86,fz);B(.3,.02,.2,'black',x-.1,.77,fz);B(.96,.5,.04,'black',x-.1,.97,fz,{r:.015});
   const sc=add(new THREE.PlaneGeometry(.9,.44),M.screenOff,x-.1,1.22,fz+side*.025,{cast:false});sc.rotation.y=side<0?Math.PI:0;screens.push(sc);
   B(.5,.02,.16,'white',x-.1,.77,bz+side*.58);B(.08,.02,.12,'white',x+.32,.77,bz+side*.6);
   if(i%2===0)cyl(.045,.04,.11,pick(['white','beanA','beanB']),x+.62,.77,bz+side*.55);else{cyl(.09,.11,.12,'pot',x+.66,.77,bz+side*.25);add(new THREE.IcosahedronGeometry(.13,0),'leaf',x+.66,.97,bz+side*.25)}
   const chz=bz+side*1.5;officeChair(x,chz,side<0?0:Math.PI);
   const acc=bi===0?(side<0?[[16.6,1.7],[x,1.7]]:[[16.6,7.6],[x,7.6]]):(side<0?[[16.6,7.6],[x,7.6]]:[[16.6,13.7],[x,13.7]]);
   seats.push({x,z:chz,y:.24,ry:side<0?0:Math.PI,sit:1,pod:team,screen:sc,access:acc})})})});
seats.sort((a,b)=>a.pod-b.pod);
for(let x=18.2;x<34.5;x+=4.1){B(3.9,.62,.42,'deskLeg',x+1.95,0,14.5,{r:.03});B(3.8,.08,.34,'leaf2',x+1.95,.62,14.5,{r:.03});for(let k=0;k<5;k++)add(new THREE.IcosahedronGeometry(.17,0),k%2?'leaf':'leaf2',x+.35+k*.8,.8,14.5)}
// low credenza under the windows + printer corner + cabinets
B(15.4,.62,.5,'kitchen',27.8,0,.4,{r:.02});B(15.5,.04,.56,'kitchenTop',27.8,.62,.4,{r:.01});
for(let x=21;x<35;x+=2.2){B(.2,.26,.3,pick(['beanA','ppTable','white','arcA']),x,.66,.4,{r:.01});B(.2,.22,.3,pick(['white','leaf2','beanB']),x+.24,.66,.4,{r:.01})}
[[22.5,.4],[29.5,.4],[34.4,.4]].forEach(([x,z])=>{cyl(.13,.11,.2,'pot',x,.66,z);add(new THREE.IcosahedronGeometry(.2,0),'leaf2',x,.98,z)});
B(.9,1.1,.7,'white',35.3,0,7.6,{r:.04});B(.8,.08,.5,'dark',35.3,1.1,7.6,{r:.02});B(.5,.02,.35,'white',35.3,1.19,7.6,{cast:false});
B(.5,1.3,1.6,'deskLeg',35.5,0,3.4,{r:.02});B(.5,1.3,1.6,'deskLeg',35.5,0,11.6,{r:.02});
// lounge
B(11,.02,10,'rugLounge',6.8,0,17.6,{cast:false,r:.01});
const sofa=(x,z,w,d,ry)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);add(rb(w,.42,d,.1),'sofa',0,.21,0,{p:g});add(rb(w,.55,.28,.1),'sofa',0,.55,-d/2+.14,{p:g});
 for(let i=0;i<Math.floor(w/1.25);i++)add(rb(1.15,.14,d-.35,.06),'cushion',-w/2+.65+i*1.25,.48,.12,{p:g});add(rb(.25,.6,d,.1),'sofa',-w/2+.12,.3,0,{p:g});add(rb(.25,.6,d,.1),'sofa',w/2-.12,.3,0,{p:g})};
sofa(6.6,21.6,6.6,1.05,Math.PI);sofa(2.2,17.2,5,1.05,Math.PI/2);
cyl(1.1,1.1,.06,'wood',6.6,.36,17.6,{seg:32});cyl(.1,.15,.36,'deskLeg',6.6,0,17.6);B(.4,.08,.3,'white',6.3,.42,17.4);B(.25,.05,.35,'beanB',7,.42,17.8);
const arm=(x,z,ry)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);add(rb(1,.45,.95,.12),'cushion',0,.22,0,{p:g});add(rb(1,.5,.25,.1),'cushion',0,.62,-.38,{p:g})};
arm(11.2,16.4,-Math.PI/2);
// reading corner (replaces meeting room)
B(6.4,.02,4.6,'rugGame',4,0,3,{cast:false,r:.01});arm(2.6,3.1,Math.PI/2);arm(5.2,1.6,0);cyl(.38,.38,.05,'wood',3.9,.5,2.4,{seg:24});cyl(.05,.05,.5,'deskLeg',3.9,0,2.4,{seg:8});B(.3,.06,.22,'beanB',3.9,.55,2.4);
B(.06,.9,1.3,'wood',.06,1.4,2.2);B(.03,.76,1.16,'leaf2',.1,1.47,2.2,{cast:false});B(.06,.9,1.3,'wood',.06,1.4,4.2);B(.03,.76,1.16,'beanA',.1,1.47,4.2,{cast:false});
cyl(.025,.025,1.6,'black',6.6,0,1.1,{seg:8});add(new THREE.CylinderGeometry(.18,.28,.32,20,1,true),M.bulb,6.6,1.7,1.1,{cast:false});
B(.45,2.4,3.4,'shelf',.35,0,12.2);for(let s=0;s<4;s++){B(.42,.04,3.3,'wood',.38,.5+s*.55,12.2,{r:.005});let z=10.6;while(z<13.7){const w=rnd(.06,.14),h=rnd(.28,.44);B(.3,h,w,pick(['beanA','beanB','arcA','ppTable','white','leaf2']),.4,.54+s*.55,z+w/2,{r:.005});z+=w+.01}}
B(.06,1.1,1.5,'wood',.06,1.3,19.5);B(.03,.95,1.35,'arcB',.1,1.37,19.5,{cast:false});B(.06,.8,1.1,'wood',.06,1.45,21.6);B(.03,.66,.96,'ppTable',.1,1.52,21.6,{cast:false});
// standing table, printer, coat rack, entrance mat
B(3.8,.05,.9,'desk',10.8,1.05,7.75,{r:.02});[[9.2],[12.4]].forEach(([x])=>{B(.08,1.05,.08,'deskLeg',x,0,7.5);B(.08,1.05,.08,'deskLeg',x,0,8)});B(.5,.02,.3,'white',10.2,1.1,7.7);cyl(.04,.04,.1,'beanB',11.6,1.1,7.7);
B(.8,.95,.6,'white',.55,0,6.3,{r:.04});B(.7,.08,.45,'dark',.55,.95,6.3,{r:.02});B(.5,.5,.4,'deskLeg',.55,0,5.6);
cyl(.025,.025,1.8,'black',.5,0,10.1,{seg:8});cyl(.25,.25,.03,'black',.5,0,10.1);[[0,.2],[1.6,.25],[3.2,.2]].forEach(([a,r])=>{const k=add(new THREE.BoxGeometry(.04,.04,.25),'black',.5+Math.sin(a)*.1,1.72,10.1+Math.cos(a)*.1);k.rotation.y=a});add(rb(.35,.6,.25,.1),'beanB',.62,1.3,10.1);
B(1.6,.015,1.2,'rugLounge',.9,0,8.4,{cast:false,r:.005});
// door
B(.1,2.3,1.3,'wood',.07,0,8.4);cyl(.03,.03,.12,'metal',.15,1.05,8.95);
// floor lamp
cyl(.025,.025,1.7,'black',3.9,0,20.6,{seg:8});cyl(.22,.18,.04,'black',3.9,0,20.6);const shade=add(new THREE.CylinderGeometry(.2,.32,.35,20,1,true),M.bulb,3.9,1.75,20.6,{cast:false});
// game area
B(15.5,.02,7.4,'rugGame',27.6,0,19.8,{cast:false,r:.01});
B(2.74,.05,1.52,'ppTable',24.2,.72,19.6,{r:.02});B(2.74,.006,.03,'white',24.2,.775,19.6,{cast:false});B(.03,.15,1.6,'white',24.2,.775,19.6,{cast:false});
[[23.2,19],[25.2,19],[23.2,20.2],[25.2,20.2]].forEach(([x,z])=>B(.06,.72,.06,'black',x,0,z));
[[30,'arcA','arcScr'],[31.3,'arcB','arcScr2']].forEach(([x,m,s])=>{B(1,1.9,.85,m,x,0,16.9,{r:.04});B(.98,.18,.2,s,x,1.62,17.3,{cast:false,r:.01});const sc=add(new THREE.PlaneGeometry(.7,.5),M[s],x,1.25,17.33,{cast:false});sc.rotation.x=-.25;B(.9,.1,.35,'black',x,.95,17.4)});
const bean=(x,z,m)=>{const s=add(new THREE.SphereGeometry(.5,20,14),m,x,.3,z);s.scale.set(1,.6,1)};bean(29.4,22.3,'beanA');bean(31,22.4,'beanB');bean(12.7,19.2,'beanA');
B(1.3,.85,.7,'wood',34,0,21.2,{r:.03});B(1.2,.04,.6,'ppTable',34,.85,21.2,{cast:false,r:.01});
// plants
function plant(x,z,s=1){cyl(.26*s,.2*s,.45*s,'pot',x,0,z);const lm=[M.leaf,M.leaf2];for(let i=0;i<6;i++){const l=add(new THREE.IcosahedronGeometry(rnd(.22,.34)*s,0),lm[i%2],x+rnd(-.25,.25)*s,(.6+rnd(0,.75))*s,z+rnd(-.25,.25)*s);l.rotation.set(rnd(0,3),rnd(0,3),0)}}
[[.8,.8,1.6],[7.3,.6,1.1],[.7,23.2,1.3],[16.4,23.2,1.1],[19.6,23.2,1.2],[35.4,23.2,1.1],[35.4,14.2,1.4],[35.4,.9,1.3]].forEach(([x,z,s])=>plant(x,z,s));
// pendant lamps + lights
const lights=[],LP=[[6.6,17.6],[2.6,13.5],[11.5,3.2],[13,3.2],[3.9,2.6],[24.2,19.6],[31,20.5]];
LP.forEach(([x,z],i)=>{const y=i<5?2.55:2.7;cyl(.008,.008,WH+.6-y,'black',x,y+.2,z,{seg:4,cast:false});const sh=add(new THREE.SphereGeometry(.26,20,10,0,Math.PI*2,0,Math.PI/2),'black',x,y,z,{cast:false});sh.material=M.dark;
 add(new THREE.SphereGeometry(.1,12,8),M.bulb,x,y-.02,z,{cast:false});const l=new THREE.PointLight('#ffc98a',10,14,1.6);l.position.set(x,y-.25,z);l.userData.k=i===4?.6:1;scene.add(l);lights.push(l)});
BENCH.forEach(bz=>[[21],[25.8],[30.6]].forEach(([x])=>{const y=2.75;[-2,2].forEach(e=>cyl(.006,.006,WH+.6-y,'black',x+e,y+.1,bz,{seg:4,cast:false}));
 B(4.6,.07,.32,'dark',x,y,bz,{cast:false,r:.03});B(4.4,.02,.2,'bulb',x,y-.015,bz,{cast:false,r:.005});
 const l=new THREE.PointLight('#ffe2b8',10,10,1.6);l.position.set(x,y-.4,bz);l.userData.k=.35;scene.add(l);lights.push(l)}));
// lighting
const hemi=new THREE.HemisphereLight('#fff','#444',1);scene.add(hemi);
const sun=new THREE.DirectionalLight('#fff',3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);const sc_=sun.shadow.camera;sc_.left=-28;sc_.right=28;sc_.top=28;sc_.bottom=-28;sc_.near=1;sc_.far=120;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;sun.shadow.radius=4;
sun.target.position.copy(target);scene.add(sun,sun.target);

const eyeM=new THREE.MeshStandardMaterial({color:'#000',emissive:'#9ff6ff',emissiveIntensity:2});
const blobT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(0,0,0,.45)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const blobM=new THREE.MeshBasicMaterial({map:blobT,transparent:true,depthWrite:false});
const accM=OC.map((c,i)=>new THREE.MeshStandardMaterial({color:c,roughness:i===0?.25:.6,metalness:i===0?.7:0}));
function makeBot(t,n){const g=new THREE.Group(),body=new THREE.MeshStandardMaterial({color:TC[t],roughness:.35,metalness:.1}),am=accM[n];
 const a=(geo,m,x,y,z,p=g)=>add(geo,m,x,y,z,{p});
 a(new THREE.CapsuleGeometry(.23,.3,6,14),body,0,.5,0);a(rb(.22,.16,.05,.02),M.white,0,.56,.215);
 const fl=a(new THREE.SphereGeometry(.09,10,8),M.dark,-.1,.08,.03),fr=a(new THREE.SphereGeometry(.09,10,8),M.dark,.1,.08,.03);
 const head=new THREE.Group();head.position.y=1.07;g.add(head);
 a(rb(.58,.44,.48,.15),M.white,0,0,0,head);a(rb(.47,.27,.06,.07),M.black,0,0,.22,head);
 const el=a(new THREE.BoxGeometry(.07,.1,.02),eyeM,-.1,.01,.255,head),er=a(new THREE.BoxGeometry(.07,.1,.02),eyeM,.1,.01,.255,head);
 [-.3,.3].forEach(x=>{const e=a(new THREE.CylinderGeometry(n===0?.12:.07,n===0?.12:.07,n===0?.1:.06,14),n===0?am:body,x,0,0,head);e.rotation.z=Math.PI/2});
 if(n===0){const band=a(new THREE.TorusGeometry(.33,.04,8,24,Math.PI),am,0,.03,0,head);
  a(new THREE.CylinderGeometry(.015,.015,.2,6),M.dark,0,.32,0,head);a(new THREE.SphereGeometry(.06,10,8),new THREE.MeshStandardMaterial({color:'#000',emissive:'#ffcc33',emissiveIntensity:3}),0,.44,0,head)}
 if(n===1){const c=a(new THREE.SphereGeometry(.31,18,8,0,Math.PI*2,0,Math.PI/2),am,0,.15,0,head);c.scale.y=.6;a(new THREE.BoxGeometry(.4,.03,.26),am,0,.16,.32,head)}
 if(n===2){[-1,1].forEach(s=>{const k=a(new THREE.ConeGeometry(.1,.2,10),am,s*.1+.12,.3,0,head);k.rotation.z=s*Math.PI/2});a(new THREE.SphereGeometry(.05,8,6),am,.12,.3,0,head)}
 if(n===3){const c=a(new THREE.SphereGeometry(.32,18,10,0,Math.PI*2,0,Math.PI/2),am,0,.1,0,head);c.scale.y=.85;a(new THREE.TorusGeometry(.3,.04,6,20),am,0,.12,0,head).rotation.x=Math.PI/2;a(new THREE.SphereGeometry(.08,10,8),M.white,0,.4,0,head)}
 if(n===4){a(new THREE.CylinderGeometry(.015,.02,.16,6),am,0,.3,0,head);[-1,1].forEach(s=>{const l=a(new THREE.SphereGeometry(.09,10,6),am,s*.09,.4,0,head);l.scale.set(1,.45,.6);l.rotation.z=-s*.5})}
 const arms=[-1,1].map(s=>{const p=new THREE.Group();p.position.set(s*.29,.72,.02);g.add(p);a(new THREE.CapsuleGeometry(.06,.18,4,8),body,0,-.14,0,p);return p});
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),blobM);sh.rotation.x=-Math.PI/2;sh.position.y=.012;scene.add(sh);
 scene.add(g);return{g,head,arms,eyes:[el,er],feet:[fl,fr],sh}}

/* ---------- places ---------- */
const SP=[];const sp=(x,z,ry,access,o={})=>SP.push({x,z,ry,access,y:0,...o});
sp(9.8,1.15,Math.PI,[[16.6,1.6],[9.8,1.6]],{where:'茶水間'});sp(15,1.3,Math.PI,[[16.6,1.7],[15,1.7]],{where:'茶水間'});
STOOL.forEach(x=>sp(x,4.25,Math.PI,[[16.6,5.4],[x,5.4]],{y:.32,sit:1,where:'八卦吧台'}));
sp(2.75,3.1,Math.PI/2,[[16.6,5.4],[2.75,5.4]],{y:.05,sit:1,where:'閱讀角'});sp(5.2,1.75,0,[[16.6,5.4],[6.2,5.4],[6.2,2.6],[5.2,2.6]],{y:.05,sit:1,where:'閱讀角'});
[4.2,5.4,6.6,7.8,9].forEach((x,i)=>sp(x,21.45,Math.PI,[[16.6,19.6],[x,19.6]],{y:.05,sit:1,sofa:'L',si:i,where:'沙發'}));
[15.5,16.7,17.9].forEach((z,i)=>sp(2.35,z,Math.PI/2,[[16.6,19.6],[3.7,19.6],[3.7,z]],{y:.05,sit:1,sofa:'S',si:i,where:'沙發'}));
sp(11.05,16.4,-Math.PI/2,[[16.6,16.4]],{y:.05,sit:1,where:'休息區'});sp(12.7,19.2,-Math.PI/2,[[16.6,19.2]],{y:.12,sit:1,where:'懶骨頭'});
sp(9.4,8.5,Math.PI,[[16.6,9.3],[9.4,9.3]],{where:'站立桌'});sp(10.8,8.5,Math.PI,[[16.6,9.3],[10.8,9.3]],{where:'站立桌'});sp(12.2,8.5,Math.PI,[[16.6,9.3],[12.2,9.3]],{where:'站立桌'});
sp(22.3,19.6,Math.PI/2,[[16.6,15],[22.3,15]],{where:'桌球'});sp(26.1,19.6,-Math.PI/2,[[16.6,15],[26.1,15]],{where:'桌球'});
sp(30,17.9,Math.PI,[[16.6,15],[30,15]],{where:'街機'});sp(31.3,17.9,Math.PI,[[16.6,15],[31.3,15]],{where:'街機'});
sp(29.4,22.2,Math.PI,[[16.6,15],[28.5,15],[28.5,21],[29.4,21]],{y:.1,sit:1,where:'懶骨頭'});sp(31,22.3,Math.PI,[[16.6,15],[32.2,15],[32.2,21],[31,21]],{y:.1,sit:1,where:'懶骨頭'});
sp(34,20.5,Math.PI,[[16.6,15],[34,15]],{where:'手足球'});sp(34,21.95,0,[[16.6,15],[35.3,15],[35.3,22.6],[34,22.6]],{where:'手足球'});
for(const s of [...SP,...seats])s.access=[...s.access.map(([x,z])=>({x,z})),{x:s.x,z:s.z}];

/* ---------- live bots (driven by real data) ---------- */
let now=0,convo=null,tc=0;
const bots=new Map();const list=()=>[...bots.values()];
function place(b,p){b.at=p;b.x=p.x;b.z=p.z;b.y=p.y||0;b.ry=p.ry;b.sit=!!p.sit}
const free=()=>SP.filter(s=>s.o==null);
function route(b,d){return[...b.at.access.slice(0,-1).reverse(),...d.access]}
function go(b,d,mode){if(b.spot){b.spot.o=null;b.spot=null}if(convo&&(convo.a===b||convo.b===b))endConvo();b.path=route(b,d);b.dest=d;b.mode=mode;b.sit=false;b.y=0}
function pickSpot(){const f=free();if(!f.length)return null;const so=f.filter(s=>s.sofa);return so.length&&Math.random()<.45?pick(so):pick(f)}
function goSpot(b){const s=pickSpot();if(!s)return;go(b,s,'toSpot');s.o=b.id;b.spot=s}
function goSeat(b){go(b,b.seat,'toSeat')}
function say(b,text,dur){b.msg={text,until:now+dur};b.bub.textContent=text;b.bub.className='bub on'}
function shortName(d){return d.mine?`你的 ${TEAMS[d.team]}`:`${d.ownerName}的 ${TEAMS[d.team]}`}
function addBot(d){
 const b={id:d.id,team:d.team,d,path:[],mode:'rest',timer:rnd(2,8),msg:null,...makeBot(d.team,d.accessory,d.mine)};
 b.seat=seats[d.team*5+d.slot];
 b.bub=document.createElement('div');b.bub.className='bub';
 b.pr=document.createElement('div');b.pr.className='pr';b.pr.innerHTML=`<i style="background:${TC[d.team]}"></i><span></span>`;
 b.lo=document.createElement('div');b.lo.className='lo';b.lo.textContent='額度低';
 b.nm=document.createElement('div');b.nm.className='nm';
 ov.append(b.bub,b.pr,b.lo,b.nm);
 if(d.state==='working'||d.state==='queued'){place(b,b.seat);b.mode='seat'}else{const s=pickSpot();if(s){s.o=b.id;b.spot=s;place(b,s)}else place(b,b.seat)}
 bots.set(d.id,b);return b}
function removeBot(b){if(b.spot)b.spot.o=null;if(convo&&(convo.a===b||convo.b===b))endConvo();scene.remove(b.g,b.sh);[b.bub,b.pr,b.lo,b.nm].forEach(e=>e.remove());bots.delete(b.id)}
function sync(data){
 const seen=new Set();
 for(const d of data){if(d.slot>4)continue;seen.add(d.id);let b=bots.get(d.id);
  if(b&&(b.d.accessory!==d.accessory||b.d.slot!==d.slot)){removeBot(b);b=null}
  if(!b)b=addBot(d);b.d=d;
  const busy=d.state==='working'||d.state==='queued';
  if(busy&&b.mode!=='toSeat'&&b.mode!=='seat')goSeat(b);
  if(!busy&&(b.mode==='toSeat'||b.mode==='seat'))goSpot(b);
  b.nm.textContent=d.mine?'':d.ownerName;b.nm.style.display=d.mine?'none':''}
 for(const b of list())if(!seen.has(b.id))removeBot(b)}
const TALK=[['欸，{w}已經盯著螢幕好久了','對啊，連咖啡都沒喝','是不是被派了超大的需求？','我看八成是'],['聽說{w}的 commit 只寫了「fix」','哈哈，又是那樣','噓，小聲一點'],['你覺得{w}這次會一次就過嗎？','我賭不會','賭一杯咖啡'],['{w}剛剛是不是偷偷重構了整個專案？','真的假的','進度看起來還早'],['今天做了幾件？','幾件而已，現在放空中','羨慕，我還在等派工'],['等等去打桌球嗎？','好啊，輸的去泡咖啡','成交']];
function endConvo(){if(!convo)return;[convo.a,convo.b].forEach(b=>{b.msg=null;b.bub.className='bub'});convo=null;tc=0}
function convoTick(dt){
 if(convo){if(now>=convo.next){if(convo.i>=convo.lines.length){endConvo();return}const s=convo.i%2?convo.b:convo.a,o=convo.i%2?convo.a:convo.b;o.msg=null;o.bub.className='bub';say(s,convo.lines[convo.i],2.9);convo.i++;convo.next=now+2.9;[convo.a,convo.b].forEach(b=>b.timer=Math.max(b.timer,4))}return}
 if((tc+=dt)<4)return;tc=0;
 const on=list().filter(b=>b.mode==='rest'&&b.at&&b.at.sofa);
 for(const kind of['L','S']){const g=on.filter(b=>b.at.sofa===kind).sort((x,y)=>x.at.si-y.at.si);if(g.length<2)continue;
  let a=g[0],b=g[1];for(let i=0;i+1<g.length;i++)if(g[i+1].at.si-g[i].at.si===1){a=g[i];b=g[i+1];break}
  const wk=list().filter(x=>x.mode==='seat'&&x.d.state==='working');let lines=pick(TALK);if(lines[0].includes('{w}')&&!wk.length)lines=TALK[5];
  const w=wk.length?shortName(pick(wk).d):'';convo={a,b,lines:lines.map(l=>l.replace('{w}',w)),i:0,next:now};return}}
function step(dt){now+=dt;
 for(const b of list()){
  if(b.path.length){const p=b.path[0],dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz),v=3.2*dt;if(d>1e-3)b.ry=Math.atan2(dx,dz);
   if(d<=v){b.x=p.x;b.z=p.z;b.path.shift();if(!b.path.length){place(b,b.dest);if(b.mode==='toSeat')b.mode='seat';else{b.mode='rest';b.timer=rnd(9,20)}}}
   else{b.x+=dx/d*v;b.z+=dz/d*v}}
  else if(b.mode==='rest'){b.timer-=dt;if(b.timer<=0){if(Math.random()<.5)goSpot(b);else b.timer=rnd(6,12)}}
  if(b.msg&&now>b.msg.until){b.msg=null;b.bub.className='bub'}}
 convoTick(dt)}
function animBots(t){
 for(const s of seats)s.screen.material=M.screenOff;
 for(const b of list()){const walk=b.path.length>0,g=b.g;let y=b.y;const typing=b.mode==='seat'&&b.d.state==='working';
 if(walk)y+=Math.abs(Math.sin(t*10+b.id.length))*.06;g.position.set(b.x,y,b.z);
 let ry=b.ry;if(convo&&(convo.a===b||convo.b===b)){const o=convo.a===b?convo.b:convo.a;let d=Math.atan2(o.x-b.x,o.z-b.z)-b.ry;d=Math.atan2(Math.sin(d),Math.cos(d));ry=b.ry+d*.4}g.rotation.y=ry;
 const ph=t*10+b.seat.x,sw=walk?Math.sin(ph)*.6:0,talking=b.msg!=null;
 if(typing){b.arms.forEach((a,i)=>a.rotation.x=-1.2+Math.sin(t*22+i*1.7)*.18);b.head.rotation.x=.12+Math.sin(t*2)*.03}
 else{b.arms[0].rotation.x=sw+(talking?-.5+Math.sin(t*6)*.3:0);b.arms[1].rotation.x=-sw;b.head.rotation.x=talking?Math.sin(t*8)*.05:0}
 b.head.rotation.z=b.d.state==='offline'&&!walk?.3:Math.sin(t*1.3+b.seat.x)*.04;
 b.feet.forEach((f,i)=>{f.visible=!b.sit;f.position.z=.03+(walk?(i?-1:1)*Math.sin(ph)*.12:0)});
 const bl=b.d.state==='offline'?true:((t+b.seat.x*.83)%4.2)<.13;b.eyes.forEach(e=>e.scale.y=bl?.1:1);
 b.sh.position.set(b.x,.012,b.z);
 if(b.mode==='seat'&&b.d.state==='working')b.seat.screen.material=M.screenOn}}

/* ---------- moods ---------- */
const MOODS={
day:{bg:'#cfd9e3',sky:['#78aee6','#d6ebff'],bld:['#b9c9d9','#9fb2c6'],lit:0,sunDisk:'#fff7df',sun:'#fff1da',sunI:3.6,sunPos:[-9,13,-17],hemi:['#dce9ff','#7a5d42',1.15],lamp:0,bulb:.15,led:.5,scr:1.2,tv:.6,bloom:.18,exp:1},
dusk:{bg:'#2e2236',sky:['#3a3c7e','#ff9b66'],bld:['#4b3a56','#2e2440'],lit:.25,sunDisk:'#ffd08a',sun:'#ffa45e',sunI:3.6,sunPos:[-20,8,-16],hemi:['#ffcaa3','#3d271f',.6],lamp:1,bulb:1.6,led:1.4,scr:1.7,tv:1.2,bloom:.4,exp:1},
night:{bg:'#0b0f1d',sky:['#050816','#1b2650'],bld:['#121a33','#0b1124'],lit:.45,sunDisk:0,sun:'#7f9cff',sunI:.45,sunPos:[8,20,-14],hemi:['#4a5d9c','#1a1512',.5],lamp:1.3,bulb:2.4,led:2.2,scr:1.8,tv:1.6,bloom:.6,exp:1.05}};
let mood='night',pal='studio';
function applyPal(){const P=PAL[pal];for(const k in P)if(M[k])M[k].color.set(P[k]);floorMat.map=floorTex[pal];floorMat.needsUpdate=true}
function applyMood(){const m=MOODS[mood];document.documentElement.style.setProperty('--stage',m.bg);renderer.setClearColor(m.bg);
 sun.color.set(m.sun);sun.intensity=m.sunI;sun.position.copy(target).add(new THREE.Vector3(...m.sunPos));
 hemi.color.set(m.hemi[0]);hemi.groundColor.set(m.hemi[1]);hemi.intensity=m.hemi[2]*(pal==='nordic'?1.1:1);
 lights.forEach(l=>{l.intensity=m.lamp*11*l.userData.k;l.visible=m.lamp>0});M.bulb.emissiveIntensity=m.bulb;LED.forEach(l=>l.emissiveIntensity=m.led*(pal==='nordic'?.6:1));
 M.screenOn.emissiveIntensity=m.scr;M.tvOn.emissiveIntensity=m.tv;M.arcScr.emissiveIntensity=M.arcScr2.emissiveIntensity=m.scr*.9;bloom.strength=m.bloom*(pal==='nordic'?.7:1);renderer.toneMappingExposure=m.exp;
 drawOutside(m);document.body.dataset.mood=mood}
function drawBoard(){const g=boardC.getContext('2d'),all=list();g.fillStyle='#0b1020';g.fillRect(0,0,1024,512);g.fillStyle='#e9eefc';g.font='700 54px "Noto Sans TC",sans-serif';g.fillText('派工看板',48,86);
 g.font='400 30px "Noto Sans TC",sans-serif';g.fillStyle='#8f9bbd';g.fillText(`進行中 ${all.filter(b=>b.d.state==='working').length} 件`,700,86);
 TEAMS.forEach((n,t)=>{const y=140+t*88,c=all.filter(b=>b.team===t&&b.d.state==='working').length;g.fillStyle='#e9eefc';g.font='700 34px "Noto Sans TC"';g.fillText(n,48,y+40);
  g.fillStyle='#1c2540';g.fillRect(270,y+8,600,40);g.fillStyle=TC[t];g.fillRect(270,y+8,600*c/5,40);g.fillStyle='#e9eefc';g.fillText(c+'/5',900,y+40)});boardT.needsUpdate=true}

/* ---------- views / overlay ---------- */
let view='iso';
function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h);composer.setSize(w,h);const a=w/h;let hh=view==='top'?15.8:14,hw=hh*a;const need=view==='top'?21:23;if(hw<need){hw=need;hh=hw/a}
 cam.left=-hw;cam.right=hw;cam.top=hh;cam.bottom=-hh;cam.updateProjectionMatrix()}
const ro=new ResizeObserver(resize);ro.observe(host);
function setView(v){view=v;cam.zoom=1;controls.target.copy(target);cam.position.copy(target).add(v==='top'?new THREE.Vector3(0,60,.01):ISO);cam.lookAt(target);resize();controls.update()}
const tags=TEAMS.map((n,p)=>{const e=document.createElement('div');e.className='tag';e.style.background=TC[p];e.textContent=n+' 組';ov.append(e);return e});
const ZN=[['閱讀角',4,3.2],['茶水間・八卦吧台',12.2,5.6],['派工看板',18.2,1.4],['工作區',26,13.9],['站立桌',10.8,6.6],['休息區',6.6,14.6],['遊戲區',27,17.8],['入口',.9,8.4]].map(([n,x,z])=>{const e=document.createElement('div');e.className='zn';e.textContent=n;ov.append(e);return{e,x,z}});
const v3=new THREE.Vector3();
function proj(x,y,z){v3.set(x,y,z).project(cam);return[(v3.x+1)/2*host.clientWidth,(1-v3.y)/2*host.clientHeight]}
const mins=ms=>{const m=Math.floor(ms/60000);return m<1?'剛開始':m<60?m+' 分':Math.floor(m/60)+' 時 '+(m%60)+' 分'};
function overlay(){
 PODS.forEach(([cx,cz],p)=>{const [x,y]=proj(cx,0,cz);tags[p].style.transform=`translate(${x}px,${y}px) translate(0,-50%)`});
 ZN.forEach(z=>{const [x,y]=proj(z.x,.1,z.z);z.e.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`;z.e.style.opacity=view==='top'?1:0});
 for(const b of list()){const [x,y]=proj(b.x,b.y+(view==='top'?.6:1.68),b.z);
  if(b.msg)b.bub.style.transform=`translate(${x}px,${y-4}px) translate(-50%,-100%)`;
  const w=b.mode==='seat'&&b.d.state==='working';b.pr.style.display=w?'flex':'none';
  if(w){b.pr.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`;b.pr.lastChild.textContent=b.d.startedAt?mins(Date.now()-b.d.startedAt):''}
  const low=b.d.mine&&b.d.lowQuota&&!b.msg;b.lo.style.display=low?'block':'none';if(low)b.lo.style.transform=`translate(${x}px,${y-(w?14:0)}px) translate(-50%,-100%)`;
  if(!b.d.mine){const [nx,ny]=proj(b.x,b.y,b.z);b.nm.style.transform=`translate(${nx}px,${ny+4}px) translate(-50%,0)`}}}

/* ---------- loop ---------- */
applyPal();applyMood();resize();drawBoard();
let last=performance.now(),acc=0;
renderer.setAnimationLoop(ts=>{const dt=Math.min(.05,(ts-last)/1000);last=ts;step(dt);animBots(ts/1000);controls.update();composer.render();overlay();
 if((acc+=dt)>1){acc=0;drawBoard()}});
return{sync,setMood(v){mood=v;applyMood()},setPal(v){pal=v;applyPal();applyMood()},setView,
 focus(id){const b=bots.get(id);if(!b)return;const off=cam.position.clone().sub(controls.target);controls.target.set(b.x,1,b.z);cam.position.copy(controls.target).add(off);cam.zoom=2.2;cam.updateProjectionMatrix();controls.update()}};
}
