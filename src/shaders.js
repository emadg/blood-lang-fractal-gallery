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
uniform vec2 uSize, uJit, uOff; uniform float uM;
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
float mu(ivec2 p, int l){ return uintBitsToFloat(texelFetch(uR, ivec3(clamp(p,ivec2(0),uLim),l), 0).x); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); vec3 sum = vec3(0); float a = 1.;
  for (int l=0; l<uCount; l++) {
    float v = mu(p,l); vec3 c = uInk;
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
uniform sampler2D uA, uB; uniform vec3 uTA, uTB; uniform vec4 uDA, uDB; uniform vec2 uSize; uniform vec3 uBack; out vec4 o;
// T: offset.xy, scale.  D: used region in pixels, texture size.
vec4 get(sampler2D s, vec3 T, vec4 D, vec2 q){
  if (D.x < 1.) return vec4(0);
  vec2 u = (q*T.z + T.xy)*min(D.x,D.y)*.5 + .5*D.xy;
  if (any(lessThan(u,vec2(0))) || any(greaterThan(u,D.xy))) return vec4(0);
  return texture(s, clamp(u,vec2(.5),D.xy-.5)/D.zw);
}
void main(){
  vec2 q = (gl_FragCoord.xy-.5*uSize)*2./min(uSize.x,uSize.y);
  vec4 a = get(uA,uTA,uDA,q), b = get(uB,uTB,uDB,q);
  vec3 c = uBack; c = c*(1.-a.a)+a.rgb; c = c*(1.-b.a)+b.rgb; o = vec4(c,1);
}`;

