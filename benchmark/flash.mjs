// Opt-in, billable. No DSH profiles, conversations or project files are used.
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { generate } from '../index.js'
import { cases } from './cases.mjs'
import { DeepSeekAdapter, resolveAdapterOptions } from '../.cache/latest/node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js'

const key=process.env.DEEPSEEK_API_KEY
if (!key || !process.argv.includes('--paid')) throw Error('Requires DEEPSEEK_API_KEY and --paid')
const verify=process.argv.includes('--fast')
const file=verify?'.cache/flash-fast.jsonl':'.cache/flash-results.jsonl'
mkdirSync('.cache',{recursive:true})
if (existsSync(file)) throw Error('Use a new results file before repeating paid calls')
const endpoint='https://api.deepseek.com/anthropic'
const model='deepseek-flash', provider='deepseek-official'
const adapter=new DeepSeekAdapter({
  options:()=>resolveAdapterOptions({baseURL:endpoint}),
  resolveAuth:async(_,url)=>url===endpoint?{headers:{'x-api-key':key}}:undefined,
  prepareExtensions:async()=>({fields:{},accept:async()=>{}}),
  resolveUserId:()=> 'grill-openspec-benchmark'
})
const modes=['off','low','high','max']
const queue=[]
// Counterbalance mode order, separating repetitions of each task.
if (verify) cases.forEach(c=>queue.push([c,'off']))
else for (let round=0;round<4;round++) cases.forEach((c,i)=>queue.push([c,modes[(i+round)%4]]))
async function measure({draft,id,anchor,constraint},effort) {
  const request={draft,model,provider,stage:'auto',scope:'auto',length:'standard',effort:verify?'fast':effort,preferFlash:verify}
  let usage={},answer='',thought=false
  const llm={
    listProviders:()=>[{id:provider}],listModels:()=>[{id:model}],
    async prepareCall(config,signal,configure) {
      const call=await adapter.prepareCall(provider,model,signal)
      const controls=configure({maxTokens:config.maxTokens},call.model)
      if (controls.reasoningEffort!==effort) throw Error('Unsupported control')
      return {config:{provider,model,...controls},async *stream(options) {
        for await(const e of call.stream(options)) {
          if(e.type==='usage') usage=e.usage
          if(e.type==='block-end' && e.block.type==='text') answer+=e.block.text
          if(e.type==='block-end' && e.block.type==='reasoning') thought=true
          yield e
        }
      }}
    }
  }
  const t=performance.now()
  const res=await generate(llm,request,AbortSignal.timeout(verify?6000:30000)).catch(e=>({error:e.code||'transport'}))
  const ms=Math.round(performance.now()-t)
  let parsed
  try { parsed=JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,'')) } catch {}
  const brief=typeof parsed?.brief==='string'?parsed.brief:''
  const keep=brief.includes(anchor)&&brief.includes(constraint)
  const result={id,effort,ms,thought,tokens:usage.totalTokens,out:usage.outputTokens,
    error:res.error,selected:res.id||null,proposed:parsed?.id||null,keep,
    hasAnchor:brief.includes(anchor),hasConstraint:brief.includes(constraint),
    changed:!!brief && brief.trim()!==draft,chars:brief.length,usable:!!res.text && res.id===id && keep,
    retained:res.reason==='为保留原文限制，仅套用模板',finalKeep:!!res.text?.includes(anchor) && res.text.includes(constraint)}
  appendFileSync(file,JSON.stringify(result)+'\n')
  if (process.argv.includes('--review') && ['P02','P12','P18','P22','P24','P30','P35','P40'].includes(id))
    console.log(id,effort,JSON.stringify(brief).slice(0,260))
  return result
}
let failures=0, finished=0
async function worker(){
  while(queue.length && failures<5){
    const result=await measure(...queue.shift())
    if(result.error) failures++
    if(++finished%16===0) console.log(finished,'finished, errors:',failures)
  }
}
await Promise.all([worker(),worker(),worker(),worker()])
console.log('Completed',finished,'errors',failures)
