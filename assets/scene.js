import * as THREE from './three.js'
import { GLTFLoader } from './loader.js'
import { attachSnow } from './globe-snow.js'
import { makePedestals } from './pedestals.js'
// Студия, материалы и освещение из 04 - 3D модели/viewer.mjs (прозрачный режим).
// Long softboxes reflected in the varnish and the curved edge of the glass.
function studioReflection() {
  const width = 1024, height = 512;
  const pixels = new Float32Array(width * height * 4);
  const panels = [
    [-1.59, .88, .58, .103, 19, [ .67, .81, 1 ]],
    [-1.58, 1.01, .51, .013, 7, [ .75, .86, 1 ]],
    [ 2.18, .12, .047, .58, 10, [1, .69, .43]],
    [-2.37, .16, .062, .63, 9, [ .57, .78, 1 ]],
    [ 2.86, .50, .09, .86, 3, [ .62, .79, 1 ]],
  ];
  // Долгота постоянна в столбце. Для каждого источника света пропускаем
  // строки за пределами его отражения, сохраняя порядок и точность сложения.
  const longitude=new Float64Array(width)
  for(let x=0;x<width;x++){
    const angle=(x/width-.5)*2*Math.PI
    longitude[x]=Math.atan2(Math.cos(angle),Math.sin(angle))
    pixels.set([.035,.048,.085,1],x*4)
  }
  for(let y=1;y<height;y++)pixels.copyWithin(y*width*4,0,width*4)
  for(const [az, el, w, h, power, color] of panels){
    for(let y=0;y<height;y++){
      const dy=Math.abs(((y/height-.5)*Math.PI-el)/h)
      if(dy>1.3)continue
      for(let x=0;x<width;x++){
        const offset=(y*width+x)*4
        const distance = Math.max(Math.abs((longitude[x] - az) / w), dy);
        if (distance > 1.3) continue;
        const strength = power * (1 - THREE.MathUtils.smoothstep(distance, .84, 1.23));
        for (let c = 0; c < 3; c++) pixels[offset + c] += color[c] * strength;
      }
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType);
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}


// Плоскость и контактная тень из photo.mjs. Управление остаётся у конструктора.
function photoPlane(globe, radius) {
  const material = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide, alphaTest: .32, alphaToCoverage: true, toneMapped: false,
  });
  // Clip in globe space, including when the object is tilted or viewed from the side.
  const layout = new THREE.Vector4();
  material.onBeforeCompile = shader => {
    shader.uniforms.photoLayout = { value: layout };
    shader.vertexShader = 'uniform vec4 photoLayout; varying vec3 localPhoto;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      localPhoto = vec3(position.xy * photoLayout.zw + photoLayout.xy, 0.);
    `);
    shader.fragmentShader = 'varying vec3 localPhoto;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      if (length(localPhoto - vec3(0., 1.305, 0.)) > .962 || localPhoto.y < .554) discard;
    `);
  };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  plane.visible = false;
  const holder = new THREE.Group();
  holder.scale.setScalar(radius);
  holder.add(plane);
  globe.add(holder);
  const shadow = new THREE.Vector3(0, 0, 0);
  const snow = globe.getObjectByName('Snow').material;
  const originalShader = snow.onBeforeCompile;
  snow.onBeforeCompile = shader => {
    originalShader(shader);
    shader.uniforms.photoShadow = { value: shadow };
    shader.fragmentShader = 'uniform vec3 photoShadow;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 ground = (vMapUv - .5) / .7;
      float lateral = max(0., abs(ground.x - photoShadow.x) - photoShadow.y * .36);
      float occlusion = exp(-lateral*lateral*85. - ground.y*ground.y*64.);
      outgoingLight *= 1. - .64 * occlusion * photoShadow.z;
      #include <opaque_fragment>
    `);
  };
  snow.needsUpdate = true;
  const anchorY = globe.getObjectByName('Photo_Anchor').position.y / radius;

  return (image, {x,y,scale,seat=.75}, replace) => {
    if (replace || !material.map) {
      material.map?.dispose()
      material.map = new THREE.CanvasTexture(image)
      material.map.colorSpace = THREE.SRGBColorSpace
      material.needsUpdate = true
    }
    // Оставляем место для переднего края сугроба при исходном масштабе.
    const side = 1.40 * scale
    const dx = x * .0152, dy = -y * .0152
    plane.visible = true
    const height=side*image.height/image.width
    plane.scale.set(side,height,1)
    plane.position.set(dx,anchorY + seat + dy,0)
    layout.set(dx,plane.position.y,side,height)
    shadow.set(dx,Math.min(side,1.3),Math.exp(-Math.max(0,dy + seat - height/2)*5))
  }
}

export async function createGlobe(host,modelBytes,materials) {
  const renderer = new THREE.WebGLRenderer({antialias:true,alpha:true})
  const carousel=host.closest('.scene')
  // Запас по краям нужен для наклона купола при встряхивании.
  const size = Math.min(1056, Math.max(560, Math.ceil(host.clientWidth * devicePixelRatio * 1.1)))
  renderer.setSize(size,size,false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  const room = studioReflection();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(room).texture;
  room.dispose();
  pmrem.dispose();


  const camera = new THREE.PerspectiveCamera(29.5,1,.05,60)
  camera.setViewOffset(100,100,-5,-5,110,110)
  camera.position.set(0,1.38,5.1)
  camera.lookAt(0,1.01,0)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const context = shadowCanvas.getContext('2d');
  const opacity = context.createRadialGradient(64, 64, 23, 64, 64, 64);
  opacity.addColorStop(0, '#030916ea');
  opacity.addColorStop(.44, '#030916b0');
  opacity.addColorStop(1, '#03091600');
  context.fillStyle = opacity;
  context.fillRect(0, 0, 128, 128);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  shadowTexture.colorSpace = THREE.SRGBColorSpace;
  const [asset,finishes] = await Promise.all([
    new GLTFLoader().parseAsync(modelBytes.buffer,''),makePedestals(materials)
  ])
  // Один контекст WebGL на страницу. Сохраняем последний кадр каждого
  // шара, чтобы при прокрутке не пересчитывать неподвижные сцены.
  function instance(host){
    const scene = new THREE.Scene()
    scene.environment = environment
    const canvas=carousel?document.createElement('canvas'):renderer.domElement
    canvas.className='globe-view'
    canvas.setAttribute('aria-hidden','true')
    const view=carousel?canvas.getContext('2d'):null
    if(view){
      canvas.width=canvas.height=size
      view.globalCompositeOperation='copy'
    }
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 2.15),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
    // Тень лежит параллельно нижней плоскости профиля.
    contact.rotation.x = -Math.PI/2 - Math.atan(.132)
    scene.add(contact);

    const key = new THREE.DirectionalLight('#e2ebff', 2);
    key.position.set(-3, 5, 4);
    scene.add(key);
    const warm = new THREE.DirectionalLight('#ffbd87', .8);
    warm.position.set(3, 2, -4);
    scene.add(warm);


    const globe = asset.scene.clone()
    const layer=globe.getObjectByName('Snow')
    layer.geometry=layer.geometry.clone()
    layer.material=layer.material.clone()
    globe.getObjectByName('Drift').material=layer.material
    const base = globe.getObjectByName('Base');

    const root = globe.children.find(child => child.userData.radiusMeters > 0);
    if (!root) throw new Error('Отсутствует радиус купола в GLB');
    globe.scale.setScalar(1 / root.userData.radiusMeters);
    // Верх подставки остаётся у кромки стекла, низ совпадает с тенью в макете.
    base.scale.setScalar(root.userData.radiusMeters)
    const snow = globe.getObjectByName('Snow').material;
    snow.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float snowCoverage; varying float deposited;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          deposited = snowCoverage;
        `);
      shader.fragmentShader = 'varying float deposited;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        // The granular shading follows the snow surface as the camera orbits.
        vec2 grainUV = vMapUv;
        float coarse = texture2D(map, grainUV * .27 + .18).r;
        float crystal = texture2D(map, grainUV).r;
        vec2 cell = floor(grainUV * 210.);
        float grainThreshold = fract(52.982 * fract(dot(cell, vec2(.06711, .00584))));
        if (deposited < grainThreshold) discard;
        float sparkle = smoothstep(.76, .98, crystal) * smoothstep(.52, .91, coarse);
        float shade = smoothstep(.30, .91, coarse);
        outgoingLight *= .62 + .70 * shade;
        outgoingLight += vec3(.9,.94,1.) * (sparkle * 2.5 + .08);
        #include <opaque_fragment>
      `);
    };
    const glass = globe.getObjectByName('Glass').material;
    // The landing page has a DOM backdrop. Composite reflections over it
    // instead of sampling an empty WebGL transmission buffer.
    {
      glass.transmission = 0;
      glass.transparent = true;
      glass.depthWrite = false;
      glass.color.setHex(0x010308);
    }
    glass.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float facing = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float edge = pow(1. - facing, 4.);
        float line = exp(-pow(abs(facing - .20) * 28., 2.));
        outgoingLight += vec3(.35,.55,.89) * (edge * .75 + line * .12);

        float highlight = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
        diffuseColor.a = clamp(.19 + highlight * .95 + edge * .3, .19, 1.);
        outgoingLight /= diffuseColor.a;

        #include <opaque_fragment>
      `);
    };
    scene.add(globe);
    const shake = attachSnow({ globe, camera, renderer, contact, render, radius: root.userData.radiusMeters });

    const place = photoPlane(globe,root.userData.radiusMeters)
    const tint = host.querySelector('.tint')
    const center = new THREE.Vector3()
    camera.updateMatrixWorld()
    const rest = new THREE.Vector3(0,1.305,0).project(camera)
    let visible = true, exporting = false
    const snowfall = host.matches('.author-globe') ? shake.startSnowfall() : null
    let snowStart
    let paused = false, frame = 0, previous = 0
    function tick(now){
      frame = 0
      if(paused || !visible || !host.isConnected)return
      // Во время тряски кадры уже рисует физика шара.
      if(snowfall.idle() && now-previous >= 1000/30-1){
        previous=now
        render()
      }
      frame=requestAnimationFrame(tick)
    }
    function sync(){
      if(!snowfall)return
      if(frame)cancelAnimationFrame(frame)
      frame=0
      if(visible && !paused)frame=requestAnimationFrame(tick)
    }
    function render(){
      if(!exporting && (!visible || !host.isConnected))return
      if(snowfall){
        const now=performance.now()
        if(host.classList.contains('live'))snowStart ??= now
        snowfall.update(now, paused ? 1 : Math.min(1,(now-(snowStart ?? now))/350))
      }
      center.set(0,1.305,0).applyQuaternion(globe.quaternion).add(globe.position).project(camera)
      tint.style.translate = ((center.x-rest.x)*55/.746)+'% '+((rest.y-center.y)*55/.736)+'%'
      renderer.render(scene,camera)
      if(view)view.drawImage(renderer.domElement,0,0)
    }
    new IntersectionObserver(([entry])=>{
      visible = entry.isIntersecting
      sync()
      if(visible) render()
    }).observe(host)
    renderer.domElement.addEventListener('webglcontextlost',()=>host.classList.remove('live'))
    renderer.domElement.addEventListener('webglcontextrestored',()=>{render();host.classList.add('live')})
    host.append(canvas)
    return {
      shake,
      pauseSnowfall(value){paused=value;sync()},
      lost:()=>renderer.getContext().isContextLost(),
      capture(width){
        const clock=shake.capture()
        exporting=true
        renderer.setSize(width,width,false)
        return {...clock,finish(){
          exporting=false
          clock.finish()
          renderer.setSize(size,size,false)
          render()
        }}
      },
      update(image,position,index,replace){
        Object.assign(base,finishes[index])
        contact.position.y = index===3 ? .085 : .075
        place(image,position,replace)
        render()
      }
    }
  }
  return Object.assign(instance(host),{instance})
}
