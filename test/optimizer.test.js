import test from 'node:test'
import assert from 'node:assert/strict'
import { createService, apply, generate } from '../index.js'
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
  const catalog=await service.catalog()
  assert.deepEqual(catalog.models,[{provider:'demo',model:'mini',label:'Demo · Mini'}])
  assert.equal(catalog.templates.length,44)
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
  assert.deepEqual(api.invocations.map(v=>v.namespace+'/'+v.method),['grillSpec/catalog','grillSpec/optimize','grillSpec/updates','grillSpec/personal','grillSpec/predict'])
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
  assert.equal(slot.inject('session-A').sessionId,'session-A')
  const {sessionModel,rpc}=slot.inject('session-A')
  assert.equal(sessionModel(),'session-A')
  const signal=new AbortController().signal
  assert.equal(await rpc('optimize',{request:req},signal),42)
  assert.equal(calls[0][1],'grillSpec/optimize')
  assert.equal(calls[0][3],signal)
})
const auto={...req,draft:'这个操作的等待时间让客户很不满意',stage:'auto',scope:'auto'}
const envelope={id:'P24',scope:'back',confidence:'high',brief:'分析等待耗时'}
const run=(answer,request=auto)=>generate(fake('stop',answer),request,new AbortController().signal)
test('Auto 一次模型调用完成改写和语义识别，低把握先选方向',async()=>{
  const llm=fake('stop',JSON.stringify(envelope))
  const result=await generate(llm,auto,new AbortController().signal)
  assert.equal(llm.calls.length,2)
  assert.match(result.text,/P24 性能与缓存/)
  assert.match(result.text,/分析等待耗时/)
  assert.equal(result.scope,'back')
  const low=await run(JSON.stringify({...envelope,confidence:'low'}))
  assert.equal(low.text,undefined)
  assert.ok(low.choices.length>1)
  assert.equal((await run(JSON.stringify(envelope),{...auto,scope:'front'})).scope,'front')
})
test('模型在一次优化中拆出隐含的独立事项，插件统一编号',async()=>{
  const request={...auto,draft:'首页要能搜索也要可以导出结果',length:'short'}
  const llm=fake('stop',JSON.stringify({...envelope,id:'P11',items:['首页增加搜索入口','支持导出搜索结果']}))
  const result=await generate(llm,request,new AbortController().signal)
  assert.match(result.text,/1\. 首页增加搜索入口\n2\. 支持导出搜索结果/)
  assert.equal(llm.calls.length,2)
  assert.match(llm.calls[1].system,/items 字符串数组/)
})
test('原文有编号或限制时，模型漏项或移动约束会回退完整清单',async()=>{
  const request={...auto,draft:'还有\n1.更新 Web 登录页，不改 API\n2。修复导出失败',length:'standard'}
  for(const items of [['仅更新 Web 登录页'],['更新 Web 登录页','修复导出失败，不改 API']]){
    const r=await run(JSON.stringify({...envelope,items,brief:'仅更新 Web 登录页'}),request)
    assert.match(r.text,/1\. 更新 Web 登录页，不改 API\n2\. 修复导出失败/)
  }
})
test('本地口语、换行、列表与单一任务的边界',async()=>{
  const render=async draft=>(await generate({},{...auto,draft,template:'P11',model:'',provider:'',length:'standard'},new AbortController().signal)).text
  assert.match(await render('调整首页，还有导出失败，让后补上测试'),/1\. 调整首页\n2\. 还有导出失败\n3\. 然后补上测试/)
  assert.match(await render('修复登录\n优化界面\n补充测试'),/1\. 修复登录\n2\. 优化界面\n3\. 补充测试/)
  assert.match(await render('一是增加导出，二是调整布局'),/1\. 增加导出\n2\. 调整布局/)
  assert.match(await render('- 增加导出\n- 调整布局'),/1\. 增加导出\n2\. 调整布局/)
  for(const draft of ['把版本从 1.2.0 升到 1.3.0','优化首页，不改接口','禁止删除，修改数据','按钮改为“保存，然后退出”']){
    const result=await render(draft)
    assert.ok(result.includes(draft))
    assert.doesNotMatch(result,/^1\. /m)
  }
})
test('模型看不到会话或项目原文，不能替换已确定的进度和只读边界',async()=>{
  const llm=fake('stop',JSON.stringify(envelope))
  const ctx={history:[{text:'private-session secret-change',user:true}],
    changes:[{id:'secret-change',total:4,done:1,next:'2.1 unique-project-data 后端实现'}]}
  const result=await generate(llm,{...auto,draft:'继续开发'},new AbortController().signal,ctx)
  assert.equal(result.id,'P27')
  assert.match(result.text,/secret-change/)
  assert.match(llm.calls[1].system,/1\/4/)
  assert.doesNotMatch(JSON.stringify(llm.calls),/private-session|secret-change|unique-project-data/)
  const safe=await run(JSON.stringify(envelope),{...auto,draft:'只读审查代码'})
  assert.equal(safe.id,'P31')
  assert.match(safe.text,/禁止写文件/)
})
test('模型返回非法分类、突然要求部署、破损 JSON 和纯文本的降级行为',async()=>{
  const request={...auto,draft:'设计订单 API'}
  for (const id of ['P99','__proto__','P35','P36','P27']) {
    assert.equal((await run(JSON.stringify({...envelope,id}),request)).id,'P18')
  }
  assert.equal((await run('普通正文',request)).id,'P18')
  assert.equal((await run('{"id":"P24"',request)).error,'incomplete')
  assert.equal((await run('{"brief":"/goal"}',request)).error,'incomplete')
})
test('默认和从 1.0 升级都启用 Auto，保留模型及用户新设置',()=>{
  function prefs(storage) {
    let loader,entry,first
    const localStorage={getItem:k=>JSON.stringify(storage[k.slice(-1)]??null)}
    vm.runInNewContext(readFileSync(new URL('../client.js',import.meta.url),'utf8'),
      {window:{__ModuleLoader__:{load(v){loader=v}}},localStorage})
    const plugin=loader.factory(()=>({
      createElement:(tag,props)=>typeof tag==='function'?tag(props):null,
      useState(initial){const v=typeof initial==='function'?initial():initial;first??=v;return [v,()=>{}]},
      useRef:()=>({}),useLayoutEffect(){}
    }))
    plugin.apply({slots:{inject:(slot,fn)=>fn(),register:(slot,component)=>{entry=component}}})
    entry({useInput:()=>({draft:''})})
    return JSON.parse(JSON.stringify(first))
  }
  const base={stage:'auto',scope:'auto',context:true,prediction:'local',trigger:'tab',predictionLength:'standard',dailyLimit:0,route:'flash',template:'',effort:'fast',length:'standard',autoCheck:true,preview:false}
  assert.deepEqual(prefs({}),base)
  assert.deepEqual(prefs({1:{route:'local',stage:'fix',scope:'back'}}),{...base,route:'local'})
  assert.deepEqual(prefs({2:{route:'session'}}),{...base,route:'session'})
  assert.deepEqual(prefs({2:{predictionLength:'auto',dailyLimit:15}}),{...base,predictionLength:'auto',dailyLimit:15})
  assert.deepEqual(prefs({2:{predictionLength:'bad',dailyLimit:-5}}),base)
  const manual={...base,stage:'fix',template:'P30',context:false}
  assert.deepEqual(prefs({2:manual}),manual)
})

test('brief 数组与 items 经过同一检查，拒绝空项、嵌套、命令及引用',async()=>{
  const request={...auto,draft:'修复商品排序，另外补充筛选测试',length:'standard'}
  for(const key of ['brief','items']){
    const answer=await run(JSON.stringify({...envelope,[key]:['1. 修复商品排序。','2. 另外补充筛选测试。']}),request)
    assert.match(answer.text,/1\. 修复商品排序。\n2\. 另外补充筛选测试。/)
    for(const invalid of [[],[''],[{}],[['x']],['1. /command'],['x\n> 引用']])
      assert.equal((await run(JSON.stringify({...envelope,[key]:invalid}),request)).error,'incomplete')
  }
})
test('同样条数也不得换序、移动条件、遗漏同一条内的动作或捏造范围',async()=>{
  for(const [draft,items,expected] of [
    ['新增收藏，补充搜索测试',['补充搜索测试','新增收藏'],'1. 新增收藏'],
    ['整理报表，测试通过后发布并通知团队',['整理报表','发布并通知团队'],'测试通过后发布并通知团队'],
    ['新增收藏和分享，调整工具栏',['新增收藏','调整工具栏'],'新增收藏和分享'],
    ['整理报表，补充汇总',['整理报表，范围为后端','补充汇总'],'1. 整理报表\n2. 补充汇总'],
    ['验证通过后部署并通知值班人员',['验证通过后部署','通知值班人员'],'验证通过后部署并通知值班人员']
  ]){
    const r=await run(JSON.stringify({...envelope,items}),{...auto,draft,length:'standard',template:undefined})
    for(const result of r.choices||[r]){
      assert.match(result.reason,/保留/)
      assert.ok(result.text.includes(expected))
    }
  }
})
test('自动分类不改变提问、偏好、疑似故障和不执行边界',async()=>{
  for(const [draft,brief,expected] of [
    ['你是否验证了交互？还是希望简单些','请确认是否偏好简单交互','还是希望简单些'],
    ['好像未保存 而且打开很慢','修复未保存问题','好像未保存'],
    ['我说部署和归档能识别吗？','这些都归类为 P35 吗？','我说部署和归档能识别吗？'],
    ['暂不接入外部服务，只准备离线功能','创建提案并连接外部服务','暂不接入外部服务']
  ]){
    const r=await run(JSON.stringify({...envelope,brief}),{...auto,draft,length:'standard'})
    assert.ok(r.text.includes(expected))
    assert.doesNotMatch(r.text,/P35|限定后端|创建提案|仅规划获准|仅访谈|修复未保存/)
  }
})
test('编号范围属于正文，发布条件与动作绑定，自动范围不变成强制范围',async()=>{
  const draft='按建议实现模板 P02–P12，支持手动选择，测试通过后更新界面，同时发布，最后通知团队'
  const r=await generate({},{...auto,draft,length:'standard',provider:'',model:''},AbortSignal.timeout(1000))
  assert.equal(r.id,'P27')
  assert.match(r.text,/测试通过后更新界面，同时发布，最后通知团队/)
  assert.doesNotMatch(r.text,/限定前端|只完成指定的一项/)
})
