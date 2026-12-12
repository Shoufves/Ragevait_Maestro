"""Render the original offline avatar set for the first playable build."""
from pathlib import Path
from math import cos, sin, pi
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1] / 'public' / 'avatars'
out.mkdir(parents=True, exist_ok=True)
ink = '#252832'
paper = '#fff4cf'
colors = ['#b8d3f4', '#ffd14e', '#9bddbb', '#ff957a', '#b9a6ef', '#ffb9d1', '#97dce4', '#e2e57f']
for i in range(32):
    im = Image.new('RGB', (256, 256), colors[i % 8])
    d = ImageDraw.Draw(im)
    def circle(x, y, r, fill):
        d.ellipse((x-r, y-r, x+r, y+r), fill=fill)
    def star(cx, cy, r, small, points, fill, angle=0):
        d.polygon([(cx + cos(pi*j/points+angle)*(small if j%2 else r),
                    cy + sin(pi*j/points+angle)*(small if j%2 else r))
                   for j in range(2*points)], fill=fill)
    if i == 0:
        circle(170, 65, 30, '#ff834e')
        d.polygon([(0,190),(75,82),(160,190),(206,130),(256,183),(256,256),(0,256)], fill='#305665')
        d.polygon([(0,212),(140,140),(256,185),(256,256),(0,256)], fill='#497d69')
    elif i == 1:
        for j in range(8):
            circle(128+52*cos(j*pi/4),128+52*sin(j*pi/4),32,paper)
        circle(128,128,39,ink)
    elif i == 2:
        circle(128,128,85,ink)
        for r in (55,66,74):
            d.arc((128-r,128-r,128+r,128+r),20,145,fill='#abb6aa',width=3)
        circle(128,128,30,'#eb7055')
        circle(128,128,6,paper)
    elif i == 3:
        d.ellipse((156,95,214,150),outline=ink,width=12)
        d.rounded_rectangle((54,89,174,177),radius=28,fill=paper,outline=ink,width=6)
        d.ellipse((60,91,168,115),fill='#875239')
        d.line((43,185,198,185),fill=ink,width=7)
    elif i == 4:
        circle(122,116,67,paper)
        circle(157,84,61,colors[i])
        star(180,150,26,7,4,'#ffda4a')
    elif i == 5:
        for x,y,r in [(89,127,37),(130,108,53),(171,129,36)]:
            circle(x,y,r,paper)
        d.rounded_rectangle((56,127,201,158),radius=12,fill=paper)
        for x in (85,122,162):
            d.line((x,177,x-11,192),fill='#5363ad',width=9)
    elif i == 6:
        d.rounded_rectangle((45,78,211,185),radius=18,fill=ink)
        d.rectangle((70,66,117,86),fill=ink)
        circle(132,131,40,paper)
        circle(132,131,28,'#448b9c')
        circle(139,124,9,paper)
        d.rectangle((63,98,85,106),fill=paper)
    elif i == 7:
        d.line((128,159,128,71),fill=ink,width=7)
        d.ellipse((66,82,129,140),fill='#327957')
        d.ellipse((125,50,185,108),fill='#337e65')
        d.polygon([(80,148),(177,148),(160,207),(96,207)],fill='#d06a48')
    elif i < 16:
        j=i-8
        star(128,137,99,64+(j%3)*6,5+j%4,paper,j*.34)
        for x,y in [(99,124+j%3*4),(151,117+j%4*4)]:
            circle(x,y,13+j%4,ink)
            circle(x+3,y-3,4,paper)
        if j%2:
            d.arc((93,130,165,178),5,170,fill=ink,width=7)
        else:
            d.line((99,157,126,164-j,155,151+j),fill=ink,width=6)
    elif i < 24:
        # Everyday objects, with distinct silhouettes at comment size.
        if i == 16:
            d.polygon([(46,155),(209,155),(168,192),(86,192)],fill=ink)
            d.polygon([(126,49),(126,148),(56,148)],fill=paper)
            d.polygon([(136,76),(136,148),(190,148)],fill='#e46a54')
        elif i == 17:
            d.rounded_rectangle((70,45,183,207),radius=12,fill=paper,outline=ink,width=8)
            d.line((94,51,94,198),fill='#e57965',width=9)
            for y in (89,116,143): d.line((108,y,162,y),fill=ink,width=5)
        elif i == 18:
            d.polygon([(57,103),(198,103),(160,151),(96,151)],fill='#af6449')
            d.rectangle((121,145,136,205),fill=ink)
            d.ellipse((62,67,195,132),fill=paper,outline=ink,width=5)
        elif i == 19:
            d.rounded_rectangle((68,76,187,200),radius=19,fill='#38758d',outline=ink,width=7)
            d.line((81,77,164,41),fill=ink,width=6)
            circle(128,151,31,paper)
            d.rectangle((89,94,167,109),fill=paper)
        elif i == 20:
            d.polygon([(45,129),(186,55),(162,194),(121,147),(93,178),(90,142)],fill=paper,outline=ink,width=5)
            d.line((91,140,179,65,121,147),fill=ink,width=4)
        elif i == 21:
            for x in (80,176): d.ellipse((x-34,129,x+34,197),outline=ink,width=7)
            d.line((80,163,107,109,137,162,80,163,150,112,176,163),fill='#356c74',width=7)
            d.line((147,110,143,89,164,84),fill=ink,width=6)
        elif i == 22:
            d.rectangle((122,106,134,205),fill=ink)
            d.pieslice((43,48,213,185),180,360,fill='#d65951',outline=ink,width=5)
            d.arc((109,191,134,215),0,180,fill=ink,width=6)
        else:
            d.ellipse((49,98,207,166),fill=ink)
            d.pieslice((49,77,207,199),0,180,fill=paper,outline=ink,width=6)
            for x in (103,123): d.line((x,120,x+39,56),fill='#b66247',width=7)
    else:
        j=i-24
        box=(42+j%2*10,76-j%3*6,213-j%3*4,185+j%2*10)
        d.rounded_rectangle(box,radius=11+j*3,fill=ink)
        d.rounded_rectangle((box[0]+8,box[1]+8,box[2]-8,box[3]-8),radius=10+j*2,fill=paper)
        d.line((119,box[1],96+j*7,47),fill=ink,width=5)
        circle(96+j*7,45,9,'#cf5b59')
        for x in (91,159):
            if j%3==0: star(x,119,15,6,5,ink,j)
            elif j%3==1: d.line((x-13,109,x+12,125,x-13,131),fill=ink,width=7)
            else: d.rectangle((x-12,111,x+12,129),fill=ink)
        d.line((96,155,120,151+j,142,163-j*2,161,151),fill=ink,width=6)
    im.resize((128,128),Image.Resampling.LANCZOS).save(out / f'{i}.webp',quality=84)
