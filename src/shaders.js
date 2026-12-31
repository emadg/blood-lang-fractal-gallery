const VS = `#version 300 es
void main(){ gl_Position = vec4(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp usampler2DArray;
`;

// One slice of iterations. Each pixel tracks only its tiny distance from the reference orbit, as
// w * 2^e, so 32-bit floats keep working at any depth. When a pixel comes nearer to zero than to
// the reference it restarts against the orbit of zero, which avoids the usual glitches.
const STEP = HEAD + `
uniform usampler2D uS; uniform sampler2D uO;
uniform vec2 uSize, uJit, uOff; uniform float uM; uniform vec2 uRot;
uniform int uE, uN, uSteps, uEnd;
out uvec4 o;
float p2(int n){ return n < -126 ? 0. : uintBitsToFloat(uint(min(n,127)+127)<<23); }
vec2 mul(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
void norm(inout vec2 w, inout int e){
  float m = max(abs(w.x),abs(w.y));
  if (m>0. && (m>1024. || m<.0009765625)) { int k = int(floor(log2(m))); k = clamp(k,-120,120); w *= p2(-k); e += k; }
}
vec4 ref(int m){ return texelFetch(uO, ivec2(m&2047, m>>11), 0); }
void main(){
  vec2 px = gl_FragCoord.xy + uJit - .5*uSize;
  px = vec2(px.x*uRot.x-px.y*uRot.y, px.x*uRot.y+px.y*uRot.x);
  vec2 dc = (px*2./min(uSize.x,uSize.y))*uM + uOff;
  vec2 w; int e, m;
  if (uN==0) { w = vec2(0); e = uE; m = 0; }
  else { uvec4 s = texelFetch(uS, ivec2(gl_FragCoord.xy), 0); if (s.w==0xffffffffu) { o = s; return; }
    w = vec2(uintBitsToFloat(s.x), uintBitsToFloat(s.y)); e = int(s.z); m = int(s.w); }
  vec4 Z = ref(m);
  for (int i=0; i<uSteps; i++) {
    int ez = int(Z.z), k; vec2 t;
    if (ez < -20 || e > -20) {
      int km = max(ez,e); vec2 a = Z.xy*p2(ez-km), b = w*p2(e-km);
      t = mul(w, 2.*a+b); k = e+km;
      if (k>=uE) { w = t + dc*p2(uE-k); e = k; } else { w = t*p2(k-uE) + dc; e = uE; }
    } else {
      vec2 z = Z.xy*p2(ez), b = w*p2(e);
      t = mul(w, 2.*z+b);
      w = t + dc*p2(uE-e);
    }
    norm(w,e);
    m++; Z = ref(m); ez = int(Z.z);
    int km = max(ez,e); vec2 b = w*p2(e-km), f = Z.xy*p2(ez-km)+b;
    float ff = dot(f,f);
    if (km > -2) { float r2 = ff*p2(2*km); if (r2 > 65536.) {
      float mu = float(uN+i+2) - log2(.5*log2(r2));
      o = uvec4(floatBitsToUint(max(mu,0.)), floatBitsToUint(atan(f.y,f.x)), 0u, 0xffffffffu); return; } }
    if (ff < dot(b,b) || m == uEnd) { w = f; e = km; m = 0; norm(w,e); Z = ref(m); }
  }
  o = uvec4(floatBitsToUint(w.x), floatBitsToUint(w.y), uint(e), uint(m));
}`;

const KEEP = HEAD + `
uniform usampler2D uS; uniform float uOpen; uniform vec2 uGrid; out uvec4 o;
void main(){ uvec4 s = texelFetch(uS, ivec2(uGrid.x>0. ? gl_FragCoord.xy*uGrid : gl_FragCoord.xy), 0);
  o = s.w==0xffffffffu ? uvec4(s.xy,0u,0u) : uvec4(floatBitsToUint(uOpen),0u,0u,0u); }`;

const COLOUR = HEAD + `
uniform usampler2DArray uR; uniform sampler2D uP; uniform int uCount; uniform ivec2 uLim;
uniform float uLo, uHi, uBands, uShift, uRelief; uniform vec3 uInk; out vec4 o;
uniform float uSnow, uSlack; uniform vec2 uRot, uSize, uAt, uPer; uniform vec4 uFit;
// The snowman: p is a position in the whole set, or in a tiny copy, measured from its centre.
// Turned clockwise, the main body is the big ball, the disc at -1 the head, the bulb above it the hat.
float disc(vec2 p, vec2 c, float r, float w){ return 1.-smoothstep(r-w, r+w, length(p-c)); }
float slab(vec2 p, vec2 a, vec2 b, float w){ vec2 d = max(a-p, p-b); return 1.-smoothstep(-w, w, max(d.x,d.y)); }
vec2 times(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
// Copies are slightly bent. This straightens one, so that its hands land where the whole set has them.
// Far from the copy the bend means nothing, and could fold a second snowman into the picture: no clothes there.
vec2 straighten(vec2 u){ vec2 by = times(times(u, u+vec2(1,0)), uFit.xy + times(uFit.zw, u)); return dot(by,by) > .12 ? vec2(9) : u + by; }
// Only the ball, head, hat and hands wear anything. Other copies nearby stay plain snow.
vec3 snowman(vec2 p, float w, float slack){
  vec2 k = p/(1.+slack), u = vec2(k.x-.25, k.y); float q2 = dot(u,u), g = abs(p.y);
  bool part = q2*(q2+u.x) < .25*u.y*u.y + slack*.02 || length(p-vec2(-1,0)) < .2502+slack*.4 || length(p-vec2(-1.3107,0)) < .06+slack*.4 || length(vec2(p.x+.1226,g-.7449)) < .096+slack*.4;
  if (!part) return vec3(.95,.98,1.);
  bool head = p.x < -.75; vec2 q = head ? (p-vec2(-1,0))/.25 : (p-vec2(-.2,0))/.62;
  float lit = clamp(.62 - .3*q.x - .28*q.y - .3*dot(q,q)*max(0.,.35+q.x+q.y), 0., 1.);
  vec3 c = mix(vec3(.55,.72,.9), vec3(1.), smoothstep(.0,.62,lit));
  vec3 coal = vec3(.09,.1,.13), red = vec3(.86,.13,.17), y = vec3(1.,.93,.8); float m = abs(p.y);
  float knit = .86+.14*step(.5, fract(p.y*34.+p.x*20.));
  c = mix(c, mix(red, y, step(.72, fract(p.y*13.)))*knit, slab(p, vec2(-.835,-1), vec2(-.665,1), w));
  c = mix(c, mix(red, y, step(.72, fract(p.x*13.)))*knit, slab(p, vec2(-.68,.055), vec2(-.4,.145), w));
  for (int i=0; i<3; i++) c = mix(c, coal, disc(p, vec2(-.33+.19*float(i),0), .032, w));
  c = mix(c, coal, disc(vec2(p.x,m), vec2(-1.085,.085), .026, w));
  for (int i=0; i<3; i++) { float a = .27*float(i)+.0; c = mix(c, coal, disc(vec2(p.x,m), vec2(-1.02+.125*cos(a), .125*sin(a)*1.25), .0125, w)); }
  float n = clamp((p.y+.018)/.15,0.,1.), h = .03*(1.-n);
  c = mix(c, vec3(1.,.48,.1)*(.9+.1*step(.5,fract(n*5.))), (1.-smoothstep(h-w,h+w,abs(p.x+1.03+.012*n)))*step(-.018,p.y)*step(p.y,.132));
  c = mix(c, coal*1.4, 1.-smoothstep(-1.25-w,-1.25+w,p.x));
  c = mix(c, red, slab(p, vec2(-1.285,-1), vec2(-1.262,1), w));
  vec2 o = vec2(p.x-.25, p.y); float o2 = dot(o,o);          // mittens fill the side balls and stop at the body
  if (o2*(o2+o.x) >= .25*o.y*o.y) c = mix(c, red*knit, disc(vec2(p.x,m), vec2(-.1226,.7449), .112+slack*.4, w));
  return c;
}
float mu(ivec2 p, int l){ return uintBitsToFloat(texelFetch(uR, ivec3(clamp(p,ivec2(0),uLim),l), 0).x); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); vec3 sum = vec3(0); float a = 1.;
  for (int l=0; l<uCount; l++) {
    float v = mu(p,l); vec3 c = uInk;
    if (uSnow>0. && v<0. && v>-1.5) { vec2 s = (gl_FragCoord.xy-.5*uSize)*2./min(uSize.x,uSize.y); s = vec2(s.x*uRot.x-s.y*uRot.y, s.x*uRot.y+s.y*uRot.x);
      c = snowman(straighten(uAt+times(s, uPer)), max(length(uPer)*1.5/min(uSize.x,uSize.y), 1e-6), uSlack); }
    if (v < -1.5) { a = 0.; c = vec3(0); }
    else if (v >= 0.) {
      float x = (v-uLo)/max(uHi-uLo,.5);
      x = x>0. ? log2(1.+3.*x)*.5 : x*2.164;
      c = texture(uP, vec2(x*uBands+uShift,.5)).rgb;
      float l0=mu(p-ivec2(1,0),l), l1=mu(p+ivec2(1,0),l), d0=mu(p-ivec2(0,1),l), d1=mu(p+ivec2(0,1),l);
      vec2 g = vec2((l1<0.?v:l1)-(l0<0.?v:l0), (d1<0.?v:d1)-(d0<0.?v:d0));
      float gl = length(g); g *= 1.6/(.18+gl);
      vec3 n = normalize(vec3(-g*uRelief, 1.));
      float d = dot(n, normalize(vec3(-.55,.62,.75)))/.7;
      c = c*mix(1.,d,min(1.,uRelief*1.4)) + pow(max(dot(n,normalize(vec3(-.35,.4,.95))),0.),24.)*uRelief*.14;
    }
    c = clamp(c,0.,1.); sum += c*c;
  }
  o = vec4(sqrt(sum/float(uCount))*a, a);
}`;

const SHOW = HEAD + `
uniform sampler2D uA, uB; uniform vec3 uTA, uTB; uniform vec2 uRA, uRB; uniform vec4 uDA, uDB; uniform vec2 uSize; uniform vec3 uBack; uniform float uTime; out vec4 o;
float rnd(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
// T: offset.xy, scale.  R: how far the view has turned since.  D: used region in pixels, texture size.
vec4 get(sampler2D s, vec3 T, vec4 D, vec2 R, vec2 q){
  q = vec2(q.x*R.x-q.y*R.y, q.x*R.y+q.y*R.x);
  if (D.x < 1.) return vec4(0);
  vec2 u = (q*T.z + T.xy)*min(D.x,D.y)*.5 + .5*D.xy;
  if (any(lessThan(u,vec2(0))) || any(greaterThan(u,D.xy))) return vec4(0);
  return texture(s, clamp(u,vec2(.5),D.xy-.5)/D.zw);
}
void main(){
  vec2 q = (gl_FragCoord.xy-.5*uSize)*2./min(uSize.x,uSize.y);
  vec4 a = get(uA,uTA,uDA,uRA,q), b = get(uB,uTB,uDB,uRB,q);
  vec3 c = uBack; c = c*(1.-a.a)+a.rgb; c = c*(1.-b.a)+b.rgb;
  if (uTime >= 0.) for (int i=0; i<6; i++) {
    float k = float(i), s = 2.6+k*1.9; vec2 u = q*s; u.y += uTime*(1.15+.12*k); u.x += .35*sin(uTime*.5+k*1.7+u.y*.35)+k*7.3;
    vec2 g = floor(u); float h = rnd(g+k*17.); vec2 d = fract(u)-.5-.32*(vec2(h, rnd(g+3.1+k))*2.-1.);
    float r = .045+.075*fract(h*7.7); c = mix(c, vec3(1), smoothstep(r, r*.25, length(d))*(.95-.09*k)*step(.35,h));
  }
  o = vec4(c,1);
}`;

