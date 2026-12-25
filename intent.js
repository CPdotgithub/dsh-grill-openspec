// Keep intent checks independent of template selection and of provider APIs.
export function asksAboutExamples(text) {
  return /(?:能否|能不能|能|可以|是否).{0,12}(?:识别|匹配|区分).{0,10}(?:吗|么|[?？])|(?:能否|是否能|能不能)(?:自动)?识别/.test(text)
}

const question=/是否|可否|能否|能不能|可不可以|为什么|怎么回事|[?？]|[吗么][。！\s]*$/
const uncertain=/好像|似乎|可能|疑似|怀疑|感觉|看起来|貌似/
const preference=/希望|优先|尽量|倾向|最好|更想|偏好/
const gate=/通过后|成功后|确认后|完成后|仅在|除非|前提|如果|才能|之后再|未经|批准后|同意后/
const limit=/不要|不改|不需要|不用|不允许|不能|不得|禁止|只读|仅限|只在|只[能需保准做用]|暂不|无需|必须|不连接|不修改|不上传|不执行|不发布|不写|别再|仅[在保做]|must not|do not|without/i
const narrowing=/限定(?:前端|后端)|范围为(?:前端|后端|全栈)|仅(?:前端|后端|全栈)|仅(?:做|写|修改|改动)(?:前端|后端)|OpenSpec\s*·|只完成指定的一项|按已批准变更/

export function intentOf(text) {
  if (asksAboutExamples(text)) return 'examples'
  if (question.test(text) && !/^(?:好的?[，, ]*)?按(?:照)?.{0,12}(实现|实施|开发)/.test(text)) return 'question'
  if (uncertain.test(text) && /问题|失败|没有|不生效|异常|慢/.test(text)) return 'observation'
  if (/暂不.{1,40}[，,。]\s*(只|仅)准备/.test(text)) return 'boundary'
  return ''
}

// For sensitive clauses only allow typography, list markers and light polishing.
// Compare per item so a condition cannot migrate between two otherwise valid tasks.
export function cleanSpeech(s) {
  if (/[「“\x60"]|https?:|[\\/]/.test(s)) return s
  return s.replace(/^已这套(?=.{0,10}(范式|方法|流程|方案))/,'以这套').replace(/^(开源|支持|适配|更新)\1/,'$1').replace(/(^|[\s，,])让后/g,'$1然后')
    .replace(/(\S) +de +(?=下方|上方|里面)/g,'$1的').replace(/(\S) {2,}(?=\S)/g,'$1 ')
}
function compact(s) {
  return cleanSpeech(s).replace(/^还有\s*(?=\n)/,'')
    .replace(/[\s，。；、：,;:！？?!“”「」]/g,'').replace(/^(?:请|帮我|麻烦|好的)/,'')
}
function material(s) {
  return compact(s).replace(/(?:另外|然后|并且|同时|还有|顺便|也要|要能|可以|需要|支持|增加|新增|添加|补充|入口|请|的)/g,'')
}
export function changedIntent(source, target, multiple=false) {
  if (/[「“\x60"]/.test(source) && source!==target) return true
  if (question.test(source)!==question.test(target)) return true
  if (compact(source)===compact(target)) return false
  if (/不|未|无须|无需|别再|并非|拒绝/.test(source+target)) return true
  if ((target.match(/前端|后端|服务端|全栈/g)||[]).some(scope=>!source.includes(scope))) return true
  if (/(?:^|[^a-z])(?:no|never|only|without|not|must|after|before|maybe|possibly|prefer)\b/i.test(source)) return true
  if (narrowing.test(target) && !narrowing.test(source)) return true
  const introduced=target.match(/\bP\d\d\b|发布|部署|上线|删除|归档|实施|实现|修改|提交|修复|写入|覆盖|推荐|验收点|待确认|OpenSpec|[0-9]+(?:\.[0-9]+)*%?/gi) || []
  if (introduced.some(token=>!source.includes(token))) return true
  if ([question,uncertain,preference,limit,gate].some(rule=>rule.test(source)||rule.test(target))) return true
  if (/保留|仅|兼容|默认|本机|本地|私有|加密|优先|先.{1,30}再/.test(source)) return true
  if (multiple || /[，,；;\n、]|以及|还要|并且|同时|也要|和|与|且|再|并|另外|然后|让后/.test(source)) {
    const before=material(source), after=material(target)
    if (!before || !after) return true
    // Check substantive words in order, allowing short connective additions.
    let pos=0
    for(const ch of before) {
      const next=after.indexOf(ch,pos)
      if(next<0) return true
      pos=next+ch.length
    }
    if(after.length>before.length+Math.max(4,before.length*0.25)) return true
  }
  return false
}
