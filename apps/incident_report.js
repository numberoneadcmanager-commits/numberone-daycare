// ══════════════════════════════════════════════════════════════
// 넘버원 어덜트 데이케어 — 사고 보고서: AI 영어 정리 · 팩스용 PDF · 팩스 번호 설정
// apps/incident_report.js  (index.html — 로그 > Incident)
//  - AI 정리: 직원 메모(한글/영어) → 보고서용 영어 문장. 서버(incidentAI)가 BAA 있는 Gemini로만 처리.
//    이름·CIN·Plan ID·생년월일은 AI에 보내지 않음. 적지 않은 사실은 만들지 않고 "확인 필요"로 보여줌.
//  - 팩스용 PDF: 멤버 정보(이름·생년월일·CIN·Plan ID·보험사)는 앱이 멤버 기록에서 넣음 + 팩스 표지.
// ══════════════════════════════════════════════════════════════

var INC_FAX_KEY = 'incident_fax';
var INC_INSURERS = [
  { code: 'CLP',         name: 'CenterLight PACE' },
  { code: 'Anthem_MLTC', name: 'Anthem MLTC' },
  { code: 'Anthem_MAP',  name: 'Anthem MAP' },
  { code: 'SWH',         name: 'Senior Whole Health' }
];
var _incAISrc = null; // AI에 보낸 원문 (적용할 때 '원문'으로 보관)

function incEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function incHasKorean(v) { return /[ㄱ-ㆎ가-힣]/.test(String(v || '')); }
function incUSDate(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[2] + '/' + m[3] + '/' + m[1] : String(iso || ''); }
function incTime12(t) {
  var m = String(t || '').match(/^(\d{1,2}):(\d{2})/); if (!m) return String(t || '');
  var h = +m[1], ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap;
}
function incTypeOptions() {
  var sel = document.getElementById('inc-type');
  return sel ? Array.from(sel.options).map(function (o) { return o.value; }).filter(Boolean) : [];
}

// ── ✨ AI 정리 ────────────────────────────────────────────────
async function incAITidy() {
  var v = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
  var st = document.getElementById('inc-ai-status'), panel = document.getElementById('inc-ai-panel');
  var notes = { date: v('inc-date'), time: v('inc-time'), location: v('inc-loc'), description: v('inc-desc'), action: v('inc-action'), witness: v('inc-wit') };
  if (!notes.description && !notes.action) { alert('사고 내용을 먼저 적어주세요 (한글이나 영어로 대충 적어도 됩니다).'); return; }
  var btn = document.getElementById('inc-ai-btn'); if (btn) btn.disabled = true;
  if (st) st.textContent = '⏳ AI가 정리하는 중… (몇 초 걸립니다)';
  try {
    var res = await apiCall({ action: 'incidentAI', notes: notes, types: incTypeOptions() });
    var r = (res && res.data) || {};
    if (!r.success) throw new Error(r.error || 'AI 응답이 없습니다.');
    _incAISrc = notes;
    incAIRenderPanel(r);
    if (st) st.textContent = '아래 결과를 확인하고 고친 뒤 "적용"을 누르세요. 적용해야 위 칸이 바뀝니다.';
  } catch (e) {
    if (panel) { panel.style.display = 'none'; panel.innerHTML = ''; }
    if (st) st.textContent = '❌ ' + (e.message || e);
  } finally { if (btn) btn.disabled = false; }
}
function incAIRenderPanel(r) {
  var panel = document.getElementById('inc-ai-panel'); if (!panel) return;
  var types = incTypeOptions(), cur = (document.getElementById('inc-type') || {}).value || '';
  panel.innerHTML = '<div style="border:1px solid #D9D4FB;background:#F7F5FF;border-radius:10px;padding:10px;margin:4px 0 10px">'
    + '<div style="font-size:12px;font-weight:700;color:#5856D6;margin-bottom:6px">✨ AI 정리 결과 — 메모에 있는 내용만 영어로 정리했습니다. 확인하고 고친 뒤 적용하세요.</div>'
    + (r.missing && r.missing.length ? '<div style="font-size:12px;color:#B35900;background:#FFF4E5;border-radius:6px;padding:6px 8px;margin-bottom:8px"><b>⚠️ 메모에 없는 내용 (AI가 채우지 않음 — 알면 직접 추가하세요)</b><br>• ' + r.missing.map(incEsc).join('<br>• ') + '</div>' : '')
    + '<div class="fl">Description of Incident</div><textarea class="m-textarea" id="inc-ai-desc" style="min-height:90px">' + incEsc(r.description) + '</textarea>'
    + '<div class="fl">Action Taken</div><textarea class="m-textarea" id="inc-ai-action" style="min-height:70px">' + incEsc(r.action_taken) + '</textarea>'
    + '<div class="frow"><div class="fg" style="margin:0"><div class="fl">Location</div><input class="m-input" id="inc-ai-loc" value="' + incEsc(r.location) + '"></div>'
    + '<div class="fg" style="margin:0"><div class="fl">유형' + (r.incident_type && r.incident_type !== cur ? ' (AI 추천)' : '') + '</div><select class="m-select" id="inc-ai-type">'
    + types.map(function (t) { return '<option value="' + incEsc(t) + '"' + (t === (r.incident_type || cur) ? ' selected' : '') + '>' + incEsc(t) + '</option>'; }).join('') + '</select></div></div>'
    + '<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:8px"><button type="button" class="btn-sm" onclick="incAIClose()">닫기</button>'
    + '<button type="button" class="btn-sm" style="background:#5856D6;color:#fff" onclick="incAIApply()">적용</button></div></div>';
  panel.style.display = 'block';
}
function incAIClose() {
  var panel = document.getElementById('inc-ai-panel'); if (panel) { panel.style.display = 'none'; panel.innerHTML = ''; }
  var st = document.getElementById('inc-ai-status'); if (st) st.textContent = '';
}
function incAIApply() {
  var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
  var set = function (id, val) { var el = document.getElementById(id); if (el) el.value = val; };
  // 처음 적은 원문은 한 번만 보관 (AI 결과를 다시 정리해도 원래 메모는 그대로)
  var orig = document.getElementById('inc-orig');
  if (orig && !orig.value && _incAISrc) {
    var s = _incAISrc;
    orig.value = ['[사고 내용]', s.description, '', '[취한 조치]', s.action || '—'].concat(s.location ? ['', '[장소]', s.location] : []).concat(s.witness ? ['', '[목격자]', s.witness] : []).join('\n');
  }
  set('inc-desc', g('inc-ai-desc'));
  set('inc-action', g('inc-ai-action'));
  if (g('inc-ai-loc')) set('inc-loc', g('inc-ai-loc'));
  if (g('inc-ai-type')) set('inc-type', g('inc-ai-type'));
  incAIClose(); incShowOrig();
  var st = document.getElementById('inc-ai-status'); if (st) st.textContent = '✅ 적용했습니다. 저장을 눌러야 기록됩니다.';
}
function incShowOrig() {
  var o = (document.getElementById('inc-orig') || {}).value || '', box = document.getElementById('inc-orig-view'), txt = document.getElementById('inc-orig-text');
  if (box) box.style.display = o ? 'block' : 'none';
  if (txt) txt.textContent = o;
}
// openIncModal에서 호출 — AI 칸 초기화 + 원문 표시
function incAIReset(origText) {
  _incAISrc = null;
  var orig = document.getElementById('inc-orig'); if (orig) orig.value = origText || '';
  incAIClose(); incShowOrig();
  var st = document.getElementById('inc-ai-status'); if (st) st.textContent = '한글이나 영어로 대충 적고 누르세요. 이름·ID는 AI에 보내지 않습니다.';
}

// ── 팩스 번호 설정 (settings 시트 incident_fax) ───────────────
function incFaxDefault() {
  var ins = {}; INC_INSURERS.forEach(function (x) { ins[x.code] = { to: x.name, attn: '', fax: '', phone: '' }; });
  return { center: { phone: '', fax: '', contact: '' }, insurers: ins };
}
async function incLoadFax() {
  var info = incFaxDefault();
  var res = await SheetsAPI.read('settings');
  var row = ((res && res.ok && res.data) || []).find(function (r) { return String(r['Key'] || '') === INC_FAX_KEY; });
  if (row && row['Value']) {
    try {
      var v = JSON.parse(row['Value']);
      Object.assign(info.center, v.center || {});
      Object.keys(v.insurers || {}).forEach(function (k) { info.insurers[k] = Object.assign(info.insurers[k] || { to: k, attn: '', fax: '', phone: '' }, v.insurers[k]); });
    } catch (e) {}
  }
  return info;
}
async function incOpenFaxSettings(focusCode) {
  var info;
  try { info = await incLoadFax(); } catch (e) { alert('설정을 불러오지 못했습니다: ' + (e.message || e)); return; }
  var old = document.getElementById('inc-fax-ov'); if (old) old.remove();
  var row = function (label, id, val, ph) { return '<div class="fg" style="margin:0 0 6px"><div class="fl">' + label + '</div><input class="m-input" id="' + id + '" value="' + incEsc(val) + '" placeholder="' + incEsc(ph || '') + '"></div>'; };
  var html = '<div style="position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:3000;display:flex;align-items:center;justify-content:center" onclick="if(event.target===this)this.remove()">'
    + '<div style="background:#fff;border-radius:14px;padding:16px;width:min(560px,94vw);max-height:90vh;overflow:auto">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>📠 사고 보고서 팩스 설정</b><button class="modal-close" onclick="document.getElementById(\'inc-fax-ov\').remove()">✕</button></div>'
    + '<div style="font-size:12px;color:#8E8E93;margin-bottom:10px">팩스 표지에 들어갑니다. 한 번만 넣어 두면 됩니다.</div>'
    + '<div style="font-size:13px;font-weight:700;margin:6px 0">우리 센터</div>'
    + '<div class="frow">' + row('전화', 'incf-c-phone', info.center.phone, '(718) 000-0000') + row('팩스', 'incf-c-fax', info.center.fax, '(718) 000-0000') + '</div>'
    + row('보내는 사람 (이름, 직책)', 'incf-c-contact', info.center.contact, '이름, Program Director')
    + INC_INSURERS.map(function (x) {
      var v = info.insurers[x.code] || {};
      return '<div style="font-size:13px;font-weight:700;margin:12px 0 6px" id="incf-h-' + x.code + '">' + incEsc(x.name) + '</div>'
        + '<div class="frow">' + row('받는 곳 이름', 'incf-' + x.code + '-to', v.to, x.name) + row('담당 (Attn)', 'incf-' + x.code + '-attn', v.attn, 'Care Management') + '</div>'
        + '<div class="frow">' + row('팩스 번호', 'incf-' + x.code + '-fax', v.fax, '') + row('전화 (선택)', 'incf-' + x.code + '-phone', v.phone, '') + '</div>';
    }).join('')
    + '<div id="incf-status" style="font-size:12px;color:#8E8E93;margin-top:6px"></div>'
    + '<div class="modal-btns" style="margin-top:10px"><button class="mbt mbt-cancel" onclick="document.getElementById(\'inc-fax-ov\').remove()">닫기</button><button class="mbt mbt-save" onclick="incSaveFaxSettings()">저장</button></div>'
    + '</div></div>';
  var wrap = document.createElement('div'); wrap.id = 'inc-fax-ov'; wrap.innerHTML = html; document.body.appendChild(wrap);
  if (focusCode) { var h = document.getElementById('incf-' + focusCode + '-fax'); if (h) { h.scrollIntoView({ block: 'center' }); h.focus(); } }
}
async function incSaveFaxSettings() {
  var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
  var info = { center: { phone: g('incf-c-phone'), fax: g('incf-c-fax'), contact: g('incf-c-contact') }, insurers: {} };
  INC_INSURERS.forEach(function (x) { info.insurers[x.code] = { to: g('incf-' + x.code + '-to') || x.name, attn: g('incf-' + x.code + '-attn'), fax: g('incf-' + x.code + '-fax'), phone: g('incf-' + x.code + '-phone') }; });
  var st = document.getElementById('incf-status'); if (st) st.textContent = '⏳ 저장 중…';
  try {
    await SheetsAPI.upsert('settings', 'Key', INC_FAX_KEY, { 'Key': INC_FAX_KEY, 'Value': JSON.stringify(info), '수정시각': new Date().toISOString() });
    if (st) st.textContent = '✅ 저장됨';
  } catch (e) { if (st) st.textContent = '❌ 저장 실패: ' + (e.message || e); }
}

// ── 📠 팩스용 PDF (표지 + 영문 Incident Report) ────────────────
async function incPrintFax(id) {
  var inc = (typeof incidents !== 'undefined' ? incidents : []).find(function (x) { return String(x['ID']) === String(id); });
  if (!inc) { alert('사고 기록을 찾지 못했습니다. 새로고침 후 다시 시도해주세요.'); return; }
  var iso = String(inc['날짜'] || '').slice(0, 10);
  var m0 = MEMBERS.find(function (x) { return x.id === String(inc['멤버ID']); });
  if (!m0) { alert('멤버가 연결되지 않은 센터 사고는 보험사 팩스를 만들 수 없습니다.'); return; }
  // 사고 날짜 기준 멤버 정보 (보험사·ID 변경 이력 반영)
  var m = (typeof memberOn === 'function' && /^\d{4}-\d{2}-\d{2}$/.test(iso)) ? memberOn(m0, iso) : m0;
  var info;
  try { info = await incLoadFax(); } catch (e) { alert('팩스 설정을 불러오지 못했습니다: ' + (e.message || e)); return; }
  var ins = info.insurers[m.ins] || null, insName = ins ? ins.to : (m.ins || '');
  var checks = [];
  if (!ins) checks.push('이 멤버의 보험사(' + (m.ins || '없음') + ')는 팩스 설정 목록에 없습니다 (표지 받는 곳이 빈칸)');
  else if (!ins.fax) checks.push(insName + ' 팩스 번호가 설정에 없습니다');
  if (!m.medicaid) checks.push('CIN(Medicaid) 없음');
  if (!m.mltc) checks.push('Plan ID 없음');
  if (!m.dob) checks.push('생년월일 없음');
  if (['설명', '조치', '장소'].some(function (k) { return incHasKorean(inc[k]); })) checks.push('내용·조치·장소에 한글이 있습니다 — 수정 화면에서 ✨ AI로 영어 정리를 먼저 하세요');
  if (checks.length) {
    var go = confirm('확인할 것:\n• ' + checks.join('\n• ') + '\n\n그래도 PDF를 만들까요?\n(취소 → ' + (ins && !ins.fax ? '팩스 번호 설정 열기' : '돌아가기') + ')');
    if (!go) { if (ins && !ins.fax) incOpenFaxSettings(m.ins); return; }
  }
  var nm = (typeof clNames === 'function') ? clNames(m) : { last: '', first: '' };
  var name = (nm.last || nm.first) ? (nm.last + ', ' + nm.first) : (m.en || m.kr || '');
  var C = (typeof BILLING_CONFIG !== 'undefined') ? BILLING_CONFIG : {};
  var center = 'Number One Adult Day Care', addr = '161-22 Northern Blvd 1FL, Flushing, NY 11358';
  var cPhone = info.center.phone, cFax = info.center.fax;
  var today = incUSDate(typeof todayISO !== 'undefined' ? todayISO : new Date().toLocaleDateString('sv-SE'));
  var row = function (label, val) { return '<tr><th>' + label + '</th><td>' + incEsc(val || '') + '</td></tr>'; };
  var block = function (title, val) { return '<div class="sec">' + title + '</div><div class="box">' + (String(val || '').trim() ? incEsc(val).replace(/\n/g, '<br>') : '<span class="none">—</span>') + '</div>'; };
  var head = '<div class="hd"><div class="org">' + center.toUpperCase() + '</div><div class="sm">' + incEsc(addr)
    + (cPhone ? ' · Tel ' + incEsc(cPhone) : '') + (cFax ? ' · Fax ' + incEsc(cFax) : '') + (C.NPI ? ' · NPI ' + incEsc(C.NPI) : '') + '</div></div>';
  var cover = '<div class="pg">' + head
    + '<div class="fax">FAX</div>'
    + '<table class="kv">'
    + row('To', insName) + row('Attn', ins ? ins.attn : '') + row('Fax', ins ? ins.fax : '') + (ins && ins.phone ? row('Phone', ins.phone) : '')
    + row('From', center + (info.center.contact ? ' — ' + info.center.contact : '')) + row('Fax', cFax) + row('Phone', cPhone)
    + row('Date', today) + row('Pages', '2 (including this cover)')
    + row('Re', 'Incident Report — incident date ' + incUSDate(iso) + (m.mltc ? ' — Member ID ' + m.mltc : ''))
    + '</table>'
    + '<div class="conf"><b>CONFIDENTIALITY NOTICE:</b> This facsimile contains protected health information (PHI) that is confidential and protected by federal and state law, including HIPAA. '
    + 'It is intended only for the use of the recipient named above. If you are not the intended recipient, any review, disclosure, copying, distribution or use of this information is strictly prohibited. '
    + 'If you have received this fax in error, please notify the sender immediately by telephone and destroy all copies.</div></div>';
  var report = '<div class="pg">' + head
    + '<h1>INCIDENT REPORT</h1>'
    + '<div class="sec">Participant Information</div><table class="kv">'
    + row('Participant Name', name) + row('Date of Birth', incUSDate(m.dob)) + row('Medicaid CIN', m.medicaid) + row('Health Plan', insName) + row('Plan Member ID', m.mltc)
    + '</table>'
    + '<div class="sec">Incident Information</div><table class="kv">'
    + row('Date of Incident', incUSDate(iso)) + row('Time of Incident', incTime12(inc['시간'])) + row('Location', inc['장소']) + row('Type of Incident', inc['유형']) + row('Severity', inc['심각도'])
    + '</table>'
    + block('Description of Incident', inc['설명'])
    + block('Action Taken', inc['조치'])
    + '<table class="kv">' + row('Witness(es)', inc['목격자'] || 'None reported') + row('Follow-up Required', inc['후속조치'] === 'Y' ? 'Yes' : inc['후속조치'] === 'N' ? 'No' : '') + '</table>'
    + '<div class="sigs"><div><div class="ln"></div>Reported by: ' + incEsc(inc['작성자'] || '') + ' &nbsp; Date: __________</div>'
    + '<div><div class="ln"></div>Program Director review &nbsp; Date: __________</div></div>'
    + '</div>';
  var css = '@page{size:letter portrait;margin:14mm}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0;font-size:12px}'
    + '@media screen{body{padding:12px 18px;background:#f4f4f4}.pg{background:#fff;box-shadow:0 1px 4px #0002;margin:0 auto 14px;padding:14mm;max-width:190mm}}'
    + '@media print{.bar{display:none}.pg{break-after:page}.pg:last-child{break-after:auto}}'
    + '.bar{position:sticky;top:0;text-align:right;padding:6px 0}.bar button{font:13px Arial;padding:7px 16px;cursor:pointer}'
    + '.hd{border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:14px}.org{font-size:16px;font-weight:bold}.sm{font-size:11px;margin-top:2px}'
    + '.fax{font-size:44px;font-weight:bold;letter-spacing:6px;margin:10px 0 16px}h1{font-size:18px;text-align:center;margin:4px 0 12px;letter-spacing:1px}'
    + 'table.kv{border-collapse:collapse;width:100%;margin-bottom:10px}table.kv th,table.kv td{border:1px solid #000;padding:6px 8px;text-align:left;vertical-align:top}table.kv th{width:32%;background:#f2f2f2;font-weight:bold}'
    + '.sec{font-weight:bold;font-size:13px;margin:12px 0 4px}.box{border:1px solid #000;padding:8px;min-height:70px;line-height:1.5}.none{color:#888}'
    + '.conf{margin-top:24px;border:1px solid #000;padding:10px;font-size:11px;line-height:1.5}'
    + '.sigs{display:flex;gap:30px;margin-top:36px}.sigs>div{flex:1;font-size:11px}.ln{border-bottom:1px solid #000;height:28px;margin-bottom:4px}';
  var w = window.open('', '_blank'); if (!w) { alert('팝업 차단을 해제해주세요.'); return; }
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Incident Report ' + incEsc(incUSDate(iso)) + '</title><style>' + css + '</style></head><body>'
    + '<div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>' + cover + report + '</body></html>');
  w.document.close();
}
