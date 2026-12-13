// Offline game props. Use Playwright on NODE_PATH, just like the UI smoke tests.
const {chromium}=require('playwright')
const {mkdir}=require('node:fs/promises')
const path=require('node:path')
const rows=require('../src/data/captures.json')

async function main() {
  const out=path.resolve(__dirname,'../public/media/extra')
  await mkdir(out,{recursive:true})
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    const page=await browser.newPage({viewport:{width:896,height:392}})
    const session=await page.context().newCDPSession(page)
    const font=await require('node:fs/promises').readFile(path.resolve(__dirname,'../public/fonts/feed-sc.woff'))
    await page.evaluate(async data=>{
      const face=new FontFace('Feed SC','url(data:font/woff;base64,'+data+')',{weight:'100 900'})
      document.fonts.add(await face.load())
    },font.toString('base64'))
    for(const row of rows) {
      const [id]=row
      await page.evaluate(([id,kind,title,a,b,percent])=>{
        const seed=[...id].reduce((n,ch)=>n+ch.charCodeAt(0),0)
        const light=['#f0f5f9','#faf5eb','#f2f4f0','#f3f1f8'][seed%4]
        const accent=['#135bb8','#127461','#a34713','#7335a5'][seed%4]
        const dark=['#132337','#211c30','#132b2c','#202124'][seed%4]
        document.body.replaceChildren()
        const el=(text,css)=>{
          const node=document.createElement('div')
          node.style.cssText='position:absolute;white-space:pre;'+css
          node.textContent=text
          document.body.append(node)
          return node
        }
        const fit=(node,width)=>{
          while(node.offsetWidth>width && parseFloat(node.style.fontSize)>28)
            node.style.fontSize=(parseFloat(node.style.fontSize)-1)+'px'
          if(node.offsetWidth>width) throw Error('Text overflow: '+id)
        }
        document.body.style.cssText='margin:0;font:32px/1.4 "Feed SC",sans-serif;color:#15191f;background:'+light
        if(kind==='chat') {
          document.body.style.background='#ededed'
          el('‹','left:32px;top:4px;font-size:54px')
          el(title,'top:23px;width:100%;text-align:center;font-weight:bold;padding-bottom:20px;border-bottom:1px solid #ddd')
          el('···','right:34px;top:22px;font-weight:bold')
          for(const [i,s] of [a,b].entries()) {
            const side=i?'right':'left',y=i?252:117
            const tint=i?'#8ae969':'white'
            el(i?'我':title.slice(0,1),side+':32px;top:'+y+'px;background:'+(i?'#435458':accent)+';color:white;border-radius:12px;width:85px;line-height:85px;text-align:center')
            el('',side+':142px;top:'+(y+34)+'px;background:'+tint+';width:22px;height:22px;transform:rotate(45deg)')
            fit(el(s,side+':152px;top:'+y+'px;padding:20px 26px;border-radius:12px;background:'+tint+';font-size:36px'),670)
          }
        } else if(kind==='order') {
          document.body.style.background='#ffd353'
          el('','inset:22px 40px;background:white;border-radius:16px')
          el(title,'left:79px;top:52px;font-size:38px;font-weight:bold')
          el('已完成','right:80px;top:58px;color:#777;font-size:29px')
          fit(el(a,'top:132px;left:80px;font-size:36px'),735)
          el('','left:80px;right:80px;top:220px;border-bottom:3px dashed #ddd')
          el('合计','left:80px;top:270px;font-weight:bold')
          el('¥ '+b,'right:80px;top:250px;font-size:54px;font-weight:bold')
        } else if(kind==='live') {
          document.body.style.background=dark
          el('','top:50px;left:49px;width:20px;height:20px;background:#fd476d;border-radius:50%')
          el(title,'top:37px;left:90px;color:#eceef2')
          el('···','top:32px;right:48px;color:#ccc')
          for(const [i,s] of [a,b].entries()) {
            const y=119+i*110
            el(i?'粉丝  8':'粉丝 12','left:46px;top:'+(y+16)+'px;background:'+(i?'#286292':'#ad3661')+';color:white;padding:5px 14px;font-size:25px;border-radius:6px')
            fit(el(s,'left:198px;top:'+(y+12)+'px;color:white;font-size:38px'),655)
          }
          el('','height:6px;left:0;bottom:12px;background:#ff4874;width:'+(seed%70+17)+'%')
        } else if(kind==='poll') {
          document.body.style.background='white'
          el(title,'left:50px;top:38px;font-weight:bold;font-size:37px')
          for(const [i,s] of [a,b].entries()) {
            const pct=i?100-percent:percent,y=121+i*117
            el('','left:48px;width:800px;top:'+y+'px;height:94px;border-radius:10px;background:#f2f4f7')
            el('','left:48px;width:'+pct*8+'px;top:'+y+'px;height:94px;border-radius:10px;background:'+(i?'#cee9fe':'#ffddab'))
            el(s,'left:73px;top:'+(y+21)+'px;font-size:35px')
            el(pct+'%','right:74px;top:'+(y+22)+'px;font-weight:bold')
          }
        } else if(kind==='cut') {
          document.body.style.background='#080808'
          el(a+'\n'+b,'color:white;top:117px;text-align:center;width:100%;font:40px/1.95 "Feed SC",sans-serif')
        } else {
          const game=kind==='rank'
          if(game) {
            document.body.style.background=dark
            el('','inset:23px;border:2px solid #ddcda257;transform:skew(-3deg)')
            el('◆','top:42px;left:64px;color:#ffd888')
          }
          el(title,'top:45px;left:'+(game?114:57)+'px;color:'+(game?'#ffdea3':'#596272')+';font-size:32px')
          if(!game) el('···','top:37px;right:64px;font-size:42px;color:#626975')
          fit(el(a,'top:120px;left:62px;font-weight:bold;font-size:70px;color:'+(game?'#ffeac5':accent)),770)
          el('','top:254px;left:60px;right:60px;border-top:2px solid '+(game?'#ffffff30':'#00000020'))
          fit(el(b,'top:285px;left:65px;color:'+(game?'white':'#343f48')+';font-size:34px'),775)
        }
      },row)
      const {data}=await session.send('Page.captureScreenshot',{format:'webp',quality:90})
      await require('node:fs/promises').writeFile(path.join(out,id+'.webp'),Buffer.from(data,'base64'))
    }
    console.log('Rendered',rows.length,'offline screenshots')
  } finally {await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
