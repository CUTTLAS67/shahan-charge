/* تست منطق محاسبات — اجرا: node tests/logic.test.js */
'use strict';
const assert = require('assert');
const L = require('../logic.js');

const entries = [
  { id: 1, year: 1405, month: 9, day: 3, unit: 1, amount: 400000, type: 'deposit', desc: 'شارژ آذر' },
  { id: 2, year: 1405, month: 9, day: 5, unit: 2, amount: 400000, type: 'deposit', desc: '' },
  { id: 3, year: 1405, month: 9, day: 10, unit: 1, amount: 150000, type: 'withdraw', desc: 'قبض آب', category: 'آب' },
  { id: 4, year: 1405, month: 8, day: 2, unit: 1, amount: 400000, type: 'deposit', desc: '' }
];

// خلاصه ماهانه و موجودی
const s = L.summarize(entries, 1405, 9);
assert.strictEqual(s.deposit, 800000);
assert.strictEqual(s.withdraw, 150000);
assert.strictEqual(s.balance, 650000);
assert.strictEqual(s.paidPercent, 22);
assert.deepStrictEqual(s.unpaidUnits, [3, 4, 5, 6, 7, 8, 9]);
assert.strictEqual(L.totalBalance(entries), 1050000);

// تاریخ جلالی
assert.strictEqual(L.daysInMonth(1405, 1), 31);
assert.strictEqual(L.daysInMonth(1405, 7), 30);
assert.strictEqual(L.isValidJalaliDate(1405, 12, 30), false); // ۱۴۰۵ کبیسه نیست
assert.strictEqual(L.isValidJalaliDate(1403, 12, 30), true);  // ۱۴۰۳ کبیسه است
assert.strictEqual(L.isValidJalaliDate(1405, 13, 1), false);

// اعتبارسنجی
assert.ok(L.validateEntry({ unit: 1, type: 'withdraw', amount: 1000, year: 1405, month: 9, day: 1, desc: '' }).length > 0);
assert.ok(L.validateEntry({ unit: 1, type: 'deposit', amount: -5, year: 1405, month: 9, day: 1 }).length > 0);
assert.strictEqual(L.validateEntry({ unit: 1, type: 'deposit', amount: 400000, year: 1405, month: 9, day: 1 }).length, 0);

// پرداخت تکراری
assert.ok(L.findDuplicate(entries, { unit: 1, type: 'deposit', year: 1405, month: 9 }, null));
assert.strictEqual(L.findDuplicate(entries, { unit: 1, type: 'deposit', year: 1405, month: 9 }, 1), null);
assert.strictEqual(L.findDuplicate(entries, { unit: 3, type: 'deposit', year: 1405, month: 9 }, null), null);

// سابقه واحد
const h = L.unitHistory(entries, 1, { year: 1405, month: 9 });
assert.strictEqual(h.totalPaid, 800000);
assert.strictEqual(h.paidMonths.length, 2);
assert.strictEqual(h.unpaidMonths.length, 0);
const h3 = L.unitHistory(entries, 3, { year: 1405, month: 9 });
assert.strictEqual(h3.unpaidMonths.length, 2);

// دسته‌های هزینه و سازگاری با داده قدیمی بدون دسته
const totals = L.categoryTotals(
  [...entries, { id: 9, year: 1405, month: 9, day: 1, unit: 1, amount: 50000, type: 'withdraw', desc: 'قدیمی' }],
  1405, 9);
assert.strictEqual(totals['آب'], 150000);
assert.strictEqual(totals['سایر'], 50000);

// یادآوری پشتیبان‌گیری
const nowMs = Date.parse('2026-12-26T00:00:00Z');
assert.strictEqual(L.needsBackupReminder(null, nowMs, 5), true);
assert.strictEqual(L.needsBackupReminder('2026-12-20T00:00:00Z', nowMs, 5), false);
assert.strictEqual(L.needsBackupReminder('2026-11-01T00:00:00Z', nowMs, 5), true);
assert.strictEqual(L.needsBackupReminder(null, nowMs, 0), false);

console.log('همه تست‌ها موفق بودند ✅');
