import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

export const TEAMS=['Claude','Gemini','GPT','Codex'],KINDS=['claude','gemini','gpt','codex'],TC=['#e8875b','#5b8def','#2fbf8f','#a07cff'];
import {FAMILIES,makeChar} from './chars.js';
export {FAMILIES};
export const FICON=['🤖','🐱','🐶','🐻','🟢','🐧','🍄','🐰'];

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
const floorMat=new THREE.MeshPhysicalMaterial({roughness:.45,metalness:0,clearcoat:.35,clearcoatRoughness:.35});
const PAL={
studio:{floor:'#d2a066',fj:.06,wall:'#3a4170',trim:'#22264a',desk:'#b8662c',deskLeg:'#8a461c',chair:'#2b2d35',sofa:'#2f5a46',cushion:'#3a6a53',rugLounge:'#ffffff',rugGame:'#4a3858',kitchen:'#efe5d2',kitchenTop:'#3a2d24',wood:'#a3592a',meetFloor:'#c99a62',pot:'#c0663a',leaf:'#7a9a3c',leaf2:'#58752d',shelf:'#8a461c',podRug:'#3a3046',slab:'#3e2414',crt:'#d9ceb0'},

nordic:{floor:'#dcbf98',fj:.06,wall:'#f1ebe1',trim:'#d8c9b2',desk:'#e8d6b6',deskLeg:'#c6aa84',chair:'#3e3430',sofa:'#c9bba2',cushion:'#d6cab3',rugLounge:'#fbf6ee',rugGame:'#cfbea2',kitchen:'#f8f4ee',kitchenTop:'#b38f68',wood:'#b78959',meetFloor:'#ddd2bf',pot:'#c98f6a',leaf:'#5f944f',leaf2:'#47783d',shelf:'#b78959',podRug:'#e6d8c1',slab:'#a9865d',crt:'#ebe5d6'}};
const floorTex={};
function woodTex(base,j){const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d'),col=new THREE.Color(base),hsl={};col.getHSL(hsl);
 const rows=20,h=1024/rows;for(let r=0;r<rows;r++){let x=-Math.random()*300;while(x<1024){const w=rnd(200,520),cc=new THREE.Color().setHSL(hsl.h+rnd(-.01,.01),hsl.s*rnd(.85,1.1),hsl.l*(1+rnd(-j,j)));
  g.fillStyle='#'+cc.getHexString();g.fillRect(x,r*h,w,h);g.globalAlpha=.08;g.strokeStyle='#000';for(let k=0;k<4;k++){g.beginPath();const y=r*h+rnd(4,h-4);g.moveTo(x,y);g.bezierCurveTo(x+w*.3,y+rnd(-3,3),x+w*.6,y+rnd(-3,3),x+w,y);g.stroke()}g.globalAlpha=1;
  g.fillStyle='rgba(0,0,0,.28)';g.fillRect(x,r*h,2,h);x+=w}g.fillStyle='rgba(0,0,0,.22)';g.fillRect(0,r*h,1024,2)}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(RW/5,RD/5);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
function herringTex(){const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),W=32,L=128,base=new THREE.Color('#8f6a49'),hsl={};base.getHSL(hsl);
 g.fillStyle='#3d2a1c';g.fillRect(0,0,512,512);
 const plank=(x,y,w,h,hor)=>{const cc=new THREE.Color().setHSL(hsl.h+rnd(-.012,.012),hsl.s*rnd(.8,1.05),hsl.l*rnd(.86,1.12));g.fillStyle='#'+cc.getHexString();g.fillRect(x+1,y+1,w-2,h-2);
  g.globalAlpha=.1;g.strokeStyle='#2a1a0e';for(let k=0;k<3;k++){g.beginPath();if(hor){const yy=y+rnd(4,h-4);g.moveTo(x,yy);g.bezierCurveTo(x+w*.3,yy+rnd(-2,2),x+w*.7,yy+rnd(-2,2),x+w,yy)}else{const xx=x+rnd(4,w-4);g.moveTo(xx,y);g.bezierCurveTo(xx+rnd(-2,2),y+h*.3,xx+rnd(-2,2),y+h*.7,xx,y+h)}g.stroke()}g.globalAlpha=1};
 for(let i=-24;i<24;i++)for(let j=-6;j<6;j++){const hx=(i+8*j)*W,hy=i*W;for(const [ox,oy] of [[0,0],[512,0],[0,512],[-512,0],[0,-512]]){plank(hx+ox,hy+oy,L,W,1);plank(hx-6*W+ox,hy-5*W+oy,W,L,0)}}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(RW/3.6,RD/3.6);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
for(const k in PAL)floorTex[k]=k==='studio'?herringTex():woodTex(PAL[k].floor,PAL[k].fj);
function canvasTex(w,h,draw,rep=[1,1]){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(rep[0]!==1||rep[1]!==1){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...rep)}return t}
const rugTex=canvasTex(1024,900,(g,w,h)=>{g.fillStyle='#e6d9c2';g.fillRect(0,0,w,h);for(let i=0;i<9000;i++){g.fillStyle=`rgba(${Math.random()<.5?'120,90,60':'255,255,255'},.05)`;g.fillRect(Math.random()*w,Math.random()*h,3,3)}
 g.strokeStyle='#b4643f';g.lineWidth=26;g.strokeRect(44,44,w-88,h-88);g.strokeStyle='#2f4f4f';g.lineWidth=6;g.strokeRect(84,84,w-168,h-168);
 g.strokeStyle='rgba(180,100,63,.35)';g.lineWidth=4;for(let x=140;x<w-120;x+=70)for(let y=140;y<h-120;y+=70){g.beginPath();g.moveTo(x,y-22);g.lineTo(x+22,y);g.lineTo(x,y+22);g.lineTo(x-22,y);g.closePath();g.stroke()}
 g.fillStyle='rgba(47,79,79,.18)';g.beginPath();g.ellipse(w/2,h/2,210,170,0,0,7);g.fill()});
const tileTex=canvasTex(512,256,(g,w,h)=>{g.fillStyle='#cfc7ba';g.fillRect(0,0,w,h);const tw=64,th=32;for(let r=0;r<h/th;r++)for(let c=-1;c<w/tw+1;c++){const x=c*tw+(r%2?tw/2:0);g.fillStyle=`hsl(40,25%,${90+Math.random()*4}%)`;g.fillRect(x+2,r*th+2,tw-4,th-4)}},[3,2]);
const artTex=canvasTex(640,320,(g,w,h)=>{g.fillStyle='#efe7da';g.fillRect(0,0,w,h);g.fillStyle='#c0623f';g.beginPath();g.arc(220,190,110,0,7);g.fill();g.fillStyle='#2f5d62';g.fillRect(330,60,170,200);g.fillStyle='#d6a240';g.beginPath();g.arc(470,110,55,0,7);g.fill();g.strokeStyle='#1d2028';g.lineWidth=6;g.beginPath();g.moveTo(60,270);g.bezierCurveTo(200,120,380,300,590,150);g.stroke()});
const neonTex=canvasTex(1024,256,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);g.font='700 120px "Noto Sans TC",sans-serif';g.textAlign='center';g.textBaseline='middle';g.shadowColor='#ffb36b';g.shadowBlur=30;g.fillStyle='#ffd2a1';g.fillText('COFFEE · 茶水間',w/2,h/2+6)});

/* ---------- builders ---------- */
const gc={};const rb=(w,h,d,r=.04)=>gc[[w,h,d,r]]||(gc[[w,h,d,r]]=new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2-.001,h/2-.001,d/2-.001)));
function add(geo,m,x,y,z,o={}){const me=new THREE.Mesh(geo,typeof m==='string'?M[m]:m);me.position.set(x,y,z);me.castShadow=o.cast!==false;me.receiveShadow=true;if(o.ry)me.rotation.y=o.ry;(o.p||scene).add(me);return me}
const B=(w,h,d,m,x,y,z,o={})=>add(rb(w,h,d,o.r??.03),m,x,y+h/2,z,o);
const cyl=(rt,rbm,h,m,x,y,z,o={})=>add(new THREE.CylinderGeometry(rt,rbm,h,o.seg||20),m,x,y+h/2,z,o);
// floor + slab + walls
B(RW+.25,.35,RD+.25,'slab',CX-.125,-.36,CZ-.125,{r:.02});
const fl=add(new THREE.PlaneGeometry(RW,RD),floorMat,CX,0,CZ,{cast:false});fl.rotation.x=-Math.PI/2;
B(.25,WH,RD+.25,'wall',-.125,0,CZ-.125,{r:.01});B(.27,.12,RD,'trim',.0,0,CZ,{r:.01});
const WX=[22.4,27.8,33.2],WW=2.2,WY0=.8,WY1=2.9;
{let x0=0;for(const wx of [...WX,null]){const x1=wx==null?36:wx-WW/2;B(x1-x0,WH,.25,'wall',(x0+x1)/2,0,-.125,{r:.005});if(wx==null)break;
 B(WW,WY0,.25,'wall',wx,0,-.125,{r:.005});B(WW,WH-WY1,.25,'wall',wx,WY1,-.125,{r:.005});
 B(WW+.16,.08,.16,'wood',wx,WY1,.02,{r:.01});B(WW+.24,.07,.3,'wood',wx,WY0-.07,.08,{r:.01});[-1,1].forEach(e=>B(.08,WY1-WY0,.16,'wood',wx+e*WW/2,WY0,.02,{r:.01}));
 B(.05,WY1-WY0,.08,'wood',wx,WY0,.0,{r:.005});B(WW,.05,.08,'wood',wx,1.75,.0,{r:.005});
 B(WW+.1,.16,.14,'pillowC',wx,WY1-.2,.1,{r:.04});for(let k=0;k<5;k++)B(WW-.1,.012,.05,'pillowC',wx,WY1-.28-k*.06,.08,{cast:false,r:.003});
 x0=wx+WW/2}}
const glassP=add(new THREE.PlaneGeometry(36,3),M.glass,18,1.5,-.2,{cast:false});glassP.visible=false;
function bookshelf(x,z,w,h,ry=0,d=.42){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);const P=(geo,m,px,py,pz)=>add(geo,m,px,py,pz,{p:g});
 P(rb(w,h,.04,.01),M.shelf,0,h/2,-d/2+.02);[-1,1].forEach(e=>P(rb(.06,h,d,.01),M.shelf,e*(w/2-.03),h/2,0));P(rb(w,.08,d,.01),M.shelf,0,h-.04,0);
 const n=Math.max(3,Math.round(h/.5));for(let k=0;k<n;k++){const y=.06+k*(h-.1)/n;P(rb(w-.1,.04,d-.02,.005),M.shelf,0,y,0);
  let px=-w/2+.08;while(px<w/2-.12){if(Math.random()<.08){P(new THREE.CylinderGeometry(.06,.07,.18,10),M.ceramic,px+.08,y+.11,0);px+=.2;continue}
   const bw=rnd(.05,.09),bh=rnd(.24,.36)*Math.min(1,(h-.1)/n/.42);const bk=P(rb(bw,bh,d-.12,.004),M[pick(['pillowB','pillowA','sofa','book1','book2','book3','pillowC'])],px+bw/2,y+.02+bh/2,.02);if(Math.random()<.07)bk.rotation.z=.25;px+=bw+.006}}return g}
mat('book1','#7a2e2a',{r:.7});mat('book2','#2d4a3a',{r:.7});mat('book3','#2c3a5e',{r:.7});
bookshelf(25.1,.26,2.6,2.6);bookshelf(30.5,.26,2.6,2.6);bookshelf(35.15,.26,1.5,2.6);
// sun beams through the windows
const beamT=(()=>{const c=document.createElement('canvas');c.width=8;c.height=128;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,128);gr.addColorStop(0,'rgba(255,214,150,.9)');gr.addColorStop(1,'rgba(255,214,150,0)');g.fillStyle=gr;g.fillRect(0,0,8,128);return new THREE.CanvasTexture(c)})();
const beamM=new THREE.MeshBasicMaterial({map:beamT,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,opacity:.3});
WX.forEach(wx=>{const geo=new THREE.BufferGeometry(),y=WY1-.1,dx=1.7,dz=3.6;geo.setAttribute('position',new THREE.Float32BufferAttribute([wx-WW/2+.1,y,.05, wx+WW/2-.1,y,.05, wx+WW/2-.1+dx,.02,.05+dz, wx-WW/2+.1+dx,.02,.05+dz],3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));geo.setIndex([0,1,2,0,2,3]);const m=new THREE.Mesh(geo,beamM);m.renderOrder=5;scene.add(m);noNormal.push(m)});
// outside view
const outC=document.createElement('canvas');outC.width=2048;outC.height=512;const outT=new THREE.CanvasTexture(outC);outT.colorSpace=THREE.SRGBColorSpace;
const outside=new THREE.Mesh(new THREE.PlaneGeometry(16.2,4.2),new THREE.MeshBasicMaterial({map:outT}));outside.position.set(27.8,1.65,-.7);scene.add(outside);noNormal.push(outside);
function drawOutside(md){const g=outC.getContext('2d'),gr=g.createLinearGradient(0,0,0,512);gr.addColorStop(0,md.sky[0]);gr.addColorStop(1,md.sky[1]);g.fillStyle=gr;g.fillRect(0,0,2048,512);
 if(md.sunDisk){g.fillStyle=md.sunDisk;g.beginPath();g.arc(1500,250,46,0,7);g.fill()}
 let s=7;const R=()=>(s=(s*9301+49297)%233280)/233280;
 for(let layer=0;layer<2;layer++){let x=0;while(x<2048){const w=60+R()*140,h=(layer?120:60)+R()*(layer?230:160);g.fillStyle=md.bld[layer];g.fillRect(x,512-h,w,h);
  if(md.lit){for(let yy=512-h+14;yy<500;yy+=20)for(let xx=x+10;xx<x+w-10;xx+=18)if(R()<md.lit*(layer?1:.6)){g.fillStyle=R()<.5?'#ffd98a':'#cfe6ff';g.fillRect(xx,yy,8,10)}}x+=w+4}}
 outT.needsUpdate=true}
function chair(x,z,ry){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);
 add(rb(.5,.09,.5,.04),'chair',0,.47,0,{p:g});add(rb(.5,.5,.07,.03),'chair',0,.78,-.24,{p:g});add(new THREE.CylinderGeometry(.03,.03,.42,8),'metal',0,.22,0,{p:g});add(new THREE.CylinderGeometry(.25,.25,.03,12),'black',0,.03,0,{p:g});return g}
// kitchen: tiled backsplash, marble counters, open shelves, appliances, neon
add(new THREE.PlaneGeometry(6.4,1.15),new THREE.MeshStandardMaterial({map:tileTex,roughness:.35}),12.2,1.52,.012,{cast:false});
B(6.3,.07,.56,'dark',12.2,0,.31,{r:.01});B(6.4,.84,.62,'kitchen',12.2,.07,.33,{r:.015});
for(let i=0;i<8;i++){const x=9.0+.8*i;if(i)B(.012,.74,.01,'dark',x,.12,.645,{cast:false,r:.002});B(.025,.2,.03,'brass',x+.62,.6,.66,{r:.008})}
B(6.5,.05,.7,'marble',12.2,.91,.36,{r:.01});
B(.62,.012,.42,'dark',13.9,.955,.36,{cast:false,r:.01});cyl(.018,.018,.32,'metal',13.9,.96,.12,{seg:8});B(.03,.03,.22,'metal',13.9,1.27,.22,{r:.01});
B(.48,.44,.4,'metal',10.0,.96,.27,{r:.04});B(.5,.04,.42,'black',10.0,1.4,.27,{r:.01});cyl(.05,.05,.08,'black',10.0,1.15,.5,{seg:12});B(.36,.03,.12,'black',10.0,.96,.52);cyl(.045,.04,.08,'white',9.88,1.44,.25,{seg:12});cyl(.045,.04,.08,'white',10.1,1.44,.25,{seg:12});
cyl(.09,.11,.35,'black',10.55,.96,.25,{seg:14});cyl(.1,.09,.14,'glass',10.55,1.31,.25,{seg:14});
cyl(.1,.12,.22,'metal',11.2,.96,.3,{seg:16});add(new THREE.TorusGeometry(.08,.015,6,14,Math.PI),'black',11.32,1.15,.3).rotation.z=-Math.PI/2;
[['beanA',11.7],['beanB',11.92],['wood',12.14]].forEach(([m,x])=>{cyl(.07,.07,.2,'glass',x,.96,.22,{seg:14});cyl(.06,.06,.12,m,x,.97,.22,{seg:14});cyl(.072,.072,.03,'walnut',x,1.16,.22,{seg:14})});
B(.56,.34,.4,'black',14.95,.96,.27,{r:.03});B(.34,.22,.01,'dark',14.85,1.02,.475,{cast:false,r:.01});
[1.5,1.95].forEach(y=>{B(3.2,.05,.3,'walnut',10.6,y,.16,{r:.01});B(3.1,.015,.04,'bulb',10.6,y-.012,.26,{cast:false,r:.004})});
for(let i=0;i<6;i++){cyl(.05,.045,.1,i%3?'white':'pillowB',9.3+i*.18,1.55,.16,{seg:12})}cyl(.15,.15,.06,'ceramic',10.9,1.55,.16,{seg:16});cyl(.15,.15,.06,'ceramic',10.9,1.61,.16,{seg:16});
cyl(.08,.07,.13,'ceramic',11.8,1.55,.16,{seg:12});for(let k=0;k<4;k++)add(new THREE.IcosahedronGeometry(.07,0),'leaf',11.75+k*.05,1.62-k*.08,.2+k*.01);
[[9.4,'glass'],[9.6,'glass'],[9.8,'glass']].forEach(([x,m])=>cyl(.06,.06,.22,m,x,2.0,.16,{seg:12}));B(.5,.3,.22,'pillowC',10.6,2.0,.16,{r:.02});cyl(.1,.08,.16,'pot',11.6,2.0,.16,{seg:12});add(new THREE.IcosahedronGeometry(.14,0),'leaf2',11.6,2.24,.16);
// backlit liquor wall
B(3.1,1.35,.06,'walnut',13.85,1.12,.04,{r:.01});B(3.1,.06,.34,'walnut',13.85,2.47,.19,{r:.01});[-1,1].forEach(e=>B(.06,1.41,.34,'walnut',13.85+e*1.52,1.12,.19,{r:.01}));
const BOT=['#2c4a2e','#8a4f12','#d8e2e0','#6b1020','#24365e','#b8860b','#3a2a1a'].map(c=>new THREE.MeshPhysicalMaterial({color:c,roughness:.08,clearcoat:1,metalness:.1,emissive:c,emissiveIntensity:.12}));
[1.12,1.57,2.02].forEach(y=>{B(3.0,.025,.3,'glass',13.85,y,.19,{cast:false,r:.004});B(2.96,.012,.03,'bulb',13.85,y+.02,.07,{cast:false,r:.003});
 for(let x=12.45;x<15.25;x+=rnd(.11,.16)){const h=rnd(.2,.3),r=rnd(.035,.05),m=pick(BOT);cyl(r,r,h,m,x,y+.03,.2,{seg:10});cyl(.014,r*.8,.05,m,x,y+.03+h,.2,{seg:8});cyl(.016,.016,.05,pick(['black','brass','pillowB']),x,y+.08+h,.2,{seg:6})}});
// pastry display case on the counter
B(.95,.05,.42,'walnut',12.75,.935,.38,{r:.01});B(.93,.4,.4,'glass',12.75,.985,.38,{cast:false,r:.01});B(.9,.015,.36,'glass',12.75,1.17,.38,{cast:false});
for(let k=0;k<4;k++){const d=add(new THREE.TorusGeometry(.055,.028,8,14),pick(['pillowB','pillowA','wood']),12.42+k*.2,1.02,.3);d.rotation.x=Math.PI/2}
for(let k=0;k<4;k++){const cr=add(new THREE.CapsuleGeometry(.035,.09,4,8),M.pillowA,12.42+k*.2,1.21,.42);cr.rotation.z=Math.PI/2;cr.rotation.y=.4}
for(let k=0;k<3;k++){B(.12,.08,.1,'pillowC',12.5+k*.25,.99,.48,{r:.01});B(.12,.02,.1,'pillowB',12.5+k*.25,1.07,.48,{r:.005})}
// beer taps
B(.3,.06,.12,'brass',15.15,.94,.55,{r:.02});[15.05,15.15,15.25].forEach(x=>{cyl(.012,.012,.2,'brass',x,1.0,.55,{seg:6});cyl(.018,.018,.1,'black',x,1.2,.55,{seg:6})});
const neon=add(new THREE.PlaneGeometry(3.2,.8),new THREE.MeshBasicMaterial({map:neonTex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}),10.6,2.6,.02,{cast:false});noNormal.push(neon);
B(.95,2.15,.72,'metal',8.45,0,.4,{r:.04});B(.9,.012,.01,'dark',8.45,1.35,.765,{cast:false});[.95,1.75].forEach(y=>B(.03,.45,.04,'black',8.82,y,.78,{r:.01}));
// island: waterfall marble + walnut slats
B(4.2,.9,.95,'walnut',12.2,.02,3.15,{r:.02});for(let x=10.25;x<14.2;x+=.16)B(.02,.86,.01,'dark',x,.04,3.63,{cast:false,r:.003});
B(4.5,.06,1.2,'marble',12.2,.92,3.2,{r:.015});B(.06,.92,1.2,'marble',9.98,0,3.2,{r:.01});B(.06,.92,1.2,'marble',14.42,0,3.2,{r:.01});
cyl(.24,.16,.1,'ceramic',11.4,.98,3.05,{seg:18});[['pillowB',-.07,0],['pillowA',.08,.03],['leaf',0,-.08],['pillowB',.02,.08]].forEach(([m,dx,dz])=>add(new THREE.SphereGeometry(.075,10,8),m,11.4+dx,1.12,3.05+dz));
cyl(.07,.06,.3,'glass',13.1,.98,3.0,{seg:12});[['pillowB',0],['pillowA',.08],['pillowC',-.07],['pillowB',.04]].forEach(([m,dx],k)=>{cyl(.006,.006,.25,'leaf2',13.1+dx*.5,1.2,3.0,{seg:4,cast:false});add(new THREE.SphereGeometry(.05,8,6),m,13.1+dx,1.47+k*.02,3.0+(k%2?.04:-.04))});
// food & drinks on the island
cyl(.13,.16,.03,'brass',10.55,.98,3.05,{seg:18});cyl(.02,.02,.16,'brass',10.55,.98,3.05,{seg:6});cyl(.2,.2,.03,'brass',10.55,1.14,3.05,{seg:20});cyl(.17,.17,.16,'pillowC',10.55,1.17,3.05,{seg:24});cyl(.175,.175,.03,'pillowB',10.55,1.33,3.05,{seg:24});
for(let k=0;k<7;k++)add(new THREE.SphereGeometry(.025,8,6),M.book1,10.55+Math.cos(k)*.1,1.37,3.05+Math.sin(k)*.1);
B(.7,.035,.38,'walnut',12.2,.98,2.95,{r:.01});for(let k=0;k<3;k++){const w=add(new THREE.ConeGeometry(.06,.1,3),M.pillowA,11.97+k*.09,1.05,2.88);w.rotation.z=Math.PI/2}
for(let k=0;k<5;k++)cyl(.035,.035,.012,'pillowB',12.25+k*.05,1.02,3.05,{seg:12});for(let k=0;k<9;k++)add(new THREE.SphereGeometry(.022,8,6),M.arcA,12.45+(k%3)*.035,1.03+Math.floor(k/3)*.02,2.92+(k%2)*.03);
B(.3,.06,.12,'pillowC',12.0,1.02,3.05,{r:.02});
[[13.7,2.82,BOT[0]],[13.84,2.86,BOT[3]],[13.56,2.9,BOT[3]]].forEach(([x,z,m])=>{cyl(.04,.04,.24,m,x,.98,z,{seg:12});cyl(.015,.03,.07,m,x,1.22,z,{seg:8})});
[[13.2,3.4],[13.38,3.48],[12.95,3.45],[13.55,3.35]].forEach(([x,z])=>{cyl(.035,.035,.005,'glass',x,.98,z,{seg:10});cyl(.006,.006,.1,'glass',x,.98,z,{seg:6});cyl(.04,.025,.08,'glass',x,1.08,z,{seg:10});cyl(.03,.02,.03,'book1',x,1.08,z,{seg:10})});
cyl(.12,.1,.22,'metal',14.1,.98,3.15,{seg:16});cyl(.035,.035,.3,BOT[0],14.1,1.05,3.15,{seg:10});cyl(.04,.04,.03,'brass',14.1,1.35,3.15,{seg:8});
cyl(.045,.04,.09,'white',12.4,.98,3.4,{seg:12});
const STOOL=[10.8,12.2,13.6];STOOL.forEach(x=>{const z=4.25;cyl(.21,.2,.09,'leather',x,.7,z,{seg:20});add(rb(.42,.22,.07,.035),M.leather,x,.95,z+.2);
 [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([i,k])=>{const l=add(new THREE.CylinderGeometry(.015,.018,.72,6),M.black,x+i*.14,.36,z+k*.14);l.rotation.z=-i*.08;l.rotation.x=k*.08});
 const ring=add(new THREE.TorusGeometry(.19,.012,6,20),M.brass,x,.28,z);ring.rotation.x=Math.PI/2;B(.03,.25,.03,'black',x,.78,z+.2)});
// task board
const boardC=document.createElement('canvas');boardC.width=1024;boardC.height=512;const boardT=new THREE.CanvasTexture(boardC);boardT.colorSpace=THREE.SRGBColorSpace;
B(3.1,1.85,.08,'wood',18.2,1.0,.05);B(3.1,.05,.18,'wood',18.2,1.0,.12);const boardM=new THREE.MeshStandardMaterial({map:boardT,roughness:.5});
add(new THREE.PlaneGeometry(2.85,1.6),boardM,18.2,1.925,.1,{cast:false});
// work area: two rows of roomy private workstations (Claude row, Codex row)
// each: wide desk, curved monitor, executive chair, fabric privacy screens with frosted glass tops
const ROWS=[{team:0,cz:3.2,aisle:4.5},{team:3,cz:9.4,aisle:10.7}],SX=[20,23.2,26.4,29.6,32.8];
const seats={},deskLamps=[],PODS=[];
mat('fab','#a9a397',{r:.95});mat('fabTrim','#9a7b55',{r:.35,m:.4});
const curveGeo=(r,h,th)=>new THREE.CylinderGeometry(r,r,h,28,1,true,-th/2,th);
function execChair(x,z,ry){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);const P=(geo,m,px,py,pz)=>add(geo,m,px,py,pz,{p:g});
 for(let i=0;i<5;i++){const a=i*1.2566,l=P(new THREE.BoxGeometry(.06,.04,.36),'metal',Math.sin(a)*.18,.07,Math.cos(a)*.18);l.rotation.y=a;P(new THREE.SphereGeometry(.035,8,6),'black',Math.sin(a)*.34,.035,Math.cos(a)*.34)}
 P(new THREE.CylinderGeometry(.04,.05,.36,10),'metal',0,.27,0);P(rb(.56,.06,.5,.02),'black',0,.46,0);
 P(rb(.66,.15,.62,.07),'chair',0,.55,0);
 const back=P(rb(.62,.82,.14,.07),'chair',0,1.02,-.3);back.rotation.x=-.1;
 const hd=P(rb(.4,.2,.12,.05),'chair',0,1.53,-.36);hd.rotation.x=-.12;
 [-1,1].forEach(e=>{P(new THREE.BoxGeometry(.05,.24,.05),'metal',e*.33,.7,.02);P(rb(.1,.05,.36,.02),'black',e*.33,.84,.02)});return g}
ROWS.forEach(({team,cz,aisle})=>{const dz=cz-1.15,bz=dz-.62;PODS[team]=[18.2,dz];seats[team]=[];
 // back screen behind the chairs, the full row long
 B(16.2,.9,.07,'fab',26.4,.04,bz,{r:.02});B(16.2,.42,.04,'glass',26.4,.94,bz,{cast:false,r:.01});B(16.24,.04,.09,'fabTrim',26.4,1.36,bz,{r:.01});
 SX.forEach((x,i)=>{
  // side screens between stations
  [-1,1].forEach(e=>{if(e<0&&i>0)return;const px=x+e*1.6,len=1.45,mz=bz+len/2;B(.07,.9,len,'fab',px,.04,mz,{r:.02});B(.04,.42,len,'glass',px,.94,mz,{cast:false,r:.01});B(.09,.04,len+.02,'fabTrim',px,1.36,mz,{r:.01})});
  // desk: thick top, panel legs, modesty panel
  B(2.5,.07,1.05,'desk',x,.72,dz,{r:.02});[-1,1].forEach(e=>B(.07,.72,.95,'deskLeg',x+e*1.18,0,dz,{r:.01}));
  // curved ultrawide monitor facing the chair
  const R=1.25,mz=dz-.28,cZ=mz+R;
  add(curveGeo(R+.012,.46,.78),'black',x,1.2,cZ,{}).rotation.y=Math.PI;
  const sc=add(curveGeo(R,.42,.74),M.screenOff,x,1.2,cZ,{cast:false});sc.rotation.y=Math.PI;
  cyl(.03,.03,.3,'metal',x,.79,mz-.06,{seg:8});B(.34,.02,.2,'metal',x,.79,mz-.06,{r:.01});
  // keyboard, mouse, lamp, little things
  B(.62,.025,.18,'dark',x-.05,.79,dz+.2,{r:.01});B(.07,.03,.11,'dark',x+.42,.79,dz+.18,{r:.015});
  const lx=x+1.0;cyl(.09,.11,.03,'brass',lx,.79,dz-.2,{seg:14});cyl(.012,.012,.42,'brass',lx,.79,dz-.2,{seg:6});const bulb=add(new THREE.CylinderGeometry(.06,.15,.14,16,1,true),M.bulb,lx,1.25,dz-.2,{cast:false});deskLamps.push([lx,dz-.2]);const lampI=deskLamps.length-1;
  if(i%2)cyl(.1,.08,.18,'pot',x-1.0,.79,dz-.25,{seg:12}),add(new THREE.IcosahedronGeometry(.17,0),'leaf',x-1.0,1.06,dz-.25);else cyl(.045,.04,.11,pick(['white','beanB','ceramic']),x-.85,.79,dz+.1,{seg:10});
  execChair(x,cz,Math.PI);
  seats[team].push({x,z:cz,y:.32,ry:Math.PI,sit:1,pod:team,screen:sc,bulb,lampI,access:[[16.6,aisle],[x,aisle]]})});
 B(.4,.025,.12,LED[team],18.9,.79,dz,{cast:false,r:.01})});
M.screenOn.side=M.screenOff.side=THREE.DoubleSide;
const allSeats=Object.values(seats).flat();
// low bookshelf partition between work and game areas
for(let x=18.2;x<34.5;x+=4.1)bookshelf(x+1.95,14.5,3.9,.85,0,.4);
// printer + cabinets
B(.9,1.1,.7,'crt',35.3,0,7.6,{r:.04});B(.8,.08,.5,'dark',35.3,1.1,7.6,{r:.02});B(.5,.02,.35,'white',35.3,1.19,7.6,{cast:false});
B(.5,1.3,1.6,'deskLeg',35.5,0,3.4,{r:.02});B(.5,1.3,1.6,'deskLeg',35.5,0,11.6,{r:.02});
// lounge: textured rug, velvet sofas with pillows, marble coffee table, lamps
add(new THREE.PlaneGeometry(10.4,9),new THREE.MeshStandardMaterial({map:rugTex,roughness:.95}),6.6,.008,17.8,{cast:false}).rotation.x=-Math.PI/2;
const sofa=(x,z,w,d,ry,pillows)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);const P=(geo,m,px,py,pz)=>add(geo,m,px,py,pz,{p:g});
 [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([i,k])=>P(new THREE.CylinderGeometry(.035,.025,.12,8),M.brass,i*(w/2-.15),.06,k*(d/2-.12)));
 P(rb(w,.26,d,.07),M.sofa,0,.25,0);P(rb(w,.58,.2,.08),M.sofa,0,.66,-d/2+.1);
 const n=Math.max(2,Math.round((w-.4)/1.2)),cw=(w-.4)/n;
 for(let i=0;i<n;i++){const cx=-w/2+.2+cw*(i+.5);P(rb(cw-.03,.17,d-.28,.08),M.cushion,cx,.46,.06);const bc=P(rb(cw-.05,.48,.22,.11),M.cushion,cx,.8,-d/2+.3);bc.rotation.x=-.16}
 [-1,1].forEach(e=>{P(rb(.2,.42,d,.08),M.sofa,e*(w/2-.1),.5,0);const r=P(new THREE.CylinderGeometry(.11,.11,d,16),M.sofa,e*(w/2-.1),.72,0);r.rotation.x=Math.PI/2});
 pillows.forEach(([px,m,tilt])=>{const q=P(rb(.44,.42,.14,.13),M[m],px,.72,-d/2+.48);q.rotation.set(-.28,0,tilt)});
 P(rb(.5,.03,d*.75,.015),M.pillowC,w/2-.1,.85,.05);P(rb(.03,.35,d*.75,.015),M.pillowC,w/2+.01,.68,.05);return g};
sofa(6.6,21.6,6.6,1.1,Math.PI,[[-2.9,'pillowA',.2],[-2.35,'pillowB',-.15],[2.8,'pillowC',-.2]]);
sofa(2.2,17.2,5,1.1,Math.PI/2,[[-2.1,'pillowB',.18],[2.05,'pillowA',-.18]]);
cyl(.7,.75,.38,'walnut',6.6,0,17.6,{seg:40});cyl(1.05,1.05,.06,'marble',6.6,.38,17.6,{seg:48});
B(.42,.06,.3,'pillowB',6.2,.44,17.35,{r:.01});B(.38,.05,.28,'pillowC',6.2,.5,17.35,{r:.01});cyl(.09,.06,.26,'ceramic',6.95,.44,17.4,{seg:14});
[['pillowB',0],['pillowA',.07],['pillowC',-.06]].forEach(([m,dx],k)=>add(new THREE.SphereGeometry(.06,8,6),m,6.95+dx,.78+k*.03,17.4+(k%2?.05:-.04)));
B(.5,.02,.32,'brass',6.8,.44,17.95,{r:.01});cyl(.04,.035,.08,'white',6.7,.46,17.95,{seg:12});cyl(.04,.035,.08,'white',6.9,.46,17.95,{seg:12});cyl(.05,.05,.07,'bulb',6.3,.44,17.95,{seg:12,cast:false});
cyl(.5,.5,.04,'brass',8.6,.3,19.0,{seg:32});cyl(.03,.03,.3,'brass',8.6,0,19.0,{seg:8});cyl(.35,.35,.02,'black',8.6,0,19.0,{seg:24});
cyl(.32,.3,.55,'walnut',2.1,0,21.0,{seg:24});cyl(.13,.16,.32,'ceramic',2.1,.55,21.0,{seg:16});add(new THREE.CylinderGeometry(.2,.28,.28,24,1,true),M.bulb,2.1,1.0,21.0,{cast:false});
cyl(.2,.22,.03,'brass',10.9,0,22.1,{seg:20});cyl(.02,.02,2.05,'brass',10.9,0,22.1,{seg:8});add(new THREE.TorusGeometry(.9,.018,6,32,Math.PI),'brass',10.0,2.05,22.1,{cast:false});
add(new THREE.SphereGeometry(.24,20,10,0,Math.PI*2,0,Math.PI/2),'brass',9.1,1.82,22.1,{cast:false});add(new THREE.SphereGeometry(.09,12,8),M.bulb,9.1,1.8,22.1,{cast:false});
B(.05,1.15,2.3,'walnut',.05,1.15,17.2,{r:.01});add(new THREE.PlaneGeometry(2.15,1.0),new THREE.MeshStandardMaterial({map:artTex,roughness:.8}),.085,1.725,17.2,{cast:false}).rotation.y=Math.PI/2;
const arm=(x,z,ry)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);const P=(geo,m,px,py,pz)=>add(geo,m,px,py,pz,{p:g});
 [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([i,k])=>{const l=P(new THREE.CylinderGeometry(.03,.02,.24,8),M.walnut,i*.36,.12,k*.32);l.rotation.z=-i*.12});
 P(rb(.95,.18,.85,.08),M.leather,0,.33,0);P(rb(.85,.12,.7,.06),M.leather,0,.47,.05);const bk=P(rb(.95,.6,.16,.08),M.leather,0,.72,-.36);bk.rotation.x=-.2;
 [-1,1].forEach(e=>P(rb(.12,.24,.8,.05),M.leather,e*.44,.52,0));P(rb(.4,.38,.12,.11),M.pillowC,0,.7,-.2).rotation.x=-.25};
sofa(11.0,17.2,5,1.1,-Math.PI/2,[[-2.05,'pillowC',.18],[2.1,'pillowB',-.18]]);
// reading corner: armchairs, side table, lamp, wall of books
add(new THREE.PlaneGeometry(6.2,4.4),new THREE.MeshStandardMaterial({map:rugTex,roughness:.95}),3.9,.008,3.0,{cast:false}).rotation.x=-Math.PI/2;
arm(2.6,3.1,Math.PI/2);arm(5.2,1.6,0);cyl(.38,.38,.05,'walnut',3.9,.5,2.4,{seg:24});cyl(.05,.05,.5,'brass',3.9,0,2.4,{seg:8});B(.3,.06,.22,'pillowB',3.9,.55,2.4);
bookshelf(.25,2.4,3.4,2.6,Math.PI/2);bookshelf(4.3,.26,3.0,2.6);
cyl(.025,.025,1.6,'brass',6.6,0,1.1,{seg:8});add(new THREE.CylinderGeometry(.18,.28,.32,20,1,true),M.bulb,6.6,1.7,1.1,{cast:false});
bookshelf(.25,12.2,3.4,2.4,Math.PI/2);
B(.06,1.1,1.5,'wood',.06,1.3,19.5);B(.03,.95,1.35,'arcB',.1,1.37,19.5,{cast:false});B(.06,.8,1.1,'wood',.06,1.45,21.6);B(.03,.66,.96,'ppTable',.1,1.52,21.6,{cast:false});
// standing table, printer, coat rack, entrance mat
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
const bean=(x,z,m)=>{const s=add(new THREE.SphereGeometry(.5,20,14),m,x,.3,z);s.scale.set(1,.6,1)};bean(29.4,22.3,'beanA');bean(31,22.4,'beanB');cyl(.4,.38,.36,'pillowA',12.7,0,19.2,{seg:24});add(new THREE.TorusGeometry(.33,.06,8,24),M.pillowA,12.7,.36,19.2).rotation.x=Math.PI/2;
B(1.3,.85,.7,'wood',34,0,21.2,{r:.03});B(1.2,.04,.6,'ppTable',34,.85,21.2,{cast:false,r:.01});
// plants
function plant(x,z,s=1){cyl(.26*s,.2*s,.42*s,'pot',x,0,z,{seg:16});cyl(.27*s,.27*s,.05*s,'pot',x,.42*s,z,{seg:16});cyl(.03*s,.04*s,.7*s,'wood',x,.42*s,z,{seg:6});const f=add(new THREE.IcosahedronGeometry(.42*s,1),M.leaf,x,1.35*s,z);f.scale.y=1.08;for(let i=0;i<4;i++){const l=add(new THREE.IcosahedronGeometry(rnd(.18,.25)*s,1),i%2?M.leaf2:M.leaf,x+rnd(-.3,.3)*s,(1.2+rnd(0,.4))*s,z+rnd(-.3,.3)*s)}}
[[7.3,.6,1.1],[.7,23.2,1.3],[16.4,23.2,1.1],[19.6,23.2,1.2],[35.4,23.2,1.1],[35.4,14.2,1.4],[35.4,.9,1.3]].forEach(([x,z,s])=>plant(x,z,s));
// pendant lamps + lights
const lights=[],LP=[[3.9,2.6],[24.2,19.6],[31,20.5]];
const addL=(x,y,z,k,c='#ffc98a',d=14)=>{const l=new THREE.PointLight(c,10,d,1.6);l.position.set(x,y,z);l.userData.k=k;scene.add(l);lights.push(l)};
LP.forEach(([x,z],i)=>{const y=i<1?2.55:2.7;cyl(.008,.008,WH+.6-y,'black',x,y+.2,z,{seg:4,cast:false});const sh=add(new THREE.SphereGeometry(.26,20,10,0,Math.PI*2,0,Math.PI/2),'black',x,y,z,{cast:false});sh.material=M.dark;
 add(new THREE.SphereGeometry(.1,12,8),M.bulb,x,y-.02,z,{cast:false});addL(x,y-.25,z,i===0?.6:1)});
STOOL.forEach(x=>{const y=2.25;cyl(.006,.006,WH+.6-y,'black',x,y+.2,3.2,{seg:4,cast:false});add(new THREE.SphereGeometry(.22,20,10,0,Math.PI*2,0,Math.PI/2),'brass',x,y,3.2,{cast:false});add(new THREE.SphereGeometry(.08,12,8),M.bulb,x,y-.02,3.2,{cast:false})});
addL(12.2,1.9,3.2,.9);addL(10.6,1.7,.8,.35,'#ffb36b',6);addL(9.1,1.55,21.8,.7);addL(2.1,1.3,21,.45,'#ffc98a',8);addL(6.6,2.6,17.4,.45);addL(3.2,2.4,15.5,.35);
deskLamps.forEach(([x,z])=>addL(x,1.15,z,.32,'#ffcf7a',7));
{const L0=lights.length-deskLamps.length;allSeats.forEach(s=>s.light=lights[L0+s.lampI])}
mat('bulbOff','#cfc4b0',{r:.6});let lampLvl=0;
// lighting
const hemi=new THREE.HemisphereLight('#fff','#444',1);scene.add(hemi);
const sun=new THREE.DirectionalLight('#fff',3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);const sc_=sun.shadow.camera;sc_.left=-28;sc_.right=28;sc_.top=28;sc_.bottom=-28;sc_.near=1;sc_.far=120;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;sun.shadow.radius=4;
sun.target.position.copy(target);scene.add(sun,sun.target);

const eyeM=new THREE.MeshStandardMaterial({color:'#000',emissive:'#9ff6ff',emissiveIntensity:2});
const blobT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(0,0,0,.45)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const blobM=new THREE.MeshBasicMaterial({map:blobT,transparent:true,depthWrite:false});

function makeBot(t,n){const c=makeChar((FAMILIES[n]||FAMILIES[0]).id,TC[t]);const sh=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),blobM);sh.rotation.x=-Math.PI/2;sh.position.y=.012;scene.add(sh);scene.add(c.g);return{g:c.g,head:c.head,arms:c.arms,eyes:c.eyes,feet:c.feet,tail:c.tail,float:c.float,sh}}

/* ---------- places ---------- */
const SP=[];const sp=(x,z,ry,access,o={})=>SP.push({x,z,ry,access,y:0,...o});
sp(9.8,1.15,Math.PI,[[16.6,1.6],[9.8,1.6]],{where:'茶水間'});sp(15,1.3,Math.PI,[[16.6,1.7],[15,1.7]],{where:'茶水間'});
STOOL.forEach(x=>sp(x,4.25,Math.PI,[[16.6,5.4],[x,5.4]],{y:.32,sit:1,where:'八卦吧台'}));
sp(2.75,3.1,Math.PI/2,[[16.6,5.4],[2.75,5.4]],{y:.05,sit:1,where:'閱讀角'});sp(5.2,1.75,0,[[16.6,5.4],[6.2,5.4],[6.2,2.6],[5.2,2.6]],{y:.05,sit:1,where:'閱讀角'});
[4.2,5.4,6.6,7.8,9].forEach((x,i)=>sp(x,21.45,Math.PI,[[16.6,19.6],[x,19.6]],{y:.05,sit:1,sofa:'L',si:i,where:'沙發'}));
[15.5,16.7,17.9].forEach((z,i)=>sp(2.35,z,Math.PI/2,[[16.6,19.6],[3.7,19.6],[3.7,z]],{y:.05,sit:1,sofa:'S',si:i,where:'沙發'}));
[15.5,16.7,17.9].forEach((z,i)=>sp(10.85,z,-Math.PI/2,[[16.6,z]],{y:.05,sit:1,sofa:'R',si:i,where:'沙發'}));sp(12.7,19.2,-Math.PI/2,[[16.6,19.2]],{y:.12,sit:1,where:'懶骨頭'});

sp(22.3,19.6,Math.PI/2,[[16.6,15],[22.3,15]],{where:'桌球'});sp(26.1,19.6,-Math.PI/2,[[16.6,15],[26.1,15]],{where:'桌球'});
sp(30,17.9,Math.PI,[[16.6,15],[30,15]],{where:'街機'});sp(31.3,17.9,Math.PI,[[16.6,15],[31.3,15]],{where:'街機'});
sp(29.4,22.2,Math.PI,[[16.6,15],[28.5,15],[28.5,21],[29.4,21]],{y:.1,sit:1,where:'懶骨頭'});sp(31,22.3,Math.PI,[[16.6,15],[32.2,15],[32.2,21],[31,21]],{y:.1,sit:1,where:'懶骨頭'});
sp(34,20.5,Math.PI,[[16.6,15],[34,15]],{where:'手足球'});sp(34,21.95,0,[[16.6,15],[35.3,15],[35.3,22.6],[34,22.6]],{where:'手足球'});
for(const s of [...SP,...allSeats]){const a=s.access[s.access.length-1];s.app={x:a[0],z:a[1]}}
// approach points in front of the seat (never through the furniture)
for(const s of SP){if(s.sofa==='R')s.app={x:9.85,z:s.z};if(s.where==='街機')s.app={x:s.x,z:18.95};if(s.where==='閱讀角'&&s.ry===Math.PI/2)s.app={x:3.75,z:s.z}}
/* ---------- navigation grid: characters walk around furniture, never through it ---------- */
const NC=.25,NW=Math.ceil(RW/NC),ND=Math.ceil(RD/NC),RAD=.3,blocked=new Uint8Array(NW*ND);
{const bx=new THREE.Box3();scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(!o.isMesh||o===fl||o.material?.isMeshBasicMaterial||!o.visible)return;bx.setFromObject(o);
  if(bx.min.y>1.0||bx.max.y<.12||bx.max.y-bx.min.y<.03)return;
  const x0=Math.max(0,Math.floor((bx.min.x-RAD)/NC)),x1=Math.min(NW-1,Math.floor((bx.max.x+RAD)/NC)),z0=Math.max(0,Math.floor((bx.min.z-RAD)/NC)),z1=Math.min(ND-1,Math.floor((bx.max.z+RAD)/NC));
  for(let i=x0;i<=x1;i++)for(let k=z0;k<=z1;k++)blocked[k*NW+i]=1});
 for(let i=0;i<NW;i++)for(let k=0;k<ND;k++){const x=(i+.5)*NC,z=(k+.5)*NC;if(x<RAD+.15||z<RAD+.15||x>RW-RAD||z>RD-RAD)blocked[k*NW+i]=1}}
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
 if(cells[0]!==S)return[{x:to.x,z:to.z}];
 let pts=cells.map(c=>({x:(c%NW+.5)*NC,z:(Math.floor(c/NW)+.5)*NC}));pts[0]={x:from.x,z:from.z};pts[pts.length-1]={x:to.x,z:to.z};
 const out=[pts[0]];let a=0;while(a<pts.length-1){let b=pts.length-1;while(b>a+1&&!clear(pts[a].x,pts[a].z,pts[b].x,pts[b].z))b--;out.push(pts[b]);a=b}
 return out.slice(1)}
window.__nav={blocked,NW,ND,NC,SP,seats:allSeats,navPath};

/* ---------- live bots (driven by real data) ---------- */
let now=0,convo=null,tc=0;
const bots=new Map();const list=()=>[...bots.values()];
function place(b,p){b.at=p;b.x=p.x;b.z=p.z;b.y=p.y||0;b.ry=p.ry;b.sit=!!p.sit}
const free=()=>SP.filter(s=>s.o==null);
function route(b,d){const atSpot=b.at&&Math.hypot(b.x-b.at.x,b.z-b.at.z)<.05&&!b.path.length;const start=atSpot?b.at.app:{x:b.x,z:b.z};
 return[...(atSpot?[start]:[]),...navPath(start,d.app),{x:d.x,z:d.z}]}
function go(b,d,mode){if(b.spot){b.spot.o=null;b.spot=null}if(convo&&(convo.a===b||convo.b===b))endConvo();b.path=route(b,d);b.dest=d;b.mode=mode;b.sit=false;b.y=0}
function pickSpot(){const f=free();if(!f.length)return null;const so=f.filter(s=>s.sofa);return so.length&&Math.random()<.45?pick(so):pick(f)}
function goSpot(b){const s=pickSpot();if(!s)return;go(b,s,'toSpot');s.o=b.id;b.spot=s}
function goSeat(b){go(b,b.seat,'toSeat')}
function say(b,text,dur){b.msg={text,until:now+dur};b.bub.textContent=text;b.bub.className='bub on'}
function shortName(d){return d.mine?`你的 ${TEAMS[d.team]}`:`${d.ownerName}的 ${TEAMS[d.team]}`}
function addBot(d){
 const b={id:d.id,team:d.team,d,path:[],mode:'rest',timer:rnd(2,8),msg:null,...makeBot(d.team,d.accessory,d.mine)};
 b.seat=seats[d.team][d.slot%5];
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
 for(const d of data){if(d.slot>4||!seats[d.team])continue;seen.add(d.id);let b=bots.get(d.id);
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
 for(const kind of['L','S','R']){const g=on.filter(b=>b.at.sofa===kind).sort((x,y)=>x.at.si-y.at.si);if(g.length<2)continue;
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
 for(const s of allSeats){s.screen.material=M.screenOff;s.used=false}
 for(const b of list()){const walk=b.path.length>0,g=b.g;let y=b.y;const typing=b.mode==='seat'&&b.d.state==='working';
 if(b.float){if(walk){const ph=(t*3.2+b.seat.x)%1,hop=Math.sin(ph*Math.PI);y+=hop*.32;const sq=ph<.12?1-(.12-ph)*2.2:ph>.88?1-(ph-.88)*2.2:1+hop*.12;g.scale.set(1/Math.sqrt(sq),sq,1/Math.sqrt(sq))}else{const w=Math.sin(t*2.4+b.seat.x);y+=.04+w*.02;g.scale.set(1-w*.03,1+w*.04,1-w*.03)}}else if(walk)y+=Math.abs(Math.sin(t*10+b.id.length))*.06;if(b.tail)b.tail.rotation.y=Math.sin(t*(walk?6:1.8)+b.seat.x)*.5;g.position.set(b.x,y,b.z);
 let ry=b.ry;if(convo&&(convo.a===b||convo.b===b)){const o=convo.a===b?convo.b:convo.a;let d=Math.atan2(o.x-b.x,o.z-b.z)-b.ry;d=Math.atan2(Math.sin(d),Math.cos(d));ry=b.ry+d*.4}g.rotation.y=ry;
 const ph=t*10+b.seat.x,sw=walk?Math.sin(ph)*.6:0,talking=b.msg!=null;
 if(typing){b.arms.forEach((a,i)=>a.rotation.x=-1.2+Math.sin(t*22+i*1.7)*.18);b.head.rotation.x=.12+Math.sin(t*2)*.03}
 else{b.arms[0].rotation.x=sw+(talking?-.5+Math.sin(t*6)*.3:0);b.arms[1].rotation.x=-sw;b.head.rotation.x=talking?Math.sin(t*8)*.05:0}
 b.head.rotation.z=b.d.state==='offline'&&!walk?.3:Math.sin(t*1.3+b.seat.x)*.04;
 b.feet.forEach((f,i)=>{f.visible=!b.sit;f.position.z=.03+(walk?(i?-1:1)*Math.sin(ph)*.12:0)});
 const bl=b.d.state==='offline'?true:((t+b.seat.x*.83)%4.2)<.13;b.eyes.forEach(e=>e.scale.y=bl?.1:1);
 b.sh.position.set(b.x,.012,b.z);
 if(b.mode==='seat'&&b.d.state==='working'){b.seat.screen.material=M.screenOn;b.seat.used=true}}
 for(const s of allSeats){s.light.intensity=s.used?lampLvl*11*.32:0;s.bulb.material=s.used?M.bulb:M.bulbOff}}

/* ---------- moods ---------- */
const MOODS={
day:{bg:'#d9cdb8',sky:['#8cb7e0','#f3e2c4'],bld:['#c9c2b4','#ab9f8e'],lit:0,sunDisk:'#fff3d0',sun:'#ffdca8',sunI:4.2,sunPos:[-9,13,-17],hemi:['#ffe9cc','#7a5434',.8],lamp:.35,bulb:.6,led:.5,scr:1.2,tv:.6,bloom:.18,exp:1},
dusk:{bg:'#1d1820',sky:['#3a3c7e','#ff9b66'],bld:['#4b3a56','#2e2440'],lit:.25,sunDisk:'#ffd08a',sun:'#ffa45e',sunI:3.6,sunPos:[-20,8,-16],hemi:['#ffcaa3','#3d271f',.6],lamp:1,bulb:1.6,led:1.4,scr:1.7,tv:1.2,bloom:.4,exp:1},
night:{bg:'#0b0f1d',sky:['#050816','#1b2650'],bld:['#121a33','#0b1124'],lit:.45,sunDisk:0,sun:'#7f9cff',sunI:.45,sunPos:[8,20,-14],hemi:['#4a5d9c','#1a1512',.5],lamp:1.3,bulb:2.4,led:2.2,scr:1.8,tv:1.6,bloom:.6,exp:1.05}};
const timeMood=()=>{const h=new Date().getHours();return h>=6&&h<16?'day':h>=16&&h<19?'dusk':'night'};let mood=timeMood(),pal='nordic';
setInterval(()=>{const m=timeMood();if(m!==mood){mood=m;applyMood()}},60000);
function applyPal(){const P=PAL[pal];for(const k in P)if(M[k])M[k].color.set(P[k]);floorMat.map=floorTex[pal];floorMat.color.set(pal==='studio'?'#ffffff':'#ffffff');floorMat.needsUpdate=true}
function applyMood(){const m=MOODS[mood];document.documentElement.style.setProperty('--stage',m.bg);renderer.setClearColor(m.bg);
 sun.color.set(m.sun);sun.intensity=m.sunI;sun.position.copy(target).add(new THREE.Vector3(...m.sunPos));
 hemi.color.set(m.hemi[0]);hemi.groundColor.set(m.hemi[1]);hemi.intensity=m.hemi[2]*(pal==='nordic'?1.1:1);
 lampLvl=m.lamp;lights.forEach(l=>{l.intensity=m.lamp*11*l.userData.k;l.visible=m.lamp>0});M.bulb.emissiveIntensity=m.bulb;LED.forEach(l=>l.emissiveIntensity=m.led*(pal==='nordic'?.6:1));
 M.screenOn.emissiveIntensity=m.scr;beamM.opacity=mood==='day'?.32:mood==='dusk'?.22:0;M.tvOn.emissiveIntensity=m.tv;M.arcScr.emissiveIntensity=M.arcScr2.emissiveIntensity=m.scr*.9;bloom.strength=m.bloom*(pal==='nordic'?.7:1)*(pix?.6:1);renderer.toneMappingExposure=m.exp;
 drawOutside(m);document.body.dataset.mood=mood}
function drawBoard(){const g=boardC.getContext('2d'),all=list();g.fillStyle='#f3efe6';g.fillRect(0,0,1024,512);g.fillStyle='#2a2d3a';g.font='700 54px "Noto Sans TC",sans-serif';g.fillText('派工看板',48,86);
 g.font='400 30px "Noto Sans TC",sans-serif';g.fillStyle='#6d6a62';g.fillText(`進行中 ${all.filter(b=>b.d.state==='working').length} 件`,700,86);
 TEAMS.forEach((n,t)=>{const y=140+t*88,c=all.filter(b=>b.team===t&&b.d.state==='working').length;g.fillStyle='#2a2d3a';g.font='700 34px "Noto Sans TC"';g.fillText(n,48,y+40);
  g.fillStyle='#e2dccf';g.fillRect(270,y+8,600,40);g.fillStyle=TC[t];g.fillRect(270,y+8,600*c/5,40);g.fillStyle='#2a2d3a';g.fillText(c+'/5',900,y+40)});boardT.needsUpdate=true}

/* ---------- views / overlay ---------- */
let view='iso',pix=false;
function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;const pr=pix?.5:Math.min(2,devicePixelRatio||1);renderer.setPixelRatio(pr);composer.setPixelRatio(pr);renderer.setSize(w,h);composer.setSize(w,h);renderer.domElement.style.imageRendering=pix?'pixelated':'auto';{const bw=Math.max(2,Math.round(w*pr)),bh=Math.max(2,Math.round(h*pr));nrmRT.setSize(bw,bh);pixelPass.uniforms.res.value.set(bw,bh);pixelPass.uniforms.on.value=pix?1:0;pixelPass.enabled=pix;pixelPass.uniforms.span.value=cam.far-cam.near}const a=w/h;let hh=view==='top'?15.8:14,hw=hh*a;const need=view==='top'?21:23;if(hw<need){hw=need;hh=hw/a}
 cam.left=-hw;cam.right=hw;cam.top=hh;cam.bottom=-hh;cam.updateProjectionMatrix()}
const ro=new ResizeObserver(resize);ro.observe(host);
function setView(v){view=v;cam.zoom=1;controls.target.copy(target);cam.position.copy(target).add(v==='top'?new THREE.Vector3(0,60,.01):ISO);cam.lookAt(target);resize();controls.update()}
const tags=TEAMS.map((n,p)=>{if(!seats[p])return null;const e=document.createElement('div');e.className='tag';e.style.background=TC[p];e.textContent=n+' 組';ov.append(e);return e});
const ZN=[['閱讀角',4,3.2],['茶水間・八卦吧台',12.2,5.6],['派工看板',18.2,1.4],['工作區',26,8],['休息區',6.6,14.6],['遊戲區',27,17.8],['入口',.9,8.4]].map(([n,x,z])=>{const e=document.createElement('div');e.className='zn';e.textContent=n;ov.append(e);return{e,x,z}});
const v3=new THREE.Vector3();
function proj(x,y,z){v3.set(x,y,z).project(cam);return[(v3.x+1)/2*host.clientWidth,(1-v3.y)/2*host.clientHeight]}
const mins=ms=>{const m=Math.floor(ms/60000);return m<1?'剛開始':m<60?m+' 分':Math.floor(m/60)+' 時 '+(m%60)+' 分'};
function overlay(){
 PODS.forEach(([cx,cz],p)=>{if(!tags[p])return;const [x,y]=proj(cx,0,cz);tags[p].style.transform=`translate(${x}px,${y}px) translate(-100%,-50%)`});
 ZN.forEach(z=>{const [x,y]=proj(z.x,.1,z.z);z.e.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`;z.e.style.opacity=view==='top'?1:0});
 for(const b of list()){const [x,y]=proj(b.x,b.y+(view==='top'?.6:1.68),b.z);
  if(b.msg)b.bub.style.transform=`translate(${x}px,${y-4}px) translate(-50%,-100%)`;
  const w=b.mode==='seat'&&b.d.state==='working';b.pr.style.display=w?'flex':'none';
  if(w){b.pr.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`;b.pr.lastChild.textContent=b.d.startedAt?mins(Date.now()-b.d.startedAt):''}
  const low=b.d.mine&&b.d.lowQuota&&!b.msg;b.lo.style.display=low?'block':'none';if(low)b.lo.style.transform=`translate(${x}px,${y-(w?14:0)}px) translate(-50%,-100%)`;
  if(!b.d.mine){const [nx,ny]=proj(b.x,b.y,b.z);b.nm.style.transform=`translate(${nx}px,${ny+4}px) translate(-50%,0)`}}}

/* ---------- loop ---------- */
applyPal();applyMood();setView('iso');drawBoard();
let last=performance.now(),acc=0;
renderer.setAnimationLoop(ts=>{const dt=Math.min(.05,(ts-last)/1000);last=ts;step(dt);animBots(ts/1000);controls.update();if(pix){const sh=scene.background;noNormal.forEach(o=>o.visible=false);const blobs=[];scene.traverse(o=>{if(o.material===blobM&&o.visible){blobs.push(o);o.visible=false}});scene.overrideMaterial=nrmMat;renderer.setRenderTarget(nrmRT);renderer.render(scene,cam);renderer.setRenderTarget(null);scene.overrideMaterial=null;noNormal.forEach(o=>o.visible=true);blobs.forEach(o=>o.visible=true)}composer.render();overlay();
 if((acc+=dt)>1){acc=0;drawBoard()}});
return{sync,setPix(v){pix=v==='on';resize();applyMood()},setMood(v){mood=v;applyMood()},setPal(v){pal=v;applyPal();applyMood()},setView,
 focus(id){const b=bots.get(id);if(!b)return;const off=cam.position.clone().sub(controls.target);controls.target.set(b.x,1,b.z);cam.position.copy(controls.target).add(off);cam.zoom=2.2;cam.updateProjectionMatrix();controls.update()}};
}
