import * as T from './lib/three.js';
const $=s=>document.querySelector(s),clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);
const Q=new URLSearchParams(location.search),coarse=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
// ---------- text
const TX={ar:{top:'المنزل كامل',walk:'تجوّل',rooms:'الغرف',pick:'اختر غرفة',hTop:'اسحب للتدوير، وقرّب بإصبعين، واضغط على أي غرفة لدخولها',hTopD:'اسحب للتدوير، واستخدم العجلة للتقريب، واضغط على أي غرفة',hWalk:'اضغط على الأرض لتمشي إليها، واسحب الشاشة للالتفات',hWalkD:'اضغط على الأرض لتمشي إليها، واسحب للالتفات، أو استخدم الأسهم وWASD',stop:'إيقاف',yard:'الحوش',snd:'صوت الشرح',map:'الخريطة',close:'إغلاق',m:'م',lang:'EN',err:'تعذّر تحميل المنزل. حدّث الصفحة وحاول مرة ثانية.',gl:'هذا المتصفح لا يدعم العرض ثلاثي الأبعاد. جرّب Chrome أو Safari بإصدار حديث.'},
en:{top:'Whole house',walk:'Walk',rooms:'Rooms',pick:'Choose a room',hTop:'Drag to turn, pinch to zoom, tap a room to go in',hTopD:'Drag to turn, scroll to zoom, click a room to go in',hWalk:'Tap the floor to walk there, drag to look around',hWalkD:'Click the floor to walk there, drag to look, or use arrows and WASD',stop:'Stop',yard:'Yard',snd:'Narration',map:'Map',close:'Close',m:'m',lang:'ع',err:'The house could not load. Refresh the page to try again.',gl:'This browser cannot show 3D. Try a recent Chrome or Safari.'}};
let L='ar';const t=k=>TX[L][k];
const fail=k=>{$('#msg').textContent=t(k);$('#track').hidden=true};
// ---------- load
const sizes={'model.json':1066698,'house.json':175000,'light.jpg':2651481};const got={};
async function get(u){const r=await fetch(u);if(!r.ok)throw Error(u);const R=r.body.getReader(),p=[];for(;;){const{done,value}=await R.read();if(done)break;p.push(value);got[u]=(got[u]||0)+value.length;let a=0,b=0;for(const k in sizes){b+=sizes[k];a+=Math.min(sizes[k],got[k]||0)}$('#fill').style.width=a/b*92+'%'}return new Blob(p,{type:u.endsWith('.jpg')?'image/jpeg':'application/json'})}
const un64=async s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())};
let r;try{r=new T.WebGLRenderer({canvas:$('#gl'),antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:!!Q.get('test')})}catch(e){fail('gl');throw e}
r.outputColorSpace=T.LinearSRGBColorSpace;
$('#gl').addEventListener('webglcontextlost',e=>{e.preventDefault()});$('#gl').addEventListener('webglcontextrestored',()=>location.reload());
let HS,raw,lmImg;
try{const[m,h,l]=await Promise.all([get('model.json'),get('house.json'),get('light.jpg')]);HS=JSON.parse(await h.text());raw=await un64(JSON.parse(await m.text())[0].data);lmImg=new Image;lmImg.src=URL.createObjectURL(l);await lmImg.decode()}catch(e){fail('err');throw e}
// ---------- textures
const tex=(img,o={})=>{const x=new T.Texture(img);x.colorSpace=T.NoColorSpace;x.flipY=o.flip!==false;x.wrapS=x.wrapT=T.RepeatWrapping;x.magFilter=T.LinearFilter;x.minFilter=o.mip===false?T.LinearFilter:T.LinearMipmapLinearFilter;x.generateMipmaps=o.mip!==false;x.anisotropy=o.mip===false?1:Math.min(coarse?4:8,r.capabilities.getMaxAnisotropy());x.needsUpdate=true;return x};
let lmSrc=lmImg;if(r.capabilities.maxTextureSize<4096){lmSrc=document.createElement('canvas');lmSrc.width=lmSrc.height=2048;lmSrc.getContext('2d').drawImage(lmImg,0,0,2048,2048)}
const light=tex(lmSrc,{flip:false,mip:false}),TT={};
await Promise.all([...new Set(Object.values(HS.mats).map(m=>m.tex))].map(async n=>{const i=new Image;i.src=`tex/${n}.jpg`;await i.decode();TT[n]=tex(i)}));
// ---------- materials: lighting and shadows are pre-computed for the whole house and stored in light.jpg
const cubeRT=new T.WebGLCubeRenderTarget(coarse?128:256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),dummyC=new T.WebGLCubeRenderTarget(4),refl=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),dummyR=new T.WebGLRenderTarget(4,4);
const U={cube:{value:cubeRT.texture},refl:{value:refl.texture},lm:{value:light},res:{value:new T.Vector2},lin:{value:0},spec:{value:1},flr:{value:0},clipZ:{value:-99},ex:{value:.42}};
const OUT=`uniform float lin,ex;vec4 fin(vec3 c){if(lin>.5)return vec4(min(c,vec3(20.)),1.);c*=ex*.62;c=clamp((c*(c*2.51+.03))/(c*(c*2.43+.59)+.14),0.,1.);c=pow(c,vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)/200.;return vec4(c,1.);}`;
const VS=`attribute vec2 luv;varying vec2 u,l;varying vec3 n,w;void main(){u=uv;l=luv;n=normal;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const FS=`precision highp float;uniform sampler2D map,lm,refl;uniform samplerCube cube;uniform vec3 tint;uniform vec2 res;uniform float gloss,rough,metal,emit,spec,flr,isFloor,clipZ;varying vec2 u,l;varying vec3 n,w;${OUT}
void main(){if(w.z<clipZ)discard;vec3 a=pow(texture2D(map,u).rgb,vec3(2.2))*tint;if(emit>0.){gl_FragColor=fin(a*emit);return;}
vec3 N=normalize(n),V=normalize(cameraPosition-w);if(dot(N,V)<0.)N=-N;vec3 L=pow(texture2D(lm,l).rgb,vec3(2.2))*12.,c=a*L;
if(gloss>0.&&spec>.5){float nv=clamp(dot(N,V),0.,1.),F=.04+.96*pow(1.-nv,5.);vec3 e;
if(isFloor>.5&&N.z>.9){if(flr>.5){vec2 s=gl_FragCoord.xy/res;s.y=1.-s.y;float d=1.+rough*6.;e=textureLod(refl,s,d).rgb*.6+textureLod(refl,s,d*.5).rgb*.4;F=min(F*1.3+.02,.55);}else{e=c;F=0.;}}
else{vec3 R=reflect(-V,N);e=textureLod(cube,R,rough*6.).rgb;F=min(F,.5);}
if(metal>.5)c=a*(e*.8+L*.22);else c=mix(c,e,F*gloss);}
gl_FragColor=fin(c);}`;
const matC={};function material(m,two,g){const k=m+two+(g=='floor');if(matC[k])return matC[k];const q=HS.mats[m];return matC[k]=new T.ShaderMaterial({vertexShader:VS,fragmentShader:FS,side:two?T.DoubleSide:T.FrontSide,uniforms:{...U,map:{value:TT[q.tex]},tint:{value:new T.Vector3(...q.tint)},gloss:{value:q.gloss},rough:{value:q.rough},metal:{value:q.metal},emit:{value:q.emit||(m=='cut'?.6:0)},isFloor:{value:g=='floor'?1:0}}})}
// ---------- geometry
const scene=new T.Scene;scene.matrixWorldAutoUpdate=false;const ME=[];{let o=0;const plane=n=>{const a=new Int16Array(n);let p=0;for(let i=0;i<n;i++){p=(p+(raw[o+i]|raw[o+n+i]<<8))<<16>>16;a[i]=p}o+=2*n;return a};
for(const m of HS.meshes){const v=m.v,P=new Float32Array(v*3),N=new Int8Array(v*4),A=new Float32Array(v*2),B=new Float32Array(v*2);
 for(let j=0;j<3;j++){const a=plane(v);for(let i=0;i<v;i++)P[i*3+j]=m.lo[j]+(a[i]+32768)/65535*m.sc[j]}
 for(let j=0;j<3;j++){const a=plane(v);for(let i=0;i<v;i++)N[i*4+j]=a[i]}
 for(let j=0;j<2;j++){const a=plane(v);for(let i=0;i<v;i++)A[i*2+j]=m.ulo[j]+(a[i]+32768)/65535*m.us[j]}
 for(let j=0;j<2;j++){const a=plane(v);for(let i=0;i<v;i++)B[i*2+j]=(a[i]+32768)/65535}
 const I=new Uint16Array(m.i),a=plane(m.i);for(let i=0;i<m.i;i++)I[i]=a[i]+32768;
 const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,4,true));g.setAttribute('uv',new T.BufferAttribute(A,2));g.setAttribute('luv',new T.BufferAttribute(B,2));g.setIndex(new T.BufferAttribute(I,1));g.computeBoundingSphere();
 const q=new T.Mesh(g,material(m.m,m.two,m.g));q.userData.g=m.g;q.userData.m=m.m;q.matrixAutoUpdate=false;scene.add(q);ME.push(q)}raw=null}
const sky=new T.Mesh(new T.SphereGeometry(300,24,12),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{lin:U.lin,ex:U.ex},vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,fragmentShader:`varying vec3 d;${OUT}void main(){vec3 k=normalize(d);gl_FragColor=fin(mix(vec3(2.6,2.15,1.65),vec3(.75,1.15,1.9),pow(clamp(k.z,0.,1.),.45)));}`}));sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky);
// ---------- plan data. World: x along the plan, y = -(plan y), z up
const RM=HS.rooms,G=HS.grid,bits=await un64(G.d),byId=Object.fromEntries(RM.map((q,i)=>[q.id,i]));
const free=(x,y)=>{const i=Math.floor((x-G.x)/G.c),j=Math.floor((-y-G.y)/G.c);if(i<0||j<0||i>=G.w||j>=G.h)return false;const k=j*G.w+i;return bits[k>>3]>>(k&7)&1};
const X=p=>(p-752)/44.4,Z=p=>(p-62)/44.4;
const ground=(x,y)=>{const v=-y;if(x<=X(2051))return x>=X(751)&&v>=0&&v<=Z(1367)?0:-1.05;if(v>=Z(458)&&v<=Z(658)){let h=-1.05;HS.steps.forEach((s,i)=>{if(x<=s)h=-1.05+.15*(i+1)});return h}if(v>=Z(660)&&v<=Z(702)&&x<X(2255))return-1.05*Math.max(0,(x-X(2060))/(X(2255)-X(2060)));return x<=X(2060)?0:-1.05};
const roomAt=(x,y)=>{const v=-y;return RM.findIndex(q=>x>=q.r[0]-.1&&x<=q.r[2]+.1&&v>=q.r[1]-.1&&v<=q.r[3]+.1)};
const zoneAt=(x,y)=>{const v=-y;let b=0,d=1e9;RM.forEach((q,i)=>{const e=Math.hypot(Math.max(q.r[0]-x,0,x-q.r[2]),Math.max(q.r[1]-v,0,v-q.r[3]));if(e<d){d=e;b=i}});return d>.6?-1:b};
let PV=null;try{const q=await fetch('visible.json');if(q.ok)PV=await q.json()}catch{}
// ---------- cameras and quality
const cam=new T.PerspectiveCamera(60,1,.06,500);cam.up.set(0,0,1);const mc=new T.PerspectiveCamera;mc.matrixAutoUpdate=mc.matrixWorldAutoUpdate=false;
const cc=new T.CubeCamera(.1,450,cubeRT);cc.coordinateSystem=r.coordinateSystem;cc.updateCoordinateSystem();
const hfOK=!!r.getContext().getExtension('EXT_color_buffer_float')||!!r.getContext().getExtension('EXT_color_buffer_half_float');
const TIERS=[{dpr:1,refl:0},{dpr:1.25,refl:.3},{dpr:1.6,refl:.4},{dpr:2,refl:.5}];let tier=Q.has('q')?+Q.get('q'):coarse?2:3,W=1,H=1,dirty=2;if(!hfOK)tier=0;
function resize(){const w0=W,h0=H;W=innerWidth;H=innerHeight;const q=TIERS[tier];r.setPixelRatio(Math.min(devicePixelRatio||1,q.dpr));r.setSize(W,H,false);r.getDrawingBufferSize(U.res.value);if(q.refl)refl.setSize(Math.max(4,U.res.value.x*q.refl|0),Math.max(4,U.res.value.y*q.refl|0));cam.aspect=W/H;if(booted&&mode=='top'&&!fly&&(w0!=W||Math.abs(h0-H)>120))O.d=fitD();dirty=2;if(booted)wake()}
addEventListener('resize',resize);
let booted=false,mode='top',fly=null,probeQ=[],probeAt=-2;
const show=(z,all)=>{const s=z>=0&&PV&&!all?PV[z]:null;if(s){for(const m of ME)m.visible=false;for(const i of s)ME[i].visible=true}else for(const m of ME)m.visible=true;if(roofOff)for(const m of ME)if(m.userData.g=='roof')m.visible=false};let roofOff=true;
function probe(p,z){cc.position.set(p[0],p[1],p[2]);cc.updateMatrixWorld(true);probeQ=[0,1,2,3,4,5];probeAt=z}
function probeStep(n){if(!hfOK){probeQ=[];return}const mv=MK.visible;MK.visible=false;U.lin.value=1;U.spec.value=0;U.cube.value=dummyC.texture;U.refl.value=dummyR.texture;const ro=roofOff;roofOff=false;show(probeAt);while(n--&&probeQ.length){const f=probeQ.shift();cubeRT.texture.generateMipmaps=!probeQ.length;r.setRenderTarget(cubeRT,f);r.render(scene,cc.children[f])}cubeRT.texture.generateMipmaps=true;r.setRenderTarget(null);MK.visible=mv;roofOff=ro;U.lin.value=0;U.spec.value=1;U.cube.value=cubeRT.texture;U.refl.value=refl.texture;dirty=2}
const FL=new T.Matrix4().makeScale(1,-1,1),MZ=new T.Matrix4().makeScale(1,1,-1);
function draw(){if(probeQ.length)probeStep(mode=='top'||fly?6:1);
 cam.updateProjectionMatrix();cam.updateMatrixWorld();const p=cam.position,z=mode=='walk'&&!fly?zoneAt(p.x,p.y):-1;roofOff=mode=='top'||!!fly&&p.z>3.5;show(z);
 const rf=TIERS[tier].refl&&mode=='walk'&&!roofOff&&p.z>0;U.flr.value=rf?1:0;
 if(rf){ // floor reflection: draw the room mirrored under z=0
  U.lin.value=1;U.spec.value=0;U.refl.value=dummyR.texture;U.clipZ.value=.004;mc.projectionMatrix.multiplyMatrices(FL,cam.projectionMatrix);mc.projectionMatrixInverse.copy(mc.projectionMatrix).invert();mc.matrixWorld.multiplyMatrices(MZ,cam.matrixWorld);mc.matrixWorldInverse.copy(mc.matrixWorld).invert();
  const hid=[];if(MK.visible){MK.visible=false;hid.push(MK)}for(const m of ME)if(m.visible&&m.userData.g=='floor'){m.visible=false;hid.push(m)}r.setRenderTarget(refl);r.clear();r.render(scene,mc);r.setRenderTarget(null);for(const m of hid)m.visible=true;U.lin.value=0;U.spec.value=1;U.refl.value=refl.texture;U.clipZ.value=-99}
 r.render(scene,cam)}
// ---------- overview
const O={x:X(1400),y:-Z(715),z:0,az:-.95,el:.95,d:40},HB={x0:X(751),x1:X(2260),y0:-Z(1367),y1:0};
// frame the whole house between the top bar and the bottom button
const fv=new T.Vector3;function fitD(){O.x=X(1430);O.y=-Z(715);O.d=50;const top=1-150/H,bot=-1+190/H;for(let n=0;n<14;n++){orbit();cam.updateProjectionMatrix();cam.updateMatrixWorld();let a=9,b=-9,c=9,d=-9;for(const[p,q]of[[751,284],[1619,62],[2060,62],[2060,1367],[1873,1367],[751,1107],[2260,580]]){fv.set(X(p),-Z(q),1.5).project(cam);a=Math.min(a,fv.x);b=Math.max(b,fv.x);c=Math.min(c,fv.y);d=Math.max(d,fv.y)}
 const th=Math.tan(cam.fov*Math.PI/360)*O.d,rx=(a+b)/2*th*W/H,uy=((c+d)/2-(top+bot)/2)*th/Math.sin(O.el),C=Math.cos(O.az),S=Math.sin(O.az);O.x+=-S*rx-C*uy;O.y+=C*rx-S*uy;O.d=clamp(O.d*Math.max((b-a)/1.9,(d-c)/(top-bot)),20,90)}return O.d}
function orbit(){const c=Math.cos(O.el);cam.fov=45;cam.near=Math.max(.5,O.d*.12);cam.position.set(O.x+Math.cos(O.az)*c*O.d,O.y+Math.sin(O.az)*c*O.d,O.z+Math.sin(O.el)*O.d);cam.lookAt(O.x,O.y,O.z)}
// ---------- first person
const EYE=1.6,me={x:0,y:0,z:EYE,yaw:0,pit:0,vx:0,vy:0,ly:0,lp:0};const walkFov=()=>W<H?78:66;
function look(){cam.near=.06;cam.fov=walkFov();cam.position.set(me.x,me.y,me.z);const c=Math.cos(me.pit);cam.lookAt(me.x+Math.cos(me.yaw)*c,me.y+Math.sin(me.yaw)*c,me.z+Math.sin(me.pit))}
function place(i){const q=RM[i];me.x=q.e[0];me.y=-q.e[1];me.z=ground(me.x,me.y)+EYE;me.yaw=Math.atan2(-q.l[1]-me.y,q.l[0]-me.x);me.pit=-.12;me.vx=me.vy=me.ly=me.lp=0}
function step(dt){const k={x:joy.x,y:joy.y};if(K.ArrowUp||K.KeyW)k.y+=1;if(K.ArrowDown||K.KeyS)k.y-=1;if(K.KeyD)k.x+=1;if(K.KeyA)k.x-=1;if(K.ArrowLeft)me.yaw+=1.7*dt;if(K.ArrowRight)me.yaw-=1.7*dt;
 const l=Math.hypot(k.x,k.y);if(l>1){k.x/=l;k.y/=l}if(nav&&(l||K.ArrowLeft||K.ArrowRight))stopNav();const sp=(K.ShiftLeft||K.ShiftRight)?3.4:2.1,c=Math.cos(me.yaw),s=Math.sin(me.yaw),a=1-Math.exp(-dt*(nav?6:9));let tx=(c*k.y+s*k.x)*sp,ty=(s*k.y-c*k.x)*sp;if(nav)[tx,ty]=follow(dt);if(goal){const er=turn(goal.a-me.yaw);if(l||nav||Math.abs(er)<.01||K.ArrowLeft||K.ArrowRight)goal=null;else{goal.w=lerp(goal.w,clamp(er*3,-2.3,2.3),1-Math.exp(-dt*7));me.yaw+=goal.w*dt}}me.vx=lerp(me.vx,tx,a);me.vy=lerp(me.vy,ty,a);
 me.yaw+=me.ly*dt;me.pit=clamp(me.pit+me.lp*dt,-1.25,1.2);const dk=Math.exp(-dt*9);me.ly*=dk;me.lp*=dk;if(Math.abs(me.ly)+Math.abs(me.lp)<.01)me.ly=me.lp=0;
 let dx=me.vx*dt,dy=me.vy*dt;const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.03));dx/=n;dy/=n;
 for(let i=0;i<n;i++){if(free(me.x+dx,me.y+dy)){me.x+=dx;me.y+=dy;continue}const fx=free(me.x+dx,me.y),fy=free(me.x,me.y+dy);if(fx&&(!fy||Math.abs(dx)>=Math.abs(dy)))me.x+=dx;else if(fy)me.y+=dy;else{ // slide round corners
   const m=Math.hypot(dx,dy);let ok=0;if(m>1e-5)for(const q of[.6,-.6,1.1,-1.1]){const ax=(dx*Math.cos(q)-dy*Math.sin(q))*.7,ay=(dx*Math.sin(q)+dy*Math.cos(q))*.7;if(free(me.x+ax,me.y+ay)){me.x+=ax;me.y+=ay;ok=1;break}}if(!ok)break}}
 if(Math.hypot(me.vx,me.vy)<.01&&!l)me.vx=me.vy=0;const gz=ground(me.x,me.y)+EYE;me.z=lerp(me.z,gz,1-Math.exp(-dt*11));if(Math.abs(me.z-gz)<.002)me.z=gz;
 return !!(nav||goal||l||me.vx||me.vy||me.ly||me.lp||K.ArrowLeft||K.ArrowRight||me.z!=gz)}
// ---------- tap to walk
// Clearance map: distance from every walkable cell to the nearest wall or furniture (units of 1/3 cell).
const CL=new Uint8Array(G.w*G.h);{const w=G.w,h=G.h,B=(k)=>bits[k>>3]>>(k&7)&1;for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){const k=j*w+i;if(B(k))CL[k]=Math.min(248,CL[k-1]+3,CL[k-w]+3,CL[k-w-1]+4,CL[k-w+1]+4)}for(let j=h-2;j>0;j--)for(let i=w-2;i>0;i--){const k=j*w+i;if(CL[k])CL[k]=Math.min(CL[k],CL[k+1]+3,CL[k+w]+3,CL[k+w+1]+4,CL[k+w-1]+4)}}
const clear=(x,y)=>{const i=Math.floor((x-G.x)/G.c),j=Math.floor((-y-G.y)/G.c);return i<0||j<0||i>=G.w||j>=G.h?0:CL[j*G.w+i]*G.c/3};
// Navigation grid, two collision cells wide, searched with A*. Cells close to walls cost more, so routes pass through the middle of doorways.
const NW=G.w>>1,NH=G.h>>1,NC=G.c*2,nG=new Float32Array(NW*NH),nP=new Int32Array(NW*NH),nS=new Uint32Array(NW*NH);let stamp=0;
const nX=k=>G.x+(k%NW+.5)*NC,nY=k=>-(G.y+((k/NW|0)+.5)*NC),nFree=k=>CL[((k/NW|0)*2+1)*G.w+(k%NW)*2+1]>0;
const los=(x0,y0,x1,y1)=>{const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/.015));let m=9;for(let i=0;i<=n;i++){const c=clear(lerp(x0,x1,i/n),lerp(y0,y1,i/n));if(!c)return 0;if(c<m)m=c}return m};
function near(x,y){const i0=Math.floor((x-G.x)/NC),j0=Math.floor((-y-G.y)/NC);let b=-1,bd=1e9;for(let j=j0-4;j<=j0+4;j++)for(let i=i0-4;i<=i0+4;i++){if(i<1||j<1||i>=NW-1||j>=NH-1)continue;const k=j*NW+i;if(!nFree(k))continue;const d=Math.hypot(nX(k)-x,nY(k)-y);if(d<bd&&los(x,y,nX(k),nY(k))){bd=d;b=k}}return b}
function route(x0,y0,x1,y1){const a=near(x0,y0),z=near(x1,y1);if(a<0||z<0)return null;stamp++;const zi=z%NW,zj=z/NW|0,H=[],HF=[],hz=k=>{const x=Math.abs(k%NW-zi),y=Math.abs((k/NW|0)-zj);return Math.max(x,y)+.4142*Math.min(x,y)};
 const push=(k,f)=>{let i=H.length;while(i){const p=i-1>>1;if(HF[p]<=f)break;H[i]=H[p];HF[i]=HF[p];i=p}H[i]=k;HF[i]=f},pop=()=>{const t=H[0],k=H.pop(),f=HF.pop(),n=H.length;if(n){let i=0;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&HF[c+1]<HF[c])c++;if(HF[c]>=f)break;H[i]=H[c];HF[i]=HF[c];i=c}H[i]=k;HF[i]=f}return t};
 nG[a]=0;nP[a]=-1;nS[a]=stamp;push(a,hz(a));let ok=false;while(H.length){const f=HF[0],k=pop();if(k==z){ok=true;break}if(f>nG[k]+hz(k)+1e-3)continue;const i=k%NW,j=k/NW|0;for(let dj=-1;dj<2;dj++)for(let di=-1;di<2;di++){if(!di&&!dj)continue;if(i+di<1||j+dj<1||i+di>=NW-1||j+dj>=NH-1)continue;const n=k+dj*NW+di;if(!nFree(n)||di&&dj&&!(nFree(k+di)&&nFree(k+dj*NW)))continue;const q=Math.max(0,1-CL[(j+dj)*2*G.w+G.w+(i+di)*2+1]*G.c/3/.35),g=nG[k]+(di&&dj?1.4142:1)*(1+4*q*q);if(nS[n]!=stamp||g<nG[n]-1e-4){nS[n]=stamp;nG[n]=g;nP[n]=k;push(n,g+hz(n))}}}
 if(!ok)return null;const p=[[x1,y1]];for(let k=z;k>=0;k=nP[k])p.push([nX(k),nY(k)]);p.push([x0,y0]);p.reverse();
 // straighten: skip points while the direct line keeps as much clearance as the searched route
 const o=[p[0]];for(let i=0;i<p.length-1;){let best=i+1,m=9;for(let j=i+1;j<p.length;j++){m=Math.min(m,clear(...p[j]));const c=los(...p[i],...p[j]);if(!c&&j>i+25)break;if(c&&(c>=.16||c>=m))best=j}o.push(p[best]);i=best}
 const s=[0];for(let i=1;i<o.length;i++)s.push(s[i-1]+Math.hypot(o[i][0]-o[i-1][0],o[i][1]-o[i-1][1]));return{p:o,s,len:s.at(-1)}}
let nav=null,goal=null;const along=(q,d)=>{d=clamp(d,0,q.len);let i=1;while(i<q.p.length-1&&q.s[i]<d)i++;const t=(d-q.s[i-1])/Math.max(1e-6,q.s[i]-q.s[i-1]);return[lerp(q.p[i-1][0],q.p[i][0],t),lerp(q.p[i-1][1],q.p[i][1],t)]},turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Steers along the route. The result goes through the same collision step as the joystick.
function follow(dt){const n=nav,q=n.q;for(let i=0;i<14;i++){const a=along(q,n.at),b=along(q,n.at+.04);if(n.at<q.len&&Math.hypot(b[0]-me.x,b[1]-me.y)<=Math.hypot(a[0]-me.x,a[1]-me.y))n.at+=.04;else break}
 const e=q.p.at(-1),rem=Math.max(q.len-n.at,Math.hypot(e[0]-me.x,e[1]-me.y));if(rem<.06){if(!n.free&&n.end!==null)goal={a:n.end,w:n.w};stopNav(true);return[0,0]}
 n.t+=dt;if(n.at>n.best+.04){n.best=n.at;n.t=0}else if(n.t>1){const r2=!n.re&&route(me.x,me.y,e[0],e[1]);if(!r2){stopNav(rem<.4);return[0,0]}Object.assign(n,{q:r2,at:0,best:0,t:0,re:1});return[0,0]}
 let g;for(const d of[.45,.25,.1]){g=along(q,n.at+d);if(los(me.x,me.y,g[0],g[1]))break}let v=Math.min(n.v,Math.sqrt(4*rem)*.9+.12);
 if(!n.free){let w=null;if(n.end!==null&&rem<1.1)w=n.end;else if(q.len>1.1&&rem>.5){const h=along(q,n.at+1.3);w=Math.atan2(h[1]-me.y,h[0]-me.x)}const er=w===null?0:turn(w-me.yaw);n.w=lerp(n.w,clamp(er*3,-2.3,2.3),1-Math.exp(-dt*7));me.yaw+=n.w*dt;me.pit+=(-.13-me.pit)*(1-Math.exp(-dt*1.2));if(rem>1.1)v*=1-.7*Math.min(1,Math.abs(er)/1.5)}
 const dx=g[0]-me.x,dy=g[1]-me.y,l=Math.hypot(dx,dy)||1;return[dx/l*v,dy/l*v]}
function stopNav(done){if(!nav)return;nav=null;mark.t1=performance.now();if(!done)mark.quick=true;$('#stop').hidden=true;if(mode=='walk'&&cur>=0&&RM[cur].v&&!said.has(RM[cur].v))say(cur);rebase()}
const exact=(x,y)=>RM.findIndex(q=>x>=q.r[0]&&x<=q.r[2]&&-y>=q.r[1]&&-y<=q.r[3]);
// Best standing point near a spot: same room, same level, not squeezed against anything.
function stand(x,y,z,rad){const rm=exact(x,y);let b=null,bs=1e9;for(let j=-rad;j<=rad;j+=.06)for(let i=-rad;i<=rad;i+=.06){const d=Math.hypot(i,j);if(d>rad)continue;const px=x+i,py=y+j,c=clear(px,py);if(!c||rm>=0&&exact(px,py)!=rm||Math.abs(ground(px,py)-z)>.32)continue;const s=d+Math.max(0,.22-c)*3+.06*Math.hypot(px-me.x,py-me.y);if(s<bs){bs=s;b=[px,py]}}return b}
const ray=new T.Raycaster,nd=new T.Vector2,soft=/^(leaf2?|trunk|glow2?|sheer)$/;
function tapFloor(x,y){cam.updateMatrixWorld();show(zoneAt(me.x,me.y));ray.setFromCamera(nd.set(x/W*2-1,1-y/H*2),cam);const h=ray.intersectObjects(ME.filter(m=>m.visible&&!soft.test(m.userData.m)),false)[0];if(!h||h.distance>45)return no(x,y);
 const N=h.face.normal,px=h.point.x+N.x*.12,py=h.point.y+N.y*.12,gz=ground(px,py),up=h.point.z-gz,g=h.object.userData.g;let to=null;
 if(up<.12&&up>-.12)to=stand(px,py,gz,.7);else if(up>0&&(g=='furn'&&up<1.5))to=stand(px,py,gz,1.5);else if(up>0&&up<.35)to=stand(px,py,gz,.7); // furniture or skirting: stop beside it
 if(!to||!walkTo(to))no(x,y)}
function walkTo(to){const q=route(me.x,me.y,to[0],to[1]);if(!q)return false;if(q.len<.12)return true;
 const a=exact(me.x,me.y),b=exact(to[0],to[1]);let end=null;if(b>=0&&b!=a)end=openView(to,q,RM[b]);
 me.ly=me.lp=0;nav={q,at:0,best:0,t:0,w:0,room:b,end,free:false,v:clamp(1.9+q.len*.09,2,3.3)};mark.x=to[0];mark.y=to[1];mark.t0=performance.now();mark.t1=0;mark.quick=false;$('#stop').hidden=false;hideHint();rebase();dirty=2;wake();return true}
// On entering another room, finish facing its open side instead of a nearby wall.
function openView(to,q,r){const e=along(q,q.len-.8),h=Math.atan2(to[1]-e[1],to[0]-e[0]),lk=Math.atan2(-r.l[1]-to[1],r.l[0]-to[0]);const ri=RM.indexOf(r),far=Math.hypot(r.l[0]-to[0],-r.l[1]-to[1])>1.6;let b=h,bs=-9;for(let i=0;i<24;i++){const a=h+i*Math.PI/12,c=Math.cos(a),s=Math.sin(a);let d=.2;let f=5;while(d<5&&exact(to[0]+c*d,to[1]+s*d)==ri){if(f==5&&!free(to[0]+c*d,to[1]+s*d))f=d;d+=.1}const v=.45*d+.3*Math.min(f,d+2)+(far?1.4*Math.cos(a-lk):0)-.7*Math.abs(turn(a-h));if(v>bs){bs=v;b=a}}return b}
const nope=$('#no');function no(x,y){nope.style.left=x+'px';nope.style.top=y+'px';nope.hidden=false;nope.getAnimations().forEach(a=>a.cancel());nope.animate([{opacity:0,transform:'translate(-50%,-50%) scale(1.35)'},{opacity:.95,transform:'translate(-50%,-50%) scale(1)',offset:.2},{opacity:.95,transform:'translate(-50%,-50%) scale(1)',offset:.6},{opacity:0,transform:'translate(-50%,-50%) scale(.8)'}],{duration:800,easing:'ease-out'}).onfinish=()=>nope.hidden=true}
// destination marker, drawn on the floor
const mark={x:0,y:0,t0:0,t1:1,quick:false},MK=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{a:{value:0},t:{value:0}},vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 v;uniform float a,t;void main(){float r=length(v),w=fwidth(r)*1.2;float ring=smoothstep(.035+w,.035,abs(r-.52)),halo=smoothstep(.075+w,.075,abs(r-.52)),dot_=smoothstep(.1+w,.1,r),dh=smoothstep(.145+w,.145,r);float p=fract(t*.8),wave=smoothstep(.02+w,.02,abs(r-(.52+p*.42)))*(1.-p)*.6;float on=max(max(ring,dot_),wave),bg=max(halo,dh);vec3 c=mix(vec3(1.),vec3(.776,.184,.114),on);gl_FragColor=vec4(c,max(on,bg*.85)*a);}`}));MK.visible=false;scene.add(MK);
function markStep(now){const i=clamp((now-mark.t0)/180,0,1),o=mark.t1?1-clamp((now-mark.t1)/(mark.quick?160:380),0,1):1,a=mark.t0?i*o:0;MK.visible=a>0&&mode=='walk';if(!MK.visible)return false;const d=Math.hypot(mark.x-cam.position.x,mark.y-cam.position.y),s=clamp(.4+d*.05,.45,1.2)*(1.5-.5*ease(i));MK.position.set(mark.x,mark.y,ground(mark.x,mark.y)+.025);MK.scale.set(s,s,1);MK.updateMatrixWorld(true);MK.material.uniforms.a.value=a*.85;MK.material.uniforms.t.value=calm?0:(now-mark.t0)/1000;return true}
// ---------- camera flights
function flyTo(done,p1,q1,f1,mid,ms){const p0=cam.position.clone(),q0=cam.quaternion.clone(),f0=cam.fov;fly={t:0,ms:calm?1:ms,p0,q0,f0,p1,q1,f1,mid,done}}
function flyStep(dt){const f=fly;f.t=Math.min(1,f.t+dt*1000/f.ms);const e=ease(f.t),a=(1-e)*(1-e),b=2*e*(1-e),c=e*e;for(const k of'xyz')cam.position[k]=a*f.p0[k]+b*f.mid[k]+c*f.p1[k];cam.quaternion.slerpQuaternions(f.q0,f.q1,ease(e));cam.fov=lerp(f.f0,f.f1,e);if(f.t>=1){fly=null;f.done()}}
const E={t:.42},quiet=()=>{nav=goal=null;mark.t1=1;$('#stop').hidden=true};$('#stop').onclick=()=>stopNav();
function enter(i){if(fly)return;quiet();closeSheet();const q=RM[i],v=q.v;arm();if(mode=='walk'){$('#fade').style.opacity=1;setTimeout(()=>{place(i);cur=-3;dirty=2;wake();setTimeout(()=>$('#fade').style.opacity=0,60)},calm?0:210);return}
 const p0=cam.position.clone(),q0=cam.quaternion.clone(),f0=cam.fov;place(i);look();const p1=cam.position.clone(),q1=cam.quaternion.clone(),f1=cam.fov;cam.near=.3;cam.position.copy(p0);cam.quaternion.copy(q0);cam.fov=f0;mode='walk';cur=-3;ui();flyTo(()=>{dirty=2},p1,q1,f1,{x:p1.x,y:p1.y,z:11},2300)}
function overview(){if(fly||mode=='top')return;quiet();closeSheet();hush();const p0=cam.position.clone(),q0=cam.quaternion.clone(),f0=cam.fov;O.d=fitD();orbit();const p1=cam.position.clone(),q1=cam.quaternion.clone(),f1=cam.fov;cam.near=.3;cam.position.copy(p0);cam.quaternion.copy(q0);cam.fov=f0;mode='top';ui();flyTo(()=>{dirty=2},p1,q1,f1,{x:p0.x,y:p0.y,z:13},1800)}
// ---------- input
const K={},joy={x:0,y:0,id:null},PT=new Map;let moved=0,pinch=0,tap={};const gl=$('#gl');
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.code=='Escape'){stopNav();return closeSheet()}if(!$('#sheet').hidden)return;if(/^(Arrow|Key[WASD]|Shift)/.test(e.code)){K[e.code]=1;if(e.code.startsWith('Arrow'))e.preventDefault();wake()}});addEventListener('keyup',e=>{delete K[e.code]});const clr=()=>{for(const k in K)delete K[k];stickUp();PT.clear()};addEventListener('blur',clr);document.addEventListener('visibilitychange',()=>{if(document.hidden){clr();hush()}else wake()});
gl.addEventListener('contextmenu',e=>e.preventDefault());
gl.addEventListener('pointerdown',e=>{goal=null;PT.set(e.pointerId,{x:e.clientX,y:e.clientY});try{gl.setPointerCapture(e.pointerId)}catch{}if(PT.size==1){moved=0;tap={x:e.clientX,y:e.clientY,t:performance.now(),go:e.button==0}}else tap.go=false;pinch=0;arm();wake()});
gl.addEventListener('pointermove',e=>{const p=PT.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;moved+=Math.abs(dx)+Math.abs(dy);if(fly){p.x=e.clientX;p.y=e.clientY;return}
 if(mode=='walk'){ // ignore finger jitter, so a tap never nudges the view
  if(tap.go){if(Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<(e.pointerType=='touch'?10:5))return;tap.go=false}if(nav)nav.free=true;const s=(e.pointerType=='touch'?.0052:.0038);me.yaw+=dx*s;me.pit=clamp(me.pit+dy*s,-1.25,1.2)}
 else if(PT.size==1&&!(e.buttons&2)){O.az-=dx*.006;O.el=clamp(O.el+dy*.005,.22,1.5)}
 else{const a=[...PT.values()],k=O.d*.0011,c=Math.cos(O.az),s=Math.sin(O.az),n=PT.size;O.x=clamp(O.x+(s*dx-c*dy)*k/n,HB.x0,HB.x1);O.y=clamp(O.y+(-c*dx-s*dy)*k/n,HB.y0,HB.y1);p.x=e.clientX;p.y=e.clientY;if(n==2){const d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch)O.d=clamp(O.d*pinch/d,9,90);pinch=d}}
 p.x=e.clientX;p.y=e.clientY;hideHint();dirty=2;wake()});
const up=e=>{const p=PT.get(e.pointerId);PT.delete(e.pointerId);pinch=0;if(p&&e.type=='pointerup'&&moved<9&&!PT.size&&mode=='top'&&!fly){const i=pick(e.clientX,e.clientY);if(i>=0)enter(i)}else if(p&&e.type=='pointerup'&&tap.go&&!PT.size&&mode=='walk'&&!fly&&joy.id===null&&performance.now()-tap.t<450)tapFloor(e.clientX,e.clientY)};gl.addEventListener('pointerup',up);gl.addEventListener('pointercancel',up);
gl.addEventListener('wheel',e=>{e.preventDefault();if(mode=='top'&&!fly){O.d=clamp(O.d*Math.exp(clamp(e.deltaY,-90,90)*.0016),9,90);hideHint();dirty=2;wake()}},{passive:false});
const pv=new T.Vector3;let tagHit=[];function pick(x,y){for(const o of tagHit)if(Math.abs(o[0]-x)<o[2]&&Math.abs(o[1]-y)<22)return o[3];cam.updateMatrixWorld();pv.set(x/W*2-1,1-y/H*2,.5).unproject(cam).sub(cam.position);for(const z of[0,1,2.5]){const k=(z-cam.position.z)/pv.z;if(k<0)continue;const i=roomAt(cam.position.x+pv.x*k,cam.position.y+pv.y*k);if(i>=0)return i}return-1}
const st=$('#stick'),kn=$('#knob');function stickMove(e){const b=st.getBoundingClientRect(),R=b.width/2-14;let x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;const d=Math.hypot(x,y);if(d>R){x*=R/d;y*=R/d}kn.style.transform=`translate(${x}px,${y}px)`;const m=Math.min(1,d/R),z=m<.12?0:(m-.12)/.88;joy.x=d?x/Math.min(d,R)*z:0;joy.y=d?-y/Math.min(d,R)*z:0;hideHint();wake()}
function stickUp(){joy.id=null;joy.x=joy.y=0;kn.style.transform=''}
st.addEventListener('pointerdown',e=>{e.preventDefault();if(joy.id!==null)return;joy.id=e.pointerId;stopNav();try{st.setPointerCapture(e.pointerId)}catch{}arm();stickMove(e)});st.addEventListener('pointermove',e=>{if(e.pointerId===joy.id)stickMove(e)});for(const n of['pointerup','pointercancel','lostpointercapture'])st.addEventListener(n,e=>{if(e.pointerId===joy.id)stickUp()});
for(const n of['gesturestart','touchmove'])document.addEventListener(n,e=>{if(!e.target.closest?.('#sheet'))e.preventDefault()},{passive:false});
// ---------- narration
const au=new Audio;let sound=true,armed=false;const said=new Set;function arm(){if(armed)return;armed=true;au.muted=true;au.src='voice/s13.mp3';au.play().then(()=>{if(au.muted){au.pause();au.muted=false}}).catch(()=>{au.muted=false})}
function hush(){au.pause()}function say(i){const v=RM[i].v;au.pause();if(!sound||!v||said.has(v))return;said.add(v);au.muted=false;au.src=`voice/${v}.mp3`;au.play().catch(()=>said.delete(v))}
// ---------- maps
const bb={x0:X(735),y0:Z(45),x1:X(2275),y1:Z(1385)};function plan(c,w,names){const k=w/(bb.x1-bb.x0);c.width=w;c.height=Math.round((bb.y1-bb.y0)*k);const g=c.getContext('2d'),R=q=>g.fillRect((q[0]-bb.x0)*k,(q[1]-bb.y0)*k,(q[2]-q[0])*k,(q[3]-q[1])*k);
 RM.forEach((q,i)=>{g.fillStyle=i==cur?'#f1c27a':q.id=='terrace'?'#8d7863':'#eadfce';R(q.r)});g.fillStyle='#8d7863';R([X(2060),Z(458),X(2211),Z(702)]);g.fillStyle='#eadfce';R([X(1223),Z(524),X(1464),Z(702)]);g.fillStyle='#160d08';HS.walls.forEach(q=>{const m=.12;R([q[0],q[1],Math.max(q[2],q[0]+m),Math.max(q[3],q[1]+m)])});
 if(names){g.fillStyle='#2a1a11';g.textAlign='center';g.textBaseline='middle';g.direction=L=='ar'?'rtl':'ltr';RM.forEach(q=>{if((q.r[2]-q.r[0])*(q.r[3]-q.r[1])<13)return;const f=w/44;g.font=`700 ${f}px Tajawal,sans-serif`;const mw=(q.r[2]-q.r[0])*k*.94,words=q[L].split(' '),ls=[];for(const o of words){const j=ls.length&&ls.at(-1)+' '+o;if(j&&g.measureText(j).width<mw)ls[ls.length-1]=j;else ls.push(o)}ls.forEach((s,n)=>g.fillText(s,(q.c[0]-bb.x0)*k,(q.c[1]-bb.y0)*k+(n-(ls.length-1)/2)*f*1.15,mw))})}
 return k}
const mini=$('#map canvas'),base=document.createElement('canvas');let mk=1;
function arrow(g,k,s){const x=(me.x-bb.x0)*k,y=(-me.y-bb.y0)*k;g.save();g.translate(x,y);g.rotate(-me.yaw);g.fillStyle='#c62f1d55';g.beginPath();g.moveTo(0,0);g.arc(0,0,s*3.4,-.55,.55);g.fill();g.fillStyle='#c62f1d';g.strokeStyle='#fff';g.lineWidth=s*.28;g.beginPath();g.arc(0,0,s,0,7);g.fill();g.stroke();g.restore()}
function drawMini(){mini.width=base.width;mini.height=base.height;const g=mini.getContext('2d');g.drawImage(base,0,0);if(nav){const q=nav.q;g.strokeStyle='#c62f1d';g.lineWidth=5;g.lineJoin=g.lineCap='round';g.setLineDash([1,9]);g.beginPath();g.moveTo((me.x-bb.x0)*mk,(-me.y-bb.y0)*mk);q.p.forEach((p,i)=>{if(q.s[i]>nav.at)g.lineTo((p[0]-bb.x0)*mk,(-p[1]-bb.y0)*mk)});g.stroke();g.setLineDash([]);const e=q.p.at(-1);g.fillStyle='#c62f1d';g.beginPath();g.arc((e[0]-bb.x0)*mk,(-e[1]-bb.y0)*mk,7,0,7);g.fill()}arrow(g,mk,9)}
function rebase(){mk=plan(base,360,false);drawMini()}
$('#big').addEventListener('click',e=>{const b=e.target.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*(bb.x1-bb.x0)+bb.x0,y=(e.clientY-b.top)/b.height*(bb.y1-bb.y0)+bb.y0,i=roomAt(x,-y);if(i>=0)enter(i)});
// ---------- interface
let cur=-3,hintT=0;const dims=q=>`\u2066${q.d}\u2069 ${t('m')}`;
function hint(k){const h=$('#hint');h.textContent=t(k);h.hidden=false;h.style.opacity=1;clearTimeout(hintT);hintT=setTimeout(hideHint,7000);hint.at=performance.now()}function hideHint(){if($('#hint').hidden||performance.now()-hint.at<1500)return;$('#hint').style.opacity=0;clearTimeout(hintT);hintT=setTimeout(()=>$('#hint').hidden=true,400)}
const tags=RM.map((q,i)=>{const b=document.createElement('button');b.tabIndex=-1;$('#tags').append(b);return b}),order=RM.map((q,i)=>i).sort((a,b)=>{const s=i=>{const q=RM[i].r;return(RM[i].v?1000:0)+(q[2]-q[0])*(q[3]-q[1])};return s(b)-s(a)});let tagW=[];
function placeTags(){const on=mode=='top'&&!fly;$('#tags').hidden=!on;if(!on)return;const used=[];for(const i of order){const q=RM[i],b=tags[i];pv.set(q.c[0],-q.c[1],.6).project(cam);const x=(pv.x+1)/2*W,y=(1-pv.y)/2*H,w=tagW[i]/2+3,h=19,bad=x<w||x>W-w||y<76||y>H-90||pv.z>1||used.some(o=>Math.abs(o[0]-x)<o[2]+w&&Math.abs(o[1]-y)<h*2);b.style.visibility=bad?'hidden':'visible';if(!bad){used.push([x,y,w,i]);b.style.transform=`translate(${x-tagW[i]/2}px,${y-16}px)`}}tagHit=used}
function ui(){const w=mode=='walk',nt=r=>r;document.body.classList.toggle('top',!w);document.documentElement.lang=L;document.documentElement.dir=L=='ar'?'rtl':'ltr';$('#mTop').textContent=t('top');$('#mWalk').textContent=t('walk');$('#mTop').setAttribute('aria-pressed',!w);$('#mWalk').setAttribute('aria-pressed',w);$('#lang').textContent=t('lang');$('#lang').setAttribute('aria-label',L=='ar'?'English':'العربية');$('#rooms span').textContent=t('rooms');$('#snd').innerHTML=`<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/>${sound?'<path d="M16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12"/>':'<path d="M17 9l5 6M22 9l-5 6"/>'}</svg>`;$('#snd').setAttribute('aria-label',t('snd'));$('#snd').setAttribute('aria-pressed',sound);$('#map').setAttribute('aria-label',t('map'));$('#close').setAttribute('aria-label',t('close'));$('#stop').setAttribute('aria-label',t('stop'));$('#sheet h2').textContent=t('pick');
 $('#map').hidden=$('#here').hidden=!w;$('#stick').hidden=!w||!(coarse||navigator.maxTouchPoints>0);if(!w)stickUp();tags.forEach((b,i)=>b.textContent=RM[i][L]);$('#tags').hidden=false;tagW=tags.map(b=>b.offsetWidth);hint(w?(coarse?'hWalk':'hWalkD'):(coarse?'hTop':'hTopD'));where(true);dirty=2;wake()}
function where(force){if(mode!='walk')return;const i=roomAt(me.x,me.y);if(i==cur&&!force)return;const ch=i!=cur;cur=i;const h=$('#here');h.textContent=i<0?t('yard'):RM[i][L];if(i>=0){const s=document.createElement('small');s.textContent=dims(RM[i]);h.append(s)}rebase();if(ch){if(i>=0){if(RM[i].v&&!said.has(RM[i].v)&&(!nav||nav.room==i))say(i);const q=RM[i];probe([(q.r[0]+q.r[2])/2,-(q.r[1]+q.r[3])/2,1.7],i)}else if(ch)probe([me.x,me.y,1.7],-1)}}
function openSheet(){const f=document.createDocumentFragment();RM.forEach((q,i)=>{const b=document.createElement('button'),s=document.createElement('small');b.textContent=q[L];s.textContent=dims(q);b.append(s);if(mode=='walk'&&i==cur)b.setAttribute('aria-current',true);b.onclick=()=>enter(i);f.append(b)});$('#list').replaceChildren(f);if(mode=='top')cur=-3;const k=plan($('#big'),1000,true);if(mode=='walk')arrow($('#big').getContext('2d'),k,14);clr();$('#sheet').hidden=false;$('#close').focus({preventScroll:true})}function closeSheet(){$('#sheet').hidden=true}
$('#rooms').onclick=$('#map').onclick=openSheet;$('#close').onclick=closeSheet;$('#sheet').onclick=e=>{if(e.target.id=='sheet')closeSheet()};$('#mTop').onclick=overview;$('#mWalk').onclick=()=>{if(mode=='top')enter(byId.entry)};$('#snd').onclick=()=>{sound=!sound;if(!sound)hush();else{armed=true;if(mode=='walk'&&cur>=0){said.delete(RM[cur].v);say(cur)}}const h=$('#hint').hidden;ui();if(h)$('#hint').hidden=true};$('#lang').onclick=()=>{L=L=='ar'?'en':'ar';ui()};
// ---------- loop: draws only when something changes; lowers quality if the phone is slow
let run=false,last=0,ft=[],lastTier=0;function wake(){if(!run){run=true;last=performance.now();ft=[];requestAnimationFrame(tick)}}
function tick(now){const dms=now-last,dt=Math.min(.05,Math.max(0,dms)/1000);last=now;let act=false;
 if(fly){flyStep(Math.min(.25,Math.max(0,dms)/1000));act=true}else if(mode=='walk'){if(step(dt))act=true;look();where()}else orbit();
 const ex=mode=='top'?.42:roomAt(cam.position.x,cam.position.y)>0?.55:.58;if(Math.abs(E.t-ex)>.002){E.t=lerp(E.t,ex,1-Math.exp(-dt*5));act=true}else E.t=ex;U.ex.value=E.t;
 if(markStep(now))act=true;if(act||dirty>0||probeQ.length){if(dirty>0)dirty--;draw();placeTags();if(mode=='walk')drawMini();if(act&&dms>0&&dms<400&&!Q.has('q')){ft.push(dms);if(ft.length>=40){const m=ft.sort((a,b)=>a-b)[24];ft=[];if(m>27&&tier>0&&now-lastTier>1500){tier=m>55?Math.max(0,tier-2):tier-1;lastTier=now;resize()}}}}
 if(act||dirty>0||probeQ.length||PT.size||joy.id!==null)requestAnimationFrame(tick);else run=false}
await document.fonts.load('700 20px Tajawal','مجلس').catch(()=>{});
resize();O.az=W<H?-.5:-.95;O.d=fitD();me.x=RM[1].e[0];me.y=-RM[1].e[1];booted=true;probe([X(1500),-Z(600),1.7],-1);orbit();ui();$('#fill').style.width='100%';draw();$('#load').style.opacity=0;setTimeout(()=>$('#load').remove(),calm?0:650);
if(Q.get('test'))window.app={cubeRT,cc,tapFloor,walkTo,route,stand,clear,exact,stopNav,get nav(){return nav||goal},said,mark,me,O,RM,ME,cam,scene,r,T,G,free,ground,zoneAt,roomAt,enter,overview,draw,look,place,step,resize,get mode(){return mode},get fly(){return fly},get tier(){return tier},get cur(){return cur},show:(z,a)=>show(z,a),setPV:v=>{PV=v},redraw(){dirty=2;wake()}};
