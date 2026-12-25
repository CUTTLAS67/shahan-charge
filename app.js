/* شارژ ساختمان شاهان — نسخه بهبودیافته
   سازگاری کامل با داده‌های قبلی: کلید localStorage و قالب پشتیبان JSON بدون تغییر مانده‌اند. */
'use strict';
const L = window.ShahanLogic;
const $ = id => document.getElementById(id);
const KEY = 'shahan-charge-entries';
const EXPORT_KEY = 'shahan-charge-last-export';
const THEME_KEY = 'shahan-charge-theme';
const FA_DIGITS = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
const fa = n => String(n).replace(/\d/g, d => FA_DIGITS[d]);
const money = n => fa(Number(n || 0).toLocaleString('en-US'));
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;' }[c]));

function todayJalali() {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian',
    { year:'numeric', month:'numeric', day:'numeric' }).formatToParts(new Date());
  const get = t => Number(parts.find(p => p.type === t).value);
  return { year: get('year'), month: get('month'), day: get('day') };
}
const now = todayJalali();

let entries = load();
let receiptData = '';
let editId = null;
let selectedSummaryKey = L.monthKey(now.year, now.month);
let selectedTransactionKey = selectedSummaryKey;

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(entries)); return true; }
  catch { alert('حافظه مرورگر پر شده است. لطفاً خروجی JSON بگیرید.'); return false; }
}
function fillSelect(el, options, selected) {
  el.innerHTML = options.map(o => {
    const v = (o && typeof o === 'object') ? o.v : o;
    const t = (o && typeof o === 'object') ? o.t : o;
    return `<option value="${esc(v)}">${esc(t)}</option>`;
  }).join('');
  if (selected != null) el.value = selected;
}

/* ---------- راه‌اندازی فرم ---------- */
const PRESETS = [300000, 400000, 500000];
let presetAmount = 400000;

function initForm() {
  fillSelect($('unit'), L.UNITS.map(u => ({ v: u, t: 'واحد ' + fa(u) })));
  fillSelect($('filterUnit'), [{ v: 'all', t: 'همه واحدها' },
    ...L.UNITS.map(u => ({ v: u, t: 'واحد ' + fa(u) }))]);
  fillSelect($('historyUnit'), L.UNITS.map(u => ({ v: u, t: 'واحد ' + fa(u) })));
  fillSelect($('category'), L.CATEGORIES);
  fillSelect($('year'), Array.from({ length: 16 }, (_, i) => ({ v: 1400 + i, t: fa(1400 + i) })), now.year);
  fillSelect($('month'), L.MONTHS.map((t, i) => ({ v: i + 1, t })), now.month);
  refreshDays(now.day);

  $('amountPresets').innerHTML =
    PRESETS.map(a => `<button type="button" class="amount-btn${a === presetAmount ? ' active' : ''}" data-a="${a}">${money(a)} تومان</button>`).join('') +
    '<button type="button" class="amount-btn" data-a="custom">مبلغ دلخواه</button>';
  $('amountPresets').addEventListener('click', ev => {
    const btn = ev.target.closest('.amount-btn'); if (!btn) return;
    document.querySelectorAll('.amount-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (btn.dataset.a === 'custom') { presetAmount = 0; $('customBox').classList.add('show'); $('amount').focus(); }
    else { presetAmount = Number(btn.dataset.a); $('customBox').classList.remove('show'); }
  });

  document.querySelectorAll('input[name=type]').forEach(r =>
    r.addEventListener('change', updateTypeUI));
  $('year').addEventListener('change', () => refreshDays());
  $('month').addEventListener('change', () => refreshDays());
}
function refreshDays(selectedDay) {
  const y = Number($('year').value), m = Number($('month').value);
  const max = L.daysInMonth(y, m);
  const current = selectedDay || Math.min(Number($('day').value) || now.day, max);
  fillSelect($('day'), Array.from({ length: max }, (_, i) => ({ v: i + 1, t: fa(i + 1) })), current);
}
function currentType() { return document.querySelector('input[name=type]:checked').value; }
function updateTypeUI() {
  const isWithdraw = currentType() === 'withdraw';
  $('categoryField').hidden = !isWithdraw;
  $('descHint').textContent = isWithdraw ? '(الزامی)' : '(اختیاری)';
}
function currentAmount() {
  return presetAmount || Number($('amount').value || 0);
}
function showError(messages) {
  const box = $('formError');
  if (!messages.length) { box.hidden = true; box.textContent = ''; return; }
  box.hidden = false;
  box.innerHTML = messages.map(esc).join('<br>');
}

/* ---------- ثبت و ویرایش ---------- */
function resetForm() {
  editId = null; receiptData = '';
  $('entryForm').reset();
  $('deposit').checked = true;
  fillSelect($('year'), Array.from({ length: 16 }, (_, i) => ({ v: 1400 + i, t: fa(1400 + i) })), now.year);
  fillSelect($('month'), L.MONTHS.map((t, i) => ({ v: i + 1, t })), now.month);
  refreshDays(now.day);
  presetAmount = 400000;
  document.querySelectorAll('.amount-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.a === '400000'));
  $('customBox').classList.remove('show');
  $('receiptPreview').classList.remove('show');
  $('receiptFile').value = '';
  $('saveBtn').textContent = 'ثبت تراکنش';
  $('cancelEdit').hidden = true;
  showError([]);
  updateTypeUI();
}

$('entryForm').addEventListener('submit', ev => {
  ev.preventDefault();
  const entry = {
    id: editId || Date.now(),
    year: Number($('year').value), month: Number($('month').value), day: Number($('day').value),
    unit: Number($('unit').value), amount: currentAmount(), type: currentType(),
    desc: $('desc').value.trim(), receipt: receiptData
  };
  if (entry.type === 'withdraw') entry.category = $('category').value;

  const errors = L.validateEntry(entry);
  if (errors.length) { showError(errors); return; }
  showError([]);

  const duplicate = L.findDuplicate(entries, entry, editId);
  if (duplicate) {
    const ok = confirm(
      `هشدار پرداخت تکراری!\nواحد ${fa(entry.unit)} در ${L.MONTHS[entry.month - 1]} ${fa(entry.year)} ` +
      `قبلاً ${money(duplicate.amount)} تومان پرداخت کرده است.\nبا این حال ثبت شود؟`);
    if (!ok) return;
  }

  if (editId) {
    const i = entries.findIndex(e => String(e.id) === String(editId));
    if (i > -1) entries[i] = entry;
  } else entries.unshift(entry);

  if (save()) { render(); resetForm(); }
});
$('cancelEdit').addEventListener('click', resetForm);

/* ---------- رسید ---------- */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1100, scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = reject; img.src = reader.result;
    };
    reader.onerror = reject; reader.readAsDataURL(file);
  });
}
$('receiptBtn').addEventListener('click', () => $('receiptFile').click());
$('receiptFile').addEventListener('change', async () => {
  const file = $('receiptFile').files[0]; if (!file) return;
  try {
    receiptData = await compressImage(file);
    $('receiptThumb').src = receiptData;
    $('receiptPreview').classList.add('show');
  } catch { alert('خواندن تصویر رسید انجام نشد.'); }
});
$('clearReceipt').addEventListener('click', () => {
  receiptData = ''; $('receiptFile').value = '';
  $('receiptPreview').classList.remove('show');
});

/* ---------- نمایش ---------- */
function availableMonths() {
  const keys = new Set([L.monthKey(now.year, now.month),
    ...entries.map(e => L.monthKey(Number(e.year), Number(e.month)))]);
  return [...keys].map(k => {
    const [y, m] = k.split('-').map(Number);
    return { v: k, t: `${L.MONTHS[m - 1]} ${fa(y)}`, y, m };
  }).sort((a, b) => (b.y - a.y) || (b.m - a.m));
}
function refreshMonthSelectors() {
  const options = availableMonths();
  fillSelect($('summaryMonth'), options, selectedSummaryKey);
  fillSelect($('transactionMonth'), options, selectedTransactionKey);
  if (!$('summaryMonth').value) { selectedSummaryKey = options[0].v; $('summaryMonth').value = selectedSummaryKey; }
  if (!$('transactionMonth').value) { selectedTransactionKey = options[0].v; $('transactionMonth').value = selectedTransactionKey; }
}
function parseKey(key) { const [y, m] = key.split('-').map(Number); return { year: y, month: m }; }

function render() {
  refreshMonthSelectors();
  const { year, month } = parseKey(selectedSummaryKey);
  const s = L.summarize(entries, year, month);
  $('sumDeposit').textContent = money(s.deposit) + ' تومان';
  $('sumWithdraw').textContent = money(s.withdraw) + ' تومان';
  $('balance').textContent = money(s.balance) + ' تومان';
  $('totalBalance').textContent = money(L.totalBalance(entries)) + ' تومان';
  $('dashCount').textContent = fa(s.count);
  $('dashPaid').textContent = fa(s.paidUnits.length) + ' از ' + fa(L.UNITS.length);
  $('paidPercent').textContent = fa(s.paidPercent) + '٪';
  $('paidBar').style.width = s.paidPercent + '%';

  const totals = L.categoryTotals(entries, year, month);
  $('categoryTotals').innerHTML = L.CATEGORIES
    .map(c => `<span class="chip">${esc(c)}: <strong>${money(totals[c])}</strong> تومان</span>`).join('');

  $('unpaidBody').innerHTML = L.UNITS.map(u => {
    const paidAmount = entries
      .filter(e => e.type === 'deposit' && Number(e.unit) === u &&
        Number(e.year) === year && Number(e.month) === month)
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const paid = paidAmount > 0;
    return `<tr><td>واحد ${fa(u)}</td>
      <td><span class="badge ${paid ? 'ok' : 'no'}">${paid ? 'پرداخت شده' : 'پرداخت نشده'}</span></td>
      <td>${paid ? money(paidAmount) + ' تومان' : '—'}</td></tr>`;
  }).join('');

  drawChart();
  renderUnitHistory();
  renderEntries();
  updateBackupReminder();
}

function drawChart() {
  const canvas = $('chart');
  const data = L.lastMonths(entries, now, 6);
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 600, height = 220;
  canvas.width = width * dpr; canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);
  const max = Math.max(1, ...data.flatMap(d => [d.deposit, d.withdraw]));
  const pad = 28, chartH = height - pad - 18;
  const groupW = (width - 16) / data.length;
  const barW = Math.min(26, groupW / 3);
  const dark = document.body.classList.contains('dark');
  ctx.font = '11px Tahoma'; ctx.textAlign = 'center';
  data.forEach((d, i) => {
    // RTL: جدیدترین ماه سمت چپ نیست؛ از راست به چپ رسم می‌شود
    const cx = width - 8 - groupW * i - groupW / 2;
    const depH = d.deposit / max * chartH, witH = d.withdraw / max * chartH;
    ctx.fillStyle = '#10b981';
    ctx.fillRect(cx - barW - 2, pad + chartH - depH, barW, depH);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(cx + 2, pad + chartH - witH, barW, witH);
    ctx.fillStyle = dark ? '#cbd5e1' : '#475569';
    ctx.fillText(d.label, cx, height - 4);
  });
  ctx.strokeStyle = dark ? '#334155' : '#e5e7eb';
  ctx.beginPath(); ctx.moveTo(8, pad + chartH); ctx.lineTo(width - 8, pad + chartH); ctx.stroke();
}

function renderUnitHistory() {
  const unit = Number($('historyUnit').value || 1);
  const h = L.unitHistory(entries, unit, now);
  const rows = h.months.slice().reverse().map(m =>
    `<tr><td>${esc(m.label.replace(/\d+/g, d => fa(d)))}</td>
     <td><span class="badge ${m.paid ? 'ok' : 'no'}">${m.paid ? 'پرداخت شده' : 'بدهکار'}</span></td>
     <td>${m.paid ? money(m.amount) + ' تومان' : '—'}</td></tr>`).join('');
  $('unitHistory').innerHTML = `
    <div class="stats">
      <div class="stat"><small>مجموع پرداختی واحد ${fa(unit)}</small><strong class="green">${money(h.totalPaid)} تومان</strong></div>
      <div class="stat"><small>ماه‌های پرداخت‌شده</small><strong>${fa(h.paidMonths.length)}</strong></div>
      <div class="stat"><small>ماه‌های بدهکار</small><strong class="red">${fa(h.unpaidMonths.length)}</strong></div>
    </div>
    <div class="table-wrap" style="margin-top:12px"><table class="table">
      <thead><tr><th>ماه</th><th>وضعیت</th><th>مبلغ</th></tr></thead><tbody>${rows}</tbody>
    </table></div>`;
}

function renderEntries() {
  const { year, month } = parseKey(selectedTransactionKey);
  const query = ($('search').value || '').trim().toLowerCase();
  const filterUnit = $('filterUnit').value;
  const list = entries
    .filter(e => Number(e.year) === year && Number(e.month) === month &&
      (filterUnit === 'all' || String(e.unit) === String(filterUnit)) &&
      (!query || `${e.unit} ${e.amount} ${e.desc || ''} ${e.category || ''}`.toLowerCase().includes(query)))
    .sort((a, b) => (b.year - a.year) || (b.month - a.month) || (b.day - a.day) || (Number(b.id) - Number(a.id)));

  $('entries').innerHTML = list.length ? list.map(e => `
    <div class="entry" data-entry-id="${esc(e.id)}">
      <div class="entry-head" data-toggle="${esc(e.id)}">
        <div class="entry-main">
          <div class="entry-summary">
            <span class="tag ${e.type === 'deposit' ? 'd' : 'w'}">${e.type === 'deposit' ? 'واریز' : 'برداشت'}</span>
            <strong>واحد ${fa(e.unit)}</strong>
            <span>${fa(e.year)}/${fa(e.month)}/${fa(e.day)}</span>
            ${e.category ? `<span class="chip">${esc(e.category)}</span>` : ''}
          </div>
          <div class="entry-amount ${e.type === 'deposit' ? 'green' : 'red'}">${money(e.amount)} تومان</div>
        </div>
        <button type="button" class="entry-arrow" aria-label="باز و بسته کردن">⌄</button>
      </div>
      <div class="entry-details">
        <div>توضیحات: <strong>${esc(e.desc || 'بدون توضیح')}</strong></div>
        <div class="entry-actions">
          ${e.receipt ? `<button type="button" class="mini" data-receipt="${esc(e.id)}">📷 مشاهده رسید</button>` : ''}
          <button type="button" class="mini" data-edit="${esc(e.id)}">ویرایش</button>
          <button type="button" class="mini" data-del="${esc(e.id)}">حذف</button>
        </div>
      </div>
    </div>`).join('')
    : '<div class="empty">در این ماه تراکنشی ثبت نشده است.</div>';
}

$('entries').addEventListener('click', ev => {
  const receiptBtn = ev.target.closest('[data-receipt]');
  const delBtn = ev.target.closest('[data-del]');
  const editBtn = ev.target.closest('[data-edit]');
  if (receiptBtn) {
    const e = entries.find(x => String(x.id) === receiptBtn.dataset.receipt);
    if (e && e.receipt) { $('modalImg').src = e.receipt; $('modal').classList.add('show'); }
    return;
  }
  if (delBtn) {
    if (confirm('این تراکنش حذف شود؟')) {
      entries = entries.filter(x => String(x.id) !== delBtn.dataset.del);
      save(); render();
    }
    return;
  }
  if (editBtn) {
    const e = entries.find(x => String(x.id) === editBtn.dataset.edit);
    if (!e) return;
    editId = e.id;
    $('unit').value = e.unit;
    document.getElementById(e.type).checked = true;
    updateTypeUI();
    if (e.category) $('category').value = e.category;
    $('year').value = e.year; $('month').value = e.month; refreshDays(Number(e.day));
    $('desc').value = e.desc || '';
    receiptData = e.receipt || '';
    $('receiptPreview').classList.toggle('show', Boolean(receiptData));
    if (receiptData) $('receiptThumb').src = receiptData;
    const preset = PRESETS.includes(Number(e.amount));
    presetAmount = preset ? Number(e.amount) : 0;
    document.querySelectorAll('.amount-btn').forEach(b =>
      b.classList.toggle('active', preset ? Number(b.dataset.a) === Number(e.amount) : b.dataset.a === 'custom'));
    $('customBox').classList.toggle('show', !preset);
    if (!preset) $('amount').value = e.amount;
    $('saveBtn').textContent = 'ذخیره تغییرات';
    $('cancelEdit').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const head = ev.target.closest('[data-toggle]');
  if (head) head.closest('.entry').classList.toggle('open');
});
$('modal').addEventListener('click', () => $('modal').classList.remove('show'));
$('search').addEventListener('input', renderEntries);
$('filterUnit').addEventListener('change', renderEntries);
$('summaryMonth').addEventListener('change', () => { selectedSummaryKey = $('summaryMonth').value; render(); });
$('transactionMonth').addEventListener('change', () => { selectedTransactionKey = $('transactionMonth').value; renderEntries(); });
$('historyUnit').addEventListener('change', renderUnitHistory);
window.addEventListener('resize', drawChart);

/* ---------- پشتیبان‌گیری، خروجی و گزارش چاپی ---------- */
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
}
function exportJSON() {
  const payload = { version: 2, exportedAt: new Date().toISOString(), entries };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
    'shahan-charge-backup.json');
  localStorage.setItem(EXPORT_KEY, new Date().toISOString());
  updateBackupReminder();
}
function updateBackupReminder() {
  $('backupReminder').hidden =
    !L.needsBackupReminder(localStorage.getItem(EXPORT_KEY), Date.now(), entries.length);
}
$('exportBtn').addEventListener('click', exportJSON);
$('reminderExport').addEventListener('click', exportJSON);
$('reminderDismiss').addEventListener('click', () => { $('backupReminder').hidden = true; });

$('importBtn').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', () => {
  const file = $('importFile').files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const data = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(data)) throw new Error('ساختار فایل صحیح نیست');
      const valid = data.filter(e => e && typeof e === 'object' && 'amount' in e && 'type' in e);
      if (!confirm(`اطلاعات فعلی با ${fa(valid.length)} تراکنش پشتیبان جایگزین شود؟`)) return;
      entries = valid;
      if (save()) { render(); alert('بازیابی با موفقیت انجام شد.'); }
    } catch (err) { alert('فایل JSON معتبر نیست: ' + err.message); }
    finally { $('importFile').value = ''; }
  };
  reader.onerror = () => alert('خواندن فایل انجام نشد.');
  reader.readAsText(file);
});

$('excelBtn').addEventListener('click', () => {
  const rows = [['ردیف','سال','ماه','روز','واحد','نوع تراکنش','دسته هزینه','مبلغ (تومان)','توضیحات','رسید']];
  entries.slice()
    .sort((a, b) => (b.year - a.year) || (b.month - a.month) || (b.day - a.day))
    .forEach((e, i) => rows.push([i + 1, e.year, L.MONTHS[(Number(e.month) || 1) - 1] || e.month, e.day,
      e.unit, e.type === 'deposit' ? 'واریز' : 'برداشت', e.category || '', e.amount,
      e.desc || '', e.receipt ? 'دارد' : 'ندارد']));
  const cell = v => `<td>${esc(v ?? '')}</td>`;
  const table = rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('');
  const html = `<html><head><meta charset="UTF-8"><style>
    body{font-family:Tahoma,Arial;direction:rtl}table{border-collapse:collapse}
    td{border:1px solid #bbb;padding:7px}</style></head><body><table>${table}</table></body></html>`;
  downloadBlob(new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' }),
    'shahan-charge-report.xls');
});

$('printBtn').addEventListener('click', () => {
  const { year, month } = parseKey(selectedSummaryKey);
  const s = L.summarize(entries, year, month);
  const totals = L.categoryTotals(entries, year, month);
  const monthEntries = entries
    .filter(e => Number(e.year) === year && Number(e.month) === month)
    .sort((a, b) => (a.day - b.day) || (Number(a.id) - Number(b.id)));
  const unitRows = L.UNITS.map(u => {
    const paid = monthEntries
      .filter(e => e.type === 'deposit' && Number(e.unit) === u)
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    return `<tr><td>واحد ${fa(u)}</td><td>${paid ? 'پرداخت شده' : 'پرداخت نشده'}</td>
      <td>${paid ? money(paid) : '—'}</td></tr>`;
  }).join('');
  const entryRows = monthEntries.map((e, i) =>
    `<tr><td>${fa(i + 1)}</td><td>${fa(e.year)}/${fa(e.month)}/${fa(e.day)}</td>
     <td>واحد ${fa(e.unit)}</td><td>${e.type === 'deposit' ? 'واریز' : 'برداشت'}</td>
     <td>${esc(e.category || '—')}</td><td>${money(e.amount)}</td><td>${esc(e.desc || '')}</td></tr>`).join('');
  const categoryRows = L.CATEGORIES
    .map(c => `<tr><td>${esc(c)}</td><td>${money(totals[c])}</td></tr>`).join('');

  $('printReport').innerHTML = `
    <h1>گزارش شارژ ساختمان شاهان</h1>
    <p style="text-align:center">${L.MONTHS[month - 1]} ${fa(year)}</p>
    <table><tr><th>مجموع واریز (تومان)</th><th>مجموع برداشت (تومان)</th>
      <th>موجودی ماه (تومان)</th><th>موجودی کل صندوق (تومان)</th><th>درصد پرداخت واحدها</th></tr>
      <tr><td>${money(s.deposit)}</td><td>${money(s.withdraw)}</td><td>${money(s.balance)}</td>
      <td>${money(L.totalBalance(entries))}</td><td>${fa(s.paidPercent)}٪</td></tr></table>
    <h2>وضعیت پرداخت واحدها</h2>
    <table><tr><th>واحد</th><th>وضعیت</th><th>مبلغ پرداختی (تومان)</th></tr>${unitRows}</table>
    <h2>هزینه‌ها به تفکیک دسته</h2>
    <table><tr><th>دسته</th><th>مبلغ (تومان)</th></tr>${categoryRows}</table>
    <h2>تراکنش‌های ماه</h2>
    <table><tr><th>ردیف</th><th>تاریخ</th><th>واحد</th><th>نوع</th><th>دسته</th>
      <th>مبلغ (تومان)</th><th>توضیحات</th></tr>${entryRows || '<tr><td colspan="7">تراکنشی ثبت نشده است.</td></tr>'}</table>
    <p class="foot">تهیه‌شده با اپلیکیشن شارژ ساختمان شاهان</p>`;
  window.print();
});

/* ---------- حالت تیره و راه‌اندازی ---------- */
function applyTheme(dark) {
  document.body.classList.toggle('dark', dark);
  $('themeToggle').textContent = dark ? '☀️ حالت روشن' : '🌙 حالت تیره';
  localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
}
$('themeToggle').addEventListener('click', () =>
  { applyTheme(!document.body.classList.contains('dark')); drawChart(); });

initForm();
updateTypeUI();
applyTheme(localStorage.getItem(THEME_KEY) === 'dark');
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
