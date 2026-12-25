/* منطق خالص محاسبات شارژ ساختمان شاهان — قابل استفاده در مرورگر و Node */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ShahanLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  const UNITS = [1,2,3,4,5,6,7,8,9];
  const CATEGORIES = ['آب','برق','نظافت','تعمیرات','سایر'];
  const MAX_AMOUNT = 1000000000;

  function daysInMonth(year, month) {
    if (month <= 6) return 31;
    if (month <= 11) return 30;
    return (year % 4 === 3) ? 30 : 29; // تقریب کبیسه جلالی
  }
  function isValidJalaliDate(year, month, day) {
    return Number.isInteger(year) && year >= 1300 && year <= 1500 &&
      Number.isInteger(month) && month >= 1 && month <= 12 &&
      Number.isInteger(day) && day >= 1 && day <= daysInMonth(year, month);
  }
  function monthKey(year, month) { return year + '-' + month; }
  function compareMonth(a, b) { return (a.year - b.year) || (a.month - b.month); }
  function nextMonth(m) { return m.month === 12 ? { year: m.year + 1, month: 1 } : { year: m.year, month: m.month + 1 }; }
  function monthRange(from, to) {
    const out = []; let cur = { year: from.year, month: from.month }; let guard = 0;
    while (compareMonth(cur, to) <= 0 && guard++ < 600) { out.push({ ...cur }); cur = nextMonth(cur); }
    return out;
  }
  function validateEntry(e) {
    const errors = [];
    if (!UNITS.includes(Number(e.unit))) errors.push('واحد معتبر انتخاب کنید.');
    if (!['deposit', 'withdraw'].includes(e.type)) errors.push('نوع تراکنش معتبر نیست.');
    const amount = Number(e.amount);
    if (!Number.isFinite(amount) || amount <= 0) errors.push('مبلغ باید بزرگ‌تر از صفر باشد.');
    if (amount > MAX_AMOUNT) errors.push('مبلغ بیش از حد مجاز است.');
    if (!isValidJalaliDate(Number(e.year), Number(e.month), Number(e.day))) errors.push('تاریخ معتبر نیست.');
    if (e.type === 'withdraw' && !String(e.desc || '').trim()) errors.push('برای برداشت، توضیحات الزامی است.');
    if (e.type === 'withdraw' && e.category && !CATEGORIES.includes(e.category)) errors.push('دسته هزینه معتبر نیست.');
    return errors;
  }
  function findDuplicate(entries, candidate, excludeId) {
    if (candidate.type !== 'deposit') return null;
    return entries.find(e => e.type === 'deposit' && Number(e.unit) === Number(candidate.unit) &&
      Number(e.year) === Number(candidate.year) && Number(e.month) === Number(candidate.month) &&
      String(e.id) !== String(excludeId)) || null;
  }
  function summarize(entries, year, month) {
    let deposit = 0, withdraw = 0, count = 0;
    const paidUnits = new Set();
    for (const e of entries) {
      if (Number(e.year) !== year || Number(e.month) !== month) continue;
      count++;
      if (e.type === 'deposit') { deposit += Number(e.amount) || 0; paidUnits.add(Number(e.unit)); }
      else withdraw += Number(e.amount) || 0;
    }
    return { deposit, withdraw, balance: deposit - withdraw, count,
      paidUnits: [...paidUnits].sort((a,b)=>a-b),
      unpaidUnits: UNITS.filter(u => !paidUnits.has(u)),
      paidPercent: Math.round(paidUnits.size / UNITS.length * 100) };
  }
  function totalBalance(entries) {
    return entries.reduce((s, e) => s + (e.type === 'deposit' ? 1 : -1) * (Number(e.amount) || 0), 0);
  }
  function lastMonths(entries, end, n) {
    const months = []; let cur = { year: end.year, month: end.month };
    for (let i = 0; i < n; i++) { months.unshift({ ...cur }); cur = cur.month === 1 ? { year: cur.year - 1, month: 12 } : { year: cur.year, month: cur.month - 1 }; }
    return months.map(m => ({ ...m, label: MONTHS[m.month - 1], ...summarize(entries, m.year, m.month) }));
  }
  function unitHistory(entries, unit, current) {
    const mine = entries.filter(e => Number(e.unit) === Number(unit));
    const deposits = mine.filter(e => e.type === 'deposit');
    const totalPaid = deposits.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    let first = current;
    for (const e of entries) { const m = { year: Number(e.year), month: Number(e.month) }; if (compareMonth(m, first) < 0) first = m; }
    const paidKeys = new Set(deposits.map(e => monthKey(Number(e.year), Number(e.month))));
    const months = monthRange(first, current).map(m => ({ ...m, label: MONTHS[m.month - 1] + ' ' + m.year,
      paid: paidKeys.has(monthKey(m.year, m.month)),
      amount: deposits.filter(e => Number(e.year) === m.year && Number(e.month) === m.month)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0) }));
    return { totalPaid, months, paidMonths: months.filter(m => m.paid), unpaidMonths: months.filter(m => !m.paid),
      entries: mine.slice().sort((a,b) => (b.year-a.year)||(b.month-a.month)||(b.day-a.day)) };
  }
  function categoryTotals(entries, year, month) {
    const totals = {}; CATEGORIES.forEach(c => totals[c] = 0);
    for (const e of entries) {
      if (e.type !== 'withdraw' || Number(e.year) !== year || Number(e.month) !== month) continue;
      const c = CATEGORIES.includes(e.category) ? e.category : 'سایر';
      totals[c] += Number(e.amount) || 0;
    }
    return totals;
  }
  function needsBackupReminder(lastExportISO, nowMs, entryCount) {
    if (!entryCount) return false;
    if (!lastExportISO) return true;
    const t = Date.parse(lastExportISO);
    if (Number.isNaN(t)) return true;
    return (nowMs - t) > 30 * 24 * 60 * 60 * 1000;
  }
  return { MONTHS, UNITS, CATEGORIES, MAX_AMOUNT, daysInMonth, isValidJalaliDate, monthKey,
    validateEntry, findDuplicate, summarize, totalBalance, lastMonths, unitHistory, categoryTotals, needsBackupReminder };
});
