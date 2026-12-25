import test from 'node:test'
import assert from 'node:assert/strict'
import {createService,generate,needsOriginal} from '../index.js'
import {plan} from '../routing.js'
import {cases} from '../benchmark/cases.mjs'

const req={draft:'这个接口查询太慢了',provider:'demo',model:'chat',stage:'auto',scope:'auto',
  length:'standard',effort:'fast',preferFlash:true}
const local={...req,provider:'',model:''}
const signal=new AbortController().signal
test('快速访谈优先于接口设计，保留原文且不等待优化模型',async()=>{
  const {service}=createService({})
  for (const length of ['short','standard','detailed']) {
    const draft='先澄清需求，再设计订单接口'
    const r=await service.optimize({...req,draft,length})
    assert.equal(r.id,'P02')
    assert.match(r.text,/1\. 先澄清需求\n2\. 再设计订单接口/)
    assert.match(r.text,/\n\/grill-openspec\n/)
    assert.equal(r.model,undefined)
  }
})
test('只读、否定、手动覆盖和故障报告不附加访谈指令',async()=>{
  const {service}=createService({})
  for (const [draft,template] of [['只读澄清需求'],['不要调用 grill-with-docs，直接修复'],['没有自动调用 grill-with-docs'],['先澄清需求','P24']]) {
    const result=await service.optimize({...local,draft,template})
    for (const r of result.choices || [result]) assert.doesNotMatch(r.text,/\n\/grill-/)
  }
})
test('已安装且允许调用两个依赖时才选择原生访谈技能',async()=>{
  const entries=['grill-with-docs','grilling','domain-modeling'].map(name=>({name,invocation:{userInvocable:true,modelInvocable:name!=='grill-with-docs'}}))
  const host={invocation:{peer:{principal:{kind:'owner'}}},workspaceRegistry:{list:()=>[{sessionIds:['s'],path:'/sample'}]},skills:{list:()=>entries}}
  const {service}=createService({},90000,host)
  const ask=()=>service.optimize({...req,draft:'需求访谈',sessionId:'s',template:'P02'})
  assert.match((await ask()).text,/\n\/grill-with-docs\n/)
  entries.pop()
  assert.match((await ask()).text,/\n\/grill-openspec\n/)
})
function fake(efforts=['off','low','high','max'],brief='优化接口查询耗时，先做基线对比。') {
  const calls=[]
  return {calls,listProviders:()=>[{id:'demo'}],
    listModels:()=>[{id:'chat'},{id:'deepseek-v4.1-flash'}],
    prepareCall:async({provider,model,...base},_,configure)=>{
      const controls=configure(base,{reasoning:{efforts:efforts.map(id=>({id}))}})
      return {config:{provider,model,...controls},async *stream(opts) {
        calls.push(opts)
        yield {type:'block-end',block:{type:'text',text:JSON.stringify({id:'P24',scope:'back',confidence:'high',brief})}}
        yield {type:'finish',reason:{kind:'stop'}}
      }}
    }
  }
}
test('同供应商优先 Flash，调用与主会话配置独立',async()=>{
  const llm=fake()
  const frozen=Object.freeze({...req})
  const result=await generate(llm,frozen,signal)
  assert.equal(result.effort,'off')
  assert.equal(result.model,'deepseek-v4.1-flash')
  assert.equal(llm.calls.length,1)
  assert.equal(llm.calls[0].reasoningEffort,'off')
  assert.equal(frozen.model,'chat')
  assert.equal((await generate(llm,{...req,preferFlash:false},signal)).model,'chat')
  llm.listModels=()=>[{id:'chat'}]
  assert.equal((await generate(llm,req,signal)).model,'chat')
})
test('快速、自适应和手动档遵循实际模型能力',async()=>{
  for (const [effort,available,wanted] of [
    ['fast',['none','low'],'none'],['fast',['low'],'low'],['fast',[],'default'],
    ['default',['off','low'],'default'],['off',['none'],'none'],['low',['low'],'low'],
    ['high',['high'],'high'],['max',['max'],'max'],['adaptive',['off','low'],'off']
  ]) assert.equal((await generate(fake(available),{...req,effort},signal)).effort,wanted)
  assert.equal((await generate(fake(),{...req,effort:'adaptive',draft:'分布式订单服务性能诊断'},signal)).effort,'low')
  const limited=fake(['off'])
  assert.equal((await generate(limited,{...req,effort:'max'},signal)).error,'effort')
  assert.equal(limited.calls.length,0)
})
test('不合法档位和长度在调用前拒绝',async()=>{
  for(const bad of [{effort:'medium'},{length:'tiny'},{preferFlash:'false'}])
    assert.equal((await generate({},{...req,...bad},signal)).error,'invalid')
})
test('三种长度逐级增加，保留范围与安全边界',async()=>{
  const results=[]
  for(const length of ['short','standard','detailed']){
    const r=await generate({},{...local,length},signal)
    assert.ok(r.text.includes(req.draft)&&r.text.includes('后端')&&r.text.includes('P24'))
    results.push(r.text.length)
    const ro=await generate({},{...local,length,template:'P27',draft:'仅检查，不改代码'},signal)
    assert.match(ro.text,/禁止写文件/)
    assert.doesNotMatch(ro.text,/本轮只完成指定/)
  }
  assert.ok(results[0]<results[1] && results[1]<results[2])
})
test('不确定的续接仅显示本地候选，不计费',async()=>{
  const r=await generate({},{...req,draft:'继续'},signal)
  assert.equal(r.choices[0].id,'P42')
})
test('超时只提供本地候选，手动取消不显示候选',async()=>{
  const llm=fake()
  llm.listModels=()=>new Promise(()=>{})
  const {service}=createService(llm,25)
  const hold=setTimeout(()=>{},1500)
  try {
    const r=await service.optimize(req)
    assert.equal(r.fallback,'timeout')
    assert.equal(r.text,undefined)
    assert.ok(r.choices[0].text.includes(req.draft))
    const cancel=new AbortController()
    const run=service.optimize(req,cancel.signal)
    cancel.abort()
    assert.deepEqual(await run,{error:'timeout'})
  } finally {clearTimeout(hold)}
})
test('避免补造 HTTP 方法，保护原文中的关键限制与标识符',async()=>{
  assert.equal(needsOriginal('检查 /orders','检查 GET /orders'),true)
  assert.equal(needsOriginal('不能修改 API','修改 API'),true)
  assert.equal(needsOriginal('保留 requestId','保留标识'),true)
  assert.equal(needsOriginal('保留旧接口兼容性','检查接口'),true)
  assert.equal(needsOriginal('读取 GET /orders','分析 GET /orders 的性能'),false)
  const r=await generate(fake(undefined,'优化 GET /orders'),{...req,draft:'优化 /orders 接口性能'},signal)
  assert.doesNotMatch(r.text,/GET \/orders/)
  assert.match(r.reason,/保留原文/)
})
test('实测样本的本地规则回归，含带变更名的评审、修订及幂等键',()=>{
  for (const c of cases) assert.equal(plan({...req,draft:c.draft}).choices[0].id,c.id,c.draft)
})
