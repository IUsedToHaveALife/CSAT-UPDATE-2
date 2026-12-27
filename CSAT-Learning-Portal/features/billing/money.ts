// The ledger stores numeric(14,2). Check precision before sending a value to SQL.
export const validMoney = (n: number) =>
  Number.isFinite(n) && n >= 0 && n < 1e12 && Math.round(n * 100) / 100 === n;
export const amountOk = (n: number) => n > 0 && validMoney(n);
export const fundsLimit = 200;
