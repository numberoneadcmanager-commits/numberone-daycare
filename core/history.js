// ══════════════════════════════════════════════════════════════
// 멤버 변경 이력 (적용일 기준) — 시트 '멤버이력'
//  항목: days(출석요일) · ins(보험사) · mltc(보험 멤버 ID) · address(주소) · enroll(등록 상태)
//  · 날짜마다 "그날 기준 멤버 정보"를 계산 → 과거 기록은 그때 값, 미래 적용일은 그날 자동 적용
//  · 이력이 없는 항목은 멤버 시트의 값을 그대로 씀 (이력은 2026-12-08부터 쌓음)
//  · 적용일 ''(빈칸) = 처음부터
// ══════════════════════════════════════════════════════════════
var MEMBER_HIST = [];
var MH_FIELDS = ['days', 'ins', 'mltc', 'address', 'enroll'];
var MH_LABEL = { days: '출석 요일', ins: '보험사', mltc: '보험 멤버 ID', address: '주소', enroll: '등록 상태' };
var _mhIndex = null, _mhCache = {};

function mhRowsFromSheet(rows) {
  return (rows || []).map(function (r) {
    return {
      id: String(r['ID'] || ''), mid: String(r['멤버ID'] || ''), field: String(r['항목'] || ''),
      value: r['값'] == null ? '' : String(r['값']), from: String(r['적용일'] || '').slice(0, 10),
      by: String(r['기록자'] || ''), at: String(r['기록시각'] || ''), note: String(r['메모'] || '')
    };
  }).filter(function (h) { return h.mid && MH_FIELDS.indexOf(h.field) >= 0; });
}
function mhSetAll(rows) { MEMBER_HIST = mhRowsFromSheet(rows); _mhIndex = null; _mhCache = {}; }
function _mhBuild() {
  _mhIndex = {};
  MEMBER_HIST.forEach(function (h) { var k = h.mid + '|' + h.field; (_mhIndex[k] = _mhIndex[k] || []).push(h); });
  Object.keys(_mhIndex).forEach(function (k) {
    _mhIndex[k].sort(function (a, b) { return (a.from || '').localeCompare(b.from || '') || (a.at || '').localeCompare(b.at || ''); });
  });
}
function mhRows(mid, field) { if (!_mhIndex) _mhBuild(); return _mhIndex[String(mid) + '|' + field] || []; }
function mhHas(mid, field) { return mhRows(mid, field).length > 0; }
// 그 날짜에 적용되는 이력 (없으면 null). 같은 적용일이면 나중에 기록한 것이 우선
function mhAt(mid, field, iso) {
  var rows = mhRows(mid, field), hit = null;
  for (var i = 0; i < rows.length; i++) { if (!rows[i].from || rows[i].from <= iso) hit = rows[i]; }
  return hit;
}
function _mhBase(m) { return m && m._base ? m._base : m; }
function _mhApply(copy, field, value) {
  if (field === 'days') copy.days = String(value || '').split(',').map(function (d) { return d.trim(); }).filter(Boolean);
  else if (field === 'ins') copy.ins = value || copy.ins;
  else if (field === 'mltc') copy.mltc = value;
  else if (field === 'address') {
    var a = {}; try { a = JSON.parse(value || '{}'); } catch (e) {}
    // 이력에 좌표가 없고 지금 주소와 같으면 멤버 시트의 (좌표 변환된) 좌표를 씀
    var sameAsNow = String(a.addr || '') === String(copy.addr || '') && String(a.zip || '') === String(copy.zip || '');
    var keepLat = copy.lat, keepLng = copy.lng;
    copy.addr = a.addr || ''; copy.city = a.city || ''; copy.state = a.state || 'NY'; copy.zip = a.zip || '';
    copy.lat = a.lat === '' || a.lat == null ? null : Number(a.lat); copy.lng = a.lng === '' || a.lng == null ? null : Number(a.lng);
    if ((copy.lat == null || copy.lng == null) && sameAsNow) { copy.lat = keepLat; copy.lng = keepLng; }
  }
}
// 그날 기준 멤버 정보 (원본은 바꾸지 않음)
function memberOn(m, iso) {
  if (!m) return m;
  var base = _mhBase(m), key = base.id + '|' + iso;
  if (_mhCache[key]) return _mhCache[key];
  // 현재 멤버 정보에서 시작 → 이력이 있는 항목만 그날 값으로 바꿈
  var copy = Object.assign({}, m._ref || m);
  ['days', 'ins', 'mltc', 'address'].forEach(function (f) { var h = mhAt(base.id, f, iso); if (h) _mhApply(copy, f, h.value); });
  copy._enrolled = memberEnrolledOn(base, iso);
  copy._ref = m;
  _mhCache[key] = copy;
  return copy;
}
// 등록 상태: 이력이 있으면 이력으로, 없으면 예전 방식(상태 + 탈퇴일)
function memberEnrolledOn(m, iso) {
  var base = _mhBase(m);
  if (mhHas(base.id, 'enroll')) { var h = mhAt(base.id, 'enroll', iso); return !!h && h.value === 'active'; }
  if (base.status !== 'disenrolled') return true;
  var cut = disenrollISO(base); return !!cut && iso < cut;
}
// 예정된(미래) 변경
function memberFutureChanges(m, today) {
  var base = _mhBase(m); today = today || todayISO;
  return MEMBER_HIST.filter(function (h) { return h.mid === String(base.id) && h.from && h.from > today; })
    .sort(function (a, b) { return a.from.localeCompare(b.from); });
}
// 화면 표시용 값
function mhValueText(field, value) {
  if (field === 'days') return String(value || '').split(',').filter(Boolean).map(function (d) { return (typeof DKR !== 'undefined' && DKR[d.trim()]) || d; }).join('·') || '(없음)';
  if (field === 'ins') return typeof insLabel === 'function' ? insLabel(value) : value;
  if (field === 'address') { var a = {}; try { a = JSON.parse(value || '{}'); } catch (e) {} return [a.addr, a.city, a.zip].filter(Boolean).join(', ') || '(없음)'; }
  if (field === 'enroll') return value === 'active' ? '등록' : value === 'disenrolled' ? '탈퇴' : '등록 전';
  return value || '(없음)';
}
// 정보 수정 화면용 요약: 가장 최근에 적용된 변경(같은 적용일의 항목 모두, 바꾸기 전 → 후) + 예정된 변경
function mhSummaryHTML(mid) {
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var today = todayISO, m = (typeof MEMBERS !== 'undefined' ? MEMBERS : []).find(function (x) { return String(x.id) === String(mid); });
  var past = MEMBER_HIST.filter(function (h) { return h.mid === String(mid) && h.from && h.from <= today; });
  var html = '';
  if (past.length) {
    var last = past.reduce(function (a, h) { return h.from > a ? h.from : a; }, '');
    var items = past.filter(function (h) { return h.from === last; }).map(function (h) {
      var rows = mhRows(mid, h.field), i = rows.indexOf(h), prev = null;
      for (var j = i - 1; j >= 0; j--) { if (rows[j] !== h) { prev = rows[j]; break; } }
      return '<b>' + esc(MH_LABEL[h.field] || h.field) + '</b> (' + (prev ? esc(mhValueText(h.field, prev.value)) + ' → ' : '') + esc(mhValueText(h.field, h.value)) + ')'
        + (h.by ? ' <span style="color:#8E8E93">· ' + esc(h.by) + '</span>' : '');
    });
    html += '<div>🕘 <b>최근 변경: ' + esc(last) + '</b> — ' + items.join(' / ') + '</div>';
  } else {
    html += '<div style="color:#8E8E93">🕘 적용일이 있는 변경 기록이 아직 없습니다.</div>';
  }
  var future = m ? memberFutureChanges(m, today) : [];
  future.forEach(function (h) {
    html += '<div style="color:#B35900">⏳ <b>' + esc(h.from) + '부터</b> ' + esc(MH_LABEL[h.field] || h.field) + ' 변경 예정 (→ ' + esc(mhValueText(h.field, h.value)) + ')</div>';
  });
  return html;
}
// 멤버 시트 값 → 이력 값
function mhValueOf(m, field) {
  if (field === 'days') return (m.days || []).join(',');
  if (field === 'ins') return m.ins || '';
  if (field === 'mltc') return m.mltc || '';
  if (field === 'address') return JSON.stringify({ addr: m.addr || '', city: m.city || '', state: m.state || 'NY', zip: m.zip || '', lat: m.lat == null ? '' : m.lat, lng: m.lng == null ? '' : m.lng });
  if (field === 'enroll') return memberEnrolledOn(m, todayISO) ? 'active' : (m.status === 'disenrolled' ? 'disenrolled' : 'pending');
  return '';
}

// 앱 전체의 "오늘" 값을 이력 기준으로 맞춤 (미래 적용일이 된 변경 자동 반영)
function memberHistApplyToday() {
  _mhCache = {};
  (typeof MEMBERS !== 'undefined' ? MEMBERS : []).forEach(function (m) {
    if (!m._base) m._base = Object.assign({}, m);
    var t = memberOn(m, todayISO);
    m.days = t.days; m.ins = t.ins; m.mltc = t.mltc;
    m.addr = t.addr; m.city = t.city; m.state = t.state; m.zip = t.zip; m.lat = t.lat; m.lng = t.lng;
    if (mhHas(m.id, 'enroll')) {
      var h = mhAt(m.id, 'enroll', todayISO);
      m.status = h && h.value === 'active' ? 'active' : (h && h.value === 'disenrolled' ? 'disenrolled' : 'pending');
      if (m.status === 'disenrolled' && h && h.from) m.disenrollDate = h.from;
    }
  });
}
// 미래 적용일이 되어 바뀐 값(요일·보험사·ID·주소)을 멤버 시트에도 한 번 반영 (서버의 좌표 변환 등이 새 값을 쓰도록)
var _mhSynced = {};
function memberHistSyncMatured() {
  (typeof MEMBERS !== 'undefined' ? MEMBERS : []).forEach(function (m) {
    if (!m._base || _mhSynced[m.id]) return;
    var b = m._base, diff = ['days', 'ins', 'mltc', 'address'].some(function (f) { return mhValueOf(b, f) !== mhValueOf(m, f); });
    if (!diff) return;
    _mhSynced[m.id] = 1;
    var row = Object.assign({}, b, { days: m.days, ins: m.ins, mltc: m.mltc, addr: m.addr, city: m.city, state: m.state, zip: m.zip, lat: m.lat, lng: m.lng });
    delete row._base;
    Promise.resolve().then(function () { return SheetsAPI.saveMember(row); })
      .then(function () { memberHistResetBase(m); })
      .catch(function (e) { console.warn('예정 변경 반영 저장 실패(다음에 다시 시도):', m.id, e && e.message); delete _mhSynced[m.id]; });
  });
}
// 멤버를 다시 불러오거나 저장한 뒤 원본을 새로 기억
function memberHistResetBase(m) { if (m) { delete m._base; m._base = Object.assign({}, m); _mhCache = {}; } }

// ── 저장 ─────────────────────────────────────────────────────────
async function mhAdd(mid, field, value, from, note) {
  var row = {
    'ID': 'mh_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), '멤버ID': String(mid), '항목': field, '값': value,
    '적용일': from || '', '기록자': (typeof _currentUser !== 'undefined' && _currentUser && (_currentUser.name || _currentUser.email)) || '',
    '기록시각': new Date().toISOString(), '메모': note || ''
  };
  await SheetsAPI.upsert('멤버이력', 'ID', row['ID'], row);
  MEMBER_HIST.push(mhRowsFromSheet([row])[0]); _mhIndex = null; _mhCache = {};
  return row;
}
async function mhDelete(id) {
  await SheetsAPI.delete('멤버이력', id);
  MEMBER_HIST = MEMBER_HIST.filter(function (h) { return h.id !== id; }); _mhIndex = null; _mhCache = {};
}
// 멤버 정보 저장 때: 바뀐 항목을 적용일과 함께 이력에 남김
//  · 그 항목의 이력이 처음이면, 바꾸기 전 값을 "처음부터" 줄로 먼저 남김 (과거 날짜가 예전 값을 쓰도록)
async function mhRecordChanges(oldM, newM, from) {
  var changed = [];
  for (var i = 0; i < MH_FIELDS.length; i++) {
    var f = MH_FIELDS[i]; if (f === 'enroll') continue;
    var ov = mhValueOf(oldM, f), nv = mhValueOf(newM, f);
    if (f === 'address') { var a = JSON.parse(ov), b = JSON.parse(nv); if (a.addr === b.addr && a.city === b.city && a.zip === b.zip && a.state === b.state && String(a.lat) === String(b.lat) && String(a.lng) === String(b.lng)) continue; }
    else if (ov === nv) continue;
    if (!mhHas(oldM.id, f)) await mhAdd(oldM.id, f, ov, '', '이력 시작 전 값');
    await mhAdd(oldM.id, f, nv, from, '');
    changed.push(f);
  }
  return changed;
}
async function mhRecordEnroll(mid, value, from, note) {
  if (!mhHas(mid, 'enroll')) {
    var m = MEMBERS.find(function (x) { return String(x.id) === String(mid); });
    var before = value === 'active' && from ? 'pending' : (m ? mhValueOf(m, 'enroll') : 'active');
    // 기존 탈퇴일은 이력으로 옮김
    if (m && _mhBase(m).status === 'disenrolled' && disenrollISO(_mhBase(m))) {
      await mhAdd(mid, 'enroll', 'active', '', '이력 시작 전 값');
      await mhAdd(mid, 'enroll', 'disenrolled', disenrollISO(_mhBase(m)), '기존 Disenroll 날짜');
    } else await mhAdd(mid, 'enroll', before === 'disenrolled' ? 'active' : before, '', '이력 시작 전 값');
  }
  return mhAdd(mid, 'enroll', value, from, note || '');
}
