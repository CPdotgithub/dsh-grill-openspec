import { compose, instructions, valid } from './prompt.js'
import { contextFor } from './context.js'
import { plan, refine, modelGuide } from './routing.js'
import { options, labels, templates } from './templates.js'
import { readFileSync } from 'node:fs'
import { updater } from './updates.js'

export const name = 'dsh-grill-openspec'
export const inject = ['typert', 'llm', 'workspaceRegistry', 'sessions', 'profileContext', 'pluginManager']
const key = 'grillSpec'
const codec = { mode: 'src-json' }
const invocations = ['catalog', 'optimize', 'updates'].map(method => ({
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
  const choices=route.choices.map(choice=>({...choice,...meta,text:compose({...choice,length:request.length},brief)}))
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
    const extraWork=chosen.choices.some(c=>['design','explore','verify','grill','propose'].includes(c.stage))
      && /并实现|直接实现|立即部署|提交代码|开始编码/.test(text) && !/实现|部署|提交代码|编码/.test(draft)
    if(request.length && (needsOriginal(draft,text) || extraWork))
      return output(chosen,draft,request,{...meta,reason:'为保留原文限制，仅套用模板'})
    return output(chosen,text,request,meta)
  }
  signal.throwIfAborted()
  let answer = '', finish
  for await (const chunk of call.stream({
    ...call.config, system: instructions(auto ? request : {...primary,length:request.length})+'\n'+
      (auto ? modelGuide(route) : '只输出改写后的任务正文，勿重复以下模板。'+templates[primary.id].guide), signal, purpose: 'grill-openspec',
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
  if (typeof value?.brief!=='string' || !value.brief.trim() || /^\s*\//.test(value.brief)) return {error:'incomplete'}
  return render(refine(request,route,value),value.brief.trim())
}

export function createService(llm, timeout = 90000, host) {
  const updates=updater(host)
  const closing = new AbortController()
  let running = 0
  const service = {
    ctx: host,
    [Symbol.for('cordis.tracker')]: {property:'ctx',associate:key},
    async updates(request) {return updates(this.ctx?.invocation,request)},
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
          contextFor(host, this.ctx?.invocation, request, signal)
            .catch(()=>({}))
            .then(data=>{ signal.throwIfAborted(); context=data; return generate(llm,request,signal,context) }),
          new Promise(resolve => signal.addEventListener('abort', () => resolve({ error: 'timeout' }), { once: true }))
        ])
        if (deadline.aborted && !caller?.aborted && !closing.signal.aborted && request.effort && request.provider) {
          const local=output(plan(request,context),request.draft,request)
          return {fallback:'timeout',choices:local.choices || [local]}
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
  ctx.inject(['skills'], scope => {
    const markdown = readFileSync(new URL('./skills/grill-openspec/SKILL.md', import.meta.url), 'utf8')
    const remove = scope.skills.register({
      name: 'grill-openspec', source: 'runtime',
      description: 'Grill with Docs 需求访谈、术语与 ADR、前后端契约和 OpenSpec 变更',
      invocation: { userInvocable: true, modelInvocable: false },
      content: markdown.replace(/^---[\s\S]*?\r?\n---\r?\n/, '').trim()
    })
    scope.effect(() => remove)
  })
  const { service, dispose } = createService(ctx.llm, 90000, ctx)
  ctx.effect(() => dispose)
  ctx.provide(key, service)
  ctx.typert.register({
    package: name, face: 'host', schemas: [], invocations,
    model: { services: [], events: [], objects: [] }
  })
}
