import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {mkdir, mkdtemp, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const pkg=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'))
const root='https://github.com/CPdotgithub/dsh-grill-openspec/releases'
const stable=/^(?:0|[1-9]\d{0,7})\.(?:0|[1-9]\d{0,7})\.(?:0|[1-9]\d{0,7})$/
export function newer(latest,current) {
  if(!stable.test(latest)||!stable.test(current)) return false
  const v=current.split('.')
  for(const [i,n] of latest.split('.').entries()) if(n!==v[i]) return Number(n)>Number(v[i])
  return false
}

async function download(url,limit,request) {
  const signal=AbortSignal.timeout(25000)
  for(let i=0;i<4;i++) {
    const r=await request(url,{redirect:'manual',signal})
    if(r.status>=300 && r.status<400) {
      await r.body?.cancel()
      const next=new URL(r.headers.get('location'),url)
      if(!['https://github.com','https://release-assets.githubusercontent.com','https://objects.githubusercontent.com'].includes(next.origin)
        || next.username || next.password) throw Error('origin')
      url=next.href
      continue
    }
    if(!r.ok || Number(r.headers.get('content-length'))>limit) {
      await r.body?.cancel()
      throw Error('download')
    }
    let size=0
    const chunks=[]
    for await(const chunk of r.body){
      size+=chunk.length
      if(size>limit) throw Error('size')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }
  throw Error('redirect')
}

export async function artifact(version,request=fetch) {
  if(!stable.test(version)) throw Error('version')
  const filename=pkg.name+'-'+version+'.tgz'
  const base=root+'/download/v'+version+'/'
  const sums=(await download(base+'SHA256SUMS.txt',16384,request)).toString()
  const digest=sums.split(/\r?\n/).find(line=>line.slice(64)==='  '+filename)?.slice(0,64)
  if(!digest || !/^[a-f0-9]{64}$/.test(digest)) throw Error('checksum')
  const bytes=await download(base+filename,4*1024*1024,request)
  if(createHash('sha256').update(bytes).digest('hex')!==digest) throw Error('checksum')
  return {filename,bytes}
}

export function updater(host,request=fetch,current=pkg.version){
  // Hot reload disposes the old Cordis context during installBundle.
  const profileDir=host?.profileContext?.dir
  let cached,checking,busy=false,failedAt=0
  const disk=()=>{
    try {
      const path=join(profileDir,'node_modules',pkg.name,'package.json')
      const installed=JSON.parse(readFileSync(path,'utf8'))
      return installed.name===pkg.name ? installed.version : null
    } catch {return null}
  }
  async function check(force) {
    if(!force && cached && Date.now()-cached.at<86400000) return cached
    if(checking) return checking
    checking=(async()=>{
      const r=await request(root+'/latest',{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(10000)})
      const url=r.headers.get('location') || ''
      const latest=url.slice((root+'/tag/v').length)
      if(![301,302,303,307,308].includes(r.status)||!stable.test(latest)||url!==root+'/tag/v'+latest) throw Error('release')
      return cached={current,latest,available:newer(latest,current),at:Date.now()}
    })()
    try{return await checking}finally{checking=null}
  }
  async function install(version){
    if(busy) return {error:'busy'}
    if(typeof version!=='string'||!newer(version,current)||cached?.latest!==version) return {error:'stale'}
    if(disk()!==current) return {error:'restart'}
    busy=true
    try{
      if((await check(true)).latest!==version) return {error:'stale'}
      const manager=host.pluginManager
      if(typeof manager?.installBundle!=='function') return {error:'unsupported'}
      const next=await artifact(version,request)
      const old=await artifact(current,request)
      const dir=join(profileDir,'.grill-updates')
      await mkdir(dir,{recursive:true})
      const folder=await mkdtemp(join(dir,'release-'))
      for(const a of [next,old]) await writeFile(join(folder,a.filename),a.bytes,{flag:'wx'})
      const apply=async(a,v)=>{
        try{
          const result=await manager.installBundle(join(folder,a.filename),{expected:{name:pkg.name,version:v}})
          return ['applied','restart-required'].includes(result.application)&&disk()===v
        } catch {return false}
      }
      if(disk()!==current) return {error:'restart'}
      if(await apply(next,version)) return {installed:version}
      if(disk()===current || await apply(old,current)) return {error:'restored'}
      return {error:'repair'}
    }catch(e){return {error:e.message==='checksum'?'checksum':'network'}}
    finally{busy=false}
  }
  return async(invocation,params)=>{
    if(invocation?.peer?.principal?.kind!=='owner') return {error:'owner'}
    if(params?.action==='install') return install(params.version)
    if(!['check','auto'].includes(params?.action)) return {error:'invalid'}
    if(params.action==='auto' && Date.now()-failedAt<86400000) return {current,error:'network'}
    try{
      const info=await check(params.action==='check')
      failedAt=0
      return {...info,restart:!!disk()&&disk()!==current}
    } catch {failedAt=Date.now();return {current,error:'network'}}
  }
}
