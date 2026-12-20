// Горизонтальным движением пальца можно трясти шар. Вертикальный
// жест остаётся браузеру для прокрутки страницы.
function bindGlobeControls(el,{enabled,model,tap,press=()=>{},release=()=>{},activity=()=>{}}){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let hold=null,sample=null,lastImpulse=-Infinity
  const measure=e=>({x:e.clientX,y:e.clientY,time:e.timeStamp})
  function grip(){
    if(!hold||hold.gripped||reduced.matches||!model())return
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
    if(reduced.matches||!model())return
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

;(async()=>{
  const host=document.querySelector('.author-globe')
  const portrait=host.querySelector('.bust')
  const firstSnow=host.querySelector('.first-snow')
  firstSnow.addEventListener('transitionend',e=>{
    if(e.propertyName==='opacity'&&host.classList.contains('live'))firstSnow.hidden=true
  })
  const viewer=document.querySelector('.viewer')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  // Дать браузеру показать движущийся снег до компиляции шейдеров.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  const script=document.createElement('script')
  script.src=location.protocol==='file:'?'carousel-scene.js':'scene-loader.js'
  const ready=new Promise((resolve,reject)=>{
    script.onload=resolve
    script.onerror=reject
    document.head.append(script)
  })
  await Promise.all([ready,portrait.decode()])
  const model=await window.loadSnowScene(host,false)
  model.update(portrait,{x:0,y:0,scale:1.25/1.4,seat:.69},0,true)
  host.classList.add('live')
  function sync(){
    model.pauseSnowfall(document.hidden || reduced.matches || Boolean(viewer?.open) || model.lost())
  }
  if(viewer)new MutationObserver(sync).observe(viewer,{attributes:true,attributeFilter:['open']})
  document.addEventListener('visibilitychange',sync)
  reduced.addEventListener('change',sync)
  const canvas=host.querySelector('canvas')
  canvas.addEventListener('webglcontextlost',()=>{firstSnow.hidden=false;sync()})
  canvas.addEventListener('webglcontextrestored',sync)
  sync()
  bindGlobeControls(host,{
    enabled:()=>!model.lost()&&!viewer?.open,
    model:()=>model,
    tap:()=>model.shake()
  })
})().catch(error=>console.warn('Не удалось включить 3D на странице автора',error))

const viewer=document.querySelector('.viewer')
const full=viewer.querySelector('img')
let trigger,position
for(const button of document.querySelectorAll('.art button')){
  button.addEventListener('click',()=>{
    trigger=button
    position=window.scrollY
    full.src=button.firstElementChild.src
    full.alt=button.firstElementChild.alt
    viewer.showModal()
  })
}
viewer.addEventListener('click',()=>viewer.close())
viewer.addEventListener('close',()=>{
  trigger.focus({preventScroll:true})
  window.scrollTo(0,position)
  full.removeAttribute('src')
})
