// 넘버원 어덜트 데이케어 — 빌링
function _isoLocal(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function initBilling(){
  var t=new Date(),day=t.getDay(),mon=new Date(t);mon.setDate(t.getDate()-day+1);
  var sun2=new Date(mon);sun2.setDate(mon.getDate()+13);
  _billFrom=_isoLocal(mon);_billTo=_isoLocal(sun2);
  var f=document.getElementById('bill-from'),t2=document.getElementById('bill-to');
  if(f)f.value=_billFrom;if(t2)t2.value=_billTo;
}
async function generateBilling(){
  _billFrom=document.getElementById('bill-from').value;
  _billTo=document.getElementById('bill-to').value;
  _billIns=document.getElementById('bill-ins').value;
  if(!_billFrom||!_billTo){alert('기간을 선택해주세요.');return;}

  // ★ Sheets에서 해당 기간 출결을 직접 로드 (실제 출석만 청구)
  var attData={};
  try{
    attData=await SheetsAPI.loadAttendanceRange(_billFrom,_billTo);
  }catch(e){alert('출결 데이터 로드 실패: '+e.message);return;}

  var codes=BILLING_CONFIG.codes[_billIns]||BILLING_CONFIG.codes['Anthem_MLTC'];
  // 서비스 날짜 기준 보험사로 청구 (보험 변경 이력 반영) — 그날 그 보험이었던 날만, 그날의 보험 ID로
  var tgtM=MEMBERS;
  _billData=[];
  tgtM.forEach(function(m0){
    Object.keys(attData).forEach(function(dt){
      if(dt<_billFrom||dt>_billTo)return;
      var m=typeof memberOn==='function'?memberOn(m0,dt):m0;
      if(m.ins!==_billIns)return;
      var st=((attData[dt]||{})[m0.id]||{}).status||'';
      // ★ 실제 출석(in) 또는 지각(late)만 청구
      if(st!=='in'&&st!=='late')return;
      // 교통: 그날 실제 운행 횟수 (차량 미이용 표시 반영 — 2·1·0회). 값이 없는 예전 기록은 양식 기본값(2회)
      var rec=(attData[dt]||{})[m0.id]||{};
      codes.forEach(function(c){
        var units=c.units;
        if(/^(A0100|A0110|A0120|A0130|T2003)$/.test(c.code)){
          var tc=rec.transportCount;
          if(tc!==''&&tc!=null&&!isNaN(Number(tc)))units=Math.min(Number(tc),c.units);
          else if(rec.noRideAM||rec.noRidePM)units=Math.max(0,c.units-(rec.noRideAM?1:0)-(rec.noRidePM?1:0));
          if(units<=0)return;
        }
        _billData.push({member:m,date:dt,code:c.code,desc:c.desc,charge:c.charge,units:units,total:parseFloat((c.charge*units).toFixed(2))});
      });
    });
  });
  var mems=new Set(_billData.map(function(r){return r.member.id;}));
  var sdays=new Set(_billData.filter(function(r){return r.code==='S5105';}).map(function(r){return r.member.id+'_'+r.date;}));
  var tot=parseFloat(_billData.reduce(function(a,r){return a+r.total;},0).toFixed(2));
  var s5=parseFloat(_billData.filter(function(r){return r.code==='S5105';}).reduce(function(a,r){return a+r.total;},0).toFixed(2));
  var a0=parseFloat(_billData.filter(function(r){return r.code==='A0100';}).reduce(function(a,r){return a+r.total;},0).toFixed(2));
  var el=function(id){return document.getElementById(id);};
  if(el('bill-stat-members'))el('bill-stat-members').textContent=mems.size+'명';
  if(el('bill-stat-days'))el('bill-stat-days').textContent=sdays.size+'일';
  if(el('bill-stat-s5105'))el('bill-stat-s5105').textContent='$'+s5.toLocaleString();
  if(el('bill-stat-a0100'))el('bill-stat-a0100').textContent='$'+a0.toLocaleString();
  if(el('bill-stat-total'))el('bill-stat-total').textContent='$'+tot.toLocaleString();
  if(el('bill-summary'))el('bill-summary').textContent=_billFrom+' ~ '+_billTo+' · '+mems.size+'명 · '+sdays.size+'일 · $'+tot.toLocaleString();
  renderBillingTable();
}
function setBillingView(v,btn){
  _billView=v;
  document.querySelectorAll('.bill-view-btn').forEach(function(b){b.classList.remove('active');});
  btn.classList.add('active');renderBillingTable();
}
function renderBillingTable(){
  var w=document.getElementById('bill-table-wrap');if(!w)return;
  if(!_billData.length){w.innerHTML='<div style="text-align:center;padding:2rem;color:var(--color-text-secondary);font-size:13px">리포트를 먼저 생성해주세요</div>';return;}
  var th='',rows=[];
  var ts='padding:8px 12px;font-size:10px;font-weight:500;color:var(--color-text-secondary);border-bottom:.5px solid var(--color-border-tertiary);';
  if(_billView==='member'){
    var bm={};
    _billData.forEach(function(r){if(!bm[r.member.id])bm[r.member.id]={m:r.member,days:new Set(),s5:0,a0:0};if(r.code==='S5105'){bm[r.member.id].days.add(r.date);bm[r.member.id].s5+=r.total;}else bm[r.member.id].a0+=r.total;});
    th='<tr style="background:var(--color-background-secondary)"><th style="text-align:left;'+ts+'">이름</th><th style="text-align:left;'+ts+'">Medicaid</th><th style="text-align:center;'+ts+'">출석일</th><th style="text-align:right;'+ts+'">S5105</th><th style="text-align:right;'+ts+'">A0100</th><th style="text-align:right;'+ts+'">합계</th></tr>';
    Object.values(bm).forEach(function(r){rows.push('<tr style="border-bottom:.5px solid var(--color-border-tertiary)"><td style="padding:8px 12px;font-size:12px;font-weight:500">'+r.m.kr+'<div style="font-size:10px;color:var(--color-text-secondary)">'+r.m.en+'</div></td><td style="padding:8px 12px;font-size:10px">'+r.m.medicaid+'</td><td style="padding:8px 12px;text-align:center;font-weight:500">'+r.days.size+'일</td><td style="padding:8px 12px;text-align:right;color:#185FA5;font-weight:500">$'+r.s5.toFixed(2)+'</td><td style="padding:8px 12px;text-align:right;color:#0F6E56;font-weight:500">$'+r.a0.toFixed(2)+'</td><td style="padding:8px 12px;text-align:right;font-weight:700;color:#993C1D">$'+(r.s5+r.a0).toFixed(2)+'</td></tr>');});
  }else if(_billView==='date'){
    var bd={};
    _billData.forEach(function(r){if(!bd[r.date])bd[r.date]={cnt:0,s5:0,a0:0};if(r.code==='S5105'){bd[r.date].cnt++;bd[r.date].s5+=r.total;}else bd[r.date].a0+=r.total;});
    th='<tr style="background:var(--color-background-secondary)"><th style="text-align:left;'+ts+'">날짜</th><th style="text-align:center;'+ts+'">출석인원</th><th style="text-align:right;'+ts+'">S5105</th><th style="text-align:right;'+ts+'">A0100</th><th style="text-align:right;'+ts+'">합계</th></tr>';
    var dn=['일','월','화','수','목','금','토'];
    Object.keys(bd).sort().forEach(function(dt){var dow=dn[new Date(dt+'T00:00:00').getDay()];rows.push('<tr style="border-bottom:.5px solid var(--color-border-tertiary)"><td style="padding:8px 12px;font-weight:500">'+dt+' <span style="font-size:10px;color:var(--color-text-secondary)">('+dow+')</span></td><td style="padding:8px 12px;text-align:center">'+bd[dt].cnt+'명</td><td style="padding:8px 12px;text-align:right;color:#185FA5;font-weight:500">$'+bd[dt].s5.toFixed(2)+'</td><td style="padding:8px 12px;text-align:right;color:#0F6E56;font-weight:500">$'+bd[dt].a0.toFixed(2)+'</td><td style="padding:8px 12px;text-align:right;font-weight:700;color:#993C1D">$'+(bd[dt].s5+bd[dt].a0).toFixed(2)+'</td></tr>');});
  }else{
    th='<tr style="background:var(--color-background-secondary)"><th style="text-align:left;'+ts+';width:20%">환자명</th><th style="text-align:left;'+ts+';width:15%">Medicaid</th><th style="text-align:left;'+ts+';width:13%">서비스일</th><th style="text-align:center;'+ts+';width:10%">코드</th><th style="text-align:center;'+ts+';width:7%">수량</th><th style="text-align:right;'+ts+';width:8%">단가</th><th style="text-align:right;'+ts+';width:10%">합계</th></tr>';
    _billData.slice().sort(function(a,b){return a.member.kr.localeCompare(b.member.kr)||a.date.localeCompare(b.date);}).forEach(function(r){var c=r.code==='S5105'?'#185FA5':'#0F6E56';var bg=r.code==='S5105'?'#E6F1FB':'#E1F5EE';rows.push('<tr style="border-bottom:.5px solid var(--color-border-tertiary)"><td style="padding:7px 12px;font-size:11px">'+r.member.en+'</td><td style="padding:7px 12px;font-size:10px">'+r.member.medicaid+'</td><td style="padding:7px 12px;font-size:11px">'+r.date+'</td><td style="padding:7px 12px;text-align:center"><span style="font-size:9px;padding:1px 7px;border-radius:20px;font-weight:700;background:'+bg+';color:'+c+'">'+r.code+'</span></td><td style="padding:7px 12px;text-align:center">'+r.units+'</td><td style="padding:7px 12px;text-align:right">$'+r.charge+'</td><td style="padding:7px 12px;text-align:right;font-weight:500">$'+r.total.toFixed(2)+'</td></tr>');});
  }
  w.innerHTML='<table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed"><thead>'+th+'</thead><tbody>'+rows.join('')+'</tbody></table>';
}
function _getMemberDiagCode(memberId) {
  // 1) 해당 멤버의 Auth 중 진단코드가 있는 것 우선 사용
  if (typeof AUTH_LIST !== 'undefined' && AUTH_LIST && AUTH_LIST.length) {
    var authMatch = AUTH_LIST.find(function(a){ return a.memberId === memberId && a.diagCode; });
    if (authMatch) return authMatch.diagCode;
  }
  // 2) 멤버 프로필에 저장된 진단코드
  var m = MEMBERS.find(function(x){ return x.id === memberId; });
  if (m && m.diagCode) return m.diagCode;
  // 3) 기본값
  return 'M150';
}

function exportBillingCSV(){
  if(!_billData.length){alert('먼저 리포트를 생성해주세요.');return;}
  var p=BILLING_CONFIG.payers[_billIns]||{};
  var hdrs=['NPI','Provider Name','Provider Address','FED TAX NO','PCN','Patient Last Name','Patient First Name','Date of Birth','Sex','Patient City','Patient State','Patient Zip','Medicaid ID','Insurance ID (MLTC)','Payer Name','Payer ID','Revenue Code','Date of Service From','Date of Service To','HCPCS Code','Description','Units','Unit Charge','Total Charge','Diagnosis Code','Diagnosis Ref','Taxonomy'];
  var rows=_billData.map(function(r){
    var np=r.member.en.split(',');var last=(np[0]||'').trim();var first=(np[1]||'').trim();
    var diagCode = _getMemberDiagCode(r.member.id);
    return [BILLING_CONFIG.NPI,'"'+BILLING_CONFIG.providerName+'"','"'+BILLING_CONFIG.providerAddr+'"',BILLING_CONFIG.ein,BILLING_CONFIG.pcn,
      last,first,r.member.dob||'',r.member.gender||'F',
      r.member.city||'',r.member.state||'NY',r.member.zip||'',
      r.member.medicaid,r.member.mltc,p.name||'',p.payerId||'','3104',r.date,r.date,r.code,'"'+r.desc+'"',r.units,r.charge,r.total.toFixed(2),
      diagCode,'A',BILLING_CONFIG.taxonomy].join(',');
  });
  var csv='\uFEFF'+[hdrs.join(',')].concat(rows).join('\n');
  var blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});var url=URL.createObjectURL(blob);var a=document.createElement('a');
  a.href=url;a.download='billing_'+_billIns+'_'+_billFrom+'_'+_billTo+'.csv';a.click();URL.revokeObjectURL(url);
}


// ══════════════════════════════════════════════════════════════
// 월별 출석부 생성
// ══════════════════════════════════════════════════════════════

function _attSheetDayAbbr(dayKey) {
  return {Mon:'M',Tue:'T',Wed:'W',Thu:'TH',Fri:'F',Sat:'S',Sun:'SU'}[dayKey] || dayKey;
}

function _attSheetInsLabel(ins) {
  return {Anthem_MLTC:'ANTHEM', Anthem_MAP:'ANTHEM', CLP:'CENTERLIGHT', SWH:'SWH'}[ins] || ins;
}

function _attSheetStyles() {
  return '<style>'
    // 3-ring 양면: ATTENDANCE=왼쪽, TRANSPORTATION=오른쪽 바인딩 (클래스로 구분)
    + '@page{size:letter;margin:0;}'
    + 'html,body{margin:0;padding:0;}'
    + 'body,*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;box-sizing:border-box;}'
    + '.att-pg{'
    +   'font-family:Arial,sans-serif;'
    +   'width:8.5in;height:11in;max-height:11in;overflow:hidden;'
    +   'padding:0.25in 0.3in 0.15in 0.82in;'
    +   'page-break-after:always;'
    +   'page-break-inside:avoid;'
    +   'break-after:page;'
    +   'break-inside:avoid;'
    +   'display:flex;flex-direction:column;'
    +   'position:relative;'
    + '}'
    // 헤더 — 이름/보험사/ID 더 크고 진하게
    + '.pg-hdr{'
    +   'display:flex;justify-content:space-between;align-items:flex-start;'
    +   'border-bottom:4px solid #000;padding-bottom:8px;margin-bottom:8px;flex-shrink:0;'
    + '}'
    + '.ctr-name{font-size:23px;font-weight:900;letter-spacing:0.5px;}'
    + '.ctr-addr{font-size:12px;margin-top:3px;font-weight:600;}'
    + '.ctr-month{font-size:15px;font-weight:800;margin-top:5px;}'
    + '.hdr-r{text-align:right;}'
    + '.mbr-name{font-size:24px;font-weight:900;}'
    + '.mbr-id-badge{font-size:16px;font-weight:900;color:#fff;background:#D85A30;border-radius:6px;padding:2px 9px;margin-left:6px;}'
    + '.mbr-ins{font-size:15px;font-weight:800;margin-top:5px;}'
    + '.mbr-id{font-size:14px;margin-top:3px;font-weight:700;}'
    // 테이블 — 전체적으로 글자 크고 진하게
    + '.att-tbl{width:100%;border-collapse:collapse;flex:1 1 auto;table-layout:fixed;min-height:0;}'
    + '.att-tbl th,.att-tbl td{'
    +   'border:1.5px solid #333;'
    +   'padding:4px 5px;'
    +   'font-size:13px;'
    +   'font-weight:600;'
    +   'overflow:hidden;'
    +   'line-height:1.3;'
    + '}'
    + '.att-tbl th{text-align:center;background:#d8d8d8 !important;font-weight:900;font-size:13px;padding:6px 5px;}'
    + '.c-num{width:34px;text-align:center;font-weight:900;font-size:14px;}'
    + '.c-day{width:44px;text-align:center;font-weight:800;}'
    + '.c-act{width:168px;text-align:center;font-weight:700;white-space:nowrap;}'
    // 표 공통 글자 크기(13px)보다 우선 적용 — 'SDC TRANSPORTATION O'가 잘리지 않게
    + '.att-tbl td.c-act{font-size:11px;padding:4px 2px;}'
    + '.c-timein{width:158px;text-align:center;font-size:12px;padding:2px 3px;font-weight:700;}'
    + '.c-timeout{width:126px;text-align:center;font-size:12px;padding:2px 3px;font-weight:700;}'
    + '.c-sign{text-align:center;}'
    // 체크 시간 외 실제 시간을 손으로 적는 밑줄 빈칸
    + '.t-blank{display:inline-block;width:40px;border-bottom:1.2px solid #333;margin-left:2px;}'
    // 일요일 회색
    + '.sun-row,.sun-row td{background:#C0C0C0 !important;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}'
    // 페이지 번호 푸터 — 훨씬 크고 눈에 띄게
    + '.pg-footer{'
    +   'text-align:center;padding-top:6px;flex-shrink:0;border-top:2px solid #000;margin-top:4px;'
    +   'display:flex;align-items:center;justify-content:center;'
    + '}'
    + '.pg-footer-num{'
    +   'font-size:20px;font-weight:900;color:#fff;background:#000;'
    +   'border-radius:20px;padding:4px 18px;letter-spacing:1px;'
    + '}'
    // 목차 페이지 — 2단 레이아웃, 여러 장 자동 분할
    + '.toc-pg{'
    +   'font-family:Arial,sans-serif;'
    +   'width:8.5in;height:11in;max-height:11in;overflow:hidden;'
    +   'padding:0.3in 0.35in 0.25in 0.75in;'
    +   'page-break-after:always;'
    +   'page-break-inside:avoid;'
    +   'break-after:page;'
    +   'break-inside:avoid;'
    +   'display:flex;flex-direction:column;'
    + '}'
    + '.toc-title{font-size:21px;font-weight:900;border-bottom:4px solid #000;padding-bottom:6px;margin-bottom:10px;flex-shrink:0;}'
    + '.toc-ins{font-size:15px;font-weight:800;margin:0 0 8px;color:#222;border-bottom:2px solid #999;padding-bottom:4px;flex-shrink:0;}'
    + '.toc-cols{display:flex;gap:0.3in;flex:1;min-height:0;}'
    + '.toc-col{flex:1;display:flex;flex-direction:column;min-width:0;}'
    + '.toc-row{display:flex;justify-content:space-between;align-items:baseline;'
    +   'font-size:13px;padding:5px 0;border-bottom:0.75px solid #ccc;flex-shrink:0;gap:6px;}'
    + '.toc-name{font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '.toc-pages{color:#333;font-size:12px;font-weight:800;white-space:nowrap;flex-shrink:0;}'
    + '.toc-footer{text-align:center;margin-top:auto;padding-top:8px;border-top:2px solid #000;flex-shrink:0;}'
    + '.toc-footer-num{font-size:18px;font-weight:900;color:#fff;background:#000;border-radius:20px;padding:3px 16px;}'
    + '</style>';
}

// 목차를 여러 페이지로 자동 분할, 2단 레이아웃 (한 페이지당 최대 줄 수 제한)
function _attSheetTOC(tocMembers, ins, year, month, startPage, idOrderMembers) {
  var MONTH_NAMES = ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE',
                     'JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
  var insLabel = _attSheetInsLabel(ins);

  // idOrderMembers는 이제 실제 인쇄 순서(가나다순)와 동일 — 그 순서대로 페이지 번호 부여
  var pageMap = {};
  for (var pi = 0; pi < idOrderMembers.length; pi++) {
    pageMap[idOrderMembers[pi].id] = {
      att: startPage + 1 + pi * 2,
      trp: startPage + 2 + pi * 2
    };
  }

  // 2단 레이아웃 — 한 페이지당 훨씬 많이 들어감
  var ROWS_PER_PAGE = 44; // 페이지당(2단 합산) 최대 행 수
  var totalPages = Math.max(1, Math.ceil(tocMembers.length / ROWS_PER_PAGE));

  function rowHtml(m) {
    var pg = pageMap[m.id] || {att:'?', trp:'?'};
    return '<div class="toc-row">'
      + '<span class="toc-name">' + (m.kr||'') + ' <span style="font-weight:900;color:#D85A30">#' + (m.id||'') + '</span></span>'
      + '<span class="toc-pages">p.' + pg.att + '</span>'
      + '</div>';
  }

  var html = '';
  for (var p = 0; p < totalPages; p++) {
    var slice = tocMembers.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE);
    var half = Math.ceil(slice.length / 2);
    var col1 = slice.slice(0, half);
    var col2 = slice.slice(half);

    var col1Html = col1.map(rowHtml).join('');
    var col2Html = col2.map(rowHtml).join('');

    html += '<div class="toc-pg">'
      + '<div class="toc-title">NUMBER ONE ADULT DAYCARE<br>'
      + '<span style="font-size:14px;font-weight:800;">'
      + MONTH_NAMES[month-1] + ' ' + year + ' — ' + insLabel + ' 출석부 목차</span></div>'
      + '<div class="toc-ins">📋 ' + insLabel + ' (' + idOrderMembers.length + '명, 가나다순)' + (totalPages > 1 ? ' — 목차 ' + (p+1) + '/' + totalPages : '') + '</div>'
      + '<div class="toc-cols">'
      +   '<div class="toc-col">' + col1Html + '</div>'
      +   '<div class="toc-col">' + col2Html + '</div>'
      + '</div>'
      + '<div class="toc-footer"><span class="toc-footer-num">p. ' + (p+1) + '</span></div>'
      + '</div>';
  }

  return html;
}

function _attSheetMemberPage(m, year, month, daysInMonth, type, pageNum) {
  var DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var MONTH_NAMES = ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE',
                     'JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
  var insLabel = _attSheetInsLabel(m.ins);
  var daysStr  = (m.days||[]).map(function(d){ return _attSheetDayAbbr(d); }).join(',');
  var enName   = (m.en||m.kr||'').trim();
  var actText  = (type === 'TRANSPORTATION') ? 'SDC TRANSPORTATION O' : 'SDC ATTENDANCE O';

  var rows = '';
  for (var day = 1; day <= daysInMonth; day++) {
    var date   = new Date(year, month - 1, day);
    var dow    = date.getDay();
    var isSun  = (dow === 0);
    var trClass = isSun ? ' class="sun-row"' : '';
    rows += '<tr' + trClass + '>'
      + '<td class="c-num">' + day + '</td>'
      + '<td class="c-day">' + DAY_NAMES[dow] + '</td>'
      + '<td class="c-act">' + actText + '</td>'
      + '<td class="c-timein">7&nbsp;&#9744;&nbsp; 8&nbsp;&#9744;&nbsp; 9&nbsp;&#9744;&nbsp;<span class="t-blank">&nbsp;</span></td>'
      + '<td class="c-timeout">12&nbsp;&#9744;&nbsp; 1&nbsp;&#9744;&nbsp;<span class="t-blank">&nbsp;</span></td>'
      + '<td class="c-sign"></td>'
      + '</tr>';
  }

  var pgPad = (type === 'TRANSPORTATION')
    ? 'padding:0.25in 0.82in 0.2in 0.3in'   // 뒷면: 오른쪽 바인딩
    : 'padding:0.25in 0.3in 0.2in 0.82in';  // 앞면: 왼쪽 바인딩
  return '<div class="att-pg" style="' + pgPad + '">'
    + '<div class="pg-hdr">'
    +   '<div class="hdr-l">'
    +     '<div class="ctr-name">NUMBER ONE ADULT DAYCARE</div>'
    +     '<div class="ctr-addr">161-22 NORTHERN BLVD.#1FL FLUSHING. NY.11358</div>'
    +     '<div class="ctr-month">' + MONTH_NAMES[month-1] + ' &nbsp;YEAR ' + year + ' &nbsp;&nbsp; ' + type + '</div>'
    +   '</div>'
    +   '<div class="hdr-r">'
    +     '<div class="mbr-name">' + (m.kr||'') + '<span class="mbr-id-badge">#' + (m.id||'') + '</span></div>'
    +     '<div class="mbr-ins">' + insLabel + ' &nbsp;' + enName + '</div>'
    +     '<div class="mbr-id">' + m.medicaid + ' &nbsp;(' + daysStr + ')</div>'
    +   '</div>'
    + '</div>'
    + '<table class="att-tbl">'
    +   '<colgroup>'
    +     '<col class="c-num"><col class="c-day"><col class="c-act">'
    +     '<col class="c-timein"><col class="c-timeout"><col class="c-sign">'
    +   '</colgroup>'
    +   '<thead><tr>'
    +     '<th class="c-num"></th>'
    +     '<th class="c-day"></th>'
    +     '<th class="c-act"></th>'
    +     '<th class="c-timein">TIME IN</th>'
    +     '<th class="c-timeout">TIME OUT</th>'
    +     '<th class="c-sign">SIGN</th>'
    +   '</tr></thead>'
    +   '<tbody>' + rows + '</tbody>'
    + '</table>'
    + '<div class="pg-footer"><span class="pg-footer-num">p. ' + pageNum + '</span></div>'
    + '</div>';
}


async function generateAttSheets(insFilter) {
  var monthVal = (document.getElementById('att-sheet-month')||{}).value;
  if (!monthVal) { alert('월을 선택해주세요'); return; }

  var parts = monthVal.split('-');
  var year  = parseInt(parts[0]);
  var month = parseInt(parts[1]);
  var daysInMonth = new Date(year, month, 0).getDate();
  var statusEl = document.getElementById('att-sheet-status');

  if (statusEl) statusEl.textContent = '⏳ 멤버 데이터 로드 중...';

  // 멤버 데이터 로드
  var allMembers = [];
  try {
    var res = await apiGet({action:'read', sheet:'멤버'});
    if (res && res.ok && res.data) {
      var raw = res.data.map(function(r){
        return {
          id:       String(r['ID']||''),
          kr:       String(r['한글이름']||''),
          en:       String(r['영문이름']||'').toUpperCase(),
          medicaid: String(r['Medicaid']||'').toUpperCase(),
          ins:      String(r['보험사']||'Anthem_MLTC'),
          days:     r['출석요일'] ? String(r['출석요일']).split(',').map(function(d){return d.trim();}).filter(Boolean) : [],
          _status:  String(r['상태']||'active'),
        };
      }).filter(function(m){ return m.id && m.kr; });
      // 그 달 기준 멤버 정보: 그 달에 하루라도 등록돼 있던 멤버를, 그 달의 보험사별로 (변경 이력 반영)
      // 한 달 중간에 보험이 바뀐 멤버는 각 보험 출석부에 모두 들어감 (요일은 그 보험이었던 첫날 기준)
      raw.forEach(function(r){
        var mm = MEMBERS.find(function(x){ return String(x.id) === r.id; });
        if (!mm || typeof memberOn !== 'function' || typeof isAttendanceTarget !== 'function') { if (r._status === 'active' || !r._status) allMembers.push(r); return; }
        var seen = {};
        for (var d = 1; d <= daysInMonth; d++) {
          var iso = year + '-' + String(month).padStart(2,'0') + '-' + String(d).padStart(2,'0');
          if (!isAttendanceTarget(mm, iso)) continue;
          var s = memberOn(mm, iso);
          if (seen[s.ins]) continue;
          seen[s.ins] = 1;
          allMembers.push(Object.assign({}, r, { ins: s.ins, days: s.days || [], medicaid: r.medicaid }));
        }
      });
    }
  } catch(e) {
    alert('멤버 데이터 로드 실패: ' + e.message); return;
  }

  if (!allMembers.length) { alert('Active 멤버 데이터 없음'); return; }

  // 목차 페이지 수에 따라 멤버 페이지 시작점을 정확히 계산하기 위해 미리 산출
  var TOC_ROWS_PER_PAGE = 44; // _attSheetTOC의 ROWS_PER_PAGE와 반드시 일치해야 함

  var insGroups = insFilter === 'ALL' ? ['Anthem_MLTC','CLP','SWH'] : [insFilter];
    // Anthem_MAP은 Anthem_MLTC 버튼으로 함께 처리
  var MONTH_NAMES = ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE',
                     'JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];

  for (var gi = 0; gi < insGroups.length; gi++) {
    var ins = insGroups[gi];
    var members = allMembers.filter(function(m){
      if (ins === 'Anthem_MLTC') return m.ins === 'Anthem_MLTC' || m.ins === 'Anthem_MAP';
      return m.ins === ins;
    });
    // 출석부 순서: 가나다순 (목차와 실제 페이지 순서 일치)
    members.sort(function(a,b){ return (a.kr||'').localeCompare(b.kr||'', 'ko'); });
    var tocMembers = members; // 이제 동일 순서
    if (!members.length) continue;

    if (statusEl) statusEl.textContent = '⏳ ' + _attSheetInsLabel(ins) + ' (' + members.length + '명) 출석부 열기 중...';

    var insLabel = _attSheetInsLabel(ins);

    // 목차 페이지 수 계산 (멤버 페이지 시작점을 정확히 맞추기 위함)
    var tocPageCount = Math.max(1, Math.ceil(members.length / TOC_ROWS_PER_PAGE));

    // 페이지 번호: p.1~N = 목차, 이후 = 멤버 페이지
    var html = '<!DOCTYPE html><html><head><meta charset="utf-8">'
      + '<title>' + insLabel + ' ' + MONTH_NAMES[month-1] + ' ' + year + ' 출석부</title>'
      + _attSheetStyles()
      + '</head><body>';

    // 목차 (p.1 ~ tocPageCount) — startPage 인자는 멤버페이지 시작 오프셋용
    html += _attSheetTOC(tocMembers, ins, year, month, tocPageCount, members);

    // 멤버 페이지 (목차 다음부터)
    for (var mi = 0; mi < members.length; mi++) {
      var attPage = tocPageCount + 1 + mi * 2;
      var trpPage = tocPageCount + 2 + mi * 2;
      html += _attSheetMemberPage(members[mi], year, month, daysInMonth, 'ATTENDANCE', attPage);
      html += _attSheetMemberPage(members[mi], year, month, daysInMonth, 'TRANSPORTATION', trpPage);
    }

    html += '<script>window.onload=function(){window.print();}<\/script></body></html>';

    var w = window.open('', '_blank', 'width=900,height=700');
    if (!w) { alert('팝업 차단을 해제해주세요'); return; }
    w.document.write(html);
    w.document.close();

    // 보험사 간 딜레이
    if (gi < insGroups.length - 1) {
      await new Promise(function(r){ setTimeout(r, 1500); });
    }
  }

  if (statusEl) statusEl.textContent = '✅ 출석부 창 열림 — 인쇄 창에서 PDF로 저장하세요!';
}
