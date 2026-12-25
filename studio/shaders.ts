/** Ray-marched shapes for the two small pictures of the Veldrah page. */
const HEAD = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uShift;
out vec4 outColor;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(ra,rb,h);}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
`;

/** Two cupped hands round a live coal. */
export const COAL = `${HEAD}
float finger(vec3 p, vec3 a, vec3 b, vec3 c, vec3 d, float r){
  float v = cap(p,a,b,r,r*.95);
  v = smin(v, cap(p,b,c,r*.95,r*.86), .035);
  return smin(v, cap(p,c,d,r*.86,r*.7), .03);
}
float hand(vec3 p, float s){
  p.x *= s;
  p.xy = rot(-.16) * p.xy;
  float d = ell(p - vec3(.47,-.3,-.02), vec3(.3,.2,.34));
  d = smin(d, ell(p - vec3(.62,-.42,.02), vec3(.22,.3,.3)), .16);
  d = smin(d, cap(p, vec3(.66,-.5,.0), vec3(.98,-1.15,-.1), .23, .27), .2);
  for (int i=0;i<4;i++){
    float k=float(i);
    float z=-.26+k*.155;
    float l=1.-abs(k-1.3)*.09;
    vec3 a=vec3(.44,-.34,z*.92);
    vec3 b=vec3(.2-.02*k,-.4,z);
    vec3 c=vec3(-.02,-.3+.03*k,z+.02)*vec3(l,1.,1.);
    vec3 e=vec3(-.13*l,-.13+.02*k,z+.03);
    d = smin(d, finger(p,a,b,c,e,.083), .045);
  }
  d = smin(d, finger(p, vec3(.56,-.16,.26), vec3(.42,.0,.36), vec3(.28,.1,.33), vec3(.18,.16,.26), .088), .07);
  return d;
}
float coal(vec3 p){
  p -= vec3(0.,.06,.05);
  p.xz = rot(.5) * p.xz;
  float d = ell(p, vec3(.27,.24,.25));
  d += (fbm(p*5.)-.5)*.13;
  return smax(d, -(abs(p.x*.6+p.y*.5+(fbm(p*4.)-.5)*.3)-.004), .02);
}
float hands(vec3 p){ return min(hand(p,1.), hand(p+vec3(0.,.0,-.05),-1.)); }
float map(vec3 p){ return min(hands(p), coal(p)); }
vec3 nor(vec3 p){vec2 e=vec2(.0015,0.);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
void main(){
  vec2 q=(gl_FragCoord.xy+uShift-.5*uSize)/uSize.y*2.;
  vec3 ro=vec3(0.,1.5,3.9), ta=vec3(0.,-.16,0.);
  vec3 w=normalize(ta-ro),u=normalize(cross(w,vec3(0,1,0))),v=cross(u,w);
  vec3 rd=normalize(q.x*u+(q.y-.06)*v+4.35*w);
  float t=2.2;bool hit=false;
  for(int i=0;i<140;i++){vec3 p=ro+rd*t;float d=map(p);if(d<.0008){hit=true;break;}t+=d*.72;if(t>8.)break;}
  vec3 col=vec3(.012,.006,.005)+vec3(.07,.022,.008)*exp(-dot(q-vec2(0.,.12),q-vec2(0.,.12))*1.5);
  col+=vec3(.05,.018,.01)*fbm(vec3(q*2.2,3.))*(1.-smoothstep(-.6,.9,q.y));
  if(hit){
    vec3 p=ro+rd*t,n=nor(p);
    vec3 L=vec3(0.,.1,.08);
    if(coal(p)<hands(p)){
      float crack=fbm(p*9.+2.);
      float vein=smoothstep(.09,.0,abs(crack-.5));
      float hot=smoothstep(.35,-.2,p.y)*.8+.35;
      col=vec3(.035,.012,.01)*(.5+.5*n.y);
      col+=vec3(1.,.3,.05)*vein*hot*1.5+vec3(1.,.13,.02)*smoothstep(.62,.38,crack)*hot*.5;
      col+=vec3(1.,.55,.16)*pow(vein,4.)*hot;
    }else{
      vec3 l=L-p;float r=length(l);l/=r;
      n=normalize(n+(vec3(noise(p*70.),noise(p*70.+9.),noise(p*70.+20.))-.5)*.16);
      float dif=max(0.,dot(n,l)*.72+.28);
      float occ=1.;for(int i=1;i<5;i++){float h=.05*float(i);occ-=max(0.,h-hands(p+n*h))*1.9/float(i);}
      occ=clamp(occ,0.,1.);
      vec3 skin=vec3(.62,.3,.2);
      col=skin*vec3(1.,.44,.17)*dif*occ*.6/(r*r*2.2+.06);
      float thin=smoothstep(.0,-.09,hands(p-n*.09)+.0);
      col+=vec3(1.,.13,.03)*(1.-thin)*.5*exp(-r*3.2);
      col+=skin*vec3(.16,.13,.14)*max(0.,dot(n,normalize(vec3(-.6,.7,.35))))*.28*occ;
    }
  }
  float g=length(q-vec2(0.,.2));
  col+=vec3(1.,.27,.05)*exp(-g*g*5.)*.16;
  col*=1.-.34*dot(q,q)*.5;
  col=col/(1.+col*.5);
  outColor=vec4(pow(max(col,0.),vec3(1./2.05)),1.);
}`;

/** A cloaked watcher from behind, lit round the edges by the sun ahead. */
export const FIGURE = `${HEAD}
float hair(vec3 p){
  vec3 h=p-vec3(0.,.42,0.);
  h.x-=.05*sin(p.y*1.5+.6);
  float d=ell(h-vec3(0.,.16,-.02),vec3(.35,.42,.4));
  d=smin(d,cap(h,vec3(0.,.0,.0),vec3(.02,-.78,.12),.33,.4),.22);
  d=smin(d,cap(h,vec3(.02,-.78,.12),vec3(-.03,-1.95,.3),.4,.3),.25);
  float ang=atan(h.x,h.z+.2);
  float fall=fbm(vec3(ang*3.4+2.,p.y*.6,1.7));
  float low=smoothstep(.9,-.6,p.y);
  d+=(fall-.5)*.16*mix(.35,1.,low);
  d+=(fbm(vec3(ang*10.+fall*2.,p.y*.9,4.))-.5)*.045;
  return d;
}
float cloak(vec3 p){
  vec3 s=p-vec3(0.,-1.0,-.06);
  float d=ell(s,vec3(1.0,.56,.5));
  vec3 c=vec3(p.x,p.y,p.z*1.8);
  d=smin(d,cap(c,vec3(0.,-1.35,-.1),vec3(0.,-3.4,-.1),.98,1.36)*.6,.4);
  float ang=atan(p.x,p.z+.3);
  d+=(fbm(vec3(ang*2.6,p.y*.8,3.))-.5)*.16+(fbm(p*vec3(2.4,1.2,2.4))-.5)*.05;
  return d;
}
float map(vec3 p){return min(hair(p),cloak(p));}
vec3 nor(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
void main(){
  vec2 q=(gl_FragCoord.xy+uShift-.5*uSize)/uSize.y*2.;
  vec3 ro=vec3(0.,.0,6.),rd=normalize(vec3(q.x,q.y+.05,-4.));
  float t=4.;bool hit=false;
  for(int i=0;i<160;i++){vec3 p=ro+rd*t;float d=map(p);if(d<.0009){hit=true;break;}t+=d*.6;if(t>8.5)break;}
  if(!hit){outColor=vec4(0.);return;}
  vec3 p=ro+rd*t,n=nor(p);
  float edge=1.-max(0.,dot(n,-rd));
  bool locks=hair(p)<cloak(p);
  float weave=.8+.4*noise(p*vec3(80.));
  float left=max(0.,dot(n,normalize(vec3(-1.,.12,-.05))));
  float right=max(0.,dot(n,normalize(vec3(1.,.2,-.05))));
  float top=max(0.,dot(n,normalize(vec3(0.,1.,0.))));
  float rim=pow(edge,locks?1.9:3.);
  vec3 col=(locks?vec3(.07,.028,.012):vec3(.022,.008,.008))*weave*(.35+.65*max(0.,n.y));
  col+=(locks?vec3(1.,.5,.17):vec3(1.,.34,.09))*rim*(left*1.6+right*1.1+top*1.2)*weave*(locks?1.:.62);
  col+=(locks?vec3(.6,.24,.08):vec3(.3,.08,.03))*(pow(left,2.)*.24+pow(right,2.)*.13)*weave;
  if(locks)col*=vec3(1.12,.84,.5);
  col*=mix(1.,.42,smoothstep(-.7,-2.2,p.y));
  col=col/(1.+col*.45);
  outColor=vec4(pow(max(col,0.),vec3(1./2.1)),1.);
}`;
