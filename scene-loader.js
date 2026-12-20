// Файл открывается только через HTTP. Для file:// сборщик оставляет
// автономные snow-scene.js и carousel-scene.js.
window.loadSnowScene=async(host,useExample)=>{
  const home=Boolean(host.closest('.scene,.author-globe'))
  const names=home?['puppy','friends','house']:['puppy']
  const images=useExample?names.map(name=>{
    const img=new Image()
    img.src='assets/demo-'+name+'.webp'
    return img
  }):[]
  const finishes=(home?[0]:[0,1,2,3,4]).map(i=>'assets/base-'+i+'.webp')
  const model=fetch('assets/globe.bin',{mode:'same-origin'}).then(response=>{
    if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Модель шара недоступна')
    return response.arrayBuffer()
  })
  let assets
  try{
    assets=await Promise.all([import('./assets/scene.js'),model,...images.map(img=>img.decode())])
  }catch{
    // При запрете .bin или модулей на хостинге остаётся полноценная 3D-сборка.
    const script=document.createElement('script')
    script.src=home?'carousel-scene.js':'snow-scene.js'
    await new Promise((resolve,reject)=>{
      script.onload=resolve
      script.onerror=reject
      document.head.append(script)
    })
    return window.loadSnowScene(host,useExample)
  }
  const [module,bytes]=assets
  const result=await module.createGlobe(host,new Uint8Array(bytes),finishes)
  result.example=images[0]
  result.images=images
  return result
}
