// All GLSL. Coordinates are "virtual pixels": 1080 high, W wide, y down.
window.AeroShaders = (() => {
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform float W, T; uniform vec4 uMus; /* bass mid high kick */ uniform vec4 uTod; /* day dusk night energy */
uniform vec3 uGrade; uniform vec2 uSun;
#define PI 3.14159265
vec3 grade(vec3 c){ vec3 g=c*uGrade; return mix(g,dot(c,vec3(.34,.54,.12))*vec3(.25,.37,.64),.36*uTod.z); }
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.1)*.27+vn(p*4.1+3.7)*.15+vn(p*8.3)*.08; }
`;
  const QUADV = `
uniform vec4 uRect; out vec2 p; out vec2 uv;
void main(){ uv=vec2(gl_VertexID&1,(gl_VertexID>>1)&1); p=uRect.xy+uv*uRect.zw; gl_Position=vec4(p.x/W*2.-1.,1.-p.y/540.,0,1); }`;
  const HEIGHT = `
uniform sampler2D uH; /* r front line, g back line, b loudness here */
vec4 hAt(float x){ float u=clamp(x/W,0.,1.)*float(textureSize(uH,0).x-1); int i=int(floor(u)), m=textureSize(uH,0).x-1; float t=u-floor(u);
  vec4 a=texelFetch(uH,ivec2(max(i-1,0),0),0),b=texelFetch(uH,ivec2(i,0),0),c=texelFetch(uH,ivec2(min(i+1,m),0),0),d=texelFetch(uH,ivec2(min(i+2,m),0),0);
  return b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a))); }
`;
  // Glossy desktop-globe Earth. q in the unit disc, y down.
  const EARTH = `
uniform sampler2D uEarth;
vec3 earth(vec2 q,float rot,float lights){
  float r2=dot(q,q), z=sqrt(max(0.,1.-r2)); vec3 n=vec3(q.x,-q.y,z);
  float ct=cos(.36),st=sin(.36); n=vec3(n.x,n.y*ct+n.z*st,n.z*ct-n.y*st);
  float lon=atan(n.x,n.z)+rot, lat=asin(clamp(n.y,-1.,1.));
  float m=textureLod(uEarth,vec2(fract(lon/(2.*PI)+.5),.5-lat/PI),0.).r;
  float land=smoothstep(.40,.60,m), shore=smoothstep(.12,.45,m)*(1.-smoothstep(.5,.85,m));
  float up=.5-.5*q.y;
  vec3 sea=mix(vec3(.24,.80,1.),vec3(.01,.27,.76),smoothstep(.12,.95,up)); sea=mix(sea,vec3(.01,.16,.55),pow(1.-z,2.)*.8);
  vec3 lnd=mix(vec3(.72,.95,.22),vec3(.17,.58,.06),smoothstep(.1,1.,up)); lnd*=.9+.2*vn(vec2(lon,lat)*9.);
  vec3 c=mix(sea,lnd,land)+shore*vec3(.30,.42,.30);
  vec2 g=abs(fract(vec2(lon,lat)*12./PI)-.5); float w=.012/max(z,.15); c+=(1.-smoothstep(0.,w*2.2,.5-max(g.x,0.)))*.10+(1.-smoothstep(0.,w*2.2,.5-g.y))*.10;
  c*=.72+.38*z;
  float city=land*smoothstep(.70,.95,vn(vec2(lon,lat)*78.))*smoothstep(.45,.8,vn(vec2(lon,lat)*11.));
  c=mix(c,c*vec3(.20,.34,.62)+city*vec3(1.6,1.15,.5)*(.55+lights),uTod.z);
  return c; }
float glossTop(vec2 q){ float e=length((q-vec2(0.,-.40))/vec2(.74,.50)); return (1.-smoothstep(.93,1.,e))*mix(.66,.06,clamp((q.y+.90)/1.0,0.,1.)); }
`;
  const S = {};

  S.sky = [QUADV, `
in vec2 p; out vec4 o; uniform vec3 uTop,uMid,uHor;
void main(){
  float t=clamp(p.y/700.,0.,1.);
  vec3 c=mix(uTop,uMid,smoothstep(0.,.62,t)); c=mix(c,uHor,smoothstep(.42,1.04,t));
  vec2 d=p-uSun; float r=length(d), a=atan(d.y,d.x);
  // thin wind-blown high cloud
  float ci=fbm(vec2(p.x*.0016+T*.004+p.y*.0012,p.y*.0085-p.x*.0011)); c=mix(c,mix(uHor,vec3(1),.5*uTod.x),smoothstep(.50,.92,ci)*.42*(1.-.55*uTod.z));
  float sunA=uTod.x+uTod.y*.85;
  vec3 warm=mix(vec3(1.,.99,.93),vec3(1.,.72,.42),uTod.y);
  float b=uMus.x*.8+uMus.w*.7;
  float star=pow(abs(cos(a*3.+T*.02)),70.)*exp(-r/(95.+b*95.))*1.15+pow(abs(cos(a*3.+PI*.5+T*.02)),160.)*exp(-r/(60.+b*40.))*.5;
  float fine=(vn(vec2(a*9.+2.,T*.12))*.6+vn(vec2(a*23.,T*.2))*.4); fine*=fine*exp(-r/(360.+b*160.));
  float core=1.-smoothstep(30.,58.+b*8.,r);
  c+=sunA*warm*(core*1.4+star+exp(-r/(70.+b*26.))*.62+exp(-r/300.)*.26+fine*.34);
  float ring=exp(-pow((r-206.-b*10.)/7.,2.)); c+=sunA*ring*.10*(.5+.5*cos(vec3(0.,2.1,4.2)+(r-206.)*.35));
  // night
  if(uTod.z>.01){
    vec2 g=p/15.; vec2 id=floor(g); float s=h21(id); vec2 sp=vec2(h21(id+3.7),h21(id+9.1))*.7+.15; float q=length(fract(g)-sp);
    float tw=.55+.45*sin(T*(1.+3.*h21(id+1.3))+s*40.); tw=mix(tw,1.6,uMus.z*step(.5,h21(id+5.)));
    c+=uTod.z*step(.90,s)*smoothstep(.13*s,.0,q)*tw*(1.-t*.9)*vec3(.85,.93,1.)*1.1;
    c+=uTod.z*(exp(-max(r-60.,0.)/(130.+b*60.))*.34+exp(-r/420.)*.14)*vec3(.50,.68,1.);
    float au=0.; vec3 ac=vec3(0);
    for(int i=0;i<3;i++){ float f=float(i); float y0=300.-f*58.+sin(p.x*.0019+T*.10+f*1.9)*62.+sin(p.x*.0052-T*.17+f)*22.;
      float h=y0-p.y; float cur=.35+.65*vn(vec2(p.x*.011+sin(T*.13+p.x*.004)*3.+f*20.,T*.35)); cur*=.55+.45*vn(vec2(p.x*.05+f*7.,T*.8));
      float H=70.+uMus.y*150.+cur*50.; float v=smoothstep(-16.,10.,h)*exp(-max(h,0.)/H)*cur;
      ac+=v*mix(vec3(.10,1.,.62),mix(vec3(.10,.55,1.),vec3(.72,.25,1.),f*.5),clamp(h/(H*1.8),0.,1.)); }
    c+=ac*uTod.z*(.22+uMus.y*.62+uMus.x*.12);
  }
  // ribbons of light that ride the melody
  float rb=0.; for(int i=0;i<4;i++){ float f=float(i); float y=330.-f*13.+sin(p.x*.0030+T*.33+f*.35)*(52.+f*9.)+sin(p.x*.0083-T*.62+f*.7)*(7.+uMus.y*34.);
    float q=abs(p.y-y); rb+=(1.1/(q+1.1))*(.9-f*.17)+exp(-q/9.)*.10; }
  float along=.35+.65*smoothstep(.35,.8,vn(vec2(p.x*.0042-T*.33,3.)));
  c+=rb*along*(.04+uMus.y*.52)*mix(vec3(.75,.97,1.),vec3(.35,.85,1.),uTod.z)*mix(.85,.7,uTod.z);
  o=vec4(c,1);
}`];

  S.globe = [QUADV, EARTH + `
in vec2 p; out vec4 o; uniform vec3 uC; uniform float uRot;
void main(){ vec2 q=(p-uC.xy)/uC.z; float r=length(q); float aa=1.5/uC.z;
  float glow=exp(-max(r-1.,0.)*(13.-uMus.x*5.))*(.34+.5*uMus.x); vec3 gc=mix(vec3(.70,.95,1.),vec3(.25,.62,1.),uTod.z);
  float in_=1.-smoothstep(1.-aa,1.+aa,r);
  vec3 c=earth(q/max(1.,r),uRot,uMus.x*1.6);
  float z=sqrt(max(0.,1.-r*r)); c+=pow(1.-z,2.4)*mix(vec3(.55,.85,1.),vec3(.18,.42,.8),uTod.z)*.85;
  c+=glossTop(q)*mix(vec3(1),vec3(.35,.5,.7),uTod.z)*.85;
  c=mix(c,c*vec3(1.1,.80,.72),uTod.y);
  o=vec4(c*in_+gc*glow*(1.-in_),in_); }`];

  // ---- instanced sprites: photo cutouts and small effects ----
  S.sprite = [`
layout(location=0) in vec2 g; layout(location=1) in vec4 A; layout(location=2) in vec4 B; layout(location=3) in vec4 C; layout(location=4) in vec4 D; layout(location=5) in vec4 E;
out vec2 uv; out vec2 q; flat out int kind; out vec4 tint; flat out vec4 e; flat out vec2 sz; flat out vec4 rc;
void main(){ kind=int(C.y+.5); vec2 l=(g-C.zw)*A.zw;
  if(kind==1){ /* gull: bend both wings about the body. E = axis.xy, flap, body u */
    vec2 ax=normalize(E.xy); vec2 c=(vec2(E.w,.60)-C.zw)*A.zw; float d=dot(l-c,ax)/(length(A.zw)*.5); vec2 nm=vec2(ax.y,-ax.x); if(nm.y>0.)nm=-nm; l+=nm*E.z*pow(abs(d),1.45)*length(A.zw)*.34; l-=ax*d*abs(E.z)*abs(d)*length(A.zw)*.07; }
  if(kind==2){ float k=pow(1.-g.x,1.6); l.y+=sin(E.x-g.x*3.4)*k*E.y*abs(A.w); l.x+=k*E.z*A.z*.12*cos(E.x); }
  float s=sin(C.x),c=cos(C.x); l=vec2(l.x*c-l.y*s,l.x*s+l.y*c); vec2 w=A.xy+l;
  uv=mix(B.xy,B.zw,g); q=g*2.-1.; tint=D; e=E; sz=abs(A.zw); rc=B; gl_Position=vec4(w.x/W*2.-1.,1.-w.y/540.,0,1); }`, `
in vec2 uv; in vec2 q; flat in int kind; in vec4 tint; flat in vec4 e; flat in vec2 sz; flat in vec4 rc; out vec4 o; uniform sampler2D uTex;
void main(){
  if(kind<=3){ vec4 c=texture(uTex,uv); o=vec4(grade(c.rgb*tint.rgb),c.a)*tint.a; if(kind==3) o.rgb=c.rgb*tint.rgb*tint.a; if(kind==2) o.rgb=mix(o.rgb,c.rgb*tint.rgb*tint.a*vec3(.72,.70,.86),uTod.z); return; }
  if(kind==6){ /* tower: e = level, seed, bandwidth glow, haze */
    vec4 c=texture(uTex,uv); vec3 col=c.rgb*tint.rgb; float up=1.-(q.y*.5+.5); float lum=dot(c.rgb,vec3(.33))/max(c.a,.01);
    col+=c.a*vec3(.55,.80,.95)*.20*smoothstep(.10,.0,abs(fract(q.x*.23-q.y*.16+T*.035+e.y)-.5))*uTod.x; col=grade(col);
    vec2 px=vec2(q.x*.5+.5,up)*sz; vec2 cell=vec2(5.2,7.4); vec2 id=floor(px/cell), f=fract(px/cell);
    float win=smoothstep(.14,.26,f.x)*smoothstep(.92,.80,f.x)*smoothstep(.16,.28,f.y)*smoothstep(.90,.78,f.y);
    float rnd=h21(id+e.y*31.); float lv=e.x*1.02; float lit=smoothstep(lv+.02,lv-.05,up)*step(rnd,.80);
    float head=exp(-pow((up-lv)/.035,2.))*smoothstep(.04,.2,e.x);
    vec3 warm=mix(vec3(1.,.82,.45),vec3(.45,.90,1.),step(.45,h21(id*1.7+e.y)));
    float ambient=step(.74,rnd)*uTod.z*.45;
    col+=c.a*win*(lit*mix(.26,1.05,uTod.z+uTod.y*.22)*(.5+.7*e.x)+ambient)*mix(vec3(.62,.93,1.),warm,uTod.z*.9+uTod.y*.6);
    col+=c.a*head*mix(vec3(.55,.90,1.)*.50,vec3(.30,.85,1.)*.95,uTod.z)*(.45+.55*win);
    col=mix(col,c.a*tint.a*vec3(e.z,e.w,1.),0.); o=vec4(col,c.a); return; }
  float r=length(q);
  if(kind==7){ float g=exp(-r*r*5.)*(1.-smoothstep(.8,1.,r)); o=vec4(tint.rgb*g*tint.a,0); return; }
  if(kind==8){ /* twinkle */ vec2 a=abs(q); float g=exp(-r*9.)*1.3+exp(-r*r*140.)*1.2; g+=exp(-a.y*70.)*exp(-a.x*4.5)*.9+exp(-a.x*70.)*exp(-a.y*4.5)*.9; vec2 d=abs(vec2(q.x+q.y,q.x-q.y))*.7071; g+=(exp(-d.x*80.)*exp(-d.y*10.)+exp(-d.y*80.)*exp(-d.x*10.))*.45; g*=1.-smoothstep(.6,1.,r); o=vec4(tint.rgb*g*tint.a,0); return; }
  if(kind==9){ /* water drop */ float a=1.-smoothstep(.80,1.,r); vec3 c=mix(vec3(.05,.42,.90),vec3(.75,.96,1.),smoothstep(-.7,.8,q.y)); c+=smoothstep(.42,.05,length(q-vec2(-.32,-.38)))*.9; c+=smoothstep(.55,.95,r)*vec3(.35,.5,.6); c*=mix(vec3(1),vec3(.30,.50,.80),uTod.z); o=vec4(c,1)*a*tint.a*.92; return; }
  if(kind==10){ float a=1.-smoothstep(.75,1.,r); o=vec4(grade(tint.rgb),1)*a*tint.a; return; }
  if(kind==11){ float a=smoothstep(-1.,.9,q.x)*exp(-q.y*q.y*5.)*tint.a; o=vec4(tint.rgb*a,a*.6); return; }
  if(kind==12){ /* lens ghost: soft hexagon */ vec2 a=abs(q); float hx=max(a.x*.866+a.y*.5,a.y); float b=(1.-smoothstep(.74,.80,hx)); float edge=smoothstep(.45,.78,hx); o=vec4(tint.rgb*b*(.35+.65*edge)*tint.a,0); return; }
  if(kind==13){ float a=smoothstep(-1.,.7,q.y)*tint.a; o=vec4(tint.rgb*a,a); return; }
  if(kind==14){ /* expanding ring */ float a=exp(-pow((r-.86)*14.,2.))*tint.a; o=vec4(tint.rgb*a,a*.25); return; }
  o=vec4(0);
}`];

  S.tree = [`
layout(location=0) in vec2 g; out vec2 uv; uniform vec4 uRect; uniform float uSway;
void main(){ uv=g; float leaf=smoothstep(.93,.35,g.x)*(1.-smoothstep(.58,.75,g.y)); leaf=max(leaf,.35*(1.-smoothstep(.1,.4,g.y))); vec2 p=uRect.xy+g*uRect.zw;
  p.x+=leaf*(sin(T*.7+g.y*2.)*5.+uSway*9.); p.y+=leaf*(sin(T*.9+g.x*5.)*6.+uSway*15.*(1.-g.x));
  p+=leaf*vec2(sin(T*3.1+g.x*41.+g.y*17.),cos(T*2.7+g.y*37.-g.x*23.))*(1.0+uMus.z*4.2+uMus.y*1.4);
  gl_Position=vec4(p.x/W*2.-1.,1.-p.y/540.,0,1); }`, `
in vec2 uv; out vec4 o; uniform sampler2D uTex;
void main(){ vec4 c=texture(uTex,uv); float hl=smoothstep(.45,.75,vn(uv*vec2(26.,18.)+T*.5)); c.rgb*=1.+hl*.22*(uTod.x+uTod.y); o=vec4(grade(c.rgb)*mix(vec3(1),vec3(1.2,.95,.7),uTod.y),c.a); }`];

  // horizontal photo strips: tree line, hill, flowery bank
  S.strip = [QUADV, `
in vec2 p; in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec4 uMap; /* u scale, u offset, v scale, v offset */ uniform vec4 uLook; /* brighten, jagged top px, bottom shade, warp */
void main(){ vec2 t=vec2(p.x*uMap.x+uMap.y,uv.y*uMap.z+uMap.w); vec4 c=texture(uTex,t); float a=c.a; vec3 k=c.rgb;
  if(uLook.x>0.){ k=pow(k,vec3(1.-uLook.x*.42))*mix(vec3(1),mix(vec3(1.10,1.20,.76),vec3(1.16),smoothstep(.12,.42,min(k.r,min(k.g,k.b))/max(a,.01))),uLook.x); }
  if(uLook.y>0.){ float e=uLook.y*(.25+.75*vn(vec2(p.x*.33,1.)))*(.5+.5*vn(vec2(p.x*.03,5.)))+9.+9.*sin(p.x*.0041+1.)+5.*sin(p.x*.0127); float yy=p.y-uRect.y; float m=smoothstep(e-1.2,e+1.2,yy); k*=m; a*=m; }
  k*=1.-uLook.z*smoothstep(.45,1.,uv.y);
  o=vec4(grade(k),a); }`.replace('uniform sampler2D uTex;', 'uniform sampler2D uTex; uniform vec4 uRect;')];

  S.blade = [`
layout(location=0) in vec2 g; layout(location=1) in vec4 A; /* x y height lean */ layout(location=2) in vec4 B; /* width hue phase direct */
out vec3 col; out float side; uniform vec3 uOrb; uniform float uShift;
void main(){ float t=g.y; float x0=A.x+uShift; float wind=sin(T*1.3+x0*.010+B.z)*.16+sin(T*2.9+x0*.031+B.z*2.)*.07;
  float dist=abs(x0-uOrb.x); float push=sin(dist*.018-T*7.)*exp(-dist*.0016)*uMus.x*.42+uMus.z*.10*sin(T*17.+B.z*9.);
  float lean=mix(A.w+wind+push,A.w,B.w); float x=x0+lean*A.z*t*t+(g.x-.5)*B.x*(1.-t*mix(1.,.35,B.w)); float y=A.y-A.z*t*(1.-.18*lean*lean*t);
  side=g.x*2.-1.; vec3 lo=mix(vec3(.06,.30,.02),vec3(.10,.42,.03),B.y), hi=mix(vec3(.45,.82,.10),vec3(.80,1.,.36),B.y); col=mix(lo,hi,t)*(1.+.15*uMus.w*t);
  gl_Position=vec4(x/W*2.-1.,1.-y/540.,0,1); }`, `
in vec3 col; in float side; out vec4 o; void main(){ float a=1.-smoothstep(.55,1.,abs(side)); vec3 c=col*(1.-.22*side); c=grade(c); o=vec4(c*a,a); }`];

  S.water = [QUADV, HEIGHT + `
in vec2 p; out vec4 o; uniform sampler2D uScene,uBody; uniform vec3 uTop,uMid,uHor;
void main(){ vec4 h=hAt(p.x); float back=min(h.g,h.r); if(p.y<back-1.) discard;
  vec3 c; float y=p.y;
  float d=(y-h.r)/(1080.-h.r);
  // cut-open body of water
  vec3 a=mix(vec3(0.,.30,.82),vec3(.02,.58,.98),smoothstep(0.,.62,d)); a=mix(a,vec3(.16,.84,1.),smoothstep(.45,1.15,d)*(.6+.4*sin(p.x*.0024+1.+T*.05)));
  vec2 bu=vec2(p.x*.00125+T*.004,(y-h.r)*.0030+.02+sin(p.x*.004+T*.3)*.02); vec3 t=texture(uBody,bu).rgb; a*=.62+.62*dot(t,vec3(.25,.55,.35)); a+=max(t-vec3(.10,.62,.96),0.)*.7;
  float sl=p.x+(y-h.r)*.55; float shaft=pow(vn(vec2(sl*.010+T*.05,T*.09)),2.4)*.9+pow(vn(vec2(sl*.031-T*.07,T*.13+4.)),3.)*.6; a+=shaft*exp(-d*1.9)*vec3(.30,.62,.75)*(.55+uMus.y*.7);
  vec2 cp=vec2(p.x*.021,(y-h.r)*.040); float ca=abs(vn(cp+vec2(T*.35,-T*.2))-.5)+abs(vn(cp*1.7-vec2(T*.28,T*.24))-.5); a+=pow(max(0.,1.-ca*2.1),5.)*exp(-d*2.6)*vec3(.55,.85,.9)*(.35+uMus.z*.9);
  vec3 dusk=a*vec3(.95,.62,.72)+vec3(.16,.05,.02); vec3 ngt=a*vec3(.10,.25,.45)+(shaft*exp(-d*1.5)*.22+pow(max(0.,1.-ca*2.1),5.)*exp(-d*2.)*.35)*vec3(.25,.55,.95)+vec3(0.,.55,.75)*h.b*exp(-max(y-h.r,0.)/70.)*.75;
  a=a*uTod.x+dusk*uTod.y+ngt*uTod.z;
  // the surface seen from slightly above, mirroring the world
  float k=(y-back)/max(h.r-back,1.); float rp=(vn(vec2(p.x*.03,y*.22-T*1.4))-.5); vec2 m=vec2(p.x+rp*26.,back-(y-back)*2.6-6.+rp*12.);
  vec3 s=texture(uScene,vec2(m.x/W,1.-clamp(m.y,2.,1078.)/1080.)).rgb; vec3 tintS=mix(uMid,vec3(.05,.55,.92),.45*uTod.x); tintS=mix(tintS,mix(uMid,uHor,k)*1.02,uTod.y); tintS=mix(tintS,vec3(.05,.24,.50),uTod.z*.8);
  s=mix(s,tintS,.38+.22*k+.34*uTod.y+.14*uTod.z)*(1.02-.15*k); float gl=smoothstep(.80,.96,vn(vec2(p.x*.09+T*.8,y*.55-T*2.))); s+=gl*(.30+uMus.z*.9)*mix(vec3(1.),vec3(.4,.7,1.),uTod.z);
  s+=exp(-abs(y-back)/1.6)*vec3(.55)*mix(1.,.35,uTod.z);
  c=mix(s,a,smoothstep(h.r-1.,h.r+1.,y));
  o=vec4(c,1)*smoothstep(back-1.,back+.6,y); }`];

  S.lip = [QUADV, HEIGHT + `
in vec2 p; out vec4 o; uniform sampler2D uTex; uniform float uFlow;
void main(){ vec4 h=hAt(p.x); float sl=hAt(p.x+6.).r-h.r; float v=p.y-h.r; if(v<-14.) discard;
  float k=.86+h.b*.62; float vv=v>14.?14.+(v-14.)/k:v; vec2 t=vec2((p.x+sl*v*.02)/1160.+uFlow,(vv+9.)/340.);
  vec4 c=t.y<1.&&t.y>0.?texture(uTex,t):vec4(0); vec3 g=mix(vec3(1),vec3(.36,.56,.92),uTod.z); g=mix(g,vec3(1.04,.80,.80),uTod.y); c.rgb*=g;
  float deep=smoothstep(0.,30.,v)*mix(.10,.20,uTod.z); vec3 dc=mix(vec3(.02,.50,.95),vec3(.01,.10,.24),uTod.z); dc=mix(dc,vec3(.45,.30,.55),uTod.y*.7);
  vec3 rgb=c.rgb+dc*deep*(1.-c.a); float al=c.a+deep*(1.-c.a);
  float ln=exp(-pow((v-1.5)/1.7,2.)); float face=clamp(.5-sl*.10,0.,1.); rgb+=ln*(.35+.65*face)*mix(vec3(1),vec3(.45,.80,1.),uTod.z)*.75; al=max(al,ln*.6);
  rgb+=uTod.z*vec3(.10,.75,1.)*h.b*exp(-max(v,0.)/11.)*.75*smoothstep(-6.,0.,v);
  o=vec4(rgb,al); }`];

  S.orb = [QUADV, EARTH + `
in vec2 p; out vec4 o; uniform vec4 uC; /* x y r tilt */ uniform sampler2D uScene,uArt; uniform float uHas,uRot,uAspect; uniform float uBand[17]; uniform vec3 uTint;
void main(){ vec2 q=(p-uC.xy)/uC.z; float r=length(q), aa=1.4/uC.z; vec3 add=vec3(0);
  // halo: the spectrum wrapped around the glass, mirrored left and right
  float an=abs(atan(q.x,q.y))/PI*16.; int i=int(floor(an)); float f=smoothstep(0.,1.,fract(an)); float b=mix(uBand[i],uBand[min(i+1,16)],f);
  float rr=1.075+b*.30; float d=abs(r-rr); float lineW=.009; add+=uTint*(lineW/(d+lineW))*(.30+b*1.25)*smoothstep(1.0,1.03,r);
  float fill=smoothstep(rr,1.02,r)*smoothstep(1.0,1.02,r)*b; add+=uTint*fill*.50;
  float tick=smoothstep(.30,.12,abs(fract(an*3.)-.5)); add+=uTint*tick*fill*.55;
  float in_=1.-smoothstep(1.-aa,1.+aa,r); if(in_<=0.){ o=vec4(add*(1.-smoothstep(1.35,1.6,r)),0); return; }
  float z=sqrt(max(0.,1.-r*r)); float ct=cos(uC.w),st=sin(uC.w); vec2 k=vec2(q.x*ct+q.y*st,-q.x*st+q.y*ct);
  vec2 rf=uC.xy-q*uC.z*(1.25+.9*r*r); vec3 bg=texture(uScene,vec2(rf.x/W,1.-clamp(rf.y,2.,1078.)/1080.)).rgb;
  vec2 au=k*mix(.40,.545,r*r)/.93; vec3 art=texture(uArt,vec2(.5+au.x*min(1.,1./uAspect),.5+au.y*min(1.,uAspect))).rgb; art*=(.80+.32*z)*mix(1.,.78,uTod.z);
  vec3 wo=earth(q/.95,uRot,uMus.x); vec3 c=mix(wo,art,uHas);
  float shell=smoothstep(.885,.965,r); vec3 film=.5+.5*cos(6.283*(vec3(0.,.33,.67)+r*2.2+q.y*.55+q.x*.25+T*.05)); vec3 lite=mix(vec3(1),vec3(.45,.62,.9),uTod.z);
  vec3 glass=mix(bg*.72+vec3(.10,.22,.30)*lite,film*lite,.24); c=mix(c,glass,shell*.86);
  c+=pow(1.-z,3.)*vec3(.62,.90,1.)*lite*.72;
  c+=glossTop(q)*lite*.62;
  vec2 lo=q-vec2(.10,.62); c+=exp(-dot(lo,lo)*7.)*vec3(.35,.75,1.)*lite*(.16+uMus.x*.34);
  c+=smoothstep(.10,.02,length((q-vec2(-.46,-.60))/vec2(1.5,.8)))*lite*.85;
  c+=smoothstep(.022,.0,abs(r-.985))*lite*.55; c+=uMus.w*.10*uTint;
  o=vec4(c*in_+add*(1.-in_),in_); }`];

  S.bubble = [`
layout(location=0) in vec2 g; layout(location=1) in vec4 A; /* x y r seed */ layout(location=2) in vec4 B; /* wobble angle alpha - */
out vec2 q; flat out vec4 a; flat out vec4 b; out vec2 wp;
void main(){ q=(g*2.-1.)*1.04; a=A; b=B; vec2 l=q*A.z*vec2(1.+B.x,1.-B.x); float s=sin(B.y),c=cos(B.y); l=vec2(l.x*c-l.y*s,l.x*s+l.y*c); wp=A.xy+l; gl_Position=vec4(wp.x/W*2.-1.,1.-wp.y/540.,0,1); }`, `
in vec2 q; flat in vec4 a; flat in vec4 b; in vec2 wp; out vec4 o; uniform sampler2D uScene;
vec3 at(vec2 w){ return texture(uScene,vec2(w.x/W,1.-clamp(w.y,2.,1078.)/1080.)).rgb; }
void main(){ float r=length(q); float al=1.-smoothstep(1.-2.2/a.z,1.,r); if(al<=0.) discard; float z=sqrt(max(0.,1.-r*r)); float rim=pow(1.-z,1.7);
  vec2 bend=q*a.z*(pow(r,5.)*-.62); vec3 bg=vec3(at(wp+bend*.94).r,at(wp+bend).g,at(wp+bend*1.06).b);
  vec3 rfl=at(a.xy+vec2(q.x,-q.y)*a.z*(1.6+2.6*rim));
  float th=r*1.5+q.y*.75+vn(q*2.3+a.w*10.+T*.22)*1.15+a.w*3.; vec3 film=.5+.5*cos(6.283*(vec3(0.,.33,.67)+th)); vec3 lite=mix(vec3(1),vec3(.42,.58,.92),uTod.z);
  vec3 c=bg*(1.-rim*.30)+(film*.62+.30)*rim*lite*.92+rfl*rim*.30+vec3(.05,.07,.08)*lite;
  vec2 h=q-vec2(-.42,-.46); float ang=atan(q.y,q.x); float win=smoothstep(.10,.05,abs(r-.70))*smoothstep(.46,.26,abs(ang+2.32)); c+=win*lite*.62;
  float win2=smoothstep(.06,.02,abs(r-.80))*smoothstep(.34,.12,abs(ang-.80)); c+=win2*lite*.42; c+=smoothstep(.085,.02,length(h*vec2(1.,1.2)))*lite*.55;
  c+=smoothstep(.93,.985,r)*lite*.30*(film*.5+.5);
  al*=b.z; o=vec4(c*al,al); }`];

  // Jagged spectrum lines that stand behind the skyline. Pure light at night; by day they get a solid body, since light alone vanishes on a bright sky. Three layers, each a real polyline with sharp corners.
  S.lines = [QUADV, `
in vec2 p; out vec4 o; uniform vec4 uRect; uniform float uL[72]; uniform float uOn; uniform vec3 uTint;
float cov; float hh(int i,int k){ int n=clamp(i,0,71); float v=max(uL[n],.55*max(uL[max(n-1,0)],uL[min(n+1,71)])); if(k>0) v=mix(v,uL[clamp(n+(k==1?3:-4),0,71)],.6); bool up=((n+k)&1)==0; return up?.05+v*(.78+.22*h11(float(n)+float(k)*9.)):-.03-v*.42; } /* teeth: up, down, up, down */
float seg(vec2 q,vec2 a,vec2 b){ vec2 d=b-a; return length(q-a-d*clamp(dot(q-a,d)/dot(d,d),0.,1.)); }
void main(){ float base=uRect.y+uRect.w*.64, st=W/71., f=p.x/st; int c=int(floor(f)); vec3 col=vec3(0), body=vec3(0); float u=p.x/W, solid=1.-uTod.z; cov=0.;
  vec3 hue=mix(mix(vec3(.10,.95,1.),vec3(.45,.45,1.),smoothstep(.12,.5,u)),vec3(1.,.28,.78),smoothstep(.48,.92,u)); hue=mix(hue,uTint,.22);
  for(int k=0;k<3;k++){ float amp=(k==0?250.:k==1?190.:130.), lift=float(k)*-12., d=1e4; float sh=float(k)*st*.33;
    float g=(p.x-sh)/st; int i0=int(floor(g)); for(int i=i0-1;i<=i0+1;i++){ vec2 a=vec2(float(i)*st+sh,base-lift-hh(i,k)*amp), b=vec2(float(i+1)*st+sh,base-lift-hh(i+1,k)*amp); d=min(d,seg(p,a,b)); }
    float w=k==0?1.5:1.1, line=1.-smoothstep(w-.6,w+.9,d), glow=exp(-d/5.5)*.42+exp(-d/24.)*.17; vec3 h=k==0?hue:k==1?hue.brg*.5+hue*.5:hue*vec3(.55,.7,1.);
    float s=k==0?1.:k==1?.62:.45; col+=(mix(h,vec3(1),.40)*line+h*glow)*s;
    if(solid>.01){ float a=clamp(line+exp(-d/4.5)*.62+exp(-d/16.)*.16,0.,1.)*(k==0?1.:k==1?.7:.5); vec3 deep=mix(h*h*vec3(.30,.42,.95),vec3(1),line*.94); body=body*(1.-a)+deep*a; cov=cov*(1.-a)+a; }
    float y0=base-lift-mix(hh(i0,k),hh(i0+1,k),fract(g))*amp; if(k==0) col+=hue*step(y0,p.y)*.07*smoothstep(base+110.,base-60.,p.y); }
  float ed=smoothstep(0.,.05,u)*smoothstep(1.,.95,u); o=vec4(mix(col,body,solid),cov*solid)*uOn*ed; }`];

  // ---- light: everything below runs on the finished picture ----
  // Bright parts of the scene. Near-white areas get extra energy, so the glow has real highlights to spread.
  S.bright = [QUADV, `in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec3 uKnee; /* start, softness, highlight boost */
void main(){ vec3 c=texture(uTex,vec2(uv.x,1.-uv.y)).rgb; float l=max(c.r,max(c.g,c.b))*.45+dot(c,vec3(.183)); float k=smoothstep(uKnee.x,uKnee.x+uKnee.y,l); o=vec4(c*k*(1.+uKnee.z*pow(l,8.)),1); }`];
  // 13-tap downsample: no shimmer when small lights move.
  S.down = [QUADV, `in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx;
void main(){ vec2 t=vec2(uv.x,1.-uv.y); vec3 s=vec3(0); for(int y=-1;y<=1;y+=2) for(int x=-1;x<=1;x+=2){ vec2 d=vec2(x,y); s+=texture(uTex,t+d*uPx).rgb*.125; s+=texture(uTex,t+d*uPx*2.).rgb*.03125; s+=texture(uTex,t+vec2(float(x)*2.,0)*uPx*float(y==1)).rgb*.0625+texture(uTex,t+vec2(0,float(y)*2.)*uPx*float(x==1)).rgb*.0625; } o=vec4(s,1); }`];
  // Tent upsample, added onto the next larger level.
  S.up = [QUADV, `in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uMul;
void main(){ vec2 t=vec2(uv.x,1.-uv.y); vec3 s=texture(uTex,t).rgb*.25; for(int i=-1;i<=1;i+=2){ float f=float(i); s+=(texture(uTex,t+vec2(f,0)*uPx).rgb+texture(uTex,t+vec2(0,f)*uPx).rgb)*.125; s+=(texture(uTex,t+vec2(f,f)*uPx).rgb+texture(uTex,t+vec2(f,-f)*uPx).rgb)*.0625; } o=vec4(s*uMul,1); }`];
  S.copy = [QUADV, `in vec2 uv; out vec4 o; uniform sampler2D uTex; void main(){ o=vec4(texture(uTex,vec2(uv.x,1.-uv.y)).rgb,1); }`];
  S.blur = [QUADV, `in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uDir; void main(){ vec2 t=vec2(uv.x,1.-uv.y); vec3 c=texture(uTex,t).rgb*.227; c+=(texture(uTex,t+uDir*1.385).rgb+texture(uTex,t-uDir*1.385).rgb)*.316; c+=(texture(uTex,t+uDir*3.23).rgb+texture(uTex,t-uDir*3.23).rgb)*.0703; o=vec4(c,1); }`];
  // Light shafts: smear the brightness around the sun or moon outwards. Towers, leaves and clouds in the way cast the gaps.
  S.rays = [QUADV, `in vec2 uv; in vec2 p; out vec4 o; uniform sampler2D uTex; uniform vec3 uRay; /* reach, first pass, light radius */
void main(){ vec2 sv=uSun/vec2(W,1080.), d=(sv-uv)*uRay.x/16.; float j=uRay.y>.5?h21(p)*.9:.5; vec3 s=vec3(0); float w=0.,k=1.; vec2 q=uv+d*j;
  for(int i=0;i<16;i++){ vec3 c=texture(uTex,vec2(q.x,1.-q.y)).rgb; if(uRay.y>.5){ float r=length((q-sv)*vec2(W,1080.)); c*=exp(-r*r/(uRay.z*uRay.z)); } s+=c*k; w+=k; k*=uRay.y>.5?.965:1.; q+=d; } o=vec4(s/w,1); }`];
  S.final = [QUADV, `
in vec2 uv; in vec2 p; out vec4 o; uniform sampler2D uTex,uBloom,uSoft,uShaft; uniform vec4 uFx; /* glow, soft focus, warmth, contrast */ uniform vec3 uShaftTint;
void main(){ vec2 t=vec2(uv.x,1.-uv.y); vec3 c=min(texture(uTex,t).rgb,1.), soft=texture(uSoft,t).rgb, b=texture(uBloom,t).rgb*uFx.x, r=texture(uShaft,t).rgb*uShaftTint;
  c=mix(c,soft,uFx.y*.42); c=mix(c,c*c*(3.-2.*c),uFx.w); float sd=length((uv-uSun/vec2(W,1080.))*vec2(W,1080.)), near=exp(-sd*sd/(1500.*1500.))*uFx.z*(1.-.62*smoothstep(760.,880.,p.y)); /* golden light spreads from the sun */
  c=mix(c,dot(c,vec3(.32,.52,.16))*vec3(1.32,1.10,.50),near*.66); c*=mix(vec3(1),vec3(1.09,1.,.85),uFx.z); vec3 warm=mix(vec3(1),vec3(1.20,.95,.42),uFx.z*.55+near*.45); b*=warm;
  c=1.-(1.-min(c,1.))*exp(-(b+r)); c=mix(c,vec3(1),pow(clamp(min(c.r,c.g),0.,1.),16.)*.92*uFx.z); /* the hottest parts burn out to white */
  c=mix(c,pow(c,vec3(1.32)),uFx.w*1.6); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.10+uFx.w*.55); vec2 v=uv-.5; c*=1.-dot(v,v)*mix(.16,.45,uTod.z)*(1.-uFx.y*.6); c+=(h21(p+fract(T))-.5)/255.; o=vec4(c,1); }`];

  return { HEAD, S };
})();
