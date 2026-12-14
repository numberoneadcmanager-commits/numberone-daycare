// ══════════════════════════════════════════════════════════════
// 넘버원 어덜트 데이케어 — 로그 (Incident / Activity / Case)
// apps/logs.js
// ══════════════════════════════════════════════════════════════

// ── 탭 전환 ──────────────────────────────────────────────────
function showLog(tab) {
  ['incident','activity','caselog','transport'].forEach(t => {
    document.getElementById('lv-' + t).style.display = t === tab ? 'block' : 'none';
    document.getElementById('ltab-' + t).classList.toggle('active', t === tab);
  });
  if (tab === 'incident') renderIncidents();
  if (tab === 'activity') renderActivities();
  if (tab === 'caselog')  renderCases();
  if (tab === 'transport') { trpEnsureRange(); renderTransportLog(); loadTransportFromSheets(); trpExtraInit(); }
}

// ── Incident ─────────────────────────────────────────────────
function renderIncidents() {
  const from = document.getElementById('inc-from').value;
  const to   = document.getElementById('inc-to').value;
  let list   = [...incidents];
  if (from) list = list.filter(i => i['날짜'] >= from);
  if (to)   list = list.filter(i => i['날짜'] <= to);
  list.sort((a, b) => (b['날짜'] || '').localeCompare(a['날짜'] || ''));

  document.getElementById('inc-total').textContent   = list.length;
  document.getElementById('inc-serious').textContent = list.filter(i => i['심각도'] === 'Serious').length;
  document.getElementById('inc-mod').textContent     = list.filter(i => i['심각도'] === 'Moderate').length;
  document.getElementById('inc-minor').textContent   = list.filter(i => i['심각도'] === 'Minor').length;

  const sevBadge = s => s === 'Serious'
    ? '<span class="badge b-red">🔴 Serious</span>'
    : s === 'Moderate'
    ? '<span class="badge b-warn">🟡 Moderate</span>'
    : '<span class="badge b-ok">🟢 Minor</span>';
  const dohBadge = v => v === '보고 완료'
    ? '<span class="badge b-ok">DOH ✓</span>'
    : v === '미보고'
    ? '<span class="badge b-red">DOH 미보고</span>'
    : '<span class="badge b-gray">—</span>';

  document.getElementById('inc-list').innerHTML = list.length
    ? list.map(inc => `<div class="log-card ${inc['심각도'] === 'Serious' && inc['DOH보고'] === '미보고' ? 'followup-alert' : ''}">
        <div class="log-top"><div>
          <div class="log-name"><span class="av av-xs" style="background:#FAECE7;color:#993C1D">${(inc['한글이름'] || '?')[0]}</span>${inc['한글이름'] || '—'} ${sevBadge(inc['심각도'])}</div>
          <div class="log-date">${inc['날짜']} ${inc['시간'] || ''} · ${inc['유형'] || '—'} · ${inc['장소'] || '—'}</div>
        </div><div>${dohBadge(inc['DOH보고'])}</div></div>
        <div class="log-body">${inc['설명'] || ''}</div>
        ${inc['조치'] ? `<div class="log-body" style="color:#1C1C1E"><b>조치:</b> ${inc['조치']}</div>` : ''}
        <div class="log-footer">
          <span class="log-meta">목격자: ${inc['목격자'] || '—'} · ${inc['작성자'] || '—'}</span>
          <div class="log-actions">
            ${(typeof clIsCLMember==='function'&&clIsCLMember(inc['멤버ID'],String(inc['날짜']||'').slice(0,10))) ? `<button class="btn-sm" style="color:#0C447C" onclick="clDownloadIncident('${inc['ID']}')">CenterLight 양식</button>` : ''}
            ${inc['멤버ID'] && typeof incPrintFax === 'function' ? `<button class="btn-sm" style="color:#5856D6" onclick="incPrintFax('${inc['ID']}')">📠 팩스용 PDF</button>` : ''}
            <button class="btn-sm" onclick="editLog('incident','${inc['ID']}')">수정</button>
            <button class="btn-danger" onclick="delLog('incident','${inc['ID']}')">삭제</button>
          </div>
        </div>
      </div>`).join('')
    : '<div class="empty-msg">해당 기간 Incident 없음</div>';
}

function openIncModal(id = null) {
  editId = id;
  const inc = id ? incidents.find(i => i['ID'] === id) : null;
  document.getElementById('inc-date').value   = inc ? inc['날짜']   : todayISO;
  document.getElementById('inc-time').value   = inc ? inc['시간']   : new Date().toTimeString().slice(0, 5);
  document.getElementById('inc-sev').value    = inc ? inc['심각도'] : 'Minor';
  document.getElementById('inc-type').value   = inc ? (typeof clAppIncidentType==='function'?clAppIncidentType(inc['유형']):inc['유형']) : 'Fall';
  document.getElementById('inc-followup').value = inc ? (inc['후속조치'] || '') : '';
  document.getElementById('inc-clsite').value = inc ? (inc['CL사이트'] || '') : '';
  document.getElementById('inc-loc').value    = inc ? inc['장소']   : '';
  document.getElementById('inc-desc').value   = inc ? inc['설명']   : '';
  document.getElementById('inc-action').value = inc ? inc['조치']   : '';
  document.getElementById('inc-wit').value    = inc ? inc['목격자'] : '';
  document.getElementById('inc-doh').value    = inc ? inc['DOH보고']: '미보고';
  document.getElementById('inc-writer').value = inc ? inc['작성자'] : '';
  resetMSel('inc', inc ? String(inc['멤버ID'] || '') : '');
  if (typeof incAIReset === 'function') incAIReset(inc ? (inc['원문'] || '') : '');
  openOv('ov-inc');
}

async function saveIncident() {
  const mid = getMSel('inc');
  if (!mid && !confirm('멤버가 선택되지 않았습니다.\n특정 멤버와 관계없는 센터 Incident로 저장할까요?\n(멤버 관련이면 취소 후 목록에서 이름을 눌러주세요)')) return;
  const mem = MEMBERS.find(m => m.id === mid) || {};
  const data = {
    '날짜': gv('inc-date'), '시간': gv('inc-time'), '멤버ID': mid, '한글이름': mem.kr || '',
    '심각도': gv('inc-sev'), '유형': gv('inc-type'), '장소': gv('inc-loc'),
    '설명': gv('inc-desc'), '조치': gv('inc-action'), '목격자': gv('inc-wit'),
    'DOH보고': gv('inc-doh'), '작성자': gv('inc-writer'), '작성시각': new Date().toLocaleString('ko-KR'),
    '후속조치': gv('inc-followup'), 'CL사이트': gv('inc-clsite'),
    '원문': ((document.getElementById('inc-orig') || {}).value || ''),
  };
  // 사고 날짜 기준 보험사 (보험 변경 이력 반영)
  const memOn = (mid && typeof memberOn === 'function' && /^\d{4}-\d{2}-\d{2}$/.test(data['날짜'])) ? memberOn(mem, data['날짜']) : mem;
  if (memOn.ins === 'CLP' && (!data['후속조치'] || !data['CL사이트']) && !confirm('CenterLight 멤버입니다. 후속 조치 필요 여부와 Primary Site가 비어 있으면 CenterLight 양식에 빈칸이 생깁니다. 그래도 저장할까요?')) return;
  if (!data['날짜'] || !data['설명']) { alert('날짜와 내용을 입력해주세요.'); return; }
  data['ID']=editId||('INC'+Date.now());
  try{await syncLog('incident',data);}catch(e){alert('❌ 저장 실패: '+e.message);return;}
  var idx=incidents.findIndex(x=>x['ID']===data['ID']);
  if(idx>=0)incidents[idx]={...incidents[idx],...data};else incidents.unshift(data);
  saveToStorage(); closeOv('ov-inc'); renderIncidents(); updateDashNow();
  if (memOn.ins === 'CLP' && typeof clIncidentReminder === 'function') clIncidentReminder();
}

// ── Activity ─────────────────────────────────────────────────
function renderActivities() {
  const from = document.getElementById('act-from').value;
  const to   = document.getElementById('act-to').value;
  let list   = [...activities];
  if (from) list = list.filter(a => a['날짜'] >= from);
  if (to)   list = list.filter(a => a['날짜'] <= to);
  list.sort((a, b) => (b['날짜'] || '').localeCompare(a['날짜'] || ''));

  document.getElementById('act-today').textContent   = list.filter(a => a['날짜'] === todayISO).length;
  document.getElementById('act-week').textContent    = list.filter(a => a['날짜'] >= weekAgoISO).length;
  document.getElementById('act-refused').textContent = list.filter(a => (a['참여도'] || '').includes('Refused')).length;
  document.getElementById('act-total').textContent   = list.length;

  const pBadge = v => v && v.includes('Active')
    ? '<span class="badge b-ok">✅ Active</span>'
    : v && v.includes('Passive')
    ? '<span class="badge b-warn">🔶 Passive</span>'
    : v && v.includes('Refused')
    ? '<span class="badge b-red">❌ Refused</span>'
    : '<span class="badge b-gray">—</span>';

  document.getElementById('act-list').innerHTML = list.length
    ? list.map(act => `<div class="log-card">
        <div class="log-top"><div>
          <div class="log-name"><span class="av av-xs" style="background:#E6F1FB;color:#185FA5">${(act['한글이름'] || '?')[0]}</span>${act['한글이름'] || '—'} ${pBadge(act['참여도'])}</div>
          <div class="log-date">${act['날짜']} · ${act['카테고리'] || '—'}</div>
        </div></div>
        <div class="log-body"><b>${act['활동명'] || '—'}</b>${act['메모'] ? ' — ' + escapeHTML(act['메모']) : ''}</div>
        <div class="log-footer">
          <span class="log-meta">${act['작성자'] || '—'}</span>
          <div class="log-actions">
            <button class="btn-sm" onclick="editLog('activity','${act['ID']}')">수정</button>
            <button class="btn-danger" onclick="delLog('activity','${act['ID']}')">삭제</button>
          </div>
        </div>
      </div>`).join('')
    : '<div class="empty-msg">해당 기간 Activity 없음</div>';
}

function openActModal(id = null) {
  editId = id;
  const act = id ? activities.find(a => a['ID'] === id) : null;
  document.getElementById('act-date').value   = act ? act['날짜']    : todayISO;
  document.getElementById('act-cat').value    = act ? act['카테고리'] : '운동/신체';
  document.getElementById('act-name').value   = act ? act['활동명']  : '';
  document.getElementById('act-part').value   = act ? act['참여도']  : 'Active — 적극 참여';
  document.getElementById('act-memo').value   = act ? act['메모']    : '';
  document.getElementById('act-writer').value = act ? act['작성자']  : '';
  resetMSel('act', act ? String(act['멤버ID'] || '') : '');
  openOv('ov-act');
}

async function saveActivity() {
  const mid = getMSel('act');
  if (!mid) { alert('멤버를 선택해주세요. (검색 후 목록에서 이름을 눌러주세요)'); return; }
  const mem = MEMBERS.find(m => m.id === mid) || {};
  const data = {
    '날짜': gv('act-date'), '멤버ID': mid, '한글이름': mem.kr || '',
    '활동명': gv('act-name'), '카테고리': gv('act-cat'), '참여도': gv('act-part'),
    '메모': gv('act-memo'), '작성자': gv('act-writer'), '작성시각': new Date().toLocaleString('ko-KR'),
  };
  if (!data['날짜'] || !data['활동명']) { alert('날짜와 활동명을 입력해주세요.'); return; }
  data['ID']=editId||('ACT'+Date.now());
  try{await syncLog('activity',data);}catch(e){alert('❌ 저장 실패: '+e.message);return;}
  var idx=activities.findIndex(x=>x['ID']===data['ID']);
  if(idx>=0)activities[idx]={...activities[idx],...data};else activities.unshift(data);
  saveToStorage(); closeOv('ov-act'); renderActivities();
}

// ── Case Log ─────────────────────────────────────────────────
function renderCases() {
  const from = document.getElementById('case-from').value;
  const to   = document.getElementById('case-to').value;
  let list   = [...cases];
  if (from) list = list.filter(c => c['날짜'] >= from);
  if (to)   list = list.filter(c => c['날짜'] <= to);
  list.sort((a, b) => (b['날짜'] || '').localeCompare(a['날짜'] || ''));

  const fu = list.filter(c => c['팔로업날짜'] && c['팔로업날짜'] <= todayISO && c['상태'] !== '완료');
  document.getElementById('case-open').textContent  = list.filter(c => c['상태'] === '진행 중').length;
  document.getElementById('case-fu').textContent    = fu.length;
  document.getElementById('case-done').textContent  = list.filter(c => c['상태'] === '완료').length;
  document.getElementById('case-total').textContent = list.length;

  const stBadge = v => v === '완료'  ? '<span class="badge b-ok">✅ 완료</span>'
                     : v === '보류'  ? '<span class="badge b-gray">⏸ 보류</span>'
                     : '<span class="badge b-coral">🔄 진행 중</span>';
  const tyBadge = v => `<span class="badge b-purple">${v || '—'}</span>`;

  document.getElementById('case-list').innerHTML = list.length
    ? list.map(c => {
        const needFu = c['팔로업날짜'] && c['팔로업날짜'] <= todayISO && c['상태'] !== '완료';
        return `<div class="log-card ${needFu ? 'followup-alert' : ''}">
          <div class="log-top"><div>
            <div class="log-name"><span class="av av-xs" style="background:#EDE9FE;color:#4C1D95">${(c['한글이름'] || '?')[0]}</span>${c['한글이름'] || '—'} ${tyBadge(c['유형'])} ${stBadge(c['상태'])}</div>
            <div class="log-date">${c['날짜']} · ${c['담당기관'] || '—'}</div>
          </div>${needFu ? '<span class="badge b-red">📅 팔로업 필요</span>' : ''}</div>
          <div class="log-body"><b>${c['제목'] || '—'}</b></div>
          ${c['내용'] ? `<div class="log-body">${c['내용']}</div>` : ''}
          ${c['결과'] ? `<div class="log-body" style="color:#1C1C1E"><b>결과:</b> ${c['결과']}</div>` : ''}
          <div class="log-footer">
            ${c['팔로업날짜'] ? `<span class="badge b-coral">📅 ${c['팔로업날짜']}</span>` : ''}
            <span class="log-meta">${c['담당자'] || '—'} · ${c['작성자'] || '—'}</span>
            <div class="log-actions">
              <button class="btn-sm" onclick="editLog('case','${c['ID']}')">수정</button>
              <button class="btn-danger" onclick="delLog('case','${c['ID']}')">삭제</button>
            </div>
          </div>
        </div>`;
      }).join('')
    : '<div class="empty-msg">해당 기간 Case 없음</div>';
}

function openCaseModal(id = null) {
  editId = id;
  const c = id ? cases.find(x => x['ID'] === id) : null;
  document.getElementById('case-date').value    = c ? c['날짜']      : todayISO;
  document.getElementById('case-type').value    = c ? c['유형']      : 'Medicaid 갱신';
  document.getElementById('case-title').value   = c ? c['제목']      : '';
  document.getElementById('case-content').value = c ? c['내용']      : '';
  document.getElementById('case-agency').value  = c ? c['담당기관']   : '';
  document.getElementById('case-contact').value = c ? c['담당자']    : '';
  document.getElementById('case-followup').value = c ? c['팔로업날짜'] : '';
  document.getElementById('case-status').value  = c ? c['상태']      : '진행 중';
  document.getElementById('case-result').value  = c ? c['결과']      : '';
  document.getElementById('case-writer').value  = c ? c['작성자']    : '';
  resetMSel('case', c ? String(c['멤버ID'] || '') : '');
  openOv('ov-case');
}

async function saveCase() {
  const mid = getMSel('case');
  if (!mid) { alert('멤버를 선택해주세요. (검색 후 목록에서 이름을 눌러주세요)'); return; }
  const mem = MEMBERS.find(m => m.id === mid) || {};
  const data = {
    '날짜': gv('case-date'), '멤버ID': mid, '한글이름': mem.kr || '',
    '유형': gv('case-type'), '제목': gv('case-title'), '내용': gv('case-content'),
    '담당기관': gv('case-agency'), '담당자': gv('case-contact'),
    '팔로업날짜': gv('case-followup'), '상태': gv('case-status'),
    '결과': gv('case-result'), '작성자': gv('case-writer'),
    '작성시각': new Date().toLocaleString('ko-KR'),
  };
  if (!data['날짜'] || !data['제목']) { alert('날짜와 제목을 입력해주세요.'); return; }
  data['ID']=editId||('CASE'+Date.now());
  try{await syncLog('caselog',data);}catch(e){alert('❌ 저장 실패: '+e.message);return;}
  var idx=cases.findIndex(x=>x['ID']===data['ID']);
  if(idx>=0)cases[idx]={...cases[idx],...data};else cases.unshift(data);
  saveToStorage(); closeOv('ov-case'); renderCases(); updateDashNow();
}

// ── 공통 수정/삭제 ────────────────────────────────────────────
function editLog(type, id) {
  if (type === 'incident') openIncModal(id);
  if (type === 'activity') openActModal(id);
  if (type === 'case')     openCaseModal(id);
}

async function delLog(type,id){
  if(!confirm('삭제하시겠습니까?'))return;
  var sheet=type==='case'?'caselog':type;
  try{await SheetsAPI.delete(sheet,id);}catch(e){alert('❌ 삭제 실패: '+e.message);return;}
  if(type==='incident')incidents=incidents.filter(x=>x['ID']!==id);
  if(type==='activity')activities=activities.filter(x=>x['ID']!==id);
  if(type==='case')cases=cases.filter(x=>x['ID']!==id);
  renderIncidents();renderActivities();renderCases();updateDashNow();
}
async function syncLog(sheet,data){
  return SheetsAPI.post({action:'upsert',sheet:sheet,key:'ID',value:data['ID'],data:data});
}

// ══════════════════════════════════════════════════════════════
// 📅 데일리 일괄 Activity 기록 — 출석 증빙용
// 출석자 전원에게 프로그램참여+식사지원 기본 체크, 예외/추가지원만 개별 조정
// ══════════════════════════════════════════════════════════════
window._dailyActAttendees = [];
// 기본 체크 항목(메모칸 없음) — CenterLight 출석 보고서의 Meals / Gentle Exercise / Other Activities 근거
const DACT_NO_NOTE = ['program', 'breakfast', 'lunch', 'exercise'];

async function openDailyActivityModal() {
  document.getElementById('dact-date').value = todayISO;
  document.getElementById('dact-program-name').value = 'Bingo';
  document.getElementById('dact-writer').value = '';
  document.getElementById('dact-status').textContent = '';
  document.getElementById('dact-list').innerHTML = '';
  openOv('ov-daily-act');
  await loadDailyActivityAttendees();
}

async function loadDailyActivityAttendees() {
  const iso = document.getElementById('dact-date').value || todayISO;
  const statusEl = document.getElementById('dact-status');
  const listEl = document.getElementById('dact-list');
  statusEl.textContent = '⏳ 출석자 불러오는 중...';
  listEl.innerHTML = '';

  // 해당 날짜 출결 캐시가 없으면 Sheets에서 로드
  if (typeof _attCache !== 'undefined' && !_attCache[iso] && typeof loadAttFromSheets === 'function') {
    await loadAttFromSheets(iso);
  }

  const recs = (typeof getRec === 'function') ? getRec(iso) : {};
  let excl = {};
  try { excl = await loadAttendanceExclusions(iso); }
  catch (e) { statusEl.textContent = '⚠️ 결석/부재 정보를 불러오지 못했습니다: ' + e.message; window._dailyActAttendees = []; return; }
  // 출석 확인(출석/지각 표시) + 기본출석 예정(그날 출석 요일이고 결석·부재 표시가 없는 사람)
  const confirmed = new Set();
  const attendees = MEMBERS.filter(m => {
    const r = recs[m.id];
    if (r && (r.status === 'in' || r.status === 'late')) { confirmed.add(m.id); return true; }
    if (r && r.status) return false;          // 결석·부재 등 다른 표시가 있으면 제외
    if (excl[m.id]) return false;             // 그 날짜에 진행 중인 부재 / 결석
    return scheduledOn(m, iso);               // 기본출석 예정
  });
  window._dailyActConfirmed = confirmed;

  if (!attendees.length) {
    statusEl.textContent = '⚠️ 해당 날짜에 출석 예정인 멤버가 없어요 (요일·결석·부재 표시를 확인해주세요)';
    window._dailyActAttendees = [];
    return;
  }

  const defaultCount = attendees.filter(m => !confirmed.has(m.id)).length;
  statusEl.textContent = '총 ' + attendees.length + '명 · 출석 확인 ' + (attendees.length - defaultCount) + '명 + 기본출석 예정 ' + defaultCount + '명'
    + (defaultCount ? ' — 오늘 결석자는 출석 탭에 먼저 표시해주세요' : '');
  window._dailyActAttendees = attendees.map(m => m.id);

  const catBtns = [
    { cat:'program', icon:'🎨', label:'프로그램', defChecked:true },
    { cat:'breakfast', icon:'🥣', label:'아침',   defChecked:true },
    { cat:'lunch',   icon:'🍽️', label:'점심',     defChecked:true },
    { cat:'exercise', icon:'🤸', label:'체조',    defChecked:true },
    { cat:'social',  icon:'💬', label:'소셜',     defChecked:false },
    { cat:'admin',   icon:'📄', label:'서류',     defChecked:false },
    { cat:'adl',     icon:'🚿', label:'ADL',      defChecked:false },
    { cat:'etc',     icon:'📋', label:'기타',     defChecked:false },
  ];

  listEl.innerHTML = attendees.map(m => `
    <div class="log-card" style="padding:10px 12px;margin-bottom:6px">
      <div style="font-size:13px;font-weight:700;margin-bottom:6px">${m.kr}${confirmed.has(m.id) ? '' : '<span style="font-size:9px;color:#8E8E93;background:#F2F2F7;border-radius:8px;padding:1px 6px;margin-left:6px;font-weight:600">기본출석 예정</span>'}</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap">
        ${catBtns.map(c => `
          <label style="display:flex;align-items:center;gap:3px;font-size:11px;background:#F2F2F7;border-radius:6px;padding:4px 8px;cursor:pointer">
            <input type="checkbox" class="dact-cat" data-cat="${c.cat}" data-mid="${m.id}" ${c.defChecked ? 'checked' : ''}
              ${c.defChecked ? '' : `onchange="toggleDactNote('${m.id}','${c.cat}',this)"`} style="margin:0">
            ${c.icon}${c.label}
          </label>
        `).join('')}
      </div>
      <div id="dact-notes-${m.id}"></div>
    </div>
  `).join('');
}

function toggleDactNote(mid, cat, checkbox) {
  const wrap = document.getElementById('dact-notes-' + mid);
  const noteId = 'dact-note-' + mid + '-' + cat;
  if (checkbox.checked) {
    if (!document.getElementById(noteId)) {
      const catLabel = { social:'소셜지원', admin:'서류지원', adl:'ADL지원', etc:'기타' }[cat] || '';
      const div = document.createElement('div');
      div.innerHTML = `<input class="m-input" id="${noteId}" placeholder="${catLabel} 메모 (선택)" style="font-size:12px;margin-top:4px;padding:6px 10px">`;
      wrap.appendChild(div.firstChild);
    }
  } else {
    const el = document.getElementById(noteId);
    if (el) el.remove();
  }
}

function updateDailyProgramName() { /* 저장 시점에 값 읽어서 사용, 별도 처리 불필요 */ }

function dailyActToggleAll(cat, checked) {
  document.querySelectorAll('.dact-cat[data-cat="' + cat + '"]').forEach(cb => {
    cb.checked = checked;
    if (!DACT_NO_NOTE.includes(cat)) toggleDactNote(cb.dataset.mid, cat, cb);
  });
}

var _dailyActivityPending=null,_dailyActivityBusy=false,_dispatchPending=null,_dispatchBusy=false,_dispatchGeneration=0;
function lockLogBatchControls(selector){var fields=Array.from(document.querySelectorAll(selector)).map(function(el){var old=el.disabled;el.disabled=true;return {el:el,old:old};});return function(){fields.forEach(function(x){x.el.disabled=x.old;});};}
window.addEventListener('beforeunload',function(e){if(_dailyActivityPending||_dispatchPending){e.preventDefault();e.returnValue='';}});
async function reviewDailyActivityBatch(){
  if(_dailyActivityBusy||!_dailyActivityPending)return;
  if(!confirm('일부 기록은 이미 저장되었을 수 있습니다. 서버 기록을 확인하고 현재 재시도를 중단할까요?'))return;
  var pending=_dailyActivityPending;_dailyActivityBusy=true;closeOv('ov-daily-act');
  try{var res=await SheetsAPI.readByDate('activity',pending.iso);if(!res||!res.ok||!Array.isArray(res.data))throw new Error('조회 실패');WriteGuard.adopt(res,function(){activities=activities.filter(function(r){return String(r['날짜']).slice(0,10)!==pending.iso;}).concat(res.data);});_dailyActivityPending=null;renderActivities();alert('서버 기록을 불러왔습니다. 이미 저장된 항목을 확인한 후 필요한 항목만 새로 작성해주세요.');}
  catch(e){alert('서버 확인 실패. 이전 재시도 내용은 유지됩니다: '+e.message);}
  finally{_dailyActivityBusy=false;}
}
async function finishDailyActivityBatch(){
  if(_dailyActivityBusy||!_dailyActivityPending)return;_dailyActivityBusy=true;
  var pending=_dailyActivityPending,button=document.getElementById('dact-save-btn'),status=document.getElementById('dact-status'),failed=[];
  var unlock=lockLogBatchControls('#ov-daily-act input,#ov-daily-act select,#ov-daily-act textarea,#ov-daily-act button');
  if(button)button.disabled=true;
  try{
    for(var start=0;start<pending.items.length;start+=50){var chunk=pending.items.slice(start,start+50);
      try{var results=await SheetsAPI.batchWrite('activity',chunk);results.forEach(function(r,i){var item=chunk[i];if(r.success){pending.saved++;var index=activities.findIndex(function(x){return x.ID===item.data.ID;});if(index<0)activities.unshift(item.data);else activities[index]=item.data;}else failed.push({item:item,error:r.error||'저장 실패'});});}
      catch(e){chunk.forEach(function(item){failed.push({item:item,error:e.message});});}
      if(status)status.textContent='저장 확인 '+pending.saved+'건 · 처리 중 '+Math.min(start+50,pending.items.length)+'/'+pending.items.length;
    }
    pending.items=failed.map(function(x){return x.item;});renderActivities();
    if(failed.length){if(status)status.textContent='저장 확인 '+pending.saved+'건 · 미확정 '+failed.length+'건. 전체 저장 버튼으로 같은 기록을 재시도할 수 있습니다.';if(status){var review=document.createElement('button');review.type='button';review.textContent='재시도 중단 · 서버 기록 확인';review.onclick=reviewDailyActivityBatch;status.appendChild(review);}alert('미확정 '+failed.length+'건\n'+failed.map(function(x){return (x.item.data['한글이름']||x.item.data['멤버ID'])+' / '+x.item.data['카테고리']+': '+x.error;}).join('\n'));}
    else{_dailyActivityPending=null;closeOv('ov-daily-act');alert('✅ 총 '+pending.saved+'건 기록 완료!');}
  }finally{unlock();_dailyActivityBusy=false;if(button)button.disabled=false;}
}
async function saveDailyActivityLog() {
  if(_dailyActivityBusy)return;
  if(_dailyActivityPending){if(confirm('이전 저장의 미확정 '+_dailyActivityPending.items.length+'건을 같은 내용으로 재시도할까요? 화면에서 새로 바꾼 내용은 이 재시도에 포함되지 않습니다.'))return finishDailyActivityBatch();return;}

  const iso = document.getElementById('dact-date').value;
  const programName = document.getElementById('dact-program-name').value.trim() || '프로그램';
  const writer = document.getElementById('dact-writer').value.trim();
  const attendeeIds = window._dailyActAttendees || [];
  if (!attendeeIds.length) { alert('출석자가 없어요'); return; }

  const catMeta = {
    program: { label:'프로그램참여', name: programName },
    breakfast: { label:'아침식사',   name:'Breakfast' },
    lunch:   { label:'점심식사',     name:'Lunch' },
    exercise:{ label:'체조',         name:'Gentle Exercise (morning stretching)' },
    social:  { label:'소셜지원',     name:'소셜/정서적 지원' },
    admin:   { label:'서류지원',     name:'서류/행정 지원' },
    adl:     { label:'ADL지원',      name:'ADL 지원' },
    etc:     { label:'기타',         name:'기타 지원' },
  };

  const entries = [];
  attendeeIds.forEach(mid => {
    const mem = MEMBERS.find(m => m.id === mid) || {};
    Object.keys(catMeta).forEach(cat => {
      const cb = document.querySelector('.dact-cat[data-cat="' + cat + '"][data-mid="' + mid + '"]');
      if (cb && cb.checked) {
        const noteEl = document.getElementById('dact-note-' + mid + '-' + cat);
        const note = noteEl ? noteEl.value.trim() : '';
        entries.push({
          'ID': 'ACT_' + crypto.randomUUID(),
          '날짜': iso, '멤버ID': mid, '한글이름': mem.kr || '',
          '활동명': cat === 'program' ? programName : (note || catMeta[cat].name),
          '카테고리': catMeta[cat].label,
          '참여도': cat === 'program' ? 'Active — 적극 참여' : '',
          '메모': !DACT_NO_NOTE.includes(cat) ? note : '',
          '작성자': writer, '작성시각': new Date().toLocaleString('ko-KR'),
        });
      }
    });
  });

  if (!entries.length) { alert('선택된 항목이 없어요'); return; }
  const confirmedSet = window._dailyActConfirmed || new Set();
  const people = new Set(entries.map(e => e['멤버ID']));
  const nConfirmed = [...people].filter(id => confirmedSet.has(id)).length, nDefault = people.size - nConfirmed;
  if (!confirm('출석 확인 ' + nConfirmed + '명 + 기본출석 예정 ' + nDefault + '명, 총 ' + people.size + '명에게 ' + entries.length + '건을 기록합니다.'
    + (nDefault ? '\n\n오늘 결석자를 출석 탭에 모두 표시하셨나요?' : ''))) return;

  _dailyActivityPending={iso:iso,saved:0,items:entries.map(function(row){return {action:'upsert',key:'ID',value:row.ID,data:row,expectedToken:null};})};
  return finishDailyActivityBatch();
}

// ══════════════════════════════════════════════════════════════
// 🚐 배차 계획 (Dispatch Plan) — 근거리/원거리 자동 분류
// ══════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════
// 🚐 배차 계획 (Dispatch Plan) — 거리/방향 기반 자동 그룹핑
// ══════════════════════════════════════════════════════════════
var TAXI_CAPACITY = 7; // 택시도 미니밴형을 부를 수 있어서 정원 7명 기준
var FAR_DISTANCE_MILES = 6; // 이 거리(마일) 초과면 "원거리"로 분류
var SECTOR_NAMES = ['N','NE','E','SE','S','SW','W','NW'];

// ── 차량 목록 관리 — Google Sheets settings가 단일 원본 ──
var VEHICLE_FLEET=[{label:'Van1',cap:14},{label:'Van2',cap:14},{label:'Minivan1',cap:7}];
function _fleetCopy(v){return {label:v.label,cap:v.cap,plate:String(v.plate||''),plateHistory:Array.isArray(v.plateHistory)?v.plateHistory.map(function(h){return {plate:String(h.plate||''),since:String(h.since||'')};}):[]};}
function getVehicleFleet(){return VEHICLE_FLEET.map(_fleetCopy);}
// 운행 날짜에 쓰던 번호판 (번호판을 바꿔도 예전 기록은 그때 번호판으로 인쇄)
function vehiclePlateOn(label,iso){
  var v=VEHICLE_FLEET.find(function(x){return String(x.label)===String(label);});if(!v)return '';
  var h=(v.plateHistory||[]).filter(function(x){return x.plate;}).slice().sort(function(a,b){return String(a.since).localeCompare(String(b.since));});
  var hit='';h.forEach(function(x){if(!x.since||x.since<=iso)hit=x.plate;});
  return hit||(h.length?h[0].plate:String(v.plate||''));
}
async function loadVehicleFleetFromSheets(){
  try{var res=await SheetsAPI.read('settings');var rows=(res&&res.ok&&res.data)?res.data:[];var row=rows.find(function(r){return String(r['Key']||'')==='fleet_vehicles';});if(row&&row['Value']){var arr=JSON.parse(String(row['Value']));if(Array.isArray(arr))WriteGuard.adopt(WriteGuard.select(res,[row]),function(){VEHICLE_FLEET=arr;});}}catch(e){console.log('차량 설정 로드 실패:',e);}renderVehicleFleetSettings();
}
async function saveVehicleFleet(fleet){
  await SheetsAPI.upsert('settings','Key','fleet_vehicles',{'Key':'fleet_vehicles','Value':JSON.stringify(fleet),'수정시각':new Date().toISOString()});VEHICLE_FLEET=fleet.map(_fleetCopy);
}
function renderVehicleFleetSettings() {
  var fleet = getVehicleFleet();
  var el = document.getElementById('fleet-list');
  if (!el) return;
  el.innerHTML = fleet.map(function(v, i) {
    return '<div class="frow" style="margin-bottom:6px;align-items:center">'
      + '<input class="fi" value="' + v.label + '" onchange="_fleetUpdate(' + i + ',\'label\',this.value)" style="font-size:12px">'
      + '<input class="fi" type="number" value="' + v.cap + '" onchange="_fleetUpdate(' + i + ',\'cap\',parseInt(this.value)||1)" style="font-size:12px;width:70px" placeholder="정원">'
      + '<input class="fi" value="' + String(v.plate||'').replace(/"/g,'&quot;') + '" onchange="_fleetUpdate(' + i + ',\'plate\',this.value)" style="font-size:12px;width:110px" placeholder="번호판 (Plate)">'
      + '<button onclick="_fleetRemove(' + i + ')" style="background:#FFEBEE;color:#FF3B30;border:none;border-radius:8px;padding:8px 10px;font-size:12px;cursor:pointer">삭제</button>'
      + '</div>';
  }).join('');
}

async function _fleetUpdate(idx, field, value) {
  var fleet = getVehicleFleet();
  if (field === 'plate') {
    // 번호판 변경 이력 보관: 감사용 차량 로그는 운행 날짜의 번호판으로 인쇄
    value = String(value || '').trim().toUpperCase();
    var v = fleet[idx], today = (typeof todayISO !== 'undefined' && todayISO) || new Date().toISOString().slice(0, 10);
    if (value === v.plate) return;
    if (!v.plateHistory.length && v.plate) v.plateHistory.push({ plate: v.plate, since: '' });
    if (v.plate && !confirm(v.label + ' 번호판을 ' + v.plate + ' → ' + (value || '(없음)') + '(으)로 바꿀까요?\n오늘(' + today + ') 이전 운행 기록은 예전 번호판으로 인쇄됩니다.')) { renderVehicleFleetSettings(); return; }
    v.plateHistory = v.plateHistory.filter(function (h) { return h.since !== today; });
    v.plateHistory.push({ plate: value, since: v.plateHistory.length ? today : '' });
  }
  fleet[idx][field] = value;
  try{await saveVehicleFleet(fleet);renderVehicleFleetSettings();}catch(e){alert('❌ 차량 설정 저장 실패: '+e.message);}
}

async function _fleetRemove(idx) {
  var fleet = getVehicleFleet();
  if (fleet.length <= 1) { alert('차량이 최소 1대는 있어야 해요'); return; }
  if (!confirm(fleet[idx].label + ' 삭제할까요?')) return;
  fleet.splice(idx, 1);
  try{await saveVehicleFleet(fleet);renderVehicleFleetSettings();}catch(e){alert('❌ 차량 설정 저장 실패: '+e.message);}
}

async function _fleetAdd() {
  var fleet = getVehicleFleet();
  fleet.push({ label: '새차량' + (fleet.length + 1), cap: 14 });
  try{await saveVehicleFleet(fleet);renderVehicleFleetSettings();}catch(e){alert('❌ 차량 설정 저장 실패: '+e.message);}
}

function _toRad(deg) { return deg * Math.PI / 180; }

function _haversineMiles(lat1, lng1, lat2, lng2) {
  var R = 3958.8;
  var dLat = _toRad(lat2 - lat1);
  var dLng = _toRad(lng2 - lng1);
  var a = Math.sin(dLat/2) * Math.sin(dLat/2)
    + Math.cos(_toRad(lat1)) * Math.cos(_toRad(lat2)) * Math.sin(dLng/2) * Math.sin(dLng/2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function _bearingDeg(lat1, lng1, lat2, lng2) {
  var y = Math.sin(_toRad(lng2 - lng1)) * Math.cos(_toRad(lat2));
  var x = Math.cos(_toRad(lat1)) * Math.sin(_toRad(lat2)) - Math.sin(_toRad(lat1)) * Math.cos(_toRad(lat2)) * Math.cos(_toRad(lng2 - lng1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function _sectorOf(bearing) { return Math.floor(((bearing + 22.5) % 360) / 45); }

// 멤버 주소 전체를 좌표로 변환 (Apps Script를 거쳐 안전하게 처리 — API 키는 서버에만 저장됨)
async function geocodeAllMemberAddresses() {
  if (!confirm('전체 멤버 주소를 좌표로 변환합니다. 이미 변환된 멤버는 건너뛰어요. 계속할까요?')) return;
  var statusEl = document.getElementById('geo-status');
  if (statusEl) statusEl.textContent = '⏳ 좌표 변환 중... (멤버 수에 따라 몇 분 걸릴 수 있어요)';
  try {
    var res = await SheetsAPI.geocodeAllMembers();
    if (res && res.ok) {
      if (statusEl) {
        var gd = res.data || {};
        statusEl.textContent = '✅ ' + (gd.updated || 0) + '명 좌표 변환 완료'
          + (gd.skipped ? ' · 기존좌표 ' + gd.skipped + '명 유지' : '')
          + (gd.failed ? ' · ⚠️ 실패 ' + gd.failed + '명' : '');
      }
      if (typeof loadFromSheets === 'function') await loadFromSheets();
      alert('좌표 변환 완료!');
    } else {
      if (statusEl) statusEl.textContent = '❌ 실패: ' + (res && res.error || '알 수 없는 오류');
    }
  } catch(e) {
    if (statusEl) statusEl.textContent = '❌ 오류: ' + e.message;
  }
}

async function _ensureCenterCoord() {
  if (window._centerCoord) return window._centerCoord;
  window._centerCoordError = '';
  try {
    var res = await SheetsAPI.geocodeCenter();
    if (res && res.ok && res.data && res.data.lat != null && res.data.lng != null) {
      window._centerCoord = { lat: Number(res.data.lat), lng: Number(res.data.lng) };
      return window._centerCoord;
    }
    window._centerCoordError = (res && res.data && res.data.error) || '센터 좌표 응답이 비어 있습니다.';
  } catch(e) {
    window._centerCoordError = e && e.message ? e.message : String(e);
    console.log('센터 좌표 로드 실패:', e);
  }
  return null;
}

async function generateDispatchPlan() {
  if(_dispatchBusy){alert('배차 저장 중입니다.');return;}
  if(_dispatchPending){if(!confirm('이전 배차가 일부 저장되었을 수 있습니다. 재시도를 중단하고 서버 기록을 다시 읽어 새 계획을 만들까요?'))return;_dispatchPending=null;}
  var generation=++_dispatchGeneration;window._dispatchPlan=null;

  var iso = document.getElementById('disp-date').value || todayISO;
  var dow = (typeof dowKey === 'function') ? dowKey(iso) : null;
  // 등원: 원거리 1차 → 근거리 2차~ / 하원: 근거리 1차~ → 원거리 최종
  var direction = (document.getElementById('disp-direction') || {}).value || '등원';
  var isReturn = direction === '하원';
  var statusEl = document.getElementById('disp-status');
  var resultEl = document.getElementById('disp-result');
  var VEHICLES = getVehicleFleet(); // 설정 화면에서 관리하는 차량 목록
  statusEl.textContent = '⏳ 계산 중...';
  resultEl.innerHTML = '';

  var center = await _ensureCenterCoord();
  if(generation!==_dispatchGeneration)return;
  if (!center) {
    statusEl.textContent = '⚠️ 센터 좌표를 서버에서 만들지 못했어요. ' + (window._centerCoordError || 'Apps Script 최신 버전 배포를 확인해주세요.');
    return;
  }

  var baseline;
  try{var baseResponse=await SheetsAPI.readByDate('transportation',iso);if(generation!==_dispatchGeneration)return;if(!baseResponse||!baseResponse.ok||!Array.isArray(baseResponse.data))throw new Error('배차 조회 실패');baseline=baseResponse.data;
    WriteGuard.adopt(baseResponse,function(){TRANSPORT_LOG=TRANSPORT_LOG.filter(function(r){return String(r['날짜']).slice(0,10)!==iso;}).concat(baseline);});renderTransportLog();
  }catch(e){statusEl.textContent='기존 배차를 확인하지 못해 계획을 만들지 않았습니다: '+e.message;return;}

  // 배차 날짜 기준으로 제외: 그 날짜에 진행 중인 여행·입원·휴가, 그 날짜 결석 표시, 디스엔롤(날짜 반영)
  var excl;
  try { excl = await loadAttendanceExclusions(iso); if(generation!==_dispatchGeneration)return; }
  catch(e){ statusEl.textContent='결석/부재 정보를 확인하지 못해 계획을 만들지 않았습니다: '+e.message; return; }

  var excluded = { absence: [], absent: [], disenrolled: [] };
  // 배차 날짜 기준 멤버 정보 (그날 요일·보험사·주소 — 변경 이력 반영)
  var todayMembers = MEMBERS.map(function(m) { return typeof memberOn === 'function' ? memberOn(m, iso) : m; }).filter(function(m) {
    if (!dow || !(m.days || []).includes(dow)) return false;
    if (!isAttendanceTarget(m, iso)) { if (m.status === 'disenrolled') excluded.disenrolled.push(m); return false; }
    if (!scheduledOn(m, iso)) return false;
    var x = excl[m.id];
    if (x) { (x.status === 'absent' ? excluded.absent : excluded.absence).push({ m: m, x: x }); return false; }
    return true;
  });
  var exclText = [];
  if (excluded.absence.length) exclText.push('부재 ' + excluded.absence.length + '명(' + excluded.absence.map(function(e){ return e.m.kr + '·' + (_ATT_EXCL_LABEL[e.x.status] || e.x.status); }).join(', ') + ')');
  if (excluded.absent.length) exclText.push('결석 ' + excluded.absent.length + '명(' + excluded.absent.map(function(e){ return e.m.kr; }).join(', ') + ')');
  if (excluded.disenrolled.length) exclText.push('디스엔롤 ' + excluded.disenrolled.length + '명');
  // ➕ 추가 운행으로 이미 모시는 멤버는 새 계획에서 뺌 (같은 사람을 두 번 배정하지 않게)
  var extraIds = {};
  (baseline || []).forEach(function(r) { if (r['그룹'] === '추가' && r['방향'] === direction) String(r['멤버ID목록'] || '').split(',').forEach(function(id) { id = id.trim(); if (id) extraIds[id] = 1; }); });
  var extraSkip = todayMembers.filter(function(m) { return extraIds[m.id]; });
  if (extraSkip.length) { todayMembers = todayMembers.filter(function(m) { return !extraIds[m.id]; }); exclText.push('추가 운행 ' + extraSkip.length + '명(' + extraSkip.map(function(m){ return m.kr; }).join(', ') + ')'); }

  if (!todayMembers.length) {
    statusEl.textContent = '⚠️ 해당 요일에 출석 예정인 멤버가 없어요';
    return;
  }

  var noCoord   = todayMembers.filter(function(m) { return m.lat == null || m.lng == null; });
  var withCoord = todayMembers.filter(function(m) { return m.lat != null && m.lng != null; });

  withCoord.forEach(function(m) {
    m._dist    = _haversineMiles(center.lat, center.lng, m.lat, m.lng);
    m._bearing = _bearingDeg(center.lat, center.lng, m.lat, m.lng);
  });

  statusEl.textContent = '총 ' + todayMembers.length + '명 출석 예정'
    + (exclText.length ? ' · 제외: ' + exclText.join(' / ') : '')
    + (noCoord.length ? ' · ⚠️ 좌표없음 ' + noCoord.length + '명은 배차 그룹에서 빠짐' : '');

  var farMembers  = withCoord.filter(function(m) { return m._dist > FAR_DISTANCE_MILES; });
  var nearMembers = withCoord.filter(function(m) { return m._dist <= FAR_DISTANCE_MILES; });

  // ── 클러스터링: 같은 City 이거나 1마일 이내면 하나로 묶음 (Union-Find) ──
  function _clusterMembers(members) {
    var parent = members.map(function(_, i) { return i; });
    function find(x) { return parent[x] === x ? x : (parent[x] = find(parent[x])); }
    function union(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; }

    for (var i = 0; i < members.length; i++) {
      for (var j = i + 1; j < members.length; j++) {
        var sameCity = members[i].city && members[j].city
          && members[i].city.trim().toUpperCase() === members[j].city.trim().toUpperCase();
        var closeBy = _haversineMiles(members[i].lat, members[i].lng, members[j].lat, members[j].lng) <= 1;
        if (sameCity || closeBy) union(i, j);
      }
    }

    var groups = {};
    members.forEach(function(m, i) {
      var root = find(i);
      if (!groups[root]) groups[root] = [];
      groups[root].push(m);
    });

    return Object.values(groups).map(function(g) {
      var avgDist = g.reduce(function(s, m) { return s + m._dist; }, 0) / g.length;
      var avgBearing = g.reduce(function(s, m) { return s + m._bearing; }, 0) / g.length;
      return { members: g, dist: avgDist, bearing: avgBearing, city: g[0].city || '(주소없음)' };
    });
  }

  // 방향 → 거리순으로 정렬 (같은 방향의 가까운 클러스터부터 채움 → 남는 자리는 다음으로 가까운 방향으로 메움)
  function _sortClusters(clusters) {
    clusters.sort(function(a, b) {
      var sa = _sectorOf(a.bearing), sb = _sectorOf(b.bearing);
      if (sa !== sb) return sa - sb;
      return a.dist - b.dist;
    });
    return clusters;
  }

  var taxiCounter = 0, clNoTaxi = [], notes = [];
  var farAssignments = [];
  // 원거리 운행(등원 1차 / 하원 최종)에 아직 안 쓴 차량 — 각 차량은 원거리 한 번만
  var freeVehicles = VEHICLES.slice();
  function _farLabel(vh) { return isReturn ? '최종 (' + vh.label + ')' : vh.label; }
  function _citiesOf(members) { var c = []; members.forEach(function(m) { var x = m.city || '(주소없음)'; if (c.indexOf(x) === -1) c.push(x); }); return c; }
  function _angDiff(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }

  // ── ① CenterLight 원거리 먼저: 택시를 못 타므로 우리 차량 원거리 운행에 먼저 태우고,
  //       남는 자리는 같은 방향·가까운 다른 보험 멤버로 채움 ──
  var farCL = farMembers.filter(function(m) { return m.ins === 'CLP'; });
  var farRest = farMembers.filter(function(m) { return m.ins !== 'CLP'; });
  if (farCL.length) {
    var bySector = {};
    farCL.forEach(function(m) { var sct = _sectorOf(m._bearing); (bySector[sct] = bySector[sct] || []).push(m); });
    var clGroups = Object.keys(bySector).map(function(sct) {
      var g = bySector[sct].sort(function(a, b) { return a._dist - b._dist; });
      var others = farRest.filter(function(m) { return _sectorOf(m._bearing) === +sct; }).length;
      return { sector: +sct, members: g, bearing: g.reduce(function(t, m) { return t + m._bearing; }, 0) / g.length, others: others, demand: g.length + others };
    });
    // 같은 방향 원거리 인원이 많은 곳부터, 그 인원이 다 타는 가장 작은 차량 (없으면 가장 큰 차량)
    //  → 큰 차량은 다른 원거리 그룹이 쓸 수 있게 남김
    clGroups.sort(function(a, b) { return b.demand - a.demand; });
    var clChunks = [];
    clGroups.forEach(function(g) {
      var rem = g.members.slice(), first = true;
      while (rem.length) {
        if (!freeVehicles.length) {
          // 차량이 모자람 → 방향이 가장 가까운 CenterLight 차량에 자리가 있으면 태움
          var best = null;
          clChunks.forEach(function(c) { if (c.vh.cap - c.members.length > 0 && (!best || _angDiff(c.bearing, g.bearing) < _angDiff(best.bearing, g.bearing))) best = c; });
          if (best) { best.members = best.members.concat(rem.splice(0, best.vh.cap - best.members.length)); continue; }
          clNoTaxi = clNoTaxi.concat(rem.splice(0));
          break;
        }
        var need = rem.length + (first ? g.others : 0); first = false;
        var vh = freeVehicles.filter(function(v) { return (v.cap || 0) >= need; }).sort(function(a, b) { return a.cap - b.cap; })[0]
          || freeVehicles.slice().sort(function(a, b) { return (b.cap || 0) - (a.cap || 0); })[0];
        freeVehicles.splice(freeVehicles.indexOf(vh), 1);
        clChunks.push({ vh: vh, members: rem.splice(0, vh.cap), sector: g.sector, bearing: g.bearing });
      }
    });
    // 남는 자리: 같은 방향(섹터)이거나 같은 City이거나 1.5마일 이내인 다른 보험 멤버 — 가까운 순
    clChunks.forEach(function(c) {
      var left = c.vh.cap - c.members.length;
      if (left <= 0) return;
      var cl = c.members.slice();
      var near = function(m) { return Math.min.apply(null, cl.map(function(x) { return _haversineMiles(x.lat, x.lng, m.lat, m.lng); })); };
      var sameCity = function(m) { var cy = String(m.city || '').trim().toUpperCase(); return !!cy && cl.some(function(x) { return String(x.city || '').trim().toUpperCase() === cy; }); };
      var cand = farRest.filter(function(m) { return _sectorOf(m._bearing) === c.sector || sameCity(m) || near(m) <= 1.5; })
        .map(function(m) { return { m: m, d: near(m) }; }).sort(function(a, b) { return a.d - b.d; }).slice(0, left).map(function(x) { return x.m; });
      c.members = c.members.concat(cand);
      farRest = farRest.filter(function(m) { return cand.indexOf(m) === -1; });
    });
    clChunks.forEach(function(c) { farAssignments.push({ members: c.members, mode: 'vehicle', label: _farLabel(c.vh), cities: _citiesOf(c.members) }); });
    // 남은 차량은 원래 순서(Van1 → Van2 → …)로 되돌림
    freeVehicles.sort(function(a, b) { return VEHICLES.indexOf(a) - VEHICLES.indexOf(b); });
    notes.push('CenterLight 원거리 ' + (farCL.length - clNoTaxi.length) + '명을 차량 원거리 운행(' + (isReturn ? '마지막 운행' : '1차') + ')에 먼저 배정했습니다.');
  }

  // ── ② 나머지 원거리: 남은 차량 → 택시 ──
  var farClusters = _sortClusters(_clusterMembers(farRest));
  if (farClusters.length) {
    // 클러스터(같은 City/1마일 이내)를 최대한 유지한 채, 같은 방향(섹터)의 클러스터끼리만
    // 차량 정원만큼 합침. 방향이 다르면 무조건 새 차량/택시로 분리 (엉뚱한 자치구를 한 차에 몰아넣지 않도록)
    var curChunk = null, curLeft = 0, curSector = null;

    // 택시는 4명까지만 태울 수 있음 — 그 이상은 여러 대로 자동 분리
    function _pushAsTaxis(members) {
      // CenterLight 멤버는 택시로 보내지 않음 (①에서 먼저 배정하므로 보통 없음) → 근거리 회차로
      members = members.filter(function(m) { if (m.ins === 'CLP') { clNoTaxi.push(m); return false; } return true; });
      var remaining = members.slice();
      while (remaining.length) {
        taxiCounter++;
        var chunk = remaining.splice(0, TAXI_CAPACITY);
        farAssignments.push({ members: chunk, mode: 'taxi', label: '택시' + taxiCounter, cities: _citiesOf(chunk) });
      }
    }

    function _closeFarChunk() {
      if (curChunk && curChunk.members.length) {
        if (curChunk.members.length <= 5) {
          // 5명 이하는 차량 대신 택시로. 이 그룹에 잡아뒀던 차량은 반납해서 다음 그룹이 쓸 수 있게 한다.
          if (curChunk.mode === 'vehicle' && curChunk._vh) freeVehicles.unshift(curChunk._vh);
          _pushAsTaxis(curChunk.members);
        } else {
          delete curChunk._vh;
          farAssignments.push(curChunk);
        }
      }
      curChunk = null; curLeft = 0; curSector = null;
    }

    farClusters.forEach(function(cluster) {
      var clusterSector = _sectorOf(cluster.bearing);
      // 방향이 다르면 지금까지 채우던 차량을 마무리하고 새로 시작
      if (curChunk && curSector !== clusterSector) _closeFarChunk();

      var remaining = cluster.members.slice();
      while (remaining.length) {
        if (!curChunk) {
          // 원거리엔 각 차량 딱 한 번만 배정 가능
          if (!freeVehicles.length) {
            _pushAsTaxis(remaining.splice(0)); // 차량 소진 — 남은 인원 전부 택시로 (4명씩 분리)
            break;
          }
          var vh = freeVehicles.shift();
          curChunk = { members: [], mode: 'vehicle', label: _farLabel(vh), cities: [], _vh: vh };
          curLeft = vh.cap;
          curSector = clusterSector;
        }
        var take = remaining.splice(0, curLeft);
        curChunk.members = curChunk.members.concat(take);
        if (curChunk.cities.indexOf(cluster.city) === -1) curChunk.cities.push(cluster.city);
        curLeft -= take.length;
        if (curLeft <= 0) _closeFarChunk();
      }
    });
    _closeFarChunk(); // 마지막 청크 마무리 (5명 이하면 택시로 전환)
  }
  // 보기 좋게: 차량(Van1 → Van2 → …) 먼저, 그다음 택시
  farAssignments.sort(function(a, b) {
    if (a.mode !== b.mode) return a.mode === 'vehicle' ? -1 : 1;
    if (a.mode === 'taxi') return (parseInt(a.label.replace(/\D/g, ''), 10) || 0) - (parseInt(b.label.replace(/\D/g, ''), 10) || 0);
    var ia = VEHICLES.findIndex(function(v) { return a.label === _farLabel(v); }), ib = VEHICLES.findIndex(function(v) { return b.label === _farLabel(v); });
    return ia - ib;
  });

  if (clNoTaxi.length) notes.push('⚠️ CenterLight 멤버 ' + clNoTaxi.length + '명(' + clNoTaxi.map(function(m){return m.kr;}).join(', ') + ')은 원거리 차량 자리가 모자라 근거리 회차로 배정했습니다. 확인해주세요.');
  // ── 근거리: 같은 방식으로 클러스터링 후 차량 정원대로 채움 (택시 없이 전부 우리 차량) ──
  var nearClusters = _sortClusters(_clusterMembers(nearMembers.concat(clNoTaxi)));
  var batches = [];
  (function() {
    var curBatch = null, curLeft = 0;
    function closeBatch() {
      if (curBatch && curBatch.members.length) batches.push(curBatch);
      curBatch = null; curLeft = 0;
    }
    nearClusters.forEach(function(cluster) {
      var remaining = cluster.members.slice();
      while (remaining.length) {
        if (!curBatch) {
          var vh = VEHICLES[batches.length % VEHICLES.length];
          curBatch = { label: (batches.length + 2) + '차 (' + vh.label + ')', vehicle: vh.label, members: [], cap: vh.cap, cities: [] };
          curLeft = vh.cap;
        }
        var take = remaining.splice(0, curLeft);
        curBatch.members = curBatch.members.concat(take);
        if (curBatch.cities.indexOf(cluster.city) === -1) curBatch.cities.push(cluster.city);
        curLeft -= take.length;
        if (curLeft <= 0) closeBatch();
      }
    });
    closeBatch();
  })();
  // 하원: 가까운 배치부터 1차, 2차 … (각 배치의 차량·정원은 그대로 유지)
  if (isReturn) {
    batches.forEach(function(b) { b._avg = b.members.reduce(function(s, m) { return s + m._dist; }, 0) / (b.members.length || 1); });
    batches.sort(function(a, b) { return a._avg - b._avg; });
    batches.forEach(function(b, i) { b.label = (i + 1) + '차 (' + b.vehicle + ')'; });
  }

  window._dispatchPlan = { baseline: baseline, iso: iso, direction: direction, farAssignments: farAssignments, nearBatches: batches, unassigned: [], notes: notes };
  if (noCoord.length) window._dispatchPlan.unassigned = window._dispatchPlan.unassigned.concat(noCoord);

  resultEl.innerHTML = '<div id="disp-editable"></div>'
    + '<div id="disp-writer-wrap" class="fg" style="margin-top:10px"><div class="fl">작성자</div><input class="m-input" id="disp-writer" placeholder="이름, 직책"></div>'
    + '<button class="btn-full btn-primary" style="margin-top:6px" onclick="saveDispatchToLog()">💾 이 배차로 로그 저장</button>';

  _renderDispatchGroups();
}

// 배차 화면 이름 색 (보험사) — 앱 화면에만
var DISP_INS_COLORS = [
  { key: 'clp',    label: 'CenterLight', color: '#B42318', bold: true },
  { key: 'anthem', label: 'Anthem',      color: '#1F5FBF' },
  { key: 'swh',    label: 'SWH',         color: '#18794E' }
];
function _dispInsStyle(m) {
  var ins = String((m && m.ins) || '').toLowerCase();
  var c = DISP_INS_COLORS.find(function(x) { return ins.indexOf(x.key) !== -1; });
  return c ? 'color:' + c.color + (c.bold ? ';font-weight:700' : '') : '';
}
function _dispInsLegend() {
  return '<div style="font-size:11px;color:#636366;margin:4px 0 6px">이름 색: '
    + DISP_INS_COLORS.map(function(c) { return '<span style="color:' + c.color + (c.bold ? ';font-weight:700' : '') + '">■ ' + c.label + '</span>'; }).join(' &nbsp;')
    + ' &nbsp;<span style="color:#1C1C1E">■ 그 밖</span></div>';
}
// ── 배차 결과를 사람이 직접 빼기/추가/합치기로 수정할 수 있게 그리기 ──
function _renderDispatchGroups() {
  var plan = window._dispatchPlan;
  if (!plan) return;
  var el = document.getElementById('disp-editable');
  if (!el) return;

  function memberChip(m, groupType, groupIdx) {
    return '<span style="display:inline-flex;align-items:center;gap:3px;background:#F2F2F7;border-radius:6px;padding:2px 6px;margin:2px;font-size:11px">'
      + '<span style="' + _dispInsStyle(m) + '">' + m.kr + '</span> (' + (m.city||'—') + ')'
      + ' <span onclick="_dispatchRemoveMember(\'' + groupType + '\',' + groupIdx + ',\'' + m.id + '\')" style="cursor:pointer;color:#FF3B30;font-weight:900;padding:0 2px">✕</span>'
      + '</span>';
  }

  function unassignedSelect(groupType, groupIdx) {
    if (!plan.unassigned.length) return '';
    var opts = plan.unassigned.map(function(m) { return '<option value="' + m.id + '" style="' + _dispInsStyle(m) + '">' + m.kr + ' (' + (m.city||'—') + ')' + (m.ins === 'CLP' && groupType === 'far' && (plan.farAssignments[groupIdx] || {}).mode === 'taxi' ? ' — 택시 불가' : '') + '</option>'; }).join('');
    return '<select onchange="if(this.value){_dispatchAddMember(\'' + groupType + '\',' + groupIdx + ',this.value);this.value=\'\';}" style="font-size:11px;border:1px solid #E5E5EA;border-radius:6px;padding:3px;margin-top:4px">'
      + '<option value="">+ 미배정 멤버 추가...</option>' + opts + '</select>';
  }

  var isReturn = plan.direction === '하원';
  // 차량별 회차 이름 (Van2 2차) — 저장되는 배차 이름은 그대로, 화면에만
  var _tq = [], _tref = [];
  plan.farAssignments.forEach(function(g, i) { _tq.push({ raw: g.label, dir: plan.direction, date: plan.iso }); _tref.push(['far', i]); });
  plan.nearBatches.forEach(function(b, i) { _tq.push({ raw: b.label, dir: plan.direction, date: plan.iso }); _tref.push(['near', i]); });
  var _tinfo = { far: [], near: [] };
  trpTripInfos(_tq).forEach(function(x, k) { _tinfo[_tref[k][0]][_tref[k][1]] = x; });
  function tripName(type, i, raw) { var x = _tinfo[type][i]; var n = x ? trpTripLabel(x) : raw; return n + (/직접추가/.test(raw) && n !== raw ? ' (직접추가)' : ''); }
  var html = '';
  (plan.notes || []).forEach(function(n) { html += '<div style="font-size:12px;color:' + (/^⚠️/.test(n) ? '#B35900;background:#FFF4E5' : '#0C447C;background:#E6F1FB') + ';border-radius:8px;padding:6px 10px;margin:4px 0">' + n + '</div>'; });
  html += '<div style="font-size:12px;font-weight:700;color:' + (isReturn ? '#5856D6' : '#D85A30') + ';margin:6px 0 4px">'
    + (isReturn ? '🌆 하원 순서: 근거리 먼저 → 원거리 마지막 (차량마다 1차, 2차 …)' : '🌅 등원 순서: 원거리 먼저 → 근거리 (차량마다 1차, 2차 …)') + '</div>';
  var legendHtml = _dispInsLegend();

  // ── 원거리 그룹 ──
  html += '<div style="font-size:12px;font-weight:700;color:#8E8E93;margin:10px 0 6px">🚕 원거리' + (isReturn ? ' — 마지막 운행' : ' — 첫 운행') + ' (그룹을 직접 조정할 수 있어요)</div>';
  plan.farAssignments.forEach(function(g, i) {
    var badge = g.mode === 'taxi'
      ? '<span class="badge b-blue">🚕 ' + g.label + '</span>'
      : '<span class="badge b-warn">🚐 ' + tripName('far', i, g.label) + '</span>';
    html += '<div class="log-card">'
      + '<div class="log-top">'
      + '<label style="display:flex;align-items:center;gap:5px;font-size:12px;font-weight:700"><input type="checkbox" class="disp-merge-far" value="' + i + '"> ' + g.cities.join('/') + ' (' + g.members.length + '명)</label>'
      + badge
      + ' <span onclick="_dispatchDeleteGroup(\'far\',' + i + ')" style="cursor:pointer;color:#FF3B30;font-size:11px;margin-left:6px">🗑️</span>'
      + '</div>'
      + '<div>' + g.members.map(function(m) { return memberChip(m, 'far', i); }).join('') + '</div>'
      + (g.mode === 'taxi' && g.members.some(function(m) { return m.ins === 'CLP'; }) ? '<div style="font-size:12px;color:#B42318;background:#FEF3F2;border-radius:6px;padding:4px 8px;margin-top:4px">⚠️ CenterLight 멤버는 택시를 탈 수 없습니다 — ✕로 빼서 차량 그룹에 넣어주세요</div>' : '')
      + unassignedSelect('far', i)
      + (g.mode === 'vehicle' ? '<div class="frow" style="margin-top:8px;gap:6px"><input class="fi" id="disp-driver-far-' + i + '" placeholder="운전자 이름" style="font-size:12px"></div>' : '')
      + '</div>';
  });
  html += '<div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">';
  html += '<button class="btn-sm" style="background:#E1F5EE;color:#0F6E56" onclick="_dispatchAddNewGroup(\'far\',\'taxi\')">➕ 택시 그룹 추가</button>';
  html += '<button class="btn-sm" style="background:#FFF3E0;color:#B35900" onclick="_dispatchAddNewGroup(\'far\',\'vehicle\')">➕ 차량 그룹 추가</button>';
  if (plan.farAssignments.length > 1) {
    html += '<button class="btn-sm" style="background:#EDE9FE;color:#5856D6" onclick="_dispatchMergeChecked(\'far\')">☑️ 체크한 그룹 합치기</button>';
  }
  html += '</div>';

  var farHtml = html; html = '';
  // ── 근거리 배치 ──
  html += '<div style="font-size:12px;font-weight:700;color:#8E8E93;margin:16px 0 6px">🚐 근거리 (그룹을 직접 조정할 수 있어요)</div>';
  plan.nearBatches.forEach(function(b, i) {
    html += '<div class="log-card">'
      + '<div class="log-top">'
      + '<label style="display:flex;align-items:center;gap:5px;font-size:12px;font-weight:700"><input type="checkbox" class="disp-merge-near" value="' + i + '"> ' + tripName('near', i, b.label) + ' — ' + b.cities.join('/') + '</label>'
      + '<span class="badge b-ok">' + b.members.length + '/' + b.cap + '명</span>'
      + ' <span onclick="_dispatchDeleteGroup(\'near\',' + i + ')" style="cursor:pointer;color:#FF3B30;font-size:11px;margin-left:6px">🗑️</span>'
      + '</div>'
      + '<div>' + b.members.map(function(m) { return memberChip(m, 'near', i); }).join('') + '</div>'
      + unassignedSelect('near', i)
      + '<div class="frow" style="margin-top:8px;gap:6px"><input class="fi" id="disp-driver-near-' + i + '" placeholder="운전자 이름" style="font-size:12px"></div>'
      + '</div>';
  });
  html += '<div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">';
  html += '<button class="btn-sm" style="background:#E1F5EE;color:#0F6E56" onclick="_dispatchAddNewGroup(\'near\',\'vehicle\')">➕ 차량 배치 추가</button>';
  if (plan.nearBatches.length > 1) {
    html += '<button class="btn-sm" style="background:#EDE9FE;color:#5856D6" onclick="_dispatchMergeChecked(\'near\')">☑️ 체크한 그룹 합치기</button>';
  }
  html += '</div>';
  var nearHtml = html;
  // 하원은 근거리(1차~)를 먼저, 원거리(최종)를 나중에 보여준다
  html = isReturn ? farHtml.replace(/(<div[^>]*>🌆[^<]*<\/div>)/, '$1' + nearHtml) : farHtml + nearHtml;
  html = legendHtml + html;

  // ── 미배정 멤버 풀 ──
  if (plan.unassigned.length) {
    html += '<div style="font-size:12px;font-weight:700;color:#FF3B30;margin:16px 0 6px">⚠️ 미배정 멤버 (' + plan.unassigned.length + '명) — 위 그룹의 드롭다운으로 추가해주세요</div>';
    html += '<div class="log-card">' + plan.unassigned.map(function(m) {
      return '<span style="display:inline-block;background:#FFEBEE;color:#FF3B30;border-radius:6px;padding:3px 8px;margin:2px;font-size:11px"><span style="' + _dispInsStyle(m) + '">' + m.kr + '</span> (' + (m.city||'—') + ')</span>';
    }).join('') + '</div>';
  }

  el.innerHTML = html;
}

// 멤버를 그룹에서 빼서 미배정 풀로
function _dispatchRemoveMember(groupType, groupIdx, mid) {
  var plan = window._dispatchPlan;
  var group = groupType === 'far' ? plan.farAssignments[groupIdx] : plan.nearBatches[groupIdx];
  if (!group) return;
  var idx = group.members.findIndex(function(m) { return m.id === mid; });
  if (idx === -1) return;
  var removed = group.members.splice(idx, 1)[0];
  plan.unassigned.push(removed);
  _renderDispatchGroups();
}

// 미배정 풀(또는 다른 그룹)에서 멤버를 이 그룹으로 추가
function _dispatchAddMember(groupType, groupIdx, mid) {
  var plan = window._dispatchPlan;
  var group = groupType === 'far' ? plan.farAssignments[groupIdx] : plan.nearBatches[groupIdx];
  if (!group) return;
  var idx = plan.unassigned.findIndex(function(m) { return m.id === mid; });
  if (idx === -1) return;
  if (group.mode === 'taxi' && plan.unassigned[idx].ins === 'CLP') { alert('⚠️ ' + plan.unassigned[idx].kr + '님은 CenterLight 멤버라 택시를 탈 수 없습니다.\n우리 차량 그룹에 넣어주세요.'); _renderDispatchGroups(); return; }
  var member = plan.unassigned.splice(idx, 1)[0];
  group.members.push(member);
  if (group.cities && group.cities.indexOf(member.city) === -1) group.cities.push(member.city || '(주소없음)');
  _renderDispatchGroups();
}

// 그룹 전체 삭제 — 멤버는 미배정 풀로 되돌려 보냄
function _dispatchDeleteGroup(groupType, groupIdx) {
  var plan = window._dispatchPlan;
  var arr = groupType === 'far' ? plan.farAssignments : plan.nearBatches;
  var group = arr[groupIdx];
  if (!group) return;
  if (!confirm('이 그룹을 삭제할까요? 멤버 ' + group.members.length + '명은 미배정으로 돌아가요.')) return;
  plan.unassigned = plan.unassigned.concat(group.members);
  arr.splice(groupIdx, 1);
  _renderDispatchGroups();
}

// 새 그룹(택시 또는 차량) 수동 추가 — 처음엔 빈 그룹, 드롭다운으로 멤버를 채움
function _dispatchAddNewGroup(groupType, mode) {
  var plan = window._dispatchPlan;
  if (groupType === 'far') {
    var taxiCount = plan.farAssignments.filter(function(g) { return g.mode === 'taxi'; }).length;
    var label = mode === 'taxi' ? '택시' + (taxiCount + 1) : (plan.direction === '하원' ? '최종 (차량, 직접추가)' : '차량(직접추가)');
    plan.farAssignments.push({ members: [], mode: mode, label: label, cities: [] });
  } else {
    var fleet = getVehicleFleet();
    var vh = fleet[plan.nearBatches.length % fleet.length];
    var roundNo = plan.nearBatches.length + (plan.direction === '하원' ? 1 : 2);
    plan.nearBatches.push({ label: roundNo + '차 (' + vh.label + ', 직접추가)', vehicle: vh.label, members: [], cap: vh.cap, cities: [] });
  }
  _renderDispatchGroups();
}

// 체크한 그룹들을 하나로 합치기 (첫 번째 체크한 그룹으로 나머지를 흡수)
function _dispatchMergeChecked(groupType) {
  var plan = window._dispatchPlan;
  var checkboxClass = groupType === 'far' ? '.disp-merge-far' : '.disp-merge-near';
  var checked = Array.from(document.querySelectorAll(checkboxClass + ':checked')).map(function(el) { return parseInt(el.value); });
  if (checked.length < 2) { alert('합칠 그룹을 2개 이상 체크해주세요'); return; }
  checked.sort(function(a, b) { return a - b; });

  var arr = groupType === 'far' ? plan.farAssignments : plan.nearBatches;
  // 택시 + 차량을 합치면 차량 그룹으로 합침 (CenterLight 멤버가 택시에 들어가지 않게)
  var vIdx = checked.filter(function(k) { return arr[k] && arr[k].mode !== 'taxi'; });
  var baseIdx = vIdx.length ? vIdx[0] : checked[0];
  var base = arr[baseIdx];
  if (base.mode === 'taxi' && checked.some(function(k) { return arr[k].members.some(function(m) { return m.ins === 'CLP'; }); })) {
    alert('⚠️ 택시 그룹끼리 합치면 CenterLight 멤버가 택시에 들어갑니다. CenterLight 멤버는 차량 그룹으로 옮겨주세요.');
    return;
  }
  var others = checked.filter(function(k) { return k !== baseIdx; }).sort(function(a, b) { return b - a; });

  for (var oi = 0; oi < others.length; oi++) {
    var idx = others[oi];
    var toMerge = arr[idx];
    base.members = base.members.concat(toMerge.members);
    (toMerge.cities || []).forEach(function(c) { if (base.cities.indexOf(c) === -1) base.cities.push(c); });
    arr.splice(idx, 1); // 뒤에서부터 제거해야 인덱스 안 꼬임
  }

  var totalCap = groupType === 'near' ? base.cap : null;
  if (totalCap && base.members.length > totalCap) {
    alert('⚠️ 합친 인원(' + base.members.length + '명)이 차량 정원(' + totalCap + '명)을 넘어요. 일부는 다른 그룹으로 다시 빼주세요.');
  }

  _renderDispatchGroups();
}

async function finishDispatchBatch(){
  if(_dispatchBusy||!_dispatchPending)return;_dispatchBusy=true;
  var pending=_dispatchPending,status=document.getElementById('disp-status'),unlock=lockLogBatchControls('#disp-result input,#disp-result select,#disp-result button,#disp-date,#disp-direction');
  try{
    var results=await SheetsAPI.batchWrite('transportation',pending.items,{requireAll:true,scope:pending.scope});
    // Adopt acknowledged rows with their new tokens before any background reload can fail.
    results.forEach(function(r){if(!r.success)return;var item=pending.items[r.index],id=String(item.action==='delete'?item.id:item.value),i=TRANSPORT_LOG.findIndex(function(row){return String(row.ID)===id;});
      if(item.action==='delete'){if(i>=0)TRANSPORT_LOG.splice(i,1);}else{var row=Object.assign({},i>=0?TRANSPORT_LOG[i]:{},item.data,{_writeToken:r.writeToken});if(i>=0)TRANSPORT_LOG[i]=row;else TRANSPORT_LOG.push(row);}
    });renderTransportLog();
    var failed=results.filter(function(r){return !r.success;});
    if(failed.length){status.textContent='배차 미확정 '+failed.length+'건. 기존 행 삭제를 완료하지 않았습니다. 저장 버튼으로 같은 내용을 재시도하거나 기록을 확인해주세요.';alert(failed.map(function(r){return (r.id||'행 '+(r.index+1))+': '+r.error;}).join('\n'));return;}
    _dispatchPending=null;window._dispatchPlan=null;status.textContent='✅ '+pending.scope.direction+' 배차 '+pending.count+'건 저장 확인 완료';
    trpEnsureCovers(pending.scope.date);
    await loadTransportFromSheets();
  }catch(e){status.textContent='배차 저장 결과 재확인 필요: '+e.message+' — 저장 버튼으로 같은 내용 재시도';}
  finally{unlock();_dispatchBusy=false;}
}
// 그 날짜·방향에 CenterLight 화면에서 넣은 차량 시간·메모가 있는지 (settings 시트 cl_day_날짜)
async function _dispClDayWarn(iso, direction) {
  try {
    var res = await SheetsAPI.read('settings');
    var row = ((res && res.ok && res.data) || []).find(function(r) { return String(r['Key'] || '') === 'cl_day_' + iso; });
    if (!row || !row['Value']) return '';
    var d = JSON.parse(row['Value']) || {}, mine = function(k) { return String(k).indexOf('_' + direction + '_') >= 0; };
    var nRun = Object.keys(d.runs || {}).filter(function(k) { return mine(k) && d.runs[k]; }).length;
    var nTrip = Object.keys(d.trip || {}).filter(function(k) { return mine(k) && Object.keys(d.trip[k] || {}).length; }).length;
    if (!nRun && !nTrip) return '';
    return '이 날짜 ' + direction + '에 CenterLight 기록이 이미 있습니다 (차량 시간 ' + nRun + '개 회차' + (nTrip ? ', 기사 메모 ' + nTrip + '개 회차' : '') + ').';
  } catch (e) { return ''; }
}
async function saveDispatchToLog() {
  if(_dispatchBusy)return;
  if(_dispatchPending){if(confirm('이전 배차 저장 결과를 같은 내용으로 다시 확인/재시도할까요? 이후 화면에서 바꾼 내용은 포함되지 않습니다.'))return finishDispatchBatch();return;}

  var plan = window._dispatchPlan;
  if (!plan) { alert('먼저 배차 계획을 생성해주세요'); return; }
  var writer = (document.getElementById('disp-writer') || {}).value.trim();
  var iso = plan.iso;
  // 계획을 만든 방향으로 저장 (선택칸만 바꾸고 저장해서 순서가 뒤바뀌는 것 방지)
  var direction = plan.direction || (document.getElementById('disp-direction') || {}).value || '등원';
  var selDir = (document.getElementById('disp-direction') || {}).value;
  if (selDir && selDir !== direction) { alert('방향을 바꾼 뒤 배차 계획이 다시 만들어지지 않았습니다. 배차 계획을 다시 생성해주세요.'); return; }
  var clTaxi = [];
  plan.farAssignments.forEach(function(g) { if (g.mode === 'taxi') g.members.forEach(function(m) { if (m.ins === 'CLP') clTaxi.push(m.kr + '(' + g.label + ')'); }); });
  if (clTaxi.length && !confirm('⚠️ CenterLight 멤버가 택시 그룹에 있습니다: ' + clTaxi.join(', ') + '\nCenterLight 멤버는 택시를 탈 수 없습니다. 그래도 저장할까요?')) return;
  var entries = [];

  plan.farAssignments.forEach(function(g, i) {
    if (!g.members.length) return; // 빈 그룹(수동 추가 후 안 채운 경우)은 저장 안 함
    var driver = '';
    if (g.mode === 'vehicle') {
      var driverEl = document.getElementById('disp-driver-far-' + i);
      driver = driverEl ? driverEl.value.trim() : '';
    }
    entries.push({
      'ID': 'TRP' + iso.replace(/-/g,'') + '_' + direction + '_far_' + g.label.replace(/\s+/g, '') + '_' + i,
      '날짜': iso, '방향': direction, '차량': g.label, '운전자': driver,
      '그룹': '원거리-' + g.cities.join('/'), '인원수': g.members.length,
      '멤버ID목록': g.members.map(function(m) { return m.id; }).join(','),
      '멤버명단': g.members.map(function(m) { return m.kr; }).join(', '),
      '메모': '', '작성자': writer, '작성시각': new Date().toLocaleString('ko-KR'),
    });
  });

  plan.nearBatches.forEach(function(b, i) {
    if (!b.members.length) return;
    var driverEl = document.getElementById('disp-driver-near-' + i);
    var driver = driverEl ? driverEl.value.trim() : '';
    entries.push({
      'ID': 'TRP' + iso.replace(/-/g,'') + '_' + direction + '_near' + i,
      '날짜': iso, '방향': direction, '차량': b.label, '운전자': driver,
      '그룹': '근거리-' + b.label, '인원수': b.members.length,
      '멤버ID목록': b.members.map(function(m) { return m.id; }).join(','),
      '멤버명단': b.members.map(function(m) { return m.kr; }).join(', '),
      '메모': '', '작성자': writer, '작성시각': new Date().toLocaleString('ko-KR'),
    });
  });

  if (plan.unassigned.length) {
    if (!confirm('⚠️ 미배정 멤버 ' + plan.unassigned.length + '명이 있어요. 이대로 저장할까요? (미배정 멤버는 기록되지 않아요)')) return;
  }

  if (!entries.length) { alert('저장할 배차 내용이 없어요'); return; }

  var statusEl = document.getElementById('disp-status');

  if(!Array.isArray(plan.baseline)){statusEl.textContent='최신 배차 계획을 다시 생성해주세요.';return;}
  var old=plan.baseline.filter(function(r){return r['방향']===direction&&r['그룹']!=='캔슬'&&r['그룹']!=='추가';}),byId={};old.forEach(function(r){byId[String(r.ID)]=r;});
  var ids=new Set(entries.map(function(r){return String(r.ID);}));
  var items=entries.map(function(r){return {action:'upsert',key:'ID',value:r.ID,data:r,expectedToken:byId[r.ID]?byId[r.ID]._writeToken:null};});
  old.forEach(function(r){if(!ids.has(String(r.ID)))items.push({action:'delete',id:r.ID,expectedToken:r._writeToken});});
  if(items.length>300){statusEl.textContent='배차 변경이 너무 많습니다 (새 배차 '+entries.length+'건 + 기존 '+old.length+'건). 관리자에게 알려주세요.';return;}
  if(old.length>40&&!confirm('⚠️ 이 날짜 '+direction+'에 기존 배차 기록이 '+old.length+'건 쌓여 있습니다 (보통 10~20건).\n이번 저장으로 기존 기록을 모두 이 계획으로 대체하고, 지운 기록은 삭제 보관함에 남깁니다. 계속할까요?'))return;
  // CenterLight 차량 시간·메모가 이미 들어간 날은 경고 (회차 ID가 목록 순서라 다시 저장하면 다른 차에 붙을 수 있음)
  if(old.length){var clw=await _dispClDayWarn(iso,direction);if(clw&&!confirm('⚠️ '+clw+'\n\n배차를 다시 저장하면 그 시간·메모가 다른 차량 회차에 붙을 수 있습니다.\n저장한 뒤 CenterLight 화면에서 차량 시간과 메모를 꼭 다시 확인해주세요.\n\n그래도 저장할까요?'))return;}
  if(!confirm(direction+' 배차 '+entries.length+'건을 저장하고, 기존 계획 '+old.length+'건을 이 계획으로 대체할까요?'))return;
  _dispatchPending={items:items,scope:{date:iso,direction:direction},count:entries.length};
  return finishDispatchBatch();
}

// ══════════════════════════════════════════════════════════════
// 🚫 당일 캔슬 — 배차됐지만 아침에 못 나오는 경우 (예외만 기록해서 용량 최소화)
// ══════════════════════════════════════════════════════════════
// ── ➕ 추가 운행: 이미 저장된 배차는 그대로 두고 회차 한 건만 더함 (늦게 오는 분 · 따로 모시는 분) ──
//  등원: 그 차의 마지막 회차 다음 / 하원: 다른 회차보다 먼저(조퇴 등) 또는 마지막
//  '그룹'=추가 → 배차를 다시 저장해도 지워지지 않음(캔슬처럼), 새 배차 계획에서는 그 멤버를 뺌
var _trpExtraIds = [];
function trpExtraInit() {
  var sel = document.getElementById('xtra-veh');
  if (!sel) return;
  var cur = sel.value;
  sel.innerHTML = '<option value="">차량 선택</option>'
    + VEHICLE_FLEET.map(function(v) { return '<option value="' + trpEsc(v.label) + '">' + trpEsc(trpCleanVehicle(v.label)) + '</option>'; }).join('')
    + '<option value="__taxi">택시 (CenterLight 멤버 불가)</option>';
  if (cur) sel.value = cur;
  trpExtraDirChanged();
  trpExtraRenderChips();
}
function trpExtraDirChanged() {
  var pm = ((document.getElementById('xtra-dir') || {}).value) === '하원', box = document.getElementById('xtra-pm-order');
  if (box) box.style.display = pm ? 'block' : 'none';
  trpExtraGuessDriver();
}
// 그날 같은 방향 그 차의 기존 운전자를 기본값으로 (QA-003)
//  · 자동으로 넣은 값은 차량·방향·날짜가 바뀌면 다시 계산 (없으면 비움)
//  · 직원이 직접 고친 값은 그대로 두고, 저장 확인창에서 한 번 더 보여줌
var _trpExtraAutoDriver = '';
function trpExtraGuessDriver() {
  var veh = (document.getElementById('xtra-veh') || {}).value, dir = (document.getElementById('xtra-dir') || {}).value, el = document.getElementById('xtra-driver');
  if (!el) return;
  var cur = el.value.trim();
  if (cur && cur !== _trpExtraAutoDriver) return; // 직접 입력한 값
  var d = '';
  if (veh && veh !== '__taxi') {
    var iso = (document.getElementById('disp-date') || {}).value || todayISO;
    var hit = TRANSPORT_LOG.filter(function(t) { return trpISO(t['날짜']) === iso && t['방향'] === dir && t['그룹'] !== '캔슬' && trpVehicleInfo(t['차량'], '-').base === veh; });
    d = hit.length ? trpVehicleInfo(hit[hit.length - 1]['차량'], trpDriverName(hit[hit.length - 1]['운전자'])).driver : '';
  }
  el.value = d; _trpExtraAutoDriver = d;
}
function trpExtraAdd(m) {
  if (m && _trpExtraIds.indexOf(String(m.id)) < 0) _trpExtraIds.push(String(m.id));
  setTimeout(function() { resetMSel('xtra'); trpExtraRenderChips(); }, 0);
}
function trpExtraRemove(id) { _trpExtraIds = _trpExtraIds.filter(function(x) { return x !== String(id); }); trpExtraRenderChips(); }
function trpExtraRenderChips() {
  var box = document.getElementById('xtra-chips'); if (!box) return;
  box.innerHTML = _trpExtraIds.length ? _trpExtraIds.map(function(id) {
    var m = MEMBERS.find(function(x) { return x.id === id; });
    return '<span style="display:inline-flex;align-items:center;gap:4px;background:#F2F2F7;border-radius:6px;padding:3px 8px;margin:2px;font-size:12px"><span style="' + (m ? _dispInsStyle(m) : '') + '">' + trpEsc(m ? m.kr : id) + '</span>'
      + '<button type="button" onclick="trpExtraRemove(\'' + trpEsc(id) + '\')" style="border:none;background:none;color:#FF3B30;cursor:pointer;padding:0">✕</button></span>';
  }).join('') : '<span style="font-size:12px;color:#8E8E93">태울 멤버를 위에서 검색해 눌러 추가하세요 (여러 명 가능)</span>';
}
async function saveExtraTrip() {
  trpExtraGuessDriver(); // 자동값이면 지금 고른 차량·방향·날짜로 다시 맞춤
  var iso = (document.getElementById('disp-date') || {}).value || todayISO;
  var dir = (document.getElementById('xtra-dir') || {}).value || '등원';
  var veh = (document.getElementById('xtra-veh') || {}).value || '';
  var driver = ((document.getElementById('xtra-driver') || {}).value || '').trim();
  var driverNote = !driver ? ' · 운전자 없음' : ' · ' + driver + (driver === _trpExtraAutoDriver ? ' (그날 이 차 기사 — 자동)' : ' (직접 입력 — 이 차 기사가 맞는지 확인)');
  var memo = ((document.getElementById('xtra-memo') || {}).value || '').trim();
  var ord = ((document.querySelector('input[name="xtra-ord"]:checked') || {}).value) || 'first';
  var ids = _trpExtraIds.slice(), taxi = veh === '__taxi';
  if (!veh) { alert('차량을 골라주세요.'); return; }
  if (!ids.length) { alert('태울 멤버를 추가해주세요. (검색 후 목록에서 이름을 눌러주세요)'); return; }
  var ms = ids.map(function(id) { var m = MEMBERS.find(function(x) { return x.id === id; }); return m && typeof memberOn === 'function' ? memberOn(m, iso) : m; });
  if (taxi) {
    var cl = ms.filter(function(m) { return m && m.ins === 'CLP'; });
    if (cl.length) { alert('⚠️ ' + cl.map(function(m) { return m.kr; }).join(', ') + '님은 CenterLight 멤버라 택시를 탈 수 없습니다.\n우리 차량을 골라주세요.'); return; }
  }
  var btn = document.getElementById('xtra-save'); if (btn) btn.disabled = true;
  try {
    // 그날 그 방향 배차를 서버에서 새로 읽어 회차 순서·중복 확인
    var res = await SheetsAPI.readByDate('transportation', iso);
    if (!res || !res.ok || !Array.isArray(res.data)) throw new Error('그날 배차를 확인하지 못했습니다.');
    var recs = res.data.filter(function(r) { return trpISO(r['날짜']) === iso && r['방향'] === dir && r['그룹'] !== '캔슬'; });
    var dup = ids.filter(function(id) { return recs.some(function(r) { return String(r['멤버ID목록'] || '').split(',').map(function(x) { return x.trim(); }).indexOf(id) >= 0; }); });
    if (dup.length && !confirm(dup.map(function(id) { var m = MEMBERS.find(function(x) { return x.id === id; }); return m ? m.kr : id; }).join(', ') + '님은 이미 이 날 ' + dir + ' 배차에 들어 있습니다.\n그래도 추가 운행에 넣을까요? (원래 배차에서 빼려면 다음에 배차를 다시 저장할 때 정리하세요)')) return;
    var nums = recs.map(function(r) { var m = String(r['차량'] || '').match(/^(\d+)\s*차/); return m ? +m[1] : null; }).filter(function(n) { return n != null; });
    var maxN = nums.length ? Math.max.apply(null, nums) : 1;
    var label = taxi ? '택시 (추가)'
      : dir === '등원' ? (maxN + 1) + '차 (' + veh + ', 추가)'
      : (ord === 'last' ? '최종+ (' + veh + ', 추가)' : '0차 (' + veh + ', 추가)');
    var names = ms.map(function(m, i) { return m ? m.kr : ids[i]; });
    var vehName = taxi ? '택시' : trpCleanVehicle(veh);
    if (!confirm(iso + ' ' + dir + ' 추가 운행\n차량: ' + vehName + (taxi ? '' : driverNote) + (dir === '하원' && !taxi ? ' (' + (ord === 'last' ? '마지막' : '다른 회차보다 먼저') + ')' : '') + '\n멤버: ' + names.join(', ') + '\n\n저장할까요? (기존 배차는 그대로 둡니다)')) return;
    var entry = {
      'ID': 'TRP' + iso.replace(/-/g, '') + '_' + dir + '_extra_' + Date.now(),
      '날짜': iso, '방향': dir, '차량': label, '운전자': taxi ? '' : driver,
      '그룹': '추가', '인원수': ids.length,
      '멤버ID목록': ids.join(','), '멤버명단': names.join(','),
      '메모': memo, '작성자': '', '작성시각': new Date().toLocaleString('ko-KR'),
    };
    await SheetsAPI.post({ action: 'append', sheet: 'transportation', data: entry });
    _trpExtraIds = []; trpExtraRenderChips();
    ['xtra-memo'].forEach(function(id) { var el = document.getElementById(id); if (el) el.value = ''; });
    alert('✅ 추가 운행 저장됨 — ' + vehName + ' · ' + names.join(', '));
    trpEnsureCovers(iso);
    loadTransportFromSheets();
  } catch (e) {
    alert('❌ 저장 실패: ' + (e.message || e));
  } finally { if (btn) btn.disabled = false; }
}

function filterCancelMemberList() { filterMSel('cancel'); }

async function saveCancelLog() {
  var mid = getMSel('cancel');
  if (!mid) { alert('멤버를 선택해주세요. (검색 후 목록에서 이름을 눌러주세요)'); return; }
  var m = MEMBERS.find(function(x) { return x.id === mid; });
  var reason = (document.getElementById('cancel-reason') || {}).value.trim();
  var iso = document.getElementById('disp-date').value || todayISO;

  var entry = {
    'ID': 'TRP' + Date.now() + '_cancel_' + mid,
    '날짜': iso, '방향': '등원', '차량': '', '운전자': '',
    '그룹': '캔슬', '인원수': 1,
    '멤버ID목록': mid, '멤버명단': m ? m.kr : mid,
    '메모': reason, '작성자': '', '작성시각': new Date().toLocaleString('ko-KR'),
  };

  try {
    await SheetsAPI.post({ action: 'append', sheet: 'transportation', data: entry });
    alert('✅ ' + (m ? m.kr : mid) + ' 당일 캔슬 기록됨');
    document.getElementById('cancel-reason').value = '';
    resetMSel('cancel');
    trpEnsureCovers(iso);
    loadTransportFromSheets();
  } catch(e) {
    alert('❌ 저장 실패: ' + e.message);
  }
}

// ══════════════════════════════════════════════════════════════
// 🚐 트랜스포테이션 로그 (기록 조회)
// ══════════════════════════════════════════════════════════════
var TRANSPORT_LOG = [];

// 차량 기록 검색: 고른 기간만 서버에서 읽음 (예전처럼 시트 전체를 읽지 않음)
var _trpLoadGen = 0;
function _trpVal(id) { return ((document.getElementById(id) || {}).value || '').trim(); }
function trpEnsureRange() {
  var f = document.getElementById('trp-from'), t = document.getElementById('trp-to');
  if (f && t && !f.value && !t.value) { f.value = todayISO; t.value = todayISO; }
}
// 저장한 날짜가 지금 검색 기간 밖이면 그 날짜로 바꿈
function trpEnsureCovers(iso) {
  var f = document.getElementById('trp-from'), t = document.getElementById('trp-to');
  if (!f || !t || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return;
  if (!f.value || !t.value || iso < f.value || iso > t.value) { f.value = iso; t.value = iso; }
}
// 빠른 기간: 0=오늘, 6=최근 7일
function trpSetRange(days) {
  var t = new Date(todayISO + 'T12:00:00'), f = new Date(t.getTime() - days * 864e5);
  document.getElementById('trp-from').value = f.toLocaleDateString('sv-SE');
  document.getElementById('trp-to').value = todayISO;
  loadTransportFromSheets();
}
function loadTransportFromSheets() {
  trpEnsureRange();
  var from = _trpVal('trp-from'), to = _trpVal('trp-to'), st = document.getElementById('trp-status'), gen = ++_trpLoadGen;
  var say = function (t) { if (st) st.textContent = t; };
  if (!from || !to) { say('시작일과 종료일을 골라주세요.'); return Promise.resolve(); }
  if (from > to) { say('⚠️ 시작일이 종료일보다 늦습니다.'); return Promise.resolve(); }
  if ((new Date(to) - new Date(from)) / 864e5 > 366) { say('⚠️ 한 번에 최대 1년까지 볼 수 있습니다.'); return Promise.resolve(); }
  say('⏳ 차량 기록 불러오는 중…');
  return SheetsAPI.readByRange('transportation', from, to).then(function (res) {
    if (gen !== _trpLoadGen) return;
    if (!res || !res.ok || !Array.isArray(res.data)) throw new Error((res && res.error) || '조회 실패');
    res.data.forEach(function (r) { if (r) r['날짜'] = trpISO(r['날짜']) || r['날짜']; });
    WriteGuard.adopt(res, function () { TRANSPORT_LOG = res.data; });
    say('');
    renderTransportLog();
  }).catch(function (e) {
    if (gen !== _trpLoadGen) return;
    say('❌ 차량 기록을 불러오지 못했습니다: ' + (e && e.message || e) + ' — 날짜를 다시 고르거나 새로고침 해주세요.');
  });
}

var _trpViewMode = 'group'; // 'group' | 'person'

function setTrpViewMode(mode) {
  _trpViewMode = mode;
  document.querySelectorAll('#trp-view-toggle button').forEach(function(b) { b.classList.remove('active'); });
  var btn = document.getElementById('trp-view-' + mode);
  if (btn) btn.classList.add('active');
  renderTransportLog();
}

// 한 배차 기록의 탄 멤버 (ID 목록 + 이름 목록)
function _trpRiders(t, iso) {
  var ids = String(t['멤버ID목록'] || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  var names = String(t['멤버명단'] || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  var n = Math.max(ids.length, names.length), out = [];
  for (var i = 0; i < n; i++) {
    var m0 = ids[i] ? MEMBERS.find(function (x) { return x.id === ids[i]; }) : null;
    var m = m0 && typeof memberOn === 'function' && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? memberOn(m0, iso) : m0;
    var en = m ? (String(m.lastName || '') + ' ' + String(m.firstName || '')).trim() : '';
    out.push({ id: ids[i] || '', kr: (m && m.kr) || names[i] || ids[i] || '—', en: en, m: m });
  }
  return out;
}
function _trpMatch(r, q) { return !q || [r.kr, r.en, r.id].some(function (v) { return String(v || '').toLowerCase().indexOf(q) >= 0; }); }
function _trpDayLabel(iso) { var d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : (iso.slice(5).replace('-', '/') + ' (' + ['일','월','화','수','목','금','토'][d.getDay()] + ')'); }

function renderTransportLog() {
  var from = _trpVal('trp-from'), to = _trpVal('trp-to'), q = _trpVal('trp-q').toLowerCase();
  var list = TRANSPORT_LOG.filter(function (t) { var d = trpISO(t['날짜']); return (!from || d >= from) && (!to || d <= to); });
  // 차량별 회차 이름 (Van2 2차) — 저장된 배차 이름은 그대로, 화면에만
  var trips = list.filter(function(t) { return t['그룹'] !== '캔슬'; }), infos = trpTripInfosFor(trips), tripInfo = new Map();
  trips.forEach(function(t, i) { tripInfo.set(t, infos[i]); });
  var vehLabel = function(t) { var x = tripInfo.get(t); return x ? trpTripLabel(x) : (t['차량'] || ''); };
  // 이름 검색: 그 멤버가 탄 기록만
  var riders = new Map();
  list.forEach(function (t) { riders.set(t, _trpRiders(t, trpISO(t['날짜']))); });
  if (q) list = list.filter(function (t) { return riders.get(t).some(function (r) { return _trpMatch(r, q); }); });
  list.sort(function(a, b) {
    var d = trpISO(b['날짜']).localeCompare(trpISO(a['날짜']));
    if (d !== 0) return d;
    var dir = (a['방향'] === '하원' ? 1 : 0) - (b['방향'] === '하원' ? 1 : 0);
    if (dir !== 0) return dir;
    var x = tripInfo.get(a), y = tripInfo.get(b);
    if (!x || !y) return x ? -1 : y ? 1 : 0; // 캔슬은 그 방향 맨 아래
    return trpCompareTrips(x, y);
  });

  var listEl = document.getElementById('trp-list');
  if (!listEl) return;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  if (_trpViewMode === 'person') {
    // ── 개인별로 펼쳐서 표: 날짜 | 방향 | 이름 | 차량 | 운전자 ──
    var rows = [];
    list.forEach(function(t) {
      var iso = trpISO(t['날짜']);
      riders.get(t).forEach(function (r) {
        if (!_trpMatch(r, q)) return;
        rows.push({ date: iso, dir: t['방향'], r: r, vehicle: t['그룹'] === '캔슬' ? '🚫 캔슬' + (t['메모'] ? ' — ' + t['메모'] : '') : vehLabel(t) + (t['그룹'] === '추가' ? ' (추가)' : ''), driver: t['그룹'] === '캔슬' ? '' : t['운전자'] });
      });
    });
    if (!rows.length) { listEl.innerHTML = '<div class="empty-msg">기록 없음</div>'; return; }
    listEl.innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:12px">'
      + '<thead><tr style="background:#F2F2F7;text-align:left">'
      + '<th style="padding:6px 8px">날짜</th><th style="padding:6px 8px">방향</th><th style="padding:6px 8px">이름</th><th style="padding:6px 8px">차량</th><th style="padding:6px 8px">운전자</th>'
      + '</tr></thead><tbody>'
      + rows.map(function(x) {
          return '<tr style="border-bottom:.5px solid #E5E5EA">'
            + '<td style="padding:6px 8px;white-space:nowrap">' + esc(_trpDayLabel(x.date)) + '</td>'
            + '<td style="padding:6px 8px">' + esc(x.dir || '') + '</td>'
            + '<td style="padding:6px 8px;font-weight:700"><span style="' + (x.r.m ? _dispInsStyle(x.r.m) : '') + '">' + esc(x.r.kr) + '</span></td>'
            + '<td style="padding:6px 8px">' + esc(x.vehicle || '—') + '</td>'
            + '<td style="padding:6px 8px">' + esc(x.driver || '—') + '</td>'
            + '</tr>';
        }).join('')
      + '</tbody></table>';
    return;
  }

  // ── 차량별 보기 (기본): 날짜 → 오전/오후 → Van1 1차, 2차 … ──
  if (!list.length) { listEl.innerHTML = '<div class="empty-msg">기록 없음</div>'; return; }
  var html = (typeof _dispInsLegend === 'function' ? _dispInsLegend() : ''), lastDay = '', lastDir = '';
  list.forEach(function (t) {
    var iso = trpISO(t['날짜']), dir = t['방향'] || '', isCancel = t['그룹'] === '캔슬', rs = riders.get(t);
    if (iso !== lastDay) {
      var dayRecs = list.filter(function (x) { return trpISO(x['날짜']) === iso && x['그룹'] !== '캔슬'; });
      html += '<div style="font-size:14px;font-weight:800;margin:14px 0 4px">📅 ' + esc(_trpDayLabel(iso))
        + ' <span style="font-size:11px;font-weight:600;color:#8E8E93">오전 ' + dayRecs.filter(function (x) { return x['방향'] !== '하원'; }).length + '회차 · 오후 ' + dayRecs.filter(function (x) { return x['방향'] === '하원'; }).length + '회차</span></div>';
      lastDay = iso; lastDir = '';
    }
    if (dir !== lastDir) { html += '<div style="font-size:12px;font-weight:700;color:' + (dir === '하원' ? '#5856D6' : '#D85A30') + ';margin:6px 0 4px">' + (dir === '하원' ? '🌆 오후 (하원)' : '🌅 오전 (등원)') + '</div>'; lastDir = dir; }
    var chips = rs.map(function (r) {
      var hit = q && _trpMatch(r, q);
      return '<span style="display:inline-block;background:' + (hit ? '#FFF4CC' : '#F2F2F7') + ';border-radius:6px;padding:2px 7px;margin:2px;font-size:12px' + (hit ? ';outline:1.5px solid #F5A623' : '') + '">'
        + '<span style="' + (r.m ? _dispInsStyle(r.m) : '') + '">' + esc(r.kr) + '</span></span>';
    }).join('');
    html += '<div class="log-card" style="padding:8px 10px;margin-bottom:6px">'
      + '<div class="log-top"><div class="log-name">' + (isCancel ? '<span class="badge b-red">🚫 당일 캔슬</span>' : '🚐 ' + esc(vehLabel(t) || '—') + (t['그룹'] === '추가' ? ' <span class="badge" style="background:#E1F5EE;color:#0F6E56">➕ 추가 운행</span>' : ''))
      + (isCancel ? '' : ' <span style="font-size:11px;color:#8E8E93;font-weight:500">· ' + esc(t['운전자'] || '운전자 —') + '</span>') + '</div>'
      + (isCancel ? '' : '<span class="badge b-blue">' + rs.length + '명</span>') + '</div>'
      + '<div style="margin-top:2px">' + chips + '</div>'
      + (t['메모'] ? '<div style="font-size:11px;color:#8E8E93;margin-top:2px">' + esc(t['메모']) + '</div>' : '')
      + '</div>';
  });
  listEl.innerHTML = html;
}

function trpEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function trpISO(v){var s=String(v==null?'':v).trim();var m=s.match(/^(\d{4}-\d{2}-\d{2})/);return m?m[1]:'';}
function trpUSDate(iso){var p=iso.split('-');if(p.length!==3)return iso;var d=new Date(+p[0],+p[1]-1,+p[2]);return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]+' '+p[1]+'/'+p[2]+'/'+p[0];}
function trpMemberName(m,fallback){
  if(!m)return fallback||'';
  if(m.lastName||m.firstName)return (String(m.lastName||'').toUpperCase()+(m.firstName?', '+m.firstName:'')+(m.middleName?' '+String(m.middleName).charAt(0)+'.':'')).trim();
  return m.en||m.kr||fallback||'';
}
function trpDriverName(d){
  d=String(d||'').trim();if(!d)return '';
  var list=(typeof STAFF!=='undefined'&&Array.isArray(STAFF))?STAFF:[];
  var s=list.find(function(x){return x.nameKr===d||x.name===d||String(x.name||'').toUpperCase()===d.toUpperCase();});
  return s&&s.name?s.name:d;
}
function trpDOB(m){var v=trpISO(m&&m.dob);if(!v)return '—';var p=v.split('-');return p[1]+'/'+p[2]+'/'+p[0];}
// 예전 형식 "10차 (Van1 (SEO,HYO HAN))" → 차량 Van1 · 운전자 SEO, HYO HAN
function trpVehicleInfo(label,driver){
  var raw=String(label||'').trim(),norm=raw.replace(/\s+/g,'').toLowerCase(),base='';
  VEHICLE_FLEET.forEach(function(v){var k=String(v.label||'').replace(/\s+/g,'').toLowerCase();if(k&&norm.indexOf(k)>=0&&k.length>base.replace(/\s+/g,'').length)base=v.label;});
  if(!driver){var m=raw.match(/\(([^()]*[A-Za-z][^()]*)\)\)?\s*$/);if(m&&!/^(van|minivan)/i.test(m[1].trim()))driver=m[1].replace(/\s*,\s*/g,', ').trim();}
  var num=raw.match(/^(\d+)\s*차/),shown=base?(base+(num?' · Run '+num[1]:'')):raw.replace(/^택시\s*/,'Taxi ').replace(/^(\d+)\s*차/,'Run $1');
  return {label:shown,base:base||raw,driver:driver||'',fleet:!!base,name:base?trpCleanVehicle(base):''};
}
// 차량 이름에 붙은 운전자 이름 빼기: "Minivan 2 (jeong kyoung sook)" → "Minivan 2"
function trpCleanVehicle(v){var s=String(v||'').trim(),m=s.match(/^(.*\S)\s*\(([^()]*)\)\s*$/);return m&&/[A-Za-z]/.test(m[2])&&!/^(van|minivan)/i.test(m[2].trim())?m[1].trim():s;}
// "Van2" → "Van 2" (영어 인쇄용)
function trpSpacedVehicle(v){return String(v||'').replace(/^([A-Za-z]+)(\d+)$/,'$1 $2');}
// 차량 순서: Van(번호순) → Minivan(번호순) → 그 밖의 차량 → 택시
function trpVehicleSortKey(v){var s=String(v||'').replace(/\s+/g,'').toLowerCase(),n=+((s.match(/(\d+)$/)||[])[1]||0);return {r:/^van/.test(s)?0:/^minivan/.test(s)?1:/^(택시|taxi)/.test(s)?3:2,n:n,s:s};}
function trpCompareVehicles(a,b){var x=trpVehicleSortKey(a),y=trpVehicleSortKey(b);return x.r-y.r||x.n-y.n||(x.s<y.s?-1:x.s>y.s?1:0);}
// 저장된 배차 이름의 하루 전체 순서: "3차 (Van2)"=3 · 등원 원거리(번호 없음)=맨 앞 · "최종 (…)"/하원 원거리=맨 끝
function trpRunOrder(raw,dir){raw=String(raw||'').trim();var m=raw.match(/^(\d+)\s*차/);if(m)return +m[1];if(/^최종\+/.test(raw))return 10000;if(/^최종/.test(raw))return 9999;return dir==='하원'?9999:1;}
// 차량별 회차 번호 (그날·같은 방향·같은 차 안에서 1차, 2차 …)
//  저장된 배차 기록("3차 (Van2)")은 그대로 두고 화면·인쇄 이름만 바꾼다
//  items: [{raw:'3차 (Van2)', dir:'등원', date:'2026-12-08'}] → 같은 순서로 [{veh:'Van2', n:2, …}]
function trpTripInfos(items){
  var out=(items||[]).map(function(it){
    var raw=String(it.raw==null?'':it.raw).trim();
    if(/^(택시|taxi)/i.test(raw))return {raw:raw,taxi:true,fleet:false,veh:raw.replace(/^(택시|taxi)\s*/i,'Taxi '),n:0};
    var vi=trpVehicleInfo(raw,'-');
    return {raw:raw,taxi:false,fleet:vi.fleet,veh:vi.fleet?vi.name:'',n:0,order:trpRunOrder(raw,it.dir),key:String(it.date||'')+'|'+String(it.dir||'')+'|'+(vi.fleet?vi.name.replace(/\s+/g,'').toLowerCase():'')};
  });
  var groups={};out.forEach(function(o,i){if(o.fleet)(groups[o.key]=groups[o.key]||[]).push(i);});
  Object.keys(groups).forEach(function(k){groups[k].sort(function(a,b){return out[a].order-out[b].order||a-b;}).forEach(function(i,j){out[i].n=j+1;});});
  return out;
}
function trpTripInfosFor(records){return trpTripInfos((records||[]).map(function(t){return {raw:t['차량'],dir:t['방향'],date:trpISO(t['날짜'])};}));}
// 화면: "Van2 2차" / 영어 인쇄: "Van 2 – Trip 2" (차량 목록에 없는 이름은 저장된 이름 그대로)
function trpTripLabel(info,en){
  if(!info)return '';
  if(info.taxi)return en?info.veh:info.raw;
  if(!info.fleet||!info.n)return en?String(info.raw).replace(/^(\d+)\s*차/,'Run $1'):info.raw;
  return en?trpSpacedVehicle(info.veh)+' – Trip '+info.n:info.veh+' '+info.n+'차';
}
// 같은 날짜·방향 안에서 차량 순서 → 회차 순서
function trpCompareTrips(a,b){
  if(!!a.taxi!==!!b.taxi)return a.taxi?1:-1;
  if(!!a.fleet!==!!b.fleet)return a.fleet?-1:1;
  return trpCompareVehicles(a.veh||a.raw,b.veh||b.raw)||(a.n||0)-(b.n||0)||String(a.raw).localeCompare(String(b.raw));
}
function trpGroupLabel(g){return String(g||'').replace(/^원거리-?/,'Far · ').replace(/^근거리-?/,'Near · ');}

async function printTransportAudit(){
  var from=(document.getElementById('trp-from')||{}).value,to=(document.getElementById('trp-to')||{}).value;
  if(!from||!to){alert('시작일과 종료일을 먼저 선택해주세요.');return;}
  if(from>to){alert('시작일이 종료일보다 늦습니다.');return;}
  if((new Date(to)-new Date(from))/864e5>366){alert('한 번에 최대 1년까지 인쇄할 수 있습니다.');return;}
  var w=window.open('','_blank');
  if(!w){alert('팝업 차단을 해제해주세요.');return;}
  w.document.write('<p style="font:14px Arial;padding:20px">Loading transportation log…</p>');
  try{
    var res=await Promise.all([SheetsAPI.readByRange('transportation',from,to),loadVehicleFleetFromSheets()]);
    if(!res[0]||!res[0].ok||!Array.isArray(res[0].data))throw new Error('차량 기록을 불러오지 못했습니다.');
    var html=trpAuditHTML(from,to,res[0].data);
    if(w.closed)return;
    w.document.open();w.document.write(html);w.document.close();
  }catch(e){if(!w.closed)w.document.body.innerHTML='<p style="font:14px Arial;padding:20px;color:#c00">'+trpEsc(e.message||e)+'</p>';}
}

// 탑승 멤버 목록: ID 목록이 숫자로 깨진 예전 기록(예: 1.13e+35)은 이름 목록으로 멤버를 찾음
// 배차 기록의 탑승자 — 그 배차 날짜 기준 멤버 정보(보험사·ID·주소 이력 반영)
function trpRiders(t){
  var list=_trpRidersRaw(t),d=trpISO(t&&t['날짜']);
  if(typeof memberOn==='function'&&/^\d{4}-\d{2}-\d{2}$/.test(d))list.forEach(function(x){if(x.m)x.m=memberOn(x.m,d);});
  return list;
}
function _trpRidersRaw(t){
  var rawIds=String(t['멤버ID목록']==null?'':t['멤버ID목록']).split(',').map(function(x){return x.trim();}).filter(Boolean);
  var names=String(t['멤버명단']||'').split(',').map(function(x){return x.trim();}).filter(Boolean);
  var idsOk=rawIds.length&&rawIds.every(function(x){return /^[A-Za-z0-9_-]+$/.test(x)&&!!findMemberByAnyId(x);})&&(!names.length||rawIds.length===names.length);
  if(idsOk)return rawIds.map(function(id,i){var m=findMemberByAnyId(id);return {id:m.id,m:m,name:names[i]||id};});
  if(names.length)return names.map(function(n){var u=n.toUpperCase(),m=MEMBERS.find(function(x){return x.kr===n;})||MEMBERS.find(function(x){return x.en&&x.en.toUpperCase()===u;});return {id:m?m.id:n,m:m||null,name:n};});
  return rawIds.map(function(id){var m=findMemberByAnyId(id);return {id:m?m.id:id,m:m,name:id};});
}
function trpAuditHTML(from,to,records){
  // 당일 캔슬 (날짜+멤버)
  var cancels={};
  records.forEach(function(t){if(t['그룹']!=='캔슬')return;var d=trpISO(t['날짜']);trpRiders(t).forEach(function(r){cancels[d+'|'+r.id]=t['메모']||'';});});
  var trips=records.filter(function(t){return t['그룹']!=='캔슬'&&trpISO(t['날짜'])>=from&&trpISO(t['날짜'])<=to;});
  // 차량별 회차 이름 (Van 2 – Trip 2)
  var tinfo=new Map(),tlist=trpTripInfosFor(trips);trips.forEach(function(t,i){tinfo.set(t,tlist[i]);});
  trips.sort(function(a,b){return trpISO(a['날짜']).localeCompare(trpISO(b['날짜']))||((a['방향']==='등원'?0:1)-(b['방향']==='등원'?0:1))||trpCompareTrips(tinfo.get(a),tinfo.get(b));});
  var runs=[],summary={},totalTrips=0,notCounted=0,vehicles={};
  trips.forEach(function(t){
    var d=trpISO(t['날짜']),pick=t['방향']!=='하원',vi=trpVehicleInfo(t['차량'],trpDriverName(t['운전자'])),veh=vi.base,run={d:d,pick:pick,veh:trpTripLabel(tinfo.get(t),true)||vi.label,plate:vehiclePlateOn(vi.base,d),driver:vi.driver,people:[],present:0};
    if(veh&&VEHICLE_FLEET.some(function(x){return x.label===veh;}))vehicles[veh]=1;
    trpRiders(t).forEach(function(rd){
      // 출결과 교차 검증하지 않음: 차량 기록 그대로. 당일 캔슬(차량 기록)만 제외
      var m=rd.m,id=rd.id,mid=rd.id,status='',counted=true;
      if(cancels[d+'|'+mid]!==undefined){status='Cancelled'+(cancels[d+'|'+mid]?' – '+cancels[d+'|'+mid]:'');counted=false;}
      if(counted){totalTrips++;run.present++;summary[mid]=summary[mid]||{m:m,id:id,pick:0,drop:0};summary[mid][pick?'pick':'drop']++;}else notCounted++;
      run.people.push({name:trpMemberName(m,rd.name),dob:trpDOB(m),chart:m?(m.chartNo||m.id):'—',medicaid:m?m.medicaid:'',status:status+(m?'':(status?' · ':'')+'member not matched'),counted:counted});
    });
    runs.push(run);
  });
  // 날짜별 표: 한 줄 = 운행 1건 (날짜 칸은 그날 첫 줄에 한 번만)
  var lastDate='',body=runs.map(function(r){
    var newDate=r.d!==lastDate;lastDate=r.d;
    var ppl=r.people.map(function(x,i){return '<div class="p'+(x.counted?'':' nc')+'"><span class="n">'+(i+1)+'.</span> <b>'+trpEsc(x.name)+'</b> <span class="id">DOB '+trpEsc(x.dob)+' · ID '+trpEsc(x.chart)+' · Medicaid '+trpEsc(x.medicaid||'—')+'</span>'+(x.status?' <i>('+trpEsc(x.status)+')</i>':'')+'</div>';}).join('');
    return '<tr class="'+(newDate?'nd':'')+'">'
      +'<td class="dt">'+(newDate?'<b>'+trpEsc(trpUSDate(r.d))+'</b>':'')+'</td>'
      +'<td>'+(r.pick?'<b>Pick-up</b><br><small>Home → Center</small>':'<b>Drop-off</b><br><small>Center → Home</small>')+'</td>'
      +'<td><b>'+trpEsc(r.veh||'—')+'</b>'+(r.plate?'<br><small>Plate '+trpEsc(r.plate)+'</small>':'')+'</td>'
      +'<td>'+trpEsc(r.driver||'—')+'</td>'
      +'<td class="c"><b>'+r.present+'</b>'+(r.present!==r.people.length?'<br><small>of '+r.people.length+' listed</small>':'')+'</td>'
      +'<td>'+ppl+'</td></tr>';
  }).join('');
  var sum=Object.keys(summary).map(function(k){return summary[k];}).sort(function(a,b){return trpMemberName(a.m,a.id).localeCompare(trpMemberName(b.m,b.id));});
  var sumRows=sum.map(function(x){return '<tr><td><b>'+trpEsc(trpMemberName(x.m,x.id))+'</b></td><td>'+trpEsc(trpDOB(x.m))+'</td><td>'+trpEsc(x.m?(x.m.chartNo||x.m.id):x.id)+'</td><td>'+trpEsc(x.m?x.m.medicaid:'')+'</td><td class="c">'+x.pick+'</td><td class="c">'+x.drop+'</td><td class="c"><b>'+(x.pick+x.drop)+'</b></td></tr>';}).join('');
  var fleetRows=Object.keys(vehicles).sort(function(a,b){return trpCompareVehicles(trpCleanVehicle(a),trpCleanVehicle(b));}).map(function(v){var f=VEHICLE_FLEET.find(function(x){return x.label===v;});var plates=[];((f&&f.plateHistory)||[]).forEach(function(h){if(h.plate&&plates.indexOf(h.plate)<0)plates.push(h.plate);});if(!plates.length&&f&&f.plate)plates.push(f.plate);return trpEsc(trpSpacedVehicle(trpCleanVehicle(v)))+': '+(plates.length?trpEsc(plates.join(' / ')):'plate not set');}).join(' · ');
  var who=(window.ADCSession&&ADCSession.userName())||'';
  var C=(typeof BILLING_CONFIG!=='undefined')?BILLING_CONFIG:{providerName:'NUMBER ONE ADULT DAYCARE',providerAddr:'',NPI:''};
  var now=new Date(),stamp=(now.getMonth()+1)+'/'+now.getDate()+'/'+now.getFullYear()+' '+now.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
  return '<!doctype html><html><head><meta charset="utf-8"><title>Transportation Log '+from+' to '+to+'</title><style>'
    +'@page{size:letter landscape;margin:10mm}body{font:10.5px Arial,Helvetica,sans-serif;color:#111;margin:0}@media screen{body{padding:12px 18px}}'
    +'.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:8px}'
    +'.hd h1{font-size:17px;margin:0}.hd .sub{font-size:10.5px;color:#333;margin-top:2px}.hd .r{text-align:right;font-size:10.5px}'
    +'.stats{display:flex;gap:18px;font-size:10.5px;margin:0 0 8px}.stats b{font-size:12px}'
    +'table{border-collapse:collapse;width:100%}th,td{border:1px solid #9a9a9a;padding:3px 5px;vertical-align:top;text-align:left}'
    +'th{background:#e9e9e9;font-size:10px}thead{display:table-header-group}tr{break-inside:avoid}small{color:#444;font-size:9px}'
    +'.c{text-align:center}tr.nd td{border-top:2px solid #111}td.dt{background:#f6f6f6}.p{padding:1px 0}.p .n{display:inline-block;width:16px;color:#555}.p .id{color:#333;font-size:9.5px}.p.nc{color:#888}.p.nc b{font-weight:normal;text-decoration:line-through}'
    +'h2{font-size:13px;margin:16px 0 6px;break-after:avoid}.note{font-size:9.5px;color:#333;margin:8px 0}'
    +'.sign{display:flex;gap:40px;margin-top:26px;font-size:10.5px}.sign div{flex:1;border-top:1px solid #111;padding-top:3px}'
    +'.bar{position:sticky;top:0;background:#fff;padding:8px 0;text-align:right}.bar button{font:13px Arial;padding:7px 16px;cursor:pointer}'
    +'@media print{.bar{display:none}}</style></head><body>'
    +'<div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>'
    +'<div class="hd"><div><h1>Transportation Log</h1><div class="sub">'+trpEsc(C.providerName)+' · '+trpEsc(C.providerAddr)+(C.NPI?' · NPI '+trpEsc(C.NPI):'')+'</div></div>'
    +'<div class="r"><b>Period: '+trpEsc(trpUSDate(from))+' – '+trpEsc(trpUSDate(to))+'</b><br>Printed '+trpEsc(stamp)+(who?' by '+trpEsc(who):'')+'</div></div>'
    +'<div class="stats"><span>Vehicle runs: <b>'+runs.length+'</b></span><span>Participant trips: <b>'+totalTrips+'</b></span><span>Cancelled same day: <b>'+notCounted+'</b></span><span>Participants transported: <b>'+sum.length+'</b></span></div>'
    +(runs.length?'<table><thead><tr><th style="width:11%">Date</th><th style="width:9%">Trip</th><th style="width:10%">Vehicle</th><th style="width:11%">Driver</th><th class="c" style="width:7%">Riders</th><th>Participants (name · DOB · Member ID · Medicaid ID)</th></tr></thead><tbody>'+body+'</tbody></table>':'<p>No transportation records in this period.</p>')
    +(sum.length?'<h2>Summary by Participant</h2><table><thead><tr><th>Participant</th><th>DOB</th><th>Member ID</th><th>Medicaid ID</th><th class="c">Pick-up trips</th><th class="c">Drop-off trips</th><th class="c">Total trips</th></tr></thead><tbody>'+sumRows+'<tr><td colspan="6" style="text-align:right"><b>Total</b></td><td class="c"><b>'+totalTrips+'</b></td></tr></tbody></table>':'')
    +'<p class="note">Vehicles: '+(fleetRows||'—')+'.<br>Source: daily transportation (dispatch) records. Participants cancelled on the day are shown struck through and are not counted.</p>'
    +'<div class="sign"><div>Prepared by (name / signature / date)</div><div>Reviewed by — Administrator (name / signature / date)</div></div>'
    +'</body></html>';
}

// 방향(등원/하원)을 바꾸면, 이미 만든 배차 계획을 그 방향 순서로 다시 계산
function onDispatchDirectionChange(){
  var plan = window._dispatchPlan;
  if (!plan || _dispatchBusy) return;
  var dir = (document.getElementById('disp-direction') || {}).value || '등원';
  if (plan.direction === dir) return;
  if (!confirm(dir + ' 순서로 배차 계획을 다시 만들까요? (화면에서 직접 바꾼 내용은 초기화됩니다)')) {
    var sel = document.getElementById('disp-direction'); if (sel) sel.value = plan.direction; return;
  }
  generateDispatchPlan();
}
