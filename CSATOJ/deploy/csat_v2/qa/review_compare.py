"""Compare two local, synthetic monthly QA runs. Files contain no live student information."""
from collections import Counter
from html import escape as h
from pathlib import Path
import json,sys

folder=Path(sys.argv[1] if len(sys.argv)>1 else 'outputs/month-quality-56-final')
def read(root,files):
    return {row['id']:row for name in files for s in (root/(name+'.jsonl')).read_text(encoding='utf8').splitlines() if (row:=json.loads(s))}
v78=(folder/'pairs.json').exists() and '78' in folder.name
before=read(Path('outputs/month-quality-56-final' if v78 else 'outputs/month-quality'),['cases','live'])
now=read(folder,['cases','live'])
again=read(folder,['repeat'])
assert len(now)==24 and now.keys()==before.keys() and len(again)==4
for key,row in (now|again).items():
    assert row.get('text') or row.get('code') in ('conflict','insufficient','unsafe'),row
    if key.startswith('L04') or key=='S07': assert row.get('code')=='conflict'
    if key.startswith('L02'):
        assert 'Excel' not in row['text'] and 'nhập' in row['text']
    if key in ('S01','S02','S11','S12','L03','L05'):assert row.get('code')=='insufficient'
if v78:
    assert '2/3' in ' '.join(now['L01']['facts']) and 'nộp đủ' in now['L01']['text']
    assert 'lười' not in now['V02']['text'] and '_bound' not in now['V03']['text']
    assert 'tự viết' in now['V04']['text']
    assert all(not r['quality']['blocks'] and r['quality']['words']<=80 for r in now.values() if r.get('text'))
else:
    assert '2/3' in now['L01']['text'] and '3/3' in ' '.join(now['L01']['facts'])
assert 'tự tìm' in now['S05']['text'] and 'gợi ý từng bước' in now['S06']['text']
counts=Counter(r.get('code','ok') for r in now.values())
labels={'ok':'Có bản nháp','insufficient':'Cần thêm dữ kiện','conflict':'Mâu thuẫn','unsafe':'Giữ bản gốc'}
modes={'compact':'Rút gọn theo quy tắc','wording':'Biên tập theo quy tắc','ranked':'AI chọn cách luyện','evidence':'Ghép từ dữ kiện','edited':'AI biên tập'}
def answer(row):
    return h(row.get('text') or row.get('error') or 'Không có kết quả')
html="""<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Đối chiếu nhận xét tháng · CSAT UPDATE 2</title>
<style>
*{box-sizing:border-box}body{background:#f5f6f3;color:#172c38;margin:0;font:16px/1.55 system-ui,sans-serif}main{max-width:1060px;margin:auto;padding:5vw 4vw}h1{font-size:clamp(28px,4.6vw,48px);line-height:1.14;letter-spacing:-.035em;margin:.3em 0}h2{margin:1.6em 0 .6em}small,b,a{color:#076752}summary{cursor:pointer;padding:15px 0}summary span{color:#555f6b;float:right;font-size:14px}details{background:white;border:1px solid #d5dfdb;padding:0 18px;border-radius:10px;margin:8px 0;overflow-wrap:anywhere}details[open]{padding-bottom:14px}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}article{background:#f5f7f7;padding:14px;border-radius:6px}article:last-child{background:#eaf6ef}p{margin:.65em 0}nav{display:flex;flex-wrap:wrap;gap:9px;margin:22px 0}nav div{padding:10px 14px;border:1px solid #ccdbd6;background:white;border-radius:9px}nav b{font-size:24px;margin-right:5px}li{margin-bottom:6px}@media(max-width:680px){section{grid-template-columns:1fr}summary span{float:none;display:block}nav{display:grid;grid-template-columns:1fr 1fr}nav div{padding:8px}nav b{display:block}}
</style><main><small>CSAT UPDATE 2 · BẢN CỤC BỘ · GIAI ĐOẠN 5 VÀ 6</small>
<h1>Đối chiếu 24 tình huống nhận xét tháng</h1>
<p>Mỗi tình huống có một kết quả chính. Số bản nháp thể hiện số lần tạo được văn bản, chưa phản ánh số đoạn có thể gửi ngay cho phụ huynh.</p><nav>"""
html+=''.join(f'<div><b>{counts[k]}</b> {label}</div>' for k,label in labels.items())
html+='''</nav><ul><li>Minh Anh đã nộp 3/3 bài, làm đúng 2/3. Cả ba lần ghi “đúng tất cả” đều được dừng để gia sư đối chiếu.</li>
<li>Ở cả ba lần thử với Đức Anh, lời nhận xét đều dựa vào việc nhập hai số. Trước đây một lượt đã tự thêm Excel.</li>
<li>Hai em ở S05 và S06 có cùng kết quả OJ. Mức tự tìm lỗi và mức cần gợi ý được giữ riêng theo quan sát của gia sư.</li></ul>
<p><a href="../kiem-tra-mau-thuan.png">Xem cảnh báo</a> · <a href="../kiem-tra-56-390.png">Giao diện điện thoại</a> · <a href="../month-quality/index.html">Báo cáo trước khi sửa</a></p>
<h2>Từng tình huống</h2><p>Chọn một dòng để xem dữ kiện và so sánh hai phiên bản.</p>'''
if v78:
    pairs=json.loads((folder/'pairs.json').read_text(encoding='utf8'))
    edits=[now[key] for key in ('R01','R02','R03')]
    assert all(len(r['text'])<=.8*len(r['notes']) for r in edits)
    reductions=' · '.join(f"{r['id']} giảm {100-100*len(r['text'])/len(r['notes']):.1f}%" for r in edits).replace('.',',')
    html=html.replace('GIAI ĐOẠN 5 VÀ 6','GIAI ĐOẠN 7 VÀ 8').replace('kiem-tra-56-390.png','kiem-tra-78-rut-gon.png').replace('../month-quality/index.html','../month-quality-56-final/index.html')
    html=html.replace('<h2>Từng tình huống',f'''<h2>Viết lại và rút gọn</h2>
<p>{reductions} số ký tự. So với ghi chú gốc, ba bản giữ được các điều kiện hỗ trợ, việc tự làm và mức độ chắc chắn.</p>
<p>V02 bỏ nhận định nội bộ về thái độ. V03 giải thích hai vị trí trong dãy bằng tiếng Việt. Gia sư vẫn cần kiểm tra cách diễn giải với bài học thực tế.</p>
<h2>Kiểm tra trùng lặp</h2><p>Trên {pairs['total']} cặp từ 23 đoạn của bộ đánh giá đầu tiên, số cảnh báo giảm từ {pairs['before']} xuống {pairs['after']} khi tách câu thống kê. Kết quả này chưa đo tỷ lệ cảnh báo sai trong lớp thật.</p>
<ul>{''.join(f'<li>{a} và {b} · {reason}</li>' for a,b,reason in pairs['pairs'])}</ul><h2>Từng tình huống''')
for key in sorted(now,key=lambda k:('LSVR'.index(k[0]),k)):
    row,old=now[key],before[key]
    label=labels[row.get('code','ok')]
    facts=''.join(f'<li>{h(t)}</li>' for t in row['facts'])
    note='<p><b>Gia sư</b> · '+h(row['notes'])+'</p>' if row['notes'] else ''
    mode=modes.get(row.get('mode'),label)
    if v78 and row.get('quality'):
        mode+=f" · {row['quality']['words']} từ"
    html+=f"""<details><summary><b>{key}</b> · {h(row['label'])} <span>{label}</span></summary>{note}<ul>{facts}</ul>
    <section><article><b>Trước</b><p>{answer(old)}</p></article>
    <article><b>{mode}</b><p>{answer(row)}</p></article></section>"""
    for rep in [r for k,r in again.items() if k.startswith(key+'-')]:
        html+=f"<p><small>Lượt {rep['id'][-1]} · {answer(rep)}</small></p>"
    html+='</details>'
html+='''<h2>Phạm vi kiểm tra</h2><p>19 tình huống giả lập gọi hàm nhận xét trực tiếp. 5 ca L01–L05 gọi API trên cổng 3116, dùng 3 học sinh mẫu. L02 và L04 được thử thêm hai lần mỗi ca. Lịch sử nhận xét trên máy được đối chiếu trước và sau mỗi lần gọi.</p>
<p>Phiên bản mới dùng thông tin theo lớp. Ở các ca giả lập, cùng tỷ lệ bài về nhà được cấp dưới dạng số liệu của một lớp mẫu. Các ca API đọc thêm hồ sơ đã công bố. Kết quả phản ánh cả thay đổi nguồn dữ liệu lẫn cách soạn câu. Chưa có gia sư chấm độc lập.</p></main></html>'''
if v78:
    html=html.split('<p>Phiên bản mới dùng')[0]+'''<p>Hai phiên bản dùng cùng hồ sơ mẫu. Bản trước là giai đoạn 5 và 6. Mục tiêu 40–80 từ áp dụng khi đủ dữ kiện, lời ngắn hơn được giữ nếu đã đủ ý. Chưa có gia sư chấm độc lập.</p></main></html>'''
    (folder/'samples.txt').write_text('\n\n'.join(r['text'] for r in now.values() if r.get('text')),encoding='utf8')
(folder/'index.html').write_text(html,encoding='utf8')
print(counts)
