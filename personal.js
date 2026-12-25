import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {open,opendir,realpath,lstat,writeFile,rename,unlink} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import * as zlib from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import {transfer} from './transfer.js'

// Closed vocabulary. Neither source strings nor arbitrary user fields enter a profile.
export const phrases={
  '梳理需求':'P02','梳理功能':'P02','理清思路':'P02','我想做':'P02','我想开发':'P02','聊聊需求':'P02',
  '我希望':'P02','我需要':'P02','帮我想想':'P02','我有个想法':'P02','梳理现有':'P01','看看现在':'P01',
  '调研一下':'P03','方案调研':'P03','技术调研':'P03','有没有更好的':'P03','有没有成熟':'P03',
  '可不可以':'P03','能不能':'P03','可否':'P03','是否可以':'P03','出个方案':'P07','方案怎么样':'P09',
  '我发现':'P34','好像':'P34','为什么':'P34','怎么回事':'P34','有个问题':'P34','有点慢':'P24',
  '我觉得':'P42','我感觉':'P42','还有一个':'P42','另外':'P42','好的继续':'P42','继续优化':'P42',
  '接着做':'P42','按你的建议':'P42','按照你的建议':'P42','测试了吗':'P33','是否测试':'P33','帮我检查':'P33'
}
export const allowed=['P01','P02','P03','P07','P09','P24','P33','P34','P42']
const sources=['dsh','codex']
const compact=s=>s.replace(/[\s,，。！!]/g,'')
export function personalMatch(draft,entries) {
  if(!entries?.length) return
  const t=compact(draft)
  return entries.filter(e=>t.includes(e.phrase)).sort((a,b)=>b.phrase.length-a.phrase.length || b.count-a.count)[0]
}
async function recent(root,src) {
  if(await realpath(root)!==root || !(await lstat(root)).isDirectory()) throw Error()
  const files=[]
  let budget=12000
  async function walk(dir,depth) {
    for await(const item of await opendir(dir)) {
      if(--budget<0) break
      const path=join(dir,item.name)
      if(item.isDirectory() && depth<5) await walk(path,depth+1).catch(()=>{})
      if(!item.isFile() || !(src==='codex'?/^rollout-.*\.jsonl(?:\.zst|\.zstd)?$/:/^session(?:\.v\d+)?\.jsonl(?:\.zstd|\.zst)?$/).test(item.name)) continue
      const stat=await lstat(path).catch(()=>null)
      if(stat?.isFile() && stat.nlink===1) files.push({path,time:stat.mtimeMs})
    }
  }
  await walk(root,0)
  return files.sort((a,b)=>b.time-a.time).slice(0,500)
}
function userLine(event,src) {
  const body=src==='dsh'?event.data:event.payload
  if(src==='dsh' ? event.type!=='user/message'||body?.source?.kind!=='user'
    : event.type!=='response_item'||body?.type!=='message'||body.role!=='user') return
  if(!Array.isArray(body.content)) return
  let t=body.content.filter(b=>b?.type===(src==='dsh'?'text':'input_text') && typeof b.text==='string').map(b=>b.text).join(' ').trim()
  if(t.startsWith('#') && t.includes('## My request:')) t=t.split('## My request:').at(-1).trim()
  if(!t || t.length>300 || !/[一-龥]/.test(t) || /^(?:<|#|【P|\[|\/|\{|\x60)|https?:|sk-|token|密钥|密码|验证码|api.key|secret|[a-zA-Z0-9_-]{30}|:\\|\d{7}/i.test(t)) return
  return compact(t)
}
async function readSession(path,src,signal,visit) {
  if(await realpath(path)!==path) throw Error()
  const fd=await open(path,'r')
  let excluded=false
  try {
    const file=fd.createReadStream({signal,autoClose:false})
    const transforms=path.endsWith('.jsonl')?[]:[zlib.createZstdDecompress()]
    await pipeline(file,...transforms,async chunks=>{
      let carry=Buffer.alloc(0),drop=false,bytes=0,header=false
      for await(const chunk of chunks) {
        bytes+=chunk.length
        if(bytes>1024**3) throw Error()
        let start=0
        while(start<chunk.length) {
          const nl=chunk.indexOf(10,start),end=nl<0?chunk.length:nl
          if(carry.length+end-start>512*1024) drop=true
          if(!drop) carry=Buffer.concat([carry,chunk.subarray(start,end)])
          if(nl<0) break
          if(!drop && carry.length) {
            const line=carry.toString()
            if(!header) {
              const first=JSON.parse(line)
              if(src==='dsh'?first.type!=='session'||first.delegationDepth>0:
                first.type!=='session_meta'||first.payload?.parent_thread_id||!['vscode','cli'].includes(first.payload?.source)) {
                excluded=true
                return
              }
              header=true
            } else if(line.includes(src==='dsh'?'user/message':'response_item') && line.includes('user')) {
              const t=userLine(JSON.parse(line),src)
              if(t) visit(t)
            }
          }
          drop=false;carry=Buffer.alloc(0);start=nl+1
        }
      }
      if(header && carry.length && !drop) {
        const t=userLine(JSON.parse(carry.toString()),src)
        if(t) visit(t)
      }
    },{signal})
  } catch (error) {
    if(!excluded) throw error
  } finally { await fd.close() }
  return excluded
}

export async function scan(selected,progress,signal,roots={
  dsh:resolve(process.env.DSH_HOME || join(homedir(),'.dsh'),'sessions'),
  codex:resolve(process.env.CODEX_HOME || join(homedir(),'.codex'),'sessions')
}) {
  const counts=new Map()
  for(const src of sources.filter(s=>selected.includes(s))){
    const stats=progress[src]={files:0,total:0,messages:0,skipped:0,excluded:0}
    const list=await recent(roots[src],src).catch(()=>[])
    stats.total=list.length
    for(const {path} of list){
      signal.throwIfAborted()
      try {
        const excluded=await readSession(path,src,signal,t=>{
          stats.messages++
          for(const phrase of Object.keys(phrases)) if(t.includes(phrase)) counts.set(phrase,(counts.get(phrase)||0)+1)
        })
        if(excluded) stats.excluded++
      } catch {signal.throwIfAborted();stats.skipped++}
      stats.files++
    }
  }
  return [...counts].map(([phrase,count])=>({phrase,count,id:phrases[phrase]})).sort((a,b)=>b.count-a.count)
}

function valid(entries) {
  return Array.isArray(entries) && entries.length<=Object.keys(phrases).length &&
    entries.every(e=>e && typeof e.phrase==='string' && Object.hasOwn(phrases,e.phrase) &&
      allowed.includes(e.id) && Number.isSafeInteger(e.count) && e.count>0)
}
export function dictionary(host,closing,roots,home) {
  const dir=host?.profileContext?.dir
  const file=dir && join(dir,'grill-personal-v1.json')
  const exchange=dir && transfer(dir,valid,home)
  let saved,preview,progress={},controller,busy=false,problem,importId
  async function load() {
    if(!file) return []
    if(!saved) {
      saved=(async()=>{
        const stat=await lstat(file)
        if(!stat.isFile() || stat.size>16384 || stat.nlink!==1) return []
        const fd=await open(file,'r')
        try {
          const data=JSON.parse(await fd.readFile('utf8'))
          return valid(data)?data.map(({phrase,count,id})=>({phrase,count,id,corrected:id!==phrases[phrase]})):[]
        } finally {await fd.close()}
      })().catch(()=>[])
    }
    return saved
  }
  const owner=i=>i?.peer?.principal?.kind==='owner'
  async function request(invocation,input) {
    if(!owner(invocation)) return {error:'owner'}
    if(!file) return {error:'unsupported'}
    const action=input?.action
    if(busy && action!=='status') return {error:'busy'}
    if(controller && !['status','cancel'].includes(action)) return {error:'busy'}
    try {
      if(['transferStatus','export','import','passwordExport','passwordPreview','connect','disconnect','compare','push','pull'].includes(action)){
        if(preview && !['transferStatus','disconnect'].includes(action)) return {error:'preview'}
        busy=true
        try {
          const result=await exchange(input,await load())
          if(!result.incoming) return result
          preview=result.incoming
          importId=randomUUID()
          progress={};problem=''
        } catch(e) {
          return {error:['invalidFile','noKey','wrongKey','folder','full','empty','stale'].includes(e.message)?e.message:'failed'}
        } finally {busy=false}
      } else if(action==='scan') {
        if(importId) return {error:'preview'}
        if(!Array.isArray(input.sources)||!input.sources.length||input.sources.some(s=>!sources.includes(s))) return {error:'invalid'}
        controller=new AbortController()
        progress={};preview=undefined;problem=''
        const signal=AbortSignal.any([closing,controller.signal,AbortSignal.timeout(180000)])
        scan(input.sources,progress,signal,roots).then(entries=>{
          if(!signal.aborted) preview=entries
        }).catch(()=>{problem='stopped'}).finally(()=>{controller=null})
      } else if(action==='cancel') {
        controller?.abort()
      } else if(action==='clear'||action==='save') {
        if(action==='save' && input.importId!==importId) return {error:'stale'}
        busy=true
        try {
          if(action==='clear') {
            await unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e})
            saved=Promise.resolve([]);preview=undefined;progress={};problem='';importId=undefined
          } else {
            const base=preview || await load()
            if(!Array.isArray(input.entries)||!input.entries.length||input.entries.length>base.length) return {error:'invalid'}
            const entries=input.entries.map(({phrase,id})=>({phrase,id,count:base.find(e=>e.phrase===phrase)?.count,corrected:id!==phrases[phrase]}))
            if(!valid(entries)||new Set(entries.map(e=>e.phrase)).size!==entries.length) return {error:'invalid'}
            const tmp=file+'.'+randomUUID()
            await writeFile(tmp,JSON.stringify(entries),{flag:'wx',mode:0o600})
            try {await rename(tmp,file)} finally {await unlink(tmp).catch(()=>{})}
            saved=Promise.resolve(entries);preview=undefined;importId=undefined
          }
        } finally {busy=false}
      } else if(action==='discard') {preview=undefined;progress={};problem='';importId=undefined}
      else if(action!=='status') return {error:'invalid'}
      const current=await load()
      return {running:!!controller,progress,problem,active:current.length,preview:!!preview,importId,entries:preview||current,allowed}
    } catch {return {error:'failed'}}
  }
  return {request,lookup:invocation=>owner(invocation)?load():[]}
}
