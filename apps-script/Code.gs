/**
 * «Финансы» (iPhone-версия) — связь приложения с вашей Google Таблицей.
 * 1. Создайте пустую Google Таблицу, откройте «Расширения → Apps Script», удалите всё и вставьте этот код, сохраните.
 * 2. «Начать развёртывание → Новое развёртывание → Веб-приложение»: «Запуск от имени: Я», «Доступ: Все» → «Развернуть»,
 *    разрешите доступ к своему аккаунту.
 * 3. Скопируйте адрес веб-приложения (…/exec) в приложение «Финансы»: Настройки → Google Таблица.
 * Листы «Операции», «Категории» и «Входящие» (оплаты Apple Pay) скрипт создаёт сам.
 * Версия 1.4: покупка из копилки — отдельный тип «Из копилки», второй раз в расход не входит. Обновлять не обязательно.
 * Версия 1.3: общая таблица на 2–3 человек (колонка «Автор»), письмо с итогами всем участникам. После замены кода:
 *    «Управление развёртываниями → ✏️ → Новая версия → Развернуть» (адрес не меняется).
 */
const SHEET = 'Операции';
const CATS = 'Категории';
const FOLDER = 'Чеки — Финансы';
const INBOX = 'Входящие';
const INHEAD = ['ID','Время','Сумма','Продавец','Карта','Забрано','Кто'];
const HEAD = ['ID','Дата','Контур','Тип','Категория','Описание','Сумма','Месяц','Оплата','Чек','Чек сохранён','Номер счёта','Оплачено','Поездка','Автор'];

function doGet(e) {
  if (e && e.parameter && e.parameter.op === 'pay') return out_(Object.assign({ ok: true }, pay_(e.parameter)));
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  const v = n > 0 ? sh.getRange(2, 1, n, HEAD.length).getValues() : [];
  const tz = Session.getScriptTimeZone();
  const rows = v.filter(r => r[0] !== '').map(r => [
    String(r[0]),
    r[1] instanceof Date ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd') : String(r[1]),
    r[2], r[3], r[4], r[5], Number(r[6]) || 0, String(r[7]), r[8], r[9], r[10], r[11], r[12], r[13], String(r[14] || '')
  ]);
  const cs = SpreadsheetApp.getActive().getSheetByName(CATS);
  const cats = cs && cs.getLastRow() > 1 ? cs.getRange(2, 1, cs.getLastRow() - 1, 3).getValues().filter(r => r[2] !== '') : [];
  return out_({ ok: true, ver: 3, rows: rows, cats: cats });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(28000);
  try {
    const d = JSON.parse(e.postData.contents);
    const sh = sheet_();
    if (d.op === 'batch') {
      const res = d.ops.map(op => handle_(sh, op));
      return out_({ ok: true, res: res });
    }
    const r = handle_(sh, d);
    return out_(Object.assign({ ok: true }, r || {}));
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function handle_(sh, d) {
  const ss = SpreadsheetApp.getActive();
  if (d.op === 'pay') return pay_(d);
  if (d.op === 'inbox') return { pay: inboxList_() };
  if (d.op === 'payack') { inboxAck_(d.ids); return {}; }
  if (d.op === 'ping') return { name: SpreadsheetApp.getActive().getName() };
  if (d.op === 'cats') {
    const cs = ss.getSheetByName(CATS);
    if (cs.getLastRow() > 1) cs.getRange(2, 1, cs.getLastRow() - 1, 3).clearContent();
    if (d.rows.length) cs.getRange(2, 1, d.rows.length, 3).setValues(d.rows);
    return {};
  }
  if (d.op === 'rename') {
    const n = sh.getLastRow() - 1;
    if (n > 0) {
      const r = sh.getRange(2, 3, n, 3).getValues();
      const k = d.book === 'b' ? 'Фирма' : 'Личное', t = d.type === 'inc' ? 'Доход' : 'Расход';
      let changed = false;
      r.forEach(x => { if (x[0] === k && x[1] === t && x[2] === d.from) { x[2] = d.to; changed = true; } });
      if (changed) sh.getRange(2, 3, n, 3).setValues(r);
    }
    return {};
  }
  if (d.op === 'report') {
    const rs = ss.getSheetByName('Отчёты') || ss.insertSheet('Отчёты');
    if (rs.getLastRow() === 0) rs.appendRow(['Месяц', 'Личное: доходы', 'Личное: расходы', 'Бизнес: доходы', 'Бизнес: расходы', 'Просмотрено']);
    const vals = ["'" + d.ym, d.pI, d.pE, d.bI, d.bE, new Date(d.seen)];
    const n = rs.getLastRow() - 1;
    const f = n > 0 ? rs.getRange(2, 1, n, 1).createTextFinder(d.ym).matchEntireCell(true).findNext() : null;
    if (f) rs.getRange(f.getRow(), 1, 1, vals.length).setValues([vals]); else rs.appendRow(vals);
    return {};
  }
  if (d.op === 'mail') {
    ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'monthlyEmail').forEach(t => ScriptApp.deleteTrigger(t));
    if (d.on) ScriptApp.newTrigger('monthlyEmail').timeBased().onMonthDay(1).atHour(Number(d.hour) || 8).create();
    return {};
  }
  if (d.op === 'mailtest') { monthlyEmail(d.to); return {}; }
  // общая таблица: письмо с итогами и другим участникам
  if (d.op === 'mailto') {
    const pr = PropertiesService.getScriptProperties(), m = JSON.parse(pr.getProperty('mailto') || '{}');
    const key = String(d.name || d.email || '').trim();
    if (d.on && /@/.test(String(d.email || ''))) m[key] = String(d.email).trim(); else delete m[key];
    pr.setProperty('mailto', JSON.stringify(m));
    if (d.on && !ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'monthlyEmail'))
      ScriptApp.newTrigger('monthlyEmail').timeBased().onMonthDay(1).atHour(8).create();
    return { list: Object.keys(m) };
  }
  // резервные копии на Google Диске: последние 14
  if (d.op === 'backup') {
    const f = backupFolder_();
    f.createFile(Utilities.newBlob(d.data, 'application/json', d.name));
    const files = [];
    const it = f.getFiles();
    while (it.hasNext()) files.push(it.next());
    files.sort((x, y) => y.getDateCreated() - x.getDateCreated());
    files.slice(14).forEach(x => x.setTrashed(true));
    return {};
  }
  if (d.op === 'backups') {
    const files = [];
    const it = backupFolder_().getFiles();
    while (it.hasNext()) { const x = it.next(); files.push({ id: x.getId(), name: x.getName(), size: x.getSize(), t: x.getDateCreated().getTime() }); }
    files.sort((x, y) => y.t - x.t);
    return { files: files };
  }
  if (d.op === 'restore') {
    return { data: DriveApp.getFileById(d.id).getBlob().getDataAsString('UTF-8') };
  }
  if (d.op === 'mov' || d.op === 'movdel') return movOp_(ss, d);
  const id = String(d.rec.id);
  const row = findRow_(sh, id);
  if (d.op === 'delete') {
    if (row) sh.deleteRow(row);
    return { id: id };
  }
  const r = d.rec;
  let link = r.photoUrl || '';
  if (r.photo) {
    const blob = Utilities.newBlob(Utilities.base64Decode(r.photo.split(',')[1]), 'image/jpeg', r.date + '_' + id + '.jpg');
    const file = folder_().createFile(blob);
    if (r.shared) try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    link = file.getUrl();
  }
  const p = r.date.split('-').map(Number);
  const values = [id, new Date(p[0], p[1] - 1, p[2]), r.book === 'b' ? 'Фирма' : 'Личное', r.type === 'inc' ? 'Доход' : r.type === 'pot' ? 'Из копилки' : 'Расход',
    r.cat, r.note || '', r.amt, "'" + r.date.slice(0, 7), r.pay || '', link,
    r.book === 'b' && r.type === 'exp' ? (r.rcpt ? 'да' : 'нет') : '', r.inv || '',
    r.book === 'b' && r.type === 'inc' ? (r.paid === false ? 'нет' : 'да') : '', r.tripName || '', r.by || ''];
  if (row) sh.getRange(row, 1, 1, values.length).setValues([values]);
  else sh.getRange(sh.getLastRow() + 1, 1, 1, values.length).setValues([values]);
  return { id: id, photoUrl: link };
}

// лист «Накопления и долги»
function movOp_(ss, d) {
  const name = 'Накопления и долги';
  let ms = ss.getSheetByName(name);
  if (!ms) {
    ms = ss.insertSheet(name);
    ms.appendRow(['ID', 'Дата', 'Что', 'Куда / кто', 'Откуда', 'Где лежит', 'Сумма', 'Комментарий', 'Вернуть до']);
    ms.setFrozenRows(1);
    ms.getRange(1, 1, 1, 9).setFontWeight('bold');
  }
  const id = String(d.rec.id);
  const n = ms.getLastRow() - 1;
  const f = n > 0 ? ms.getRange(2, 1, n, 1).createTextFinder(id).matchEntireCell(true).findNext() : null;
  if (d.op === 'movdel') { if (f) ms.deleteRow(f.getRow()); return { id: id }; }
  const r = d.rec, p = r.date.split('-').map(Number);
  const due = r.due ? r.due.split('-').map(Number) : null;
  const vals = [id, new Date(p[0], p[1] - 1, p[2]), r.what, r.who, r.from, r.where, r.amt, r.note, due ? new Date(due[0], due[1] - 1, due[2]) : ''];
  if (f) ms.getRange(f.getRow(), 1, 1, vals.length).setValues([vals]);
  else ms.getRange(ms.getLastRow() + 1, 1, 1, vals.length).setValues([vals]);
  ms.getRange(2, 7, Math.max(1, ms.getLastRow() - 1), 1).setNumberFormat('#,##0.00 €');
  return { id: id };
}

function backupFolder_() {
  const it = DriveApp.getFoldersByName('Финансы — копии');
  return it.hasNext() ? it.next() : DriveApp.createFolder('Финансы — копии');
}

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    const first = ss.getSheets()[0];
    sh = first && first.getLastRow() === 0 && first.getName() !== CATS && first.getName() !== INBOX ? first.setName(SHEET) : ss.insertSheet(SHEET, 0);
    sh.setFrozenRows(1);
  }
  if (sh.getRange(1, 15).getValue() !== 'Автор') sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  if (!ss.getSheetByName(CATS)) { const c = ss.insertSheet(CATS); c.getRange(1, 1, 1, 3).setValues([['Контур', 'Тип', 'Категория']]).setFontWeight('bold'); }
  inbox_();
  return sh;
}
function inbox_() {
  const ss = SpreadsheetApp.getActive();
  let ib = ss.getSheetByName(INBOX);
  if (!ib) { ib = ss.insertSheet(INBOX); ib.setFrozenRows(1); }
  if (ib.getRange(1, 7).getValue() !== 'Кто') ib.getRange(1, 1, 1, INHEAD.length).setValues([INHEAD]).setFontWeight('bold');
  return ib;
}
/** Оплата от команды Apple Pay: {op:'pay', amt:'12,48 €', who:'Lidl', card:'Visa'} */
function pay_(d) {
  const ib = inbox_();
  const id = 'P' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  ib.appendRow([id, new Date(), String(d.amt == null ? '' : d.amt), String(d.who || ''), String(d.card || ''), '', String(d.by || '').trim()]);
  return { id: id };
}
/** Новые оплаты для приложения */
function inboxList_() {
  const ib = inbox_(), n = ib.getLastRow() - 1;
  if (n < 1) return [];
  return ib.getRange(2, 1, n, INHEAD.length).getValues().filter(r => r[0] !== '' && r[5] === '')
    .map(r => ({ id: String(r[0]), t: r[1] instanceof Date ? r[1].getTime() : Date.now(), amt: String(r[2]), who: String(r[3]), card: String(r[4]), by: String(r[6] || '') }));
}
function inboxAck_(ids) {
  const ib = inbox_(), n = ib.getLastRow() - 1;
  if (n < 1 || !ids || !ids.length) return;
  const v = ib.getRange(2, 1, n, INHEAD.length).getValues();
  const set = {}; ids.forEach(i => set[i] = 1);
  const stamp = new Date();
  v.forEach((r, k) => { if (set[r[0]] && r[5] === '') ib.getRange(k + 2, 6).setValue(stamp); });
}
function findRow_(sh, id) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const f = sh.getRange(2, 1, n, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}
function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER);
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Письмо с итогами прошлого месяца. Запускается само 1-го числа (включается в приложении), или вручную кнопкой «Выполнить». */
function monthlyEmail(onlyTo) {
  const html = buildReport_();
  if (!html) return;
  let to = [];
  if (typeof onlyTo === 'string' && /@/.test(onlyTo)) to = [onlyTo];
  else {
    to = [Session.getEffectiveUser().getEmail()];
    const m = JSON.parse(PropertiesService.getScriptProperties().getProperty('mailto') || '{}');
    Object.keys(m).forEach(k => { if (to.indexOf(m[k]) < 0) to.push(m[k]); });
  }
  to.forEach(addr => MailApp.sendEmail({ to: addr, subject: 'Финансы: итоги за ' + html.title, htmlBody: html.body }));
}

function buildReport_(nowArg) {
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return null;
  const tz = Session.getScriptTimeZone();
  const now = nowArg || new Date();
  const ym = d => Utilities.formatDate(d, tz, 'yyyy-MM');
  const cur = ym(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const prevM = ym(new Date(now.getFullYear(), now.getMonth() - 2, 1));
  const last6 = []; for (let k = 2; k <= 7; k++) last6.push(ym(new Date(now.getFullYear(), now.getMonth() - k, 1)));
  const trendM = []; for (let k = 6; k >= 1; k--) trendM.push(ym(new Date(now.getFullYear(), now.getMonth() - k, 1)));
  const year = cur.slice(0, 4);
  const R = sh.getRange(2, 1, n, 13).getValues().filter(r => r[1] instanceof Date).map(r => ({
    d: r[1], m: ym(r[1]), k: r[2], t: r[3], c: String(r[4]), note: String(r[5] || ''), a: Number(r[6]) || 0, pay: String(r[8] || ''), rc: r[10], paid: r[12] }));
  const MON = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
  const MS = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  const title = MON[+cur.slice(5, 7) - 1] + ' ' + year;
  const days = new Date(+year, +cur.slice(5, 7), 0).getDate();
  const f = x => (Math.round(x * 100) / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const f0 = x => Math.round(x).toLocaleString('ru-RU') + ' €';
  const sum = a => a.reduce((s, r) => s + r.a, 0);
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const C = { ink: '#1d2b2a', mut: '#6b7a72', line: '#e3e9e5', acc: '#2e9e74', accL: '#50B892', amb: '#D9822B', bg: '#f4f7f5', glass: '#3A463E', red: '#d0473f' };
  const PAL = ['#50B892', '#D9822B', '#5AA9E6', '#E26D7A', '#A98AF0', '#D9B43C', '#3FB8B8', '#E9775A'];
  const delta = (v, base, invert) => {
    if (!base) return '';
    const p = Math.round((v / base - 1) * 100), up = p > 0, good = invert ? !up : up;
    if (p === 0) return '<span style="color:' + C.mut + '">как обычно</span>';
    return '<span style="color:' + (good ? C.acc : C.red) + ';font-weight:bold">' + (up ? '▲ +' : '▼ ') + p + '%</span>';
  };
  const bar = (pct, color) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td style="background:' + C.line + ';border-radius:6px;height:10px;padding:0"><table role="presentation" width="' + Math.max(1, Math.min(100, Math.round(pct))) + '%" cellpadding="0" cellspacing="0"><tr><td style="background:' + color + ';height:10px;border-radius:6px;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr></table>';
  const kpi = (label, val, sub, color) => '<td width="25%" style="padding:6px"><div style="background:' + C.bg + ';border-radius:12px;padding:10px 12px"><div style="font-size:12px;color:' + C.mut + '">' + label + '</div><div style="font-size:18px;font-weight:bold;color:' + (color || C.ink) + ';white-space:nowrap">' + val + '</div><div style="font-size:12px">' + (sub || '&nbsp;') + '</div></div></td>';
  const h2 = t => '<h2 style="font-size:19px;margin:26px 0 10px;color:' + C.ink + '">' + t + '</h2>';
  const h3 = t => '<div style="font-size:13px;font-weight:bold;color:' + C.mut + ';text-transform:none;margin:18px 0 8px">' + t + '</div>';

  let body = '';
  let totI = 0, totE = 0;
  ['Личное', 'Фирма'].forEach((k, ki) => {
    const all = R.filter(r => r.k === k), a = all.filter(r => r.m === cur);
    if (!a.length) return;
    const inc = a.filter(r => r.t === 'Доход'), exp = a.filter(r => r.t === 'Расход');
    const I = sum(inc), E = sum(exp); totI += I; totE += E;
    const pa = all.filter(r => r.m === prevM), pE = sum(pa.filter(r => r.t === 'Расход')), pI = sum(pa.filter(r => r.t === 'Доход'));
    const hm = last6.filter(m => all.some(r => r.m === m));
    const avgE = hm.length ? sum(all.filter(r => r.t === 'Расход' && hm.indexOf(r.m) >= 0)) / hm.length : 0;
    const avgI = hm.length ? sum(all.filter(r => r.t === 'Доход' && hm.indexOf(r.m) >= 0)) / hm.length : 0;
    const name = k === 'Фирма' ? 'Бизнес' : 'Личное';
    body += '<div style="margin-top:' + (ki ? 34 : 8) + 'px;border-top:' + (ki ? '2px solid ' + C.line : '0') + ';padding-top:' + (ki ? 8 : 0) + 'px">' + h2(name);
    body += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
      kpi('Доходы', f0(I), delta(I, avgI) ? delta(I, avgI) + ' к среднему' : '', C.acc) +
      kpi('Расходы', f0(E), delta(E, avgE, true) ? delta(E, avgE, true) + ' к среднему' : '', C.amb) +
      kpi('Итог', (I - E >= 0 ? '+' : '−') + f0(Math.abs(I - E)), I ? '<span style="color:' + C.mut + '">сбережено ' + Math.max(0, Math.round((I - E) / I * 100)) + '%</span>' : '', I - E >= 0 ? C.acc : C.red) +
      kpi('В день', f0(E / days), '<span style="color:' + C.mut + '">' + a.length + ' записей</span>') + '</tr></table>';
    if (pE || pI) body += '<p style="font-size:14px;color:' + C.mut + ';margin:10px 6px 0">По сравнению с прошлым месяцем: расходы ' + delta(E, pE, true) + ' (' + f0(pE) + ' → ' + f0(E) + '), доходы ' + delta(I, pI) + '.</p>';

    // категории
    const cats = {}; exp.forEach(r => cats[r.c] = (cats[r.c] || 0) + r.a);
    const avgC = {}; all.filter(r => r.t === 'Расход' && hm.indexOf(r.m) >= 0).forEach(r => avgC[r.c] = (avgC[r.c] || 0) + r.a / hm.length);
    const ck = Object.keys(cats).sort((x, y) => cats[y] - cats[x]);
    if (ck.length) {
      // полоса-структура расходов
      body += h3('Куда ушли деньги') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:8px;overflow:hidden"><tr>' +
        ck.slice(0, 7).map((c, i) => '<td width="' + Math.max(1, Math.round(cats[c] / E * 100)) + '%" style="background:' + PAL[i] + ';height:16px;font-size:0">&nbsp;</td>').join('') +
        (ck.length > 7 ? '<td style="background:#b9c3bd;height:16px;font-size:0">&nbsp;</td>' : '') + '</tr></table>';
      body += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;font-size:14px">' + ck.slice(0, 8).map((c, i) =>
        '<tr><td style="padding:7px 0 2px;width:14px"><div style="width:10px;height:10px;border-radius:3px;background:' + (PAL[i] || '#b9c3bd') + '"></div></td><td style="padding:7px 6px 2px">' + esc(c) + '</td><td style="padding:7px 0 2px;text-align:right;white-space:nowrap"><b>' + f(cats[c]) + '</b> <span style="color:' + C.mut + '">' + Math.round(cats[c] / E * 100) + '%</span></td></tr>' +
        '<tr><td></td><td colspan="2" style="padding:0 0 4px 6px">' + bar(cats[c] / cats[ck[0]] * 100, PAL[i] || '#b9c3bd') + (avgC[c] ? '<div style="font-size:12px;color:' + C.mut + ';margin-top:3px">обычно ' + f0(avgC[c]) + ' в месяц · ' + delta(cats[c], avgC[c], true) + '</div>' : '<div style="font-size:12px;color:' + C.mut + ';margin-top:3px">новая трата в этом месяце</div>') + '</td></tr>').join('') + '</table>';
      // выросло / снизилось сильнее всего
      const diffs = Object.keys(Object.assign({}, cats, avgC)).filter(c => avgC[c] || cats[c]).map(c => [c, (cats[c] || 0) - (avgC[c] || 0)]).sort((x, y) => y[1] - x[1]);
      if (hm.length && diffs.length > 1) {
        const up = diffs.filter(d => d[1] > 1).slice(0, 2), dn = diffs.filter(d => d[1] < -1).slice(-2).reverse();
        if (up.length || dn.length) body += '<div style="background:' + C.bg + ';border-radius:12px;padding:10px 14px;margin-top:12px;font-size:14px">' +
          (up.length ? '<div><b style="color:' + C.red + '">Больше обычного:</b> ' + up.map(d => esc(d[0]) + ' (+' + f0(d[1]) + ')').join(', ') + '</div>' : '') +
          (dn.length ? '<div style="margin-top:4px"><b style="color:' + C.acc + '">Сэкономили:</b> ' + dn.map(d => esc(d[0]) + ' (−' + f0(-d[1]) + ')').join(', ') + '</div>' : '') + '</div>';
      }
    }
    // доходы по категориям
    if (inc.length) {
      const ic = {}; inc.forEach(r => ic[r.c] = (ic[r.c] || 0) + r.a);
      body += h3('Доходы') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">' + Object.keys(ic).sort((x, y) => ic[y] - ic[x]).map(c => '<tr><td style="padding:4px 0">' + esc(c) + '</td><td style="text-align:right;color:' + C.acc + ';font-weight:bold">+' + f(ic[c]) + '</td></tr>').join('') + '</table>';
    }
    // способ оплаты
    const cash = sum(exp.filter(r => r.pay === 'Наличные')), card = sum(exp.filter(r => r.pay === 'Карта')), none = E - cash - card;
    if (cash || card) body += h3('Как платили') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px"><tr><td>💶 Наличные</td><td style="text-align:right"><b>' + f(cash) + '</b> <span style="color:' + C.mut + '">' + Math.round(cash / E * 100) + '%</span></td></tr><tr><td>💳 Карта</td><td style="text-align:right"><b>' + f(card) + '</b> <span style="color:' + C.mut + '">' + Math.round(card / E * 100) + '%</span></td></tr>' + (none > 0.5 ? '<tr><td style="color:' + C.mut + '">не указано</td><td style="text-align:right;color:' + C.mut + '">' + f(none) + '</td></tr>' : '') + '</table>';
    // крупнейшие траты и самый дорогой день
    const big = exp.filter(r => r.a > 0 && r.c !== 'Накопления').sort((x, y) => y.a - x.a).slice(0, 5);
    if (big.length) body += h3('Самые крупные траты') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">' + big.map(r => '<tr><td style="padding:5px 0;color:' + C.mut + ';white-space:nowrap;width:52px">' + Utilities.formatDate(r.d, tz, 'dd.MM') + '</td><td style="padding:5px 6px">' + esc(r.c) + (r.note ? '<br><span style="color:' + C.mut + ';font-size:12px">' + esc(r.note) + '</span>' : '') + '</td><td style="text-align:right;white-space:nowrap"><b>' + f(r.a) + '</b></td></tr>').join('') + '</table>';
    const byDay = {}; exp.forEach(r => { const d = Utilities.formatDate(r.d, tz, 'dd.MM'); byDay[d] = (byDay[d] || 0) + r.a; });
    const topDay = Object.keys(byDay).sort((x, y) => byDay[y] - byDay[x])[0];
    const daysWith = Object.keys(byDay).length;
    if (topDay) body += '<p style="font-size:14px;color:' + C.mut + ';margin:10px 0 0">Самый дорогой день — <b style="color:' + C.ink + '">' + topDay + '</b> (' + f0(byDay[topDay]) + '). Дней без трат: <b style="color:' + C.ink + '">' + (days - daysWith) + '</b> из ' + days + '.</p>';
    // динамика за 6 месяцев
    const tr = trendM.map(m => ({ m: m, I: sum(all.filter(r => r.m === m && r.t === 'Доход')), E: sum(all.filter(r => r.m === m && r.t === 'Расход')) }));
    const mx = Math.max.apply(null, tr.map(o => Math.max(o.I, o.E)).concat([1]));
    if (tr.some(o => o.I || o.E)) body += h3('Последние 6 месяцев') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px">' + tr.map(o => '<tr><td style="width:44px;padding:4px 0;color:' + (o.m === cur ? C.ink : C.mut) + ';font-weight:' + (o.m === cur ? 'bold' : 'normal') + '">' + MS[+o.m.slice(5, 7) - 1] + '</td><td style="padding:3px 0">' + bar(o.I / mx * 100, C.accL) + '<div style="height:3px"></div>' + bar(o.E / mx * 100, C.amb) + '</td><td style="width:110px;text-align:right;padding-left:8px;white-space:nowrap"><span style="color:' + C.acc + '">+' + f0(o.I) + '</span><br><span style="color:' + C.amb + '">−' + f0(o.E) + '</span></td></tr>').join('') + '</table>';
    // с начала года
    const ya = all.filter(r => r.m.slice(0, 4) === year && r.m <= cur), yI = sum(ya.filter(r => r.t === 'Доход')), yE = sum(ya.filter(r => r.t === 'Расход'));
    body += h3('С начала ' + year + ' года') + '<p style="font-size:14px;margin:0">Доходы <b style="color:' + C.acc + '">' + f0(yI) + '</b> · расходы <b style="color:' + C.amb + '">' + f0(yE) + '</b> · итог <b>' + f0(yI - yE) + '</b></p>';
    if (k === 'Фирма') {
      const noRc = ya.filter(r => r.t === 'Расход' && r.rc === 'нет'), unpaid = all.filter(r => r.t === 'Доход' && r.paid === 'нет');
      body += '<div style="background:' + C.bg + ';border-radius:12px;padding:10px 14px;margin-top:10px;font-size:14px"><b>Для налоговой (EÜR ' + year + ')</b><br>Einnahmen ' + f(yI) + ' · Ausgaben ' + f(yE) + ' · Gewinn <b>' + f(yI - yE) + '</b>' +
        (noRc.length ? '<br><span style="color:' + C.red + '">Без сохранённого чека: ' + noRc.length + ' расход(ов) на ' + f(sum(noRc)) + '</span>' : '') +
        (unpaid.length ? '<br><span style="color:' + C.red + '">Не оплачено счетов: ' + unpaid.length + ' на ' + f(sum(unpaid)) + '</span>' : '') + '</div>';
    }
    body += '</div>';
  });
  if (!body) return null;
  const net = totI - totE;
  const html = '<div style="background:#e9efeb;padding:18px 8px;font-family:Arial,Helvetica,sans-serif;color:' + C.ink + '"><div style="max-width:600px;margin:auto">' +
    '<div style="background:' + C.glass + ';background-image:linear-gradient(135deg,#3A463E,#2c5a48);color:#fff;padding:22px 24px;border-radius:20px 20px 0 0">' +
    '<div style="font-size:14px;opacity:.8">🍃 Финансы · итоги месяца</div><div style="font-size:28px;font-weight:bold;margin-top:4px">' + title.charAt(0).toUpperCase() + title.slice(1) + '</div>' +
    '<div style="margin-top:12px;font-size:14px;opacity:.85">Всего за месяц</div><div style="font-size:34px;font-weight:bold;color:' + (net >= 0 ? '#9ff0cf' : '#ffb3a8') + '">' + (net >= 0 ? '+' : '−') + f(Math.abs(net)) + '</div>' +
    '<div style="font-size:14px;opacity:.85;margin-top:2px">доходы ' + f0(totI) + ' · расходы ' + f0(totE) + '</div></div>' +
    '<div style="background:#fff;padding:6px 20px 22px;border-radius:0 0 20px 20px">' + body +
    '<div style="margin-top:26px;text-align:center"><a href="' + SpreadsheetApp.getActive().getUrl() + '" style="display:inline-block;background:' + C.accL + ';color:#06281c;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:bold">Открыть таблицу</a></div>' +
    '<p style="color:' + C.mut + ';font-size:13px;text-align:center;margin-top:16px">Не забудьте отметить «Посмотрел» в приложении и сверить наличные и карту.</p></div></div></div>';
  return { title: title, body: html };
}

/** Запустите один раз вручную, если приложение пишет «нужно разрешение на Google Диск». */
function razreshitDisk(){ DriveApp.getRootFolder(); }
