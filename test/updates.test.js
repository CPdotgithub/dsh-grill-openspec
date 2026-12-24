import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {updater,newer,artifact} from '../updates.js'
const owner={peer:{principal:{kind:'owner'}}}
const name='dsh-grill-openspec'
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'update-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const folder=join(dir,'node_modules',name)
  mkdirSync(folder,{recursive:true})
  const save=version=>writeFileSync(join(folder,'package.json'),JSON.stringify({name,version}))
  save('1.2.0')
  const state={latest:'1.3.0',calls:0,installs:[]}
  const host={profileContext:{dir},pluginManager:{async installBundle(path,{expected}){
    state.installs.push(expected.version)
    assert.equal(expected.name,name)
    assert.ok(path.startsWith(dir))
    save(expected.version)
    delete host.profileContext
    return {application:state.fail && expected.version==='1.3.0'?'failed':'applied'}
  }}}
  const request=async url=>{
    state.calls++
    if(url.endsWith('/latest'))return Response.redirect(url.replace('/latest','/tag/v'+state.latest),302)
    const version=url.split('/').at(-2).slice(1)
    const hash=createHash('sha256').update(version).digest('hex')
    return new Response(url.endsWith('.txt')?hash+'  '+name+'-'+version+'.tgz\n':state.corrupt?'wrong':version)
  }
  return {state,run:updater(host,request,'1.2.0')}
}
const install={action:'install',version:'1.3.0'}
test('只接受正式版本，拒绝跨站重定向',async()=>{
  assert.equal(newer('1.10.0','1.9.0'),true)
  for(const v of ['1.2.0','1.0.9','1.3.0-beta.1','../main','01.2.4'])assert.equal(newer(v,'1.2.0'),false)
  await assert.rejects(artifact('1.3.0',async()=>Response.redirect('https://example.org/pkg')),/origin/)
})
test('非所有者、未检查和版本变化都不触发安装',async t=>{
  const {state,run}=setup(t)
  assert.equal((await run({},install)).error,'owner')
  assert.equal((await run(owner,install)).error,'stale')
  assert.equal(state.calls,0)
  await run(owner,{action:'check'})
  state.latest='1.4.0'
  assert.equal((await run(owner,install)).error,'stale')
  assert.deepEqual(state.installs,[])
})
test('自动检查去重，用户确认之后才写入，热重载后仍可验证',async t=>{
  const {state,run}=setup(t)
  await Promise.all([1,2,3].map(()=>run(owner,{action:'auto'})))
  await run(owner,{action:'auto'})
  assert.equal(state.calls,1)
  assert.deepEqual(state.installs,[])
  const result=run(owner,install)
  assert.equal((await run(owner,install)).error,'busy')
  assert.equal((await result).installed,'1.3.0')
  assert.deepEqual(state.installs,['1.3.0'])
})
test('校验失败时不安装，写入后报告失败时恢复旧版本',async t=>{
  const {state,run}=setup(t)
  await run(owner,{action:'check'})
  state.corrupt=true
  assert.equal((await run(owner,install)).error,'checksum')
  assert.equal(state.installs.length,0)
  state.corrupt=false
  state.fail=true
  assert.equal((await run(owner,install)).error,'restored')
  assert.deepEqual(state.installs,['1.3.0','1.2.0'])
})
