// GLSL sources of space.js. Units: km, sun irradiance 1 inside the tables (multiplied by uSunE in the last pass).
export const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;
#define PI 3.14159265
#define TAU 6.28318531
const float R=6371.,RT=6471.;
float sat(float x){return clamp(x,0.,1.);} vec2 sat(vec2 x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));} float sq(float x){return x*x;}
`;
export const VS = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

// ---------- atmosphere: densities, transmittance table look-up ----------
const AIR = `
const vec3 BR=vec3(7.0,13.6,27.5)*1e-3,BO=vec3(2.2,1.7,.18)*1e-3;const float BM=2.9e-3,BX=3.2e-3; // scattering / extinction at sea level, 1/km
void air(float h,out vec3 sr,out float sm,out vec3 ex){float dr=exp(-h/8.),dm=exp(-h/1.2)+.0022*exp(-sq((h-19.)/6.)),oz=max(0.,1.-abs(h-25.)/15.);sr=BR*dr;sm=BM*dm;ex=sr+BX*dm+BO*oz;}
vec2 tUV(float r,float mu){float H=sqrt(RT*RT-R*R),rho=sqrt(max(r*r-R*R,0.)),d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.))),a=RT-r,b=rho+H;return vec2((sat((d-a)/(b-a))*255.+.5)/256.,(sat(rho/H)*63.+.5)/64.);}
`;
const SUN = `uniform sampler2D uT;
// sunlight reaching height r: transmittance times the part of the disc above the horizon
vec3 sunT(float r,float mu){float mh=-sqrt(max(0.,1.-R*R/(r*r)));return texture(uT,tUV(r,mu)).rgb*smoothstep(-.0055,.0055,mu-mh);}
`;
const MSL = `uniform sampler2D uMS;vec3 msT(float h,float mu){return texture(uMS,(vec2(mu*.5+.5,sat(h/100.))*31.+.5)/32.).rgb;}
`;
export const F_TRANS = HEAD + AIR + `out vec4 o;void main(){vec2 u=(gl_FragCoord.xy-.5)/vec2(255.,63.);float H=sqrt(RT*RT-R*R),rho=H*u.y,r=sqrt(rho*rho+R*R),a=RT-r,d=mix(a,rho+H,u.x),mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
 vec3 s=vec3(0.);const int N=60;for(int i=0;i<N;i++){float x0=float(i)/float(N),x1=float(i+1)/float(N);x0*=x0;x1*=x1;float t=d*(x0+x1)*.5,q=sqrt(r*r+t*t+2.*r*mu*t);vec3 a1,e;float m;air(q-R,a1,m,e);s+=e*d*(x1-x0);}o=vec4(exp(-s),1.);}`;
export const F_MS = HEAD + AIR + SUN + `out vec4 o;
void main(){vec2 u=(gl_FragCoord.xy-.5)/31.;float mus=u.x*2.-1.,r=R+.01+u.y*(RT-R-.02);vec3 sun=vec3(sqrt(max(0.,1.-mus*mus)),0.,mus),L=vec3(0.),F=vec3(0.);
 for(int i=0;i<64;i++){float a=(float(i&7)+.5)/8.*TAU,c=1.-2.*(float(i>>3)+.5)/8.,s=sqrt(1.-c*c);vec3 d=vec3(cos(a)*s,sin(a)*s,c);
  float b=r*c,h2=b*b-(r*r-R*R);bool g=b<0.&&h2>0.;float t=g?-b-sqrt(h2):-b+sqrt(b*b-(r*r-RT*RT));vec3 T=vec3(1.);
  for(int k=0;k<20;k++){float ds=t/20.,x=(float(k)+.5)*ds;vec3 q=vec3(0,0,r)+d*x;float l=length(q);vec3 sr,e;float sm;air(l-R,sr,sm,e);vec3 st=exp(-e*ds),in_=(1.-st)/max(e,1e-9),sc=sr+sm;F+=T*sc*in_;L+=T*sc*in_*sunT(l,dot(q,sun)/l)/(4.*PI);T*=st;}
  if(g){vec3 q=normalize(vec3(0,0,r)+d*t);float m=dot(q,sun);L+=T*sunT(R+.01,m)*max(m,0.)*.25/PI;}}
 L/=64.;F/=64.;o=vec4(L/(1.-min(F,vec3(.98))),1.);}`;
// one-dimensional functions, one per row: 0 sun at the ground, 1 sun at 8 km, 2 sky light on the ground (all over the sine of the sun height),
// 3 view transmittance to the ground, 4 to the clouds (over the cosine at the hit point), 5 transmittance of a limb ray (over its lowest height)
export const F_STRIP = HEAD + AIR + SUN + MSL + `out vec4 o;
float ph(float c){float g=.8;return 3./(8.*PI)*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));}
void main(){float x=(gl_FragCoord.x-.5)/255.;int j=int(gl_FragCoord.y);float s=x*1.5-.5,mu=s*abs(s);vec3 c=vec3(0.);
 if(j==0)c=sunT(R+.02,mu);else if(j==1)c=sunT(R+8.,mu);
 else if(j==2){vec3 sun=vec3(sqrt(max(0.,1.-mu*mu)),0.,mu);for(int i=0;i<96;i++){float a=(float(i%12)+.5)/12.*PI,cz=sqrt((float(i/12)+.5)/8.),sz=sqrt(1.-cz*cz);vec3 d=vec3(cos(a)*sz,sin(a)*sz,cz);float r=R+.05,b=r*cz,t=-b+sqrt(b*b-(r*r-RT*RT)),cs=dot(d,sun);vec3 T=vec3(1.),L=vec3(0.);
   for(int k=0;k<24;k++){float x0=sq(float(k)/24.),x1=sq(float(k+1)/24.),ds=t*(x1-x0);vec3 q=vec3(0,0,r)+d*t*(x0+x1)*.5;float l=length(q);vec3 sr,e;float sm;air(l-R,sr,sm,e);float m=dot(q,sun)/l;vec3 st=exp(-e*ds);L+=T*((sr*3./(16.*PI)*(1.+cs*cs)+sm*ph(cs))*sunT(l,m)+(sr+sm)*msT(l-R,m))*(1.-st)/max(e,1e-9);T*=st;}
   c+=L;}c*=PI/96.;}
 else if(j==3)c=texture(uT,tUV(R+.02,x*x)).rgb;else if(j==4)c=texture(uT,tUV(R+7.,x*x)).rgb;
 else if(j==5){vec3 t=texture(uT,tUV(R+max(.02,x*x*100.),0.)).rgb;c=t*t;}
 o=vec4(c,1.);}`;
// light scattered into the view ray, for all rays of one camera height and sun height. x: azimuth from the sun, y: ground part (cosine at the hit) and limb part (lowest height).
// three layers without phase functions: Rayleigh, Mie, multiple
export const LW = 128, LG = 96, LL = 72;
// what a ray that comes in the direction d finds in that table
const LOOKUP = `vec3 lookup(vec3 d,float cs,float y,bool lb,float lay,out vec3 mie){vec2 h=normalize(d.xy+vec2(1e-6,0.)),s=normalize(uSun.xy+vec2(1e-6,0.));float az=acos(clamp(dot(h,s),-1.,1.))/PI;
 vec2 uv=vec2((az*${LW - 1}.+.5)/${LW}.,((lb?${LG}.+sat(y)*${LL - 1}.:sat(y)*${LG - 1}.)+.5)/${LG + LL}.);
 float g=.78,pm=3./(8.*PI)*(1.-g*g)*(1.+cs*cs)/((2.+g*g)*pow(1.+g*g-2.*g*cs,1.5)),pr=3./(16.*PI)*(1.+cs*cs);mie=textureLod(uView,vec3(uv,lay+1.),0.).rgb*pm;
 return textureLod(uView,vec3(uv,lay),0.).rgb*pr+mie+textureLod(uView,vec3(uv,lay+2.),0.).rgb;}
`;
export const F_VIEW = HEAD + AIR + SUN + MSL + `uniform vec4 uV; // camera radius, sin, cos of the sun height, radius of the target shell
layout(location=0)out vec4 oR;layout(location=1)out vec4 oM;layout(location=2)out vec4 oS;
void main(){vec2 f=gl_FragCoord.xy-.5;float az=f.x/${LW - 1}.*PI,ro=uV.x,p,sA,sB;bool lb=f.y>${LG - 1}.5;
 if(lb){float y=(f.y-${LG}.)/${LL - 1}.;p=R+y*y*100.;sA=-sqrt(max(RT*RT-p*p,0.));sB=-sA;}else{float y=f.y/${LG - 1}.,c=y*y;p=uV.w*sqrt(1.-c*c);sA=-sqrt(max(RT*RT-p*p,0.));sB=-uV.w*c;}
 p=min(p,ro);float si=p/ro,co=-sqrt(max(0.,1.-si*si));vec3 D=vec3(si,0.,co),X=vec3(-co,0.,si),sun=vec3(uV.z*cos(az),uV.z*sin(az),uV.y),T=vec3(1.),A=vec3(0.),M=A,S=A;const int N=44;
 for(int i=0;i<N;i++){float a=float(i)/float(N),b=float(i+1)/float(N),s0,s1;
  if(lb){a=2.*a-1.;b=2.*b-1.;s0=sB*a*(.12+.88*abs(a));s1=sB*b*(.12+.88*abs(b));}else{a=1.-a;b=1.-b;s0=sB+(sA-sB)*a*(.1+.9*a);s1=sB+(sA-sB)*b*(.1+.9*b);}
  float s=(s0+s1)*.5,ds=s1-s0,r=sqrt(p*p+s*s);vec3 q=(X*p+D*s)/r,sr,e;float sm;air(max(r-R,0.),sr,sm,e);float mu=dot(q,sun);vec3 tr=sunT(max(r,R+.01),mu),st=exp(-e*ds),k=T*(1.-st)/max(e,1e-9);
  A+=k*sr*tr;M+=k*sm*tr;S+=k*(sr+sm)*msT(r-R,mu);T*=st;}
 oR=vec4(A,1.);oM=vec4(M,1.);oS=vec4(S,1.);}`;

// tileable noise: r soft fbm, g billow (cauliflower), b fine fbm, a very soft
export const F_NOISE = HEAD + `out vec4 o;
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float gn(vec2 p,float n){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
#define G(a) dot(normalize(h2(mod(i+a,n)+n*.37)-.5),f-a)
 return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y);}
float wo(vec2 p,float n){vec2 i=floor(p),f=p-i;float d=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=g+h2(mod(i+g,n)+n*1.7)-f;d=min(d,dot(c,c));}return sqrt(d);}
void main(){vec2 u=gl_FragCoord.xy/512.;float a=0.,b=0.,c=0.,d=0.,s=.5;for(int i=0;i<6;i++){float n=exp2(float(i)+2.);a+=s*gn(u*n,n);if(i<5)b+=s*(1.-wo(u*n*2.,n*2.));c+=s*gn(u*n*8.+.3,n*8.);if(i<3)d+=s*gn(u*n*.5+.7,max(n*.5,1.));s*=.52;}
 o=vec4(.5+a*.95,sat(b*1.05-.02),.5+c*.95,.5+d*1.1);}`;

// tileable town: r streets and lamps (light per area, any mean: the shader divides by the mean of the tile), g colour of the quarter, b colour of the single lamp
export const F_CITY = HEAD + `out vec4 o;
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
// x distance to the border of the cell, y a value for that border, z distance to its point, w a value for the point
vec4 vor(vec2 p,float n){vec2 i=floor(p),f=p-i,mg=vec2(0.),mr=mg,mc=mg;float d=9.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n),r=g+h2(c+n*1.7)*.84+.08-f;float q=dot(r,r);if(q<d){d=q;mr=r;mg=g;mc=c;}}
 float e=9.,k=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 g=mg+vec2(x,y),c=mod(i+g,n),r=g+h2(c+n*1.7)*.84+.08-f,w=r-mr;if(dot(w,w)>1e-5){float q=dot(.5*(mr+r),normalize(w));if(q<e){e=q;k=h1(c+mc)+h1(c)+h1(mc);}}}
 return vec4(e,fract(k),sqrt(d),h1(mc+7.3));}
float sn(vec2 p,float n){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
#define V(a) h1(mod(i+a,n)+n)
 return mix(mix(V(vec2(0,0)),V(vec2(1,0)),f.x),mix(V(vec2(0,1)),V(vec2(1,1)),f.x),f.y);}
void main(){vec2 u=gl_FragCoord.xy/vec2(SIZE);vec4 A=vor(u*9.,9.),B=vor(u*25.,25.),C=vor(u*62.,62.);const float P=1024.;
 float a=exp(-sq(A.x*P/9./2.3))*smoothstep(.12,.5,A.y),b=exp(-sq(B.x*P/25./1.9))*smoothstep(.3,.75,B.y),c=exp(-sq(C.x*P/62./1.7))*smoothstep(.35,.8,C.y);
 float n1=exp(-sq(A.z*P/9./6.))*A.w,n2=exp(-sq(B.z*P/25./3.6))*B.w*B.w*B.w*1.5,n3=exp(-sq(C.z*P/62./2.4))*pow(C.w,7.)*1.4,q=.35+1.3*sn(u*13.,13.)*sn(u*31.,31.);
 o=vec4(sat((a*.85+b*.62+c*.40+n1*.8+n2*.8+n3*.8+.02)*q*.62),sn(u*7.,7.)*.6+sn(u*19.,19.)*.4,C.w,1.);}`;

// light spread by the eye or the lens, over the angle from the sun in degrees; the same on the picture at every exposure
const GLARE = `float glare(float t){return (15.*exp(-t*t*13.)+4.2*exp(-t*t*3.2)+2.3/pow(1.+t*t*4.,1.36)+.060*exp(-t*.42)+.016*exp(-t*.11))*pow(uExp,-.8);}
`;
export const TONE = `
const mat3 AI=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),AO=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
uniform float uExp;
${GLARE}// six thin rays of a stopped-down lens. q: offset from the sun in degrees, px: degrees per pixel, w: how much
float rays(vec2 q,float px,float w){float t=length(q),s=0.;if(t>7.||w<=0.)return 0.;for(int i=0;i<3;i++){float a=.38+1.0472*float(i);vec2 e=vec2(cos(a),sin(a));float al=dot(q,e),n=dot(q,vec2(-e.y,e.x))/max(px*.8,.016*(1.+t*.10)),l=i==0?1.:i==1?.62:.8;s+=l*exp(-n*n)*exp(-abs(al)/(1.05*l));}
 return s*1.15*w*pow(uExp,-.8);}
vec3 tm(vec3 c){c*=uExp*.80;c=mix(c,vec3(lum(c)),.055);c=AI*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);c=AO*c;float e=max(lum(c),0.)*.22;c=.5*(c+sqrt(c*c+e*e));return clamp(c,0.,1.);}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
float dith(){return (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}
`;
const CAM = `
uniform vec4 uCam;   // 2 tan / width, 2 tan / height (per pixel), centre in pixels
uniform mat3 uV2L,uL2E; // view -> local (east, north, up under the camera) -> Earth-fixed
uniform vec3 uSun;   // local
uniform vec4 uGeo;   // camera radius, (ro-R)*(ro+R), pixel angle, day
uniform vec3 uSunE;
out vec4 o;
`;
export const SKYB = `
uniform vec4 uDisc;      // part of the sun that is visible, day grade, glare strength, cos of a wide cone
uniform vec3 uSunCol,uGlareL; // sun colour at the camera, local direction of the middle of the visible part
uniform float uDim; // direct sunlight on the ground while the sun climbs over the horizon in the change of theme
uniform vec4 uMoonS;uniform vec3 uMoonL,uMoonN;uniform sampler2D uMoonT; // on, cos, sin of the drawn radius, brightness; direction; north
uniform sampler2D uStrip;
vec3 strip(float x,int j){return textureLod(uStrip,vec2((sat(x)*255.+.5)/256.,(float(j)+.5)/8.),0.).rgb;}
vec3 sunGlow(vec3 d){float th=degrees(length(cross(d,uGlareL)));if(dot(d,uGlareL)<0.)th=90.;vec3 x=uV2L[0],y=uV2L[1];return uSunCol*uDisc.z*(glare(th)+rays(degrees(vec2(dot(d,x)-dot(uGlareL,x),dot(d,y)-dot(uGlareL,y))),degrees(uGeo.z),smoothstep(2.,5.,uExp)));}
float muX(float mu){return (sign(mu)*sqrt(abs(mu))+.5)/1.5;}
// refraction: a ray whose lowest point is h km high is bent towards the ground by this angle
vec3 bend(vec3 d,float h){float a=.0204*exp(-max(h,-1.)/7.4);return normalize(d-vec3(0,0,1)*a+d*d.z*a);}
vec3 sunDisc(vec3 d,float px){float c=dot(d,uSun);if(c<.9999)return vec3(0.);float a=length(cross(d,uSun))/.004652,m=sqrt(max(0.,1.-min(a*a,1.)));return uSunE*60.*vec3(m*.62+.38,m*.68+.32,m*.76+.24)*smoothstep(1.+px/.004652*.7,1.-px/.004652*.7,a);}
`;
export const EARTH = (o) => HEAD + `#define PH ${o.phone ? 1 : 0}
#define DR ${o.drape || 0}
` + CAM + TONE + SKYB + `
uniform sampler2DArray uView;uniform sampler2D uDayG,uDayA,uDayT,uClG,uClA,uClT,uNoise,uCity;
uniform vec4 uBA,uBT,uFA,uFT; // boxes of the two regions (west, south, 1/width, 1/height, radians); fade of day / cloud+lights, 1/feather, texel km
uniform vec4 uLod;  // texel km of the world maps (day, cloud), sharpness fade (day, cloud)
uniform vec4 uK;    // clouds, drift, lights, glint
uniform vec4 uK2;   // airglow, moonlight, view steps, shadow steps
uniform vec3 uRes;  // finest detail of the city lights: km per texel of the world map, East Asia, Taiwan
uniform vec3 uMoonE;
#if DR>0
uniform sampler2D uD0,uD1,uD2,uD3;uniform vec4 uDB[DR],uDK[DR],uDT[DR]; // box; from, to, 1/feather, axis; tint, opacity (negative: above the clouds)
#endif
vec2 ll(vec3 n){return vec2(atan(n.y,n.x),asin(clamp(n.z,-1.,1.)));}
vec2 gUV(vec2 l){return vec2(l.x/TAU+.5,.5-l.y/PI);}
float box(vec2 q,vec4 b,float f){vec2 e=min(q,1.-q)/b.zw;return sat(min(e.x,e.y)*f);}
vec2 rUV(vec2 l,vec4 b){float x=l.x-b.x;x-=TAU*floor(x/TAU+.25);return vec2(x*b.z,1.-(l.y-b.y)*b.w);}
float ss(float x){return x*x*(3.-2.*x);}
// the Taiwan maps fade out over the strait, so that one coast is not half sharp and half soft
float wTw(vec2 l,vec2 q){return ss(box(q,uBT,uFT.z))*smoothstep(-.0016,.0050,(l.x-2.0944)*.66-(l.y-.43633)*.75);}
// maps with the footprint of the pixel. g: d(lon,lat)/dx, d(lon,lat)/dy
vec4 dayMap(vec2 l,vec4 g){vec2 qa=rUV(l,uBA),qt=rUV(l,uBT);float wa=ss(box(qa,uBA,uFA.z))*uFA.x,wt=wTw(l,qt)*uFT.x;vec4 c=vec4(0.);
 if(wa<1.&&wt<1.){vec4 G=g*vec4(1./TAU,-1./PI,1./TAU,-1./PI)*uLod.z;c=textureGrad(uDayG,gUV(l),G.xy,G.zw);}
 if(wa>0.&&wt<1.){vec4 s=g*vec4(uBA.z,-uBA.w,uBA.z,-uBA.w);c=mix(c,textureGrad(uDayA,qa,s.xy,s.zw),wa);}
 if(wt>0.){vec4 s=g*vec4(uBT.z,-uBT.w,uBT.z,-uBT.w);c=mix(c,textureGrad(uDayT,qt,s.xy,s.zw),wt);}return c;}
// cubic enlargement (four fetches), so that a magnified map shows no squares
vec2 cub(sampler2D s,vec2 u){vec2 n=vec2(textureSize(s,0)),p=u*n-.5,f=fract(p);p-=f;vec2 f2=f*f,f3=f2*f,w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,g0=w0+w1,g1=1.-g0,a=(p-.5+w1/g0)/n,b=(p+1.5+w3/g1)/n;
 return g0.y*(g0.x*textureLod(s,a,0.).rg+g1.x*textureLod(s,vec2(b.x,a.y),0.).rg)+g1.y*(g0.x*textureLod(s,vec2(a.x,b.y),0.).rg+g1.x*textureLod(s,b,0.).rg);}
vec2 clS(sampler2D s,vec2 u,vec4 g,float tex){float k=smoothstep(.95,.6,tex);vec2 c=vec2(0.);if(k<1.)c=textureGrad(s,u,g.xy,g.zw).rg;if(k>0.)c=mix(c,cub(s,u),k);return c;}
vec2 clMap(vec2 l,vec4 g,float pg){vec2 qa=rUV(l,uBA),qt=rUV(l,uBT),c=vec2(0.);float wa=ss(box(qa,uBA,uFA.z))*uFA.y,wt=wTw(l,qt)*uFT.y;
 if(wa<1.&&wt<1.){vec4 G=g*vec4(1./TAU,-1./PI,1./TAU,-1./PI)*uLod.w;c=clS(uClG,gUV(l),G,pg/uLod.y);}
 if(wa>0.&&wt<1.){vec4 s=g*vec4(uBA.z,-uBA.w,uBA.z,-uBA.w);c=mix(c,clS(uClA,qa,s,pg/uFA.w),wa);}
 if(wt>0.){vec4 s=g*vec4(uBT.z,-uBT.w,uBT.z,-uBT.w);c=mix(c,clS(uClT,qt,s,pg/uFT.w),wt);}return c;}
// the same with a round footprint of km kilometres
vec2 clLod(vec2 l,float km){vec2 q=rUV(l,uBA),c=vec2(0.);float w=ss(box(q,uBA,uFA.z))*uFA.y;if(w<1.)c=textureLod(uClG,gUV(l),log2(km/uLod.y)).rg;if(w>0.)c=mix(c,textureLod(uClA,q,log2(km/uFA.w)).rg,w);return c;}
// noise laid on the globe: gnomonic cube faces, the first one centred on Taiwan
vec2 face(vec3 n){vec3 q=vec3(dot(n,vec3(-.857167,-.515038,0.)),dot(n,vec3(.201244,-.334928,.920505)),dot(n,vec3(-.474088,.789027,.390731)));vec3 a=abs(q);
 if(a.z>=a.x&&a.z>=a.y)return q.xy/a.z*R;if(a.x>=a.y)return (q.yz/a.x+3.)*R;return (q.zx/a.y+7.)*R;}
vec4 nz(vec2 u,float tile,float px){return textureLod(uNoise,u/tile,max(0.,log2(px*512./tile)));}
const mat2 Q1=mat2(.8,.6,-.6,.8),Q2=mat2(.28,-.96,.96,.28);
${LOOKUP}float uFA2(vec2 l){return 1.-ss(box(rUV(l,uBA),uBA,uFA.z))*uFA.y;} // 1 where only the world cloud map is there
// the cloud code of the maps: up to .70 thickness, above it the brightness (height) of the top of solid cloud
// uDeck: over a high deck a thinner place lies deeper
float DK=0.;float prof(float d){return .84*pow(sat(d*1.52-.06),mix(.5,1.25,DK))+.62*max(d-.70,0.);}
// streets and lamps for ground that is nearer than the light map can show; the mean is 1 at every distance
float town(vec2 u,float tile,float px,float mean){float v=textureLod(uCity,u/tile,max(0.,log2(px*1024./tile)-.75)).r;return .10+.90*v/mean;}
// finer detail than the map has: the noise shifts the density like a change of humidity, clear sky and solid cloud stay what they are
float grain(float d,float k){d=clamp(d,.002,.998);return d/(d+(1.-d)*exp(-k));}
// w: how much coarser than the pixel the map is, for the wide and for the narrow noise
float fine(vec2 u,float px,vec2 w){px*=1.6;float s=0.;if(w.x>0.)s=w.x*((nz(u,190.,px*1.7).r-.5)*1.7+(nz(Q1*u,310.,px*2.1).b-.5)*1.1);if(w.y>0.)s+=w.y*((nz(Q2*u,137.,px).b-.5)*.75+(nz(Q1*u,41.,px).b-.5)*.45);return s;}
`;
// the light version of the site: the same picture as a pale high-key print. c: tone-mapped night picture (encoded), up: degrees above the limb (negative on the ground)
export const LIGHT = `
// D between 0 and 1 is a dawn: the light comes up from the horizon and passes through a clear blue. wide: 1 = a horizon in the picture, 0 = a whole disc (even sky, no halo)
vec3 dawn(vec3 night,vec3 pap,float up,float D,float wide){float h=mix(.45,sat(.10+up/30.),wide),w=sat(D*1.42-.42*h);w=w*w*(3.-2.*w);vec3 v=pow(vec3(w),vec3(1.45,1.06,.74)),p=pow(pap,mix(vec3(2.9,1.7,1.12),vec3(1.),w))*v;
 p+=wide*vec3(.30,.13,.03)*exp(-sq((up-.8)/2.2))*sq(sat(D*3.2))*(1.-smoothstep(.25,.72,D));return 1.-(1.-night*(1.-w*w))*(1.-sat(p));}
// land: its own pale colour and how much of it is seen
vec3 paper(vec3 c,float up,float cov,float air,vec4 land,float moon,float wide){
 float a=mix(.62,sat(up/22.),wide);vec3 sky=mix(vec3(.858,.886,.914),vec3(.769,.808,.851),pow(a,.75));
 float l=lum(c);
 vec3 s=sky+(vec3(.984,.991,1.)-sky)*(1.-exp(-air*3.6));
 s=mix(s,vec3(.975,.982,.99),sat(moon*1.15)*.9);
 vec3 g=mix(vec3(.560,.655,.755),vec3(.965,.980,.995),smoothstep(.12,1.0,l));g+=(c-l)*.22;
 g=mix(g,land.rgb,land.a);return mix(s,g,cov);}
`;
// one picture laid on the ground, written out for each sampler
const DRAPE1 = (i) => `{vec2 q=rUV(l,uDB[${i}]);if(q.x>-.02&&q.x<1.02&&q.y>-.02&&q.y<1.02){vec4 b=uDB[${i}],k=uDK[${i}],z=uDT[${i}];float e=sat(box2(q,b)/dp*.7+.5),s=k.w>.5?1.-q.x:q.y;
 e*=smoothstep(k.x-1./k.z,k.x,s+1e-4)*(1.-smoothstep(k.y,k.y+1./k.z,s))*step(k.x+1e-5,k.y);if(e>0.){vec4 t=textureGrad(uD${i},q,g.xy*b.zw*vec2(1,-1),g.zw*b.zw*vec2(1,-1));e*=t.a*abs(z.w);dk=mix(dk,t.rgb*z.rgb,dw>0.?e/max(dw+e-dw*e,1e-4):1.);dw=dw+e-dw*e;if(z.w<0.)over=true;}}}
`;
export const EARTH_MAIN = (n) => LIGHT + `float box2(vec2 q,vec4 b){vec2 e=min(q,1.-q)/b.zw;return min(e.x,e.y);}

void main(){
 vec3 vd=vec3((gl_FragCoord.xy-uCam.zw)*uCam.xy,-1.);float il=inversesqrt(dot(vd,vd));vec3 d=uV2L*(vd*il);
 float ro=uGeo.x,b=ro*d.z,h2=b*b-uGeo.y,p=sqrt(max(ro*ro-b*b,0.)),hk=b<0.?-h2/(p+R):1e4,pa=uGeo.z*il,pk=max(-b,1.)*pa,cs=dot(d,uSun);
 float cov=sat(.5-hk/pk),air=0.,up=degrees(asin(clamp(p/ro,0.,1.))-asin(R/ro));if(b>0.)up=180.-degrees(asin(clamp(p/ro,0.,1.))+asin(R/ro));
 vec3 L=vec3(0.),mie,dz=vec3(0.);float dq=0.,moon=0.;vec4 lp=vec4(0.);
 if(cov<1.){vec3 T=vec3(1.),S=vec3(0.),db=d;float h=max(hk,0.);
  vec3 X=normalize(vec3(0,0,ro)-b*d);float sX=dot(X,uSun);
  if(hk<100.){float low=smoothstep(.22,.03,sX)*smoothstep(-.02,-.22,uSun.z)*(1.-uGeo.w),hq=h<16.?mix(h,16.*pow(h/16.,.56),low):h,y=sqrt(hq*.01);S=lookup(d,cs,y,true,0.,mie)*uSunE;T=strip(sqrt(h*.01),5);db=bend(d,h);
   // away from the sun the colours of the lowest air fade
   if(low>0.){vec2 a=normalize(d.xy+vec2(1e-6,0.)),e=normalize(uSun.xy+vec2(1e-6,0.));float f=low*smoothstep(.985,.55,dot(a,e))*smoothstep(15.,5.,h);S=mix(S,vec3(lum(S))*vec3(.80,.92,1.25),f*.8)*(1.-.45*f);}}
  if(hk<130.){float nt=smoothstep(-.06,-.26,sX),x=(h-93.)/7.5,gl=x>0.?exp(-x*x):.34/sqrt(1.-x*.22)+.66*exp(x*1.15);
   S+=uK2.x*nt*smoothstep(1.2,4.,16./pk)*mix(vec3(.056,.046,.026),vec3(.022,.034,.016),smoothstep(12.,86.,h))*gl*mix(T,vec3(1.),.75);}
  vec3 k=sunDisc(db,pa)*uDisc.y;
  if(uMoonS.x>0.){vec3 m=moonSky(db,pa);k+=m;moon=lum(enc(tm(m*1.3)));}
  L=S+T*k;air=lum(S);
 }
 if(cov>0.){
  float q=sqrt(max(h2,4.)),t=uGeo.y/(q-b);vec3 n=normalize(vec3(0,0,ro)+t*d);float cv=min(q/R,1.),sv=sqrt(max(0.,1.-cv*cv)),mu=dot(n,uSun),ce=sqrt(max(1e-5,1.-mu*mu));
  vec3 N=uL2E*n;vec2 l=ll(N);float cl=max(length(N.xy),.03);vec3 E=vec3(-N.y,N.x,0.)/cl,No=cross(N,E);
  mat3 LE=uL2E;vec3 fx=uV2L[0]*uCam.x,fy=uV2L[1]*uCam.y;float dn=dot(d,n);fx=LE*(fx-d*dot(fx,n)/dn)*(t*il);fy=LE*(fy-d*dot(fy,n)/dn)*(t*il);
  vec2 ks=vec2(1./(R*cl),1./R);
#define TAN(v) (vec2(dot(v,E),dot(v,No))*ks)
  vec4 g=vec4(TAN(fx),TAN(fy));float pm=t*pa,pg=pm/sqrt(max(cv,.02));
  vec3 hv=LE*(-(d-n*dn)/max(sv,1e-4)),hs=LE*((uSun-n*mu)/ce);vec2 tc=TAN(hv),ts=TAN(hs);vec2 dr=vec2(uK.y,0.);
#define LAT(h) ((sqrt(h2+12742.*(h))-q)*sv)
#if DR>0
  float dw=0.,dp=pm/R;vec3 dk=vec3(0.);bool over=false;
DRAPES
#endif
  // ---- clouds: a height field made from the density, found by two steps along the view ray
  float wA=1.-uFA2(l),tk=mix(uLod.y,uFA.w,wA);vec2 fw=vec2(smoothstep(3.2,1.2,pg)*(1.-wA),smoothstep(.9,.25,pg));float amp=max(fw.x,fw.y);
  float co=clLod(l-dr+tc*LAT(4.),50.).x,hb=2.2+9.6*smoothstep(.20,.72,co),hh=hb*.6,la=0.,dc=0.;vec2 C=vec2(0.);DK=smoothstep(.58,.76,co);
  for(int i=0;i<int(uK2.z);i++){la=LAT(hh);dc=clLod(l-dr+tc*la,max(pg*1.6,tk)+1.).x;hh=mix(hh,hb*prof(dc),.75);}
  la=LAT(hh);vec2 lc=l-dr+tc*la;vec3 Nc=N+hv*(la/R);float edge=smoothstep(.16,.03,cv);C=clMap(lc,g*(1.+1.6*edge),pg*(1.+2.*edge));dc=C.x;
  vec2 fu=vec2(0.);float solid=smoothstep(.60,.74,dc);if(amp>0.&&dc>.006&&solid<.995){fu=face(Nc);dc=grain(dc,fine(fu,pg,fw)*mix(2.6,2.1,fw.x)*mix(.3,1.,smoothstep(.08,.45,dc))*(1.-solid));}
  float hc=hb*prof(dc),few=1.-smoothstep(0.,.55,uK.x),thin=(1.-uK.x)*.5+.5*few*few,al=sat(sat((dc-thin)/max(1.-thin,.30))*1.40-.05);al=1.-pow(1.-al,1./max(cv*.6+.4,.3));float ca0=al,cf=smoothstep(0.,.08,uK.x);al*=cf; // fewer clouds: the thin ones go first, then all but the brightest tops, so that what is left is a cloud and not a grey veil
  vec3 T0=strip(muX(mu),0)*uDim,T1=strip(muX(mu),1)*uDim,E2=strip(muX(mu),2)+uGeo.w*vec3(.17,.19,.21);float nt=smoothstep(.06,-.13,mu),ml=max(dot(n,uMoonL2),0.)*.8+.2,ta=mu/ce;vec3 Lc=vec3(0.),Lg=vec3(0.),lt=vec3(0.);
  if(al>.004){
  // relief: slope along the sun and shadows of the cloud tops around
  float ep=max(pg*1.4,max(.75,tk*1.15));vec2 ls=lc-ts*ep,lf=lc+ts*ep;
  float db_=clLod(ls,ep*1.1).x,df=clLod(lf,ep*1.1).x;
  float sl=hb*(prof(df)-prof(db_))/(2.*ep);
  if(amp>0.&&dc>.12){vec2 fb=fw*vec2(.45,1.);sl+=(fine(face(Nc+hs*(ep/R)),pg,fb)-fine(face(Nc-hs*(ep/R)),pg,fb))*.26*smoothstep(.12,.6,dc)*(1.-.72*solid)/ep;}sl*=mix(.82,1.02,solid)/(1.+abs(sl)*mix(1.2,.6,solid));
  float smx=min(hb/max(ta,.02),90.),oc=0.,ns=uK2.w;
  for(float i=1.;i<=ns;i++){float x=i/ns;float s=max(smx*x*x,ep*(i+1.));float hr=hc+s*ta+s*s/12742.;float hd=hb*prof(clLod(lc+ts*s,max(pg,s*.16+.5)).x);oc+=sat((hd-hr)/(.18*s+.5))*(1.-x*.45);}
  float sh=exp(-oc*1.15);
  float nl=(mu-sl*ce)/sqrt(1.+sl*sl),wr=.10;float li=mix(sat((mu+wr*.5)/(1.+wr*.5)),max(nl,0.),.72)*mix(1.,sh,.88);
  float thick=smoothstep(.10,.72,dc),top=min(mix(.68,.90,thick)+1.45*max(dc-.70,0.),1.22);Lc=(T1*li+(E2+.02*T1)*.92*(.55+.45*sh))*top*uSunE/PI+uMoonE*ml*nt*mix(.40,.92,thick)*top*top*clamp(1.-sl*1.3,.35,1.7);
  }
  if(al<.985){
  // ---- ground
  vec4 A=dayMap(l,g);A.rgb=mix(pow(A.rgb,vec3(.88)),A.rgb,A.a);
  {float sn=smoothstep(.38,.72,min(A.r,min(A.g,A.b)));A.rgb=mix(A.rgb,lum(A.rgb)*vec3(1.00,1.09,1.24)*1.06,sn); // snow and ice are neutral to blue-white
   // where the map is coarser than the pixel, a faint grain keeps the ground from looking out of focus (drawn, not measured)
   float gk=smoothstep(.8,.25,pg/mix(uLod.x,1.1,wA))*(1.-A.a)*(1.-ss(box(rUV(l,uBT),uBT,uFT.z))*uFT.x);if(gk>0.){vec2 q=face(N);float s=mix(1.,.24,wA),v=(nz(Q1*q,467.*s,pg*1.2).b-.5)+(nz(Q2*q,311.*s,pg*1.2).b-.5);A.rgb*=1.+gk*.34*v*(1.-.6*sn);}}
#if DR>0
  if(dw>0.&&!over){A=vec4(mix(A.rgb,dk,dw),A.a*(1.-dw));}
#endif
  float wa=A.a,s1=hb*.35/max(ta,.03),s2=hb*.8/max(ta,.03);s1=min(s1,60.);s2=min(s2,110.);
  float g1=clLod(l-dr+ts*s1,max(pg,s1*.10+.5)).x,g2=clLod(l-dr+ts*s2,max(pg,s2*.12+.8)).x,gs=1.-uK.x*.86*max(sat(g1*1.5-.05),sat(g2*1.4-.18));
  vec3 I=T0*max(mu,0.)*gs+E2;Lg=A.rgb*I*uSunE/PI+(A.rgb+.012*wa)*uMoonE*ml*nt*(1.-.6*al);
  if(uGeo.w>0.)lp=vec4((.655+.42*pow(A.rgb,vec3(.5)))*(.88+.12*gs)*vec3(.985,1.,1.),(1.-wa)*(1.-sat(cf*1.6)*smoothstep(0.,.78,ca0))*smoothstep(.03,.4,cv)*.86);
  if(wa>.01){float wn=1.,sk=0.;vec3 H=normalize(uSun-d);float hn=max(dot(H,n),1e-3),c2=hn*hn,near=smoothstep(.80,.95,hn),shore=0.;
   // wind: wide patches, streaks along the wind, a few smooth slicks; calmer water close to land
   if(pg<60.&&near>0.){vec2 fg=face(N),fs=Q2*fg*vec2(1.,.30);wn=1.+1.0*(nz(fg,2600.,pg).a-.5)+.8*(nz(Q1*fg,520.,pg).r-.5)+1.3*(nz(fs,210.,pg).r-.5)+1.0*(nz(Q1*fs,64.,pg).r-.5);
    sk=smoothstep(.60,.70,nz(Q1*fg*vec2(1.,.38)+37.,330.,pg).r)*smoothstep(14.,4.,pg);}
   if(near>0.)shore=1.-textureLod(uDayG,gUV(l),5.5).a;wn*=1.-.55*smoothstep(.02,.45,shore);wn=mix(wn,.42,sk*.8);
   float m2=clamp(.0118*wn,.0032,.036)+sq(pa),D=exp(-(1.-c2)/(c2*m2))/(PI*m2*c2*c2),F=.02+.98*pow(1.-sat(dot(H,-d)),5.);
   float gv=1./(4.*max(cv,.09))*smoothstep(-.02,.10,mu);vec3 G=mix(vec3(lum(T0)),T0,.55)*uSunE*(D*F*gv*gs*uK.w*1.12);
   float fr=.02+.40*pow(1.-cv,4.5);G+=E2*uSunE/PI*fr*(.8+.4*gs);Lg+=G*wa;}
  // ---- night: moonlight, city lights
  }
  if(mu<-.03&&uK.z>0.){float li0=clMap(l,g,pg).y,bl=clLod(l,9.).y,qh=.5,ql=.5;
   if(li0>.03){float wt=wTw(l,rUV(l,uBT))*uFT.y,tx=mix(mix(uRes.x,uRes.y,wA),uRes.z,wt),k=smoothstep(.95,.30,pg/tx);vec2 f=Q1*face(N);
    if(k>0.){float m=max(textureLod(uCity,vec2(.5),20.).r,.02),v=town(f,uRes.x*36.,pg,m);if(wA>0.)v=mix(v,town(f,uRes.y*62.,pg,m),wA);if(wt>0.)v=mix(v,town(f,uRes.z*110.,pg,m),wt);
     li0*=pow(mix(1.,v,k),.36);}
    qh=textureLod(uCity,f/310.,max(0.,log2(pg*3.3))).g;ql=textureLod(uCity,f/38.,max(0.,log2(pg*27.))).b;}
   // brightness: rad = measured radiance / 45. Centres go to white, suburbs to a dim amber; sodium, warm white and some cool white from place to place
#define RAD(x) pow(x,2.667)
#define LAMP(r) (r*(.24+2.5*r))
   float ra=RAD(li0),rb=RAD(bl),hu=(qh-.5)*1.7+(ql-.5)*.75;vec3 lc0=mix(vec3(1.,.40,.085),vec3(1.,.70,.36),smoothstep(-.12,.62,hu+ra*.5));lc0=mix(lc0,mix(vec3(.80,.94,1.),vec3(.86,1.,.62),step(.55,fract(qh*7.3))),smoothstep(.32,.62,hu)*.72);
   lt=lc0*LAMP(ra)*(1.-al*.94)+vec3(1.,.60,.28)*LAMP(rb)*(.045+al*.42);lt*=uK.z*smoothstep(-.03,-.14,mu);}
  float yv=sqrt(cv);vec3 Tg=strip(yv,3),Tc=strip(yv,4);
  vec3 Sg=lookup(d,cs,yv,false,0.,mie)*uSunE*(1.-.24*smoothstep(.0,.45,cv)),Sc=lookup(d,cs,yv,false,3.,mie)*uSunE;
  float nh=uK2.x*nt*.0009/max(cv,.12);
  vec3 G=mix((Lg+lt*(1.-al))*Tg+Sg,Lc*Tc+lt*al*Tg+Sc,al)+vec3(.75,.95,.9)*nh+vec3(.0008,.0015,.0032)*nt*uK2.y/(cv+.28)*(1.-uGeo.w);
#if DR>0
  if(dw>0.){if(!over)G+=dk*dw*(1.-al)*Tg*.22*nt;else G=mix(G,dk*1.25,dw*smoothstep(.04,.2,cv));dq=dw*(over?1.:1.-al)*smoothstep(.04,.2,cv);dz=dk;}
#endif
  L=mix(L,G,cov);
 }
 // ---- glare of the eye or the lens around the visible part of the sun
 if(uDisc.z>0.)L+=sunGlow(d);
 vec3 c=enc(tm(L));
 if(uGeo.w>0.)c=dawn(c,mix(paper(c,up,cov,air,lp,moon,uDisc.w),enc(tm(dz*1.3))*.88+.10,dq*.85),up,uGeo.w,uDisc.w);
 o=vec4(max(c+dith(),0.),1.);}
`.replace("DRAPES\n", Array.from({ length: n || 0 }, (_, i) => DRAPE1(i)).join(""));
export const MOONSKY = `
uniform vec3 uMoonL2;
vec3 moonSky(vec3 d,float px){float c=dot(d,uMoonL);if(c<uMoonS.y-.002||c<0.)return vec3(0.);vec3 r=cross(uMoonL,d);float s=length(r)/uMoonS.z,pr=px/uMoonS.z;if(s>1.+pr)return vec3(0.);
 vec3 X=normalize(cross(uMoonN,uMoonL)),Y=cross(uMoonL,X);vec3 q=d-uMoonL*c;vec2 u=vec2(dot(q,X),dot(q,Y))/uMoonS.z;float z=sqrt(max(0.,1.-dot(u,u)));vec3 n=X*u.x+Y*u.y-uMoonL*z;
 vec2 l=vec2(atan(u.x,z),asin(clamp(u.y,-1.,1.)));float cv=max(z,.02),mu=dot(n,uSun),mu0=max(mu,0.);vec3 a=textureLod(uMoonT,vec2(l.x/TAU+.5,.5-l.y/PI),max(0.,log2(pr*float(textureSize(uMoonT,0).x)/TAU))).rgb;a=mix(vec3(lum(a)),a,.45)*vec3(.99,.985,1.02);
 vec3 k=a*uSunE/PI*(mu0/(mu0+cv)*1.6)*smoothstep(-.01,.05,mu)*uMoonS.w+a*vec3(.0035,.0042,.0055);return k*sat((1.-s)/pr+.5);}
`;
// the picture as it was before a map was exchanged, laid over the new one and fading
export const F_FADE = `#version 300 es
precision highp float;uniform sampler2D a;uniform float k;out vec4 o;void main(){o=vec4(texelFetch(a,ivec2(gl_FragCoord.xy),0).rgb,k);}`;
export const F_PACK = HEAD + `uniform sampler2D a,b;uniform int mode;uniform float fl;out vec4 o;void main(){vec2 s=vec2(PACKSIZE);vec2 u=gl_FragCoord.xy/s;vec4 x=texture(a,u),y=texture(b,u);o=mode==0?vec4(x.rgb,y.r):vec4(max(x.r-fl,0.)/(1.-fl),y.r,0.,1.);}`.replace("PACKSIZE", "textureSize(a,0)");
// ---------- stars: one small gaussian point each, hidden behind the globe, dimmed in the air
export const V_STAR = `#version 300 es
precision highp float;precision highp sampler2DArray;in vec3 d;in float m;in vec4 c;uniform mat3 uQ2L,uV2L;uniform vec4 uP,uG,uM,uGl;uniform vec2 uB;uniform vec3 uSun,uSunE;uniform float uExp;uniform sampler2DArray uView;out vec3 k;out float z;
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);}
${LOOKUP}${GLARE}void main(){vec3 l=normalize(uQ2L*d),v=l*uV2L;float b=uG.x*l.z,p=sqrt(max(uG.x*uG.x-b*b,0.)),h=p-uG.y,mg=m*.001-2.,w=-v.z;gl_Position=vec4(2.);gl_PointSize=1.;k=vec3(0.);z=1.;
 if(w<=0.||(b<0.&&h<(uG.z>0.?9.:0.))||dot(l,uM.xyz)>uM.w)return;float a=b<0.&&uG.z>0.?smoothstep(9.,55.,h):1.;
 // the sky behind the star: air in sunlight and the glare of the sun hide it
 float bg=uGl.w>0.?uGl.w*glare(degrees(acos(clamp(dot(l,uGl.xyz),-1.,1.)))):0.;if(b<0.&&uG.z>0.&&h<100.){vec3 mie;bg+=dot(lookup(l,dot(l,uSun),sqrt(h*.01),true,0.,mie)*uSunE,vec3(.2126,.7152,.0722));}a*=1.-smoothstep(.012,.12,bg*uExp);
 float I=uB.x*a*pow(10.,-.4*(mg-2.7)*.52);if(I<.02)return;float s=max(uG.w,1.);float r=s*(.62+.55*max(0.,1.-mg*.35));z=max(3.,ceil(r*6.));gl_PointSize=z;z/=r;
 k=mix(vec3(1.),pow(c.rgb,vec3(.45)),.75)*min(I,1.6);gl_Position=vec4(v.x/uP.x+uP.z*w,v.y/uP.y+uP.w*w,0.,w);if(uB.y>0.)k*=smoothstep(.35,1.,(1.-gl_Position.y/w)/uB.y);}`;
export const F_STAR = `#version 300 es
precision highp float;in vec3 k;in float z;out vec4 o;void main(){vec2 q=(gl_PointCoord-.5)*z;o=vec4(k*exp(-dot(q,q)*1.3),0.);}`;
// ---------- moon: height map and slopes, small craters, landscape
export const F_MOONH = HEAD + `uniform sampler2D s,hi;uniform vec4 k,bx;uniform float m,wrap;out vec4 o; // m>0: 16 bit base + 8 bit rest -> km; m=0: add the slopes to the east and to the north
float B(ivec2 p,ivec2 z){p.x=wrap>0.?(p.x+z.x)%z.x:clamp(p.x,0,z.x-1);p.y=clamp(p.y,0,z.y-1);vec4 t=texelFetch(s,p,0);return mix(k.x,k.y,(floor(t.r*255.+.5)*256.+floor(t.g*255.+.5))/65535.);}
float H(ivec2 p){ivec2 z=ivec2(k.zw);p.x=wrap>0.?(p.x+z.x)%z.x:clamp(p.x,0,z.x-1);p.y=clamp(p.y,0,z.y-1);return texelFetch(s,p,0).r;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);
 if(m>0.){ivec2 z=textureSize(s,0);vec2 q=gl_FragCoord.xy/k.zw*vec2(z)-.5,f=fract(q);ivec2 i=ivec2(floor(q));float b=mix(mix(B(i,z),B(i+ivec2(1,0),z),f.x),mix(B(i+ivec2(0,1),z),B(i+1,z),f.x),f.y),d=texelFetch(hi,p,0).r*2.-1.;o=vec4(b+sign(d)*d*d*m,0.,0.,1.);return;}
 float la=mix(bx.w,bx.y,gl_FragCoord.y/k.w),dx=(bx.z-bx.x)*1737.4*max(cos(la),.02)/k.z,dy=(bx.w-bx.y)*1737.4/k.w; // bx: west, south, east, north
 float e=(H(p+ivec2(1,-1))-H(p+ivec2(-1,-1))+2.*(H(p+ivec2(1,0))-H(p-ivec2(1,0)))+H(p+ivec2(1,1))-H(p+ivec2(-1,1)))/(8.*dx),n=(H(p+ivec2(-1,-1))-H(p+ivec2(-1,1))+2.*(H(p-ivec2(0,1))-H(p+ivec2(0,1)))+H(p+ivec2(1,-1))-H(p+ivec2(1,1)))/(8.*dy);o=vec4(H(p),e,n,1.);}`;
export const V_CRATER = `#version 300 es
in vec2 p;in vec4 c;out vec2 q;out vec2 s;out vec2 f;void main(){q=p*2.6;s=c.zw;f=fract(c.xy*vec2(3.7,5.3)*7.+c.z*91.)*6.2832;gl_Position=vec4((c.xy+p*c.z*2.6)*2.-1.,0.,1.);}`;
// Profile in crater radii. s.y = age: 1 fresh (steep bowl, thin rim, ejecta), 0 worn down to a shallow hollow without a rim. The outline is a little irregular. r height / tile, gb slopes
export const F_CRATER = `#version 300 es
precision highp float;in vec2 q;in vec2 s;in vec2 f;out vec4 o;
float P(vec2 v){float r=length(v),a=atan(v.y,v.x);r*=1.+.055*sin(2.*a+f.x)+.040*sin(3.*a+f.y)+.022*sin(7.*a+f.x*3.);
 float w=s.y,worn=-.085*exp(-r*r*1.7),bowl=-.30*(1.-r*r)*smoothstep(1.10,.86,r),rim=.050*smoothstep(.70,1.,r)*(r>1.?pow(r,-3.8):1.);
 return mix(worn,bowl+rim,w)*smoothstep(2.6,1.5,r);}
void main(){if(length(q)>2.6)discard;const float e=.03;float h=P(q);o=vec4(h*s.x,(P(q+vec2(e,0.))-P(q-vec2(e,0.)))/(2.*e),(P(q+vec2(0.,e))-P(q-vec2(0.,e)))/(2.*e),1.);}`;
// the ground between them: soft rolling hills, tileable
export const F_HILLS = HEAD + `out vec4 o;
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float gn(vec2 p,float n){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
#define G(a) dot(normalize(h2(mod(i+a,n)+n*.37)-.5),f-a)
 return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y);}
float F(vec2 u){float s=0.,a=.0085;for(int i=0;i<6;i++){float n=exp2(float(i))*5.;s+=a*gn(u*n+float(i)*.37,n);a*=.47;}return s;}
void main(){vec2 u=gl_FragCoord.xy/1024.;const float e=1./1024.;o=vec4(F(u),(F(u+vec2(e,0.))-F(u-vec2(e,0.)))/(2.*e),(F(u+vec2(0.,e))-F(u-vec2(0.,e)))/(2.*e),1.);}`;
export const MOON = HEAD + CAM + TONE + SKYB + LIGHT + `
uniform sampler2D uH,uCr,uPH,uPC;uniform vec4 uQ,uPB,uPI; // uPB box of the fine patch (west, south, 1/width, 1/height), uPI fade, 1/feather, texel km
uniform vec3 uMoonL2;const float RM=1737.4;
vec2 mUV(vec3 N){return vec2(atan(N.y,N.x)/TAU+.5,.5-asin(clamp(N.z,-1.,1.))/PI);}
vec2 pUV(vec3 N,out float w){vec2 l=vec2(atan(N.y,N.x),asin(clamp(N.z,-1.,1.)));vec2 q=vec2((l.x-uPB.x)*uPB.z,1.-(l.y-uPB.y)*uPB.w),e=min(q,1.-q)/uPB.zw;w=uPI.x*smoothstep(0.,1.,min(e.x,e.y)*uPI.y);return q;}
float ss_(float x){return x*x*(3.-2.*x);}
float hgt(vec3 p,float km){vec3 N=normalize(uL2E*p);float w=0.,h=0.;vec2 q=vec2(0.);if(uPI.x>0.)q=pUV(N,w);if(w<1.)h=textureLod(uH,mUV(N),max(0.,log2(km*uQ.z/10916.))).r;if(w>0.)h=mix(h,textureLod(uPH,q,max(0.,log2(km/uPI.z))).r,w);return h;}
// three planes, blended: x height (km), yzw slope vector in Moon-fixed axes
vec4 cr(vec3 N,float tile,float px,float turn){vec3 w=pow(abs(N),vec3(9.));w/=w.x+w.y+w.z;float lod=log2(max(px*1024./tile,.01));vec4 s=vec4(0.);vec3 q=N*RM/tile+turn;
 if(w.x>.02){vec3 t=textureLod(uCr,q.yz,lod).rgb;s+=w.x*vec4(t.r*tile,0.,t.g,t.b);}if(w.y>.02){vec3 t=textureLod(uCr,q.zx,lod).rgb;s+=w.y*vec4(t.r*tile,t.b,0.,t.g);}if(w.z>.02){vec3 t=textureLod(uCr,q.xy,lod).rgb;s+=w.z*vec4(t.r*tile,t.g,t.b,0.);}return s;}
void main(){
 vec3 vd=vec3((gl_FragCoord.xy-uCam.zw)*uCam.xy,-1.);float il=inversesqrt(dot(vd,vd));vec3 d=uV2L*(vd*il);float ro=uGeo.x,b=ro*d.z,p=sqrt(max(ro*ro-b*b,0.)),pa=uGeo.z*il,cov=0.,dk=0.;vec3 L=sunDisc(d,pa)*uDisc.y,O=vec3(0,0,ro);
 const float TOP=10.9,BOT=9.2;float hT=b*b-(ro*ro-sq(RM+TOP));
 if(b<0.&&hT>0.){
  float s0=max(0.,-b-sqrt(hT)),s1=-b+sqrt(hT),hB=b*b-(ro*ro-sq(RM-BOT));if(hB>0.)s1=-b-sqrt(hB);
  float t=s0,c=0.,tp=s0,cp=TOP,mn=1e9,tn=s0,wn=0.;bool hit=false;int n=int(uQ.x);
  for(int i=0;i<n;i++){vec3 P=O+d*t;c=length(P)-RM-hgt(P,t*pa*2.);if(c<0.){hit=true;break;}{float dn=max(-dot(P,d)/(RM+5.),0.),st=max(c/(dn+.42*sqrt(max(1.-dn*dn,0.))),t*.0021);{float e=c/(t*pa);if(e<mn){mn=e;tn=t;wn=st;}}tp=t;cp=c;t+=st;} // steps safe for slopes up to 23 degrees
   if(t>s1){t=s1;if(hB>0.)hit=true;break;}}
  // a ray that skims the hills may run out of steps: the rest of the way in twelve longer ones
  if(!hit&&t<s1-.01){float q=(s1-t)/12.;for(int i=0;i<12;i++){t+=q;vec3 P=O+d*t;c=length(P)-RM-hgt(P,t*pa*2.);if(c<0.){hit=true;break;}{float e=c/(t*pa);if(e<mn){mn=e;tn=t;wn=q;}}tp=t;cp=c;}}
  // a ray that passes close over a ridge: look for the closest point between the steps, or the ridge is met in one pixel and missed in the next (white dashes on the horizon)
  if(!hit&&mn<9.){float a=tn-wn,z=tn+wn;for(int i=0;i<7;i++){float m1=mix(a,z,.36),m2=mix(a,z,.64);vec3 P=O+d*m1,R=O+d*m2;float e1=(length(P)-RM-hgt(P,m1*pa*2.))/(m1*pa),e2=(length(R)-RM-hgt(R,m2*pa*2.))/(m2*pa);if(e1<mn){mn=e1;tn=m1;}if(e2<mn){mn=e2;tn=m2;}if(e1<e2)z=m2;else a=m1;}}
  if(!hit&&hB>0.)hit=true;
  if(hit){for(int i=0;i<5;i++){float m=mix(tp,t,clamp(cp/max(cp-c,1e-4),.1,.9));vec3 P=O+d*m;float k=length(P)-RM-hgt(P,t*pa*2.);if(k<0.){t=m;c=k;}else{tp=m;cp=k;}}}
  if(!hit)t=tn;cov=hit?1.:sat(1.-mn/1.75);
  if(cov>0.){vec3 P=O+d*t,n0=normalize(P);float px=t*pa,cv0=max(dot(n0,-d),.02),pg=px/sqrt(max(cv0,.06));vec3 N=normalize(uL2E*n0);vec2 uv=mUV(N);
   float cl=max(length(N.xy),.02);vec3 E=vec3(-N.y,N.x,0.)/cl,No=cross(N,E);vec3 fx=uV2L[0]*uCam.x,fy=uV2L[1]*uCam.y;float dn=-cv0;fx=uL2E*(fx-d*dot(fx,n0)/dn)*(t*il);fy=uL2E*(fy-d*dot(fy,n0)/dn)*(t*il);
   vec4 g=vec4(dot(fx,E)/cl/TAU,-dot(fx,No)/PI,dot(fy,E)/cl/TAU,-dot(fy,No)/PI)/RM;
   vec4 h=textureGrad(uH,uv,g.xy,g.zw);vec3 a=textureGrad(uMoonT,uv,g.xy,g.zw).rgb;
   float pw=0.;if(uPI.x>0.){vec2 q=pUV(N,pw);if(pw>0.){vec4 s=g*vec4(TAU,-PI,TAU,-PI)*vec4(uPB.z,-uPB.w,uPB.z,-uPB.w);h=mix(h,textureGrad(uPH,q,s.xy,s.zw),pw);a=mix(a,textureGrad(uPC,q,s.xy,s.zw).rgb,pw);}}
   vec3 sl=E*h.g+No*h.b;
   float near=smoothstep(3.,.8,pg);if(near>0.){float pl=pg*mix(1.,2.2,smoothstep(.30,.08,cv0));vec4 k1=cr(N,67.,pl,0.),k2=cr(N.yzx,23.,pl,.37);k2.yzw=k2.wyz;vec4 k3=pg<.6?cr(N.zxy,5.3,pl,.71):vec4(0.);k3.yzw=k3.zwy;float rough=.55+.45*smoothstep(.02,.16,length(h.gb));
     vec3 s3=(k1.yzw*.50*(1.-pw)+k2.yzw*mix(.60,.95,pw)+k3.yzw*mix(.6,1.25,pw))*mix(rough,max(rough,.8),pw);s3-=N*dot(s3,N);sl+=s3*near;a*=1.+.20*near*(k1.x/1.2*(1.-pw)+k2.x/.4)*rough;}
   vec3 nn=normalize(N-sl),S=uL2E*uSun;float mu=dot(nn,S),m0=dot(N,S),cv=max(dot(nn,-(uL2E*d)),.04);
   // shadows: along the height map towards the sun
   float sh=1.;if(m0<.55&&mu>-.02){float ex=px*min(1./cv0,14.)*.5,tx=mix(10916./uQ.z,uPI.z,pw),sf=px*1.1+ex+tx*.22;      // the edge is as soft as the height map is coarse: no steps at its texels
    vec3 Q=P+n0*(.02+px*.4+ex*.5);float r=1.,s=max(px*1.5,tx*.6);float cnt=uQ.y;float ce=sqrt(max(1.-m0*m0,.01)),mx=min(7./max(m0,.03),110.);float f=pow(max(mx/s,1.5),1./cnt);
     for(float i=0.;i<cnt;i++){vec3 q=Q+uSun*s;float l=length(q)-RM;if(l>TOP)break;float c=l-hgt(q,max(s*.15,px*1.4));r=min(r,c/(s*.026+.03+sf)+.5);s*=f;}sh=ss_(sat(r));sh=mix(sh,.3+.7*sh,smoothstep(.34,.07,cv0));sh*=smoothstep(-.035,.0,m0);}
   float cg=dot(d,uSun)*-1.,gph=acos(clamp(cg,-1.,1.)),W=exp(-gph/1.05),gz=smoothstep(.34,.07,cv0)*smoothstep(-.02,.10,m0),wm=mix(.055,.15,gz),f0=.5*(mu+sqrt(mu*mu+wm*wm))*smoothstep(-.12,-.02,m0);float br=(2.*W*f0/(f0+cv+1e-3)+(1.-W)*f0)*(1.+.30/(1.+tan(min(gph,3.)*.5)/.06))*mix(1.,.72,sat(gph/2.6));
   a=mix(vec3(lum(a)),a,.45)*vec3(1.575,1.55,1.58);
   // light version, landscapes: in the shadows the ground still shows, by its own brightness and by the light from the sunlit slopes opposite
   if(uGeo.w>0.){vec3 w=normalize(N*.6-normalize(S-N*m0+1e-4));dk=(1.-sat(f0*sh*7.))*clamp((dot(nn,w)-dot(N,w)-.16)*1.3+(lum(a)/.56-1.)*1.1,-.8,.7);}
   vec3 k=a*(uSunE/PI*br*sh+uSunE*(.0045*sat(m0*3.+.2)+.0080*(1.-sat(f0*sh*9.))*sat(m0*2.5+.35)+.026*smoothstep(.34,.07,cv0)*(1.-sat(f0*sh*9.))*sat(m0*4.))+vec3(.0060,.0078,.0112)+uGeo.w*mix(.030,.24,smoothstep(300.,3000.,ro-RM)));L=mix(L,k,cov);}
 }
 if(uDisc.z>0.)L+=sunGlow(d);
 vec3 c=enc(tm(L));
 if(uGeo.w>0.){float y=gl_FragCoord.y*uCam.y;float up=degrees(asin(clamp(p/ro,0.,1.))-asin(RM/ro));vec3 sky=mix(vec3(.858,.886,.914),vec3(.769,.808,.851),pow(mix(.62,sat(up/22.),uDisc.w),.75));float l=lum(c);float fr=smoothstep(300.,3000.,ro-RM);vec3 g=mix(mix(vec3(.470,.500,.540),vec3(.60,.65,.705),fr),mix(vec3(.935,.940,.945),vec3(.965,.972,.98),fr),smoothstep(.02,.92,l))+(c-l)*.2;g*=1.+dk*.26*(1.-fr);c=dawn(c,mix(sky,g,cov),up,uGeo.w,0.);}
 o=vec4(max(c+dith(),0.),1.);}
`;
