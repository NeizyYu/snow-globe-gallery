const offlineBundle=false
const modelParts=[{"file":"weights-b45313714a11edb5.bin","integrity":"sha256-tFMTcUoR7bUeJWVJXSouz/dbiOBGu+sYckxWnIQmB00=","bytes":4194304},{"file":"weights-580905d841185e1a.bin","integrity":"sha256-WAkF2EEYXhpfWikckEC0wYWJjPGI3xpFqnmOKMJVUZ4=","bytes":4194304},{"file":"weights-bcc77221f04648e9.bin","integrity":"sha256-vMdyIfBGSOlkYkhuJs5f1nt1EpXadDIU0gW9vceinQM=","bytes":4194304},{"file":"weights-10b77ebdbbf50f36.bin","integrity":"sha256-ELd+vbv1DzYcWu5U47FeNwk59TKkNMzR7GOrtTW97co=","bytes":4194304},{"file":"weights-98c2fe6c979d101a.bin","integrity":"sha256-mML+bJedEBpBuWRmhFhLGpKvht+ZwXV89iciNxadnbI=","bytes":4194304},{"file":"weights-f0cf2e0fa108d5c7.bin","integrity":"sha256-8M8uD6EI1ccx9BIxcZLud0QPwq4B3OiQgBFCoNb/JDc=","bytes":4194304},{"file":"weights-ceb9db23876c4fe3.bin","integrity":"sha256-zrnbI4dsT+Oyo6jjtyvBDaJV7qfBDE7a7jtBeVs7YH8=","bytes":4194304},{"file":"weights-d66d37b898531705.bin","integrity":"sha256-1m03uJhTFwWcsFc6H5Efp+Wteu/+eCSMisdSZKKivIU=","bytes":4194304},{"file":"weights-94f431a215780768.bin","integrity":"sha256-lPQxohV4B2hWaT6OBYUnkB+FZJkCUou2Nqqg37iTins=","bytes":4194304},{"file":"weights-c94a4105aa67be2b.bin","integrity":"sha256-yUpBBapnvivPYwAWF9krNaQQsa3zVoUHdZsLXZh8DTw=","bytes":4194304},{"file":"weights-8a72a4e2ebb7b9b1.bin","integrity":"sha256-inKk4uu3ubHEoItqlVn+81PQfxbj3WxHhKastC75NFk=","bytes":4194304},{"file":"weights-8729ee5735f38165.bin","integrity":"sha256-hynuVzXzgWUjnKzG4x2A5HMrkauKirRVHyxvRrv+y8k=","bytes":4194304},{"file":"weights-64604863c8afec6e.bin","integrity":"sha256-ZGBIY8iv7G5rOCyhCrP4bDZBoirRPo1UUXAGGel5dTM=","bytes":4194304},{"file":"weights-3900fc4b4c38c8b3.bin","integrity":"sha256-OQD8S0w4yLM4iSeEZmRKJPjYcpbald/8LESsOOqmtzk=","bytes":4194304},{"file":"weights-dd3f526decbe08d1.bin","integrity":"sha256-3T9Sbey+CNHshyBU+vvUKzqc5lUEQAad+X0eu7SWCHo=","bytes":4194304},{"file":"weights-4384138bd2568954.bin","integrity":"sha256-Q4QTi9JWiVQ1EW1Y0MGXcJplTqSPjjoOA8w/rnXY9cg=","bytes":4194304},{"file":"weights-fb7bebcc84f4bde8.bin","integrity":"sha256-+3vrzIT0vehToqkeWEp15EuAwv4yEbIsft/s66beypw=","bytes":4194304},{"file":"weights-e7cb9e137b39b6c1.bin","integrity":"sha256-58ueE3s5tsEO7HXaGdWRD0mHjn7lHSmBsFfGJltz+AA=","bytes":4194304},{"file":"weights-b88af48210e0b699.bin","integrity":"sha256-uIr0ghDgtpkkc8hSTSI8iB6XRMaDUICy4yLkwz+MqtY=","bytes":4194304},{"file":"weights-756253d78ec57db9.bin","integrity":"sha256-dWJT147FfbmQL86rBccCnSNtiNifkzsQ3h+zUQhPPH0=","bytes":4194304},{"file":"weights-94baff2908405d76.bin","integrity":"sha256-lLr/KQhAXXYESicosnm+3KhJGplcGXWZCFk9ruo+Bow=","bytes":4194304},{"file":"weights-693b72afbc4b6056.bin","integrity":"sha256-aTtyr7xLYFaNqsp0z6jQqZQmfc4mFQWflkdTV56gTWs=","bytes":60727}];
// Общая модель для двух версий на одном домене. В кэш попадают только
// статические блоки весов. При подготовке не собираем модель в памяти.
async function fetchWeights(background=false,signal,onProgress){
  let cache
  const previous=new Map()
  try{
    cache=await caches.open('snow-isnet-fp16-v1')
    for(const request of await cache.keys()){
      const url=new URL(request.url)
      if(url.origin===location.origin)previous.set(url.pathname.split('/').pop(),url.href)
    }
  }catch{}
  const blocks=[]
  let next=0,received=0
  const total=modelParts.reduce((sum,part)=>sum+part.bytes,0)
  async function loadPart({file,integrity}){
    const url=new URL(file,location.href)
    if(cache&&previous.has(file)){
      if(background)return
      try{
        const cached=await cache.match(previous.get(file))
        if(cached){
          const bytes=await cached.arrayBuffer()
          const hash=await crypto.subtle.digest('SHA-256',bytes)
          if('sha256-'+btoa(String.fromCharCode(...new Uint8Array(hash)))===integrity)return new Blob([bytes])
        }
      }catch{}
    }
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await fetch(url,{mode:'same-origin',integrity,signal,
          priority:background?'low':'auto',cache:attempt?'reload':'force-cache'})
        if(!response.ok)throw Error(file)
        const data=await response.blob()
        if(cache)try{await cache.put(url,new Response(data))}catch{}
        return data
      }catch(error){
        if(attempt||signal?.aborted)throw error
      }
    }
  }
  async function download(){
    while(next<modelParts.length&&!signal?.aborted){
      const i=next++
      const part=await loadPart(modelParts[i])
      if(!background){
        blocks[i]=part
        received+=part.size
        onProgress?.(received/total)
      }
    }
  }
  await Promise.all(Array.from({length:background?4:5},download))
  if(!background)return new Blob(blocks)
}

// Данные сессии существуют только до закрытия или перезагрузки страницы.
function createSession(){
  return {
    step:'photo', photo:null, mask:null,
    transform:{x:0,y:0,scale:1,rotation:0},
    globe:null, template:null, fields:{}, aspect:null,
    formats:new Set(['png'])
  }
}

const $=selector=>document.querySelector(selector)
const session=createSession()
const root=$('.photo')
const mobile=matchMedia('(max-width:600px), (max-aspect-ratio:1/1)')
const states=['upload','processing','position','contour','globe','card','preview','done']
const globe=$('.puppy')
const photo=$('.subject')
const original=$('.subject img')
const canvas=$('canvas')
const ctx=canvas.getContext('2d')
const saved=canvas.cloneNode()
const brush=$('.brush')
const zoom=$('#zoom'),size=$('#size')
let hasMask=false,returnPage='upload',mode='erase'
let strokes=[],stroke,drag
function show(page){
  if(page!=='processing')stopProcessing()
  endPositionGesture()
  stroke=null
  root.dataset.state=page
  for(const id of states)$('#'+id).hidden=id!==page
  $('.workspace').hidden=$('#discard').hidden=page!=='contour'
  if(page==='contour'){
    strokes=[]
    brush.style.left=brush.style.top=''
    setMode('erase')
    renderMask()
  }
  renderStep(page)
  window.scrollTo(0,0)
}
function back(){
  if(root.inert)return
  switch(root.dataset.state){
    case 'upload':location.href='index.html';break
    case 'processing':show(returnPage);break
    case 'globe':
    case 'contour':{
      const target=manualDraft?returnPage:'position'
      manualDraft=null
      show(target)
      break
    }
    case 'card':show('globe');break
    case 'preview':show('card');break
    case 'done':show('preview');break
    default:show('upload')
  }
}
$('#cancel').onclick=$('#discard').onclick=$('#back').onclick=back
$('#edit').onclick=()=>show('contour')
$('#next').onclick=()=>show('globe')
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('dialog[open]')&&root.dataset.state!=='upload')back()
})
function range(input){
  const ratio=(input.valueAsNumber-input.min)/(input.max-input.min)
  input.style.setProperty('--fill',ratio*100+'%')
}
function transform(){
  const t=session.transform
  t.scale=zoom.valueAsNumber/100
  photo.style.transform='translate('+t.x+'%,'+t.y+'%) scale('+t.scale+')'
  const cx=50-t.x/t.scale,cy=50-t.y/t.scale
  photo.style.clipPath='circle('+65/t.scale+'% at '+cx+'% '+cy+'%)'
  // Нижняя граница фото остаётся на уровне сугроба при перетаскивании.
  const bottom=cy+50/t.scale
  photo.style.maskImage='linear-gradient(black '+(bottom-1)+'%,transparent '+bottom+'%)'
  $('output[for=zoom]').value=zoom.value+'%'
  range(zoom)
  syncGlobe()
}
zoom.oninput=transform
for(const [id,step] of [['minus',-5],['plus',5]]){
  $('#'+id).onclick=()=>{zoom.value=zoom.valueAsNumber+step;transform()}
}
function resetPosition(){
  session.transform.x=session.transform.y=0
  zoom.value=100
  transform()
}
$('#reset').onclick=resetPosition
const limit=(x,max)=>Math.max(-max,Math.min(max,x))
// Прозрачные углы, отражение и подставка остаются доступны прокрутке.
const hit=document.createElement('span')
hit.className='position-hit'
hit.setAttribute('aria-hidden','true')
globe.append(hit)
const contacts=new Map()
function measureGesture(){
  const [a,b=a]=contacts.values()
  return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
    distance:Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY)}
}
function startPositionGesture(moved){
  drag={...session.transform,start:measureGesture(),moved,
    unit:globe.getBoundingClientRect().width*.0056}
}
function endPositionGesture(){
  drag=null
  for(const id of contacts.keys())if(hit.hasPointerCapture(id))hit.releasePointerCapture(id)
  contacts.clear()
}
hit.onpointerdown=e=>{
  if(e.button!==0||root.dataset.state!=='position'||contacts.size>=2)return
  contacts.set(e.pointerId,e)
  hit.setPointerCapture(e.pointerId)
  startPositionGesture(contacts.size===2)
}
hit.onpointermove=e=>{
  if(!drag||!contacts.has(e.pointerId))return
  contacts.set(e.pointerId,e)
  const point=measureGesture()
  const dx=point.x-drag.start.x,dy=point.y-drag.start.y
  if(!drag.moved&&Math.hypot(dx,dy)<=6)return
  drag.moved=true
  if(contacts.size===2&&drag.start.distance>0){
    zoom.value=100*drag.scale*point.distance/drag.start.distance
  }
  session.transform.x=limit(drag.x+dx/drag.unit,32)
  session.transform.y=limit(drag.y+dy/drag.unit,24)
  transform()
}
hit.onpointerup=hit.onpointercancel=hit.onlostpointercapture=e=>{
  if(!contacts.delete(e.pointerId)||!drag)return
  const tap=e.type==='pointerup'&&!drag.moved&&Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y)<=6
  if(contacts.size)startPositionGesture(true)
  else drag=null
  if(tap)shakeGlobe(globe)
}
window.addEventListener('blur',endPositionGesture)
function setMode(value){
  mode=value
  for(const id of ['erase','restore'])$('#'+id).setAttribute('aria-pressed',String(mode===id))
}
$('#erase').onclick=()=>setMode('erase')
$('#restore').onclick=()=>setMode('restore')
function updateSize(){
  $('output[for=size]').value=size.value+' px'
  brush.style.width='calc('+size.value+' * var(--u) + 2px)'
  range(size)
}
size.oninput=updateSize
function paint(item,start=0){
  ctx.save()
  ctx.beginPath()
  for(let i=start;i<item.points.length;i++){
    const [x,y]=item.points[i]
    ctx.moveTo(x+item.radius,y)
    ctx.arc(x,y,item.radius,0,Math.PI*2)
  }
  ctx.clip()
  ctx.clearRect(0,0,canvas.width,canvas.height)
  if(item.mode==='restore')ctx.drawImage(manualDraft||session.photo||original,0,0,canvas.width,canvas.height)
  ctx.restore()
}
function renderMask(){
  if(!manualDraft&&!session.photo&&!original.naturalWidth)return
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(manualDraft||(hasMask?saved:original),0,0,canvas.width,canvas.height)
  strokes.forEach(item=>paint(item))
}
function moveBrush(e){
  if(!e.isPrimary||!canvas.offsetWidth)return
  const rect=canvas.getBoundingClientRect()
  const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
  brush.style.left=x*100+'%'
  brush.style.top=y*100+'%'
  if(!stroke)return
  const list=stroke.points,from=list.length
  const X=x*canvas.width,Y=y*canvas.height
  const [sx,sy]=list.at(-1)||[X,Y]
  const count=Math.max(1,Math.ceil(Math.hypot(X-sx,Y-sy)*2/stroke.radius))
  for(let i=1;i<=count;i++)list.push([sx+(X-sx)*i/count,sy+(Y-sy)*i/count])
  paint(stroke,from)
}
canvas.onpointerdown=e=>{
  if(!e.isPrimary)return
  canvas.setPointerCapture(e.pointerId)
  stroke={mode,radius:(brush.offsetWidth-2)*canvas.width/(2*canvas.offsetWidth),points:[]}
  strokes.push(stroke)
  moveBrush(e)
}
canvas.onpointermove=moveBrush
canvas.onlostpointercapture=()=>stroke=null
$('#undo').onclick=()=>{strokes.pop();renderMask()}
$('#apply').onclick=()=>{
  const bounds=foregroundBounds(canvas)
  if(!bounds)return photoFailure('Контур пуст. Верните часть снимка или отмените последний мазок.')
  commitPhoto(manualDraft||session.photo||original,canvas,bounds,Boolean(manualDraft))
}
original.onload=()=>{if(root.dataset.state==='contour')renderMask()}
// Начало шкалы в мобильном макете немного смещено.
if(mobile.matches){zoom.min=41;size.min=6}
updateSize()

const filePicker=$('#pictureFile')
const errorWindow=$('#photoError')
const progress=$('.progress')
const displayPhoto=canvas.cloneNode()
let activeJob,manualDraft,failedSource
const modelFiles=new Map()
let preparedWorker
let idleTimer

function pickPhoto(){
  prepareWorker().catch(()=>{})
  filePicker.value=''
  filePicker.click()
}
$('#load').onclick=$('#replace').onclick=pickPhoto
$('#load').disabled=false
filePicker.onchange=()=>{
  const file=filePicker.files[0]
  filePicker.value=''
  if(file)processFile(file)
}
// Выбор мог завершиться до загрузки основного скрипта.
if(filePicker.files.length)queueMicrotask(()=>filePicker.onchange())
function canDrop(){
  return !errorWindow.open&&['upload','position'].includes(root.dataset.state)
}
document.addEventListener('dragover',event=>{
  if(!event.dataTransfer.types.includes('Files'))return
  event.preventDefault()
  event.dataTransfer.dropEffect=canDrop()?'copy':'none'
  root.classList.toggle('dropping',canDrop())
})
document.addEventListener('dragleave',event=>{
  if(!event.relatedTarget)root.classList.remove('dropping')
})
document.addEventListener('drop',event=>{
  event.preventDefault()
  root.classList.remove('dropping')
  if(!canDrop())return
  const files=event.dataTransfer.files
  if(files.length!==1)return photoFailure('Перетащите один снимок.')
  processFile(files[0])
})

function photoFailure(message,source=null){
  failedSource=source
  $('#errorTitle').textContent=source?'Не удалось убрать фон':'Проверьте фото'
  $('#errorMessage').textContent=message
  $('#manual').hidden=!source
  $('#retry').hidden=root.dataset.state==='contour'
  errorWindow.showModal()
}
errorWindow.onclose=()=>{failedSource=null}
$('#manual').onclick=()=>{
  manualDraft=failedSource
  errorWindow.close()
  show('contour')
}
$('#retry').onclick=()=>{
  errorWindow.close()
  pickPhoto()
}
function stopProcessing(){
  if(!activeJob)return
  clearTimeout(activeJob.timeout)
  activeJob.worker?.terminate()
  activeJob.preview?.remove()
  original.hidden=hasMask
  displayPhoto.hidden=false
  activeJob=null
  photo.style.visibility=''
  transform()
}
let weightsReady=0
function updateProgress(label,value){
  if(!activeJob)return
  activeJob.completed=Math.max(activeJob.completed||0,value)
  progress.style.setProperty('--done',activeJob.completed+'%')
  progress.setAttribute('aria-label',label)
  progress.setAttribute('aria-valuetext',label)
}
function modelProgress(fraction){
  weightsReady=fraction
  if(!activeJob?.waitingForModel)return
  const text=fraction<1?'Загрузка модели: '+Math.floor(fraction*100)+'%':'Подготавливаем модель'
  updateProgress(text,6+fraction*58)
}

function decode(data){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data)
  const raw=atob(data)
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes
}
function loadModel(file,key){
  if(modelFiles.has(file))return modelFiles.get(file)
  const promise=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src=file
    script.onload=()=>window[key]?resolve(window[key]):reject(Error('model'))
    script.onerror=()=>reject(Error('model'))
    document.head.append(script)
  }).catch(error=>{modelFiles.delete(file);throw error})
  modelFiles.set(file,promise)
  return promise
}

// Не удерживаем бинарные файлы модели в окне после передачи в worker.
// Одновременные запросы при отмене и повторном выборе используют одну загрузку.
function loadBinary(file){
  if(modelFiles.has(file))return modelFiles.get(file)
  const pending=fetch(file,{mode:'same-origin'}).then(response=>{
    if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error(file)
    return response.blob()
  }).finally(()=>modelFiles.delete(file))
  modelFiles.set(file,pending)
  return pending
}
// В хранилище попадают только неизменяемые веса, без пользовательских файлов.
async function readWeights(){
  if(!modelParts.length)return loadBinary('photo-model.bin')
  if(modelFiles.has('weights'))return modelFiles.get('weights')
  modelProgress(0)
  const pending=fetchWeights(false,undefined,modelProgress).finally(()=>modelFiles.delete('weights'))
  modelFiles.set('weights',pending)
  return pending
}
async function processorFiles(compact){
  if(location.protocol!=='file:'){
    try{
      return await Promise.all([
        loadBinary('photo-worker.js'),
        compact?loadBinary('photo-compact.bin'):readWeights(),
        loadBinary('photo-wasm.bin')
      ])
    }catch(error){
      if(!offlineBundle)throw error
      // Хостинг без выдачи .bin может загрузить автономный комплект.
    }
  }
  return Promise.all([
    loadModel('photo-runtime.js','photoWorkerBlob'),
    compact?loadModel('photo-compact.js','compactWeights'):loadModel('photo-model.js','qualityWeights')
  ])
}

// При двух потоках обе контрольные маски совпали с однопоточным расчётом.
const modelThreads=window.crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'
  &&navigator.hardwareConcurrency>=2?2:1
async function createProcessor(compact,threads=modelThreads){
  const [blob,weights,wasm]=await processorFiles(compact)
  const url=URL.createObjectURL(blob)
  try{
    const worker=new Worker(url)
    worker.postMessage({weights,compact,threads,wasm})
    return worker
  }finally{
    URL.revokeObjectURL(url)
  }
}

function keepWorker(worker){
  // Отвязываем обработчики, чтобы они не удерживали предыдущее фото.
  function release(){
    worker.terminate()
    if(preparedWorker===entry)preparedWorker=null
  }
  const entry=Promise.resolve(worker)
  preparedWorker=entry
  worker.onmessage=worker.onerror=worker.onmessageerror=release
  clearTimeout(idleTimer)
  idleTimer=setTimeout(release,90000)
}

function prepareWorker(){
  if(!preparedWorker){
    const pending=createProcessor(false)
    preparedWorker=pending
    pending.then(worker=>{
      if(preparedWorker===pending)keepWorker(worker)
    },()=>{
      if(preparedWorker===pending)preparedWorker=null
    })
  }
  return preparedWorker
}

function takeWorker(){
  const pending=prepareWorker()
  preparedWorker=null
  clearTimeout(idleTimer)
  return pending
}
// При замене снимка используем уже загруженную модель. К моменту экспорта
// маска сохранена, а память процессора понадобится для полноразмерных кадров.
function releasePhotoProcessor(){
  clearTimeout(idleTimer)
  const pending=preparedWorker
  preparedWorker=null
  pending?.then(worker=>worker.terminate(),()=>{})
  modelFiles.clear()
  for(const key of ['photoWorkerBlob','qualityWeights','compactWeights'])delete window[key]
}
function newCanvas(width,height){
  const surface=document.createElement('canvas')
  surface.width=width
  surface.height=height
  return surface
}
async function supported(file){
  const data=new Uint8Array(await file.slice(0,12).arrayBuffer())
  const starts=(...bytes)=>bytes.every((b,i)=>data[i]===b)
  return starts(255,216,255)||starts(137,80,78,71,13,10,26,10)||
    (starts(82,73,70,70)&&String.fromCharCode(...data.slice(8))==='WEBP')
}
async function decodePhoto(file){
  const url=URL.createObjectURL(file)
  const img=new Image()
  try{
    img.src=url
    await img.decode()
    const w=img.naturalWidth,h=img.naturalHeight
    if(!w||!h)throw Error('decode')
    const scale=Math.min(1,canvas.width/Math.max(w,h))
    const source=newCanvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)))
    const context=source.getContext('2d',{willReadFrequently:true})
    context.imageSmoothingQuality='high'
    context.drawImage(img,0,0,source.width,source.height)
    return source
  }finally{
    URL.revokeObjectURL(url)
  }
}
// Полное фото остаётся доступным кисти, даже если видимая часть значительно меньше.
function square(source){
  const result=newCanvas(canvas.width,canvas.height)
  const scale=result.width/Math.max(source.width,source.height)
  const w=source.width*scale,h=source.height*scale
  result.getContext('2d').drawImage(source,(result.width-w)/2,(result.height-h)/2,w,h)
  return result
}
function foregroundBounds(image){
  const {width:w,height:h}=image
  const data=image.getContext('2d').getImageData(0,0,w,h).data
  let left=w,right=-1,top=h,bottom=-1
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(data[(y*w+x)*4+3]<26)continue
    left=Math.min(x,left);right=Math.max(x,right)
    top=Math.min(y,top);bottom=Math.max(y,bottom)
  }
  if(right<left)return null
  return {left,top,width:right-left+1,height:bottom-top+1}
}
function commitPhoto(source,cutout,bounds,reset){
  stopProcessing()
  manualDraft=null
  session.photo=source
  const target=saved.getContext('2d')
  target.clearRect(0,0,saved.width,saved.height)
  target.drawImage(cutout,0,0)
  hasMask=true
  original.hidden=true
  const {left,top,width,height}=bounds
  const side=displayPhoto.width
  const scale=Math.min(side*.96/width,side*.94/height)
  const context=displayPhoto.getContext('2d')
  context.clearRect(0,0,side,side)
  context.drawImage(saved,side/2-(left+width/2)*scale,side-(top+height)*scale,side*scale,side*scale)
  photo.append(displayPhoto)
  newTexture=true
  if(reset)resetPosition()
  show('position')
}
function finishPhoto(job,source){
  if(activeJob!==job)return
  const cutout=square(source)
  const bounds=foregroundBounds(cutout)
  if(!bounds){
    show(returnPage)
    return photoFailure('На снимке не видно объекта. Выберите другое фото.')
  }
  updateProgress('Фото готово',100)
  commitPhoto(job.preview,cutout,bounds,true)
}
function useAlpha(source,alpha,side){
  const matte=newCanvas(side,side)
  const context=matte.getContext('2d')
  const pixels=context.createImageData(side,side)
  for(let i=0;i<alpha.length;i++)pixels.data[4*i+3]=alpha[i]
  context.putImageData(pixels,0,0)
  const target=source.getContext('2d')
  target.globalCompositeOperation='destination-in'
  target.drawImage(matte,0,0,source.width,source.height)
}
function modelError(job){
  if(activeJob!==job)return
  show(returnPage)
  photoFailure('Попробуйте другой снимок или удалите фон кистью.',job.preview)
}
async function processFile(file){
  if(!canDrop())return
  if(file.size>25*1024*1024)return photoFailure('Размер снимка превышает 25 МБ.')
  returnPage=root.dataset.state
  const job=activeJob={}
  photo.style.visibility='hidden'
  updateProgress('Читаем фото',2)
  show('processing')
  try{
    if(!await supported(file))throw Error('format')
    if(activeJob!==job)return
    const source=await decodePhoto(file)
    if(activeJob!==job)return
    job.preview=square(source)
    original.hidden=displayPhoto.hidden=true
    photo.append(job.preview)
    photo.style.transform=photo.style.maskImage=photo.style.clipPath='none'
    photo.style.visibility=''
    job.waitingForModel=true
    modelProgress(weightsReady)
    await segment(job,source,false)
  }catch(error){
    if(activeJob!==job)return
    if(job.preview)return modelError(job)
    show(returnPage)
    photoFailure(error.message==='format'?'Выберите файл JPG, PNG или WebP до 25 МБ.':'Не удалось прочитать изображение. Выберите другой файл.')
  }
}
async function segment(job,source,compact,threads=modelThreads){
  let finished=false
  function retry(){
    if(finished||activeJob!==job)return
    finished=true
    clearTimeout(job.timeout)
    job.worker?.terminate()
    if(threads>1)segment(job,source,false,1)
    else if(compact)modelError(job)
    else segment(job,source,true,1)
  }
  job.timeout=setTimeout(retry,compact?60000:120000)
  try{
    const side=compact?320:1024
    const input=newCanvas(side,side)
    const context=input.getContext('2d')
    context.drawImage(source,0,0,side,side)
    const pixels=context.getImageData(0,0,side,side).data
    let clear=0
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]<16)clear++
    // Уже вырезанные PNG и WebP не пропускаем через сеть повторно.
    if(clear>side*side*.02)return finishPhoto(job,source)
    const worker=await (compact||threads!==modelThreads?createProcessor(compact,threads):takeWorker())
    if(activeJob!==job||finished){
      worker.terminate()
      return
    }
    job.worker=worker
    job.waitingForModel=false
    updateProgress('Подготавливаем модель',68)
    job.worker.onerror=job.worker.onmessageerror=retry
    job.worker.onmessage=({data})=>{
      if(activeJob!==job||finished)return
      if(data.step){
        if(data.step==='run')warmThumbnails('#bases')
        return data.step==='run'?updateProgress('Удаляем фон',73):updateProgress('Уточняем контур',93)
      }
      if(data.error)return retry()
      try{
        useAlpha(source,data.alpha,data.side)
        if(!compact){
          keepWorker(worker)
          job.worker=null
        }
        finishPhoto(job,source)
      }catch{modelError(job)}
    }
    worker.postMessage({pixels,compact},[pixels.buffer])
  }catch{
    retry()
  }
}

const activeGlobe=document.querySelector('.puppy')
let scene3D,loadingScene=false,sceneFailed=false,newTexture=true,pendingShake=false
function syncGlobe(){
  const visible=['position','globe','card','preview','done'].includes(session.step)
  if(!visible){
    activeGlobe.classList.remove('live')
    pendingShake=false
    return
  }
  if(scene3D){
    const useExample=!hasMask
    const image=useExample?scene3D.example:displayPhoto
    scene3D.update(image,session.transform,session.globe||0,newTexture)
    newTexture=false
    activeGlobe.classList.toggle('live',!scene3D.lost())
    if(pendingShake){
      pendingShake=false
      shakeGlobe(activeGlobe)
    }
    return
  }
  if(loadingScene||sceneFailed)return
  loadingScene=true
  const script=document.createElement('script')
  script.src=location.protocol==='file:'?'snow-scene.js':'scene-loader.js'
  const fail=error=>{
    console.warn('3D недоступно, оставляем слои макета',error)
    sceneFailed=true
    if(pendingShake)shakeGlobe(activeGlobe)
  }
  script.onerror=fail
  script.onload=async()=>{
    try{
      scene3D=await window.loadSnowScene(activeGlobe,!hasMask)
      syncGlobe()
    }catch(error){fail(error)}
    finally{delete window.loadSnowScene}
  }
  document.head.append(script)
}
document.querySelector('.shake').onclick=()=>shakeGlobe(activeGlobe)
transform()
function shakeGlobe(globe){

  if(globe.classList.contains('live'))return scene3D.shake()
  if(!sceneFailed&&!scene3D){
    pendingShake=true
    syncGlobe()
    return
  }
  globe.querySelector('.flurry')?.remove()
  const snow=document.createElement('div')
  snow.className='flurry'
  globe.append(snow)
  // Слои разной резкости из макета проходят верхнюю точку вместе.
  const layers=matchMedia('(max-width:600px), (max-aspect-ratio:1/1)').matches?1:3
  for(let i=0;i<layers;i++){
    const layer=document.createElement('div')
    layer.className=layers===1?'mobile-snow':'snow-'+i
    snow.append(layer)
    const duration=3000-i*260
    layer.animate([
      {transform:'translateY(82%) scale(.65)',opacity:0,easing:'ease-out'},
      {transform:'none',opacity:1,offset:800/duration,easing:'ease-in'},
      {transform:'translate('+((i-1)*5)+'%,90%)',opacity:0}
    ],{duration,fill:'forwards'})
  }
  setTimeout(()=>snow.remove(),3100)
}

// Горизонтальным движением пальца можно трясти шар. Вертикальный
// жест остаётся браузеру для прокрутки страницы.
function bindGlobeControls(el,{enabled,model,tap,press=()=>{},release=()=>{},activity=()=>{}}){

  let hold=null,sample=null,lastImpulse=-Infinity
  const measure=e=>({x:e.clientX,y:e.clientY,time:e.timeStamp})
  function grip(){
    if(!hold||hold.gripped||!model())return
    hold.gripped=true
    model().shake({grip:true})
  }
  function reset(){
    sample=null
    if(!hold)return
    const previous=hold
    hold=null
    clearTimeout(previous.timer)
    if(previous.gripped)model()?.shake({grip:false})
    if(el.hasPointerCapture(previous.id))el.releasePointerCapture(previous.id)
    release()
  }
  el.addEventListener('pointerenter',e=>{
    if(enabled()){sample=measure(e);lastImpulse=-Infinity}
  })
  el.addEventListener('pointerleave',()=>{if(!hold)sample=null})
  el.addEventListener('pointerdown',e=>{
    if(!enabled()||hold||!e.isPrimary||e.button!==0)return
    el.setPointerCapture(e.pointerId)
    sample=measure(e)
    lastImpulse=-Infinity
    hold={...sample,id:e.pointerId,moved:false,touch:e.pointerType==='touch'}
    if(!hold.touch)hold.timer=setTimeout(grip,200)
    press()
  })
  el.addEventListener('pointermove',e=>{
    if(!e.isPrimary||(!hold&&!enabled()))return
    if(hold){
      if(hold.id!==e.pointerId)return
      if(hold.touch&&!hold.gripped&&Math.abs(e.clientY-hold.y)>Math.abs(e.clientX-hold.x))return
      if(Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>7)hold.moved=true
      if(!hold.moved)return
      grip()
    }else if(e.buttons||e.pointerType!=='mouse')return
    if(!model())return
    if(!sample){sample=measure(e);return}
    if(e.timeStamp-lastImpulse<55)return
    const dt=e.timeStamp-sample.time
    const dx=e.clientX-sample.x,dy=e.clientY-sample.y
    const distance=Math.hypot(dx,dy)
    if(distance<(hold?4:9))return
    sample=measure(e)
    lastImpulse=e.timeStamp
    const velocity=distance/Math.max(16,Math.min(dt,110))
    const strength=hold?Math.min(1,velocity/.92):Math.min(1,velocity/1.3)*.28
    if(strength<.035)return
    model().shake({strength,x:dx/distance,y:-dy/distance})
    if(!hold)activity()
  })
  el.addEventListener('pointerup',e=>{
    if(hold?.id!==e.pointerId)return
    const short=!hold.moved&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)<=7&&e.timeStamp-hold.time<450
    reset()
    if(short)tap()
  })
  // Активация с клавиатуры или через вспомогательные технологии.
  el.addEventListener('click',e=>{if(!e.detail&&enabled())tap()})
  for(const type of ['lostpointercapture','pointercancel']){
    el.addEventListener(type,e=>{if(hold?.id===e.pointerId)reset()})
  }
  window.addEventListener('blur',reset)
  return reset
}

const catalog={"bases":["24c250b55f391a55.png","56b95be94d614a37.png","038ba73d4eb79336.png","023397c7130e9028.png","2a3857ddf9d757b1.png"],"defs":[{"name":"Синий час","fields":["Зима • 2027","С Новым годом!","Пусть дома всегда будет тепло"]},
{"name":"Встреча в городе","fields":["С Новым годом!","За новые встречи и старую дружбу!","Обнимаю, Саша"]},
{"name":"Золотая полночь","fields":["Полночь / 31 декабря","2027","С Новым годом!"]},
{"name":"Первый снег","fields":["Для Маши","С Новым годом!","Больше времени для тех, кто рядом.","С любовью, Лена"]},
{"name":"На весь год","fields":["31.12 / 01.01","С Новым годом!","Пусть везёт весь год"]}],"layouts":[{"w":1080,"h":1350,"bg":"linear-gradient(180deg, rgba(6, 19, 38, 0.6) 0%, rgba(23, 42, 67, 0.08) 46%, rgba(10, 29, 59, 0.15) 80%, rgba(9, 19, 42, 0.8) 100%),url(assets/84b826bb10367167.webp) center/cover","layers":[{"type":"text","x":540.19,"y":85,"width":261,"height":28,"rot":0,"str":"З И М А     •     2 0 2 7","size":25,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"line","x":115,"y":86,"width":190,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"line","x":775,"y":86,"width":190,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"text","x":537.236,"y":238.152,"width":875,"height":220,"rot":0,"str":"С НОВЫМ","size":196,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"text","x":543.837,"y":387.175,"width":818,"height":253,"rot":0,"str":"ГОДОМ!","size":226,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"globe","x":104,"y":402,"width":871.209},
{"type":"text","x":136.727,"y":512.776,"width":38,"height":93,"rot":0,"str":"*","size":82.8,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":960,"y":574.5,"width":26,"height":65,"rot":0,"str":"*","size":57.6,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":913.529,"y":527.254,"width":14,"height":34,"rot":0,"str":"*","size":30.6,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":172.502,"y":567.151,"width":15,"height":36,"rot":0,"str":"*","size":32.4,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":540.104,"y":1228.877,"width":727,"height":68,"rot":0,"str":"Пусть дома всегда будет тепло","size":61,"font":"Cormorant","weight":500,"spacing":-0.01,"color":"#fff9ee","field":2}]},
{"w":1080,"h":1350,"bg":"linear-gradient(180deg, rgba(27, 24, 49, 0.59) 0%, rgba(16, 28, 55, 0.28) 35%, rgba(35, 19, 37, 0.24) 72%, rgba(22, 15, 33, 0.9) 100%),url(assets/9b5a8c158eadee01.webp) center/cover","layers":[{"type":"text","x":494.155,"y":191.799,"width":763,"height":256,"rot":-6,"str":"С Новым","size":229,"font":"Comforter","weight":400,"spacing":0,"color":"#fff9ee","field":0},
{"type":"text","x":646.908,"y":318.543,"width":549,"height":289,"rot":-6,"str":"годом!","size":258,"font":"Comforter","weight":400,"spacing":0,"color":"#f2ce99","field":0},
{"type":"globe","x":106,"y":376.576,"width":868},
{"type":"text","x":541.532,"y":1204.91,"width":618,"height":40,"rot":0,"str":"За новые встречи и старую дружбу!","size":36,"font":"Manrope","weight":500,"spacing":0,"color":"#fff9ee","field":1},
{"type":"text","x":539.842,"y":1287.788,"width":313,"height":53,"rot":0,"str":"Обнимаю, Саша","size":47,"font":"MarckScript","weight":400,"spacing":0,"color":"#f2ce99","field":2}]},
{"w":1080,"h":1350,"bg":"linear-gradient(#180f14b8,#1b13208c 55%,#21121ae0),url(assets/91c1e1f0562d0260.webp) center/cover","layers":[{"type":"text","x":540.001,"y":86.073,"width":411,"height":26,"rot":0,"str":"П О Л Н О Ч Ь    /    3 1   Д Е К А Б Р Я","size":23,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"text","x":536.314,"y":353.7,"width":871,"height":435,"rot":0,"str":"2027","size":388,"font":"Prata","weight":400,"spacing":-0.06,"color":"#f7d399","field":1},
{"type":"globe","x":90,"y":352.8,"width":900},
{"type":"text","x":81.086,"y":548.111,"width":27,"height":67,"rot":0,"str":"*","size":59.4,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":944.644,"y":592.468,"width":40,"height":99,"rot":0,"str":"*","size":88.2,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":993.446,"y":517.946,"width":17,"height":40,"rot":0,"str":"*","size":36,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":155.225,"y":1036.125,"width":23,"height":56,"rot":0,"str":"*","size":50.4,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"script","x":139.5,"y":1171.042,"width":801,"height":119.916,"src":"0d03f406d992ff4d.svg"}]},
{"w":1080,"h":1350,"bg":"linear-gradient(180deg, rgb(242, 242, 234) 0%, rgb(221, 229, 239) 65%, rgb(158, 173, 195) 84%, rgb(212, 223, 237) 100%)","layers":[{"type":"text","x":540.418,"y":102.706,"width":197,"height":27,"rot":0,"str":"Д Л Я   М А Ш И","size":24,"font":"Manrope","weight":500,"spacing":0.1,"color":"#172039","field":0},
{"type":"text","x":545.24,"y":255.67,"width":769,"height":130,"rot":0,"str":"С Новым годом!","size":116,"font":"Manrope","weight":300,"spacing":-0.06,"color":"#172039","field":1},
{"type":"text","x":540.256,"y":382.42,"width":578,"height":37,"rot":0,"str":"Больше времени для тех, кто рядом.","size":33,"font":"Manrope","weight":500,"spacing":0,"color":"#172039","field":2},
{"type":"globe","x":172.5,"y":486.02,"width":735},
{"type":"text","x":539.318,"y":1233.41,"width":416,"height":67,"rot":0,"str":"С любовью, Лена","size":60,"font":"MarckScript","weight":400,"spacing":0,"color":"#172039","field":3},
{"type":"snow","src":["0c84dca86c3084c8.svg","25521e96806e08fb.svg"]}]},
{"w":1080,"h":1350,"bg":"linear-gradient(180deg, rgb(142, 16, 37) 0%, rgb(205, 41, 50) 51%, rgb(163, 29, 49) 79%, rgb(91, 16, 38) 100%)","layers":[{"type":"text","x":541.003,"y":69,"width":285,"height":28,"rot":0,"str":"3 1 . 1 2     /     0 1 . 0 1","size":25,"font":"Manrope","weight":500,"spacing":0.1,"color":"#fff3e0","field":0},
{"type":"text","x":542.7,"y":220.25,"width":977,"height":181,"rot":0,"str":"С НОВЫМ","size":162,"font":"Unbounded","weight":700,"spacing":-0.05,"color":"#fff3e0","field":1},
{"type":"text","x":537.75,"y":381.591,"width":1001,"height":232,"rot":0,"str":"ГОДОМ!","size":206.8,"font":"Unbounded","weight":700,"spacing":-0.06,"color":"#fff3e0","field":1},
{"type":"globe","x":80.5,"y":397.308,"width":919},
{"type":"text","x":539.052,"y":1276.593,"width":580,"height":43,"rot":0,"str":"ПУСТЬ ВЕЗЁТ ВЕСЬ ГОД","size":38,"font":"Unbounded","weight":500,"spacing":0.02,"color":"#fff3e0","field":2}]},
{"w":1080,"h":1920,"bg":"linear-gradient(180deg, rgba(6, 19, 38, 0.6) 0%, rgba(23, 42, 67, 0.08) 46%, rgba(10, 29, 59, 0.15) 80%, rgba(9, 19, 42, 0.8) 100%),url(assets/84b826bb10367167.webp) center/cover","layers":[{"type":"text","x":540.243,"y":175.52,"width":334,"height":36,"rot":0,"str":"З И М А     •     2 0 2 7","size":32,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"line","x":185,"y":176,"width":178,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"line","x":717,"y":176,"width":178,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"text","x":537.095,"y":381.772,"width":920,"height":231,"rot":0,"str":"С НОВЫМ","size":206,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"text","x":544.193,"y":583.163,"width":894,"height":277,"rot":0,"str":"ГОДОМ!","size":247,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"globe","x":39,"y":696.264,"width":1002},
{"type":"text","x":109.17,"y":730.919,"width":25,"height":60,"rot":0,"str":"*","size":54,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":946.431,"y":781.944,"width":17,"height":41,"rot":0,"str":"*","size":37,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":903.723,"y":722.973,"width":9,"height":20,"rot":0,"str":"*","size":18,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":172.662,"y":776.467,"width":10,"height":25,"rot":0,"str":"*","size":22,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":540.115,"y":1694.742,"width":799,"height":75,"rot":0,"str":"Пусть дома всегда будет тепло","size":67,"font":"Cormorant","weight":500,"spacing":-0.01,"color":"#fff9ee","field":2}]},
{"w":1080,"h":1920,"bg":"linear-gradient(180deg, rgba(27, 24, 49, 0.59) 0%, rgba(16, 28, 55, 0.28) 35%, rgba(35, 19, 37, 0.24) 72%, rgba(22, 15, 33, 0.9) 100%),url(assets/9b5a8c158eadee01.webp) center/cover","layers":[{"type":"text","x":479.166,"y":368.788,"width":843,"height":283,"rot":-6,"str":"С Новым","size":253,"font":"Comforter","weight":400,"spacing":0,"color":"#fff9ee","field":0},
{"type":"text","x":633.053,"y":542.879,"width":630,"height":332,"rot":-6,"str":"годом!","size":296,"font":"Comforter","weight":400,"spacing":0,"color":"#f2ce99","field":0},
{"type":"globe","x":25,"y":597.96,"width":1030},
{"type":"text","x":541.787,"y":1595.895,"width":721,"height":47,"rot":0,"str":"За новые встречи и старую дружбу!","size":42,"font":"Manrope","weight":500,"spacing":0,"color":"#fff9ee","field":1},
{"type":"text","x":539.774,"y":1720.868,"width":446,"height":75,"rot":0,"str":"Обнимаю, Саша","size":67,"font":"MarckScript","weight":400,"spacing":0,"color":"#f2ce99","field":2}]},
{"w":1080,"h":1920,"bg":"linear-gradient(#180f14b8,#1b13208c 55%,#21121ae0),url(assets/91c1e1f0562d0260.webp) center/cover","layers":[{"type":"text","x":540.002,"y":161.917,"width":518,"height":32,"rot":0,"str":"П О Л Н О Ч Ь    /    3 1   Д Е К А Б Р Я","size":29,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"text","x":536.029,"y":514.2,"width":938,"height":468,"rot":0,"str":"2027","size":418,"font":"Prata","weight":400,"spacing":-0.06,"color":"#f7d399","field":1},
{"type":"globe","x":5,"y":569.24,"width":1070},
{"type":"text","x":105.446,"y":817.946,"width":17,"height":40,"rot":0,"str":"*","size":36,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":970.354,"y":845.437,"width":19,"height":47,"rot":0,"str":"*","size":42,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":923.646,"y":791.465,"width":11,"height":26,"rot":0,"str":"*","size":23,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":106.539,"y":1353.955,"width":14,"height":34,"rot":0,"str":"*","size":30,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"script","x":102.5,"y":1601.503,"width":875,"height":130.994,"src":"1fe3c33d3b69a25a.svg"}]},
{"w":1080,"h":1920,"bg":"linear-gradient(180deg, rgb(242, 242, 234) 0%, rgb(221, 229, 239) 65%, rgb(158, 173, 195) 84%, rgb(212, 223, 237) 100%)","layers":[{"type":"text","x":540.505,"y":182.707,"width":238,"height":32,"rot":0,"str":"Д Л Я   М А Ш И","size":29,"font":"Manrope","weight":500,"spacing":0.1,"color":"#172039","field":0},
{"type":"text","x":545.963,"y":377.59,"width":875,"height":148,"rot":0,"str":"С Новым годом!","size":132,"font":"Manrope","weight":300,"spacing":-0.06,"color":"#172039","field":1},
{"type":"text","x":540.303,"y":538.36,"width":683,"height":44,"rot":0,"str":"Больше времени для тех, кто рядом.","size":39,"font":"Manrope","weight":500,"spacing":0,"color":"#172039","field":2},
{"type":"globe","x":61,"y":735.456,"width":958},
{"type":"text","x":539.136,"y":1721.186,"width":526,"height":85,"rot":0,"str":"С любовью, Лена","size":76,"font":"MarckScript","weight":400,"spacing":0,"color":"#172039","field":3},
{"type":"snow","src":["68b7aee05ff2dd20.svg","5d05f102bda18382.svg"]}]},
{"w":1080,"h":1920,"bg":"linear-gradient(180deg, rgb(142, 16, 37) 0%, rgb(205, 41, 50) 51%, rgb(163, 29, 49) 79%, rgb(91, 16, 38) 100%)","layers":[{"type":"text","x":541.164,"y":165.44,"width":330,"height":32,"rot":0,"str":"3 1 . 1 2     /     0 1 . 0 1","size":29,"font":"Manrope","weight":500,"spacing":0.1,"color":"#fff3e0","field":0},
{"type":"text","x":542.683,"y":386.375,"width":971,"height":180,"rot":0,"str":"С НОВЫМ","size":161,"font":"Unbounded","weight":700,"spacing":-0.05,"color":"#fff3e0","field":1},
{"type":"text","x":537.813,"y":591.308,"width":973,"height":225,"rot":0,"str":"ГОДОМ!","size":201,"font":"Unbounded","weight":700,"spacing":-0.06,"color":"#fff3e0","field":1},
{"type":"globe","x":-10,"y":620.2,"width":1100},
{"type":"text","x":538.852,"y":1724.044,"width":702,"height":52,"rot":0,"str":"ПУСТЬ ВЕЗЁТ ВЕСЬ ГОД","size":46,"font":"Unbounded","weight":500,"spacing":0.02,"color":"#fff3e0","field":2}]},
{"w":1080,"h":1080,"bg":"linear-gradient(180deg, rgba(6, 19, 38, 0.6) 0%, rgba(23, 42, 67, 0.08) 46%, rgba(10, 29, 59, 0.15) 80%, rgba(9, 19, 42, 0.8) 100%),url(assets/84b826bb10367167.webp) center/cover","layers":[{"type":"text","x":540.175,"y":57.28,"width":240,"height":26,"rot":0,"str":"З И М А     •     2 0 2 7","size":23,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"line","x":218,"y":58,"width":147,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"line","x":715,"y":58,"width":147,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"text","x":537.814,"y":169.36,"width":692,"height":174,"rot":0,"str":"С НОВЫМ","size":155,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"text","x":543.124,"y":284.7,"width":666,"height":206,"rot":0,"str":"ГОДОМ!","size":184,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"globe","x":177.5,"y":289.7,"width":725},
{"type":"text","x":171.262,"y":429.928,"width":22,"height":54,"rot":0,"str":"*","size":48,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":921.508,"y":351.952,"width":15,"height":36,"rot":0,"str":"*","size":32,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":881.723,"y":425.973,"width":9,"height":20,"rot":0,"str":"*","size":18,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":122.723,"y":498.973,"width":9,"height":20,"rot":0,"str":"*","size":18,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":540.094,"y":990.513,"width":656,"height":62,"rot":0,"str":"Пусть дома всегда будет тепло","size":55,"font":"Cormorant","weight":500,"spacing":-0.01,"color":"#fff9ee","field":2}]},
{"w":1080,"h":1080,"bg":"linear-gradient(180deg, rgba(27, 24, 49, 0.59) 0%, rgba(16, 28, 55, 0.28) 35%, rgba(35, 19, 37, 0.24) 72%, rgba(22, 15, 33, 0.9) 100%),url(assets/9b5a8c158eadee01.webp) center/cover","layers":[{"type":"text","x":439.432,"y":143.393,"width":540,"height":181,"rot":-6,"str":"С Новым","size":162,"font":"Comforter","weight":400,"spacing":0,"color":"#fff9ee","field":0},
{"type":"text","x":617.648,"y":216.377,"width":398,"height":209,"rot":-6,"str":"годом!","size":187,"font":"Comforter","weight":400,"spacing":0,"color":"#f2ce99","field":0},
{"type":"globe","x":178.5,"y":258.436,"width":723},
{"type":"text","x":541.404,"y":943.667,"width":566,"height":37,"rot":0,"str":"За новые встречи и старую дружбу!","size":33,"font":"Manrope","weight":500,"spacing":0,"color":"#fff9ee","field":1},
{"type":"text","x":539.858,"y":1016.268,"width":280,"height":47,"rot":0,"str":"Обнимаю, Саша","size":42,"font":"MarckScript","weight":400,"spacing":0,"color":"#f2ce99","field":2}]},
{"w":1080,"h":1080,"bg":"linear-gradient(#180f14b8,#1b13208c 55%,#21121ae0),url(assets/91c1e1f0562d0260.webp) center/cover","layers":[{"type":"text","x":540.001,"y":60.458,"width":375,"height":24,"rot":0,"str":"П О Л Н О Ч Ь    /    3 1   Д Е К А Б Р Я","size":21,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"text","x":536.998,"y":256.4,"width":709,"height":354,"rot":0,"str":"2027","size":316,"font":"Prata","weight":400,"spacing":-0.06,"color":"#f7d399","field":1},
{"type":"globe","x":182,"y":265.512,"width":716},
{"type":"text","x":122.585,"y":395.459,"width":13,"height":30,"rot":0,"str":"*","size":27,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":914.323,"y":502.434,"width":20,"height":49,"rot":0,"str":"*","size":44,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":961.692,"y":429.97,"width":9,"height":22,"rot":0,"str":"*","size":20,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":177.539,"y":802.955,"width":14,"height":34,"rot":0,"str":"*","size":30,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"script","x":197.5,"y":927.725,"width":685,"height":102.55,"src":"ae7a542a608aa3cd.svg"}]},
{"w":1080,"h":1080,"bg":"linear-gradient(180deg, rgb(242, 242, 234) 0%, rgb(221, 229, 239) 65%, rgb(158, 173, 195) 84%, rgb(212, 223, 237) 100%)","layers":[{"type":"text","x":540.4,"y":62.906,"width":189,"height":26,"rot":0,"str":"Д Л Я   М А Ш И","size":23,"font":"Manrope","weight":500,"spacing":0.1,"color":"#172039","field":0},
{"type":"text","x":544.653,"y":162.173,"width":683,"height":115,"rot":0,"str":"С Новым годом!","size":103,"font":"Manrope","weight":300,"spacing":-0.06,"color":"#172039","field":1},
{"type":"text","x":540.241,"y":263.94,"width":543,"height":35,"rot":0,"str":"Больше времени для тех, кто рядом.","size":31,"font":"Manrope","weight":500,"spacing":0,"color":"#172039","field":2},
{"type":"globe","x":204,"y":326.704,"width":672},
{"type":"text","x":539.42,"y":993.724,"width":353,"height":57,"rot":0,"str":"С любовью, Лена","size":51,"font":"MarckScript","weight":400,"spacing":0,"color":"#172039","field":3},
{"type":"snow","src":["37cb8fdf62f1ee6c.svg","1e7789d2f3b5b3d3.svg"]}]},
{"w":1080,"h":1080,"bg":"linear-gradient(180deg, rgb(142, 16, 37) 0%, rgb(205, 41, 50) 51%, rgb(163, 29, 49) 79%, rgb(91, 16, 38) 100%)","layers":[{"type":"text","x":540.883,"y":53.42,"width":250,"height":25,"rot":0,"str":"3 1 . 1 2     /     0 1 . 0 1","size":22,"font":"Manrope","weight":500,"spacing":0.1,"color":"#fff3e0","field":0},
{"type":"text","x":542.35,"y":162.875,"width":850,"height":158,"rot":0,"str":"С НОВЫМ","size":141,"font":"Unbounded","weight":700,"spacing":-0.05,"color":"#fff3e0","field":1},
{"type":"text","x":538.216,"y":295.43,"width":794,"height":184,"rot":0,"str":"ГОДОМ!","size":164,"font":"Unbounded","weight":700,"spacing":-0.06,"color":"#fff3e0","field":1},
{"type":"globe","x":140,"y":254.6,"width":800},
{"type":"text","x":539.077,"y":1018.818,"width":564,"height":41,"rot":0,"str":"ПУСТЬ ВЕЗЁТ ВЕСЬ ГОД","size":37,"font":"Unbounded","weight":500,"spacing":0.02,"color":"#fff3e0","field":2}]},
{"w":1920,"h":1080,"bg":"linear-gradient(180deg, rgba(6, 19, 38, 0.6) 0%, rgba(23, 42, 67, 0.08) 46%, rgba(10, 29, 59, 0.15) 80%, rgba(9, 19, 42, 0.8) 100%),url(assets/84b826bb10367167.webp) center/cover","layers":[{"type":"text","x":495.213,"y":198.58,"width":292,"height":31,"rot":0,"str":"З И М А     •     2 0 2 7","size":28,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"line","x":173,"y":199,"width":147,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"line","x":670,"y":199,"width":147,"height":1,"color":"#f2ce99","opacity":0.74},
{"type":"text","x":492.546,"y":422.788,"width":777,"height":195,"rot":0,"str":"С НОВЫМ","size":174,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"text","x":498.582,"y":579.112,"width":764,"height":236,"rot":0,"str":"ГОДОМ!","size":211,"font":"Cormorant","weight":500,"spacing":-0.04,"color":"#fff3e0","field":1},
{"type":"globe","x":852,"y":99,"width":1092.264},
{"type":"text","x":908.462,"y":307.947,"width":16,"height":39,"rot":0,"str":"*","size":35,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":1004.416,"y":596.443,"width":18,"height":43,"rot":0,"str":"*","size":38,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":953.723,"y":648.973,"width":9,"height":20,"rot":0,"str":"*","size":18,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":113.677,"y":722.469,"width":10,"height":24,"rot":0,"str":"*","size":21,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":495.094,"y":817.513,"width":656,"height":62,"rot":0,"str":"Пусть дома всегда будет тепло","size":55,"font":"Cormorant","weight":500,"spacing":-0.01,"color":"#fff9ee","field":2}]},
{"w":1920,"h":1080,"bg":"linear-gradient(180deg, rgba(27, 24, 49, 0.59) 0%, rgba(16, 28, 55, 0.28) 35%, rgba(35, 19, 37, 0.24) 72%, rgba(22, 15, 33, 0.9) 100%), linear-gradient(90deg, rgba(4, 9, 29, 0.42) 0%, rgba(4, 9, 29, 0.48) 36%, rgba(4, 9, 29, 0) 66%, rgba(4, 9, 29, 0) 100%),url(assets/9b5a8c158eadee01.webp) center/cover","layers":[{"type":"text","x":461.175,"y":371.356,"width":766,"height":258,"rot":-6,"str":"С Новым","size":230,"font":"Comforter","weight":400,"spacing":0,"color":"#fff9ee","field":0},
{"type":"text","x":588.937,"y":521.345,"width":555,"height":292,"rot":-6,"str":"годом!","size":261,"font":"Comforter","weight":400,"spacing":0,"color":"#f2ce99","field":0},
{"type":"globe","x":840,"y":156,"width":994},
{"type":"text","x":505.66,"y":782.652,"width":669,"height":44,"rot":0,"str":"За новые встречи и старую дружбу!","size":39,"font":"Manrope","weight":500,"spacing":0,"color":"#fff9ee","field":1},
{"type":"text","x":504.814,"y":882.72,"width":366,"height":62,"rot":0,"str":"Обнимаю, Саша","size":55,"font":"MarckScript","weight":400,"spacing":0,"color":"#f2ce99","field":2}]},
{"w":1920,"h":1080,"bg":"linear-gradient(#180f14b8,#1b13208c 55%,#21121ae0),url(assets/91c1e1f0562d0260.webp) center/cover","layers":[{"type":"text","x":521.001,"y":196.88,"width":429,"height":27,"rot":0,"str":"П О Л Н О Ч Ь    /    3 1   Д Е К А Б Р Я","size":24,"font":"Manrope","weight":500,"spacing":0.06,"color":"#f2ce99","field":0},
{"type":"text","x":517.438,"y":510,"width":842,"height":420,"rot":0,"str":"2027","size":375,"font":"Prata","weight":400,"spacing":-0.06,"color":"#f7d399","field":1},
{"type":"globe","x":911,"y":126,"width":1048},
{"type":"text","x":119.478,"y":745.949,"width":16,"height":38,"rot":0,"str":"*","size":34,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":951.308,"y":724.433,"width":21,"height":50,"rot":0,"str":"*","size":45,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":906.708,"y":786.972,"width":9,"height":21,"rot":0,"str":"*","size":19,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"text","x":974.615,"y":267.463,"width":12,"height":28,"rot":0,"str":"*","size":25,"font":"Cormorant","weight":500,"spacing":0,"color":"#f2ce99","field":null},
{"type":"script","x":161,"y":776.105,"width":720,"height":107.789,"src":"aa9801774c7e5dcf.svg"}]},
{"w":1920,"h":1080,"bg":"linear-gradient(180deg, rgb(242, 242, 234) 0%, rgb(221, 229, 239) 65%, rgb(158, 173, 195) 84%, rgb(212, 223, 237) 100%)","layers":[{"type":"text","x":516.47,"y":179.106,"width":222,"height":30,"rot":0,"str":"Д Л Я   М А Ш И","size":27,"font":"Manrope","weight":500,"spacing":0.1,"color":"#172039","field":0},
{"type":"text","x":518.994,"y":430.933,"width":553,"height":318,"rot":0,"str":"С Новым\nгодом!","size":151,"font":"Manrope","weight":300,"spacing":-0.06,"color":"#172039","field":1},
{"type":"text","x":516.295,"y":705.62,"width":666,"height":43,"rot":0,"str":"Больше времени для тех, кто рядом.","size":38,"font":"Manrope","weight":500,"spacing":0,"color":"#172039","field":2},
{"type":"globe","x":958,"y":116.496,"width":928},
{"type":"text","x":515.307,"y":868.208,"width":423,"height":68,"rot":0,"str":"С любовью, Лена","size":61,"font":"MarckScript","weight":400,"spacing":0,"color":"#172039","field":3},
{"type":"snow","src":["d2e2c4d21657cb9d.svg","2af4c0ab3aff7dec.svg"]}]},
{"w":1920,"h":1080,"bg":"linear-gradient(180deg, rgb(142, 16, 37) 0%, rgb(205, 41, 50) 51%, rgb(163, 29, 49) 79%, rgb(91, 16, 38) 100%)","layers":[{"type":"text","x":497.083,"y":188.72,"width":307,"height":30,"rot":0,"str":"3 1 . 1 2     /     0 1 . 0 1","size":27,"font":"Manrope","weight":500,"spacing":0.1,"color":"#fff3e0","field":0},
{"type":"text","x":498.283,"y":412.875,"width":826,"height":153,"rot":0,"str":"С НОВЫМ","size":137,"font":"Unbounded","weight":700,"spacing":-0.05,"color":"#fff3e0","field":1},
{"type":"text","x":494.194,"y":588.045,"width":804,"height":186,"rot":0,"str":"ГОДОМ!","size":166,"font":"Unbounded","weight":700,"spacing":-0.06,"color":"#fff3e0","field":1},
{"type":"globe","x":907.5,"y":53.62,"width":1035},
{"type":"text","x":495.052,"y":848.232,"width":580,"height":43,"rot":0,"str":"ПУСТЬ ВЕЗЁТ ВЕСЬ ГОД","size":38,"font":"Unbounded","weight":500,"spacing":0.02,"color":"#fff3e0","field":2}]}]}

// Нумерация соответствует шаблонам cards.json. Значения по умолчанию
// принадлежат макету, пользовательские значения - всей открытке.
const fieldRoles=[
  ['date','greeting','wish'],
  ['greeting','wish','signature'],
  ['date','year','greeting'],
  ['recipient','greeting','wish','signature'],
  ['date','greeting','wish']
]
const fieldNames={
  date:'Дата', greeting:'Поздравление', wish:'Пожелание',
  signature:'Подпись', year:'Год', recipient:'Обращение'
}
function cardValue(index,field){
  return session.fields[fieldRoles[index][field]]??designs[index].fields[field]
}

// Размеры свободных областей в пикселях исходной композиции.
// Порядок форматов: 4:5, 9:16, 1:1, 16:9.
const wishHeights={
  0:[136,220,122,204], 1:[90,144,76,122],
  3:[108,146,76,164], 4:[102,186,84,176]
}
function textBox(layout,index,aspect,role,lines){
  const l=lines[0],last=lines.at(-1),wide=aspect===3
  let x=l.x,y=l.y,width=wide?810:920,height=l.height,rows=1
  if(role==='greeting'){
    rows=2
    if(l.type==='script'){
      x+=l.width/2
      y+=l.height/2
      height=[160,204,146,200][aspect]
    }else if(lines.length===2){
      x=wide?(index===1?505:495):540
      y=(l.y+last.y)/2
      width=wide?820:960
      height=last.y-l.y+l.size*.9
      if(index===1){
        height=[300,368,212,380][aspect]
        y-=wide?0:22
        width=wide?770:866
      }
    }else height=wide?320:[156,212,120][aspect]
  }else if(role==='wish'){
    height=wishHeights[index][aspect]
    rows=3
  }else if(role==='signature'){
    height=index===1?[68,120,80,108][aspect]:[130,170,106,134][aspect]
    rows=2
  }else if(role==='date'&&index===0){
    const [left,right]=layout.layers.filter(item=>item.type==='line')
    width=right.x-left.x-left.width-32
  }else if(role==='year'){
    width=l.width
  }else{
    width=wide?760:820
    height=l.height*1.8
    rows=2
  }
  return {x,y,width,height,rows}
}
function fitMessage(node,box,max){
  // Измеряем отрисованный шрифт, включая межбуквенные интервалы и переносы.
  const leading=Number(node.style.lineHeight)
  let low=1,high=Math.round(max),best=0
  while(low<=high){
    const size=Math.floor((low+high)/2)
    node.style.fontSize=size+'px'
    if(node.offsetHeight<=Math.round(Math.min(box.height,box.rows*size*leading))+1&&
       node.scrollWidth<=node.clientWidth+1){
      best=size
      low=size+1
    }else high=size-1
  }
  node.style.fontSize=Math.max(1,best)+'px'
  return best>=Math.min(22,max)
}
function updateMessage(paper,index,aspect,field){
  const role=fieldRoles[index][field]
  const layout=catalog.layouts[aspect*5+index]
  const layers=layout.layers.filter(l=>l.field===field||(l.type==='script'&&role==='greeting'))
  const originals=paper.querySelectorAll('[data-original="'+field+'"]')
  paper.querySelector('[data-message="'+field+'"]')?.remove()
  const raw=cardValue(index,field)
  const custom=raw!==designs[index].fields[field]
  originals.forEach(n=>n.hidden=custom)
  if(!custom){
    for(const n of originals){
      if(n.dataset.limit)fitOriginal(n)
    }
    return true
  }
  if(!raw.trim())return true
  const l=layers[0],box=textBox(layout,index,aspect,role,layers)
  const node=document.createElement('span')
  node.dataset.message=field
  node.className='personal'
  const city=index===1&&role==='greeting'
  if(city)node.classList.add('city-title')
  const caps=l.str&&l.str===l.str.toUpperCase()&&role!=='year'
  const text=raw.trim().replace(/\s+/gu,' ')
  node.textContent=caps?text.toLocaleUpperCase('ru'):text
  Object.assign(node.style,{
    left:box.x+'px',top:box.y+'px',width:box.width+'px',
    fontFamily:l.font||'MarckScript',fontWeight:l.weight||400,
    lineHeight:layers.length===2&&!city ? .94 : 1.08,
    letterSpacing:(l.str?.includes('   ') ? .16 : l.spacing||0)+'em',
    color:city?layers[1].color:l.color||'#fff3df',rotate:(l.rot||0)+'deg'
  })
  originals[0].before(node)
  const fits=fitMessage(node,box,l.size||l.height)
  if(!fits)node.hidden=true
  return fits
}
function applyMessages(only){
  const paper=printSlot.firstElementChild
  if(!paper||!['card','preview','done'].includes(session.step))return
  const inputs=Array.from($('#fields').children)
  inputs.forEach((input,field)=>{
    if(only!=null&&field!==only)return
    const valid=updateMessage(paper,session.template,session.aspect,field)
    input.setAttribute('aria-invalid',String(!valid))
  })
  const invalid=inputs.find(el=>el.getAttribute('aria-invalid')==='true')
  const warning=$('#textWarning')
  warning.hidden=!invalid
  warning.querySelector('button').textContent=invalid?'Сократите текст в поле «'+fieldNames[invalid.dataset.role]+'»':''
  $('#toPreview').disabled=!!invalid
  root.classList.toggle('text-overflow',!!invalid)
}

// Резервный рендер для устройств без WebGL. Координаты внутри шара
// нормализованы к единичному квадрату, как в слоях .puppy.
function clipBase(c,polygon){
  c.beginPath()
  for(const pair of polygon.slice(8,-1).split(',')){
    const [x,y]=pair.trim().split(/\s+/).map(parseFloat)
    c.lineTo(x/100,y/100)
  }
  c.closePath()
  c.clip()
}

async function flatGlobe(d){
  const side=Math.ceil(d*1.1)
  const body=cardCanvas(side,side),view=cardCanvas(side,side)
  const unit=side/1.1
  body.scale(unit,unit)
  body.translate(.05,.05)
  const layer=name=>{
    const img=globe.querySelector('.'+name+' img')
    return exportImage(img.currentSrc||img.src)
  }
  let glass
  if(session.globe===0){
    body.drawImage(await exportImage('assets/rest-empty.webp'),-.05,-.05,1.1,1.1)
  }else{
    const base=globe.querySelector('.base')
    const style=getComputedStyle(base,'::after')
    const matrix=new DOMMatrix(style.transform)
    const [foundation,finish,shade,highlight]=await Promise.all([
      layer('base'),exportImage('assets/'+catalog.bases[session.globe]),layer('shade'),layer('glass')
    ])
    glass=highlight
    body.save()
    body.translate(0,-.035)
    body.save()
    clipBase(body,getComputedStyle(base.querySelector('img')).clipPath)
    coverImage(body,foundation,0,0,1,1)
    body.restore()
    body.translate(.5+matrix.e/parseFloat(style.width),.5+matrix.f/parseFloat(style.height))
    body.scale(matrix.a,matrix.d)
    body.translate(-.5,-.5)
    clipBase(body,style.clipPath)
    body.drawImage(finish,0,0,1,1)
    body.restore()
    coverImage(body,shade,.234,.63,.532,.073)
  }
  const image=hasMask?displayPhoto:await layer('subject')
  const {x,y,scale}=session.transform
  body.save()
  body.beginPath()
  body.arc(.5,.39,.364,0,Math.PI*2)
  body.clip()
  body.beginPath()
  body.rect(0,0,1,.67)
  body.clip()
  body.translate(.5+.0056*x,.39+.0056*y)
  body.scale(scale,scale)
  if(hasMask)body.drawImage(image,-.28,-.28,.56,.56)
  else coverImage(body,image,-.28,-.28,.56,.56)
  body.restore()
  if(glass){
    body.globalAlpha=.86
    coverImage(body,glass,0,-.035,1,1)
  }
  // Один и тот же снег для стоп-кадра и записи. Снежинки разного
  // размера достигают разных высот, затем медленно оседают.
  let seed=2027
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const flakes=Array.from({length:1350},()=>{
    const x=(random()-.5)*.69
    const top=.38-Math.sqrt(.35**2-x*x)
    return {x,peak:top+(.61-top)*random()**1.5,delay:random()*.22,
      fall:2.3+random()*1.55,phase:random()*6.28,r:.00085+.0023*random()**3}
  })
  let seconds=0
  function render(){
    const t=seconds
    view.setTransform(1,0,0,1,0,0)
    view.clearRect(0,0,side,side)
    view.save()
    view.scale(unit,unit)
    view.translate(.55,.9)
    view.rotate(.083*Math.sin(13*t)*Math.exp(-3.6*t))
    view.translate(-.5,-.85)
    view.drawImage(body.canvas,-.05,-.05,1.1,1.1)
    view.beginPath()
    view.arc(.5,.38,.35,0,Math.PI*2)
    view.clip()
    view.fillStyle='rgba(247,251,255,.86)'
    view.beginPath()
    for(const f of flakes){
      const age=t-f.delay
      if(age<=0||age>f.fall+.8)continue
      const rise=age<.8?1-(1-age/.8)**2:1-((age-.8)/f.fall)**1.36
      const x=.5+f.x*(.7+.3*rise)+.019*Math.sin(age*2+f.phase)
      const y=.66-(.66-f.peak)*rise
      view.moveTo(x+f.r,y)
      view.arc(x,y,f.r,0,Math.PI*2)
    }
    view.fill()
    view.restore()
  }
  return {canvas:view.canvas,dispose(){body.canvas.width=view.canvas.width=0},clock:()=>({
    seek(ms,draw=true){seconds=ms/1000;if(draw)render()},
    render,finish(){}
  })}
}

// Размеры и типографику берём из исходной .paper до масштабирования экрана.
function cardCanvas(w,h){
  const surface=document.createElement('canvas')
  surface.width=w
  surface.height=h
  return surface.getContext('2d')
}
async function exportImage(src){
  const image=new Image()
  image.src=window.cardImages?.[src.split('/').pop()]||src
  await image.decode()
  return image
}
function coverImage(c,image,x,y,w,h){
  const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight)
  const width=image.naturalWidth*scale,height=image.naturalHeight*scale
  c.save()
  c.beginPath()
  c.rect(x,y,w,h)
  c.clip()
  c.drawImage(image,x+(w-width)/2,y+(h-height)/2,width,height)
  c.restore()
}
async function cardBackground(c,{bg,w,h}){
  const url=bg.match(/url\(([^)]+)\)/)
  if(url)coverImage(c,await exportImage(url[1]),0,0,w,h)
  // В cards.json используются вертикальные градиенты и горизонтальная
  // подложка под текст широкого городского шаблона.
  for(const layer of bg.split('linear-gradient(').slice(1).reverse()){
    const gradient=layer.startsWith('90deg')?c.createLinearGradient(0,0,w,0):c.createLinearGradient(0,0,0,h)
    const stops=[...layer.matchAll(/(rgba?\([^)]+\)|#[\da-f]{6,8})(?:\s+([\d.]+)%)?/gi)]
    stops.forEach(([,color,pos],i)=>gradient.addColorStop(pos==null?i/(stops.length-1):Number(pos)/100,color))
    c.fillStyle=gradient
    c.fillRect(0,0,w,h)
  }
}
function messageRows(node){
  if(!node.classList.contains('personal'))return node.textContent.split('\n')
  // Считываем реальные границы строк, включая text-wrap:balance.
  const range=document.createRange(),text=node.firstChild,rows=[]
  let top
  const rotation=node.style.rotate
  node.style.rotate='none'
  const threshold=node.getBoundingClientRect().height/node.offsetHeight*parseFloat(node.style.fontSize)*.5
  for(let i=0;i<text.length;i++){
    range.setStart(text,i)
    range.setEnd(text,i+1)
    const rect=range.getBoundingClientRect()
    if(!rect.width)continue
    if(top==null||Math.abs(rect.top-top)>threshold){
      rows.push('')
      top=rect.top
    }
    rows[rows.length-1]+=text.data[i]
  }
  node.style.rotate=rotation
  return rows
}
function paintText(c,node){
  const s=node.style,css=getComputedStyle(node)
  const angle=parseFloat(s.rotate)||0,scale=Number(s.scale)||1
  const size=parseFloat(s.fontSize),leading=size*Number(s.lineHeight)
  const weight=css.fontVariationSettings.includes('490')?490:s.fontWeight
  c.save()
  c.translate(parseFloat(s.left),parseFloat(s.top))
  c.rotate(angle*Math.PI/180)
  c.scale(scale,scale)
  c.font=weight+' '+s.fontSize+' '+s.fontFamily
  c.letterSpacing=css.letterSpacing
  c.textAlign='center'
  const m=c.measureText('Ау')
  const baseline=(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2
  const rows=messageRows(node)
  rows.forEach((row,i)=>{
    c.fillStyle=i===0&&node.classList.contains('city-title')?'#fff9ee':s.color
    c.fillText(row,0,(i-(rows.length-1)/2)*leading+baseline)
  })
  c.restore()
}
async function cardLayers(){
  if(location.protocol==='file:'&&!window.cardImages){
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='export-assets.js'
      script.onload=resolve
      script.onerror=reject
      document.head.append(script)
    })
  }
  await document.fonts.ready
  fitPaper(printSlot)
  applyMessages()
  const {template,aspect}=session
  const layout=catalog.layouts[aspect*5+template],{w,h}=layout
  const back=cardCanvas(w,h),front=cardCanvas(w,h)
  await cardBackground(back,layout)
  let c=back
  const paper=printSlot.firstElementChild
  for(const node of paper.children){
    if(node.hidden)continue
    const s=node.style,x=parseFloat(s.left),y=parseFloat(s.top)
    const width=parseFloat(s.width),height=parseFloat(s.height)
    if(node===globe)c=front
    else if(node.matches('span'))paintText(c,node)
    else if(node.matches('img')){
      c.drawImage(await exportImage(node.src),x,y,width,height)
    }else if(node.matches('.blizzard')){
      const snow=layout.layers.find(l=>l.type==='snow')
      for(const src of [...snow.src].reverse())c.drawImage(await exportImage('assets/'+src),0,0,w,h)
    }else{
      c.fillStyle=s.backgroundColor
      c.globalAlpha=Number(s.opacity)
      c.fillRect(x,y,width,height)
      c.globalAlpha=1
    }
  }
  const {x,y,width:d}=layout.layers.find(l=>l.type==='globe')
  const pictures=['mirror','shadow','reflection','tint'].map(cls=>globe.querySelector('.'+cls+' img'))
  const [mirror,shadow,reflection,tint]=await Promise.all(pictures.map(img=>exportImage(img.currentSrc||img.src)))
  const mask=await exportImage(getComputedStyle(globe).getPropertyValue('--mirror').trim().match(/url\(["']?([^"')]+)/)[1])
  const reflected=cardCanvas(Math.ceil(d),Math.ceil(d/2))
  coverImage(reflected,mirror,0,0,d,d/2)
  reflected.globalCompositeOperation='destination-in'
  reflected.drawImage(mask,.12*d,.017*d,.76*d,.133*d)
  back.save()
  back.translate(x,y+d*1.313)
  back.scale(1,-1)
  back.filter='blur('+d*.0065+'px)'
  back.drawImage(reflected.canvas,0,0)
  back.restore()
  reflected.canvas.width=0
  coverImage(back,shadow,x+.101*d,y+.766*d,.798*d,.144*d)
  coverImage(back,reflection,x+.195*d,y+.7635*d,.61*d,.117*d)
  const output=cardCanvas(w,h)
  const flat=scene3D&&globe.classList.contains('live')&&!scene3D.lost()?null:await flatGlobe(d)
  const view=flat?.canvas||globe.querySelector('.globe-view')
  return {output,clock:flat?.clock||(()=>scene3D.capture(Math.ceil(1.1*d))),dispose(){
    for(const c of [back,front,output])c.canvas.width=0
    flat?.dispose()
  },paint(){
    if(!flat&&scene3D.lost())throw Error('WebGL context lost')
    const [tx,ty]=flat?[0,0]:pictures[3].parentElement.style.translate.split(' ').map(parseFloat)
    output.drawImage(back.canvas,0,0)
    coverImage(output,tint,x+(.127+(tx||0)*.00746)*d,y+(.012+(ty||0)*.00736)*d,.746*d,.736*d)
    output.drawImage(view,x-.05*d,y-.05*d,1.1*d,1.1*d)
    output.drawImage(front.canvas,0,0)
  }}
}

// В PNG попадает кадр с наиболее равномерным снегопадом после взлёта.
async function snowyPng(layers,clock){
  if(clock.coverage){
    let best=0
    for(let t=600;t<=3200;t+=100){
      clock.seek(t,false)
      const score=clock.coverage()
      if(score>best){
        best=score
        clock.render()
        layers.paint()
      }
      if(t%500===0)await new Promise(resolve=>setTimeout(resolve,0))
    }
    if(!best)throw Error('Нет кадра со снегом')
  }else{
    clock.seek(1200)
    layers.paint()
  }
  return new Promise((resolve,reject)=>layers.output.canvas.toBlob(
    blob=>blob?.size?resolve(blob):reject(Error('PNG')),'image/png'))
}

const noVideo='Браузер не поддерживает запись видео.'
function videoTypes(){
  if(!window.MediaRecorder?.isTypeSupported||!HTMLCanvasElement.prototype.captureStream)return []
  return ['video/mp4;codecs=avc1.420028','video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4','video/webm']
    .filter(type=>MediaRecorder.isTypeSupported(type))
}
function checkVideoSupport(available=videoTypes().length>0){
  const video=$('#formats button:last-child')
  video.disabled=!available
  if(video.disabled){
    session.formats.delete('Видео')
    video.setAttribute('aria-pressed','false')
    $('#download').disabled=!session.formats.size
    $('#exportError').textContent=noVideo+' Выберите PNG.'
    $('#exportError').hidden=false
  }
}
async function recordSnow(layers,clock,progress){
  const canvas=layers.output.canvas
  const types=videoTypes()
  if(!types.length)throw new DOMException(noVideo,'NotSupportedError')
  const stream=canvas.captureStream(30)
  let recorder,timer,animation
  try{
    for(const mimeType of types){
      try{
        recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:9000000})
        break
      }catch{}
    }
    if(!recorder)throw new DOMException(noVideo,'NotSupportedError')
    const chunks=[]
    clock.seek(0)
    layers.paint()
    return await new Promise((resolve,reject)=>{
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      recorder.onerror=e=>reject(e.error)
      recorder.onstop=()=>{
        if(!chunks.length)return reject(Error('Пустое видео'))
        resolve(new Blob(chunks,{type:chunks[0].type||recorder.mimeType}))
      }
      timer=setTimeout(()=>reject(Error('Время записи истекло')),16000)
      recorder.start()
      const start=performance.now()
      function draw(){
        try{
          const ms=performance.now()-start
          if(document.hidden||ms>6000)throw new DOMException('Запись прервана','AbortError')
          clock.seek(ms)
          layers.paint()
          progress(Math.floor(Math.min(ms/50,99)))
          if(ms>=5000)recorder.stop()
          else animation=requestAnimationFrame(draw)
        }catch(error){reject(error)}
      }
      draw()
    })
  }finally{
    clearTimeout(timer)
    cancelAnimationFrame(animation)
    if(recorder?.state==='recording')recorder.stop()
    stream.getTracks().forEach(track=>track.stop())
  }
}
function saveCards(blobs){
  const files=$('#files')
  for(const a of files.children)URL.revokeObjectURL(a.href)
  files.replaceChildren()
  for(const blob of blobs){
    const ext=blob.type.split(';')[0].split('/')[1]
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download='Снежный шар.'+ext
    a.textContent='Скачать '+ext.toUpperCase()
    files.append(a)
    a.click()
  }
}
async function exportCard(){
  const button=$('#download'),warning=$('#exportError')
  if(root.inert||!session.formats.size||session.step!=='preview')return
  releasePhotoProcessor()
  resetGlobeControls()
  root.inert=true
  button.disabled=true
  button.setAttribute('aria-busy','true')
  button.textContent='Подготовка…'
  warning.hidden=true
  const blobs=[]
  let failure='Не удалось подготовить открытку. Повторите попытку.'
  let layers
  try{
    const deadline=performance.now()+20000
    while(!scene3D&&!sceneFailed&&performance.now()<deadline)await new Promise(r=>setTimeout(r,80))
    layers=await cardLayers()
    if(session.formats.has('PNG')){
      button.textContent='Создаём PNG…'
      const clock=layers.clock()
      try{blobs.push(await snowyPng(layers,clock))}
      finally{clock.finish()}
    }
    if(session.formats.has('Видео')){
      failure='Не удалось записать видео. Попробуйте ещё раз.'
      const clock=layers.clock()
      try{blobs.push(await recordSnow(layers,clock,n=>button.textContent='Запись '+n+'%'))}
      catch(error){
        if(error.name==='NotSupportedError'){
          failure=blobs.length?noVideo:noVideo+' Выберите PNG.'
          checkVideoSupport(false)
        }
        if(error.name==='AbortError')failure='Запись прервана. Повторите её, не сворачивая вкладку.'
        throw error
      }
      finally{clock.finish()}
    }
    saveCards(blobs)
    if(!deferredStep)show('done')
  }catch(error){
    console.warn('Ошибка сохранения открытки',error)
    warning.textContent=failure
    if(blobs.length){
      saveCards(blobs)
      warning.append(' ',$('#files a').cloneNode(true))
    }
    warning.hidden=false
  }finally{
    layers?.dispose()
    root.inert=false
    button.disabled=!session.formats.size
    button.removeAttribute('aria-busy')
    button.textContent='Скачать'
    if(deferredStep)followStepLink()
  }
}

const route=['position','globe','card','preview']
const titles=['Фото','Шар','Открытка','Просмотр']
const designs=catalog.defs
const ratios=['4:5','9:16','1:1','16:9']
const printSlot=$('#print')
const dialog=$('#shareDialog')
const all=selector=>Array.from(document.querySelectorAll(selector))
const labels=['Классика','Винтаж','Сканди','Хрусталь','Праздник']
const examples=['house','friends','puppy','friends','puppy']
Object.assign(session,{template:2,globe:0,aspect:0,formats:new Set()})

function select(group,index){
  all(group+' button').forEach((button,i)=>button.setAttribute('aria-pressed',i===index))
}
function warmThumbnails(group){
  for(const img of all(group+' img[loading="lazy"]')){
    img.loading='eager'
    img.decode().catch(()=>{})
  }
}
const warmedCardImages=new Map()
function warmCardImages(){
  for(const layout of catalog.layouts){
    const urls=[...layout.bg.matchAll(/url\(([^)]+)\)/g)].map(match=>match[1])
    for(const layer of layout.layers){
      if(layer.type==='script')urls.push('assets/'+layer.src)
      if(layer.type==='snow')urls.push(...layer.src.map(src=>'assets/'+src))
    }
    for(const url of urls){
      if(warmedCardImages.has(url))continue
      const image=new Image()
      image.fetchPriority='low'
      image.src=url
      warmedCardImages.set(url,image)
      image.decode().catch(()=>warmedCardImages.delete(url))
    }
  }
}
function renderStep(page){
  // Начинаем подгружать миниатюры до перехода на следующий шаг.
  if(page==='position'||page==='globe')warmThumbnails('#bases')
  if(page==='position'||page==='globe'||page==='card'){
    warmCardImages()
    warmThumbnails('#designs')
  }
  if(location.hash&&page!=='processing'&&location.hash!=='#'+page){
    history.replaceState(history.state,'','#'+page)
  }
  if(session.step!==page)resetGlobeControls()
  const step=page==='done'?3:Math.max(route.indexOf(page),0)
  session.step=page
  document.title=(page==='done'?'Открытка готова':titles[step])+' | Снежный шар'
  $('.mobile strong').textContent=titles[step]
  $('header.mobile span').textContent=(step+1)+' из 4'
  all('.segments i').forEach((el,i)=>el.classList.toggle('lit',i<=step))
  all('.photo li').forEach((el,i)=>{
    if(i===step)el.setAttribute('aria-current','step')
    else el.removeAttribute('aria-current')
    el.tabIndex=i<step?0:-1
    el.onclick=()=>{if(i<step)show(route[i])}
    el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}}
  })
  $('#actions').hidden=page!=='preview'
  $('#exportError').hidden=true
  if(page==='preview')checkVideoSupport()
  $('.stage').hidden=step>=2
  printSlot.hidden=step<2
  if(step<2){
    $('.stage').append(globe)
    globe.removeAttribute('style')
  }else renderCard()
  syncGlobe()
}
function pickBase(i){
  session.globe=i
  $('#baseName').textContent=labels[i]
  select('#bases',i)
  globe.dataset.base=i
  syncGlobe()
  globe.querySelector('.base').style.setProperty('--finish','url(assets/'+catalog.bases[i]+')')
}
labels.forEach((name,i)=>{
  const button=document.createElement('button')
  const img=new Image()
  img.loading='lazy'
  img.src='assets/'+catalog.bases[i]
  img.alt=''
  button.append(img,name)
  button.onclick=()=>pickBase(i)
  $('#bases').append(button)
})
const resetGlobeControls=bindGlobeControls(globe,{
  enabled:()=>['globe','card','preview'].includes(session.step),
  model:()=>globe.classList.contains('live')?scene3D:null,
  tap:()=>shakeGlobe(globe)
})
$('#toCard').onclick=()=>show('card')
$('#toPreview').onclick=()=>show('preview')
$('#change').onclick=()=>show('card')
$('#snow').onclick=()=>shakeGlobe(globe)

// Сохраняем исходный размер композиции, включая кегль и межбуквенные интервалы.
function fitPaper(slot){
  const paper=slot.firstElementChild
  if(!paper||!slot.clientWidth)return
  const box=slot.getBoundingClientRect()
  const scale=Math.min(box.width/paper.offsetWidth,box.height/paper.offsetHeight)
  paper.style.transform='scale('+scale+')'
  paper.style.setProperty('--inverse',1/scale)
  paper.querySelectorAll('span[data-limit]:not([hidden])').forEach(fitOriginal)
}
function fitOriginal(line){
  line.style.scale=Math.min(1,Number(line.dataset.limit)/line.offsetWidth||1)
}
const observer=new ResizeObserver(entries=>entries.forEach(({target})=>fitPaper(target)))
function draw(slot,index,aspect,sample=false){
  const design=designs[index]
  const {w,h,bg,layers}=catalog.layouts[aspect*5+index]
  const paper=document.createElement('div')
  paper.className='paper'
  Object.assign(paper.style,{width:w+'px',height:h+'px',background:bg})
  const px=v=>v+'px'
  for(const l of layers){
    let node=document.createElement('div')
    let {x,y,width,height}=l
    if(l.type==='text'){
      node=document.createElement('span')
      node.textContent=l.str
      if(l.field!=null)node.dataset.original=l.field
      node.dataset.limit=width*1.04
      Object.assign(node.style,{
        fontFamily:l.font||'MarckScript',fontWeight:l.weight||400,fontSize:px(l.size||height),
        letterSpacing:(l.spacing||0)+'em',color:l.color||'#fff3df',rotate:(l.rot||0)+'deg',
        lineHeight:l.str?.includes('\n')?1.05:1.12
      })
      // В браузере трекинг добавляется и после последнего знака.
      x+=l.size*l.spacing/2
      if(l.font==='Prata'){
        y+=2
        if(mobile.matches&&session.step==='preview'&&aspect===0)x-=2
      }
      // Выравнивание пожелания и подписи в «Встрече в городе».
      if(index===1&&l.font==='Manrope'){
        node.className='city-wish'
        y+=aspect===0?2:1
      }
      if(index===1&&aspect===2&&l.font==='MarckScript')y+=1
      width=height=null
    }else if(l.type==='globe'){
      node=sample?$('#samples').content.querySelector('.'+examples[index]).cloneNode(true):globe
    }else if(l.type==='script'){
      node=new Image()
      node.alt=design.fields[2]
      node.dataset.original=2
      node.src='assets/'+l.src
    }else if(l.type==='snow'){
      node.className='blizzard'
      node.style.background=l.src.map(s=>'url(assets/'+s+') center/100% 100%').join(',')
    }else if(l.type==='line'){
      node.style.background=l.color
      node.style.opacity=l.opacity
    }
    if(x!=null)Object.assign(node.style,{left:px(x),top:px(y)})
    if(width)node.style.width=px(width)
    if(height)node.style.height=px(height)
    if(sample){
      if(node.matches('img'))node.loading='lazy'
      for(const img of node.querySelectorAll('img'))img.loading='lazy'
    }
    paper.append(node)
  }
  slot.replaceChildren(paper)
  fitPaper(slot)
}
function renderCard(){
  const {template,aspect}=session
  const {w,h}=catalog.layouts[aspect*5+template]
  $('#pixels').textContent=w+' × '+h+' px'
  $('#aspectName').textContent=ratios[aspect]
  root.dataset.wide=aspect===3
  root.style.setProperty('--ratio',w/h)
  select('#ratios',[2,0,1,3][aspect])
  resetGlobeControls()
  draw(printSlot,template,aspect)
  applyMessages()
}
function pickDesign(index){
  session.template=index
  const design=designs[index]
  const fields=fieldRoles[index].map((_,i)=>cardValue(index,i))
  root.classList.toggle('four',fields.length===4)
  $('#designName').textContent=design.name
  select('#designs',index)
  $('#fields').replaceChildren(...fields.map((value,i)=>{
    const input=document.createElement('input')
    input.type='text'
    input.autocomplete='off'
    const role=fieldRoles[index][i]
    input.dataset.role=role
    input.placeholder=fieldNames[role]
    input.setAttribute('aria-label',fieldNames[role])
    input.value=value
    input.oninput=()=>{session.fields[role]=input.value;applyMessages(i)}
    return input
  }))
  if(session.step==='card')renderCard()
}
designs.forEach(({name},i)=>{
  const button=document.createElement('button')
  button.setAttribute('aria-label',name)
  button.title=name
  button.onclick=()=>pickDesign(i)
  $('#designs').append(button)
  draw(button,i,0,true)
  observer.observe(button)
})
observer.observe(printSlot)
document.fonts.addEventListener('loadingdone',()=>{
  [printSlot,...all('#designs button')].forEach(fitPaper)
  applyMessages()
})
all('#tabs button').forEach((button,i)=>button.onclick=()=>{
  root.dataset.tab=['design','text','format'][i]
  select('#tabs',i)
})
$('#textWarning button').onclick=()=>{
  if(mobile.matches)$('#tabs button:nth-child(2)').click()
  $('#fields [aria-invalid="true"]')?.focus()
}
window.visualViewport?.addEventListener('resize',()=>{
  const input=document.activeElement
  if(!mobile.matches||!input.matches('#fields input'))return
  const box=input.getBoundingClientRect()
  const view=window.visualViewport
  if(box.bottom>view.offsetTop+view.height-8||box.top<view.offsetTop+8){
    input.scrollIntoView({block:'center'})
  }
})
all('#ratios button').forEach(button=>button.onclick=()=>{
  session.aspect=ratios.indexOf(button.textContent)
  renderCard()
})
all('#formats button').forEach(button=>button.onclick=()=>{
  if(!$('#formats button:last-child').disabled)$('#exportError').hidden=true
  const key=button.textContent
  if(session.formats.has(key))session.formats.delete(key)
  else session.formats.add(key)
  button.setAttribute('aria-pressed',session.formats.has(key))
  $('#download').disabled=!session.formats.size
})
$('#download').onclick=exportCard
$('#again').onclick=()=>{
  history.replaceState(null,'',location.pathname)
  location.reload()
}

// Передаём только главную страницу текущей сборки, без данных редактора.
const siteLink=['http:','https:'].includes(location.protocol)?new URL('./',location.href).href:null
const shareButton=$('#share'),systemShare=$('#copy'),shareHint=$('#shareHint'),shareUrl=$('#shareUrl')
function manualLink(){
  shareUrl.value=siteLink
  shareUrl.hidden=false
  shareUrl.focus()
  shareUrl.select()
}
shareUrl.onclick=()=>shareUrl.select()
shareButton.onclick=async()=>{
  if(shareButton.disabled||dialog.open)return
  shareButton.disabled=true
  let copied=false
  try{
    if(siteLink&&navigator.clipboard?.writeText){
      await navigator.clipboard.writeText(siteLink)
      copied=true
    }
  }catch{
    // Браузер может запретить запись даже при наличии Clipboard API.
  }finally{shareButton.disabled=false}
  if(session.step!=='done')return
  shareUrl.hidden=true
  systemShare.hidden=!siteLink||(!copied&&!navigator.share)
  $('#shareTitle').textContent=copied?'Ссылка скопирована':'Поделиться сайтом'
  shareHint.textContent=copied?'Подарите близким возможность\nсоздать своё чудо!':
    siteLink?'Скопируйте ссылку вручную':'Откройте сайт через браузер\nпо адресу HTTP или HTTPS.'
  dialog.showModal()
  if(siteLink&&!copied)manualLink()
}
systemShare.onclick=async()=>{
  if(!navigator.share){
    shareHint.textContent='Вставьте скопированную ссылку\nв сообщение.'
    return
  }
  try{
    await navigator.share({url:siteLink})
    dialog.close()
  }catch(error){
    if(error.name==='AbortError')return
    shareHint.textContent='Скопируйте ссылку вручную'
    manualLink()
  }
}
pickBase(0)
pickDesign(2)
$('#tabs button').click()
let deferredStep=false
function followStepLink(){
  const requested=location.hash.slice(1)
  const target=states.includes(requested)&&requested!=='processing'?requested:'upload'
  if(root.inert){deferredStep=true;return}
  deferredStep=false
  if(target===session.step)return
  document.querySelector('dialog[open]')?.close()
  if(session.step==='contour'&&target!=='contour')manualDraft=null
  show(target)
}
window.addEventListener('hashchange',followStepLink)
followStepLink()
// Инициализация идёт параллельно с выбором файла. Веса с главной
// берутся из кэша, вычисления начинаются только после выбора снимка.
if(!offlineBundle&&session.step==='upload'&&!filePicker.files.length){
  prepareWorker().catch(()=>{})
}
