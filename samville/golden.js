// Sunny-afternoon look (Medium/High only; Low = fast mode is untouched).
// Shaders adapted from the "Backlit swell" artifact: painted sky panorama (volumetric cumulus +
// ray-marched hills, baked once), sun glow, sun-tinted haze, quarter-res light shafts + soft glow,
// lens veil and filmic tone in one light post pass. WebGL2 only (three r170).
import { G, THREE } from './core.js';

// low sun setting over the sea (+z), a little to the east
export const SUNW = new THREE.Vector3(.42, .62, .66).normalize();
export const HZ_COOL = new THREE.Color(.50, .62, .80), HZ_WARM = new THREE.Color(.98, .90, .78);

const COMMON = `
float sat(float x){ return clamp(x,0.,1.); }
float ss(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
vec3 tone(vec3 c){ vec3 x=max(c,vec3(0.))*.92; vec3 y=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); return pow(clamp(y,vec3(0.),vec3(1.)),vec3(.4545)); }
vec3 skyBase(vec3 d,vec3 L){
  float y=max(d.y,0.);
  float g=max(dot(d,L),0.);
  float warm=.5+.5*dot(normalize(vec3(d.x,.001,d.z)),normalize(vec3(L.x,0.,L.z)));
  vec3 c=mix(vec3(.16,.38,.80),vec3(.05,.17,.52),ss(0.,.70,y));
  vec3 hz=mix(vec3(.62,.76,.92),vec3(1.00,.92,.80),ss(.3,1.,warm));
  c=mix(c,hz,exp(-y*mix(7.,5.,warm))*.9);
  c=mix(c,vec3(1.35,1.22,1.02),sat(pow(g,8.)*.45+pow(g,40.)*.5));
  return c;
}`;

// ---------- the painted panorama: clouds + Cyprus hills, baked once in tiles ----------
const BAKE = COMMON + `
uniform vec3 uSun; uniform vec2 uTile; varying vec2 vQ;
float h3(vec3 p){ vec3 a=fract(p*.1031); a+=dot(a,a.zyx+31.32); return fract((a.x+a.y)*a.z); }
vec3 h33(vec3 p){ vec3 a=fract(p*vec3(.1031,.1030,.0973)); a+=dot(a,a.yxz+33.33); return fract((a.xxy+a.yxx)*a.zyx)*2.-1.; }
float n3(vec3 p){
  vec3 i=floor(p); vec3 f=fract(p); vec3 u=f*f*f*(f*(f*6.-15.)+10.);
  float a=mix(mix(dot(h33(i),f),dot(h33(i+vec3(1.,0.,0.)),f-vec3(1.,0.,0.)),u.x),mix(dot(h33(i+vec3(0.,1.,0.)),f-vec3(0.,1.,0.)),dot(h33(i+vec3(1.,1.,0.)),f-vec3(1.,1.,0.)),u.x),u.y);
  float b=mix(mix(dot(h33(i+vec3(0.,0.,1.)),f-vec3(0.,0.,1.)),dot(h33(i+vec3(1.,0.,1.)),f-vec3(1.,0.,1.)),u.x),mix(dot(h33(i+vec3(0.,1.,1.)),f-vec3(0.,1.,1.)),dot(h33(i+vec3(1.,1.,1.)),f-vec3(1.,1.,1.)),u.x),u.y);
  return clamp(.5+mix(a,b,u.z)*.85,0.,1.);
}
float puff(vec3 p){ return 1.-abs(n3(p)*2.-1.)*1.6; }
float fb(vec3 p){ return puff(p)*.50+puff(p*2.13+7.)*.27+puff(p*4.4+3.)*.15+puff(p*9.1+9.)*.08; }
float cloud(vec3 p){
  float hh=(p.y-1100.)/1700.;
  float far=length(p.xz);
  float m=n3(vec3(p.x*.00038+40.,3.5,p.z*.00038+17.))*.70+n3(vec3(p.x*.0013,9.5,p.z*.0013))*.30;
  float base=ss(.66,.80,m+.07*ss(9000.,23000.,far));
  float d=base*1.10-hh*1.30-.20;
  if(d<-.34){ return 0.; }
  d+=(fb(p*.0019)-.62)*.95;
  return sat(d*5.)*ss(0.,.07,hh)*ss(.0,.06,base);
}
float ridge(float n){ float a=abs(n*2.-1.); return 1.-sqrt(a*a+.004)*1.7; }
// Cyprus: a tall Troodos-like range inland (north, -z), rolling foothills east and west, open sea to the south
float land(vec2 p){
  float r=length(p);
  float a=atan(p.x,-p.y);
  float inland=ss(2.35,1.35,abs(a));
  float sides=ss(2.75,2.15,abs(a))*(1.-inland);
  float wob=n3(vec3(p*.0016,2.));
  float rise=ss(1250.,2300.,r+(wob-.5)*700.);
  float rg=ridge(n3(vec3(p*.0011+wob*.35,1.)));
  float r2=ridge(n3(vec3(p*.0033+rg*.22,5.)));
  float r3=ridge(n3(vec3(p*.0090+r2*.18,8.)));
  float m=.34+rg*.44+r2*.20+r3*.055;
  return inland*rise*m*620.+sides*rise*(.55+.35*rg+.1*r2)*230.-4.;
}
void main(){
  float az=(mix(uTile.x,uTile.y,vQ.x)-.5)*6.28318;
  float el=pow(vQ.y,1.5)*1.5708;
  vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
  vec3 L=uSun;
  vec3 c=skyBase(d,L);
  vec2 ci=d.xz/(d.y+.12);
  float cir=ss(.55,.95,n3(vec3(ci.x*1.2+ci.y*.4,ci.y*5.,1.))*.6+n3(vec3(ci.x*4.,ci.y*15.,4.))*.4);
  float gl=max(dot(d,L),0.);
  c=mix(c,mix(vec3(.92,.95,1.),vec3(1.2,1.1,.95),pow(gl,3.)),cir*.18*ss(.05,.3,d.y));
  float al=0.;
  float t0=1100./max(d.y,.012);
  float t1=min(2800./max(d.y,.012),t0+26000.);
  if(d.y>.012){
    float dt=(t1-t0)/64.;
    float t=t0+dt*h3(vec3(vQ*4096.,1.));
    float tr=1.;
    vec3 acc=vec3(0.);
    for(int i=0;i<64;i++){
      vec3 p=d*t;
      float de=cloud(p);
      if(de>.01){
        float sh=cloud(p+L*110.)*.9+cloud(p+L*300.)*1.0+cloud(p+L*700.)*.8;
        float lum=exp(-sh*.95);
        float hh=sat((p.y-1100.)/1500.);
        float g=max(dot(d,L),0.);
        vec3 lc=mix(vec3(.46,.54,.70)*(.70+.75*hh),vec3(1.,.92,.82),pow(g,4.)*.6)+vec3(1.30,1.20,1.05)*lum*(.95+.5*pow(g,6.));
        float ab=1.-exp(-de*dt*.02);
        acc+=lc*ab*tr; tr*=1.-ab;
      }
      if(tr<.02){ break; }
      t+=dt*(1.35-.6*step(.01,de));
    }
    float fade=exp(-t0*.000026);
    al=(1.-tr)*fade*ss(.012,.035,d.y);
    c=c*(1.-al)+acc*fade*ss(.012,.035,d.y);
  }
  if(d.y<.32){
    float cl=length(d.xz);
    float t=1250.; float hit=0.; float gap=0.; float best=9.; float bt=1250.;
    for(int i=0;i<170;i++){
      vec2 p=d.xz/cl*t;
      gap=d.y/cl*t-land(p);
      if(gap<0.){ hit=1.; break; }
      if(gap/t<best){ best=gap/t; bt=t; }
      t+=max(gap*.30,2.+t*.0008);
      if(t>4600.){ break; }
    }
    float cov=max(hit,1.-sat(best/.0022));
    if(cov>0.){
      t=mix(bt,t+gap*.3,hit);
      vec2 p=d.xz/cl*t;
      float h=land(p); float w=5.;
      vec3 n=normalize(vec3(h-land(p+vec2(w,0.)),w,h-land(p+vec2(0.,w))));
      float veg=n3(vec3(p*.045,h*.04));
      float leaf=n3(vec3(p*.15,h*.12));
      n=normalize(n+(vec3(veg,leaf,n3(vec3(p*.11,h*.09+7.)))-.5)*.75);
      float hollow=h-(land(p+vec2(45.,0.))+land(p-vec2(45.,0.))+land(p+vec2(0.,45.))+land(p-vec2(0.,45.)))*.25;
      float ao=sat(.62+hollow*.016)*(.55+.75*leaf);
      // dry golden grass, dark pine and scrub patches, pale limestone on the steep bits
      vec3 alb=mix(vec3(.20,.135,.055),vec3(.030,.050,.018),ss(.52,.70,veg+.15*ss(200.,500.,h)));
      alb=mix(alb,vec3(.30,.26,.20),ss(.45,.22,n.y)*.55);
      // little white villages on the lower slopes
      float vil=step(.78,n3(vec3(p*.012,3.)))*step(.62,n3(vec3(p*.21,9.)))*ss(260.,60.,h);
      alb=mix(alb,vec3(.62,.58,.52),vil*.85);
      float nl=sat(dot(n,L)*.9+.1);
      vec3 m=alb*(vec3(1.75,1.55,1.25)*nl*1.7*sat(.45+ao)+vec3(.34,.44,.62)*(.4+.6*n.y)*ao*.9);
      float sw=pow(max(dot(d,L),0.),3.);
      vec3 air=mix(vec3(.58,.70,.86),vec3(1.,.92,.80),sw);
      float fog=(1.-exp(-(t-1000.)*.00026))*.82+exp(-h*.012)*.40*(.6+.8*n3(vec3(p*.006,h*.01)));
      m=mix(m,air*1.02,sat(fog));
      c=mix(c,m,cov);
      al=max(al*(1.-cov),cov);
    }
  }
  gl_FragColor=vec4(sqrt(clamp(c/1.5,vec3(0.),vec3(1.))),al);
}`;

const SKY = COMMON + `
uniform sampler2D tP; uniform vec3 uSun; uniform vec3 uHzC; uniform vec3 uHzW; varying vec3 vD;
void main(){
  vec3 d=normalize(vD); vec3 L=uSun;
  float az=atan(d.x,-d.z); float el=max(d.y,0.);
  vec4 pan=texture2D(tP,vec2(az*.1591549+.5,clamp(pow(asin(min(el,1.))*.63662,.6667),.002,.996)));
  vec3 c=pan.xyz*pan.xyz*1.5;
  float g=max(dot(d,L),0.);
  c+=vec3(1.,.95,.85)*(pow(g,1400.)*9.+pow(g,200.)*.8)*(1.-pan.w*.85);
  c=mix(c,vec3(1.3,1.2,1.0),pow(g,12.)*.25);
  // below the horizon: the same haze the town fades into, with a glitter path under the sun
  float w=pow(.5+.5*dot(normalize(vec3(d.x,.001,d.z)),normalize(vec3(L.x,0.,L.z))),4.);
  vec3 low=mix(uHzC,uHzW,w)+vec3(1.,.75,.45)*pow(max(dot(normalize(vec3(d.x,-d.y,d.z)),L),0.),60.)*.8;
  c=mix(c,low,ss(.0,-.02,d.y));
  gl_FragColor=vec4(c,1.);
}`;

const FULLV = `varying vec2 vQ; void main(){ vQ=uv; gl_Position=vec4(position.xy,0.,1.); }`;
// bright parts (sky, sun) smeared toward the sun at quarter size: light shafts past the buildings
const RAYS = COMMON + `
uniform sampler2D tS; uniform vec4 uSunS; uniform vec2 uPx; varying vec2 vQ;
vec3 pick(vec2 p){ vec2 u=clamp(p,vec2(.003),vec2(.997)); vec3 h=texture2D(tS,u).xyz; vec3 c=tone(h); return c*c*ss(1.25,2.6,dot(h,vec3(.3,.55,.15))); }
void main(){
  vec3 c=(pick(vQ+uPx*vec2(-1.,-1.))+pick(vQ+uPx*vec2(1.,-1.))+pick(vQ+uPx*vec2(-1.,1.))+pick(vQ+uPx))*.25;
  float on=step(uSunS.x,4.);
  vec2 st=(uSunS.xy-vQ)*.08*on;
  vec3 acc=vec3(0.); float w=1.;
  for(int i=1;i<12;i++){ acc+=pick(vQ+st*float(i))*w; w*=.87; }
  gl_FragColor=vec4(mix(c,acc*.21,.6*on),1.);
}`;
const SOFT = COMMON + `
uniform sampler2D tA; uniform float uAsp; varying vec2 vQ;
void main(){
  vec3 c=vec3(0.); float w=0.;
  for(int i=0;i<22;i++){
    float r=sqrt((float(i)+.5)/22.); float a=float(i)*2.39996;
    vec2 p=clamp(vQ+vec2(cos(a),sin(a)*uAsp)*r*.05,vec2(.004),vec2(.996));
    float k=exp(-r*r*2.); c+=texture2D(tA,p).xyz*k; w+=k;
  }
  gl_FragColor=vec4(c/w,1.);
}`;
const POST = COMMON + `
uniform sampler2D tS; uniform sampler2D tA; uniform sampler2D tB; uniform vec4 uSunS; uniform float uAsp; uniform float uExp; varying vec2 vQ;
void main(){
  vec2 c=vQ-vec2(.5,.52); float r2=dot(c,c);
  vec3 col=tone(texture2D(tS,vQ).xyz*uExp);
  // glow: the quarter-size shafts plus a wide soft ring of taps from the same buffer (no extra pass)
  vec3 sh=texture2D(tA,vQ).xyz*.8; vec3 wide=vec3(0.);
  for(int i=0;i<8;i++){ float a=float(i)*.785+.39; wide+=texture2D(tA,clamp(vQ+vec2(cos(a),sin(a)*uAsp)*.035,vec2(.004),vec2(.996))).xyz; }
  sh+=wide*(1.3/8.);
  col=1.-(1.-col)*(1.-clamp(sh*vec3(.40,.36,.30),vec3(0.),vec3(1.)));
  vec2 sv=(vQ-uSunS.xy)*vec2(uAsp,1.); float sr=length(sv);
  vec3 fl=vec3(1.,.92,.78)*(exp(-sr*3.8)*.16+exp(-pow((sr-.32)*5.,2.))*.05)*uSunS.z;
  col=1.-(1.-col)*(1.-fl);
  col*=1.-.26*r2;
  float lu=dot(col,vec3(.299,.587,.114)); col=clamp(mix(vec3(lu),col,1.12),0.,1.);
  col=mix(col,col*col*(3.-2.*col),.12);
  gl_FragColor=vec4(col,1.);
}`;

let R = null;
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function quad(fs, uniforms) { const m = new THREE.ShaderMaterial({ vertexShader: FULLV, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false }); const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); return { s, m }; }

// haze: every fogged material fades into a sky-coloured haze that turns gold toward the sun
function patchFog() {
  const C = THREE.ShaderChunk, v = (c) => `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogW = (inverse(viewMatrix) * vec4(mvPosition.xyz, 1.)).xyz - cameraPosition;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor;\n varying float vFogDepth;\n varying vec3 vFogW;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear;\n uniform float fogFar;\n #endif\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
  #ifndef FOG_EXP2
  if (fogNear < 2.) { // under the sea: thick water that swallows colour, red first
    float d = vFogDepth / fogFar; vec3 ab = exp(-d * vec3(3.2, 1.6, 1.25));
    gl_FragColor.rgb = gl_FragColor.rgb * ab + fogColor * (1. - exp(-d * 1.9)); } else
  #endif
  { vec3 fd = normalize(vFogW); vec3 sw3 = normalize(vec3(${SUNW.x.toFixed(4)}, 0., ${SUNW.z.toFixed(4)}));
    float sw = pow(.5 + .5 * dot(normalize(vec3(fd.x, .001, fd.z)), sw3), 4.);
    vec3 hz = mix(${v(HZ_COOL)}, ${v(HZ_WARM)}, sw);
    float fogFactor = (1. - exp(-max(vFogDepth - fogNear, 0.) * mix(.0016, .0021, sw))) * .8;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hz, fogFactor); }
#endif`;
}

export function initGolden(renderer, scene, camera, q) {
  patchFog();
  const PW = q === 'high' ? 4096 : 3072, PH = PW / 6;
  const pano = new THREE.WebGLRenderTarget(PW, PH, { depthBuffer: false });
  pano.texture.wrapS = THREE.RepeatWrapping; pano.texture.minFilter = THREE.LinearFilter; pano.texture.generateMipmaps = false;
  const bake = quad(BAKE, { uSun: { value: SUNW }, uTile: { value: new THREE.Vector2() } });
  const skyU = { tP: { value: pano.texture }, uSun: { value: SUNW }, uHzC: { value: HZ_COOL }, uHzW: { value: HZ_WARM } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 24), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: SKY }));
  sky.renderOrder = -2; sky.frustumCulled = false; sky.visible = false; scene.add(sky);
  const S = new THREE.Vector2(); renderer.getDrawingBufferSize(S);
  const mk = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const main = mk(S.x, S.y, { depthBuffer: true, samples: q === 'high' ? 4 : 2 });
  const ga = mk(Math.max(2, S.x >> 2), Math.max(2, S.y >> 2)), gb = mk(Math.max(2, S.x >> 3), Math.max(2, S.y >> 3));
  const sunS = new THREE.Vector4(9, 9, 0, 0);
  const rays = quad(RAYS, { tS: { value: main.texture }, uSunS: { value: sunS }, uPx: { value: new THREE.Vector2() } });
  const soft = quad(SOFT, { tA: { value: ga.texture }, uAsp: { value: 1 } });
  const post = quad(POST, { tS: { value: main.texture }, tA: { value: ga.texture }, tB: { value: gb.texture }, uSunS: { value: sunS }, uAsp: { value: 1 }, uExp: { value: .92 } });
  R = { renderer, scene, camera, pano, bake, sky, main, ga, gb, rays, soft, post, sunS, PW, PH, baked: false, size: S.clone() };
  G.golden = R;
  bakeSky();
  return R;
}
// painted once, a tile at a time so the page stays responsive
async function bakeSky() {
  const { renderer, pano, bake, PW, PH } = R, TW = 128, N = PW / TW;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(pano); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(prev);
  for (let i = 0; i < N; i++) {
    bake.m.uniforms.uTile.value.set(i / N, (i + 1) / N);
    renderer.setRenderTarget(pano); pano.viewport.set(i * TW, 0, TW, PH); renderer.setRenderTarget(pano);
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(bake.s, ortho); renderer.autoClear = ac;
    renderer.setRenderTarget(prev);
    if (i % 4 === 3) await new Promise(r => setTimeout(r, 0));
  }
  pano.viewport.set(0, 0, PW, PH);
  R.baked = true; R.sky.visible = true; G.onSkyBaked?.();
}
const _v = new THREE.Vector3();
export function renderGolden(renderer, scene, camera) {
  const S = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (!S.equals(R.size)) { R.size.copy(S); R.main.setSize(S.x, S.y); R.ga.setSize(Math.max(2, S.x >> 2), Math.max(2, S.y >> 2)); R.gb.setSize(Math.max(2, S.x >> 3), Math.max(2, S.y >> 3)); }
  R.sky.position.copy(camera.position);
  // sun position on screen for the shafts and veil
  _v.copy(camera.position).addScaledVector(SUNW, 1000).project(camera);
  const front = _v.z < 1, sx = _v.x * .5 + .5, sy = _v.y * .5 + .5;
  const vis = front ? Math.max(0, 1 - Math.max(Math.abs(sx - .5) - .5, Math.abs(sy - .5) - .5) * 2.5) : 0;
  R.sunS.set(front && !G.underCam ? sx : 9, front && !G.underCam ? sy : 9, G.underCam ? 0 : vis, 0);
  const asp = S.x / S.y; R.soft.m.uniforms.uAsp.value = asp; R.post.m.uniforms.uAsp.value = asp; R.rays.m.uniforms.uPx.value.set(1 / S.x, 1 / S.y);
  renderer.setRenderTarget(R.main); renderer.render(scene, camera);
  renderer.setRenderTarget(R.ga); renderer.render(R.rays.s, ortho);
  renderer.setRenderTarget(null); renderer.render(R.post.s, ortho);
}
