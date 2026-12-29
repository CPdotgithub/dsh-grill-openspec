import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
test('设置界面默认不扫描，选定来源后预览、校正、保存和二次确认清空',async()=>{
  let loader,entry,component,cursor=0
  const state=[],calls=[]
  const react={
    createElement(tag,props,...children) {
      if(typeof tag==='function') {
        if(tag.name==='Dictionary') {component=tag;return null}
        return tag(props)
      }
      return {tag,props,children:children.flat()}
    },
    useLayoutEffect(){},useRef:initial=>({current:initial}),
    useState(initial){
      const i=cursor++
      if(!(i in state))state[i]=typeof initial==='function'?initial():initial
      return [state[i],v=>{state[i]=v}]
    }
  }
  vm.runInNewContext(readFileSync(new URL('../client.js',import.meta.url),'utf8'),
    {window:{__ModuleLoader__:{load(v){loader=v}}},AbortController,crypto,TextEncoder,TextDecoder,atob,btoa})
  loader.factory(()=>react).apply({slots:{inject:(s,f)=>f(),register:(s,c)=>{if(s.name==='settings.section'){assert.equal(s.label(),'提示词优化');entry=c}}}})
  entry({})
  state.length=0
  const rpc=async(method,{request})=>{
    assert.equal(method,'personal')
    calls.push(request)
    const {action}=request
    if(action==='status') return {entries:[{phrase:'我希望',count:2,id:'P07',after:{plan:2}}],active:1}
    if(action==='passwordExport') return {file:'grill-password-sample.gdict'}
    if(action==='passwordPreview') return {preview:true,importId:'new',entries:request.entries,allowed:['P02','P07']}
    if(action==='export')return {file:'example.gdict',keyFile:'pair.key',paired:true}
    if(action==='import')return {preview:true,importId:'review',entries:[{phrase:'我希望',id:'P02',count:1}],allowed:['P02']}
    if(action==='connect')return {folder:request.folder}
    if(action==='compare')return {revision:'fresh',versions:[],folder:'/example'}
    if(action==='push')return {pushed:true,folder:'/example'}
    return {entries:action==='scan'?[{phrase:'我希望',count:2,id:'P02'}]:request.entries||[],
      preview:action==='scan',active:action==='save'?1:0,allowed:['P02','P07']}
  }
  const render=()=>{
    cursor=0
    const root=component({rpc,templates:{P02:'访谈',P07:'设计'},models:{'["demo","flash"]':'Flash'}})
    const nodes=[]
    function walk(node){if(node?.tag){nodes.push(node);node.children.forEach(walk)}}
    walk(root)
    return nodes
  }
  const button=name=>render().find(n=>n.tag==='button'&&n.children.includes(name)).props
  assert.equal(button('分析所选记录').disabled,true)
  assert.equal(calls.length,0)
  render().filter(n=>n.tag==='input')[1].props.onChange({target:{checked:true}})
  await button('分析所选记录').onClick()
  assert.equal(calls[0].sources.join(','),'codex')
  assert.equal(calls[0].refinement,undefined)
  render().find(n=>n.tag==='select'&&n.props.value==='P02').props.onChange({target:{value:'P07'}})
  await button('保存并启用').onClick()
  assert.equal(calls[1].entries[0].id,'P07')
  render().find(n=>n.tag==='select'&&n.props.value==='local').props.onChange({target:{value:'["demo","flash"]'}})
  await button('最高档提炼所选记录').onClick()
  assert.equal(calls.at(-1).refinement.model,'flash')
  assert.equal(calls.at(-1).refinement.provider,'demo')
  assert.equal(calls.at(-1).effort,undefined)
  await button('保存并启用').onClick()
  const crypt=async(...values)=>{
    const nodes=render()
    const fields=nodes.filter(n=>n.props?.type==='password')
    assert.equal(fields.length,values.length)
    fields.forEach((field,i)=>{field.props.ref.current={value:values[i]}})
    await nodes.find(n=>n.children.includes(values.length===2?'用密码导出':'解密并预览')).props.onClick()
    assert.ok(fields.every(f=>!f.props.ref.current.value))
  }
  const upload=async text=>render().find(n=>n.props?.type==='file').props.onChange({target:{files:[{size:text.length,text:async()=>text}]}})
  const secret='示范密码-测试-2026'
  await crypt('short','short')
  await crypt(secret,'not-equal')
  assert.equal(calls.length,4)
  await crypt(secret,secret)
  const body=calls.at(-1).body
  assert.match(body,/^DSH-GRILL-2\./)
  assert.ok(!body.includes('我希望'))
  await crypt(secret,secret)
  assert.notEqual(body,calls.at(-1).body)
  await upload(body)
  await crypt('not-the-password')
  assert.equal(calls.at(-1).action,'passwordExport')
  await upload(body.slice(0,55)+(body[55]==='B'?'C':'B')+body.slice(56))
  await crypt(secret)
  assert.equal(calls.at(-1).action,'passwordExport')
  await upload(body)
  await crypt(secret)
  assert.equal(calls.at(-1).action,'passwordPreview')
  assert.equal(calls.at(-1).entries[0].id,'P07')
  assert.equal(calls.at(-1).entries[0].after.plan,2)
  assert.ok(!JSON.stringify(calls).includes(secret))
  await button('保存并启用').onClick()
  assert.equal(calls.at(-1).importId,'new')
  await button('导出加密词典').onClick()
  assert.ok(render().some(n=>n.children.includes('导出文件 · example.gdict')))
  await upload('DSH-GRILL-1.envelope')
  assert.equal(calls.at(-1).body,'DSH-GRILL-1.envelope')
  await button('保存并启用').onClick()
  assert.equal(calls.at(-1).importId,'review')
  render().find(n=>n.props?.placeholder).props.onChange({target:{value:'/example'}})
  await button('设置同步目录').onClick()
  await button('比较版本').onClick()
  button('推送本机版本').onClick()
  assert.equal(calls.at(-1).action,'compare')
  await button('确认以本机为准').onClick()
  assert.equal(calls.at(-1).revision,'fresh')
  button('清空词典').onClick()
  assert.equal(calls.at(-1).action,'push')
  await button('确认清空并停用').onClick()
  assert.equal(calls.at(-1).action,'clear')
})

test('预览开关、编辑、保留原文、版本冲突和撤销不重复请求模型',async()=>{
  let loader,entry,pos=0,dialog,stored,calls=0
  const slots=[],writes=[]
  const input={draft:'检查表格，补充测试',draftRev:1,occurrences:[],phase:'plain'}
  const react={
    createElement(tag,props,...children){
      if(typeof tag==='function') return tag.name==='Dictionary'?null:tag(props)
      if(tag==='dialog'){
        dialog={open:true,showModal(){},querySelectorAll:()=>[],close:()=>props.onClose({currentTarget:dialog})}
        props.ref.current=dialog
      }
      return {tag,props,children:children.flat()}
    },
    useLayoutEffect(){},
    useRef(initial){const i=pos++;return slots[i]??={current:initial}},
    useState(initial){const i=pos++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],v=>{slots[i]=v}]}
  }
  vm.runInNewContext(readFileSync(new URL('../client.js',import.meta.url),'utf8'),{
    window:{__ModuleLoader__:{load(v){loader=v}}},AbortController,
    localStorage:{getItem:()=>null,setItem:(_,value)=>{stored=JSON.parse(value)}}
  })
  loader.factory(()=>react).apply({slots:{inject:(s,f)=>f(),register:(s,c)=>{entry=c}}})
  const props={sessionId:'demo',useInput:()=>({...input}),sessionModel:()=>({provider:'a',model:'b'}),
    inputActions:{insertText(value){writes.push(value);input.draft=value;input.draftRev++;return true}},
    rpc:async method=>{
      if(method==='catalog') return {models:[]}
      assert.equal(method,'optimize')
      calls++
      return {text:'整理后的示例',id:'P33'}
    }}
  function find(pred){
    pos=0
    const nodes=[]
    function walk(n){if(n?.tag){nodes.push(n);n.children.forEach(walk)}}
    walk(entry(props))
    return nodes.find(pred)
  }
  const button=name=>find(n=>n.tag==='button'&&(n.props['aria-label']===name||n.children.includes(name))).props
  await button('优化设置').onClick()
  find(n=>n.children.includes('回填前预览并编辑优化稿')).children[0].props.onChange({target:{checked:true}})
  assert.equal(stored.preview,true)
  assert.ok(!JSON.stringify(stored).includes(input.draft))
  button('完成').onClick()
  await button('优化提示词').onClick()
  assert.equal(find(n=>n.tag==='textarea').props.value,'整理后的示例')
  button('保留原文').onClick()
  await button('优化提示词').onClick()
  input.draftRev++
  button('采用优化稿').onClick()
  assert.deepEqual(writes,[])
  await button('优化提示词').onClick()
  find(n=>n.tag==='textarea').props.onChange({target:{value:'手工修订'}})
  button('采用优化稿').onClick()
  button('撤销优化').onClick()
  assert.deepEqual(writes,['手工修订','检查表格，补充测试'])
  assert.equal(calls,3)
})
