import test from 'node:test'
import assert from 'node:assert/strict'
import { createService, apply } from '../index.js'
import { compose } from '../prompt.js'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const req = {draft:'新增订单过滤\n不修改订单接口',stage:'grill',scope:'full',provider:'demo',model:'mini'}
function fake(finish='stop', answer='请为订单页增加筛选能力') {
  const calls = []
  return {
    calls,
    listProviders: () => [{id:'demo', name:'Demo'}],
    listModels: async () => [{id:'mini', name:'Mini'},{id:'image',inputModalities:['image']}],
    async prepareCall(config) {
      calls.push(config)
      return {config,async *stream(options) {
        calls.push(options)
        yield {type:'reasoning-delta',text:'PRIVATE'}
        yield {type:'block-end',block:{type:'reasoning',text:'PRIVATE'}}
        yield {type:'text-delta',text:answer}
        yield {type:'block-end',block:{type:'text',text:answer}}
        if (finish) yield {type:'finish',reason:{kind:finish}}
      }}
    }
  }
}
test('模型目录仅暴露可用文本路由',async()=>{
  const {service} = createService(fake())
  assert.deepEqual(await service.catalog(),{models:[{provider:'demo',model:'mini',label:'Demo · Mini'}]})
})
test('只传输正文，不附带上下文或工具，不拼接推理内容',async()=>{
  const llm = fake()
  const {text} = await createService(llm).service.optimize({...req,history:'sensitive'})
  assert.deepEqual(llm.calls[0],{provider:'demo',model:'mini',maxTokens:4096})
  assert.deepEqual(llm.calls[1].messages,[{role:'user',content:[{type:'text',text:req.draft}]}])
  assert.equal(llm.calls[1].tools,undefined)
  assert.doesNotMatch(text,/PRIVATE/)
  assert.equal(text.split('请为订单页').length,2)
  for (const term of ['决策树','ADR','OpenSpec','GIVEN','全栈']) assert.ok(text.includes(term))
})
test('本地模板保留原文，零模型请求',async()=>{
  const {text} = await createService({}).service.optimize({...req,provider:'',model:''})
  assert.ok(text.includes(req.draft))
})
test('未知模型不得切换或调用',async()=>{
  const llm = fake()
  for (const model of ['','gone','image']) assert.deepEqual(await createService(llm).service.optimize({...req,model}),{error:'model'})
  assert.equal(llm.calls.length,0)
})
test('非法输入在请求前拒绝',async()=>{
  const {service} = createService({})
  for (const p of [{draft:''},{draft:'  '},{draft:'/goal x'},{draft:'内容\n> 引用'},{draft:'x'.repeat(12001)},{scope:'__proto__'},{stage:'constructor'},{draft:[]}]){
    assert.deepEqual(await service.optimize({...req,...p}),{error:'invalid'})
  }
})
test('拒绝截断、异常终止、空回答及命令',async()=>{
  for (const args of [['max-tokens'],['aborted'],[null],['stop',' '],['stop','/cmd']]) {
    assert.deepEqual(await createService(fake(...args)).service.optimize(req),{error:'incomplete'})
  }
})
test('供应商失败不泄露原始异常',async()=>{
  const llm=fake()
  llm.prepareCall=()=>{throw new Error('private token')}
  assert.deepEqual(await createService(llm).service.optimize(req),{error:'failed'})
})
test('取消中止调用，卸载释放在途请求，限制并发',async()=>{
  const llm=fake()
  llm.listModels=()=>new Promise(()=>{})
  const {service,dispose}=createService(llm)
  const c=new AbortController()
  const results=Array.from({length:4},()=>service.optimize(req,c.signal))
  assert.deepEqual(await service.optimize(req),{error:'busy'})
  c.abort()
  assert.ok((await Promise.all(results)).every(r=>r.error==='timeout'))
  const last=service.optimize(req)
  dispose()
  assert.deepEqual(await last,{error:'timeout'})
})
test('不响应取消的适配器仍受截止时间约束',async()=>{
  const llm=fake()
  llm.listModels=()=>new Promise(()=>{})
  const hold=setTimeout(()=>{},1000)
  try {assert.deepEqual(await createService(llm,10).service.optimize(req),{error:'timeout'})}
  finally {clearTimeout(hold)}
})
for (const [stage,term] of Object.entries({grill:'术语',propose:'delta specs',apply:'已批准',verify:'禁止修改',fix:'复现'})) {
  test(stage+' 覆盖前端、后端、全栈',()=>{
    for(const [scope,label] of Object.entries({front:'前端',back:'后端',full:'全栈'})){
      const text=compose({...req,stage,scope})
      assert.ok(text.includes(term) && text.includes(label+'｜') && text.includes(req.draft))
    }
  })
}
test('Host 注册可手动使用的技能及对应 RPC',()=>{
  let skill,api
  const ctx={effect(){},provide(){},typert:{register(v){api=v}},inject(keys,fn){fn({skills:{register(s){skill=s}},effect(){}})}}
  apply(ctx)
  assert.equal(skill.name,'grill-openspec')
  assert.ok(skill.content.startsWith('# ') && skill.content.includes('ADR'))
  assert.deepEqual(api.invocations.map(v=>v.namespace+'/'+v.method),['grillSpec/catalog','grillSpec/optimize'])
})
test('客户端注册带 id 的会话工具栏，透传模型和 abort signal',async()=>{
  let loader,slot
  vm.runInNewContext(readFileSync(new URL('../client.js',import.meta.url),'utf8'),{window:{__ModuleLoader__:{load(def){loader=def}}}})
  const calls=[]
  const plugin=loader.factory(()=>({}))
  plugin.apply({
    slots:{inject:(n,fn)=>fn(),register:s=>{slot=s}},
    modelDirectories:{directoryFor:id=>({store:{getSnapshot:()=>({current:id})}})},
    connection:{rpc:{call(...args){calls.push(args);return {ok:true,value:42}}}}
  })
  assert.equal(slot.name,'conversation.input.right')
  assert.ok(slot.id)
  const {sessionModel,rpc}=slot.inject('session-A')
  assert.equal(sessionModel(),'session-A')
  const signal=new AbortController().signal
  assert.equal(await rpc('optimize',{request:req},signal),42)
  assert.equal(calls[0][1],'grillSpec/optimize')
  assert.equal(calls[0][3],signal)
})
