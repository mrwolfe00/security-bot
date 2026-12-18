// Project the two lip surfaces separately around a hinged lower jaw.
// Coordinates refer to landmarks in the 1254px Alex portrait.
const face=$('portrait'), canvas=$('mouth'), ctx=canvas.getContext('2d')
const seam=[675,676,678,679,678,677,677,678,677,675,673,670,669,667,661]
const clamp=n=>Math.max(0,Math.min(1,n))
const mesh=document.createElement('canvas')
mesh.width=canvas.width;mesh.height=canvas.height
const skin=mesh.getContext('2d')
function drawFace(open,round){
 ctx.clearRect(0,0,canvas.width,canvas.height)
 if(!face.naturalWidth||open<.018)return
 // Project a curved strip at each column. Depth decreases towards the cheeks.
 const angle=.105*open, focal=1900
 const hingeY=553, hingeZ=-272
 skin.clearRect(0,0,mesh.width,mesh.height)
 skin.drawImage(face,480,580,320,300,0,0,320,300)
 for(let i=0;i<320;i++){
  const x=480+i, u=(x-640)/70, t=clamp(1-u*u), v=clamp((x-570)/140)*13.999
  const y=seam[Math.floor(v)]*(1-v%1)+seam[Math.ceil(v)]*(v%1)
  const z=32*Math.sqrt(t)-.001*(x-640)**2
  const jawY=hingeY+(y-hingeY)*Math.cos(angle)+(z-hingeZ)*Math.sin(angle)
  const jawZ=hingeZ+(z-hingeZ)*Math.cos(angle)-(y-hingeY)*Math.sin(angle)
  const projection=focal/(focal+jawZ-z)
  const falloff=clamp(1-((x-640)/155)**2)
  const shift=(jawY-y)*projection*falloff**2
  const gap=(shift+5*open)*t**(.65+round)
  const upper=y-580-5*open*t+shift*.28*(1-t), lower=upper+gap
  const chin=790-580+shift*.65
  const edge=y-580
  skin.drawImage(face,x,580,1,edge, i,0,1,upper)
  skin.drawImage(face,x,y,1,790-y,i,lower,1,chin-lower)
  skin.drawImage(face,x,790,1,90,i,chin,1,300-chin)
  if(gap<.6)continue
  skin.fillStyle='#371a20'
  skin.fillRect(i,upper,1,gap)
  const teeth=Math.min(gap*.53,10*t)*(1-round*.65)
  const light=Math.floor(116+86*t-16*(Math.cos((x-640)*.31)**12))
  skin.fillStyle='rgb('+light+','+(light-13)+','+(light-22)+')'
  skin.fillRect(i,upper+1,1,Math.max(0,teeth-1))
  skin.fillStyle='#823e46'
  skin.fillRect(i,lower-gap*.19,1,gap*.19)
 }
 ctx.drawImage(mesh,0,0)
}
const profile='alex', voiceKey=profile+'.neural'
let enabled=localStorage.getItem(profile+'.sound')!=='off'
let audioContext, source, frame, generation=0, recorder, recordingTimer, stream
const voices={af_heart:'Heart · American',af_bella:'Bella · American',af_sarah:'Sarah · American',bf_emma:'Emma · British'}
for(const [id,name] of Object.entries(voices))$('voices').add(new Option(name,id))
$('voices').value=Object.hasOwn(voices,localStorage.getItem(voiceKey))?localStorage.getItem(voiceKey):'af_heart'
function statusLabel(message){put('callStatus',message);put('voiceStatus',message)}
function soundLabel(){
 put('sound',enabled?'Voice on':'Voice off')
 $('sound').setAttribute('aria-pressed',String(enabled))
}
function stopReply(){
 generation++
 if(source){source.onended=null;source.stop();source.disconnect();source=null}
 cancelAnimationFrame(frame)
 drawFace(0,0);statusLabel('')
}
async function audioAPI(path,body){
 for(let attempt=0;attempt<15;attempt++){
  const r=await fetch(path,{method:'POST',headers:{'X-Alex':'audio'},body})
  if(r.ok)return r
  if(r.status!==429)throw Error()
  await new Promise(resolve=>setTimeout(resolve,300))
 }
 throw Error()
}
async function speak(text,preview=false){
 if(!enabled&&!preview)return
 stopReply()
 const id=generation
 try{
  statusLabel('Preparing reply…')
  audioContext??=new AudioContext()
  await audioContext.resume()
  if(id!==generation)return
  const response=await audioAPI('/speak',JSON.stringify({text:text.slice(0,400),voice:$('voices').value}))
  const buffer=await audioContext.decodeAudioData(await response.arrayBuffer())
  if(id!==generation)return
  source=audioContext.createBufferSource()
  source.buffer=buffer;source.connect(audioContext.destination)
  source.onended=()=>{if(id===generation){source=null;stopReply()}}
  const start=audioContext.currentTime,pcm=buffer.getChannelData(0),rate=buffer.sampleRate
  let open=0,round=0,last=-1
  function animate(){
   if(id!==generation)return
   frame=requestAnimationFrame(animate)
   const t=audioContext.currentTime-start-(audioContext.outputLatency||0)
   if(t-last<.025)return
   last=t
   const pos=Math.max(0,Math.floor((t+.012)*rate))
   let power=0,high=0
   for(let j=pos;j<Math.min(pos+720,pcm.length-1);j++){
    power+=pcm[j]**2;high+=(pcm[j+1]-pcm[j])**2
   }
   const brightness=Math.sqrt(high/(power+.0001))
   const target=clamp((Math.sqrt(power/720)-.006)*8)*(1-.68*clamp(brightness))
   open+=.59*(target-open)
   round+=.45*(clamp(1-brightness*4)-round)
   drawFace(open,round)
  }
  statusLabel('Speaking');source.start(start);animate()
 }catch{if(id===generation)statusLabel('Voice unavailable. Try again or choose another voice in Admin.')}
}
function briefing(q,s,rows,issues,unknown,answer){
 if(/report|schedule|email/i.test(q))return s.mail==='Email not configured'?'I can prepare reports, but I need a mail server before I can send them. You can set that up in Admin.':answer
 if(/what do you check|skills|checklist/i.test(q))return 'I check your machines, network, and firewalls. I also look for risky sign-ins, overdue updates, and problems with backups. The full list is on screen.'
 if(s.warning||!rows.length||answer.startsWith('I can summarize'))return answer.split('\n')[0]
 const topic=/firewall/i.test(q)?'your firewalls':/network/i.test(q)?'your network':/backup/i.test(q)?'your backups':'everything'
 if(unknown.length===rows.length)return 'I’m still waiting for data, so I can’t tell you how '+topic+' '+(topic==='everything'||topic==='your network'?'is':'are')+' doing yet. Once the feeds are connected, I can give you a proper update.'
 const parts=[]
 if(issues.length){
  parts.push(issues.length===1?'One thing needs your attention.':'I found '+issues.length+' things that need attention.',issues[0].title+'.',issues[0].action)
 }else if(!unknown.length)return 'Looking good. All '+rows.length+' checks passed. I haven’t found anything that needs your attention.'
 else parts.push('The checks I could run all passed.')
 if(unknown.length)parts.push('I’m still waiting for data on '+unknown.length+' checks.')
 return parts.join(' ')
}
soundLabel()
$('sound').onclick=()=>{enabled=!enabled;localStorage.setItem(profile+'.sound',enabled?'on':'off');stopReply();soundLabel()}
$('voices').onchange=()=>{stopReply();localStorage.setItem(voiceKey,$('voices').value)}
$('preview').onclick=()=>speak('Hi, I’m Alex. Let’s take a look at how things are going today.',true)
$('expand').onclick=()=>{
 const big=$('hero').classList.toggle('expanded')
 put('expand',big?'Exit call view':'Call view')
 $('checks').hidden=big
}
function cancelRecording(){
 if(recorder?.state==='recording'){
  recorder.onstop=null
  endRecording()
  put('mic','Talk');statusLabel('')
 }
}
function endRecording(){
 if(recorder?.state==='recording')recorder.stop()
 stream?.getTracks().forEach(t=>t.stop())
 clearTimeout(recordingTimer)
}
window.addEventListener('pagehide',cancelRecording)
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelRecording()})
$('admin').addEventListener('click',()=>{cancelRecording();stopReply()})
$('mic').onclick=async()=>{
 if(recorder?.state==='recording'){endRecording();return}
 stopReply()
 const button=$('mic')
 button.disabled=true
 try{
  audioContext??=new AudioContext()
  await audioContext.resume()
  stream=await navigator.mediaDevices.getUserMedia({audio:true})
  if(document.hidden||$('overview').hidden){endRecording();button.disabled=false;return}
  const chunks=[]
  recorder=new MediaRecorder(stream)
  recorder.ondataavailable=e=>chunks.push(e.data)
  recorder.onstop=async()=>{
   endRecording();button.disabled=true;put('mic','Talk')
   statusLabel('Listening back…')
   try{
    const input=await audioContext.decodeAudioData(await new Blob(chunks).arrayBuffer())
    const context=new OfflineAudioContext(1,Math.min(240000,Math.ceil(input.duration*16000)),16000)
    const node=context.createBufferSource()
    node.buffer=input;node.connect(context.destination);node.start()
    const result=await context.startRendering()
    const pcm=Int16Array.from(result.getChannelData(0),n=>Math.max(-32767,Math.min(32767,n*32767)))
    const {text}=await (await audioAPI('/listen',pcm.buffer)).json()
    if(!text)throw Error()
    $('question').value=text;statusLabel('');reply(text,true)
   }catch{statusLabel('I couldn’t hear that clearly. Please try again or type your question.')}
   finally{button.disabled=false}
  }
  recorder.start();button.disabled=false;put('mic','Finish')
  statusLabel('Listening · up to 15 seconds')
  recordingTimer=setTimeout(endRecording,15000)
 }catch{endRecording();button.disabled=false;statusLabel('Microphone unavailable. Allow access or type a question.')}
}
