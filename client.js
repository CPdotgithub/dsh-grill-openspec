window.__ModuleLoader__.load({
  id: 'dsh-grill-openspec',
  factory(require) {
    const { createElement: h, useState, useRef, useLayoutEffect } = require('react')
    const prefKey = 'dsh-grill-openspec:2'
    const version='1.3.0'
    const releasePage='https://github.com/CPdotgithub/dsh-grill-openspec/releases'
    const updateErrors={
      network:'无法访问发布文件，请稍后重试。',busy:'正在更新，请稍候。',owner:'只有 DSH 主机所有者可以更新。',
      stale:'版本已变化，请重新检查。',restart:'请重启 DSH 后再检查。',unsupported:'当前宿主不支持内置更新。',
      checksum:'安装包校验失败，已停止。',restored:'未能更新，已保留或恢复原版本。',
      repair:'更新未完成，请在插件管理器重新安装原版本。'
    }
    const basicStages = {
      auto: 'Auto · 自动识别',
      grill: '需求访谈 · Grill with Docs', propose: '编写规格 · Propose',
      apply: '按规格实施 · Apply', verify: '只读验收 · Verify', fix: '修复缺陷 · Fix'
    }
    const scopes = { auto:'Auto · 自动识别', full: '全栈', front: '前端', back: '后端' }
    const efforts = {
      fast:'快速 · 优先关闭思考', adaptive:'自适应 · 复杂需求用低思考',
      off:'关闭思考', low:'低思考', high:'高思考', max:'最大思考', default:'模型默认'
    }
    const lengths = {short:'精简', standard:'标准 · 按任务调整', detailed:'详细'}
    const errors = {
      effort:'这个模型不支持所选思考深度，请选择快速或模型默认。',
      invalid: '请输入 1 至 12000 字的普通文本。',
      model: '模型不可用，请在优化设置中选择其他模型或本地模板。',
      timeout: '优化超时，原文已保留。',
      failed: '优化失败，请检查 DSH 连接和模型配置。',
      busy: '当前请求较多，请稍后再试。',
      incomplete: '模型未返回完整正文，请重试或换用其他模型。'
    }
    function loadPrefs() {
      let p, legacy
      try {
        p = JSON.parse(localStorage.getItem(prefKey))
        legacy = JSON.parse(localStorage.getItem('dsh-grill-openspec:1'))
      } catch {}
      const route=p?.route ?? legacy?.route
      return {
        scope: Object.hasOwn(scopes, p?.scope) ? p.scope : 'auto',
        stage: /^(auto|grill|explore|propose|apply|verify|fix|design|ui|performance|diagnose|release|archive|experiment|maintain|resume)$/.test(p?.stage) ? p.stage : 'auto',
        template: /^P(0[1-9]|[1-3]\d|4[0-4])$/.test(p?.template) ? p.template : '',
        context: p?.context!==false,
        autoCheck:p?.autoCheck!==false,
        route: typeof route === 'string' ? route : 'flash',
        effort: Object.hasOwn(efforts,p?.effort) ? p.effort : 'fast',
        length: Object.hasOwn(lengths,p?.length) ? p.length : 'standard'
      }
    }

    const css = `
    .gso{display:inline-flex;align-items:center;flex:none;gap:1px;font:inherit;color:var(--dsw-alias-label-secondary,inherit)}
    .gso button{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 6px;font:inherit;font-size:12px;color:inherit;background:none;border:0;border-radius:8px;cursor:pointer;white-space:nowrap}
    .gso button:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.13))}
    .gso button:disabled{opacity:.45;cursor:default}
    .gso button:focus-visible,.gso select:focus-visible{outline:2px solid #668ff9;outline-offset:1px}
    .gso .gso-opt svg{color:var(--dsw-alias-state-business-primary,#5181ea)}
    .gso .gso-more{padding:0 4px}
    .gso dialog{box-sizing:border-box;width:min(370px,92vw);max-height:86vh;overflow:auto;padding:21px;margin:auto;background:var(--dsw-alias-bg-base,Canvas);color:var(--dsw-alias-label-primary,CanvasText);border:1px solid #8884;border-radius:18px;box-shadow:0 12px 70px #0003;line-height:1.55;text-align:left;white-space:normal}
    .gso dialog::backdrop{background:#10182744}
    .gso header{display:flex;justify-content:space-between;align-items:center;font-size:16px;font-weight:600}
    .gso label{display:grid;gap:6px;margin-top:15px;font-size:13px}
    .gso select{font:inherit;padding:8px;border:1px solid #8886;border-radius:8px;width:100%;min-width:0;color:inherit;background:transparent}
    .gso option{background:Canvas;color:CanvasText}
    .gso .gso-switch{display:flex;align-items:center;gap:8px;cursor:pointer}
    .gso .gso-switch input{width:16px;height:16px;accent-color:#245dcc}
    .gso .gso-choice{display:grid;justify-content:start;text-align:left;width:100%;height:auto;white-space:normal;overflow-wrap:anywhere;padding:12px;border:1px solid #8885;margin-top:9px;font-size:13px}
    .gso .gso-choice small{opacity:.75;font-size:12px}
    .gso .gso-badge{font-size:11px;color:var(--dsw-alias-state-business-primary,#4070dd)}
    .gso .gso-new{width:7px;height:7px;background:#ef4949;border-radius:50%}
    .gso .gso-updates{border-top:1px solid #8884;margin:15px 0;padding-top:12px;font-size:13px}
    .gso .gso-updates button{border:1px solid #8886;margin-right:8px;padding:0 10px}
    .gso .gso-updates a{color:inherit;text-decoration:underline}
    .gso p{font-size:12px;opacity:.8;margin:14px 0;overflow-wrap:anywhere}
    .gso .gso-done{background:#245dcc;color:white;float:right;height:34px;padding:0 18px}
    .gso .gso-note{position:absolute;bottom:calc(100% + 5px);right:0;z-index:10;min-width:180px;max-width:min(330px,70vw);padding:9px 12px;border:1px solid #8884;background:Canvas;color:CanvasText;border-radius:10px;box-shadow:0 4px 20px #0002;font-size:12px;white-space:normal;cursor:pointer}
    @media(max-width:820px){.gso .gso-caption{display:none}.gso .gso-opt{padding:0 3px}}
    `
    function panelField(title, items, value, change) {
      return h('label', null, title, h('select', { value, onChange: e => change(e.target.value) },
        Object.entries(items).map(([id,label]) => h('option',{value:id,key:id},label))))
    }
    const svg = (d, size=16) => h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',
      stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d}))

    function Optimizer({useInput, inputActions, locked, rpc, sessionModel, sessionId}) {
      const input = useInput(s => s)
      const [prefs, setPrefs] = useState(loadPrefs)
      const [models, setModels] = useState({})
      const [library, setLibrary] = useState({templates:[],stages:{}})
      const [pending, setPending] = useState(null)
      const [hint, setHint] = useState('')
      const [busy, setBusy] = useState(false)
      const [undo, setUndo] = useState(null)
      const [note, setNote] = useState('')
      const [release,setRelease]=useState({})
      const [operation,setOperation]=useState('')
      const [notice,setNotice]=useState('')
      const [confirmVersion,setConfirmVersion]=useState('')
      const updating=useRef(false)
      async function update(action) {
        if(updating.current) return
        updating.current=true
        setOperation(action)
        setNotice('')
        setConfirmVersion('')
        try {
          const result=await rpc('updates',{request:{action,version:confirmVersion}},new AbortController().signal)
          if(result.error) {
            if(action!=='auto') setNotice(updateErrors[result.error] || '请重新检查。')
            if(result.error==='stale') setRelease({})
          } else if(result.installed || result.restart) {
            setRelease({restart:true})
            setNotice(result.installed?'已安装 v'+result.installed+'，请重启当前 DSH。':updateErrors.restart)
          } else {
            setRelease(result)
            if(action==='check' && !result.available) setNotice('已是最新正式版。')
          }
        } catch {if(action!=='auto') setNotice('连接中断，请刷新插件列表核对版本。')}
        finally {updating.current=false;setOperation('')}
      }
      useLayoutEffect(()=>{
        if(!prefs.autoCheck) return
        const timer=setTimeout(()=>update('auto'),1500)
        const daily=setInterval(()=>update('auto'),86400000)
        return ()=>{clearTimeout(timer);clearInterval(daily)}
      },[prefs.autoCheck])
      const dialog = useRef(null), active = useRef(null), catalog = useRef(null)
      const current = useRef()
      current.current = { input, locked }
      useLayoutEffect(() => () => {
        active.current?.abort()
        catalog.current?.abort()
      }, [])
      useLayoutEffect(() => {
        if (undo && input.draft !== undo.next) setUndo(null)
      }, [input.draft, undo])
      useLayoutEffect(() => {
        if (pending && !dialog.current.open) dialog.current.showModal()
      },[pending])
      useLayoutEffect(() => {
        if (!note) return
        const timer = setTimeout(() => setNote(''), 6000)
        return () => clearTimeout(timer)
      }, [note])
      function change(part) {
        const next = { ...prefs, ...part }
        setPrefs(next)
        try { localStorage.setItem(prefKey, JSON.stringify(next)) }
        catch { setHint('当前环境仅本次会话生效。') }
      }
      async function settings() {
        setConfirmVersion('')
        setNote('')
        setPending(null)
        dialog.current.showModal()
        catalog.current?.abort()
        const c = catalog.current = new AbortController()
        setHint('正在读取 DSH 模型…')
        try {
          const result = await rpc('catalog', {}, c.signal)
          if (c.signal.aborted) return
          setLibrary({templates:result.templates || [],stages:result.stages || {}})
          setModels(Object.fromEntries(result.models.map(m => [JSON.stringify([m.provider,m.model]),m.label])))
          setHint(result.models.length ? '' : '暂无模型，可先选本地模板，或在 DSH 设置中添加模型。')
        } catch { if (!c.signal.aborted) setHint('无法读取模型列表，可使用本地模板。') }
      }
      function replace(before, next) {
        const now = current.current
        if (now.locked || now.input.phase !== 'plain' || now.input.draft !== before.draft ||
            now.input.draftRev !== before.draftRev || now.input.occurrences.length) return false
        return inputActions.insertText(next,{ start:0, end:before.draft.length, draftRev:before.draftRev })
      }
      function accept(before,result) {
        if (pending) dialog.current.close()
        if (!replace(before,result.text)) return setNote('草稿已变化，未覆盖新内容。')
        const summary=[result.label,result.title,result.reason,result.status,result.model,
          result.effort==='none'?'关闭思考':efforts[result.effort],result.ms!=null ? (result.ms/1000).toFixed(1)+' 秒' : ''].filter(Boolean).join(' · ')
        setUndo({original:before.draft,next:result.text,id:result.id,summary})
        if (summary) setNote(summary)
      }
      async function optimize() {
        if (active.current) {
          active.current.abort()
          active.current = null
          setBusy(false)
          setNote('已取消，保留当前草稿。')
          return
        }
        if (locked || input.phase !== 'plain' || input.occurrences.length || /^\s*\//.test(input.draft) || /^\s*>/m.test(input.draft))
          return setNote('请使用普通文本，命令和引用不会被改写。')
        if (!input.draft.trim() || input.draft.length > 12000) return setNote(errors.invalid)
        setNote('')
        let route
        if (prefs.route === 'session' || prefs.route === 'flash') {
          const selection = sessionModel()
          if (!selection) return settings()
          route = [selection.provider, selection.model]
        } else if (prefs.route === 'local') route = ['', '']
        else {
          try { route = JSON.parse(prefs.route) } catch { return settings() }
          if (!Array.isArray(route) || !route[0] || !route[1]) return settings()
        }
        const c = active.current = new AbortController()
        setBusy(true)
        try {
          const request = { stage:prefs.stage, scope:prefs.scope, draft:input.draft, provider:route[0], model:route[1],
            preferFlash:prefs.route==='flash',effort:prefs.effort,length:prefs.length,
            ...(prefs.template ? {template:prefs.template} : {}),
            ...(prefs.stage==='auto' && !prefs.template && prefs.context ? {sessionId} : {context:false}) }
          const result = await rpc('optimize', {request}, c.signal)
          if (c.signal.aborted) return
          if (current.current.input.draftRev!==input.draftRev) return setNote('草稿已变化，未覆盖新内容。')
          if (result.choices?.length) return setPending({before:input,choices:result.choices,fallback:result.fallback})
          if (!result.text) return setNote(errors[result.error] || errors.failed)
          accept(input,result)
        } catch { if (!c.signal.aborted) setNote(errors.failed) }
        finally {
          if (active.current === c && !c.signal.aborted) {
            active.current = null
            setBusy(false)
          }
        }
      }
      const routes = {flash:'优先 Flash · 同一供应商',session:'跟随当前会话',local:'本地模板 · 不调用模型', ...models}
      const stages = {...basicStages,...library.stages}
      const templates = {'':'按阶段匹配',...Object.fromEntries(library.templates.map(t=>[t.id,t.id+' · '+t.title]))}
      if (prefs.template && !templates[prefs.template]) templates[prefs.template]=prefs.template
      const auto=prefs.stage==='auto' && !prefs.template
      const caption=undo?.id || prefs.template || (auto ? 'Auto' : '')
      if (!Object.hasOwn(routes,prefs.route)) routes[prefs.route] = '已选模型 · 暂未加载'
      const title = busy ? '取消优化' : '优化提示词'
      return h('div',{className:'gso'},
        h('style',null,css),
        h('button',{className:'gso-opt',type:'button','aria-label':title,disabled:locked && !busy,
          title:undo?.summary || [title,stages[prefs.stage] || prefs.stage,scopes[prefs.scope],routes[prefs.route]].join(' · '),onClick:optimize},
          svg(busy ? 'M6 6h12v12H6z' : 'M10 3Q10 12 2 12Q10 12 10 21Q10 12 18 12Q10 12 10 3ZM19 2v6m-3-3h6m-3 11v5m-2.5-2.5h5'),
          h('span',{className:'gso-caption'},busy?'取消':'优化'),
          !busy && caption && h('span',{className:'gso-badge gso-caption'},caption)),
        h('button',{type:'button',className:'gso-more',title:release.available?'有新版本 · 打开优化设置':'优化设置','aria-label':'优化设置',onClick:settings,disabled:busy},svg('m6 9 6 6 6-6',13),
          release.available && h('span',{className:'gso-new','aria-label':'有新版本'})),
        undo && input.draft === undo.next && h('button',{type:'button',title:'撤销优化','aria-label':'撤销优化',disabled:busy || locked,
          onClick:()=>{ if (replace(input,undo.original)) {setUndo(null);setNote('')} else setNote('草稿已变化，未撤销。') }},svg('M4 10h10a6 6 0 0 1 0 12M4 10l6-6m-6 6 6 6')),
        note && h('span',{className:'gso-note',role:'status',onClick:()=>setNote('')},note),
        h('dialog',{ref:dialog,'aria-label':pending?'选择优化方向':'提示词优化设置',onKeyDown:e=>e.stopPropagation(),onClose:()=>{catalog.current?.abort();setPending(null)}},
          h('header',null,pending?'选择优化方向':'提示词优化',h('button',{type:'button','aria-label':'关闭',onClick:()=>dialog.current.close()},svg('m6 6 12 12M6 18 18 6'))),
          pending ? h('div',null,
            h('p',null,pending.fallback?'模型等待超时。可使用下方本地模板，关闭保留原文。':'有多个可能的方向。选择一项回填，关闭保留原文。'),
            pending.choices.map((item,i)=>h('button',{type:'button',key:i,className:'gso-choice',
              onClick:()=>accept(pending.before,item)},h('strong',null,item.label),h('small',null,item.title+' · '+(item.status || item.reason))))) :
          h('div',null,
          panelField('工作阶段',stages,prefs.stage,stage=>change({stage,template:''})),
          panelField('提示词模板',templates,prefs.template,template=>change({template,stage:library.templates.find(t=>t.id===template)?.stage || 'auto'})),
          panelField('项目范围',scopes,prefs.scope,scope=>change({scope})),
          panelField('优化模型',routes,prefs.route,route=>change({route})),
          prefs.route==='flash' && h('p',null,'优先使用当前供应商的 DeepSeek Flash。没有 Flash 时使用会话模型，不影响主对话。'),
          prefs.route!=='local' && panelField('优化思考深度',efforts,prefs.effort,effort=>change({effort})),
          panelField('提示词长度',lengths,prefs.length,length=>change({length})),
          auto && h('label',{className:'gso-switch'},h('input',{type:'checkbox',checked:prefs.context,onChange:e=>change({context:e.target.checked})}),'参考当前会话和 OpenSpec 进度'),
          auto && prefs.context && h('p',null,'点击优化时在主机分析近期消息和任务。只向优化模型提供分类线索及进度计数，不附带历史或文件原文。'),
          hint && h('p',{role:'status'},hint),
          h('p',null,prefs.route==='local'?'仅在 DSH 主机套用模板，不请求模型。':'当前草稿会发给所选模型，可能产生费用。'),
          h('section',{className:'gso-updates'},
            h('strong',null,'关于与更新 · v'+version),
            release.available && h('strong',null,' → v'+release.latest),
            h('label',{className:'gso-switch'},h('input',{type:'checkbox',checked:prefs.autoCheck,onChange:e=>change({autoCheck:e.target.checked})}),'每天自动检查 GitHub 更新'),
            h('p',{role:'status'},operation==='install'?'正在校验并安装，请勿退出 DSH。':operation?'检查中…':notice || '仅检查版本，不自动安装。'),
            h('button',{type:'button',disabled:!!operation,onClick:()=>update('check')},'检查更新'),
            release.available && !confirmVersion && h('button',{type:'button',className:'gso-done',disabled:!!operation,onClick:()=>setConfirmVersion(release.latest)},'立即更新'),
            h('a',{href:releasePage+(release.latest?'/tag/v'+release.latest:''),target:'_blank',rel:'noreferrer'},'更新日志'),
            confirmVersion && h('div',null,
              h('p',null,'将从 GitHub 下载 v'+confirmVersion+' 并替换当前 DSH 配置中的插件。请先保存工作，安装后可能需要重启。'),
              h('button',{type:'button',onClick:()=>setConfirmVersion('')},'取消'),
              h('button',{type:'button',className:'gso-done',onClick:()=>update('install')},'确认安装'))),
          h('button',{type:'button',className:'gso-done',onClick:()=>dialog.current.close()},'完成'))))
    }
    function Entry(props) { return h(Optimizer, {...props, key:props.sessionId}) }
    return {
      inject:['slots','connection','modelDirectories'],
      apply(ctx) {
        const slot = 'conversation.input.right'
        ctx.slots.inject(slot, () => ctx.slots.register({
          name:slot, id:'grill-openspec',
          inject: sessionId => ({
            sessionId,
            sessionModel: () => ctx.modelDirectories.directoryFor(sessionId).store.getSnapshot().current,
            rpc: async (method,args,signal) => {
              const r = await ctx.connection.rpc.call('/api','grillSpec/'+method,{args},signal)
              if (!r.ok) throw new Error('RPC failed')
              return r.value
            }
          })
        },Entry))
      }
    }
  }
})
