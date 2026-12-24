import { compose, instructions, valid } from './prompt.js'
import { contextFor } from './context.js'
import { plan, refine, modelGuide } from './routing.js'
import { options, labels, templates } from './templates.js'
import { readFileSync } from 'node:fs'

export const name = 'dsh-grill-openspec'
export const inject = ['typert', 'llm', 'workspaceRegistry', 'sessions']
const key = 'grillSpec'
const codec = { mode: 'src-json' }
const invocations = ['catalog', 'optimize'].map(method => ({
  id: name + '#' + method, service: key, namespace: key, method,
  invocation: { kind: 'direct' }, result: codec, cancellation: { parameter: 'signal' },
  parameters: method === 'catalog' ? [] : [{ name: 'request', wire: 'request', source: 'json', codec }]
}))

async function modelsFor(llm, provider) {
  return (await llm.listModels(provider)).filter(m => !m.inputModalities || m.inputModalities.includes('text'))
}

function output(route,brief) {
  const choices=route.choices.map(choice=>({...choice,text:compose(choice,brief)}))
  return choices.length===1 ? choices[0] : {choices}
}

export async function generate(llm, request, signal, context={}) {
  if (!valid(request)) return { error: 'invalid' }
  const { provider, model, draft } = request
  const route=plan(request,context)
  if (provider === '' && model === '') return output(route,draft)
  const auto=request.stage==='auto' && !request.template
  const primary=route.choices[0]
  if (typeof provider !== 'string' || !provider || typeof model !== 'string' || !model ||
      !llm.listProviders().some(p => p.id === provider) ||
      !(await modelsFor(llm, provider)).some(m => m.id === model)) return { error: 'model' }
  signal.throwIfAborted()
  const call = await llm.prepareCall({ provider, model, maxTokens: 4096 }, signal)
  signal.throwIfAborted()
  let answer = '', finish
  for await (const chunk of call.stream({
    ...call.config, system: instructions(auto ? request : primary)+'\n'+
      (auto ? modelGuide(route) : templates[primary.id].guide), signal, purpose: 'grill-openspec',
    messages: [{ role: 'user', content: [{ type: 'text', text: draft }] }]
  })) {
    signal.throwIfAborted()
    if (chunk.type === 'block-end' && chunk.block.type === 'text') answer += chunk.block.text
    if (chunk.type === 'finish') finish = chunk.reason.kind
    if (answer.length > 20000 || chunk.type === 'tool-call-delta') return { error: 'incomplete' }
  }
  if (finish !== 'stop' || !answer.trim() || /^\s*\//.test(answer)) return { error: 'incomplete' }
  if (!auto) return output(route,answer.trim())
  let value
  try { value=JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,'')) }
  catch {
    // Some providers ignore the routing envelope. Keep a plain rewrite, never insert broken JSON.
    if (/^\s*[{\x60\[]/.test(answer)) return {error:'incomplete'}
    return output(route,answer.trim())
  }
  if (typeof value?.brief!=='string' || !value.brief.trim() || /^\s*\//.test(value.brief)) return {error:'incomplete'}
  return output(refine(request,route,value),value.brief.trim())
}

export function createService(llm, timeout = 90000, host) {
  const closing = new AbortController()
  let running = 0
  const service = {
    ctx: host,
    [Symbol.for('cordis.tracker')]: {property:'ctx',associate:key},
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
      const signal = AbortSignal.any([closing.signal, AbortSignal.timeout(timeout), ...(caller ? [caller] : [])])
      try {
        signal.throwIfAborted()
        return await Promise.race([
          contextFor(host, this.ctx?.invocation, request, signal)
            .catch(()=>({}))
            .then(context=>{ signal.throwIfAborted(); return generate(llm,request,signal,context) }),
          new Promise(resolve => signal.addEventListener('abort', () => resolve({ error: 'timeout' }), { once: true }))
        ])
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
