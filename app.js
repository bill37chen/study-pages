'use strict';
const $ = selector => document.querySelector(selector);
const main = $('#main');
const catalog = JSON.parse($('#catalog').textContent);
const retired = JSON.parse($('#retired').textContent);
const days = [...new Set(catalog.map(item => item.day))];
const sourcePage=()=>['library','progress'].includes(get('source'))?get('source'):'home';
const prefix = 'zhiwai:study:v1:';
const letters = 'ABCDEF';
const icons = {
  moon: '<path d="M21 14a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6 6-6-6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  cross: '<path d="m6 6 12 12m0-12L6 18"/>',
  pen: '<path d="M19 12v8H4V5h8M9 15l1-4L18 3l3 3-8 8z"/>',
  book: '<path d="M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1zm10 1v14"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H3V3h12v2"/>',
  redo:'<path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 .5 6"/>',
};
function icon(name, size=18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
function esc(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
const local = new Map();
function warnStorage() {
  $('#notice').hidden=false;
  $('#notice').textContent='浏览器限制了存储，新的进度仅在本次打开期间保留。';
}
function get(key, fallback={}) {
  if (local.has(key)) return local.get(key);
  try {return JSON.parse(localStorage.getItem(prefix+key)) ?? fallback;} catch {warnStorage();return fallback;}
}
function put(key, value) {
  local.set(key,value);
  try {localStorage.setItem(prefix+key,JSON.stringify(value));} catch {warnStorage();}
}
function save(id, changes) { put(id,{...get(id), ...changes}); }
function last(id) { return get(id).attempts?.at(-1); }
function theme(dark) {
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('#theme').innerHTML=icon(dark?'sun':'moon',20);
  $('#theme').setAttribute('aria-label',dark?'切换浅色模式':'切换深色模式');
  $('meta[name=theme-color]').content=dark?'#152421':'#f8f7f2';
}
theme(get('dark',matchMedia('(prefers-color-scheme:dark)').matches));
$('#theme').onclick=()=>{const dark=document.documentElement.dataset.theme!=='dark'; put('dark',dark);theme(dark);};
let noticeTimer;
function notify(text) {
  $('#toast').textContent=text;
  $('#toast').classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('#toast').classList.remove('visible'),2400);
}
function dateLabel(iso) {
  const d = new Date(iso+'T12:00:00');
  return `${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日　星期${'日一二三四五六'[d.getDay()]}`;
}
function issueInfo(item) {
  return `<div class="info"><span class="topic">${esc(item.topic)}</span><span class="dot"></span>第 ${item.number} 篇<span class="dot"></span>${item.minutes} 分钟</div>`;
}
function progressText(item) {
  const s = get(item.number), result=last(item.number);
  if (s.draft && s.draft.some(x=>x)) return '继续答题';
  if (result) return `${result.score} / 3 · 查看解析`;
  return '3 道自测';
}
function card(item) {
  const state=get(item.number);
  return `<article class="card">
    <a class="story" href="#read/${item.number}">
      <div class="cover"><img src="./${item.cover}.svg" width="960" height="514" alt=""></div>
      <div class="brief">${issueInfo(item)}
        <h2>${esc(item.title)}</h2>
        <p>${esc(item.intro)}</p>
      </div>
    </a>
    <div class="actions">
      <a class="link" href="#read/${item.number}">${state.read?'重新阅读':state.pos>0?'继续阅读':'开始阅读'} ${icon('arrow')}</a>
      <a class="small-link" href="#quiz/${item.number}">${icon(last(item.number)?'check':'pen',16)}${progressText(item)}</a>
    </div>
  </article>`;
}
function home() {
  const current=catalog.filter(c=>c.day===days[0]);
  const done=current.filter(c=>last(c.number)).length;
  main.innerHTML=`<section class="issue-head"><div><div class="date">${dateLabel(days[0])}</div><h1>每日一读<span class="stamp">.</span></h1></div>
    <a class="summary" href="#progress" aria-label="已完成 ${done} 篇自测，查看学习记录">
      <svg width="41" height="41" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="var(--rule)" stroke-width="4"/>
      <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" pathLength="100" stroke-dasharray="${done*100/current.length} 100" transform="rotate(-90 22 22)"/></svg>
      <span><b>${done} / ${current.length}</b>完成自测</span>
    </a></section>
    <div class="cards">${current.map(card).join('')}</div>
    <div class="shelf-end"><a href="#library">${icon('book',17)} 查看全部 ${catalog.length} 篇 ${icon('arrow',16)}</a></div>`;
}
function row(c, stats=false) {
  const result=last(c.number);
  const draft=get(c.number).draft?.some(x=>x);
  const label=draft?'继续答题':result?`${result.score} / 3 · 已答`:get(c.number).read?'已读 · 去答题':'去答题';
  return `<div class="row">
    <a class="row-main" href="#read/${c.number}">
      <img src="./${c.cover}.svg" width="132" height="87" loading="lazy" alt="">
      <div><span>${c.day.slice(5).replace('-',' / ')}　${esc(c.topic)} · ${c.number}</span><h2>${esc(c.title)}</h2></div>
    </a>
    <a class="small-link" href="#quiz/${c.number}">${stats?label:progressText(c)}${icon('arrow',16)}</a>
  </div>`;
}
function library() {
  main.innerHTML=`<section class="page-head"><h1>文章库</h1><label class="search">${icon('search')}<input id="search" type="search" placeholder="搜索标题、学科或日期" aria-label="搜索标题、学科或日期"></label></section><div id="shelf"></div>`;
  const filter=()=>{
    const q=$('#search').value.toLowerCase().trim();
    const items=catalog.filter(c=>[c.title,c.number,c.intro,c.topic,c.day].join(' ').toLowerCase().includes(q));
    $('#shelf').innerHTML=items.map(c=>row(c)).join('')||'<p class="empty">没有匹配的文章，试试其他关键词。</p>';
  };
  $('#search').oninput=filter;
  filter();
}
function progress() {
  const attempted=catalog.filter(c=>last(c.number));
  const right=attempted.reduce((n,c)=>n+last(c.number).score,0);
  const read=catalog.filter(c=>get(c.number).read).length;
  const active=catalog.filter(c=>get(c.number).read||get(c.number).pos||last(c.number)||get(c.number).draft?.some(x=>x));
  main.innerHTML=`<section class="page-head"><h1>学习记录</h1></section>
   <div class="totals"><div><b>${read}</b>已读文章</div><div><b>${attempted.length}</b>已测文章</div><div><b>${right} / ${3*attempted.length}</b>答对题数</div></div>
   ${StudySync.badge()}
   <p class="footnote">这里按本机每篇最近一次提交统计。开启同步后，交卷时会把答案发到私有仓库，供后续选题和讲评使用。阅读进度和草稿只存在本机。</p>
   ${active.length?active.map(c=>row(c,true)).join(''):'<p class="empty">从今天的文章开始吧。<br><a class="primary" href="#home">去阅读</a></p>'}`;
  StudySync.refresh();
}
const dataCache=new Map();
let currentRead=null, scrollTimer, routeId=0;
async function fetchLesson(c) {
  if (!dataCache.has(c.number)) {
    const res=await fetch(`./read/${c.number}.json?v=${c.version}`);
    if (!res.ok) throw Error('missing');
    const data=await res.json();
    dataCache.set(c.number,data);
  }
  return dataCache.get(c.number);
}
function subhead(c, back=false) {
  return `<div class="backline"><a href="${back?'#read/'+c.number:'#'+sourcePage()}">${icon('back',17)}${back?'返回文章':{home:'每日一读',library:'文章库',progress:'学习记录'}[sourcePage()]}</a>
  ${back?'<span>第 '+c.number+' 篇</span>':'<button id="size" aria-label="切换正文字号">'+(get('large',false)?'字号 −':'字号 ＋')+'</button>'}</div>`;
}
function exercise(box) {
  if(box.dataset.experiment==='circle'){
    const range=box.querySelector('input');
    range.oninput=()=>{
      const w=range.valueAsNumber;
      box.querySelector('.signal').style.width=(w*10)+'px';
      box.querySelector('output').textContent=w+' 格'+(w===12?' · 横竖相等':'');
    };
    range.oninput();
    return;
  }
  if(box.dataset.experiment==='blind-spot'){
    const button=box.querySelector('button');
    button.onclick=()=>{
      const hidden=box.querySelector('.sight').classList.toggle('no-lines');
      button.textContent=hidden?'显示线段':'隐藏线段';
      button.setAttribute('aria-pressed',String(!hidden));
    };
    return;
  }
  box.innerHTML=`<div class="experiment"><h3>同样净增 8 家，谁改变了决定？</h3>
  <label for="loss">被劝退的商户 <output for="loss" id="amount"></output></label>
  <input type="range" min="0" max="32" step="1" value="12" id="loss">
  <div class="axis"><span>0 家</span><span>32 家</span></div>
  <div class="matrix" aria-live="polite"></div></div>`;
  const slider=$('#loss');
  function draw(){
    const a=slider.valueAsNumber;
    $('#amount').textContent=a+' 家';
    $('.matrix').innerHTML=`<div>都会续约<b>${60-a}</b></div><div class="bad">被劝退<b>${a}</b></div><div class="good">被挽回<b>${8+a}</b></div><div>都不续约<b>${32-a}</b></div><p>改变决定 ${8+2*a} 家 · 净增续约 8 家</p>`;
  }
  slider.oninput=draw;draw();
}
function reading(c,data) {
  const id=c.number;
  main.innerHTML=`<div class="reader">${subhead(c)}
   <article><header>${issueInfo(c)}<h1>${esc(c.title)}</h1><div class="date">${dateLabel(c.day)}</div></header>
   <img class="banner" src="./${c.cover}.svg" width="960" height="514" alt="">
   <div class="prose" data-font="${get('large',false)?'big':'normal'}">${data.body}</div></article>
   <section class="after"><h2>读完了，试试三道题</h2><a href="#quiz/${id}" class="primary">${last(id)?'查看答题记录':'开始自测'} ${icon('arrow')}</a></section>
   </div>`;
  $('#jump').hidden=false;
  $('#jump').href='#quiz/'+id;
  $('#jump').innerHTML=icon('pen',16)+(last(id)?'查看自测':'去答题');
  main.querySelectorAll('[data-experiment]').forEach(exercise);
  $('#size').onclick=()=>{
    const large=!get('large',false);
    put('large',large);$('.prose').dataset.font=large?'big':'normal';
    $('#size').textContent=large?'字号 −':'字号 ＋';
    notify(large?'已切换到大字':'已切换到标准字号'); track();
  };
  const s=get(id);
  currentRead=id;
  if(s.pos>0 && !s.read) window.scrollTo(0, s.pos*readingHeight());
  track();
}
function readingHeight(){return Math.max(1,$('.after').offsetTop+80-window.innerHeight);}
function remember() {
  if(!currentRead) return;
  const pos=Math.min(1,Math.max(0,window.scrollY/readingHeight()));
  save(currentRead, {pos,read:pos>=.997||!!get(currentRead).read});
}
function track(){
  if(!currentRead) return;
  $('#bar').style.width=Math.min(100,scrollY/readingHeight()*100)+'%';
  clearTimeout(scrollTimer);scrollTimer=setTimeout(remember,160);
}
window.addEventListener('scroll',track,{passive:true});
window.addEventListener('resize',track);
window.addEventListener('pagehide',remember);
function format(q,a) {
  return q.options?`${a}. ${q.options[letters.indexOf(a)]}`:[a,q.unit].filter(Boolean).join(' ');
}
function normalize(input) {
  return input.normalize('NFKC').trim().replace('−','-');
}
// Match the private grader's decimal equality, including values past JS float precision.
function decimal(input) {
  const value=normalize(input);
  const [whole,fraction='']=value.replace(/^-/,'').split('.');
  const units=whole.replace(/^0+/,'')||'0', tail=fraction.replace(/0+$/,'');
  return (value.startsWith('-')&&(units!=='0'||tail)?'-':'')+units+'.'+tail;
}
function correct(q,text) {
  if(q.options) return text===q.answer;
  return /^-?(?:\d+\.?\d*|\.\d+)$/.test(normalize(text)) && decimal(text)===decimal(q.answer);
}
function quiz(c,data) {
  const qs=data.questions,id=c.number;
  const s=get(id);
  if(last(id)&&!s.draft) return results(c,qs);
  const values=s.draft||['','',''];
  main.innerHTML=`<div class="reader quiz">${subhead(c,true)}
  <header><span class="eyebrow">理解自测 · 共 3 题</span><h1>${esc(c.title)}</h1></header>
  <form id="quiz" novalidate>${qs.map((q,i)=>`<fieldset>
     <legend><span>0${i+1}</span> ${esc(q.text)}</legend>
     ${q.options?q.options.map((op,k)=>`<label class="option"><input type="radio" name="q${i}" value="${letters[k]}" ${values[i]===letters[k]?'checked':''}><b>${letters[k]}</b>${esc(op)}</label>`).join(''):
      `<label class="answer"><input inputmode="decimal" autocomplete="off" name="q${i}" placeholder="请输入数字" aria-label="第 ${i+1} 题数值" value="${esc(values[i])}"><span>${esc(q.unit)}</span></label>`}
     <div class="error" role="alert"></div>
   </fieldset>`).join('')}
   <div class="submit"><button class="primary" type="submit">提交答案 ${icon('arrow')}</button><span id="answered"></span></div>
   ${last(id)?'<button id="cancel" type="button">取消重做，查看上次记录</button>':''}
  </form></div>`;
  const form=$('#quiz');
  const answers=()=>qs.map((q,i)=>form.elements.namedItem('q'+i).value.trim());
  function count(){
    $('#answered').textContent='已答 '+answers().filter(Boolean).length+' / 3';
  }
  count();
  form.oninput=e=>{
    e.target.closest('fieldset').querySelector('.error').textContent='';
    save(id,{draft:answers()});count();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const vals=answers();
    let bad;
    qs.forEach((q,i)=>{
      const group=form.querySelectorAll('fieldset')[i];
      let message='';
      if(!vals[i]) message='请先完成这道题';
      else if(vals[i].length>40) message='请把答案控制在 40 个字符内';
      else if(!q.options&&!/^-?(?:\d+\.?\d*|\.\d+)$/.test(normalize(vals[i]))) message='请输入数字，无需填写单位';
      group.querySelector('.error').textContent=message;
      if(message&&!bad) bad=group;
    });
    if(bad){bad.querySelector('input').focus({preventScroll:true});bad.scrollIntoView({block:'center'});return;}
    const score=qs.reduce((n,q,i)=>n+Number(correct(q,vals[i])),0);
    save(id,{attempts:[...(get(id).attempts||[]),StudySync.makeAttempt(c,vals,score)],draft:null});
    results(c,qs);
    StudySync.kick();
  };
  if($('#cancel')) $('#cancel').onclick=()=>{save(id,{draft:null});results(c,qs);};
}
function results(c,qs) {
  const id=c.number, attempts=get(id).attempts, {score,values}=last(id);
  const next=catalog.find(i=>i.day===c.day&&i.number!==id&&!last(i.number));
  main.innerHTML=`<div class="reader quiz">${subhead(c,true)}
   <h1>${esc(c.title)}</h1>
   <section class="score"><div><span>第 ${attempts.length} 次自测</span><h2>${score===3?'全部正确':'答对 '+score+' 题'}</h2></div><strong>${score}<small> / 3</small></strong></section>
   <div class="controls"><button id="redo">${icon('redo')}重新答题</button><button id="copy">${icon('copy')}复制答案</button></div>
   ${StudySync.badge(id)}
   <div id="manual-copy"></div>
   ${qs.map((q,i)=>{
     const ok=correct(q,values[i]);
     return `<section class="explain"><h2 class="${ok?'ok':'no'}">${icon(ok?'check':'cross')} 第 ${i+1} 题 · ${ok?'正确':'再想一想'}</h2>
      <p>${esc(q.text)}</p><p class="response">你的答案　${esc(format(q,values[i]))}
      ${ok?'':'<br>正确答案　'+esc(format(q,q.answer))}</p><p class="why">${esc(q.why)}</p></section>`;
    }).join('')}
   <div class="submit"><a class="primary" href="${next?'#read/'+next.number:'#home'}">${next?'阅读另一篇':'回到每日一读'} ${icon('arrow')}</a></div>
  </div>`;
  StudySync.refresh();
  $('#redo').onclick=()=>{save(id,{draft:['','','']});quiz(c,{questions:qs});window.scrollTo(0,0);};
  $('#copy').onclick=async()=>{
    const text=`第 ${id} 篇《${c.title}》第 ${attempts.length} 次答题：`+qs.map((q,i)=>`${i+1}. ${values[i]}${q.unit||''}`).join('，');
    try {await navigator.clipboard.writeText(text);notify('答案已复制，可粘贴回对话');}
    catch {
      $('#manual-copy').innerHTML='<textarea readonly aria-label="长按复制答案"></textarea>';
      const field=$('#manual-copy textarea');field.value=text;field.select();notify('请长按复制答案');
    }
  };
  window.scrollTo(0,0);
}
async function route(){
  const ticket=++routeId;
  remember();currentRead=null;clearTimeout(scrollTimer);$('#bar').style.width='0';
  const [view='home',id]=location.hash.slice(1).split('/');
  const archived=retired.find(item=>item.number===id);
  if(archived && (view==='read'||view==='quiz')){
    location.replace('#read/'+archived.replacement);
    notify('这天已改为一篇，已打开新版文章。');
    return;
  }
  const c=catalog.find(item=>item.number===id);
  document.title=c?c.title+' · 知外':'知外 · 每日一读';
  $('#jump').hidden=true;
  const section=(c?sourcePage():view==='sync'?'progress':view)||'home';
  document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+section?'page':'false'));
  main.focus({preventScroll:true});window.scrollTo(0,0);
  if(c&&(view==='read'||view==='quiz')){
    main.innerHTML='<p class="empty">正在打开…</p>';
    try{
      const data=await fetchLesson(c);
      if(ticket!==routeId)return;
      if(view==='read') reading(c,data);else quiz(c,data);
    }catch(e){
      if(ticket===routeId)main.innerHTML='<p class="empty">暂时无法打开这篇文章，请检查网络。<br><button class="primary" id="retry">重新加载</button></p>';
      if($('#retry'))$('#retry').onclick=route;
      console.error(e);
    }
  } else {
    put('source',['library','progress'].includes(view)?view:'home');
    if(view==='library') library();else if(view==='progress')progress();else if(view==='sync')StudySync.setup();else home();
  }
}
history.scrollRestoration='manual';
window.addEventListener('hashchange',route);
route();
StudySync.startup();
