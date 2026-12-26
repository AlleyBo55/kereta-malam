# OpenStreetMap (ODbL) corridor data, small sequential pieces with back-off
import json,subprocess,time,os
P=json.load(open("poly.json")); n=len(P); N=16
def q(name,body):
    f=f"raw/{name}.json"
    if os.path.exists(f): return True
    for t in range(4):
        open("q.tmp","w").write(body); r=subprocess.run(["curl","-sS","-m","100","-A","generic-map-client/1.0","--data-urlencode","data@q.tmp","https://overpass-api.de/api/interpreter","-o","r.tmp","-w","%{http_code}"],capture_output=True,text=True)
        if r.stdout=="200":
            try: d=json.load(open("r.tmp")); assert "remark" not in d; os.replace("r.tmp",f); print(name,len(d["elements"]),flush=True); return True
            except Exception: pass
        time.sleep(8*(t+1))
    print("FAILED",name,flush=True)
for k in range(N):
    a=P[k*n//N:(k+1)*n//N+1]; s=",".join(f"{x:.5f},{y:.5f}" for x,y in a)
    q(f"b{k}",f'[out:json][timeout:90];way(around:300,{s})["building"];out tags geom;'); time.sleep(1)
    q(f"o{k}",f'[out:json][timeout:90];(way(around:160,{s})["highway"];way(around:500,{s})["landuse"];way(around:500,{s})["natural"~"water|wood|scrub|grassland|tree_row"];way(around:300,{s})["waterway"];way(around:60,{s})["railway"];way(around:60,{s})["barrier"];way(around:60,{s})["man_made"];way(around:500,{s})["leisure"];node(around:80,{s})["natural"="tree"];node(around:40,{s})["power"];);out tags geom;'); time.sleep(1)
