import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/gameStore'
import { stories } from '../src/data/feed'
import { SHORT_REPLY_RULES, TAG_SHORT_MEMES, pickContextualShortBystander, pickContextualShortReply } from '../src/data/shortMemes'
import { tutorialScene } from '../src/data/tutorialScene'
import { tagReplies } from '../src/data/replyPools'
import { tiers } from '../src/core/calculator'
import { ContentDeck } from '../src/utils/contentGen'

describe('高串度短句与严格评论接龙逻辑', () => {
  const gameStory = stories.find((s) => s.category === 'game')!
  const dailyStory = stories.find((s) => s.category === 'daily')!

  it('！？拉拉神了？！仅出现在「这期神了」或「这期拉完了」之后', () => {
    const afterShen = pickContextualShortReply(gameStory, '这期神了🍡', 'classic', 40, 20, () => 0.1)
    expect(afterShen?.text).toBe('！？拉拉神了？！')

    const afterLa = pickContextualShortReply(gameStory, '这期拉完了好吗', 'classic', 40, 20, () => 0.1)
    expect(afterLa?.text).toBe('！？拉拉神了？！')

    // 普通日常评论绝不会随机冒出「！？拉拉神了？！」
    for (let i = 0; i < 20; i++) {
      const normal = pickContextualShortReply(dailyStory, '今天楼下咖啡店打折了，路过买了一杯。', 'mild', 20, 0, () => i / 20)
      if (normal) expect(normal.text).not.toContain('拉拉神了')
    }
  })

  it('roadside 与 rollingwood 仅出现在「What about ...?」之后', () => {
    const afterWhatAbout = pickContextualShortReply(gameStory, 'What about 原神?', 'sarcastic', 45, 30, () => 0.2)
    expect(afterWhatAbout?.text).toMatch(/roadside|rollingwood/i)

    // 普通评论绝不会随机冒出 roadside / rollingwood
    for (let i = 0; i < 20; i++) {
      const normal = pickContextualShortReply(gameStory, '这关机制设计得有点拖时间。', 'classic', 45, 30, () => i / 20)
      if (normal) {
        expect(normal.text).not.toMatch(/roadside|rollingwood/i)
      }
    }
  })

  it('支支吾吾 与 语气不对 支持正确的后续接龙', () => {
    const afterWu = pickContextualShortReply(gameStory, '满朝文武为何支支吾吾？', 'sarcastic', 40, 20, () => 0.1)
    expect(['吾乃武将，不善言辞！', '臣是书生，不谙世事！']).toContain(afterWu?.text)

    const afterTone = pickContextualShortReply(gameStory, '语气不对', 'classic', 45, 30, () => 0.1)
    expect(afterTone?.text).toMatch(/语气对了|脸色对了/)
  })

  it('仅勾选单一兴趣（如明日方舟）时，连续刷帖也不会断档', () => {
    let seed = 0.17
    const draw = () => {
      seed = (seed * 9301 + 49297) % 233280
      return seed / 233280
    }
    const deck = new ContentDeck(draw, [], ['明日方舟'])
    const drawn = Array.from({ length: 30 }, () => deck.story('game'))
    const arkCount = drawn.filter((s) => s.tags?.includes('明日方舟')).length
    const distinctArk = new Set(drawn.filter((s) => s.tags?.includes('明日方舟')).map((s) => s.id)).size
    expect(arkCount).toBeGreaterThanOrEqual(20)
    expect(distinctArk).toBeGreaterThanOrEqual(10)
  })

  it('玩家未在帖内发言前，NPC 不会主动 @ 玩家开骂', () => {
    const g = new Game(2026, () => 0.1)
    const p = g.posts[1]
    g.enter(p)
    // 确保帖内存在职业串子
    const troll = p.actors.find((a) => a.pro)
    expect(troll).toBeTruthy()
    g.clock.advance(35000)
    expect(p.comments.some((c) => c.text.includes('@你'))).toBe(false)
    // 玩家在帖内发言后，职业串子才允许主动 @
    const target = p.comments[0]
    expect(g.reply(target, 'mild', '路过看一眼。')).toBe(true)
    g.clock.advance(25000)
    expect(p.comments.some((c) => c.text.includes('@你'))).toBe(true)
  })

  it('经典反串触发路人破防时不弹出重度祖安粗口，且音律皮肤等场景反串文案立场鲜明', () => {
    const deck = new ContentDeck(() => 0.5)
    const arkSkin = stories.find((s) => s.id === 'game_ark_concert_skin')!
    expect(arkSkin.toWitness.classic).toMatch(/没有吧|确实|这么说/)
    for (let i = 0; i < 12; i++) {
      const midBursts = deck.bursts(arkSkin, 3, 'classic')
      for (const line of midBursts) {
        expect(line).not.toMatch(/祖安粗口|经典国骂|互联网粗口|滚去/)
      }
    }
  })

  it('新增热梗接龙规则：的来了、这下看懂了、又是类魂、AI八股均精准匹配语境', () => {
    const aiStory = stories.find((s) => s.tags?.includes('AI大模型'))!
    const foodStory = stories.find((s) => s.category === 'food')!

    // 1. [重复别人的表述]的来了
    const echoRule = SHORT_REPLY_RULES.find((r) => r.id === 'reply_de_laile')!
    expect(echoRule.matchParent('我一般一天就吃一碗饭。', 'mild', 20, 10)).toBe(true)
    expect(echoRule.render!(dailyStory, '我一般一天就吃一碗饭。', 'mild', () => 0.1)).toBe('一天就吃一碗饭的来了')

    // 2. 这下看懂了（仅在提及游戏或主播时触发）
    const kandongRule = SHORT_REPLY_RULES.find((r) => r.id === 'reply_zhexia_kandongle')!
    expect(kandongRule.matchParent('我平时玩原神，晚上看看大飞老师直播。', 'mild', 20, 10)).toBe(true)
    expect(kandongRule.matchParent('今天楼下沙县小吃涨价两块钱。', 'mild', 20, 10)).toBe(false)

    // 3. 又是类魂……（仅限游戏贴）
    const soulRule = SHORT_REPLY_RULES.find((r) => r.id === 'reply_soulslike')!
    expect(soulRule.topics).toEqual(['game'])
    expect(soulRule.matchParent('这Boss动作前摇太长，翻滚手感也怪。', 'classic', 30, 10)).toBe(true)
    expect(pickContextualShortReply(foodStory, '这Boss动作太硬核了', 'classic', 30, 10, () => 0.1)?.text).not.toContain('类魂')

    // 4. AI八股（仅在AI相关贴下触发）
    const aiRule = SHORT_REPLY_RULES.find((r) => r.id === 'reply_ai_bagu')!
    expect(aiRule.matchStory!(aiStory)).toBe(true)
    expect(aiRule.matchStory!(foodStory)).toBe(false)
  })

  it('新手教程与全话题在连续 8 轮对话与点击路人围观楼时仍保持专属高串度台词，不回退到空白套话', () => {
    const deck = new ContentDeck(() => 0.15)
    const crowdComment = {
      id: 12,
      actor: { name: '赛博判官', avatar: 1, pro: false, banned: false, blocked: false, marked: false, healed: false, attackAt: 9000 },
      text: tutorialScene.roomLines!.crowd[4],
      parent: 0,
      author: 'npc' as const,
      points: 0,
      tier: 'mild' as const,
      status: 'unregistered' as const,
      settled: false,
      answered: false,
      reported: false,
      flood: 0 as const,
      ambient: true,
      bursts: [],
    }
    const seenClassic = new Set<string>()
    const seenAggro = new Set<string>()
    for (let round = 0; round < 8; round++) {
      const opts = deck.choices(tutorialScene, crowdComment, ['mild', 'classic', 'aggressive'], true)
      const mild = opts.find((o) => o.tier === 'mild')!.text
      const classic = opts.find((o) => o.tier === 'classic')!.text
      const aggro = opts.find((o) => o.tier === 'aggressive')!.text
      expect(mild).not.toBe('先蹲个答案，我也拿不准。')
      expect(classic).not.toBe('这题先留在楼里，看看谁第一个交卷。')
      expect(aggro).not.toBe('问得倒是快，你自己怎么看？')
      expect(classic).not.toMatch(/维什戴尔|集成战略|肉鸽|基建/)
      expect(aggro).not.toMatch(/维什戴尔|集成战略|肉鸽|基建/)
      deck.recordChoice(tutorialScene, crowdComment, 'classic', classic)
      deck.recordChoice(tutorialScene, crowdComment, 'aggressive', aggro)
      seenClassic.add(classic)
      seenAggro.add(aggro)
    }
    expect(seenClassic.size).toBeGreaterThanOrEqual(6)
    expect(seenAggro.size).toBeGreaterThanOrEqual(6)

    // 检查所有话题标签至少有 5 轮基础四档台词
    const allTags = new Set(stories.flatMap((s) => s.tags ?? []))
    for (const tag of allTags) {
      const pool = tagReplies[tag]
      expect(pool, `missing tagReplies for ${tag}`).toBeTruthy()
      for (const t of ['mild', 'classic', 'aggressive', 'sarcastic'] as const) {
        expect(pool[t]?.length ?? 0, `${tag}.${t} should have >= 5 lines`).toBeGreaterThanOrEqual(5)
      }
      expect(tiers.mild.label).toBeTruthy()
    }
  })

  it('未选中的回复选项不会被归档销毁，且各 IP/主题短句梗按标签精准触发', () => {
    const deck = new ContentDeck(() => 0)
    const arkStory = stories.find((s) => s.tags?.includes('明日方舟'))!
    const floor = {
      id: 2,
      actor: { name: '吃瓜路人', avatar: 1, pro: false, banned: false, blocked: false, marked: false, healed: false, attackAt: 9000 },
      text: '路过看看情况',
      parent: 0,
      author: 'npc' as const,
      points: 0,
      tier: 'mild' as const,
      status: 'unregistered' as const,
      settled: false,
      answered: false,
      reported: false,
      flood: 0 as const,
      bursts: [],
    }
    const first = deck.choices(arkStory, floor, ['mild', 'classic', 'aggressive'], true)
    const firstMild = first.find((o) => o.tier === 'mild')!.text
    const firstClassic = first.find((o) => o.tier === 'classic')!.text
    // 仅实际发送 classic，未选中的 mild 应留在池中不被消耗
    deck.recordChoice(arkStory, floor, 'classic', firstClassic)
    const second = deck.choices(arkStory, floor, ['mild', 'classic', 'aggressive'], true)
    expect(second.find((o) => o.tier === 'mild')!.text).toBe(firstMild)
    expect(second.find((o) => o.tier === 'classic')!.text).not.toBe(firstClassic)

    // 明日方舟短句梗验证
    const arkMemes = TAG_SHORT_MEMES['明日方舟'].map((m) => m.text)
    expect(arkMemes).toEqual(expect.arrayContaining(['已完成今日325大学习', '小心家里少人了', '够军', '玩个轮椅还叫上了']))
    const pickedArk = pickContextualShortBystander(arkStory, 'aggressive', 50, 20, () => 0.1)
    expect(arkMemes).toContain(pickedArk)
  })
})
