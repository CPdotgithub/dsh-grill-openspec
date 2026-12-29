import { compose, instructions, valid, taskParts, numbered } from './prompt.js'
import { contextFor, workspaceRoot } from './context.js'
import { plan, refine, modelGuide, skipInterview } from './routing.js'
import { options, labels, templates } from './templates.js'
import { readFileSync } from 'node:fs'
import { updater } from './updates.js'
import { dictionary } from './personal.js'
import { changedIntent, intentOf, cleanSpeech } from './intent.js'
import { predictor } from './prediction.js'

export const name = 'dsh-grill-openspec'
export const inject = ['typert', 'llm', 'workspaceRegistry', 'sessions', 'profileContext', 'pluginManager']
const key = 'grillSpec'
const codec = { mode: 'src-json' }
const invocations = ['catalog', 'optimize', 'updates','personal','predict'].map(method => ({
  id: name + '#' + method, service: key, namespace: key, method,
  invocation: { kind: 'direct' }, result: codec, cancellation: { parameter: 'signal' },
  parameters: method === 'catalog' ? [] : [{ name: 'request', wire: 'request', source: 'json', codec }]
}))

async function modelsFor(llm, provider) {
  return (await llm.listModels(provider)).filter(m => !m.inputModalities || m.inputModalities.includes('text'))
}

export function selectEffort(mode, info, request) {
  if (!mode || mode==='default') return
  const available=info.reasoning?.efforts?.map(e=>e.id) || []
  if (mode==='fast' || mode==='adaptive') {
    const complex=request.draft.length>180 || /跨服务|分布式|架构取舍|多租户|数据迁移|一致性方案|多阶段/.test(request.draft)
    if (mode==='adaptive' && complex && available.includes('low')) return 'low'
    return ['off','none','low'].find(e=>available.includes(e))
  }
  if (mode==='off' && !available.includes('off') && available.includes('none')) return 'none'
  return available.includes(mode) ? mode : null
}

function output(route,brief,request,meta={}) {
  if(brief===request.draft){
    const parts=taskParts(brief)
    if(parts.length) brief=numbered(parts.map(cleanSpeech))
  }
  const inferred=request.scope==='auto'
  const automatic=request.stage==='auto' && !request.template
  const neutral=automatic && intentOf(request.draft)
  const multi=taskParts(brief).length>1
  const choices=route.choices.map(choice=>({...choice,...meta,text:compose({...choice,length:request.length,inferred,neutral,
    compound:multi && (choice.id==='P27' || automatic && !['grill','verify','diagnose','explore','release','archive'].includes(choice.stage))},brief)+
    (choice.sequence?'\nP33 验收 → P35 发布：仅在指定测试通过、目标明确且已获发布授权后继续。失败立即停止并报告，保留回退路径。':'')}))
  if(neutral && choices.length>1 && choices.every(c=>c.text===choices[0].text && !c.status))
    return {...choices[0],reason:meta.reason || '按原意整理，不追加模板步骤'}
  return choices.length===1 ? choices[0] : {choices}
}

// Critical literals and negative constraints can disappear in an otherwise fluent rewrite.
export function needsOriginal(draft, text) {
  const literals=draft.match(/`[^`\n]+`|(?:[a-zA-Z]:)?[\\/][a-zA-Z0-9_./\\-]+|\b[a-zA-Z][\w.-]*[-_.][\w.-]+\b|\b[a-z]+[A-Z]\w*\b|\b[A-Z]{2,}\d*\b|\d+(?:\.\d+)*%?/g) || []
  if (literals.some(token=>!text.includes(token.replaceAll('`','')))) return true
  const methods=text.match(/\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\//g) || []
  if (methods.some(method=>!draft.includes(method))) return true
  const restriction=/禁止|不得|不能|不要|不允许|不改|不修改|不执行|不可|只读|仅限|must not|do not|don't|without/i
  return restriction.test(draft) && !restriction.test(text) ||
    /兼容/.test(draft) && !/兼容/.test(text) || /候选\s*P\d|不切换阶段|保留候选/.test(text)
}

export async function generate(llm, request, signal, context={}) {
  if (!valid(request)) return { error: 'invalid' }
  const { provider, draft } = request
  let { model }=request
  const route=plan(request,context)
  if(route.local) return output(route,draft,request)
  if (request.preferFlash && request.effort==='fast' && route.locked && route.choices.length===1 &&
      (route.choices[0].id==='P02' || (request.stage==='auto' && !request.template && request.draft.length<=180)))
    return output(route,draft,request,{reason:'本地快速匹配'})
  if ((provider === '' && model === '') || (route.locked && route.choices.length>1))
    return output(route,draft,request)
  const auto=request.stage==='auto' && !request.template
  const primary=route.choices[0]
  if (typeof provider !== 'string' || !provider || typeof model !== 'string' || !model ||
      !llm.listProviders().some(p => p.id === provider)) return { error: 'model' }
  const models=await modelsFor(llm, provider)
  if (request.preferFlash) {
    const flash=['deepseek-flash','deepseek-v4.1-flash','deepseek-v4-flash'].find(id=>models.some(m=>m.id===id))
    if (flash) model=flash
  }
  if (!models.some(m => m.id === model)) return {error:'model'}
  signal.throwIfAborted()
  let unsupported=false
  const call = await llm.prepareCall({ provider, model, maxTokens: 4096 }, signal, (controls,info)=>{
    const effort=selectEffort(request.effort,info,request)
    unsupported=effort===null
    return effort ? {...controls,reasoningEffort:effort} : controls
  })
  if (unsupported) return {error:'effort'}
  const meta={model,effort:call.config.reasoningEffort || 'default'}
  const render=(chosen,text)=>{
    const originalItems=taskParts(draft)
    const items=taskParts(text)
    if(originalItems.length && (items.length!==originalItems.length ||
        originalItems.some((part,i)=>needsOriginal(part,items[i]) || changedIntent(part,items[i],true))))
      return output(route,draft,request,{...meta,reason:'保留原事项及限制，按原顺序分条'})
    if(!originalItems.length && (request.length || items.length) && (changedIntent(draft,items.length?items.join('，'):text,!!items.length) ||
       (items.length && /通过后|成功后|确认后|除非|如果|才能|仅在|禁止|不得|不要|不能/.test(draft))))
      return output(route,draft,request,{...meta,reason:'为保留原文语气与约束，沿用原文'})
    if(items.length) text=numbered(items)
    // A model rewrite must not introduce DSH skill gestures.
    const gestures=s=>new Set(s.match(/(?<!\S)\/[a-z0-9]+(?:-[a-z0-9]+)*(?=\s|$)/g))
    const original=gestures(draft)
    if ([...gestures(text)].some(token=>!original.has(token)))
      return output(route,draft,request,{...meta,reason:'已保留原文，忽略新增斜杠指令'})
    const extraWork=chosen.choices.some(c=>['design','explore','verify','grill','propose'].includes(c.stage))
      && /并实现|直接实现|立即部署|提交代码|开始编码/.test(text) && !/实现|部署|提交代码|编码/.test(draft)
    if((request.length || items.length) && (needsOriginal(draft,text) || extraWork))
      return output(chosen,draft,request,{...meta,reason:'为保留原文限制，仅套用模板'})
    return output(chosen,text,request,meta)
  }
  signal.throwIfAborted()
  let answer = '', finish
  const parts=taskParts(draft)
  const layout=parts.length ? '\n原文初步识别为 '+parts.length+' 项。保持这些分界及原顺序，尽量沿用原词，仅修正明显口误和标点。不要合并或遗漏末尾的疑问与要求。' : ''
  for await (const chunk of call.stream({
    ...call.config, system: instructions({...request,stage:'auto',scope:'auto'})+'\n'+
      (auto ? modelGuide(route) : '只输出整理后的任务正文，不补充模板流程。')+layout, signal, purpose: 'grill-openspec',
    messages: [{ role: 'user', content: [{ type: 'text', text: draft }] }]
  })) {
    signal.throwIfAborted()
    if (chunk.type === 'block-end' && chunk.block.type === 'text') answer += chunk.block.text
    if (chunk.type === 'finish') finish = chunk.reason.kind
    if (answer.length > 20000 || chunk.type === 'tool-call-delta') return { error: 'incomplete' }
  }
  if (finish !== 'stop' || !answer.trim() || /^\s*\//.test(answer)) return { error: 'incomplete' }
  if (!auto) return render(route,answer.trim())
  let value
  try { value=JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,'')) }
  catch {
    // Some providers ignore the routing envelope. Keep a plain rewrite, never insert broken JSON.
    if (/^\s*[{\x60\[]/.test(answer)) return {error:'incomplete'}
    return render(route,answer.trim())
  }
  const list=value?.items ?? (Array.isArray(value?.brief)?value.brief:undefined)
  if(list!==undefined){
    if(!Array.isArray(list) || !list.length || !list.every(s=>typeof s==='string')) return {error:'incomplete'}
    const items=list.map(s=>s.trim().replace(/^(?:\d{1,3}[.、。)](?!\d)|[-*•]\s)\s*/,''))
    if(items.some(s=>!s || /^\s*[/>]/m.test(s))) return {error:'incomplete'}
    value.brief=items.length===1?items[0]:numbered(items)
  }
  if (typeof value?.brief!=='string' || !value.brief.trim() || /^\s*\//.test(value.brief)) return {error:'incomplete'}
  return render(refine(request,route,value),value.brief.trim())
}

const skillNames={
  P02:['grill-with-docs'], P03:['openspec-explore'], P05:['openspec-propose','openspec-new-change'],
  P06:['openspec-continue-change'], P08:['openspec-continue-change'], P18:['openspec-explore'],
  P27:['openspec-apply-change'], P31:['openspec-verify-change'], P33:['openspec-verify-change'],
  P34:['openspec-explore'], P42:['openspec-explore']
}

export async function recommendedSkill(id,host,invocation,request,signal) {
  if(!skillNames[id] || invocation?.peer?.principal?.kind!=='owner') return
  let skill=id==='P02'?'grill-openspec':undefined
  if (host?.skills && invocation?.peer?.principal?.kind==='owner' && request.sessionId && request.context!==false) {
    const cwd=workspaceRoot(host,request.sessionId)
    if (cwd) {
      const limit=AbortSignal.any([signal,AbortSignal.timeout(500)])
      try {
        const catalog=host.get?.('sessionSkillCatalog')
        const list=catalog ? catalog.list({sessionId:request.sessionId},limit)
          .then(({skills})=>skills.map(s=>({name:s.name,invocation:{userInvocable:true,modelInvocable:s.modelInvocable}})))
          : host.skills.list({cwd,signal:limit})
        const entries=await Promise.race([list,
          new Promise(resolve=>limit.addEventListener('abort',()=>resolve([]),{once:true}))])
        const can=(name,key)=>entries.some(s=>s.name===name && s.invocation?.[key])
        if(id!=='P02') return skillNames[id].find(name=>can(name,'userInvocable'))
        if (can('grill-with-docs','userInvocable') && ['grilling','domain-modeling'].every(n=>can(n,'modelInvocable')))
          skill='grill-with-docs'
      } catch { /* The bundled interview has no external dependencies. */ }
    }
  }
  return skill
}

export async function attachInterview(result,host,invocation,request,signal) {
  const interviews=(result.choices || [result]).filter(c=>c.id==='P02' && !c.readOnly)
  if (!interviews.length || (request.stage==='auto' && !request.template && intentOf(request.draft)) ||
      skipInterview(request.draft) || /(?:^|\s)\/grill-(?:openspec|with-docs)(?=\s|$)/.test(request.draft)) return result
  const skill=await recommendedSkill('P02',host,invocation,request,signal) || 'grill-openspec'
  for (const choice of interviews) {
    choice.text+='\n\n/'+skill+'\n本轮仅访谈，每次只问一个关键问题。未获授权不写文件。'
    choice.reason+=' · 发送时加载 /'+skill
  }
  return result
}

export function createService(llm, timeout = 90000, host, skillHost=()=>host) {
  const updates=updater(host)
  const closing = new AbortController()
  const personal=dictionary(host,closing.signal,undefined,undefined,llm)
  const predict=predictor(host,llm,personal,closing.signal,
    (id,invocation,request,signal)=>recommendedSkill(id,skillHost(),invocation,request,signal))
  let running = 0
  const service = {
    ctx: host,
    [Symbol.for('cordis.tracker')]: {property:'ctx',associate:key},
    async updates(request) {return updates(this.ctx?.invocation,request)},
    async personal(request) {return personal.request(this.ctx?.invocation,request)},
    async predict(request,caller) {return predict(this.ctx?.invocation,request,caller)},
    async catalog() {
      const groups = await Promise.all(llm.listProviders().map(async p => {
        try {
          return (await modelsFor(llm, p.id)).map(m => ({
            provider: p.id, model: m.id, label: (p.name || p.id) + ' · ' + (m.name || m.id)
          }))
        } catch { return [] }
      }))
      return { models: groups.flat(), templates:options, stages:labels }
    },
    async optimize(request, caller) {
      if (!valid(request)) return {error:'invalid'}
      if(/^(?:算了|取消|不用了|别做了|停止|不做了)(?:[，, ]*(?:不用了|取消|别做了|不做了))?[。！! ]*$/.test(request.draft.trim())) return {error:'cancelled'}
      if (running >= 4) return { error: 'busy' }
      running++
      const started=Date.now()
      const deadline=AbortSignal.timeout(Math.min(timeout,
        ({fast:6000,off:6000,adaptive:12000,low:12000,high:30000,max:45000})[request.effort] ?? timeout))
      const signal = AbortSignal.any([closing.signal, deadline, ...(caller ? [caller] : [])])
      let context={}
      try {
        signal.throwIfAborted()
        const result=await Promise.race([
          Promise.all([contextFor(host, this.ctx?.invocation, request, signal).catch(()=>({})),
            request.stage==='auto' && !request.template ? personal.lookup(this.ctx?.invocation) : []])
            .then(([data,personal])=>({...data,personal}))
            .then(data=>{ signal.throwIfAborted(); context=data; return generate(llm,request,signal,context) })
            .then(result=>attachInterview(result,skillHost(),this.ctx?.invocation,request,signal)),
          new Promise(resolve => signal.addEventListener('abort', () => resolve({ error: 'timeout' }), { once: true }))
        ])
        if (deadline.aborted && !caller?.aborted && !closing.signal.aborted && request.effort && request.provider) {
          const local=output(plan(request,context),request.draft,request)
          return attachInterview({fallback:'timeout',choices:local.choices || [local]},null,null,request,signal)
        }
        if (result.text) result.ms=Date.now()-started
        return result
      } catch { return { error: signal.aborted ? 'timeout' : 'failed' } }
      finally { running-- }
    }
  }
  service.typertRemote = Object.freeze({ service, serviceKey: key, namespace: key })
  return { service, dispose: () => closing.abort() }
}

export function apply(ctx) {
  let skillScope
  ctx.inject(['skills'], scope => {
    skillScope=scope
    scope.effect(()=>()=>{if (skillScope===scope) skillScope=undefined})
    const markdown = readFileSync(new URL('./skills/grill-openspec/SKILL.md', import.meta.url), 'utf8')
    const remove = scope.skills.register({
      name: 'grill-openspec', source: 'runtime',
      description: 'Grill with Docs 需求访谈、术语与 ADR、前后端契约和 OpenSpec 变更',
      invocation: { userInvocable: true, modelInvocable: false },
      content: markdown.replace(/^---[\s\S]*?\r?\n---\r?\n/, '').trim()
    })
    scope.effect(() => remove)
  })
  const { service, dispose } = createService(ctx.llm, 90000, ctx,()=>skillScope)
  ctx.effect(() => dispose)
  ctx.provide(key, service)
  ctx.typert.register({
    package: name, face: 'host', schemas: [], invocations,
    model: { services: [], events: [], objects: [] }
  })
}
