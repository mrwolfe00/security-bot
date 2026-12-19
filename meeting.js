// The room shares Alex's microphone and audio session with Overview.
const members=[
 {name:'Alex',role:'Security analyst',available:true},
 {name:'CFO',role:'Finance'},
 {name:'Marketing',role:'Marketing lead'},
 {name:'Sales',role:'Sales lead'}
]
const iconPaths={
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M8 22h8',
 camera:'M3 5h12v14H3z M15 10l6-4v12l-6-4z',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 people:'M5 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M2 21v-2a6 5 0 0 1 14 0v2 M16 5a4 4 0 0 1 0 7 M18 15q4 1 4 6',
 chat:'M3 4h18v13H9l-6 4z M7 9h10 M7 13h6',
 speaker:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
 phone:'M2 14q10-10 20 0l-3 4-5-3v-2h-4v2l-5 3z',
 send:'M3 3l18 9-18 9 3-9z M6 12h15',
 shield:'M12 2l9 4v6q-1 6-9 10-8-4-9-10V6z M8 12l3 3 5-6',
 close:'M5 5l14 14 M19 5L5 19'
}
function icon(name){
 return '<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+iconPaths[name]+'"/></svg>'
}
const room=el('div','','room')
room.hidden=true
room.innerHTML=`
 <div class="roomHeader">
  <div>${icon('shield')}<b>Trusted Solutions</b><span>Conference Meeting</span></div>
  <div><span class="localOnly">Local session</span><time id="timer">00:00</time></div>
 </div>
 <div class="workspace">
  <div class="stage">
   <div id="alexTile" class="videoTile">
    <div id="videoMount"></div>
    <div class="who"><b>Alex</b> · Security analyst</div>
    <div id="talking" hidden>Speaking</div>
   </div>
   <div id="selfTile" class="videoTile">
    <div id="selfInitial">You</div><video id="localVideo" muted autoplay playsinline hidden></video>
    <div class="who">You · Host</div>
   </div>
  </div>
  <div id="sidePanel">
   <div class="panelHead"><b id="panelName">Meeting chat</b><button id="dismiss" aria-label="Hide panel">${icon('close')}</button></div>
   <div id="messages" role="log" aria-label="Meeting transcript"></div>
   <div id="people" hidden></div>
   <div id="starter"><button>What’s our biggest business risk?</button><button>Can we recover from an outage?</button></div>
  </div>
 </div>
 <div class="compose">
  <span id="roomStatus" role="status"></span>
  <form id="roomForm"><input id="roomQuestion" aria-label="Ask the team" maxlength="250" placeholder="Ask the team a business question…" required autocomplete="off"><button aria-label="Send question">${icon('send')}</button></form>
 </div>
 <div class="controls">
 ${[['roomMic','mic','Talk'],['camera','camera','Start video'],['roomSound','speaker','Voice on'],['layout','grid','Gallery'],['roster','people','People (2)'],['chat','chat','Chat'],['leave','phone','Leave']].map(([id,key,label])=>'<button id="'+id+'">'+icon(key)+'<span>'+label+'</span></button>').join('')}
 </div>`
document.body.append(room)
const portraitBox=document.querySelector('.face')
const originalParent=portraitBox.parentNode
let meetingStart=0, meetingClock, cameraStream, cameraRequest=0
const inRoom=()=>!room.hidden
const labelButton=(id,label)=>$(id).querySelector('span').textContent=label
function message(author,text){
 const bubble=el('div','',author==='You'?'mine':'theirs')
 const time=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
 bubble.append(el('b',author),el('time',time),el('p',text))
 $('messages').append(bubble)
 $('messages').scrollTop=$('messages').scrollHeight
}
function panel(mode){
 const chat=mode==='chat'
 $('sidePanel').hidden=!mode
 $('messages').hidden=$('starter').hidden=!chat
 $('people').hidden=chat
 put('panelName',chat?'Meeting chat':'Participants')
 for(const id of ['chat','roster'])$(id).setAttribute('aria-pressed',String(id===mode))
 $('messages').scrollTop=$('messages').scrollHeight
}
function statusInRoom(){
 if(!inRoom())return
 const status=$('callStatus').textContent
 const recording=recorder?.state==='recording'
 put('roomStatus',status==='Speaking'?'':status||'')
 $('talking').hidden=status!=='Speaking'
 $('alexTile').classList.toggle('active',status==='Speaking')
 $('selfTile').classList.toggle('active',recording)
 labelButton('roomMic',recording?'Finish':'Talk')
 $('roomMic').disabled=$('mic').disabled
 $('roomMic').setAttribute('aria-pressed',String(recording))
 labelButton('roomSound',enabled?'Voice on':'Voice off')
 $('roomSound').setAttribute('aria-pressed',String(enabled))
}
function timer(){
 const t=Math.floor((Date.now()-meetingStart)/1000)
 put('timer',[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':'))
}
function joinMeeting(){
 if(inRoom())return
 cancelRecording();stopReply()
 document.body.classList.add('meeting')
 room.hidden=false
 $('videoMount').append(portraitBox)
 meetingStart=Date.now();timer();meetingClock=setInterval(timer,1000)
 $('people').replaceChildren()
 for(const member of [{name:'You',role:'Host',available:true},...members]){
  const row=el('div','','person')
  row.append(el('b',member.name),el('span',member.role),el('span',member.available?'Here':'Planned',member.available?'here':''))
  $('people').append(row)
 }
 message('Alex','Hi, I’m Alex. Ask me about security, downtime or recovery. I’ll tell you what I can verify and where I’m missing information.')
 panel('chat');statusInRoom()
 $('roomQuestion').focus()
}
function stopCamera(){
 cameraRequest++
 cameraStream?.getTracks().forEach(track=>track.stop())
 cameraStream=null
 $('localVideo').srcObject=null;$('localVideo').hidden=true;$('selfInitial').hidden=false
 labelButton('camera','Start video');$('camera').setAttribute('aria-pressed','false')
}
function leaveMeeting(){
 if(!inRoom())return
 room.hidden=true;stopCamera();cancelRecording();stopReply()
 clearInterval(meetingClock)
 originalParent.prepend(portraitBox)
 document.body.classList.remove('meeting')
 $('messages').replaceChildren()
 $('roomQuestion').value=''
 lastQuestion='';reply('')
 $('meetingButton').focus()
}
$('camera').onclick=async()=>{
 if(cameraStream){stopCamera();return}
 const request=++cameraRequest
 labelButton('camera','Starting…')
 try{
  const video=await navigator.mediaDevices.getUserMedia({video:true,audio:false})
  if(request!==cameraRequest||!inRoom()){video.getTracks().forEach(t=>t.stop());return}
  cameraStream=video
  video.getVideoTracks()[0].onended=stopCamera
  $('localVideo').srcObject=video;$('localVideo').hidden=false;$('selfInitial').hidden=true
  await $('localVideo').play()
  if(request!==cameraRequest)return
  labelButton('camera','Stop video');$('camera').setAttribute('aria-pressed','true')
  put('roomStatus','Self view only. Video stays on this device.')
 }catch(e){if(inRoom()&&request===cameraRequest){stopCamera();put('roomStatus','Camera unavailable. Allow access or continue without video.')}}
}
$('meetingButton').onclick=joinMeeting
$('leave').onclick=leaveMeeting
$('layout').onclick=()=>labelButton('layout',room.classList.toggle('gallery')?'Speaker':'Gallery')
$('dismiss').onclick=()=>panel('')
$('chat').onclick=()=>panel($('chat').getAttribute('aria-pressed')==='true'?'':'chat')
$('roster').onclick=()=>panel($('roster').getAttribute('aria-pressed')==='true'?'':'roster')
$('roomMic').onclick=()=>$('mic').click()
$('roomSound').onclick=()=>{$('sound').click();statusInRoom()}
$('roomForm').onsubmit=e=>{
 e.preventDefault()
 const text=$('roomQuestion').value.trim()
 if(text)reply(text,true)
 $('roomQuestion').value=''
}
$('starter').querySelectorAll('button').forEach(button=>button.onclick=()=>reply(button.textContent,true))
new MutationObserver(statusInRoom).observe($('callStatus'),{childList:true})
new MutationObserver(statusInRoom).observe($('mic'),{attributes:true,attributeFilter:['disabled']})
window.addEventListener('pagehide',leaveMeeting)
document.addEventListener('keydown',e=>{if(inRoom()&&e.key==='Escape')leaveMeeting()})

function businessAnswer(q,rows){
 const finance=/\b(cfo|cash flow|budget|profit|revenue|finance|expenses|margins?)\b/i
 const security=/cyber|secur|threat|firewall|phish|risk|breach|recover|backup|compliance|outage|downtime/i
 if(!security.test(q)){
  const member=finance.test(q)?members[1]:/marketing|campaign|advertising/i.test(q)?members[2]:/sales|pipeline|leads/i.test(q)?members[3]:null
  if(member)return 'The '+member.role.toLowerCase()+' role isn’t connected yet. I don’t have access to those business records.'
 }
 if(!/business|outage|downtime|continuity|recove|priority|biggest|prioriti|executive|board|impact|what should we do/i.test(q))return ''
 const recovery=/outage|downtime|continuity|recove/i.test(q)
 const scope=rows.filter(r=>!recovery||/backup|restore/.test(r.key))
 if(!scope.length)return 'I don’t have the checks I need to assess that. Review the monitored sources in Admin.'
 const issues=scope.filter(r=>r.status==='Issue'), gaps=scope.filter(r=>r.status==='Unknown')
 if(issues.length){
  const first=issues.find(r=>/active_threats|firewall_up|risky_signins|ids_alerts/.test(r.key))||issues[0]
  return 'I found '+issues.length+' flagged checks. I’d start with '+first.title+' on '+first.asset+'. '+first.action+(gaps.length?' Another '+gaps.length+' checks are unverified.':'')
 }
 if(gaps.length)return recovery?'I can’t confirm we could recover yet. Check the most recent successful backup and the last restore test before relying on the recovery plan.':'I can’t rank our risks reliably yet. I’m missing data for '+gaps.length+' checks. I’d verify endpoint protection and firewall health first, then confirm backups can be restored.'
 return recovery?'The monitored backup and restore checks passed. Confirm that the last recovery drill met your recovery time and data loss targets.':'The current checks passed. They cover technical controls. I would need service dependencies and cost estimates to quantify the business impact.'
}
