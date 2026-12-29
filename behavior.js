// Keep only closed categories. No previous reply text is persisted.
const situations={
  blocked:/测试失败|未通过|尚未解决|阻塞|无法继续|报错|失败原因|blocked|failed/i,
  question:/请确认|你希望|需要你选择|待确认|请你选择|你倾向|[?？]\s*$/,
  plan:/建议|推荐|可以考虑|下一步|可选方案|方案一|recommend|propose/i,
  result:/实测|对比结果|测试结果|命中率|准确率|耗时|benchmark|延迟/i,
  delivery:/已完成|已实现|已修复|已更新|测试通过|已发布|已安装|已生成|implemented|complete/i
}
export function situation(text){
  return Object.keys(situations).find(k=>situations[k].test(text))
}
export function validCounts(after,count){
  if(after===undefined)return true
  if(!after||typeof after!=='object'||Array.isArray(after))return false
  const rows=Object.entries(after)
  return rows.length>0 && rows.every(([k,n])=>Object.hasOwn(situations,k)&&Number.isSafeInteger(n)&&n>0)
    && rows.reduce((n,[,x])=>n+x,0)<=count
}
const directions={
  '落实具体建议':/按照?你|继续开发|直接做|接着做|好的继续|按方案|按这个|实现一下|帮我实现/,
  '优化并复测':/继续优化|再优化|复测|优化一下/,
  '实测或检查':/测试|验证|实测|帮我检查/,
  '定位问题':/为什么|怎么回事|问题|我发现|好像|有点慢/,
  '调研或比较':/调研|方案|有没有|是否可以|能不能|可否|对比/,
  '澄清需求':/梳理需求|梳理功能|我想开发|我想做/,
  '了解用法':/怎么用|怎么安装|如何使用|在哪/
}
function direction(text){
  return Object.keys(directions).find(k=>directions[k].test(text))
}
export function tendency(history,personal=[]){
  const kind=situation(history[0]?.text||'')
  if(!kind)return
  const votes=new Map()
  function add(text,n){
    const key=direction(text)
    if(key&&n)votes.set(key,(votes.get(key)||0)+n)
  }
  for(let i=1;i+1<history.length;i++){
    const m=history[i],prev=history[i+1]
    if(m.user&&!prev.user&&situation(prev.text)===kind)add(m.text,1)
  }
  // A scanned thread may also be in the live window. Do not sum both sources.
  const live=votes
  const saved=new Map()
  for(const e of personal){
    const key=direction(e.phrase)
    if(key&&e.after?.[kind])saved.set(key,Math.max(saved.get(key)||0,e.after[kind]))
  }
  for(const [key,n] of saved)live.set(key,Math.max(n,live.get(key)||0))
  const sorted=[...live].sort((a,b)=>b[1]-a[1])
  if(sorted[0]?.[1]>=2 && sorted[0][1]>sorted.slice(1).reduce((n,row)=>n+row[1],0))return sorted[0][0]
}
