// ══════════════════════════════════════════════════════════════
// 넘버원 어덜트 데이케어 — Authorization 관리 v2
// apps/auth.js
// ══════════════════════════════════════════════════════════════

// ── 상태 계산 ────────────────────────────────────────────────
function _cleanAuthDate(d) {
  if (!d) return '';
  var m = String(d).match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : String(d).slice(0, 10);
}

// 날짜를 엄격하게 읽음: 'YYYY-MM-DD…' 또는 'MM/DD/YYYY' → 실제 있는 달력 날짜만 'YYYY-MM-DD', 아니면 '' (QA-005)
function _authParseDate(v) {
  var s = String(v == null ? '' : v).trim(), y, mo, d, m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) { y = +m[3]; mo = +m[1]; d = +m[2]; }
  else return '';
  var t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return '';
  return t.toISOString().slice(0, 10);
}
// 달력 날짜 차이 (일) — 서머타임과 관계없이 정확히
function _authDayDiff(fromISO, toISO) {
  var a = fromISO.split('-').map(Number), b = toISO.split('-').map(Number);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}
function _authTodayISO() { return new Date().toLocaleDateString('sv-SE'); }
// 'active' | 'soon' | 'expired' | 'invalid'(만료일을 날짜로 읽을 수 없음 → 확인 필요) | 수동 상태(hold 등)
function authStatus(endDate, manualStatus) {
  if (manualStatus && manualStatus !== 'Active') return manualStatus.toLowerCase();
  if (endDate == null || String(endDate).trim() === '') return 'active'; // 만료일 없음: 예전과 같이 유효로 봄
  var end = _authParseDate(endDate);
  if (!end) return 'invalid';
  var diff = _authDayDiff(_authTodayISO(), end);
  if (diff < 0)   return 'expired';
  if (diff <= 30) return 'soon';
  return 'active';
}

// Display-only replacement detection. Never changes stored AUTH status or usage.
function authReplacementDate(value) {
  var day=_cleanAuthDate(value);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return '';
  var parsed=new Date(day+'T00:00:00Z');
  return !isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===day?day:'';
}
function authReplacementKey(value){return String(value==null?'':value).trim().replace(/\s+/g,' ').toLowerCase();}
function authReplacementMember(value) {
  var id=String(value==null?'':value).trim();if(!id)return '';
  var matches=(typeof MEMBERS!=='undefined'?MEMBERS:[]).filter(function(m){return [String(m.id),String(m.medicaid||'')].includes(id);});
  // Ambiguous aliases must not silence a warning.
  if(matches.length>1)return '';
  return matches.length?'member:'+String(matches[0].id):'id:'+id;
}
function authCurrentReplacement(a,rows,day) {
  day=day||new Date().toLocaleDateString('sv-SE');
  var start=authReplacementDate(a.startDate),end=authReplacementDate(a.endDate),member=authReplacementMember(a.memberId);
  var keys=['insurer','serviceType','serviceCode'];
  if(!start||!end||end>=day||!member||keys.some(function(k){return !authReplacementKey(a[k]);}))return null;
  return (rows||[]).filter(function(next){
    if(next===a||(a.id&&String(next.id)===String(a.id)))return false;
    if(authReplacementMember(next.memberId)!==member||keys.some(function(k){return authReplacementKey(next[k])!==authReplacementKey(a[k]);}))return false;
    var status=authReplacementKey(next.status),from=authReplacementDate(next.startDate),to=authReplacementDate(next.endDate);
    return (!status||status==='active')&&from&&to&&from>start&&from<=day&&to>=day;
  }).sort(function(x,y){return authReplacementDate(y.startDate).localeCompare(authReplacementDate(x.startDate));})[0]||null;
}
// 보험사가 변경해서 다시 보낸 Auth 연결 ('대체원본ID') — 새 Auth가 시작일부터 우선, 기존 Auth는 그대로 보관
function authReplacedBy(a){
  if(!a||!a.id)return null;
  return AUTH_LIST.filter(function(x){return x.replacesId&&String(x.replacesId)===String(a.id)&&!/hold|cancel/i.test(x.status||'');})
    .sort(function(x,y){return authReplacementDate(x.startDate).localeCompare(authReplacementDate(y.startDate));})[0]||null;
}
function authReplacesOf(a){return a&&a.replacesId?AUTH_LIST.find(function(x){return String(x.id)===String(a.replacesId);})||null:null;}
function _authMD(d){d=_cleanAuthDate(d);return d?d.slice(5).replace('-','/'):'';}
function authDisplayStatus(a) {
  var by=authReplacedBy(a),today=new Date().toLocaleDateString('sv-SE');
  if(by&&authReplacementDate(by.startDate)&&authReplacementDate(by.startDate)<=today)return 'replaced';
  var status=authStatus(a.endDate,a.status);
  return status==='expired'&&authCurrentReplacement(a,AUTH_LIST)?'replaced':status;
}
function authStatusBadge(a) {
  var by=authReplacedBy(a),src=authReplacesOf(a),extra='';
  if(src)extra+=' <span class="badge" style="background:#E6F1FB;color:#0C447C">🔄 변경 Auth (기존 #'+(src.authNo||'')+' 대체)</span>';
  else if(a.replacesId)extra+=' <span class="badge" style="background:#E6F1FB;color:#0C447C">🔄 변경 Auth</span>';
  if(by){
    var future=authReplacementDate(by.startDate)>new Date().toLocaleDateString('sv-SE');
    return '<span class="badge" style="background:#F1F4F8;color:#617087">🔄 '+(future?'변경 Auth 예정':'새 Auth로 대체됨')+' (#'+(by.authNo||'')+', '+_authMD(by.startDate)+'~) · 기존 기록 보관</span>'+(future?' '+_authStatusBadgeBase(a):'')+extra;
  }
  return _authStatusBadgeBase(a)+extra;
}
function _authStatusBadgeBase(a) {
  var s    = authStatus(a.endDate,a.status);
  if (s === 'expired' && authCurrentReplacement(a,AUTH_LIST)) s = 'replaced';
  var cleanEnd = _authParseDate(a.endDate);
  var diff = cleanEnd ? _authDayDiff(_authTodayISO(), cleanEnd) : 0;
  if (s === 'invalid')  return '<span class="badge b-warn">⚠️ 만료일 확인 필요 (' + String(a.endDate || '').slice(0, 20).replace(/[<>&"]/g, '') + ')</span>';
  if (s === 'replaced') return '<span class="badge" style="background:#F1F4F8;color:#617087">새 AUTH로 대체됨 · 이전 이력</span>';
  if (s === 'hold')     return '<span class="badge b-warn">⏸️ Hold</span>';
  if (s === 'modified') return '<span class="badge b-warn">🔄 Modified</span>';
  if (s === 'expired')  return '<span class="badge b-red">❌ 만료됨</span>';
  if (s === 'soon')     return '<span class="badge b-warn">⚠️ ' + diff + '일 후 만료</span>';
  return '<span class="badge b-ok">✅ 유효 (' + diff + '일)</span>';
}

// ── 서비스코드 자동 설정 ─────────────────────────────────────
function autoServiceCode() {
  var ins  = (document.getElementById('auth-insurer')     || {}).value || '';
  var type = (document.getElementById('auth-service-type')|| {}).value || '';
  var code = '';
  if (type === 'SDC') {
    code = ins.toLowerCase().includes('senior whole') ? 'S5102' : 'S5105';
  } else if (type === 'Transportation') {
    code = ins.toLowerCase().includes('centerlight') ? 'T2003' : 'A0100';
  }
  var el = document.getElementById('auth-service-code');
  if (el) el.value = code;
}

// ── 필터 ─────────────────────────────────────────────────────
var _authFilter = 'all';
function setAuthFilter(f, el) {
  _authFilter = f;
  document.querySelectorAll('#panel-authorization .fpill').forEach(function(p){ p.classList.remove('active'); });
  el.classList.add('active');
  renderAuthList();
}

// ── 렌더링 ───────────────────────────────────────────────────
function renderAuthList() {
  var q    = ((document.getElementById('auth-search') || {}).value || '').toLowerCase();
  var list = AUTH_LIST.filter(function(a) {
    var m     = MEMBERS.find(function(x){ return x.id === a.memberId; });
    var name  = m ? (m.kr + ' ' + m.en) : '';
    var match = !q || name.toLowerCase().includes(q) || (a.authNo || '').includes(q);
    var s     = authDisplayStatus(a);
    return match && (_authFilter === 'all' || _authFilter === s);
  });

  // 통계
  var counts = { active:0, hold:0, soon:0, expired:0, invalid:0 };
  AUTH_LIST.forEach(function(a) {
    var s = authDisplayStatus(a);
    if(s==='replaced')return;
    if (counts[s] !== undefined) counts[s]++;
    else counts.active++;
  });
  var el;
  el = document.getElementById('auth-active'); if (el) el.textContent = counts.active;
  el = document.getElementById('auth-soon');   if (el) el.textContent = counts.soon;
  el = document.getElementById('auth-exp');    if (el) el.textContent = counts.expired;
  el = document.getElementById('auth-hold');   if (el) el.textContent = counts.hold;

  updateAuthAlert(counts.soon, counts.expired, counts.invalid);

  // 만료일 오름차순 정렬
  list.sort(function(a, b) { return (a.endDate || '') < (b.endDate || '') ? -1 : 1; });

  var html = '';
  if (!list.length) { html = '<div class="empty-msg">Auth 기록이 없어요</div>'; }

  list.forEach(function(a) {
    var m      = MEMBERS.find(function(x){ return x.id === a.memberId; });
    var mname  = m ? (m.kr + ' ' + m.en) : '(알 수 없음)';
    var s      = authDisplayStatus(a);
    var border = s === 'expired' ? 'border:1.5px solid #FF3B30' :
                 s === 'soon' || s === 'invalid' ? 'border:1.5px solid #FF9500' :
                 s === 'hold'    ? 'border:1.5px solid #5856D6' : '';

    // 출석요일 vs Auth요일 불일치 체크
    var dayWarn = '';
    if (s !== 'replaced' && m && m.days && a.serviceType === 'SDC') {
      var authDays = [];
      if (a.dayMon !== '0') authDays.push('Mon');
      if (a.dayTue !== '0') authDays.push('Tue');
      if (a.dayWed !== '0') authDays.push('Wed');
      if (a.dayThu !== '0') authDays.push('Thu');
      if (a.dayFri !== '0') authDays.push('Fri');
      var mDays = m.days.filter(function(d){ return ['Mon','Tue','Wed','Thu','Fri','Sat'].includes(d); });
      var mismatch = authDays.some(function(d){ return !mDays.includes(d); }) ||
                     mDays.some(function(d){ return !authDays.includes(d); });
      if (mismatch && authDays.length > 0) dayWarn = ' <span style="color:#FF3B30;font-size:10px">⚠️ 출석요일 불일치</span>';
    }

    // 요일 표시
    var dayStr = '';
    var hasDays = ['Mon','Tue','Wed','Thu','Fri','Sat'].some(function(d){ return (a['day'+d]||'0') !== '0'; });
    if (hasDays) {
      ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d) {
        var val = a['day'+d] || '0';
        if (val !== '0') dayStr += '<span style="background:#E6F1FB;color:#185FA5;border-radius:5px;padding:1px 5px;font-size:10px;font-weight:700;margin-right:2px">' + d + (val !== '1' ? '×'+val : '') + '</span>';
      });
    } else if (a.freqPerWeek) {
      dayStr += '<span style="background:#F2F2F7;color:#8E8E93;border-radius:5px;padding:1px 6px;font-size:10px;margin-right:2px">주 ' + a.freqPerWeek + '회 (요일 미지정)</span>';
    }

    html += '<div class="log-card" style="' + border + '">'
      + '<div class="log-top"><div class="log-name">' + mname + '</div>' + authStatusBadge(a) + '</div>'
      + '<div style="font-size:12px;color:#3C3C43;margin:4px 0"><b>' + (a.insurer||'') + '</b>'
      + ' &nbsp;·&nbsp; <b>' + (a.serviceType||'') + '</b>'
      + ' &nbsp;·&nbsp; Auth#: <b>' + (a.authNo||'—') + '</b>'
      + ' &nbsp;·&nbsp; ' + (a.serviceCode||'') + '</div>'
      + '<div style="font-size:11px;color:#8E8E93">'
      + _cleanAuthDate(a.startDate) + ' ~ ' + _cleanAuthDate(a.endDate)
      + (a.totalQty ? ' &nbsp;·&nbsp; 총 <b>' + a.totalQty + '</b>' + (a.qtyUnit||'') : '')
      + (a.freqPerWeek ? ' &nbsp;·&nbsp; 주 <b>' + a.freqPerWeek + '</b>회' : '')
      + '</div>'
      + (dayStr ? '<div style="margin-top:4px">' + dayStr + dayWarn + '</div>' : '')
      + (a.careManager ? '<div style="font-size:11px;color:#8E8E93;margin-top:3px">케어매니저: ' + a.careManager + '</div>' : '')
      + (a.note ? '<div style="font-size:11px;color:#D85A30;margin-top:3px">📝 ' + a.note + '</div>' : '')
      + '<div id="auth-usage-' + a.id + '" style="display:none"></div>'
      + '<div class="log-actions" style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">'
      + '<button class="btn-sm" onclick="editAuth(\'' + a.id + '\')">✏️ 수정</button>'
      + '<button class="btn-sm" onclick="calcAuthUsage(\'' + a.id + '\',this)" style="background:#E1F5EE;color:#0F6E56">📊 사용량</button>'
      + '<button class="btn-sm" onclick="changeAuthStatus(\'' + a.id + '\')" style="background:#EDE9FE;color:#5856D6">● 상태</button>'
      + (a.pdfLink ? '<button class="btn-sm" onclick="window.open(\'' + a.pdfLink + '\',\'_blank\')" style="background:#E1F5EE;color:#0F6E56">📄 PDF</button>' : '')
      + '<button class="btn-danger" onclick="deleteAuth(\'' + a.id + '\')">삭제</button>'
      + '</div></div>';
  });

  var el4 = document.getElementById('auth-list'); if (el4) el4.innerHTML = html;
}

// ── 상태 변경 ─────────────────────────────────────────────────
async function changeAuthStatus(id) {
  var a = AUTH_LIST.find(function(x){ return x.id === id; });
  if (!a) return;
  var options = ['Active', 'Hold', 'Modified', 'Expired'];
  var current = a.status || 'Active';
  var next = options[(options.indexOf(current) + 1) % options.length];
  if (!confirm(current + ' → ' + next + ' 로 변경하시겠어요?')) return;
  try{await SheetsAPI.saveAuth(Object.assign({},a,{status:next}),true);}
  catch(e){alert('❌ AUTH 상태 저장 실패: '+e.message);return;}
  a.status=next;
  renderAuthList();
}

// ── Auth 모달 ─────────────────────────────────────────────────
function openAuthModal(id) {
  document.getElementById('auth-modal-title').textContent = id ? '✏️ Auth 수정' : '➕ Auth 추가';
  document.getElementById('auth-edit-id').value = id || '';
  document.getElementById('auth-number').value     = '';
  document.getElementById('auth-start').value      = '';
  document.getElementById('auth-end').value        = '';
  document.getElementById('auth-total-qty').value  = '';
  document.getElementById('auth-freq').value       = '';
  document.getElementById('auth-care-mgr').value   = '';
  document.getElementById('auth-diag-code').value  = '';
  document.getElementById('auth-note').value       = '';
  document.getElementById('auth-pdf-link').value   = '';
  document.getElementById('auth-pdf-status').textContent = '';
  ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d){
    var el = document.getElementById('auth-day-'+d.toLowerCase()); if(el) el.value = '0';
  });
  resetMSel('auth');
  var oldSel = document.getElementById('auth-member-selected'); if (oldSel) oldSel.style.display = 'none';
  var rep = document.getElementById('auth-replaces'); if (rep) { rep.innerHTML = '<option value="">— 해당 없음 (새 Auth) —</option>'; rep.value = ''; }

  if (id) {
    var a = AUTH_LIST.find(function(x){ return x.id === id; });
    if (a) {
      document.getElementById('auth-insurer').value       = a.insurer || 'Anthem MLTC';
      document.getElementById('auth-service-type').value  = a.serviceType || 'SDC';
      document.getElementById('auth-service-code').value  = a.serviceCode || '';
      document.getElementById('auth-qty-unit').value      = a.qtyUnit || 'Day';
      document.getElementById('auth-status-sel').value    = a.status || 'Active';
      document.getElementById('auth-number').value        = a.authNo || '';
      document.getElementById('auth-start').value         = toDisplayDate(a.startDate || '');
      document.getElementById('auth-end').value           = toDisplayDate(a.endDate   || '');
      document.getElementById('auth-total-qty').value     = a.totalQty || '';
      document.getElementById('auth-freq').value          = a.freqPerWeek || '';
      document.getElementById('auth-care-mgr').value      = a.careManager || '';
      document.getElementById('auth-diag-code').value     = a.diagCode || '';
      document.getElementById('auth-note').value          = a.note || '';
      document.getElementById('auth-pdf-link').value      = a.pdfLink || '';
      authFillReplaces(a.memberId, a.id, a.replacesId || '');
      if (a.pdfLink) document.getElementById('auth-pdf-status').textContent = '✅ PDF 첨부됨';
      ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d){
        var el = document.getElementById('auth-day-'+d.toLowerCase());
        if(el) el.value = a['day'+d] || '0';
      });
      // 예전에 Medicaid 번호로 저장된 Auth도 내부 ID 멤버로 선택 (요일은 이 Auth에 저장된 값 유지)
      resetMSel('auth', a.memberId, true);
      if (!getMSel('auth')) alert('이 Auth의 멤버(' + a.memberId + ')를 멤버 목록에서 찾지 못했습니다. 멤버를 다시 선택해주세요.');
    }
  }
  openOv('ov-auth');
}

// 멤버 카드에서 "Auth 추가"를 누르면 그 멤버가 미리 선택된 채로 새 Auth 모달을 엶
function openAuthModalForMember(mid) {
  openAuthModal(); // 새 Auth 모달 초기화(빈 값)
  pickMSel('auth', mid); // 선택 + 멤버 출석요일 자동 반영
}

// 멤버를 고르면 그 멤버의 출석요일을 Auth 요일 칸에 반영
function authApplyMemberDays(m) {
  if (!m || !m.days) return;
  ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d){
    var el = document.getElementById('auth-day-'+d.toLowerCase());
    if (el) el.value = m.days.includes(d) ? '1' : '0';
  });
}

function filterAuthMemberList() { filterMSel('auth'); }

// ── PDF 업로드 → Drive ────────────────────────────────────────
async function uploadAuthPDF() {
  var fileInput = document.getElementById('auth-pdf-file');
  var statusEl  = document.getElementById('auth-pdf-status');
  if (!fileInput || !fileInput.files || !fileInput.files[0]) { alert('PDF 파일을 선택해주세요'); return; }

  var file = fileInput.files[0];
  if (!file.name.toLowerCase().endsWith('.pdf')) { alert('PDF 파일만 업로드 가능해요'); return; }

  var selVal  = getMSel('auth');
  var m       = MEMBERS.find(function(x){ return x.id===selVal; });
  var mName   = m ? m.kr : 'Unknown';
  var authNo  = (document.getElementById('auth-number') || {}).value || 'AUTH';

  statusEl.textContent = '⏳ Drive에 업로드 중...';

  try {
    var base64 = await new Promise(function(resolve, reject) {
      var reader = new FileReader();
      reader.onload = function(e) { resolve(e.target.result.split(',')[1]); };
      reader.onerror = function() { reject(new Error('파일 읽기 실패')); };
      reader.readAsDataURL(file);
    });

    var res = await SheetsAPI.post({
      action:     'savePDF',
      memberId:   selVal || 'auth',
      memberName: mName,
      fileType:   'Auth_' + authNo,
      base64Data: base64,
      author:     (_currentUser && _currentUser.name) || 'Staff',
    });

    if (res && res.ok && res.data && res.data.url) {
      document.getElementById('auth-pdf-link').value = res.data.url;
      statusEl.textContent = '✅ PDF 업로드 완료! (' + mName + ')';
    } else {
      statusEl.textContent = '❌ 업로드 실패 — Drive 권한 확인 필요';
      console.error('savePDF 응답:', res);
    }
  } catch(e) {
    statusEl.textContent = '❌ 오류: ' + e.message;
  }
}

// ── AI 자동읽기 ───────────────────────────────────────────────
async function aiReadAuthPDF() {
  var fileInput = document.getElementById('auth-pdf-file');
  var statusEl  = document.getElementById('auth-pdf-status');
  if (!fileInput || !fileInput.files || !fileInput.files[0]) { alert('PDF 파일을 먼저 선택해주세요'); return; }

  statusEl.textContent = '⏳ AI가 Auth 정보 읽는 중...';

  try {
    var file = fileInput.files[0];
    var base64 = await new Promise(function(resolve, reject) {
      var reader = new FileReader();
      reader.onload = function(e) { resolve(e.target.result.split(',')[1]); };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    var prompt = 'This is an insurance authorization PDF. Extract info and return ONLY JSON with these keys:\n'
      + '{\n'
      + '  "authNo": "authorization number",\n'
      + '  "memberName": "member last name, first name",\n'
      + '  "medicaidId": "medicaid number",\n'
      + '  "insurer": "insurance company name (Anthem/Centerlight/Senior Whole Health)",\n'
      + '  "serviceType": "SDC or Transportation",\n'
      + '  "serviceCode": "procedure code: S5105 S5102 T2003 A0100",\n'
      + '  "startDate": "YYYY-MM-DD",\n'
      + '  "endDate": "YYYY-MM-DD",\n'
      + '  "totalQty": "number only",\n'
      + '  "qtyUnit": "Day or Trip",\n'
      + '  "freqPerWeek": "trips or days per week as number",\n'
      + '  "daysSpecified": true or false (true only if specific days Mon/Tue/etc are listed),\n'
      + '  "dayMon": "number of units on Monday (0 if not approved, 1 for SDC, 2 for round-trip transport). Use 0 if days not specified",\n'
      + '  "dayTue": "same as dayMon",\n'
      + '  "dayWed": "same as dayMon",\n'
      + '  "dayThu": "same as dayMon",\n'
      + '  "dayFri": "same as dayMon",\n'
      + '  "status": "Active or Hold",\n'
      + '  "careManager": "care manager name or empty string",\n'
      + '  "diagCode": "primary diagnosis ICD-10 code only, e.g. M150 (no description text, no dots)"\n'
      + '}\n'
      + 'IMPORTANT: If only total weekly frequency is given (e.g. "8 per week") without specific day breakdown, set daysSpecified=false and all day values to 0.\n'
      + 'Return only JSON, no explanation.';

    // Apps Script 경유 (CORS 우회)
    var res = await SheetsAPI.post({
      action: 'aiReadAuth',
      base64Data: base64,
      prompt: prompt
    });

    if (!res || !res.ok || !res.data || !res.data.success) {
      throw new Error(res && res.data && res.data.error ? res.data.error : 'Apps Script 오류');
    }
    var data = res.data.result;

    // 폼에 자동 채우기
    if (data.authNo)      document.getElementById('auth-number').value    = data.authNo;
    if (data.startDate)   document.getElementById('auth-start').value     = toDisplayDate(data.startDate);
    if (data.endDate)     document.getElementById('auth-end').value       = toDisplayDate(data.endDate);
    if (data.totalQty)    document.getElementById('auth-total-qty').value = data.totalQty;
    if (data.freqPerWeek) document.getElementById('auth-freq').value      = data.freqPerWeek;
    if (data.careManager) document.getElementById('auth-care-mgr').value  = data.careManager;
    if (data.diagCode)     document.getElementById('auth-diag-code').value = data.diagCode;
    if (data.serviceType) document.getElementById('auth-service-type').value = data.serviceType;
    if (data.serviceCode) document.getElementById('auth-service-code').value = data.serviceCode;
    if (data.qtyUnit)     document.getElementById('auth-qty-unit').value  = data.qtyUnit;
    if (data.status)      document.getElementById('auth-status-sel').value = data.status;

    // 요일 — 미지정이면 0으로, 지정이면 해당값
    var daysSpecified = data.daysSpecified !== false; // 기본 true
    ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d) {
      var el = document.getElementById('auth-day-'+d.toLowerCase());
      if (el) el.value = daysSpecified && data['day'+d] !== undefined ? String(data['day'+d]) : '0';
    });

    // 요일 미지정인 경우 모두 0으로 재설정
    if (data.daysSpecified === false || data.daysSpecified === 'false') {
      ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d){
        var el = document.getElementById('auth-day-'+d.toLowerCase());
        if (el) el.value = '0';
      });
      statusEl.textContent = '✅ AI 읽기 완료 (요일 미지정 — 주 '+data.freqPerWeek+'회로만 표시)';
    }
    // 미지정인 경우 안내
    if (!daysSpecified) {
      statusEl.textContent = '✅ AI 읽기 완료! ⚠️ 요일 미지정 — 멤버 출석요일 기준으로 직접 입력하세요.';
    }

    // 보험사 매핑
    if (data.insurer) {
      var ins = data.insurer.toLowerCase();
      var sel = document.getElementById('auth-insurer');
      if (sel) {
        if (ins.includes('centerlight') || ins.includes('cl ')) sel.value = 'Centerlight PACE';
        else if (ins.includes('senior whole') || ins.includes('swh') || ins.includes('molina')) sel.value = 'Senior Whole Health';
        else if (ins.includes('anthem')) sel.value = 'Anthem MLTC';
      }
    }

    // 멤버 자동 매칭 (Medicaid ID로)
    if (data.medicaidId) {
      var matched = MEMBERS.find(function(x){ return (x.medicaid||'').toUpperCase() === data.medicaidId.toUpperCase(); });
      if (matched) {
        pickMSel('auth', matched.id); // 자동매칭 (선택 표시 + 요일 반영)
      }
    }

    statusEl.textContent = '✅ AI 읽기 완료! 내용 확인 후 저장하세요.';
  } catch(e) {
    statusEl.textContent = '❌ AI 읽기 실패: ' + e.message;
    console.error('AI Auth read:', e);
  }
}

// ── 저장 ─────────────────────────────────────────────────────
async function saveAuth() {
  var memberId = getMSel('auth');
  var authNo   = (document.getElementById('auth-number')    || {}).value.trim();
  var startRaw = (document.getElementById('auth-start')     || {}).value.trim();
  var endRaw   = (document.getElementById('auth-end')       || {}).value.trim();

  if (!memberId) { alert('멤버를 선택해주세요. (검색 후 목록에서 이름을 눌러주세요)'); return; }
  if (!authNo)   { alert('Auth# 을 입력해주세요'); return; }
  if (!startRaw || !endRaw) { alert('시작일과 종료일을 입력해주세요'); return; }

  // PDF 파일이 선택되어 있는데 아직 Drive에 업로드 안 됐으면 자동으로 먼저 업로드
  var pdfFileEl = document.getElementById('auth-pdf-file');
  var pdfLinkEl = document.getElementById('auth-pdf-link');
  if (pdfFileEl && pdfFileEl.files && pdfFileEl.files[0] && (!pdfLinkEl || !pdfLinkEl.value)) {
    await uploadAuthPDF();
  }

  var startDate = parseDate(startRaw);
  var endDate   = parseDate(endRaw);
  if (!startDate || !endDate) { alert('날짜 형식이 맞지 않아요 (MM/DD/YYYY)'); return; }
  if (!_authParseDate(startDate) || !_authParseDate(endDate)) { alert('달력에 없는 날짜예요 (예: 02/30). 시작일·만료일을 확인해주세요 (MM/DD/YYYY)'); return; }

  var editId = (document.getElementById('auth-edit-id') || {}).value;

  function gv(id) { var el=document.getElementById(id); return el?el.value.trim():''; }

  var entry = {
    id:          editId || ('auth_' + Date.now()),
    memberId:    memberId,
    insurer:     gv('auth-insurer'),
    authNo:      authNo,
    serviceType: gv('auth-service-type'),
    serviceCode: gv('auth-service-code'),
    startDate:   startDate,
    endDate:     endDate,
    totalQty:    gv('auth-total-qty'),
    qtyUnit:     gv('auth-service-type')==='SDC'?'date':gv('auth-qty-unit'),
    freqPerWeek: gv('auth-freq'),
    dayMon:      gv('auth-day-mon'),
    dayTue:      gv('auth-day-tue'),
    dayWed:      gv('auth-day-wed'),
    dayThu:      gv('auth-day-thu'),
    dayFri:      gv('auth-day-fri'),
    status:      gv('auth-status-sel'),
    careManager: gv('auth-care-mgr'),
    diagCode:    gv('auth-diag-code').toUpperCase(),
    pdfLink:     gv('auth-pdf-link'),
    note:        gv('auth-note'),
    replacesId:  gv('auth-replaces'),
    updatedAt:   new Date().toISOString(),
  };
  if (entry.replacesId && String(entry.replacesId) === String(entry.id)) entry.replacesId = '';
  // 같은 멤버에게 같은 Auth 번호가 이미 있으면: 보험사 변경인지 오타 수정인지 확인
  if (!editId && !entry.replacesId) {
    var normNo = function (v) { return String(v || '').replace(/\s+/g, '').toUpperCase(); };
    var same = AUTH_LIST.find(function (x) { return String(x.memberId) === String(memberId) && normNo(x.authNo) === normNo(authNo); });
    if (same) {
      if (!confirm('같은 Auth# (' + authNo + ')가 이미 있습니다: ' + (same.startDate || '') + ' ~ ' + (same.endDate || '') + '\n\n보험사가 변경해서 다시 보낸 Auth인가요?\n\n확인 = 기존 Auth는 그대로 보관하고 "변경 Auth"로 새로 저장 (새 Auth가 시작일부터 우선)\n취소 = 저장하지 않음 (단순 오타라면 기존 Auth의 수정 버튼으로 고치세요)')) return;
      entry.replacesId = same.id;
    }
  }

  try{await SheetsAPI.saveAuth(entry,!!editId);}
  catch(e){alert('❌ AUTH 저장 실패: '+e.message);return;}
  if (editId) {
    var idx = AUTH_LIST.findIndex(function(x){ return x.id === editId; });
    if (idx >= 0) AUTH_LIST[idx] = entry; else AUTH_LIST.push(entry);
  } else {
    AUTH_LIST.push(entry);
  }

  closeOv('ov-auth');
  renderAuthList();
}

function editAuth(id)   { openAuthModal(id); }

async function deleteAuth(id) {
  if (!confirm('삭제하시겠어요?')) return;
  try{await SheetsAPI.delete('auth',id);}catch(e){alert('❌ AUTH 삭제 실패: '+e.message);return;}
  AUTH_LIST=AUTH_LIST.filter(function(x){return x.id!==id;});
  renderAuthList();
}

// ── Auth 만료 경고 (대시보드용) ──────────────────────────────
function updateAuthAlert(soon, expired, invalid) {
  var el = document.getElementById('ds-auth-alert');
  if (!el) return;
  if (!soon && !expired && !invalid) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.innerHTML = '<div class="dt-alert-title"><span class="dt-icon dt-amber" aria-hidden="true">🔑</span><strong>AUTH 알림</strong><button type="button" class="dt-button dt-link" onclick="goTab(\'authorization\',null)">전체 보기 ↗</button></div>'
    + '<div class="dt-alert-counts">'
    + '<button type="button" class="dt-alert-item dt-red" onclick="goTab(\'authorization\',null)"><span>만료</span><strong>'+Number(expired||0)+'<small>건</small></strong><span aria-hidden="true">›</span></button>'
    + '<button type="button" class="dt-alert-item dt-amber" onclick="goTab(\'authorization\',null)"><span>30일 내 만료</span><strong>'+Number(soon||0)+'<small>건</small></strong><span aria-hidden="true">›</span></button>'
    + (invalid ? '<button type="button" class="dt-alert-item dt-amber" onclick="goTab(\'authorization\',null)"><span>만료일 확인 필요</span><strong>'+Number(invalid)+'<small>건</small></strong><span aria-hidden="true">›</span></button>' : '')
    + '</div>';
}

// ── 요일 자동채우기 ───────────────────────────────────────────
function autoFillAuthDays(mode) {
  var mid = getMSel('auth');
  var m   = mid ? MEMBERS.find(function(x){ return x.id===mid; }) : null;
  var days = m ? (m.days || []) : [];

  ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d) {
    var el  = document.getElementById('auth-day-'+d.toLowerCase());
    if (!el) return;
    if (mode === 'clear') {
      el.value = '0';
    } else if (mode === 'sdc') {
      el.value = days.includes(d) ? '1' : '0';
    } else if (mode === 'trans') {
      // 교통 왕복: 출석요일×2
      el.value = days.includes(d) ? '2' : '0';
    }
  });

    // 요일 미지정인 경우 모두 0으로 재설정
    if (data.daysSpecified === false || data.daysSpecified === 'false') {
      ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d){
        var el = document.getElementById('auth-day-'+d.toLowerCase());
        if (el) el.value = '0';
      });
      statusEl.textContent = '✅ AI 읽기 완료 (요일 미지정 — 주 '+data.freqPerWeek+'회로만 표시)';
    }

  // freqPerWeek 자동계산
  if (mode !== 'clear') {
    var total = 0;
    ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d) {
      var el = document.getElementById('auth-day-'+d.toLowerCase());
      if (el) total += parseInt(el.value) || 0;
    });

    // 요일 미지정인 경우 모두 0으로 재설정
    if (data.daysSpecified === false || data.daysSpecified === 'false') {
      ['Mon','Tue','Wed','Thu','Fri','Sat'].forEach(function(d){
        var el = document.getElementById('auth-day-'+d.toLowerCase());
        if (el) el.value = '0';
      });
      statusEl.textContent = '✅ AI 읽기 완료 (요일 미지정 — 주 '+data.freqPerWeek+'회로만 표시)';
    }
    var freqEl = document.getElementById('auth-freq');
    if (freqEl && total > 0) freqEl.value = total;
  }
}

// ══════════════════════════════════════════════════════════════
// Auth 사용량 계산 — 승인 수량 vs 실제 출석
// ══════════════════════════════════════════════════════════════
async function calcAuthUsage(authId, btn) {
  var a = AUTH_LIST.find(function(x){ return x.id === authId; });
  if (!a || !a.startDate || !a.endDate) { alert('Auth 기간 정보가 없어요'); return; }

  if (btn) { btn.textContent = '⏳ 계산 중...'; btn.disabled = true; }

  try {
    // Auth 기간의 출결 데이터 로드 (오늘까지만)
    var today = new Date().toLocaleDateString('sv-SE');
    var rangeEnd = a.endDate < today ? a.endDate : today;
    var rows=(await SheetsAPI.readByRange('출결',a.startDate,rangeEnd)).data;
    var member=MEMBERS.find(function(m){return String(m.id)===String(a.memberId)||String(m.medicaid)===String(a.memberId);})||{id:a.memberId};
    var usage=wfUsage(rows,a,member);
    var used=usage.used;
    var total = parseInt(a.totalQty) || 0;
    var remaining = total - used;
    var pct = total > 0 ? Math.round(used / total * 100) : 0;

    // 남은 기간 계산
    var endISO = _authParseDate(a.endDate);
    var daysLeft = endISO ? Math.max(0, _authDayDiff(today, endISO)) : 0;

    var color = pct >= 90 ? '#FF3B30' : pct >= 70 ? '#FF9500' : '#34C759';
    var unit = a.qtyUnit || (a.serviceType === 'Transportation' ? 'Trip' : 'Day');

    var el = document.getElementById('auth-usage-' + authId);
    if (el) {
      el.style.display = 'block';
      el.innerHTML = '<div style="background:#F2F2F7;border-radius:8px;padding:8px 10px;margin-top:6px;font-size:11px">'
        + '<div style="display:flex;justify-content:space-between;margin-bottom:4px">'
        + '<span>승인 연결 확인분 (미확인 '+usage.unassigned+'일): <b>' + used + '</b>/' + total + ' ' + unit + ' (' + pct + '%)</span>'
        + '<span style="color:' + color + ';font-weight:700">남음: ' + remaining + ' ' + unit + '</span>'
        + '</div>'
        + '<div style="background:#E5E5EA;border-radius:4px;height:6px;overflow:hidden">'
        + '<div style="background:' + color + ';height:100%;width:' + Math.min(100,pct) + '%"></div>'
        + '</div>'
        + '<div style="color:#8E8E93;margin-top:4px">만료까지 ' + daysLeft + '일 남음'
        + (remaining <= 0 ? ' · <b style="color:#FF3B30">⚠️ 승인수량 소진!</b>' : '')
        + '</div>'
        + '</div>';
    }
    if (btn) { btn.textContent = '📊 사용량'; btn.disabled = false; }
  } catch(e) {
    alert('출결 데이터 로드 실패: ' + e.message);
    if (btn) { btn.textContent = '📊 사용량'; btn.disabled = false; }
  }
}

// 변경 Auth: 같은 멤버의 기존 Auth 목록 (자기 자신 제외)
function authFillReplaces(memberId, selfId, current) {
  var sel = document.getElementById('auth-replaces'); if (!sel) return;
  var mid = memberId || (typeof getMSel === 'function' ? getMSel('auth') : '');
  var list = AUTH_LIST.filter(function (x) { return mid && String(x.memberId) === String(mid) && String(x.id) !== String(selfId || ''); })
    .sort(function (a, b) { return String(b.startDate || '').localeCompare(String(a.startDate || '')); });
  sel.innerHTML = '<option value="">— 해당 없음 (새 Auth) —</option>' + list.map(function (x) {
    return '<option value="' + String(x.id).replace(/"/g, '&quot;') + '">#' + (x.authNo || '') + ' · ' + (x.serviceType || '') + ' · ' + (x.startDate || '') + ' ~ ' + (x.endDate || '') + '</option>';
  }).join('');
  sel.value = current || '';
}
