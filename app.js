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

// Физика получает импульсы от мыши. На сенсорном экране сохраняем
// короткое касание и не перехватываем прокрутку страницы.
function bindGlobeControls(el,{enabled,model,tap,press=()=>{},release=()=>{},activity=()=>{}}){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let hold=null,sample=null,lastImpulse=-Infinity
  const measure=e=>({x:e.clientX,y:e.clientY,time:e.timeStamp})
  function grip(){
    if(!hold||hold.gripped||hold.touch||reduced.matches||!model())return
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
    hold.timer=setTimeout(grip,200)
    press()
  })
  el.addEventListener('pointermove',e=>{
    if(!e.isPrimary||(!hold&&!enabled()))return
    if(hold){
      if(hold.id!==e.pointerId)return
      if(Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>7)hold.moved=true
      if(!hold.moved)return
      grip()
    }else if(e.buttons||e.pointerType!=='mouse')return
    if(reduced.matches||e.pointerType==='touch'||!model())return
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
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const slots=['friends','puppy','house']
const models=new Map()
let current=1, busy=false,hold=false,timer,visible=false,pending=null,failed=false
const autoDelay=4000, manualDelay=3000
let opening=true
const cycle=n=>(n+slides.length)%slides.length

function schedule(delay=autoDelay){
  clearTimeout(timer)
  if(motion.matches||document.hidden||!visible||hold||document.querySelector('.scene :focus-visible,.dots :focus-visible'))return
  if(opening)shake()
  timer=setTimeout(()=>switchTo(cycle(current+1),true),delay)
}
function shake(){
  if(motion.matches||busy)return
  opening=false
  const slide=slides[current]
  if(models.has(slide))models.get(slide).shake()
  else if(!failed)pending=slide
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
  busy=true
  const old=current
  const before=slides.map(el=>el.getBoundingClientRect())
  current=next
  slides.forEach((el,i)=>{
    el.classList.remove(...slots)
    el.classList.add(slots[cycle(i-current+1)])
  })
  label()
  if(!motion.matches){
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
    if(e.target.matches(':focus-visible'))clearTimeout(timer)
  })
  group.addEventListener('focusout',()=>queueMicrotask(()=>schedule(manualDelay)))
}
document.querySelector('.shake').onclick=()=>{shake();schedule(manualDelay)}
motion.addEventListener('change',()=>schedule())
document.addEventListener('visibilitychange',()=>schedule())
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
    const model=index===0?primary:primary.instance(host)
    model.update(primary.images[index],poses[index],0,true)
    models.set(host,model)
    host.classList.add('live')
    if(pending===host&&host===slides[current]){
      pending=null
      if(visible&&!document.hidden&&!hold)shake()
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
  console.warn('Не удалось загрузить 3D-сцену',error)
}
script.onerror=fallback
script.onload=()=>loadCarousel().catch(fallback).finally(()=>{delete window.loadSnowScene})
document.head.append(script)

})()