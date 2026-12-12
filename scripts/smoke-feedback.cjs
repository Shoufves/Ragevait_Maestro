// Production preview; inspect actual gain, damage, audio and reduced-motion paths.
const { chromium }=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs/promises')
const out=path.resolve(__dirname,'../.npm-cache/ui-check')
async function run() {
  const {preview}=await import('vite')
  const server=await preview({preview:{host:'127.0.0.1',port:4196}})
  let browser
  try {
    await fs.mkdir(out,{recursive:true})
    browser=await chromium.launch({channel:'chrome',headless:true})
    for(const width of [320,375,1280]) {
      const quiet=width===320
      const page=await browser.newPage({viewport:{width,height:812},reducedMotion:quiet?'reduce':'no-preference'})
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      page.setDefaultTimeout(6000)
      await page.addInitScript(quiet=>{
        localStorage.setItem('ragebait.profile.v1',JSON.stringify({name:'刚来围观',handle:'tester',avatar:1,interests:[]}))
        localStorage.setItem('ragebait.guide.v3','done')
        localStorage.setItem('ragebait.training.v1',JSON.stringify({basic:'done',advanced:true,master:true}))
        localStorage.setItem('ragebait.difficulty','hard')
        localStorage.setItem('ragebait.muted',quiet?'1':'0')
        const orig=crypto.getRandomValues.bind(crypto)
        crypto.getRandomValues=b=>b instanceof Uint32Array && b.length===1?b.fill(127):orig(b)
        window.pulses=0
        window.oscillators=[]
        const animate=Element.prototype.animate
        Element.prototype.animate=function(...args){
          if(this.matches('.stream')) window.pulses++
          return animate.apply(this,args)
        }
        const start=OscillatorNode.prototype.start
        OscillatorNode.prototype.start=function(...args) {
          window.oscillators.push(this.type)
          return start.apply(this,args)
        }
      },quiet)
      await page.clock.install()
      await page.goto(server.resolvedUrls.local[0])
      await page.getByRole('button',{name:'直接开冲'}).click()
      await page.locator('.secret-post h2 button').click()
      await page.locator('[data-floor="1"] .reply-link').click()
      await page.locator('.drawer [data-tier=mild]').click()
      const status=page.locator(width<768?'.mobile-status':'.account-box')
      const loss=status.locator('.damage[data-stat=mood]')
      assert.equal(await loss.getAttribute('data-delta'),'-10')
      const fx=await page.evaluate(()=>({pulses:window.pulses,tones:window.oscillators}))
      assert.equal(fx.pulses,quiet?0:1)
      assert.equal(fx.tones.includes('triangle'),!quiet)
      if(quiet) assert.deepEqual(fx.tones,[])
      const motion=await loss.evaluate(el=>getComputedStyle(el).animationName)
      if(quiet) assert.equal(motion,'none')
      else assert.match(motion,/arc/)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
      await page.evaluate(()=>document.querySelectorAll('.stat-change').forEach(el=>el.getAnimations().forEach(a=>{a.pause();a.currentTime=320})))
      if(width<768) {
        const toast=await page.locator('.achieve-toast').boundingBox()
        const bar=await status.boundingBox()
        if(toast) assert.ok(toast.y>=bar.y+bar.height)
        const hit=await loss.boundingBox()
        const heart=await status.locator('.mood-link svg').boundingBox()
        assert.ok(hit.y+hit.height<=heart.y+2,'damage must float above the meter')
      }
      await page.screenshot({path:path.join(out,'damage-'+width+'.png')})
      await status.locator('.mood-link').click()
      const dialog=page.getByRole('dialog',{name:'心情明细'})
      assert.match(await dialog.innerText(),/温和回应职业串子/)
      const before=await dialog.innerText()
      await page.clock.runFor(6000)
      assert.equal(await dialog.innerText(),before)
      await dialog.locator('.icon').click()
      await page.clock.runFor(2300)
      assert.equal(await status.locator('.subtle[data-stat=mood]').getAttribute('data-delta'),'-1')
      assert.equal(await page.evaluate(()=>window.pulses),fx.pulses)
      assert.deepEqual(errors,[])
      console.log('PASS',width,fx,motion)
      await page.close()
    }
  } finally {
    await browser?.close()
    await server.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
