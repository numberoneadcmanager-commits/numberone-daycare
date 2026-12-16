// ══════════════════════════════════════════════════════════════
// 넘버원 어덜트 데이케어 — 멤버 관리
// apps/members.js
// ══════════════════════════════════════════════════════════════

// ── 멤버 목록 필터/렌더 ──────────────────────────────────────
// 멤버 문서 목록 캐시
var _docCache = {};

async function toggleMemberDocs(mid, btn) {
  var wrap = document.getElementById('docs-' + mid);
  if (!wrap) return;
  if (wrap.style.display !== 'none') {
    wrap.style.display = 'none';
    btn.textContent = '📄 관련 문서 보기';
    return;
  }
  btn.textContent = '⏳ 로딩 중...';
  btn.disabled = true;
  wrap.style.display = 'block';
  wrap.innerHTML = '<div style="font-size:12px;color:#8E8E93;padding:8px 0">불러오는 중...</div>';

  try {
    var [pcspRes, logRes, incRes, caseRes, authRes] = await Promise.all([
      SheetsAPI.readByMember('PCSP', mid),
      SheetsAPI.readByMember('JSONLog', mid),
      SheetsAPI.readByMember('incident', mid),
      SheetsAPI.readByMember('caselog', mid),
      SheetsAPI.readByMember('auth', mid),
    ]);

    // 캐시 저장
    _docCache[mid] = { inc: incRes.data||[], cases: caseRes.data||[], auth: authRes.data||[] };

    var html = '<div style="border:1.5px solid #E5E5EA;border-radius:10px;overflow:hidden">';

    // PCSP
    var pcspList = (pcspRes.ok && pcspRes.data) ? pcspRes.data : [];
    var pcsp = pcspList.length ? pcspList[pcspList.length-1] : null;
    var pcspExp  = pcsp ? String(pcsp['갱신예정일']||'').slice(0,10) : '';
    var pcspDate = pcsp ? String(pcsp['작성일']||'').slice(0,10) : '';
    var expired  = pcspExp && pcspExp < new Date().toLocaleDateString('sv-SE');
    var pcspStatus = pcsp ? String(pcsp['상태']||'') : '';
    var pcspBadge  = pcspStatus === '서명대기' ? ' &nbsp;<span style="background:#FFF3E0;color:#B35900;border-radius:5px;padding:1px 6px;font-size:10px;font-weight:700">📝 서명대기</span>' : '';
    var pcspVal  = pcsp ? (pcspDate + (pcspExp ? ' · 만료: <b style="color:'+(expired?'#FF3B30':'#34C759')+'">'+pcspExp+'</b>' : '') + pcspBadge) : null;
    html += docRow('📋','PCSP', pcspVal, pcsp ? "openPCSPForm('"+mid+"')" : '');

    // Drive JSON 문서
    var logs = (logRes.ok && logRes.data) ? logRes.data : [];
    function lastLog(type) {
      var found = logs.filter(function(l){ return String(l['파일종류']||'')===type; });
      return found.length ? memberDocDate(found[found.length-1]['저장일시']) : null;
    }
    html += docRow('🥗','Nutrition Screening', lastLog('Nutrition'),  lastLog('Nutrition')  ? "viewDriveDoc('"+mid+"','Nutrition')"  : '', '_pendingNutrition_'+mid);
    html += docRow('📋','Assessment',           lastLog('Assessment'), lastLog('Assessment') ? "viewDriveDoc('"+mid+"','Assessment')" : '', '_pendingAssessment_'+mid);
    html += docRow('📄','Member Rights',         lastLog('MemberRights'), lastLog('MemberRights') ? "viewDriveDoc('"+mid+"','MemberRights')" : '');

    // 서명 여부 비동기 체크 (배지 나중에 채움)
    if (lastLog('Nutrition'))  _checkSignedBadge(mid, 'Nutrition');
    if (lastLog('Assessment')) _checkSignedBadge(mid, 'Assessment');

    // Incident / Case / Auth
    var incData   = incRes.ok  ? (incRes.data ||[]) : [];
    var caseData  = caseRes.ok ? (caseRes.data||[]) : [];
    var authData  = authRes.ok ? (authRes.data||[]) : [];
    var authActive = authData.filter(function(a){
      return !String(a['종료일']||'') || String(a['종료일']) >= new Date().toLocaleDateString('sv-SE');
    });
    html += docRow('🚨','Incident Log', incData.length  ? incData.length+'건'  : null, incData.length  ? "viewLogList('"+mid+"','incident')"  : '');
    html += docRow('📁','Case Log',     caseData.length ? caseData.length+'건' : null, caseData.length ? "viewLogList('"+mid+"','caselog')" : '');
    html += docRow('🔑','Authorization', authActive.length ? authActive.length+'건 활성' : (authData.length ? authData.length+'건(만료)' : null),
      authData.length ? "viewLogList('"+mid+"','auth')" : '');

    html += '</div>';
    wrap.innerHTML = html;
  } catch(e) {
    wrap.innerHTML = '<div style="font-size:12px;color:#FF3B30;padding:8px 0">❌ 오류: '+e.message+'</div>';
  }
  btn.textContent = '📄 문서 접기';
  btn.disabled = false;
}

function docRow(icon, label, value, onclick, badgeId) {
  var hasData = value !== null && value !== undefined && value !== '';
  var click = onclick ? ' onclick="'+onclick+'" style="cursor:pointer"' : '';
  var badgeSpan = badgeId ? '<span id="'+badgeId+'"></span>' : '';
  return '<div class="doc-row"'+click+'>'
    + '<span style="font-size:12px;color:#3C3C43">'+icon+' '+label+'</span>'
    + (hasData
      ? '<span style="font-size:11px;color:#34C759;font-weight:600">'+value+(onclick?' →':'')+badgeSpan+'</span>'
      : '<span style="font-size:11px;color:#C7C7CC">없음</span>')
    + '</div>';
}

// Nutrition/Assessment 서명 여부 비동기 체크 → 배지 채우기
async function _checkSignedBadge(mid, fileType) {
  try {
    var m = MEMBERS.find(function(x){return x.id===mid;});
    var mName = m ? m.kr : mid;
    var res = await SheetsAPI.loadJSON(mid, mName, fileType);
    if (!res.ok || !res.data || !res.data.found) return;
    var d = res.data.data || {};
    var el = document.getElementById('_pending' + fileType + '_' + mid);
    if (!el) return;
    if (d.signed === false) {
      el.innerHTML = ' &nbsp;<span style="background:#FFF3E0;color:#B35900;border-radius:5px;padding:1px 6px;font-size:10px;font-weight:700">📝 서명대기</span>';
    }
  } catch(e) { /* 무시 */ }
}

// Drive JSON 문서 팝업 뷰어
async function viewDriveDoc(mid, fileType) {
  var m = MEMBERS.find(function(x){return x.id===mid;});
  var mName = m ? m.kr : mid;
  document.getElementById('doc-viewer-title').textContent = mName+' — '+fileType;
  document.getElementById('doc-viewer-body').innerHTML = '<div style="padding:16px;color:#8E8E93">불러오는 중...</div>';
  openOv('ov-doc-viewer');
  try {
    var res = await SheetsAPI.loadJSON(mid, mName, fileType);
    if (!res.ok || !res.data || !res.data.found) {
      document.getElementById('doc-viewer-body').innerHTML = '<div style="padding:16px;color:#FF3B30">저장된 데이터 없음</div>';
      return;
    }
    var d = res.data.data;
    var html = '<div style="padding:12px">';
    if((fileType==='Nutrition'||fileType==='Assessment')&&!d.signed){
      html+='<a href="operations.html?tab=forms&amp;mid='+encodeURIComponent(mid)+'&amp;type='+encodeURIComponent(fileType)+'&amp;sign=1" style="display:block;padding:12px;background:#FFF3E0;border-radius:8px;margin-bottom:12px;text-align:center">✍️ 이 문서 서명하기</a>';
    }
    // Nutrition 전용 뷰
    if (fileType==='Nutrition') {
      html += nsView(d);
    } else if (fileType==='Assessment') {
      html += asmtView(d);
    } else {
      // 기타: JSON 키-값 표시
      Object.keys(d).forEach(function(k){
        if(k==='memberSig'||k==='staffSig'||k==='mid') return;
        var v = d[k];
        if(typeof v==='object') v = JSON.stringify(v);
        html += '<div style="display:flex;gap:8px;padding:6px 0;border-bottom:.5px solid #F2F2F7">'
          +'<span style="font-size:11px;color:#8E8E93;min-width:100px">'+k+'</span>'
          +'<span style="font-size:12px;color:#1C1C1E;flex:1">'+String(v||'—')+'</span></div>';
      });
      // 서명
      if(d.memberSig) html += '<div style="margin-top:8px"><div style="font-size:11px;color:#8E8E93;margin-bottom:4px">회원 서명</div><img src="'+d.memberSig+'" style="height:50px;border:1px solid #E5E5EA;border-radius:6px"></div>';
      if(d.staffSig)  html += '<div style="margin-top:8px"><div style="font-size:11px;color:#8E8E93;margin-bottom:4px">스태프 서명</div><img src="'+d.staffSig+'" style="height:50px;border:1px solid #E5E5EA;border-radius:6px"></div>';
    }
    html += '</div>';
    document.getElementById('doc-viewer-body').innerHTML = html;
  } catch(e) {
    document.getElementById('doc-viewer-body').innerHTML = '<div style="padding:16px;color:#FF3B30">오류: '+e.message+'</div>';
  }
}

// Nutrition 팝업 뷰
function _authorFooter(d) {
  if (!d.createdBy && !d.lastEditedBy) return '';
  var html = '<div style="margin-top:12px;padding-top:8px;border-top:1px solid #F2F2F7;font-size:10px;color:#8E8E93">';
  if (d.createdBy) {
    html += '✍️ 최초 작성: ' + d.createdBy + (d.createdAt ? ' (' + String(d.createdAt).slice(0,16).replace('T',' ') + ')' : '');
  }
  if (d.lastEditedBy && d.lastEditedBy !== d.createdBy) {
    html += '<br>🔄 마지막 수정: ' + d.lastEditedBy + (d.savedAt ? ' (' + String(d.savedAt).slice(0,16).replace('T',' ') + ')' : '');
  }
  html += '</div>';
  return html;
}

function nsView(d) {
  function rv(v,opt){return v===opt?'●':'○';}
  function ck(v){return v?'☑':'☐';}
  var html = '<div style="font-size:12px;line-height:2">';
  html += '<b>날짜:</b> '+d.date+' &nbsp; <b>성별:</b> '+rv(d.gender,'Male')+' Male '+rv(d.gender,'Female')+' Female<br>';
  html += '<b>키:</b> '+d.height+'in &nbsp; <b>체중:</b> '+d.weight+'lbs &nbsp; <b>BMI:</b> '+d.bmi+'<br>';
  html += '<b>체중진단:</b> '+rv(d.assessment,'Normal')+' Normal '+rv(d.assessment,'Underweight')+' Underweight '+rv(d.assessment,'Overweight')+' Overweight '+rv(d.assessment,'Obese')+' Obese<br>';
  if(d.dx) html += '<b>진단:</b> '+ck(d.dx.htn)+' HTN '+ck(d.dx.hld)+' Hyperlipidemia '+ck(d.dx.dm)+' Diabetes '+ck(d.dx.ckd)+' Kidney Dis. '+ck(d.dx.other)+' Others<br>';
  if(d.diet) html += '<b>식단:</b> '+ck(d.diet.na)+' 2gm Na '+ck(d.diet.lf)+' Low fat '+ck(d.diet.carb)+' Carb '+ck(d.diet.renal)+' Renal '+ck(d.diet.other)+' '+d.diet.otherText+'<br>';
  html += '<b>알러지:</b> '+rv(d.allergy,'No')+' No '+rv(d.allergy,'Yes')+' Yes '+(d.allergySpec||'')+'<br>';
  html += '<b>Q1(BMI&lt;18):</b> '+rv(d.q1,'No')+' No '+rv(d.q1,'Yes')+' Yes &nbsp;';
  html += '<b>Q2(BMI&gt;30):</b> '+rv(d.q2,'No')+' No '+rv(d.q2,'Yes')+' Yes<br>';
  html += '<b>Q3(체중감소):</b> '+rv(d.q3,'No')+' No '+rv(d.q3,'Yes')+' Yes &nbsp;';
  html += '<b>Q4(당뇨):</b> '+rv(d.q4,'No')+' No '+rv(d.q4,'Yes')+' Yes<br>';
  html += '<b>Q5(신부전):</b> '+rv(d.q5,'No')+' No '+rv(d.q5,'Yes')+' Yes<br>';
  html += '<b>영양상담:</b> '+rv(d.counselling,'Accepted')+' Accepted '+rv(d.counselling,'Declined')+' Declined<br>';
  if(d.memberSig) html += '<div style="margin-top:6px"><div style="font-size:10px;color:#8E8E93">회원 서명</div><img src="'+d.memberSig+'" style="height:44px;border:1px solid #E5E5EA;border-radius:6px"></div>';
  if(d.staffSig)  html += '<div style="margin-top:6px"><div style="font-size:10px;color:#8E8E93">스태프 서명</div><img src="'+d.staffSig+'" style="height:44px;border:1px solid #E5E5EA;border-radius:6px"></div>';
  html += _authorFooter(d);
  html += '</div>';
  return html;
}

// Assessment 팝업 뷰
function asmtView(d) {
  function row(label, val) {
    if (val === undefined || val === null || val === '') return '';
    return '<div style="display:flex;gap:8px;padding:6px 0;border-bottom:.5px solid #F2F2F7">'
      + '<span style="font-size:11px;color:#8E8E93;min-width:90px">' + label + '</span>'
      + '<span style="font-size:12px;color:#1C1C1E;flex:1">' + val + '</span></div>';
  }
  var ADL_LABEL = {bathing:'목욕',hygiene:'개인위생',dressing:'옷입기',mobility:'이동',transfer:'이동보조',eating:'식사',toilet:'화장실'};
  var ADL_SCORE = {1:'1 독립',2:'2 약간도움',3:'3 많은도움',4:'4 거부'};

  var html = '<div style="font-size:12px">';
  html += row('평가일', d.date);
  html += row('평가자', d.assessor);
  html += row('생년월일', d.dob);
  html += row('Medicaid #', d.medicaid);
  html += row('전화', d.phone);
  html += row('주소', d.addr);
  html += row('주치의', d.pcp);

  if (d.adl && Object.values(d.adl).some(function(v){return v;})) {
    html += '<div style="font-size:12px;font-weight:700;margin:12px 0 6px">ADL 평가</div>';
    Object.keys(ADL_LABEL).forEach(function(k){
      if (d.adl[k]) html += row(ADL_LABEL[k], ADL_SCORE[d.adl[k]] || d.adl[k]);
    });
  }

  if (d.medications && d.medications.length) {
    html += '<div style="font-size:12px;font-weight:700;margin:12px 0 6px">복용 약물</div>';
    d.medications.forEach(function(m){
      if (m.name) html += row(m.name, (m.dose||'') + (m.reason ? ' — ' + m.reason : ''));
    });
  }

  if (d.caregiver && d.caregiver.name) {
    html += '<div style="font-size:12px;font-weight:700;margin:12px 0 6px">주 보호자</div>';
    html += row(d.caregiver.name, (d.caregiver.rel||'') + ' · ' + (d.caregiver.phone||''));
  }
  if (d.ec1 && d.ec1.name) {
    html += '<div style="font-size:12px;font-weight:700;margin:12px 0 6px">비상 연락처 1</div>';
    html += row(d.ec1.name, (d.ec1.rel||'') + ' · ' + (d.ec1.phone||''));
  }
  if (d.ec2 && d.ec2.name) {
    html += '<div style="font-size:12px;font-weight:700;margin:12px 0 6px">비상 연락처 2</div>';
    html += row(d.ec2.name, (d.ec2.rel||'') + ' · ' + (d.ec2.phone||''));
  }

  if (d.personal && Object.values(d.personal).some(function(v){return v;})) {
    html += '<div style="font-size:12px;font-weight:700;margin:12px 0 6px">개인 이력</div>';
    html += row('직업', d.personal.work);
    html += row('교육', d.personal.edu);
    html += row('취미', d.personal.hobbies);
    html += row('종교', d.personal.religion);
    html += row('희망사항', d.personal.hopes);
  }

  if (d.ptSig) html += '<div style="margin-top:10px"><div style="font-size:11px;color:#8E8E93;margin-bottom:4px">회원/대리인 서명</div><img src="'+d.ptSig+'" style="height:50px;border:1px solid #E5E5EA;border-radius:6px"></div>';
  if (d.asSig) html += '<div style="margin-top:8px"><div style="font-size:11px;color:#8E8E93;margin-bottom:4px">평가자 서명</div><img src="'+d.asSig+'" style="height:50px;border:1px solid #E5E5EA;border-radius:6px"></div>';
  html += _authorFooter(d);

  html += '</div>';
  return html;
}

// Incident/Case/Auth 목록 팝업
function viewLogList(mid, type) {
  var m = MEMBERS.find(function(x){return x.id===mid;});
  var mName = m ? m.kr : mid;
  var cache = _docCache[mid] || {};
  var data = type==='incident' ? cache.inc : type==='caselog' ? cache.cases : cache.auth;
  var title = type==='incident' ? '🚨 Incident Log' : type==='caselog' ? '📁 Case Log' : '🔑 Authorization';
  document.getElementById('doc-viewer-title').textContent = mName+' — '+title;

  if (!data || !data.length) {
    document.getElementById('doc-viewer-body').innerHTML = '<div style="padding:16px;color:#8E8E93">데이터 없음</div>';
    openOv('ov-doc-viewer');
    return;
  }

  var html = '<div style="padding:8px">';
  data.forEach(function(r) {
    html += '<div style="background:#F2F2F7;border-radius:10px;padding:10px;margin-bottom:8px;font-size:12px">';
    if(type==='incident') {
      html += '<div style="font-weight:700;color:#FF3B30">'+String(r['날짜']||'').slice(0,10)+' — '+String(r['유형']||'')+'</div>';
      html += '<div style="color:#3C3C43;margin-top:3px">심각도: '+String(r['심각도']||'—')+'</div>';
      html += '<div style="color:#555;margin-top:3px">'+String(r['설명']||'')+'</div>';
    } else if(type==='caselog') {
      html += '<div style="font-weight:700;color:#185FA5">'+String(r['날짜']||'').slice(0,10)+' — '+String(r['유형']||'')+'</div>';
      html += '<div style="color:#3C3C43;margin-top:2px;font-weight:600">'+String(r['제목']||'')+'</div>';
      html += '<div style="color:#555;margin-top:2px">'+String(r['내용']||'').slice(0,100)+'</div>';
      if(r['상태']) html += '<div style="margin-top:3px;color:#8E8E93">상태: '+String(r['상태'])+'</div>';
    } else { // auth
      html += '<div style="font-weight:700;color:#0F6E56">Auth# '+String(r['Auth번호']||'—')+'</div>';
      html += '<div style="color:#3C3C43;margin-top:2px">'+String(r['시작일']||'')+'  ~  '+String(r['종료일']||'')+'</div>';
      html += '<div style="color:#555;margin-top:2px">'+String(r['서비스유형']||'')+'</div>';
    }
    html += '</div>';
  });
  html += '</div>';
  document.getElementById('doc-viewer-body').innerHTML = html;
  openOv('ov-doc-viewer');
}

function filterM() {
  if (!MEMBERS || !MEMBERS.length) return;

  // 문서 상태(PCSP/Nutrition/Assessment) 최초 1회 백그라운드 로드 → 끝나면 자동 재렌더링
  if (!_docStatusLoaded) {
    loadDocStatusMaps().then(function(){ renderMG(); });
  }

  var raw = ((document.getElementById('msearch') || {}).value || '').toLowerCase().trim();
  var sf  = ((document.getElementById('status-filter') || {}).value) || 'all';

  // 보험사 라벨 매핑
  function insLabel(ins) {
    ins = (ins || '').toLowerCase();
    if (ins.includes('anthem')) return 'anthem anthem_mltc anthem_map';
    if (ins.includes('clp'))    return 'clp centerlight';
    if (ins.includes('swh'))    return 'swh senior whole health';
    return ins;
  }

  // 생일 월 매핑
  var MONTHS = {
    jan:1, feb:2, mar:3, apr:4, may:5, jun:6,
    jul:7, aug:8, sep:9, oct:10, nov:11, dec:12,
    january:1, february:2, march:3, april:4, june:6,
    july:7, august:8, september:9, october:10, november:11, december:12
  };

  // 요일 매핑
  var DAYS = {
    mon:'Mon', tue:'Tue', wed:'Wed', thu:'Thu', fri:'Fri', sat:'Sat', sun:'Sun',
    '월':'Mon', '화':'Tue', '수':'Wed', '목':'Thu', '금':'Fri', '토':'Sat', '일':'Sun'
  };

  mFilt = MEMBERS.filter(function(m) {
    // 상태 필터
    var mS = sf === 'all'
      || (sf === 'active'      && isActive(m))
      || (sf === 'disenrolled' && !isActive(m));
    if (!mS) return false;
    if (!raw) return true;

    // ── 1. 텍스트 통합 검색 ──────────────────────────────
    var txt = [
      m.kr || '',
      (m.en || '').toLowerCase(),
      (m.medicaid || '').toLowerCase(),
      (m.mltc || '').toLowerCase(),
      (m.addr || '').toLowerCase(),
      (m.phone || '').replace(/-/g,''),
      (m.pcp || '').toLowerCase(),
      (m.chartNo || ''),
      insLabel(m.ins),
    ].join(' ');
    if (txt.includes(raw)) return true;

    // ── 2. 생일 월 (may, june, 5월, 12월) ───────────────
    var dobMonth = parseInt((m.dob || '').slice(5, 7));
    if (MONTHS[raw] !== undefined && dobMonth === MONTHS[raw]) return true;
    var mNum = raw.match(/^(\d{1,2})월$/);
    if (mNum && dobMonth === parseInt(mNum[1])) return true;

    // ── 3. 생년 (1952 등) ────────────────────────────────
    if (/^\d{4}$/.test(raw) && (m.dob || '').startsWith(raw)) return true;

    // ── 4. 출석 요일 (mon, tue / 월, 화) ────────────────
    var dayKey = DAYS[raw] || DAYS[raw.slice(0,3)];
    if (dayKey && (m.days || []).includes(dayKey)) return true;

    return false;
  });

  mPage = 0; renderMG();
}

function setMDay(f, btn) {
  document.querySelectorAll('.fpill[data-mf]').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  mFilt = f ? MEMBERS.filter(m => m.days.includes(f)) : [...MEMBERS];
  mPage = 0; renderMG();
}

// 부재(여행/입원/휴가) 배지 — ABSENCE_MAP은 apps/attendance.js에서 관리
function _absenceBadgeHTML(mid) {
  const map = (typeof ABSENCE_MAP !== 'undefined') ? ABSENCE_MAP : {};
  const r = map[mid];
  if (!r) return '';
  if (r.state === 'past') return ''; // 이미 종료된 부재는 멤버 카드에 표시 안 함
  const info = {
    travel:   { icon: '✈️', label: '여행',  bg: '#E3F2FD', color: '#004D99' },
    hospital: { icon: '🏥', label: '입원',  bg: '#FFEBEE', color: '#900'    },
    leave:    { icon: '🏖️', label: '휴가',  bg: '#EDE9FE', color: '#4C1D95' },
  }[r.status];
  if (!info) return '';
  const stateLabel = r.state === 'upcoming' ? '예정' : '중';
  const period = r.start + (r.end ? ' ~ ' + r.end : ' ~ 미정');
  return `<div onclick="event.stopPropagation();openAbsenceModal('${mid}')" style="font-size:11px;font-weight:700;color:${info.color};background:${info.bg};border-radius:8px;padding:5px 9px;margin-top:6px;cursor:pointer">${info.icon} ${info.label}${stateLabel} (${period}) · 수정</div>`;
}

function renderMG() {
  document.getElementById('m-cnt').textContent = '검색 결과: ' + mFilt.length + '명';
  const sl = mFilt.slice(mPage * PER, (mPage + 1) * PER);
  document.getElementById('mgrid').innerHTML = sl.map(m => `<div class="mc ${isActive(m) ? '' : 'disenrolled-card'}">
    <div class="mc-top" onclick="event.stopPropagation();openMemberDetail('${m.id}')" style="cursor:pointer">
      <div class="mc-av" style="background:${m.avBg};color:${m.avColor};overflow:hidden;padding:0">
        ${m.photo ? '<img src="' + m.photo + '" style="width:100%;height:100%;object-fit:cover">' : m.kr[0]}
      </div>
      <div style="flex:1;min-width:0"><div class="mc-name">${m.kr}</div><div class="mc-en">${m.en}</div></div>
      <div style="font-size:16px;color:#C7C7CC">›</div>
    </div>
    <div class="mc-grid">
      <span class="mc-lbl">차트번호</span><span class="mc-val" style="color:#D85A30;font-weight:800">${m.chartNo || m.id || '—'}</span>
      <span class="mc-lbl">생년월일</span><span class="mc-val">${m.dob ? m.dob.slice(0,10) : '—'}</span>
      <span class="mc-lbl">Medicaid</span><span class="mc-val">${m.medicaid}</span>
      <span class="mc-lbl">보험사</span><span class="mc-val">${insBadge(m.ins || 'Anthem_MLTC')}</span>
      <span class="mc-lbl">상태</span><span class="mc-val">${statusBadge(m)}</span>
      <span class="mc-lbl">주치의</span><span class="mc-val">${m.pcp || '—'}</span>
    </div>
    <div class="mc-days" style="margin-top:7px">${m.days.map(d => `<span class="mc-day">${DKR[d]}</span>`).join('')}</div>
    ${_docStatusBadgeHTML(m)}
    ${_absenceBadgeHTML(m.id)}
    ${_hcBadgeHTML(m)}
    ${m.memo ? `<div style="font-size:11px;color:#D85A30;background:#FFF3EE;border-radius:8px;padding:5px 9px;margin-top:6px">📝 ${m.memo}</div>` : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px">
      <button style="padding:9px;border-radius:10px;border:1.5px solid #E5E5EA;background:#F2F2F7;color:#3C3C43;font-size:12px;font-weight:700;cursor:pointer;width:100%" onclick="openMemberEdit('${m.id}')">✏️ 정보 수정</button>
      <button style="padding:9px;border-radius:10px;border:1.5px solid #E5E5EA;background:#F2F2F7;color:#3C3C43;font-size:12px;font-weight:700;cursor:pointer;width:100%" onclick="openStatusModal('${m.id}')">● 상태 변경</button>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px">
      <button style="padding:9px;border-radius:10px;border:1.5px solid #E5E5EA;background:#E6F1FB;color:#0C447C;font-size:12px;font-weight:700;cursor:pointer;width:100%" onclick="openPhotoUpload('${m.id}')">📸 사진</button>
      <button style="padding:9px;border-radius:10px;border:1.5px solid #E5E5EA;background:#FFF3EE;color:#D85A30;font-size:12px;font-weight:700;cursor:pointer;width:100%" onclick="generateMemberChart('${m.id}')">🪪 차트</button>
    </div>
    <a href="operations.html?tab=pcsp&mid=${m.id}" data-mid="${m.id}" style="display:block;margin-top:6px;padding:10px;background:#D85A30;color:#fff;border-radius:12px;font-size:13px;font-weight:700;text-align:center;text-decoration:none">📋 PCSP 입력 →</a>
    <a href="operations.html?tab=forms&mid=${encodeURIComponent(m.id)}&type=ServiceNotes" style="display:block;margin-top:6px;padding:10px;background:#EEF0FF;color:#3634A3;border-radius:12px;font-size:13px;font-weight:700;text-align:center;text-decoration:none">📝 주간·월간 서비스 노트 →</a>
    <button onclick="toggleMemberDocs('${m.id}',this)" style="width:100%;margin-top:6px;padding:9px;border-radius:10px;border:1.5px solid #E5E5EA;background:#F2F2F7;color:#3C3C43;font-size:12px;font-weight:700;cursor:pointer">📄 관련 문서 보기</button>
    <div id="docs-${m.id}" style="display:none;margin-top:8px"></div>
  </div>`).join('');

  const tot = Math.ceil(mFilt.length / PER);
  if (tot <= 1) { document.getElementById('mpg').innerHTML = ''; return; }
  let h = '';
  if (mPage > 0) h += `<button class="pgb" onclick="chMP(${mPage - 1})">← 이전</button>`;
  h += `<span class="pg-info">${mPage + 1} / ${tot}</span>`;
  if (mPage < tot - 1) h += `<button class="pgb" onclick="chMP(${mPage + 1})">다음 →</button>`;
  document.getElementById('mpg').innerHTML = h;
}

function chMP(p) { mPage = p; renderMG(); document.querySelector('.content').scrollTop = 0; }

// ── 멤버 상태 변경 모달 ──────────────────────────────────────
function openStatusModal(mid) {
  window._statusMid = mid;
  const m = MEMBERS.find(x => x.id === mid); if (!m) return;
  document.getElementById('sm-name').textContent = m.kr + ' — ' + m.en;
  const a = isActive(m);
  document.getElementById('sm-active').checked      = a;
  document.getElementById('sm-disenrolled').checked = !a;
  document.getElementById('sm-date-wrap').style.display = a ? 'none' : 'block';
  document.getElementById('sm-date').value = m.disenrollDate || '';
  document.getElementById('sm-note').value = m.disenrollNote || '';
  document.getElementById('sm-start').value = '';
  document.getElementById('sm-start-wrap').style.display = a ? 'block' : 'none';
  document.getElementById('ov-status').classList.add('open');
  document.getElementById('modal-ov-status').style.display = 'block';
}

function toggleStatusRadio() {
  document.getElementById('sm-date-wrap').style.display =
    document.getElementById('sm-disenrolled').checked ? 'block' : 'none';
  document.getElementById('sm-start-wrap').style.display =
    document.getElementById('sm-disenrolled').checked ? 'none' : 'block';
}

async function saveStatus() {
  const original=MEMBERS.find(x=>x.id===window._statusMid);if(!original)return;
  const m={...original};
  if (document.getElementById('sm-disenrolled').checked) {
    m.status = 'disenrolled';
    m.disenrollDate = document.getElementById('sm-date').value || '';
    m.disenrollNote = document.getElementById('sm-note').value || '';
  } else { m.status = 'active'; m.disenrollDate = ''; m.disenrollNote = ''; }
  // ── 등록 상태 이력 (등록 예정·탈퇴 예정·다시 등록) ──
  const wasEnrolled = typeof memberEnrolledOn === 'function' ? memberEnrolledOn(original, todayISO) : isActive(original);
  const startDay = (document.getElementById('sm-start') || {}).value || '';
  try {
    if (typeof mhRecordEnroll === 'function') {
      if (m.status === 'disenrolled' && m.disenrollDate && m.disenrollDate !== (typeof disenrollISO === 'function' ? disenrollISO(original) : original.disenrollDate)) await mhRecordEnroll(m.id, 'disenrolled', m.disenrollDate, m.disenrollNote || '');
      else if (m.status === 'active' && (startDay || (!wasEnrolled && original.status === 'disenrolled'))) await mhRecordEnroll(m.id, 'active', startDay || todayISO, startDay > todayISO ? '등록 예정' : '등록');
    }
  } catch(e) { alert('❌ 등록 상태 이력 저장 실패: '+e.message); return; }
  // ★ 멤버 전체 필드를 함께 저장 (상태만 보내면 나머지 컬럼이 빈 값으로 덮어써짐)
  const toSave = Object.assign({}, m); delete toSave._base;
  try {
    await SheetsAPI.saveMember(toSave);
  } catch(e) { alert('❌ 상태 저장 실패: '+e.message); return; }
  Object.assign(original,m);
  if (typeof memberHistResetBase === 'function') memberHistResetBase(original);
  if (typeof memberHistApplyToday === 'function') memberHistApplyToday();
  WriteGuard.endEdit('ov-status');
  document.getElementById('ov-status').classList.remove('open');
  document.getElementById('modal-ov-status').style.display = 'none';

  saveToStorage(); renderAtt(); filterM(); renderDash();
}

// ── 멤버 추가/수정 모달 ──────────────────────────────────────
var _meEditDays = new Set();

function openAddMember() {
  window._meditMid = null;
  document.getElementById('medit-title').textContent = '새 멤버 추가';
  ['me-chartno','me-kr','me-en','me-lastname','me-firstname','me-middlename','me-phone','me-addr','me-city','me-zip','me-diagcode','me-medicaid','me-mltc','me-pcp','me-memo','me-hc-agency-other'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  document.getElementById('me-dob').value = '';
  document.getElementById('me-ins').value = 'Anthem_MLTC';
  document.getElementById('me-state').value = 'NY';
  document.getElementById('me-gender').value = 'F';
  document.getElementById('me-hc-agency').value = '';
  document.getElementById('me-hc-agency-other-wrap').style.display = 'none';
  _meEditDays = new Set();
  ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d => {
    const b = document.getElementById('me-' + d); if (b) b.className = 'dsbtn';
  });
  _hcEditSchedule = {};
  renderHcScheduleRows();
  updateHcWeeklyTotal();
  document.getElementById('me-start-wrap').style.display = 'block'; document.getElementById('me-start').value = '';
  document.getElementById('me-eff-wrap').style.display = 'none';
  openOv('ov-medit');
}

function openMemberEdit(mid) {
  window._meditMid = mid;
  const m = MEMBERS.find(x => x.id === mid); if (!m) return;
  document.getElementById('medit-title').textContent = m.kr + ' — 정보 수정';
  const cno = document.getElementById('me-chartno'); if (cno) cno.value = m.chartNo || m.id || '';
  document.getElementById('me-kr').value      = m.kr       || '';
  document.getElementById('me-en').value      = m.en       || '';
  document.getElementById('me-lastname').value   = m.lastName   || '';
  document.getElementById('me-firstname').value  = m.firstName  || '';
  document.getElementById('me-middlename').value = m.middleName || '';
  document.getElementById('me-dob').value     = m.dob      || '';
  document.getElementById('me-phone').value   = m.phone    || '';
  document.getElementById('me-addr').value    = m.addr     || '';
  document.getElementById('me-city').value    = m.city     || '';
  document.getElementById('me-state').value   = m.state    || 'NY';
  document.getElementById('me-zip').value     = m.zip      || '';
  document.getElementById('me-gender').value  = m.gender   || 'F';
  document.getElementById('me-diagcode').value = m.diagCode || '';
  document.getElementById('me-medicaid').value = m.medicaid || '';
  document.getElementById('me-mltc').value    = m.mltc     || '';
  document.getElementById('me-pcp').value     = m.pcp      || '';
  document.getElementById('me-ins').value     = m.ins      || 'Anthem_MLTC';
  const memoEl = document.getElementById('me-memo'); if (memoEl) memoEl.value = m.memo || '';
  _meEditDays = new Set(m.days || []);
  ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d => {
    const b = document.getElementById('me-' + d); if (b) b.className = 'dsbtn' + (_meEditDays.has(d) ? ' sel' : '');
  });

  // 홈케어 정보 채우기
  const KNOWN_HC = ['Nu','Elim','Evergreen','Extreme','PPL'];
  const agencySel = document.getElementById('me-hc-agency');
  const otherWrap = document.getElementById('me-hc-agency-other-wrap');
  const otherInput = document.getElementById('me-hc-agency-other');
  if (m.hcAgency && !KNOWN_HC.includes(m.hcAgency)) {
    agencySel.value = '__other__';
    otherWrap.style.display = 'block';
    otherInput.value = m.hcAgency;
  } else {
    agencySel.value = m.hcAgency || '';
    otherWrap.style.display = 'none';
    otherInput.value = '';
  }
  _hcEditSchedule = JSON.parse(JSON.stringify(m.hcSchedule || {}));
  renderHcScheduleRows();
  updateHcWeeklyTotal();
  document.getElementById('me-start-wrap').style.display = 'none';
  document.getElementById('me-eff-wrap').style.display = 'block'; document.getElementById('me-eff').value = todayISO;
  { const box = document.getElementById('me-eff-last'); if (box) box.innerHTML = typeof mhSummaryHTML === 'function' ? mhSummaryHTML(m.id) : ''; }

  openOv('ov-medit');
}

function toggleMEDay(btn, day) {
  if (_meEditDays.has(day)) { _meEditDays.delete(day); btn.className = 'dsbtn'; }
  else                      { _meEditDays.add(day);    btn.className = 'dsbtn sel'; }
  if (typeof updateHcWeeklyTotal === 'function') updateHcWeeklyTotal();
}

async function saveMemberEdit() {
  const isNew = !window._meditMid;
  let m;
  if (isNew) {
    // ★ 내부 차트번호를 ID로 사용 (Medicaid는 나중에 입력 가능)
    const cnoEl = document.getElementById('me-chartno');
    let newId = cnoEl ? cnoEl.value.trim() : '';
    if (!newId) {
      // 차트번호 미입력 시 자동 생성: 기존 숫자 ID 최대값 + 1
      const nums = MEMBERS.map(x => parseInt(x.id)).filter(n => !isNaN(n));
      newId = String(nums.length ? Math.max.apply(null, nums) + 1 : 1001);
      if (cnoEl) cnoEl.value = newId;
    }
    if (MEMBERS.find(x => x.id === newId)) { alert('이미 존재하는 차트번호입니다: ' + newId); return; }
    const COLORS = [{bg:'#FAECE7',color:'#993C1D'},{bg:'#E6F1FB',color:'#185FA5'},{bg:'#E1F5EE',color:'#0F6E56'},{bg:'#EEEDFE',color:'#534AB7'}];
    const clr = COLORS[MEMBERS.length % COLORS.length];
    m = { id: newId, chartNo: newId, status: 'active', disenrollDate: '', disenrollNote: '', memo: '', avBg: clr.bg, avColor: clr.color };

  } else {
    const original=MEMBERS.find(x=>x.id===window._meditMid);if(!original)return; m={...original};
  }
  const cno2 = document.getElementById('me-chartno'); if (cno2) m.chartNo = cno2.value.trim();
  m.kr       = document.getElementById('me-kr').value.trim();
  m.en       = document.getElementById('me-en').value.trim().toUpperCase();
  m.lastName   = document.getElementById('me-lastname').value.trim().toUpperCase();
  m.firstName  = document.getElementById('me-firstname').value.trim().toUpperCase();
  m.middleName = document.getElementById('me-middlename').value.trim().toUpperCase();
  m.dob      = document.getElementById('me-dob').value;
  m.phone    = document.getElementById('me-phone').value.trim();
  m.addr     = document.getElementById('me-addr').value.trim();
  m.city     = document.getElementById('me-city').value.trim();
  m.state    = document.getElementById('me-state').value.trim().toUpperCase() || 'NY';
  m.zip      = document.getElementById('me-zip').value.trim();
  m.gender   = document.getElementById('me-gender').value;
  m.diagCode = document.getElementById('me-diagcode').value.trim().toUpperCase();
  m.medicaid = document.getElementById('me-medicaid').value.trim().toUpperCase();
  m.mltc     = document.getElementById('me-mltc').value.trim();
  m.pcp      = document.getElementById('me-pcp').value.trim();
  m.ins      = document.getElementById('me-ins').value;
  const memoEl = document.getElementById('me-memo'); if (memoEl) m.memo = memoEl.value.trim();
  m.days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].filter(d => _meEditDays.has(d));

  // 홈케어 정보 저장
  const agencySelVal = document.getElementById('me-hc-agency').value;
  m.hcAgency = agencySelVal === '__other__'
    ? document.getElementById('me-hc-agency-other').value.trim()
    : agencySelVal;
  onHcTimeChange(); // 최신 입력값으로 _hcEditSchedule 갱신
  m.hcSchedule = JSON.parse(JSON.stringify(_hcEditSchedule));

  // 주소가 바뀌면 예전 좌표는 지움 (배차 화면의 좌표 변환으로 새로 계산)
  const orig = isNew ? null : MEMBERS.find(x => x.id === m.id);
  if (orig && (orig.addr !== m.addr || orig.city !== m.city || orig.zip !== m.zip || orig.state !== m.state)) { m.lat = null; m.lng = null; }

  // ── 변경 이력 (출석 요일·보험사·보험 ID·주소) — 적용일 기준 ──
  let histNote = '';
  if (!isNew && typeof mhRecordChanges === 'function') {
    const eff = (document.getElementById('me-eff') || {}).value || todayISO;
    const trackedChanged = ['days','ins','mltc','address'].filter(f => mhValueOf(orig, f) !== mhValueOf(m, f));
    if (trackedChanged.length) {
      const names = trackedChanged.map(f => MH_LABEL[f]).join(', ');
      if (!confirm(names + ' 변경을 ' + eff + '부터 적용합니다.' + (eff > todayISO ? '\n(미래 날짜 — 그날 자동으로 적용되고, 그 전까지는 지금 값이 유지됩니다)' : eff < todayISO ? '\n(과거 날짜 — 그날 이후 기록에 새 값이 적용됩니다)' : '') + '\n\n저장할까요?')) return;
      try { await mhRecordChanges(orig, m, eff); }
      catch (e) { alert('❌ 변경 이력 저장 실패: ' + e.message + '\n멤버 정보는 저장하지 않았습니다.'); return; }
      // 멤버 시트에는 "오늘 기준 값"을 저장 (미래 적용 변경은 그날 자동 반영)
      if (eff > todayISO) {
        trackedChanged.forEach(f => {
          if (f === 'days') m.days = orig.days.slice(); else if (f === 'ins') m.ins = orig.ins; else if (f === 'mltc') m.mltc = orig.mltc;
          else if (f === 'address') { m.addr = orig.addr; m.city = orig.city; m.state = orig.state; m.zip = orig.zip; m.lat = orig.lat; m.lng = orig.lng; }
        });
        histNote = '\n📅 ' + names + ' 변경은 ' + eff + '부터 자동 적용됩니다.';
      } else histNote = '\n📅 ' + names + ' 변경 이력 저장 (' + eff + '부터)';
    }
  }

  // ★ SheetsAPI.saveMember()로 통일 — 전체 필드를 한번에 정확히 저장
  const toSave = Object.assign({}, m); delete toSave._base;
  try {
    await SheetsAPI.saveMember(toSave);
  } catch(e) { alert('❌ 멤버 저장 실패: '+e.message); return; }
  if(isNew)MEMBERS.push(m);else Object.assign(MEMBERS.find(x=>x.id===m.id),m);
  const saved = MEMBERS.find(x => x.id === m.id);
  if (typeof memberHistResetBase === 'function') memberHistResetBase(saved);

  // 새 멤버 등록일
  if (isNew) {
    const start = (document.getElementById('me-start') || {}).value || '';
    if (start && typeof mhRecordEnroll === 'function') {
      try { await mhRecordEnroll(m.id, 'active', start, '등록일'); histNote = '\n📅 등록일 ' + start + '부터 명단에 들어갑니다.'; }
      catch (e) { alert('⚠️ 멤버는 저장됐지만 등록일 저장에 실패했습니다: ' + e.message + '\n멤버 화면의 상태 변경에서 다시 입력해주세요.'); }
    }
  }
  if (typeof memberHistApplyToday === 'function') memberHistApplyToday();

  saveToStorage(); closeOv('ov-medit'); filterM(); renderAtt();
  alert((isNew ? '새 멤버 추가: ' : '') + m.kr + ' 저장됨' + histNote);
}

// ── 멤버 Sheets 전체 업로드 ──────────────────────────────────
async function uploadMembersToSheets() {
  if (!confirm('멤버 ' + MEMBERS.length + '명 업로드?')) return;
  const btn = document.getElementById('btn-upload-members');
  if (btn) { btn.textContent = '업로드 중...'; btn.disabled = true; }
  let ok = 0;
  for (let i = 0; i < MEMBERS.length; i++) {
    const m = MEMBERS[i];
    try {
      await SheetsAPI.saveMember(m);
      ok++;
    } catch (e) {}
    if (btn && i % 10 === 0) btn.textContent = '업로드 중... ' + (i + 1) + '/' + MEMBERS.length;
    if (i % 5 === 4) await new Promise(r => setTimeout(r, 200));
  }
  if (btn) { btn.textContent = '✅ 완료 (' + ok + '명)'; btn.disabled = false; }
  const el = document.getElementById('api-msg'); if (el) el.textContent = '✅ ' + ok + '명 업로드 완료!';
}

// ── 멤버 사진 ────────────────────────────────────────────────
async function openPhotoUpload(mid) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*';
  input.onchange = async function(e) {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async function(ev) {
      const dataUrl = ev.target.result;
      const base64  = dataUrl.split(',')[1];

      // 1. 로컬 캐시 + 멤버 객체에 즉시 반영

      // 2. Drive에 JSON으로 저장 (다른 기기에서 복원 가능)
      try {
        const m = MEMBERS.find(x => x.id === mid);
        const mName = m ? m.kr : mid;
        await SheetsAPI.saveJSON(mid, mName, 'Photo', { photo: dataUrl, savedAt: new Date().toISOString() });
        console.log('사진 Drive 저장 완료:', mid);
      } catch(err) {
        alert('❌ 사진 저장 실패: '+err.message);return;
      }

      // 3. 멤버 카드 즉시 업데이트
      mp[mid] = dataUrl;
      const mObj = MEMBERS.find(x => x.id === mid);
      if (mObj) mObj.photo = dataUrl;
      renderMG();
    };
    reader.readAsDataURL(file);
  };
  input.click();
}


// ══════════════════════════════════════════════════════════════
// 영문이름 Last/First/Middle 자동 분리 (일회성 도구)
// ══════════════════════════════════════════════════════════════
function _parseEnName(en) {
  en = (en || '').trim();
  if (!en) return { lastName:'', firstName:'', middleName:'' };

  // "LEE, ANN S." 형식 (쉼표 있음) → Last, First Middle
  if (en.includes(',')) {
    var parts = en.split(',');
    var last  = parts[0].trim();
    var rest  = (parts[1] || '').trim().split(/\s+/).filter(Boolean);
    return {
      lastName:   last,
      firstName:  rest[0] || '',
      middleName: rest.slice(1).join(' ') || ''
    };
  }

  // "KIM JUNG HO" 형식 (공백 구분) → First Middle... Last (보통 한국식 영문표기는 Last가 맨 앞)
  var words = en.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return { lastName: words[0], firstName:'', middleName:'' };
  }
  if (words.length === 2) {
    return { lastName: words[0], firstName: words[1], middleName:'' };
  }
  // 3단어 이상: 첫 단어=Last, 둘째=First, 나머지=Middle
  return {
    lastName:   words[0],
    firstName:  words[1],
    middleName: words.slice(2).join(' ')
  };
}

async function splitMemberNames() {
  if (!MEMBERS || !MEMBERS.length) { alert('멤버 데이터가 로드되지 않았어요'); return; }
  if (!confirm('전체 ' + MEMBERS.length + '명의 영문이름을 Last/First/Middle로 자동 분리합니다.\n이미 입력된 값이 있으면 덮어쓰지 않아요. 계속하시겠어요?')) return;

  var msgEl = document.getElementById('api-msg');
  var done = 0, skipped = 0, failed = 0;

  for (var i = 0; i < MEMBERS.length; i++) {
    var m = MEMBERS[i];

    // 이미 분리되어 있으면 스킵
    if (m.lastName || m.firstName || m.middleName) { skipped++; continue; }

    var parsed = _parseEnName(m.en);
    m.lastName   = parsed.lastName;
    m.firstName  = parsed.firstName;
    m.middleName = parsed.middleName;

    try {
      await SheetsAPI.saveMember(m);
      done++;
    } catch(e) {
      failed++;
    }

    if (msgEl) msgEl.textContent = '⏳ 처리 중... ' + (i+1) + '/' + MEMBERS.length + ' (완료:' + done + ' 스킵:' + skipped + ' 실패:' + failed + ')';
  }

  if (msgEl) msgEl.textContent = '✅ 완료! 분리:' + done + '건, 이미있음(스킵):' + skipped + '건, 실패:' + failed + '건';
  alert('이름 분리 완료!\n분리: ' + done + '건\n스킵(이미 입력됨): ' + skipped + '건\n실패: ' + failed + '건\n\n잘못 나뉜 항목은 멤버 수정에서 직접 고쳐주세요.');
}

// ══════════════════════════════════════════════════════════════
// 서명대기 폼 전체보기 (PCSP / Nutrition / Assessment)
// ══════════════════════════════════════════════════════════════
function documentPendingRows(summary){
  var pending=[];
  summary.pcsp.forEach(function(p){if(p['상태']==='서명대기')pending.push({mid:p.canonicalMid||String(p['멤버ID']),name:p['한글이름'],type:'PCSP',date:memberDocDate(p['작성일']),url:'operations.html?'+new URLSearchParams({tab:'forms',sign:'1',pcspId:p.ID,pcspMemberId:p['멤버ID'],pcspName:p['한글이름']})});});
  summary.documents.forEach(function(d){if(d.signed===false&&d.jsonFile)pending.push({mid:d.mid,name:d.name,type:d.type,date:memberDocDate(d.date),url:'operations.html?'+new URLSearchParams({tab:'forms',mid:d.mid,type:d.type,documentId:d.id,recordMid:d.recordMid,sign:'1'})});});
  return pending.sort(function(a,b){return a.date.localeCompare(b.date);});
}
function documentSummaryUnknown(summary){return summary.unindexed.length+summary.documents.filter(function(d){return d.readError;}).length;}
function renderPendingSigCount(summary){
  var count=documentPendingRows(summary).length,unknown=documentSummaryUnknown(summary);
  var el=document.getElementById('pending-sig-count');if(el)el.textContent=count+(unknown?' + 확인중':'');
  var alertEl=document.getElementById('ds-sig-alert');if(alertEl){alertEl.style.display=count||unknown?'block':'none';alertEl.textContent='📝 서명대기 '+count+'건'+(unknown?' · 이전 기록 '+unknown+'건 확인 필요':'')+' — 클릭해서 확인 →';}
}
async function showPendingSignatures() {
  var title=document.getElementById('doc-viewer-title'),body=document.getElementById('doc-viewer-body');
  if(title)title.textContent='📝 서명대기 목록';if(body)body.textContent='불러오는 중...';openOv('ov-doc-viewer');
  try{
    var summary=await loadDocStatusMaps(true);if(!summary)throw new Error('상태를 불러오지 못했습니다. 다시 시도해주세요.');
    var pending=documentPendingRows(summary),unknown=documentSummaryUnknown(summary);renderPendingSigCount(summary);if(!body)return;
    body.textContent='';var note=document.createElement('p');note.textContent=pending.length?'서명대기 '+pending.length+'건 — 작성일이 오래된 순서입니다.':unknown?'이전 기록 확인이 남아 있습니다.':'✓ 서명대기 문서가 없습니다.';body.appendChild(note);
    if(unknown){var warning=document.createElement('p');warning.textContent='아직 확인하지 못한 기록 '+unknown+'건이 있습니다. 완료 건수에는 포함하지 않았습니다.';warning.style.color='#B35900';body.appendChild(warning);}
    if(summary.unindexed.length){var next=document.createElement('button');next.textContent='이전 기록 확인 계속';next.onclick=function(){showPendingSignatures();};body.appendChild(next);}
    var rows=pending.concat(summary.documents.filter(function(d){return d.readError;}).map(function(d){return {name:d.name,type:d.type,date:memberDocDate(d.date),unknown:true,url:'operations.html?'+new URLSearchParams({tab:'forms',mid:d.mid,type:d.type})};}));
    rows.forEach(function(p){var button=document.createElement('button');button.type='button';button.style.cssText='width:100%;text-align:left;background:#FFF7EB;border:1px solid #F4D4A7;border-radius:12px;padding:14px;margin:8px 0;color:#764D1A;cursor:pointer';
      var name=document.createElement('strong');name.textContent=p.name||p.mid||'회원';var meta=document.createElement('div');meta.style.cssText='font-size:12px;margin-top:6px';meta.textContent=p.type+' · '+(p.date||'날짜 미상')+' · '+(p.unknown?'읽기 오류 · 문서 이력 확인 →':'이어서 작성 / 서명 →');button.appendChild(name);button.appendChild(meta);button.onclick=function(){window.location.href=p.url;};body.appendChild(button);});
  }catch(e){if(body)body.textContent='조회 실패: '+e.message;}
}
async function updatePendingSigCount(){await loadDocStatusMaps();}

// ══════════════════════════════════════════════════════════════
// 멤버 사진 Drive에서 복원 (다른 기기 동기화)
// ══════════════════════════════════════════════════════════════
async function restorePhotosFromDrive(silent) {
  var msgEl = silent?null:document.getElementById('api-msg');
  if (msgEl) msgEl.textContent = '⏳ Drive에서 사진 목록 확인 중...';

  try {
    // JSONLog에서 Photo 타입 멤버 목록 조회
    var logRes = await SheetsAPI.read('JSONLog');
    if (!logRes.ok || !logRes.data) { if(msgEl) msgEl.textContent='❌ JSONLog 조회 실패'; return; }

    var photoLogs = logRes.data.filter(function(l){ return String(l['파일종류']||'') === 'Photo'; });
    // 멤버별 최신 1건
    var latest = {};
    photoLogs.forEach(function(l){
      var mid = String(l['멤버ID']||'');
      var at  = String(l['저장일시']||'');
      latest[mid] = { mid:mid,name:String(l['한글이름']||''),at:at }; // JSONLog append order, not locale text order
    });

    var targets = Object.values(latest).filter(function(t){
      var m = MEMBERS.find(function(x){ return x.id === t.mid; });
      return !!m; // 중앙 원본을 읽어 다른 기기에서 변경한 사진도 갱신
    });

    if (!targets.length) { if(msgEl) msgEl.textContent='✅ 복원할 사진 없음 (모두 최신)'; return; }

    // 한 명씩 차례로 받으면 사진 수만큼 기다리게 되므로, 동시에 4장씩 받는다.
    var done = 0, finished = 0, next = 0;
    async function worker() {
      while (next < targets.length) {
        var t = targets[next++];
        try {
          var res = await SheetsAPI.loadJSON(t.mid, t.name, 'Photo');
          if (res.ok && res.data && res.data.found && res.data.data && res.data.data.photo) {
            var m = MEMBERS.find(function(x){ return x.id === t.mid; });
            if (m) { m.photo = res.data.data.photo; mp[t.mid] = res.data.data.photo; done++; }
          }
        } catch(e) {}
        finished++;
        if (msgEl) msgEl.textContent = '⏳ 사진 복원 중... ' + finished + '/' + targets.length;
      }
    }
    var workers = [];
    for (var w = 0; w < Math.min(4, targets.length); w++) workers.push(worker());
    await Promise.all(workers);

    saveToStorage();
    renderMG();
    if (msgEl) msgEl.textContent = '✅ 사진 ' + done + '건 복원 완료!';
  } catch(e) {
    if (msgEl) msgEl.textContent = '❌ 오류: ' + e.message;
  }
}

// ══════════════════════════════════════════════════════════════
// 주소 City/State/Zip 자동 분리 (일회성 도구)
// ══════════════════════════════════════════════════════════════
function _parseAddress(addr) {
  addr = (addr || '').trim();
  if (!addr) return { city:'', state:'NY', zip:'' };

  // 우편번호 추출 (마지막 5자리 숫자, 뒤에 -XXXX 있어도 무시)
  var zipMatch = addr.match(/(\d{5})(?:-\d{4})?\s*$/);
  var zip = zipMatch ? zipMatch[1] : '';
  var rest = zip ? addr.slice(0, zipMatch.index).trim() : addr;

  // 주(State) 추출 — 우편번호 바로 앞의 2글자 대문자 약어
  var stateMatch = rest.match(/,?\s*([A-Z]{2})\s*$/);
  var state = stateMatch ? stateMatch[1] : 'NY';
  rest = stateMatch ? rest.slice(0, stateMatch.index).trim() : rest;
  rest = rest.replace(/,\s*$/, '').trim();

  // City 추출 — 쉼표가 있으면 마지막 쉼표 뒤, 없으면 마지막 단어들(도시명은 보통 1~2단어)
  var city = '';
  if (rest.includes(',')) {
    var parts = rest.split(',');
    city = parts[parts.length - 1].trim();
  } else {
    // 쉼표 없는 경우: 마지막 1~2단어를 도시로 추정 (예: "BAYSIDE", "FRESH MEADOWS")
    var words = rest.split(/\s+/);
    // 흔한 뉴욕 지역명 몇 개는 2단어
    var twoWordCities = ['FRESH MEADOWS','JACKSON HEIGHTS','FOREST HILLS','RICHMOND HILL','LITTLE NECK','FLORAL PARK','MOUNT VERNON','WHITE PLAINS','MOTT HAVEN'];
    var lastTwo = words.slice(-2).join(' ').toUpperCase();
    if (twoWordCities.includes(lastTwo)) {
      city = words.slice(-2).join(' ');
    } else {
      city = words[words.length - 1] || '';
    }
  }

  return { city: city, state: state, zip: zip };
}

async function splitMemberAddresses() {
  if (!MEMBERS || !MEMBERS.length) { alert('멤버 데이터가 로드되지 않았어요'); return; }
  if (!confirm('전체 ' + MEMBERS.length + '명의 주소를 City/State/Zip으로 자동 분리합니다.\n이미 입력된 값이 있으면 덮어쓰지 않아요. 계속하시겠어요?')) return;

  var msgEl = document.getElementById('api-msg');
  var done = 0, skipped = 0, failed = 0;

  for (var i = 0; i < MEMBERS.length; i++) {
    var m = MEMBERS[i];

    if (m.city || m.zip) { skipped++; continue; }
    if (!m.addr) { skipped++; continue; }

    var parsed = _parseAddress(m.addr);
    m.city  = parsed.city;
    m.state = parsed.state;
    m.zip   = parsed.zip;

    try {
      await SheetsAPI.saveMember(m);
      done++;
    } catch(e) {
      failed++;
    }

    if (msgEl) msgEl.textContent = '⏳ 주소 분리 중... ' + (i+1) + '/' + MEMBERS.length + ' (완료:' + done + ' 스킵:' + skipped + ' 실패:' + failed + ')';
  }

  if (msgEl) msgEl.textContent = '✅ 완료! 분리:' + done + '건, 스킵:' + skipped + '건, 실패:' + failed + '건';
  alert('주소 분리 완료!\n분리: ' + done + '건\n스킵(이미 입력됨/주소없음): ' + skipped + '건\n실패: ' + failed + '건\n\n잘못 나뉜 항목은 멤버 수정에서 직접 고쳐주세요.');
}

// ══════════════════════════════════════════════════════════════
// 🏠 홈케어 정보 관리 (요일마다 다른 시간 + SADC 겹침 체크)
// ══════════════════════════════════════════════════════════════
var DAY_LABELS = { Sun:'일', Mon:'월', Tue:'화', Wed:'수', Thu:'목', Fri:'금', Sat:'토' };
var HC_DAY_ORDER = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

// 요일별 편집 상태: { Mon: {start:'08:00', end:'11:00'}, ... } (시간 없으면 그 요일은 미사용)
var _hcEditSchedule = {};

function toggleHcAgencyOther() {
  var sel = document.getElementById('me-hc-agency');
  var wrap = document.getElementById('me-hc-agency-other-wrap');
  if (wrap) wrap.style.display = (sel.value === '__other__') ? 'block' : 'none';
}

// 요일별 시간 입력 행 렌더링
function renderHcScheduleRows() {
  var wrap = document.getElementById('me-hc-schedule-rows');
  if (!wrap) return;
  wrap.innerHTML = HC_DAY_ORDER.map(function(d) {
    var sched = _hcEditSchedule[d] || {};
    return '<div style="display:grid;grid-template-columns:28px 1fr 1fr;gap:6px;align-items:center;margin-bottom:6px">'
      + '<div style="font-size:12px;font-weight:700;color:#3C3C43;text-align:center">' + DAY_LABELS[d] + '</div>'
      + '<input class="m-input" type="time" id="hc-start-' + d + '" value="' + (sched.start||'') + '" style="font-size:12px;padding:7px" oninput="onHcTimeChange()">'
      + '<input class="m-input" type="time" id="hc-end-' + d + '" value="' + (sched.end||'') + '" style="font-size:12px;padding:7px" oninput="onHcTimeChange()">'
      + '</div>';
  }).join('');
}

// 입력값 변경 시 _hcEditSchedule 갱신 + 총시간/겹침 재계산
function onHcTimeChange() {
  _hcEditSchedule = {};
  HC_DAY_ORDER.forEach(function(d) {
    var s = document.getElementById('hc-start-' + d).value;
    var e = document.getElementById('hc-end-' + d).value;
    if (s && e) _hcEditSchedule[d] = { start: s, end: e };
  });
  updateHcWeeklyTotal();
}

var DAYCARE_HOURS = { start:'09:00', end:'13:00' };
function getDaycareHours() { return {start:DAYCARE_HOURS.start,end:DAYCARE_HOURS.end}; }
async function loadDaycareHoursFromSheets() {
  try {
    var res=await SheetsAPI.read('settings'); var rows=(res&&res.ok&&res.data)?res.data:[];
    var row=rows.find(function(r){return String(r['Key']||'')==='daycare_hours';});
    if(row&&row['Value']){var v=JSON.parse(String(row['Value'])); if(v&&v.start&&v.end)WriteGuard.adopt(WriteGuard.select(res,[row]),function(){DAYCARE_HOURS={start:v.start,end:v.end};});}
  } catch(e){console.log('운영시간 로드 실패:',e);} loadDaycareHoursDisplay();
}
async function saveDaycareHours() {
  var start=document.getElementById('settings-daycare-start').value||'09:00';
  var end=document.getElementById('settings-daycare-end').value||'13:00';
  try {
    await SheetsAPI.upsert('settings','Key','daycare_hours',{'Key':'daycare_hours','Value':JSON.stringify({start:start,end:end}),'수정시각':new Date().toISOString()});
    DAYCARE_HOURS={start:start,end:end}; var disp=document.getElementById('settings-daycare-display'); if(disp)disp.textContent=start+' ~ '+end; filterM();
  } catch(e){alert('❌ 운영시간 저장 실패: '+e.message);}
}

function _timeToMin(t) {
  if (!t) return null;
  var parts = t.split(':');
  return parseInt(parts[0]) * 60 + parseInt(parts[1] || 0);
}

function _rangesOverlap(s1, e1, s2, e2) {
  if (s1 == null || e1 == null || s2 == null || e2 == null) return false;
  return s1 < e2 && s2 < e1;
}

// 특정 요일의 홈케어 시간이 데이케어 운영시간과 겹치는지
function _hcDayOverlapsDaycare(sched) {
  var dc = getDaycareHours();
  return _rangesOverlap(_timeToMin(sched.start), _timeToMin(sched.end), _timeToMin(dc.start), _timeToMin(dc.end));
}

// 주간 총 시간 계산 + 요일별 SADC 겹침 경고
function updateHcWeeklyTotal() {
  var totalEl = document.getElementById('me-hc-total');
  var warnEl  = document.getElementById('me-hc-overlap-warn');
  var days = Object.keys(_hcEditSchedule);

  if (!days.length) {
    if (totalEl) totalEl.textContent = '주간 총 시간: —';
    if (warnEl) warnEl.style.display = 'none';
    return;
  }

  var totalMin = 0;
  var overlapDays = [];
  days.forEach(function(d) {
    var sched = _hcEditSchedule[d];
    var sMin = _timeToMin(sched.start), eMin = _timeToMin(sched.end);
    var diff = eMin - sMin; if (diff < 0) diff += 24 * 60;
    totalMin += diff;
    // SADC 출석요일이면서 데이케어 시간과 겹치면 경고 대상
    if (_meEditDays.has(d) && _hcDayOverlapsDaycare(sched)) overlapDays.push(d);
  });

  var totalHours = (totalMin / 60).toFixed(1);
  if (totalEl) totalEl.textContent = '주간 총 시간: ' + totalHours + '시간 (' + days.length + '일)';

  if (warnEl) {
    if (overlapDays.length) {
      warnEl.style.display = 'block';
      warnEl.textContent = '⚠️ ' + overlapDays.map(function(d){ return DAY_LABELS[d]; }).join(',') + '요일 홈케어 시간이 SADC 출석시간과 겹쳐요';
    } else {
      warnEl.style.display = 'none';
    }
  }
}

// 멤버 카드에 표시할 홈케어 배지
function _hcBadgeHTML(m) {
  if (!m.hcAgency || !m.hcSchedule || !Object.keys(m.hcSchedule).length) return '';

  var dc = getDaycareHours();
  var overlapDays = [];
  var summaryParts = [];

  HC_DAY_ORDER.forEach(function(d) {
    var sched = m.hcSchedule[d];
    if (!sched) return;
    summaryParts.push(DAY_LABELS[d] + ' ' + sched.start + '~' + sched.end);
    var isAttendDay = (m.days || []).includes(d);
    var overlapsHours = _rangesOverlap(_timeToMin(sched.start), _timeToMin(sched.end), _timeToMin(dc.start), _timeToMin(dc.end));
    if (isAttendDay && overlapsHours) overlapDays.push(d);
  });

  var summaryStr = summaryParts.join(', ');

  if (overlapDays.length) {
    return '<div style="font-size:11px;font-weight:700;color:#FF3B30;background:#FFEBEE;border-radius:8px;padding:5px 9px;margin-top:6px">'
      + '⚠️ 홈케어 겹침(' + overlapDays.map(function(d){return DAY_LABELS[d];}).join(',') + '): ' + m.hcAgency + ' — ' + summaryStr + '</div>';
  }
  return '<div style="font-size:11px;font-weight:600;color:#0F6E56;background:#E1F5EE;border-radius:8px;padding:5px 9px;margin-top:6px">'
    + '🏠 ' + m.hcAgency + ' — ' + summaryStr + '</div>';
}

// 설정 탭 진입 시 저장된 운영시간 표시
function loadDaycareHoursDisplay() {
  var dc = getDaycareHours();
  var s = document.getElementById('settings-daycare-start');
  var e = document.getElementById('settings-daycare-end');
  var disp = document.getElementById('settings-daycare-display');
  if (s) s.value = dc.start;
  if (e) e.value = dc.end;
  if (disp) disp.textContent = dc.start + ' ~ ' + dc.end;
}

// ══════════════════════════════════════════════════════════════
// 멤버 상세보기 (카드 클릭 시) — 기본정보 + PCSP + Auth 통합
// ══════════════════════════════════════════════════════════════
async function openMemberDetail(mid) {
  var m = MEMBERS.find(function(x){ return x.id === mid; });
  if (!m) return;

  var titleEl = document.getElementById('doc-viewer-title');
  var bodyEl  = document.getElementById('doc-viewer-body');
  if (titleEl) titleEl.textContent = m.kr + ' 상세정보';
  if (bodyEl)  bodyEl.innerHTML = '<div style="padding:20px;text-align:center;color:#8E8E93">불러오는 중...</div>';
  openOv('ov-doc-viewer');

  function row(label, val) {
    if (val === undefined || val === null || val === '') return '';
    return '<div style="display:flex;gap:8px;padding:6px 0;border-bottom:.5px solid #F2F2F7">'
      + '<span style="font-size:11px;color:#8E8E93;min-width:88px;flex-shrink:0">' + label + '</span>'
      + '<span style="font-size:12px;color:#1C1C1E;flex:1">' + val + '</span></div>';
  }
  // 값이 없어도 "—"로 항상 표시 (해당 정보가 있는지 없는지 구분되도록)
  function rowAlways(label, val) {
    return '<div style="display:flex;gap:8px;padding:6px 0;border-bottom:.5px solid #F2F2F7">'
      + '<span style="font-size:11px;color:#8E8E93;min-width:88px;flex-shrink:0">' + label + '</span>'
      + '<span style="font-size:12px;color:' + (val ? '#1C1C1E' : '#C7C7CC') + ';flex:1">' + (val || '—') + '</span></div>';
  }
  function section(title) {
    return '<div style="font-size:12px;font-weight:700;color:#D85A30;margin:14px 0 4px">' + title + '</div>';
  }

  var html = '<div style="padding:4px 0">';

  // 사진 + 이름
  html += '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">';
  html += '<div style="width:56px;height:56px;border-radius:50%;overflow:hidden;background:' + m.avBg + ';color:' + m.avColor + ';display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700;flex-shrink:0">';
  html += m.photo ? '<img src="' + m.photo + '" style="width:100%;height:100%;object-fit:cover">' : m.kr[0];
  html += '</div>';
  html += '<div><div style="font-size:16px;font-weight:800">' + m.kr + '</div><div style="font-size:12px;color:#8E8E93">' + m.en + '</div></div>';
  html += '</div>';

  // 기본정보
  html += section('👤 기본정보');
  html += row('차트번호', '<b style="color:#D85A30">' + (m.chartNo || m.id) + '</b>');
  html += row('Medicaid ID', m.medicaid);
  html += row('생년월일', m.dob ? m.dob.slice(0,10) : '');
  html += row('성별', m.gender === 'M' ? 'Male' : m.gender === 'F' ? 'Female' : m.gender);
  html += row('전화번호', m.phone);
  html += row('주소', [m.addr, m.city, m.state, m.zip].filter(Boolean).join(', '));
  html += row('보험사', insBadge(m.ins || 'Anthem_MLTC'));
  html += row('MLTC ID', m.mltc);
  html += row('진단코드', m.diagCode);
  html += row('주치의', m.pcp);
  html += row('출석요일', (m.days||[]).map(function(d){ return DKR[d]; }).join(', '));

  // 홈케어 (항상 표시)
  html += section('🏠 홈케어');
  if (m.hcAgency && m.hcSchedule && Object.keys(m.hcSchedule).length) {
    html += rowAlways('회사', m.hcAgency);
    var hcLines = HC_DAY_ORDER.filter(function(d){ return m.hcSchedule[d]; }).map(function(d){
      var s = m.hcSchedule[d];
      return DAY_LABELS[d] + ' ' + s.start + '~' + s.end;
    }).join('<br>');
    html += rowAlways('스케줄', hcLines);
  } else {
    html += rowAlways('회사', '');
    html += rowAlways('스케줄', '');
  }

  // 부재 정보 (항상 표시)
  html += section('📅 부재 정보');
  if (typeof ABSENCE_MAP !== 'undefined' && ABSENCE_MAP[mid]) {
    var ab = ABSENCE_MAP[mid];
    var abLabel = { travel:'✈️ 여행', hospital:'🏥 입원', leave:'🏖️ 휴가' }[ab.status] || ab.status;
    var abState = ab.state === 'ongoing' ? '진행중' : ab.state === 'upcoming' ? '예정' : '';
    html += rowAlways('상태', abLabel + (abState ? ' (' + abState + ')' : ''));
    html += rowAlways('기간', (ab.start||'') + (ab.end ? ' ~ ' + ab.end : ''));
    html += rowAlways('메모', ab.memo);
  } else {
    html += rowAlways('상태', '');
  }

  // 운영 메모
  if (m.memo) {
    html += section('📝 운영 메모');
    html += '<div style="font-size:12px;color:#D85A30;background:#FFF3EE;border-radius:8px;padding:8px 10px;margin-top:4px">' + m.memo + '</div>';
  }

  // Authorization (항상 표시)
  html += section('🔑 Authorization');
  if (typeof AUTH_LIST !== 'undefined' && AUTH_LIST.length) {
    var todayIso = new Date().toLocaleDateString('sv-SE');
    var memberAuths = AUTH_LIST.filter(function(a){ return String(a.memberId) === String(mid); });
    var activeAuths = memberAuths.filter(function(a){ return !a.endDate || String(a.endDate).slice(0,10) >= todayIso; });
    if (activeAuths.length) {
      activeAuths.forEach(function(a){
        var statusColor = a.status === 'Active' ? '#0F6E56' : '#B35900';
        var startD = String(a.startDate||'').slice(0,10);
        var endD   = String(a.endDate||'').slice(0,10);
        html += rowAlways(a.serviceType || 'Auth', startD + ' ~ ' + endD + ' <span style="color:'+statusColor+';font-weight:700">(' + (a.status||'') + ')</span>');
      });
    } else {
      html += rowAlways('활성 Auth', '');
    }
  } else {
    html += rowAlways('활성 Auth', '');
  }

  // 최근 Activity (최신 3건)
  html += section('🎨 최근 Activity');
  if (typeof activities !== 'undefined' && activities.length) {
    var memberActs = activities.filter(function(a){ return String(a['멤버ID']) === String(mid); })
      .sort(function(a,b){ return (b['날짜']||'').localeCompare(a['날짜']||''); })
      .slice(0, 3);
    if (memberActs.length) {
      memberActs.forEach(function(a){
        html += rowAlways((a['날짜']||'').slice(0,10), (a['활동명']||'') + (a['참여도'] ? ' · ' + a['참여도'] : ''));
      });
    } else {
      html += rowAlways('기록', '');
    }
  } else {
    html += rowAlways('기록', '');
  }

  // Incident 이력 (최신 3건)
  // 📅 변경 이력 (적용일 기준) — 예정된 변경 포함
  html += section('📅 변경 이력 · 예정된 변경');
  html += '<div id="mh-box-' + mid + '">' + (typeof mhDetailHTML === 'function' ? mhDetailHTML(mid) : '') + '</div>';

  html += section('🚨 Incident 이력');
  if (typeof incidents !== 'undefined' && incidents.length) {
    var memberIncs = incidents.filter(function(a){ return String(a['멤버ID']) === String(mid); })
      .sort(function(a,b){ return (b['날짜']||'').localeCompare(a['날짜']||''); })
      .slice(0, 3);
    if (memberIncs.length) {
      memberIncs.forEach(function(inc){
        var sevColor = inc['심각도'] === 'Serious' ? '#FF3B30' : inc['심각도'] === 'Moderate' ? '#FF9500' : '#34C759';
        html += rowAlways((inc['날짜']||'').slice(0,10), (inc['유형']||'') + ' <span style="color:'+sevColor+';font-weight:700">(' + (inc['심각도']||'') + ')</span>');
      });
    } else {
      html += rowAlways('기록', '');
    }
  } else {
    html += rowAlways('기록', '');
  }

  // Case Log (최신 3건)
  html += section('📁 Case Log');
  if (typeof cases !== 'undefined' && cases.length) {
    var memberCases = cases.filter(function(c){ return String(c['멤버ID']) === String(mid); })
      .sort(function(a,b){ return (b['날짜']||'').localeCompare(a['날짜']||''); })
      .slice(0, 3);
    if (memberCases.length) {
      memberCases.forEach(function(c){
        var stColor = c['상태'] === '완료' ? '#0F6E56' : c['상태'] === '진행중' ? '#B35900' : '#8E8E93';
        html += rowAlways((c['날짜']||'').slice(0,10), (c['제목'] || c['유형'] || '') + ' <span style="color:'+stColor+';font-weight:700">(' + (c['상태']||'') + ')</span>');
      });
    } else {
      html += rowAlways('기록', '');
    }
  } else {
    html += rowAlways('기록', '');
  }

  html += '<div id="detail-pcsp-section">'
    + '<div style="font-size:12px;color:#8E8E93;margin-top:14px;text-align:center">PCSP 정보 불러오는 중...</div>'
    + '</div>';

  html += '</div>';
  if (bodyEl) bodyEl.innerHTML = html;

  // PCSP에서 비상연락처/케어매니저/갱신예정일 비동기 로드
  try {
    var res = await SheetsAPI.loadJSON(mid, m.kr, 'PCSP');
    var pcspHtml = section('📋 PCSP 정보');
    if (res && res.ok && res.data && res.data.found && res.data.data) {
      var p = res.data.data;
      pcspHtml += rowAlways('갱신예정일', p.nextdate);
      pcspHtml += rowAlways('케어매니저', p.cm1name ? (p.cm1name + (p.cm1phone ? ' · ' + p.cm1phone : '')) : '');
      if (p.contacts && p.contacts.length) {
        var shown = 0;
        p.contacts.forEach(function(c, i){
          if (c && c.name) { pcspHtml += rowAlways('비상연락처' + (i+1), c.name + (c.rel ? ' (' + c.rel + ')' : '') + (c.phone ? ' · ' + c.phone : '')); shown++; }
        });
        if (!shown) { pcspHtml += rowAlways('비상연락처1', ''); pcspHtml += rowAlways('비상연락처2', ''); }
      } else {
        pcspHtml += rowAlways('비상연락처1', (p.ec1 && p.ec1.name) ? (p.ec1.name + (p.ec1.rel ? ' (' + p.ec1.rel + ')' : '') + (p.ec1.phone ? ' · ' + p.ec1.phone : '')) : '');
        pcspHtml += rowAlways('비상연락처2', (p.ec2 && p.ec2.name) ? (p.ec2.name + (p.ec2.rel ? ' (' + p.ec2.rel + ')' : '') + (p.ec2.phone ? ' · ' + p.ec2.phone : '')) : '');
      }
    } else {
      pcspHtml += rowAlways('갱신예정일', '');
      pcspHtml += rowAlways('케어매니저', '');
      pcspHtml += rowAlways('비상연락처1', '');
      pcspHtml += rowAlways('비상연락처2', '');
      pcspHtml += '<div style="font-size:11px;color:#C7C7CC;margin-top:6px;text-align:center">저장된 PCSP 없음</div>';
    }
    var pcspSection = document.getElementById('detail-pcsp-section');
    if (pcspSection) pcspSection.innerHTML = pcspHtml;
  } catch(e) {
    var pcspSection2 = document.getElementById('detail-pcsp-section');
    if (pcspSection2) pcspSection2.innerHTML = '<div style="font-size:11px;color:#FF3B30;margin-top:10px;text-align:center">PCSP 로드 실패</div>';
  }
}

// ══════════════════════════════════════════════════════════════
// 멤버 카드 상태 요약 (PCSP/Auth/Nutrition/Assessment) — 한번에 로드해서 캐시
// 매 카드마다 개별 API 호출하면 느려지므로, 시트 전체를 한 번씩만 불러와 매핑
// ══════════════════════════════════════════════════════════════
var _docStatusLoaded = false;
var PCSP_STATUS_MAP = {};       // mid -> {wdate, nextdate, status, expired}
var NUTRITION_STATUS_MAP = {};  // mid -> {date, signed}
var ASSESSMENT_STATUS_MAP = {}; // mid -> {date, signed}

// Dates shown in document summaries are civil dates, not locale-sortable timestamps.
function memberDocDate(value){
  var m=String(value||'').match(/^(\d{4})[-.](?:\s*)(\d{1,2})[-.](?:\s*)(\d{1,2})(?:$|[T.\s])/);if(!m)return '';
  var iso=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'),date=new Date(iso+'T12:00:00Z');
  return !isNaN(date.getTime())&&date.toISOString().slice(0,10)===iso?iso:'';
}
function memberServerTime(value){var s=String(value||'');return /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s))?Date.parse(s):null;}
function memberLatestPCSP(rows){
  var date=rows.reduce(function(best,r){var d=memberDocDate(r['작성일']);return d>best?d:best;},'');
  var candidates=rows.filter(function(r){return memberDocDate(r['작성일'])===date;});
  // Explicit renewal links can resolve older records even before timestamps were introduced.
  var previous=new Set(candidates.map(function(r){return String(r['이전PCSP']||'');}).filter(Boolean));
  var leaves=candidates.filter(function(r){return !previous.has(String(r.ID));});if(leaves.length)candidates=leaves;
  if(candidates.length===1)return {row:candidates[0],date:date,ambiguous:false};
  if(candidates.every(function(r){return memberServerTime(r['생성시각'])!==null;})){
    var latest=Math.max.apply(null,candidates.map(function(r){return memberServerTime(r['생성시각']);}));
    candidates=candidates.filter(function(r){return memberServerTime(r['생성시각'])===latest;});
    if(candidates.length===1)return {row:candidates[0],date:date,ambiguous:false};
  }
  // Never compare revision numbers across different PCSP records or guess from sheet row order.
  return {date:date,ambiguous:true};
}

var _docStatusPromise=null,_docSummary=null,_docSummaryAt=0,_docStatusError=false;
async function loadDocStatusMaps(forceReload){
  if(_docStatusPromise)return _docStatusPromise;
  if(_docStatusLoaded&&!_docStatusError&&!forceReload&&Date.now()-_docSummaryAt<60000)return _docSummary;
  _docStatusPromise=(async function(){
    try{
      var res=await SheetsAPI.get({action:'documentSummary'}),summary=res&&res.data;
      if(!res.ok||!summary||summary.success!==true||!Array.isArray(summary.pcsp)||!Array.isArray(summary.documents)||!Array.isArray(summary.unindexed))throw new Error('문서 상태 요약 API 응답을 확인해주세요.');
      var today=new Date().toLocaleDateString('sv-SE'),pcspMap={},nutrition={},assessment={},groups={};
      summary.pcsp.forEach(function(p){var key=String(p.canonicalMid||p['멤버ID']||'');if(!key)return;if(!groups[key])groups[key]=[];groups[key].push(p);});
      Object.keys(groups).forEach(function(key){var selected=memberLatestPCSP(groups[key]),r=selected.row;
        var status=selected.ambiguous?{wdate:selected.date,nextdate:'',status:'동일 날짜 이력 확인',expired:false,ambiguous:true}:{id:String(r.ID||''),wdate:memberDocDate(r['작성일']),nextdate:memberDocDate(r['갱신예정일']),status:String(r['상태']||''),expired:!!(memberDocDate(r['갱신예정일'])&&memberDocDate(r['갱신예정일'])<today)};
        pcspMap[key]=status;groups[key].forEach(function(p){pcspMap[String(p['멤버ID']).trim().toUpperCase()]=status;});
      });
      summary.documents.slice().sort(function(a,b){return a.logOrder-b.logOrder;}).forEach(function(d){var map=d.type==='Nutrition'?nutrition:assessment,previous=map[d.mid];
        map[d.mid]={date:memberDocDate(d.date),signed:d.signed,pending:(previous&&previous.pending||0)+(d.signed===false&&d.jsonFile?1:0),unknown:!!(d.readError||previous&&previous.unknown)};
      });
      summary.unindexed.forEach(function(d){var map=d.type==='Nutrition'?nutrition:assessment;map[d.mid]=Object.assign({},map[d.mid]||{signed:null,pending:0},{unknown:true});});
      PCSP_STATUS_MAP=pcspMap;NUTRITION_STATUS_MAP=nutrition;ASSESSMENT_STATUS_MAP=assessment;
      _docSummary=summary;_docSummaryAt=Date.now();_docStatusLoaded=true;_docStatusError=false;renderPendingSigCount(summary);return summary;
    }catch(e){_docStatusError=true;_docStatusLoaded=true;var count=document.getElementById('pending-sig-count');if(count)count.textContent='조회 실패';var alertEl=document.getElementById('ds-sig-alert');if(alertEl){alertEl.style.display='block';alertEl.textContent='문서 상태 조회 실패 — 클릭해서 다시 확인';}console.warn('문서 상태 조회 실패:',e);return null;}
    finally{_docStatusPromise=null;}
  })();return _docStatusPromise;
}

// 멤버 카드용 상태 배지 HTML (PCSP / Nutrition / Assessment / Auth)
// Auth를 서비스유형(SDC/Transportation)별로 나눠서, 각각 남은 일수를 색상으로 표시
// 🟢 30일 초과 남음 / 🟡 30일 이내 / 🔴 7일 이내 또는 이미 만료 / ⚠️ 해당 유형 Auth 자체가 한번도 없음
function _authTypeBadges(mid) {
  var today = new Date().toLocaleDateString('sv-SE');
  var allAuths = (typeof AUTH_LIST !== 'undefined' ? AUTH_LIST : []).filter(function(a){
    return String(a.memberId) === String(mid);
  });

  if (!allAuths.length) {
    return '<span onclick="event.stopPropagation();openAuthModalForMember(\''+mid+'\')" style="cursor:pointer;font-size:10px;font-weight:700;background:#FFEBEE;color:#FF3B30;border-radius:6px;padding:3px 8px">⚠️ Auth 없음</span>';
  }

  // 이 멤버가 실제로 쓰는 서비스유형만 묶기 (SDC / Transportation / 기타)
  var byType = {};
  allAuths.forEach(function(a){
    var t = a.serviceType || '기타';
    if (!byType[t]) byType[t] = [];
    byType[t].push(a);
  });

  var html = '';
  Object.keys(byType).forEach(function(t){
    var label = t === 'Transportation' ? 'Trans' : t;
    // 오늘 기준 유효한 것 중 종료일이 가장 늦은 걸 대표로 표시
    var active = byType[t].filter(function(a){ return !a.endDate || String(a.endDate).slice(0,10) >= today; });
    active.sort(function(a,b){ return String(b.endDate||'').localeCompare(String(a.endDate||'')); });

    var icon, bg, color, text;
    if (!active.length) {
      icon = '🔴'; bg = '#FFEBEE'; color = '#FF3B30'; text = label + ' 만료';
    } else {
      var endDate = String(active[0].endDate||'').slice(0,10);
      var daysLeft = endDate ? Math.floor((new Date(endDate+'T00:00:00') - new Date(today+'T00:00:00')) / 86400000) : null;
      if (daysLeft === null) { icon = '🟢'; bg = '#E1F5EE'; color = '#0F6E56'; text = label + ' 유효'; }
      else if (daysLeft <= 7)  { icon = '🔴'; bg = '#FFEBEE'; color = '#FF3B30'; text = label + ' ' + daysLeft + '일'; }
      else if (daysLeft <= 30) { icon = '🟡'; bg = '#FFF3E0'; color = '#B35900'; text = label + ' ' + daysLeft + '일'; }
      else { icon = '🟢'; bg = '#E1F5EE'; color = '#0F6E56'; text = label + ' ' + daysLeft + '일'; }
    }

    html += '<span onclick="event.stopPropagation();openMemberDetail(\''+mid+'\')" style="cursor:pointer;font-size:10px;font-weight:700;background:'+bg+';color:'+color+';border-radius:6px;padding:3px 8px">'+icon+' '+text+'</span>';
  });

  return html;
}

function _docStatusBadgeHTML(m) {
  var mid = m.id;
  var html = '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px">';

  if(!_docSummary||_docStatusError)return html+'<span style="font-size:11px;color:#B35900">'+(_docStatusError?'문서 상태 조회 실패 · 새로고침 필요':'문서 상태 확인 중…')+'</span>'+_authTypeBadges(mid)+'</div>';

  // PCSP
  var pcsp = PCSP_STATUS_MAP[String(mid)]
    || PCSP_STATUS_MAP[String(m.medicaid||'').trim().toUpperCase()];
  if (!pcsp) {
    html += '<span onclick="event.stopPropagation();goToPCSPForMember(\''+mid+'\')" style="cursor:pointer;font-size:10px;font-weight:700;background:#FFEBEE;color:#FF3B30;border-radius:6px;padding:3px 8px">⚠️ PCSP 작성필요</span>';
  } else if (pcsp.status !== '완료') {
    html += '<span onclick="event.stopPropagation();goToPCSPForMember(\''+mid+'\')" style="cursor:pointer;font-size:10px;font-weight:700;background:#FFF3E0;color:#B35900;border-radius:6px;padding:3px 8px">📝 PCSP ' + (typeof escapeHTML==='function'?escapeHTML(pcsp.status):'진행중') + '</span>';
  } else if (pcsp.expired) {
    html += '<span onclick="event.stopPropagation();goToPCSPForMember(\''+mid+'\')" style="cursor:pointer;font-size:10px;font-weight:700;background:#FFEBEE;color:#FF3B30;border-radius:6px;padding:3px 8px">⚠️ PCSP 갱신필요(' + pcsp.nextdate + ')</span>';
  } else {
    html += '<span onclick="event.stopPropagation();goToPCSPForMember(\''+mid+'\')" style="cursor:pointer;font-size:10px;font-weight:700;background:#E1F5EE;color:#0F6E56;border-radius:6px;padding:3px 8px">✅ PCSP(' + (pcsp.nextdate||'—') + ')</span>';
  }

  [['Nutrition',NUTRITION_STATUS_MAP[mid]],['Assessment',ASSESSMENT_STATUS_MAP[mid]]].forEach(function(pair){
    var type=pair[0],d=pair[1],text,bg,color;
    if(!d){text='⚠️ '+type+' 필요';bg='#FFEBEE';color='#FF3B30';}
    else if(d.unknown){text='⚠️ '+type+' 이력 확인 필요';bg='#FFF3E0';color='#B35900';}
    else if(d.pending){text='📝 '+type+' 서명대기 '+d.pending+'건';bg='#FFF3E0';color='#B35900';}
    else if(d.signed===true){text='✅ '+type;bg='#E1F5EE';color='#0F6E56';}
    else{text=type+' 상태 확인 필요';bg='#FFF3E0';color='#B35900';}
    html+='<span onclick="event.stopPropagation();goToFormForMember(\''+mid+'\',\''+type+'\')" style="cursor:pointer;font-size:10px;font-weight:700;background:'+bg+';color:'+color+';border-radius:6px;padding:3px 8px">'+text+'</span>';
  });

  // Auth — 서비스유형(SDC/Transportation)별로 나눠서 남은 일수 표시
  html += _authTypeBadges(mid);

  html += '</div>';
  return html;
}

// PCSP 미완료/작성필요 배지 클릭 → 업무관리로 바로 이동 (기존 카드 링크와 동일 방식)
function goToPCSPForMember(mid) {
  // operations.html에서 PCSP 작성/서명 후 뒤로 돌아왔을 때 문서 상태 캐시를 새로 읽도록 표시
  window.location.href = 'operations.html?tab=pcsp&mid=' + mid;
}

// 브라우저 뒤로가기는 페이지를 BFCache에서 그대로 복원할 수 있어 기존 'PCSP 작성필요' 배지가 남을 수 있음.
// 돌아온 순간 PCSP 시트 상태를 강제로 다시 읽어 최신 배지로 갱신한다.
window.addEventListener('pageshow', function(){
  _docStatusLoaded=false;
  if(typeof MEMBERS!=='undefined'&&MEMBERS&&MEMBERS.length){loadDocStatusMaps(true).then(function(){renderMG();});}
});

// Nutrition/Assessment 미완료 배지 클릭 → 업무관리 해당 폼으로 바로 이동
function goToFormForMember(mid, type) {
  window.location.href = 'operations.html?tab=forms&mid=' + mid + '&type=' + type;
}

// ── 멤버 상세: 변경 이력 표시·추가·삭제 ──────────────────────────
function mhDetailHTML(mid) {
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var rows = MEMBER_HIST.filter(function (h) { return h.mid === String(mid); })
    .sort(function (a, b) { return (b.from || '').localeCompare(a.from || '') || (b.at || '').localeCompare(a.at || ''); });
  var html = '';
  if (!rows.length) html += '<div style="font-size:12px;color:#8E8E93;padding:4px 0">변경 이력 없음 (지금 값이 처음부터 적용)</div>';
  else html += rows.map(function (h) {
    var future = h.from && h.from > todayISO;
    return '<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:.5px solid #F2F2F7;' + (future ? 'background:#E6F1FB;border-radius:6px;padding-left:6px' : '') + '">'
      + '<span style="font-size:11px;min-width:82px;color:' + (future ? '#0C447C' : '#8E8E93') + ';font-weight:' + (future ? '700' : '400') + '">' + (h.from ? esc(h.from) : '처음부터') + (future ? '<br>예정' : '') + '</span>'
      + '<span style="font-size:11px;color:#8E8E93;min-width:70px">' + esc(MH_LABEL[h.field] || h.field) + '</span>'
      + '<span style="font-size:12px;flex:1">' + esc(mhValueText(h.field, h.value)) + (h.note ? ' <span style="color:#8E8E93;font-size:10px">(' + esc(h.note) + ')</span>' : '') + '<div style="font-size:10px;color:#AEAEB2">' + esc(h.by) + ' · ' + esc(String(h.at).slice(0, 10)) + '</div></span>'
      + '<button class="btn-sm" style="color:#C0392B" onclick="mhDeleteFromDetail(\'' + esc(h.id) + '\',\'' + esc(mid) + '\')">삭제</button></div>';
  }).join('');
  html += '<div style="margin-top:8px"><button class="btn-sm" onclick="mhAddFromDetail(\'' + esc(mid) + '\')">+ 과거 변경 직접 추가</button></div>'
    + '<div style="font-size:10px;color:#8E8E93;margin-top:4px">요일·보험사·ID·주소는 "정보 수정"에서, 등록/탈퇴는 "상태 변경"에서 적용일과 함께 바꾸면 이력이 자동으로 남습니다.</div>';
  return html;
}
function mhRefreshDetail(mid) { var box = document.getElementById('mh-box-' + mid); if (box) box.innerHTML = mhDetailHTML(mid); }
async function mhDeleteFromDetail(id, mid) {
  var h = MEMBER_HIST.find(function (x) { return x.id === id; }); if (!h) return;
  if (!confirm((MH_LABEL[h.field] || h.field) + ' 이력 (' + (h.from || '처음부터') + ': ' + mhValueText(h.field, h.value) + ')을 삭제할까요?\n삭제하면 그 날짜 기록 계산이 바로 바뀝니다.')) return;
  try { await mhDelete(id); } catch (e) { alert('❌ 삭제 실패: ' + e.message); return; }
  memberHistApplyToday(); mhRefreshDetail(mid); if (typeof filterM === 'function') filterM(); if (typeof renderAtt === 'function') renderAtt();
}
// 이력이 생기기 전(2026-12-08 이전)에 바뀐 것을 나중에 넣을 때
function mhAskValue(f, title) {
  if (f === 'days') {
    var d = (prompt(title + '\n출석 요일 (예: Mon,Wed,Fri — Sun Mon Tue Wed Thu Fri Sat 중)') || '').trim(); if (!d) return null;
    var ok = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var list = d.split(/[ ,]+/).map(function (x) { x = x.trim(); return x.charAt(0).toUpperCase() + x.slice(1, 3).toLowerCase(); }).filter(function (x) { return ok.indexOf(x) >= 0; });
    if (!list.length) { alert('요일을 알아보지 못했습니다.'); return null; } return list.join(',');
  }
  if (f === 'ins') {
    var opts = ['Anthem_MLTC', 'Anthem_MAP', 'CLP', 'SWH'];
    var k = parseInt(prompt(title + '\n보험사 번호:\n' + opts.map(function (o, i) { return (i + 1) + '. ' + (typeof insLabel === 'function' ? insLabel(o) : o); }).join('\n')) || '', 10);
    return k >= 1 && k <= opts.length ? opts[k - 1] : null;
  }
  if (f === 'mltc') { var v = prompt(title + '\n보험 멤버 ID (CenterLight ID 등, 없으면 빈칸)'); return v == null ? null : v.trim(); }
  if (f === 'address') {
    var addr = prompt(title + '\n주소 (번지·도로)'); if (addr == null || !addr.trim()) return null;
    var city = (prompt('City', 'Flushing') || '').trim(), zip = (prompt('Zip') || '').trim();
    return JSON.stringify({ addr: addr.trim(), city: city, state: 'NY', zip: zip, lat: '', lng: '' });
  }
  var e = parseInt(prompt(title + '\n1. 등록\n2. 탈퇴') || '', 10); return e === 1 ? 'active' : e === 2 ? 'disenrolled' : null;
}
async function mhAddFromDetail(mid) {
  var m = MEMBERS.find(function (x) { return x.id === String(mid); }); if (!m) return;
  var fields = ['days', 'ins', 'mltc', 'address', 'enroll'];
  var n = parseInt(prompt('추가할 항목 번호를 입력하세요:\n' + fields.map(function (f, i) { return (i + 1) + '. ' + MH_LABEL[f]; }).join('\n')) || '', 10);
  if (!(n >= 1 && n <= fields.length)) return;
  var f = fields[n - 1];
  var value = mhAskValue(f, '[바뀐 뒤의 값]'); if (value == null) return;
  var from = (prompt('적용 시작일 (YYYY-MM-DD) — 이 날짜부터 위 값', todayISO) || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) { alert('날짜 형식이 맞지 않습니다 (예: 2026-11-01)'); return; }
  // 이 항목의 이력이 처음이면, 그 날짜 전의 값도 받음 (과거 날짜가 그 값을 쓰도록)
  var before = null;
  if (!mhHas(mid, f)) {
    before = mhAskValue(f, '[' + from + ' 전까지의 값] — 모르면 취소 (그러면 지금 값을 씁니다)');
    if (before == null) before = f === 'enroll' ? (value === 'active' ? 'pending' : 'active') : mhValueOf(m._base || m, f);
  }
  try {
    if (before != null) await mhAdd(mid, f, before, '', '이력 시작 전 값');
    await mhAdd(mid, f, value, from, '직접 추가');
  } catch (err) { alert('❌ 저장 실패: ' + err.message); return; }
  memberHistApplyToday(); mhRefreshDetail(mid); if (typeof filterM === 'function') filterM(); if (typeof renderAtt === 'function') renderAtt();
  if (f === 'address') alert('직접 추가한 주소 이력은 좌표 없이 저장됩니다. 그 기간 배차에서는 "미배정"으로 나올 수 있습니다.');
}
