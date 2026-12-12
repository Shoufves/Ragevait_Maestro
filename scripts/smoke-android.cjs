/* node scripts/smoke-android.cjs SERIAL. Requires the Debug APK and Playwright. */
const {_android}=require('playwright')
const {execFileSync}=require('node:child_process')
const path=require('node:path')
const assert=require('node:assert/strict')
const serial=process.argv[2],app='com.ragebait.maestro'
const adb=path.join(process.env.ANDROID_HOME||path.join(process.env.LOCALAPPDATA,'Android','Sdk'),'platform-tools','adb.exe')
const run=(...args)=>execFileSync(adb,['-s',serial,...args],{encoding:'utf8',timeout:15000}).trim()
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function main() {
  assert.ok(serial,'请指定 adb devices 中的设备')
  const expectedVersion=require('../package.json').version
  assert.ok(run('shell','dumpsys','package',app).split(/\r?\n/).some(line=>line.trim()==='versionName='+expectedVersion))
  run('shell','am','start','-W','-n',app+'/.MainActivity')
  const device=(await _android.devices({omitDriverInstall:true})).find(d=>d.serial()===serial)
  assert.ok(device,'指定设备未就绪')
  let page,storage,offline=false
  try {
    const webview=await device.webView({pkg:app},{timeout:10000})
    page=await webview.page()
    const context=page.context()
    page.setDefaultTimeout(7000)
    const button=(name)=>page.getByRole('button',{name,exact:typeof name==='string'}).filter({visible:true}).first()
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.locator('.mast').waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    if(!await page.locator('.onboarding').isVisible()) {
      console.log('游戏已在真机运行；检测到现有局面，保留现场。')
      return
    }
    const keys=['ragebait.profile.v1','ragebait.guide.v3','ragebait.scenes.v1']
    storage=await page.evaluate(keys=>keys.map(k=>[k,localStorage.getItem(k)]),keys)
    await context.setOffline(true); offline=true
    await page.reload();await page.locator('.onboarding').waitFor()
    await page.evaluate(()=>Promise.all([...document.images].map(im=>im.decode())))
    console.log('WebView 断网重载，随包首页和图片通过。')
    if(await button(/下一步.*感兴趣/).isVisible()) {
      await button(/下一步.*感兴趣/).click()
      await button(/进入信息流/).click()
    }
    else await button('直接开冲').click()
    const coach=page.locator('.coach')
    if(!await coach.isVisible()) await button('新手教程').click()
    await coach.waitFor()
    await coach.getByRole('button',{name:'跳过教学'}).click()
    await coach.getByRole('button',{name:'再点一次确认跳过'}).click()
    await coach.waitFor({state:'detached'})
    await page.locator('.post').first().waitFor()
    assert.equal(await page.locator('.post').count(),5)
    console.log('注册或沿用身份、引导局发言与跳过、五席首页通过。')
    const mood=()=>page.locator('.sidebar meter').first().getAttribute('value')
    const before=Number(await mood())
    run('shell','am','start','-W','-a','android.intent.action.MAIN','-c','android.intent.category.HOME')
    assert.ok(!run('shell','dumpsys','activity','activities').split('\n').some(line=>
      /topResumedActivity/.test(line) && line.includes(app)),'游戏仍在前台')
    await wait(6100)
    run('shell','am','start','-W','-n',app+'/.MainActivity')
    assert.ok(Math.abs(before-Number(await mood()))<=1,'后台心情仍在消耗')
    await button('进入讨论').click()
    await button('回复').click()
    await page.getByRole('dialog',{name:'选择回复'}).waitFor()
    if(process.argv.includes('--system-back')) {
      run('shell','input','keyevent','4')
      console.log('设备系统返回键已触发。')
    } else await button('关闭').click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
    await page.locator('.thread-head').waitFor()
    assert.equal(await page.locator('.comment.own').count(),0)
    console.log('关闭回复抽屉仍在原帖，切后台 6 秒后恢复。')
    await page.clock.install()
    for(let visit=0;visit<5;visit++) {
      for(let i=0;i<4;i++) {
        await button('回复').click()
        const action=button(/暴躁引战|精准开火/)
        const selected=await action.locator('strong').textContent()
        await action.click()
        assert.ok((await page.locator('.comment.own').last().innerText()).includes(selected))
        if(await button('知道了').isVisible()) await button('知道了').click()
      }
      await button(/返回 待查/).click()
      if(await page.locator('.post').filter({hasText:'置顶热搜'}).count()) break
      await page.locator('.post').last().getByRole('button',{name:'进入讨论'}).click()
    }
    const pin=page.locator('.post').filter({hasText:'置顶热搜'})
    await button('技能树').click()
    await page.locator('[data-skill="1"]').click()
    await button('学习 · 150 币').click()
    assert.equal(await page.locator('[data-skill="1"]').getAttribute('data-state'),'owned')
    await button('关闭').click()
    await pin.getByRole('button',{name:'进入讨论'}).click()
    await page.locator('.comment').last().getByRole('button',{name:'回复',exact:true}).click()
    await button(/经典反串|精准开火/).click()
    const own=await page.locator('.comment.own p').innerText()
    await button(/返回 待查/).click()
    await button('热搜').click()
    await page.getByRole('dialog').getByRole('button',{name:'进入',exact:true}).last().click()
    assert.equal(await page.locator('.comment.own p').innerText(),own)
    await button(/返回 待查/).click()
    for(let i=0;i<12 && !await button('再来一局').isVisible();i++) {
      await page.clock.runFor(40000)
      if(await button('知道了').isVisible()) await button('知道了').click()
    }
    await button('再来一局').click()
    await button('直接开冲').waitFor()
    assert.deepEqual(errors,[])
    console.log('选句发送、购技、置顶热搜、剧情、从榜单重进、终局及重开通过。终局使用测试时钟。')
  } finally {
    try {
      if(offline && page) await page.context().setOffline(false)
      if(storage && page) {
        await page.evaluate(pairs=>{for(const [k,v] of pairs) v===null?localStorage.removeItem(k):localStorage.setItem(k,v)},storage)
        await page.reload()
      }
    } finally {await device.close()}
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
