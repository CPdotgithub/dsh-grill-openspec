import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { plan } from '../routing.js'
import { options, templates } from '../templates.js'
import { generate, createService } from '../index.js'
import { contextFor, checklist, messages } from '../context.js'

const auto={draft:'继续开发',scope:'auto',stage:'auto',model:'',provider:'',sessionId:'s'}
const signal=new AbortController().signal
const first=(draft,ctx)=>plan({...auto,draft},ctx).choices[0]
test('多事项覆盖前后端时不将页面任务限定为后端',()=>{
  assert.equal(first('调整首页，另外修复导出失败，最后补充测试，不改旧接口').scope,'full')
  assert.equal(first('调整登录页，另外更新后端接口').scope,'full')
  assert.equal(first('优化详情页样式').scope,'front')
})
const change={id:'add-release-notes',total:2,done:1,next:'2.1 后端接口实现',number:'2.1'}
const other={...change,id:'add-orders',done:2,next:'',number:undefined}
const changes=[change,other]
const prompts=[
  '梳理项目目录和启动流程','我想做一个阅读器','比较两个框架的方案选型','从代码反向提取规格',
  '给订单增加退款功能','编写增量规格','写个技术方案','拆分垂直任务','审查这份提案','调整现有变更规划',
  '规划页面导航结构','按设计稿还原首页','表单提交时防连点','加一个按钮动效','适配手机和键盘导航','前端缓存怎么管理','重构这个页面',
  '设计订单接口','梳理业务规则','看看数据表的索引','设计多租户权限','如何处理重复提交','异步任务要能重试','诊断这个慢接口','给数据库做迁移',
  '前后端契约先行','按计划开始实施','联调订单流程','制定测试计划','登录时报 500 错误','审查最新代码差异','修复评审意见',
  '验收当前变更','排查请求日志','写上线回滚清单','同步规格并归档','设计智能体工具调用','设计多轮对话','区分共享数据与个人状态',
  '评估模型效果与成本','整理 AGENTS.md','恢复上下文再继续','多工作树任务交接','做提示词对照实验'
]
assert.equal(prompts.length,44)
assert.equal(options.length,44)
for (const [i,draft] of prompts.entries()) {
  const id='P'+String(i+1).padStart(2,'0')
  test(id+' 识别自然语言并允许手动覆盖',async()=>{
    assert.equal(first(draft).id,id)
    const result=await generate({}, {...auto,draft:'审查代码',scope:'front',template:id},signal,{changes})
    assert.equal(result.id,id)
    assert.equal(result.scope,'front')
    assert.ok(result.text.includes(templates[id].guide))
    assert.equal(result.status,'')
  })
}
test('续接时按最近消息消歧，当前输入优先，变更名里的 release 不触发发布',()=>{
  const ctx={changes,history:[{text:'请继续 add-orders',user:true}]}
  assert.equal(first('继续',ctx).id,'P33')
  const result=first('继续 add-release-notes',ctx)
  assert.equal(result.id,'P27')
  assert.equal(result.scope,'back')
  assert.match(result.status,/1\/2 · 下一项 2.1/)
  assert.equal(first('修复页面白屏',ctx).id,'P30')
  assert.equal(first('修复页面白屏',ctx).status,'')
  assert.equal(first('继续 P42',ctx).id,'P42')
})
test('无活跃项目时参考会话，忽略助手提到的发布方向',()=>{
  const result=first('继续',{history:[{text:'之后可以考虑发布',user:false},{text:'调整前端状态管理',user:true}]})
  assert.equal(result.id,'P16')
  assert.equal(result.scope,'front')
})
test('多变更和模糊输入需要选择，禁止自动应用',async()=>{
  const multi=await generate({},auto,signal,{changes})
  assert.deepEqual(multi.choices.map(x=>x.id),['P27','P33'])
  const unsure=await generate({},{...auto,draft:'优化一下'},signal)
  assert.ok(!unsure.text && unsure.choices.length>=2)
})
test('提案、规格、设计、联调、勾选完成分别匹配下一步',()=>{
  for (const [fields,id] of [[{},'P05'],[{proposal:true},'P06'],[{proposal:true,specs:true},'P07'],
    [{proposal:true,specs:true,design:true},'P08'],[{total:1,next:'前后端联调'},'P28'],[other,'P33']]) {
    assert.equal(first('下一步',{changes:[{id:'example',total:0,done:0,...fields}]}).id,id)
  }
})
test('指定阶段、范围、只读限制及非法参数',async()=>{
  assert.equal(plan({...auto,stage:'verify',draft:'修复 Bug'}).choices[0].id,'P33')
  const ro=await generate({},{...auto,draft:'只读分析，不要修复页面白屏'},signal)
  assert.match(ro.text,/禁止写文件/)
  assert.equal(ro.id,'P33')
  for (const data of [{template:'P45'},{template:'__proto__'},{context:1},{sessionId:{}}]) {
    assert.deepEqual(await generate({},{...auto,...data},signal),{error:'invalid'})
  }
})
test('仅检查未归档变更和真实任务，忽略示例、链接请求及其它会话',async t=>{
  const root=await realpath(await mkdtemp(join(tmpdir(),'grill-spec-')))
  const {rm}=await import('node:fs/promises')
  t.after(()=>rm(root,{recursive:true,force:true}))
  const tasks='~~~md\n- [ ] ignored\n~~~\n* [X] finished\n - [ ] 1.2 前端组件'
  assert.deepEqual(checklist(tasks),{done:1,total:2,next:'1.2 前端组件',number:'1.2'})
  for (const name of ['archive','current','oversize']) {
    const path=join(root,'openspec/changes',name)
    await mkdir(path,{recursive:true})
    await writeFile(join(path,'tasks.md'),name==='oversize'?tasks+'a'.repeat(65536):tasks)
  }
  const ctx={workspaceRegistry:{list:()=>[{path:root,sessionIds:['s']}]},sessions:{get:()=>undefined}}
  const owner={peer:{principal:{kind:'owner'}}}
  for (const data of [{context:false},{stage:'fix'},{template:'P05'},{sessionId:'other'}]) {
    assert.deepEqual(await contextFor(ctx,owner,{...auto,...data},signal),{})
  }
  assert.deepEqual(await contextFor(ctx,{},auto,signal),{})
  const data=await contextFor(ctx,owner,{...auto,path:'/ignore'},signal)
  assert.deepEqual(data.changes.map(c=>c.id),['current'])
  const env={workspaceRegistry:{list:()=>[{sessionIds:['s'],defaultEnvironmentId:'main'}],
    environments:{mainDirectory:id=>id==='main'?root:undefined}},sessions:{get:()=>({id:'s',header:{cwd:root}})}}
  assert.deepEqual((await contextFor(env,owner,auto,signal)).changes,data.changes)
  env.sessions.get=()=>({id:'s',header:{cwd:'/other'}})
  assert.deepEqual(await contextFor(env,owner,auto,signal),{})
  const answer=await createService({},5000,{...ctx,invocation:owner}).service.optimize(auto)
  assert.equal(answer.scope,'front')
  assert.match(answer.text,/current · 1\/2 · 下一项 1.2/)
})
test('只读会话自己的近期文本，不读工具、推理、系统输入或中断回复',async()=>{
  const content=[{type:'reasoning',text:'hidden'},{type:'text',text:'设计接口\n项目上下文\n发布'}]
  const session={seq:200,inheritedEventCount:120,readEvents(start,end){
    assert.deepEqual([start,end],[120,200])
    return [
      {type:'user/message',data:{source:{kind:'user'},content}},
      {type:'user/message',data:{source:{kind:'system'},content}},
      {type:'assistant/message',data:{interrupted:true,message:{content}}},
      {type:'tool/result',data:{content}},
      {type:'assistant/message',data:{message:{content:[{type:'text',text:'了解'}]}}}
    ]
  }}
  assert.deepEqual(await messages(session),[{user:false,text:'了解'},{user:true,text:'设计接口'}])
})
