import { templates, defaults, labels, options } from './templates.js'

const priority = [
  44,43,38,39,40,41,32,9,10,4,3,8,6,7,26,28,29,31,36,35,33,30,16,24,22,34,25,23,
  21,20,19,37,18,15,14,12,13,17,11,1,27,5,2,42
].map(n=>options[n-1].id)
const scopeLabels = { front:'前端', back:'后端', full:'全栈' }
const readOnly = /只读|仅检查|只检查|不要修复|(?:不要|禁止|不)(?:修改|改|写)(?:文件|代码|实现|业务|[，。！,\s]|$)|read.only/i
const follow = /继续|接着|下一步|续接|上次|恢复上下文|接下来|未完成任务|resume|continue|go on/i
const lowInfo = /^(?:请|麻烦|帮我|再|就|好[的啊]?|嗯|你)?(?:做一下|处理一下|优化一下|改一下|完善一下|搞一下|搞定|开始|执行|试试|可以|来吧|看看|继续|然后呢)?[。！!？? ]*$/i

function scopeOf(text) {
  if (/全栈|前后端|跨端|联调|full.stack/i.test(text)) return 'full'
  const front=/前端|页面|界面|组件|交互|浏览器|样式|布局|表单|按钮|弹窗|视口|frontend|\bui\b|react|vue|css/i.test(text)
  const back=/后端|服务端|接口|服务层|数据[库表]|索引|事务|鉴权|缓存|服务器|backend|api\b|sql\b/i.test(text)
  if (front && back) return 'full'
  return front ? 'front' : back ? 'back' : null
}
function typical(id) {
  const n=Number(id.slice(1))
  return n>=11 && n<=17 ? 'front' : n>=18 && n<=25 ? 'back' : 'full'
}
function matches(text) {
  const explicit=text.match(/\bP(0[1-9]|[1-3]\d|4[0-4])\b/i)?.[0]?.toUpperCase()
  if (explicit) return [explicit]
  return priority.filter(id=>templates[id].pattern.test(text))
}

function byProgress(change) {
  if (change.total) {
    if (change.done===change.total) return 'P33'
    const task=matches(change.next)[0]
    if (['P28','P29','P30','P31','P32','P33','P34'].includes(task)) return task
    return 'P27'
  }
  if (!change.proposal) return 'P05'
  if (!change.specs) return 'P06'
  return change.design ? 'P08' : 'P07'
}
function referenced(text,changes) {
  const tokens=new Set(text.toLowerCase().split(/[^a-z0-9_-]+/))
  return changes.filter(c=>tokens.has(c.id.toLowerCase()))
}

export function plan(request, {history=[],changes=[]}={}) {
  const draft=request.draft.trim()
  const pinned=request.template || (request.stage!=='auto' && defaults[request.stage])
  const stated=referenced(draft,changes)
  // A change identifier like "add-release-notes" is a reference, not a release request.
  const intent=draft.replace(/[a-z0-9_-]+/gi,word=>stated.some(c=>c.id.toLowerCase()===word.toLowerCase())?' ':word)
  const hits=matches(intent)
  const manualId=pinned && (request.template || hits.find(id=>templates[id].stage===request.stage) || pinned)
  const recent=history.map(({text,user})=>({text,user,id:matches(text).find(x=>x!=='P42'),scope:scopeOf(text)}))
  const previous=recent.find(r=>r.user && r.id) || recent.find(r=>r.id || r.scope)
  const continuation=follow.test(intent)
  const topic=stated.length ? stated : recent.map(r=>referenced(r.text,changes)).find(a=>a.length) || []
  const selected=topic.length===1 ? topic[0] : changes.length===1 ? changes[0] : null
  const direct=hits.find(id=>id!=='P42' || /\bP42\b/i.test(intent))
  const onlyRead=readOnly.test(draft)
  const restricted=onlyRead && !['explore','verify','diagnose','grill'].includes(templates[direct]?.stage)
  const sourceScope=scopeOf(intent)
  function choice(id, reason, change=null) {
    const t=templates[id]
    const scope=request.scope!=='auto' ? request.scope :
      sourceScope || scopeOf(change?.next || '') || (continuation && previous?.scope) || typical(id)
    const status=change ? change.id+' · '+change.done+'/'+change.total+(change.number?' · 下一项 '+change.number:'') : ''
    return {id,stage:t.stage,scope,title:t.title,label:labels[t.stage]+' · '+scopeLabels[scope]+' · '+id,
      reason, status, readOnly:onlyRead}
  }
  const resolved=(id,reason,change,locked=true)=>({choices:[choice(id,reason,change)],locked})
  if (manualId) return resolved(manualId,'手动指定')
  if (restricted) return resolved('P33','原文限定只读',continuation ? selected : null)
  if (direct && !(continuation && direct==='P27' && !/\bP27\b/i.test(intent) && (selected || changes.length>1))) {
    const locked=onlyRead || /\bP(?:0[1-9]|[1-3]\d|4[0-4])\b/i.test(draft) || ['P01','P02','P03','P04','P09','P10','P29','P31','P33','P34','P35','P36'].includes(direct)
    return resolved(direct,'当前输入',continuation || stated.length ? selected : null,locked)
  }
  if (continuation) {
    if (selected) return resolved(byProgress(selected),topic.length && !stated.length ? '会话与变更进度' : 'OpenSpec 进度',selected)
    if (changes.length>1) return {locked:true,choices:(topic.length ? topic : changes).map(c=>choice(byProgress(c),'选择要继续的变更',c))}
    if (previous?.id && !['P35','P36'].includes(previous.id)) return resolved(previous.id,'最近会话')
    if (/续接|恢复上下文/.test(intent) && /[a-z][\w]*[-_]\w+/i.test(intent)) return resolved('P42','恢复指定任务')
    return {locked:true,choices:[choice('P42','先恢复进度'),choice('P02','先澄清目标')]}
  }
  if (!lowInfo.test(draft) && /新增|添加|增加|加上|支持|功能|模块|需求|feature/i.test(draft))
    return resolved('P05','功能规划',null,false)
  const ids=['P02',previous?.id && !['P35','P36'].includes(previous.id) ? previous.id : 'P01','P05']
  return {locked:lowInfo.test(draft),choices:[...new Set(ids)].map(id=>choice(id,'意图待确认'))}
}

// Only structured hints reach the provider. The change name and task text stay on the host.
export function modelGuide(route) {
  const primary=route.choices[0]
  const progress=primary.status.split(' · ')[1]
  const hints=route.choices.slice(0,4).map(c=>c.id+'/'+c.scope).join('、')
  return [
    '同时识别开发意图并改写。候选为 '+hints+'。'+(progress?'已勾选/总数 '+progress+'。':''),
    route.locked ? '固定使用 '+primary.id+' '+primary.title+'。' : '按语义选择最合适的模板。不要将模糊输入当成实施、部署或归档许可。',
    '仅返回 JSON 对象 {"id":"'+primary.id+'","scope":"'+primary.scope+'","confidence":"high","brief":"任务正文"}。scope 取 front、back 或 full，无法确定模板时 confidence 用 low。brief 只写用户任务，不含候选、分类或模板流程。',
    route.locked ? '' : options.map(t=>t.id+' '+t.title).join('；')
  ].join('\n')
}

export function refine(request, route, value) {
  if (route.locked || !value || typeof value.id!=='string' || !Object.hasOwn(templates,value.id) ||
      !Object.hasOwn(scopeLabels,value.scope) || typeof value.scope!=='string' ||
      !['high','low'].includes(value.confidence)) return route
  const id=value.id
  // A provider cannot promote a draft to release, archive or implementation without a local cue.
  if (['P27','P35','P36'].includes(id) && id!==route.choices[0].id) return route
  const scope=request.scope!=='auto' ? request.scope : scopeOf(request.draft) || value.scope
  const next=plan({...request,scope,template:id}).choices[0]
  next.reason='模型语义识别'
  next.status=route.choices[0].status
  if (value.confidence==='high') return {choices:[next]}
  const others=route.choices.filter(c=>c.id!==id)
  if (!others.length) others.push(plan({...request,template:id==='P02'?'P01':'P02'}).choices[0])
  return {choices:[next,...others.slice(0,2)]}
}
