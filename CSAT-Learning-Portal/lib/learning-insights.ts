import type { Evidence } from './oj-mastery';
import { difficulties } from './learning-progress';

export type Insight = { code: string; title: string; detail: string };
export type Opening = {
  b?:number; destination_b?:number;
  problem_id: number; tags: string[]; difficulty: number; opened: string;
  switched?: string | null; returned?: boolean; seconds?: number | null; destination_difficulty?: number | null;
};

const day = 86_400_000;
const solvedCount = (rows: Evidence[]) => rows.filter(r => r.solved).length;
const rate = (rows: Evidence[]) => solvedCount(rows) / rows.length;

// Match Python round() at exact half percentages.
function round(n: number) {
  const lo = Math.floor(n);
  return n - lo === .5 && lo % 2 === 0 ? lo : Math.round(n);
}

function benchmark(item: Evidence | Opening, targets: Record<string, number>) {
  const matches = item.tags.filter(tag => Object.hasOwn(targets, tag)).map(tag => targets[tag]);
  return matches.length ? Math.max(...matches) : 1200;
}

// Only send fixed, locally constructed text and aggregate counts to the ranker.
const issued = new WeakSet<Insight>();
export const isGeneratedInsight = (item: Insight) => issued.has(item);

// The caller supplies only fixed templates from the two local rule sets.
function fixedInsight(code:string,title:string,detail:string): Insight {
  const item = Object.freeze({code,title,detail});
  issued.add(item);
  return item;
}

export function candidates(rows: Evidence[], targets: Record<string, number>, today: string, asOf: string, openings: Opening[] = [], probability?:(item:Opening,destination:boolean)=>number|undefined): Insight[] {
  const currentDay = Date.parse(today) / day;
  const now = Date.parse(asOf);
  const recent = new Map<number, Evidence>(), previous = new Map<number, Evidence>();
  for (const row of rows) {
    const age = currentDay - Date.parse(row.day) / day;
    if (!(age >= 0 && age < 56)) continue;
    const group = age < 28 ? recent : previous;
    if (group.has(row.problem_id)) throw new Error('Bài trùng trong cùng kỳ.');
    group.set(row.problem_id, row);
  }
  const items = [...recent.values()], prior = [...previous.values()];
  const choices: Insight[] = [];
  function add(code: string, title: string, detail: string) {
    choices.push(fixedInsight(code,title,detail));
  }

  // The denominator includes openings with no submission at all. Allow seven full
  // elapsed days after a switch and bucket opening dates in Vietnam (UTC+7).
  let skipped = 0, total = 0;
  for (const item of new Map(openings.map(o => [o.problem_id, o])).values()) {
    const limit = benchmark(item, targets);
    const opened = Date.parse(item.opened);
    const age = currentDay - Math.floor((opened + 7 * 3_600_000) / day);
    const hard = probability ? (probability(item,false)??1)<=.4 : item.difficulty > limit;
    if (!(hard && age >= 0 && age < 28 && now - opened >= 7 * day)) continue;
    total++;
    const dest = item.destination_difficulty ?? 0, seconds = item.seconds ?? 0;
    const easier=probability ? (probability(item,true)??0)>.4 : dest > 0 && dest <= limit;
    const attempt = recent.get(item.problem_id);
    if (!item.switched || item.returned || attempt?.returned || !(seconds > 0 && seconds < 300) ||
        !easier || attempt?.solved || previous.get(item.problem_id)?.solved) continue;
    const switched = Date.parse(item.switched);
    if (!(switched >= opened && now - switched >= 7 * day)) continue;
    // Avoid accusing a learner of abandoning a problem if a later attempt is possible.
    if (attempt && (!attempt.last_attempt || !(Date.parse(attempt.last_attempt) <= switched))) continue;
    skipped++;
  }
  const switched = total >= 5 && skipped / total >= .6;
  if (switched) add('switch', 'Con thường chuyển sang bài dễ hơn khi gặp bài khó',
    `Con dừng ${skipped}/${total} bài ${probability?'khó':'trên mức mục tiêu'} sau chưa đầy 5 phút và chưa quay lại sau 7 ngày.`);
  if (items.length < 5) return choices;

  // Weight both periods by the smaller sample at each shared difficulty.
  let n = 0, currentRate = 0, priorRate = 0;
  for (const difficulty of difficulties) {
    const a = items.filter(r => r.difficulty === difficulty), b = prior.filter(r => r.difficulty === difficulty);
    const weight = Math.min(a.length, b.length);
    if (!weight) continue;
    n += weight;
    currentRate += weight * rate(a);
    priorRate += weight * rate(b);
  }
  if (n >= 5) {
    const current = round(100 * currentRate / n), before = round(100 * priorRate / n);
    const detail = `Ở cùng độ khó, con đạt ${current}% so với ${before}% của 4 tuần trước.`;
    if (current - before >= 10) add('progress', 'Con có tiến bộ',
      `Tỉ lệ đúng ở cùng độ khó từ ${before}% lên ${current}% so với 4 tuần trước.`);
    else if (before - current >= 10) add('drop', 'Tỉ lệ giải đúng đang giảm', detail);
    else if (Math.abs(current - before) <= 3 && current < 65) add('flat', 'Tỉ lệ đúng ít thay đổi', detail);
  }

  const solved = items.filter(r => r.solved);
  const hard = items.filter(r => r.difficulty > benchmark(r, targets));
  if (hard.length >= 3) {
    const detail = `Con giải đúng ${solvedCount(hard)}/${hard.length} bài trên mức mục tiêu.`;
    if (rate(hard) < .4 && !switched) add('hard', 'Con còn gặp khó khăn với bài nâng cao', detail);
    else if (rate(hard) >= .75) add('challenge', 'Con làm tốt bài nâng cao', detail);
    else if (hard.length >= 5) add('try', 'Con đã thử ít nhất 5 bài nâng cao', detail);
  }
  const retried = solved.filter(r => r.wrong >= 2).length;
  const returned = solved.filter(r => r.returned).length;
  if (returned >= 3) add('return', 'Con quay lại giải được bài từng bỏ dở', `Con hoàn thành ${returned} bài sau khi quay lại.`);
  else if (retried >= 3) add('persist', 'Con kiên trì sửa bài', `Con giải đúng ${retried} bài sau ít nhất hai lần nộp sai mỗi bài.`);

  const days = new Set(items.map(r => r.day)).size;
  if (days >= 12 && new Set(items.map(i=>Math.floor((currentDay-Date.parse(i.day)/day)/7))).size>=3) add('regular', 'Con luyện bài trong ít nhất 12 ngày', `Con luyện ${items.length} bài trong ${days}/28 ngày.`);
  else if (prior.length >= 5 && items.length >= 1.5 * prior.length) add('more', 'Con luyện nhiều bài hơn trước',
    `Con thử ${items.length} bài, so với ${prior.length} bài trong 4 tuần trước.`);
  else if (days <= 2 && items.length >= 8) add('burst', 'Con đang luyện bài dồn vào ít ngày',
    `Con làm ${items.length} bài trong ${days} ngày. Nên chia đều các buổi luyện.`);

  const solo = solved.filter(r => r.help === 'solo').length;
  const supported = solved.filter(r => r.help === 'solution' || r.help === 'tutor').length;
  const first = solved.filter(r => !r.wrong).length;
  if (solo >= 5 && solo >= .8 * solved.length) add('solo', 'Con thường tự giải được bài',
    `Con đánh dấu tự giải ${solo}/${solved.length} bài đã hoàn thành.`);
  else if (supported >= 3 && supported > solved.length / 2) add('support', 'Con nên thử lại bài mà không xem hướng dẫn',
    `Con ghi nhận có hướng dẫn hoặc xem lời giải ở ${supported}/${solved.length} bài đúng.`);
  else if (first >= 5 && first >= .8 * items.length) add('first', 'Con thường làm đúng ngay lần nộp đầu trong kỳ',
    `Con đạt trọn điểm ngay lần nộp đầu ở ${first}/${items.length} bài.`);
  const hinted = solved.filter(r => r.help === 'hint').length;
  if (hinted >= 4 && hinted > solved.length / 2) add('hint', 'Con giải được bài sau khi có gợi ý',
    `Con đánh dấu cần gợi ý ở ${hinted}/${solved.length} bài đúng.`);
  const easy = items.filter(r => r.difficulty > 0 && r.difficulty < benchmark(r, targets));
  if (easy.length >= 8 && easy.length >= .9 * items.length && rate(easy) >= .85 && !switched)
    add('basic', 'Con có thể thử thêm bài ở mức mục tiêu',
      `Con chọn ${easy.length}/${items.length} bài dưới mức mục tiêu và giải đúng ${round(rate(easy) * 100)}% số bài này.`);

  const good = solved.length / items.length;
  const [code, title] = good >= .9 ? ['excellent', 'Con giải đúng ít nhất 90% số bài đã thử']
    : good >= .7 ? ['good', 'Con giải đúng từ 70% đến dưới 90% số bài']
    : good >= .4 ? ['practice', 'Con cần luyện thêm để giải trọn vẹn']
    : ['review', 'Con cần cùng gia sư xem lại các bài còn vướng'];
  add(code, title, `Con giải đúng ${solved.length}/${items.length} bài đã thử trong 4 tuần qua.`);
  return choices;
}

const habits=new Set(['regular','more','burst','return','persist','solo','hint']);
const actions=new Set(['switch','foundation','ready','support']);
export function insightGroup(code:string){
  return actions.has(code)?2:habits.has(code)||code==='try'?1:0;
}
export type Performance={p:number;residual:number;solved:boolean;weight:number};
export type Snapshot={theta:number;se:number;n:number};
export function performanceInsights(rows:Performance[],current:Snapshot,prior:Snapshot|undefined,behavior:Insight[]){
  if(rows.length<5)return [];
  const result:Insight[]=[];
  const add=(code:string,title:string,detail:string)=>result.push(fixedInsight(code,title,detail));
  // Stabilize inclusive cutoffs such as ten observations of exactly 0.15.
  const stable=(value:number)=>Number(value.toFixed(12));
  const average=(xs:Performance[])=>stable(xs.reduce((n,x)=>n+x.residual*x.weight,0)/xs.reduce((n,x)=>n+x.weight,0));
  const r=average(rows);
  const diff=Math.round(Math.abs(r)*100);
  const evidence='Trong '+rows.length+' bài, kết quả trung bình '+(diff===0?'sát mức dự kiến.':(r>0?'cao hơn ':'thấp hơn ')+diff+' điểm phần trăm so với dự kiến.');
  if(prior&&prior.n>=8&&prior.se>0&&prior.se<=.5){
    const change=stable(current.theta-prior.theta);
    if(change>stable(1.96*(current.se+prior.se)))
      add('gain','Con có tiến bộ rõ rệt','Sau 4 tuần, con xử lý tốt hơn các bài khi đã tính đến độ khó.');
    else if(change>=.2)
      add('rising','Con đang có dấu hiệu tiến bộ','Kết quả ước tính cao hơn 4 tuần trước. Cần thêm bài để xác nhận.');
    else if(change<=-.2&&r<0)
      add('decline','Con đang gặp khó khăn hơn trước','Kết quả giảm so với 4 tuần trước và thấp hơn dự kiến.');
    else if(Math.abs(change)<.2&&Math.abs(r)<.15)
      add('steady','Con đang duy trì phong độ','Kết quả gần với mức dự kiến và ít thay đổi sau 4 tuần.');
  }
  const hard=rows.filter(x=>x.p<=.4),easy=rows.filter(x=>x.p>=.75);
  const goodHard=hard.length>=5&&average(hard)>=.2;
  if(goodHard)add('challenge','Con có khả năng chinh phục bài khó','Con vượt mức dự kiến trung bình ít nhất 20 điểm phần trăm ở '+hard.length+' bài khó.');
  if(r>=.15)add('above','Con đang làm tốt hơn kỳ vọng',evidence);
  else if(r<=-.15)add('below','Kết quả nhóm bài này thấp hơn dự kiến',evidence);
  else if(!result.length)add('expected','Con làm bài gần mức dự kiến',evidence);
  const switched=behavior.find(c=>c.code==='switch');
  if(switched)result.push(switched);
  if(easy.length>=5&&average(easy)<=-.2)
    add('foundation','Con cần củng cố lại kiến thức nền tảng','Hãy cùng gia sư xem lại nhóm '+easy.length+' bài vừa sức có kết quả thấp hơn dự kiến.');
  const simple=rows.filter(x=>x.p>=.8);
  if(!switched&&!result.some(c=>c.code==='foundation')&&simple.length>=.8*rows.length&&simple.filter(x=>x.solved).length>=.9*simple.length)
    add('ready','Con đã sẵn sàng thử sức ở mức cao hơn','Con đã giải đúng ít nhất 90% trong '+simple.length+' bài có mức kỳ vọng cao.');
  if(hard.length>=5&&hard.length>=.3*rows.length)
    add('try','Con đang chủ động thử sức với bài khó','Con đã thử '+hard.length+'/'+rows.length+' bài khó.');
  for(const c of behavior)if(habits.has(c.code)||c.code==='support')result.push(c);
  return result;
}
