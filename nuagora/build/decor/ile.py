# L'île de Nuagora : la géométrie, le ciel, puis l'export pour le jeu (image, profondeur, sol où l'on marche).
# python3 ile.py
import os
from monde import *
rendu.NOIR=np.array((74,40,96),np.float32)
s=Monde(560); at=s.at
HERBE,HERBE2,TERRE,ROC=(126,214,164),(150,228,176),(232,150,130),(176,130,190)
CREME,ROSE,CORAIL,LILAS,MENTHE,CIEL,JAUNE=(255,244,226),(255,164,190),(255,128,120),(184,154,240),(120,220,200),(120,196,250),(255,212,104)
OR=(255,200,90)
def ile(x,y,R,prof,g,n=26):
    u,v=at(x,y); r=random.Random(g)
    pts=[(u+R*(1+.05*sin(3*a+g)+.03*sin(5*a))*cos(a),v+R*(1+.05*sin(3*a+g)+.03*sin(5*a))*sin(a)) for a in[2*pi*i/n for i in range(n)]]
    s.poly(pts,-10,0,HERBE,mat=SABLE,ombre=False)
    k=lambda f:[(u+(a-u)*f,v+(b-v)*f) for a,b in pts]
    s.poly(k(.985),-20,-10,(100,186,150),ombre=False)
    s.poly(k(.96),-44,-20,TERRE,ombre=False)
    z=-44; f=.93; pas=prof/7
    for i in range(7):
        f2=.93*(1-((i+1)/7)**1.5)+.03
        s.tour(u+r.uniform(-6,6),v+r.uniform(-6,6),R*f2,R*f,z-pas,z,ROC if i%2 else (196,146,204),n=9+i%3,ombre=False); z-=pas; f=f2
    for i in range(int(R/22)):
        a=-pi/4+pi*(i+.5)/int(R/22)+r.uniform(-.1,.1); q=R*r.uniform(.62,.86)
        s.roc(u+q*cos(a),v+q*sin(a),-44-r.uniform(50,100),R*.13,R*.13,R*.3,(204,156,212),g*50+i)
    return u,v
ile(960,660,372,330,1); ile(196,560,122,190,2); ile(1726,560,128,200,3)
s.pont(322,574,470,618,20,16,[CORAIL,CREME],rampe=CREME); s.pont(1452,618,1600,574,20,16,[LILAS,CREME],rampe=CREME)
# place centrale pavée
u,v=at(960,690)
s.tour(u,v,176,176,0,2,(255,226,206),n=40,mat=DALLE,ombre=False)
for r_,c in((186,ROSE),): s.tour(u,v,r_,r_,0,1.2,c,n=40,ombre=False)
def allee(x0,y0,x1,y1,l=20):
    a,b=at(x0,y0),at(x1,y1); L=sqrt((b[0]-a[0])**2+(b[1]-a[1])**2); du,dv=(b[0]-a[0])/L*0+(b[0]-a[0])/L,(b[1]-a[1])/L
    s.poly([(a[0]-dv*l,a[1]+du*l),(b[0]-dv*l,b[1]+du*l),(b[0]+dv*l,b[1]-du*l),(a[0]+dv*l,a[1]-du*l)],0,.8,(255,226,206),mat=DALLE,ombre=False)
allee(466,617,800,670); allee(1454,617,1120,670)
# ---- l'agora : pavillon rond à colonnes, dôme en nuage
A,B=at(960,520)
for i,(r_,z) in enumerate(((132,0),(120,8),(108,16))): s.tour(A,B,r_,r_,z,z+8,CREME if i%2 else (255,232,214),n=32)
s.tour(A,B,58,58,24,58,CORAIL,n=24); s.tour(A,B,64,64,58,64,CREME,n=24)
for k in range(12):
    a=2*pi*k/12+.13; s.tour(A+92*cos(a),B+92*sin(a),9,9,24,30,OR,n=10); s.tour(A+92*cos(a),B+92*sin(a),6.5,5.5,30,124,(255,250,244),n=10); s.tour(A+92*cos(a),B+92*sin(a),6,9,124,130,OR,n=10)
s.tour(A,B,106,110,130,142,CREME,n=32); s.tour(A,B,112,112,142,148,ROSE,n=32)
for k in range(24):
    a=-pi/4+pi*k/23; s.boule(A+112*cos(a),B+112*sin(a),139,3.6,OR,ombre=False)
s.dome(A,B,100,148,66,(150,206,255),n=20)
for i in range(9):
    a=2*pi*i/9; s.boule(A+84*cos(a),B+84*sin(a),156,27,(255,255,255))
s.tour(A,B,5,4,212,234,OR,n=8); s.boule(A,B,242,10,JAUNE)
# ---- maisons
def maison(x,y,lu,lv,h,mur,toit,auv,etage=False):
    u,v=at(x,y); u0,u1,v0,v1=u-lu,u+lu,v-lv,v+lv
    s.boite(u0-4,u1+4,v0-4,v1+4,0,7,(236,206,210)); s.boite(u0,u1,v0,v1,7,h,mur)
    s.boite(u0-3,u1+3,v0-3,v1+3,h-6,h,CREME)
    s.pignon(u0-9,u1+9,v0-9,v1+9,h,lu*.95,toit,axe='v')
    s.boite(u0-9,u1+9,v1+7,v1+11,h-1,h+3,CREME)
    # porte et fenêtres
    s.cintre('v',v1,u+lu*.4,7,34,66,2.5,CREME); s.cintre('v',v1,u+lu*.4,7,26,60,4,auv); s.boule(u+lu*.4+8,v1+5,34,2.2,OR)
    s.cintre('v',v1,u-lu*.45,30,36,44,2.5,CREME); s.cintre('v',v1,u-lu*.45,34,28,37,4,rendu.VITRE,ombre=False)
    s.plaque('v',v1,u-lu*.45-19,u-lu*.45+19,24,31,10,(200,130,110))
    for i in range(5): s.boule(u-lu*.45-15+i*7.5,v1+7,34,5,(CORAIL,JAUNE,ROSE)[i%3])
    s.cintre('u',u1,v,30,40,50,2.5,CREME); s.cintre('u',u1,v,34,32,43,4,rendu.VITRE,ombre=False)
    s.plaque('u',u1,v-20,v+20,24,31,10,(200,130,110))
    for i in range(5): s.boule(u1+7,v-15+i*7.5,34,5,(JAUNE,ROSE,CORAIL)[i%3])
    s.cintre('v',v1,u,h+4,20,26,3,rendu.VITRE,ombre=False)
    # cheminée
    s.boite(u0+18,u0+34,v-20,v-4,h+lu*.3,h+lu*.95+18,CREME); s.boite(u0+15,u0+37,v-23,v-1,h+lu*.95+18,h+lu*.95+24,toit)
maison(660,590,60,62,96,(255,206,214),(240,104,124),MENTHE); maison(1262,590,62,60,96,(196,226,255),(134,112,220),CORAIL)
maison(1740,535,46,46,80,(255,232,170),(80,190,186),CORAIL)
# ---- arbres bonbon
def arbre(x,y,h,col,g):
    u,v=at(x,y); r=random.Random(g); s.tour(u,v,8,5,0,h*.55,(180,110,120),n=8)
    for du,dv,dz,q in((0,0,.95,.34),(14,-10,.72,.28),(-14,10,.7,.28),(10,12,.62,.25),(-9,-12,.66,.25)): s.boule(u+du*h/100,v+dv*h/100,h*dz,h*q,col,mat=FEUILLE)
P1,P2,P3=(255,150,186),(255,186,206),(255,196,120)
for a in((520,560,96,P1,1),(800,470,104,P2,2),(1130,470,104,P1,3),(1404,566,98,P3,4),(566,690,82,P2,5),(1372,720,90,P1,6),(118,540,100,P3,7),(1806,600,86,P2,8)): arbre(*a)
# ---- fontaine
U,V=at(960,700); s.tour(U,V,54,56,2,16,CREME,n=24); s.tour(U,V,47,47,16,17,(110,206,246),n=24,mat=PISCINE,ombre=False); s.tour(U,V,9,6,16,44,CREME,n=12); s.tour(U,V,8,26,44,52,CREME,n=16); s.tour(U,V,22,22,52,53,(110,206,246),n=16,ombre=False)
s.boule(U,V,62,11,(255,255,255)); s.boule(U+8,V-8,58,8,(255,255,255)); s.boule(U-8,V+8,58,8,(255,255,255))
for k in range(8):
    a=2*pi*k/8
    for i in range(6): s.boule(U+(24+i*3)*cos(a),V+(24+i*3)*sin(a),50-i*i*1.2,2.4,(190,240,255),ombre=False)
# ---- bancs, lampadaires, fleurs
def banc(x,y,axe,col):
    u,v=at(x,y); a,b=(34,11) if axe=='u' else(11,34)
    s.boite(u-a,u+a,v-b,v+b,12,18,col); 
    for q in(-1,1): s.boite(*((u+q*24-3,u+q*24+3,v-9,v+9) if axe=='u' else (u-9,u+9,v+q*24-3,v+q*24+3)),0,12,CREME)
    if axe=='u': s.boite(u-a,u+a,v-b-3,v-b+1,18,40,col)
    else: s.boite(u-b*0-a-3,u-a+1,v-b,v+b,18,40,col)
BU=at(1070,676); BV=at(850,676); banc(1080,640,'u',LILAS); banc(840,640,'v',CORAIL)
def lampad(x,y):
    u,v=at(x,y); s.tour(u,v,7,5,0,8,LILAS,n=8); s.tour(u,v,2.6,2.6,8,76,(150,116,206),n=8); s.boule(u,v,86,11,(255,246,190)); s.tour(u,v,8,2,95,101,(150,116,206),n=8)
for x,y in((760,740),(1160,740),(560,628),(1390,632)): lampad(x,y)
FLEURS=len(s.solides)
r=random.Random(4)
for k in range(110):
    a,q=r.uniform(0,2*pi),sqrt(r.uniform(.3,.9))*350; c=at(960,660); u,v=c[0]+q*cos(a),c[1]+q*sin(a); x,y=s.P(u,v); x-=DX; y-=DY
    if ((x-960)/290)**2+((y-690)/140)**2<1 or y<520 or abs(y-(617+abs(0)))<22: continue
    s.boule(u,v,4,3.4,(CORAIL,JAUNE,(255,255,255),LILAS)[k%4],ombre=False)
FLEURS=range(FLEURS,len(s.solides))
# ---- chariot de glaces
u,v=at(1210,790); s.boite(u-32,u+32,v-20,v+20,12,46,(255,255,255)); s.boite(u-32,u+32,v+20,v+22,18,40,CORAIL,mat=RAYE)
for du in(-20,20): s.tour(u+du,v+20,1,1,0,1,OR); s.boule(u+du,v+20,11,11,(150,116,206))
for i,c in enumerate((ROSE,JAUNE,MENTHE)): s.boule(u-18+i*18,v,48,8,c)
for a,b in((-28,-16),(28,-16),(-28,16),(28,16)): s.tour(u+a,v+b,1.8,1.8,46,96,CREME,n=6)
s.boite(u-38,u+38,v-26,v+26,96,103,ROSE,mat=RAYE)
# ---- petit kiosque de jeu sur l'île de gauche : borne « jeux »
u,v=at(214,548)
s.tour(u,v,56,56,0,8,CREME,n=20)
for k in range(6):
    a=2*pi*k/6+.3; s.tour(u+46*cos(a),v+46*sin(a),4,4,8,84,(255,255,255),n=8)
s.tour(u,v,66,6,84,136,CORAIL,n=12); s.boule(u,v,140,8,JAUNE)
s.boite(u-16,u+16,v-12,v+12,8,56,LILAS); s.plaque('v',v+12,u-12,u+12,32,52,2,(60,50,110),ombre=False)
# ---- montgolfière
u,v=at(1500,640,230); zb=230
def ballon(u,v,z,R,c1,c2):
    n=16
    for i in range(22):
        a,b=-pi/2+i*pi/22,-pi/2+(i+1)*pi/22
        for k in range(n):
            t0,t1=2*pi*k/n,2*pi*(k+1)/n
            if cos((t0+t1)/2-pi/4)<-.35: continue
            p=lambda r_,t:(u+r_*cos(t),v+r_*sin(t))
            zz0,zz1=z+R*1.1*sin(a),z+R*1.1*sin(b); r0,r1=max(1,R*cos(a)*(1 if a>0 else .55+.45*(1+sin(a)))),max(1,R*cos(b)*(1 if b>0 else .55+.45*(1+sin(b))))
            s.secteur(u,v,.1,max(r0,r1)*.5+min(r0,r1)*.5,t0,t1,zz0,zz1,c1 if k%2 else c2,ombre=False)
u,v=at(1480,250); ballon(u,v,40,84,(255,120,130),(255,240,214))
s.boite(u-15,u+15,v-15,v+15,-112,-86,(206,140,90)); s.boite(u-17,u+17,v-17,v+17,-88,-84,OR)
for a,b in((-14,14),(14,14),(14,-14)): s.barre((u+a,v+b,-86),(u+a*2,v+b*2,-38),2.4,(150,100,110),ombre=False)

# ---------------- ciel
stops=[(0,'#5b6fd8'),(200,'#8c8cf0'),(420,'#d9a0ee'),(620,'#ffb4c8'),(800,'#ffd0b0'),(960,'#ffe8c4'),(1080,'#fff2dc')]
fond=Image.fromarray(degrade(stops)); d=ImageDraw.Draw(fond)
r=random.Random(9)
for _ in range(70):
    x,y=r.randrange(0,960)*2,r.randrange(0,120)*2; d.rectangle([x,y,x+1,y+1],fill=(236,226,255))
d.ellipse([1130,560,1390,820],fill=(255,240,190)); d.ellipse([1150,580,1370,800],fill=(255,250,222))
def nuage(im,x,y,k,cols,g):
    r=random.Random(g); w=int(120*k); c=Image.new('L',(w*2//4,w//4+8)); q=ImageDraw.Draw(c); cw,ch=c.size
    b=[(r.uniform(.24,.76),r.uniform(.12,.3)) for _ in range(9)]
    for a,rr in b:
        R=rr*ch*1.5*(1-abs(a-.5)); q.ellipse([a*cw-R*1.2,ch-4-R*1.6,a*cw+R*1.2,ch-4+R*.4],fill=255)
    q.rectangle([0,ch-4,cw,ch],fill=0)
    m=np.repeat(np.repeat(np.asarray(c)>0,4,0),4,1); a=np.asarray(im).copy(); X,Y=int(x-w),int(y-m.shape[0])
    hh=m.shape[0]; col=np.zeros(m.shape+(3,),np.uint8)
    # trois tons : dessus clair, milieu, dessous
    haut=np.argmax(m,0); prof=np.arange(hh)[:,None]-haut[None]
    col[:]=cols[1]; col[prof<14]=cols[0]; col[np.arange(hh)>hh-26]=cols[2]
    y0,y1,x0,x1=max(0,Y),min(H,Y+hh),max(0,X),min(W,X+m.shape[1])
    if y0<y1 and x0<x1:
        mm=m[y0-Y:y1-Y,x0-X:x1-X]; a[y0:y1,x0:x1][mm]=col[y0-Y:y1-Y,x0-X:x1-X][mm]
    return Image.fromarray(a)
c1=((255,236,246),(246,206,236),(222,176,228)); c2=((255,255,250),(255,236,232),(255,208,214))
for i,(x,y,k) in enumerate(((330,330,1.7),(1760,300,1.9),(760,210,1.1),(60,200,1.3),(1250,330,1.2))): fond=nuage(fond,x,y,k,c1,20+i)
for i,(x,y,k) in enumerate(((160,1110,3.4),(1780,1100,3.6),(560,1150,3.0),(1330,1150,3.2),(940,1160,2.8),(60,1160,2.6),(1880,1160,2.4))): fond=nuage(fond,x,y,k,c2,50+i)

# ---------------- ce que le jeu lit
from sol import exporter
exporter(s, s.finir(np.asarray(fond)), os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/ile'), ignorer=set(FLEURS),
         depart=at(960, 800),
         sieges=[(BU_[0] + d if axe == 'u' else BU_[0], BU_[1] if axe == 'u' else BU_[1] + d, axe) for BU_, axe in ((at(1080, 640), 'u'), (at(840, 640), 'v')) for d in (-17, 17)])
