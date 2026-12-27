'use client';
import { useState } from 'react';
import { date, money } from '@/features/students/components/studentModel';
import {
  amountOk,
  fundsLimit,
  entry,
  excel,
  groups,
  headers,
  loadStatement,
  normalize,
  reminderText,
  total,
  transfer,
  type Assignment,
  type Bill,
  type Commit,
  type Receipt,
  type State,
  type Statement,
} from '../funds';
import { Confirm, Copy, Fields } from './FundsControls';
import css from './Operations.module.css';
import s from './Funds.module.css';

type Props = { data: State; commit: Commit };
function validate(t: Receipt, bills: Bill[], d: State) {
  const sum = total(t.allocations, (a) => a.amount),
    refund = t.method === 'refund';
  if (t.allocations.some(a => !bills.some(b => b.id === a.id && b.family === bills[0].family)))
    return 'Chỉ chọn hóa đơn của cùng một gia đình.';
  const credit = t.allocations.some((a) => a.amount > (bills.find((b) => b.id === a.id)?.balance || 0));
  if (!amountOk(t.amount) || !t.day || t.day > d.day) return 'Kiểm tra ngày và số tiền dương với tối đa 2 chữ số thập phân.';
  if (t.allocations.length > fundsLimit) return 'Mỗi giao dịch chỉ phân bổ tối đa ' + fundsLimit + ' hóa đơn.';
  if (t.allocations.some((a) => !amountOk(a.amount))) return 'Phân bổ số tiền dương với tối đa 2 chữ số thập phân.';
  if (!t.allocations.length || sum !== t.amount)
    return 'Chênh lệch phân bổ ' + money(t.amount - sum) + '.';
  if (refund && t.amount > Math.abs(bills[0].balance)) return 'Khoản hoàn vượt số dư.';
  if (!refund && credit && !t.allowCredit) return 'Cần xác nhận khoản thu dư.';
  if (!normalize(t.ref)) return 'Nhập mã giao dịch hoặc số phiếu.';
  if (d.refs.includes(normalize(t.ref))) return 'Mã giao dịch đã được ghi nhận.';
  return '';
}
function Split({ bills, t, update }: { bills: Bill[]; t: Receipt; update: (v: Receipt) => void }) {
  const amount = (b: Bill) => t.allocations.find((a) => a.id === b.id)?.amount || 0;
  const extra = total(bills, (b) => Math.max(0, amount(b) - b.balance));
  return (
    <>
      {bills.map((b) => (
        <div className={s.split} key={b.id}>
          <div>
            <strong>
              {b.name} · {b.room}
            </strong>
            <small>
              {b.period} · {b.code} · Còn {money(b.balance)}
            </small>
          </div>
          <div>
            <input
              className={css.input}
              type="number"
              min="0"
              step="0.01"
              aria-label={'Phân bổ ' + b.name + ' ' + b.room + ' ' + b.period + ' ' + b.code}
              value={amount(b) || ''}
              onChange={(e) => {
                const n = Number(e.target.value);
                const allocations = t.allocations.filter((a) => a.id !== b.id);
                if (n) allocations.push(entry(b, n));
                update({ ...t, allowCredit: false, allocations });
              }}
            />
            <small>
              {amount(b) > b.balance ? 'Dư ' : 'Còn lại '}
              {money(Math.abs(b.balance - amount(b)))}
            </small>
          </div>
        </div>
      ))}
      {extra > 0 && (
        <label className={s.choice}>
          <input
            type="checkbox"
            checked={!!t.allowCredit}
            onChange={(e) => update({ ...t, allowCredit: e.target.checked })}
          />
          Xác nhận giữ {money(extra)} thu dư trên hóa đơn đã chọn để xử lý hoàn tiền.
        </label>
      )}
    </>
  );
}
export function Collection({ bills: initial, outside = [], data, commit }: Props & { bills: Bill[]; outside?: Bill[] }) {
  const [added, choose] = useState<Bill[]>([]);
  const bills = [...initial, ...added];
  function include(bill: Bill, checked: boolean) {
    const delta = checked ? bill.balance : -(t.allocations.find(a => a.id === bill.id)?.amount || 0);
    const allocations = checked
      ? [...t.allocations, entry(bill, bill.balance)]
      : t.allocations.filter(a => a.id !== bill.id);
    choose(checked ? [...added, bill] : added.filter(b => b.id !== bill.id));
    set({ ...t, allocations, allowCredit: false, amount: Math.max(0, total([t.amount, delta], n => n)) });
  }
  const refund = bills[0].balance < 0;
  const due = Math.abs(total(bills, (b) => b.balance));
  const [t, set] = useState<Receipt>({
    ...transfer(data.day, due),
    method: refund ? 'refund' : 'bank',
    allocations: bills.map((b) => entry(b, Math.abs(b.balance))),
  });
  const issue = validate(t, bills, data);
  const allocated = total(t.allocations, a => a.amount);
  return (
    <>
      <strong>
        {bills[0].parent || bills[0].name} · {bills.length} hóa đơn · {refund ? 'Cần hoàn' : 'Còn nợ'}{' '}
        {money(due)}
      </strong>
      {outside.length > 0 && (
        <details className={s.outside}>
          <summary>Thêm khoản ngoài bộ lọc ({outside.length}) · {money(total(outside, b => b.balance))}</summary>
          {outside.map(b => (
            <label key={b.id} className={s.choice}>
              <input type="checkbox" checked={added.includes(b)}
                disabled={!added.includes(b) && bills.length >= fundsLimit}
                onChange={e => include(b, e.target.checked)} />
              <span>{b.name} · {b.room} · {b.period} · {money(b.balance)}<small>{b.code}</small></span>
            </label>
          ))}
        </details>
      )}
      <Fields
        day={data.day}
        t={t}
        change={(n) =>
          set({
            ...t,
            ...n,
            allowCredit: false,
            allocations: bills.length === 1 && n.amount !== t.amount ? [entry(bills[0], n.amount)] : t.allocations,
          })
        }
      />
      {refund ? (
        <p>
          {bills[0].name} · {bills[0].room} · {bills[0].period} · {bills[0].code}
          <small>Còn dư sau hoàn {money(Math.max(0, due - t.amount))}</small>
        </p>
      ) : (
        <>
          <div className={css.row}>
            <strong>Phân bổ · {money(allocated)}</strong>
            {t.amount !== allocated && allocated > 0 && (
              <button className={css.link} onClick={() => set({ ...t, amount: allocated })}>Dùng tổng đã phân bổ</button>
            )}
          </div>
          {bills.length > 1 || allocated !== t.amount ? (
            <Split bills={bills} t={t} update={set} />
          ) : (
            <>
              <p>
                {bills[0].name} · {bills[0].room} · {bills[0].period} · {bills[0].code} · Còn phải thu{' '}
                {money(Math.max(0, due - t.amount))}
              </p>
              {t.amount > due && (
                <label className={s.choice}>
                  <input
                    type="checkbox"
                    checked={!!t.allowCredit}
                    onChange={(e) => set({ ...t, allowCredit: e.target.checked })}
                  />
                  Xác nhận khoản thu dư {money(t.amount - due)} trên hóa đơn này.
                </label>
              )}
            </>
          )}
        </>
      )}
      {issue && <p className={css.caution} role="status">{issue}</p>}
      <Confirm
        key={JSON.stringify(t)}
        disabled={!!issue}
        message={
          'Tôi đã ' + (refund ? 'hoàn' : 'nhận') + ' ' + money(t.amount) + ' và kiểm tra đúng chứng từ.'
        }
        label={refund ? 'Ghi nhận hoàn tiền' : 'Ghi nhận thu tiền'}
        submit={() =>
          commit({ action: 'collect', lines: [t] }, 'Đã ghi nhận ' + money(t.amount) + ' · ' + t.ref)
        }
      />
    </>
  );
}
export function Reminders({ bills, data, commit }: Props & { bills: Bill[] }) {
  const [day, set] = useState(data.day),
    [follow, next] = useState('');
  const families = groups(bills, (b) => b.family);
  const [checked, mark] = useState<string[]>([]);
  const chosen = bills.filter((b) => checked.includes(b.family));
  return (
    <>
      <p>{families.length} gia đình · {bills.length} hóa đơn. Sao chép và gửi riêng, chỉ đánh dấu khi đã liên hệ.</p>
      {families.map((a) => (
        <div key={a[0].family} className={css.detail}>
          <strong>
            {a[0].parent || a[0].name} · {a[0].phone || 'Chưa có số điện thoại'}
          </strong>
          <details>
            <summary>{a.length} hóa đơn · {money(total(a, b => b.balance))} · Xem lời nhắc</summary>
            <p className={s.message}>{reminderText(a)}</p>
          </details>
          <div className={css.row}>
            <Copy label="Sao chép lời nhắc" text={reminderText(a)} />
            <label className={s.choice}>
              <input
                type="checkbox"
                checked={checked.includes(a[0].family)}
                onChange={(e) =>
                  mark(
                    e.target.checked ? [...checked, a[0].family] : checked.filter((x) => x !== a[0].family),
                  )
                }
              />
              Đã nhắc
            </label>
          </div>
        </div>
      ))}
      <div className={s.fields + ' ' + s.dates}>
        <label>
          Ngày nhắc
          <input type="date" value={day} max={data.day} onChange={(e) => set(e.target.value)} />
        </label>
        <label>
          Hẹn kiểm tra lại
          <input type="date" min={data.day} value={follow} onChange={(e) => next(e.target.value)} />
        </label>
      </div>
      <div className={s.confirm} data-admin-actions="">
        <strong>Đã chọn {checked.length}/{families.length} gia đình · {chosen.length} hóa đơn</strong>
        <button
          disabled={!chosen.length || chosen.length > fundsLimit || !day || day > data.day || (!!follow && follow < data.day)}
          className={css.primary}
          onClick={() =>
            commit(
              { action: 'remind', lines: chosen.map(({ id, version }) => ({ id, version })), day, follow },
              'Đã lưu lần nhắc cho ' + checked.length + ' gia đình.',
            )
          }
        >
          Lưu lịch nhắc
        </button>
      </div>
    </>
  );
}

export function ImportBank({ data, commit }: Props) {
  const [rows, set] = useState<Statement[]>([]),
    [error, warn] = useState(''),
    [busy, loading] = useState(false);
  const [tab, filter] = useState('Tất cả');
  const due = data.invoices.filter((b) => b.balance > 0);
  const family = (t: Statement) => {
    const current = due.find(b => b.id === (t.anchor || t.allocations[0]?.id));
    return { current, bills: current ? due.filter(b => b.family === current.family) : [] };
  };
  const chosen = rows.filter((x) => x.chosen);
  const selected = chosen.map((r) => ({
    day: r.day,
    ref: r.ref,
    method: r.method,
    note: r.note,
    amount: r.amount,
    allocations: r.allocations,
    allowCredit: r.allowCredit,
  }));
  const overlap = due.some(
    (b) =>
      chosen.filter((t) => t.allocations.some((a) => a.id === b.id)).length > 1 &&
      total(chosen, (t) => t.allocations.find((a) => a.id === b.id)?.amount || 0) > b.balance,
  );
  const matched = rows.filter(r => r.match).length;
  const category = (r: Statement) => r.invalid ? 'Không thể ghi' : r.match ? 'Khớp' : 'Cần ghép tay';
  const visible = (r: Statement) => tab === 'Tất cả' || (tab === 'Đã chọn' ? r.chosen : tab === category(r));
  const invalidSelection = chosen.some(t => t.invalid || validate(t, family(t).bills, data));
  return (
    <>
      <p>
        Dùng bảng đầu tiên, chỉ gồm giao dịch tiền vào. Mỗi dòng cần ngày, mã giao dịch duy nhất, số tiền và
        nội dung. Tệp được đọc trên trình duyệt.
      </p>
      <div className={css.row}>
        <input
          type="file"
          accept=".csv,.xlsx"
          aria-label="Chọn sao kê"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            e.target.value = '';
            loading(true);
            warn('');
            set([]);
            filter('Tất cả');
            try {
              set(await loadStatement(f, data));
            } catch (e) {
              warn((e as Error).message);
            } finally {
              loading(false);
            }
          }}
        />
        <button className={css.link} onClick={() => excel('mau_sao_ke', headers, []).catch(() => warn('Không tải được tệp mẫu. Vui lòng thử lại.'))}>
          Tải mẫu Excel
        </button>
      </div>
      {busy && <p>Đang đọc sao kê…</p>}
      {error && <p className={css.danger}>{error}</p>}
      {!!rows.length && (
        <>
          <div className={css.row}>
            <strong>
              {rows.length} dòng · {matched} khớp · {rows.filter((t) => t.invalid).length} không thể ghi
            </strong>
            <button className={css.btn} onClick={() => set(rows.map(t => ({ ...t, chosen: t.match || t.chosen })))}>
              Chọn các dòng khớp
            </button>
          </div>
          <div className={css.actions} role="group" aria-label="Lọc sao kê">
            {['Tất cả', 'Khớp', 'Cần ghép tay', 'Không thể ghi', 'Đã chọn'].map(name => (
              <button key={name} className={css.btn} aria-pressed={name === tab} onClick={() => filter(name)}>
                {name} ({name === 'Tất cả' ? rows.length : name === 'Đã chọn' ? chosen.length : rows.filter(r => category(r) === name).length})
              </button>
            ))}
            {chosen.length > 0 && <button className={css.link} onClick={() => {
              set(rows.map(t => ({ ...t, chosen: false })));
              filter('Tất cả');
            }}>Bỏ chọn tất cả</button>}
          </div>
          {!rows.some(visible) && <p>Không có giao dịch trong nhóm này.</p>}
          {rows.map((t, i) => {
            if (!visible(t)) return null;
            const update = (v: Statement) => {
              if (tab === 'Khớp' && !v.match) filter('Cần ghép tay');
              set(rows.map((r, j) => (i === j ? v : r)));
            };
            const { current, bills } = family(t);
            const issue = t.invalid || validate(t, bills, data);
            return (
              <div key={i} className={s.statement}>
                <div className={css.row}>
                  <label className={s.choice}>
                    <input
                      type="checkbox"
                      disabled={!!issue}
                      checked={t.chosen}
                      onChange={(e) => update({ ...t, chosen: e.target.checked })}
                    />
                    {t.ref || 'Thiếu mã'} · {date(t.day)} · {money(t.amount)}
                  </label>
                  <strong className={t.invalid ? s.late : t.match ? s.done : s.pending}>
                    {t.invalid || t.reason}
                  </strong>
                </div>
                <small>{t.description}</small>
                {!t.invalid && (
                  <>
                    <select
                      className={css.input}
                      aria-label={'Hóa đơn ' + t.ref}
                      value={current?.id || ''}
                      onChange={(e) => {
                        const b = due.find((b) => b.id === e.target.value);
                        update({
                          ...t,
                          chosen: false,
                          match: false,
                          reason: 'Ghép thủ công',
                          anchor: b?.id,
                          allowCredit: false,
                          allocations: b ? [entry(b, t.amount)] : [],
                        });
                      }}
                    >
                      <option value="">Chọn hóa đơn</option>
                      {due.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} · {b.room} · {b.period} · {money(b.balance)} · {b.code}
                        </option>
                      ))}
                    </select>
                    {current && (
                      <details open={!t.match}>
                        <summary>Phân bổ trong gia đình · {t.allocations.length} hóa đơn</summary>
                        <Split
                          bills={bills}
                          t={t}
                          update={(v) =>
                            update({ ...t, ...v, anchor: current.id, chosen: false, match: false, reason: 'Đã sửa phân bổ' })
                          }
                        />
                      </details>
                    )}
                    {issue && <small>{issue}</small>}
                  </>
                )}
              </div>
            );
          })}
          {overlap && (
            <p className={css.danger}>
              Nhiều dòng cùng phân bổ vượt công nợ. Kiểm tra và ghi riêng từng giao dịch.
            </p>
          )}
          <Confirm
            key={JSON.stringify(selected)}
            disabled={!chosen.length || overlap || invalidSelection}
            message={
              'Tôi đã kiểm tra ' +
              chosen.length +
              ' giao dịch đã nhận, tổng ' +
              money(total(chosen, (t) => t.amount)) +
              '.'
            }
            label="Ghi nhận các dòng đã chọn"
            submit={() =>
              commit(
                { action: 'collect', lines: selected },
                'Đã ghi nhận ' + chosen.length + ' giao dịch từ sao kê.',
              )
            }
          />
        </>
      )}
    </>
  );
}
