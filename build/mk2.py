import json,re,unicodedata
r=json.load(open('raw.json',encoding='utf-8'))
wd2=json.load(open('wd2.json',encoding='utf-8'))['results']['bindings']
def norm(s): return re.sub(r'[^a-z]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
co={}
for b in wd2:
    m=re.match(r'Point\(([-\d.eE]+) ([-\d.eE]+)\)',b['coord']['value'])
    if m: co.setdefault(b['iso']['value'],{})[norm(b['capEn']['value'])]=[float(m.group(1)),float(m.group(2))]
fixHe={'CHN':'סין','NLD':'הולנד','FSM':'מיקרונזיה','COD':'קונגו הדמוקרטית','COG':'קונגו','GBR':'בריטניה','MDV':'המלדיביים','CAF':'הרפובליקה המרכז-אפריקאית'}
fixCap={'ATG':"סנט ג'ונס",'GNQ':'מלאבו','ISL':'רייקיאוויק','MNG':'אולן בטור','NOR':'אוסלו','NRU':'יארן','SMR':'סן מרינו','TON':'נוקואלופה','USA':'וושינגטון','YEM':'צנעא','CHL':'סנטיאגו','BTN':'טימפו','SWZ':'מבבנה'}
fixCapEn={'SWZ':'Mbabane','USA':'Washington, D.C.'}
notes={'ZAF':'לדרום אפריקה שלוש בירות: פרטוריה (ממשל), קייפטאון (פרלמנט) ובלומפונטיין (משפט).',
       'BOL':'סוקרה היא הבירה החוקתית; הממשלה יושבת בלה פאס.',
       'SWZ':'מבבנה היא בירת הממשל; לובמבה היא הבירה המלכותית והמחוקקת.',
       'CIV':'יאמוסוקרו היא הבירה הרשמית; אביג\'אן היא העיר הגדולה והכלכלית.',
       'NLD':'אמסטרדם היא הבירה; הממשלה יושבת בהאג.',
       'MYS':'קואלה לומפור היא הבירה; הממשלה עברה לפוטרג\'איה.',
       'TZA':'דודומה היא הבירה הרשמית; דאר א-סלאם היא העיר הגדולה.',
       'NGA':'אבוג\'ה החליפה את לאגוס כבירה ב-1991.',
       'MMR':'נייפידאו החליפה את יאנגון כבירה ב-2005.',
       'KAZ':'אסטנה החליפה את אלמטי כבירה ב-1997.'}
manualCo={'ATG':[-61.846,17.121],'MNG':[106.917,47.92],'NOR':[10.7522,59.9139],'SWZ':[31.1367,-26.3054],'GNQ':[8.7832,3.7504],'NRU':[166.9209,-0.5477],'SMR':[12.4467,43.9367],'BOL':[-65.2627,-19.0196],'ZAF':[28.1881,-25.7461],'ISR':[35.2137,31.7683]}
out=[];bad=[]
for x in r:
    if x['iso'] in ('VAT','TUV'): continue
    iso=x['iso']
    cap=fixCapEn.get(iso,x['cap'])
    he=fixHe.get(iso,x['he']); ch=fixCap.get(iso,x['capHe'])
    c=manualCo.get(iso) or co.get(iso,{}).get(norm(cap))
    if not c:
        cands=co.get(iso,{})
        c=next((v for k,v in cands.items() if norm(cap)[:5] in k or k[:5] in norm(cap)),None)
    if not c: bad.append((iso,cap,list(co.get(iso,{}).keys())))
    o=dict(id=x['id'],en=x['en'],he=he,capEn=cap,capHe=ch,cap=[round(c[0],3),round(c[1],3)] if c else None,c=x['c'])
    if iso in notes: o['note']=notes[iso]
    out.append(o)
print(len(out)); print(bad)
json.dump(out,open('../data/countries.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
