import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,readFile,rm,realpath} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {zstdCompressSync} from 'node:zlib'
import {dictionary,scan} from '../personal.js'
import {plan} from '../routing.js'
import {createService,generate} from '../index.js'

const base={stage:'auto',scope:'auto',preferFlash:true,effort:'fast',model:'model',provider:'provider',length:'standard'}
const owner={peer:{principal:{kind:'owner'}}}
const signal=new AbortController().signal
test('只关联紧邻的已完成答复，跨文件、工具、连续用户消息不串联',async t=>{
  const {roots}=await setup(t)
  const a={type:'assistant/message',data:{message:{content:[{type:'text',text:'建议先做对照，内部细节'}]}}}
  const u={type:'user/message',data:{source:{kind:'user'},content:[{type:'text',text:'按你的建议实现'}]}}
  const log=[{type:'session'},a,u,u,{...a,data:{...a.data,interrupted:true}},u,a]
  await writeFile(join(roots.dsh,'session.jsonl'),log.map(v=>JSON.stringify(v)).join('\n'))
  const ca={type:'response_item',payload:{role:'assistant',type:'message',phase:'final_answer',content:[{type:'output_text',text:'已经测试通过'}]}}
  const cu={type:'response_item',payload:{role:'user',type:'message',content:[{type:'input_text',text:'按你的建议实现'}]}}
  const codex=[{type:'session_meta',payload:{source:'cli'}},cu,ca,cu]
  await writeFile(join(roots.codex,'rollout-more.jsonl'),codex.map(v=>JSON.stringify(v)).join('\n'))
  const entries=await scan(['dsh','codex'],{},signal,roots)
  assert.deepEqual(entries.find(e=>e.phrase==='按你的建议'),{phrase:'按你的建议',id:'P42',count:5,after:{plan:1,delivery:1}})
  assert.doesNotMatch(JSON.stringify(entries),/内部细节/)
})
async function setup(t) {
  const dir=await realpath(await mkdtemp(join(tmpdir(),'personal-')))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const roots={codex:join(dir,'codex'),dsh:join(dir,'dsh')}
  for(const root of Object.values(roots)) await mkdir(root)
  const lines=rows=>rows.map(row=>JSON.stringify(row)).join('\n')+'\n'
  const header={type:'session_meta',payload:{source:'vscode'}}
  const user={type:'response_item',payload:{role:'user',type:'message',content:[{type:'input_text',text:'我希望独有内容'}]}}
  const codex=[header,user,{...user,payload:{...user.payload,role:'assistant'}},{...user,payload:{...user.payload,content:[{type:'input_text',text:'<environment_context>我希望'}]}}]
  await writeFile(join(roots.codex,'rollout-example.jsonl.zst'),zstdCompressSync(lines(codex)))
  await writeFile(join(roots.codex,'rollout-child.jsonl'),lines([{...header,payload:{...header.payload,parent_thread_id:'parent'}},user]))
  const dsh=kind=>({type:'user/message',data:{source:{kind},content:[{type:'text',text:'调研一下示范'}]}})
  await writeFile(join(roots.dsh,'session.v4.jsonl.zstd'),zstdCompressSync(lines([{type:'session'},dsh('user'),dsh('tool')])))
  return {dir,roots,host:{profileContext:{dir},invocation:owner}}
}
test('只读选定来源的主会话短消息，不包含工具、助手、子线程或正文',async t=>{
  const {roots}=await setup(t)
  const p={}
  assert.deepEqual(await scan(['dsh'],p,signal,roots),[{phrase:'调研一下',count:1,id:'P03'}])
  assert.equal(p.codex,undefined)
  const q={}
  assert.deepEqual(await scan(['codex'],q,signal,roots),[{phrase:'我希望',count:1,id:'P02'}])
  assert.equal(q.codex.excluded,1)
  assert.equal(q.codex.skipped,0)
})
test('仅所有者可以分析、编辑、保存或清除，纠正后持久化且不发模型',async t=>{
  const {host,dir,roots}=await setup(t)
  const d=dictionary(host,signal,roots)
  for(const action of ['scan','clear','status','save','cancel']) assert.equal((await d.request({}, {action})).error,'owner')
  const request=(action,extra={})=>d.request(owner,{action,...extra})
  assert.equal((await request('scan',{sources:['../other']})).error,'invalid')
  let data=await request('scan',{sources:['codex']})
  while(data.running){await new Promise(r=>setTimeout(r,10));data=await request('status')}
  assert.equal(data.preview,true)
  assert.deepEqual(await d.lookup(owner),[])
  for(const [phrase,id] of [['我希望','P35'],['我希望','P27'],['独有内容','P01']])
    assert.equal((await request('save',{entries:[{phrase,id}]})).error,'invalid')
  const after=await request('save',{entries:[{phrase:'我希望',id:'P07',secret:'独有内容'}]})
  assert.equal(after.active,1)
  assert.doesNotMatch(await readFile(join(dir,'grill-personal-v1.json'),'utf8'),/独有内容|secret/)
  assert.deepEqual(await d.lookup({}),[])
  const {service}=createService({},3000,host)
  const answer=await service.optimize({...base,draft:'我希望有一个新入口'})
  assert.equal(answer.id,'P07')
  assert.equal(answer.model,undefined)
  assert.equal((await service.personal({action:'clear'})).active,0)
  await assert.rejects(readFile(join(dir,'grill-personal-v1.json')),{code:'ENOENT'})
})
test('停止分析不生成可保存的预览',async t=>{
  const {host,roots}=await setup(t)
  const d=dictionary(host,signal,roots)
  await d.request(owner,{action:'scan',sources:['codex','dsh']})
  let data=await d.request(owner,{action:'cancel'})
  while(data.running){await new Promise(r=>setTimeout(r,10));data=await d.request(owner,{action:'status'})}
  assert.equal(data.active,0)
  assert.equal(data.preview,false)
})
const examples={
  P01:['梳理现有功能','帮我梳理一下当前系统功能','盘点商品功能'],
  P02:['梳理需求','梳理功能','帮我捋一捋订单需求','功能梳理','我想做一个新的产品'],
  P03:['方案调研','调研一下','先调研支付方案再实现','对比几种存储方案','可否实现批量导入','能不能支持多个账户'],
  P07:['出个方案'],P09:['这个方案怎么样'],P24:['有点慢','比预期慢了不少'],
  P27:['好的，按照你的建议实现','按这个方案开发，测试通过后再发布'],
  P33:['你是否测试过','验证过吗'],P34:['我发现一个问题','为什么没有生效'],
  P42:['还有一个问题','另外还有一点','继续，不要归档']
}
for(const [id,drafts] of Object.entries(examples)) test('口语识别 '+id,()=>{
  for(const draft of drafts) assert.equal(plan({...base,draft}).choices[0].id,id,draft)
})
test('多阶段任务不跳过实施和验证，保留禁止项、手动选择和上下文',async()=>{
  const draft='按照你的建议实现，测试通过后让后再发布'
  const r=await generate({},{...base,draft},signal)
  assert.equal(r.id,'P27')
  assert.match(r.text,/P33 验收 → P35 发布/)
  assert.equal(plan({...base,draft:draft.replace('再发布','不要发布')}).choices[0].sequence,undefined)
  assert.equal(plan({...base,draft,template:'P01'}).choices[0].id,'P01')
  const ctx={history:[{text:'梳理项目结构',user:true}]}
  assert.equal(plan({...base,draft:'梳理功能'},ctx).choices[0].id,'P01')
  assert.equal(plan({...base,draft:'好的'},ctx).choices.length,2)
  assert.equal((await createService({}).service.optimize({...base,draft:'算了，不用了'})).error,'cancelled')
})

function analysisModel(efforts,answer='["P09"]') {
  const calls=[]
  const llm={
    listProviders:()=>[{id:'demo'}],listModels:()=>[{id:'flash'}],
    prepareCall:async(config,signal,configure)=>{
      const next=configure(config,{reasoning:{efforts:efforts.map(id=>({id}))}})
      return {config:next,async *stream(options){
        calls.push(options)
        yield {type:'block-end',block:{type:'reasoning',text:'skip'}}
        yield {type:'block-end',block:{type:'text',text:answer}}
        yield {type:'finish',reason:{kind:'stop'}}
      }}
    }
  }
  return {calls,llm}
}
const online={action:'scan',sources:['codex'],refinement:{provider:'demo',model:'flash'},effort:'off'}
async function finishScan(d,request=online){
  let data=await d.request(owner,request)
  for(let i=0;data.running&&i<100;i++){
    await new Promise(r=>setTimeout(r,5))
    data=await d.request(owner,{action:'status'})
  }
  assert.equal(data.running,false)
  return data
}
test('历史提炼使用模型最高档，不发送会话原文、文件名或来源，不影响已保存纠正',async t=>{
  const {host,roots}=await setup(t)
  const {llm,calls}=analysisModel(['low','max','off','high'])
  const d=dictionary(host,signal,roots,undefined,llm)
  assert.equal((await d.request({},online)).error,'owner')
  assert.equal((await d.request(owner,{...online,refinement:{}})).error,'invalid')
  const data=await finishScan(d)
  assert.equal(data.analysis.effort,'max')
  assert.equal(data.entries[0].id,'P02')
  assert.equal(data.entries[0].basis,'default')
  assert.equal(data.active,0)
  assert.equal(calls.length,1)
  assert.equal(calls[0].reasoningEffort,'max')
  assert.deepEqual(JSON.parse(calls[0].messages[0].content[0].text),[{phrase:'我希望',count:1,signals:{}}])
  assert.doesNotMatch(JSON.stringify(calls),/独有内容|rollout-|codex|secret/)
  await d.request(owner,{action:'save',entries:[{phrase:'我希望',id:'P07'}]})
  const kept=(await finishScan(d)).entries[0]
  assert.equal(kept.id,'P07')
  assert.equal(kept.basis,'saved')
  assert.equal((await d.lookup(owner))[0].id,'P07')
})
test('强共现允许建议，续接不被后续验收条件覆盖，相同票数不改分类',async t=>{
  const {host,roots}=await setup(t)
  const rows=[{type:'session_meta',payload:{source:'cli'}}]
  for(const phrase of ['我需要','按照你的建议','我感觉']){
    for(let i=0;i<4;i++) rows.push({type:'response_item',payload:{type:'message',role:'user',content:[
      {type:'input_text',text:phrase+(phrase==='我需要'?'设计页面':phrase==='我感觉'?'设计和测试':'测试通过后发布')}
    ]}})
  }
  await writeFile(join(roots.codex,'rollout-example.jsonl.zst'),zstdCompressSync(rows.map(s=>JSON.stringify(s)).join('\n')))
  const {llm}=analysisModel(['max'],'["P07","P33","P07"]')
  const data=await finishScan(dictionary(host,signal,roots,undefined,llm))
  assert.deepEqual(data.entries.map(e=>[e.id,e.basis]),[['P07','suggested'],['P42','default'],['P42','default']])
})
test('无 max 时选最高可用档，禁用思考、越权建议和缺项均不会静默保存',async t=>{
  const {host,roots}=await setup(t)
  for(const [efforts,answer,expected] of [
    [['high','off','low'],'["P03"]','high'],[['medium','xhigh','high'],'[null]','xhigh'],
    [['off'],'[]','effort'],[['max'],'["P35"]','response'],[['max'],'[]','response'],[['max'],'bad','response']
  ]){
    const {llm,calls}=analysisModel(efforts,answer)
    const data=await finishScan(dictionary(host,signal,roots,undefined,llm))
    assert.equal(data.analysis?.effort||data.problem,expected)
    assert.equal(data.preview,!data.problem)
    assert.equal(data.active,0)
    assert.equal(calls.length,expected==='effort'?0:1)
  }
})
test('历史提炼可中止等待，未返回的供应商不能覆盖词典',async t=>{
  const {host,roots}=await setup(t)
  const {llm}=analysisModel(['max'])
  let started
  const pending=new Promise(resolve=>{started=resolve})
  llm.prepareCall=async()=>{started();return new Promise(()=>{})}
  const d=dictionary(host,signal,roots,undefined,llm)
  await d.request(owner,online)
  await pending
  const data=await finishScan(d,{action:'cancel'})
  assert.equal(data.problem,'stopped')
  assert.equal(data.preview,false)
})
