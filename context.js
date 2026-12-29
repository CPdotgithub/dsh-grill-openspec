import { lstat, open, readdir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

const limit = 65536
const directory = async path => (await lstat(path).catch(()=>null))?.isDirectory()
async function regular(path) {
  const info = await lstat(path).catch(()=>null)
  return info?.isFile() && info.nlink === 1 && info.size <= limit
}
async function readTasks(path, signal) {
  if (!await regular(path)) return ''
  const file = await open(path, 'r')
  try {
    signal.throwIfAborted()
    const data = Buffer.alloc(limit+1)
    const {bytesRead} = await file.read(data,0,data.length,0)
    return bytesRead > limit ? '' : data.toString('utf8',0,bytesRead)
  } finally { await file.close() }
}

export function checklist(markdown) {
  let total=0, done=0, next='', fence=''
  for (const line of markdown.split(/\r?\n/)) {
    const block=line.match(/^\s*(\x60{3}|~~~)/)
    if (block) {
      if (!fence) fence=block[1]
      else if (fence===block[1]) fence=''
      continue
    }
    if (fence) continue
    const m=line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)/)
    if (!m) continue
    total++
    if (m[1]!==' ') done++
    else if (!next) next=m[2].slice(0,400)
  }
  const number=next.match(/^(\d+(?:\.\d+){0,4})\b/)?.[1]
  return {total,done,next,number}
}

export async function progress(root, signal) {
  if (!root || !isAbsolute(root) || await realpath(root) !== root) return []
  const spec=join(root,'openspec'), changes=join(spec,'changes')
  if (!await directory(spec) || !await directory(changes)) return []
  const entries=(await readdir(changes,{withFileTypes:true})).filter(e=>
    e.isDirectory() && /^[a-z0-9][a-z0-9_-]{0,99}$/i.test(e.name) && !/^archive$/i.test(e.name))
  if (entries.length > 32) return []
  const rows=[]
  for (const {name:id} of entries) {
    signal.throwIfAborted()
    const dir=join(changes,id)
    if (!await directory(dir)) continue
    const tasks=checklist(await readTasks(join(dir,'tasks.md'),signal))
    const proposal=await regular(join(dir,'proposal.md'))
    const design=await regular(join(dir,'design.md'))
    const specs=await directory(join(dir,'specs'))
    if (!tasks.total && !proposal && !design && !specs) continue
    rows.push({id,proposal,design,specs,...tasks})
  }
  return rows
}

export async function messages(session, requireReply=false) {
  if (!session || !Number.isSafeInteger(session.seq)) return []
  const start=Math.max(0,session.seq-96,session.inheritedEventCount || 0)
  const events=await (session.readEvents || session.snapshotEvents).call(session,start,session.seq)
  const texts=[]
  for (let i=events.length-1; i>=0 && texts.length<(requireReply?12:6); i--) {
    const {type,data}=events[i]
    if(requireReply && !texts.length && type==='assistant/message' && data.interrupted) return []
    const user=type==='user/message' && data.source?.kind==='user'
    const assistant=type==='assistant/message' && !data.interrupted
    if (!user && !assistant) continue
    const blocks=(user ? data : data.message)?.content
    if(requireReply && !texts.length && (user || !Array.isArray(blocks) || blocks.some(b=>b.type==='tool-call'))) return []
    if(requireReply && assistant && blocks?.some?.(b=>b.type==='tool-call')) continue
    if (!Array.isArray(blocks)) continue
    let text=blocks.filter(b=>b.type==='text').slice(0,4).map(b=>requireReply?b.text:b.text.slice(0,1000)).join(' ')
    if(!requireReply) text=text.slice(0,1000)
    // Ignore boilerplate from previously optimized prompts.
    text=text.split(/\n项目上下文/)[0]
    if(requireReply && !texts.length && !text.trim()) return []
    if(requireReply && text.length>1000) text=text.slice(0,599)+'…'+text.slice(-400)
    if (text.trim()) texts.push(requireReply ? {user,text,offset:start+i} : {user,text})
  }
  return texts
}

export function workspaceRoot(ctx,id) {
  const registry=ctx.workspaceRegistry
  const workspace=registry?.list().find(w=>w.sessionIds.includes(id))
  if(!workspace) return
  try {
    const root=workspace.path ?? registry.environments?.mainDirectory(workspace.defaultEnvironmentId)
    const session=ctx.sessions?.get(id)
    if(session && (session.id!==id || session.header.cwd!==root)) return
    if(typeof root==='string' && root) return root
  } catch { /* Environment may have been removed. */ }
}

// Only the authenticated owner may use host-local context. Never resolve a path from the RPC payload.
export async function contextFor(ctx, invocation, request, signal) {
  const id=request.sessionId
  if (invocation?.peer?.principal?.kind!=='owner' || typeof id!=='string' || !id || id.length>128 ||
      request.context===false || request.stage!=='auto' || request.template) return {}
  const root=workspaceRoot(ctx,id)
  if (!root) return {}
  const session=ctx.sessions.get(id)
  const [history,changes]=await Promise.all([
    messages(session,request.requireReply===true).catch(()=>[]),progress(root,signal).catch(()=>[])
  ])
  signal.throwIfAborted()
  return {history,changes}
}
