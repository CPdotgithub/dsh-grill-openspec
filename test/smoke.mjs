// Boot an actual DSH Web host against a new isolated profile. No user settings are copied.
import { mkdirSync, mkdtempSync, cpSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import {randomBytes,createCipheriv,pbkdf2Sync} from 'node:crypto'

const cli = resolve(process.argv[2] || 'node_modules/@deepseek-ai/dsh/lib/bin.js')
mkdirSync('.cache',{recursive:true})
const home = mkdtempSync(resolve('.cache/smoke-'))
const web = join(home,'profiles/web')
const sample=join(home,'codex-test','sessions')
mkdirSync(sample,{recursive:true})
writeFileSync(join(sample,'rollout-fixture.jsonl'),[
  {type:'session_meta',payload:{source:'cli'}},
  {type:'response_item',payload:{type:'message',role:'user',content:[{type:'input_text',text:'我希望示例不要回传正文'}]}}
].map(v=>JSON.stringify(v)).join('\n'))
for (const name of ['grill-with-docs','grilling','domain-modeling','openspec-apply-change']) {
  const dir=join(home,'skills',name)
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'SKILL.md'),'---\nname: '+name+'\ndescription: Interview fixture\n---\nTest only.\n')
}
const root=join(web,'node_modules/dsh-grill-openspec')
mkdirSync(root,{recursive:true})
const pkg=JSON.parse(readFileSync('package.json'))
for(const file of ['package.json', ...pkg.files,'LICENSE']) {
  if (file === 'docs' || file === 'contracts' || file === 'openspec') continue
  cpSync(file,join(root,file),{recursive:true})
}
// The test provider exists only in this disposable host. Exercise the real prepareCall callback.
const entry=join(root,'index.js')
const fixture=`
  const model={provider:'grill-fixture',id:'deepseek-flash',name:'Test Flash',inputModalities:['text']}
  ctx.llm.registerAdapter(['grill-fixture'],{
    providerInfo:id=>({id,name:'Test only'}),
    providerRetryPolicy(){},
    listModels:async()=>[model],
    resolveModel:async()=>model,
    prepareCall:async()=>({
      model:{...model,reasoning:{efforts:['off','low','high','max'].map(id=>({id,name:id})),defaultEffort:'high'}},
      stream:async function*(options){
        const multi=options.messages[0].content[0].text.includes('优化列表查询')
        const history=options.messages[0].content[0].text.startsWith('[{"phrase":')
        const prediction=options.messages[0].content[0].text.startsWith('["user","继续开发"]')
        const text=prediction ? (options.reasoningEffort==='off' && options.maxTokens===64 && options.messages[0].content[0].text.includes('2.1 后端加查询接口')?'先核对查询接口的验收条件。':'NONE') :
          history ? (options.reasoningEffort==='max'&&!JSON.stringify(options).includes('示例不要回传正文')?'["P02"]':'[]') :
          JSON.stringify({id:'P24',scope:'back',confidence:'high',brief:multi?['优化列表查询。','补充性能测试。']:'fixture-effort-'+options.reasoningEffort})
        yield {type:'block-start',index:0,blockType:'text'}
        yield {type:'text-delta',index:0,text}
        yield {type:'block-end',index:0,block:{type:'text',text}}
        yield {type:'finish',reason:{kind:'stop'}}
      }
    })
  })
`
writeFileSync(entry,readFileSync(entry,'utf8').replace('export function apply(ctx) {','export function apply(ctx) {'+fixture))
// Emulate a completed reply in the disposable copy without submitting a chat turn.
const predictionFile=join(root,'prediction.js')
writeFileSync(predictionFile,readFileSync(predictionFile,'utf8')
  .replace("const provider='deepseek-official'","const provider='grill-fixture'")
  .replace('const {history=[],changes=[]}=context',`
      const {history=[],changes=[]}=context
      if((mode==='flash'||mode==='hint') && changes[0]?.id==='sample-change')
        history.push({text:'第一项已完成',user:false,offset:1},{text:'继续开发',user:true,offset:0})
  `))
writeFileSync(join(web,'package.json'),JSON.stringify({
  name:'dsh-profile-web',private:true,dependencies:{[pkg.name]:'file:./node_modules/'+pkg.name},
  dsh:{profile:{bundles:['@deepseek-ai/dsh-base','@deepseek-ai/dsh-web-app',pkg.name]}}
}))
writeFileSync(join(web,'cordis.yml'),'[]\n')
writeFileSync(join(web,'cordis.patch.yml'),'[]\n')
const electron=process.argv[3]
const child=spawn(electron || process.execPath,[...(electron ? ['--expose-internals'] : []),cli,'web','--no-open','--host','127.0.0.1','--port','0'],{
  env:{...process.env,DSH_HOME:home,CODEX_HOME:join(home,'codex-test'),...(electron ? {ELECTRON_RUN_AS_NODE:'1'} : {})},stdio:['ignore','pipe','pipe'],windowsHide:true
})
const deadline=setTimeout(()=>child.kill(),60000)
try {
  let output=''
  const url=await new Promise((ok,fail)=>{
    child.on('exit',code=>fail(new Error('DSH exited '+code+' '+output.replace(/token=\S+/g,'[redacted]').slice(-700))))
    for (const stream of [child.stdout,child.stderr]) stream.on('data',data=>{
      output+=data
      const match=output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[\w-]+(?=\s)/)
      if(match) ok(new URL(match[0]))
    })
  })
  const first=await fetch(url,{redirect:'manual'})
  const cookie=first.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')
  async function rpc(method,args) {
    const endpoint=method.includes('/') ? method : 'grillSpec/'+method
    const res=await fetch(url.origin+'/api/'+endpoint,{
      method:'POST',headers:{'content-type':'application/json',cookie},
      body:JSON.stringify({type:'client-request',rpcId:'smoke',method:endpoint,payload:{args}})
    })
    const {result}=await res.json()
    assert.equal(result.ok,true,JSON.stringify(result.error))
    return result.value
  }
  assert.ok(Array.isArray((await rpc('catalog',{})).models))
  assert.equal((await rpc('updates',{request:{action:'install',version:'0.0.1'}})).error,'stale')
  const request={draft:'验证订单接口',stage:'verify',scope:'back',provider:'',model:''}
  const answer=await rpc('optimize',{request})
  assert.match(answer.text,/验证订单接口/)
  assert.match(answer.text,/禁止修改/)
  assert.equal((await rpc('optimize',{request:{...request,draft:''}})).error,'invalid')
  const project=join(home,'sample')
  const dir=join(project,'openspec/changes/sample-change')
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'tasks.md'),'- [x] 1.1 需求\n- [ ] 2.1 后端加查询接口')
  const {workspace}=await rpc('workspace/create',{request:{path:project}})
  const {sessionId}=await rpc('session/create',{request:{workspaceId:workspace.workspaceId}})
  const auto={...request,stage:'auto',scope:'auto',draft:'继续开发',sessionId}
  const catalog=await rpc('catalog',{})
  assert.deepEqual(await rpc('predict',{request:{mode:'local',sessionId}}),{})
  assert.deepEqual(await rpc('predict',{request:{mode:'flash',sessionId:'missing-session'}}),{})
  const hint=await rpc('predict',{request:{mode:'hint',sessionId}})
  assert.equal(hint.stage,'按规格实施')
  assert.equal(hint.skill,'openspec-apply-change')
  assert.equal((await rpc('predict',{request:{mode:'stats'}})).attempts,0)
  const predict=()=>rpc('predict',{request:{mode:'flash',sessionId}})
  const suggested=await predict()
  assert.equal(suggested.source,'flash')
  assert.equal(suggested.text,'先核对查询接口的验收条件。')
  assert.deepEqual(await predict(),suggested)
  assert.equal((await rpc('predict',{request:{mode:'stats'}})).attempts,1)
  console.log('DSH Web: prediction RPC, Flash controls, project context and deduplication OK')
  assert.deepEqual(catalog.templates.filter(t=>['P38','P39'].includes(t.id)).map(t=>t.title),['多轮对话设计','共享数据与个人状态'])
  const multi=await rpc('optimize',{request:{...auto,draft:'优化列表查询，补充性能测试',provider:'grill-fixture',model:'deepseek-flash',preferFlash:false,length:'standard',effort:'fast'}})
  assert.equal(multi.model,'deepseek-flash')
  assert.match(multi.text,/1\. 优化列表查询。\n2\. 补充性能测试。/)
  console.log('DSH Web: generic P38/P39 and numbered model items OK')
  const personal=(action,extra={})=>rpc('personal',{request:{action,...extra}})
  let state=await personal('scan',{sources:['codex']})
  for(let i=0;state.running && i<50;i++){
    await new Promise(resolve=>setTimeout(resolve,50))
    state=await personal('status')
  }
  assert.equal(state.entries?.[0]?.phrase,'我希望',JSON.stringify(state))
  assert.equal(state.active,0)
  state=await personal('scan',{sources:['codex'],refinement:{provider:'grill-fixture',model:'deepseek-flash'}})
  for(let i=0;state.running && i<50;i++){
    await new Promise(resolve=>setTimeout(resolve,50))
    state=await personal('status')
  }
  assert.equal(state.analysis?.effort,'max',state.problem)
  assert.equal(state.entries[0].id,'P02')
  assert.equal(state.entries[0].basis,'confirmed')
  assert.equal(state.active,0)
  console.log('DSH Web: max history effort and aggregate-only input OK')
  assert.equal((await personal('save',{entries:[{phrase:'我希望',id:'P07'}]})).active,1)
  assert.equal((await rpc('optimize',{request:{...auto,draft:'我希望有一个导出入口'}})).id,'P07')
  const transfer=await personal('transferStatus')
  assert.equal(transfer.keyFile,join(home,'grill-pair-v1.key'))
  assert.equal(transfer.folder,'')
  const salt=randomBytes(16),iv=randomBytes(12)
  const enc=createCipheriv('aes-256-gcm',pbkdf2Sync(randomBytes(24),salt,600000,32,'sha256'),iv)
  enc.setAAD(Buffer.from('DSH-GRILL-2.'))
  const entries=[{phrase:'我希望',id:'P07',count:1}]
  const portable='DSH-GRILL-2.'+Buffer.concat([salt,iv,enc.update(JSON.stringify(entries)),enc.final(),enc.getAuthTag()]).toString('base64')
  const exported=await personal('passwordExport',{body:portable})
  assert.equal(readFileSync(exported.file,'utf8'),portable)
  assert.equal((await personal('transferStatus')).paired,false)
  const reviewed=await personal('passwordPreview',{entries})
  assert.ok(reviewed.preview&&reviewed.importId)
  assert.equal((await personal('save',{entries,importId:reviewed.importId})).active,1)
  console.log('DSH Web: password package storage and preview without key OK')
  const backup=await personal('export')
  const body=readFileSync(backup.file,'utf8')
  assert.ok(body.startsWith('DSH-GRILL-1.')&&!body.includes('我希望'))
  const pendingImport=await personal('import',{body})
  assert.ok(pendingImport.importId && pendingImport.preview)
  assert.equal((await personal('save',{entries:pendingImport.entries,importId:pendingImport.importId})).active,1)
  const folder=join(home,'isolated-exchange')
  mkdirSync(folder)
  assert.ok((await personal('connect',{folder})).folder)
  const comparison=await personal('compare')
  assert.ok((await personal('push',{revision:comparison.revision})).pushed)
  assert.ok((await personal('compare')).same)
  assert.equal((await personal('disconnect')).folder,'')
  console.log('DSH Web: isolated encrypted export, import and sync OK')
  assert.equal((await personal('clear')).active,0)
  console.log('DSH Web: local dictionary preview, save, route and clear OK')
  const interview={...auto,draft:'我想做一个订单管理页面，先澄清需求',preferFlash:true,effort:'fast',length:'standard',provider:'grill-fixture',model:'session-model'}
  const started=performance.now()
  const reply=await rpc('optimize',{request:interview})
  assert.equal(reply.id,'P02',JSON.stringify(reply).slice(0,150))
  assert.match(reply.text,/\n\/grill-with-docs\n/)
  assert.equal(reply.model,undefined)
  console.log('P02',reply.reason,'RPC ms',Math.round(performance.now()-started))
  const pending=await rpc('optimize',{request:auto})
  assert.equal(pending.id,'P27',JSON.stringify(pending).slice(0,220))
  assert.equal(pending.scope,'back')
  assert.match(pending.status,/sample-change · 1\/2/)
  writeFileSync(join(dir,'tasks.md'),'- [x] 1.1 需求\n- [x] 2.1 后端加查询接口')
  const completed=await rpc('optimize',{request:auto})
  assert.equal(completed.id,'P33')
  for (const [effort,expected] of [['fast','off'],['low','low'],['high','high'],['max','max']]) {
    const settings={...auto,draft:'这个接口太慢了',provider:'grill-fixture',model:'session-model',
      preferFlash:true,length:'standard',effort}
    const optimized=await rpc('optimize',{request:settings})
    assert.equal(optimized.model,'deepseek-flash',JSON.stringify(optimized).slice(0,120))
    assert.equal(optimized.effort,expected)
    assert.ok(optimized.text.includes('fixture-effort-'+expected))
  }
  console.log('DSH Web: Flash preference and all four reasoning controls OK')
  console.log('DSH Web: catalog / optimize / invalid / session / OpenSpec progress OK')
} finally {
  clearTimeout(deadline)
  if(child.exitCode===null && child.signalCode===null) {
    const done=once(child,'exit')
    child.kill()
    await done
  }
}
