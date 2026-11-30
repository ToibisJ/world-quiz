from PIL import Image, ImageDraw
def make(n, path):
    s=4; N=n*s
    im=Image.new('RGB',(N,N),'#0b1d28'); d=ImageDraw.Draw(im)
    c=N/2; r=N*0.34
    d.ellipse([c-r,c-r,c+r,c+r],fill='#0f2a3a',outline='#2a5368',width=int(N*0.012))
    for k in (-0.5,0,0.5):
        y=c+k*r; w=(r*r-(k*r)**2)**0.5
        d.line([c-w,y,c+w,y],fill='#1d4256',width=int(N*0.006))
    for k in (0.45,0.85):
        d.ellipse([c-r*k,c-r,c+r*k,c+r],outline='#1d4256',width=int(N*0.006))
    pts=[(0.42,0.36),(0.55,0.33),(0.63,0.40),(0.60,0.50),(0.66,0.58),(0.56,0.66),(0.47,0.60),(0.40,0.63),(0.36,0.52),(0.41,0.45)]
    d.polygon([(x*N,y*N) for x,y in pts],fill='#f2b84b',outline='#fff3d6')
    im.resize((n,n),Image.LANCZOS).save(path)
make(192,'icons/icon-192.png'); make(512,'icons/icon-512.png'); make(180,'icons/apple-touch-icon.png')
