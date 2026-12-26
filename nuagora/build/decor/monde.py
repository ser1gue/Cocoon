import sys, random
from math import sin, cos, pi, sqrt
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from decor import *
import rendu
from rendu import rendre
DX=DY=0
BAYER=np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])/16
def hexa(c): return tuple(int(c[i:i+2],16) for i in (1,3,5))

def degrade(stops, w=W, h=H, g=2, n=26):
    """dégradé vertical tramé. stops : (y, '#couleur')"""
    ys=np.arange(h//g)*g; c=np.array([hexa(k) for _,k in stops],float); y0=[a for a,_ in stops]
    t=np.arange(h//g)/(h//g)*n
    B=np.tile(BAYER,(h//g//4+1,w//g//4+1))[:h//g,:w//g]
    q=np.clip(np.floor(t[:,None]*1.0+B*.8)/n*h,0,h)
    im=np.stack([np.interp(q,y0,c[:,i]) for i in range(3)],-1)
    return np.repeat(np.repeat(im,g,0),g,1).astype(np.uint8)

class Monde(Salle):
    def __init__(s,oy):
        super().__init__(960+DX,oy+DY); s.e=np.zeros((H,W),bool); s.em=[]; s.lum=[]
    def at(s,x,y,z=0):
        """u, v du point du sol (hauteur z) vu à l'écran en x, y"""
        a=y+z-s.oy+DY; b=(x-960)/2
        return a+b, a-b
    def emis(s,f,*a,**k):
        n=len(s.solides); r=f(*a,**k); s.em+=range(n,len(s.solides)); return r
    def lampe(s,u,v,z,r,col,f=1.): s.lum.append((u,v,z,r,np.array(col,np.float32)/255*f))
    def dome(s,u,v,r,z,h,col,n=18,k=6,**kw):
        for i in range(k):
            a,b=i/k*pi/2,(i+1)/k*pi/2
            s.tour(u,v,r*cos(a),max(.5,r*cos(b)),z+h*sin(a),z+h*sin(b),col,n=n,**kw)
    def barre(s,a,b,ep,col,**k):
        """barre fine entre deux points (u,v,z), en petits cubes"""
        n=max(1,int(max(abs(a[i]-b[i]) for i in range(3))/ep))
        for i in range(n+1):
            t=i/n; p=[a[j]+(b[j]-a[j])*t for j in range(3)]
            s.boite(p[0]-ep/2,p[0]+ep/2,p[1]-ep/2,p[1]+ep/2,p[2]-ep/2,p[2]+ep/2,col,**k)
    def pont(s,x0,y0,x1,y1,lg,arc,cols,z=0,rampe=None):
        """pont de planches entre deux points du sol donnés à l'écran"""
        a,b=s.at(x0,y0),s.at(x1,y1); L=sqrt((b[0]-a[0])**2+(b[1]-a[1])**2)
        du,dv=(b[0]-a[0])/L,(b[1]-a[1])/L; n=int(L/11); prec=None
        for i in range(n):
            t=(i+.5)/n; h=z+arc*sin(pi*t); cu,cv=a[0]+du*L*t,a[1]+dv*L*t; e=L/n/2-.6
            s.poly([(cu+du*e*i_-dv*lg*j_,cv+dv*e*i_+du*lg*j_) for i_,j_ in((-1,-1),(1,-1),(1,1),(-1,1))],h-5,h,cols[i%len(cols)])
            if rampe and i%3==1:
                for j_ in(-1,1): s.tour(cu-dv*lg*j_,cv+du*lg*j_,2.4,2.4,h,h+26,rampe,n=6)
            if rampe and prec is not None:
                for j_ in(-1,1): s.barre((prec[0]-dv*lg*j_,prec[1]+du*lg*j_,prec[2]+24),(cu-dv*lg*j_,cv+du*lg*j_,h+24),4,rampe,ombre=False)
            prec=(cu,cv,h)

    # ------------------------------ lumière et image
    def eclaire(s,img,pos,nor,amb,crans=7):
        L=np.zeros(img.shape,np.float32)+np.array(amb,np.float32)
        for u,v,z,r,c in s.lum:
            d=np.array((u,v,z),np.float32)-pos; q=np.sqrt((d**2).sum(-1))
            i=np.clip(1-q/r,0,1)**1.4
            if nor is not None: i=i*(.45+.55*np.clip((d*nor).sum(-1)/np.maximum(q,1),0,1))
            i=np.round(i*crans)/crans
            L+=i[...,None]*c
        return np.clip(img*L,0,255)
    def finir(s,fond,amb=None,halo=0):
        img=rendre(s,fond)
        if amb is not None:
            brut=img.copy(); l=s.eclaire(img,s.pos,s.nor,amb); img[s.vu]=l[s.vu]
            e=np.isin(s.ident,s.em)&s.vu; img[e]=np.clip(brut[e]*1.06,0,255); s.e=e
        s.amb=amb; s.halo=halo
        return img
