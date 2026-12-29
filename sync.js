'use strict';
// Only the GitHub Pages production path can activate automatic uploads.
// The site ships with no access token. Only an owner explicitly pairing this browser can send.
const StudySync = (() => {
  const repo='/repos/bill37chen/study', issue=repo+'/issues/1';
  const enabledKey='mobile-enabled', checkKey='mobile-check';
  const production=location.origin==='https://bill37chen.github.io' &&
    /^\/study-pages\/(index\.html)?$/.test(location.pathname) && window.top===window;
  const template='https://github.com/settings/personal-access-tokens/new?name=Zhiwai+mobile&target_name=bill37chen&description=Submit+private+study+answers&expires_in=365&issues=write';
  const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const active=()=>production && get(enabledKey,false)===true;
  const state=uid=>uid?get('delivery-'+uid):{};
  let message='', busy=false, timer, delay=5000, epoch=0;
  const fail=msg=>{throw new Error(msg);};
  const attempts=()=>[...catalog,...retired].flatMap(c=>(get(c.number).attempts||[]).map(a=>({c,a})));
  const oldCount=()=>attempts().filter(x=>!x.a.mobileId).length;
  const pending=()=>attempts().filter(({a})=>a.mobileId&&!state(a.mobileId).done&&!state(a.mobileId).rejected)
    .sort((x,y)=>x.a.time-y.a.time);
  const connection=()=>get(checkKey,null);
  const waiting=()=>pending().length>0||!!connection()?.comment;

  // The credential is not part of localStorage, the queue, any URL or an exported answer.
  // A non-extractable key protects storage at rest, not against malicious same-origin code.
  function vault(action, data){
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('zhiwai-private-sync',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('device');
      open.onerror=open.onblocked=()=>reject(Error('无法使用本机安全存储，请用普通浏览器窗口。'));
      open.onsuccess=()=>{
        const db=open.result;
        try {
          const tx=db.transaction('device',action==='get'?'readonly':'readwrite');
          const box=tx.objectStore('device');
          const req=action==='get'?box.get('access'):action==='put'?box.put(data,'access'):box.delete('access');
          tx.oncomplete=()=>{db.close();resolve(req.result);};
          tx.onabort=()=>{db.close();reject(Error('本机存储失败，请检查浏览器设置。'));};
        } catch {db.close();reject(Error('本机存储不可用。'));}
      };
    });
  }
  async function seal(token){
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(token));
    await vault('put',{key,iv,ciphertext});
  }
  async function access(){
    try {
      const {key,iv,ciphertext}=await vault('get');
      return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,ciphertext));
    } catch {fail('授权已失效或设备存储被清理，请重新连接。');}
  }

  async function api(token,path,payload,denyContents=false){
    const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),15000);
    let response;
    try {
      response=await fetch('https://api.github.com'+path,{
        method:payload?'POST':'GET', redirect:'error', cache:'no-store',
        credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal,keepalive:!!payload,
        headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
                 ...(payload?{'Content-Type':'application/json'}:{})},
        body:payload?JSON.stringify(payload):undefined
      });
    } catch {fail(active()?'暂时连不上 GitHub，联网后会自动重试。':'暂时连不上 GitHub，请检查网络后重新粘贴令牌。');}
    finally {clearTimeout(timeout);}
    if(denyContents){
      if([403,404].includes(response.status))return;
      if(response.ok)fail('这个令牌能读取仓库代码，请换成只开放 Issues 读写的令牌。');
    }
    if(response.status===401) fail('授权已过期或被撤销，请重新连接。');
    if(response.status===403||response.status===404)fail('请检查是否只选了 study，并给了 Issues 读写权限。也可能是 GitHub 暂时限流。');
    if(!response.ok)fail('GitHub 暂时没有确认收件，请稍后重试。');
    try{return await response.json();}catch{fail('未收到有效的 GitHub 响应，请稍后重试。');}
  }
  async function destination(token){
    const metadata=await api(token,repo);
    if(metadata.id!==1508023443||metadata.owner?.id!==8412356||metadata.private!==true||
       metadata.full_name!=='bill37chen/study')fail('目标仓库有变或已公开，已停止发送。');
    const box=await api(token,issue);
    if(box.id!==7207001795||box.state!=='open'||box.pull_request)fail('私有收件箱不可用，已停止发送。');
  }
  async function post(token,body){
    const sent=await api(token,issue+'/comments',{body:JSON.stringify(body)});
    if(!Number.isSafeInteger(sent.id)||sent.user?.id!==8412356||sent.body!==JSON.stringify(body)||
       sent.issue_url!=='https://api.github.com'+issue)fail('暂时无法核对收件结果，会用原编号重试。');
    return {comment:sent.id};
  }
  async function receipt(token,delivery){
    if(!Number.isSafeInteger(delivery.comment))fail('请检查本机的同步记录。');
    const reactions=await api(token,repo+'/issues/comments/'+delivery.comment+'/reactions');
    const ack=reactions.find(x=>x.user?.id===41898282&&['+1','-1'].includes(x.content));
    if(!ack)return delivery;
    return ack.content==='+1'?{done:true}:{rejected:true};
  }
  function valid(a){
    return a.values?.length===3 && a.values.every(v=>typeof v==='string'&&v.length<=40&&
      /^(?:[A-F]|-?(?:[0-9]+\.?[0-9]*|\.[0-9]+))$/.test(normalize(v))) &&
      Number.isSafeInteger(a.time)&&/^[a-f0-9]{16}$/.test(a.version)&&/^[a-f0-9]{32}$/.test(a.mobileId);
  }
  function queueOld(){
    for(const c of [...catalog,...retired]){
      const list=get(c.number).attempts;
      if(list?.some(a=>!a.mobileId)){
        save(c.number,{attempts:list.map(a=>a.mobileId?a:{...a,mobileId:id(),version:a.version||c.version})});
      }
    }
  }
  function makeAttempt(c,values,score){
    return {time:Date.now(),values,score,version:c.version,...(active()?{mobileId:id()}:{})};
  }
  function status(uid){
    if(uid){
      const s=state(uid);
      if(s.done)return '已归档到私有仓库';
      if(s.rejected)return '未能归档，请核对答案格式或题目版本';
      if(s.comment)return '已送达私库，等待归档';
      if(!active())return '待重新连接后发送';
      return message?'保留在本机，等待重试':'等待发送到私库';
    }
    if(!active())return '自动同步未开启';
    const items=pending(), sent=items.filter(({a})=>state(a.mobileId).comment).length;
    if(message&&items.length>sent)return '同步暂停，记录仍在本机';
    if(items.length>sent)return (items.length-sent)+' 次作答待发送';
    if(sent)return sent+' 次已送达，等待归档';
    if(attempts().some(({a})=>state(a.mobileId).rejected))return '有作答需人工核对';
    if(connection()?.comment)return '连接成功，等待云端确认';
    if(connection()?.rejected)return '连接检查未通过';
    return '自动同步已开启';
  }
  function refresh(){
    document.querySelectorAll('[data-delivery]').forEach(el=>{
      const a=el.dataset.delivery?last(el.dataset.delivery):null;
      el.textContent=a&&!a.mobileId?'这次作答仅在本机保存':status(a?.mobileId);
    });
    const hint=$('#sync-message');
    if(hint){hint.textContent=message;hint.hidden=!message;}
    const retry=$('#sync-retry');
    if(retry){retry.disabled=busy;retry.textContent=busy?'核对中…':'立即重试';retry.hidden=!waiting()&&!message;}
  }
  function badge(number=''){
    return '<a href="#sync" class="sync-line"><span data-delivery="'+number+'" aria-live="polite"></span><b>'+
      (active()?'同步设置':'开启自动同步')+' ›</b></a>';
  }
  async function run(){
    if(!active()||busy||!waiting())return;
    busy=true;
    const current=epoch;
    const validSession=()=>active()&&current===epoch;
    try{
      if(!navigator.onLine)fail('手机当前离线，恢复网络或重新打开网页后会重试。');
      const token=await access();
      if(!validSession())return;
      message='';refresh();
      const todo=pending();
      if(todo.some(({a})=>!state(a.mobileId).comment))await destination(token);
      for(const {c,a} of todo){
        if(!validSession())return;
        const key='delivery-'+a.mobileId, prior=state(a.mobileId);
        if(prior.done||prior.rejected||prior.comment)continue;
        if(!valid(a)){put(key,{rejected:true});continue;}
        const receiptId=await post(token,{schema:'zhiwai/1',kind:'attempt',id:a.mobileId,issue:c.number,
                                          version:a.version,time:a.time,values:a.values});
        put(key,receiptId);refresh();
      }
      const probe=connection();
      if(validSession()&&probe?.comment)put(checkKey,await receipt(token,probe));
      for(const {a} of todo){
        if(!validSession())return;
        const prior=state(a.mobileId);
        if(prior.comment)put('delivery-'+a.mobileId,await receipt(token,prior));
      }
    } catch(e){
      if(validSession())message=e.message;
    } finally {
      busy=false;refresh();
      clearTimeout(timer);
      if(active()&&waiting()&&navigator.onLine&&document.visibilityState!=='hidden'){
        timer=setTimeout(flush,delay);
        delay=Math.min(delay*2,300000);
      }
    }
  }
  function flush(){
    if(!active()||!waiting())return;
    if(navigator.locks)navigator.locks.request('zhiwai-submit',run).catch(()=>{message='同步暂时中断，请重试。';refresh();});
    else run();
  }
  function kick(){delay=5000;refresh();flush();}
  function startup(){
    window.addEventListener('online',kick);
    window.addEventListener('pageshow',kick);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)kick();});
    window.addEventListener('storage',e=>{
      if(!e.key?.startsWith(prefix))return;
      const key=e.key.slice(prefix.length);
      local.delete(key);
      if(key===enabledKey){epoch++;if(onSettings())setup();}
      refresh();
    });
    kick();
  }

  let pairing=false;
  const onSettings=()=>location.hash==='#sync'&&!!$('#sync-panel');
  const manage='https://github.com/settings/personal-access-tokens';
  function setup(){
    document.title='答题同步 · 知外';
    const old=oldCount();
    const title='<div class="backline"><a href="#progress">'+icon('back',17)+'学习记录</a></div>'+
      '<span class="eyebrow">知外 · 个人设置</span><h1>答题自动同步</h1>';
    const privacy='<p class="footnote">令牌加密保存在当前浏览器，只用于直连 GitHub。请在本人设备上开启，并确保信任此域名下的其他页面。切换设备、清除网站数据或令牌过期后需重新连接。<a href="'+manage+'" target="_blank" rel="noopener noreferrer">管理或撤销授权 ↗</a></p>';
    if(!production){
      main.innerHTML='<section class="reader sync">'+title+'<p>本地预览仅保存本机记录。请在手机上打开<a href="https://bill37chen.github.io/study-pages/#sync" rel="noreferrer">知外正式站</a>设置同步。</p></section>';
      return;
    }
    const intro='<p>交卷后，三道答案、期号、题目版本和作答时间会自动发到你的 GitHub 私有仓库，供后续讲评和调整文章难度。草稿不会上传。</p>';
    const extra=old?'<label class="sync-opt"><input id="sync-old" type="checkbox"><span>同时补传本机已有的 '+old+' 次作答<br><small>已在对话中讲评过的记录，无需重复补传。</small></span></label>':'';
    const panel=active()?
      '<div class="sync-line"><span data-delivery="" aria-live="polite"></span><b>study · 私有</b></div>'+
      '<p id="sync-message" class="error" role="status" hidden></p>'+
      '<div class="controls"><a href="#home">回到每日一读 '+icon('arrow',16)+'</a><button id="sync-retry" hidden>立即重试</button></div>'+
      (old?'<div class="sync-history"><p>这台设备还有 '+old+' 次作答只保存在本机。如果已经在对话中讲评过，可以跳过。</p><button id="sync-upload">补传这 '+old+' 次作答</button></div>':'')+
      '<p class="footnote">断网时请保留浏览器数据。联网后保持页面打开或下次再打开，未送达的作答会自动重试。</p>'+
      '<button id="sync-off">断开本机连接</button><p class="footnote">断开后停止发送并清除本机令牌。已送达的答案保留在私库，待发送记录会在重新连接后继续同步。</p>':
      '<ol class="sync-steps"><li><a href="'+template+'" target="_blank" rel="noopener noreferrer">在 GitHub 创建专用令牌 ↗</a><p>用 bill37chen 登录，有效期预填为 365 天。</p></li>'+
      '<li><b>只选择学习仓库</b><p>选 Only select repositories，只勾选 <strong>bill37chen/study</strong>。确认 Issues 为 <strong>Read and write</strong>，保留默认的 Metadata 只读。其余权限留空。</p></li>'+
      '<li><b>点 Generate token，复制后回到这里</b><p>只粘贴一次。请勿把令牌发到聊天里。</p></li></ol>'+
      '<form id="pair" autocomplete="off"><label for="sync-token">GitHub 细粒度令牌</label>'+
      '<input id="sync-token" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="粘贴专用令牌" required>'+
      extra+'<p role="status" class="error" id="pair-error"></p>'+
      '<button class="primary" type="submit" '+(pairing?'disabled':'')+'>'+(pairing?'正在连接…':'连接并开启')+'</button></form>';
    main.innerHTML='<section class="reader sync" id="sync-panel">'+title+intro+panel+privacy+'</section>';
    if(active()){
      $('#sync-retry').onclick=kick;
      if($('#sync-upload'))$('#sync-upload').onclick=()=>{queueOld();setup();kick();};
      $('#sync-off').onclick=async e=>{
        e.currentTarget.disabled=true;
        put(enabledKey,false);put(checkKey,null);epoch++;clearTimeout(timer);message='';
        try{await vault('delete');notify('已断开本机连接');}
        catch{notify('请在 GitHub 撤销令牌，并清除本站数据');}
        if(onSettings())setup();
      };
      refresh();
    }else $('#pair').onsubmit=pair;
  }
  async function pair(e){
    e.preventDefault();
    if(pairing||!production||active())return;
    const input=$('#sync-token'), upload=$('#sync-old')?.checked;
    const token=input.value.trim();
    input.value='';
    pairing=true;
    $('#pair-error').textContent='';
    $('#pair button').disabled=true;
    $('#pair button').textContent='正在连接…';
    try{
      if(!/^github_pat_[a-zA-Z0-9_]+$/.test(token))fail('请使用新建的 GitHub 细粒度个人访问令牌。');
      if(!window.indexedDB||!window.crypto?.subtle)fail('请使用支持安全存储的新版浏览器。');
      try{localStorage.setItem(prefix+'test','1');localStorage.removeItem(prefix+'test');}
      catch{fail('此浏览器未允许保存进度，请先启用本机存储。');}
      const user=await api(token,'/user');
      if(user.id!==8412356)fail('请用学习仓库的所有者账号连接。');
      await destination(token);
      await api(token,repo+'/git/ref/heads/main',null,true);
      const check=await post(token,{schema:'zhiwai/1',kind:'check',id:id()});
      try{await seal(token);}catch{fail('浏览器无法加密保存授权，请使用普通浏览器窗口。');}
      epoch++;message='';put(checkKey,check);put(enabledKey,true);
      if(upload)queueOld();
      if(onSettings())setup();
      notify('已开启答题自动同步');kick();
    }catch(err){
      if($('#pair-error'))$('#pair-error').textContent=err.message;
      else notify('未能连接，请在同步设置中重试');
    }finally{
      pairing=false;
      if($('#pair button')){$('#pair button').disabled=false;$('#pair button').textContent='连接并开启';}
    }
  }
  return {setup,startup,makeAttempt,badge,refresh,kick};
})();
