import { random } from '../landscape';
import type { Star } from './shapes';

// 烟花渲染：所有粒子的位置都由时间直接算出，不保存逐帧状态，因此可以任意跳转、暂停。
// 先画到离屏纹理，再做辉光和倒影；上层以 screen 方式把这块画布叠在背景上。
const LAYOUT = `
layout(location=0) in vec3 aDir;
layout(location=1) in vec4 aRnd;
layout(location=2) in vec3 aSeg; // 拖尾位置、左右侧、分组
`;
const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform float uDpr;
vec4 clip(vec2 p){ return vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.); }
`;
const FRAG_SPARK = `#version 300 es
precision highp float; precision highp int;
in vec4 vCol; in float vSide; uniform int uPass; out vec4 o;
void main(){
  if(uPass==0){ float a=1.-abs(vSide); o=vec4(vCol.rgb*vCol.a*a*sqrt(a),1.); return; }
  float d=length(gl_PointCoord-.5)*2.;
  if(d>1.) discard;
  float glow=exp(-d*d*5.)*(1.-d), core=smoothstep(.42,.05,d);
  o=vec4((vCol.rgb*glow+mix(vCol.rgb,vec3(1.),.3)*core*1.25)*vCol.a,1.);
}`;
const STAR = HEAD + LAYOUT + `
uniform vec2 uOrigin; uniform vec3 uA,uB,uC;
uniform float uAge,uRadius,uDrag,uGrav,uLife,uTrail,uWidth,uSize,uSpin,uYaw,uShape,uGlit,uBright,uFlap;
uniform int uPass;
out vec4 vCol; out float vSide;
vec2 at(float t){
  float s=1.-exp(-uDrag*t);
  vec3 d=aDir;
  if(uFlap>0.) d.x*=.8+.2*cos(t*7.);
  float c=cos(uSpin), n=sin(uSpin);
  d.xy=vec2(d.x*c-d.y*n, d.x*n+d.y*c);
  c=cos(uYaw); n=sin(uYaw);
  d=vec3(d.x*c+d.z*n, d.y, d.z*c-d.x*n);
  vec2 q=d.xy/(1.-.17*d.z)*s*uRadius;
  q+=vec2(.018,uGrav)*uRadius*t*t;
  return uOrigin+q;
}
void main(){
  float life=uLife*(.62+.38*aRnd.x);
  float t=uAge-aRnd.w*.05;
  vSide=aSeg.y;
  if(t<=0.||t>life){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; vCol=vec4(0.); return; }
  float back=min(t, uTrail*(.6+.7*aRnd.y));
  float te=t-aSeg.x*back;
  vec2 p=at(te);
  float k=t/life;
  float fade=smoothstep(0.,.05,t)*pow(1.-k,.8)*(1.-smoothstep(.8,1.,k));
  vec3 col;
  if(uShape>.5) col=aSeg.z<.5?uA:aSeg.z<1.5?uB:uC;
  else {
    // 颜色既随时间推进，也沿球面有落差，看上去像渐变色在流动。
    float g=k*1.15+.22*aDir.y+.1*(aRnd.z-.5);
    col=mix(uA,uB,smoothstep(.12,.5,g));
    col=mix(col,uC,smoothstep(.55,.95,g));
    if(aSeg.z>.5) col=mix(uC,vec3(1.),.25);
  }
  col=mix(vec3(1.,.96,.9),col,smoothstep(0.,.22,t));
  float a=fade*uBright;
  if(uGlit>0.&&aRnd.z>.45){
    float late=smoothstep(.45,.7,k);
    float hit=pow(max(0.,sin(t*(19.+11.*aRnd.y)+aRnd.x*91.)),8.);
    a*=1.+late*uGlit*(hit*3.4-.6);
  }
  if(uPass==0){
    vec2 dir=at(te+.02)-at(max(0.,te-.02));
    float len=length(dir);
    vec2 nrm=len>.001?vec2(-dir.y,dir.x)/len:vec2(0.);
    p+=nrm*aSeg.y*(uWidth*(1.-aSeg.x*.75)+.35)*uDpr;
    vCol=vec4(col,a*pow(1.-aSeg.x,1.6)*.62);
  } else {
    gl_PointSize=uSize*uDpr*(.65+.7*aRnd.y)*(.75+.25*(1.-k));
    vCol=vec4(col,a*(.8+.2*sin(t*9.+aRnd.z*60.)));
  }
  gl_Position=clip(p);
}`;
const RISE = HEAD + LAYOUT + `
uniform vec2 uFrom,uTo; uniform vec3 uA; uniform float uAge,uDur,uSize,uSeed; uniform int uPass;
out vec4 vCol; out float vSide;
vec2 at(float t){
  float k=clamp(t/uDur,0.,1.), e=1.-(1.-k)*(1.-k);
  vec2 p=mix(uFrom,uTo,e);
  p.x+=sin(k*9.+uSeed*40.)*2.4*uDpr*(1.-k);
  return p;
}
void main(){
  vSide=aSeg.y;
  float gone=1.-smoothstep(uDur,uDur+.35,uAge);
  vec3 gold=vec3(1.,.72,.36);
  if(uPass==0){
    float te=min(uAge,uDur)-aSeg.x*.42;
    vec2 p=at(max(0.,te)), dir=at(max(0.,te)+.02)-at(max(0.,te-.02));
    vec2 n=length(dir)>.001?normalize(vec2(-dir.y,dir.x)):vec2(1.,0.);
    p+=n*aSeg.y*(uSize*(1.-aSeg.x)+.4)*uDpr;
    vCol=vec4(mix(mix(uA,vec3(1.),.45),gold,aSeg.x),(te>0.?1.:0.)*pow(1.-aSeg.x,1.8)*gone);
    gl_Position=clip(p); gl_PointSize=1.;
  } else {
    // 尾焰掉落的火星，最前面一粒是弹头。
    bool lead=aRnd.w<.03;
    float born=lead?min(uAge,uDur):aRnd.x*uDur, t=uAge-born;
    if(t<0.||t>.55||(lead&&uAge>uDur)){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; vCol=vec4(0.); return; }
    vec2 p=at(born);
    if(!lead) p+=vec2((aRnd.y-.5)*26.*t,60.*t*t+8.*t)*uDpr;
    gl_PointSize=(lead?7.+uSize*3.:2.+2.4*aRnd.z)*uDpr;
    vCol=vec4(lead?mix(uA,vec3(1.),.6):gold,lead?1.:(1.-t/.55)*.75);
    gl_Position=clip(p);
  }
}`;
// 文字：每个字从自己的中心炸开，停留时有一道光扫过，最后散成金色火星。
const GLYPH = HEAD + `
layout(location=0) in vec4 aPos; // 目标位置、字心
layout(location=1) in vec4 aRnd;
layout(location=2) in vec3 aSeg; // 第几个字、是否描边、横向位置 0..1
layout(location=3) in vec4 aInk; // 表情自己的颜色
uniform vec2 uOrigin; uniform vec3 uA,uB,uC;
uniform float uAge,uHold,uStep,uScale,uZoom,uSize,uBright,uSoft,uBeat,uRush;
uniform int uPass;
out vec4 vCol; out float vSide;
void main(){
  vSide=0.;
  float t=uAge-aSeg.x*uStep-aRnd.w*.07;
  float r=max(0.,(uAge-uHold)*uRush-aRnd.x*.3-aSeg.z*.15);
  if(t<=0.||r>1.2){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; vCol=vec4(0.); return; }
  float k=clamp(t/.62,0.,1.), e=1.-pow(1.-k,4.);
  vec2 d=aPos.xy-aPos.zw;
  float curl=(1.-e)*(aRnd.y-.5)*2.6;
  d=mat2(cos(curl),sin(curl),-sin(curl),cos(curl))*d;
  vec2 p=aPos.zw+d*e*(1.+.22*sin(min(1.,t/.8)*3.14159)*(1.-k*.35));
  p*=1.+uZoom*smoothstep(0.,uHold,uAge)+uBeat*.02;
  p+=vec2(sin(t*2.+aRnd.x*40.),cos(t*2.3+aRnd.y*40.))*.0045;
  p+=normalize(p+vec2(.001))*r*.12*(aRnd.y+.2)+vec2((aRnd.z-.5)*.35*r,(.22+.5*aRnd.y)*r*r);
  float fade=smoothstep(0.,.08,t)*(1.-smoothstep(.12,1.1,r));
  float sweep=exp(-pow((aSeg.z*1.3-(uAge-1.)*.75)*4.5,2.));
  vec3 col=mix(uA,uB,smoothstep(.1,.9,aSeg.z+.16*aPos.y));
  col=mix(col,vec3(1.),aSeg.y*.1+sweep*.5+(1.-smoothstep(0.,.4,t))*.7);
  col=mix(col,pow(aInk.rgb,vec3(2.1)),aInk.a*smoothstep(.1,.5,t));
  col=mix(col,uC,smoothstep(.1,.7,r)*.85);
  float tw=uSoft>.5?.92:.82+.18*sin(t*(5.+7.*aRnd.z)+aRnd.x*70.);
  vCol=vec4(col,fade*tw*uBright*(aSeg.y>.5?1.:.8)*(1.+sweep*.7));
  gl_PointSize=uSize*uDpr*(.8+.4*aRnd.y)*(aSeg.y>.5?1.:.85)*(1.+(1.-k)*.8+(aRnd.z>.965?.9:0.));
  gl_Position=clip(uOrigin+p*uScale);
}`;
// 飘在空中的东西：樱花瓣，以及许愿时向光点汇聚的星尘。
const DRIFT = HEAD + LAYOUT + `
uniform vec2 uOrigin; uniform vec3 uA,uB; uniform float uAge,uAmount,uMode,uFloor;
out vec4 vCol; out float vTurn; out float vFlat;
void main(){
  vTurn=0.; vFlat=1.;
  vec2 p; float a;
  if(uMode<.5){
    float sp=.075+.05*aRnd.y, u=fract(aRnd.x+uAge*sp);
    p=vec2((aRnd.z*1.24-.12)*uRes.x+sin(uAge*(.7+aRnd.w)+aRnd.y*30.)*uRes.x*.045+u*uRes.x*.08, uFloor*(u*1.1-.06));
    a=smoothstep(0.,.1,u)*(1.-smoothstep(.82,1.,u))*uAmount*step(aRnd.w,.25+uAmount*.75);
    vTurn=uAge*(1.+2.*aRnd.y)*(aRnd.x>.5?1.:-1.)+aRnd.z*6.; vFlat=.45+.55*abs(sin(uAge*(1.1+aRnd.w*1.6)+aRnd.y*9.));
    gl_PointSize=(6.+8.*aRnd.y*aRnd.y)*uDpr;
    a*=.62;
  } else {
    float u=fract(aRnd.x+uAge*(.45+.5*aRnd.y)), e=1.-u*u;
    float ang=aRnd.z*6.2832+u*2.4, far=(90.+220.*aRnd.w)*uDpr;
    p=uOrigin+vec2(cos(ang),sin(ang)*.9)*far*e;
    a=smoothstep(0.,.25,u)*uAmount*step(aRnd.y,.15+uAmount);
    gl_PointSize=(2.4+3.4*u)*uDpr;
  }
  vCol=vec4(mix(uA,uB,aRnd.y),a);
  gl_Position=clip(p);
}`;
const FRAG_DRIFT = `#version 300 es
precision highp float; precision highp int; in vec4 vCol; in float vTurn; in float vFlat; uniform float uMode; out vec4 o;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  if(uMode>.5){ float d=length(q); o=vec4(vCol.rgb*vCol.a*max(0.,1.-d)*1.4,1.); return; }
  q=mat2(cos(vTurn),sin(vTurn),-sin(vTurn),cos(vTurn))*q; q.x/=vFlat;
  // 花瓣：两段圆弧相交，外缘有一个小缺口。
  float body=max(length(q-vec2(.42,0.)),length(q+vec2(.42,0.)))-.95;
  float notch=.2-length(q-vec2(0.,-.86));
  float a=1.-smoothstep(-.06,.05,max(body,notch));
  o=vec4(mix(vCol.rgb,vec3(1.),.25*(q.y+.5))*a*vCol.a,1.);
}`;
const HALO = HEAD + `
layout(location=0) in vec2 aQ; uniform vec2 uOrigin; uniform float uRadius; out vec2 vQ;
void main(){ vQ=aQ; gl_Position=clip(uOrigin+aQ*uRadius); }`;
const FRAG_HALO = `#version 300 es
precision highp float; precision highp int; in vec2 vQ; uniform vec3 uA; uniform float uAmount,uMode; out vec4 o;
void main(){
  float d=length(vQ); if(d>1.) discard;
  float a=uMode<.5?pow(1.-d,2.4):exp(-pow((d-.86)*16.,2.))*(1.-d*.4);
  if(uMode>1.5) a=pow(1.-d,2.)*.7+smoothstep(.22,.05,d)*2.;
  o=vec4(uA*a*uAmount,1.);
}`;
const QUAD = `#version 300 es
layout(location=0) in vec2 aQ; out vec2 vUv; void main(){ vUv=aQ*.5+.5; gl_Position=vec4(aQ,0.,1.); }`;
const BLUR = `#version 300 es
precision highp float; precision highp int; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uStepPx; out vec4 o;
void main(){
  vec3 c=texture(uTex,vUv).rgb*.227;
  c+=(texture(uTex,vUv+uStepPx*1.385).rgb+texture(uTex,vUv-uStepPx*1.385).rgb)*.316;
  c+=(texture(uTex,vUv+uStepPx*3.231).rgb+texture(uTex,vUv-uStepPx*3.231).rgb)*.0703;
  o=vec4(c,1.);
}`;
const FINAL = `#version 300 es
precision highp float; precision highp int; in vec2 vUv; uniform sampler2D uTex,uGlow; uniform vec2 uRes;
uniform float uHorizon,uMirror,uPool,uTime,uFlash; uniform vec3 uFlashColor; out vec4 o;
vec3 pick(vec2 p,float sharp){ vec2 u=vec2(p.x,1.-p.y); return texture(uTex,u).rgb*sharp+texture(uGlow,u).rgb*.95; }
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y); float H=uHorizon; vec3 c;
  if(p.y<H){ c=pick(p,1.); c+=uFlashColor*uFlash*(1.-.5*distance(p,vec2(.5,.33))); }
  else {
    float v=(p.y-H)/(1.-H);
    float row=floor(p.y*uRes.y/(1.5+v*3.));
    float wob=(sin(row*1.7+uTime*2.1)+sin(row*.61-uTime*3.2))*(.0025+v*.02);
    vec2 q=vec2(p.x+wob,H-(p.y-H)*(H/(1.-H))*.92);
    c=pick(q,.55)*uMirror*(.8-.5*v)*(.72+.28*sin(row*2.3+uTime*2.6));
    c+=texture(uGlow,vec2(p.x,1.-(H-(p.y-H)*1.6))).rgb*uPool*.32*(1.-v);
    c+=uFlashColor*uFlash*.3;
  }
  c=1.-exp(-c*1.75);
  float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  o=vec4(c+(n-.5)/255.,1.);
}`;

type Uniforms = Record<string, number | number[] | boolean | undefined>;
type Mesh = { vao: WebGLVertexArrayObject; count: number; indexed: boolean; free: () => void };
export type Burst = { tail: Mesh; heads: Mesh };
type Target = { texture: WebGLTexture; frame: WebGLFramebuffer; w: number; h: number };

/** 建不出来时返回 null，由调用方退回 2D 画法。lost 在上下文丢失时调用。 */
export function createSparks(lost: () => void) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const drop = (event: Event) => {
    event.preventDefault();
    lost();
  };
  canvas.addEventListener('webglcontextlost', drop);
  try {
    return { canvas, ...build(gl, canvas), dispose() {
      canvas.removeEventListener('webglcontextlost', drop);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } };
  } catch (error) {
    // 个别驱动编译着色器会失败，流程照常，只是换成 2D 烟花。
    console.warn('Fireworks fall back to 2D', error);
    canvas.removeEventListener('webglcontextlost', drop);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
}
export type Sparks = NonNullable<ReturnType<typeof createSparks>>;

function build(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement) {
  const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  let W = 1, H = 1, ratio = 1;
  let targets: Target[] = [];

  function program(vs: string, fs: string) {
    const p = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source.trim());
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'shader');
    const where = new Map<string, [WebGLUniformLocation, number]>();
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(p, i)!;
      where.set(name, [gl.getUniformLocation(p, name)!, type]);
    }
    const set = (values: Uniforms) => {
      for (const key in values) {
        const u = where.get(key), v = values[key];
        if (!u || v === undefined) continue;
        if (u[1] === gl.FLOAT) gl.uniform1f(u[0], Number(v));
        else if (u[1] === gl.FLOAT_VEC2) gl.uniform2fv(u[0], v as number[]);
        else if (u[1] === gl.FLOAT_VEC3) gl.uniform3fv(u[0], v as number[]);
        else gl.uniform1i(u[0], Number(v));
      }
    };
    return {
      set,
      use(values: Uniforms) {
        gl.useProgram(p);
        set({ uRes: [W, H], uDpr: ratio });
        set(values);
      }
    };
  }
  const star = program(STAR, FRAG_SPARK), rise = program(RISE, FRAG_SPARK), glyph = program(GLYPH, FRAG_SPARK);
  const drift = program(DRIFT, FRAG_DRIFT), halo = program(HALO, FRAG_HALO), blur = program(QUAD, BLUR), final = program(QUAD, FINAL);

  function mesh(data: number[], sizes: number[], index?: number[]): Mesh {
    const vao = gl.createVertexArray()!, vbo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const stride = sizes.reduce((a, b) => a + b) * 4;
    let offset = 0, ibo: WebGLBuffer | null = null;
    sizes.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, offset);
      offset += n * 4;
    });
    if (index) {
      ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return {
      vao, count: index ? index.length : data.length / (stride / 4), indexed: !!index,
      free() {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(vbo);
        if (ibo) gl.deleteBuffer(ibo);
      }
    };
  }
  const draw = ({ vao, count, indexed }: Mesh, mode: number = indexed ? gl.TRIANGLES : gl.POINTS) => {
    gl.bindVertexArray(vao);
    if (indexed) gl.drawElements(mode, count, gl.UNSIGNED_SHORT, 0);
    else gl.drawArrays(mode, 0, count);
  };
  const quad = mesh([-1, -1, 1, -1, -1, 1, 1, 1], [2]);
  // 一种烟花只建一次网格：每颗星一条渐细的拖尾，加一个亮头。
  function burst(stars: Star[], seg: number): Burst {
    const tail: number[] = [], heads: number[] = [], index: number[] = [];
    for (const { dir, rnd, group } of stars) {
      const base = tail.length / 10;
      for (let i = 0; i <= seg; i++) for (const side of [-1, 1]) tail.push(...dir, ...rnd, i / seg, side, group);
      for (let i = 0; i < seg; i++) {
        const a = base + i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      heads.push(...dir, ...rnd, 0, 0, group);
    }
    return { tail: mesh(tail, [3, 4, 3], index), heads: mesh(heads, [3, 4, 3]) };
  }
  const seeded = random(0.377);
  const four = () => [seeded(), seeded(), seeded(), seeded()];
  const ember = burst([{ dir: [0, 0, 0], rnd: four(), group: 0 }], 26);
  ember.heads.free();
  ember.heads = mesh(Array.from({ length: 46 }, (_, i) => [0, 0, 0, seeded(), seeded(), seeded(), i ? 0.1 + seeded() * 0.9 : 0, 0, 0, 0]).flat(), [3, 4, 3]);
  const dust = mesh(Array.from({ length: 260 }, () => [0, 0, 0, ...four(), 0, 0, 0]).flat(), [3, 4, 3]);

  function target(w: number, h: number): Target {
    const texture = gl.createTexture()!, frame = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame, w, h };
  }
  return {
    burst,
    glyphs: (data: number[]) => mesh(data, [4, 4, 3, 4]),
    resize(width: number, height: number, scale: number) {
      const w = Math.max(2, Math.round(width * scale)), h = Math.max(2, Math.round(height * scale));
      ratio = scale;
      if (w === W && h === H) return;
      W = canvas.width = w;
      H = canvas.height = h;
      for (const t of targets) {
        gl.deleteTexture(t.texture);
        gl.deleteFramebuffer(t.frame);
      }
      const q = Math.max(2, Math.round(3 * scale));
      targets = [target(W, H), target(Math.ceil(W / q), Math.ceil(H / q)), target(Math.ceil(W / q), Math.ceil(H / q))];
    },
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].frame);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
    },
    star(template: Burst, u: Uniforms) {
      star.use({ ...u, uPass: 0 });
      draw(template.tail);
      star.set({ uPass: 1 });
      draw(template.heads);
    },
    rise(u: Uniforms) {
      rise.use({ ...u, uPass: 0 });
      draw(ember.tail);
      rise.set({ uPass: 1 });
      draw(ember.heads);
    },
    glyph(m: Mesh, u: Uniforms) {
      glyph.use({ ...u, uPass: 1 });
      draw(m);
    },
    drift(u: Uniforms) {
      drift.use(u);
      draw(dust);
    },
    halo(u: Uniforms) {
      halo.use({ uMode: 0, ...u });
      draw(quad, gl.TRIANGLE_STRIP);
    },
    end(u: Uniforms) {
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      let source = targets[0];
      for (const [i, spread] of [[1, 1], [2, 1], [1, 2.4], [2, 2.4]]) {
        const t = targets[i];
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
        gl.viewport(0, 0, t.w, t.h);
        gl.bindTexture(gl.TEXTURE_2D, source.texture);
        blur.use({ uTex: 0, uStepPx: i === 1 ? [spread / t.w, 0] : [0, spread / t.h] });
        draw(quad, gl.TRIANGLE_STRIP);
        source = t;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.bindTexture(gl.TEXTURE_2D, targets[0].texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, source.texture);
      final.use({ uTex: 0, uGlow: 1, ...u });
      draw(quad, gl.TRIANGLE_STRIP);
      gl.activeTexture(gl.TEXTURE0);
    }
  };
}
export type { Mesh };
