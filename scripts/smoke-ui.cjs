/* Run with Playwright on NODE_PATH. Pass a dev URL or the installed Electron EXE. */
const { chromium, _electron } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const output = path.join(root, '.npm-cache', 'ui-check')
const source = process.argv[2]
const mobile = process.argv.includes('--mobile')
const isExe = source?.toLowerCase().endsWith('.exe')
const fullTree = process.argv.includes('--full-tree')
const windowScene = require('../src/data/scenes.json').find(s=>s.id==='daily_window')

async function checkLaunch(page, suffix) {
  const splash = page.locator('.splash')
  await splash.waitFor()
  assert.equal(await page.locator('.mast').count(),0)
  await page.evaluate(async()=>Promise.all([...document.images].map(im=>im.decode())))
  await page.waitForTimeout(1250)
  await page.screenshot({path:path.join(output,suffix+'-launch.png')})
  await page.locator('.mast').waitFor()
  const settings=page.getByRole('button',{name:'设置',exact:true})
  await settings.click()
  const music=page.getByRole('switch',{name:'背景音乐'})
  const effects=page.getByRole('switch',{name:'游戏音效'})
  const muted=page.getByRole('switch',{name:'全部静音'})
  await page.waitForFunction(()=>window.tracks.some(t=>t.loop && !t.paused && t.currentTime>0))
  assert.ok(await page.evaluate(()=>window.tracks.find(t=>t.loop).duration>100))
  await page.screenshot({path:path.join(output,suffix+'-settings.png')})
  await music.click()
  assert.ok(await page.evaluate(()=>window.tracks.find(t=>t.loop).paused))
  await music.click()
  await effects.click()
  assert.ok(await page.getByRole('button',{name:'试听音效'}).isDisabled())
  await page.getByRole('slider',{name:'背景音乐音量'}).press('ArrowRight')
  await page.locator('.credits>summary').click()
  await page.getByText('短帖采风出处',{exact:true}).click()
  assert.equal(await page.locator('.credits .licenses p').count(),44)
  await page.getByText('短帖采风出处',{exact:true}).click()
  await page.getByText('来源与许可全文',{exact:true}).click()
  const usage=await page.locator('.licenses pre').innerText()
  for(const label of ['Music by Eric Matyas','www.soundimage.org','Soundimage International Public License','Cole Bemis','Adobe','Lucide Contributors']) assert.ok(usage.includes(label))
  assert.ok(await page.locator('.drawer').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  assert.ok(await page.evaluate(()=>window.tracks.every(t=>t.paused)))
  await page.evaluate(()=>{
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForFunction(()=>window.tracks.some(t=>t.loop && !t.paused))
  assert.equal(await page.evaluate(()=>window.tracks.filter(t=>t.loop).length),1)
  await muted.click()
  assert.ok(await page.evaluate(()=>window.tracks.every(t=>t.paused)))
  await page.reload()
  await splash.click()
  await settings.click()
  assert.ok(await muted.isChecked())
  assert.ok(!await effects.isChecked())
  assert.equal(await page.getByRole('slider',{name:'背景音乐音量'}).inputValue(),'26')
  assert.ok(await page.evaluate(()=>window.tracks.every(t=>t.paused)))
  await muted.click()
  await effects.click()
  await page.getByRole('button',{name:'试听音效'}).click()
  await page.waitForFunction(()=>window.tracks.some(t=>t.src.endsWith('purchase.wav')))
  await page.keyboard.press('Escape')
  await page.locator('.drawer').waitFor({state:'detached'})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.evaluate(()=>{
    localStorage.removeItem('ragebait.audio.v1')
    localStorage.setItem('ragebait.muted','1')
  })
  await page.reload()
  assert.equal(await splash.evaluate(el=>getComputedStyle(el).animationName),'none')
  await page.keyboard.press('Enter')
  await settings.click()
  assert.ok(await muted.isChecked())
  await muted.click()
  await page.keyboard.press('Escape')
  await page.emulateMedia({reducedMotion:'no-preference'})
  console.log(suffix+': splash, skip, music, sound settings, credits and resume passed')
}

async function verifyInterestSwipe(page) {
  const scroller=page.locator('.bubble-scroller')
  const chips=scroller.locator('.bubble-chip')
  await chips.first().click()
  const pressed=await chips.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-pressed')))
  const sample=()=>chips.first().evaluate(el=>{
    const area=el.closest('.bubble-scroller')
    return {left:area.scrollLeft,offset:el.getBoundingClientRect().left+area.scrollLeft,y:el.getBoundingClientRect().top,
      motion:getComputedStyle(el).animationName,snap:getComputedStyle(area).scrollSnapType}
  })
  const initial=await sample()
  const session=await page.context().newCDPSession(page)
  const rect=await scroller.boundingBox()
  const x=Math.round(rect.x+rect.width*.8),y=Math.round(rect.y+rect.height*.5)
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true})
  try {
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    for(let i=1;i<=7;i++) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-24*i,y}]})
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await page.waitForFunction(()=>document.querySelector('.bubble-scroller').scrollLeft>40)
    const end=await sample()
    assert.equal(end.motion,'none');assert.equal(end.snap,'none')
    assert.ok(Math.abs(initial.offset-end.offset)<1.5 && Math.abs(initial.y-end.y)<1.5,'滑动时话题位置漂移')
    assert.deepEqual(await chips.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-pressed'))),pressed,'滑动误触选项')
  } finally { await session.detach() }
}

async function verifyPostImage(page) {
  const image=page.locator('.post').filter({has:page.locator('.image-link')}).first()
  for(let i=0;i<20 && !await image.count();i++) {
    await page.clock.runFor(5100)
    await page.getByRole('button',{name:'刷新',exact:true}).click()
  }
  const title=await image.locator('h2').innerText()
  const link=image.getByRole('button',{name:'查看帖子：'+title,exact:true})
  const alt=await link.locator('img').getAttribute('alt')
  assert.ok(alt && await link.locator('img').evaluate(async im=>{await im.decode();return im.naturalWidth>0}))
  await link.click()
  assert.equal(await page.locator('.thread-head img').getAttribute('alt'),alt)
  await page.getByRole('button',{name:/返回 待查/}).click()
}

async function verifyFullTree(page) {
  const nav=page.getByRole('button',{name:'技能树',exact:true}).filter({visible:true})
  const balance=()=>page.locator('.tree-balance span').last().locator('b').innerText().then(v=>Number(v.replaceAll(',','')))
  const bought=new Set()
  for(let visit=0;visit<35 && !bought.has(13);visit++) {
    await page.locator('.post').filter({hasNotText:'置顶热搜'}).last().getByRole('button',{name:'进入讨论'}).click()
    const goal=page.locator('.strategy-readout b').first()
    const plan={轮流接话:['mild','classic','classic'],给争论收尾:['classic','aggressive','mild'],引出分歧:['mild','classic','aggressive']}
    const name=(await goal.innerText()).split(' · ')[0]
    assert.ok(plan[name],'普通帖应有讨论目标')
    for(const [step,tier] of plan[name].entries()) {
      assert.equal(await goal.innerText(),name+' · '+step+'/3')
      assert.doesNotMatch(await page.locator('.strategy-readout').innerText(),/稳退|再留.*秒|用(温和|经典或阴阳|强攻)回复/)
      await page.locator('[data-floor="'+(1+step%2)+'"] .reply-link').click()
      await checkChoiceLabels(page)
      await page.locator('.choice[data-tier="'+tier+'"]').click()
      assert.match(await page.locator('.floor-receipt').last().innerText(),step===2?/完成讨论/:new RegExp('讨论 '+(step+1)+'/3'))
    }
    assert.match(await page.locator('.strategy-readout').innerText(),/3\/3.*已完成/s)
    await page.getByRole('button',{name:/返回 待查/}).click()
    await nav.click()
    assert.equal(await page.locator('.tree-node').count(),15)
    for(const [id,price] of [[4,200],[5,650],[6,1250],[13,2000]]) {
      const node=page.locator('[data-skill="'+id+'"]')
      if(bought.has(id)) continue
      if(await node.getAttribute('data-state')!=='ready') break
      await node.click()
      const before=await balance()
      await page.locator('.skill-command .learn').click()
      assert.equal(await balance(),before-price)
      assert.equal(await node.getAttribute('data-state'),'owned')
      bought.add(id)
    }
    if(bought.has(13)) assert.equal(await page.locator('[data-skill="12"]').getAttribute('data-state'),'excluded')
    await page.locator('.drawer .icon').click()
    await page.clock.runFor(11000)
  }
  assert.ok(bought.has(13),'赚取历练，实购对线专精')
  console.log('普通帖目标、历练、实付专精与同线互斥通过。')
}

async function checkChoiceLabels(page,hard=false) {
  const choices=page.locator('.choice')
  assert.ok(await choices.count()>0)
  for(const text of await choices.allInnerTexts()) {
    if(hard) assert.doesNotMatch(text,/被查时违规|[+]\d[\d,]*\s*分|狂欢值|心情|刷屏优先审查|发送即满/)
    else {
      assert.match(text,/被查时违规/)
      assert.match(text,/[+]\d[\d,]*\s*分/)
    }
    assert.doesNotMatch(text,/本句推进|本句完成|可稳退|对方会追评/)
  }
  if(hard) assert.equal(await page.locator('.choice small,.choice.fatal,.patrol-note').count(),0)
}

async function verifyRiskExit(page) {
  await page.reload()
  await page.locator('[data-mode=normal]').click()
  await page.getByRole('button',{name:'直接开冲'}).click()
  await page.locator('.post').last().getByRole('button',{name:'进入讨论'}).click()
  for(let turn=0;turn<52;turn++) {
    await page.getByRole('button',{name:/^回复(?:\s*接话恢复心情)?$/}).first().click()
    if(await page.locator('.choice.fatal').count()) {
      assert.ok(await page.getByText('发送即满 100 狂欢值，将封号',{exact:true}).first().isVisible())
      const wallet=page.locator('.sidebar .stat-row').last()
      const before=await wallet.textContent()
      const heat=()=>page.locator('.sidebar meter.risk').getAttribute('value').then(Number)
      const riskBefore=await heat()
      const pending=await page.locator('.retreat').innerText()
      const marksBefore=await page.locator('.sidebar [data-tour=shield] b').innerText()
      await page.getByRole('button',{name:'返回主页'}).click()
      assert.equal(await page.locator('.post').count(),5)
      assert.equal(await wallet.textContent(),before)
      await page.clock.runFor(3200)
      // A pending review can add a mark after departure, even though the last option was never sent.
      if(await page.locator('.result').count()) {
        assert.match(pending,/回主页后仍会查旧发言/)
        const warning=await page.locator('.result .final-warning').innerText()
        assert.match(warning,/#\d+ 楼.*标记.*狂欢值 \+\d+/)
        assert.ok(riskBefore+Number(warning.match(/狂欢值 \+(\d+)/)[1])>=100)
        console.log('退帖复核封号',riskBefore,warning)
      } else {
        const marksAfter=await page.locator('.sidebar [data-tour=shield] b').innerText()
        if(marksAfter===marksBefore) assert.ok(await heat()<riskBefore)
        else {
          assert.match(pending,/回主页后仍会查旧发言/)
          assert.ok(await heat()<=riskBefore+12)
        }
      }
      return
    }
    // Stay in one room. Build risk without layering a fast-exit audit on top of the fatal choice.
    const strong=page.locator('.drawer [data-tier=aggressive],.drawer [data-tier=red_focus]').first()
    const classic=page.locator('.drawer [data-tier=classic]')
    if(await strong.locator('.warn-text').count() && await classic.count()) await classic.click()
    else await strong.click()
  }
  throw Error('未走到满值封号前的最后一次选项')
}

async function run() {
  await fs.mkdir(output, {recursive:true})
  const viewport = mobile ? {width:375,height:812} : {width:1280,height:840}
  const temporaryProfile = await fs.mkdtemp(path.join(output, 'profile-'))
  let browser, app, page
  try {
    if (isExe) {
      app = await _electron.launch({executablePath:source,args:['--user-data-dir='+temporaryProfile,
        '--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=127.0.0.1:9','--proxy-bypass-list=<-loopback>']})
      page = await app.firstWindow()
      await app.evaluate(({BrowserWindow})=>{
        const window=BrowserWindow.getAllWindows()[0]
        window.setSkipTaskbar(true)
        window.setPosition(-10000,0)
        window.setIgnoreMouseEvents(true)
        window.blur()
      })
      await page.context().setOffline(true)
    } else {
      browser = await chromium.launch({channel:'chrome',headless:true})
      page = await browser.newPage({viewport,hasTouch:mobile})
    }
    page.setDefaultTimeout(20000)
    const accountWarning=page.getByRole('dialog',{name:'账号警告'})
    const errors = [], external = []
    page.on('pageerror', error=>errors.push(error.message))
    page.on('request', request=>{
      const url = new URL(request.url())
      if (/^https?:$/.test(url.protocol) && (isExe || !['localhost','127.0.0.1'].includes(url.hostname))) external.push(url.href)
    })
    await page.clock.install()
    await page.addInitScript(()=>{
      window.tracks=[]
      window.Audio=class extends Audio {
        constructor(...args) { super(...args);window.tracks.push(this) }
      }
      const original=crypto.getRandomValues.bind(crypto)
      crypto.getRandomValues=buffer=>buffer instanceof Uint32Array && buffer.length===1 ? (buffer[0]=42,buffer) : original(buffer)
    })
    if (isExe) {
      await page.reload()
      assert.ok(page.url().startsWith('file:') && page.url().includes('app.asar/dist/index.html'))
    }
    else await page.goto(source)
    await page.setViewportSize(viewport)
    const suffix = isExe ? (mobile?'installed-narrow':'installed') : mobile ? 'mobile' : 'desktop'
    const shot = async name=>{
      await page.waitForTimeout(400)
      return page.screenshot({path:path.join(output,suffix+'-'+name+'.png')})
    }
    await checkLaunch(page,suffix)
    if(process.argv.includes('--launch-only')) {assert.deepEqual(errors,[]);assert.deepEqual(external,[]);return}
    await page.getByRole('heading',{name:'创建你的账号'}).waitFor()
    await page.locator('.preview-photo').evaluate(im=>im.decode())
    assert.equal(await page.locator('.preview-photo').getAttribute('alt'),windowScene.imageAlt)
    assert.ok(await page.evaluate(async ()=>{
      await document.fonts.ready
      await Promise.all([...document.images].map(image=>image.decode()))
      return [...document.fonts].some(font=>font.family.includes('Feed SC') && font.status==='loaded')
    }), 'bundled font missing')
    assert.equal(await page.locator('[data-mode=easy]').getAttribute('aria-pressed'),'true')
    await shot('account')
    await page.locator('[data-mode=normal]').click()
    await page.getByRole('button',{name:'开始进阶课'}).waitFor()
    await page.keyboard.press('Escape')
    await page.locator('[data-mode=hard]').click()
    assert.match(await page.locator('.course-gate').innerText(),/先通过进阶课，再通过大师课/)
    await page.getByRole('button',{name:'暂不切换'}).click()
    assert.equal(await page.locator('[data-mode=easy]').getAttribute('aria-pressed'),'true')
    await page.getByLabel('昵称',{exact:true}).fill('窗边测试员')
    await page.locator('input[type=file]').setInputFiles({name:'window-garden.webp',mimeType:'image/webp',
      buffer:await fs.readFile(path.join(root,'public','media','window-garden.webp'))})
    await page.waitForFunction(()=>document.querySelector('.identity-preview img')?.src.startsWith('data:image/'))
    const [w,h,bytes] = await page.locator('.identity-preview img').evaluate(im=>[im.naturalWidth,im.naturalHeight,atob(im.src.split(',')[1]).length])
    assert.equal(w,128); assert.equal(h,128); assert.ok(bytes<=30720)
    await page.getByRole('button',{name:/下一步.*选择感兴趣/}).click()
    await page.getByRole('heading',{name:'选择你感兴趣的内容'}).waitFor()
    if(mobile) await verifyInterestSwipe(page)
    await page.getByRole('button',{name:'一键选热门'}).click()
    await page.getByRole('button',{name:/选好了，进入信息流/}).click()
    const coach=page.locator('.coach')
    await coach.waitFor()
    await coach.getByRole('button',{name:'教学设置'}).click()
    await page.getByRole('dialog',{name:'设置'}).waitFor()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    assert.equal(await coach.getAttribute('data-step'),'welcome')
    await shot('tour-welcome')
    // 遮罩拦截教学之外的点击：欢迎卡时点信息流里的帖子不应进入讨论
    await page.locator('.veil').click({position:{x:5,y:5},force:true})
    assert.equal(await page.locator('.thread-tools').count(),0)
    const step=()=>coach.getAttribute('data-step')
    const stats=page.locator(mobile?'.mobile-status':'.account-box')
    const next=async(...ids)=>{for(const id of ids) {assert.equal(await step(),id);await coach.locator('.next').click()}}
    const click=async(id,sel)=>{
      assert.equal(await step(),id)
      await page.locator(sel).filter({visible:true}).first().click({timeout:5000})
    }
    const finish=async correct=>{
      assert.equal(await step(),'check')
      await page.keyboard.press('ArrowRight')
      await coach.locator('[data-answer="'+(1-correct)+'"]').click()
      await coach.locator('.notice').waitFor()
      assert.equal(await step(),'check')
      await coach.locator('[data-answer="'+correct+'"]').click()
      await next('recap')
      await coach.waitFor({state:'detached'})
    }
    await next('welcome','heart','fire','shield')
    await click('pick','[data-tour=room-post] h2 button')
    await click('compose','.compose')
    await next('points')
    await click('ask','.choice[data-tier=mild]')
    await coach.locator('.card h3').filter({hasText:'积分决定称号和排名'}).waitFor()
    await shot('tour-score')
    await next('score','coins','watch')
    await shot('tour-watch')
    await next('conditions','opening','wait-answer')
    await click('answer','.comment:has(.reply-quote) .reply-link')
    await checkChoiceLabels(page)
    assert.match(await page.locator('.choice[data-tier=classic]').innerText(),/聊起来了.*[+]4/)
    await page.clock.runFor(650)
    await shot('tour-choices')
    await click('respond','.choice[data-tier=classic]')
    await next('healed')
    await click('detail','[data-tour=heart]')
    assert.match(await page.locator('.mood-event:has(.gain)').innerText(),/聊起来了/)
    await next('cooldown')
    await click('detail-close','.drawer .icon')
    await next('one')
    await click('poster','[data-floor="1"] .reply-link')
    assert.match(await page.locator('.choice[data-tier=aggressive]').innerText(),/破防，心情 [+]6/)
    await click('press','.choice[data-tier=aggressive]')
    await shot('mood-gain')
    await next('fracture','readout','two','wait-ping')
    assert.equal(await page.locator('.comment-body p').filter({hasText:'@你'}).count(),1)
    await next('ping')
    assert.match(await page.locator('[data-tour=watch]').innerText(),/已达成/)
    await next('stay')
    await click('leave','[data-tour=back]')
    await next('restored','cool')
    await click('skills','[data-tour=nav-skills]')
    await next('balance')
    await click('tree-close','.drawer .icon')
    await shot('tour-recap')
    await finish(1)
    assert.equal(await page.evaluate(()=>localStorage.getItem('ragebait.guide.v3')),'done')
    assert.equal(await page.evaluate(()=>localStorage.getItem('ragebait.difficulty')),'easy')
    await stats.locator('.mood-link').click()
    const detail=page.getByRole('dialog',{name:'心情明细'})
    await detail.waitFor()
    assert.match(await detail.innerText(),/聊起来了/)
    const before=await detail.innerText()
    await page.clock.runFor(8000)
    assert.equal(await detail.innerText(),before)
    await shot('mood-detail')
    await detail.locator('.icon').click()
    assert.equal(await page.locator('.sidebar meter').first().getAttribute('value'),'80')
    // 手动重开教程，再跳过（需要二次确认），真实局不受影响
    await page.getByRole('button',{name:'新手教程',exact:true}).click()
    assert.ok(await page.locator('[data-course=hard]').isDisabled())
    await page.locator('[data-course=easy]').click()
    await coach.waitFor()
    await coach.getByRole('button',{name:'跳过教学'}).click()
    await coach.getByRole('button',{name:'再点一次确认跳过'}).click()
    await coach.waitFor({state:'detached'})
    assert.equal(await page.evaluate(()=>localStorage.getItem('ragebait.guide.v3')),'done')
    const progress=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ragebait.training.v1')))
    const choose=mode=>page.locator('[data-mode='+mode+']').click()
    const startLesson=name=>page.getByRole('button',{name:'开始'+name+'课'}).click()
    const exitLesson=async()=>{
      await coach.locator('.skip').click()
      await coach.getByText('确认退出练习',{exact:true}).click()
      await coach.waitFor({state:'detached'})
    }
    const floor=n=>'[data-floor="'+n+'"] .reply-link'
    const pick='[data-tour=room-post] h2 button'
    const mildChoice='.choice[data-tier=mild]',strongChoice='.choice[data-tier=aggressive]'
    await page.locator('.post').first().getByRole('button',{name:'进入讨论'}).click()
    await page.locator(floor(1)).click()
    const cached=await page.locator('.choice strong').allTextContents()
    await page.keyboard.press('Escape')
    const title=await page.locator('.thread-head').innerText()
    await page.getByRole('button',{name:'新手教程',exact:true}).click()
    await page.locator('[data-course=normal]').click()
    await next('welcome')
    await click('pick',pick)
    await click('first',floor(1))
    await exitLesson()
    assert.equal((await progress()).advanced,false)
    assert.equal(await page.locator('.thread-head').innerText(),title)
    await page.locator(floor(1)).click()
    assert.deepEqual(await page.locator('.choice strong').allTextContents(),cached)
    await page.reload()
    await page.getByRole('button',{name:'修改账号'}).click()
    await page.getByLabel('昵称',{exact:true}).fill('等面测试员')
    await choose('normal')
    await startLesson('进阶')
    await next('welcome')
    await click('pick',pick)
    await click('first',floor(1))
    assert.match(await page.locator(strongChoice).innerText(),/机会让路人破防/)
    await click('touch',mildChoice)
    await click('early','[data-tour=back]')
    await next('attention','exit','attention-risk')
    await click('return','[data-tour=recent-room]')
    await shot('tour-goal')
    await next('goal')
    await click('witness',floor(2))
    await click('answer','.choice[data-tier=classic]')
    await next('one')
    await click('pro',floor(3))
    await click('push',strongChoice)
    await click('poster',floor(1))
    await click('finish',mildChoice)
    assert.match(await page.locator('[data-tour=goal]').innerText(),/3\/3/)
    await next('done')
    await click('skills','[data-tour=nav-skills]')
    await next('practice','hide','duel','branches')
    await shot('tour-learn')
    await click('learn','.learn')
    await next('wallet')
    await click('tree-close','.drawer .icon')
    await click('report-target',floor(3))
    await click('report','[data-tour=report]')
    await next('wait','result')
    await finish(0)
    assert.equal(await page.getByLabel('昵称',{exact:true}).inputValue(),'等面测试员')
    assert.equal(await page.locator('[data-mode=normal]').getAttribute('aria-pressed'),'true')
    assert.equal((await progress()).advanced,true)
    const leaderboard=()=>page.evaluate(()=>localStorage.getItem('ragebait.leaderboard.v1'))
    assert.equal(await leaderboard(),null)
    await page.getByRole('button',{name:'新手教程',exact:true}).click()
    assert.ok(await page.locator('[data-course=hard]').isEnabled())
    await page.keyboard.press('Escape')
    await choose('hard')
    await startLesson('大师')
    await exitLesson()
    assert.equal((await progress()).master,false)
    assert.equal(await page.locator('[data-mode=normal]').getAttribute('aria-pressed'),'true')
    await choose('hard')
    await startLesson('大师')
    await next('welcome')
    await click('pick',pick)
    await click('opener',floor(1))
    assert.doesNotMatch((await page.locator('.choice').allInnerTexts()).join(' '),/机会让路人破防/)
    await coach.getByText(/发言前看不到得分/).waitFor()
    await checkChoiceLabels(page,true)
    await shot('tour-hidden-break')
    await next('hidden-break')
    await click('try-break',strongChoice)
    await coach.getByText(/楼主破防了，心情/).waitFor()
    assert.match(await page.locator('.comment.own').innerText(),/破防/)
    await next('history','patrol')
    await click('fourth',floor(3))
    await next('flood','review')
    await click('send-fourth',strongChoice)
    await next('scan')
    await shot('tour-warning')
    const warningText=await page.locator('.warning p').boundingBox()
    const explanation=await coach.locator('.card').boundingBox()
    assert.ok(explanation.y>=warningText.y+warningText.height,'教程遮住了警告正文')
    await click('warning','.warning .primary')
    await click('fifth',floor(1))
    await next('zero')
    await click('mild',mildChoice)
    await next('lower','wait-ping','ping')
    await click('leave','[data-tour=back]')
    await next('cool','cooled')
    await finish(1)
    assert.equal(await page.locator('[data-mode=hard]').getAttribute('aria-pressed'),'true')
    assert.equal((await progress()).master,true)
    assert.equal(await leaderboard(),null)
    await page.reload()
    await choose('hard')
    await page.getByRole('button',{name:'直接开冲'}).click()
    const quit=page.getByRole('button',{name:'退出本局',exact:true})
    const quitDialog=page.getByRole('dialog',{name:'退出本局？'})
    await page.keyboard.press('Escape')
    await quitDialog.waitFor()
    await page.keyboard.press('Escape')
    await quitDialog.waitFor({state:'detached'})
    await page.locator('.post').first().getByRole('button',{name:'进入讨论'}).click()
    await page.locator(floor(2)).click()
    await checkChoiceLabels(page,true)
    await page.locator('.choice[data-tier=classic]').click()
    await page.locator('.focus-view').click()
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight))
    await shot('in-game-exit')
    await quit.click()
    await quitDialog.waitFor()
    const paused=await stats.locator('[data-tour=heart]').innerText()
    const activeTitle=await page.locator('.thread-head').innerText()
    await shot('quit')
    await page.clock.runFor(30000)
    assert.equal(await stats.locator('[data-tour=heart]').innerText(),paused)
    await quitDialog.getByRole('button',{name:'继续游戏'}).click()
    assert.equal(await page.locator('.thread-head').innerText(),activeTitle)
    assert.equal(await page.locator('.comment.own').count(),1)
    await page.clock.runFor(3100)
    assert.notEqual(await stats.locator('[data-tour=heart]').innerText(),paused)
    await quit.click()
    const complete=async count=>{
      const score=await quitDialog.locator('b').innerText()
      await quitDialog.getByRole('button',{name:'结算并退出'}).click()
      await page.getByRole('heading',{name:'主动收工'}).waitFor()
      const result=await page.locator('.result-score strong').innerText()
      assert.equal(score,result+' 分')
      const records=JSON.parse(await leaderboard())
      assert.equal(records.length,count)
      assert.equal(records[count-1].ending,'retired')
      assert.equal(records[count-1].difficulty,'hard')
      assert.equal(records[count-1].score,Number(result.replaceAll(',','')))
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ragebait.achievements.v1')).totalRuns),count)
      await page.getByRole('button',{name:'再来一局'}).click()
    }
    assert.equal(await leaderboard(),null)
    await complete(1)
    await page.getByRole('heading',{name:'欢迎回到现场'}).waitFor()
    assert.equal(await page.locator('[data-mode=hard]').getAttribute('aria-pressed'),'true')
    assert.equal((await progress()).master,true)
    await page.getByRole('button',{name:'直接开冲'}).click()
    assert.equal(await page.locator('.sidebar meter').first().getAttribute('value'),'80')
    assert.equal(await page.locator('.recent-threads').count(),0)
    await quit.click()
    await complete(2)
    assert.deepEqual(errors,[])
    console.log(suffix+': all three lessons, replay, gate, hidden break odds, quit, drafts and progress passed')
    if(process.argv.includes('--courses-only')) return
    await page.reload()
    await choose(mobile?'easy':'hard')
    await page.getByRole('button',{name:'直接开冲'}).click()
    const acknowledge=()=>accountWarning.getByRole('button',{name:'知道了'}).click()
    await page.addLocatorHandler(accountWarning,acknowledge)
    const dismissWarning=async()=>{
      if(!await accountWarning.isVisible()) return false
      // Do not let the automatic handler consume the same click twice.
      await page.removeLocatorHandler(accountWarning)
      try {await acknowledge()} finally {await page.addLocatorHandler(accountWarning,acknowledge)}
      return true
    }
    assert.ok(await page.evaluate(async()=>{
      for(const name of ['reply','send','refresh','purchase','break','scan','warning','cool','catch','flagged','incoming','danger','ban','signoff']) {
        const clip=new Audio('./audio/'+name+'.wav')
        await new Promise((ok,fail)=>{clip.onloadedmetadata=ok; clip.onerror=fail; clip.load()})
        if(!(clip.duration>0)) return false
      }
      return true
    }),'missing sound')
    await page.locator('.post').first().waitFor()
    assert.equal(await page.locator('.post').count(),5)
    const checkWidth = async ()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'horizontal overflow')
    await checkWidth(); await shot('feed')
    await page.getByRole('button',{name:'设置',exact:true}).click()
    const grace=await page.locator('.strategy-readout').allTextContents()
    const beforeMood=await page.locator('.sidebar meter').first().getAttribute('value')
    await page.clock.runFor(35000)
    assert.deepEqual(await page.locator('.strategy-readout').allTextContents(),grace)
    assert.equal(await page.locator('.sidebar meter').first().getAttribute('value'),beforeMood)
    await page.keyboard.press('Escape')
    const oldTitles=await page.locator('.post h2').allTextContents()
    await page.locator('.feed-end button').click()
    assert.notDeepEqual(await page.locator('.post h2').allTextContents(),oldTitles)
    assert.ok(await page.locator('.stream-heading button').isDisabled())
    assert.ok(await page.locator('.feed-end button').isDisabled())
    assert.ok(await page.evaluate(()=>window.scrollY<8))
    for (const width of [767,768]) {
      await page.setViewportSize({width,height:viewport.height})
      assert.equal(await page.locator('.sidebar').isVisible(),width>=768)
      assert.equal(await page.locator('.bottom-nav').isVisible(),width<768)
      await checkWidth()
    }
    await page.setViewportSize(viewport)
    const skillNav=page.getByRole('button',{name:'技能树',exact:true}).filter({visible:true})
    await skillNav.click()
    assert.equal(await page.locator('.tree-node[data-state=saving]').count(),3)
    assert.equal(await page.locator('.tree-node[data-state=locked]').count(),12)
    assert.equal(await page.locator('.learn').innerText(),'还差 150 币')
    await page.locator('[data-skill="3"]').click()
    await page.getByRole('button',{name:'查看前置 · 删评跑路'}).click()
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('.skill-detail h3').innerText(),'私信破防')
    await page.keyboard.press('ArrowUp')
    assert.equal(await page.locator('.skill-detail h3').innerText(),'阴阳怪气')
    for(const width of [320,375,620,621,768,1280]) {
      await page.setViewportSize({width,height:viewport.height})
      const bounds=await page.locator('.drawer').evaluate(el=>({
        fits:el.scrollWidth<=el.clientWidth,
        nodes:[...el.querySelectorAll('.tree-node')].map(n=>n.getBoundingClientRect().toJSON()),
      }))
      assert.ok(bounds.fits,'树有横向溢出：'+width)
      for(const node of bounds.nodes) assert.ok(node.width>=44 && node.height>=44,'技能节点触控面积：视口 '+width+'，节点 '+node.width+' × '+node.height)
      for(let i=0;i<bounds.nodes.length;i++) for(let j=i+1;j<bounds.nodes.length;j++){
        const a=bounds.nodes[i],b=bounds.nodes[j]
        assert.ok(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top)
      }
    }
    await page.setViewportSize(viewport)
    await page.keyboard.press('Escape')
    assert.ok(await skillNav.evaluate(el=>document.activeElement===el && document.body.style.overflow!=='hidden'))
    await page.getByRole('button',{name:'进入讨论'}).first().click()
    const reply = async()=>{
      for(let i=0;i<3;i++) {
        await page.getByRole('button',{name:'回复',exact:true}).first().click()
        if(await dismissWarning()) continue
        if(await page.locator('.drawer .choice').count()) return
      }
      throw Error('确认警告后仍无法打开回复')
    }
    await reply(); await page.getByRole('dialog').waitFor()
    const originalOptions=await page.locator('.choice strong').allTextContents()
    await checkChoiceLabels(page,!mobile)
    await checkWidth(); await page.clock.runFor(650);await shot('reply')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.comment.own').count(),0)
    for(let i=0;i<4;i++) {
      await reply()
      if(i===0) assert.deepEqual(await page.locator('.choice strong').allTextContents(),originalOptions)
      if(i===3 && mobile) {
        assert.match(await page.getByRole('button',{name:/暴躁引战/}).innerText(),/刷屏优先审查/)
        assert.doesNotMatch(await page.getByRole('button',{name:/经典反串/}).innerText(),/刷屏优先审查/)
      }
      const selected=await page.getByRole('button',{name:/暴躁引战/}).locator('strong').innerText()
      await page.getByRole('button',{name:/暴躁引战/}).click()
      assert.ok((await page.locator('.comment.own').last().innerText()).includes(selected))
    }
    assert.equal(await page.locator('.comment.own').count(),4)
    await page.locator('.room-readout progress').last().waitFor()
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight))
    await page.locator('.room-readout.retracted').waitFor({state:'attached'})
    await page.evaluate(()=>window.scrollBy(0,-70))
    await page.waitForFunction(()=>!document.querySelector('.room-readout').classList.contains('retracted'))
    await page.clock.runFor(300)
    await page.locator('.room-readout').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)))
    const bars=await page.locator('.room-readout').boundingBox()
    const tools=await page.locator('.thread-tools').boundingBox()
    assert.ok(bars.y>=tools.y+tools.height-1 && bars.y+bars.height<viewport.height/2)
    assert.match(await page.locator('.comment.own .floor-receipt').last().innerText(),/热度.*攻击性.*狂欢/)
    const focus=page.getByRole('button',{name:'只看对线'})
    await focus.click()
    assert.equal(await focus.getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('.comment.own').count(),4)
    await focus.click()
    assert.match(await page.locator('.comment.own').last().innerText(),/刷屏优先审查/)
    const threadTitle=await page.locator('.thread-head').innerText()
    await page.clock.runFor(2000)
    await dismissWarning()
    await skillNav.click()
    await page.locator('[data-skill="1"]').click()
    await page.getByRole('button',{name:'学习 · 150 币'}).click()
    assert.equal(await page.locator('[data-skill="1"]').getAttribute('data-state'),'owned')
    assert.notEqual(await page.locator('[data-skill="2"]').getAttribute('data-state'),'locked')
    await page.locator('[data-skill="2"]').click()
    await checkWidth(); await shot('skills')
    await page.getByRole('button',{name:'关闭',exact:true}).click()
    assert.equal(await page.locator('.thread-head').innerText(),threadTitle)
    assert.equal(await page.locator('.comment.own').count(),4)
    await page.getByRole('button',{name:/返回 待查/}).click()
    await page.locator('.recent-threads button').first().click()
    assert.equal(await page.locator('.thread-head').innerText(),threadTitle)
    assert.equal(await page.locator('.comment.own').count(),4)
    await page.getByRole('button',{name:'切换小号'}).click()
    await reply()
    await page.getByRole('button',{name:/经典反串/}).click()
    await page.getByText('临时小号',{exact:true}).waitFor()
    await page.getByRole('button',{name:/返回 待查/}).click()
    // Unlock via earned and settled points; buy and return through the actual home screen.
    for(let attempt=0;attempt<14 && !await page.getByText('置顶热搜',{exact:true}).count();attempt++) {
      await page.locator('.post').last().getByRole('button',{name:'进入讨论'}).click()
      const goal=(await page.locator('.strategy-readout b').innerText()).split(' · ')[0]
      const plan={轮流接话:['mild','classic','classic'],给争论收尾:['classic','aggressive','mild'],引出分歧:['mild','classic','aggressive']}
      for(const [n,tier] of [...plan[goal],'classic','classic'].entries()) {
        await page.locator('[data-floor="'+(1+n%2)+'"] .reply-link').click()
        if(await dismissWarning() && !await page.locator('.drawer .choice').count()) {
          await page.locator('[data-floor="'+(1+n%2)+'"] .reply-link').click()
        }
        await page.locator('.drawer [data-tier='+tier+'],.drawer [data-tier=red_focus]').first().click()
      }
      await page.getByRole('button',{name:/返回 待查/}).click()
      await page.clock.runFor(11000)
    }
    const pinned=page.locator('.post').filter({hasText:'置顶热搜'})
    await pinned.getByRole('button',{name:'进入讨论'}).click()
    const opener=page.locator('.comment').last()
    await opener.getByRole('button',{name:'回复',exact:true}).click()
    await page.getByRole('button',{name:/经典反串|精准开火/}).first().click()
    await page.locator('.boss-progress').waitFor()
    const scriptReply=await page.locator('.comment.own p').last().innerText()
    await page.getByRole('button',{name:/返回 待查/}).click()
    await pinned.getByRole('button',{name:'进入讨论'}).click()
    assert.ok((await page.locator('.comment.own').allTextContents()).some(s=>s.includes(scriptReply)))
    await page.getByRole('button',{name:/返回 待查/}).click()
    // Advance monotonic foreground time through the normal clock adapter.
    for(let i=0;i<25;i++) {
      await page.clock.runFor(40000)
      await accountWarning.getByRole('button',{name:'知道了'}).evaluateAll(buttons=>buttons[0]?.click())
      if(await page.getByRole('button',{name:'再来一局'}).isVisible()) break
    }
    await page.getByRole('button',{name:'再来一局'}).waitFor()
    const parts=await page.locator('.score-breakdown dd').allTextContents()
    const number=text=>Number(text.replaceAll(',',''))
    assert.ok(number(parts[1])>0)
    assert.equal(number(await page.locator('.result-score strong').innerText()),number(parts[0])+number(parts[1]))
    const audit=page.locator('.audit')
    assert.equal(await audit.locator('p').count(),0)
    await audit.locator('summary').click()
    await audit.locator('p').first().waitFor()
    assert.ok(await audit.locator('p').count()<=40)
    await audit.locator('summary').click()
    await audit.locator('p').first().waitFor({state:'detached'})
    await checkWidth(); await shot('result')
    await page.getByRole('button',{name:'再来一局'}).click()
    await page.reload()
    await page.getByRole('button',{name:'直接开冲'}).click()
    assert.equal(await page.locator('.post').count(),5)
    assert.match(await page.locator('.sidebar .stat-row').last().innerText(),/0/)
    if(fullTree) {
      await verifyFullTree(page)
      await page.reload()
      await page.getByRole('button',{name:'直接开冲'}).click()
    }
    await verifyPostImage(page)
    await verifyRiskExit(page)
    assert.deepEqual(errors,[]); assert.deepEqual(external,[])
    console.log(suffix+': register/crop, five posts, reply/cancel, purchase, alt, pinned Boss, scripted reply, re-entry, ending and persistent restart passed; avatar '+bytes+' bytes; no external requests')
  } catch (error) {
    if (page && !page.isClosed()) {
      console.error('Step:',await page.locator('.coach').getAttribute('data-step',{timeout:300}).catch(()=>null),'Page:',page.url(), (await page.locator('body').innerText()).slice(0,350))
      await page.screenshot({path:path.join(output,'failed.png')})
    }
    throw error
  } finally {
    if(app) await app.close()
    if(browser) await browser.close()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
