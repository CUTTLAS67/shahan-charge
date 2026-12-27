/* شارژ ساختمان شاهان — نسخه بهبودیافته
   سازگاری کامل با داده‌های قبلی: کلید localStorage و قالب پشتیبان JSON بدون تغییر مانده‌اند. */
'use strict';
const L = window.ShahanLogic;
const $ = id => document.getElementById(id);
const KEY = 'shahan-charge-entries';
const EXPORT_KEY = 'shahan-charge-last-export';
const THEME_KEY = 'shahan-charge-theme';
const LITE_KEY = 'shahan-charge-lite';
/* حالت سبک: روی گوشی‌های قدیمی/رم پایین انیمیشن‌ها حذف می‌شوند */
const isLite = () => document.documentElement.classList.contains('lite');
const reducedMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
let editId = null;
let selectedSummaryKey = L.monthKey(now.year, now.month);
let selectedTransactionKey = selectedSummaryKey;

function normalizeEntry(entry) {
  if (!entry || typeof entry !== 'object') return entry;
  const { receipt, ...rest } = entry;
  return rest;
}
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(data)) return [];
    const normalized = data.map(normalizeEntry);
    if (data.some(e => e && typeof e === 'object' && 'receipt' in e)) {
      try { localStorage.setItem(KEY, JSON.stringify(normalized)); } catch {}
    }
    return normalized;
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
const DEPOSIT_AMOUNT = 400000;
let selectedDepositAmount = DEPOSIT_AMOUNT;

function initForm() {
  fillSelect($('unit'), L.UNITS.map(u => ({ v: u, t: 'واحد ' + fa(u) })));
  fillSelect($('filterUnit'), [{ v: 'all', t: 'همه واحدها' },
    ...L.UNITS.map(u => ({ v: u, t: 'واحد ' + fa(u) }))]);
  fillSelect($('historyUnit'), L.UNITS.map(u => ({ v: u, t: 'واحد ' + fa(u) })));
  fillSelect($('category'), L.CATEGORIES);
  fillSelect($('year'), Array.from({ length: 16 }, (_, i) => ({ v: 1400 + i, t: fa(1400 + i) })), now.year);
  fillSelect($('month'), L.MONTHS.map((t, i) => ({ v: i + 1, t })), now.month);
  refreshDays(now.day);

  $('amountPresets').addEventListener('click', ev => {
    const btn = ev.target.closest('.amount-btn'); if (!btn) return;
    selectedDepositAmount = DEPOSIT_AMOUNT;
    renderAmountUI();
  });
  renderAmountUI();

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
function renderAmountUI() {
  const isWithdraw = currentType() === 'withdraw';
  if (isWithdraw) {
    $('amountPresets').innerHTML = '';
    $('customBox').classList.add('show');
    return;
  }
  const isStandard = selectedDepositAmount === DEPOSIT_AMOUNT;
  $('amountPresets').innerHTML =
    `<button type="button" class="amount-btn${isStandard ? ' active' : ''}" data-a="${DEPOSIT_AMOUNT}">${money(DEPOSIT_AMOUNT)} تومان</button>` +
    (isStandard ? '' :
      `<span class="amount-note">مبلغ ثبت‌شده قبلی: ${money(selectedDepositAmount)} تومان</span>`);
  $('customBox').classList.remove('show');
}
function updateTypeUI() {
  const isWithdraw = currentType() === 'withdraw';
  $('categoryField').hidden = !isWithdraw;
  $('descHint').textContent = isWithdraw ? '(الزامی)' : '(اختیاری)';
  renderAmountUI();
}
function currentAmount() {
  return currentType() === 'withdraw'
    ? Number($('amount').value || 0)
    : selectedDepositAmount;
}
function showError(messages) {
  const box = $('formError');
  if (!messages.length) { box.hidden = true; box.textContent = ''; return; }
  box.hidden = false;
  box.innerHTML = messages.map(esc).join('<br>');
}

/* ---------- ثبت و ویرایش ---------- */
function resetForm() {
  editId = null;
  $('entryForm').reset();
  $('deposit').checked = true;
  fillSelect($('year'), Array.from({ length: 16 }, (_, i) => ({ v: 1400 + i, t: fa(1400 + i) })), now.year);
  fillSelect($('month'), L.MONTHS.map((t, i) => ({ v: i + 1, t })), now.month);
  refreshDays(now.day);
  selectedDepositAmount = DEPOSIT_AMOUNT;
  $('amount').value = '';
  renderAmountUI();
  $('saveBtn').textContent = '✨ ثبت تراکنش';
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
    desc: $('desc').value.trim()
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

  const wasEdit = !!editId;
  if (save()) { render(); resetForm(); showToast(wasEdit ? '✅ تغییرات ذخیره شد' : '✅ تراکنش ثبت شد'); }
});
$('cancelEdit').addEventListener('click', resetForm);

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

/* شمارش متحرک اعداد داشبورد */
function countUp(el, value, format) {
  const from = Number(el._shownValue || 0);
  el._shownValue = value;
  if (from === value || !window.requestAnimationFrame || isLite() || reducedMotion()) {
    el.textContent = format(value); return;
  }
  const start = performance.now(), duration = 450;
  cancelAnimationFrame(el._countAnim);
  const step = t => {
    const p = Math.min(1, (t - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = format(Math.round(from + (value - from) * eased));
    if (p < 1) el._countAnim = requestAnimationFrame(step);
  };
  el._countAnim = requestAnimationFrame(step);
}
const moneyFmt = v => money(v) + ' تومان';

let toastTimer = null;
function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  requestAnimationFrame(() => toast.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => { toast.hidden = true; }, 320);
  }, 2600);
}

function render() {
  refreshMonthSelectors();
  const { year, month } = parseKey(selectedSummaryKey);
  const s = L.summarize(entries, year, month);
  countUp($('sumDeposit'), s.deposit, moneyFmt);
  countUp($('sumWithdraw'), s.withdraw, moneyFmt);
  countUp($('balance'), s.balance, moneyFmt);
  countUp($('totalBalance'), L.totalBalance(entries), moneyFmt);
  countUp($('dashCount'), s.count, v => fa(v));
  countUp($('dashPaid'), s.paidUnits.length, v => fa(v) + ' از ' + fa(L.UNITS.length));
  countUp($('paidPercent'), s.paidPercent, v => fa(v) + '٪');
  $('paidBar').style.transform = 'scaleX(' + (s.paidPercent / 100) + ')';

  const totals = L.categoryTotals(entries, year, month);
  $('categoryTotals').innerHTML = L.CATEGORIES
    .map(c => `<span class="chip">${esc(c)}: <strong>${money(totals[c])}</strong> تومان</span>`).join('');

  $('unitCards').innerHTML = L.UNITS.map(u => {
    const paidAmount = entries
      .filter(e => e.type === 'deposit' && Number(e.unit) === u &&
        Number(e.year) === year && Number(e.month) === month)
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const paid = paidAmount > 0;
    return `<div class="unit-card ${paid ? 'paid' : 'unpaid'}">
      <div class="unit-num">${fa(u)}</div>
      <div class="unit-name">واحد ${fa(u)}</div>
      <span class="badge ${paid ? 'ok' : 'no'}">${paid ? '✅ پرداخت شده' : '⏳ پرداخت نشده'}</span>
      <div class="unit-amount">${paid ? money(paidAmount) + ' تومان' : '—'}</div>
    </div>`;
  }).join('');

  drawChart();
  renderUnitHistory();
  renderEntries();
}

function drawChart(animate = true) {
  const canvas = $('chart');
  const { year, month } = parseKey(selectedSummaryKey);
  const summary = L.summarize(entries, year, month);
  const slices = [
    { label: 'واریز', value: summary.deposit,
      colors: ['#22d3ee', '#10b981', '#84cc16'], side: '#047857' },
    { label: 'برداشت', value: summary.withdraw,
      colors: ['#fb7185', '#f97316', '#facc15'], side: '#be123c' }
  ];
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  /* سقف وضوح بوم برای گوشی‌های ضعیف: رندر ارزان‌تر، ظاهر تقریباً همان */
  const dpr = Math.min(window.devicePixelRatio || 1, isLite() ? 1 : 1.5);
  const width = canvas.clientWidth || 600, height = 260;
  drawChart._width = width;
  canvas.width = width * dpr; canvas.height = height * dpr;
  canvas.style.height = height + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const dark = document.body.classList.contains('dark');
  const cx = width / 2, cy = 112;
  const rx = Math.max(72, Math.min(175, width * 0.31));
  const ry = rx * 0.58;
  const depth = 24;
  const drawFrame = progress => {
  const frameDepth = Math.round(depth * progress);

  // سایه نرم زیر نمودار با گرادیان (بدون فیلتر بلور گران)
  ctx.save();
  ctx.translate(cx, cy + ry + frameDepth + 14);
  ctx.scale(1, 15 / (rx * 0.92));
  const shadowGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 0.92);
  shadowGrad.addColorStop(0, dark ? 'rgba(0,0,0,.38)' : 'rgba(15,23,42,.18)');
  shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.92, 0, Math.PI * 2);
  ctx.fillStyle = shadowGrad;
  ctx.fill();
  ctx.restore();

  if (!total) {
    for (let y = frameDepth; y >= 0; y -= 4) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = y ? (dark ? '#334155' : '#cbd5e1') : (dark ? '#475569' : '#e2e8f0');
      ctx.fill();
    }
    ctx.fillStyle = dark ? '#cbd5e1' : '#64748b';
    ctx.font = '700 13px Tahoma';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('در این ماه واریز یا برداشتی ثبت نشده است', cx, cy);
    return;
  }

  let angle = -Math.PI / 2;
  const geometry = slices.map(slice => {
    const sweep = slice.value / total * Math.PI * 2 * progress;
    const item = { ...slice, start: angle, end: angle + sweep, sweep };
    angle += sweep;
    return item;
  }).filter(slice => slice.value > 0);

  const slicePath = (slice, centerY) => {
    ctx.beginPath();
    ctx.moveTo(cx, centerY);
    ctx.ellipse(cx, centerY, rx, ry, 0, slice.start, slice.end);
    ctx.closePath();
  };

  // بدنه سه‌بعدی: دیواره کناری هر برش با یک مسیر (به‌جای ۲۴ لایه روی هم)
  const sidePath = slice => {
    const sx = cx + Math.cos(slice.start) * rx, sy = cy + Math.sin(slice.start) * ry;
    const ex = cx + Math.cos(slice.end) * rx, ey = cy + Math.sin(slice.end) * ry;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.ellipse(cx, cy, rx, ry, 0, slice.start, slice.end);
    ctx.lineTo(ex, ey + frameDepth);
    ctx.ellipse(cx, cy + frameDepth, rx, ry, 0, slice.end, slice.start, true);
    ctx.closePath();
  };
  if (frameDepth > 0) {
    geometry.forEach(slice => {
      sidePath(slice);
      ctx.fillStyle = slice.side;
      ctx.fill();
    });
  }

  // سطح اصلی با گرادیان‌های شاداب
  geometry.forEach(slice => {
    const gradient = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    gradient.addColorStop(0, slice.colors[0]);
    gradient.addColorStop(0.55, slice.colors[1]);
    gradient.addColorStop(1, slice.colors[2]);
    slicePath(slice, cy);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = dark ? '#0f172a' : '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });

  // برق ملایم روی سطح برای حس حجم (در حالت سبک حذف می‌شود)
  if (!isLite()) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  const shine = ctx.createRadialGradient(cx - rx * .35, cy - ry * .55, 5,
    cx - rx * .2, cy - ry * .25, rx * 1.15);
  shine.addColorStop(0, 'rgba(255,255,255,.42)');
  shine.addColorStop(0.45, 'rgba(255,255,255,.10)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  ctx.restore();
  }

  // برچسب درصد و مبلغ هر بخش
  ctx.globalAlpha = progress;
  ctx.font = '800 12px Tahoma';
  ctx.textBaseline = 'middle';
  geometry.forEach(slice => {
    const mid = (slice.start + slice.end) / 2;
    const edgeX = cx + Math.cos(mid) * rx;
    const edgeY = cy + Math.sin(mid) * ry;
    const labelX = Math.max(58, Math.min(width - 58, cx + Math.cos(mid) * (rx + 42)));
    const labelY = Math.max(22, Math.min(height - 28, cy + Math.sin(mid) * (ry + 42)));
    ctx.beginPath();
    ctx.moveTo(edgeX, edgeY);
    ctx.lineTo(labelX, labelY);
    ctx.strokeStyle = slice.colors[1];
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(edgeX, edgeY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = slice.colors[1];
    ctx.fill();
    ctx.fillStyle = dark ? '#e2e8f0' : '#334155';
    ctx.textAlign = 'center';
    const percent = Math.round(slice.value / total * 100);
    ctx.fillText(`${slice.label} ${fa(percent)}٪`, labelX, labelY - 8);
    ctx.font = '11px Tahoma';
    ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
    ctx.fillText(`${money(slice.value)} تومان`, labelX, labelY + 9);
    ctx.font = '800 12px Tahoma';
  });
  ctx.globalAlpha = 1;
  };
  cancelAnimationFrame(drawChart._anim);
  if (animate && total && window.requestAnimationFrame && !isLite() && !reducedMotion()) {
    const start = performance.now(), duration = 450;
    const step = t => {
      const p = Math.min(1, (t - start) / duration);
      drawFrame(1 - Math.pow(1 - p, 3));
      if (p < 1) drawChart._anim = requestAnimationFrame(step);
    };
    drawChart._anim = requestAnimationFrame(step);
  } else drawFrame(1);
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
          <button type="button" class="mini" data-edit="${esc(e.id)}">ویرایش</button>
          <button type="button" class="mini" data-del="${esc(e.id)}">حذف</button>
        </div>
      </div>
    </div>`).join('')
    : '<div class="empty">در این ماه تراکنشی ثبت نشده است.</div>';
}

$('entries').addEventListener('click', ev => {
  const delBtn = ev.target.closest('[data-del]');
  const editBtn = ev.target.closest('[data-edit]');
  if (delBtn) {
    if (confirm('این تراکنش حذف شود؟')) {
      entries = entries.filter(x => String(x.id) !== delBtn.dataset.del);
      save(); render(); showToast('🗑️ تراکنش حذف شد');
    }
    return;
  }
  if (editBtn) {
    const e = entries.find(x => String(x.id) === editBtn.dataset.edit);
    if (!e) return;
    editId = e.id;
    $('unit').value = e.unit;
    document.getElementById(e.type).checked = true;
    selectedDepositAmount = Number(e.amount) || DEPOSIT_AMOUNT;
    $('amount').value = e.amount;
    updateTypeUI();
    if (e.category) $('category').value = e.category;
    $('year').value = e.year; $('month').value = e.month; refreshDays(Number(e.day));
    $('desc').value = e.desc || '';
    $('saveBtn').textContent = '💾 ذخیره تغییرات';
    $('cancelEdit').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const head = ev.target.closest('[data-toggle]');
  if (head) head.closest('.entry').classList.toggle('open');
});
$('search').addEventListener('input', renderEntries);
$('filterUnit').addEventListener('change', renderEntries);
$('summaryMonth').addEventListener('change', () => { selectedSummaryKey = $('summaryMonth').value; render(); });
$('transactionMonth').addEventListener('change', () => { selectedTransactionKey = $('transactionMonth').value; renderEntries(); });
$('historyUnit').addEventListener('change', renderUnitHistory);
/* فقط وقتی عرض واقعاً عوض شد نمودار را دوباره بکش (اسکرول موبایل resize می‌فرستد) */
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (($('chart').clientWidth || 0) !== drawChart._width) drawChart(false);
  }, 160);
});

/* ---------- پشتیبان‌گیری و خروجی ---------- */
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
}
$('exportBtn').addEventListener('click', exportJSON);

$('importBtn').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', () => {
  const file = $('importFile').files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const data = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(data)) throw new Error('ساختار فایل صحیح نیست');
      const valid = data
        .filter(e => e && typeof e === 'object' && 'amount' in e && 'type' in e)
        .map(normalizeEntry);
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
  const rows = [['ردیف','سال','ماه','روز','واحد','نوع تراکنش','دسته هزینه','مبلغ (تومان)','توضیحات']];
  entries.slice()
    .sort((a, b) => (b.year - a.year) || (b.month - a.month) || (b.day - a.day))
    .forEach((e, i) => rows.push([i + 1, e.year, L.MONTHS[(Number(e.month) || 1) - 1] || e.month, e.day,
      e.unit, e.type === 'deposit' ? 'واریز' : 'برداشت', e.category || '', e.amount,
      e.desc || '']));
  const cell = v => `<td>${esc(v ?? '')}</td>`;
  const table = rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('');
  const html = `<html><head><meta charset="UTF-8"><style>
    body{font-family:Tahoma,Arial;direction:rtl}table{border-collapse:collapse}
    td{border:1px solid #bbb;padding:7px}</style></head><body><table>${table}</table></body></html>`;
  downloadBlob(new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' }),
    'shahan-charge-report.xls');
});

/* ---------- حالت تیره و راه‌اندازی ---------- */
function applyTheme(dark) {
  document.body.classList.toggle('dark', dark);
  $('themeToggle').textContent = dark ? '☀️ حالت روشن' : '🌙 حالت تیره';
  localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
}
$('themeToggle').addEventListener('click', () =>
  { applyTheme(!document.body.classList.contains('dark')); drawChart(false); });

/* ---------- حالت سبک ---------- */
function applyLite(on, savePref) {
  document.documentElement.classList.toggle('lite', on);
  const btn = $('liteToggle');
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.textContent = on ? '⚡ حالت سبک: روشن' : '⚡ حالت سبک';
  if (savePref) {
    try { localStorage.setItem(LITE_KEY, on ? '1' : '0'); } catch {}
  }
}
$('liteToggle').addEventListener('click', () => {
  applyLite(!isLite(), true);
  render();
});

initForm();
updateTypeUI();
applyTheme(localStorage.getItem(THEME_KEY) === 'dark');
applyLite(isLite(), false);
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
