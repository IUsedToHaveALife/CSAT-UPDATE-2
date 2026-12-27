'use client';
import { useState } from 'react';
import { money } from '@/features/students/components/studentModel';
import {
  amountOk,
  entry,
  excel,
  normalize,
  readFunds,
  total,
  transfer,
  type State,
  type Salary,
  type Commit,
} from '../funds';
import { Confirm, Fields } from './FundsControls';
import css from './Operations.module.css';
import s from './Funds.module.css';

export function BankForm({ row, commit }: { row: Salary; commit: Commit }) {
  const [bank, setBank] = useState(row.bank?.bank || ''),
    [holder, setHolder] = useState(row.bank?.holder || ''),
    [account, setAccount] = useState(row.bank?.account || '');
  const unchanged = bank.trim() === row.bank?.bank && holder.trim() === row.bank.holder && account === row.bank.account;
  const payload = { action: 'bank', id: row.id, version: row.version, bank, holder, account };
  return (
    <>
      <h3>{row.name}</h3>
      {row.bank && (
        <p className={css.danger}>
          Đang dùng {row.bank.bank} · {row.bank.account} · {row.bank.holder}. Khi đổi, hãy xuất lại danh sách
          chi chưa thực hiện.
        </p>
      )}
      <div className={s.fields}>
        <label>
          Ngân hàng
          <input value={bank} maxLength={100} onChange={(e) => setBank(e.target.value)} />
        </label>
        <label>
          Số tài khoản
          <input
            type="text"
            inputMode="numeric"
            maxLength={32}
            value={account}
            onChange={(e) => setAccount(e.target.value.replace(/\s/g, ''))}
          />
        </label>
        <label>
          Chủ tài khoản
          <input value={holder} maxLength={120} onChange={(e) => setHolder(e.target.value)} />
        </label>
      </div>
      <Confirm
        key={JSON.stringify(payload)}
        disabled={unchanged || !bank.trim() || !holder.trim() || !/^\d{4,32}$/.test(account)}
        message="Tôi đã xác minh thông tin nhận lương với gia sư."
        label="Lưu tài khoản"
        submit={() => commit(payload, 'Đã lưu tài khoản của ' + row.name + '.')}
      />
    </>
  );
}

export function Pay({ salaries, data, commit }: { salaries: Salary[]; data: State; commit: Commit }) {
  const [items, set] = useState(() =>
    salaries.map((r) => ({ ...transfer(data.day, r.balance), success: false })),
  );
  const [error, warn] = useState(''),
    [busy, loading] = useState(false);
  const lines = items.flatMap((t, i) =>
    t.success ? [{ ...entry(salaries[i], t.amount), ...t, bankRevision: salaries[i].bank?.revision }] : [],
  );
  const invalid = (i: number) => {
    const r = salaries[i],
      t = items[i];
    if (t.method === 'bank' && !r.bank)
      return 'Thiếu tài khoản. Bổ sung tại Chi tiết hoặc chọn tiền mặt.';
    if (!amountOk(t.amount) || t.amount > r.balance) return 'Số tiền phải dương, tối đa 2 chữ số thập phân và không vượt lương còn lại.';
    if (!t.day || t.day > data.day) return 'Ngày thực chi không hợp lệ.';
    if (
      t.ref &&
      (data.refs.includes(normalize(t.ref)) ||
        items.some((v, j) => i !== j && normalize(t.ref) === normalize(v.ref)))
    )
      return 'Mã giao dịch trùng.';
    if (t.success && !normalize(t.ref)) return 'Nhập mã giao dịch hoặc phiếu chi.';
    return '';
  };
  const ready = items.flatMap((t, i) => (t.method === 'bank' && !t.success ? [i] : []));
  async function download() {
    loading(true);
    warn('');
    try {
      const fresh = await readFunds();
      if (
        ready.some(
          (i) => fresh.salaries.find((x) => x.id === salaries[i].id)?.version !== salaries[i].version,
        )
      )
        throw Error('Số dư hoặc tài khoản đã thay đổi. Đóng bảng và tải lại.');
      await excel(
        'danh_sach_chuyen_luong_' + data.day,
        ['Gia sư', 'Kỳ', 'Ngân hàng', 'Số tài khoản', 'Chủ tài khoản', 'Số tiền', 'Nội dung', 'Lưu ý'],
        ready.map((i) => {
          const r = salaries[i],
            b = r.bank!;
          return [
            r.name,
            r.period,
            b.bank,
            b.account,
            b.holder,
            items[i].amount,
            'Luong ' + r.name + ' ' + r.period,
            b.changed ? 'Đã đổi tài khoản' : '',
          ];
        }),
      );
    } catch (e) {
      warn((e as Error).message);
    } finally {
      loading(false);
    }
  }
  return (
    <>
      <small>Chuyển tiền bên ngoài Portal rồi đánh dấu khoản đã chi thành công.</small>
      <div className={css.row}>
        {salaries.length > 1 && <strong>
          {salaries.length} bảng lương · Dự chi {money(total(items, t => t.amount))}
          {ready.length > 0 && <small>Chờ chuyển khoản {money(total(ready, i => items[i].amount))}</small>}
        </strong>}
        <button
          className={css.btn}
          disabled={busy || !ready.length || ready.some((i) => !!invalid(i))}
          onClick={download}
        >
          Xuất danh sách chuyển khoản ({ready.length})
        </button>
      </div>
      {error && <p className={css.danger}>{error}</p>}
      {salaries.map((r, i) => {
        const t = items[i];
        const update = (v: typeof t) => set(items.map((a, j) => (i === j ? v : a)));
        return (
          <fieldset className={s.statement} key={r.id} disabled={busy}>
            <div className={css.row}>
              <strong>
                {r.name} · {r.period}
              </strong>
              <span>Còn {money(r.balance)}</span>
            </div>
            {r.bank && t.method === 'bank' && (
              <p className={r.bank.changed ? css.danger : css.notice}>
                {r.bank.changed ? 'Đã đổi tài khoản · ' : ''}
                {r.bank.bank} · {r.bank.account} · {r.bank.holder}
              </p>
            )}
            <Fields day={data.day} t={t} payout change={(v) => update({ ...v, success: false })} />
            {invalid(i) && <p className={css.problem}>{invalid(i)}</p>}
            {amountOk(t.amount) && t.amount <= r.balance && (
              <small>Sau khi ghi chi còn {money(r.balance - t.amount)}</small>
            )}
            <label className={s.choice}>
              <input
                type="checkbox"
                checked={t.success}
                onChange={(e) => update({ ...t, success: e.target.checked })}
              />
              Đã chi thành công cho {r.name}
            </label>
          </fieldset>
        );
      })}
      <Confirm
        key={JSON.stringify(lines)}
        disabled={busy || !lines.length || items.some((t, i) => t.success && !!invalid(i))}
        message={
          'Đã đối chiếu ' +
          lines.length +
          ' khoản thực chi, tổng ' +
          money(total(lines, (t) => t.amount)) +
          '.'
        }
        label="Ghi nhận thực chi"
        submit={() =>
          commit(
            { action: 'pay', lines },
            'Đã ghi ' + lines.length + ' khoản thực chi, tổng ' + money(total(lines, (t) => t.amount)) + '.',
          )
        }
      />
    </>
  );
}
