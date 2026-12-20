(()=>{
const config={"id":"site-2","gallery":true,"url":null};
// Данные сессии существуют только до закрытия или перезагрузки страницы.
function createSession(){
  return {
    step:'photo', photo:null, mask:null,
    transform:{x:0,y:0,scale:1,rotation:0},
    globe:null, template:null, fields:{}, aspect:null,
    formats:new Set(['png'])
  }
}

const session=createSession()
function route(){
  const page=location.hash.slice(1)
  if(page==='about'){location.replace('about.html');return}
  if(page==='editor')location.replace('photo.html')
}
window.onhashchange=route
route()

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

const shelf=document.querySelector('.scene')
const slides=Array.from(shelf.querySelectorAll('[data-subject]'))
const dots=Array.from(document.querySelectorAll('.dots button'))

const slots=['friends','puppy','house']
const models=new Map()
let current=1, busy=false,hold=false,timer,visible=false,pending=null,failed=false
const autoDelay=4000, manualDelay=3000
const phone=matchMedia('(max-width:600px) and (pointer:coarse)')
let opening=true,keyboardFocus=false,pendingOpening=false
const cycle=n=>(n+slides.length)%slides.length

function schedule(delay=autoDelay){
  clearTimeout(timer)
  if(document.hidden||!visible||hold||busy||keyboardFocus)return
  if(opening)shake(true)
  if(phone.matches&&pendingOpening)return
  timer=setTimeout(()=>switchTo(cycle(current+1),true),delay)
}
function shake(first=false){
  if(busy)return
  opening=false
  const slide=slides[current]
  if(models.has(slide))models.get(slide).shake(undefined,first&&phone.matches)
  else if(!failed){pending=slide;pendingOpening=first&&phone.matches}
  else slide.animate([{rotate:'0deg'},{rotate:'-4deg'},{rotate:'3deg'},{rotate:'-1deg'},{rotate:'0deg'}],{duration:660})
}
function label(){
  dots.forEach((dot,i)=>{
    dot.setAttribute('aria-pressed',String(i===current))
    slides[i].setAttribute('aria-label',dot.getAttribute('aria-label')+(i===current?' - встряхнуть шар':' - показать шар'))
  })
}
async function switchTo(next,auto=false){
  if(hold||busy||next===current)return
  opening=false
  clearTimeout(timer)
  pending=null
  pendingOpening=false
  busy=true
  const old=current
  const before=slides.map(el=>el.getBoundingClientRect())
  current=next
  slides.forEach((el,i)=>{
    el.classList.remove(...slots)
    el.classList.add(slots[cycle(i-current+1)])
  })
  label()
  if(typeof slides[0].animate==='function'){
    const after=slides.map(el=>el.getBoundingClientRect())
    const moves=slides.map((el,i)=>{
      const from=before[i],to=after[i]
      const dx=from.left-to.left,dy=from.top-to.top
      const wrap=i!==old&&i!==current
      const frames=[{transform:'translate('+dx+'px,'+dy+'px) scale('+from.width/to.width+')',zIndex:i===old?3:0}]
      if(wrap)frames.push({transform:'translate('+(dx/2+to.width*.15)+'px,'+to.width*.08+'px) scale(.7)',opacity:.25,zIndex:0})
      frames.push({transform:'none',zIndex:i===current?3:0})
      return el.animate(frames,{duration:800,easing:'cubic-bezier(.4,0,.2,1)'}).finished
    })
    await Promise.allSettled(moves)
  }
  busy=false
  if(!document.hidden&&visible)shake()
  schedule(auto?autoDelay:manualDelay)
}
function activate(i){
  if(hold||busy)return
  if(i===current){shake();schedule(manualDelay)}
  else switchTo(i)
}
slides.forEach((el,i)=>{
  dots[i].onclick=()=>activate(i)
  el.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(i)}
  }
  bindGlobeControls(el,{
    enabled:()=>!busy&&!hold,
    model:()=>models.get(el),
    tap:()=>activate(i),
    press:()=>{hold=true;clearTimeout(timer)},
    release:()=>{hold=false;schedule(manualDelay)},
    activity:()=>schedule(manualDelay)
  })
})
for(const group of [shelf,document.querySelector('.dots')]){
  group.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault()
      switchTo(cycle(current+(e.key==='ArrowRight'?1:-1)))
    }
  })
  // На сенсорном экране фокус приходит после pointerup, когда отсчёт уже начался.
  group.addEventListener('focusin',e=>{
    keyboardFocus=e.target.matches(':focus-visible')&&!touchFocus
    if(keyboardFocus)clearTimeout(timer)
  })
  group.addEventListener('focusout',()=>{
    keyboardFocus=false
    queueMicrotask(()=>schedule(manualDelay))
  })
}
let touchFocus=false
document.addEventListener('pointerdown',e=>{
  touchFocus=e.pointerType==='touch'
  if(keyboardFocus){keyboardFocus=false;schedule(manualDelay)}
},true)
document.addEventListener('keydown',()=>{touchFocus=false},true)
document.querySelector('.shake').onclick=()=>{shake();schedule(manualDelay)}

document.addEventListener('visibilitychange',()=>schedule())
window.addEventListener('pageshow',e=>{if(e.persisted)schedule()})
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting
  schedule()
}).observe(shelf)
label()

async function loadCarousel(){
  const center=slides[1]
  const primary=await window.loadSnowScene(center,true)
  const poses=[
    {x:0,y:0,scale:1,seat:.64},
    {x:0,y:0,scale:1.19,seat:.56},
    {x:0,y:0,scale:.98,seat:.645}
  ]
  for(const [index,host] of [center,slides[0],slides[2]].entries()){
    if(phone.matches&&index>0)await primary.images[index].decode()
    const model=index===0?primary:primary.instance(host)
    model.update(primary.images[index],poses[index],0,true)
    models.set(host,model)
    host.classList.add('live')
    if(pending===host&&host===slides[current]){
      pending=null
      const first=pendingOpening
      pendingOpening=false
      if(visible&&!document.hidden&&!hold){
        shake(first)
        if(first){
          schedule()
          // Дать первому движению отрисоваться до создания боковых сцен.
          await new Promise(resolve=>setTimeout(resolve,450))
        }
      }
      else if(!hold)opening=true
    }
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  }
}
const script=document.createElement('script')
script.src=location.protocol==='file:'?'carousel-scene.js':'scene-loader.js'
function fallback(error){
  failed=true
  if(pending===slides[current]&&visible&&!document.hidden&&!hold)shake()
  pending=null
  pendingOpening=false
  if(phone.matches)schedule()
  console.warn('Не удалось загрузить 3D-сцену',error)
}
function finishLoading(){
  delete window.loadSnowScene
  shelf.dispatchEvent(new Event('carousel-ready'))
}
script.onerror=error=>{fallback(error);finishLoading()}
script.onload=()=>loadCarousel().catch(fallback).finally(finishLoading)
document.head.append(script)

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

// Не конкурируем с первым кадром. Уход со страницы прерывает только
// незавершённые запросы, готовые блоки подхватит конструктор.
let warmController,carouselReady=false
function warmEditor(){
  if(!carouselReady||warmController||document.hidden||document.readyState!=='complete')return
  warmController=new AbortController()
  const {signal}=warmController
  for(const file of ['photo.css','photo.js','photo-worker.js','photo-wasm.bin']){
    fetch(file,{mode:'same-origin',priority:'low',signal}).then(r=>r.blob()).catch(()=>{})
  }
  fetchWeights(true,signal).catch(()=>{})
}
shelf.addEventListener('carousel-ready',()=>{
  carouselReady=true
  warmEditor()
},{once:true})
window.addEventListener('load',warmEditor,{once:true})
window.addEventListener('pageshow',warmEditor)
document.addEventListener('visibilitychange',warmEditor)
window.addEventListener('pagehide',()=>{
  warmController?.abort()
  warmController=null
})

})()