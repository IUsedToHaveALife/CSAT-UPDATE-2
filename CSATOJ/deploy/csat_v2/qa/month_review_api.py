"""Check local inference and tutor isolation on the synthetic family fixture."""
from portal_login import *
s=login('gia-su')
cid='20000000-0000-4000-8000-000000000030'
def call(action,notes='',month='2026-12',session=s,student=cid[:-2]+'10'):
 r=session.post(ORIGIN+'/api/tutor/reviews/suggest',headers={'Origin':ORIGIN},json=dict(class_id=cid,student_id=student,month=month,review_period='month',period_start=None,session_id=None,tags=[],use_oj=True,use_gemini=False,action=action,notes=notes),timeout=100)
 print(action,month,r.status_code,flush=True)
 return r

def result(action,notes='',month='2026-12'):
 response=call(action,notes,month)
 assert response.ok,response.status_code
 text=response.json()['text']
 assert text.strip() and '\n' not in text
 return text

assert 'không đều' not in result('suggest')
assert call('suggest',month='2026-06').status_code==422
assert call('suggest','Con đã làm đúng tất cả bài tập về nhà trên OJ tháng này.').status_code==409
assert '2/3' in result('suggest','Con có mặt 2/3 buổi. Con đã tự viết vòng lặp.',month='2026-06')
result('rewrite','tiếp thu nhanh, hơi ẩu, hay quên test biên, tháng này chủ động hỏi hơn, cần làm btvn đều')
paragraph='Tháng này con đã tự tìm được lỗi trong chương trình của mình và thường xuyên đặt câu hỏi cho gia sư. Đôi lúc con còn quên thử những trường hợp đặc biệt trước khi nộp bài.'
short=call('shorten',paragraph)
if short.status_code==422:
 assert short.json().get('code')=='unsafe' and not short.json().get('text'),short.json()
else:
 assert short.ok and 0<len(short.json()['text'])<len(paragraph)
long='Do con mới tham gia một buổi học nên gia sư chưa thể kết luận con đã tiến bộ hay chưa. Trong buổi đó con đã tự nhập đúng hai số và in được tổng.'
edited=result('shorten',long)
assert len(edited)<len(long) and 'một buổi' in edited and 'chưa' in edited
assert call('suggest',month='2026-11').status_code==422
assert call('suggest',session=login()).status_code==403
assert call('suggest',student=cid[:-2]+'12').status_code==403
