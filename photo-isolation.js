// Только переход в конструктор. Не перехватываем ресурсы, запросы данных
// или другие страницы. Контент и ограничения CSP остаются без изменений.
const editor=new URL('photo.html',self.location.href)
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.mode!=='navigate'||request.method!=='GET')return
  const url=new URL(request.url)
  if(url.origin!==editor.origin||url.pathname!==editor.pathname)return
  event.respondWith(fetch(request).then(response=>{
    if(!response.ok||response.redirected||!response.headers.get('content-type')?.includes('text/html'))return response
    const headers=new Headers(response.headers)
    headers.set('Cross-Origin-Opener-Policy','same-origin')
    headers.set('Cross-Origin-Embedder-Policy','require-corp')
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers})
  }))
})
