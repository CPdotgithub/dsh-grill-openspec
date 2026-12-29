import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto'
import {lstat,open,opendir,realpath,writeFile,rename,unlink,mkdir} from 'node:fs/promises'
import {join,resolve,isAbsolute,relative,sep} from 'node:path'
import {homedir} from 'node:os'

const prefix='DSH-GRILL-1.'
const uuid=/^[a-f0-9]{32}$/
const fresh=()=>randomBytes(16).toString('hex')
const fail=code=>{throw new Error(code)}
const requireThat=(ok,code='invalidFile')=>{if(!ok) fail(code)}
const hash=s=>createHash('sha256').update(s).digest('hex')
const compact=rows=>rows.map(({phrase,id,count,after})=>({phrase,id,count,after}))
const equal=(a,b)=>JSON.stringify(compact(a).sort(order))===JSON.stringify(compact(b).sort(order))
const order=(a,b)=>a.phrase<b.phrase?-1:a.phrase>b.phrase?1:0

async function read(file,max=32768) {
  const stat=await lstat(file)
  requireThat(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&stat.size<=max)
  const fd=await open(file,'r')
  try {
    const buf=Buffer.alloc(max+1)
    const {bytesRead}=await fd.read(buf,0,buf.length,0)
    requireThat(bytesRead<=max)
    return buf.subarray(0,bytesRead).toString('utf8')
  } finally {await fd.close()}
}

function encrypt(key,data) {
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',key,iv)
  cipher.setAAD(Buffer.from(prefix))
  const text=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()])
  return prefix+Buffer.concat([iv,text,cipher.getAuthTag()]).toString('base64url')
}

function decrypt(key,body,valid) {
  requireThat(typeof body==='string'&&body.length<=32768&&body.startsWith(prefix))
  const encoded=body.slice(prefix.length)
  const bytes=Buffer.from(encoded,'base64url')
  requireThat(bytes.length>28&&bytes.toString('base64url')===encoded)
  let data
  try {
    const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
    decipher.setAAD(Buffer.from(prefix))
    decipher.setAuthTag(bytes.subarray(-16))
    data=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]).toString())
  } catch {fail('wrongKey')}
  requireThat(data?.version===1 && uuid.test(data.id) && Array.isArray(data.parents) &&
    data.parents.every(x=>typeof x==='string'&&uuid.test(x)&&x!==data.id) &&
    Number.isSafeInteger(data.at)&&data.at>0&&data.at<8640000000000000&&
    valid(data.entries)&&data.entries.length&&new Set(data.entries.map(e=>e.phrase)).size===data.entries.length)
  return {...data,entries:compact(data.entries)}
}

// The host key is never returned over RPC or written inside the exchange directory.
export function transfer(dir,valid,home=resolve(process.env.DSH_HOME||join(homedir(),'.dsh'))) {
  const keyFile=join(home,'grill-pair-v1.key')
  const config=join(dir,'grill-sync-folder-v1.txt')
  async function key(create=false) {
    if(create) {
      try {await writeFile(keyFile,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})}
      catch(e){if(e.code!=='EEXIST')throw e}
    }
    const secret=await read(keyFile,128).catch(()=>fail('noKey'))
    requireThat(/^[a-f0-9]{64}$/.test(secret),'noKey')
    return Buffer.from(secret,'hex')
  }
  async function folder(path) {
    requireThat(typeof path==='string' && path.length<=2048 && isAbsolute(path) &&
      !/^[\\/]{2}|[\x00-\x1f]/.test(path),'folder')
    const base=await realpath(path).catch(()=>fail('folder'))
    const rel=relative(base,await realpath(home))
    requireThat((rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel)) &&
      (await lstat(base)).isDirectory(),'folder')
    return base
  }
  async function location() {
    return read(config,8192).catch(e=>{if(e.code==='ENOENT')return '';throw e})
  }
  async function inspect(path,secret) {
    const versions=new Map(),parents=new Set()
    for await(const entry of await opendir(path)){
      const match=/^grill-([a-f0-9]{32})\.gdict$/.exec(entry.name)
      if(!match) continue
      requireThat(versions.size<512,'full')
      const v=decrypt(secret,await read(join(path,entry.name)),valid)
      requireThat(v.id===match[1])
      versions.set(v.id,v)
      for(const id of v.parents) parents.add(id)
    }
    const heads=[...versions.values()].filter(v=>!parents.has(v.id)).sort((a,b)=>b.at-a.at)
    requireThat(!versions.size||heads.length,'invalidFile')
    requireThat(heads.length<=64,'full')
    return heads
  }
  async function write(path,data,secret){
    const file=join(path,'grill-'+data.id+'.gdict')
    const tmp=file+'.tmp'
    await writeFile(tmp,encrypt(secret,data),{mode:0o600,flag:'wx'})
    try {await rename(tmp,file)} finally {await unlink(tmp).catch(()=>{})}
    return file
  }
  return async (input,current)=>{
    const action=input.action
    if(action==='disconnect') {
      await unlink(config).catch(e=>{if(e.code!=='ENOENT')throw e})
      return {folder:''}
    }
    if(action==='transferStatus') return {folder:await location(),keyFile,paired:!!await key().catch(()=>null)}
    if(action==='passwordPreview'){
      const rows=input.entries
      requireThat(valid(rows)&&rows.length>0&&new Set(rows.map(e=>e.phrase)).size===rows.length)
      return {incoming:compact(rows)}
    }
    if(action==='export'||action==='passwordExport') {
      requireThat(current.length>0,'empty')
      const dest=join(home,'grill-exports')
      await mkdir(dest,{recursive:true,mode:0o700})
      requireThat((await lstat(dest)).isDirectory(),'folder')
      if(action==='passwordExport'){
        const body=input.body
        requireThat(typeof body==='string' && body.length<=32768 && /^DSH-GRILL-2\.[A-Za-z0-9+/]{60,}={0,2}$/.test(body))
        const file=join(dest,'grill-password-'+fresh()+'.gdict')
        await writeFile(file,body,{flag:'wx',mode:0o600})
        return {file}
      }
      const secret=await key(true)
      const file=await write(dest,{version:1,id:fresh(),at:Date.now(),parents:[],entries:compact(current)},secret)
      return {file,keyFile,paired:true}
    }
    if(action==='import') {
      const data=decrypt(await key(),input.body,valid)
      return {incoming:data.entries}
    }
    if(action==='connect') {
      const path=await folder(input.folder)
      const tmp=config+'.'+fresh()
      await writeFile(tmp,path,{flag:'wx',mode:0o600})
      try {await rename(tmp,config)} finally {await unlink(tmp).catch(()=>{})}
      return {folder:path}
    }
    const path=await folder(await location())
    const secret=await key()
    const heads=await inspect(path,secret)
    const revision=hash(JSON.stringify([path,heads.map(h=>h.id).sort(),compact(current)]))
    const same=heads.length===1&&equal(heads[0].entries,current)
    const versions=heads.map(({id,at,entries})=>({id,at,size:entries.length}))
    if(action==='compare') return {revision,versions,same,folder:path}
    requireThat(input.revision===revision,'stale')
    if(action==='pull') {
      const remote=heads.find(h=>h.id===input.version)
      requireThat(remote,'stale')
      return {incoming:remote.entries}
    }
    requireThat(action==='push'&&current.length>0,'empty')
    if(!same) await write(path,{version:1,id:fresh(),at:Date.now(),parents:heads.map(h=>h.id),entries:compact(current)},secret)
    return {folder:path,pushed:true}
  }
}
