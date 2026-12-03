// 角色造型：每個帳號（主人）選一種「族群」，同一個人的 4 個 AI 長相一樣、顏色不同。
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export const FAMILIES=[
 {id:'robot',name:'方頭機器人',desc:'螢幕臉、發光眼睛、頭上天線'},
 {id:'cat',name:'小貓',desc:'尖耳朵、白色口鼻、會擺的尾巴'},
 {id:'dog',name:'小狗',desc:'垂耳朵、黑鼻子、會搖的尾巴'},
 {id:'bear',name:'小熊',desc:'圓耳朵、大鼻子、圓滾滾'},
 {id:'slime',name:'果凍史萊姆',desc:'半透明 Q 彈身體、走路會一彈一彈'},
 {id:'penguin',name:'企鵝',desc:'白肚子、橘色嘴巴和腳、小翅膀'},
 {id:'mushroom',name:'蘑菇人',desc:'彩色菇傘配白點點'},
 {id:'bunny',name:'兔子',desc:'長耳朵、粉紅鼻子、毛球尾巴'},
];

const gc={};
const rb=(w,h,d,r=.04)=>gc[[w,h,d,r]]||(gc[[w,h,d,r]]=new RoundedBoxGeometry(w,h,d,3,Math.min(r,w/2-.001,h/2-.001,d/2-.001)));
const std=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:o.r??.55,metalness:o.m??0,...(o.x||{})});
const W=std('#f6f3ee',{r:.45}),BLACK=std('#17191f',{r:.35}),DARK=std('#2a2d35',{r:.5}),ORANGE=std('#f29a38',{r:.5}),PINK=std('#f4a6b8',{r:.6}),CREAM=std('#f3e6cf',{r:.6});
const GLOW=new THREE.MeshStandardMaterial({color:'#000',emissive:'#9ff6ff',emissiveIntensity:2});
const shade=(c,l)=>{const x=new THREE.Color(c),h={};x.getHSL(h);return new THREE.Color().setHSL(h.h,h.s,Math.min(1,Math.max(0,h.l+l)))};

export function makeChar(fam,color){
 const g=new THREE.Group(),C=std(color),CL=std(shade(color,.18)),CD=std(shade(color,-.14));
 const a=(geo,m,x,y,z,p=g)=>{const me=new THREE.Mesh(geo,m);me.position.set(x,y,z);me.castShadow=true;me.receiveShadow=true;p.add(me);return me};
 const S=(r,ws=16,hs=12)=>new THREE.SphereGeometry(r,ws,hs);
 const head=new THREE.Group();g.add(head);
 let arms=[],eyes=[],feet=[],tail=null,float=false;
 const dotEyes=(y,z,dx=.11,r=.055,p=head)=>{eyes=[-1,1].map(s=>a(S(r,10,8),BLACK,s*dx,y,z,p));eyes.forEach(e=>e.scale.z=.5)};
 const armPair=(x,y,geo,m,z=.02)=>{arms=[-1,1].map(s=>{const p=new THREE.Group();p.position.set(s*x,y,z);g.add(p);a(geo,m,0,-.12,0,p);return p})};
 const footPair=(x,m,geo=S(.09,10,8))=>{feet=[-1,1].map(s=>a(geo,m,s*x,.07,.03))};

 if(fam==='robot'){
  a(new THREE.CapsuleGeometry(.23,.3,6,14),C,0,.5,0);a(rb(.22,.16,.05,.02),W,0,.56,.215);footPair(.1,DARK);
  head.position.y=1.07;a(rb(.58,.44,.48,.15),W,0,0,0,head);a(rb(.47,.27,.06,.07),BLACK,0,0,.22,head);
  eyes=[-1,1].map(s=>a(new THREE.BoxGeometry(.07,.1,.02),GLOW,s*.1,.01,.255,head));
  [-1,1].forEach(s=>{const e=a(new THREE.CylinderGeometry(.07,.07,.06,14),C,s*.3,0,0,head);e.rotation.z=Math.PI/2});
  a(new THREE.CylinderGeometry(.015,.015,.2,6),DARK,0,.32,0,head);a(S(.06),new THREE.MeshStandardMaterial({color:'#000',emissive:color,emissiveIntensity:2.5}),0,.44,0,head);
  armPair(.29,.72,new THREE.CapsuleGeometry(.06,.18,4,8),C);
 }
 if(fam==='cat'){
  const b=a(S(.28,20,14),C,0,.45,0);b.scale.set(1,1.15,.95);a(S(.2,16,12),W,0,.43,.12).scale.set(1,1.1,.6);footPair(.12,W);
  head.position.y=1.0;const h=a(S(.34,22,16),C,0,0,0,head);h.scale.set(1.08,.92,.95);
  [-1,1].forEach(s=>{const e=a(new THREE.ConeGeometry(.11,.22,4),C,s*.2,.3,0,head);e.rotation.z=-s*.25;const i=a(new THREE.ConeGeometry(.06,.13,4),PINK,s*.2,.29,.04,head);i.rotation.z=-s*.25});
  a(S(.13,14,10),W,0,-.09,.25,head).scale.set(1.2,.75,.6);a(S(.035,8,6),PINK,0,-.03,.32,head);
  dotEyes(.05,.29,.13,.06);
  [-1,1].forEach(s=>[-.02,.02].forEach(dy=>{const w=a(new THREE.BoxGeometry(.18,.008,.008),DARK,s*.2,-.08+dy,.27,head);w.rotation.z=s*dy*6}));
  tail=new THREE.Group();tail.position.set(0,.3,-.25);g.add(tail);const t=a(new THREE.TorusGeometry(.2,.045,8,16,Math.PI*.9),C,0,.18,-.05,tail);t.rotation.y=Math.PI/2;
  armPair(.26,.62,new THREE.CapsuleGeometry(.06,.12,4,8),C);
 }
 if(fam==='dog'){
  const b=a(S(.29,20,14),C,0,.46,0);b.scale.set(1,1.12,.95);a(S(.19,16,12),W,0,.44,.14).scale.set(1,1.1,.55);footPair(.12,CL,S(.1,12,8));
  head.position.y=1.0;const h=a(S(.32,22,16),C,0,0,0,head);h.scale.set(1.05,.95,1);
  a(S(.16,16,12),W,0,-.08,.24,head).scale.set(1.1,.8,.9);a(S(.055,10,8),BLACK,0,-.03,.38,head).scale.set(1.3,.9,.8);
  a(new THREE.BoxGeometry(.06,.012,.01),DARK,0,-.15,.36,head);
  [-1,1].forEach(s=>{const e=a(S(.12,12,10),CD,s*.3,.02,-.02,head);e.scale.set(.45,1.35,.8);e.rotation.z=s*.35});
  a(S(.07,10,8),W,.12,.12,.27,head).scale.set(1,1,.4);
  dotEyes(.07,.28,.12,.05);
  tail=new THREE.Group();tail.position.set(0,.42,-.26);g.add(tail);const t=a(new THREE.CapsuleGeometry(.04,.16,4,8),C,0,.08,-.04,tail);t.rotation.x=-.7;
  armPair(.29,.63,new THREE.CapsuleGeometry(.065,.13,4,8),C);
 }
 if(fam==='bear'){
  const b=a(S(.3,20,14),C,0,.46,0);b.scale.set(1,1.1,.95);a(S(.19,16,12),CL,0,.44,.15).scale.set(1,1.1,.5);footPair(.13,CD,S(.11,12,8));
  head.position.y=1.0;a(S(.33,22,16),C,0,0,0,head);
  [-1,1].forEach(s=>{a(S(.11,14,10),C,s*.25,.24,0,head).scale.z=.6;a(S(.06,10,8),CL,s*.25,.24,.04,head).scale.z=.5});
  a(S(.13,14,10),CL,0,-.08,.27,head).scale.set(1.15,.85,.7);a(S(.045,10,8),BLACK,0,-.03,.36,head).scale.set(1.3,.9,.8);
  dotEyes(.06,.29,.12,.05);
  armPair(.3,.64,new THREE.CapsuleGeometry(.075,.14,4,8),C);
 }
 if(fam==='slime'){
  float=true;const JM=new THREE.MeshPhysicalMaterial({color,roughness:.15,transmission:.35,thickness:.6,transparent:true,opacity:.85,clearcoat:1});
  const b=a(S(.38,26,18),JM,0,.42,0);b.scale.set(1.1,.95,1.05);const top=a(new THREE.ConeGeometry(.2,.3,20),JM,0,.82,0);top.scale.set(1,1,1);
  a(S(.07,10,8),std('#ffffff',{r:.1,x:{transparent:true,opacity:.6}}),-.16,.6,.25);
  head.position.y=.5;eyes=[-1,1].map(s=>{const e=a(S(.085,14,10),W,s*.13,.04,.33,head);a(S(.045,10,8),BLACK,s*.13,.04,.4,head);return e});
  a(new THREE.TorusGeometry(.05,.015,6,12,Math.PI),DARK,0,-.07,.38,head).rotation.z=Math.PI;
  armPair(.4,.5,S(.08,10,8),JM);
 }
 if(fam==='penguin'){
  const b=a(S(.32,22,16),C,0,.55,0);b.scale.set(.95,1.4,.9);const bel=a(S(.26,20,14),W,0,.5,.1);bel.scale.set(.9,1.3,.75);
  footPair(.11,ORANGE,rb(.14,.05,.22,.025));
  head.position.y=1.08;a(S(.27,20,14),C,0,0,0,head);a(S(.2,16,12),W,0,-.03,.11,head).scale.set(1.1,.9,.8);
  const bk=a(new THREE.ConeGeometry(.06,.16,10),ORANGE,0,-.05,.3,head);bk.rotation.x=Math.PI/2;
  dotEyes(.06,.25,.1,.045);
  arms=[-1,1].map(s=>{const p=new THREE.Group();p.position.set(s*.29,.82,0);g.add(p);const f=a(S(.13,12,8),C,0,-.18,0,p);f.scale.set(.3,1.2,.7);return p});
 }
 if(fam==='mushroom'){
  a(new THREE.CapsuleGeometry(.2,.28,6,14),CREAM,0,.47,0);footPair(.1,DARK);
  head.position.y=1.0;a(new THREE.CylinderGeometry(.27,.29,.34,20),CREAM,0,-.12,0,head);
  const cap=a(S(.45,26,16,0,Math.PI*2,0,Math.PI/2),C,0,.02,0,head);cap.scale.set(1,.75,1);a(new THREE.CylinderGeometry(.45,.45,.03,26),CL,0,.02,0,head);
  [[0,.3,.1],[.25,.18,.25],[-.27,.16,.2],[.1,.2,-.33],[-.2,.22,-.25],[.33,.12,-.12]].forEach(([x,y,z])=>{const s=a(S(.065,10,8),W,x,y,z,head);s.scale.y=.5;s.lookAt(new THREE.Vector3(x*3,y*3+.3,z*3).add(head.position))});
  dotEyes(-.13,.29,.1,.045);a(S(.03,8,6),PINK,-.17,-.19,.23,head);a(S(.03,8,6),PINK,.17,-.19,.23,head);
  armPair(.24,.7,new THREE.CapsuleGeometry(.055,.16,4,8),CREAM);
 }
 if(fam==='bunny'){
  const b=a(S(.27,20,14),C,0,.44,0);b.scale.set(1,1.15,.95);a(S(.18,16,12),W,0,.42,.13).scale.set(1,1.1,.55);footPair(.11,W,S(.1,12,8));feet.forEach(f=>f.scale.set(1,.7,1.5));
  head.position.y=.95;a(S(.3,22,16),C,0,0,0,head).scale.set(1.05,.95,.98);
  [-1,1].forEach(s=>{const e=a(new THREE.CapsuleGeometry(.075,.36,6,12),C,s*.12,.42,-.02,head);e.rotation.z=-s*.14;e.scale.z=.6;const i=a(new THREE.CapsuleGeometry(.04,.28,4,8),PINK,s*.12,.42,.025,head);i.rotation.z=-s*.14;i.scale.z=.4});
  a(S(.12,14,10),W,0,-.09,.23,head).scale.set(1.2,.75,.6);a(S(.035,8,6),PINK,0,-.04,.3,head);
  dotEyes(.05,.27,.12,.055);[-1,1].forEach(s=>a(S(.045,8,6),PINK,s*.2,-.06,.22,head).scale.z=.4);
  tail=new THREE.Group();tail.position.set(0,.36,-.25);g.add(tail);a(S(.09,12,10),W,0,0,-.03,tail);
  armPair(.25,.6,new THREE.CapsuleGeometry(.055,.12,4,8),C);
 }
 return {g,head,arms,eyes,feet,tail,float};
}
