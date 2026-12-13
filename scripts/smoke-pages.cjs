const {spawn}=require('node:child_process')
const fs=require('node:fs')
const http=require('node:http')
const path=require('node:path')

process.env.NODE_PATH ||= path.join(require('node:os').homedir(),'.cache','codex-runtimes','codex-primary-runtime','dependencies','node','node_modules')
const root=path.resolve(__dirname,'..','dist')
const prefix='/Ragevait_Maestro/'
const types={'.css':'text/css','.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.woff2':'font/woff2','.svg':'image/svg+xml'}
const server=http.createServer((request,response)=>{
  const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname)
  if(!pathname.startsWith(prefix)){response.writeHead(404).end();return}
  let file=path.resolve(root,pathname.slice(prefix.length))
  if(!file.startsWith(root+path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file=path.join(root,'index.html')
  response.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream')
  response.end(fs.readFileSync(file))
})

server.listen(0,'127.0.0.1',()=>{
  const address=server.address()
  const url='http://127.0.0.1:'+address.port+prefix
  const child=spawn(process.execPath,[path.join(__dirname,'smoke-ui.cjs'),url,...process.argv.slice(2)],{stdio:'inherit',env:process.env})
  child.on('error',error=>{console.error(error);server.close();process.exitCode=1})
  child.on('exit',code=>{server.close();process.exitCode=code??1})
})
