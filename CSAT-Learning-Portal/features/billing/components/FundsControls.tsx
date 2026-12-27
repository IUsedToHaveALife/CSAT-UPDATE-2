'use client';
import { useState } from 'react';
import { ClipboardCopy } from 'lucide-react';
import type { Transfer } from '../funds';
import css from './Operations.module.css';
import s from './Funds.module.css';

export function Copy({ label, text }: { label: string; text: string }) {
  const [msg, set] = useState('');
  return (
    <div>
      <button
        className={css.btn}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            set('Đã sao chép');
          } catch {
            set('Hãy chọn và sao chép nội dung bên dưới.');
          }
        }}
      >
        <ClipboardCopy size={14} />
        {label}
      </button>
      {msg && <small role="status">{msg}</small>}
      {msg.startsWith('Hãy') && <textarea className={css.input} readOnly value={text} />}
    </div>
  );
}
export function Fields({
  t,
  day,
  change,
  payout = false,
}: {
  t: Transfer;
  day: string;
  change: (t: Transfer) => void;
  payout?: boolean;
}) {
  const refund = t.method === 'refund';
  return (
    <div className={s.fields + ' ' + s.transfer}>
      <label>
        Số tiền {payout ? 'đã chi' : refund ? 'đã hoàn' : 'đã nhận'} (đ)
        <input
          type="number"
          step="0.01"
          min="0.01"
          value={t.amount || ''}
          onChange={(e) => change({ ...t, amount: Number(e.target.value) })}
        />
      </label>
      <label>
        Ngày {payout ? 'thực chi' : refund ? 'hoàn tiền' : 'nhận tiền'}
        <input type="date" max={day} value={t.day} onChange={(e) => change({ ...t, day: e.target.value })} />
      </label>
      {!refund && (
        <label>
          Hình thức
          <select
            value={t.method}
            onChange={(e) => change({ ...t, method: e.target.value as Transfer['method'] })}
          >
            <option value="bank">Chuyển khoản</option>
            <option value="cash">Tiền mặt</option>
          </select>
        </label>
      )}
      <label>
        Mã giao dịch
        <input
          aria-label="Mã giao dịch hoặc số phiếu"
          placeholder="Hoặc số phiếu"
          maxLength={200}
          value={t.ref}
          onChange={(e) => change({ ...t, ref: e.target.value })}
        />
      </label>
      <details className={s.note}>
        <summary>{t.note ? 'Ghi chú · ' + t.note : 'Thêm ghi chú'}</summary>
        <input aria-label="Ghi chú" maxLength={160} value={t.note} placeholder="Không bắt buộc"
          onChange={e => change({ ...t, note: e.target.value })} />
      </details>
    </div>
  );
}
export function Confirm({
  message,
  label,
  disabled,
  submit,
}: {
  message: string;
  label: string;
  disabled: boolean;
  submit: () => void;
}) {
  const [ok, set] = useState(false);
  return (
    <div className={s.confirm} data-admin-actions="">
      <label className={s.choice}>
        <input type="checkbox" disabled={disabled} checked={ok} onChange={(e) => set(e.target.checked)} />
        {message}
      </label>
      <button disabled={disabled || !ok} className={css.primary} onClick={submit}>
        {label}
      </button>
    </div>
  );
}
