// ═══════════════════════════════════════════════════════════════
// AUTH 날짜 공통 검사 (2026-12-17, QA-005 후속)
//  케어관리(apps/auth.js)와 업무관리 PCSP(apps/pcsp.js)가 같은 규칙을 씀
//  - 달력에 실제로 있는 날짜만 인정 ('YYYY-MM-DD…' 또는 'MM/DD/YYYY'), 아니면 ''
//  - 글자 비교가 아니라 달력 날짜로 비교 ("12/99" 같은 날짜는 유효로 보지 않음)
// ═══════════════════════════════════════════════════════════════
function adcStrictDate(v){
  var s=String(v==null?'':v).trim(),y,mo,d,m;
  if((m=s.match(/^(\d{4})-(\d{2})-(\d{2})/))){y=+m[1];mo=+m[2];d=+m[3];}
  else if((m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))){y=+m[3];mo=+m[1];d=+m[2];}
  else return '';
  var t=new Date(Date.UTC(y,mo-1,d));
  if(t.getUTCFullYear()!==y||t.getUTCMonth()!==mo-1||t.getUTCDate()!==d)return '';
  return t.toISOString().slice(0,10);
}
function adcTodayISO(){return new Date().toLocaleDateString('sv-SE');}
// 시작일·종료일 중 적혀 있는데 날짜로 읽을 수 없는 것이 있으면 true
function adcAuthDatesInvalid(a){
  var bad=function(v){return String(v==null?'':v).trim()!==''&&!adcStrictDate(v);};
  return !!a&&(bad(a.startDate)||bad(a.endDate));
}
// 오늘 유효한 AUTH: 보류·만료·교체 상태가 아니고, 날짜가 올바르며, 시작일 ≤ 오늘 ≤ 종료일 (빈 날짜는 제한 없음)
function adcAuthCurrent(a,today){
  if(!a)return false;today=today||adcTodayISO();
  var st=String(a.status||'').toLowerCase();if(st==='hold'||st==='expired'||st==='replaced')return false;
  if(adcAuthDatesInvalid(a))return false;
  var s=adcStrictDate(a.startDate),e=adcStrictDate(a.endDate);
  if(s&&s>today)return false;if(e&&e<today)return false;return true;
}
