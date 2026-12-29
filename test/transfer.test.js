import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,readFile,rm,realpath,copyFile,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {dictionary} from '../personal.js'
const rows=id=>[{phrase:'梳理需求',count:4,id,corrected:id!=='P02'}]
const owner={peer:{principal:{kind:'owner'}}}
test('词典预览验证关联数，保存不可篡改，密文迁移保留关联，清空移除关联',async t=>{
  const {a,b}=await setup(t)
  const entries=[{...rows('P02')[0],after:{question:2}}]
  for(const after of [{plan:5},{invalid:1},{result:'2'}])
    assert.equal((await a.run('passwordPreview',{entries:[{...entries[0],after}]})).error,'invalidFile')
  const view=await a.run('passwordPreview',{entries})
  await a.run('save',{importId:view.importId,entries:[{...entries[0],after:{plan:4}}]})
  assert.deepEqual(await a.dict.lookup(owner),entries)
  const out=await a.run('export')
  await copyFile(a.key,b.key)
  const imported=await b.run('import',{body:await readFile(out.file,'utf8')})
  assert.deepEqual(imported.entries[0].after,{question:2})
  await a.run('clear')
  assert.deepEqual(await a.dict.lookup(owner),[])
})
async function setup(t){
  const dir=await realpath(await mkdtemp(join(tmpdir(),'grill-transfer-')))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const folder=join(dir,'private')
  await mkdir(folder)
  async function device(label,id){
    const home=join(dir,label),profile=join(home,'web')
    await mkdir(profile,{recursive:true})
    if(id) await writeFile(join(profile,'grill-personal-v1.json'),JSON.stringify(rows(id)))
    const dict=dictionary({profileContext:{dir:profile}},new AbortController().signal,undefined,home)
    const run=(action,p={})=>dict.request(owner,{action,...p})
    return {run,dict,home,key:join(home,'grill-pair-v1.key')}
  }
  const a=await device('sender','P02'),b=await device('receiver','P07')
  const pair=async()=>{
    await a.run('export')
    await copyFile(a.key,b.key)
    for(const d of [a,b]) assert.equal((await d.run('connect',{folder})).folder,folder)
  }
  return {dir,folder,a,b,pair}
}
test('加密包可跨配置离线导入，仅确认后改变原词典，密钥不进入响应',async t=>{
  const {a,b,folder}=await setup(t)
  const out=await a.run('export')
  const body=await readFile(out.file,'utf8')
  const key=await readFile(a.key,'utf8')
  assert.ok(!body.includes('梳理需求')&&!body.includes(key)&&!JSON.stringify(out).includes(key))
  assert.deepEqual(await readdir(folder),[])
  assert.equal((await b.run('import',{body})).error,'noKey')
  await copyFile(a.key,b.key)
  const state=await b.run('import',{body})
  assert.ok(state.preview && state.importId)
  assert.equal((await b.dict.lookup(owner))[0].id,'P07')
  assert.equal((await b.run('save',{entries:rows('P02')})).error,'stale')
  await b.run('discard')
  assert.equal((await b.dict.lookup(owner))[0].id,'P07')
  const again=await b.run('import',{body})
  await b.run('save',{entries:again.entries,importId:again.importId})
  assert.deepEqual(await b.dict.lookup(owner),rows('P02'))
})
test('不匹配密钥、损坏、过大、非所有者和错误目录均拒绝',async t=>{
  const {a,b}=await setup(t)
  const body=await readFile((await a.run('export')).file,'utf8')
  await b.run('export')
  assert.equal((await b.run('import',{body})).error,'wrongKey')
  for(const bad of ['{}',body+'!',body.repeat(1000)]) assert.equal((await a.run('import',{body:bad})).error,'invalidFile')
  const changed=body.slice(0,35)+(body[35]==='A'?'B':'A')+body.slice(36)
  assert.equal((await a.run('import',{body:changed})).error,'wrongKey')
  for(const action of ['transferStatus','export','import','passwordExport','passwordPreview','connect','compare','push','pull','disconnect'])
    assert.equal((await a.dict.request({}, {action})).error,'owner')
  for(const folder of ['..',a.home,'//server/path']) assert.equal((await a.run('connect',{folder})).error,'folder')
  assert.deepEqual(await b.dict.lookup(owner),rows('P07'))
})
test('密码模式不创建配对密钥，非法预览不改变已保存的词典',async t=>{
  const {a}=await setup(t)
  assert.equal((await a.run('passwordExport',{body:'not-encrypted'})).error,'invalidFile')
  assert.equal((await a.run('passwordPreview',{entries:rows('P35')})).error,'invalidFile')
  assert.equal((await a.run('passwordPreview',{entries:rows('P03')})).preview,true)
  assert.deepEqual(await a.dict.lookup(owner),rows('P02'))
  await assert.rejects(readFile(a.key),{code:'ENOENT'})
})
test('双向同步拒绝过期比较，保留并发版本，断开后不再读写目录',async t=>{
  const {a,b,folder,pair}=await setup(t)
  await pair()
  const initial=await a.run('compare'),stale=await b.run('compare')
  assert.equal(initial.versions.length,0)
  assert.ok((await a.run('push',{revision:initial.revision})).pushed)
  assert.equal((await b.run('push',{revision:stale.revision})).error,'stale')
  const remote=await b.run('compare')
  const preview=await b.run('pull',{revision:remote.revision,version:remote.versions[0].id})
  assert.equal(preview.entries[0].id,'P02')
  await b.run('save',{importId:preview.importId,entries:preview.entries})
  assert.ok((await b.run('compare')).same)
  await b.run('save',{entries:rows('P03')})
  const changed=await b.run('compare')
  assert.ok((await b.run('push',{revision:changed.revision})).pushed)
  const out=await a.run('export')
  await copyFile(out.file,join(folder,out.file.split(/[\\/]/).at(-1)))
  const conflict=await a.run('compare')
  assert.equal(conflict.versions.length,2)
  await a.run('push',{revision:conflict.revision})
  assert.equal((await b.run('compare')).versions.length,1)
  assert.equal((await readdir(folder)).length,4)
  await a.run('disconnect')
  assert.equal((await a.run('compare')).error,'folder')
  assert.equal((await a.run('transferStatus')).folder,'')
})
