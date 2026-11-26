#!/usr/bin/env python3
# HydroRIVERS v1.0 (HydroSHEDS, WWF – Lehner & Grill 2013) → ô 1° cho Việt Nam (kèm thượng nguồn Mekong, sông Hồng)
# Mỗi đoạn sông: [HYRIV_ID, NEXT_DOWN, lưu lượng TB nhiều năm m³/s (DIS_AV_CMS), cấp Strahler, diện tích lưu vực km², [lat,lon,…]]
# Hình vẽ theo hướng nước chảy (đầu → cuối = thượng → hạ lưu) – dùng để kiểm tra hướng đường nước OSM.
# Chạy: python3 tools/hydrorivers_build.py [đường dẫn .shp không đuôi]  (cần pyshp; không đưa đường dẫn thì tự tải ~90 MB) → data/hydrorivers/hr_<lat>_<lon>.json
import shapefile, json, collections, math, os, sys, urllib.request, zipfile, io
URL='https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_as_shp.zip'
OUT=os.path.join(os.path.dirname(__file__),'..','data','hydrorivers')
S,N,W,E=8.0,23.6,102.0,110.0
src=sys.argv[1] if len(sys.argv)>1 else None
if not src:
    print('Tải',URL);data=urllib.request.urlopen(urllib.request.Request(URL,headers={'User-Agent':'Mozilla/5.0 (ConNuoc data job)'}),timeout=600).read();z=zipfile.ZipFile(io.BytesIO(data))
    z.extractall('/tmp/hydrorivers');src='/tmp/hydrorivers/HydroRIVERS_v10_as_shp/HydroRIVERS_v10_as'
r=shapefile.Reader(src)
tiles=collections.defaultdict(list);n=0
for sr in r.iterShapeRecords():
    bb=sr.shape.bbox
    if bb[2]<W or bb[0]>E or bb[3]<S or bb[1]>N: continue
    rec=sr.record;pts=sr.shape.points;k=max(1,len(pts)//12);keep=pts[::k]
    if keep[-1]!=pts[-1]: keep.append(pts[-1])
    flat=[]
    for x,y in keep: flat+=[round(y,4),round(x,4)]
    mid=pts[len(pts)//2]
    tiles[(math.floor(mid[1]),math.floor(mid[0]))].append([rec['HYRIV_ID'],rec['NEXT_DOWN'],round(rec['DIS_AV_CMS'],3),rec['ORD_STRA'],round(rec['UPLAND_SKM']),flat]);n+=1
os.makedirs(OUT,exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT,f))
for (la,lo),v in tiles.items():
    json.dump({'v':1,'src':'HydroRIVERS v1.0 (HydroSHEDS, WWF) – CC-BY 4.0','tile':[la,lo],'r':v},open(os.path.join(OUT,f'hr_{la}_{lo}.json'),'w'),separators=(',',':'))
print('Đoạn sông',n,'· ô',len(tiles))
