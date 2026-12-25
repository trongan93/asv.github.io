// city-glsl.js: the shaders of city.js. Local frame of LAB in metres (x east, y north, z up). Tone curve, noise and town pattern are those of space.js (glsl.js).
import { TONE } from "./glsl.js";
const COMMON = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;
layout(std140) uniform U{
 mat4 VP;        // (point minus camera) -> clip
 vec4 C;         // camera in the frame of LAB, m; its height above the ground, m
 vec4 V0,V1,V2;  // view axes in the frame of LAB; w: haze near the ground 1/m, blue air 1/m, warm glow of the city
 vec4 K;         // 2 tan / width, 2 tan / height, centre of the picture in pixels
 vec4 Up;        // upright of the camera in the frame of LAB; its distance from the middle of the Earth, km
 vec4 Sun;       // to the sun; day 0..1
 vec4 T;         // time s, size of a pixel (angle), 0 near .. 1 as space.js, 0 real colours .. 1 paper
 vec4 F;         // how much is seen of: houses, trees, street strips, cars
 vec4 M;         // exposure, city lights, moonlight, lamps
 vec4 G;         // camera height km * (2R + h), clouds, height of the camera km, light map 1/size
 mat4 S0,S1;     // frame of LAB -> the two shadow maps
 vec4 Q;         // tilt of the frame: camera ENU (east, north) of the sun for wide pictures
};
#define DAY Sun.w
const float RE=6371000.,TP=.46731;
float sat(float x){return clamp(x,0.,1.);}vec2 sat(vec2 x){return clamp(x,0.,1.);}vec3 sat(vec3 x){return clamp(x,0.,1.);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}float sq(float x){return x*x;}
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
// data (equirectangular metres) -> plane that touches the globe at LAB
vec3 lab(vec3 p){vec2 q=p.xy;return vec3(q.x*(1.-q.y*TP/RE),q.y+q.x*q.x*TP/(2.*RE),p.z-dot(q,q)/(2.*RE));}
`;
const VERT = COMMON + `vec4 put(vec3 p){return VP*vec4(p-C.xyz,1.);}
`;
// ---------- light, air and tone for everything that stands in the city
const LIGHT = COMMON + TONE.replace("uniform float uExp;", "#define uExp M.x") + `
uniform sampler2DShadow uS0,uS1;uniform sampler2D uTop,uNoise;
out vec4 o;
float pcf(sampler2DShadow s,vec3 p,float r){float a=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)a+=texture(s,vec3(p.xy+vec2(x,y)*r,p.z));return a/9.;}
float shadow(vec3 P,vec3 n){if(DAY<=0.)return 1.;vec3 a=(S0*vec4(P+n*.22,1.)).xyz,b=(S1*vec4(P+n*1.6,1.)).xyz;vec2 e=abs(a.xy-.5),f=abs(b.xy-.5);float w=smoothstep(.49,.44,max(e.x,e.y)),v=smoothstep(.495,.46,max(f.x,f.y)),s=1.;
 if(w<1.&&v>0.)s=mix(1.,pcf(uS1,b,1.1/float(textureSize(uS1,0).x)),v);if(w>0.)s=mix(s,pcf(uS0,a,1.25/float(textureSize(uS0,0).x)),w);return s;}
// light of the street lamps and shops on the ground (rgb), share of the ground that is built up around (a)
vec4 top_(vec2 q,float lod){vec2 u=q*G.w+.5;vec2 e=sat((.5-abs(u-.5))*24.);vec4 t=textureLod(uTop,u,lod);t.rgb*=t.rgb*4.;return t*e.x*e.y;}
// at night the sky over a city gives light too: grey-blue from above, warm from the streets
vec3 nightSky(float up,float ao){return (vec3(.165,.225,.415)*(.35+.65*up)*mix(1.,ao,.6)+vec3(.225,.150,.090)*V2.w*(1.05-.6*up)*ao)*M.z;}
const vec3 SUNC=vec3(5.75,5.1,4.25),SKYC=vec3(1.10,1.36,1.74);
vec3 skyEnc(float up){return mix(vec3(.858,.886,.914),vec3(.769,.808,.851),pow(sat(up/22.),.75));}
// colour of the air in a direction, as it is seen (encoded)
vec3 airCol(vec3 d){float s=dot(d.xy,Sun.xy)/max(length(Sun.xy),.1);vec3 dy=skyEnc(0.)+vec3(.022,.012,-.012)*max(s,0.);float low=exp(-C.w/1400.);vec3 nt=mix(vec3(.032,.044,.072),vec3(.176,.150,.130),low*V2.w);return mix(nt,dy,DAY);}
vec3 haze(vec3 c,vec3 rel,float z){float t=length(rel),h0=C.w,h1_=max(z,0.),dh=h1_-h0,a,b;
 if(abs(dh)<2.){a=exp(-h0/1100.);b=exp(-h0/8000.);}else{a=1100.*(exp(-h0/1100.)-exp(-h1_/1100.))/dh;b=8000.*(exp(-h0/8000.)-exp(-h1_/8000.))/dh;}
 vec3 X=exp(-t*(V0.w*a+V1.w*b*vec3(.45,.85,1.6)));return mix(airCol(rel/t),c,X);}
vec3 land(vec3 A,float gs){return (.655+.42*pow(A,vec3(.5)))*(.88+.12*gs)*vec3(.985,1.,1.);}
// linear light -> picture: tone curve, pale print of the light version with height, air
vec3 fin(vec3 L,vec3 A,vec3 P,float z){vec3 c=enc(tm(L));if(T.w>0.)c=mix(c,land(A,1.),T.w*.86);return haze(c,P-C.xyz,z)+dith();}
// a row of bars: share of the pixel x-w/2 .. x+w/2 that lies between a and b of each cell. Exact, so nothing flickers
float bar(float x,float w,float a,float b){vec2 e=vec2(x-w*.5,x+w*.5),f=floor(e);e=f*(b-a)+clamp(e-f,a,b)-a;return (e.y-e.x)/w;}
float one(float x,float w,float a,float b){return sat((min(x+w*.5,b)-max(x-w*.5,a))/w);}
// what light falls on a wall or a roof. occ: built-up share, v: height above the street
vec3 lit(vec3 P,vec3 n,float v,float rec){
 vec4 t=top_(P.xy+n.xy*5.,3.);float ao=mix(1.,mix(1.-.62*t.a,1.,sat(v/22.)),1.-n.z*.6);
 vec3 E=vec3(0.);if(DAY>0.){float s=max(dot(n,Sun.xyz),0.)*rec;if(s>0.)s*=mix(shadow(P,n),1.,.5*smoothstep(1.5,8.,G.z));E=(SUNC*s+SKYC*(.52+.48*n.z)*ao+vec3(.62,.55,.45)*(.5-.5*n.z)*ao*(1.-.5*t.a))*DAY;}
 if(DAY<1.){vec4 g=top_(P.xy+n.xy*3.,2.);vec3 N=nightSky(.5+.5*n.z,ao);N+=(g.rgb*2.6*exp(-v/7.)+t.rgb*1.2*exp(-v/24.))*(1.-.55*n.z)*M.w;E+=N*(1.-DAY);}
 return E;}
`;
// ---------- walls: one instance per edge
const V_WALL = VERT + `uniform float uQ;in ivec4 a0;in uvec2 a1;in uvec4 a2;
#ifndef DEPTH
out vec3 vP;out vec2 vU;flat out vec4 vD;flat out vec3 vN;flat out ivec4 vK;
#endif
void main(){int i=gl_VertexID;float s=(i==1||i==2||i==4)?1.:0.,t=(i==2||i==4||i==5)?1.:0.;vec2 a=vec2(a0.xy)*uQ,b=vec2(a0.zw)*uQ,d=b-a;float L=max(length(d),.01),z0=float(a1.x)*.1,z1=float(a1.y)*.1,par=((a2.z&4u)>0u||z1<6.)?0.:.95;
 vec3 P=lab(vec3(a+d*s,mix(z0,z1+par,t)));
#ifndef DEPTH
 vP=P;vU=vec2(L*s,mix(z0,z1+par,t));vN=vec3(d.y,-d.x,0.)/L;vD=vec4(L,z0,z1,float(a2.w)/255.);vK=ivec4(a2);
#endif
 gl_Position=put(P);}`;
const F_WALL = LIGHT + `in vec3 vP;in vec2 vU;flat in vec4 vD;flat in vec3 vN;flat in ivec4 vK;
vec3 tile(float h){return h<.22?vec3(.55,.53,.485):h<.40?vec3(.53,.46,.36):h<.55?vec3(.44,.44,.43):h<.66?vec3(.50,.39,.33):h<.75?vec3(.29,.195,.15):h<.85?vec3(.39,.42,.385):h<.93?vec3(.60,.545,.43):vec3(.25,.25,.265);}
vec3 lamp(float h){return h<.56?vec3(1.,.54,.21):h<.80?vec3(1.,.74,.45):vec3(.74,.90,1.);}
void main(){
 vec3 n=vN;float u=vU.x,v=vU.y,L=vD.x,H=vD.z,sd=float(vK.y)/255.,eh=vD.w;int kind=vK.x,fl=vK.z;vec2 w=max(fwidth(vU),vec2(1e-3));vec3 V=C.xyz-vP;float dist=length(V);V/=dist;
 float r1=fract(sd*7.31+.13),r2=fract(sd*13.7+.41),r3=fract(sd*29.3+.77);vec3 wall=tile(r1)*(.86+.24*r2),alb,em=vec3(0.);
 if(!gl_FrontFacing){n=-n;alb=wall*.9;vec3 E=lit(vP,n,v,1.);o=vec4(fin(alb*E/3.14159,alb,vP,v)*F.x,F.x);return;}
 float glass=0.,rec=1.,deep=0.;vec3 gc=vec3(.030,.034,.038);
 bool shop=(fl&1)>0,blank=(fl&2)>0||L<2.6;float gh=shop?4.4:(kind>1?4.2:3.4);if(H<6.5)gh=H;
 if(kind==5){alb=vec3(.42,.43,.44);}
 else{
  float fh=kind==2?3.9:kind==3?3.7:3.15,nf=max(1.,floor((H-gh)/fh+.35));fh=max((H-gh)/nf,2.6);float bt=kind==2?(r2<.4?1.5:3.2):kind==3?4.4:3.1+r3*.7,nb=max(1.,floor(L/bt+.3)),bw=L/nb;
  vec2 q=vec2(u/bw,(v-gh)/fh),qw=w/vec2(bw,fh),id=floor(q);float small=smoothstep(.28,.85,max(qw.x,qw.y)),up=sat((v-gh)/max(w.y,.05)+.5)*sat((H-v)/max(w.y,.05)+.5);
  // dirt: grey streaks from the roof edge and from the sills, darker towards the street
  float px=max(w.x,w.y),st=textureLod(uNoise,vec2(u/9.+sd*7.,v/70.+eh),max(0.,log2(px*57.))).b,s2=textureLod(uNoise,vec2(u/23.+eh,v/31.+sd),max(0.,log2(px*22.))).r;
  float dirt=(kind==2?.35:1.)*(.5+r3);alb=wall*(1.-dirt*(.55*max(st-.42,0.)+.40*max(s2-.45,0.)))*mix(1.-.22*dirt,1.,smoothstep(0.,9.,v))*mix(1.-.18*dirt,1.,smoothstep(0.,2.6,H-v));
  alb*=1.-.07*(1.-smoothstep(.02,.10,px))*(1.-bar(u/.24+.0,w.x/.24,.05,1.)*bar(v/.10,w.y/.10,.12,1.)); // joints of the tiles
  float h=h1(vec2(id.x,sd*97.+eh*13.)),hc=h1(id+vec2(sd*61.,eh*37.)),win=0.,rail=0.,sha=0.;vec3 lc=vec3(0.);float on=0.;
  if(kind==2){ // offices: bands of glass or a curtain wall
   if(r2<.45){win=bar(q.y,qw.y,.26,.84)*(1.-.0*q.x);win*=1.-.8*bar(q.x,qw.x,0.,.07);sha=bar(q.y,qw.y,.74,.84)*.5;}
   else if(r2<.8){win=(1.-bar(q.x,qw.x,-.0,.045))*(1.-bar(q.y,qw.y,0.,.05))*.98;alb=mix(alb,vec3(.33,.35,.37),.6);}
   else{win=bar(q.x,qw.x,.16,.84)*bar(q.y,qw.y,.24,.80);sha=bar(q.x,qw.x,.16,.84)*bar(q.y,qw.y,.68,.80)*.7;}
   gc=mix(vec3(.030,.036,.042),r3<.33?vec3(.028,.050,.046):r3<.6?vec3(.024,.036,.060):vec3(.045,.040,.034),.7);
   float g=floor(id.x/(4.+floor(r1*5.))),fq=h1(vec2(g+sd*31.,id.y+eh*11.));on=step(.60+.25*step(.7,r3),fq)*step(h1(vec2(id.y,sd*41.)),.72);lc=mix(vec3(.86,.95,1.),vec3(1.,.84,.62),step(.6,h1(vec2(id.y*3.+g,sd*17.))))*(.6+.6*hc);
   on=mix(on,.26,small);lc=mix(lc,vec3(.93,.89,.80)*.9,small);
  }else if(!blank){
   bool school=kind==3;
   if(school){win=bar(q.x,qw.x,.10,.90)*bar(q.y,qw.y,.30,.80);win*=1.-.7*bar(q.x*3.+.5,qw.x*3.,.46,.54);sha=bar(q.x,qw.x,.10,.90)*bar(q.y,qw.y,.68,.80)*.8;rail=bar(q.y,qw.y,.86,1.)*.4;alb=mix(alb,r1<.5?vec3(.56,.54,.49):vec3(.36,.20,.15),.7);}
   else{ // flats: every column of the house has its own kind of window
    float ba=mix(step(.52,h),.48,small),th=1.-.0*ba;float hw=mix(.30+.10*step(.3,h),.36,small);
    float W=bar(q.x,qw.x,.5-hw,.5+hw)*bar(q.y,qw.y,.30,.76),Bv=bar(q.x,qw.x,.05,.95),B=Bv*bar(q.y,qw.y,.36,.90);
    win=mix(W,bar(q.x,qw.x,.12,.88)*bar(q.y,qw.y,.10,.74)*.72,ba);deep=B*ba;rail=ba*Bv*bar(q.y,qw.y,.0,.33);sha=mix(bar(q.x,qw.x,.5-hw,.5+hw)*bar(q.y,qw.y,.64,.76)*.7,B*.62,ba);
    float fr=bar(q.x,qw.x,.5-hw-.02,.5+hw+.02)*bar(q.y,qw.y,.28,.78)-W;alb=mix(alb,vec3(.55,.55,.53),sat(fr)*(1.-ba)*.7);
    win*=1.-.55*bar(q.x*2.,qw.x*2.,.47,.53)*(1.-ba);
    // cages of iron bars and air conditioners, as on every old house here
    float cg=step(.45,hc)*(1.-ba)*(1.-small)*step(r3,.75);if(cg>0.){float b=bar(u/.14,w.x/.14,0.,.16)+bar(v/.42,w.y/.42,0.,.07);win*=1.-.75*sat(b);alb=mix(alb,vec3(.42,.42,.40),sat(b)*W*.8);}
    float ac=step(.55,fract(hc*7.7))*(1.-small)*bar(q.x,qw.x,.56,.80)*bar(q.y,qw.y,.08,.24);alb=mix(alb,vec3(.56,.56,.54)*(.55+.45*bar((v-gh)/.09,w.y/.09,.3,1.)),ac);win*=1.-ac;
    alb=mix(alb,mix(wall*1.08,vec3(.50,.52,.52),step(.5,fract(h*9.))),rail*.75);
   }
   vec2 un=vec2(floor(id.x/2.),id.y);float hu=h1(un+vec2(sd*53.,eh*71.)),pr=school?.16:.36;on=step(1.-pr,hu)*(.35+.65*step(.35,hc));lc=lamp(h1(un*1.7+sd*23.))*(.35+.75*h1(id*2.3+sd));
   if(school)lc=vec3(.9,.97,1.)*.9;on=mix(on,pr*.78,small);lc=mix(lc,vec3(.96,.74,.50)*.7,small);
  }else{float o1=step(.55,h)*bar(q.x,qw.x,.38,.62)*bar(q.y,qw.y,.42,.70);win=mix(o1,.03,small);on=mix(step(.8,hc),.2,small);lc=vec3(1.,.8,.55)*.5;}
  win*=up;rail*=up;sha*=up;deep*=up*(1.-rail);
  // floor bands
  if(kind!=2)alb*=1.-.10*up*bar(q.y,qw.y,0.,.045);
  // curtains and depth of the room
  float cu=(1.-small)*(.5+.5*bar(q.x*2.+hc,qw.x*2.,.1,.62));lc*=mix(1.,.55+.75*cu,1.-small)*mix(1.,.65+.5*fract(q.y),1.-small);
  alb*=1.-.5*deep*(1.-win);glass=win;em+=lc*on*win*(kind==2?.62:.78);rec=1.-.85*sat(sha);alb*=1.-.45*sat(sha)*(1.-glass);
  // ---- street level
  float g0=sat((gh-v)/max(w.y,.05)+.5);if(g0>0.&&H>0.&&kind!=3){
   if(shop){float sw=4.+3.*fract(eh*5.3),k=max(1.,floor(L/sw+.4)),x=u/L*k,xw=w.x/L*k,c=floor(x),far=smoothstep(.3,.9,xw),z=h1(vec2(c,sd*77.+eh)),y=h1(vec2(c+9.,sd*31.));
    float sg=one(v,w.y,2.95,4.25)*bar(x,xw,.03,.97),op=one(v,w.y,.12,2.85)*bar(x,xw,.06,.94);vec3 hue=z<.20?vec3(.60,.08,.06):z<.36?vec3(.09,.28,.13):z<.50?vec3(.10,.17,.42):z<.64?vec3(.64,.42,.07):z<.84?vec3(.62,.61,.57):vec3(.12,.12,.13);hue=mix(hue,vec3(.38,.27,.19),far);
    float open=mix(step(.25,y),.75,far);vec3 a=mix(vec3(.20,.19,.18),vec3(.40,.40,.39)*(.75+.25*bar(v/.12,w.y/.12,.2,1.)),1.-open);alb=mix(alb,mix(mix(wall*.8,a,op),hue,sg),g0);
    float lt=.55+.45*bar(x*2.3+z,xw*2.3,.1,.8);em+=g0*M.w*(op*open*lt*mix(vec3(1.,.78,.50),vec3(.88,.96,1.),mix(step(.55,y),.45,far))*.72+sg*step(.22,mix(z,.7,far))*(hue*1.7+.10)*.62);glass=mix(glass,op*open*.55,g0);rec=mix(rec,1.-.75*op,g0);}
   else{float x=u/2.9,xw=w.x/2.9,far=smoothstep(.3,.9,xw),c=h1(vec2(floor(x),sd*51.+eh)),op=bar(x,xw,.10,.90)*one(v,w.y,.1,2.5)*mix(step(.35,c),.6,far);alb=mix(alb,mix(vec3(.36,.37,.36),vec3(.22,.25,.24),step(.6,c))*(.8+.2*bar(v/.11,w.y/.11,.25,1.)),op*g0*(blank?0.:1.));em+=g0*op*step(.86,mix(c,.0,far))*vec3(1.,.75,.45)*.35*M.w;}
  }
  if(H<6.5&&kind!=3){alb=mix(alb,alb*(.82+.18*bar(u/.2,w.x/.2,.2,1.)),.8);}
 }
 vec3 E=lit(vP,n,v,rec);vec3 Lo=alb*(1.-glass)*E/3.14159;
 if(glass>0.){vec3 r=reflect(-V,n);float fr=.07+.93*pow(1.-max(dot(V,n),0.),5.);float hz=smoothstep(-.10,.30,r.z+.12*(h1(floor(vU/vec2(1.6,1.9)))-.5));vec3 sk=mix(vec3(.16,.16,.155),vec3(.62,.72,.86),hz)*1.05*DAY+mix(vec3(.030,.022,.015)*V2.w,vec3(.004,.005,.009),hz)*(1.-DAY);
  Lo+=glass*(gc*E*.30+sk*max(fr,.16)*(1.-.68*deep)+vec3(.05,.045,.038)*DAY*.5);}
 Lo+=em*(1.-DAY)*M.y+em*DAY*.05;
 vec3 A=mix(alb,vec3(.07,.075,.08),glass);o=vec4(fin(Lo,A,vP,v)*F.x,F.x);}`;
// ---------- roofs
const V_ROOF = VERT + `uniform float uQ;in ivec2 a0;in uint a1;in uvec3 a2;
#ifndef DEPTH
out vec3 vP;flat out vec4 vR;out vec2 vX;
#endif
void main(){vec3 P=lab(vec3(vec2(a0)*uQ,float(a1)*.1));
#ifndef DEPTH
 vP=P;vX=P.xy;vR=vec4(float(a2.x),float(a2.y)/255.,float(a1)*.1,float(a2.z));
#endif
 gl_Position=put(P);}`;
const F_ROOF = LIGHT + `uniform vec3 uPal[32];in vec3 vP;flat in vec4 vR; // kind, seed, height, colour from the satellite picture (255: none)
in vec2 vX;
void main(){float s=vR.y,r1=fract(s*11.3+.2),r2=fract(s*23.9+.6),px=max(length(dFdx(vX)),length(dFdy(vX)));float a=s*6.28;vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*vX;
 float n1=textureLod(uNoise,q/37.+s,max(0.,log2(px*14.))).r,n2=textureLod(uNoise,q/9.+s*3.,max(0.,log2(px*57.))).b;
 vec3 c=r1<.42?vec3(.290,.285,.272):r1<.58?vec3(.20,.245,.215):r1<.74?vec3(.36,.345,.32):r1<.86?vec3(.29,.195,.155):vec3(.42,.42,.41);
 if(vR.x>4.5||(vR.z<9.&&r2<.55)){c=r1<.3?vec3(.22,.28,.25):r1<.5?vec3(.24,.30,.36):r1<.65?vec3(.32,.20,.16):vec3(.40,.41,.41);c*=.80+.2*bar(q.x/.76,max(px,.01)/.76,.16,1.);}
 if(vR.w<254.){vec3 k=uPal[int(vR.w)]*.60;k=mix(vec3(lum(k)),k,.58);c=mix(c,k,.72);}
 c*=(.72+.56*n1)*(.80+.40*n2);vec3 E=lit(vP,vec3(0,0,1),vR.z,1.);o=vec4(fin(c*E/3.14159,c,vP,vR.z)*F.x,F.x);}`;
// ---------- boxes, tanks, sheds and lamp posts. a0: x y z yaw, a1: half length, half width, height, kind, a2: colour, random
const V_BOX = VERT + `in vec4 p;in vec4 a0;in vec4 a1;in vec2 a2;
#ifndef DEPTH
out vec3 vP,vN;out vec2 vU;flat out vec4 vD;
#endif
void main(){ // p: corner -1..1, 0..1, and which side: 0 1 2 3 around, 4 top
 int k=int(a1.w+.5);vec3 q=vec3(p.xy*a1.xy,p.z*a1.z),n=vec3(0);float c=cos(a0.w),s=sin(a0.w);int f=int(p.w+.5);
 if(f==5)n=vec3(p.xy,0.);else
 n=f==0?vec3(0,-1,0):f==1?vec3(1,0,0):f==2?vec3(0,1,0):f==3?vec3(-1,0,0):vec3(0,0,1);
 if(k==2&&p.z>.5){float e=.42;if(f==4){}q.z+=p.y*.35;if(f==4)n=normalize(vec3(0,-.35/a1.y,1.));} // a shed: the roof slopes to one side
 vec3 P=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z);P=lab(P+a0.xyz);
#ifndef DEPTH
 vN=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);vP=P;vU=f==4?q.xy:f==5?vec2(atan(p.y,p.x)*a1.x,q.z):vec2(f==0||f==2?q.x:q.y,q.z);vD=vec4(float(k),a2,a0.z);
#endif
 gl_Position=put(P);}`;
const F_BOX = LIGHT + `in vec3 vP,vN;in vec2 vU;flat in vec4 vD;
void main(){vec3 n=normalize(vN);float k=vD.x,h=vD.y,r=vD.z;vec2 w=max(fwidth(vU),vec2(1e-3));vec3 c;float gl=0.;
 if(k<.5){c=mix(vec3(.50,.47,.41),vec3(.40,.40,.39),r);if(n.z<.5)c*=1.-.55*one(vU.x,w.x,-.45,.45)*one(vU.y,w.y,0.,2.05);else c*=.75;}
 else if(k<1.5){c=vec3(.56,.57,.58)*(.80+.2*bar(vU.y/.22,w.y/.22,.2,1.));gl=.5;}
 else if(k<2.5){c=h<.24?vec3(.17,.25,.21):h<.42?vec3(.20,.27,.34):h<.56?vec3(.32,.18,.13):h<.82?vec3(.40,.41,.41):vec3(.43,.40,.33);c*=.75+.3*r;c*=n.z>.5?.80+.2*bar(vU.x/.62,w.x/.62,.16,1.):.72+.2*bar(vU.x/.3,w.x/.3,.2,1.);if(n.z>.5)c*=.75+.5*textureLod(uNoise,vP.xy/17.+r,max(0.,log2(max(w.x,w.y)*30.))).r;else c*=1.-.5*bar(vU.x/2.1,w.x/2.1,.2,.8)*one(vU.y,w.y,.9,1.8);}
 else if(k<3.5){c=vec3(.50,.50,.49);if(n.z>.5)c*=1.-.6*smoothstep(.62,.45,length(vU));else c*=.7+.3*bar(vU.y/.12,w.y/.12,.3,1.);}
 else c=vec3(.23,.24,.25);
 vec3 E=lit(vP,n,k>3.5?vP.z:12.+vD.w,1.);vec3 L=c*E/3.14159;if(gl>0.){vec3 V=normalize(C.xyz-vP);vec3 r_=reflect(-V,n);L+=gl*.35*mix(vec3(.2),vec3(.8,.9,1.),sat(r_.z*.5+.5))*DAY*(n.z>.5?.4:1.);}
 o=vec4(fin(L,c,vP,vP.z)*F.x,F.x);}`;
// ---------- decks and the tower Taipei 101
const V_SOLID = VERT + `in vec3 a0;in vec3 a1;in vec3 a2;
#ifndef DEPTH
out vec3 vP,vN,vU;
#endif
void main(){vec3 P=lab(a0);
#ifndef DEPTH
 vP=P;vN=a1;vU=a2;
#endif
 gl_Position=put(P);}`;
const F_SOLID = LIGHT + `in vec3 vP,vN,vU;
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec2 w=max(fwidth(vU.xy),vec2(1e-3));float m=vU.z,px=max(w.x,w.y);vec3 c,em=vec3(0.);float z=vP.z;
 float n1=textureLod(uNoise,vU.yx/vec2(23.,41.),max(0.,log2(px*22.))).r;vec3 E=lit(vP,n,m>.5&&m<1.5?0.:z,1.);
 if(m<.5)c=vec3(.40,.39,.37)*(.75+.5*n1);
 else if(m<1.5){c=vec3(.105,.105,.108)*(.82+.36*n1);float hw=vU.x;} // u across, v along; the lines come from the lane width
 else if(m<2.5)c=vec3(.47,.46,.44)*(.78+.44*n1)*(1.-.12*bar(vU.x/6.,w.x/6.,0.,.02));
 else{vec2 q=vec2(vU.x/1.7,z/4.2),qw=vec2(w.x/1.7,w.y/4.2);float gl=(1.-bar(q.x,qw.x,0.,.12))*(1.-bar(q.y,qw.y,0.,.2));c=mix(vec3(.30,.36,.34),vec3(.08,.13,.12),gl);float on=step(.60,h1(floor(q)+floor(n.xy*3.)));em=vec3(.95,.92,.75)*.30*gl*mix(on,.4,smoothstep(.3,.9,max(qw.x,qw.y)));em+=vec3(.55,.75,.35)*.10*smoothstep(350.,440.,z);E+=vec3(.2)*DAY;}
 if(m>.5&&m<1.5){em+=top_(vP.xy,max(0.,log2(px/1.4))).rgb*(c*.9+.05)*2.4*M.w;float a=abs(vU.x);c=mix(c,vec3(.55),one(mod(vU.x+1.75,3.5),w.x,1.66,1.84)*bar(vU.y/10.,w.y/10.,0.,.4)*.8);}
 o=vec4(fin(c*E/3.14159+em*(1.-DAY)*M.y,c,vP,z)*F.x,F.x);}`;
// ---------- the Everlight Building
const V_EVER = VERT + `in ivec3 a0;in vec4 a1;in ivec2 a2;in uint a3;in float a4;
#ifndef DEPTH
out vec3 vP,vN;out vec2 vU;out float vA;flat out int vM;
#endif
void main(){vec3 P=vec3(a0)*.01;
#ifndef DEPTH
 vP=P;vN=a1.xyz;vU=vec2(a2)*.01;vA=a4;vM=int(a3);
#endif
 gl_Position=put(lab(P));}`;
const F_EVER = LIGHT + `in vec3 vP,vN;in vec2 vU;in float vA;flat in int vM;uniform vec4 uMa[24],uMg[24];uniform vec3 uFl; // colour + rough; glow + (1 windows, metal in the fraction); floors: first, height, room width
void main(){vec3 n=normalize(vN),V=C.xyz-vP;float dist=length(V);V/=dist;vec4 a=uMa[vM],g=uMg[vM];bool win=g.w>=1.;float metal=fract(g.w)*1.02;vec2 w=max(fwidth(vU),vec2(1e-3));float px=max(w.x,w.y);vec3 c=a.rgb;
 px=max(length(dFdx(vP)),length(dFdy(vP)));float n1=textureLod(uNoise,vec2(dot(vP.xy,vec2(-n.y,n.x)+n.xy*.2*n.z)+vP.x*n.z,vP.z+vP.y*n.z)/vec2(13.,29.),max(0.,log2(px*40.))).r;if(!win)c*=.93+.14*n1;
 vec3 E=lit(vP,n,vP.z,1.);E*=mix(.25,1.,vA);
 // soft light from below on the building at night
 if(DAY<1.){float up=exp(-vP.z/9.),mid=exp(-vP.z/34.),cr=smoothstep(40.,57.,vP.z);E+=(vec3(1.,.78,.52)*(3.9*up+1.05*mid)+vec3(1.,.84,.64)*.50*cr+vec3(.10,.15,.27)*.9)*(1.-DAY)*(.35+.65*max(1.-n.z,0.))*mix(.4,1.,vA)*M.w;if(vP.x<-16.&&vN.x<-.5){float f=smoothstep(28.,65.,vP.z);E+=vec3(1.,.97,.90)*(3.6*f*f*f+.45*f)*(1.-DAY)*M.w;}} // the lamps on the crown wash the west wall
 vec3 r=reflect(-V,n);float nv=max(dot(n,V),0.),fr=pow(1.-nv,5.),hz=smoothstep(-.12,.32,r.z);vec3 sk=mix(vec3(.20,.20,.19),vec3(.66,.76,.90),hz)*DAY+mix(vec3(.040,.029,.019)*V2.w,vec3(.006,.008,.014),hz)*(1.-DAY),L;
 if(win){ // a room behind the pane: floor, ceiling with lamps, walls; every room has its own light
  float fh=uFl.y,rw=uFl.z;vec2 q=vec2(vU.x/rw,(vU.y-uFl.x)/fh),id=floor(q),f=q-id;vec3 t=vec3(-n.y,n.x,0.);vec3 d=vec3(dot(-V,t),-V.z,max(dot(V,n),.05));float D=6.;
  vec3 b=vec3(((d.x>0.?1.-f.x:f.x)*rw)/max(abs(d.x),1e-3),((d.y>0.?1.-f.y:f.y)*fh)/max(abs(d.y),1e-3),D/d.z);float m=min(b.x,min(b.y,b.z));vec3 h=vec3(f*vec2(rw,fh),0.)+d*m;
  float un=h1(vec2(floor(id.x/3.),id.y)+3.7),hr=h1(id+17.),on=step(.50,un)*step(.12,hr);vec3 lc=mix(vec3(1.,.72,.42),vec3(.86,.95,1.),step(.68,h1(vec2(id.y,floor(id.x/3.)+5.))));vec3 s=vec3(.44,.42,.39);float br;
  if(m==b.y&&d.y>0.){float lp=bar(h.x/rw*2.,.05,.22,.78)*bar(h.z/2.,.05,.35,.55);s=vec3(.7);br=.40+2.6*lp;}else if(m==b.y){s=vec3(.26,.24,.22);br=.75;}else if(m==b.z){s=mix(vec3(.55,.53,.49),vec3(.30,.33,.36),step(.5,hr));br=.8*(1.-.35*step(.45,h1(floor(h.xy/.9)+id)));}else{br=.7;s=vec3(.5,.49,.46);}
  float small=smoothstep(.10,.45,max(w.x/rw,w.y/fh));vec3 room=mix(s*br,vec3(.40),small);on=mix(on,.44,small);float bl=mix(step(1.-.55*fract(hr*5.),f.y),.25,small);room=mix(room,vec3(.52,.505,.48)*.72,bl*.75);
  vec3 gl=dot(g.rgb,vec3(1.))>.01?g.rgb/max(max(g.r,g.g),g.b):vec3(1.);L=room*(mix(lc,lc*gl,.35)*on*1.9+.016)*(1.-DAY)*M.y+room*DAY*(.10+.30*on)*vec3(.80,.90,.88);L+=sk*(.07+.93*fr)*1.05*vA;c=vec3(.08);}
 else{L=c*E/3.14159*(1.-metal*.55)+sk*mix(vec3(.04),c,metal)*(metal*.55+.45*fr)*(1.-a.w*.6)*vA+g.rgb*(1.-DAY)*M.y;}
 o=vec4(fin(L,c,vP,vP.z)*F.x,F.x);}`;
// ---------- trees: clumps of leaves around a crown. p: corner; one instance per tree, the clumps are vertices
const V_TREE = VERT + `uniform vec2 uN;uniform mat3 uFace;in vec3 a0; // uN: clumps per tree, 1/count
out vec2 vU;
#ifndef DEPTH
out vec3 vP,vN;flat out vec4 vC;
#endif
void main(){int v=gl_VertexID%6,k=gl_VertexID/6;vec2 c=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.);vec3 a=lab(a0*vec3(.1,.1,.1));float h=a0.z*.1;vec2 g=a0.xy*.1;a.z-=h;float s1=h1(g),s2=h1(g+7.),s3=h1(vec2(float(k),s1*99.)),s4=h1(vec2(float(k)+31.,s2*99.));
 float R=h*(.30+.13*s1),z0=h*.62,zr=h*.40;float i=(float(k)+.5)*uN.y,ct=1.-1.55*i,st=sqrt(max(0.,1.-ct*ct)),ph=float(k)*2.39996+s1*6.283;vec3 d=vec3(cos(ph)*st,sin(ph)*st,ct);
 float rr=.58+.30*s3;vec3 q=a+vec3(d.xy*R*rr,z0+d.z*zr*rr);float S=R*(uN.x>32.?.40:uN.x>20.?.47:uN.x>12.?.56:uN.x>6.?.80:1.15)*(.8+.45*s4);float an=s4*6.28,ca=cos(an),sa=sin(an);vec2 e=mat2(ca,sa,-sa,ca)*c;
 if(k==int(uN.x)){q=a+vec3(0,0,z0*.5);vec3 rt=normalize(uFace[0]);q+=rt*c.x*h*.022+vec3(0,0,1)*c.y*z0*.5;vU=vec2(-9.);}else{q+=(uFace[0]*e.x+uFace[1]*e.y)*S;vU=c*.5+.5;}
#ifndef DEPTH
 vP=q;vN=normalize(d*.9+vec3(e.x*uFace[0]+e.y*uFace[1])*.45);vC=vec4(s1,s2,s3,h);
#endif
 gl_Position=put(q);}`;
const F_TREE = LIGHT + `uniform sampler2D uLeaf;in vec2 vU;in vec3 vP,vN;flat in vec4 vC;
void main(){vec3 c;float a=1.;if(vU.x<-1.)c=vec3(.13,.10,.075);else{vec4 t=texture(uLeaf,vU);float l=log2(max(length(dFdx(vU)),length(dFdy(vU)))*256.);a=sat(t.a*(1.+.35*max(l,0.)));a=sat((a-.42)/max(fwidth(a),.02)*.7+.5);if(l>4.)a=max(a,.8);
  c=mix(vec3(.052,.088,.030),vec3(.095,.125,.040),vC.y)*(.34+1.05*t.r)*(.72+.52*vC.z);c=mix(c,vec3(.060,.088,.042),.25);}
 if(a<.02)discard;vec3 n=normalize(vN);float z=vP.z/max(vC.w,1.);vec3 E=vec3(0.);if(DAY>0.){float s=shadow(vP,vec3(0,0,1)),nl=dot(n,Sun.xyz);E=(SUNC*(sat(nl*.75+.25)*.95+.16)*mix(.42,1.,s)+SKYC*(.45+.45*n.z)*mix(.35,1.,sat(z*1.3)))*DAY;}
 if(DAY<1.){vec4 g=top_(vP.xy,2.);E+=(nightSky(.5+.4*n.z,.8)+g.rgb*M.w*(3.2*exp(-vP.z/9.)*(.75-.45*n.z)+.4))*(1.-DAY);}
 a*=F.y;o=vec4(fin(c*E/3.14159*1.25,c,vP,vP.z),a);}`;
// ---------- cars. Lines come from a texture, so nothing is computed per frame outside the chip
const PATH = `uniform sampler2D uPath;in vec4 a0;in vec4 a1; // first point, points, lane, speed (rounds per second) | phase, seed, kind, length m
vec4 pt(float i){int k=int(a0.x+i);return texelFetch(uPath,ivec2(k&1023,k>>10),0);}
void where(float ds,out vec3 P,out vec2 D,out float fade){float s=fract(a1.x+a0.w*T.x)*a0.y+ds*a0.y/a1.w*sign(a0.w);s=clamp(s,0.,a0.y-.001);float i=floor(s);vec4 p=pt(i),q=pt(i+1.),r=pt(min(i+2.,a0.y)),l=pt(max(i-1.,0.));float f=s-i;P=mix(p.xyz,q.xyz,f);D=normalize(mix(q.xy-l.xy,r.xy-p.xy,f)+1e-5)*sign(a0.w);P.xy+=vec2(D.y,-D.x)*(a0.w>0.?a0.z:abs(a0.z));fade=smoothstep(0.,1.6,s)*smoothstep(0.,1.6,a0.y-s);}
`;
const V_CAR = VERT + PATH + `in vec4 p;in vec3 n;out vec3 vP,vN,vL;flat out vec3 vC;
void main(){vec3 P;vec2 D;float f;where(0.,P,D,f);int k=int(a1.z);vec3 s=k==2?vec3(5.6,1.25,3.0):k==3?vec3(2.4,.92,1.95):vec3(2.2,.90,1.42);vec3 q=p.xyz;if(k>=2&&p.w>.5)q.x=q.x>0.?.95:-.98;if(k>=2&&p.w>.5)q.y*=1.13;q*=s;vL=vec3(q.xy,p.z);vL.x=p.w;q*=f;P+=vec3(D*q.x+vec2(-D.y,D.x)*q.y,q.z);P=lab(P);vN=vec3(D*n.x+vec2(-D.y,D.x)*n.y,n.z);vP=P;
 float h=a1.y;vC=k==1?vec3(.62,.36,.02):k==2?(h<.5?vec3(.42,.46,.48):vec3(.16,.32,.42)):h<.34?vec3(.60,.60,.59):h<.54?vec3(.34,.35,.36):h<.76?vec3(.035,.036,.04):h<.90?vec3(.13,.14,.15):h<.95?vec3(.30,.05,.04):vec3(.06,.11,.24);gl_Position=f<=0.?vec4(2.,2.,2.,1.):put(P);}`;
const F_CAR = LIGHT + `in vec3 vP,vN,vL;flat in vec3 vC;
void main(){vec3 n=normalize(vN),c=vC,V=normalize(C.xyz-vP);float g=vL.x>.5&&n.z<.6?1.:0.;if(vL.z<.13)c=vec3(.02);vec3 r=reflect(-V,n);vec3 E=lit(vP+vec3(0,0,.4),n,1.,1.);vec3 sk=mix(vec3(.22),vec3(.72,.82,.95),sat(r.z*1.4+.1))*DAY+vec3(.02,.016,.012)*(1.-DAY);float fr=.05+.6*pow(1.-max(dot(n,V),0.),4.);vec3 L=mix(c,vec3(.02),g)*E/3.14159+sk*fr*(1.+2.*g);o=vec4(fin(L,c,vP,vP.z)*F.w,F.w);}`;
// pools of light on the road before and behind each car
const V_BEAM = VERT + PATH + `out vec2 vU;flat out vec3 vC;out vec3 vP;
void main(){int v=gl_VertexID%6,k=gl_VertexID/6;vec2 c=vec2(v==1||v==2||v==4?1.:0.,v==2||v==4||v==5?1.:-1.);vec3 P;vec2 D;float f;where(k==0?2.2+c.x*9.:-2.2-c.x*2.6,P,D,f);P+=vec3(vec2(-D.y,D.x)*c.y*(k==0?1.1+c.x*2.1:1.1),.07);vU=vec2(c.x,c.y);vC=k==0?vec3(1.,.90,.72)*.62:vec3(1.,.07,.03)*.34;vP=lab(P);gl_Position=f<=0.?vec4(2.,2.,2.,1.):put(vP);gl_Position.z-=.0004*gl_Position.w;}`;
const F_BEAM = LIGHT + `in vec2 vU;flat in vec3 vC;in vec3 vP;void main(){float a=exp(-vU.x*2.6)*smoothstep(0.,.06,vU.x)*sq(1.-vU.y*vU.y)*(1.-vU.x);vec3 c=enc(tm(vC*a))*(1.-DAY)*F.w*M.w;c*=exp(-length(vP-C.xyz)*V0.w);o=vec4(c,0.);}`;
// lamps of cars as small points with a soft halo; corner 0..3: two white, two red
const V_CARLAMP = VERT + PATH + `uniform vec2 uPix;flat out vec3 vC;flat out float vR;
void main(){int k=gl_VertexID;float e=k<2?1.:-1.;vec3 P;vec2 D;float f;where(0.,P,D,f);float w=int(a1.z)==2?1.1:.68,l=int(a1.z)==2?5.6:2.2;P+=vec3(D*e*l+vec2(-D.y,D.x)*(k%2==0?w:-w),k<2?.65:.8);P=lab(P);gl_Position=put(P);vec3 r=C.xyz-P;float d=length(r),c=dot(r/d,normalize(vec3(D*e,.10)));float I=smoothstep(-.12,.75,c);if(k<2)I=I*(.35+2.2*pow(max(c,0.),10.));else I*=.7;
 float s=uPix.x*.17/d; // the size of the lamp in pixels
 float z=max(s*3.2,uPix.y*2.3);vR=z;gl_PointSize=min(z*(k<2?1.7:1.3),64.);I*=min(1.,sq(s*3.2/z)*9.+.10*smoothstep(4500.,300.,d));vC=(k<2?vec3(1.,.93,.80)*1.5:vec3(1.,.10,.05)*1.15)*I*f*(1.-DAY)*F.w*M.w*exp(-d*V0.w*.8);if(I*f<.004)gl_Position=vec4(2.,2.,2.,1.);gl_Position.z-=.0012*gl_Position.w;}`;
// street lamps, shop signs, red lights: xyz + size, colour + kind
const V_GLOW = VERT + `uniform vec2 uPix;in vec4 a0;in vec4 a1;flat out vec3 vC;flat out float vR;
void main(){vec3 P=lab(a0.xyz);gl_Position=put(P);float d=length(C.xyz-P),s=uPix.x*a0.w/d,z=max(s*4.,uPix.y*2.4);vR=z;gl_PointSize=min(z*2.,160.);float I=min(1.,sq(s*4./z)*7.+.12*smoothstep(6000.,300.,d));vC=a1.rgb*I*(1.-DAY)*M.w*F.w*exp(-d*V0.w*.8);if(a1.w>.5)vC*=.35+.65*smoothstep(.2,.8,.5+.5*sin(T.x*1.6+a1.w*9.));if(DAY>=1.)gl_Position=vec4(2.,2.,2.,1.);gl_Position.z-=.0012*gl_Position.w;}`;
const F_GLOW = COMMON + `flat in vec3 vC;flat in float vR;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=exp(-r*30.)+.26*exp(-r*7.)*(1.-r)+.10*sq(1.-r);o=vec4(vC*a,0.);}`;
// light of lamps laid on the ground, once, into the map uTop
const V_POOL = COMMON + `uniform vec2 uMap;in vec4 a0;in vec4 a1;flat out vec3 vC;out vec2 vU;void main(){int v=gl_VertexID;vec2 c=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.);vU=c;vC=a1.rgb*uMap.y;gl_Position=vec4((a0.xy+c*a0.w)*uMap.x*2.,0.,1.);}`;
const F_POOL = COMMON + `flat in vec3 vC;in vec2 vU;out vec4 o;void main(){float r=dot(vU,vU);if(r>1.)discard;o=vec4(vC*sq(1.-r)/(1.+r*3.),0.);}`;
const V_OCC = COMMON + `uniform float uQ,uMapS;in ivec2 a0;in uint a1;in uvec2 a2;void main(){gl_Position=vec4(vec2(a0)*uQ*uMapS*2.,0.,1.);}`;
const F_OCC = COMMON + `out vec4 o;void main(){o=vec4(0.,0.,0.,1.);}`;
const F_SQRT = COMMON + `uniform sampler2D uA;out vec4 o;void main(){vec4 t=texelFetch(uA,ivec2(gl_FragCoord.xy),0);o=vec4(sqrt(t.rgb*.25),t.a);}`;

// ---------- ground and sky: one ray per pixel, the same globe as in space.js
const GROUND = (c) => `
uniform sampler2D uNear,uTp,uNo,uTw,uEa,uWa,uLt,uLn,uLw,uLe,uCity;uniform vec4 uHave;uniform vec2 uHave2; // near, taipei, north, taipei_lights
const vec2 L0=vec2(${c.lon},${c.lat});const float SL=${c.sin},CL=${c.cos};const mat3 L2E=mat3(${c.E},${c.N},${c.U});
// point of the globe in the frame of LAB (m) -> metres to the east and north on the map, exact at every distance
// Series instead of asin and atan: those of Direct3D are wrong by up to 430 m. space.js uses them, so high up (T.z) its error is taken over: then both show the same ground on the same pixel.
vec2 eq(vec3 P){vec3 q=P/RE;float a=(1.+q.z)*CL-q.y*SL,h=sqrt(a*a+q.x*q.x),s=clamp(q.y-SL*q.x*q.x/(h+a),-1.,1.),k=q.x/a,s2=s*s,k2=k*k;
 vec2 r=vec2(k2<.04?k*(1.-k2*(.3333333-k2*(.2-k2*.142857))):atan(q.x,a),s*(1.+s2*(.1666667+s2*(.075+s2*.044643))));
 if(T.z>0.){vec3 n=L2E*normalize(vec3(q.xy,q.z+1.));r=mix(r,vec2(atan(n.y,n.x),asin(clamp(n.z,-1.,1.)))-L0,T.z);}return r*vec2(CL,1.)*RE;}
float ss(float x){return x*x*(3.-2.*x);}float edge(vec2 u,float f){vec2 e=min(u,1.-u)*f;return ss(sat(min(e.x,e.y)));}
struct Gr{vec3 A;float water;float wt;};
vec4 gx,gy;
vec4 tg(sampler2D s,vec2 u,vec2 k){return textureGrad(s,u,gx.xy*k,gy.xy*k);}
float wTw(vec2 l,vec2 u){return ss(sat(min(min(u.x,1.-u.x)*4.,min(u.y,1.-u.y)*5.)*3.333))*smoothstep(-.0016,.0050,(l.x-2.0944)*.66-(l.y-.43633)*.75);}
#define SIDE(m) vec2(1.,-1.)/(m)
Gr ground(vec2 q,float px){Gr g;vec2 l=L0+q/RE/vec2(CL,1.);vec2 uw=vec2(degrees(l.x)-119.,26.-degrees(l.y))/vec2(4.,5.),kw=vec2(57.29578/CL/4.,-57.29578/5.)/RE,ue=vec2(degrees(l.x)-100.,45.-degrees(l.y))/vec2(45.,40.),ke=vec2(57.29578/CL/45.,-57.29578/40.)/RE;
 g.wt=wTw(l,uw);vec3 c;float wn=uHave.z*edge(q/81920.+.5,14.),wp=uHave.y*edge(q/20480.+.5,14.),wr=uHave.x*edge(q/1638.4+.5,16.)*(1.-smoothstep(1.6,4.6,px));
 c=vec3(0.);g.water=0.;if(wr<1.){if(wp<1.){if(wn<1.){c=tg(uTw,uw,kw).rgb;if(g.wt<1.)c=mix(tg(uEa,ue,ke).rgb,c,g.wt);}if(wn>0.)c=mix(c,tg(uNo,q/81920.*vec2(1.,-1.)+.5,SIDE(81920.)).rgb,wn);}if(wp>0.)c=mix(c,tg(uTp,q/20480.*vec2(1.,-1.)+.5,SIDE(20480.)).rgb,wp);g.water=tg(uWa,uw,kw).r;}
 if(g.wt<1.)g.water=mix(smoothstep(1.3,.8,c.g/max(c.b,1e-4)),g.water,g.wt);
 c=mix(pow(c,vec3(.88)),c,g.water);if(wr>0.){vec3 n=tg(uNear,q/1638.4*vec2(1.,-1.)+.5,SIDE(1638.4)).rgb;c=mix(c,n,wr);g.water*=1.-wr;}
 g.A=c;return g;}
`;
const SKY = `
float ridge(float a,float s){return textureLod(uNoise,vec2(a*.159155*2.,s),2.).r;}
vec3 sky(vec3 d){float dz=dot(d,Up.xyz),dip=degrees(acos(clamp(6371./Up.w,0.,1.))),up=degrees(asin(clamp(dz,-1.,1.)))+dip;vec3 c;
 vec3 dy=skyEnc(up);dy+=(vec3(.984,.991,1.)-dy)*.75*exp(-max(up,0.)/2.2)*smoothstep(4.,40.,G.z);
 {float s=max(dot(d,Sun.xyz),0.);dy+=vec3(.05,.035,.010)*pow(s,6.)*(1.-smoothstep(5.,30.,G.z));}
 float lo=(1.-smoothstep(4.,30.,G.z));float u0=max(up,0.);vec3 nt=vec3(.016,.022,.034)+lo*(vec3(.030,.046,.088)*exp(-u0/70.)+(airCol(d)-vec3(.040,.050,.075))*exp(-u0/13.));nt+=lo*V2.w*(vec3(.105,.068,.040)*exp(-u0/3.2)+vec3(.062,.036,.018)*exp(-u0/11.));
 if(DAY<1.&&lo>0.&&up>10.){vec2 g=vec2(atan(d.x,d.y)*cos(radians(up))*57.3,up)/3.1,i=floor(g);float h=h1(i+41.);if(h>.58){vec2 q=(g-i-.18-.64*h2(i))*3.1*.01745/T.y;float s=(h-.58)/.42;nt+=vec3(.86,.93,1.)*(.10+.42*s*s*s)*exp(-dot(q,q)/(.55+.5*s))*lo*smoothstep(10.,26.,up);}}nt+=(1.-lo)*vec3(.010,.022,.040)*exp(-max(up,0.)/1.5);
 c=mix(nt,dy,DAY);
 // the hills around the basin
 float hl=1.-smoothstep(500.,2600.,C.w);if(hl>0.&&up<8.&&up>-1.){float a=atan(d.x,d.y);
  float n1=ridge(a,.13),n2=ridge(a*2.,.47),f=.55+1.7*exp(-sq(a/.42))*1.6+1.0*exp(-sq((a-1.75)/.75))+1.1*exp(-sq((a-2.75)/.55))+.7*exp(-sq((a+.95)/.25))+.8*exp(-sq((a+2.75)/.5));
  float e1=f*(.45+1.1*n1)+.5*(n2-.5)-C.w/300.,e2=f*(.24+.8*ridge(a+1.7,.71))+.4*(ridge(a*2.,.9)-.5)-C.w/180.,w=max(fwidth(up),.02)*.8;
  vec3 k1=mix(vec3(.062,.055,.056),vec3(.745,.785,.825),DAY),k2=mix(vec3(.050,.045,.046),vec3(.655,.705,.745),DAY);c=mix(c,k1,hl*sat((e1-up)/w+.5)*(.18+.62*smoothstep(0.,1.6,up)));c=mix(c,k2,hl*sat((e2-up)/w+.5)*(.12+.70*smoothstep(0.,1.3,up)));}
 return c;}
`;
const F_GROUND = (c) => LIGHT + GROUND(c) + SKY + `
const mat2 Q1=mat2(.8,.6,-.6,.8);
vec2 face(vec3 n){vec3 q=vec3(dot(n,vec3(-.857167,-.515038,0.)),dot(n,vec3(.201244,-.334928,.920505)),dot(n,vec3(-.474088,.789027,.390731)));return q.xy/q.z*6371.;}
float RAD(float x){return pow(max(x,0.),2.667);}float LAMP(float r){return r*(.24+2.5*r);}
float town(vec2 u,float t,float px,float m){return .10+.90*textureLod(uCity,u/t,max(0.,log2(px*1024./t)-.75)).r/m;}
// by day, 2 to 12 km up, a pixel is finer than the 10 m of the satellite picture. Where that shows built-up ground, and no house of the data stands, it gets the grain of a town: blocks,
// lanes, roofs, their shade to the north-east. Drawn by rule, not a map; every bar is the exact share of the pixel, so nothing sparkles, and its mean is the picture itself
vec3 quarter(vec2 q,vec3 c,float px,float wr,float wet){
 float on=uHave.y*edge(q/20480.+.5,14.)*(1.-wr)*(1.-wet)*smoothstep(9.,3.,px);if(on<=0.)return c;
 vec3 b=textureLod(uTp,q/20480.*vec2(1.,-1.)+.5,float(textureSize(uTp,0).x)/1024.).rgb;on*=smoothstep(1.24,1.08,b.g/max(b.r,1e-3))*smoothstep(1.22,1.06,b.b/max(b.r,1e-3))*smoothstep(.055,.11,lum(b))*(1.-smoothstep(.03,.16,top_(q,5.).a));if(on<=0.)return c;
 vec2 w=q+vec2(70.*sin(q.y/690.+1.)+.05*q.y,62.*sin(q.x/810.));w+=vec2(16.*sin(q.y/171.),13.*sin(q.x/143.+2.));float an=h1(floor(w/vec2(610.,470.))+11.);an=an<.35?0.:(an-.68)*1.1;w=mat2(cos(an),sin(an),-sin(an),cos(an))*w;vec2 B=vec2(118.,61.),k=w/B,id=floor(k);k.x+=.37*h1(vec2(id.y,3.));id.x=floor(k.x);float z=h1(id+3.);
 // four rows of houses to a block, every row cut into buildings of its own length
 vec2 u=vec2(fract(k.x),fract(k.y));float lane=bar(k.x,px/B.x,0.,.075)+bar(k.y,px/B.y,0.,.10),row=floor(u.y*4.),len=mix(9.,30.,h1(vec2(row,z*91.))),x=(w.x+37.*h1(id+row*7.))/len,cell=floor(x),h=h1(vec2(cell,row)+id*17.),fine=smoothstep(.62,.24,px/13.);
 float roof=bar(x,px/len,0.,1.-3.4/len)*bar(k.y*4.,px*4./B.y,0.,mix(.86,.66,mod(row,2.))),yard=step(.90,fract(h*13.)),tone=mix(1.,mix(.70+.62*h,.66,yard),fine);vec3 hue=mix(vec3(1.),h>.93?vec3(.72,.95,.88):h>.86?vec3(1.16,.86,.76):h>.80?vec3(.80,.94,1.12):vec3(1.),fine);
 vec3 t=mix(c,b,.62)*mix(.70,1.13*tone,roof)*mix(1.,.82,sat(lane))*mix(1.,.84+.32*fract(z*5.3),fine)*hue;return mix(c,t*1.06,on);}
void main(){
 vec3 d=normalize(V0.xyz*((gl_FragCoord.x-K.z)*K.x)+V1.xyz*((gl_FragCoord.y-K.w)*K.y)-V2.xyz);float dz=dot(d,Up.xyz),b=Up.w*dz,q2=b*b-G.x;bool hit=b<0.&&q2>0.;
 float t=hit?G.x/(sqrt(q2)-b)*1000.:0.;vec3 P=C.xyz+d*t;vec2 q=hit?eq(P):vec2(0.);vec3 n=normalize(vec3(P.xy,P.z+RE));
 {vec2 a=dFdx(q),e=dFdy(q);float m=max(length(a),length(e)),l=t*T.y/max(-dot(d,n),.02)*2.;if(m>l){float k=l/m;a*=k;e*=k;}gx=vec4(a,0.,0.);gy=vec4(e,0.,0.);}
 if(!hit){o=vec4(sky(d)+dith(),1.);return;}
 float cv=max(-dot(d,n),.01),pm=t*T.y,px=max(max(length(gx.xy),length(gy.xy)),.002),wide=T.z;Gr g=ground(q,px);vec3 A=g.A,L=vec3(0.);if(DAY>0.&&G.z<30.)A=quarter(q,A,px,uHave.x*edge(q/1638.4+.5,16.)*(1.-smoothstep(1.6,4.6,px)),g.water);
 // near the ground the map is coarser than the pixel: grain of asphalt and stone
 float fk=smoothstep(.8,.10,px);if(fk>0.){float a=textureLod(uNoise,q/3.1,max(0.,log2(px*165.))).b-.5,b_=textureLod(uNoise,q/19.,max(0.,log2(px*27.))).r-.5;A*=1.+fk*(.5*a+.16*b_);}
 vec4 tp=top_(q,3.);
 // ---- day
 float gs=1.;vec3 mu3=Sun.xyz;
 if(DAY>0.){float ndl=max(dot(n,Sun.xyz),0.);gs=G.z<12.?mix(shadow(vec3(P.xy,P.z),n),1.,max(.5*smoothstep(1.5,8.,G.z),smoothstep(5.,10.,G.z))):1.;float ao=1.-.45*tp.a*(1.-smoothstep(2.,9.,G.z));vec3 I=SUNC*ndl*gs+SKYC*ao;
  vec3 D=A*I/3.14159;if(g.water>.01){float fr=.02+.40*pow(1.-cv,4.5);D=mix(D,A*I/3.14159+SKYC*.32*(fr*2.+.03),g.water);}
  // the air as space.js has it, from above
  vec3 ta=vec3(.093,.138,.227)/(cv+.03);float w=max(wide,smoothstep(8.,90.,G.z));D=D*mix(vec3(1.),exp(-ta),w)+w*vec3(.075,.150,.305)*.335*(1.-exp(-1./(cv+.02)));
  vec3 e=enc(tm(D));float l=lum(e);vec3 pg=mix(vec3(.560,.655,.755),vec3(.965,.980,.995),smoothstep(.12,1.,l))+(e-l)*.22;pg=mix(pg,land(A,gs),(1.-g.water)*smoothstep(.03,.4,cv)*.86);
  L=mix(e,pg,T.w);}
 // ---- night
 vec3 N=vec3(0.);
 if(DAY<1.){float near=1.-wide,nk=1./max(1.,uExp/1.6);
  vec3 me=vec3(.05,.064,.09)*M.z*nk*(max(dot(n,normalize(vec3(.35,.3,.8))),0.)*.8+.2);
  float ao=1.-.5*tp.a*(1.-smoothstep(2.,9.,G.z));vec3 S=(A+.012*g.water)*mix(nightSky(1.,ao)/3.14159,me,smoothstep(1.5,60.,G.z));
  // light: lamps near the building, the 10 m map of the basin, the maps of the engine
  vec2 l=L0+q/RE/vec2(CL,1.),uw=vec2(degrees(l.x)-119.,26.-degrees(l.y))/vec2(4.,5.),kw=vec2(57.29578/CL/4.,-57.29578/5.)/RE;float li=tg(uLw,uw,kw).r,bl=textureLod(uLw,uw,4.3).r;if(g.wt<1.){vec2 ue=vec2(degrees(l.x)-100.,45.-degrees(l.y))/vec2(45.,40.),ke=vec2(57.29578/CL/45.,-57.29578/40.)/RE;li=mix(tg(uLe,ue,ke).r,li,g.wt);bl=mix(textureLod(uLe,ue,2.).r,bl,g.wt);}
  vec2 f=Q1*face(normalize(L2E*n));float pg=pm*.001/sqrt(max(cv,.02)),wl=uHave.w*edge(q/20480.+.5,10.),wm=uHave2.x*edge(q/81920.+.5,14.),up_=smoothstep(120.,300.,G.z),hot=max(wl,wm)*(1.-up_);
  float k=smoothstep(.95,.30,pg/.46);if(li>.03&&k>0.){float m=max(textureLod(uCity,vec2(.5),20.).r,.02);li=mix(li*pow(mix(1.,town(f,50.6,pg,m),k),.36),li,hot);}
  if(hot>0.){float s=0.;if(wl<1.&&wm>0.)s=tg(uLn,q/81920.*vec2(1.,-1.)+.5,SIDE(81920.)).r;if(wl>0.)s=mix(s,tg(uLt,q/20480.*vec2(1.,-1.)+.5,SIDE(20480.)).r,wl);
   s*=mix(1.,uHave2.y,.62*smoothstep(14.,150.,G.z));li=mix(li,s,hot);bl=mix(bl,s*.6,hot);} // these maps are darker than those of the engine, so that streets stand out: from higher up they are lifted
  float qh=textureLod(uCity,f/310.,max(0.,log2(pg*3.3))).g,ql=textureLod(uCity,f/38.,max(0.,log2(pg*27.))).b,ra=RAD(li),rb=RAD(bl),hu=(qh-.5)*1.7+(ql-.5)*.75;
  vec3 lc=mix(vec3(1.,.40,.085),vec3(1.,.70,.36),smoothstep(-.12,.62,hu+ra*.5));lc=mix(lc,mix(vec3(.80,.94,1.),vec3(.86,1.,.62),step(.55,fract(qh*7.3))),smoothstep(.32,.62,hu)*.72);
  vec3 lt=lc*LAMP(ra)+vec3(1.,.60,.28)*LAMP(rb)*.045;lt*=M.y*nk;
  float lo_=mix(.42,1.,smoothstep(2.,16.,G.z));
  float wn=(1.-smoothstep(3.,14.,G.z))*edge(q*G.w+.5,8.)*M.w;if(wn>0.){vec4 p=top_(q,max(0.,log2(px*G.w*float(textureSize(uTop,0).x))));vec3 pl=p.rgb*(A*.9+.05)*2.6;vec3 hue=lc/max(max(lc.r,lc.g),lc.b);pl*=mix(vec3(1.),hue*1.15,smoothstep(1.,9.,G.z));lt=lt*mix(mix(1.,.30,wn),1.,smoothstep(3.,14.,G.z))*lo_+pl*wn;}
  else lt*=lo_;
  vec3 tg_=exp(-vec3(.093,.138,.227)/(cv+.03)*smoothstep(8.,90.,G.z));S=(S+lt)*tg_+(vec3(.75,.95,.9)*.0009*nk/max(cv,.12)+vec3(.0008,.0015,.0032)*M.z*nk/(cv+.28))*smoothstep(8.,90.,G.z);N=enc(tm(S));}
 vec3 c=DAY<=0.?N:DAY>=1.?L:mix(N,L,ss(DAY));o=vec4(haze(c,P-C.xyz,0.)+dith(),1.);}`;
// ---------- streets near the building, sharp: asphalt, lines, crossings, pavements
const V_RIB = VERT + `in vec2 a0;in vec4 a1;in vec4 a2;out vec3 vP;out vec4 vA;flat out vec4 vB;void main(){vP=lab(vec3(a0,0.));vA=a1;vB=a2;gl_Position=put(vP);}`;
const F_RIB = LIGHT + `in vec3 vP;in vec4 vA;flat in vec4 vB; // across, half width, along, class | cut at the start, at the end, length, one way
void main(){float x=vA.x,hw=vA.y,s=vA.z,cl=vA.w;vec2 w=max(vec2(fwidth(x),fwidth(s)),vec2(1e-3));float px=max(length(dFdx(vP.xy)),length(dFdy(vP.xy)));float e=sat((hw-abs(x))/w.x+.5),a=e*F.z*smoothstep(1.6,.5,px);if(a<=0.)discard;vec3 n=vec3(0,0,1),A;
 float n1=textureLod(uNoise,vP.xy/3.1,max(0.,log2(px*165.))).b-.5,n2=textureLod(uNoise,vP.xy/29.,max(0.,log2(px*18.))).r-.5,n3=textureLod(uNoise,vec2(s/60.,x/3.),max(0.,log2(px*40.))).r-.5;
 if(cl>8.5){A=vec3(.30,.285,.265)*(1.+.3*n1+.4*n2)*(1.-.20*bar(x/.6,w.x/.6,0.,.06)-.20*bar(s/.6,w.y/.6,0.,.06));A=mix(A,vec3(.40,.395,.38),sat((abs(x)-hw+3.55)/w.x+.5)*0.);}
 else{A=vec3(.086,.087,.090)*(1.+.55*n1+.45*n2+.25*n3);if(cl>3.5)A*=1.18;float yb=vB.z-s,in0=vB.x>=0.?s-vB.x:1e3,in1=vB.y>=0.?yb-vB.y:1e3,in_=min(in0,in1);float mk=0.;vec3 mc=vec3(.60,.60,.58);
  if(cl<3.5&&vB.z>14.){float body=sat((in_-7.)/w.y+.5);bool two=vB.w<.5;float W=two?hw:2.*hw,ln=max(1.,floor((W-.6)/3.25)),lw=(two?hw-.2:2.*hw-.6)/ln,y=two?abs(x):x+hw-.3,j=y/lw;
   float lane=one(abs(fract(j+.5)-.5)*lw,w.x,-.075,.075)*step(.5,floor(j+.5))*step(floor(j+.5),ln-.5);mk=lane*body*mix(bar(s/10.,w.y/10.,0.,.4),1.,sat((30.-in_)/w.y));
   mk=max(mk,one(hw-abs(x),w.x,.22,.36)*body*.8);if(two&&cl<4.){float yl=one(abs(x),w.x,.08,.20)*body;mk=max(mk,yl);mc=mix(mc,vec3(.60,.38,.05),yl);}
   if(vB.x>=0.||vB.y>=0.){float z=one(in_,w.y,1.,4.6)*bar(x/1.,w.x/1.,0.,.45)*step(abs(x),hw-.3);mk=max(mk,z);mk=max(mk,one(in_,w.y,6.1,6.45)*(two?step(in1<in0?-x:x,0.):(in1<in0?1.:0.)));}}
  else if(cl>3.5&&hw>2.4)mk=one(hw-abs(x),w.x,.18,.28)*.55*sat(in_-1.);
  A=mix(A,mc,mk*(.55+.7*(n2+.3)));}
 vec4 tp=top_(vP.xy,3.),t0=top_(vP.xy,0.);vec3 E=vec3(0.);if(DAY>0.)E+=(SUNC*max(Sun.z,0.)*shadow(vP,n)+SKYC*(1.-.45*tp.a))*DAY;if(DAY<1.)E+=nightSky(1.,1.-.5*tp.a)*(1.-DAY);vec3 L=A*E/3.14159+t0.rgb*(A*.9+.05)*2.6*(1.-DAY)*M.w;
 // wet-looking sheen: lamps mirrored a little in worn asphalt
 o=vec4(fin(L,A,vP,0.),1.)*a;}`;
// ---------- the sports ground beside the building, drawn from its outline in OpenStreetMap, so that it is sharp from close by
const V_YARD = VERT + `out vec3 vP;out vec2 vQ;void main(){int v=gl_VertexID;vec2 c=vec2(v==1||v==2||v==4?1.:0.,v==2||v==4||v==5?1.:0.);vQ=mix(vec2(-122.,-8.),vec2(22.,162.),c);vP=lab(vec3(vQ,0.));gl_Position=put(vP);}`;
const F_YARD = LIGHT + `in vec3 vP;in vec2 vQ;
float px;float ln(float d,float w){return sat((w*.5+px*.5-abs(d))/px)*min(1.,w/px);}float in_(float d){return sat(.5-d/px);}
float box(vec2 p,vec2 b){vec2 q=abs(p)-b;return max(q.x,q.y);}
vec4 court(vec2 q,vec4 b,float an,int k){vec2 p=q-b.xy,u=vec2(cos(an),sin(an));p=vec2(dot(p,vec2(u.x,u.y)),dot(p,vec2(-u.y,u.x)));float a=in_(box(p,b.zw));if(a<=0.)return vec4(0.);vec3 c;float l=0.;vec2 s=abs(p);
 if(k==0){vec2 h=vec2(5.485,11.885);c=mix(vec3(.045,.135,.085),vec3(.050,.115,.27),in_(box(p,h+vec2(1.1,2.2))));float i=in_(box(p,h+.05));l=max(ln(s.x-h.x,.09),ln(s.y-h.y,.12));l=max(l,ln(s.x-4.115,.09));l=max(l,ln(s.y-6.4,.09)*step(s.x,4.115));l=max(l,ln(p.x,.09)*step(s.y,6.4));l=max(l*i,ln(p.y,.10)*step(s.x,5.9)*.8);}
 else if(k<3){vec2 h=vec2(7.0,14.);bool g=k==1;vec3 A=vec3(.045,.165,.095),B=vec3(.27,.060,.045);float i=in_(box(p,h));float y=14.-s.y,key=in_(box(vec2(p.x,y-2.9),vec2(2.45,2.9))),r=length(vec2(p.x,y-1.575)),t3=in_(r-6.4)*step(0.,y);c=mix(g?B:A,g?A:B*1.15,i);c=mix(c,g?B:A,key*i);c=mix(c,g?B:A,in_(length(p)-1.8));
  l=max(ln(box(p,h),.07),ln(p.y,.07)*i);l=max(l,ln(length(p)-1.8,.07));l=max(l,ln(r-6.4,.07)*step(1.0,y)*i);l=max(l,ln(box(vec2(p.x,y-2.9),vec2(2.45,2.9)),.07)*i);}
 else{vec2 h=vec2(4.5,9.);float i=in_(box(p,h));c=mix(vec3(.33,.105,.060),vec3(.40,.155,.080),i);l=max(ln(box(p,h),.07),max(ln(p.y,.07),ln(s.y-3.,.07))*i);}
 return vec4(mix(c,vec3(.68),l*.85),a);}
void main(){px=max(length(dFdx(vQ)),length(dFdy(vQ)))*1.1;float fz=F.z*smoothstep(2.4,.8,px);if(fz<=0.)discard;vec4 c=vec4(0.);
 vec2 a=vec2(-70.12,73.11),u=vec2(.28507,-.95851),v=vec2(-.95851,-.28507),p=vQ-a;float s=dot(p,u),x=dot(p,v),d=length(vec2(x,s-clamp(s,0.,50.48)))-15.18; // infield 15.18 m round this line, six lanes about it
 // campus drive, parking places, plain paving around the sports ground (the picture under it is too coarse from close by)
 {float dr=min(box(vQ-vec2(-72.,108.2),vec2(46.,2.4)),box(vQ-vec2(-28.6,76.),vec2(2.5,34.))),pk=min(box(vQ-vec2(-76.,113.6),vec2(32.5,3.)),min(box(vQ-vec2(-67.,102.2),vec2(25.,3.4)),box(vQ-vec2(-37.,86.7),vec2(2.4,10.)))),near_=min(min(d-7.2,max(abs(x-18.78)-3.6,abs(s-17.5)-52.5)),min(box(vQ-vec2(-67.,137.),vec2(47.,20.5)),box(vQ-vec2(1.,120.),vec2(17.,17.5))));
  float n1=textureLod(uNoise,vQ/3.1,max(0.,log2(px*165.))).b-.5,n2=textureLod(uNoise,vQ/27.,max(0.,log2(px*19.))).r-.5,f=max(1.-smoothstep(0.,1.,min(near_,min(dr,pk))/4.),0.);
  vec3 pv=vec3(.265,.255,.235)*(1.+.35*n1+.45*n2)*(1.-.16*(1.-(1.-ln(mod(vQ.x+1.,2.)-1.,.05))*(1.-ln(mod(vQ.y+1.,2.)-1.,.05))));vec3 as=vec3(.100,.100,.102)*(1.+.5*n1+.4*n2);
  float w=(vQ.x>-39.8&&vQ.x<-34.&&vQ.y<97.)?mod(vQ.y,2.5)-1.25:mod(vQ.x,2.5)-1.25;c=vec4(pv,f*.92);float D=in_(dr),K=in_(pk);c=mix(c,vec4(as,1.),max(D,K));c.rgb=mix(c.rgb,vec3(.55),K*(1.-D)*ln(w,.10)*.8);c.rgb=mix(c.rgb,vec3(.33,.32,.30),ln(min(dr,pk)-.1,.2)*.7*c.a);}
 float tr=in_(abs(d-3.6)-3.6),st=in_(max(abs(x-18.78)-3.6,abs(s-17.5)-52.5)),all_=max(tr,st);
 if(d<9.||abs(x-18.8)<5.){float n1=textureLod(uNoise,vQ/2.3,max(0.,log2(px*222.))).b-.5,n2=textureLod(uNoise,vQ/23.,max(0.,log2(px*22.))).r-.5,n3=textureLod(uNoise,vQ/61.,max(0.,log2(px*8.))).a-.5;
  vec3 g=mix(vec3(.082,.115,.040),vec3(.125,.150,.060),sat(.5+n2*1.5+n3*1.2))*(1.+.7*n1);g*=1.+.055*sign(sin(s*1.05))*smoothstep(1.5,.4,px);float wear=smoothstep(.10,.34,n3+.25*n2);g=mix(g,vec3(.20,.165,.105),wear*.45);
  float L=ln(box(vec2(x,s-25.2),vec2(12.6,27.)),.12);L=max(L,ln(s-25.2,.12)*step(abs(x),12.6));L=max(L,ln(length(vec2(x,s-25.2))-5.,.12));g=mix(g,vec3(.62),L*.6);
  vec3 r=vec3(.285,.070,.045)*(1.+.30*n1+.35*n2);float q=(st>tr?x-15.18:d)/1.2,w=abs(fract(q+.5)-.5)*1.2;r=mix(r,vec3(.66),sat((.03+px*.5-w)/px)*min(1.,.06/px)*.85*step(-.02,q)*step(q,6.02));
  float cu=ln(d+.08,.16);c=mix(c,vec4(g,1.),in_(d));c=mix(c,vec4(r,1.),all_);c.rgb=mix(c.rgb,vec3(.50),cu*.7*(1.-st));c.a=max(c.a,all_);}
 #define CT(X,Y,W,H,A,K) {vec4 k=court(vQ,vec4(X,Y,W,H),A,K);c=mix(c,vec4(k.rgb,1.),k.a);}
 if(vQ.y>98.){CT(-103.9,136.8,8.85,20.1,.0224,0)CT(-86.95,137.2,8.1,20.1,.0224,0)CT(-69.,135.3,9.35,17.35,.0258,1)CT(-50.35,135.75,9.3,17.4,.0258,1)CT(-30.,135.95,10.3,16.9,.0355,2)CT(-7.35,119.8,8.1,17.2,.0466,3)CT(8.85,120.5,8.05,17.15,.0466,3)float n2=textureLod(uNoise,vQ/17.,max(0.,log2(px*30.))).r-.5;c.rgb*=1.+.45*n2;}
 float A=c.a*fz;if(A<.004)discard;vec3 n=vec3(0,0,1),K=c.rgb;vec4 tp=top_(vP.xy,3.),t0=top_(vP.xy,0.);vec3 E=vec3(0.);if(DAY>0.)E+=(SUNC*max(Sun.z,0.)*shadow(vP,n)+SKYC*(1.-.45*tp.a))*DAY;if(DAY<1.)E+=nightSky(1.,1.-.5*tp.a)*(1.-DAY);o=vec4(fin(K*E/3.14159+t0.rgb*(K*.9+.05)*2.6*(1.-DAY)*M.w,K,vP,0.),1.)*A;}`;
// ---------- thin clouds that the camera passes
const F_CLOUD = (c) => LIGHT + `uniform sampler2D uLw;const float SL=${c.sin},CL=${c.cos};
#define MASS max(DAY,smoothstep(.25,1.5,G.z)) // seen from the ground at night thin and torn, else in soft masses
const vec2 WO=vec2(.094,.406); // a place in the noise with the edge of a cloud over the building in all three layers
float dens(vec2 q,float s,float px,vec2 o_){vec2 u=q/s+o_;float l=log2(max(px,1e-3)*512./s);float a=textureLod(uNoise,u*.31+.17+WO,max(0.,l-1.7)).a,b=textureLod(uNoise,u,max(0.,l)).r,e=textureLod(uNoise,u*3.1+.4,max(0.,l+1.6)).b,g=textureLod(uNoise,u*1.7,max(0.,l+.8)).g;float d=(a-.5)*mix(2.6,3.4,MASS)+(b-.5)*mix(2.5,1.7,MASS)+(e-.5)*mix(.8,.40,MASS)+(g-.5)*.3;return smoothstep(mix(.22,.30,MASS),mix(.95,.86,MASS),d);}
void main(){vec3 d=normalize(V0.xyz*((gl_FragCoord.x-K.z)*K.x)+V1.xyz*((gl_FragCoord.y-K.w)*K.y)-V2.xyz);vec4 r=vec4(0.);float dz=d.z;
 vec3 H=vec3(1500.,3100.,5200.),SZ=vec3(5200.,8800.,15000.),AL=vec3(.80,.78,.66);bool dn=dz<0.;
 for(int j=0;j<3;j++){int i=dn?2-j:j;float h=H[i],t=(h-C.w)/(abs(dz)<1e-3?1e-3:dz),th=h*.20;
  vec4 s=vec4(0.);vec2 mv=vec2(T.x*7.,T.x*2.)*(1.+float(i))/SZ[i]+float(i)*.37;
  if(t>0.){vec2 q=C.xy+d.xy*t;float px=t*T.y/max(abs(dz),.05)*(dn?1.:1.8);vec2 dr=mv;float a=dens(q,SZ[i],px,dr);if(a>.002){vec2 e=normalize(Sun.xy+1e-4)*SZ[i]*.012;float a2=dens(q+e*1.6,SZ[i],px*1.5,dr),k=sat(.62+.9*(a-a2)+.25*(1.-a));
    a*=AL[i]*(dn?1.:.62*smoothstep(.02,.35,dz))*smoothstep(th*.2,th*mix(2.6,4.6,MASS),t)*smoothstep(60000.,16000.,t)*min(1.,.55+.35/max(abs(dz),.3));vec3 dy=mix(vec3(.735,.780,.832),vec3(.985,.990,.996),k);
    vec3 nt=dn?vec3(.072,.092,.132)*(.55+1.1*k)+vec3(.052,.040,.030)*V2.w*(.5+.6*a):vec3(.026,.032,.046)*(.7+.9*k)+vec3(.135,.098,.068)*V2.w*(.65+.5*a);s=vec4(mix(nt,dy,DAY),1.)*a;}}
  // close to the layer: its wisps one behind the other, so that the camera goes through something that has depth
  if(abs(h-C.w)<th*5.&&abs(dz)>.05){float nr=1.-smoothstep(th*1.5,th*5.,abs(h-C.w));vec4 w=vec4(0.);for(int k=0;k<4;k++){float hh=h+th*((dn?.75-.5*float(k):.5*float(k)-.75)),u=(hh-C.w)/dz;if(u<=0.)continue;vec2 q=C.xy+d.xy*u;float px=u*T.y/abs(dz),z=SZ[i]*.23,l=log2(max(px,1e-3)*512./z);
    float m=textureLod(uNoise,(q/SZ[i]+mv)*.31+.17+WO,max(0.,l-3.)).a,n=textureLod(uNoise,q/z+mv+float(k)*.018,max(0.,l+.4)).r,e=textureLod(uNoise,q/z*2.7+mv+float(k)*.05,max(0.,l+1.8)).b,a=smoothstep(.12,.80,(m-.5)*3.2+(n-.5)*2.2+(e-.5)*.6-.03*float(k))*mix(.50,.40,DAY)*nr*smoothstep(0.,th*.9,u);if(a<.003)continue;
    float g=sat(.55+(n-.5)*1.6+.15*float(k));vec4 x=vec4(mix(vec3(.085,.106,.150)*(.6+1.*g)+vec3(.060,.046,.034)*V2.w*(.4+.7*g),mix(vec3(.76,.80,.848),vec3(.99),g),DAY),1.)*a;if(dn)w+=x*(1.-w.a);else w=x+w*(1.-x.a);}s=s*(1.-.85*nr)*(1.-w.a)+w;}
  r+=s*(1.-r.a);}
 r*=min(G.y*mix(.84,.66,DAY),1.)*(1.-exp(-r.a*1.5))/max(r.a,1e-3);
 // by day the two lower layers lay their shade on the town
 float sg=DAY*G.y*smoothstep(.25,1.6,G.z)*(1.-smoothstep(14.,45.,G.z));if(dn&&sg>0.){float t0=-C.w/dz;vec2 g=C.xy+d.xy*t0,e=Sun.xy/max(Sun.z,.1);float px=t0*T.y/-dz,a=0.;for(int i=0;i<2;i++)a+=dens(g+e*H[i],SZ[i],px*1.6,vec2(T.x*7.,T.x*2.)*(1.+float(i))/SZ[i]+float(i)*.37)*AL[i];a=.34*sg*sat(a)*(1.-r.a);r+=vec4(.43,.49,.58,1.)*a;}
 o=r;}`;
const V_FULL = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,1.,1.);}`;
const F_NONE = `#version 300 es
precision mediump float;void main(){}`;
const F_LEAFD = `#version 300 es
precision highp float;uniform sampler2D uLeaf;in vec2 vU;void main(){if(vU.x>-1.&&texture(uLeaf,vU).a<.4)discard;}`;
const D = (s) => s.replace("#version 300 es\n", "#version 300 es\n#define DEPTH\n");
export const PROGRAMS = (c) => ({
  wall: [V_WALL, F_WALL], roof: [V_ROOF, F_ROOF], box: [V_BOX, F_BOX], solid: [V_SOLID, F_SOLID], ever: [V_EVER, F_EVER], tree: [V_TREE, F_TREE], car: [V_CAR, F_CAR], beam: [V_BEAM, F_BEAM], carlamp: [V_CARLAMP, F_GLOW], glow: [V_GLOW, F_GLOW],
  ground: [V_FULL, F_GROUND(c)], rib: [V_RIB, F_RIB], yard: [V_YARD, F_YARD], cloud: [V_FULL, F_CLOUD(c)], pool: [V_POOL, F_POOL], occ: [V_OCC, F_OCC], sqrt_: [V_FULL, F_SQRT],
  wallD: [D(V_WALL), F_NONE], roofD: [D(V_ROOF), F_NONE], boxD: [D(V_BOX), F_NONE], solidD: [D(V_SOLID), F_NONE], everD: [D(V_EVER), F_NONE], treeD: [D(V_TREE), F_LEAFD],
});
