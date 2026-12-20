import * as THREE from './three.js'

// Контуры в координатах 600 × 261. В каждой точке профиля заданы
// радиус и ординаты одного кольца у силуэта и по центру спереди.
// Полосы finish-N - область (200,800,840,365) оригиналов catalog.bases.
const profiles = [
  // Классика. Верхний кант, выемка, двойной поясок и широкая ступень.
  [[204,39,56],[217,40,58],[218,45,62],[225,50,66],[226,56,71],
   [222,62,75],[217,67,79],[215,82,97],[218,102,117],[227,121,137],
   [239,135,148],[247,141,154],[250,147,161],[247,154,166],[240,157,170],
   [258,163,176],[264,170,181],[266,182,193],[266,211,233],[263,215,237],[255,218,240]],
  // Винтаж. Узкое латунное кольцо, резной пояс и нижняя окантовка.
  [[219,42,62],[227,43,64],[228,54,76],[227,57,79],[236,59,82],
   [246,65,87],[249,73,95],[246,79,101],[242,83,105],[244,100,120],
   [255,132,152],[267,152,174],[264,157,178],[273,164,184],
   [274,173,194],[279,178,199],[279,201,221],[275,204,224]],
  // Сканди. Скруглённая белая вставка и почти цилиндрическая стенка.
  [[225,49,71],[235,50,73],[242,55,78],[245,62,86],[245,82,105],
   [243,85,108],[247,89,111],[249,95,117],[250,187,210],
   [248,200,220],[244,206,225],[235,210,229],[224,213,231]],
  // Хрусталь. Площадки, наклонные грани и фаска у основания.
  [[195,83,100],[212,84,104],[217,92,112],[232,125,146],
   [257,170,188],[257,193,213],[251,200,218],[233,206,223]],
  // Праздник. Золотой ободок, бордовый лак, раструб и позолоченная кромка.
  [[221,56,74],[230,58,77],[232,65,82],[238,69,86],[241,76,92],
   [238,84,100],[236,88,105],[253,164,185],[259,171,190],[260,176,195],
   [263,182,201],[262,185,204],[267,188,208],[266,198,218],[262,202,222],[250,205,224]]
]

function turn(profile,index){
  const crystal=index===3
  const segments=crystal?32:144
  const top=profile[0][2], bottom=profile.at(-1)[2]
  const height=crystal ? .36 : .37
  const scale=[.88,.89,.835,.865,.875][index]/Math.max(...profile.map(row=>row[0]))
  const rings=profile.map(([r,edge,front])=>({
    r:r*scale,y:.554-height*(front-top)/(bottom-top),width:r,edge,front
  }))
  const first=rings[0],last=rings.at(-1)
  rings.unshift({...first,r:0,width:0})
  rings.push({...last,r:0,width:0})
  const shape=rings.reverse().map(({r,y})=>new THREE.Vector2(r,y))
  const geometry=new THREE.LatheGeometry(shape,segments,-Math.PI)
  const {position,uv}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const ring=rings[i%rings.length]
    // Учитываем перспективу фиксированной камеры. Задняя половина
    // отражает рисунок, чтобы при наклоне не показывался фон исходника.
    const depth=Math.abs(position.getZ(i))
    const x=ring.r?position.getX(i)/ring.r:0
    const u=THREE.MathUtils.clamp(x*Math.sqrt(1-(ring.r/5.1)**2)/(1-depth/5.1),-1,1)
    const bow=Math.sqrt(Math.max(0,1-u*u))
    // Компенсация перспективы в ракурсе макета. Верхний кант
    // закрывает торец сугроба, нижняя ступень опирается на стол.
    const t=(ring.front-top)/(bottom-top)
    const rise=crystal ? .016 : .082
    const correction=(position.getZ(i)-.78)*(.066+.066*t)
    const cap=ring.r===0 && t===0 ? .09 : 0
    position.setY(i,ring.y+rise*(1-t)+correction-cap)
    // Узкий золотой кант должен оставаться читаемым на малом размере.
    const trim=index===1 ? 6 : index===4 ? 4 : 0
    const v=ring.edge+(ring.front-ring.edge)*bow+trim*Math.pow(t,4)
    uv.setXY(i,(298+u*Math.max(0,ring.width-3))/600,1-v/261)
  }
  geometry.computeVertexNormals()
  return geometry
}

export async function makePedestals(textures){
  return Promise.all(profiles.slice(0,textures.length).map(async (profile,index)=>{
    const crystal=index===3
    const map=await new THREE.TextureLoader().loadAsync(textures[index])
    map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=4
    // Карта уже содержит студийное освещение. Добавляем только подвижный
    // блик и отражения окружения, сохраняя цвет и орнамент оригинала.
    const material=new THREE.MeshPhysicalMaterial({
      map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.94,
      color:0x383838,roughness:[.29,.36,.63,.12,.2][index],
      envMapIntensity:crystal ? .46 : .13,flatShading:crystal,toneMapped:false,
      specularIntensity:[.065,.045,.14,.35,.07][index],
      transparent:crystal,opacity:crystal ? .88 : 1
    })
    if(crystal){
      // Для прозрачного холста преломляем карту граней. Фон открытки
      // остаётся за WebGL, его видно через полупрозрачные участки.
      material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          vec3 ray = refract(-normalize(vViewPosition), normal, 1.0 / 1.52);
          vec2 shift = ray.xy * .012;
          totalEmissiveRadiance *= texture2D(emissiveMap, vEmissiveMapUv + shift).rgb;
          diffuseColor.a = mix(.76, .99, smoothstep(.1,.7,length(totalEmissiveRadiance)));
        `)
      }
    }
    const geometry=turn(profile,index)
    return {geometry,material}
  }))
}
