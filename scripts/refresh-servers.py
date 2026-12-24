"""Copy only public server names, day numbers and report timestamps from Wildcard.
No credentials, IP addresses, player data, or third-party proxy.
"""
import argparse, json, re, time, urllib.request, pathlib
from datetime import datetime
URL = "https://cdn2.arkdedicated.com/servers/asa/officialserverlist.json"
NAME = re.compile(r"^(?:[A-Z0-9]+-)*PVE-Dragontopia[0-9]+$", re.I)
def millis(v):
    try:
        n = float(v)
        return int(n * 1000 if n < 1e11 else n)
    except (ValueError, TypeError, OverflowError):
        try: return int(datetime.fromisoformat(str(v).replace("Z","+00:00")).timestamp()*1000)
        except (ValueError, TypeError, OverflowError): return 0
def normalize(rows, old, now):
    if not isinstance(rows,list): raise ValueError("Unexpected Wildcard response")
    prior = {s["SessionName"]:s for s in old.get("servers",[])}
    result = {}
    for row in rows:
        name = re.sub(r"\s+-\s+\(v[^)]+\).*$","",str(row.get("SessionName",row.get("Name",""))),flags=re.I).strip()
        if not NAME.fullmatch(name): continue
        day = str(row.get("DayTime",row.get("DayNumber","")))
        at = millis(row.get("LastUpdated"))
        if not day.isdigit() or not 1<=int(day)<=1000000 or not 0<at<=now+60000: continue
        p=prior.get(name,{})
        readings = p.get("readings",[]) + [[int(day),at]]
        readings = sorted({int(t):int(d) for d,t in readings if now-12*3600000<=t<=now+60000}.items())
        result[name]={"SessionName":name,"DayTime":day,"LastUpdated":at,"status":"offline" if row.get("status")=="offline" else "online","readings":[[d,t] for t,d in readings[-144:]]}
    if not result: raise ValueError("No matching Official PvE Dragontopia servers")
    if not any(now-r["LastUpdated"]<=15*60000 for r in result.values()): raise ValueError("Wildcard data is stale")
    return {"source":"wildcard","collectedAt":now,"servers":sorted(result.values(),key=lambda r:r["SessionName"])}
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--previous",type=pathlib.Path)
    parser.add_argument("--out",type=pathlib.Path,required=True)
    a=parser.parse_args()
    old=json.loads(a.previous.read_text()) if a.previous and a.previous.exists() else {}
    with urllib.request.urlopen(urllib.request.Request(URL,headers={"Accept":"application/json","User-Agent":"Dragontopia-Elemental-Island-Tracker/1.0"}),timeout=30) as r:
        data=json.load(r)
    result=normalize(data,old,int(time.time()*1000))
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(result,separators=(",",":"))+"\n")
    print(f"Collected {len(result['servers'])} servers")
