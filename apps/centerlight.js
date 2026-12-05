// ══════════════════════════════════════════════════════════════
// CenterLight PACE 일일 제출 (2026-12-07 시행)
//  · 엑셀: Daily Attendance Report / Daily Occupancy Attestation / Incident Report
//    → CenterLight가 준 원본 양식(apps/centerlight_templates.js)에 값만 채워서 내려받음
//  · 인쇄(PDF): Daily Sign-In Sheet / Daily Transportation Log
//  출결·일일 활동·배차·사고 기록에 있는 내용만 사용한다 (추정·임의 값 넣지 않음)
// ══════════════════════════════════════════════════════════════

var CL_SITES = ['99th St','Allerton','Amityville','Bushwick','Flushing','Grand St','Ridgewood (Seneca)','Rockaway Parkway','Stillwell','Wallerstein','Westchester'];
var CL_INCIDENT_TYPES = ['Fall','Injury','Burn','Illness','Medical Emergency','Choking','Behavior/Emotional','Other'];
var CL_MEALS = ['Breakfast Only','Lunch Only','Breakfast and Lunch','No Meals'];
var CL_REASON_FOR_VISIT = 'Social Adult Day Care';

function clEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function clIsCLMember(mid){var m=MEMBERS.find(function(x){return x.id===String(mid);});return !!(m&&m.ins==='CLP');}
function clUSDate(iso){var p=String(iso||'').split('-');return p.length===3?p[1]+'/'+p[2]+'/'+p[0]:iso;}
function clDayName(iso){return new Date(iso+'T00:00:00').toLocaleDateString('en-US',{weekday:'long'});}
function clTime12(hhmm){var t=normTime(hhmm);if(!t)return '';var h=+t.slice(0,2),m=t.slice(3);return (h%12||12)+':'+m+' '+(h<12?'AM':'PM');}
function clNames(m){
  var last=String(m.lastName||'').trim(),first=String(m.firstName||'').trim();
  if(!last&&!first&&m.en){var en=String(m.en);if(en.indexOf(',')>=0){last=en.split(',')[0].trim();first=en.split(',').slice(1).join(',').trim();}else{var w=en.trim().split(/\s+/);last=w.pop()||'';first=w.join(' ');}}
  return {last:last.toUpperCase(),first:first.toUpperCase()};
}
// 사고 유형: 앱 값/예전 한글 값 → 앱 선택지
function clAppIncidentType(v){
  v=String(v||'').trim();
  var map={'낙상':'Fall','행동 문제':'Behavior/Emotional','의료 응급':'Medical Emergency','분실/도난':'Lost/Stolen Property','학대/방임 의심':'Abuse/Neglect','교통 사고':'Transportation Accident','기타':'Other','Behavioral':'Behavior/Emotional'};
  if(map[v])return map[v];
  var opts=['Fall','Injury','Burn','Illness','Medical Emergency','Choking','Behavior/Emotional','Elopement','Abuse/Neglect','Lost/Stolen Property','Transportation Accident','Environmental','Other'];
  return opts.indexOf(v)>=0?v:'Other';
}
// 앱 값 → CenterLight 8가지 (없는 유형은 Other). 'Medical'(예전 값)은 구분이 안 돼서 '' → 다운로드할 때 고르게 함
function clIncidentType(v){
  v=String(v||'').trim();
  if(v==='Medical')return '';
  var a=clAppIncidentType(v);
  return CL_INCIDENT_TYPES.indexOf(a)>=0?a:'Other';
}

// ── 센터 정보 (settings 시트 'centerlight_info') ──────────────
var CL_INFO=null;
function clDefaultInfo(){
  var C=(typeof BILLING_CONFIG!=='undefined')?BILLING_CONFIG:{};
  return {acsName:'Number One Adult Day Care',director:'',submitter:'',submitterTitle:'Program Director',address:'161-22 Northern Blvd 1FL, Flushing, NY 11358',taxId:C.ein||'',recSupervisor:'',recSupervisorContact:'',transportSupervisor:''};
}
async function clLoadInfo(){
  var info=clDefaultInfo();
  var res=await SheetsAPI.read('settings');
  var row=((res&&res.ok&&res.data)||[]).find(function(r){return String(r['Key']||'')==='centerlight_info';});
  if(row&&row['Value']){try{Object.assign(info,JSON.parse(row['Value']));}catch(e){}}
  CL_INFO=info;return info;
}
async function clSaveInfo(){
  var info=Object.assign({},CL_INFO||clDefaultInfo());
  ['acsName','director','submitter','submitterTitle','address','taxId','recSupervisor','recSupervisorContact','transportSupervisor'].forEach(function(k){var el=document.getElementById('cl-i-'+k);if(el)info[k]=el.value.trim();});
  await SheetsAPI.upsert('settings','Key','centerlight_info',{'Key':'centerlight_info','Value':JSON.stringify(info),'수정시각':new Date().toISOString()});
  CL_INFO=info;
  var st=document.getElementById('cl-info-status');if(st)st.textContent='✅ 저장됨';
  clRenderPreview();
}
function clInfoMissing(){var i=CL_INFO||{};return ['acsName','director','submitter','submitterTitle','address','taxId'].filter(function(k){return !String(i[k]||'').trim();});}

// ══════════════════════════════════════════════════════════════
// ZIP (xlsx) — 읽기: stored/deflate (브라우저 DecompressionStream), 쓰기: stored
// ══════════════════════════════════════════════════════════════
function clB64ToBytes(b64){var bin=atob(b64),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;}
async function clInflate(data){
  if(typeof DecompressionStream==='undefined')throw new Error('이 브라우저는 엑셀 만들기를 지원하지 않습니다. Chrome 최신 버전을 사용해주세요.');
  var ds=new DecompressionStream('deflate-raw');var stream=new Blob([data]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function clUnzip(bytes){
  var dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),eocd=-1;
  for(var i=bytes.length-22;i>=0;i--){if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}}
  if(eocd<0)throw new Error('양식 파일을 읽지 못했습니다.');
  var n=dv.getUint16(eocd+10,true),p=dv.getUint32(eocd+16,true),out=[],dec=new TextDecoder();
  for(var k=0;k<n;k++){
    var method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nlen=dv.getUint16(p+28,true),elen=dv.getUint16(p+30,true),clen=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);
    var name=dec.decode(bytes.subarray(p+46,p+46+nlen));
    var lnlen=dv.getUint16(off+26,true),lelen=dv.getUint16(off+28,true),start=off+30+lnlen+lelen,raw=bytes.subarray(start,start+csize);
    out.push({name:name,data:method===0?raw.slice():await clInflate(raw)});
    p+=46+nlen+elen+clen;
  }
  return out;
}
var CL_CRC=null;
function clCrc32(u){if(!CL_CRC){CL_CRC=new Uint32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CL_CRC[n]=c>>>0;}}var crc=0xFFFFFFFF;for(var i=0;i<u.length;i++)crc=CL_CRC[(crc^u[i])&0xFF]^(crc>>>8);return (crc^0xFFFFFFFF)>>>0;}
function clZip(files){
  var enc=new TextEncoder(),parts=[],central=[],offset=0;
  files.forEach(function(f){
    var name=enc.encode(f.name),data=f.data,crc=clCrc32(data);
    var h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true);
    parts.push(new Uint8Array(h.buffer),name,data);
    var c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
    central.push(new Uint8Array(c.buffer),name);
    offset+=30+name.length+data.length;
  });
  var csize=central.reduce(function(s,x){return s+x.length;},0);
  var e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,csize,true);e.setUint32(16,offset,true);
  return new Blob(parts.concat(central,[new Uint8Array(e.buffer)]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

// ── 양식에 값 채우기 ────────────────────────────────────────────
// rows: [[cell,...]], cell = {s:'글자'} | {n:숫자} | {d:'YYYY-MM-DD'} | {tm:'HH:MM'} | null
function clColLetter(i){var s='';i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
function clXmlEsc(v){return String(v).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');}
function clDateSerial(iso){var p=iso.split('-').map(Number);return (Date.UTC(p[0],p[1]-1,p[2])-Date.UTC(1899,11,30))/864e5;}
function clTimeFraction(hhmm){var t=normTime(hhmm);if(!t)return null;return (+t.slice(0,2)*60+ +t.slice(3))/1440;}
async function clFillTemplate(b64,rows){
  var files=await clUnzip(clB64ToBytes(b64)),dec=new TextDecoder(),enc=new TextEncoder();
  var sheet=files.find(function(f){return f.name==='xl/worksheets/sheet1.xml';}),styles=files.find(function(f){return f.name==='xl/styles.xml';});
  if(!sheet||!styles)throw new Error('양식 구조가 예상과 다릅니다.');
  var xml=dec.decode(sheet.data),sx=dec.decode(styles.data);
  // 열마다 양식이 정해 둔 스타일
  var colStyle={};(xml.match(/<col [^>]*>/g)||[]).forEach(function(c){var mn=+(c.match(/min="(\d+)"/)||[])[1],mx=+(c.match(/max="(\d+)"/)||[])[1],st=(c.match(/style="(\d+)"/)||[])[1];if(st!=null)for(var k=mn;k<=mx;k++)colStyle[k-1]=st;});
  // 스타일 번호 → 숫자 형식
  var xfs=(sx.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)||[])[1]||'',xfList=xfs.match(/<xf [^>]*?(\/>|>[\s\S]*?<\/xf>)/g)||[];
  var fmtOf=function(st){var x=xfList[+st]||'';return +((x.match(/numFmtId="(\d+)"/)||[])[1]||0);};
  var timeFmts=[18,19,20,21,45,46,47],custom={};(sx.match(/<numFmt [^>]*>/g)||[]).forEach(function(f){var id=+(f.match(/numFmtId="(\d+)"/)||[])[1],code=(f.match(/formatCode="([^"]*)"/)||[])[1]||'';custom[id]=code;});
  var isTime=function(st){var f=fmtOf(st);return timeFmts.indexOf(f)>=0||(custom[f]&&/h/i.test(custom[f])&&!/y|d/i.test(custom[f].replace(/\[[^\]]*\]/g,'')));};
  var isDate=function(st){var f=fmtOf(st);return (f>=14&&f<=17)||f===22||(custom[f]&&/[dy]/i.test(custom[f].replace(/\[[^\]]*\]/g,'')));};
  // 필요하면 시간/날짜 스타일을 하나씩 추가 (양식 원래 스타일은 그대로)
  var added={};function addXf(numFmtId){if(added[numFmtId]!=null)return added[numFmtId];var count=xfList.length,xf='<xf numFmtId="'+numFmtId+'" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center"/></xf>';sx=sx.replace(/<cellXfs count="\d+"([^>]*)>([\s\S]*?)<\/cellXfs>/,function(_,a,b){return '<cellXfs count="'+(count+1)+'"'+a+'>'+b+xf+'</cellXfs>';});xfList.push(xf);added[numFmtId]=count;return count;}
  var header=(xml.match(/<row [^>]*r="1"[\s\S]*?<\/row>/)||[''])[0];
  var maxCol=0,body=rows.map(function(cells,ri){
    var r=ri+2;maxCol=Math.max(maxCol,cells.length);
    return '<row r="'+r+'">'+cells.map(function(c,ci){
      if(c==null||c.s==='')return '';
      var ref=clColLetter(ci)+r,st=colStyle[ci],sAttr=function(x){return x!=null?' s="'+x+'"':'';};
      if(c.d!=null){var ds=st!=null&&isDate(st)?st:addXf(14);return '<c r="'+ref+'"'+sAttr(ds)+'><v>'+clDateSerial(c.d)+'</v></c>';}
      if(c.tm!=null){var f=clTimeFraction(c.tm);if(f==null)return '';var ts=st!=null&&isTime(st)?st:addXf(18);return '<c r="'+ref+'"'+sAttr(ts)+'><v>'+f+'</v></c>';}
      if(c.n!=null)return '<c r="'+ref+'"'+sAttr(st)+'><v>'+Number(c.n)+'</v></c>';
      return '<c r="'+ref+'"'+sAttr(st)+' t="inlineStr"><is><t xml:space="preserve">'+clXmlEsc(c.s)+'</t></is></c>';
    }).join('')+'</row>';
  }).join('');
  xml=xml.replace(/<sheetData>[\s\S]*<\/sheetData>|<sheetData\/>/,'<sheetData>'+header+body+'</sheetData>');
  var lastCol=(xml.match(/<dimension ref="A1:([A-Z]+)\d+"/)||[])[1]||clColLetter(Math.max(maxCol-1,0));
  xml=xml.replace(/<dimension ref="[^"]*"\/>/,'<dimension ref="A1:'+lastCol+(rows.length+1)+'"/>');
  sheet.data=enc.encode(xml);styles.data=enc.encode(sx);
  return clZip(files);
}
function clDownload(blob,name){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1500);}
function clFilePrefix(){return String((CL_INFO&&CL_INFO.acsName)||'NumberOne').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');}

// ══════════════════════════════════════════════════════════════
// 하루치 자료 모으기
// ══════════════════════════════════════════════════════════════
var CL_STATE={iso:'',rows:[],totalOnSite:0,unmarkedAll:0,actCount:0,trips:[],warnings:[]};

async function clGather(iso){
  if(typeof _attReady!=='undefined'&&!_attReady[iso]){var ok=await loadAttFromSheets(iso,{quiet:true});if(!ok&&!_attReady[iso])throw new Error('출결 기록을 불러오지 못했습니다. 열려 있는 다른 창을 닫고 다시 시도해주세요.');}
  var recs=getRec(iso);
  var excl={};try{excl=await loadAttendanceExclusions(iso);}catch(e){}
  var actRes=await SheetsAPI.readByDate('activity',iso);
  var acts=(actRes&&actRes.ok&&Array.isArray(actRes.data))?actRes.data:[];
  var byMid={};acts.forEach(function(a){var k=String(a['멤버ID']||'');(byMid[k]=byMid[k]||[]).push(a);});

  // 모든 보험 출석 인원 (출석/지각 표시된 멤버)
  var total=0,unmarkedAll=0;
  MEMBERS.forEach(function(m){var r=recs[m.id]||{};if(r.status==='in'||r.status==='late')total++;else if(!r.status&&!excl[m.id]&&scheduledOn(m,iso))unmarkedAll++;});

  var warnings=[],rows=[];
  MEMBERS.filter(function(m){return m.ins==='CLP';}).forEach(function(m){
    var r=recs[m.id]||{},st=r.status||(excl[m.id]&&excl[m.id].status)||'',fromExcl=!r.status&&!!st;
    if(!st&&!scheduledOn(m,iso))return;
    var nm=clNames(m),row={mid:m.id,kr:m.kr,last:nm.last,first:nm.first,clId:String(m.mltc||'').trim(),status:st,present:st==='in'||st==='late',
      fromExcl:fromExcl,timeIn:normTime(r.signIn),timeOut:normTime(r.signOut),reason:r.clReason||'',meals:'',social:'',exercise:'',other:'',notes:'',problems:[]};
    if(!row.clId)row.problems.push('CenterLight ID(MLTC ID) 없음');
    if(!st){row.problems.push('출석 미표시');}
    else if(row.present){
      var a=byMid[m.id]||[],cats=a.map(function(x){return String(x['카테고리']||'');});
      var bf=cats.indexOf('아침식사')>=0,ln=cats.indexOf('점심식사')>=0;
      if(a.length){
        row.meals=bf&&ln?'Breakfast and Lunch':bf?'Breakfast Only':ln?'Lunch Only':'No Meals';
        if(cats.indexOf('식사지원')>=0&&!bf&&!ln){row.meals='';row.problems.push('예전 방식 식사 기록 — 식사 칸 선택');}
        row.social=(cats.indexOf('프로그램참여')>=0||cats.indexOf('소셜지원')>=0)?'Yes':'No';
        row.exercise=cats.indexOf('체조')>=0?'Yes':'No';
        row.other=a.filter(function(x){return x['카테고리']==='프로그램참여';}).map(function(x){return String(x['활동명']||'').trim();}).filter(function(v,i,arr){return v&&arr.indexOf(v)===i;}).join(', ');
      }else row.problems.push('일일 활동 기록 없음');
      if(!row.timeIn)row.problems.push('Time In 없음');
      if(!row.timeOut)row.problems.push('Time Out 없음');
    }else{
      row.meals='No Meals';row.social='No';row.exercise='No';
      if(!row.reason)row.reason=clDefaultReason(st);
      if(!row.reason)row.problems.push('결석 사유 선택');
    }
    rows.push(row);
  });
  rows.sort(function(a,b){return (a.last+a.first).localeCompare(b.last+b.first);});
  if(unmarkedAll)warnings.push('오늘 출석 예정인데 출석 표시가 안 된 멤버가 전체 '+unmarkedAll+'명 있습니다. 총인원(모든 보험)이 실제보다 적게 나올 수 있으니 출석 탭에서 먼저 표시해주세요.');
  if(!acts.length)warnings.push('이 날짜의 일일 활동 기록이 없습니다. 일지 탭 → 오늘 일괄 Activity 기록을 먼저 저장하면 식사·체조·활동 칸이 채워집니다.');
  CL_STATE={iso:iso,rows:rows,totalOnSite:total,unmarkedAll:unmarkedAll,actCount:acts.length,warnings:warnings};
  return CL_STATE;
}

// ══════════════════════════════════════════════════════════════
// 화면 (편집창이 아닌 전체 화면 패널 — 출결 새로고침을 막지 않음)
// ══════════════════════════════════════════════════════════════
function clEnsurePanel(){
  var p=document.getElementById('cl-panel');if(p)return p;
  p=document.createElement('div');p.id='cl-panel';
  p.style.cssText='display:none;position:fixed;inset:0;z-index:3000;background:#F2F2F7;overflow:auto;-webkit-overflow-scrolling:touch';
  document.body.appendChild(p);return p;
}
async function openCenterLightPanel(iso){
  iso=iso||(typeof curDate!=='undefined'?toISO(curDate):todayISO);
  var p=clEnsurePanel();p.style.display='block';document.body.style.overflow='hidden';
  p.innerHTML='<div style="max-width:1100px;margin:0 auto;padding:14px 14px 40px">'
    +'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px"><div style="font-size:18px;font-weight:800">📤 CenterLight 일일 제출</div><button class="btn-sm" onclick="closeCenterLightPanel()">✕ 닫기</button></div>'
    +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><input type="date" class="m-input" id="cl-date" value="'+iso+'" style="max-width:180px" onchange="clReload()"><button class="btn-sm" onclick="clReload()">↻ 다시 불러오기</button><span id="cl-status" style="font-size:12px;color:#8E8E93"></span></div>'
    +'<div id="cl-body"></div></div>';
  await clReload();
}
function closeCenterLightPanel(){var p=document.getElementById('cl-panel');if(p){p.style.display='none';p.innerHTML='';}document.body.style.overflow='';}
async function clReload(){
  var iso=(document.getElementById('cl-date')||{}).value||todayISO,st=document.getElementById('cl-status');
  if(st)st.textContent='⏳ 불러오는 중…';
  try{await Promise.all([CL_INFO?Promise.resolve(CL_INFO):clLoadInfo(),clGather(iso)]);if(st)st.textContent='';clRenderPreview();}
  catch(e){if(st)st.textContent='❌ '+(e.message||e);}
}
function clSel(id,opts,val,onch){return '<select id="'+id+'" onchange="'+onch+'" style="font-size:12px;padding:3px;max-width:150px"><option value=""></option>'+opts.map(function(o){return '<option'+(o===val?' selected':'')+'>'+clEsc(o)+'</option>';}).join('')+'</select>';}
function clRenderPreview(){
  var b=document.getElementById('cl-body');if(!b)return;
  var S=CL_STATE,info=CL_INFO||clDefaultInfo(),miss=clInfoMissing();
  var probs=S.rows.filter(function(r){return r.problems.length;}).length;
  var infoHTML='<details '+(miss.length?'open':'')+' style="background:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px"><summary style="font-weight:700;cursor:pointer">🏢 센터 정보 (양식 A~E칸)'+(miss.length?' <span style="color:#C0392B">— 빈칸 '+miss.length+'개</span>':' ✓')+'</summary>'
    +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px">'
    +[['acsName','ACS Name (센터 이름)'],['director','Program Director'],['submitter','Submitter (제출자 이름)'],['submitterTitle','제출자 직함 (Occupancy)'],['address','ACS Address'],['taxId','Tax ID'],['recSupervisor','CenterLight Recreation Supervisor 이름'],['recSupervisorContact','Supervisor 연락처 (전화/이메일)'],['transportSupervisor','차량 로그 Supervisor (우리 쪽 서명자)']]
      .map(function(f){return '<label style="font-size:11px;color:#555">'+f[1]+'<input class="m-input" id="cl-i-'+f[0]+'" value="'+clEsc(info[f[0]]||'')+'" style="font-size:13px;margin-top:2px"></label>';}).join('')
    +'</div><div style="margin-top:8px;display:flex;gap:8px;align-items:center"><button class="btn-sm" onclick="clSaveInfo().catch(function(e){alert(\'저장 실패: \'+e.message)})">저장</button><span id="cl-info-status" style="font-size:12px;color:#34C759"></span></div></details>';
  var warn=S.warnings.map(function(w){return '<div style="background:#FFF4E5;border:1px solid #FFD8A8;color:#8A4B00;border-radius:10px;padding:8px 10px;font-size:12px;margin-bottom:6px">⚠️ '+clEsc(w)+'</div>';}).join('');
  var table=S.rows.length?'<div style="overflow:auto;background:#fff;border-radius:12px"><table style="border-collapse:collapse;width:100%;font-size:12px;min-width:980px"><thead><tr style="background:#E9EEF6">'
    +['Participant','CL ID','Y/N','Absence Reason','Time In','Time Out','Meals','Social.','Exercise','Other Activities','Notes','확인 필요'].map(function(h){return '<th style="padding:6px;text-align:left;border-bottom:1px solid #ccd">'+h+'</th>';}).join('')+'</tr></thead><tbody>'
    +S.rows.map(function(r,i){
      var yn=!r.status?'—':(r.present?'Y':'N');
      return '<tr style="border-bottom:1px solid #eee'+(r.problems.length?';background:#FFF8F0':'')+'">'
        +'<td style="padding:5px"><b>'+clEsc(r.last)+', '+clEsc(r.first)+'</b><div style="color:#888;font-size:10px">'+clEsc(r.kr)+'</div></td>'
        +'<td>'+clEsc(r.clId||'—')+'</td><td><b>'+yn+'</b></td>'
        +'<td>'+(r.status&&!r.present&&r.fromExcl?clEsc(r.reason||'')+'<div style="font-size:10px;color:#888">기간 부재 — 시작일 기록에서 변경</div>':'')+(r.status&&!r.present&&!r.fromExcl?clSel('cl-r-'+i,CL_ABSENCE_REASONS,r.reason,'clSetReason('+i+',this.value)'):'')+'</td>'
        +'<td>'+clEsc(clTime12(r.timeIn))+'</td><td>'+clEsc(clTime12(r.timeOut))+'</td>'
        +'<td>'+(r.present?clSel('cl-m-'+i,CL_MEALS,r.meals,'CL_STATE.rows['+i+'].meals=this.value'):clEsc(r.meals))+'</td>'
        +'<td>'+(r.present?clSel('cl-s-'+i,['Yes','No'],r.social,'CL_STATE.rows['+i+'].social=this.value'):clEsc(r.social))+'</td>'
        +'<td>'+(r.present?clSel('cl-e-'+i,['Yes','No'],r.exercise,'CL_STATE.rows['+i+'].exercise=this.value'):clEsc(r.exercise))+'</td>'
        +'<td>'+(r.present?'<input value="'+clEsc(r.other)+'" oninput="CL_STATE.rows['+i+'].other=this.value" style="font-size:12px;width:110px">':'')+'</td>'
        +'<td><input value="'+clEsc(r.notes)+'" placeholder="English" oninput="CL_STATE.rows['+i+'].notes=this.value" style="font-size:12px;width:120px"></td>'
        +'<td style="color:#C0392B;font-size:11px">'+clEsc(r.problems.join(' · '))+'</td></tr>';
    }).join('')+'</tbody></table></div>':'<div class="empty-msg">이 날짜에 출석 예정이거나 기록이 있는 CenterLight 멤버가 없습니다.</div>';
  var inc=(typeof incidents!=='undefined'?incidents:[]).filter(function(x){return String(x['날짜']||'').slice(0,10)===S.iso&&clIsCLMember(x['멤버ID']);});
  b.innerHTML=infoHTML+warn
    +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 10px"><div class="sbox" style="min-width:140px"><div class="sv c-green">'+S.totalOnSite+'</div><div class="sl">모든 보험 출석 인원 (S칸·Occupancy)</div></div><div class="sbox" style="min-width:140px"><div class="sv c-blue">'+S.rows.length+'</div><div class="sl">CenterLight 멤버</div></div><div class="sbox" style="min-width:140px"><div class="sv '+(probs?'c-red':'c-green')+'">'+probs+'</div><div class="sl">확인 필요한 줄</div></div></div>'
    +table
    +'<div style="font-size:11px;color:#666;margin:6px 2px 12px">Time In/Out은 출석 탭 기록 그대로입니다 (여기서 바꿀 수 없음). 틀렸으면 출석 탭 ••• 에서 실제 시간으로 고치세요. 결석 사유는 여기서 고르면 출석 기록에도 저장됩니다. Socialization은 그룹 프로그램 참여 또는 소셜 지원 기록이 있으면 Yes입니다.</div>'
    +'<div style="background:#fff;border-radius:12px;padding:12px;margin-bottom:10px"><div style="font-weight:700;margin-bottom:8px">📊 엑셀 제출</div><div style="display:flex;gap:8px;flex-wrap:wrap">'
    +'<button class="btn btn-primary" onclick="clExportAttendance()">Daily Attendance Report (.xlsx)</button>'
    +'<button class="btn btn-secondary" onclick="clExportOccupancy()">Daily Occupancy Attestation (.xlsx)</button></div>'
    +(inc.length?'<div style="margin-top:10px;font-size:13px"><b>이 날짜 CenterLight 사고 '+inc.length+'건</b> (사고마다 파일 1개): '+inc.map(function(x){return '<button class="btn-sm" onclick="clDownloadIncident(\''+clEsc(x['ID'])+'\')">'+clEsc(x['한글이름']||'')+' '+clEsc(x['시간']||'')+'</button>';}).join(' ')+'</div>':'<div style="margin-top:8px;font-size:12px;color:#888">이 날짜 CenterLight 멤버 사고 기록 없음</div>')
    +'</div>'
    +'<div style="background:#fff;border-radius:12px;padding:12px"><div style="font-weight:700;margin-bottom:8px">🖨️ 인쇄 후 서명·스캔해서 PDF 제출</div><div style="display:flex;gap:8px;flex-wrap:wrap">'
    +'<button class="btn btn-secondary" onclick="clPrintSignIn(false)">Sign-In Sheet — 명단만 (시간은 손으로)</button>'
    +'<button class="btn btn-secondary" onclick="clPrintSignIn(true)">Sign-In Sheet — 앱 시간 채우기</button>'
    +'<button class="btn btn-secondary" onclick="clPrintTransport()">Daily Transportation Log</button></div>'
    +'<div style="font-size:11px;color:#666;margin-top:6px">Sign-In Sheet "앱 시간 채우기"는 CenterLight Recreation Supervisor에게 괜찮은지 먼저 확인하고 쓰세요. 차량 로그는 기사가 시간·안전벨트·서명을 그 자리에서 적습니다.</div></div>';
}
async function clSetReason(i,val){
  var r=CL_STATE.rows[i];if(!r)return;var prev=r.reason;r.reason=val;
  var ok=await saveAttToSheets(CL_STATE.iso,r.mid,{clReason:val},{quiet:true});
  if(!ok){r.reason=prev;alert('결석 사유를 출석 기록에 저장하지 못했습니다. 출석 탭에서 다시 시도해주세요.');clRenderPreview();return;}
  r.problems=r.problems.filter(function(p){return p!=='결석 사유 선택';});if(!val)r.problems.push('결석 사유 선택');
  clRenderPreview();
}

// ── 엑셀 만들기 ─────────────────────────────────────────────────
function clCheckBeforeExport(kind){
  var miss=clInfoMissing();
  if(miss.length){alert('센터 정보 빈칸을 먼저 채우고 저장해주세요.');var d=document.querySelector('#cl-body details');if(d)d.open=true;return false;}
  var S=CL_STATE,msgs=[];
  if(S.unmarkedAll)msgs.push('출석 미표시 '+S.unmarkedAll+'명 (총인원에 영향)');
  if(kind==='att'){var p=S.rows.filter(function(r){return r.problems.length||(r.present&&(!r.meals||!r.social||!r.exercise))||(!r.present&&r.status&&!r.reason);});if(p.length)msgs.push('확인 필요한 CenterLight 멤버 '+p.length+'명');
    var kor=S.rows.filter(function(r){return /[ㄱ-힝]/.test(r.notes+r.other);});if(kor.length)msgs.push('Notes/Other Activities에 한글 '+kor.length+'줄 (영어로 써주세요)');}
  if(msgs.length&&!confirm('아직 확인할 것이 있습니다:\n• '+msgs.join('\n• ')+'\n\n빈칸이 있는 채로 파일을 만들까요? (제출 전에 고치는 것을 권합니다)'))return false;
  return true;
}
async function clExportAttendance(){
  if(!clCheckBeforeExport('att'))return;
  var S=CL_STATE,I=CL_INFO;
  try{
    var rows=S.rows.filter(function(r){return r.status;}).map(function(r){
      return [{s:I.acsName},{s:I.director},{s:I.submitter},{s:I.address},{s:I.taxId},{s:r.last},{s:r.first},{s:r.clId},{d:S.iso},{s:r.present?'Y':'N'},{s:r.present?'':r.reason},
        r.present&&r.timeIn?{tm:r.timeIn}:null,r.present&&r.timeOut?{tm:r.timeOut}:null,{s:r.meals},{s:r.social},{s:r.exercise},{s:r.present?r.other:''},{s:r.notes},{n:S.totalOnSite}];
    });
    if(!rows.length){alert('출석 표시된 CenterLight 멤버가 없습니다.');return;}
    clDownload(await clFillTemplate(CL_TEMPLATES.att,rows),clFilePrefix()+'_CenterLight_Daily_Attendance_'+S.iso+'.xlsx');
  }catch(e){alert('❌ 엑셀 만들기 실패: '+(e.message||e));}
}
async function clExportOccupancy(){
  if(!clCheckBeforeExport('occ'))return;
  var S=CL_STATE,I=CL_INFO;
  if(!confirm(clUSDate(S.iso)+' 모든 보험 출석 인원 '+S.totalOnSite+'명\n확인자: '+I.submitter+' ('+I.submitterTitle+')\n\n출석 기록과 맞는지 확인하셨나요? (Attestation = 이 숫자를 확인했다는 서명입니다)'))return;
  try{clDownload(await clFillTemplate(CL_TEMPLATES.occ,[[{n:S.totalOnSite},{s:I.submitter},{s:I.submitterTitle}]]),clFilePrefix()+'_CenterLight_Occupancy_Attestation_'+S.iso+'.xlsx');}
  catch(e){alert('❌ 엑셀 만들기 실패: '+(e.message||e));}
}
async function clDownloadIncident(id){
  var inc=(typeof incidents!=='undefined'?incidents:[]).find(function(x){return String(x['ID'])===String(id);});
  if(!inc){alert('사고 기록을 찾지 못했습니다. 새로고침 후 다시 시도해주세요.');return;}
  var m=MEMBERS.find(function(x){return x.id===String(inc['멤버ID']);});
  if(!m||m.ins!=='CLP'){alert('CenterLight 멤버 사고가 아닙니다.');return;}
  try{if(!CL_INFO)await clLoadInfo();}catch(e){alert('센터 정보를 불러오지 못했습니다: '+e.message);return;}
  if(clInfoMissing().length){alert('CenterLight 일일 제출 화면(출석 탭)에서 센터 정보를 먼저 저장해주세요.');return;}
  var I=CL_INFO,nm=clNames(m),type=clIncidentType(inc['유형']),site=inc['CL사이트']||'',fu=inc['후속조치']||'',msgs=[];
  if(!type){var pick=prompt('사고 유형을 CenterLight 목록에서 골라 번호를 입력하세요:\n'+CL_INCIDENT_TYPES.map(function(t,i){return (i+1)+'. '+t;}).join('\n'));var n=parseInt(pick,10);if(!(n>=1&&n<=CL_INCIDENT_TYPES.length))return;type=CL_INCIDENT_TYPES[n-1];}
  if(!m.mltc)msgs.push('CenterLight ID(MLTC ID) 없음');
  if(!site)msgs.push('Primary Site 빈칸');
  if(!fu)msgs.push('Follow-Up Y/N 빈칸');
  if(/[ㄱ-힝]/.test(String(inc['설명']||'')+String(inc['조치']||'')))msgs.push('설명/조치에 한글이 있음 (영어로 고쳐주세요)');
  if(msgs.length&&!confirm('확인할 것:\n• '+msgs.join('\n• ')+'\n\n그래도 파일을 만들까요? (사고 기록의 수정 버튼으로 먼저 고치는 것을 권합니다)'))return;
  var iso=String(inc['날짜']||'').slice(0,10);
  var row=[{s:I.acsName},{s:I.director},{s:I.submitter},{s:I.address},{s:I.taxId},/^\d{4}-\d{2}-\d{2}$/.test(iso)?{d:iso}:{s:inc['날짜']||''},normTime(inc['시간'])?{tm:inc['시간']}:null,{s:String(m.mltc||'')},{s:nm.last},{s:nm.first},{s:site},{s:type},{s:inc['설명']||''},{s:inc['조치']||''},{s:fu}];
  try{clDownload(await clFillTemplate(CL_TEMPLATES.inc,[row]),clFilePrefix()+'_CenterLight_Incident_'+iso+'_'+String(inc['ID']).replace(/[^A-Za-z0-9]/g,'')+'.xlsx');}
  catch(e){alert('❌ 엑셀 만들기 실패: '+(e.message||e));}
}
async function clIncidentReminder(){
  try{if(!CL_INFO)await clLoadInfo();}catch(e){}
  var I=CL_INFO||{};
  alert('⚠️ CenterLight 멤버 사고입니다.\n\n1) 지금 바로 CenterLight Recreation Supervisor에게 연락하세요'+(I.recSupervisor||I.recSupervisorContact?':\n   '+[I.recSupervisor,I.recSupervisorContact].filter(Boolean).join(' · '):'.')+'\n   (파일 제출만으로는 즉시 연락을 대신할 수 없습니다)\n2) 사고 목록의 "CenterLight 양식" 버튼으로 Incident Report 파일을 만들어 제출하세요.');
}

// ══════════════════════════════════════════════════════════════
// 인쇄: Sign-In Sheet / Transportation Log
// ══════════════════════════════════════════════════════════════
function clOpenPrint(title,css,body){
  var w=window.open('','_blank');if(!w){alert('팝업 차단을 해제해주세요.');return;}
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+clEsc(title)+'</title><style>'
    +'body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}@media screen{body{padding:12px 18px;background:#f4f4f4}.pg{background:#fff;box-shadow:0 1px 4px #0002;margin:0 auto 14px;padding:10mm}}'
    +'.bar{position:sticky;top:0;text-align:right;padding:6px 0;z-index:2}.bar button{font:13px Arial;padding:7px 16px;cursor:pointer}@media print{.bar{display:none}.pg{break-after:page}.pg:last-child{break-after:auto}}'
    +'table{border-collapse:collapse;width:100%}th,td{border:1px solid #000}'+css+'</style></head><body><div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>'+body+'</body></html>');
  w.document.close();
}
async function clPrintSignIn(fill){
  var S=CL_STATE,I=CL_INFO||clDefaultInfo();
  var list=S.rows.filter(function(r){return fill?r.present:(!r.status||r.present);});
  if(fill){var noTime=list.filter(function(r){return !r.timeIn||!r.timeOut;});if(noTime.length&&!confirm('Time In/Out이 없는 멤버가 '+noTime.length+'명 있습니다. 빈칸으로 인쇄할까요?'))return;}
  if(!list.length){alert(fill?'출석 표시된 CenterLight 멤버가 없습니다.':'출석 예정인 CenterLight 멤버가 없습니다.');return;}
  var minRows=Math.max(list.length+3,22),rows='';
  for(var i=0;i<minRows;i++){var r=list[i];
    rows+='<tr><td class="n">'+(i+1)+'</td><td>'+(r?clEsc(r.clId):'')+'</td><td>'+(r?clEsc(r.first+' '+r.last):'')+'</td><td>'+(r?clEsc(CL_REASON_FOR_VISIT):'')+'</td><td class="t">'+(r&&fill?clEsc(clTime12(r.timeIn)):'')+'</td><td class="t">'+(r&&fill?clEsc(clTime12(r.timeOut)):'')+'</td><td></td></tr>';}
  var css='@page{size:letter portrait;margin:10mm}.logo{height:42px}.top{text-align:center;margin-bottom:6px}.top h1{font-size:17px;margin:6px 0 2px;letter-spacing:.5px}.top .pp{font-size:12px;font-weight:bold}.dd{display:flex;gap:40px;font-size:13px;font-weight:bold;margin:8px 2px}.dd span{border-bottom:1px solid #000;min-width:150px;display:inline-block;font-weight:normal;padding:0 4px}'
    +'th{font-size:10px;padding:4px 3px;background:#fff;vertical-align:bottom}th small{display:block;font-weight:normal;font-size:8.5px}td{height:24px;font-size:11.5px;padding:0 4px}td.n{width:22px;text-align:center;font-size:10px}td.t{text-align:center;width:72px}thead{display:table-header-group}tr{break-inside:avoid}.prog{font-size:10px;color:#333;text-align:right}';
  var body='<div class="pg"><div class="top"><img class="logo" src="'+CL_TEMPLATES.logo+'" alt=""><h1>PARTICIPANTS DAILY SIGN-IN SHEET</h1><div class="pp">PLEASE PRINT CLEARLY</div></div>'
    +'<div class="dd"><div>DAY: <span>'+clEsc(clDayName(S.iso))+'</span></div><div>DATE: <span>'+clEsc(clUSDate(S.iso))+'</span></div></div>'
    +'<table><thead><tr><th></th><th style="width:15%">MEMBER ID</th><th style="width:25%">FIRST &amp; LAST NAME<small>Nombre de pila y apellido</small><small>名和姓</small></th><th style="width:20%">REASON FOR VISIT<small>RAZÓN DE LA VISITA</small><small>拜访原因</small></th><th>TIME IN<small>Tiempo en</small><small>到达时间</small></th><th>TIME OUT<small>Tiempo en</small><small>离开时间</small></th><th style="width:17%">Notes:</th></tr></thead><tbody>'+rows+'</tbody></table>'
    +'<div class="prog">'+clEsc(I.acsName||'')+'</div></div>';
  clOpenPrint('Sign-In Sheet '+S.iso,css,body);
}
async function clPrintTransport(){
  var S=CL_STATE,I=CL_INFO||clDefaultInfo(),iso=S.iso,res;
  try{res=await Promise.all([SheetsAPI.readByRange('transportation',iso,iso),typeof loadVehicleFleetFromSheets==='function'?loadVehicleFleetFromSheets():null]);}
  catch(e){alert('배차 기록을 불러오지 못했습니다: '+e.message);return;}
  var recs=(res[0]&&res[0].ok&&Array.isArray(res[0].data))?res[0].data:[];
  var cancels={};recs.forEach(function(t){if(t['그룹']!=='캔슬')return;trpRiders(t).forEach(function(r){cancels[r.id]=1;});});
  var who={};
  recs.filter(function(t){return t['그룹']!=='캔슬'&&trpISO(t['날짜'])===iso;}).forEach(function(t){
    var pick=t['방향']!=='하원',vi=trpVehicleInfo(t['차량'],trpDriverName(t['운전자']));
    trpRiders(t).forEach(function(rd){if(!rd.m||rd.m.ins!=='CLP'||cancels[rd.id])return;var x=who[rd.id]=who[rd.id]||{m:rd.m};if(pick&&!x.am)x.am=vi;if(!pick&&!x.pm)x.pm=vi;});
  });
  var people=Object.keys(who).map(function(k){return who[k];});
  if(!people.length){alert(clUSDate(iso)+' 배차 기록에 CenterLight 멤버가 없습니다. 배차를 먼저 저장해주세요.');return;}
  var groups={};people.forEach(function(x){var v=x.am||x.pm,k=(v.label||'—')+'|'+(v.driver||'');(groups[k]=groups[k]||{v:v,dir:x.am?'AM':'PM',list:[]}).list.push(x);});
  var css='@page{size:letter landscape;margin:9mm}.logo{height:34px}.hd{display:flex;justify-content:space-between;align-items:center}.hd h1{font-size:16px;margin:0;letter-spacing:.5px}.meta{display:flex;gap:28px;font-size:12px;margin:8px 0 6px}.meta b{font-weight:bold}.meta span{border-bottom:1px solid #000;padding:0 6px;min-width:120px;display:inline-block}'
    +'th{font-size:10px;padding:4px 3px;background:#eee}td{height:27px;font-size:11px;padding:0 4px}td.c{text-align:center}td small{font-size:8.5px;color:#333}tr{break-inside:avoid}.sum{display:flex;gap:14px;flex-wrap:wrap;font-size:11px;margin-top:10px}.sum div{border:1px solid #000;padding:5px 8px;min-width:120px}.sum span{display:inline-block;min-width:34px;border-bottom:1px solid #000;margin-left:6px;text-align:center}';
  var pages=Object.keys(groups).sort().map(function(k){
    var g=groups[k],list=g.list.sort(function(a,b){var x=clNames(a.m),y=clNames(b.m);return (x.last+x.first).localeCompare(y.last+y.first);}),chunks=[];
    for(var i=0;i<list.length;i+=19)chunks.push(list.slice(i,i+19));
    return chunks.map(function(ch,ci){
      var rows=ch.map(function(x){var nm=clNames(x.m),veh=[x.am?'AM '+x.am.label+(x.am.driver?' ('+x.am.driver+')':''):'',x.pm?'PM '+x.pm.label+(x.pm.driver?' ('+x.pm.driver+')':''):''].filter(Boolean).join(' / ');
        return '<tr><td>'+clEsc(x.m.mltc||'')+'</td><td>'+clEsc(nm.last)+'</td><td>'+clEsc(nm.first)+'</td><td></td><td class="c">☐ Y &nbsp; ☐ N</td><td></td><td></td><td></td><td><small>'+clEsc(veh)+'</small></td><td></td></tr>';}).join('');
      return '<div class="pg"><div class="hd"><img class="logo" src="'+CL_TEMPLATES.logo+'" alt=""><h1>DAILY TRANSPORTATION LOG</h1><div style="font-size:10px">'+(chunks.length>1?'Page '+(ci+1)+' of '+chunks.length:'')+'</div></div>'
        +'<div class="meta"><div><b>Program Name:</b> <span>'+clEsc(I.acsName||'')+'</span></div><div><b>Date:</b> <span>'+clEsc(clUSDate(iso))+' ('+clEsc(clDayName(iso))+')</span></div><div><b>Vehicle:</b> <span>'+clEsc(g.v.label||'—')+(vehiclePlateOn&&g.v.base?' · '+clEsc(vehiclePlateOn(g.v.base,iso)||''):'')+'</span></div><div><b>Driver ('+g.dir+'):</b> <span>'+clEsc(g.v.driver||'')+'</span></div></div>'
        +'<table><thead><tr><th style="width:10%">Participant CL ID #</th><th style="width:11%">Participant Last Name</th><th style="width:11%">Participant First Name</th><th style="width:7%">Pick-Up Time</th><th style="width:8%">Seat Belt Verified</th><th style="width:8%">Center Drop Off Time</th><th style="width:8%">Departure time from Center</th><th style="width:8%">Drop off time @ Home</th><th style="width:15%">Driver Signature</th><th>Supervisor signature'+(I.transportSupervisor?'<br><small style="font-weight:normal">'+clEsc(I.transportSupervisor)+'</small>':'')+'</th></tr></thead><tbody>'+rows+'</tbody></table>'
        +'<div class="sum"><div>Scheduled Riders <span>'+ch.length+'</span></div><div>Actual Riders <span></span></div><div>No Shows <span></span></div><div>Late Pick-Ups <span></span></div><div>Late Drop-Offs <span></span></div><div># of Incidents reported on CL incident report log <span></span></div></div></div>';
    }).join('');
  }).join('');
  clOpenPrint('Transportation Log '+iso,css,pages);
}
