// ══════════════════════════════════════════════════════════════
// CenterLight PACE 일일 제출 (2026-12-07 시행)
//  · 엑셀: Daily Attendance Report (12/17 새 양식 A~U) / Incident Report
//    → CenterLight가 준 원본 양식(apps/centerlight_templates.js)에 값만 채워서 내려받음
//  · 12/17 안내: Occupancy Attestation·따로 내는 Transportation Log는 더 이상 내지 않음
//    (차량 이용 여부는 출석 엑셀 U칸). Sign-In Sheet는 CenterLight 빈 양식에 손으로 씀 → 앱 인쇄 없음
//  · 인쇄: 운행 메모지 / 차량 기록지 (내부 보관·감사 대비)
//  출결·일일 활동·배차·사고 기록에 있는 내용만 사용한다 (추정·임의 값 넣지 않음)
// ══════════════════════════════════════════════════════════════

var CL_SITES = ['99th St','Allerton','Amityville','Bushwick','Flushing','Grand St','Ridgewood (Seneca)','Rockaway Parkway','Stillwell','Wallerstein','Westchester'];
var CL_INCIDENT_TYPES = ['Fall','Injury','Burn','Illness','Medical Emergency','Choking','Behavior/Emotional','Other'];
var CL_MEALS = ['Breakfast Only','Lunch Only','Breakfast and Lunch','No Meals'];
// 12/17 새 출석 양식의 고르는 값 (양식 그대로)
var CL_YN = ['Yes','No'];
var CL_SOC = ['Active','Passive'];
var CL_ACT_CATS = ['Arts & Crafts','Bingo','Card Games','Cognitive Games','Gentle Exercise','Karaoke','Physical Game','Party/Celebration','Social (Staff Lead)','Trip','Mahjong'];
// 결석 사유: 예전 저장값 → 새 양식 K칸 글자
function clReasonNorm(v){v=String(v||'').trim();return /^other\s*[\[(]\s*notes\s*[\])]$/i.test(v)?'Other (Notes)':v;}

function clEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
// 그 날짜 기준 CenterLight 멤버인지 (보험 변경 이력 반영). 날짜가 없으면 오늘 기준
function clIsCLMember(mid,iso){var m=MEMBERS.find(function(x){return x.id===String(mid);});if(!m)return false;var s=(iso&&/^\d{4}-\d{2}-\d{2}$/.test(iso)&&typeof memberOn==='function')?memberOn(m,iso):m;return s.ins==='CLP';}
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
function clInfoMissing(){var i=CL_INFO||{};return ['acsName','director','submitter','address','taxId'].filter(function(k){return !String(i[k]||'').trim();});}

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
  // 추가 스타일은 원래 입력 칸처럼 잠금 해제 (CenterLight 출석 양식은 보호된 시트)
  var added={};function addXf(numFmtId){if(added[numFmtId]!=null)return added[numFmtId];var count=xfList.length,xf='<xf numFmtId="'+numFmtId+'" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1" applyProtection="1"><alignment horizontal="center"/><protection locked="0"/></xf>';sx=sx.replace(/<cellXfs count="\d+"([^>]*)>([\s\S]*?)<\/cellXfs>/,function(_,a,b){return '<cellXfs count="'+(count+1)+'"'+a+'>'+b+xf+'</cellXfs>';});xfList.push(xf);added[numFmtId]=count;return count;}
  // 양식에 미리 만들어진 줄(입력 칸 서식·잠금 해제)을 그대로 살려서 값만 넣음
  var sd=(xml.match(/<sheetData>([\s\S]*)<\/sheetData>/)||[])[1]||'',tplRows={};
  (sd.match(/<row [\s\S]*?<\/row>|<row [^>]*\/>/g)||[]).forEach(function(rx){
    var rn=+(rx.match(/ r="(\d+)"/)||[])[1],styles={};
    (rx.match(/<c [^>]*>/g)||[]).forEach(function(c){var ref=(c.match(/ r="([A-Z]+)\d+"/)||[])[1],st=(c.match(/ s="(\d+)"/)||[])[1];if(ref&&st!=null){var ci=0;for(var k=0;k<ref.length;k++)ci=ci*26+(ref.charCodeAt(k)-64);styles[ci-1]=st;}});
    tplRows[rn]={xml:rx,styles:styles,attrs:((rx.match(/^<row ([^>]*?)\/?>/)||[])[1]||'').replace(/\s*r="\d+"/,'').replace(/\s*spans="[^"]*"/,'')};
  });
  var header=(tplRows[1]&&tplRows[1].xml)||'';
  var styleAt=function(r,ci){var t=tplRows[r]||tplRows[2];return t&&t.styles[ci]!=null?t.styles[ci]:colStyle[ci];};
  var maxCol=0,body=rows.map(function(cells,ri){
    var r=ri+2;maxCol=Math.max(maxCol,cells.length);
    var t=tplRows[r]||tplRows[2],attrs=t&&t.attrs?' '+t.attrs.trim():'';
    var filled={};cells.forEach(function(c,ci){if(c!=null&&c.s!=='')filled[ci]=1;});
    var out=cells.map(function(c,ci){
      var ref=clColLetter(ci)+r,st=styleAt(r,ci),sAttr=function(x){return x!=null?' s="'+x+'"':'';};
      if(c==null||c.s==='')return st!=null?'<c r="'+ref+'"'+sAttr(st)+'/>':'';
      if(c.d!=null){var ds=st!=null&&isDate(st)?st:addXf(14);return '<c r="'+ref+'"'+sAttr(ds)+'><v>'+clDateSerial(c.d)+'</v></c>';}
      if(c.tm!=null){var f=clTimeFraction(c.tm);if(f==null)return '';var ts=st!=null&&isTime(st)?st:addXf(18);return '<c r="'+ref+'"'+sAttr(ts)+'><v>'+f+'</v></c>';}
      if(c.n!=null)return '<c r="'+ref+'"'+sAttr(st)+'><v>'+Number(c.n)+'</v></c>';
      return '<c r="'+ref+'"'+sAttr(st)+' t="inlineStr"><is><t xml:space="preserve">'+clXmlEsc(c.s)+'</t></is></c>';
    }).join('');
    // 양식 줄에 있지만 우리가 안 쓰는 칸(서식만 있는 칸)도 남김
    if(t)Object.keys(t.styles).forEach(function(k){k=+k;if(k>=cells.length)out+='<c r="'+clColLetter(k)+r+'" s="'+t.styles[k]+'"/>';});
    return '<row r="'+r+'"'+attrs+'>'+out+'</row>';
  }).join('');
  // 데이터 아래의 빈 양식 줄(입력 칸)은 그대로 둠 — 엑셀에서 직접 추가 입력 가능
  var rest=Object.keys(tplRows).map(Number).filter(function(n){return n>rows.length+1;}).sort(function(a,b){return a-b;}).map(function(n){return tplRows[n].xml;}).join('');
  xml=xml.replace(/<sheetData>[\s\S]*<\/sheetData>|<sheetData\/>/,'<sheetData>'+header+body+rest+'</sheetData>');
  var dm=xml.match(/<dimension ref="A1:([A-Z]+)(\d+)"/),lastCol=dm?dm[1]:clColLetter(Math.max(maxCol-1,0)),lastRow=Math.max(rows.length+1,dm?+dm[2]:0);
  xml=xml.replace(/<dimension ref="[^"]*"\/>/,'<dimension ref="A1:'+lastCol+lastRow+'"/>');
  sheet.data=enc.encode(xml);styles.data=enc.encode(sx);
  return clZip(files);
}
function clDownload(blob,name){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1500);}
function clFilePrefix(){return String((CL_INFO&&CL_INFO.acsName)||'NumberOne').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');}

// ══════════════════════════════════════════════════════════════
// 활동 목록 (settings 'cl_activities') — 화면은 한국어, 엑셀은 영어
// ══════════════════════════════════════════════════════════════
//  cl = 새 양식 R~T칸의 CenterLight 분류 (CL_ACT_CATS 중 하나)
var CL_ACT_DEFAULT=[['빙고','Bingo','Bingo'],['피아노','Piano','Social (Staff Lead)'],['미술','Art','Arts & Crafts'],['공예','Crafts','Arts & Crafts'],['신문토론','Newspaper Discussion','Social (Staff Lead)'],['당구','Billiards','Physical Game'],['성악','Vocal Music','Karaoke'],['노래교실','Singing Class','Karaoke'],['보드게임','Board Games','Cognitive Games'],['바둑','Baduk (Go)','Cognitive Games'],['장기','Janggi (Korean Chess)','Cognitive Games'],['노래방','Karaoke','Karaoke'],['핸드폰 수업','Smartphone Class','Social (Staff Lead)'],['컴퓨터 수업','Computer Class','Social (Staff Lead)']].map(function(x){return {ko:x[0],en:x[1],cl:x[2]};});
var CL_ACTS=CL_ACT_DEFAULT.map(function(a){return Object.assign({},a);});
function clActEn(ko){var a=CL_ACTS.find(function(x){return x.ko===ko;});return a?a.en:'';}
function clDefaultCat(ko){var a=CL_ACT_DEFAULT.find(function(x){return x.ko===ko;});return a?a.cl:'';}
function clActCat(ko){var a=CL_ACTS.find(function(x){return x.ko===ko;});var c=a&&a.cl;return CL_ACT_CATS.indexOf(c)>=0?c:'';}
// 예전에 저장된 활동 목록에는 분류가 없음 → 기본 목록에 있는 활동은 기본 분류로
function clFillCats(list){(list||[]).forEach(function(a){if(a&&a.cl==null)a.cl=clDefaultCat(a.ko);});return list;}
function clPickCat(title,cur){
  var n=parseInt(prompt(title+'\n\n'+CL_ACT_CATS.map(function(c,i){return (i+1)+'. '+c+(c===cur?'  ← 지금':'');}).join('\n'),cur?String(CL_ACT_CATS.indexOf(cur)+1):'')||'',10);
  return n>=1&&n<=CL_ACT_CATS.length?CL_ACT_CATS[n-1]:'';
}
async function clSaveActs(){await SheetsAPI.upsert('settings','Key','cl_activities',{'Key':'cl_activities','Value':JSON.stringify(CL_ACTS),'수정시각':new Date().toISOString()});}
async function clAddActivity(){
  var ko=(prompt('새 활동 이름 (한국어)')||'').trim();if(!ko)return '';
  if(CL_ACTS.some(function(a){return a.ko===ko;})){alert('이미 있는 활동입니다.');return ko;}
  var en=(prompt('"'+ko+'"의 영어 이름 (서비스 노트에 쓰입니다)')||'').trim();if(!en)return '';
  var cat=clPickCat('"'+ko+'"의 CenterLight 분류를 번호로 고르세요 (출석 엑셀 R~T칸)','');if(!cat){alert('분류를 고르지 않아 추가하지 않았습니다.');return '';}
  CL_ACTS.push({ko:ko,en:en,cl:cat});
  try{await clSaveActs();}catch(e){CL_ACTS.pop();alert('활동 목록 저장 실패: '+e.message);return '';}
  return ko;
}
async function clEditActivityNames(){
  var list=CL_ACTS.map(function(a,i){return (i+1)+'. '+a.ko+' → '+a.en+' · '+(clActCat(a.ko)||'분류 없음');}).join('\n');
  var n=parseInt(prompt('고칠 활동 번호를 입력하세요 (영어 이름 · CenterLight 분류):\n\n'+list)||'',10);if(!(n>=1&&n<=CL_ACTS.length))return;
  var a=CL_ACTS[n-1],en=(prompt('"'+a.ko+'"의 영어 이름 (그대로 두려면 확인)',a.en)||'').trim()||a.en;
  var cat=clPickCat('"'+a.ko+'"의 CenterLight 분류 번호 (출석 엑셀 R~T칸)',clActCat(a.ko))||clActCat(a.ko);
  if(en===a.en&&cat===(a.cl||''))return;
  var old={en:a.en,cl:a.cl};a.en=en;a.cl=cat;
  try{await clSaveActs();}catch(e){a.en=old.en;a.cl=old.cl;alert('저장 실패: '+e.message);return;}
  CL_STATE.rows.forEach(clRecheck);clRenderPreview();
}

// ══════════════════════════════════════════════════════════════
// 멤버별 기본값 (settings 'cl_member_defaults') — 새 양식 O 식사 도움 · P 개인 위생 · Q 사회활동
//  처음에는 모두 No / No / Active. 그날만 다르면 표에서 바꿈 (그날 기록에 저장)
// ══════════════════════════════════════════════════════════════
var CL_MDEF={};
function clMDef(mid){var d=CL_MDEF[String(mid)]||{};return {mealHelp:d.mealHelp||'No',care:d.care||'No',socLevel:d.socLevel||'Active'};}
async function clSetMemberDefault(mid,field,val){
  mid=String(mid);var prev=CL_MDEF[mid]?Object.assign({},CL_MDEF[mid]):null;
  CL_MDEF[mid]=Object.assign({},CL_MDEF[mid]||{});CL_MDEF[mid][field]=val;
  try{await SheetsAPI.upsert('settings','Key','cl_member_defaults',{'Key':'cl_member_defaults','Value':JSON.stringify(CL_MDEF),'수정시각':new Date().toISOString()});clStatus('✅ 멤버 기본값 저장됨');}
  catch(e){if(prev)CL_MDEF[mid]=prev;else delete CL_MDEF[mid];alert('기본값을 저장하지 못했습니다: '+(e.message||e));}
  CL_STATE.rows.forEach(function(r){if(String(r.mid)===mid){clApplyDefaults(r);clRecheck(r);}});
  clRenderPreview();
}

// ══════════════════════════════════════════════════════════════
// 하루치 자료: 출결(앱) + 그날 CenterLight 기록(settings 'cl_day_YYYY-MM-DD')
//  · Y/N·시간·결석 사유 → 앱 출결에 저장 (총인원과 같은 기록)
//  · 식사·식사 도움·개인 위생·사회활동·아침 체조·활동·Notes → 그날 CenterLight 기록에 저장 (앱 출결과 섞지 않음)
//  · 일일 활동 기록(일지 탭)과는 아직 연결하지 않음
// ══════════════════════════════════════════════════════════════
var CL_STATE={iso:'',rows:[],totalOnSite:0,unmarkedAll:0,day:{act:'',rows:{}},warnings:[]};

function clRecount(){
  var S=CL_STATE,recs=getRec(S.iso),total=0,un=0,excl=S.excl||{};
  MEMBERS.forEach(function(m){var r=recs[String(m.id)]||{};if(r.status==='in'||r.status==='late')total++;else if(!r.status&&!excl[m.id]&&scheduledOn(m,S.iso))un++;});
  S.totalOnSite=total;S.unmarkedAll=un;
  S.clIn=S.rows.filter(function(r){return r.present;}).length;
  S.clOut=S.rows.filter(function(r){return r.status&&!r.present;}).length;
  S.warnings=un?['출석 예정인데 출석 표시가 안 된 멤버가 전체 '+un+'명 있습니다 (모든 보험). 출석 탭에서 결석을 표시하고 "나머지 전원 출석 확정"을 눌러야 총인원이 맞습니다.']:[];
}
// 출석자 기본값: 식사 Breakfast and Lunch · O/P/Q 멤버별 기본값 · 아침 체조 Yes(그날 체조를 안 했으면 위에서 끔) · 오늘 활동
function clApplyDefaults(row){
  var S=CL_STATE,day=S.day||{},d=(day.rows||{})[row.mid]||{},md=clMDef(row.mid);
  if(row.present){
    row.meals=d.meals!=null?d.meals:'Breakfast and Lunch';
    row.mealHelp=d.mealHelp!=null?d.mealHelp:md.mealHelp;
    row.care=d.care!=null?d.care:md.care;
    row.socLevel=d.socLevel!=null?d.socLevel:md.socLevel;
    row.exercise=d.exercise!=null?d.exercise:(day.noEx?'No':'Yes');
    row.act=d.act!=null?d.act:(day.act||'');
    row.act2=d.act2!=null?d.act2:(day.act2||'');
  }else{row.meals=row.status?'No Meals':'';row.mealHelp=row.status?'No':'';row.care=row.status?'No':'';row.socLevel='';row.exercise='';row.act='';row.act2='';}
  row.notes=d.notes||'';
}
// 새 양식 R~T칸: 아침 체조(Gentle Exercise) + 활동 A·B의 CenterLight 분류 (같은 분류는 한 번만)
function clRowCats(row){
  var cats=[],miss=[];if(!row.present)return {cats:cats,miss:miss};
  if(row.exercise==='Yes')cats.push('Gentle Exercise');
  [row.act,row.act2].forEach(function(ko){if(!ko)return;var c=clActCat(ko);if(!c){miss.push(ko);return;}if(cats.indexOf(c)<0)cats.push(c);});
  return {cats:cats.slice(0,3),miss:miss};
}
// 새 양식 U칸: 그날 센터 차량(배차 회차, 택시 포함)을 한 번이라도 탔으면 Yes
function clRowRode(row){
  if(!row.present)return false;var mid=String(row.mid);
  return (CL_STATE.runs||[]).some(function(run){return (run.mids||[]).indexOf(mid)>=0&&clTripEff(run,mid).res==='ride';});
}
async function clGather(iso){
  if(typeof _attReady!=='undefined'&&!_attReady[iso]){var ok=await loadAttFromSheets(iso,{quiet:true});if(!ok&&!_attReady[iso])throw new Error('출결 기록을 불러오지 못했습니다. 열려 있는 다른 창을 닫고 다시 시도해주세요.');}
  var recs=getRec(iso),excl={};try{excl=await loadAttendanceExclusions(iso);}catch(e){}
  var set=await SheetsAPI.read('settings'),srows=(set&&set.ok&&set.data)||[];
  // 다른 기기에서 저장한 최신 내용 기준으로 저장하도록 (다시 불러오기 = 최신 원본)
  try{if(typeof WriteGuard!=='undefined')WriteGuard.adopt(set,function(){});}catch(e){}
  var dayRow=srows.find(function(r){return String(r['Key']||'')==='cl_day_'+iso;}),actRow=srows.find(function(r){return String(r['Key']||'')==='cl_activities';});
  var day={act:'',rows:{}};if(dayRow&&dayRow['Value']){try{day=Object.assign(day,JSON.parse(dayRow['Value']));}catch(e){}}
  if(actRow&&actRow['Value']){try{var list=JSON.parse(actRow['Value']);if(Array.isArray(list)&&list.length)CL_ACTS=list;}catch(e){}}
  clFillCats(CL_ACTS);
  var mdRow=srows.find(function(r){return String(r['Key']||'')==='cl_member_defaults';});CL_MDEF={};
  if(mdRow&&mdRow['Value']){try{var md=JSON.parse(mdRow['Value']);if(md&&typeof md==='object')CL_MDEF=md;}catch(e){}}
  if(!day.runs)day.runs={};if(!day.runBy)day.runBy={};if(!day.trip)day.trip={};if(!day.keep)day.keep={};if(!day.runInc)day.runInc={};
  CL_STATE={iso:iso,rows:[],totalOnSite:0,unmarkedAll:0,day:day,excl:excl,warnings:[],runs:[]};
  // 그날 배차 회차 (CenterLight 멤버가 탄 회차만) — 차량별 도착·출발 시간 입력용
  try{
    var tr=await Promise.all([SheetsAPI.readByRange('transportation',iso,iso),typeof loadVehicleFleetFromSheets==='function'?loadVehicleFleetFromSheets():null]);
    var trecs=(tr[0]&&tr[0].ok&&Array.isArray(tr[0].data))?tr[0].data:[],cancel={};
    trecs.forEach(function(t){if(t['그룹']==='캔슬')trpRiders(t).forEach(function(x){cancel[x.id]=1;});});
    var trips=trecs.filter(function(t){return t['그룹']!=='캔슬'&&trpISO(t['날짜'])===iso;});
    // 차량별 회차 (Van2 2차) — CenterLight 멤버가 없는 회차까지 세어서 번호를 매김
    var infos=typeof trpTripInfos==='function'?trpTripInfos(trips.map(function(t){return {raw:t['차량'],dir:t['방향'],date:iso};})):[];
    trips.forEach(function(t,k){
      var ids=trpRiders(t).filter(function(x){return x.m&&x.m.ins==='CLP'&&!cancel[x.id];}).map(function(x){return String(x.id);});
      if(!ids.length)return;
      var vi=trpVehicleInfo(t['차량'],trpDriverName(t['운전자'])),info=infos[k]||null,raw=String(t['차량']||'');
      CL_STATE.runs.push({id:String(t['ID']||(t['방향']+'_'+t['차량'])),dir:t['방향']==='하원'?'out':'in',
        label:info?trpTripLabel(info):(vi.label||raw),labelEn:info?trpTripLabel(info,true):(vi.label||raw),
        vehEn:info&&info.fleet?trpSpacedVehicle(info.veh):(info&&info.taxi?info.veh:(vi.label||raw)),
        info:info||{raw:raw,veh:vi.base||raw,n:0},driver:vi.driver||'',vi:vi,mids:ids});
    });
    // 오전 먼저, 차량 순서(Van1 → Van2 → Minivan …), 같은 차는 1차 → 2차 → 3차
    CL_STATE.runs.sort(clRunCompare);
  }catch(e){CL_STATE.runsError=e.message||String(e);}
  // 그 날짜 기준 멤버 정보 (보험사·CenterLight ID·요일 변경 이력 반영)
  MEMBERS.map(function(m){return typeof memberOn==='function'?memberOn(m,iso):m;}).filter(function(m){return m.ins==='CLP';}).forEach(function(m){
    var r=recs[m.id]||{},st=r.status||(excl[m.id]&&excl[m.id].status)||'',fromExcl=!r.status&&!!st;
    if(!st&&!scheduledOn(m,iso))return;
    var nm=clNames(m),ex=fromExcl?excl[m.id]:null;
    var row={mid:m.id,kr:m.kr,last:nm.last,first:nm.first,city:clCity(m),clId:String(m.mltc||'').trim(),status:st,present:st==='in'||st==='late',
      fromExcl:fromExcl,excl:ex,timeIn:normTime(r.signIn),timeOut:normTime(r.signOut),reason:clReasonNorm((ex&&ex.raw?String(ex.raw['결석사유']||''):r.clReason)||''),problems:[]};
    if(st&&!row.present&&!row.reason)row.reason=clDefaultReason(st);
    var amRs=CL_STATE.runs.filter(function(x){return x.dir==='in'&&x.mids.indexOf(String(m.id))>=0;}),pmRs=CL_STATE.runs.filter(function(x){return x.dir==='out'&&x.mids.indexOf(String(m.id))>=0;});
    var amR=amRs[0],pmR=pmRs[0];
    row.amRun=amR?amR.id:'';row.pmRun=pmR?pmR.id:'';row.amLabel=amR?amR.label:'';row.pmLabel=pmR?pmR.label:'';row.amRunCount=amRs.length;row.pmRunCount=pmRs.length;
    row.noRideAM=!!r.noRideAM;row.noRidePM=!!r.noRidePM;
    clApplyDefaults(row);clRecheck(row);CL_STATE.rows.push(row);
  });
  CL_STATE.rows.sort(function(a,b){return (a.last+a.first).localeCompare(b.last+b.first);});
  clRecount();
  return CL_STATE;
}
// 줄마다 '확인 필요' 다시 계산
function clRecheck(row){
  var p=[],S=CL_STATE,day=S.day||{};
  if(!row.clId)p.push('CenterLight ID(MLTC ID) 없음');
  if(!row.status)p.push('Y/N 선택');
  else if(row.present){
    if(!row.timeIn)p.push('Time In 없음');
    if(!row.timeOut)p.push('Time Out 없음');
    if(row.timeIn&&row.timeOut&&row.timeOut<=row.timeIn)p.push('Time Out이 Time In보다 빠름');
    var ac=clRowCats(row);
    ac.miss.forEach(function(ko){p.push('활동 "'+ko+'" CenterLight 분류 없음 — 활동 이름·분류 고치기');});
    if(!ac.cats.length&&!ac.miss.length)p.push('활동 없음 (R칸) — 오늘 활동·아침 체조 확인');
  }else if(!row.reason)p.push('결석 사유 선택');
  // 차량 회차별 검사 (오전·오후)
  [['in','AM',row.amRun,row.amRunCount,row.noRideAM,'timeIn'],['out','PM',row.pmRun,row.pmRunCount,row.noRidePM,'timeOut']].forEach(function(x){
    var dir=x[0],tag=x[1],runId=x[2],cnt=x[3],noRide=x[4],tk=x[5];
    if(cnt>1)p.push(tag+' 배차 중복 ('+cnt+'개 회차)');
    if(!runId){if(row.present&&!noRide&&(S.runs||[]).length)p.push(tag+' 배차 없음 — 차량 미이용(혼자/가족)인지 확인');return;}
    var run=(S.runs||[]).find(function(r){return r.id===runId;})||{id:runId,dir:dir};
    var rt=normTime((day.runs||{})[runId]||''),keep=((day.keep||{})[row.mid]||{})[dir],mine=normTime(row[tk]);
    if(row.present&&rt&&!keep&&!noRide&&mine&&mine!==rt)p.push(tag+' 차량 시간과 다름 (차량 '+clTime12(rt)+' / 입력 '+clTime12(mine)+')');
    // 메모지 검사: 그 회차에 메모지 내용을 넣기 시작한 뒤에만 (기본값만 있을 때는 검사하지 않음)
    if(!row.status||!clRunHasTrip(runId))return;
    var tr=clTripEff(run,row.mid);
    if(tr.res==='ride'){
      if(!row.present)p.push(tag+' 차량 탑승인데 결석');
      if(!tr.t)p.push(tag+(dir==='in'?' 집 픽업 시간 빈칸':' 집 하차 시간 빈칸'));
      if(tr.belt==='N'&&!String(tr.why||'').trim())p.push(tag+' 안전벨트 N 사유·조치 없음');
      if(tr.t&&rt&&dir==='in'&&tr.t>rt)p.push('AM 픽업('+clTime12(tr.t)+')이 센터 도착('+clTime12(rt)+')보다 늦음');
      if(tr.t&&rt&&dir==='out'&&tr.t<rt)p.push('PM 집 하차('+clTime12(tr.t)+')가 센터 출발('+clTime12(rt)+')보다 빠름');
    }else if(tr.res==='noshow'){if(row.present)p.push(tag+' No-show인데 출석 — 혼자·가족으로 왔는지 확인');}
    else if(tr.res==='self'){if(!row.present)p.push(tag+' 혼자·가족인데 결석');}
    else if(tr.res==='absent'){if(row.present)p.push(tag+' 차량 결과가 결석인데 출석 — 실제로 탔는지 확인');}
  });
  row.problems=p;return row;
}
// 메모지에 직접 입력한 값 (기본값은 저장하지 않음)
function clTrip(runId,mid){var d=(CL_STATE.day||{}).trip||{};return (d[runId]||{})[mid]||{};}
// 그 회차에 메모지 내용을 넣기 시작했는지 — 기본값과 다른 값만 셈
//  (시간 · 기본값과 다른 결과 · 벨트 N · 사유 · 지연). 예전에 골라 둔 '탑승'·'Y'는 기본값과 같아서 세지 않음
function clRunHasTrip(runId){
  var S=CL_STATE,d=((S.day||{}).trip||{})[runId]||{},run=(S.runs||[]).find(function(x){return x.id===runId;})||{id:runId,dir:''};
  return Object.keys(d).some(function(mid){
    var t=d[mid]||{};
    if(t.t||t.late||String(t.why||'').trim())return true;
    if(t.res&&t.res!==(clTripDefault(run,mid).res||''))return true;
    return !!(t.belt&&t.belt!=='Y');
  });
}
// 차량 결과 기본값: 출석 + 그 방향 차량 이용 → 탑승(벨트 Y) / 차량 미이용 → 혼자·가족 / 결석 → 결석 / 출석 미표시 → 없음
function clTripDefault(run,mid){
  var r=(CL_STATE.rows||[]).find(function(x){return x.mid===mid;});
  if(!r||!r.status)return {};
  if(run.dir==='in'?r.noRideAM:r.noRidePM)return {res:'self'};
  if(!r.present)return {res:'absent'};
  return {res:'ride'};
}
// 화면·인쇄에 쓰는 값 = 메모지에서 입력한 값, 없으면 기본값
function clTripEff(run,mid){
  var s=clTrip(run.id,mid),d=clTripDefault(run,mid);
  var e={t:normTime(s.t||''),res:s.res||d.res||'',belt:s.belt||'',why:s.why||'',late:!!s.late};
  if(e.res==='ride'){if(!e.belt)e.belt='Y';}else{e.belt='';e.why='';e.late=false;}
  return e;
}
// 그날 기준 주소의 도시 (City 칸 → 없으면 주소에서 → 없으면 ZIP)
function clCity(m){
  var c=String((m&&m.city)||'').trim();
  if(!c){var a=String((m&&m.addr)||''),x=a.match(/,\s*([A-Za-z][A-Za-z .'-]*?)\s*,?\s*(NY|New York)\b/i);if(x)c=x[1].trim();}
  if(!c&&m&&m.zip)c=String(m.zip).trim();
  return c;
}
// 같은 차의 회차끼리 시간 순서 검사 → {회차ID: [경고, …]}
//  오전: 다음 회차 첫 픽업이 앞 회차 센터 도착보다 빠름 / 센터 도착이 앞 회차보다 빠르거나 같음
//  오후: 다음 회차 센터 출발이 앞 회차 마지막 집 하차보다 빠름 / 센터 출발이 앞 회차보다 빠르거나 같음
//  시간이 없는 회차(CenterLight 멤버가 없는 회차 등)는 건너뛰고, 시간이 있는 앞 회차들과 비교
function clRunSeqIssues(){
  var S=CL_STATE,out={},groups={};
  (S.runs||[]).forEach(function(x){
    if(!x.info||!x.info.fleet||!x.info.n)return;
    var k=x.dir+'|'+String(x.info.veh).replace(/\s+/g,'').toLowerCase();
    (groups[k]=groups[k]||[]).push(x);
  });
  Object.keys(groups).forEach(function(k){
    var prevCenter=null,prevDrop=null; // {t, label}
    groups[k].sort(function(a,b){return a.info.n-b.info.n;}).forEach(function(x){
      var rt=normTime((S.day.runs||{})[x.id]||''),msgs=[];
      var times=x.mids.map(function(id){return clTripEff(x,id);}).filter(function(e){return e.res==='ride'&&e.t;}).map(function(e){return e.t;}).sort();
      if(x.dir==='in'){
        if(prevCenter&&times.length&&times[0]<prevCenter.t)msgs.push('첫 픽업 '+clTime12(times[0])+'이 '+prevCenter.label+' 센터 도착 '+clTime12(prevCenter.t)+'보다 빠름');
        if(prevCenter&&rt&&rt<=prevCenter.t)msgs.push('센터 도착 '+clTime12(rt)+'이 '+prevCenter.label+' 도착 '+clTime12(prevCenter.t)+(rt===prevCenter.t?'과 같음':'보다 빠름'));
      }else{
        if(prevDrop&&rt&&rt<prevDrop.t)msgs.push('센터 출발 '+clTime12(rt)+'이 '+prevDrop.label+' 마지막 집 하차 '+clTime12(prevDrop.t)+'보다 빠름');
        if(prevCenter&&rt&&rt<=prevCenter.t)msgs.push('센터 출발 '+clTime12(rt)+'이 '+prevCenter.label+' 출발 '+clTime12(prevCenter.t)+(rt===prevCenter.t?'과 같음':'보다 빠름'));
        var last=times.length?times[times.length-1]:'';
        if(last&&(!prevDrop||last>prevDrop.t))prevDrop={t:last,label:x.label};
      }
      if(rt&&(!prevCenter||rt>prevCenter.t))prevCenter={t:rt,label:x.label};
      if(msgs.length)out[x.id]=msgs;
    });
  });
  return out;
}
// 회차 순서: 오전 → 오후, 차량 순서(Van1 → Van2 → Minivan …), 같은 차는 1차 → 2차
function clRunCompare(a,b){
  if(a.dir!==b.dir)return a.dir==='in'?-1:1;
  if(typeof trpCompareTrips==='function'&&a.info&&b.info)return trpCompareTrips(a.info,b.info)||String(a.id).localeCompare(String(b.id));
  return String(a.label).localeCompare(String(b.label));
}
// 그날 CenterLight 기록 저장 (잠깐 모았다가 한 번에)
var _clDayTimer=null,_clDaySaving=false;
function clDayChanged(i,field,val){
  var r=CL_STATE.rows[i];if(r)r[field]=val;
  if(r){var d=CL_STATE.day.rows[r.mid]=CL_STATE.day.rows[r.mid]||{};d[field]=val;}
  clQueueDaySave();
  if(r&&['act','act2','exercise'].indexOf(field)>=0){clRecheck(r);clRenderPreview();}
}
function clQueueDaySave(){clearTimeout(_clDayTimer);var st=document.getElementById('cl-status');if(st)st.textContent='저장 대기…';_clDayTimer=setTimeout(clSaveDay,800);}
async function clSaveDay(){
  if(_clDaySaving){clQueueDaySave();return;}
  _clDaySaving=true;var st=document.getElementById('cl-status'),S=CL_STATE;
  try{await SheetsAPI.upsert('settings','Key','cl_day_'+S.iso,{'Key':'cl_day_'+S.iso,'Value':JSON.stringify(S.day),'수정시각':new Date().toISOString()});if(st)st.textContent='✅ 저장됨';}
  catch(e){if(st)st.textContent='❌ 저장 실패: '+(e.message||e)+' — 다시 불러오기 후 다시 입력해주세요';}
  finally{_clDaySaving=false;}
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
  p.innerHTML='<div style="max-width:1150px;margin:0 auto;padding:14px 14px 40px">'
    +'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px"><div style="font-size:18px;font-weight:800">📤 CenterLight 일일 제출</div><button class="btn-sm" onclick="closeCenterLightPanel()">✕ 닫기</button></div>'
    +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><input type="date" class="m-input" id="cl-date" value="'+iso+'" style="max-width:180px" onchange="clReload()"><button class="btn-sm" onclick="clReload()">↻ 다시 불러오기</button><span id="cl-status" style="font-size:12px;color:#8E8E93"></span></div>'
    +'<div id="cl-body"></div></div>';
  await clReload();
}
function closeCenterLightPanel(){
  if(_clDayTimer){clearTimeout(_clDayTimer);_clDayTimer=null;clSaveDay();}
  var p=document.getElementById('cl-panel');if(p){p.style.display='none';p.innerHTML='';}document.body.style.overflow='';
  if(typeof renderAtt==='function')renderAtt();
}
async function clReload(){
  await clFlushDay();
  var iso=(document.getElementById('cl-date')||{}).value||todayISO,st=document.getElementById('cl-status'),warn='';
  if(st)st.textContent='⏳ 불러오는 중…';
  // 출결은 항상 서버에서 다시 읽음 — 다른 창·기기에서 바뀐 내용 + 저장할 때 쓰는 최신 원본
  if(typeof loadAttFromSheets==='function'){var fresh=await loadAttFromSheets(iso,{quiet:true});if(!fresh)warn='⚠️ 출결을 서버에서 새로 읽지 못했습니다 (출석 탭에서 저장·편집 중인 내용이 있음). 그것을 마친 뒤 ↻ 다시 불러오기를 눌러주세요.';}
  try{await Promise.all([CL_INFO?Promise.resolve(CL_INFO):clLoadInfo(),clGather(iso)]);if(st)st.textContent=warn;clRenderPreview();}
  catch(e){if(st)st.textContent='❌ '+(e.message||e);}
}
function clSel(id,opts,val,onch,blank,style){return '<select id="'+id+'" onchange="'+onch+'" style="font-size:12px;padding:3px;max-width:150px;'+(style||'')+'">'+(blank===false?'':'<option value=""></option>')+opts.map(function(o){var v=typeof o==='string'?o:o[0],t=typeof o==='string'?o:o[1];return '<option value="'+clEsc(v)+'"'+(v===val?' selected':'')+'>'+clEsc(t)+'</option>';}).join('')+'</select>';}
// 이름 옆 도시 (화면에만 — 인쇄물에는 넣지 않음)
function clCityTag(r){return r&&r.city?'<span style="font-size:10px;color:#0F6E56;background:#E1F5EE;border-radius:4px;padding:0 4px;white-space:nowrap">'+clEsc(r.city)+'</span>':'';}
function clActOptions(){return CL_ACTS.map(function(a){return [a.ko,a.ko];});}
function clRenderPreview(){
  var b=document.getElementById('cl-body');if(!b)return;
  var S=CL_STATE,info=CL_INFO||clDefaultInfo(),miss=clInfoMissing();
  var probs=S.rows.filter(function(r){return r.problems.length;}).length;
  var infoHTML='<details '+(miss.length?'open':'')+' style="background:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px"><summary style="font-weight:700;cursor:pointer">🏢 센터 정보 (양식 A~E칸)'+(miss.length?' <span style="color:#C0392B">— 빈칸 '+miss.length+'개</span>':' ✓')+'</summary>'
    +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px">'
    +[['acsName','ACS Name (센터 이름)'],['director','Program Director'],['submitter','Submitter (제출자 이름)'],['submitterTitle','제출자 직함'],['address','ACS Address'],['taxId','Tax ID'],['recSupervisor','CenterLight Recreation Supervisor 이름 (여러 명이면 쉼표)'],['recSupervisorContact','Supervisor 연락처 (전화/이메일)'],['transportSupervisor','차량 로그 Supervisor (우리 쪽 서명자)']]
      .map(function(f){return '<label style="font-size:11px;color:#555">'+f[1]+'<input class="m-input" id="cl-i-'+f[0]+'" value="'+clEsc(info[f[0]]||'')+'" style="font-size:13px;margin-top:2px"></label>';}).join('')
    +'</div><div style="margin-top:8px;display:flex;gap:8px;align-items:center"><button class="btn-sm" onclick="clSaveInfo().catch(function(e){alert(\'저장 실패: \'+e.message)})">저장</button><span id="cl-info-status" style="font-size:12px;color:#34C759"></span></div></details>';
  var warn=S.warnings.map(function(w){return '<div style="background:#FFF4E5;border:1px solid #FFD8A8;color:#8A4B00;border-radius:10px;padding:8px 10px;font-size:12px;margin-bottom:6px">⚠️ '+clEsc(w)+'</div>';}).join('');
  var actSel=function(key){var v=S.day[key]||'';return '<select id="cl-day-'+key+'" onchange="clSetDayAct(this.value,\''+key+'\')" style="font-size:14px;padding:5px 8px"><option value="">— '+(key==='act'?'활동 A':'활동 B')+' —</option>'+CL_ACTS.map(function(a){return '<option value="'+clEsc(a.ko)+'"'+(a.ko===v?' selected':'')+'>'+clEsc(a.ko)+'</option>';}).join('')+'<option value="__add">+ 활동 추가</option></select>';};
  var catTxt=function(ko){if(!ko)return '';var c=clActCat(ko);return c?'→ '+clEsc(c):'<span style="color:#C0392B">→ 분류 없음</span>';};
  var actBar='<div style="background:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:14px">🎯 오늘 활동</b>'
    +'<label style="font-size:13px;display:flex;align-items:center;gap:4px"><input type="checkbox" id="cl-day-ex"'+(S.day.noEx?'':' checked')+' onchange="clSetDayEx(this.checked)"> 아침 체조 (Gentle Exercise)</label>'
    +actSel('act')+'<span style="font-size:12px;color:#666">'+catTxt(S.day.act)+'</span>'
    +actSel('act2')+'<span style="font-size:12px;color:#666">'+catTxt(S.day.act2)+'</span>'
    +'<button class="btn-sm" onclick="clEditActivityNames()">활동 이름·분류 고치기</button></div>'
    +'<div style="font-size:11px;color:#888;margin-top:4px">고르면 출석자 전원에게 들어갑니다. 참여 안 한 멤버만 아래 줄에서 바꾸세요. 엑셀 R~T칸 = 아침 체조 + 활동 A·B의 CenterLight 분류 (같은 분류는 한 번만).</div></div>';
  // 멤버별 기본값 (O·P·Q) — 그날 명단의 멤버
  var mdHTML=S.rows.length?'<details style="background:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px"><summary style="font-weight:700;cursor:pointer">👤 멤버별 기본값 — O 식사 도움 · P 개인 위생 · Q 사회활동</summary>'
    +'<div style="font-size:11px;color:#666;margin:6px 0">처음에는 모두 No / No / Active입니다. 식사·개인 위생 도움이 필요한 분, 조용히 지켜보며 참여하는 분(Passive)만 바꾸세요. 여기서 바꾸면 앞으로 모든 날짜의 기본값이 되고, 그날만 다르면 아래 표에서 바꾸세요.</div>'
    +'<table style="border-collapse:collapse;font-size:12px"><thead><tr style="background:#F2F2F7"><th style="padding:4px 8px;text-align:left">Participant</th><th style="padding:4px 8px">O 식사 도움</th><th style="padding:4px 8px">P 개인 위생</th><th style="padding:4px 8px">Q 사회활동</th></tr></thead><tbody>'
    +S.rows.map(function(r,i){var md=clMDef(r.mid),mid=clEsc(r.mid);
      return '<tr style="border-top:1px solid #eee"><td style="padding:4px 8px">'+clEsc(r.last)+', '+clEsc(r.first)+' <span style="color:#888;font-size:10px">'+clEsc(r.kr)+'</span></td>'
        +'<td style="padding:4px 8px">'+clSel('cl-md-o-'+i,CL_YN,md.mealHelp,'clSetMemberDefault(\''+mid+'\',\'mealHelp\',this.value)',false)+'</td>'
        +'<td style="padding:4px 8px">'+clSel('cl-md-p-'+i,CL_YN,md.care,'clSetMemberDefault(\''+mid+'\',\'care\',this.value)',false)+'</td>'
        +'<td style="padding:4px 8px">'+clSel('cl-md-q-'+i,CL_SOC,md.socLevel,'clSetMemberDefault(\''+mid+'\',\'socLevel\',this.value)',false)+'</td></tr>';
    }).join('')+'</tbody></table></details>':'';
  var table=S.rows.length?'<div style="overflow:auto;background:#fff;border-radius:12px"><table style="border-collapse:collapse;width:100%;font-size:12px;min-width:1350px"><thead><tr style="background:#E9EEF6">'
    +['Participant','CL ID','Y/N','Absence Reason','Time In','Time Out','N 식사','O 식사 도움','P 개인 위생','Q 사회활동','아침 체조','활동 A','활동 B','U 차량','Notes (내부)','확인 필요'].map(function(h){return '<th style="padding:6px;text-align:left;border-bottom:1px solid #ccd">'+h+'</th>';}).join('')+'</tr></thead><tbody>'
    +S.rows.map(function(r,i){
      var yn=!r.status?'':(r.present?'Y':'N');
      var ynCell=r.fromExcl?'<b>N</b><div style="font-size:10px;color:#888">기간 부재<br>출석 탭에서 변경</div>':clSel('cl-yn-'+i,['Y','N'],yn,'clSetYN('+i+',this)');
      var ac=clRowCats(r),cats=ac.cats.length?'<div style="font-size:10px;color:#0C447C;margin-top:2px">R~T: '+clEsc(ac.cats.join(' · '))+'</div>':'';
      var ch=function(id,opts,field){return clSel('cl-'+id+'-'+i,opts,r[field],'clDayChanged('+i+',\''+field+'\',this.value)',false);};
      return '<tr style="border-bottom:1px solid #eee'+(r.problems.length?';background:#FFF8F0':'')+'">'
        +'<td style="padding:5px"><b>'+clEsc(r.last)+', '+clEsc(r.first)+'</b> '+clCityTag(r)+'<div style="color:#888;font-size:10px">'+clEsc(r.kr)+'</div><div style="color:#0C447C;font-size:10px">'+(r.amLabel||r.pmLabel?clEsc((r.amLabel?'AM '+r.amLabel:'')+(r.amLabel&&r.pmLabel?' / ':'')+(r.pmLabel?'PM '+r.pmLabel:'')):(r.present?'<span style="color:#B35900">배차 없음 — 시간 개별 입력</span>':''))+'</div></td>'
        +'<td>'+clEsc(r.clId||'—')+'</td><td>'+ynCell+'</td>'
        +'<td>'+(r.status&&!r.present?clSel('cl-r-'+i,CL_ABSENCE_REASONS,r.reason,'clSetReason('+i+',this.value)')+(r.fromExcl&&r.excl?'<div style="font-size:10px;color:#888">('+clEsc(clUSDate(r.excl.start))+(r.excl.end?' ~ '+clEsc(clUSDate(r.excl.end)):' ~')+') 기간 전체</div>':''):'')+'</td>'
        +'<td>'+(r.present?'<input type="time" value="'+clEsc(r.timeIn)+'" onchange="clSetTime('+i+',\'in\',this)" style="font-size:12px;width:100px">'+clKeepBox(r,'in'):'')+'</td>'
        +'<td>'+(r.present?'<input type="time" value="'+clEsc(r.timeOut)+'" onchange="clSetTime('+i+',\'out\',this)" style="font-size:12px;width:100px">'+clKeepBox(r,'out'):'')+'</td>'
        +'<td>'+(r.present?ch('m',CL_MEALS,'meals'):clEsc(r.meals))+'</td>'
        +'<td>'+(r.present?ch('o',CL_YN,'mealHelp'):clEsc(r.mealHelp))+'</td>'
        +'<td>'+(r.present?ch('p',CL_YN,'care'):clEsc(r.care))+'</td>'
        +'<td>'+(r.present?ch('q',CL_SOC,'socLevel'):'')+'</td>'
        +'<td>'+(r.present?ch('e',CL_YN,'exercise'):'')+'</td>'
        +'<td>'+(r.present?clSel('cl-a-'+i,clActOptions(),r.act,'clDayChanged('+i+',\'act\',this.value)'):'')+'</td>'
        +'<td>'+(r.present?clSel('cl-b-'+i,clActOptions(),r.act2,'clDayChanged('+i+',\'act2\',this.value)')+cats:'')+'</td>'
        +'<td>'+(r.status?(clRowRode(r)?'<b style="color:#1A7A3C">Yes</b>':'No'):'')+'</td>'
        +'<td><input value="'+clEsc(r.notes)+'" placeholder="엑셀에 안 들어감" onchange="clDayChanged('+i+',\'notes\',this.value)" style="font-size:12px;width:120px"></td>'
        +'<td style="color:#C0392B;font-size:11px">'+clEsc(r.problems.join(' · '))+'</td></tr>';
    }).join('')+'</tbody></table></div>':'<div class="empty-msg">이 날짜에 출석 예정이거나 기록이 있는 CenterLight 멤버가 없습니다.</div>';
  var inc=(typeof incidents!=='undefined'?incidents:[]).filter(function(x){return String(x['날짜']||'').slice(0,10)===S.iso&&clIsCLMember(x['멤버ID'],S.iso);});
  b.innerHTML=infoHTML+warn+actBar+mdHTML+clRunsHTML()
    +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 10px"><div class="sbox" style="min-width:140px"><div class="sv c-green">'+S.totalOnSite+'</div><div class="sl">모든 보험 출석 인원 (앱 집계 · 제출 안 함)</div></div><div class="sbox" style="min-width:160px"><div class="sv c-blue">'+(S.clIn||0)+' <span style="font-size:15px;color:#8E8E93">/ 결석 '+(S.clOut||0)+'</span></div><div class="sl">CenterLight 출석 / 결석 (명단 '+S.rows.length+'명)</div></div><div class="sbox" style="min-width:140px"><div class="sv '+(probs?'c-red':'c-green')+'">'+probs+'</div><div class="sl">확인 필요한 줄</div></div></div>'
    +table
    +'<div style="font-size:11px;color:#666;margin:6px 2px 12px">Y/N·Time In/Out·결석 사유는 <b>앱 출결에 바로 저장</b>됩니다 (총인원에도 반영, 바꾼 내역은 서버 변경 기록에 남음). 종이 Sign-In Sheet·출석부에 적힌 대로만 입력하세요. 출석자 기본값: 식사 Breakfast and Lunch · O/P/Q는 멤버별 기본값 · 아침 체조 Yes · 오늘 활동. 실제와 다른 멤버만 바꾸세요 (자동 저장). U 차량은 위 차량 회차 기록(탑승)으로 정해집니다. Notes는 서비스 노트용이며 엑셀에는 들어가지 않습니다.</div>'
    +'<div style="background:#fff;border-radius:12px;padding:12px;margin-bottom:10px"><div style="font-weight:700;margin-bottom:8px">📊 엑셀 제출 (Monday 포털)</div><div style="display:flex;gap:8px;flex-wrap:wrap">'
    +'<button class="btn btn-primary" onclick="clExportAttendance()">Daily Attendance Report (.xlsx)</button></div>'
    +'<div style="font-size:11px;color:#666;margin-top:6px">12/17 안내: Daily Occupancy Attestation과 따로 내던 Transportation Log는 더 이상 내지 않습니다. Sign-In Sheet는 CenterLight 빈 양식에 손으로 씁니다.</div>'
    +(inc.length?'<div style="margin-top:10px;font-size:13px"><b>이 날짜 CenterLight 사고 '+inc.length+'건</b> (사고마다 파일 1개, Recreation Supervisor 두 분께 이메일): '+inc.map(function(x){return '<button class="btn-sm" onclick="clDownloadIncident(\''+clEsc(x['ID'])+'\')">'+clEsc(x['한글이름']||'')+' '+clEsc(x['시간']||'')+'</button>';}).join(' ')+'</div>':'<div style="margin-top:8px;font-size:12px;color:#888">이 날짜 CenterLight 멤버 사고 기록 없음</div>')
    +'</div>'
    +'<div style="background:#fff;border-radius:12px;padding:12px"><div style="font-weight:700;margin-bottom:8px">🖨️ 차량 기록 인쇄 (내부 보관·감사 대비 — CenterLight에 내지 않음)</div><div style="display:flex;gap:8px;flex-wrap:wrap">'
    +'<button class="btn btn-secondary" onclick="clPrintTripSheets(false)">🚐 운행 메모지 (아침, 기사용)</button>'
    +'<button class="btn btn-secondary" onclick="clPrintTripSheets(true)">🚐 차량 기록지 (최종, 기사 확인 서명)</button></div>'
    +'<div style="font-size:11px;color:#666;margin-top:6px">아침에 운행 메모지를 인쇄해 기사에게 주고(운행 중에 기록), 사무실에서 위 차량 회차에 입력한 뒤 최종 기록지를 인쇄해 기사 확인 서명을 받아 메모지와 함께 보관하세요. 감사 때 차량 기록(Transportation records)을 볼 수 있습니다.</div></div>';
}
// ══════════════════════════════════════════════════════════════
// 차량 회차: 센터 시간 · 운행 메모지 내용 입력 · 맞추기
//  저장: 그날 CenterLight 기록 (day.runs 센터 시간, day.trip 기사 메모 내용, day.keep 개별 시간 유지, day.runInc 회차 사고 건수)
// ══════════════════════════════════════════════════════════════
var CL_RES=[['ride','탑승'],['noshow','No-show'],['self','혼자·가족'],['absent','결석']];
// "AM · Van2 2차 · 운전자" (운전자 이름은 한 번만)
function clRunTitle(x){return (x.dir==='in'?'AM':'PM')+' · '+x.label+(x.driver?' · '+x.driver:'');}
function clRunMismatch(run){
  var S=CL_STATE,rt=normTime(S.day.runs[run.id]),key=run.dir==='in'?'timeIn':'timeOut';if(!rt)return [];
  return run.mids.map(function(id){return S.rows.find(function(r){return r.mid===id;});}).filter(function(r){
    if(!r||!r.present)return false;
    if(((S.day.keep[r.mid]||{})[run.dir]))return false;
    if(run.dir==='in'?r.noRideAM:r.noRidePM)return false;
    return normTime(r[key])!==rt;
  });
}
function clRunsHTML(){
  var S=CL_STATE;
  if(S.runsError)return '<div style="background:#FFF4E5;border-radius:10px;padding:8px 10px;font-size:12px;margin-bottom:10px">⚠️ 배차 기록을 불러오지 못했습니다: '+clEsc(S.runsError)+' — 시간은 아래 표에서 개별로 입력하세요.</div>';
  if(!S.runs.length)return '<div style="background:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:12px;color:#666">🚐 이 날짜 배차에 CenterLight 멤버가 없습니다. 시간은 아래 표에서 개별로 입력하세요.</div>';
  var totalMis=S.runs.reduce(function(n,x){return n+clRunMismatch(x).length;},0);
  var head='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px"><div style="font-weight:700;font-size:14px;flex:1">🚐 차량 회차 — 센터 시간 · 운행 메모지 입력</div>'
    +(totalMis?'<button class="btn-sm" style="color:#B35900" onclick="clAlignAll()">전부 차량 시간으로 맞추기 ('+totalMis+'명)</button>':'')
    +(function(){var c=Object.keys(clRunSeqIssues()).length;return c?'<span style="font-size:12px;color:#B35900;font-weight:600">⏱️ 시간 순서 확인 '+c+'회차</span>':'';})()
    +'</div><div style="font-size:11px;color:#888;margin-bottom:8px">센터 시간은 Sign-In Sheet를 보고, 나머지는 기사가 운행 중에 적은 메모지를 보고 넣으세요. <b>결과·벨트는 기본값이 회색으로 들어가 있습니다</b> (출석·차량 이용 → 탑승·벨트 Y / 결석 → 결석 / 차량 미이용 → 혼자·가족). 메모지와 다른 것만 바꾸면 되고, 바꾼 값은 검은 글씨로 보입니다. 회차에 메모지 내용(시간 등)을 넣기 시작하면 그 회차의 빈칸 검사가 시작됩니다. "혼자·가족"을 고르면 그 멤버의 차량 미이용이 표시되고 교통 횟수가 줄어듭니다.</div>';
  var seq=clRunSeqIssues();
  var cards=['in','out'].map(function(dir){
    return S.runs.filter(function(x){return x.dir===dir;}).map(function(x){
      var mis=clRunMismatch(x),rt=S.day.runs[x.id]||'',sq=seq[x.id]||[];
      var rows=x.mids.map(function(id){
        var r=S.rows.find(function(rr){return rr.mid===id;});if(!r)return '';
        var own=clTrip(x.id,id),tr=clTripEff(x,id),k=clEsc(x.id)+'\',\''+clEsc(id),ride=tr.res==='ride';
        var gray=function(f){return own[f]?'':'color:#8E8E93';};
        var attTag=!r.status?'<span style="color:#B35900">출석 미표시</span>':(r.present?'':'<span style="color:#C0392B">결석</span>');
        return '<tr style="border-top:1px solid #eee"><td style="padding:4px"><b>'+clEsc(r.last)+', '+clEsc(r.first)+'</b> <span style="font-size:10px;color:#888">'+clEsc(r.kr)+'</span> '+clCityTag(r)+' '+attTag+'</td>'
          +'<td><input type="time" value="'+clEsc(tr.t||'')+'" onchange="clTripSet(\''+k+'\',\'t\',this.value)" style="font-size:12px;width:96px"></td>'
          +'<td>'+clSel('cl-tr-'+x.id+'-'+id,CL_RES,tr.res||'','clTripSet(\''+k+'\',\'res\',this.value)',r.status?false:undefined,gray('res'))+'</td>'
          +'<td>'+(ride?clSel('cl-tb-'+x.id+'-'+id,['Y','N'],tr.belt,'clTripSet(\''+k+'\',\'belt\',this.value)',false,gray('belt')):'<span style="color:#C7C7CC">—</span>')+'</td>'
          +'<td>'+(ride?'<input value="'+clEsc(tr.why||'')+'" placeholder="N일 때 사유·조치" onchange="clTripSet(\''+k+'\',\'why\',this.value)" style="font-size:12px;width:95%">':'')+'</td>'
          +'<td style="text-align:center">'+(ride?'<input type="checkbox" '+(tr.late?'checked':'')+' onchange="clTripSet(\''+k+'\',\'late\',this.checked)">':'')+'</td></tr>';
      }).join('');
      return '<div style="border:1px solid #E5E5EA;border-radius:10px;padding:8px 10px;margin-bottom:8px">'
        +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:13px;flex:1">🚐 '+clEsc(clRunTitle(x))+'</b>'
        +'<label style="font-size:12px">'+(dir==='in'?'센터 도착':'센터 출발')+' <input type="time" value="'+clEsc(rt)+'" onchange="clSetRunTime(\''+clEsc(x.id)+'\',this)" style="font-size:13px;width:105px"></label>'
        +'<label style="font-size:12px">사고 <input type="number" min="0" value="'+clEsc((S.day.runInc||{})[x.id]==null?'':S.day.runInc[x.id])+'" onchange="clRunIncSet(\''+clEsc(x.id)+'\',this.value)" style="font-size:12px;width:46px"></label>'
        +(mis.length?'<button class="btn-sm" style="color:#B35900" onclick="clAlignRun(\''+clEsc(x.id)+'\')">⚠️ 차량 시간과 다른 '+mis.length+'명 맞추기</button>':'')+'</div>'
        +(sq.length?'<div style="margin-top:6px;padding:5px 8px;border-radius:6px;background:#FFF4E5;color:#B35900;font-size:12px">⏱️ 시간 순서 확인: '+sq.map(clEsc).join(' / ')+'</div>':'')
        +'<table style="border-collapse:collapse;width:100%;font-size:12px;margin-top:6px;table-layout:fixed"><tr style="color:#666;font-size:11px"><td style="width:36%">멤버</td><td style="width:14%">'+(dir==='in'?'집 픽업':'집 하차')+'</td><td style="width:15%">결과</td><td style="width:8%">벨트</td><td style="width:20%">N 사유·조치</td><td style="text-align:center;width:7%">지연</td></tr>'+rows+'</table></div>';
    }).join('');
  }).join('');
  return '<div style="background:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px">'+head+cards+'</div>';
}
async function clTripSet(runId,mid,field,val){
  var S=CL_STATE,run=S.runs.find(function(x){return x.id===runId;});if(!run)return;
  var t=S.day.trip[runId]=S.day.trip[runId]||{},tr=t[mid]=t[mid]||{},prevRes=clTripEff(run,mid).res;
  if(field==='t')val=normTime(val);
  if(val===''||val===false||val==null)delete tr[field];else tr[field]=val;
  // 시간을 적으면 탑승
  if(field==='t'&&val&&clTripEff(run,mid).res!=='ride')tr.res='ride';
  // 탑승이 아니면 시간·벨트·지연은 지움
  if(field==='res'&&val&&val!=='ride'){delete tr.t;delete tr.belt;delete tr.why;delete tr.late;}
  // 혼자·가족 ↔ 출석의 차량 미이용 + 교통 횟수
  var newRes=clTripEff(run,mid).res,r=S.rows.find(function(x){return x.mid===mid;});
  if(r&&r.status&&(prevRes==='self')!==(newRes==='self')&&typeof attSetNoRide==='function'){
    var am=run.dir==='in'?newRes==='self':!!r.noRideAM,pm=run.dir==='out'?newRes==='self':!!r.noRidePM;
    var ok=await attSetNoRide(S.iso,mid,am,pm);
    if(ok){r.noRideAM=am;r.noRidePM=pm;}else alert('차량 미이용 표시를 출석 기록에 저장하지 못했습니다'+clSaveFailWhy(S.iso,mid)+'\n출석 탭에서 🚶 버튼으로 표시하거나 ↻ 다시 불러오기 후 다시 골라주세요.');
  }
  // 기본값과 같은 값은 저장하지 않음 → 나중에 출결이 바뀌면 기본값이 따라감
  var d=clTripDefault(run,mid);
  if(tr.res&&tr.res===d.res)delete tr.res;
  if(tr.belt==='Y'&&clTripEff(run,mid).res==='ride')delete tr.belt;
  if(!tr.late)delete tr.late;
  if(tr.why!=null&&!String(tr.why).trim())delete tr.why;
  if(!Object.keys(tr).length)delete t[mid];
  S.rows.forEach(clRecheck);clQueueDaySave();clRenderPreview();
}
function clRunIncSet(runId,val){CL_STATE.day.runInc[runId]=val===''?'':Math.max(0,parseInt(val,10)||0);clQueueDaySave();}
// 개별 시간 유지 (차를 탔지만 따로 늦게 오거나 일찍 간 멤버)
function clKeepBox(r,dir){
  var runId=dir==='in'?r.amRun:r.pmRun,noRide=dir==='in'?r.noRideAM:r.noRidePM;
  if(noRide)return '<div style="font-size:10px;color:#8A4B00">🚶 차량 미이용</div>';
  if(!runId)return '';
  var on=!!((CL_STATE.day.keep[r.mid]||{})[dir]);
  return '<label style="display:block;font-size:10px;color:'+(on?'#B35900':'#888')+'"><input type="checkbox" '+(on?'checked':'')+' onchange="clKeepToggle(\''+clEsc(r.mid)+'\',\''+dir+'\',this.checked)" style="width:auto;margin:0 3px 0 0">개별 시간 유지</label>';
}
function clKeepToggle(mid,dir,on){var k=CL_STATE.day.keep[mid]=CL_STATE.day.keep[mid]||{};if(on)k[dir]=true;else delete k[dir];CL_STATE.rows.forEach(clRecheck);clQueueDaySave();clRenderPreview();}
// 저장 실패 이유 (출결 저장이 남긴 서버 오류)
function clSaveFailWhy(iso,mid){var e=(typeof _attLastErrors!=='undefined'&&_attLastErrors[iso+'|'+mid])||'';return e?'\n이유: '+e:'';}
// 확인창 — 브라우저가 확인창을 막아 바로 '취소'가 된 경우 알려줌
function clConfirm(msg){
  var t0=Date.now(),ok=confirm(msg);
  if(!ok&&Date.now()-t0<50){var st=document.getElementById('cl-status');if(st)st.textContent='⚠️ 확인창이 브라우저에서 막혀 있어 실행하지 못했습니다 — 페이지를 새로고침한 뒤 다시 눌러주세요';}
  return ok;
}
function clStatus(txt){var st=document.getElementById('cl-status');if(st)st.textContent=txt;}
// 회차 시간을 멤버 출결에 저장 (한 명씩, 진행 상황 표시). 실패: [{name, why}]
async function clApplyRunTime(run,targets,val,prog){
  var S=CL_STATE,key=run.dir==='in'?'timeIn':'timeOut',field=run.dir==='in'?'signIn':'signOut',fail=[];
  for(var i=0;i<targets.length;i++){
    var r=targets[i],patch={};patch[field]=val;
    clStatus('⏳ '+(prog?prog.label:clRunTitle(run))+' — 저장 중 '+((prog?prog.done:0)+i+1)+'/'+(prog?prog.total:targets.length)+'…');
    if(await saveAttToSheets(S.iso,r.mid,patch,{quiet:true})){r[key]=val;var rb=S.day.runBy[r.mid]=S.day.runBy[r.mid]||{};if(val)rb[run.dir]=run.id;else delete rb[run.dir];}
    else fail.push({name:r.last+', '+r.first,why:(typeof _attLastErrors!=='undefined'&&_attLastErrors[S.iso+'|'+r.mid])||'저장하지 못했습니다'});
  }
  if(prog)prog.done+=targets.length;
  S.rows.forEach(clRecheck);
  return fail;
}
function clFailAlert(fail){
  if(!fail.length)return;
  var conflict=fail.some(function(f){return /CONFLICT|다른 기기|최신/.test(f.why);});
  alert('❌ '+fail.length+'명 저장 실패\n\n'+fail.map(function(f){return '· '+f.name+'\n   이유: '+f.why;}).join('\n')
    +'\n\n'+(conflict?'다른 창이나 기기에서 출결이 바뀐 것 같습니다. ':'')+'서버에서 최신 출결을 다시 읽습니다. 다 읽은 뒤 다시 눌러주세요.');
}
// 맞추기 후: 실패 알림 → 서버에서 다시 읽기 → 실제로 맞춰졌는지 확인
async function clAfterAlign(runIds,okCount,fail){
  clFailAlert(fail);
  var ok=await clRefreshFromServer();
  if(!ok)return;
  var left=CL_STATE.runs.filter(function(x){return runIds.indexOf(x.id)>=0;}).reduce(function(n,x){return n+clRunMismatch(x).length;},0);
  if(fail.length)clStatus('❌ '+fail.length+'명 저장 실패 — 서버에서 다시 읽었습니다. 다시 눌러주세요 (남은 차이 '+left+'명)');
  else if(left){clStatus('⚠️ 저장했지만 서버 기록 기준 '+left+'명이 아직 차량 시간과 다릅니다');alert('저장은 끝났지만 서버에서 다시 읽어 보니 '+left+'명이 아직 차량 시간과 다릅니다.\n다른 창이나 기기에서 같은 시간에 고쳤을 수 있습니다. 화면을 확인하고 다시 맞춰주세요.');}
  else clStatus('✅ '+okCount+'명 차량 시간으로 맞춤 · 서버 확인 완료');
}
// 차량 시간 입력: 그 차에 탄 출석 멤버 전원에게 적용 (개별 시간 유지·차량 미이용 멤버 제외) — 차량 시간이 우선
async function clSetRunTime(runId,el){
  var S=CL_STATE,run=S.runs.find(function(x){return x.id===runId;});if(!run)return;
  var val=normTime(el.value||''),key=run.dir==='in'?'timeIn':'timeOut',prevRun=normTime(S.day.runs[runId]||'');
  var targets=run.mids.map(function(id){return S.rows.find(function(r){return r.mid===id;});}).filter(function(r){
    if(!r||!r.present)return false;
    if(((S.day.keep[r.mid]||{})[run.dir]))return false;
    if(run.dir==='in'?r.noRideAM:r.noRidePM)return false;
    return val?normTime(r[key])!==val:(normTime(r[key])===prevRun);
  });
  if(!val&&prevRun&&targets.length&&!clConfirm(clRunTitle(run)+' 시간을 지우면 같은 시간이던 '+targets.length+'명의 '+(run.dir==='in'?'Time In':'Time Out')+'도 지워집니다. 지울까요?')){el.value=prevRun;return;}
  el.disabled=true;
  var fail=await clApplyRunTime(run,targets,val);
  if(val)S.day.runs[runId]=val;else delete S.day.runs[runId];
  S.rows.forEach(clRecheck);clQueueDaySave();clRenderPreview();
  if(fail.length){clFailAlert(fail);await clRefreshFromServer();clStatus('❌ '+fail.length+'명 저장 실패 — 서버에서 다시 읽었습니다. "차량 시간으로 맞추기"를 눌러주세요');return;}
  clStatus('✅ '+clRunTitle(run)+' '+(run.dir==='in'?'도착':'출발')+' '+(clTime12(val)||'지움')+' → '+targets.length+'명 적용');
}
async function clAlignRun(runId){
  var S=CL_STATE,run=S.runs.find(function(x){return x.id===runId;});if(!run)return;
  var mis=clRunMismatch(run),rt=normTime(S.day.runs[runId]);if(!mis.length||!rt)return;
  if(!clConfirm(clRunTitle(run)+'\n'+mis.map(function(r){return '· '+r.last+', '+r.first+': '+(clTime12(run.dir==='in'?r.timeIn:r.timeOut)||'(빈칸)')+' → '+clTime12(rt);}).join('\n')+'\n\n차량 시간으로 맞출까요?'))return;
  var fail=await clApplyRunTime(run,mis,rt);
  clRenderPreview();
  await clAfterAlign([runId],mis.length-fail.length,fail);
}
async function clAlignAll(){
  var S=CL_STATE,list=S.runs.map(function(x){return {run:x,mis:clRunMismatch(x)};}).filter(function(x){return x.mis.length;});
  var n=list.reduce(function(a,x){return a+x.mis.length;},0);if(!n)return;
  if(!clConfirm('차량 시간과 다른 '+n+'명을 모두 각 차량 시간으로 맞출까요?\n("개별 시간 유지"로 표시한 멤버와 차량 미이용 멤버는 빠집니다)'))return;
  var fail=[],prog={label:'차량 시간으로 맞추기',done:0,total:n};
  for(var i=0;i<list.length;i++)fail=fail.concat(await clApplyRunTime(list[i].run,list[i].mis,normTime(S.day.runs[list[i].run.id]),prog));
  clRenderPreview();
  await clAfterAlign(list.map(function(x){return x.run.id;}),n-fail.length,fail);
}
async function clSetDayAct(val,key){
  key=key==='act2'?'act2':'act';var S=CL_STATE,prev=S.day[key]||'';
  if(val==='__add'){val=await clAddActivity();if(!val){clRenderPreview();return;}}
  S.day[key]=val;
  // 줄에서 따로 바꾼 멤버는 그대로, 나머지 출석자는 오늘 활동으로
  S.rows.forEach(function(r){if(!r.present)return;var d=S.day.rows[r.mid];if(d&&d[key]!=null&&d[key]!==prev)return;if(d)delete d[key];r[key]=val;clRecheck(r);});
  clQueueDaySave();clRenderPreview();
}
// 오늘 아침 체조를 했는지 (기본: 함) — 끄면 출석자 기본값이 No
function clSetDayEx(on){
  var S=CL_STATE,prev=S.day.noEx?'No':'Yes',nv=on?'Yes':'No';
  if(on)delete S.day.noEx;else S.day.noEx=true;
  S.rows.forEach(function(r){if(!r.present)return;var d=S.day.rows[r.mid];if(d&&d.exercise!=null&&d.exercise!==prev)return;if(d)delete d.exercise;r.exercise=nv;clRecheck(r);});
  clQueueDaySave();clRenderPreview();
}
async function clSetYN(i,el){
  var r=CL_STATE.rows[i];if(!r)return;var val=el.value,cur=!r.status?'':(r.present?'Y':'N');
  if(val===cur)return;
  if(!val){el.value=cur;return;}
  var msg=val==='Y'?r.last+', '+r.first+' — 출석(Y)으로 바꿉니다. 앱 출결과 총인원에도 반영됩니다. Time In/Out을 이어서 입력해주세요.'
                   :r.last+', '+r.first+' — 결석(N)으로 바꿉니다. 앱 출결과 총인원에도 반영되고, 입력된 시간은 지워집니다. 결석 사유를 이어서 골라주세요.';
  var t0=Date.now();
  if(!confirm(msg)){el.value=cur;var st0=document.getElementById('cl-status');if(st0)st0.textContent=Date.now()-t0<50?'⚠️ 확인창이 브라우저에서 막혀 있어 바꾸지 못했습니다':'취소했습니다';return;}
  el.disabled=true;
  var patch=val==='Y'?{status:'in',clReason:'',updatedAt:now2()}:{status:'absent',signIn:'',signOut:'',clReason:'',updatedAt:now2()};
  // Y로 바꿀 때 그 멤버가 탄 차량의 도착·출발 시간이 이미 있으면 함께 채움
  var RT=CL_STATE.day.runs,RB=CL_STATE.day.runBy;
  if(val==='Y'){
    if(r.amRun&&RT[r.amRun]&&!r.timeIn){patch.signIn=RT[r.amRun];(RB[r.mid]=RB[r.mid]||{}).in=r.amRun;}
    if(r.pmRun&&RT[r.pmRun]&&!r.timeOut){patch.signOut=RT[r.pmRun];(RB[r.mid]=RB[r.mid]||{}).out=r.pmRun;}
  }else if(RB[r.mid])delete RB[r.mid];
  var ok=await saveAttToSheets(CL_STATE.iso,r.mid,patch,{quiet:true});
  if(!ok){alert('출석 기록에 저장하지 못했습니다.'+clSaveFailWhy(CL_STATE.iso,r.mid)+'\n↻ 다시 불러오기를 누른 뒤 다시 시도해주세요.');el.value=cur;el.disabled=false;return;}
  r.status=patch.status;r.present=val==='Y';r.reason='';
  if(patch.signIn)r.timeIn=patch.signIn;if(patch.signOut)r.timeOut=patch.signOut;
  if(!r.present){r.timeIn='';r.timeOut='';}
  clQueueDaySave();
  clApplyDefaults(r);clRecheck(r);clRecount();clRenderPreview();
  await clRefreshFromServer(r.last+', '+r.first+' → '+val);
}
// 저장 후 서버의 출결을 다시 읽어 숫자·명단을 실제 기록 기준으로 다시 만듦
async function clRefreshFromServer(label){
  var st=document.getElementById('cl-status'),iso=CL_STATE.iso;
  if(st)st.textContent='⏳ 서버 기록 확인 중…';
  try{
    await clFlushDay();
    var ok=await loadAttFromSheets(iso,{quiet:true});
    if(!ok){clStatus('⚠️ 저장은 했지만 서버 확인을 못 했습니다 — ↻ 다시 불러오기를 눌러주세요');return false;}
    await clGather(iso);clRenderPreview();
    clStatus('✅ 저장됨'+(label?' ('+label+')':'')+' · 서버 기록 기준 총 '+CL_STATE.totalOnSite+'명');
    return true;
  }catch(e){clStatus('⚠️ 서버 확인 실패: '+(e.message||e)+' — ↻ 다시 불러오기를 눌러주세요');return false;}
}
// 그날 CenterLight 기록(차량 시간·메모지)을 먼저 저장 — 다시 읽기 전에 (저장 중이면 끝날 때까지 기다림)
async function clFlushDay(){
  if(_clDayTimer){clearTimeout(_clDayTimer);_clDayTimer=null;await clSaveDay();}
  for(var i=0;_clDaySaving&&i<150;i++)await new Promise(function(r){setTimeout(r,100);});
  if(_clDayTimer){clearTimeout(_clDayTimer);_clDayTimer=null;await clSaveDay();}
}
async function clSetReason(i,val){
  var r=CL_STATE.rows[i];if(!r)return;var prev=r.reason,ok;
  r.reason=val;
  if(r.fromExcl&&r.excl&&r.excl.raw){
    // 여러 날 부재(여행·입원·휴가): 시작일 기록에 저장 → 기간 전체에 적용
    var full=attRowToRec(r.excl.raw);full.clReason=val;
    ok=await saveAttToSheets(r.excl.day,r.mid,full,{quiet:true});
    if(ok)r.excl.raw['결석사유']=val;
  }else ok=await saveAttToSheets(CL_STATE.iso,r.mid,{clReason:val},{quiet:true});
  if(!ok){r.reason=prev;alert('결석 사유를 출석 기록에 저장하지 못했습니다.'+clSaveFailWhy(r.fromExcl&&r.excl?r.excl.day:CL_STATE.iso,r.mid)+'\n↻ 다시 불러오기를 누른 뒤 다시 시도해주세요.');}
  clRecheck(r);clRenderPreview();
}
async function clSetTime(i,which,el){
  var r=CL_STATE.rows[i];if(!r)return;
  var key=which==='in'?'timeIn':'timeOut',prev=r[key],val=el.value||'';
  if(prev&&!val&&!confirm((which==='in'?'Time In':'Time Out')+'을 지울까요?')){el.value=prev;return;}
  el.disabled=true;
  var patch={};patch[which==='in'?'signIn':'signOut']=val;
  var ok=await saveAttToSheets(CL_STATE.iso,r.mid,patch,{quiet:true});
  if(ok){r[key]=val;var rb=CL_STATE.day.runBy[r.mid];if(rb){delete rb[which];clQueueDaySave();}}else{el.value=prev;alert('시간을 출석 기록에 저장하지 못했습니다.'+clSaveFailWhy(CL_STATE.iso,r.mid)+'\n↻ 다시 불러오기를 누른 뒤 다시 시도해주세요.');}
  clRecheck(r);clRenderPreview();
  var st=document.getElementById('cl-status');if(st&&ok)st.textContent='✅ 저장됨 ('+r.last+' '+(which==='in'?'Time In':'Time Out')+')';
}

// ── 엑셀 만들기 ─────────────────────────────────────────────────
function clCheckBeforeExport(){
  var miss=clInfoMissing();
  if(miss.length){alert('센터 정보 빈칸을 먼저 채우고 저장해주세요.');var d=document.querySelector('#cl-body details');if(d)d.open=true;return false;}
  var S=CL_STATE,msgs=[];
  var p=S.rows.filter(function(r){return r.problems.length;});if(p.length)msgs.push('확인 필요한 CenterLight 멤버 '+p.length+'명');
  var un=S.rows.filter(function(r){return !r.status;});if(un.length)msgs.push('Y/N을 고르지 않은 멤버 '+un.length+'명 (파일에 들어가지 않음)');
  if(msgs.length&&!confirm('아직 확인할 것이 있습니다:\n• '+msgs.join('\n• ')+'\n\n빈칸이 있는 채로 파일을 만들까요? (제출 전에 고치는 것을 권합니다)'))return false;
  return true;
}
// 12/17 새 양식 (A~U): N 식사 · O 식사 도움 · P 개인 위생 · Q 사회활동 · R~T 활동 1~3 · U 차량
async function clExportAttendance(){
  if(!clCheckBeforeExport())return;
  var S=CL_STATE,I=CL_INFO;
  try{
    var rows=S.rows.filter(function(r){return r.status;}).map(function(r){
      var c=clRowCats(r).cats;
      return [{s:I.acsName},{s:I.director},{s:I.submitter},{s:I.address},{s:I.taxId},{s:r.last},{s:r.first},{s:r.clId},{d:S.iso},{s:r.present?'Yes':'No'},{s:r.present?'':clReasonNorm(r.reason)},
        r.present&&r.timeIn?{tm:r.timeIn}:null,r.present&&r.timeOut?{tm:r.timeOut}:null,
        {s:r.meals},{s:r.mealHelp},{s:r.care},{s:r.present?r.socLevel:''},{s:c[0]||''},{s:c[1]||''},{s:c[2]||''},{s:clRowRode(r)?'Yes':'No'}];
    });
    if(!rows.length){alert('출석 표시된 CenterLight 멤버가 없습니다.');return;}
    clDownload(await clFillTemplate(CL_TEMPLATES.att,rows),clFilePrefix()+'_CenterLight_Daily_Attendance_'+S.iso+'.xlsx');
  }catch(e){alert('❌ 엑셀 만들기 실패: '+(e.message||e));}
}
async function clDownloadIncident(id){
  var inc=(typeof incidents!=='undefined'?incidents:[]).find(function(x){return String(x['ID'])===String(id);});
  if(!inc){alert('사고 기록을 찾지 못했습니다. 새로고침 후 다시 시도해주세요.');return;}
  var iso0=String(inc['날짜']||'').slice(0,10),m0=MEMBERS.find(function(x){return x.id===String(inc['멤버ID']);});
  var m=m0&&typeof memberOn==='function'&&/^\d{4}-\d{2}-\d{2}$/.test(iso0)?memberOn(m0,iso0):m0;
  if(!m||m.ins!=='CLP'){alert('사고 날짜 기준으로 CenterLight 멤버가 아닙니다.');return;}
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
  alert('⚠️ CenterLight 멤버 사고입니다.\n\n1) 지금 바로 CenterLight Recreation Supervisor에게 연락하세요'+(I.recSupervisor||I.recSupervisorContact?':\n   '+[I.recSupervisor,I.recSupervisorContact].filter(Boolean).join(' · '):'.')+'\n   (파일 제출만으로는 즉시 연락을 대신할 수 없습니다 — 이메일이나 전화)\n2) 사고 목록의 "CenterLight 양식" 버튼으로 Incident Report 파일을 만들어 '+(I.recSupervisor?'Recreation Supervisor('+I.recSupervisor+')':'Recreation Supervisor 두 분')+'께 이메일로 보내세요.');
}

// ══════════════════════════════════════════════════════════════
// 인쇄: 운행 메모지 / 차량 기록지 (내부 보관 — 12/17부터 CenterLight에 내지 않음)
// ══════════════════════════════════════════════════════════════
function clOpenPrint(title,css,body){
  var w=window.open('','_blank');if(!w){alert('팝업 차단을 해제해주세요.');return;}
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+clEsc(title)+'</title><style>'
    +'body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}@media screen{body{padding:12px 18px;background:#f4f4f4}.pg{background:#fff;box-shadow:0 1px 4px #0002;margin:0 auto 14px;padding:10mm}}'
    +'.bar{position:sticky;top:0;text-align:right;padding:6px 0;z-index:2}.bar button{font:13px Arial;padding:7px 16px;cursor:pointer}@media print{.bar{display:none}.pg{break-after:page}.pg:last-child{break-after:auto}}'
    +'table{border-collapse:collapse;width:100%}th,td{border:1px solid #000}'+css+'</style></head><body><div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>'+body+'</body></html>');
  w.document.close();
}
// 차량 로그: 회차별 기록지 (자체 양식 — CenterLight 필수 항목 모두 포함, CenterLight 멤버만)
//  final=false → 아침 운행 메모지 (기사가 운행 중에 적는 원본) / final=true → 최종 기록지 (사무실 입력 내용 인쇄, 기사 다음 날 확인 서명)
async function clPrintTripSheets(final){
  var S=CL_STATE,I=CL_INFO||clDefaultInfo(),iso=S.iso;
  if(S.runsError){alert('배차 기록을 불러오지 못했습니다: '+S.runsError);return;}
  if(!S.runs.length){alert(clUSDate(iso)+' 배차에 CenterLight 멤버가 없습니다. 배차를 먼저 저장해주세요.');return;}
  if(final){
    var miss=S.runs.filter(function(x){return !S.day.runs[x.id];}).length,pr=S.rows.filter(function(r){return r.problems.some(function(p){return /^(AM|PM) /.test(p)||/픽업|하차/.test(p);});}).length;
    // 메모지 내용을 하나도 넣지 않은 회차 (기본값만 찍혀 나감)
    var blank=S.runs.filter(function(x){return !clRunHasTrip(x.id)&&x.mids.some(function(id){var r=S.rows.find(function(rr){return rr.mid===id;});return r&&r.present;});}).length;
    var seqN=Object.keys(clRunSeqIssues()).length;
    if((miss||pr||blank||seqN)&&!confirm('아직 확인할 것이 있습니다:\n'+(miss?'• 센터 시간이 없는 회차 '+miss+'개\n':'')+(seqN?'• 같은 차의 앞 회차와 시간 순서가 맞지 않는 회차 '+seqN+'개\n':'')+(blank?'• 메모지 내용을 아직 넣지 않은 회차 '+blank+'개 (탑승·벨트 Y 기본값만 인쇄됨)\n':'')+(pr?'• 차량 관련 "확인 필요" 멤버 '+pr+'명\n':'')+'\n그래도 최종 기록지를 인쇄할까요?'))return;
  }
  var box=function(on){return on?'☒':'☐';};
  var runs=S.runs.slice().sort(clRunCompare);
  var css='@page{size:letter portrait;margin:10mm}.logo{height:30px}.hd{display:flex;justify-content:space-between;align-items:center}.hd h1{font-size:14px;margin:0}.sub{font-size:10px;color:#444}'
    +'.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 14px;font-size:11px;margin:8px 0}.meta span{border-bottom:1px solid #000;padding:0 4px;display:inline-block;min-width:90px}'
    +'.ct{font-size:12px;margin:4px 0 8px;padding:5px 8px;border:1.5px solid #000;display:inline-block}th{font-size:9.5px;padding:3px;background:#eee}td{height:26px;font-size:11px;padding:0 4px}td.c{text-align:center}'
    +'.sum{display:flex;gap:10px;flex-wrap:wrap;font-size:10.5px;margin-top:8px}.sum div{border:1px solid #000;padding:4px 7px}.sum span{display:inline-block;min-width:24px;border-bottom:1px solid #000;margin-left:5px;text-align:center}'
    +'.sig{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:20px;font-size:10.5px}.sig div{border-top:1px solid #000;padding-top:3px}.att{font-size:9.5px;margin-top:10px}tr{break-inside:avoid}';
  var pages=runs.map(function(x){
    var isAM=x.dir==='in',rt=S.day.runs[x.id]||'',plate=(typeof vehiclePlateOn==='function'&&x.vi&&x.vi.base)?(vehiclePlateOn(x.vi.base,iso)||''):'';
    var riders=x.mids.map(function(id){return S.rows.find(function(r){return r.mid===id;});}).filter(Boolean).sort(function(a,b){return (a.last+a.first).localeCompare(b.last+b.first);});
    var cnt={ride:0,noshow:0,self:0,absent:0,late:0};
    var rows=riders.map(function(r,i){
      // 최종: 메모지 입력값, 없으면 기본값 (기사가 확인 후 서명) / 아침 메모지: 빈칸
      var tr=final?clTripEff(x,r.mid):{};
      if(final){if(tr.res)cnt[tr.res]++;if(tr.late)cnt.late++;}
      return '<tr><td class="c">'+(i+1)+'</td><td>'+clEsc(r.clId)+'</td><td>'+clEsc(r.last)+'</td><td>'+clEsc(r.first)+'</td>'
        +'<td class="c">'+(final?clEsc(clTime12(tr.t)):'')+'</td>'
        +'<td style="font-size:10px">'+box(tr.res==='ride')+' Rode '+box(tr.res==='noshow')+' No-show '+box(tr.res==='self')+' Self/family '+box(tr.res==='absent')+' Absent</td>'
        +'<td class="c" style="font-size:10px">'+box(tr.belt==='Y')+' Y '+box(tr.belt==='N')+' N</td>'
        +'<td style="font-size:10px">'+(final?clEsc(tr.why||''):'')+'</td><td class="c">'+box(!!tr.late)+'</td></tr>';
    }).join('');
    var inc=final?((S.day.runInc||{})[x.id]===''||(S.day.runInc||{})[x.id]==null?'':S.day.runInc[x.id]):'';
    return '<div class="pg"><div class="hd"><div style="font-size:12px;font-weight:bold;max-width:160px">'+clEsc(I.acsName||'')+'</div><div style="text-align:center">'+(final?'<h1>DAILY TRANSPORTATION LOG — '+(isAM?'AM (HOME → CENTER)':'PM (CENTER → HOME)')+'</h1><div class="sub">Final log — times recorded during the run (trip sheet attached)</div>':'<h1>TRIP SHEET — Driver\'s run notes (not the final log)</h1><div class="sub">'+(isAM?'AM (HOME → CENTER)':'PM (CENTER → HOME)')+' · Fill in during the run</div>')+'</div><div style="font-size:11px;font-weight:bold">'+(isAM?'AM':'PM')+' · '+clEsc(x.labelEn||x.label)+'</div></div>'
      +'<div class="meta"><div>Program: <span>'+clEsc(I.acsName||'')+'</span></div><div>Date: <span>'+clEsc(clUSDate(iso))+' ('+clEsc(clDayName(iso))+')</span></div><div>Vehicle: <span>'+clEsc(x.vehEn||x.labelEn||x.label)+(plate?' · '+clEsc(plate):'')+'</span></div><div>Driver: <span>'+clEsc(x.driver||'')+'</span></div></div>'
      +'<div class="ct"><b>'+(isAM?'Center drop-off (arrival) time':'Departure time from center')+':</b> '+(final&&rt?clEsc(clTime12(rt)):'__________')+'</div>'
      +'<table><thead><tr><th>#</th><th style="width:12%">Participant CL ID #</th><th style="width:13%">Last name</th><th style="width:13%">First name</th><th style="width:10%">'+(isAM?'Pick-up time':'Drop-off time @ home')+'</th><th style="width:27%">Result</th><th style="width:9%">Seat belt verified</th><th>If seat belt N: reason / action</th><th style="width:5%">Late</th></tr></thead><tbody>'+rows+'</tbody></table>'
      +'<div class="sum"><div>Scheduled riders <span>'+riders.length+'</span></div><div>Actual riders <span>'+(final?cnt.ride:'')+'</span></div><div>No shows <span>'+(final?cnt.noshow:'')+'</span></div><div>Self / family <span>'+(final?cnt.self:'')+'</span></div><div>Absent <span>'+(final?cnt.absent:'')+'</span></div><div>'+(isAM?'Late pick-ups':'Late drop-offs')+' <span>'+(final?cnt.late:'')+'</span></div><div># of incidents reported on CL incident report log <span>'+clEsc(inc)+'</span></div></div>'
      +(final?'<div class="att">Driver attestation: I reviewed this log against my trip sheet for this run (attached). The times and entries above are correct; any corrections are marked and initialed.</div>':'')
      +'<div class="sig"><div>Driver signature / date'+(x.driver?' — '+clEsc(x.driver):'')+'</div><div>Supervisor signature / date'+(I.transportSupervisor?' — '+clEsc(I.transportSupervisor):'')+'</div></div></div>';
  }).join('');
  clOpenPrint((final?'Transportation Log ':'Trip Sheets ')+iso,css,pages);
}
