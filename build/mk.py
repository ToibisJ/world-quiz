import json,collections
wc=json.load(open('world-countries.json',encoding='utf-8'))
wd=json.load(open('wd.json',encoding='utf-8'))['results']['bindings']
topo=json.load(open('countries-50m.json',encoding='utf-8'))
ids={g.get('id') for g in topo['objects']['countries']['geometries']}
he={};caps=collections.defaultdict(dict)
for b in wd:
    iso=b['iso']['value']
    if 'heLabel' in b: he[iso]=b['heLabel']['value']
    if 'enCap' in b: caps[iso][b['enCap']['value']]=b.get('heCap',{}).get('value')
cont={'Europe':'eu','Asia':'as','Africa':'af','Americas':'am','Oceania':'oc'}
out=[];miss=[]
for c in wc:
    if not c.get('unMember'): continue
    iso=c['cca3'];cap=c['capital'][0] if c['capital'] else None
    hc=caps[iso].get(cap)
    rec=dict(id=c['ccn3'],iso=iso,en=c['name']['common'],he=he.get(iso),cap=cap,capHe=hc,
             capAll=c['capital'],ll=c.get('capitalInfo',{}).get('latlng'),c=cont[c['region']])
    if c['ccn3'] not in ids: miss.append(('NO-SHAPE',iso,c['name']['common']))
    if not rec['he'] or not hc: miss.append(('NO-HE',iso,rec['en'],rec['he'],cap,hc,list(caps[iso].items())[:4]))
    out.append(rec)
print(len(out),collections.Counter(r['c'] for r in out))
for m in miss: print(m)
json.dump(out,open('raw.json','w',encoding='utf-8'),ensure_ascii=False,indent=0)
