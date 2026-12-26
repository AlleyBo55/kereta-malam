import json,math
d=json.load(open("route.json"))["elements"][0]; K=math.pi/180*6371008.8; la0,lo0=-6.27,106.53; c0=math.cos(la0*math.pi/180)
xy=lambda a,o:((o-lo0)*K*c0,(a-la0)*K)
ws=[[xy(p["lat"],p["lon"]) for p in m["geometry"]] for m in d["members"] if m["type"]=="way" and "platform" not in m.get("role","") and m.get("geometry")]
D=math.dist; s=xy(-6.3527788,106.2515252); w=ws[0]; line=list(w if D(w[0],s)<D(w[-1],s) else w[::-1]); gaps=[]
for w in ws[1:]:
    if D(w[-1],line[-1])<D(w[0],line[-1]): w=w[::-1]
    g=D(w[0],line[-1]); 
    if g>5: gaps.append(round(g))
    line+=w[1:] if g<.5 else w
L=sum(D(a,b) for a,b in zip(line,line[1:])); json.dump(line,open("line.json","w")); print("ways",len(ws),"points",len(line),"km",round(L/1000,2),"gaps",gaps)
# simplified lat/lon polyline for corridor queries
o=[line[0]]
for p in line:
    if D(p,o[-1])>120: o.append(p)
json.dump([[la0+y/K,lo0+x/(K*c0)] for x,y in o],open("poly.json","w")); print("query pts",len(o))
