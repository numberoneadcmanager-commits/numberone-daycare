// ═══════════════════════════════════════════════════════════════
// 주간 서비스 기록 · 월간 요약 노트 (2026-12-16)
//  - 들어가는 곳: 업무관리 → 서류 → 멤버 선택 → "📝 서비스 노트"
//                 케어관리 멤버 카드 → "📝 주간·월간 서비스 노트" (operations.html?tab=forms&mid=..&type=ServiceNotes)
//  - 저장: 시트 '주간서비스기록' / '월간요약노트'. ID = 멤버+기간으로 고정 → 같은 멤버·기간은 PC·태블릿 어디서 저장해도 한 줄
//          다른 기기에서 먼저 고쳤으면 서버가 CONFLICT로 막음 (기존 WriteGuard 방식)
//  - 출석: 기간 날짜별 체크 목록. 처음엔 '출결' 시트의 확정 출석(출석·지각) — 직원이 고칠 수 있음.
//          (12/16 v3) 키워드에 출석 요일·날짜가 있으면 키워드가 우선 → AI가 날짜를 돌려주면 체크 목록을 바꿈. 본문·인쇄·저장 모두 이 목록 하나 기준
//          참고: Activity 기록, CenterLight 일일 기록, 배차 기록(등원·하원), 그 달의 주간 기록
//  - (12/16 v4) Activity 기록은 항상 AI에 보내고 노트에 빠짐없이 — 빠진 활동은 화면에 표시
//  - (12/17) 주는 일요일~토요일. 월간 기간 = 그 달 첫 일요일 ~ 다음 달 첫 일요일 전날 (두 달에 걸친 주가 없음, QA-011)
//            출석한 날 센터 기본 서비스(아침·점심 식사, 사회활동, 센터 차량 등원·하원) + 날짜별 예외 체크 (모든 멤버)
//            CenterLight 기록은 직원이 그 멤버 칸에 직접 저장한 값만 사실로 사용 (빈 칸 기본값은 쓰지 않음, QA-008)
//            운동은 기록(Activity·CenterLight)에 있는 날만
//               월간: "주간 기록으로 월간 노트 만들기" 버튼 (키워드 없이 주간 기록 + Activity로 한 달 요약)
//  - AI(Gemini, 서버 serviceNoteAI): 직원 키워드(한국어·영어) + 위 기록으로 자세한 영어 문단. 없는 사실은 만들지 않음
//    (12/16 v2) 근거 있는 추정 문장은 노란 목록 + "확인했습니다" 체크 후 저장 · 같은 기간 다른 멤버와 비슷한 문장 표시
//    이름은 AI에 보내지 않음 — AI는 {NAME}, 화면에서 칸마다 처음 한 번은 전체 이름, 그다음은 "the participant"
//  - 출력: 저장된 내용만 영어 인쇄 창 → 인쇄 또는 PDF 저장
//  - Assessment·Nutrition·PCSP·출석 저장 코드는 건드리지 않음 (읽기만)
// ═══════════════════════════════════════════════════════════════
var SN_SHEETS={weekly:'주간서비스기록',monthly:'월간요약노트'};
var SN_SECTIONS={
  weekly:[
    {key:'services',col:'서비스',ko:'제공한 서비스·활동',en:'Services / Activities Provided'},
    {key:'participation',col:'참여관찰',ko:'참여·관찰사항',en:'Participation & Observations'},
    {key:'followup',col:'후속조치',ko:'필요한 후속 조치',en:'Follow-up Needed'}],
  monthly:[
    {key:'services',col:'서비스',ko:'한 달간 제공한 서비스 요약',en:'Summary of Services Provided'},
    {key:'participation',col:'참여',ko:'참여·사회활동',en:'Participation & Social Engagement'},
    {key:'changes',col:'변화',ko:'건강·기능·행동 변화 (관찰된 것만)',en:'Observed Changes in Health, Function or Behavior'},
    {key:'followup',col:'후속계획',ko:'후속 조치·다음 달 계획',en:'Follow-up / Plan for Next Month'}]
};
var SN_CENTER={name:'Number One Adult Day Care',addr:'161-22 Northern Blvd 1FL, Flushing, NY 11358',phone:'718-799-0248'};
var SN={kind:'',mid:'',period:null,record:null,att:[],attDays:[],attNote:'',acts:[],actMissing:[],refs:[],weekly:[],dirty:false,busy:false,serial:0,listSerial:0,missing:[],inferences:[],similar:[],unsupported:[],aiUsed:false};

// ── 작은 도구 ─────────────────────────────────────────────
function snEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function snPad(n){return String(n).padStart(2,'0');}
function snISO(d){return d.getFullYear()+'-'+snPad(d.getMonth()+1)+'-'+snPad(d.getDate());}
function snDate(iso){var m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?new Date(+m[1],+m[2]-1,+m[3],12):null;}
function snDate10(v){var s=String(v==null?'':v).trim().replace(/^'/,'');var m=s.match(/^(\d{4}-\d{2}-\d{2})/);return m?m[1]:'';}
function snUS(iso){var m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[2]+'/'+m[3]+'/'+m[1]:'';}
function snDow(iso){var d=snDate(iso);return d?['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]:'';}
function snTime(v){var s=String(v==null?'':v).trim().replace(/^'/,'');if(!s)return '';
  if(/^1899-12-(29|30|31)T/.test(s)){var d=new Date(s);return isNaN(d.getTime())?'':snPad(d.getHours())+':'+snPad(d.getMinutes());}
  var m=s.match(/(\d{1,2}):(\d{2})/);return m?snPad(m[1])+':'+m[2]:'';}
function snStamp(v){var s=String(v||'');if(!s)return '';var d=new Date(s);return isNaN(d.getTime())?s:snUS(snISO(d));}
function snHasHangul(s){return /[ㄱ-힝]/.test(String(s||''));}
function snTodayISO(){return snISO(new Date());}
// 주: 일요일 시작 ~ 토요일. 어느 날짜를 골라도 그 주 일요일로 맞춤 (예전 월요일 시작 기록도 그 주 일요일로 읽힘)
function snWeek(iso){var d=snDate(iso)||snDate(snTodayISO());var off=d.getDay();d.setDate(d.getDate()-off);var start=snISO(d);d.setDate(d.getDate()+6);var end=snISO(d);
  return {kind:'weekly',key:start,start:start,end:end,label:snUS(start)+' – '+snUS(end),ko:start.slice(5).replace('-','/')+' ~ '+end.slice(5).replace('-','/')+' 주'};}
function snMonth(ym){var m=String(ym||'').match(/^(\d{4})-(\d{2})$/);if(!m)return null;var y=+m[1],mo=+m[2];if(mo<1||mo>12)return null;
  var names=['January','February','March','April','May','June','July','August','September','October','November','December'];
  var firstSun=function(yy,mm){var d=new Date(yy,mm,1,12);d.setDate(d.getDate()+(7-d.getDay())%7);return d;};
  var st=firstSun(y,mo-1),en=firstSun(mo===12?y+1:y,mo===12?0:mo);en.setDate(en.getDate()-1);
  var start=snISO(st),end=snISO(en);
  return {kind:'monthly',key:m[1]+'-'+m[2],start:start,end:end,label:names[mo-1]+' '+y+' ('+snUS(start)+' – '+snUS(end)+')',
    ko:y+'년 '+mo+'월 ('+start.slice(5).replace('-','/')+'~'+end.slice(5).replace('-','/')+')'};}
function snPeriod(kind,key){return kind==='weekly'?snWeek(key):snMonth(key);}
function snId(kind,mid,period){return (kind==='weekly'?'SNW-':'SNM-')+mid+'-'+period.key;}
function snMember(mid){var all=[].concat(typeof _formsMemberCache!=='undefined'?_formsMemberCache:[],typeof _formsMemberAll!=='undefined'?_formsMemberAll:[]);
  return all.find(function(m){return String(m['ID'])===String(mid);})||null;}
function snTitleCase(v){return String(v||'').trim().toLowerCase().replace(/(^|[\s\-'])([a-z])/g,function(a,b,c){return b+c.toUpperCase();}).replace(/\s+/g,' ');}
// 노트에 쓰는 이름: FirstName LastName (없으면 영문이름)
function snFullName(m){if(!m)return '';var f=String(m['FirstName']||'').trim(),l=String(m['LastName']||'').trim();
  return f&&l?snTitleCase(f)+' '+snTitleCase(l):snTitleCase(m['영문이름']||'');}
function snNameVariants(m){if(!m)return [];return [snFullName(m),m['영문이름'],[m['FirstName'],m['LastName']].filter(Boolean).join(' '),[m['LastName'],m['FirstName']].filter(Boolean).join(' ')]
  .map(function(x){return String(x||'').trim();}).filter(function(x){return x.length>2;}).sort(function(a,b){return b.length-a.length;});}
// AI 글에서 {NAME}: 칸마다 처음 한 번은 전체 이름, 그다음은 "the participant" (문장 처음이면 "The participant")
function snApplyName(text,m){
  var full=snFullName(m),n=0;
  return String(text||'').replace(/\{NAME\}/g,function(match,offset,str){
    n++;if(n===1&&full)return full;
    var before=str.slice(0,offset).replace(/\s+$/,'');var start=!before||/[.!?]$/.test(before);
    return start?'The participant':'the participant';});
}
// AI에 보내기 전: 이 멤버 이름을 {NAME}으로 가림
function snHideName(text,m){var t=String(text||'');snNameVariants(m).forEach(function(v){t=t.replace(new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'{NAME}');});return t;}
// CenterLight 멤버인지: 멤버 시트 '보험사'는 코드('CLP')로 저장됨 — 예전 글자('CenterLight PACE')도 인정
function snIsCL(m){if(!m)return false;var ins=String(m['보험사']||'').trim();return /^clp$/i.test(ins)||/centerlight/i.test(ins+' '+String(m['MLTC']||''));}
function snUser(){return (typeof _currentUser!=='undefined'&&_currentUser&&_currentUser.name)||'';}
function snTitleSaved(){try{return localStorage.getItem('sn_title_'+snUser())||'';}catch(e){return '';}}
function snTitleRemember(t){try{localStorage.setItem('sn_title_'+snUser(),t);}catch(e){}}
function snKeywords(row){try{var k=JSON.parse(String(row&&row['키워드']||'{}'));return k&&typeof k==='object'?k:{};}catch(e){return {};}}
async function snGet(params,what){
  var r=await apiGet(params);
  if(!r||!r.ok||!Array.isArray(r.data))throw new Error((what||params.sheet||'')+' 기록을 불러오지 못했습니다.');
  return r;
}
// 멤버의 노트 기록을 읽고, 저장 충돌 확인용 토큰까지 받아 둠 (다른 기기 저장분 반영)
async function snReadNotes(kind,mid){
  var res=await snGet({action:'readByMember',sheet:SN_SHEETS[kind],memberId:String(mid)},kind==='weekly'?'주간 서비스':'월간 노트');
  var rows=[];WriteGuard.adopt(res,function(){rows=res.data.filter(function(r){return String(r['멤버ID'])===String(mid);});});
  return rows;
}
function snRowPeriodKey(kind,row){return kind==='weekly'?snDate10(row['주시작']):String(row['월']||'').replace(/^'/,'').slice(0,7);}

// ── 멤버 화면의 "서비스 노트" 목록 ─────────────────────────
function snSectionShell(){
  var root=document.getElementById('forms-notes-list');if(!root)return null;return root;
}
async function snRenderMemberSection(mid,name){
  var root=snSectionShell();if(!root)return;
  var serial=++SN.listSerial;
  root.innerHTML='<div class="sn-card">'
    +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">'
    +'<button class="btn-sm" onclick="snOpen(\'weekly\',\''+snEsc(mid)+'\')">+ 주간 기록</button>'
    +'<button class="btn-sm" onclick="snOpen(\'monthly\',\''+snEsc(mid)+'\')">+ 월간 요약</button>'
    +'<label style="font-size:11px;color:#8E8E93;display:flex;align-items:center;gap:4px;margin-left:auto">기간 <input type="month" id="sn-filter" class="fi" style="width:130px;padding:4px 6px;font-size:12px" placeholder="YYYY-MM"></label>'
    +'</div><div id="sn-member-list" style="font-size:12px;color:#8E8E93">⏳ 불러오는 중…</div></div>';
  var filter=(snRenderMemberSection._filter&&snRenderMemberSection._filter.mid===String(mid))?snRenderMemberSection._filter.value:'';
  var fEl=document.getElementById('sn-filter');
  if(fEl){fEl.value=filter;fEl.onchange=function(){snRenderMemberSection._filter={mid:String(mid),value:fEl.value};snRenderMemberSection(mid,name);};}
  var list=document.getElementById('sn-member-list');
  try{
    var w=await snReadNotes('weekly',mid),m=await snReadNotes('monthly',mid);
    if(serial!==SN.listSerial)return;
    var items=[];
    w.forEach(function(r){var p=snWeek(snRowPeriodKey('weekly',r));items.push({kind:'weekly',key:p.key,sort:p.start,ym:[p.start.slice(0,7)],label:'주간 · '+p.ko,row:r});});
    m.forEach(function(r){var p=snMonth(snRowPeriodKey('monthly',r));if(!p)return;items.push({kind:'monthly',key:p.key,sort:p.end,ym:[p.key],label:'월간 · '+p.ko,row:r});});
    if(filter)items=items.filter(function(x){return x.ym.indexOf(filter)>=0;});
    items.sort(function(a,b){return a.sort<b.sort?1:a.sort>b.sort?-1:(a.kind==='monthly'?-1:1);});
    if(!items.length){list.innerHTML='<div style="padding:8px 0">'+(filter?'이 기간에 저장된 노트가 없습니다.':'아직 저장된 서비스 노트가 없습니다.')+'</div>';return;}
    list.innerHTML=items.map(function(x){
      var r=x.row,who=r['수정자']||r['작성자']||'';
      return '<div class="sn-row"><div><b style="color:#1C1C1E">'+(x.kind==='monthly'?'🗓️ ':'📅 ')+snEsc(x.label)+'</b>'
        +'<div>출석 '+snEsc(r['출석일수']||0)+'일 · 마지막 저장 '+snEsc(snStamp(r['수정시각']||r['작성시각']))+(who?' · '+snEsc(who):'')+'</div></div>'
        +'<div style="display:flex;gap:4px"><button class="btn-sm" onclick="snOpen(\''+x.kind+'\',\''+snEsc(mid)+'\',\''+snEsc(x.key)+'\')">열기</button>'
        +'<button class="btn-sm" onclick="snPrintFromList(\''+x.kind+'\',\''+snEsc(mid)+'\',\''+snEsc(x.key)+'\')">🖨️</button></div></div>';
    }).join('');
    SN._listRows={weekly:w,monthly:m,mid:String(mid)};
  }catch(e){if(serial===SN.listSerial&&list)list.innerHTML='<div style="color:#FF3B30">❌ '+snEsc(e.message||e)+'</div>';}
}

// ── 편집 화면 열기 ─────────────────────────────────────────
function snShowEditor(show){
  var ed=document.getElementById('frm-servicenote'),hub=document.getElementById('forms-hub');
  if(ed)ed.style.display=show?'block':'none';if(hub)hub.style.display=show?'none':'block';
  if(show){var hist=document.getElementById('document-history');if(hist)hist.style.display='none';}
}
function snBack(){
  if(SN.busy){alert('저장 중입니다. 잠시 기다려주세요.');return;}
  if(SN.dirty&&!confirm('저장하지 않은 내용이 있습니다. 나가시겠습니까?'))return;
  SN.dirty=false;snShowEditor(false);
  var sd=document.getElementById('forms-selected');if(sd)sd.style.display='block';
  if(SN.mid)snRenderMemberSection(SN.mid);
}
async function snOpen(kind,mid,key){
  if(SN.busy){alert('저장 중입니다. 잠시 기다려주세요.');return;}
  if(SN.dirty&&document.getElementById('frm-servicenote').style.display!=='none'&&!confirm('저장하지 않은 내용이 있습니다. 다른 기간을 여시겠습니까?'))return;
  var period=snPeriod(kind,key||(kind==='weekly'?snTodayISO():snTodayISO().slice(0,7)));
  if(!period){alert('기간을 확인해주세요 (월은 YYYY-MM).');return;}
  var serial=++SN.serial;
  SN.kind=kind;SN.mid=String(mid);SN.period=period;SN.record=null;SN.att=[];SN.refs=[];SN.weekly=[];SN.dirty=false;SN.missing=[];SN.dupWarn=false;SN.inferences=[];SN.similar=[];SN.unsupported=[];SN.aiUsed=false;SN.attDays=[];SN.attNote='';SN.acts=[];SN.actMissing=[];SN.cl={};SN.trp={};SN.ex={};SN.useTransport=true;SN.exOpen=false;
  snShowEditor(true);
  var ed=document.getElementById('frm-servicenote');
  ed.innerHTML='<button class="back-btn" onclick="snBack()">← 목록으로</button><div class="card" style="padding:14px">⏳ '+snEsc(period.ko)+' 기록을 불러오는 중…</div>';
  try{
    var data=await snLoad(kind,mid,period);
    if(serial!==SN.serial)return;
    SN.record=data.record;SN.att=data.att;SN.refs=data.refs;SN.weekly=data.weekly;SN.acts=data.acts||[];SN.dupWarn=data.duplicates>1;
    SN.cl=data.cl||{};SN.trp=data.trp||{};
    SN.attDays=snInitialAttDays();snInitDaily();
    snRenderEditor();
  }catch(e){
    if(serial!==SN.serial)return;
    ed.innerHTML='<button class="back-btn" onclick="snBack()">← 목록으로</button><div class="card" style="padding:14px;color:#FF3B30">❌ '+snEsc(e.message||e)+'<div style="margin-top:8px"><button class="btn-sm" id="sn-retry">다시 불러오기</button></div></div>';
    var b=document.getElementById('sn-retry');if(b)b.onclick=function(){snOpen(kind,mid,period.key);};
  }
}
// 기간 자료 모으기: 저장된 기록, 확정 출석, 참고 기록 (Activity · CenterLight), 그 달의 주간 기록
async function snLoad(kind,mid,period){
  var member=snMember(mid),id=snId(kind,mid,period);
  var notes=await snReadNotes(kind,mid);
  var found=notes.filter(function(r){return String(r['ID'])===id||(kind==='weekly'&&snWeek(snRowPeriodKey('weekly',r)).key===period.key);});
  var out={record:found[0]||null,att:[],refs:[],weekly:[],acts:[],cl:{},trp:{},duplicates:found.length};
  var att=await snGet({action:'readByRange',sheet:'출결',from:period.start,to:period.end},'출석');
  att.data.forEach(function(r){
    if(String(r['멤버ID'])!==String(mid))return;
    var st=String(r['상태']||'').trim(),iso=snDate10(r['날짜']);
    if(!iso||(st!=='in'&&st!=='late'))return;
    out.att.push({iso:iso,status:st,timeIn:snTime(r['Sign-in']),timeOut:snTime(r['Sign-out']),noAM:String(r['오전차량미이용']||'')==='Y',noPM:String(r['오후차량미이용']||'')==='Y'});
  });
  // 같은 날 두 줄이 있어도 한 번만 셈
  var seen={};out.att=out.att.filter(function(a){if(seen[a.iso])return false;seen[a.iso]=1;return true;}).sort(function(a,b){return a.iso<b.iso?-1:1;});
  var attSet={};out.att.forEach(function(a){attSet[a.iso]=1;});
  try{
    var act=await snGet({action:'readByRange',sheet:'activity',from:period.start,to:period.end},'Activity');
    act.data.forEach(function(r){if(String(r['멤버ID'])!==String(mid))return;var iso=snDate10(r['날짜']);if(!iso)return;
      var parts=[r['활동명'],r['카테고리']?'('+r['카테고리']+')':'',r['참여도']?'participation: '+r['참여도']:'',r['메모']].map(function(x){return String(x||'').trim();}).filter(Boolean);
      if(parts.length)out.refs.push({iso:iso,src:'Activity',text:parts.join(' · ')});
      var nm=String(r['활동명']||'').trim();if(nm)out.acts.push({iso:iso,name:nm,cat:String(r['카테고리']||'').trim(),part:String(r['참여도']||'').trim(),memo:String(r['메모']||'').trim()});});
    out.acts.sort(function(a,b){return a.iso<b.iso?-1:a.iso>b.iso?1:0;});
  }catch(e){out.refs.push({iso:'',src:'안내',text:'Activity 기록을 불러오지 못했습니다: '+(e.message||e)});}
  if(snIsCL(member)){
    try{
      var st=await snGet({action:'read',sheet:'settings'},'CenterLight');
      var acts=[];st.data.forEach(function(r){if(String(r['Key']||'')==='cl_activities'){try{acts=JSON.parse(r['Value'])||[];}catch(e){}}});
      var actEn=function(ko){var a=(acts||[]).find(function(x){return x&&x.ko===ko;});return a&&a.en?a.en:ko;};
      st.data.forEach(function(r){
        var k=String(r['Key']||''),iso=k.indexOf('cl_day_')===0?k.slice(7):'';
        if(!iso||iso<period.start||iso>period.end)return;
        var day={};try{day=JSON.parse(r['Value'])||{};}catch(e){return;}
        if(!attSet[iso]&&!(day.rows||{})[String(mid)])return;
        var d=(day.rows||{})[String(mid)]||{},has=function(v){return v!=null&&String(v).trim()!=='';};
        // 직원이 이 멤버 칸에 직접 저장한 값만 사실로 (빈 칸은 미확인 → 보내지 않음)
        //  12/17 새 양식 값: 식사 도움(mealHelp)·개인 위생(care)·사회활동 Active/Passive(socLevel)·활동 B(act2). 예전 날짜의 social(Yes/No)도 그대로 읽음
        var parts=[];if(has(d.meals))parts.push('Meals: '+d.meals);if(has(d.mealHelp))parts.push('Assistance with meals: '+d.mealHelp);if(has(d.care))parts.push('Personal care provided: '+d.care);
        if(has(d.socLevel))parts.push('Socialization level: '+d.socLevel);else if(has(d.social))parts.push('Socialization: '+d.social);if(has(d.exercise))parts.push('Exercise: '+d.exercise);
        [d.act,d.act2].forEach(function(a){if(has(a))parts.push('Activity: '+actEn(a));});if(has(d.notes))parts.push('Notes: '+d.notes);
        if(parts.length)out.refs.push({iso:iso,src:'CenterLight',text:parts.join(' · ')});
        out.cl[iso]={meals:has(d.meals)?String(d.meals):'',social:has(d.socLevel)?'Yes':(has(d.social)?String(d.social):'')};
        // 그날 센터 전체 활동은 개인 참여가 확인되지 않음 → 화면 참고만, AI에는 보내지 않음
        [['act','act'],['act2','act2']].forEach(function(k){if(!has(d[k[0]])&&has(day[k[1]]))out.refs.push({iso:iso,src:'CenterLight',text:'센터 활동: '+actEn(day[k[1]])+' (개인 참여 미확인)',ai:false});});
      });
    }catch(e){out.refs.push({iso:'',src:'안내',text:'CenterLight 일일 기록을 불러오지 못했습니다: '+(e.message||e)});}
  }
  try{
    var trp=await snGet({action:'readByRange',sheet:'transportation',from:period.start,to:period.end},'배차');
    var byDay={};trp.data.forEach(function(r){if(String(r['그룹']||'')==='캔슬')return;var iso=snDate10(r['날짜']);if(!iso)return;
      var dir=String(r['방향']||''),k=dir==='등원'?'am':dir==='하원'?'pm':'';if(!k)return;
      out.trp[iso]=out.trp[iso]||{};out.trp[iso][k+'Ran']=1;   // 그날 그 방향 운행이 있었음
      var ids=String(r['멤버ID목록']==null?'':r['멤버ID목록']).replace(/^'/,'').split(',').map(function(x){return x.trim();});
      if(ids.indexOf(String(mid))<0)return;out.trp[iso][k]=1;byDay[iso]=byDay[iso]||{};byDay[iso][k]=1;});
    Object.keys(byDay).forEach(function(iso){var t=byDay[iso];
      out.refs.push({iso:iso,src:'차량',ai:false,text:t.am&&t.pm?'Transportation to and from the center':t.am?'Transportation to the center (morning)':'Transportation home (afternoon)'});});
  }catch(e){out.refs.push({iso:'',src:'안내',text:'배차 기록을 불러오지 못했습니다: '+(e.message||e)});}
  out.refs.sort(function(a,b){return a.iso<b.iso?-1:a.iso>b.iso?1:0;});
  if(kind==='monthly'){
    var w=await snReadNotes('weekly',mid);
    out.weekly=w.filter(function(r){var p=snWeek(snRowPeriodKey('weekly',r));return p.start>=period.start&&p.start<=period.end;})
      .sort(function(a,b){return snRowPeriodKey('weekly',a)<snRowPeriodKey('weekly',b)?-1:1;});
  }
  return out;
}

// ── 편집 화면 ─────────────────────────────────────────────
function snRenderEditor(){
  var kind=SN.kind,p=SN.period,r=SN.record,m=snMember(SN.mid),kw=snKeywords(r),secs=SN_SECTIONS[kind];
  var name=m?(m['한글이름']||'')+' '+(m['영문이름']?'('+m['영문이름']+')':''):SN.mid;
  var h='<button class="back-btn" onclick="snBack()">← 목록으로</button>'
    +'<div class="card" style="padding:14px">'
    +'<div style="font-size:15px;font-weight:700;margin-bottom:2px">'+(kind==='weekly'?'📅 주간 서비스 기록':'🗓️ 월간 요약 노트')+'</div>'
    +'<div style="font-size:13px;color:#3C3C43;margin-bottom:10px">'+snEsc(name)+'</div>'
    +'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px">'
    +(kind==='weekly'
      ?'<label class="fl" style="margin:0">대상 주 (아무 날이나 고르면 그 주 월~일)</label><input type="date" id="sn-period" class="fi" style="width:160px" value="'+p.start+'">'
      :'<label class="fl" style="margin:0">대상 월</label><input type="month" id="sn-period" class="fi" style="width:160px" value="'+p.key+'" placeholder="YYYY-MM">')
    +'<button class="btn-sm" onclick="snChangePeriod()">이 기간 열기</button></div>'
    +'<div style="font-size:12px;color:#5856D6;font-weight:700;margin-bottom:4px">'+snEsc(p.ko)+' · '+snEsc(p.label)+'</div>'
    +'<div id="sn-status" style="font-size:12px;color:#8E8E93;margin-bottom:6px">'+snStatusText()+'</div>'
    +(SN.dupWarn?'<div style="color:#FF3B30;font-size:12px">⚠️ 같은 기간 기록이 시트에 두 줄 이상 있습니다. 관리자에게 알려주세요.</div>':'')
    +'</div>';
  // 출석 (체크 목록)
  h+='<div class="card" style="padding:12px" id="sn-att-card">'+snAttCardHTML()+'</div>';
  // 그 달의 주간 기록 (월간)
  if(kind==='monthly'){
    h+='<div class="card" style="padding:12px"><div style="font-weight:700;font-size:13px;margin-bottom:6px">📅 이 달의 주간 기록 '+SN.weekly.length+'건</div>'
      +(SN.weekly.length?SN.weekly.map(function(w){var wp=snWeek(snRowPeriodKey('weekly',w));
        return '<div class="sn-ref"><b>'+snEsc(wp.ko)+'</b> <button class="btn-sm" style="padding:2px 6px;font-size:10px" onclick="snOpen(\'weekly\',\''+snEsc(SN.mid)+'\',\''+wp.key+'\')">열기</button>'
          +SN_SECTIONS.weekly.map(function(s){return w[s.col]?'<div><span style="color:#8E8E93">'+snEsc(s.en)+':</span> '+snEsc(w[s.col])+'</div>':'';}).join('')+'</div>';}).join('')
        :'<div style="font-size:12px;color:#8E8E93">이 달에 저장된 주간 기록이 없습니다. 월간 노트는 그대로 쓸 수 있습니다.</div>')
      +'</div>';
  }
  // 참고 기록
  var refs=SN.refs.filter(function(x){return x.src!=='안내';}),notes=SN.refs.filter(function(x){return x.src==='안내';});
  h+='<div class="card" style="padding:12px"><div style="font-weight:700;font-size:13px;margin-bottom:6px">📋 참고 기록 '+refs.length+'건 <span style="font-weight:400;color:#8E8E93;font-size:11px">(Activity'+(snIsCL(snMember(SN.mid))?' · CenterLight 일일 기록':'')+')</span></div>'
    +(refs.length?refs.map(function(x){return '<div class="sn-ref">'+snEsc(snUS(x.iso))+' · <span style="color:#8E8E93">'+snEsc(x.src)+'</span> · '+snEsc(x.text)+'</div>';}).join(''):'<div style="font-size:12px;color:#8E8E93">이 기간의 참고 기록이 없습니다.</div>')
    +notes.map(function(x){return '<div style="font-size:11px;color:#FF9500">'+snEsc(x.text)+'</div>';}).join('')
    +'</div>';
  // 입력
  h+='<div class="card" style="padding:12px"><div style="font-weight:700;font-size:13px;margin-bottom:4px">✍️ 노트 작성</div>'
    +'<div style="font-size:11px;color:#8E8E93;margin-bottom:8px">키워드는 한국어나 영어로 적고 "영어 노트 자세히 쓰기"를 누르세요. AI가 키워드와 위 기록을 엮어 칸마다 문단으로 씁니다. 기록에 없는 사실은 만들지 않고, 키워드에서 추정한 문장은 노란 목록으로 따로 보여 줍니다. 저장·인쇄되는 것은 영어 칸이며 직접 고칠 수 있습니다.</div>';
  secs.forEach(function(s){
    h+='<div class="fg" style="margin-bottom:10px"><div class="fl">'+snEsc(s.ko)+' <span style="color:#8E8E93;font-weight:400">· '+snEsc(s.en)+'</span></div>'
      +'<textarea class="fta" id="sn-kw-'+s.key+'" rows="2" placeholder="키워드 (한국어 또는 영어) 예: 미술, 노래교실, 혈압 체크" oninput="snDirty()">'+snEsc(kw[s.key]||'')+'</textarea>'
      +'<textarea class="fta" id="sn-en-'+s.key+'" rows="6" placeholder="English — 저장·인쇄되는 문장" oninput="snDirty()" style="margin-top:4px;background:#F7F8FF;border-color:#C9CCF5">'+snEsc(r?r[s.col]:'')+'</textarea></div>';
  });
  h+='<label style="font-size:12px;display:flex;align-items:center;gap:6px;margin-bottom:8px"><input type="checkbox" id="sn-use-records" checked> 출석·차량·CenterLight 기록'+(kind==='monthly'?'·주간 기록':'')+'도 AI가 참고 <span style="color:#8E8E93">(Activity 기록은 항상 반영)</span></label>'
    +(kind==='monthly'?snMonthlyButtonHTML():'')
    +'<button class="btn-full" id="sn-ai-btn" style="background:#EEF0FF;color:#3634A3;font-weight:700;padding:12px;border-radius:12px;border:none;cursor:pointer" onclick="snGenerate()">'+SN_AI_LABEL+'</button>'
    +'<div id="sn-missing" style="font-size:12px;color:#FF9500;margin-top:6px">'+snMissingHTML()+'</div>'
    +'<div id="sn-ai-review">'+snReviewHTML()+'</div>'
    +'</div>';
  // 서명 (이름·직책·날짜)
  var author=r?(r['작성자']||''):snUser();
  h+='<div class="card" style="padding:12px"><div style="font-weight:700;font-size:13px;margin-bottom:6px">🖊️ 작성자</div>'
    +'<div class="frow"><div><div class="fl">이름</div><input class="fi" id="sn-author" value="'+snEsc(author)+'" disabled></div>'
    +'<div><div class="fl">직책 (영어)</div><input class="fi" id="sn-title" value="'+snEsc(r?(r['직책']||''):snTitleSaved())+'" placeholder="e.g. Program Director" oninput="snDirty()"></div></div>'
    +'<div style="font-size:11px;color:#8E8E93;margin-top:4px">인쇄본의 서명·날짜 칸은 비워서 나옵니다. 서명할 때 손으로 적어 주세요. 앱(시트)에는 작성·수정 날짜가 자동으로 남습니다. '+(r&&r['작성자']&&r['작성자']!==snUser()?'수정하면 수정자로 '+snEsc(snUser())+'이(가) 기록됩니다.':'')+'</div>'
    +'</div>'
    +'<button class="btn-full btn-primary" id="sn-save-btn" style="padding:14px;font-size:14px" onclick="snSave()">💾 저장</button>'
    +'<button class="btn-full" style="background:#F2F2F7;color:#1C1C1E;font-weight:700;padding:13px;border-radius:12px;border:none;cursor:pointer;font-size:14px;margin-top:8px" onclick="snPrintCurrent()">🖨️ 인쇄 / PDF 저장 (저장된 내용)</button>';
  document.getElementById('frm-servicenote').innerHTML=h;
}
function snSavedAttDays(r){return String(r&&r['출석일']||'').replace(/'/g,'').split(',').map(function(x){return x.trim();}).filter(function(x){return /^\d{4}-\d{2}-\d{2}$/.test(x);});}
function snAppAttDays(){return SN.att.map(function(a){return a.iso;});}
function snPeriodDays(){var out=[],d=snDate(SN.period.start),end=SN.period.end;while(d&&snISO(d)<=end){out.push(snISO(d));d.setDate(d.getDate()+1);}return out;}
// 처음 출석일: 저장된 기록 → (월간) 그 달 주간 기록 → 앱 확정 출석
function snInitialAttDays(){
  if(SN.record){var sv=snSavedAttDays(SN.record),days=snPeriodDays(),inP=sv.filter(function(x){return days.indexOf(x)>=0;});
    if(inP.length!==sv.length)SN.attNote='기간이 주 단위(일~토)로 바뀌어, 저장된 출석일 중 기간 밖 '+(sv.length-inP.length)+'일('+sv.filter(function(x){return days.indexOf(x)<0;}).map(function(x){return x.slice(5).replace('-','/');}).join(', ')+')을 뺐습니다. 다시 저장하면 반영됩니다.';
    return inP;}
  var app=snAppAttDays();
  if(SN.kind==='monthly'&&SN.weekly.length){
    var covered={},chosen={};
    SN.weekly.forEach(function(w){var wp=snWeek(snRowPeriodKey('weekly',w)),days=snSavedAttDays(w);
      var d=snDate(wp.start);while(snISO(d)<=wp.end){covered[snISO(d)]=1;d.setDate(d.getDate()+1);}days.forEach(function(x){chosen[x]=1;});});
    var res=snPeriodDays().filter(function(iso){return covered[iso]?!!chosen[iso]:app.indexOf(iso)>=0;});
    if(res.join(',')!==app.join(','))SN.attNote='이 달 주간 기록의 출석일을 반영했습니다 (앱 기록 '+app.length+'일 → '+res.length+'일).';
    return res;
  }
  return app;
}
function snAttCardHTML(){
  var app=snAppAttDays(),sel=SN.attDays,byIso={};SN.att.forEach(function(a){byIso[a.iso]=a;});
  var same=sel.join(',')===app.join(',');
  var h='<div style="font-weight:700;font-size:13px;margin-bottom:4px">✅ 출석일 '+sel.length+'일 <span style="font-weight:400;color:#8E8E93;font-size:11px">(앱 확정 출석 '+app.length+'일'+(same?'':' · 직원 수정')+' — 체크로 고칠 수 있음)</span></div>'
    +'<div style="font-size:11px;color:#8E8E93;margin-bottom:6px">노트 문장·인쇄본·저장 모두 이 출석일 기준입니다. 키워드에 출석 요일·날짜를 적으면 AI가 그에 맞춰 바꿉니다.</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:4px">'
    +snPeriodDays().map(function(iso){var a=byIso[iso],on=sel.indexOf(iso)>=0;
      return '<label style="display:flex;align-items:center;gap:3px;font-size:11px;padding:3px 6px;border-radius:7px;border:1px solid '+(on?'#34C759':'#E5E5EA')+';background:'+(on?'#EAF8EE':'#fff')+'">'
        +'<input type="checkbox" class="sn-att-day" data-iso="'+iso+'"'+(on?' checked':'')+' onchange="snAttToggle(this)">'+snEsc(snDow(iso)+' '+iso.slice(5).replace('-','/'))
        +(a?' <span style="color:#34C759" title="앱 확정 출석'+(a.timeIn||a.timeOut?' '+(a.timeIn||'?')+'–'+(a.timeOut||'?'):'')+'">앱✓'+(a.status==='late'?'(지각)':'')+'</span>':'')+'</label>';}).join('')
    +'</div>'
    +(SN.attNote?'<div style="font-size:12px;margin-top:6px;color:'+(/정할 수 없|직접 체크/.test(SN.attNote)?'#FF3B30':'#3634A3')+'">'+snEsc(SN.attNote)+'</div>':'')
    +(SN.record&&snSavedAttDays(SN.record).join(',')!==app.join(',')?'<div style="font-size:11px;color:#8E8E93;margin-top:4px">저장된 출석일('+snSavedAttDays(SN.record).length+'일)이 앱 기록('+app.length+'일)과 다릅니다'+(SN.record['출석근거']?' · 근거: '+snEsc(SN.record['출석근거']):'')+'.</div>':'');
  return h+snDailyHTML();
}
// ── 출석한 날 센터 기본 서비스 + 예외 (모든 멤버) ─────────────
// 기본: 아침·점심 식사, 사회활동, 센터 차량 등원·하원. 예외: 날짜별 체크 (b 아침, l 점심, am 등원 차량, pm 하원 차량)
var SN_EX_KEYS=[['b','아침 안 드심'],['l','점심 안 드심'],['am','등원 차량 안 탐'],['pm','하원 차량 안 탐']];
function snInitDaily(){
  var kd=SN.record?(snKeywords(SN.record)._daily||null):null;
  SN.useTransport=!(kd&&kd.noTransport);SN.ex={};SN.exOpen=false;
  if(kd&&kd.ex){Object.keys(kd.ex).forEach(function(iso){SN.ex[iso]=Object.assign({},kd.ex[iso]);});return;}
  // 새 노트: 이미 있는 기록으로 예외 미리 체크 (출결 차량미이용, CenterLight 식사 값, 그날 운행했는데 이 멤버가 없는 방향)
  var byIso={};SN.att.forEach(function(a){byIso[a.iso]=a;});
  SN.attDays.forEach(function(iso){var e={},a=byIso[iso],c=(SN.cl||{})[iso],t=(SN.trp||{})[iso];
    if(a&&a.noAM)e.am=1;if(a&&a.noPM)e.pm=1;
    if(c&&c.meals){var mm=c.meals.toLowerCase();if(mm==='no meals'||mm==='none'){e.b=1;e.l=1;}else if(mm==='breakfast only')e.l=1;else if(mm==='lunch only')e.b=1;}
    if(t&&t.amRan&&!t.am)e.am=1;if(t&&t.pmRan&&!t.pm)e.pm=1;
    if(Object.keys(e).length)SN.ex[iso]=e;});
}
function snExCount(){var n=0;SN.attDays.forEach(function(iso){var e=SN.ex[iso];if(e)SN_EX_KEYS.forEach(function(k){if(e[k[0]]&&(SN.useTransport||(k[0]!=='am'&&k[0]!=='pm')))n++;});});return n;}
function snDailyHTML(){
  var h='<details id="sn-daily" style="margin-top:10px;border-top:1px solid #F2F2F7;padding-top:8px"'+(SN.exOpen?' open':'')+' ontoggle="SN.exOpen=this.open">'
    +'<summary style="cursor:pointer;font-size:12px;font-weight:700">🍽️🚐 식사·차량 예외 '+snExCount()+'건 <span style="font-weight:400;color:#8E8E93">— 출석한 날 기본: 아침·점심 식사, 사회활동'+(SN.useTransport?', 센터 차량 등원·하원':'')+'</span></summary>'
    +'<label style="display:flex;align-items:center;gap:6px;font-size:12px;margin:8px 0"><input type="checkbox" id="sn-use-transport"'+(SN.useTransport?' checked':'')+' onchange="snSetTransport(this.checked)"> 센터 차량 이용 <span style="color:#8E8E93">(끄면 이 기간 차량 기본값을 쓰지 않음 — 가족이 모셔 오는 분 등)</span></label>';
  if(!SN.attDays.length)return h+'<div style="font-size:12px;color:#8E8E93">출석일이 없습니다.</div></details>';
  h+='<div style="font-size:11px;color:#8E8E93;margin-bottom:4px">기본과 다른 날만 체크하세요. 운동은 Activity·CenterLight에 기록된 날만 씁니다.</div>';
  SN.attDays.forEach(function(iso){var e=SN.ex[iso]||{};
    h+='<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:11px;padding:3px 0;border-top:1px dashed #F2F2F7"><b style="min-width:72px">'+snEsc(snDow(iso)+' '+iso.slice(5).replace('-','/'))+'</b>'
      +SN_EX_KEYS.filter(function(k){return SN.useTransport||(k[0]!=='am'&&k[0]!=='pm');}).map(function(k){return '<label style="display:flex;align-items:center;gap:2px"><input type="checkbox" class="sn-ex" data-iso="'+iso+'" data-k="'+k[0]+'"'+(e[k[0]]?' checked':'')+' onchange="snExToggle(this)">'+k[1]+'</label>';}).join('')+'</div>';});
  return h+'</details>';
}
function snExToggle(el){var iso=el.getAttribute('data-iso'),k=el.getAttribute('data-k');SN.ex[iso]=SN.ex[iso]||{};if(el.checked)SN.ex[iso][k]=1;else delete SN.ex[iso][k];
  if(!Object.keys(SN.ex[iso]).length)delete SN.ex[iso];SN.dirty=true;SN.exOpen=true;snAttRender();}
function snSetTransport(on){SN.useTransport=!!on;SN.dirty=true;SN.exOpen=true;snAttRender();}
// AI에 보낼 날짜별 서비스 (기본 − 예외). 운동은 넣지 않음 (기록된 날은 Activity·CenterLight로 따로 감)
function snDailyLines(){
  return SN.attDays.map(function(iso){var e=SN.ex[iso]||{},c=(SN.cl||{})[iso]||{},items=[];
    var meals=[!e.b?'breakfast':'',!e.l?'lunch':''].filter(Boolean);if(meals.length)items.push(meals.join(' and ')+' served');
    if(String(c.social||'').toLowerCase()!=='no')items.push('socialization');
    if(SN.useTransport){var am=!e.am,pm=!e.pm;if(am&&pm)items.push('transportation to and from the center');else if(am)items.push('transportation to the center');else if(pm)items.push('transportation home');}
    return snDow(iso)+' '+snUS(iso)+': '+(items.join('; ')||'attended');});
}
function snDailyText(){
  var parts=[];if(!SN.useTransport)parts.push('센터 차량 미이용(기간 전체)');
  SN.attDays.forEach(function(iso){var e=SN.ex[iso];if(!e)return;var t=SN_EX_KEYS.filter(function(k){return e[k[0]]&&(SN.useTransport||(k[0]!=='am'&&k[0]!=='pm'));}).map(function(k){return k[1];});
    if(t.length)parts.push(iso.slice(5).replace('-','/')+' '+t.join(', '));});
  return parts.join('; ')||'없음';
}
function snDailyData(){var ex={};SN.attDays.forEach(function(iso){if(SN.ex[iso]&&Object.keys(SN.ex[iso]).length)ex[iso]=SN.ex[iso];});return {noTransport:!SN.useTransport,ex:ex};}
function snAttToggle(el){var iso=el.getAttribute('data-iso');var set={};SN.attDays.forEach(function(x){set[x]=1;});if(el.checked)set[iso]=1;else delete set[iso];
  SN.attDays=Object.keys(set).sort();SN.attNote='';SN.dirty=true;snAttRender();}
function snAttRender(){var c=document.getElementById('sn-att-card');if(c)c.innerHTML=snAttCardHTML();}
function snStatusText(){
  var r=SN.record;if(!r)return '새 기록 — 아직 저장되지 않았습니다.';
  var s='저장된 기록 · 처음 작성 '+snStamp(r['작성시각'])+(r['작성자']?' '+r['작성자']:'');
  if(r['수정시각']&&r['수정시각']!==r['작성시각'])s+=' · 마지막 수정 '+snStamp(r['수정시각'])+(r['수정자']?' '+r['수정자']:'');
  return snEsc(s);
}
var SN_AI_LABEL='✨ 키워드로 영어 노트 자세히 쓰기 (Gemini)';
var SN_MONTHLY_LABEL='📅 주간 기록으로 월간 노트 만들기 (Gemini)';
function snMonthlyButtonHTML(){
  if(!SN.weekly.length&&!SN.acts.length)return '<div style="font-size:12px;color:#8E8E93;margin-bottom:8px">이 달에는 주간 기록과 Activity 기록이 없습니다. 키워드로 작성해 주세요.</div>';
  return '<button class="btn-full" id="sn-month-btn" style="background:#E1F5EE;color:#085041;font-weight:700;padding:12px;border-radius:12px;border:1.5px solid #9FE1CB;cursor:pointer;margin-bottom:8px" onclick="snGenerate(\'monthly-summary\')">'+SN_MONTHLY_LABEL+'</button>'
    +'<div style="font-size:11px;color:#8E8E93;margin:-4px 0 8px">키워드 없이 이 달 주간 기록 '+SN.weekly.length+'건 · Activity '+SN.acts.length+'건 · 출석·차량 기록으로 한 달을 요약합니다. 키워드를 적었다면 키워드가 먼저입니다.</div>';
}
// AI가 넣은 추정 문장(노란 목록 + 확인 체크)과 다른 멤버 노트와 비슷한 문장(주황 목록)
function snReviewHTML(){
  var m=snMember(SN.mid),h='';
  if(SN.inferences.length){
    h+='<div style="background:#FFF9E0;border:1.5px solid #F5D76E;border-radius:10px;padding:10px;margin-top:8px;font-size:12px">'
      +'<div style="font-weight:700;margin-bottom:4px">💡 AI가 추정으로 넣은 문장 '+SN.inferences.length+'개 — 맞지 않으면 영어 칸에서 지우거나 고쳐주세요</div>'
      +SN.inferences.map(function(x){return '<div style="padding:2px 0">• '+snEsc(snShownSentence(x,m))+'</div>';}).join('')
      +'<label style="display:flex;align-items:center;gap:6px;margin-top:6px;font-weight:700"><input type="checkbox" id="sn-infer-ok"> AI 추정 문장을 확인했습니다 (저장하려면 체크)</label></div>';
  }
  if(SN.actMissing.length){
    h+='<div style="background:#FFF1E6;border:1.5px solid #FFB37A;border-radius:10px;padding:10px;margin-top:8px;font-size:12px">'
      +'<div style="font-weight:700;margin-bottom:4px">📋 노트에 빠진 Activity '+SN.actMissing.length+'개 — 서비스 칸에 넣어 주세요</div>'
      +SN.actMissing.map(function(a){return '<div style="padding:2px 0">• '+snEsc(a.name)+' ('+snEsc((a.dates||[]).join(', '))+')</div>';}).join('')+'</div>';
  }
  if(SN.unsupported.length){
    h+='<div style="background:#FFF1E6;border:1.5px solid #FFB37A;border-radius:10px;padding:10px;margin-top:8px;font-size:12px">'
      +'<div style="font-weight:700;margin-bottom:4px">⚠️ 키워드·기록에 없는 표현 '+SN.unsupported.length+'곳 — 사실이 아니면 영어 칸에서 지워 주세요</div>'
      +SN.unsupported.map(function(u){return '<div style="padding:2px 0">• <b>'+snEsc((u.terms||[]).join(', '))+'</b> — '+snEsc(snShownSentence(u.sentence||'',m))+'</div>';}).join('')+'</div>';
  }
  if(SN.similar.length){
    h+='<div style="background:#FFF1E6;border:1.5px solid #FFB37A;border-radius:10px;padding:10px;margin-top:8px;font-size:12px">'
      +'<div style="font-weight:700;margin-bottom:4px">⚠️ 같은 기간 다른 멤버 노트와 비슷한 문장 '+SN.similar.length+'개 — 표현을 바꿔 주세요 (저장은 됩니다)</div>'
      +SN.similar.map(function(x){return '<div style="padding:2px 0">• '+snEsc(snApplyName(x,m))+'</div>';}).join('')+'</div>';
  }
  return h;
}
// AI 문장({NAME})을 영어 칸에 실제로 들어간 모양으로 (전체 이름 또는 the participant)
function snShownSentence(x,m){
  var full=snFullName(m),texts=SN_SECTIONS[SN.kind].map(function(s){return (document.getElementById('sn-en-'+s.key)||{}).value||'';}).join('\n');
  var c=[full?x.replace(/\{NAME\}/g,full):'',x.replace(/^\{NAME\}/,'The participant').replace(/\{NAME\}/g,'the participant')].filter(Boolean);
  for(var i=0;i<c.length;i++)if(texts.indexOf(c[i])>=0)return c[i];
  return c[c.length-1];
}
function snMissingHTML(){return SN.missing&&SN.missing.length?'💡 기록에 없는 항목 (필요하면 키워드로 추가): '+snEsc(SN.missing.join(', ')):'';}
function snDirty(){SN.dirty=true;}
function snChangePeriod(){
  var v=(document.getElementById('sn-period')||{}).value||'';
  if(SN.kind==='monthly'&&!snMonth(v)){alert('월을 YYYY-MM 형식으로 입력해주세요.');return;}
  if(SN.kind==='weekly'&&!snDate(v)){alert('날짜를 골라주세요.');return;}
  snOpen(SN.kind,SN.mid,SN.kind==='weekly'?snWeek(v).key:v);
}
function snCollect(){
  var out={kw:{},en:{}};SN_SECTIONS[SN.kind].forEach(function(s){
    out.kw[s.key]=((document.getElementById('sn-kw-'+s.key)||{}).value||'').trim();
    out.en[s.key]=((document.getElementById('sn-en-'+s.key)||{}).value||'').trim();});
  out.title=((document.getElementById('sn-title')||{}).value||'').trim();return out;
}

// ── AI: 키워드 → 영어 ──────────────────────────────────────
async function snGenerate(mode){
  if(SN.busy)return;var c=snCollect(),secs=SN_SECTIONS[SN.kind],monthlySummary=mode==='monthly-summary'&&SN.kind==='monthly';
  var useRec=monthlySummary||(document.getElementById('sn-use-records')||{}).checked!==false;
  var hasKw=secs.some(function(s){return c.kw[s.key];});
  if(monthlySummary&&!SN.weekly.length&&!SN.acts.length){alert('이 달에는 주간 기록과 Activity 기록이 없습니다. 키워드로 작성해 주세요.');return;}
  if(!hasKw&&!SN.acts.length&&!(useRec&&(SN.refs.length||SN.weekly.length))){alert('키워드를 먼저 적어주세요.');return;}
  if(secs.some(function(s){return c.en[s.key];})&&!confirm('이미 적힌 영어 문장을 AI 결과로 바꿉니다. 계속할까요?\n(키워드가 비어 있는 칸도 AI가 기록을 보고 채우거나 비웁니다)'))return;
  var btn=document.getElementById(monthlySummary?'sn-month-btn':'sn-ai-btn'),label=monthlySummary?SN_MONTHLY_LABEL:SN_AI_LABEL;SN.busy=true;if(btn){btn.disabled=true;btn.textContent='⏳ 영어 노트 쓰는 중… (최대 30초)';}
  var m=snMember(SN.mid);
  try{
    var body={action:'serviceNoteAI',kind:SN.kind,period:SN.period.label,periodKey:SN.period.key,memberId:SN.mid,gender:m?String(m['성별']||''):'',keywords:c.kw,
      periodStart:SN.period.start,periodEnd:SN.period.end,
      attendance:{dates:SN.attDays.map(function(iso){return snDow(iso)+' '+snUS(iso);}),count:SN.attDays.length},
      activities:SN.acts.map(function(a){return {date:snUS(a.iso),name:a.name,category:a.cat,participation:a.part,memo:a.memo};}),
      daily:snDailyLines(),
      records:useRec?SN.refs.filter(function(x){return x.src!=='안내'&&x.src!=='Activity'&&x.ai!==false;}).map(function(x){return snUS(x.iso)+' ['+x.src+'] '+x.text;}):[],
      weekly:useRec&&SN.kind==='monthly'?SN.weekly.map(function(w){var wp=snWeek(snRowPeriodKey('weekly',w));return 'Week '+wp.label+'\n'+SN_SECTIONS.weekly.map(function(s){return s.en+': '+snHideName(w[s.col]||'',m);}).join('\n');}):[]};
    var res=await apiCall(body),d=res&&res.data;
    if(!d||!d.success)throw new Error('AI 결과를 받지 못했습니다.');
    secs.forEach(function(s){var el=document.getElementById('sn-en-'+s.key);if(el)el.value=snApplyName(String(d[s.key]||''),m);});
    SN.missing=Array.isArray(d.missing)?d.missing:[];var mEl=document.getElementById('sn-missing');if(mEl)mEl.innerHTML=snMissingHTML();
    SN.inferences=Array.isArray(d.inferences)?d.inferences:[];SN.similar=Array.isArray(d.similar)?d.similar:[];SN.unsupported=Array.isArray(d.unsupported)?d.unsupported:[];SN.actMissing=Array.isArray(d.activity_missing)?d.activity_missing:[];SN.aiUsed=true;
    if(d.attendance_mentioned){
      var days=snPeriodDays(),nd=(Array.isArray(d.attendance_dates)?d.attendance_dates:[]).filter(function(x){return days.indexOf(x)>=0;}).sort();
      if(nd.length){var before=SN.attDays.length;SN.attDays=nd;SN.attNote='키워드에 맞춰 출석일을 바꿨습니다 ('+before+'일 → '+nd.length+'일, 앱 기록 '+snAppAttDays().length+'일). 맞는지 확인해 주세요.';}
      else SN.attNote='키워드에 출석 이야기가 있지만 날짜를 정할 수 없습니다. 아래 출석일을 직접 체크해 주세요.';
      snAttRender();
    }
    var rEl=document.getElementById('sn-ai-review');if(rEl)rEl.innerHTML=snReviewHTML();
    SN.dirty=true;
  }catch(e){alert('❌ 영어 문장을 만들지 못했습니다.\n'+(e.message||e)+'\n\n영어 칸에 직접 적어도 저장할 수 있습니다.');}
  finally{SN.busy=false;if(btn){btn.disabled=false;btn.textContent=label;}}
}

// ── 저장 ──────────────────────────────────────────────────
async function snSave(){
  if(SN.busy)return;var c=snCollect(),secs=SN_SECTIONS[SN.kind],kind=SN.kind,p=SN.period;
  if(!secs.some(function(s){return c.en[s.key];})){alert('영어 칸이 모두 비어 있습니다. 키워드로 문장을 만들거나 직접 적어주세요.');return;}
  if(!c.title){alert('직책을 적어주세요 (예: Program Director).');var t=document.getElementById('sn-title');if(t)t.focus();return;}
  var korean=secs.filter(function(s){return snHasHangul(c.en[s.key]);}).map(function(s){return s.ko;});
  if(korean.length&&!confirm('영어 칸에 한글이 있습니다: '+korean.join(', ')+'\n인쇄본은 영어여야 합니다. 그대로 저장할까요?'))return;
  var user=snUser();if(!user){alert('로그인 정보를 확인할 수 없습니다. 다시 로그인해주세요.');return;}
  if(!SN.attDays.length&&!confirm('출석일이 0일입니다. 그대로 저장할까요?\n출석일은 위 체크 목록에서 고칠 수 있습니다.'))return;
  if(SN.inferences.length&&!((document.getElementById('sn-infer-ok')||{}).checked)){alert('AI가 추정으로 넣은 문장을 확인하고 "확인했습니다"에 체크해주세요.\n맞지 않는 문장은 영어 칸에서 지우거나 고친 뒤 체크하면 됩니다.');var ck=document.getElementById('sn-infer-ok');if(ck&&ck.scrollIntoView)ck.scrollIntoView({block:'center'});return;}
  var m=snMember(SN.mid),id=SN.record?String(SN.record['ID']):snId(kind,SN.mid,p),now=new Date().toISOString();
  var kwSave=Object.assign({},c.kw,{_daily:snDailyData()});
  var data={'ID':id,'멤버ID':SN.mid,'한글이름':m?(m['한글이름']||''):'',
    '출석일':SN.attDays.join(', '),'출석일수':SN.attDays.length,'출석근거':SN.attDays.join(',')===snAppAttDays().join(',')?'앱 확정':'직원 수정',
    '키워드':JSON.stringify(kwSave),'예외':snDailyText(),'직책':c.title,'수정자':user,'수정시각':now};
  if(kind==='weekly'){data['주시작']=p.start;data['주끝']=p.end;}else{data['월']=p.key;data['주간기록수']=SN.weekly.length;}
  secs.forEach(function(s){data[s.col]=c.en[s.key];});
  // 처음 저장할 때만 작성자·작성시각을 넣음 (다시 저장해도 처음 작성 기록은 그대로)
  if(!SN.record){data['작성자']=user;data['작성시각']=now;}
  // AI로 쓴 경우만 기록 (AI를 쓰지 않고 고쳐 저장하면 예전 기록 그대로)
  if(SN.aiUsed)data['AI확인']='Gemini draft from staff keywords/records'+(SN.inferences.length?' · '+SN.inferences.length+' inferred sentence(s) reviewed by '+user:'')+' · '+now.slice(0,10);
  var btn=document.getElementById('sn-save-btn');SN.busy=true;if(btn){btn.disabled=true;btn.textContent='⏳ 저장 중…';}
  try{
    var res=await apiCall({action:'upsert',sheet:SN_SHEETS[kind],key:'ID',value:id,data:data});
    if(!res||!res.data||!res.data.success)throw new Error('서버에서 저장 완료를 확인하지 못했습니다.');
    snTitleRemember(c.title);
    // 저장 확인: 서버에서 다시 읽어 같은 기간이 한 줄인지 확인
    var rows=await snReadNotes(kind,SN.mid),same=rows.filter(function(r){return String(r['ID'])===id;});
    if(!same.length)throw new Error('저장 후 다시 읽었지만 기록이 보이지 않습니다. 시트를 확인해주세요.');
    SN.record=same[0];SN.dupWarn=same.length>1;SN.dirty=false;
    var st=document.getElementById('sn-status');if(st)st.innerHTML=snStatusText();
    SN.attNote='';snAttRender();
    alert('✅ 저장했습니다.\n'+(kind==='weekly'?'주간 서비스 기록':'월간 요약 노트')+' · '+p.ko+(same.length>1?'\n⚠️ 같은 기간 기록이 두 줄 이상 있습니다. 관리자에게 알려주세요.':''));
  }catch(e){
    var msg=String(e&&e.message||e);
    alert('❌ 저장하지 못했습니다.\n'+msg+(/CONFLICT/.test(msg)?'\n\n다른 기기에서 먼저 저장했습니다. 지금 쓴 내용을 따로 복사해 두고 "이 기간 열기"로 최신 내용을 불러온 뒤 다시 저장해주세요.':'\n작성한 내용은 화면에 그대로 있습니다.'));
  }finally{SN.busy=false;if(btn){btn.disabled=false;btn.textContent='💾 저장';}}
}

// ── 인쇄 / PDF (영어, 저장된 내용만) ────────────────────────
function snPrintCurrent(){
  if(!SN.record){alert('먼저 저장해주세요. 인쇄는 저장된 내용으로만 합니다.');return;}
  if(SN.dirty&&!confirm('저장하지 않은 변경 내용은 인쇄되지 않습니다. 저장된 내용으로 인쇄할까요?'))return;
  snPrint(SN.kind,SN.record,snMember(SN.mid),SN.period);
}
function snPrintFromList(kind,mid,key){
  var rows=(SN._listRows&&SN._listRows.mid===String(mid)&&SN._listRows[kind])||[],id=snId(kind,mid,snPeriod(kind,key));
  var r=rows.find(function(x){return String(x['ID'])===id||(kind==='weekly'&&snWeek(snRowPeriodKey('weekly',x)).key===key);});
  if(!r){alert('기록을 찾지 못했습니다. 목록을 새로 열어주세요.');return;}
  snPrint(kind,r,snMember(mid),snPeriod(kind,key));
}
function snPrintHTML(kind,r,m,p){
  var e=snEsc,secs=SN_SECTIONS[kind];
  var dates=String(r['출석일']||'').replace(/'/g,'').split(',').map(function(x){return x.trim();}).filter(Boolean);
  var name=m?String(m['영문이름']||m['한글이름']||''):String(r['한글이름']||'');
  var cell=function(l,v){return '<td><span class="l">'+e(l)+'</span> '+e(v||'')+'</td>';};
  var html='<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+e((kind==='weekly'?'Weekly Service Note':'Monthly Summary Note')+' - '+name+' - '+p.label)+'</title>'
    +'<style>body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#000;margin:0.5in}h1{font-size:15px;text-align:center;margin:6px 0 2px}'
    +'.c{text-align:center}.org{font-size:16px;font-weight:700}.sub{font-size:10px;color:#333}'
    +'table{width:100%;border-collapse:collapse;margin:8px 0}td{border:1px solid #777;padding:5px 7px;vertical-align:top}.l{font-weight:700}'
    +'h2{font-size:12px;margin:12px 0 4px;border-bottom:1px solid #000;padding-bottom:2px}.txt{white-space:pre-wrap;min-height:30px}'
    +'.foot{margin-top:18px;font-size:9px;color:#444}@media print{button{display:none}}</style></head><body>'
    +'<div class="c"><div class="org">'+e(SN_CENTER.name)+'</div><div class="sub">'+e(SN_CENTER.addr)+' · Tel '+e(SN_CENTER.phone)+'</div>'
    +'<h1>'+(kind==='weekly'?'WEEKLY SERVICE NOTE':'MONTHLY SUMMARY NOTE')+'</h1></div>'
    +'<table><tr>'+cell('Participant:',name)+cell('Date of Birth:',m?snUS(snDate10(m['생년월일'])):'')+'</tr>'
    +'<tr>'+cell('Medicaid CIN:',m?m['Medicaid']:'')+cell('Health Plan / Member ID:',m?[m['보험사'],m['MLTC']].filter(Boolean).join(' / '):'')+'</tr>'
    +'<tr>'+cell('Service Period:',p.label)+cell('Days Attended:',String(dates.length))+'</tr></table>'
    +'<h2>Attendance</h2><div class="txt">'+(dates.length?e(dates.map(function(d){return snDow(d)+' '+snUS(d);}).join(', ')):'No attendance recorded in this period.')+'</div>';
  secs.forEach(function(s){html+='<h2>'+e(s.en)+'</h2><div class="txt">'+e(r[s.col]||'')+'</div>';});
  // 서명·날짜는 빈칸 — 서명하는 사람이 손으로 적음 (12/16). 앱 시트에는 작성·수정 날짜가 그대로 남음
  html+='<table style="margin-top:16px"><tr>'+cell('Staff Name:',r['작성자'])+cell('Title:',r['직책'])+'</tr>'
    +'<tr><td style="height:38px"><span class="l">Signature:</span></td><td style="height:38px"><span class="l">Date:</span></td></tr></table>'
    +'<div class="foot">Record ID '+e(r['ID'])+'</div>'
    +'<button onclick="window.print()">Print</button></body></html>';
  return html;
}
function snPrint(kind,r,m,p){
  var secs=SN_SECTIONS[kind],kor=secs.filter(function(s){return snHasHangul(r[s.col]);});
  if(kor.length&&!confirm('저장된 영어 칸에 한글이 있습니다 ('+kor.map(function(s){return s.ko;}).join(', ')+'). 그대로 인쇄할까요?'))return;
  var w=window.open('','_blank');
  if(!w){alert('인쇄 창을 열 수 없습니다. 팝업을 허용해주세요.');return;}
  w.document.write(snPrintHTML(kind,r,m,p));w.document.close();
  setTimeout(function(){if(!w.closed){w.focus();w.print();}},300);
}

// ── 기존 화면에 연결 (기존 함수는 그대로 두고 앞뒤로만 붙임) ──
(function(){
  if(typeof showDocumentHistory!=='function')return;
  var orig=showDocumentHistory;
  showDocumentHistory=function(mid,name,type){
    var ed=document.getElementById('frm-servicenote');if(ed)ed.style.display='none';
    var wantNotes=type==='ServiceNotes';
    var r=orig.call(this,mid,name,wantNotes?undefined:type);
    snRenderMemberSection(mid,name);
    if(wantNotes)setTimeout(function(){var s=document.getElementById('forms-notes-wrap');if(s&&s.scrollIntoView)s.scrollIntoView({behavior:'smooth',block:'start'});},300);
    return r;
  };
})();
