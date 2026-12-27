// Os pedaços de programa que todas as superfícies da sala dividem: a noite que entra pelo óculo, as tochas, o tom final e os ruídos.
export const TOCHAS = 64;   // nenhuma sala tem mais colunas do que isto
export const LUZ = /* glsl */`
precision highp float;
uniform vec3 uSol, uCorSol, uCeuAlto, uCeuBaixo, uMancha, uRebote, uOlho;
uniform float uAmb, uFogo, uR, uPasso, uH, uOc, uT, uAgua, uExp, uEspelho, uEstrelas, uPerto;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h3(vec3 p){ p=fract(p*.1031+.1); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float rui(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float nuv(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*rui(p); p=p*2.03+7.1; a*=.5; } return s; }
// o que passa pelo óculo e bate aqui: a mancha de sol anda pela sala como no Panteão
float mancha(vec3 P){ float t=(uH-P.y)/max(uSol.y,.05); float r=length(P.xz+uSol.xz*t), s=.015+t*.011; return 1.-smoothstep(uOc-s,uOc+s,r); }
float ondinha(vec2 p){ float c=0.; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<3;i++){ p=m*p*1.35; p+=vec2(sin(p.y*1.7+uT*.9),cos(p.x*1.5-uT*.7))*.5; c+=1./(.35+abs(sin(p.x)+cos(p.y))*2.4); } return pow(c/3.,3.)*.16; }
// as tochas: uma em cada coluna. cena.js diz a cada quadro onde está o fogo (xyz) e quanto ele brilha (w)
// gTeto e gFundo dizem a altura da tábua de cima e a fundura de quem está em um nicho; gK, em que coluna se está
uniform vec4 uTochas[${TOCHAS}]; uniform float uQuantas;
float gTeto=0., gFundo=0., gK=0.;
vec4 daVez(float k){ return uTochas[int(mod(k,uQuantas))]; }
vec3 tocha(vec3 P, vec3 N, float k){ vec4 T=daVez(k); vec3 D=T.xyz-P; float d=dot(D,D), s=1.;
  if(gTeto>0.){ float q=gFundo/(gFundo+.25); s=1.-smoothstep(gTeto-.012,gTeto+.03,P.y+(2.02-P.y)*q);          // a tábua de cima faz sombra
    float m=floor(gK+.5)*uPasso; vec2 l=vec2(cos(m),sin(m)); float x=dot(P.xz,l), xt=x+dot(D.xz,l); s*=1.-smoothstep(.455,.49,abs(x+(xt-x)*q)); }
  return vec3(1.,.47,.15)*T.w*s*max(dot(N,D/sqrt(d))*.70+.30,0.)/(d*1.25+.34); }
vec3 luz(vec3 P, vec3 N, float ao, float solto){
  vec3 O=vec3(0.,uH,0.)-P; float d2=dot(O,O); vec3 L=O/sqrt(d2);
  vec3 ceu=mix(uCeuBaixo,uCeuAlto,.45);
  vec3 c=(ceu*.75+vec3(.25)*dot(ceu,vec3(.33)))*max(dot(N,L)*.62+.38,0.)*ao*uOc*uOc*9.5/(d2+3.)*uAmb*1.6;
  c+=uCorSol*max(dot(N,uSol),0.)*mancha(P)*solto;                                                              // o luar
  vec3 M=uMancha-P; float m2=dot(M,M); c+=uRebote*max(dot(N,M/sqrt(m2+.0001))*.55+.45,0.)*ao/(m2+.9);
  gK=atan(P.x,-P.z)/uPasso; float k=floor(gK); c+=(tocha(P,N,k)+tocha(P,N,k+(fract(gK)<.5?-1.:1.)))*mix(.45,1.,ao)*(1.0-.30*uPerto);
  c+=vec3(1.,.47,.18)*.115*ao*exp(-abs(P.y-1.5)*.5)*(.75+.25*N.y);                   // o clarão de todas juntas, que volta das paredes
  if(uPerto>.01){ vec3 K=uOlho+vec3(0.,.35,0.)-P; c+=vec3(1.,.84,.62)*uPerto*.34*(max(dot(N,normalize(K)),0.)*.8+.2)*mix(.35,1.,ao); }
  return c; }
/** O reflexo das duas tochas mais próximas em quem é polido: ouro, bronze, coluna, lombada. Depois de luz(), que acha a coluna. */
vec3 lustro(vec3 P, vec3 N, vec3 V, float p){ if(uEspelho>.5) return vec3(0.); float k=floor(gK), v=fract(gK)<.5?-1.:1.; vec3 s=vec3(0.); for(int i=0;i<2;i++){ vec4 T=daVez(k+float(i)*v); vec3 D=T.xyz-P; float d=dot(D,D); s+=vec3(1.,.58,.24)*T.w*pow(max(dot(N,normalize(D/sqrt(d)+V)),0.),p)/(d+.25); } return s; }
vec3 tom(vec3 c){ c*=uExp; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
`;
export const VERT = /* glsl */`
attribute float aMat, aTeto; varying vec3 vP, vN; varying vec2 vUv; varying float vMat, vTeto; uniform float uEspelho, uAgua;
void main(){ vP=position; vN=normal; vUv=uv; vMat=aMat; vTeto=aTeto; vec3 p=position; if(uEspelho>.5) p.y=2.*uAgua-p.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;

// 16 brasa, 17 ferro, 0 pedra, 1 madeira, 2 fundo do nicho, 3 inscrição, 4 luneta, 5 jardim, 6 cúpula, 7 faixa de mosaico, 8 piso, 9 bronze, 10 coluna, 11 papiro, 12 cerâmica
export const SALA = LUZ + /* glsl */`
varying vec3 vP, vN; varying vec2 vUv; varying float vMat, vTeto;
uniform sampler2D uInscricao, uPapeis, uJardim, uFaixa; uniform float uLidos, uFundo;
// mármore: veios que se dobram, claros e finos
float veio(vec3 P,float e){ float w=nuv(P*2.1)*2.6; float a=abs(sin((P.x*1.3+P.y*.9+P.z*1.7)*3.+w*4.2)); float b=abs(nuv(P*5.+3.)-.5); return smoothstep(e,0.,a)*.7+smoothstep(.02,0.,b)*.5; }
vec3 mel(vec3 P){ float n=nuv(P*vec3(1.6,2.6,1.6)); vec3 c=mix(vec3(.38,.215,.072),vec3(.60,.40,.165),n); c=mix(c,vec3(.78,.62,.36),veio(P*.8,.10)*.55); return mix(c,vec3(.23,.09,.03),smoothstep(.62,.80,nuv(P*3.7+9.))*.55); }
vec3 pedra(vec3 P){ float v=nuv(P*vec3(2.1,3.3,2.1)), f=rui(P*46.); vec3 c=mix(vec3(.47,.44,.39),vec3(.66,.63,.57),v); c=mix(c,vec3(.30,.29,.31),veio(P*1.4,.05)*.45); c*=.93+.10*f; return c; }
vec4 pastilha(vec2 q){ vec2 i=floor(q), f=fract(q)-.5; float r=h1(i), g=h1(i+7.7); f+=vec2(r-.5,g-.5)*.12; float b=max(abs(f.x),abs(f.y)); return vec4(1.-smoothstep(.38,.47,b),r,g,h1(i+3.1)); }
void main(){
  if(uEspelho>.5 && vP.y<uAgua) discard;
  vec3 P=vP, N=normalize(vN), V=normalize(uOlho-P); if(uEspelho<.5 && dot(N,V)<0. && vMat>10.5) N=-N;
  int m=int(vMat+.5); vec3 c=vec3(.5); float ao=1., solto=1., bri=0.; vec3 luzPropria=vec3(0.); vec3 Ng=N;
  if(vTeto>0.){ // dentro do nicho: o que está fundo e perto da tábua de cima recebe menos céu
    float a=atan(P.x,-P.z), k=floor(a/uPasso+.5)*uPasso; vec3 d=vec3(sin(k),0.,-cos(k)); float fundo=max(dot(P,d)-uR,0.);
    ao=mix(.16,1.,clamp((vTeto-P.y)/(fundo*1.15+.03),0.,1.)); ao*=1.-.35*smoothstep(0.,.27,fundo);
    float s=-dot(uSol,d); float y=P.y+uSol.y*fundo/max(s,.02); solto=s>0.?1.-smoothstep(vTeto-.012,vTeto+.004,y):0.; if(fundo<.004) solto=1.; else { gTeto=vTeto; gFundo=fundo; }
  }
  if(m==0){ c=pedra(P); ao*=.9; bri=.4; }
  else if(m==13){ c=mel(P); ao*=.92; bri=.9; }
  else if(m==1){ float g=nuv(vec3(P.y*34.,vUv.x*3.,vUv.y*46.)); c=mix(vec3(.105,.048,.022),vec3(.24,.118,.052),g); bri=.25; }
  else if(m==2){ float g=nuv(vec3(vUv*vec2(5.,2.),3.)); c=mix(vec3(.012,.024,.062),vec3(.024,.046,.112),g); }
  else if(m==3){ c=pedra(P)*1.04; float t=texture2D(uInscricao,vUv).a, e=texture2D(uInscricao,vUv+vec2(0.,.0011)).a, b=texture2D(uInscricao,vUv-vec2(.0009,.0011)).a;
    // letra cavada e pintada de vermelho, como nas inscrições romanas
    c=mix(c,vec3(.50,.045,.018),t*.94); c*=1.-.45*clamp(e-t,0.,1.)*0.-.5*t*clamp(1.-e,0.,1.); c+=vec3(.16)*clamp(b-t,0.,1.); }
  else if(m==4){ c=texture2D(uPapeis,vUv).rgb; bri=.12; ao*=.92; }
  else if(m==5){ c=texture2D(uJardim,vUv).rgb; float g=nuv(P*vec3(7.)); c*=(.50+.52*g)*vec3(.50,.50,.56); c=mix(c,vec3(.34,.32,.25),smoothstep(.62,.78,nuv(P*vec3(4.)+5.))*.12); }
  else if(m==6){
    float a=atan(P.x,-P.z), r=length(P.xz), v=vUv.y; float M=floor(6.2831*r/.036);
    vec4 t=pastilha(vec2((a/6.2831+.5)*M,v*uFundo/.036));
    vec3 azul=mix(vec3(.008,.030,.135),vec3(.022,.085,.30),t.y); azul=mix(azul,vec3(.05,.17,.38),step(.93,t.z)); c=azul; float ouro=0.;
    // estrelas em anéis: uma de ouro para cada livro lido
    float J=floor(uFundo/.40), j=floor(v*J), antes=0.; for(int i=0;i<12;i++){ if(float(i)>=j) break; float vi=(float(i)+.5)/J; antes+=floor(6.2831*mix(uR*1.03,uOc,vi*vi*.35+vi*.65)/.46); }
    float vj=(j+.5)/J, Mj=floor(6.2831*mix(uR*1.03,uOc,vj*vj*.35+vj*.65)/.46), u=(a/6.2831+.5)*Mj+.5*mod(j,2.), q=mod(floor(u),Mj);
    vec2 e=vec2((fract(u)-.5)*6.2831*r/Mj,(fract(v*J)-.5)*uFundo/J); float th=atan(e.x,e.y), rr=length(e), raio=.118*(.34+.66*pow(abs(cos(th*4.)),2.6));
    float acesa=step(mod((antes+q)*61.,223.)/223.*200.,uLidos); // espalha as acesas pela cúpula
    float est=1.-smoothstep(raio-.012,raio+.006,rr); if(v<.96){ ouro=max(ouro,est*acesa); c=mix(c,vec3(.10,.22,.42),est*(1.-acesa)*.75); c=mix(c,vec3(.72,.70,.62),(1.-smoothstep(.012,.02,rr))*(1.-acesa)); }
    float beira=step(.955,v)+step(v,.02); ouro=max(ouro,beira);
    c=mix(c,mix(vec3(.62,.36,.075),vec3(.95,.66,.20),t.y),ouro);
    Ng=normalize(N+(vec3(t.y,t.z,t.w)-.5)*.5); vec3 H=normalize(normalize(vec3(0.,1.6,0.)-P*.6)+V); // o ouro cintila conforme se anda
    float sp=pow(max(dot(Ng,H),0.),26.); luzPropria=(vec3(1.,.72,.28)*ouro*2.6+vec3(.10,.18,.4)*(1.-ouro))*sp*(uAmb*1.1+.62); c*=mix(.42,1.,t.x); ao*=mix(.75,1.,v);
  }
  else if(m==7){ float M7=floor(6.2831*length(P.xz)/.016); vec4 t=pastilha(vec2((atan(P.x,-P.z)/6.2831+.5)*M7,vUv.y*.3/.016)); float l=texture2D(uFaixa,vUv).a; float bd=step(abs(vUv.y-.5),.36);
    float ouro=max(l*bd,1.-bd); c=mix(mix(vec3(.010,.036,.15),vec3(.028,.09,.30),t.y),mix(vec3(.60,.35,.07),vec3(.95,.66,.20),t.y),ouro);
    Ng=normalize(N+(vec3(t.y,t.z,t.w)-.5)*.5); vec3 H=normalize(normalize(vec3(0.,uH*.6,0.)-P*.4)+V); luzPropria=vec3(1.,.72,.28)*ouro*1.6*pow(max(dot(Ng,H),0.),18.)*(uAmb+.72); c*=mix(.45,1.,t.x); }
  else if(m==8){ // opus sectile: pórfiro, serpentina e mármore
    vec2 q=vUv*vec2(1.,1.); vec2 i=floor(q), f=fract(q); float d=f.x+f.y; vec3 A=vec3(.24,.035,.045),B=vec3(.04,.125,.082),C=vec3(.66,.63,.56);
    vec2 g=abs(f-.5); float los=g.x+g.y; c=los<.47?(mod(i.x+i.y,2.)<.5?A:B):C; if(los<.2) c=C*.96; c*=.72+.5*nuv(P*vec3(13.)); c*=.55+.45*smoothstep(.0,.018,min(abs(los-.47),min(.5-g.x,.5-g.y))); bri=.7; }
  else if(m==9){ c=vec3(.50,.28,.075); bri=1.6; }
  else if(m==10){ float e=rui(P*150.)*rui(P*70.+4.); float n=nuv(P*4.); c=mix(vec3(.075,.013,.020),vec3(.135,.026,.032),n); c=mix(c,vec3(.50,.34,.31),smoothstep(.46,.60,e)*.6); bri=1.2; }
  else if(m==11){ float s=sin(length(vUv-.5)*90.); c=mix(vec3(.55,.42,.24),vec3(.42,.29,.14),step(.5,vUv.x)*0.+.5+.5*s*step(.001,vUv.y)); }
  else if(m==12){ float f=vUv.y; vec3 bar=vec3(.40,.125,.045), pre=vec3(.016,.014,.016); float g=fract(vUv.x*14.)-.5, k=(f-.51)/.07; float pal=step(length(vec2(g*2.1,k*.9)),.78)-step(length(vec2(g*2.1,k*.9)),.42);
    c=(f>.42&&f<.60)?mix(bar,pre,clamp(pal,0.,1.)):mix(pre,bar,max(step(abs(f-.40),.006),max(step(abs(f-.62),.006),step(f,.10)*step(.04,f)*step(.5,fract(vUv.x*24.))))); bri=1.1; }
  else if(m==14){ c=mix(vec3(.36,.13,.055),vec3(.46,.19,.085),nuv(P*30.)); }
  else if(m==16){ float n=nuv(P*42.+vec3(0.,uFogo*.4,0.)); c=vec3(.05,.03,.02); luzPropria=mix(vec3(.9,.10,.01),vec3(1.6,.75,.16),smoothstep(.38,.62,n))*(1.1+.3*sin(uFogo*4.+P.x*9.)); }
  else if(m==17){ c=vec3(.045,.036,.034); bri=.8; }
  else if(m==15){ c=mix(vec3(.035,.10,.040),vec3(.11,.22,.075),vUv.y); bri=.4; }
  vec3 L=luz(P,Ng,ao,solto);
  vec3 cor=c*L+luzPropria;
  if(bri>0.){ vec3 H=normalize(normalize(vec3(0.,uH,0.)-P)+V); cor+=mix(vec3(1.),c*2.,step(1.4,bri))*bri*.28*pow(max(dot(N,H),0.),38.)*(uCeuAlto+.3)*uAmb*ao; vec3 H2=normalize(uSol+V); cor+=uCorSol*mancha(P)*solto*bri*.09*pow(max(dot(N,H2),0.),50.); cor+=mix(vec3(1.),c*2.4,step(1.4,bri))*lustro(P,N,V,bri>1.4?22.:44.)*bri*.42*ao; }
  gl_FragColor=vec4(tom(cor),1.);
}`;

export const CEU_VERT = /* glsl */`varying vec3 vD; uniform float uEspelho,uAgua; void main(){ vD=position; vec3 p=position*40.+cameraPosition; if(uEspelho>.5) p.y=2.*uAgua-p.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const CEU = LUZ + /* glsl */`
varying vec3 vD;
void main(){ vec3 d=normalize(vD); float a=max(d.y,.02); vec3 c=mix(uCeuBaixo,uCeuAlto,smoothstep(.05,1.,a))*1.25;
  vec2 q=d.xz/a*1.5+vec2(uT*.012,uT*.005); float n=nuv(vec3(q*1.3,uT*.01)); float nu=smoothstep(.46,.78,n); vec3 br=mix(uCeuBaixo*1.25+uCorSol*.10,vec3(1.)*dot(uCeuBaixo,vec3(.4)),.35); c=mix(c,br,nu*.8*(1.-uEstrelas*.55));
  float s=max(dot(d,uSol),0.); c+=uCorSol*(pow(s,900.)*2.+pow(s,28.)*.10);
  if(uEstrelas>.01){ vec2 g=d.xz/a*26.; vec2 i=floor(g); float r=h1(i); float e=step(.93,r)*(1.-smoothstep(.02,.13,length(fract(g)-.5-(vec2(h1(i+2.),h1(i+5.))-.5)*.6))); c+=e*uEstrelas*(1.-nu)*(.6+.4*sin(uT*2.+r*90.)); c+=vec3(.95,.96,1.)*smoothstep(.9992,.9996,s)*2.; }
  gl_FragColor=vec4(tom(c),1.); }`;

export const AGUA_VERT = /* glsl */`varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const AGUA = LUZ + /* glsl */`
varying vec3 vP; uniform sampler2D uReflexo, uMosaico; uniform vec2 uTela; uniform vec4 uGotas[8]; uniform float uRaio, uCalma;
vec2 inclina(vec2 p){ vec2 g=vec2(0.); float t=uT*uCalma;
  g+=vec2(cos(p.x*5.1+t*.9+sin(p.y*3.3)),cos(p.y*4.7-t*.8+sin(p.x*2.9)))*.010; g+=vec2(cos(p.x*13.+p.y*7.-t*1.7),cos(p.y*12.-p.x*8.+t*1.4))*.0055;
  for(int i=0;i<8;i++){ float id=uT-uGotas[i].z; if(id<0.||id>7.) continue; vec2 d=p-uGotas[i].xy; float r=length(d)+.0001, f=r*26.-id*9.; float env=uGotas[i].w*exp(-id*.55)*exp(-abs(r-id*.35)*5.5)/(1.+r*2.); g+=d/r*cos(f)*env*.16; }
  return g; }
void main(){
  vec2 g=inclina(vP.xz); vec3 N=normalize(vec3(-g.x,1.,-g.y)), V=normalize(uOlho-vP);
  float fres=.05+.95*pow(1.-max(dot(N,V),0.),4.2);
  vec2 uv=gl_FragCoord.xy/uTela; vec3 re=texture2D(uReflexo,clamp(uv+vec2(g.x,-abs(g.y))*vec2(1.1,1.3),.002,.998)).rgb; re=pow(re,vec3(2.2))*.95;
  // o fundo: mosaico visto através da água
  vec3 T=refract(-V,N,.75); vec2 b=vP.xz+T.xz/max(-T.y,.2)*.16; float r=length(b)/uRaio;
  vec3 f; vec2 mu=b/uRaio*.5+.5; mu.y=1.-mu.y;
  f=pow(texture2D(uMosaico,clamp(mu,0.,1.)).rgb,vec3(2.2))*smoothstep(1.03,.985,r);
  vec3 B=vec3(b.x,uAgua-.16,b.y); float so=mancha(B);
  vec3 L=luz(B,vec3(0.,1.,0.),.9,0.)+uCorSol*so*uSol.y*(.35+2.6*ondinha(b*5.)); f*=L*vec3(.62,.86,.92);
  vec3 c=mix(f,re,clamp(fres*1.05+.10,0.,1.));
  vec3 H=normalize(uSol+V); c+=uCorSol*mancha(vP)*pow(max(dot(N,H),0.),320.)*.9;
  gl_FragColor=vec4(tom(c),1.); }`;

/** As fagulhas que sobem de cada tocha. */
export const FAGULHA_VERT = /* glsl */`attribute vec4 aS; uniform float uR,uPasso,uFogo,uPx,uAgua,uEspelho; varying float vA;
void main(){ float n=floor(6.2832/uPasso+.5), q=floor(aS.x*n), a=(q+.5)*uPasso, k=fract(aS.w+uFogo*(.16+.22*aS.z)), g=aS.y*6.2831;
  vec3 p=vec3(sin(a)*(uR-.25),1.98+k*(.55+.85*aS.z),-cos(a)*(uR-.25)); p.xz+=vec2(cos(g+k*5.),sin(g*1.7+k*4.))*(.02+.10*k);
  if(uEspelho>.5) p.y=2.*uAgua-p.y; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(uPx*(.004+.005*aS.y)/-v.z,1.,9.); vA=pow(1.-k,1.5)*smoothstep(0.,.08,k)*step(.42,fract(aS.y*7.+floor(uFogo*(.16+.22*aS.z)+aS.w)*.37)); }`;
export const FAGULHA = /* glsl */`precision mediump float; varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(vec3(1.,.34,.06),vec3(1.,.82,.42),vA),(1.-smoothstep(.12,.5,d))*vA); }`;

/** A chama: um plano em pé que olha sempre para a câmera. `aCanto` vai de -1 a 1 na largura e de 0 a 1 na altura. */
export const CHAMA_VERT = /* glsl */`attribute vec3 aCanto; uniform float uEspelho,uAgua; varying vec2 vC; varying float vF;
void main(){ vC=aCanto.xy; vF=aCanto.z; vec3 p=position; vec3 f=normalize(vec3(cameraPosition.x-p.x,.0001,cameraPosition.z-p.z)); p+=vec3(f.z,0.,-f.x)*aCanto.x*.25+vec3(0.,aCanto.y*.74-.14,0.); if(uEspelho>.5) p.y=2.*uAgua-p.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const CHAMA = LUZ + /* glsl */`varying vec2 vC; varying float vF;
void main(){ float t=uFogo*1.5+vF*7.3, y=(vC.y-.19)/.72; float halo=exp(-(vC.x*vC.x*3.4+(vC.y-.42)*(vC.y-.42)*13.))*smoothstep(1.,.72,abs(vC.x))*smoothstep(0.,.16,vC.y)*smoothstep(1.,.8,vC.y);
  vec3 c=vec3(1.,.42,.10)*halo*.32*daVez(vF).w;
  if(y>-.06&&y<1.){ float n=nuv(vec3(vC.x*1.5+vF*3.,y*1.9-t*1.5,t*.4)), m=nuv(vec3(vC.x*4.2-vF,y*4.4-t*2.9,t*.7)); float x=vC.x+(n-.47)*1.25*max(y,0.)+sin(t*2.3+y*4.6)*.07*y;
    float w=.40*pow(max(1.-y,0.),.62)*smoothstep(-.06,.20,y)+.01; float d=1.-abs(x)/w; d-=max(m-.34,0.)*2.3*smoothstep(.12,1.,y); float a=smoothstep(0.,.20,d);
    vec3 f=mix(vec3(.88,.13,.015),vec3(1.,.44,.06),smoothstep(0.,.34,d)); f=mix(f,vec3(1.,.86,.46),smoothstep(.30,.92,d)*(1.-.55*max(y,0.))); f=mix(f,vec3(.16,.22,.75),(1.-smoothstep(-.04,.07,y))*.35); c+=f*a*1.12; }
  gl_FragColor=vec4(c*(1.-.55*uPerto),1.); }`;

export const LIVRO_VERT = /* glsl */`
attribute float aFace; attribute vec4 aDe,aPara,aDim,aCor,aLoL,aLoC,aHiL,aHiC; attribute vec4 aVoo;
uniform float uVoo,uEspelho,uAgua,uIdx,uPuxa,uSome,uT; varying vec3 vP,vN; varying vec2 vUv; varying vec4 vRect,vCor; varying float vFace,vHi,vTeto,vAr;
mat3 giraY(float a){ float s=sin(a),c=cos(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); } mat3 giraX(float a){ float s=sin(a),c=cos(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); } mat3 giraZ(float a){ float s=sin(a),c=cos(a); return mat3(c,s,0.,-s,c,0.,0.,0.,1.); }
void main(){
  float k=clamp((uVoo-aVoo.x)/max(1.-aVoo.x-aVoo.z,.05),0.,1.); k=k*k*(3.-2.*k); float ar=sin(3.14159*k);
  vec3 v=position*vec3(aDim.x,aDim.y,aDim.z), n=normal;
  float inc=mix(aVoo.y,aVoo.w,k), yaw=mix(aDe.w,aPara.w,k);
  // capa de frente: deita para trás em torno do pé
  v=giraZ(inc)*v; n=giraZ(inc)*n;
  float eu=1.-min(abs(aCor.w-uIdx),1.); if(eu>.5) v.y+=uPuxa*.012;
  if(ar>.001){ v.y-=aDim.y*.5; mat3 r=giraX(ar*1.5*sin(aCor.w*1.7))*giraZ(ar*1.2*cos(aCor.w*2.3)); v=r*v; n=r*n; v.y+=aDim.y*.5; }
  mat3 y=giraY(yaw); v=y*v; n=y*n;
  vec3 p=mix(aDe.xyz,aPara.xyz,k); float mer=.62*ar; p.xz*=1.-mer; p.y+=ar*(.55+.5*sin(aCor.w*3.1)); if(ar>.001) p.xz=mat2(cos(ar*.9),sin(ar*.9),-sin(ar*.9),cos(ar*.9))*p.xz;
  if(eu>.5){ vec2 d=normalize(p.xz+.0001); p.xz-=d*uPuxa*.05; if(uSome>.5) v*=0.; }
  p+=v; vP=p; vN=n; vUv=uv; vFace=aFace; vCor=aCor; vTeto=aDim.w; vAr=ar;
  bool lomb=aFace<.5, cap=aFace>.5&&aFace<1.5; vec4 lo=lomb?aLoL:aLoC, hi=lomb?aHiL:aHiC; vHi=(lomb||cap)&&hi.z>0.?1.:0.; vRect=vHi>.5?hi:lo; if(!lomb&&!cap) vRect=vec4(0.);
  vec3 q=p; if(uEspelho>.5) q.y=2.*uAgua-q.y; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`;
export const LIVRO = LUZ + /* glsl */`
varying vec3 vP,vN; varying vec2 vUv; varying vec4 vRect,vCor; varying float vFace,vHi,vTeto,vAr; uniform sampler2D uLo,uHi;
void main(){ if(uEspelho>.5&&vP.y<uAgua) discard; vec3 P=vP,N=normalize(vN); vec3 c;
  if(vRect.z>0.){ vec2 u=vRect.xy+vec2(vUv.x,1.-vUv.y)*vRect.zw; c=vHi>.5?texture2D(uHi,u).rgb:texture2D(uLo,u).rgb; }
  else if(vFace<2.5) c=vCor.rgb;
  else { float f=vFace<4.5?vUv.x:vUv.x; float folha=.86+.14*sin(f*160.); c=vec3(.72,.65,.50)*folha; if(f<.07||f>.93) c=vCor.rgb; }
  float a=atan(P.x,-P.z), k=floor(a/uPasso+.5)*uPasso; vec3 d=vec3(sin(k),0.,-cos(k)); float fundo=max(dot(P,d)-uR,0.);
  float ao=mix(.2,1.,clamp((vTeto-P.y)/(fundo*1.15+.03),0.,1.)); float s=-dot(uSol,d), y=P.y+uSol.y*fundo/max(s,.02); float solto=s>0.?1.-smoothstep(vTeto-.012,vTeto+.004,y):0.;
  if(fundo>.004&&vAr<.01){ gTeto=vTeto; gFundo=fundo; }
  if(vFace<.5){ float b=abs(vUv.x-.5)*2.; ao*=1.-.45*pow(b,6.); } ao=mix(ao,1.,min(vAr*3.,1.)); solto=mix(solto,1.,min(vAr*3.,1.));
  vec3 cor=c*luz(P,N,ao,solto)*1.55; vec3 V=normalize(uOlho-P), H=normalize(normalize(vec3(0.,uH*.8,0.)-P)+V); cor+=(c+.12)*.22*pow(max(dot(N,H),0.),22.)*uAmb*ao; cor+=(c+.10)*lustro(P,N,V,20.)*.34*ao;
  gl_FragColor=vec4(tom(cor),1.); }`;
