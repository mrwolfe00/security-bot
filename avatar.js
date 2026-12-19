// A projected head mesh with separate upper lip, lower jaw and mouth interior.
// Vertex coordinates are calibrated to the landmarks in Alex's 1254px portrait.
const clamp=n=>Math.max(0,Math.min(1,n))
let articulation=0, rounding=0
function drawFace(open,round){articulation=open;rounding=round}

function startPortrait(){
 const img=$('portrait'), canvas=$('avatar')
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'low-power'})
 if(!gl){canvas.hidden=true;return}
 const vertex=`
 attribute vec3 point;
 uniform vec3 angles;
 uniform vec4 speech;
 uniform vec2 drift;
 varying vec2 uv;
 varying vec3 cavity;
 varying float shade;
 float bell(vec2 p,vec2 size){vec2 a=p/size;return exp(-dot(a,a));}
 mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 void main(){
  vec2 p=point.xy;
  float x=p.x-635., y=p.y-510.;
  float open=speech.x, roundness=speech.y, blink=speech.z;
  float lip=(p.x-640.)/70.;
  float width=max(0.,1.-lip*lip);
  float gap=pow(width,.60+.74*roundness);
  float lower=step(0.,point.z);
  float inside=step(1.5,point.z);
  if(inside>0.)lower=point.z-2.;
  uv=p/1254.;
  cavity=vec3(lip,lower,inside);
  float skull=1.-smoothstep(.78,1.33,length(vec2(x/330.,y/390.)));
  float cheek=bell(vec2(x,y-33.),vec2(220.,248.));
  float nose=bell(vec2(x-2.,y-54.),vec2(42.,68.));
  float z=202.*cheek+66.*nose+54.*skull;
  vec3 v=vec3(x,y,z);
  // Rotate the mandible at the joint below the ear. Blend out at the neck.
  float jaw=bell(vec2(x,y-204.),vec2(156.,133.))*lower;
  jaw*=mix(gap,1.,smoothstep(16.,91.,y-167.));
  vec2 pivot=vec2(64.,-41.);
  vec2 hinge=rot(-.118*open)*(v.yz-pivot)+pivot;
  v.yz=mix(v.yz,hinge,jaw);
  float lipWeight=exp(-abs(y-167.)/31.);
  float edge=exp(-abs(y-167.)/58.);
  v.y+=open*edge*(lower*gap*16.-(1.-lower)*gap*7.);
  v.x-=open*roundness*lipWeight*lip*12.*bell(vec2(x,0.),vec2(96.,110.));
  v.z+=open*roundness*width*lipWeight*13.;
  // Lift the cheeks and brows. The lids close toward their lower lash lines.
  vec2 eye=p.x<633.?vec2(545.,510.):vec2(720.,499.);
  vec2 d=p-eye;
  d.y+=d.x*.065;
  float lid=max(0.,1.-pow(abs(d.x)/44.,2.));
  float halfH=15.*lid;
  float target=clamp(d.y,-halfH,halfH);
  float follow=1.-smoothstep(0.,45.,abs(d.y-target));
  v.y+=blink*(halfH*.65-target)*follow;
  v.y-=speech.w*5.*bell(d+vec2(0.,50.),vec2(70.,24.));
  v.y-=open*3.*bell(d-vec2(0.,81.),vec2(56.,45.));
  // Pitch, yaw and roll around the base of the skull.
  v.y-=142.;
  v.yz=rot(angles.x*skull)*v.yz;
  v.xz=rot(angles.y*skull)*v.xz;
  v.xy=rot(angles.z*skull)*v.xy;
  v.y+=142.;
  float perspective=1800./(1800.+z-v.z);
  vec2 screen=v.xy*perspective+vec2(635.,510.)+drift*skull;
  shade=1.+angles.y*x*.001*skull-.05*blink*lid*follow;
  gl_Position=vec4(screen/627.*vec2(1.,-1.)+vec2(-1.,1.),0.,1.);
 }`
 const fragment=`
 precision highp float;
 varying vec2 uv;
 varying vec3 cavity;
 varying float shade;
 uniform sampler2D photo;
 uniform vec4 speech;
 void main(){
  vec3 color=texture2D(photo,uv).rgb*shade;
  if(cavity.z>.5){
   float w=max(0.,1.-cavity.x*cavity.x),h=cavity.y;
   float teeth=(.39-.19*speech.y)*w;
   float lines=pow(abs(cos(cavity.x*11.)),16.);
   color=mix(vec3(.17,.054,.07),vec3(.51,.21,.24),smoothstep(.64,.94,h)*w);
   vec3 enamel=vec3(.89,.82,.76)*(.70+.27*w-.11*lines);
   color=mix(color,enamel,(1.-smoothstep(teeth-.045,teeth+.04,h))*smoothstep(.0,.12,h));
   color*=.66+.34*smoothstep(0.,.22,h);
  }
  gl_FragColor=vec4(color,1.);
 }`
 const program=gl.createProgram()
 for(const [kind,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(kind)
  gl.shaderSource(shader,code);gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(program,shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 const seam=[675,676,678,679,678,677,677,678,677,675,673,670,669,667,661]
 const vertices=[],indices=[]
 const xs=[],ys=[]
 for(let i=0;i<1254;i+=i>=420&&i<840?4:18)xs.push(i)
 for(let i=0;i<1254;i+=i>=390&&i<800?3:16)ys.push(i)
 xs.push(1254);ys.push(1254)
 function strip(lines){
  const start=vertices.length/3
  for(let row=0;row<lines.length;row++){
   const [height,part]=lines[row]
   for(let col=0;col<xs.length;col++){
    const x=xs[col],u=clamp((x-570)/140)*13.999,k=Math.floor(u)
    const split=seam[k]+(seam[k+1]-seam[k])*(u-k)
    const y=height===null?split:height+(split-677)*clamp(1-Math.abs(height-677)/90)
    vertices.push(x,y,part)
    if(!row||!col)continue
    const a=start+row*xs.length+col,b=a-xs.length
    indices.push(b-1,b,a,a,a-1,b-1)
   }
  }
 }
 strip([[null,2],[null,3]])
 strip([...ys.filter(y=>y<677).map(y=>[y,-1]),[null,-1]])
 strip([[null,1],...ys.filter(y=>y>677).map(y=>[y,1])])
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
 const attr=gl.getAttribLocation(program,'point')
 gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,3,gl.FLOAT,false,0,0)
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,edge,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
 const [angles,speech,drift]=['angles','speech','drift'].map(k=>gl.getUniformLocation(program,k))
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let energy=0,last=0,opening=0
 function render(ms){
  requestAnimationFrame(render)
  if(!canvas.offsetWidth||document.hidden||ms-last<(source?30:65))return
  last=ms
  const resolution=canvas.clientWidth>320?900:416
  if(canvas.width!==resolution){canvas.width=canvas.height=resolution;gl.viewport(0,0,resolution,resolution)}
  const t=ms/1000
  opening+=(articulation-opening)*.82
  energy+=(Math.min(1,articulation*2)-energy)*.15
  const a=reduced.matches?0:1
  const nod=Math.sin(t*4.1)*.032*energy+Math.sin(t*1.55)*.016
  const yaw=.033*Math.sin(t*1.15)+.046*energy*Math.sin(t*2.25)
  const roll=.023*Math.sin(t*.83)+.032*energy*Math.cos(t*1.92)
  const blink=clamp(1-Math.abs((t%4.72)-3.31)/.115)
  gl.uniform3f(angles,nod*a,yaw*a,roll*a)
  gl.uniform4f(speech,opening,rounding,blink*a,energy*a)
  gl.uniform2f(drift,Math.sin(t*.89)*6*a,(Math.sin(t*1.59)*4+energy*6)*a)
  gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
 }
 requestAnimationFrame(render)
}
