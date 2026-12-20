// Не мешаем редактированию поздравления, в том числе в динамических полях.
function isCardField(target){
  return target instanceof Element && target.matches('#fields input[type="text"], #fields textarea, #shareUrl')
}

// dragstart относится к элементам страницы. Загрузка файлов через drop
// и управление 3D-сценой через pointer-события остаются независимыми.
for(const type of ['selectstart','dragstart','contextmenu','copy','cut']){
  document.addEventListener(type,event=>{
    if(isCardField(event.target))return
    if((type==='copy'||type==='cut')&&isCardField(document.activeElement))return
    event.preventDefault()
  },true)
}

document.addEventListener('keydown',event=>{
  if(isCardField(event.target)||event.altKey||event.shiftKey)return
  if((event.ctrlKey||event.metaKey)&&['KeyA','KeyC','KeyX','Insert'].includes(event.code)){
    event.preventDefault()
  }
},true)

// Изоляция нужна только при следующем переходе в photo.html.
// Прямой вход работает без принудительной перезагрузки.
if(window.isSecureContext&&navigator.serviceWorker&&!window.crossOriginIsolated&&navigator.hardwareConcurrency>=2){
  navigator.serviceWorker.register('./photo-isolation.js',{scope:'./photo.html'}).catch(()=>{})
}
