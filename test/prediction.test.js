import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {localSuggestion,predictor,predictionInput,habits} from '../prediction.js'
import {recommendedSkill} from '../index.js'
import {tendency,validCounts} from '../behavior.js'
const user=text=>({user:true,text})
const response=text=>({user:false,text})
const change={id:'orders',next:'2.1 调整入口',done:1,total:2,number:'2.1'}
const run=(u,a,changes=[])=>localSuggestion({history:[response(a),user(u)],changes})
test('访谈问题、规格草案、任务与验收阶段按上下文推进，不替用户做决定',()=>{
  assert.equal(run('梳理需求','还缺少部分验收标准').id,'P02')
  assert.equal(run('梳理功能','访谈已完成').id,'P05')
  assert.equal(run('继续开发','请你选择一个方案',[change]).key,'options')
  assert.equal(run('继续开发','测试失败',[change]).id,'P34')
  assert.equal(run('继续开发','已完成第一项',[change,{...change,id:'other'}]).key,'choose')
  const specific=run('继续开发 orders','第一项已完成',[change,{...change,id:'other'}])
  assert.equal(specific.id,'P27')
  assert.match(specific.text,/orders 的任务 2.1/)
  assert.doesNotMatch(specific.text,/调整入口/)
  assert.equal(run('继续开发','完成',[{...change,done:2}]).id,'P33')
  assert.equal(run('继续开发','完成',[{...change,next:'部署线上'}]).key,'inspect')
  assert.equal(run('只读分析，不要继续开发','完成',[change]).key,'inspect')
  assert.equal(run('取消','收到',[change]),undefined)
  assert.equal(run('谢谢','完成',[change]),undefined)
  assert.equal(run('今天吃什么','好吃的'),undefined)
  assert.equal(localSuggestion({history:[response('访谈已完成'),user('继续'),response('有一个问题'),user('梳理需求')]}).id,'P05')
  assert.equal(localSuggestion({history:[user('继续开发')],changes:[change]}),undefined)
})
const owner={peer:{principal:{kind:'owner'}}}
test('近期回复保留更多细节，长历史收缩且不切开 Unicode 代理对',()=>{
  const rows=predictionInput([response('文'.repeat(499)+'结论'+'尾'.repeat(500)),user('甲'.repeat(198)+'😊'+'乙'.repeat(200)),response('旧'.repeat(500))])
    .split('\n').map(t=>JSON.parse(t)[1])
  assert.deepEqual(rows.map(s=>s.length),[160,319,800])
  assert.ok(rows.every(s=>s.isWellFormed()))
  assert.match(rows[2],/尾$/)
})
test('同类答复的相邻行为需要多数，已扫描的重复记录不能重复计票',()=>{
  const advice=response('建议试用新版')
  const history=[advice,user('按你的建议实现'),advice]
  const entry={phrase:'按你的建议',id:'P42',count:1,after:{plan:1}}
  assert.equal(tendency(history,[entry]),undefined)
  assert.equal(tendency([...history,user('按你的建议做'),advice]),'落实具体建议')
  const entries=[{...entry,count:5,after:{plan:5}}]
  assert.equal(tendency([advice],entries),'落实具体建议')
  assert.equal(tendency([response('测试失败')],entries),undefined)
  assert.equal(tendency([advice],[...entries,{phrase:'是否测试',count:5,after:{plan:5}}]),undefined)
  const input=predictionInput([advice],undefined,habits([advice],entries))
  assert.match(input,/落实具体建议/)
  assert.doesNotMatch(input,/按你的建议|plan|after|5/)
  assert.equal(validCounts({plan:2,delivery:1},3),true)
  for(const value of [{plan:2,result:2},{other:1},{plan:-1},{plan:1.1},[],null,{}])
    assert.equal(validCounts(value,3),false)
})
test('只有空泛追问时隐藏模型建议',async()=>{
  const {predict}=setup('继续优化。')
  assert.deepEqual(await predict(owner,{sessionId:'s',mode:'flash'}),{})
})
test('不把待选方案、未完成的操作和审批当作用户已经确认',async()=>{
  const req={sessionId:'s',mode:'flash'}
  for(const answer of ['通过','A','B 吧，按这个方案实现','已审阅通过，开始下一步','选2，直接执行','按②办','我备份好了，帮我继续','认可方案一，开始做']){
    assert.deepEqual(await setup(answer).predict(owner,req),{})
  }
  assert.equal((await setup('请比较 A 方案与 B 方案各自的风险。').predict(owner,req)).source,'flash')
})
test('多变更只在目标不明的续接场景要求选择，普通对话不被拦截',()=>{
  const set=[change,{...change,id:'other'}]
  assert.equal(run('如何安装插件','操作步骤如下',set).key,'usage')
  assert.equal(run('对比一下','尚未实测',set).key,'trial')
  assert.equal(run('今天吃什么','吃饭',set),undefined)
  assert.equal(run('继续开发','刚才核对的是 orders',set).id,'P27')
  assert.equal(run('继续开发','没有明确目标',set).key,'choose')
  assert.equal(run('继续开发','继续',[change,{...change,id:'other',done:2}]).id,'P27')
  assert.equal(run('继续开发 orders 和 other','还没决定',set).key,'choose')
})
test('口语信号仅从已出现的用户意图提取，词典原文不进请求',()=>{
  const input=[response('推荐实测'),user('按你的建议优化并测试'),response('测试'),user('先测试速度')]
  const tags=habits(input,[{phrase:'按你的建议',id:'P42',count:99,private:'词典细节'}])
  assert.ok(tags.includes('重视真实测试'))
  assert.ok(tags.some(t=>t.startsWith('当前口语类别')))
  assert.deepEqual(habits([response('测试'),user('测试')]),[])
  const prompt=predictionInput(input,undefined,tags,[change,{...change,id:'private-id'}])
  assert.match(prompt,/有待办的变更数/)
  assert.doesNotMatch(prompt,/private-id|词典细节|99|调整入口/)
})
function setup(answer='优先帮我看看订单流程里还有哪些边界没定？',provider='deepseek-official'){
  const calls=[]
  const session={id:'s',seq:10,header:{cwd:'not-an-absolute-path'},readEvents:async()=>[
    {type:'user/message',data:{source:{kind:'user'},content:[{type:'text',text:'梳理需求 private-text'}]}},
    {type:'assistant/message',data:{message:{content:[{type:'text',text:'secret-answer'}]}}}
  ]}
  const host={sessions:{get:()=>session},workspaceRegistry:{list:()=>[{path:session.header.cwd,sessionIds:['s']}]}}
  const llm={listProviders:()=>[{id:provider}],listModels:()=>[{id:'deepseek-flash'}],async prepareCall(config,signal,configure){
    return {config:configure(config,{reasoning:{efforts:[{id:'off'}]}}),async *stream(opts){
      calls.push(opts)
      yield {type:'block-end',block:{type:'text',text:answer}}
      yield {type:'usage',usage:{inputTokens:120,cacheReadTokens:370,cacheWriteTokens:10,outputTokens:19}}
      yield {type:'finish',reason:{kind:'stop'}}
    }}
  }}
  return {predict:predictor(host,llm,{lookup:()=>[]},new AbortController().signal),session,calls,llm}
}
test('只有绑定会话的所有者可用，官方 Flash 按本会话原文预测，同轮至多一次',async()=>{
  const {predict,session,calls}=setup()
  const req={mode:'flash',provider:'demo',sessionId:'s'}
  assert.deepEqual(await predict({},req),{})
  assert.deepEqual(await predict(owner,{...req,sessionId:'other'}),{})
  assert.equal((await predict(owner,{...req,mode:'local'})).id,'P02')
  assert.equal(calls.length,0)
  const [a,b]=await Promise.all([predict(owner,req),predict(owner,req)])
  assert.equal(a.text,'优先帮我看看订单流程里还有哪些边界没定？')
  assert.equal(a.source,'flash')
  assert.deepEqual(a,b)
  assert.equal(calls.length,1)
  assert.equal(calls[0].provider,'deepseek-official')
  assert.equal(calls[0].maxTokens,64)
  assert.equal(calls[0].reasoningEffort,'off')
  assert.match(calls[0].messages[0].content[0].text,/private-text.*secret-answer/s)
  assert.doesNotMatch(JSON.stringify(calls),/not-an-absolute/)
  assert.deepEqual(await predict({}, {mode:'stats'}),{})
  assert.deepEqual(await predict(owner,{mode:'stats'}),{attempts:1,limit:0,reported:1,input:500,hit:370,output:19})
  session.seq++
  const c=new AbortController();c.abort()
  assert.deepEqual(await predict(owner,req,c.signal),{})
  assert.equal(calls.length,1)
  const fallback=await setup('请立即发布').predict(owner,req)
  assert.equal(fallback.source,'local')
  assert.doesNotMatch(fallback.text,/发布/)
  const prev=await session.readEvents()
  session.readEvents=async()=>[...prev,{type:'assistant/message',data:{interrupted:true}}]
  assert.deepEqual(await predict(owner,req),{})
  session.readEvents=async()=>{session.seq++;return prev}
  assert.deepEqual(await predict(owner,req),{})
  assert.equal(calls.length,1)
})
test('保持消息顺序与公共前缀，限制消息和下一任务长度，不带路径',()=>{
  const history=[response('反馈'),user('开头'+'长'.repeat(990)+'限制')]
  const initial=predictionInput(history)
  const updated=predictionInput([response('完成'),user('接下来'),...history],{...change,path:'private-path',next:'改'.repeat(999)})
  assert.ok(updated.startsWith(initial))
  const lines=updated.split('\n').map(line=>JSON.parse(line))
  assert.equal(lines[0][1].length,320)
  assert.ok(lines[0][1].endsWith('限制'))
  assert.equal(lines.at(-1).next.length,160)
  assert.doesNotMatch(updated,/private-path/)
})
test('无官方供应商、模型回复越权、无建议、超时或缺少缓存数据',async()=>{
  const req={mode:'flash',sessionId:'s'}
  const other=setup('未授权模型','demo')
  assert.equal((await other.predict(owner,req)).source,'local')
  assert.equal(other.calls.length,0)
  for(const answer of ['/run dangerous','我同意，直接上线','直接执行 git push','a\nb','<script>','我重启后试了一下，怎么办？']){
    assert.equal((await setup(answer).predict(owner,req)).source,'local')
  }
  assert.deepEqual(await setup('NONE').predict(owner,req),{})
  const hanging=setup()
  hanging.llm.prepareCall=()=>new Promise(()=>{})
  const keepAlive=setTimeout(()=>{},3500)
  try { assert.equal((await hanging.predict(owner,req)).source,'local') }
  finally { clearTimeout(keepAlive) }
  const missing=setup()
  missing.llm.prepareCall=async()=>({config:{reasoningEffort:'off'},async *stream(){
    yield {type:'usage',usage:{inputTokens:5,outputTokens:3}}
  }})
  await missing.predict(owner,req)
  assert.equal((await missing.predict(owner,{mode:'stats'})).reported,0)
})
test('默认不限次数，设置正数上限后回退本地，合并重复请求',async()=>{
  const {session,predict,calls}=setup()
  const req={mode:'flash',sessionId:'s'}
  const events=Array(8).fill({type:'metadata'}).concat(await session.readEvents())
  session.readEvents=async start=>events.slice(start)
  await predict(owner,req)
  session.seq++
  events.push({type:'metadata'})
  await predict(owner,req)
  assert.equal(calls.length,1)
  for(let i=1;i<=102;i++){
    session.seq+=2
    events.push(events[8],events[9])
    const result=await predict(owner,req)
    assert.equal(result.source,'flash')
  }
  assert.equal(calls.length,103)
  session.seq+=2
  events.push(events[8],events[9])
  assert.equal((await predict(owner,{...req,dailyLimit:103})).source,'local')
  assert.equal(calls.length,103)
  assert.equal((await predict(owner,{...req,dailyLimit:0})).source,'flash')
  assert.equal(calls.length,104)
  const rows=calls.slice(0,8).map(c=>c.messages[0].content[0].text)
  assert.deepEqual(rows.map(s=>s.split('\n').length),[2,4,6,8,10,12,6,8])
  assert.ok(rows[2].startsWith(rows[1])&&rows[7].startsWith(rows[6]))
})
test('四档预测长度传入供应商，保留长建议，拒绝非法档位和配额',async()=>{
  for(const [predictionLength,maxTokens] of Object.entries({short:40,standard:64,long:160,auto:256})){
    const {calls,predict}=setup('先帮我理清楚约束和目标。'.repeat(10))
    const req={mode:'flash',sessionId:'s',predictionLength}
    for(const dailyLimit of [-1,1.2,'20']) assert.deepEqual(await predict(owner,{...req,dailyLimit}),{})
    assert.deepEqual(await predict(owner,{...req,predictionLength:'wrong'}),{})
    assert.equal(calls.length,0)
    assert.equal((await predict(owner,req)).source,maxTokens>=160?'flash':'local')
    assert.equal(calls[0].maxTokens,maxTokens)
  }
})
test('阶段提示只查询当前会话可用技能，先给本地提示而不调用模型',async()=>{
  const {calls,predict}=setup()
  const hint=await predict(owner,{mode:'hint',sessionId:'s'})
  assert.equal(hint.stage,'需求访谈')
  assert.equal(hint.id,'P02')
  assert.equal(calls.length,0)
  const host={workspaceRegistry:{list:()=>[{sessionIds:['s'],path:'/sample'}]},skills:{list:()=>[
    {name:'openspec-apply-change',invocation:{userInvocable:true}},
    {name:'openspec-verify-change',invocation:{userInvocable:false}}
  ]}}
  const skill=(id,sessionId='s')=>recommendedSkill(id,host,owner,{sessionId},new AbortController().signal)
  assert.equal(await skill('P27'),'openspec-apply-change')
  assert.equal(await skill('P27','other'),undefined)
  assert.equal(await skill('P33'),undefined)
  assert.equal(await skill('P02'),'grill-openspec')
})
for(const trigger of ['tab','auto']) test('预测使用版本校验，关闭、输入与新回合丢弃旧结果 · '+trigger,async()=>{
  let loader,entry,pos=0,callback,settle,listener
  const state=[],writes=[],requests=[],store=new Map()
  const react={
    createElement(tag,props,...children){return typeof tag==='function'?tag(props):{tag,props,children}},
    useState(init){const i=pos++;if(!(i in state))state[i]=typeof init==='function'?init():init
      return [state[i],v=>{state[i]=v}]},
    useRef(initial){const i=pos++;return state[i]??={current:initial}},
    useLayoutEffect(fn,deps){const i=pos++;const prev=state[i]
      if(!prev||deps.some((v,j)=>v!==prev.deps[j])){prev?.cleanup?.();state[i]={deps,cleanup:fn()}}}
  }
  vm.runInNewContext(readFileSync(new URL('../client.js',import.meta.url),'utf8'),{
    window:{__ModuleLoader__:{load(v){loader=v}}},AbortController,
    localStorage:{getItem:k=>k.endsWith(':2')?JSON.stringify({prediction:'flash',trigger}):store.get(k),setItem:(k,v)=>store.set(k,v)},
    setTimeout(fn){callback=fn;return 1},clearTimeout(){callback=null}
  })
  loader.factory(()=>react).apply({slots:{inject:(s,fn)=>fn(),register:(s,c)=>{if(s.name==='conversation.input.dock') entry=c}}})
  const input={draft:'',draftRev:2,phase:'plain',occurrences:[]}
  const session={running:false,sessionId:'s'}
  const shortcuts={observeFixedInput(fn){listener=fn;return ()=>{listener=null}}}
  const render=()=>{pos=0;return entry({session,input,sessionId:'s',shortcuts,inputActions:{insertText(text,span){writes.push([text,{...span}]);return true}},
    rpc:(method,args,signal)=>{requests.push({method,args,signal});return new Promise(r=>{settle=r})}})}
  const result={text:'先看验收证据',id:'P33',source:'local',stage:'只读验收',skill:'openspec-verify-change'}
  assert.equal(render(),null)
  assert.equal(callback,undefined)
  session.running=true;render()
  session.running=false;render()
  const wait=callback()
  input.draft='新输入';input.draftRev++;render()
  assert.ok(requests[0].signal.aborted)
  settle(result);await wait
  assert.equal(render(),null)
  assert.equal(writes.length,0)
  assert.equal(store.size,0)
  input.draft='';input.draftRev++;render()
  assert.equal(callback,null)
  session.running=true;render();session.running=false;render()
  const load=async()=>{const promise=callback();settle(result);await promise;return render()}
  const first=await load()
  first.children[2].props.onClick()
  const key='dsh-grill-openspec:feedback:1'
  assert.equal(store.get(key),trigger==='auto'?'{"P33":-1}':undefined)
  assert.equal(render(),null)
  session.running=true;render();session.running=false;render()
  const second=await load()
  const node={}
  second.props.ref.current=node
  const press=(gesture={},id='s',ctx={})=>{
    let handled=false
    const editor={hasAttribute:()=>false,closest:q=>q==='[data-conversation-session]'?{dataset:{conversationSession:id}}:
      q==='[data-composer-seat]'?{contains:el=>el===node}:editor}
    listener({type:'keydown',gesture:{code:'Tab',...gesture},context:{region:'editable',target:editor,...ctx},consume(){handled=true}})
    return handled
  }
  for(const key of ['repeat','composing','defaultPrevented','meta','shift','alt','control'])assert.equal(press({[key]:true}),false)
  assert.equal(press({},'other'),false)
  assert.equal(press({},'s',{modal:'approval'}),false)
  assert.equal(press({},'s',{region:'terminal'}),false)
  if(trigger==='tab'){
    assert.ok(requests.every(r=>r.args.request.mode==='hint'))
    assert.equal(second.children[1].children[1],false)
    assert.equal(press(),true)
    assert.equal(requests.at(-1).args.request.mode,'flash')
    assert.equal(writes.length,0)
    render()
    settle({...result,source:'flash'})
    await new Promise(r=>setImmediate(r))
    assert.equal(render().children[1].children[1],result.text)
  } else assert.ok(requests.every(r=>r.args.request.mode==='flash'))
  assert.equal(press(),true)
  assert.deepEqual(writes,[['先看验收证据',{start:0,end:0,draftRev:4}]])
  assert.equal(render(),null)
  assert.equal(listener,null)
  assert.ok(requests.every(r=>r.method==='predict'&&!('draft' in r.args.request)))
  session.running=true;render();session.running=false;render()
  const again=await load()
  if(trigger==='auto'){
    again.children[3].props.onClick()
    assert.equal(writes.at(-1)[0],'/openspec-verify-change\n先看验收证据')
    assert.equal(store.get(key),'{"P33":1}')
    store.set(key,'{"P33":-3}')
    session.running=true;render();session.running=false;render()
    const folded=await load()
    assert.equal(requests.at(-1).args.request.mode,'hint')
    assert.equal(folded.children[1].children[1],false)
  }else{
    assert.equal(press({code:'Escape'}),true)
    assert.equal(render(),null)
    assert.equal(writes.length,1)
    session.running=true;render();session.running=false;render()
    const pending=await load()
    pending.props.ref.current=node
    assert.equal(press(),true)
    const fast=render().children[4]
    assert.match(fast.children[0],/先看验收证据/)
    await fast.props.onClick()
    assert.ok(requests.at(-1).signal.aborted)
    settle({...result,text:'晚到的回复',source:'flash'})
    await new Promise(r=>setImmediate(r))
    assert.equal(render(),null)
    assert.equal(writes.length,2)
    assert.equal(writes[1][0],result.text)
  }
})
