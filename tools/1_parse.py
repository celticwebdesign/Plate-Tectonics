"""Usage: python3 -I 1_parse.py RAW_DIR   (RAW_DIR has dl_coast/coast.gpml and snaps/*.json)
Writes RAW_DIR/polys.json and RAW_DIR/pids.txt"""
import sys, json, collections
import xml.etree.ElementTree as ET
raw = sys.argv[1]
G = '{http://www.gplates.org/gplates}'; M = '{http://www.opengis.net/gml}'
polys = []; holes = 0; other = collections.Counter()
def tp(el, dflt):
    x = el.find('.//' + M + 'timePosition') if el is not None else None
    if x is None: return dflt
    s = x.text.strip()
    return 1e9 if 'distantPast' in s else (-1 if 'distantFuture' in s else float(s))
for fm in ET.parse(raw + '/dl_coast/coast.gpml').getroot().iter(M + 'featureMember'):
    f = fm[0]
    pid = int(f.find(G + 'reconstructionPlateId').find('.//' + G + 'value').text)
    vt = f.find(M + 'validTime')
    begin = tp(vt.find('.//' + M + 'begin') if vt is not None else None, 1e9)
    end = tp(vt.find('.//' + M + 'end') if vt is not None else None, -1)
    nm = f.find(M + 'name'); name = (nm.text or '').strip() if nm is not None else ''
    holes += len(list(f.iter(M + 'interior')))
    for t in ('LineString', 'MultiPoint', 'Point'): other[t] += len(list(f.iter(M + t)))
    for ex in f.iter(M + 'exterior'):
        v = list(map(float, ex.find('.//' + M + 'posList').text.split()))
        polys.append(dict(pid=pid, begin=begin, end=end, name=name, pts=list(zip(v[1::2], v[0::2]))))
bp = collections.Counter()
for t in range(0, 1001, 5):
    for f in json.load(open(f'{raw}/snaps/{t}.json'))['features']: bp[f['properties']['pid']] += 1
json.dump(polys, open(raw + '/polys.json', 'w'))
pids = sorted({p['pid'] for p in polys} | set(bp))
open(raw + '/pids.txt', 'w').write('\n'.join(map(str, pids)))
print(len(polys), 'polys', sum(len(p['pts']) for p in polys), 'pts; holes', holes, dict(other))
print('coast plates', len({p['pid'] for p in polys}), 'all plates', len(pids))
print('begin range', min(p['begin'] for p in polys), max(p['begin'] for p in polys), 'end', collections.Counter(p['end'] for p in polys).most_common(5))
print('unnamed', sum(not p['name'] for p in polys))
