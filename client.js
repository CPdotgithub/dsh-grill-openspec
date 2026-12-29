window.__ModuleLoader__.load({
  id: 'dsh-grill-openspec',
  factory(require) {
    const { createElement: h, useState, useRef, useLayoutEffect } = require('react')
    const prefKey = 'dsh-grill-openspec:2'
    const listeners=new Set()
    const feedbackKey='dsh-grill-openspec:feedback:1'
    function feedback() {
      const votes={}
      try {
        const saved=JSON.parse(localStorage.getItem(feedbackKey))
        for(const [id,value] of Object.entries(saved||{}))
          if(/^P(0[1-9]|[1-3]\d|4[0-4])$/.test(id) && Number.isInteger(value) && Math.abs(value)<=3)
            votes[id]=value
      } catch {}
      return votes
    }
    function recordVote(item,accepted) {
      if(!item?.id || item.collapsed || item.loading) return
      const votes=feedback()
      votes[item.id]=Math.max(-3,Math.min(3,(votes[item.id]||0)+(accepted?1:-1)))
      try {localStorage.setItem(feedbackKey,JSON.stringify(votes))} catch {}
    }
    const predictionModes={local:'本地预测 · 免费',flash:'DeepSeek Flash · 使用会话原文',off:'关闭'}
    const triggers={tab:'按 Tab 展开，再按 Tab 采纳',auto:'自动展开，按 Tab 采纳'}
    const predictionLengths={short:'精简 · 约 20 字',standard:'标准 · 约 40 字',long:'详细 · 约 100 字',auto:'自适应 · 按意图决定'}
    const version='1.10.0'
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
      fast:'快速 · 明确任务优先本地匹配', adaptive:'自适应 · 复杂需求用低思考',
      off:'关闭思考', low:'低思考', high:'高思考', max:'最大思考', default:'模型默认'
    }
    const lengths = {short:'精简', standard:'标准 · 按任务调整', detailed:'详细'}
    const errors = {
      cancelled:'已保留取消意图，不改写草稿。',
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
        prediction:Object.hasOwn(predictionModes,p?.prediction)?p.prediction:'local',
        trigger:p?.trigger==='auto'?'auto':'tab',
        predictionLength:Object.hasOwn(predictionLengths,p?.predictionLength)?p.predictionLength:'standard',
        dailyLimit:Number.isSafeInteger(p?.dailyLimit)&&p.dailyLimit>0?p.dailyLimit:0,
        autoCheck:p?.autoCheck!==false,
        preview:p?.preview===true,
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
    .gso dialog.gso-review{width:min(650px,94vw)}
    .gso-review .gso-source,.gso-review textarea{box-sizing:border-box;width:100%;padding:10px;white-space:pre-wrap;overflow-wrap:anywhere;background:transparent;color:inherit;border:1px solid #8885;border-radius:8px;font:inherit;line-height:1.55}
    .gso-review .gso-source{max-height:18vh;overflow:auto;margin-top:5px}
    .gso-review textarea{height:32vh;resize:vertical}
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
    .gso .gso-dict summary{cursor:pointer;font-weight:600;line-height:28px}
    .gso .gso-dict .gso-inline{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
    .gso .gso-dict .gso-inline label{margin:0}
    .gso .gso-dict .gso-pairs{max-height:210px;overflow:auto;margin:10px 0}
    .gso .gso-pairs label{grid-template-columns:minmax(85px,2fr) 3fr;align-items:center;margin:5px 0}
    .gso .gso-dict button{margin:4px 6px 4px 0}
    .gso .gso-dict progress{width:100%;accent-color:#245dcc}
    .gso .gso-transfer{margin:10px 0;padding:10px;border:1px solid #8885;border-radius:10px}
    .gso .gso-transfer input{box-sizing:border-box;width:100%;font:inherit;color:inherit;background:transparent;padding:7px;border:1px solid #8886;border-radius:6px}
    .gso .gso-transfer p{margin:8px 0;user-select:text}
    .gso p{font-size:12px;opacity:.8;margin:14px 0;overflow-wrap:anywhere}
    .gso.gso-settings{display:block;box-sizing:border-box;width:100%;max-width:820px;margin:0 auto;padding:8px 6px 36px;line-height:1.6;white-space:normal;overflow-wrap:anywhere}
    .gso-settings h2{margin:0;font-size:19px;letter-spacing:-.02em}
    .gso-settings h3{margin:0 0 6px;font-size:15px}
    .gso-settings .gso-group{margin:18px 0;padding:17px 18px;border:1px solid #8884;border-radius:14px;min-width:0}
    .gso-settings .gso-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(216px,100%),1fr));column-gap:18px}
    .gso-settings .gso-grid label{min-width:0;margin-top:10px}
    .gso-settings .gso-grid input{font:inherit;color:inherit;background:transparent;border:1px solid #8886;border-radius:8px;padding:8px;min-width:0}
    .gso-settings p{margin:8px 0}
    .gso-settings .gso-updates{margin-top:14px}
    .gso-settings .gso-updates button{margin-top:5px;height:auto;min-height:30px;white-space:normal}
    .gso-settings .gso-meter{font-variant-numeric:tabular-nums;background:#8881;border-radius:8px;padding:10px 12px}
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

    // Version 2 is self-contained. The password and derived key stay in the UI.
    const portable='DSH-GRILL-2.'
    async function passwordFile(password,entries,body) {
      const encode=s=>new TextEncoder().encode(s)
      const subtle=globalThis.crypto.subtle
      let bytes
      if(body!==undefined){
        if(!body.startsWith(portable)||body.length>32768) throw Error()
        const b64=body.slice(portable.length)
        const raw=atob(b64)
        if(raw.length<=44||btoa(raw)!==b64) throw Error()
        bytes=Uint8Array.from(raw,s=>s.charCodeAt(0))
      }
      const salt=bytes?bytes.slice(0,16):crypto.getRandomValues(new Uint8Array(16))
      const iv=bytes?bytes.slice(16,28):crypto.getRandomValues(new Uint8Array(12))
      const base=await subtle.importKey('raw',encode(password.normalize('NFC')),'PBKDF2',false,['deriveKey'])
      const key=await subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,
        {name:'AES-GCM',length:256},false,[bytes?'decrypt':'encrypt'])
      const algorithm={name:'AES-GCM',iv,additionalData:encode(portable)}
      const compact=rows=>rows.map(({phrase,id,count,after})=>({phrase,id,count,after}))
      if(bytes){
        const plain=await subtle.decrypt(algorithm,key,bytes.slice(28))
        return compact(JSON.parse(new TextDecoder().decode(plain)))
      }
      const encrypted=await subtle.encrypt(algorithm,key,encode(JSON.stringify(compact(entries))))
      return portable+btoa(String.fromCharCode(...salt,...iv,...new Uint8Array(encrypted)))
    }

    function Dictionary({rpc,templates,models={},preferred='local'}) {
      const [data,setData]=useState({})
      const [choice,setChoice]=useState('')
      const target=choice || preferred
      const useModel=target!=='local'
      const [source,setSource]=useState({dsh:false,codex:false})
      const [message,setMessage]=useState('')
      const [confirm,setConfirm]=useState(false)
      const [busy,setBusy]=useState(false)
      const [link,setLink]=useState({})
      const [path,setPath]=useState('')
      const [pushConfirm,setPushConfirm]=useState(false)
      const [importBody,setImportBody]=useState('')
      const pass=useRef(null),repeat=useRef(null)
      function forget() {
        if(pass.current) pass.current.value=''
        if(repeat.current) repeat.current.value=''
      }
      async function chooseFile(e){
        const file=e.target.files?.[0];e.target.value=''
        if(!file) return
        forget();setImportBody('');setMessage('')
        if(file.size>32768) return setMessage('导入文件过大。')
        try {
          const body=await file.text()
          if(body.startsWith(portable)) setImportBody(body)
          else if(body.startsWith('DSH-GRILL-1.')) await send('import',{body})
          else setMessage('请选择插件导出的 .gdict 文件。')
        } catch {setMessage('无法读取导入文件。')}
      }
      const inflight=useRef(false)
      const names={dsh:'DSH',codex:'Codex'}
      const sources=Object.keys(names).filter(s=>source[s])
      const entries=data.entries || []
      const selected=entries.filter(e=>e.id)
      async function send(action,params={}) {
        if(inflight.current) return
        inflight.current=true
        setBusy(true);setConfirm(false);setPushConfirm(false)
        try {
          const request={action,...params}
          if(action==='passwordExport'||action==='passwordPreview'){
            if(!globalThis.crypto?.subtle) return setMessage('密码模式需要 HTTPS 或本机 localhost。')
            const password=pass.current?.value||''
            if(!password.trim()) return setMessage('请输入词典密码。')
            if(action==='passwordExport'){
              if(password.normalize('NFC').length<8) return setMessage('请设置至少 8 位密码。')
              if(password!==repeat.current?.value) return setMessage('两次密码不同，请重新确认。')
              const saved=await rpc('personal',{request:{action:'status'}},new AbortController().signal)
              if(!saved.active||saved.preview||saved.running) return setMessage('请先完成词典保存。')
              request.body=await passwordFile(password,saved.entries)
            } else {
              try {request.entries=await passwordFile(password,null,importBody)}
              catch {return setMessage('密码不正确或文件损坏，原词典未改动。')}
            }
          }
          if(action==='scan') {
            request.sources=sources
            if(useModel){
              if(!Object.hasOwn(models,target)) return setMessage('请选择可用的提炼模型。')
              const [provider,model]=JSON.parse(target)
              request.refinement={provider,model}
            }
          }
          if(action==='save') {
            request.entries=selected.map(({phrase,id})=>({phrase,id}))
            if(data.importId) request.importId=data.importId
          }
          const result=await rpc('personal',{request},new AbortController().signal)
          if(result.error) {
            setMessage(({owner:'仅 DSH 主机所有者可管理词典。',invalidFile:'格式不支持或文件已损坏。',noKey:'请先把原设备的配对密钥放到下方路径。首台设备请先导出。',wrongKey:'密钥不匹配或文件已损坏，原词典未改动。',folder:'请选择已存在的独立文件夹，填写主机绝对路径。',full:'版本过多，请使用新的空文件夹。',empty:'请先保存词典。',stale:'版本已变化，请重新比较或读取预览。',preview:'请先保存或放弃预览。'})[result.error] || '操作未完成，请重新读取词典。')
            return
          }
          if(action==='passwordExport'){
            setLink({...link,file:result.file,download:request.body})
            setMessage('已导出。只需传送这一个 .gdict 文件。')
            return
          }
          if(action==='passwordPreview') setImportBody('')
          if(['transferStatus','export','connect','disconnect','compare','push'].includes(action)){
            setLink({...link,versions:undefined,file:undefined,download:undefined,...result})
            if(result.folder!==undefined) setPath(result.folder)
            setMessage(({connect:'已设置。点击比较版本后选择同步方向。',disconnect:'已断开，原文件仍保留。',push:'已写入加密版本。请在另一端比较并拉取。',export:'已导出到主机。密钥请另行传送。'})[action]||'')
            return
          }
          if(action!=='status') setLink({...link,versions:undefined})
          setData(result)
          const problems={model:'提炼模型不可用，请重新选择。',effort:'该模型不支持已知的思考档位，请更换模型。',response:'提炼结果不完整或含无效分类。',stopped:'分析已取消或超时。'}
          setMessage(result.problem?(problems[result.problem]||'提炼未完成。')+'原词典未改变。':action==='save'?'已保存，Auto 将使用这些偏好。':action==='clear'?'本配置的词典已清空。':'')
        } catch {setMessage('连接失败，请重新打开词典。');setData(old=>({...old,running:false}))}
        finally {if(action.startsWith('password')) forget();inflight.current=false;setBusy(false)}
      }
      useLayoutEffect(()=>{
        if(!data.running) return
        const timer=setInterval(()=>send('status'),900)
        return ()=>clearInterval(timer)
      },[data.running])
      const labels={'':'忽略此说法',...Object.fromEntries((data.allowed||[]).map(id=>[id,templates[id]||id]))}
      const basis={default:'沿用默认',confirmed:'模型与默认一致',suggested:'模型建议调整',saved:'保留原纠正',edited:'手动选择'}
      const transferButton=(text,fn)=>h('button',{type:'button',disabled:busy,onClick:fn},text)
      return h('details',{className:'gso-updates gso-dict',onToggle:e=>{if(e.currentTarget.open && !data.entries) send('status')}},
        h('summary',null,'个人口语词典',data.active?' · 已启用 '+data.active+' 条':' · 本机'),
        h('p',null,'在本机分析用户短消息和紧邻的上一条回复类型。只保存选中的口语、分类与计数，加密迁移时一并保留。Web 读取 DSH 所在电脑的记录。'),
        entries.some(e=>e.after) && h('p',null,'已识别相邻回合的口语习惯。重复出现时用于下一句预测，清空词典可移除。'),
        !data.running && panelField('历史口语提炼模型',{local:'仅统计 · 不调用模型',...models},target,setChoice),
        !data.running && useModel && h('p',null,'固定使用所选模型的最高思考档，与日常优化独立。仅发送匹配到的预设短语、频次和意图共现计数，可能产生费用。'),
        data.analysis?.effort && h('p',{role:'status'},data.analysis.model+' · 最高档 '+data.analysis.effort+' · '+(data.running?'正在提炼…':'已完成提炼，请审核后保存')),
        h('div',{className:'gso-inline'},Object.entries(names).map(([key,label])=>
          h('label',{className:'gso-switch',key},h('input',{type:'checkbox',checked:source[key],disabled:!!data.running,
            onChange:e=>setSource({...source,[key]:e.target.checked})}),label))),
        data.running?h('button',{type:'button',disabled:busy,onClick:()=>send('cancel')},'停止分析'):
          h('button',{type:'button',disabled:busy||!sources.length||(useModel&&!Object.hasOwn(models,target)),onClick:()=>send('scan')},useModel?'最高档提炼所选记录':'分析所选记录'),
        h('div',{'aria-live':'polite'},Object.entries(data.progress||{}).map(([key,s])=>h('div',{key},
          h('p',null,names[key]+' · '+(s.total?s.files+'/'+s.total+' 个文件 · '+s.messages+' 条短消息 · 排除 '+s.excluded+' · 未读完 '+s.skipped:data.running?'正在查找记录…':'没有找到可读取的记录')),
          data.running && !!s.total && h('progress',{max:s.total,value:s.files,'aria-label':names[key]+' 分析进度'})))),
        message && h('p',{role:'status'},message),
        !data.running && !data.preview && h('details',{className:'gso-transfer',onToggle:e=>{if(!e.currentTarget.open)forget()}},
          h('summary',null,'加密导入导出与私有同步'),
          h('p',null,'跨设备只需一个文件和密码。忘记密码无法恢复，请妥善保管。'),
          h('label',null,'导入 .gdict 文件',h('input',{type:'file',accept:'.gdict',disabled:busy,onChange:chooseFile})),
          (!!importBody || !!data.active) && h('label',null,importBody?'输入导出时的密码':'设置导出密码（至少 8 位）',
            h('input',{type:'password',ref:pass,maxLength:256,autoComplete:'off',disabled:busy})),
          importBody ? h('div',null,transferButton('解密并预览',()=>send('passwordPreview')),
            transferButton('取消导入',()=>{forget();setImportBody('');setMessage('')})) :
            !!data.active && h('div',null,h('label',null,'确认导出密码',h('input',{type:'password',ref:repeat,maxLength:256,autoComplete:'off',disabled:busy})),
              transferButton('用密码导出',()=>send('passwordExport'))),
          link.file && h('p',null,'导出文件 · '+link.file),
          link.download && h('a',{download:'grill-password.gdict',href:'data:application/octet-stream;base64,'+btoa(link.download)},'下载到当前设备'),
          h('details',{onToggle:e=>{if(e.currentTarget.open)send('transferStatus')}},
          h('summary',null,'高级 · 旧版密钥与目录同步'),
          !!data.active && transferButton('导出加密词典',()=>send('export')),
          link.keyFile && h('p',null,(link.paired?'配对密钥 · ':'接收密钥请放到 · ')+link.keyFile),
          h('p',null,'按需同步 · 仅点击时操作主机目录，不登录网盘。可使用移动硬盘或私有同步文件夹。'),
          link.folder ? h('div',null,h('p',null,link.folder),
            transferButton('比较版本',()=>send('compare')),transferButton('断开目录',()=>send('disconnect'))) :
            h('div',null,h('input',{'aria-label':'私有文件夹绝对路径',placeholder:'已有空文件夹的绝对路径',value:path,onChange:e=>setPath(e.target.value)}),
              transferButton('设置同步目录',()=>send('connect',{folder:path.trim()}))),
          link.versions && h('div',null,
            h('p',null,link.same?'两端词典一致。':link.versions.length>1?'有并行修改，请预览各版本后选择。':link.versions.length?'内容不同，拉取后需确认保存。':'目录暂无版本。'),
            !link.same && link.versions.map(v=>h('div',{key:v.id},h('p',null,new Date(v.at).toLocaleString()+' · '+v.size+' 条 · '+v.id.slice(0,6)),
              transferButton('拉取预览',()=>send('pull',{revision:link.revision,version:v.id})))),
            !link.same && !!data.active && transferButton(pushConfirm?'确认以本机为准':'推送本机版本',()=>pushConfirm?send('push',{revision:link.revision}):setPushConfirm(true)),
            pushConfirm && transferButton('取消推送',()=>setPushConfirm(false))))),
        !data.running && data.preview && h('p',null,data.importId?'导入预览 · 保存将替换本机词典，放弃则保持原样。':entries.length?'预览 · 数字为命中消息数。可纠正模板或忽略。保存将替换本配置的原词典。':'没有匹配的常用说法，原词典未改变。'),
        !data.running && !!entries.length && h('div',{className:'gso-pairs'},entries.map((e,i)=>
          h('label',{key:e.phrase},h('span',null,e.phrase+' × '+e.count,e.basis&&h('small',{style:{display:'block'}},basis[e.basis])),h('select',{value:e.id,onChange:event=>setData({...data,entries:entries.map((v,j)=>i===j?{...v,id:event.target.value,basis:'edited'}:v)})},
            Object.entries(labels).map(([id,label])=>h('option',{key:id,value:id},label)))))),
        !data.running && !!entries.length && h('button',{type:'button',disabled:busy||!selected.length,onClick:()=>send('save')},'保存并启用'),
        !data.running && data.preview && h('button',{type:'button',disabled:busy,onClick:()=>send('discard')},'放弃预览'),
        !data.running && !!data.active && h('button',{type:'button',disabled:busy,onClick:()=>confirm?send('clear'):setConfirm(true)},confirm?'确认清空并停用':'清空词典'),
        confirm && h('button',{type:'button',onClick:()=>setConfirm(false)},'取消'))
    }

    function Prediction({session,input,sessionId,inputActions,rpc,shortcuts}) {
      const [prefs,setPrefs]=useState(loadPrefs)
      const [item,show]=useState(null)
      const armed=useRef(false)
      const current=useRef(null)
      const active=useRef(null)
      const bar=useRef(null)
      const useFlash=prefs.prediction==='flash' && prefs.route!=='local'
      const onDemand=prefs.trigger==='tab'
      const predictionRequest=mode=>({sessionId,mode,predictionLength:prefs.predictionLength,dailyLimit:prefs.dailyLimit})
      const idle=session?.sessionId===sessionId && !session.running && !session.blank && !session.removed && !session.subagent &&
        (!session.openState || session.openState==='open') && !session.awaitingFirstTurn && !session.pendingSubmissions?.length &&
        !session.lastAgentError && !session.promptError
      const enabled=prefs.context && prefs.prediction!=='off' && prefs.stage==='auto' && !prefs.template
      const ready=enabled && idle && input?.phase==='plain' && input.draft==='' && !input.occurrences.length &&
        !input.queue?.length && !input.attachmentIds?.length
      const rev=input?.draftRev
      current.current={ready,rev,sessionId}
      useLayoutEffect(()=>{
        listeners.add(setPrefs)
        const refresh=e=>{if(e.key===prefKey)setPrefs(loadPrefs())}
        window.addEventListener?.('storage',refresh)
        return ()=>{listeners.delete(setPrefs);window.removeEventListener?.('storage',refresh)}
      },[])
      useLayoutEffect(()=>{
        show(null)
        if(session?.running){armed.current=enabled;return}
        if(!ready || !armed.current){armed.current=false;return}
        const c=active.current=new AbortController()
        const timer=setTimeout(async()=>{
          if(c.signal.aborted || !armed.current) return
          armed.current=false
          if(globalThis.document?.hidden) return
          try {
            const votes=feedback()
            const checkFirst=useFlash && (onDemand || Object.values(votes).includes(-3))
            const request=predictionRequest(useFlash?(checkFirst?'hint':'flash'):'local')
            let result=await rpc('predict',{request},c.signal)
            const collapsed=onDemand || votes[result?.id]===-3
            if(checkFirst && !collapsed && !c.signal.aborted && (result?.text || result?.available))
              result=await rpc('predict',{request:predictionRequest('flash')},c.signal)
            const now=current.current
            if(!c.signal.aborted && now.ready && now.sessionId===sessionId && now.rev===rev && (result?.text || result?.available))
              show({...result,rev,sessionId,collapsed})
          } catch { /* Suggestions are optional on older hosts. */ }
        },350)
        return ()=>{clearTimeout(timer);c.abort()}
      },[ready,enabled,sessionId,rev,session?.running,prefs.prediction,prefs.route,onDemand])
      const visible=ready && item && item.rev===rev && item.sessionId===sessionId
      function dismiss(ignored=true){
        if(ignored && current.current.ready) recordVote(item,false)
        active.current?.abort();current.current.ready=false;show(null)
      }
      async function select(withSkill=false,useLocal=false){
        const now=current.current
        const c=active.current
        if(!now.ready || now.sessionId!==item.sessionId || now.rev!==item.rev || !c || c.signal.aborted) return
        if(useLocal ? !item.loading || !item.text || item.source!=='local' : item.loading) return
        if(item.collapsed && !useLocal){
          if(!useFlash) return show({...item,collapsed:false})
          show({...item,loading:true})
          let result
          try { result=await rpc('predict',{request:predictionRequest('flash')},c.signal) }
          catch { result={...item,loading:false} }
          if(!c.signal.aborted && current.current.ready && current.current.rev===rev && current.current.sessionId===sessionId)
            show(result?.text?{...result,rev,sessionId,collapsed:false}:null)
          return
        }
        const prefix=withSkill && item.skill?'/'+item.skill+'\n':''
        if(inputActions.insertText(prefix+item.text,{start:0,end:0,draftRev:item.rev})) recordVote(item,true)
        dismiss(false)
      }
      useLayoutEffect(()=>{
        if(!visible || !shortcuts?.observeFixedInput) return
        return shortcuts.observeFixedInput(event=>{
          if(event.type!=='keydown') return
          const {gesture:g,context:ctx}=event
          if(!['Tab','Escape'].includes(g.code) || g.repeat || g.composing || g.defaultPrevented || g.secondCode ||
             g.control || g.alt || g.shift || g.meta || ctx.modal || ctx.region!=='editable') return
          const editor=ctx.target?.closest?.('[data-composer-input]')
          if(!editor || editor.hasAttribute('data-composer-composing') || !bar.current ||
             editor.closest('[data-conversation-session]')?.dataset.conversationSession!==sessionId ||
             !editor.closest('[data-composer-seat]')?.contains(bar.current)) return
          if(g.code==='Tab' && item.loading) return
          event.consume()
          if(g.code==='Escape') dismiss()
          else select()
        })
      },[visible,item,shortcuts,sessionId,prefs.predictionLength,prefs.dailyLimit])
      if(!visible) return null
      const label=item.stage?[item.id,item.stage,item.skill && '/'+item.skill].filter(Boolean).join(' · '):'下一句'
      const action=item.loading?'正在预测…':item.collapsed?'展开':'采纳'
      return h('div',{className:'gso-next',ref:bar,onKeyDown:e=>{if(e.key==='Escape'){e.stopPropagation();dismiss()}}},
        h('style',null,`
          .gso-next{display:flex;align-items:center;gap:4px;max-width:100%;margin:5px 0;padding:5px 8px;border:1px solid #80808045;border-radius:12px;color:var(--dsw-alias-label-secondary,inherit);font:inherit}
          .gso-next button{font:inherit;font-size:13px;line-height:1.5;background:transparent;border:none;border-radius:7px;color:inherit;padding:5px 8px;cursor:pointer;text-align:left;overflow-wrap:anywhere}
          .gso-next button:first-of-type{flex:1;min-width:0}
          .gso-next kbd{display:inline-block;font:inherit;font-size:11px;border:1px solid #80808060;border-radius:4px;padding:0 4px;margin:0 4px 0 8px}
          .gso-next button:hover{background:var(--dsw-alias-interactive-bg-hover,#8882)}
          .gso-next button:focus-visible{outline:2px solid #668ff9}
          .gso-next strong{font-size:12px;color:var(--dsw-alias-state-business-primary,#5181ea);margin-right:9px}
        `),
        h('button',{type:'button',disabled:item.loading,title:item.collapsed?(useFlash?'请求 DeepSeek Flash 预测':'展开本地预测'):
          '采纳为可编辑草稿 · '+(item.source==='flash'?'DeepSeek Flash':'本地预测'),onClick:()=>select()},
          h('strong',null,label),!item.collapsed && item.text,
          !item.loading && shortcuts?.observeFixedInput && h('kbd',null,'Tab'),action),
        h('button',{type:'button',onClick:()=>dismiss(),'aria-label':'忽略这条预测',title:'忽略这条预测'},'×'),
        !item.collapsed && item.skill && h('button',{type:'button',title:'插入 /'+item.skill+' 和建议正文，发送前可编辑',onClick:()=>select(true)},'带技能填入'),
        item.loading && item.source==='local' && item.text && h('button',{type:'button',title:'停止等待并填入这条本地建议',onClick:()=>select(false,true)},'本地建议 · '+item.text))
    }
    function Optimizer({input, inputActions, locked, rpc, sessionModel, sessionId, page=false}) {
      const [prefs, setPrefs] = useState(loadPrefs)
      const [models, setModels] = useState({})
      const [library, setLibrary] = useState({templates:[],stages:{}})
      const [pending, setPending] = useState(null)
      const [hint, setHint] = useState('')
      const [usage,setUsage]=useState(null)
      const [feedbackNote,setFeedbackNote]=useState('')
      const [busy, setBusy] = useState(false)
      const [undo, setUndo] = useState(null)
      const [note, setNote] = useState('')
      const [release,setRelease]=useState({})
      const [operation,setOperation]=useState('')
      const [notice,setNotice]=useState('')
      const [confirmVersion,setConfirmVersion]=useState('')
      const updating=useRef(false)
      useLayoutEffect(()=>{
        listeners.add(setPrefs)
        const refresh=e=>{if(e.key===prefKey)setPrefs(loadPrefs())}
        window.addEventListener?.('storage',refresh)
        return ()=>{listeners.delete(setPrefs);window.removeEventListener?.('storage',refresh)}
      },[])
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
        if (undo && input?.draft !== undo.next) setUndo(null)
      }, [input?.draft, undo])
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
        for(const notify of listeners) notify(next)
        try { localStorage.setItem(prefKey, JSON.stringify(next)) }
        catch { setHint('当前环境仅本次会话生效。') }
      }
      useLayoutEffect(()=>{if(page) settings()},[page])
      useLayoutEffect(()=>{
        if(!page) return
        const c=new AbortController()
        rpc('predict',{request:{mode:'stats',dailyLimit:prefs.dailyLimit}},c.signal)
          .then(s=>{if(!c.signal.aborted && Number.isSafeInteger(s?.attempts))setUsage(s)}).catch(()=>{})
        return ()=>c.abort()
      },[page,prefs.dailyLimit])
      async function settings() {
        setConfirmVersion('')
        setNote('')
        setPending(null)
        if(!page) dialog.current.showModal()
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
      function review(before,result) {
        if (!prefs.preview) return accept(before,result)
        setPending({before,result,edited:result.text})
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
            ...(prefs.context && (auto || prefs.template==='P02' || (!prefs.template && prefs.stage==='grill')) ? {sessionId} : {context:false}) }
          const result = await rpc('optimize', {request}, c.signal)
          if (c.signal.aborted) return
          if (current.current.input.draftRev!==input.draftRev) return setNote('草稿已变化，未覆盖新内容。')
          if (result.choices?.length) return setPending({before:input,choices:result.choices,fallback:result.fallback})
          if (!result.text) return setNote(errors[result.error] || errors.failed)
          review(input,result)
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
      const panelTitle=pending?.result?'优化前后对比':pending?'选择优化方向':'提示词优化设置'
      function historyModel() {
        if (prefs.route==='local' || Object.hasOwn(models,prefs.route)) return prefs.route
        if (!Object.keys(models).length) return 'local'
        const selection=sessionModel?.()
        if (!selection) return 'local'
        const keyFor=model=>JSON.stringify([selection.provider,model])
        const flash=prefs.route==='flash' && ['deepseek-flash','deepseek-v4.1-flash','deepseek-v4-flash'].find(id=>Object.hasOwn(models,keyFor(id)))
        const key=keyFor(flash || selection.model)
        return Object.hasOwn(models,key)?key:'local'
      }
      const stageField=panelField('工作阶段',stages,prefs.stage,stage=>change({stage,template:''}))
      const templateField=panelField('提示词模板',templates,prefs.template,template=>change({template,stage:library.templates.find(t=>t.id===template)?.stage || 'auto'}))
      const routeField=panelField('优化模型',routes,prefs.route,route=>change({route}))
      const previewField=h('label',{className:'gso-switch'},h('input',{type:'checkbox',checked:prefs.preview,onChange:e=>change({preview:e.target.checked})}),'回填前预览并编辑优化稿')
      if(page) return h('div',{className:'gso gso-settings'},
        h('style',null,css),
        h('h2',null,'提示词优化'),
        h('p',null,'Grill with Docs × OpenSpec · 更改自动保存在当前客户端。'),
        hint && h('p',{role:'status'},hint),
        h('section',{className:'gso-group'},
          h('h3',null,'一键优化'),
          h('div',{className:'gso-grid'},stageField,templateField,
            panelField('项目范围',scopes,prefs.scope,scope=>change({scope})),routeField,
            prefs.route!=='local' && panelField('优化思考深度',efforts,prefs.effort,effort=>change({effort})),
            panelField('提示词长度',lengths,prefs.length,length=>change({length}))),
          h('p',null,prefs.route==='local'?'仅在 DSH 主机使用本地模板。':(prefs.route==='flash'?'同一供应商没有 Flash 时使用会话模型。':'')+'点击优化时会把草稿交给所选模型，可能计费。'),
          previewField,
          h('label',{className:'gso-switch'},h('input',{type:'checkbox',checked:prefs.context,onChange:e=>change({context:e.target.checked})}),'Auto 参考当前会话和 OpenSpec 进度')),
        h('section',{className:'gso-group'},
          h('h3',null,'下一句预测'),
          h('div',{className:'gso-grid'},
            panelField('预测方式',predictionModes,prefs.prediction,prediction=>change({prediction})),
            panelField('建议展示方式',triggers,prefs.trigger,trigger=>change({trigger})),
            panelField('Flash 预测长度',predictionLengths,prefs.predictionLength,predictionLength=>change({predictionLength})),
            h('label',null,'每日 Flash 预测次数上限',h('input',{type:'number',min:0,step:1,inputMode:'numeric',placeholder:'不限次数',
              value:prefs.dailyLimit||'',onChange:e=>{
                const n=Number(e.target.value)
                if(!e.target.validity?.badInput && Number.isSafeInteger(n) && n>=0)change({dailyLimit:n})
              }}))),
          h('p',null,'留空或填 0 不限次数。按主机本次运行当天的请求数判断，重启清零。仅限制下一句预测，不影响手动优化和词典提炼。'),
          h('p',null,!auto || !prefs.context?'当前未启用预测。请选 Auto、按阶段匹配，并勾选参考当前会话和 OpenSpec 进度。':
            prefs.prediction==='off'?'已关闭预测。':prefs.prediction==='local'||prefs.route==='local'?'仅使用本地预测，不调用模型。选择本地模板时 Flash 设置不生效。':
            (prefs.trigger==='tab'?'按 Tab 或点击展开时才':'新回复后自动')+'将本会话最近至多 12 条消息的原文片段、习惯类别和相关 OpenSpec 进度交给 DeepSeek 官方 Flash。关闭思考，每轮最多一次，可能计费。'),
          h('p',null,'采纳与主动忽略只在本机按模板计分。经常忽略的方向改为按需展开。'),
          h('button',{type:'button',onClick:()=>{
            try {localStorage.removeItem(feedbackKey);setFeedbackNote('已清空本机采纳偏好。')}
            catch {setFeedbackNote('当前环境无法清空，稍后重试。')}
          }},'清空采纳偏好'),
          feedbackNote && h('p',{role:'status'},feedbackNote),
          usage && h('p',{className:'gso-meter'},'今日已请求 '+usage.attempts+' 次 · '+(prefs.dailyLimit?'上限 '+prefs.dailyLimit+' 次':'不限次数')+
            (usage.input?' · '+usage.reported+' 次有读数 · 输入 '+usage.input+' tokens · 缓存命中 '+(100*usage.hit/usage.input).toFixed(1)+'% · 输出 '+usage.output+' tokens':' · 暂无缓存读数'))),
        h(Dictionary,{rpc,templates,models,preferred:historyModel()}),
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
              h('button',{type:'button',className:'gso-done',onClick:()=>update('install')},'确认安装'))))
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
        h('dialog',{ref:dialog,className:pending?.result?'gso-review':undefined,'aria-label':panelTitle,onKeyDown:e=>e.stopPropagation(),onClose:e=>{for(const field of e.currentTarget.querySelectorAll('input[type=password]'))field.value='';catalog.current?.abort();setPending(null)}},
          h('header',null,panelTitle,h('button',{type:'button','aria-label':'关闭',onClick:()=>dialog.current.close()},svg('m6 6 12 12M6 18 18 6'))),
          pending?.result ? h('div',null,
            h('p',null,pending.result.reason),
            h('strong',null,'原文'),h('div',{className:'gso-source'},pending.before.draft),
            h('label',null,'优化稿 · 可编辑',h('textarea',{value:pending.edited,onChange:e=>setPending({...pending,edited:e.target.value})})),
            h('button',{type:'button',onClick:()=>dialog.current.close()},'保留原文'),
            h('button',{type:'button',className:'gso-done',disabled:!pending.edited.trim() || locked,
              onClick:()=>accept(pending.before,{...pending.result,text:pending.edited})},'采用优化稿')) :
          pending ? h('div',null,
            h('p',null,(pending.fallback?'模型等待超时，可使用本地模板。':'有多个可能的方向。')+(prefs.preview?'选择一项预览，关闭保留原文。':'选择一项回填，关闭保留原文。')),
            pending.choices.map((item,i)=>h('button',{type:'button',key:i,className:'gso-choice',
              onClick:()=>review(pending.before,item)},h('strong',null,item.label),h('small',null,item.title+' · '+(item.status || item.reason))))) :
          h('div',null,
          stageField,templateField,routeField,previewField,
          hint && h('p',{role:'status'},hint),
          h('p',null,'完整配置请前往 DSH 设置 → 提示词优化。'),
          h('button',{type:'button',className:'gso-done',onClick:()=>dialog.current.close()},'完成'))))
    }
    function Entry(props) { return h(Optimizer, {...props,input:props.useInput(s=>s),key:props.sessionId}) }
    function SettingsPage({rpc}) { return h(Optimizer,{rpc,page:true}) }
    function Suggestion(props) { return h(Prediction,{...props,key:props.sessionId}) }
    return {
      inject:['slots','connection','modelDirectories','shortcuts'],
      apply(ctx) {
        async function rpc(method,args,signal) {
          const r=await ctx.connection.rpc.call('/api','grillSpec/'+method,{args},signal)
          if(!r.ok) throw new Error('RPC failed')
          return r.value
        }
        ctx.slots.inject('settings.section',()=>ctx.slots.register({
          name:'settings.section',id:'dsh-grill-openspec',order:65,label:()=>'提示词优化',inject:()=>({rpc})
        },SettingsPage))
        function register(slot,id,component) {
          ctx.slots.inject(slot, () => ctx.slots.register({
          name:slot, id,
          inject: sessionId => ({
            sessionId,
            shortcuts:ctx.shortcuts,
            sessionModel: () => ctx.modelDirectories.directoryFor(sessionId).store.getSnapshot().current,
            rpc
          })
          },component))
        }
        register('conversation.input.dock','grill-openspec-predict',Suggestion)
        register('conversation.input.right','grill-openspec',Entry)
      }
    }
  }
})
