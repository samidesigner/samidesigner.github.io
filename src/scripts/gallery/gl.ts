// The little that the gallery needs from WebGL, and its shaders.
export type GL = WebGL2RenderingContext;

export function program(gl: GL, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  const names: Record<string, WebGLUniformLocation | null> = {};
  return {
    p,
    u: (n: string) => (n in names ? names[n] : (names[n] = gl.getUniformLocation(p, n))),
    ok: () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`gallery: ${gl.getProgramInfoLog(p) || [...gl.getAttachedShaders(p)!].map((s) => gl.getShaderInfoLog(s)).join(' ')}`); },
  };
}

export type Vec3 = [number, number, number];
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; tan: number; sx: number; sy: number }

/** Projection × view for an eye that turns left and right and looks up and down. `sx`, `sy`
    move the picture on the screen without turning the eye. */
export function viewProjection(c: Pose, aspect: number): Float32Array {
  const n = 0.12, f = 70, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const r = [cy, 0, sy], u = [-sy * sp, cp, cy * sp], b = [-sy * cp, -sp, cy * cp]; // right, up, back
  const e = [c.x, c.y, c.z], d = (v: number[]) => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]);
  const px = 1 / (c.tan * aspect), py = 1 / c.tan, z0 = -(f + n) / (f - n), z1 = (-2 * f * n) / (f - n);
  const m = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const R = i < 3 ? r[i] : d(r), U = i < 3 ? u[i] : d(u), B = i < 3 ? b[i] : d(b);
    m[i * 4] = px * R - c.sx * B;
    m[i * 4 + 1] = py * U - c.sy * B;
    m[i * 4 + 2] = z0 * B + (i === 3 ? z1 : 0);
    m[i * 4 + 3] = -B;
  }
  return m;
}

const COMMON = `
vec3 unlight(vec3 c){return pow(c,vec3(2.2))*2.;}
vec3 tone(vec3 c){return pow(1.-exp(-1.62*c),vec3(1./2.2));}
vec3 keep(vec3 c){return sqrt(clamp(c*.5,0.,1.));}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
`;

export const ROOM_VS = `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aL;layout(location=3) in vec4 aC;
uniform mat4 uVP;uniform vec3 uAt;uniform float uFlip;
out vec3 vP;out vec2 vL;flat out vec4 vC;
void main(){vP=aP;vL=aL;vC=aC;gl_Position=uVP*vec4(aP.x+uAt.x,aP.y*uFlip,aP.z+uAt.z,1.);}`;

export const ROOM_FS = `
in vec3 vP;in vec2 vL;flat in vec4 vC;out vec4 o;
uniform sampler2D uLight,uGrain;uniform vec4 uDoor;uniform float uFlip,uSky,uDim;
${COMMON}
void main(){
  vec3 c;
  if(vC.a>2.5){
    float side=vP.x*-uDoor.y+vP.z*uDoor.x,front=vP.x*uDoor.x+vP.z*uDoor.y;
    if(front>0.&&abs(side)<uDoor.z&&vP.y<uDoor.w)discard;
    float g=texture(uGrain,vec2(vL.x*.75,vP.y*.155)).r-.5+.5*(texture(uGrain,vec2(vL.x*2.58,vP.y*.53)).r-.5);
    c=vC.rgb*unlight(texture(uLight,vL).rgb)*(1.+g*.075);
    c*=mix(.42,1.,smoothstep(.0,.012,abs(vP.y-.035)-.022));
  }else if(vC.a>1.5){
    if(uSky<.5){
      vec2 q=vP.xz/1.24+vec2(.5),w=fwidth(q)*1.1;vec2 d=abs(fract(q)-.5);
      float line=max(smoothstep(.478-w.x,.484+w.x*.4,d.x),smoothstep(.478-w.y,.484+w.y*.4,d.y));
      float cloud=texture(uGrain,vP.xz*.045).r;
      c=mix(vec3(1.62,1.78,2.),vec3(2.3),smoothstep(.36,.66,cloud))*mix(1.,.30,line);
    }else{float r=length(vP.xz)/5.6;c=vec3(2.1,2.05,1.94)*(1.06-.16*r*r*r);}
  }else c=vC.rgb*unlight(texture(uLight,vL).rgb);
  c*=uDim;
  o=uFlip<0.?vec4(keep(c),1.):vec4(tone(c)+(hash(gl_FragCoord.xy)-.5)/200.,1.);
}`;

export const FLOOR_FS = `
in vec3 vP;in vec2 vL;flat in vec4 vC;out vec4 o;
uniform sampler2D uLight,uGrain,uMirror;uniform vec3 uEye;uniform vec2 uRes;uniform float uSky,uR,uLod,uDim;
${COMMON}
void main(){
  vec3 lit=unlight(texture(uLight,vL).rgb);
  float g=texture(uGrain,vP.xz*.085).r,h=texture(uGrain,vP.zx*.31+.4).r,s=texture(uGrain,vP.xz*1.7).r;
  float tex=uSky<.5?.80+.42*(g*.62+h*.38)+.05*(s-.5):.94+.10*(g*.6+h*.4)+.02*(s-.5);
  vec3 base=vC.rgb*lit*tex;
  vec3 v=vP-uEye;float far=length(v);v/=far;
  float B=dot(vP.xz,v.xz),A=dot(v.xz,v.xz),C=dot(vP.xz,vP.xz)-uR*uR,t=(-B+sqrt(max(B*B-A*C,0.)))/A;
  float b=clamp((uSky<.5?.032:.02)*t/(far+t),.0004,.06);
  vec2 uv=gl_FragCoord.xy/uRes+(vec2(h,s)-.5)*b*(uSky<.5?.35:.12);
  float lod=clamp(log2(b*uRes.y*.5),0.,uLod);
  vec3 m=vec3(0.);float w=0.,j=hash(gl_FragCoord.xy)-.5;
  for(int i=-3;i<=3;i++){float k=float(i)+j*.7,q=exp(-k*k*.16);vec3 x=textureLod(uMirror,uv+vec2(k*.16*b*(mod(float(i),2.)*2.-1.),k*.42*b),lod).rgb;m+=x*x*2.*q;w+=q;}
  m/=w;
  float f=pow(1.-clamp(-v.y,0.,1.),uSky<.5?2.6:2.1);
  f=(uSky<.5?mix(.06,.72,f):mix(.12,.66,f))*(uSky<.5?.82+.36*(g-.5):1.);
  o=vec4(tone((base*(1.-f)+m*f)*uDim)+(hash(gl_FragCoord.xy+.5)-.5)/200.,1.);
}`;

/* Everything flat or square that hangs or moves: pictures, shadows, lettering, the door. */
export const ITEM_VS = `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aT;
uniform mat4 uVP;uniform vec3 uC,uX,uZ,uS;uniform float uFlip;
out vec2 vT;out vec3 vN;out float vY;
void main(){vec3 w=uC+uX*aP.x*uS.x+vec3(0.,aP.y*uS.y,0.)+uZ*aP.z*uS.z;vT=aT;vN=aN;vY=w.y;gl_Position=uVP*vec4(w.x,w.y*uFlip,w.z,1.);}`;

export const ITEM_FS = `
in vec2 vT;in vec3 vN;in float vY;out vec4 o;
uniform sampler2D uA,uB;uniform int uKind;uniform vec4 uCol,uCut;uniform vec3 uMix;uniform vec2 uFit;uniform float uFlip,uDim;
${COMMON}
void main(){
  if(uKind==0){
    vec3 c=uCol.rgb;
    if(vN.z>.5){
      if(uMix.x>0.)c=mix(c,texture(uA,vT).rgb,uMix.x);
      if(uMix.y>0.){vec2 q=(vT-.5)*uFit+.5;vec3 f=q==clamp(q,0.,1.)?texture(uB,q).rgb:uCol.rgb;c=mix(c,f,uMix.y);}
      c*=.965+.05*vT.y+uMix.z*.02;
    }else c=vec3(vN.y>.5?.97:vN.y<-.5?.5:.8);
    c*=uDim;
    o=uFlip<0.?vec4(keep(pow(c,vec3(2.2))*.95),1.):vec4(c,1.);
  }else if(uKind==1){
    vec2 d=max(abs(vT-.5)*2.-uCut.xy,0.)/(1.-uCut.xy);float a=1.-smoothstep(0.,1.,length(d));
    o=vec4(uCol.rgb,a*a*uCol.a);
  }else if(uKind==2){
    float a=texture(uA,mix(uCut.xy,uCut.zw,vT)).a;o=vec4(uFlip<0.?keep(uCol.rgb):uCol.rgb,a*uCol.a);
  }else{
    vec3 c=uCol.rgb*(.80+.20*vN.y+.14*abs(vN.z))*(.9+.05*vY)*uDim;o=uFlip<0.?vec4(keep(c),1.):vec4(tone(c),1.);
  }
}`;

/** A box from -0.5 to 0.5: the first six indices are its front. */
export function unitBox() {
  const v: number[] = [], i: number[] = [];
  const f = (n: Vec3, a: Vec3, b: Vec3) => {
    const k = v.length / 8;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(...[0, 1, 2].map((j) => (n[j] + a[j] * s + b[j] * t) / 2), ...n, (s + 1) / 2, (t + 1) / 2);
    i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  f([0, 0, 1], [1, 0, 0], [0, 1, 0]); f([1, 0, 0], [0, 0, -1], [0, 1, 0]); f([-1, 0, 0], [0, 0, 1], [0, 1, 0]);
  f([0, 1, 0], [1, 0, 0], [0, 0, -1]); f([0, -1, 0], [1, 0, 0], [0, 0, 1]); f([0, 0, -1], [-1, 0, 0], [0, 1, 0]);
  return { v: new Float32Array(v), i: new Uint16Array(i) };
}
