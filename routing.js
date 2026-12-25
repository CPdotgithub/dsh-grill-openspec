import { templates, defaults, labels, options } from './templates.js'
import {personalMatch} from './personal.js'
import {asksAboutExamples} from './intent.js'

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
  const front=/前端|页面|界面|首页|主页|登录页|详情页|列表页|组件|交互|浏览器|样式|布局|表单|按钮|弹窗|视口|frontend|\bui\b|react|vue|css/i.test(text)
  const back=/后端|服务端|接口|服务层|数据[库表]|索引|事务|鉴权|缓存|服务器|backend|api\b|sql\b/i.test(text)
  if (front && back) return 'full'
  return front ? 'front' : back ? 'back' : null
}
function typical(id) {
  const n=Number(id.slice(1))
  return n>=11 && n<=17 ? 'front' : n>=18 && n<=25 ? 'back' : 'full'
}
export function skipInterview(text) {
  return /(?:不要|无需|不用|跳过|禁止|别)(?:再|先|自动|调用|使用|做|进行|启动|开启|需求|\s)*(?:grill|访谈|澄清|问我|追问)|(?:没有|未能|无法|没能|没)(?:自动|调用|加载|触发|\s)*grill/i.test(text)
}
function matches(text) {
  if (asksAboutExamples(text)) return ['P33']
  const explicit=text.replace(/\bP\d\d\s*[-–—~至]\s*P\d\d\b/gi,'').match(/\bP(0[1-9]|[1-3]\d|4[0-4])\b/i)?.[0]?.toUpperCase()
  if (explicit) return [explicit]
  const skip=skipInterview(text)
  const t=text.replace(/\s/g,'').replaceAll('让后','然后')
  if (/做一[套个].*(插件|应用|系统|工具).*(要求实现|需要实现)/.test(t) && !/先.{0,6}(访谈|澄清|追问)/.test(t)) return ['P27']
  if (/梳理.{0,12}(现有|已有|当前|已实现|现在|现状).{0,10}(功能|需求)|盘点.{0,8}功能/.test(t)) return ['P01']
  if (/方案调研|技术调研|调研.{0,12}(方案|选型|技术|竞品)|对比.{0,12}方案|有没有.{0,8}(成熟|更好).{0,5}方案|^调研(一下)?[。！]?$/.test(t)) return ['P03']
  if (!skip && /(?:梳理|理清|捋清|聊聊|捋一捋).{0,12}(需求|功能)|(?:需求|功能)梳理|理清思路/.test(t) && !/不要梳理|不用梳理|现有代码/.test(t)) return ['P02']
  if (/出个方案|出一份方案/.test(t)) return ['P07']
  if (/方案怎么样|评审.{0,6}方案/.test(t)) return ['P09']
  if (/是否测试|测试(了没|了吗|过吗)|验证过吗/.test(t)) return ['P33']
  if (/比.{0,8}(想象|预期).{0,4}慢|有点慢|太慢了|响应很慢/.test(t)) return ['P24']
  if (/(?:我发现|好像|为什么|怎么回事).{0,20}(问题|不对|没有|失败|不生效|异常|无法|不显示)/.test(t) && !/修复|修好/.test(t)) return ['P34']
  if (/(?:可不可以|是否可以|可否|能不能|能否).{0,6}(实现|支持|增加|做一个|开发)/.test(t)) return ['P03']
  if (/(?:按(?:照)?(?:你|您)?的?(?:建议|方案|计划)|按这个).{0,8}(?:实现|实施|开发)/.test(t) && !/(?:不|别|暂缓).{0,5}(实现|实施|开发)/.test(t)) return ['P27']
  if (!skip && /grill[- ]with[- ]docs|(?:先|帮我|请|开始|逐轮|逐个)(?:做|进行|帮我|向我|跟我|需求|一下|\s)*(?:访谈|澄清|问我|追问|提问)|我想(?:做|开发|搭建)一个/i.test(text)) return ['P02']
  return priority.filter(id=>(!skip || id!=='P02') && templates[id].pattern.test(text))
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

export function plan(request, {history=[],changes=[],personal=[]}={}) {
  const draft=request.draft.trim()
  const pinned=request.template || (request.stage!=='auto' && defaults[request.stage])
  const stated=referenced(draft,changes)
  // A change identifier like "add-release-notes" is a reference, not a release request.
  const intent=draft.replace(/[a-z0-9_-]+/gi,word=>stated.some(c=>c.id.toLowerCase()===word.toLowerCase())?' ':word)
  const excluded=/(?:不要|不允许|不需要|别|禁止|暂不|无需|不用|不再|不能|不)(?:自动|执行|直接|再|进行|\s)*(发布|上线|部署|归档|实现|实施|开发|修改|修复|编码)/g
  const negatives=Array.from(intent.matchAll(excluded),m=>m[1])
  const hits=matches(intent.replace(excluded,' '))
  const manualId=pinned && (request.template || hits.find(id=>templates[id].stage===request.stage) || pinned)
  const recent=history.map(({text,user})=>({text,user,id:matches(text).find(x=>x!=='P42'),scope:scopeOf(text)}))
  const previous=recent.find(r=>r.user && r.id) || recent.find(r=>r.id || r.scope)
  const continuation=follow.test(intent) || /^(?:好的?[，, ]*)?(?:接着做|继续|按这个来)|^(?:还有|另外|同时)/.test(intent)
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
  if(negatives.length && !direct && !onlyRead)
    return resolved('P42','核对原文限制')
  if(direct==='P02' && /^(请|帮我|先|再|\s)*梳理(一下)?功能[。！! ]*$/.test(intent) &&
     previous?.user && (previous.id==='P01'||/现有系统|已有功能|当前代码/.test(previous.text)))
    return resolved('P01','沿用上文的现状分析')
  if (/^(?:好[的啊]?|可以|同意|好的[，, ]*同意|没问题|嗯|行)[。！! ]*$/.test(draft))
    return {locked:true,choices:[choice('P42','确认上一步，先核对范围'),choice('P02','继续澄清')]}
  if (restricted) return resolved('P33','原文限定只读',continuation ? selected : null)
  if (direct==='P27' && /(?:实现|实施|开发)[\s\S]*?(测试|验证|验收)[\s\S]*?(?:通过|成功|完成)[\s\S]*?(?:发布|上线|部署)/.test(intent)
      && !/(不要|禁止|不用|不许|暂不|不再|无需|别).{0,10}(发布|上线|部署)/.test(intent)) {
    const route=resolved('P27','P27 → P33 → P35',selected)
    route.choices[0].sequence=true
    return {...route,local:true}
  }
  const learned=personalMatch(intent,personal)
  if (learned && (!direct || (learned.corrected && ['P02','P03','P07','P09','P24','P33','P34'].includes(direct))) && !onlyRead && !skipInterview(intent) &&
      !/\bP\d\d\b|发布|归档|删除|上线|部署|修复|不要|不用|禁止|不能/i.test(intent) && !continuation) {
    const primary=choice(learned.id,'个人口语词典')
    if (!direct && !learned.corrected && /^(我希望|我想做|我需要|我发现|我觉得|我感觉|好像|可否|能不能|可不可以|是否可以|有个问题)$/.test(learned.phrase))
      return {locked:true,local:true,choices:[primary,choice(learned.id==='P42'?'P02':'P42','先核对当前上下文')]}
    return {locked:true,local:true,choices:[primary]}
  }
  if (direct && !(continuation && direct==='P27' && !/\bP27\b/i.test(intent) && (selected || changes.length>1))) {
    const locked=onlyRead || /\bP(?:0[1-9]|[1-3]\d|4[0-4])\b/i.test(draft) || ['P01','P02','P03','P04','P09','P10','P27','P29','P31','P33','P34','P35','P36'].includes(direct)
      || (direct==='P24' && /有点慢|比.{0,8}(想象|预期).{0,4}慢/.test(draft))
    return resolved(direct,'当前输入',continuation || stated.length ? selected : null,locked)
  }
  if (continuation) {
    if (/^(还有|另外|同时)/.test(intent)) {
      if(previous?.user && ['P01','P02','P03','P07','P09','P24','P33','P34'].includes(previous.id))
        return resolved(previous.id,'补充上一项',selected)
      return resolved('P42','补充当前任务，先核对范围',selected)
    }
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
    route.locked ? '分类已确定，不把分类和范围写入正文。' : '按语义选择最合适的模板。不要将模糊输入当成实施、部署或归档许可。',
    '仅返回 JSON 对象 {"id":"'+primary.id+'","scope":"'+primary.scope+'","confidence":"high","brief":"任务正文"}。scope 取 front、back 或 full，无法确定模板时 confidence 用 low。brief 只写用户任务，不含候选、分类或模板流程。',
    '若有多件独立事项，将 brief 替换为 items 字符串数组，顺序与原文一致，每项一条、不含编号，由插件统一编号。候选模板只代表主要方向，不得丢弃其它事项。',
    route.locked ? '' : options.map(t=>t.id+' '+t.title).join('；')
  ].join('\n')
}

export function refine(request, route, value) {
  if (route.locked || !value || typeof value.id!=='string' || !Object.hasOwn(templates,value.id) ||
      !Object.hasOwn(scopeLabels,value.scope) || typeof value.scope!=='string' ||
      !['high','low'].includes(value.confidence)) return route
  const id=value.id
  if (id==='P02' && skipInterview(request.draft)) return route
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
