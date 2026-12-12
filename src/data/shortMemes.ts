import type { Story } from './feed'
import { isChant } from './threadLines'
import type { NpcTier } from './replyPools'

/**
 * 高串度短句与严格评论接龙引擎
 * 保证每条热梗短句只在合理的语境、前置评论与热度/混乱度下出现，绝不无脑乱刷
 */

export interface ShortReplyRule {
  id: string
  tier: NpcTier
  lines: readonly string[]
  matchParent: (parentText: string, parentTier: NpcTier, heat: number, chaos: number) => boolean
  topics?: readonly string[]
  matchStory?: (story: Story) => boolean
  render?: (story: Story, parentText: string, parentTier: NpcTier, draw: () => number) => string | null
  weight: number
}

export interface ShortBystanderRule {
  id: string
  tier: NpcTier
  lines: readonly string[]
  matchScene: (story: Story, heat: number, chaos: number) => boolean
  render?: (story: Story, draw: () => number) => string | null
  weight: number
}

/** 通用跨圈/硬拐槽位 */
const MEME_SLOTS: Record<string, readonly string[]> = {
  game: ['原神', '鸣潮', '尘白禁区', '艾尔登法环', '黑神话', '4399', '扫雷', '大飞老师', '电棍', 'IG'],
  tech: ['小米SU7', '遥遥领先', 'iPhone 17', 'RTX 5090', '大肥鱼', '豆包', '诺基亚'],
  food: ['拼好饭', '沙县小吃', '丝瓜汤', '预制菜', '华莱士', '萨莉亚'],
  daily: ['进厂打螺丝', '喝点丝瓜汤', '考公上岸', '回老家种地', '睡大觉'],
  streamer: ['空椅子', '6657', '大飞老师', 'OTTO', '十年前的录像'],
}

/** 按具体 IP/标签精准对标的碰瓷槽位（用于「感觉不如[slot]」「What about [slot]?」） */
const TAG_RIVAL_SLOTS: Record<string, readonly string[]> = {
  原神: ['鸣潮', '重返未来1999', '塞尔达', '幻塔'],
  明日方舟: ['重返未来1999', '碧蓝档案', '尘白禁区', '卫戍协议单排'],
  崩坏星穹铁道: ['原神', '鸣潮', 'FGO', '重返未来1999'],
  鸣潮: ['原神', '绝区零', '战双', '只狼'],
  绝区零: ['鸣潮', '鬼泣5', '崩坏3', '走格子小游戏'],
  重返未来1999: ['明日方舟', 'FGO', '阴阳师'],
  碧蓝档案: ['明日方舟', '公主连结', '尘白禁区'],
  FGO: ['重返未来1999', '崩坏星穹铁道', '碧蓝档案'],
  尘白禁区: ['碧蓝档案', '鸣潮', '胜利女神'],
  咒术回战: ['鬼灭之刃', '电锯人', '死神', '博人传'],
  鬼灭之刃: ['咒术回战', '进击的巨人', '葬送的芙莉莲'],
  葬送的芙莉莲: ['迷宫饭', '无职转生', '博人传'],
  电锯人: ['咒术回战', '炎拳', '进击的巨人'],
  英雄联盟: ['DOTA2', '王者荣耀', '无畏契约', '大飞老师'],
  无畏契约: ['CS2', '守望先锋', 'Apex英雄', 'CF'],
  三角洲行动: ['逃离塔科夫', '暗区突围', '战地2042'],
  CS2: ['无畏契约', 'CF', 'CS1.6', '6657'],
  舞萌DX: ['中二节奏', '音击', 'Arcaea', '跳舞机'],
  黑神话悟空: ['只狼', '艾尔登法环', '战神', '西游记释厄传'],
  Steam大作: ['4399小游戏', '扫雷', '大表哥2', '博德之门3'],
  AI大模型: ['DeepSeek大肥鱼', '豆包', 'GPT-5', '人工智障'],
  智驾车圈: ['小米SU7', '问界M9', '特斯拉FSD', '老头乐'],
  数码旗舰: ['iPhone', '小米15', '遥遥领先', '红米Note'],
  苹果生态: ['红米Note', '华为Mate', '诺基亚'],
  显卡硬件: ['核显亮机卡', 'RTX 5090', '网吧包夜'],
  职场打工人: ['考公上岸', '回家继承小卖部', '摆摊卖烤肠'],
  金融理财: ['存银行定期', '买刮刮乐', '直接V我50'],
  考研考公: ['直接进厂', '继承家产', '去学电焊'],
  直播切片: ['空椅子', 'AI配音鬼畜', '去年录播'],
  电竞赛事: ['路人局青铜排位', '人机对战', '主播娱乐赛'],
}

const WOSHUO_SLOTS: Record<string, readonly string[]> = {
  game: ['小保底歪常驻', '开服连夜坐牢', '策划半夜滑跪', '十连双黄但全歪', '打本匹配到挂机哥', '凌晨三点清体力'],
  tech: ['AI写周报一本正经胡说八道', '半夜系统更新直接变砖', '花八千买显卡只用来刷贴吧', '发布会PPT造车'],
  food: ['半夜点拼好饭吃出人生哲学', '加辣变微辣', '外卖洒半盒还要给好评', '预制菜卖八十八'],
  daily: ['周一早上挤地铁', '月底余额两位数', '开会两小时没一句重点', '调休连上七天班'],
  streamer: ['半夜看抽象直播看睡着', '主播红温破防下播', '切片比正片好看', '弹幕比主播会整活'],
}

function pickWoshuoLine(story: Story, draw: () => number): string {
  const pool = WOSHUO_SLOTS[story.category] ?? WOSHUO_SLOTS.game
  const item = pool[Math.floor(draw() * pool.length)]
  return `我说${item}有没有人懂的`
}

function pickSlot(story: Story, draw: () => number): string {
  for (const tag of story.tags ?? []) {
    const pool = TAG_RIVAL_SLOTS[tag]
    if (pool?.length) return pool[Math.floor(draw() * pool.length)]
  }
  const topicPool = MEME_SLOTS[story.category] ?? MEME_SLOTS.game
  return topicPool[Math.floor(draw() * topicPool.length)]
}

/**
 * 1. 高串度路人首评（Top-level Bystander）
 */
export const SHORT_BYSTANDER_RULES: readonly ShortBystanderRule[] = [
  {
    id: 'bystander_shen_or_la',
    tier: 'classic',
    lines: ['这期神了🍡', '这期拉完了好吗'],
    // 仅在评测、版本、赛事、榜单、切片、美食测评等“可评价一期内容”的帖子里出现
    matchScene: (story) =>
      ['game', 'tech', 'streamer', 'food'].includes(story.category) &&
      !/日常|租房|宠物|考研|医疗/.test(story.topic),
    weight: 0.24,
  },
  {
    id: 'bystander_what_about',
    tier: 'sarcastic',
    lines: ['What about [slot]?'],
    // 仅在存在对比/排名/争论/热门IP且有一定讨论热度时出现“强行碰瓷”
    matchScene: (story, heat, chaos) =>
      (heat >= 30 || chaos >= 20) &&
      ['game', 'tech', 'streamer', 'food'].includes(story.category),
    weight: 0.22,
  },
  {
    id: 'bystander_buru',
    tier: 'sarcastic',
    lines: ['感觉不如[slot]'],
    matchScene: (story, heat) => heat >= 25,
    weight: 0.24,
  },
  {
    id: 'bystander_67',
    tier: 'classic',
    lines: ['67676767'],
    // 脑腐刷屏仅在高混乱度的游戏/主播/日常抽象帖子里出现
    matchScene: (story, _heat, chaos) =>
      chaos >= 35 && ['game', 'streamer', 'daily'].includes(story.category),
    weight: 0.14,
  },
  {
    id: 'bystander_woshuo_dongde',
    tier: 'classic',
    lines: ['我说这波有没有人懂的'],
    matchScene: (story, heat) => heat >= 18 && ['game', 'tech', 'food', 'daily', 'streamer'].includes(story.category),
    render: (story, draw) => pickWoshuoLine(story, draw),
    weight: 0.18,
  },
  {
    id: 'bystander_soulslike',
    tier: 'sarcastic',
    lines: ['又是类魂……', '又是类魂……这年头啥都能往类魂上靠'],
    matchScene: (story) =>
      story.category === 'game' &&
      /动作|难度|BOSS|魂|操作|手感|黑神话|鸣潮|绝区零|Steam|单机|数值/.test(story.topic + story.title + (story.tags ?? []).join(',')),
    weight: 0.22,
  },
  {
    id: 'bystander_ai_bagu',
    tier: 'sarcastic',
    lines: [
      '这个我认，但这个我不接',
      '不能代表整体水平，不等同于逻辑翻车，更不能说明路线有误',
      '我用最直白、最不绕弯子的话告诉你：这是极其极其极其极其罕见的边界情况',
    ],
    matchScene: (story) =>
      Boolean(story.tags?.includes('AI大模型')) || /AI|大模型|DeepSeek|GPT|豆包|算力|智能/.test(story.topic + story.title),
    weight: 0.28,
  },
]

/**
 * 2. 高串度接龙回复（Contextual NPC Reply）
 */
export const SHORT_REPLY_RULES: readonly ShortReplyRule[] = [
  // ① 「！？拉拉神了？！」：仅在「这期神了🍡」或「这期拉完了好吗」之后出现
  {
    id: 'chain_lala_shenle',
    tier: 'classic',
    lines: ['！？拉拉神了？！'],
    matchParent: (p) => p.includes('这期神了') || p.includes('这期拉完了'),
    weight: 0.94,
  },
  {
    id: 'chain_lala_followup',
    tier: 'sarcastic',
    lines: ['幽默老哥，这下既神又拉了', '左右脑互搏这块确实顶级'],
    matchParent: (p) => p.includes('拉拉神了'),
    weight: 0.85,
  },

  // ② 「roadside」「rollingwood」：仅在「What about ...?」之后出现
  {
    id: 'chain_what_about_roadside_rollingwood',
    tier: 'sarcastic',
    lines: ['roadside', 'rollingwood', 'roadside一条，别来碰瓷', 'pure rollingwood，纯空气'],
    matchParent: (p) => /^What about\s+.+[?？]?$/i.test(p.trim()) || p.includes('What about '),
    weight: 0.96,
  },

  // ③ 「感觉不如[槽位词]」后的反串/破防接龙
  {
    id: 'chain_buru_counter',
    tier: 'aggressive',
    lines: ['硬拐是吧？这也能拐？', '那你去玩那个啊，跑这来叫啥', '串子味儿收一收，差不多得了'],
    matchParent: (p) => p.startsWith('感觉不如'),
    weight: 0.78,
  },

  // ④ 「语气不对」：对方从装理中客转向带刺/破防，或处于激进/阴阳状态时触发
  {
    id: 'reply_tone_wrong',
    tier: 'classic',
    lines: ['语气不对', '语气不对了，开始急了', '脸色不对了哥们'],
    matchParent: (p, parentTier, heat, chaos) =>
      (parentTier === 'aggressive' || parentTier === 'sarcastic') &&
      (heat >= 35 || chaos >= 25) &&
      !p.includes('语气不对') &&
      !p.includes('语气对了'),
    weight: 0.34,
  },

  // ⑤ 「语气对了」：仅在「语气不对」之后，或对方彻底破防爆粗/红温时触发
  {
    id: 'reply_tone_right',
    tier: 'sarcastic',
    lines: ['语气对了', '语气对了，这味儿才正', '脸色对了，不装了是吧'],
    matchParent: (p, parentTier) =>
      p.includes('语气不对') ||
      p.includes('脸色不对') ||
      (parentTier === 'aggressive' && /[？！!]{2,}|粗口|闭嘴|滚|笑死|急了/.test(p)),
    weight: 0.8,
  },

  // ⑥ 「支支吾吾」：仅在对方和稀泥、打太极、欲言又止或装理中客时触发
  {
    id: 'reply_zhizhiwuwu',
    tier: 'sarcastic',
    lines: ['支支吾吾', '满朝文武为何支支吾吾？', '支支吾吾的，有话直说行不行'],
    matchParent: (p, parentTier) =>
      (parentTier === 'mild' && /有一说一|见仁见智|两边都|不好说|难评|看情况|冷静|差不多|懂得都懂/.test(p)) ||
      /[…]{1,}|嗯嗯啊啊|怎么说呢/.test(p),
    weight: 0.56,
  },
  {
    id: 'chain_zhizhiwuwu_followup',
    tier: 'classic',
    lines: ['吾乃武将，不善言辞！', '臣是书生，不谙世事！'],
    matchParent: (p) => p.includes('支支吾吾'),
    weight: 0.88,
  },

  // ⑦ 「懂你意思」：仅在阴阳怪气、含沙射影、反串或“懂的都懂”之后触发
  {
    id: 'reply_dongniyisi',
    tier: 'classic',
    lines: ['懂你意思', '懂你意思，不用明说🍡'],
    matchParent: (p, parentTier) =>
      parentTier === 'sarcastic' ||
      /没有吧|这么说|暗示|内涵|懂的都懂|确实/.test(p),
    weight: 0.32,
  },

  // ⑧ 「好低迷啊」：仅在吐槽翻车、输比赛、垫底、亏钱、退坑、丧气话术下触发
  {
    id: 'reply_haodimi',
    tier: 'sarcastic',
    lines: ['好低迷啊', '好低迷啊，这波氛围直接死寂了'],
    matchParent: (p) =>
      /拉完了|输|翻车|亏|坐牢|白给|十六强|一轮游|退坑|凉了|垫底|沉默|安静/.test(p),
    weight: 0.45,
  },

  // ⑨ 「好高昂啊」：仅在狂喜、硬吹、赢麻了、立Flag、情绪亢奋话术下触发
  {
    id: 'reply_haogaoang',
    tier: 'sarcastic',
    lines: ['好高昂啊', '好高昂啊，不知道的还以为夺冠了'],
    matchParent: (p) =>
      /赢麻了|神作|夯爆了|顶级|遥遥领先|稳了|会赢|必须|天下第一|这期神了/.test(p),
    weight: 0.45,
  },

  // ⑩ 「哈哈大笑」「令人忍俊不禁」：仅在爆典、离谱洗地、自相矛盾或荒诞发言下触发
  {
    id: 'reply_laugh_absurd',
    tier: 'sarcastic',
    lines: ['哈哈大笑', '令人忍俊不禁', '笑点解析：楼上甚至自己信了，令人忍俊不禁'],
    matchParent: (p, parentTier) =>
      (parentTier === 'sarcastic' || parentTier === 'aggressive') && p.length >= 10,
    weight: 0.34,
  },

  // ⑪ 「真是也够啊」：仅在高攻击性对线、无理取闹、舔包背刺或厚颜无耻发言下触发
  {
    id: 'reply_zhenshiyegou',
    tier: 'aggressive',
    lines: ['真是也够啊', '真是也够一条啊'],
    matchParent: (p, parentTier) =>
      parentTier === 'aggressive' && /咬|洗地|炸队友|抢包|小字|黑心|孝子|嘴硬|不配/.test(p),
    weight: 0.5,
  },

  // ⑫ 「我将退学/辞职来研究你这句话」：仅在长篇大论、强行升华、谜语人或极度抽象的“神人”发言后触发
  {
    id: 'reply_quit_to_study',
    tier: 'sarcastic',
    lines: ['我将退学来研究你这句话', '我将辞职来研究你这句话'],
    matchParent: (p, parentTier) =>
      p.length >= 24 &&
      (parentTier === 'sarcastic' ||
        parentTier === 'classic' ||
        /本质|逻辑|命运|艺术|留白|哲学|客观|格局|精神|历史/.test(p)),
    weight: 0.42,
  },

  // ⑭ 「我说[xxx]有没有人懂的」：高共鸣/吐槽向接话
  {
    id: 'reply_woshuo_dongde',
    tier: 'classic',
    lines: ['我说这波有没有人懂的'],
    matchParent: (p, parentTier) =>
      (parentTier === 'mild' || parentTier === 'classic') &&
      p.length >= 8 &&
      !p.includes('有没有人懂的'),
    render: (story, _parentText, _parentTier, draw) => pickWoshuoLine(story, draw),
    weight: 0.28,
  },

  // ⑮ 「对咯，就这么[xxx]」：顺着对方的洗地/硬吹/急眼继续拱火
  {
    id: 'reply_duilo_jiuzheme',
    tier: 'sarcastic',
    lines: ['对咯，就这么硬洗', '对咯，就这么护', '对咯，就这么双标'],
    matchParent: (p, parentTier) =>
      p.length >= 6 &&
      !p.startsWith('对咯，就这么') &&
      (parentTier !== 'mild' || /正常|合理|良心|体谅|已经|不算|喜欢/.test(p)),
    render: (_story, parentText, parentTier, draw) => {
      if (/洗|正常|合理|良心|体谅|已经|不算|理解/.test(parentText)) {
        const pool = ['对咯，就这么洗', '对咯，就这么护']
        return pool[Math.floor(draw() * pool.length)]
      }
      if (/神作|顶级|遥遥领先|夯|赢麻|吹|太强|满分/.test(parentText)) {
        return '对咯，就这么吹'
      }
      if (/急|闭嘴|滚|拉黑|破防|小丑/.test(parentText)) {
        return '对咯，就这么急'
      }
      return parentTier === 'sarcastic' || parentTier === 'aggressive' ? '对咯，就这么双标' : null
    },
    weight: 0.36,
  },

  // ⑯ 「[重复别人的表述]的来了」：精准抓取前置发言里的个人习惯/立论短句进行复读嘲讽
  {
    id: 'reply_de_laile',
    tier: 'sarcastic',
    lines: ['这人设的来了'],
    matchParent: (p) => extractEchoClause(p) !== null && !p.endsWith('的来了'),
    render: (_story, parentText) => {
      const clause = extractEchoClause(parentText)
      return clause ? `${clause}的来了` : null
    },
    weight: 0.42,
  },

  // ⑰ 「一秒钟猜到你玩什么游戏」&「这下看懂了」
  {
    id: 'reply_guess_game',
    tier: 'sarcastic',
    lines: ['一秒钟猜到你玩什么游戏'],
    topics: ['game'],
    matchParent: (p, parentTier) =>
      p.length >= 10 &&
      !p.includes('一秒钟猜到') &&
      (parentTier === 'sarcastic' || parentTier === 'aggressive' || /手残|难度|流水|氪金|强度|立绘|手感|动作|剧情/.test(p)),
    weight: 0.34,
  },
  {
    id: 'reply_zhexia_kandongle',
    tier: 'sarcastic',
    lines: ['这下看懂了', '成分这不就对上了，这下看懂了'],
    matchParent: (p) => GAME_OR_STREAMER_MENTION_RE.test(p) && !p.includes('这下看懂了'),
    weight: 0.78,
  },

  // ⑱ 「你先别[xxx]了我问你个事」
  {
    id: 'reply_nixianbie_wenyigeshi',
    tier: 'sarcastic',
    lines: ['你先别急了我问你个事'],
    matchParent: (p) => p.length >= 8 && !p.includes('我问你个事'),
    render: (_story, parentText) => {
      if (/急|闭嘴|滚|笑死|破防|小丑/.test(parentText)) return '你先别急了我问你个事'
      if (/正常|合理|体谅|不容易|已经|良心/.test(parentText)) return '你先别洗了我问你个事'
      if (/亏|退坑|坐牢|难受|哭|惨/.test(parentText)) return '你先别哭了我问你个事'
      if (/客观|冷静|理智|有一说一|建议|其实/.test(parentText)) return '你先别装理中客了我问你个事'
      return '你先别说了我问你个事'
    },
    weight: 0.32,
  },

  // ⑲ 纯攻击性短句：f8fq / 扎啤 / 众人皆醉我独醒 / 嘉豪 / 给你豪完了
  {
    id: 'reply_pure_aggro_slang',
    tier: 'aggressive',
    lines: ['f8fq', '扎啤', '众人皆醉我独醒', '嘉豪，给你豪完了', '给你豪完了'],
    matchParent: (p, parentTier, heat) =>
      (parentTier === 'sarcastic' || parentTier === 'aggressive' || heat >= 42) &&
      !/f8fq|扎啤|给你豪完了/.test(p),
    render: (_story, parentText, _parentTier, draw) => {
      if (/客观|理智|只有我|说实话|其实|懂的都懂|一群/.test(parentText)) {
        return '众人皆醉我独醒'
      }
      const pool = ['f8fq', '扎啤', '嘉豪，给你豪完了', '给你豪完了']
      return pool[Math.floor(draw() * pool.length)]
    },
    weight: 0.34,
  },

  // ⑳ 「又是类魂……」：仅在游戏贴下，尤其涉及动作/难度/战斗/数值时触发
  {
    id: 'reply_soulslike',
    tier: 'sarcastic',
    lines: ['又是类魂……', '又是类魂……真是什么游戏都能拐到魂'],
    topics: ['game'],
    matchParent: (p) =>
      !p.includes('类魂') && /动作|难度|BOSS|boss|翻滚|弹反|手感|体力|数值|单机|黑神话|只狼|法环/.test(p),
    weight: 0.45,
  },

  // ㉑ AI八股表述（鱼八股 / 防御龙）：仅在 AI 相关帖下反串
  {
    id: 'reply_ai_bagu',
    tier: 'sarcastic',
    lines: [
      '这个我认，但这个我不接',
      '不能代表模型退步，不等同于能力不足，更不能说明它不实用',
      '我用最直白、最不绕弯子的话告诉你：这个锅我不接',
      '极其极其极其极其精准地戳中了我的痛点，但我还是不接',
    ],
    matchStory: (story) =>
      Boolean(story.tags?.includes('AI大模型')) || /AI|大模型|DeepSeek|GPT|豆包|算力|智能/.test(story.topic + story.title),
    matchParent: (p) =>
      p.length >= 6 && !/这个我不接|极其极其|不等同于/.test(p),
    weight: 0.52,
  },
]

const GAME_OR_STREAMER_MENTION_RE =
  /(原神|明日方舟|方舟|鸣潮|星穹铁道|崩铁|铁道|绝区零|1999|重返未来|碧蓝档案|FGO|尘白|三角洲|瓦罗兰特|无畏契约|CS2?|LOL|英雄联盟|DOTA|王者|黑神话|只狼|法环|艾尔登|舞萌|音游|Steam|塔科夫|电棍|OTTO|大飞|Faker|大司马|山泥若|6657|主播|切片|米家|库洛|鹰角)/i

function extractEchoClause(parentText: string): string | null {
  const parts = parentText
    .split(/[，。！？!?,;；\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  for (const raw of parts) {
    if (/[？?@]|笑死|粗口|闭嘴|滚|的来了/.test(raw)) continue
    const cleaned = raw
      .replace(/^(?:其实我|说实话我|讲真我|反正我|我觉得我|我一般|我每天|我平时|我只是|我真的|我就是|也就我|我)/, '')
      .replace(/[吧啊呢嘛啦呀]+$/, '')
      .trim()
    if (cleaned.length >= 4 && cleaned.length <= 13) {
      return cleaned
    }
  }
  return null
}

export function pickContextualShortReply(
  story: Story,
  parentText: string,
  parentTier: NpcTier,
  heat: number,
  chaos: number,
  draw: () => number,
): { tier: NpcTier; text: string } | null {
  if(isChant(parentText)) {
    return draw()<.5 ? {tier:'classic',text:'676767'} : {tier:'aggressive',text:'扎啤吧，这里哪里提到67了'}
  }
  const matched = SHORT_REPLY_RULES.filter(
    (rule) =>
      (!rule.topics || rule.topics.includes(story.category)) &&
      (!rule.matchStory || rule.matchStory(story)) &&
      rule.matchParent(parentText, parentTier, heat, chaos),
  )
  if (!matched.length) return null

  // 强接龙规则（weight >= 0.75）优先且高概率命中；普通短句按权重概率触发以免刷屏单调
  const priority = matched.filter((r) => r.weight >= 0.75)
  const pool = priority.length ? priority : matched
  const picked = pool[Math.floor(draw() * pool.length)]
  if (draw() > picked.weight) return null

  const custom = picked.render?.(story, parentText, parentTier, draw)
  if (picked.render && !custom) return null
  const raw = custom ?? picked.lines[Math.floor(draw() * picked.lines.length)]
  return {
    tier: picked.tier,
    text: raw.replaceAll('[slot]', pickSlot(story, draw)),
  }
}

export const TAG_SHORT_MEMES: Record<string, readonly { text: string; tier: NpcTier }[]> = {
  明日方舟: [
    { text: '已完成今日325大学习', tier: 'classic' },
    { text: '小心家里少人了', tier: 'aggressive' },
    { text: '够军', tier: 'aggressive' },
    { text: '玩个轮椅还叫上了', tier: 'sarcastic' },
    { text: '先过兜底资格赛', tier: 'classic' },
    { text: '这把稳了，漏一百只', tier: 'sarcastic' },
  ],
  原神: [
    { text: '启动！', tier: 'classic' },
    { text: '这就是提瓦特', tier: 'classic' },
    { text: '小防御全中', tier: 'classic' },
    { text: '原来你也玩原神', tier: 'sarcastic' },
    { text: '别问，问就是大世界够用', tier: 'sarcastic' },
  ],
  崩坏星穹铁道: [
    { text: '黑屏白字警告', tier: 'classic' },
    { text: '0T呢？救一下啊', tier: 'sarcastic' },
    { text: '卡134.1速失败', tier: 'classic' },
    { text: '你我皆在命运之中', tier: 'sarcastic' },
  ],
  鸣潮: [
    { text: '声骸全歪小生命', tier: 'classic' },
    { text: '弹刀呢？化作白光了', tier: 'sarcastic' },
    { text: '后方人员正在考虑', tier: 'sarcastic' },
    { text: '打孔器呢？救一下啊', tier: 'aggressive' },
  ],
  绝区零: [
    { text: '还在走格子', tier: 'sarcastic' },
    { text: '邦布都比我会打', tier: 'classic' },
    { text: '失衡条打满了没', tier: 'classic' },
  ],
  重返未来1999: [
    { text: '又在写意识流散文诗', tier: 'sarcastic' },
    { text: '微尘呢？清空了', tier: 'classic' },
    { text: '先看五十分钟解析再说话', tier: 'classic' },
  ],
  碧蓝档案: [
    { text: 'Sensei又在坐牢', tier: 'classic' },
    { text: '这期总力战借谁的', tier: 'mild' },
  ],
  FGO: [
    { text: '都2026年了还不能扫荡', tier: 'aggressive' },
    { text: '九百石吃满大保底', tier: 'classic' },
    { text: '手搓周回的仪式感', tier: 'sarcastic' },
  ],
  尘白禁区: [
    { text: '这下真听劝了', tier: 'classic' },
    { text: '大伙都懂的', tier: 'sarcastic' },
  ],
  崩坏3: [
    { text: '老舰长已经看麻了', tier: 'classic' },
    { text: '这波又是数值膨胀', tier: 'aggressive' },
  ],
  英雄联盟: [
    { text: '经典十六强', tier: 'sarcastic' },
    { text: '大飞老师还在C', tier: 'classic' },
    { text: '这波我的', tier: 'mild' },
    { text: '先查战绩再说话', tier: 'aggressive' },
  ],
  电竞赛事: [
    { text: '打得像路人局', tier: 'sarcastic' },
    { text: '经典一轮游', tier: 'classic' },
    { text: 'BP已经输一半了', tier: 'aggressive' },
  ],
  CS2: [
    { text: '白给第一人', tier: 'sarcastic' },
    { text: '这枪法6657来了', tier: 'classic' },
    { text: '马枪了，下把起大狙', tier: 'mild' },
  ],
  无畏契约: [
    { text: '别问，问就是道具差', tier: 'classic' },
    { text: '一颗烟封死自己人', tier: 'sarcastic' },
  ],
  三角洲行动: [
    { text: '舔包速度比打架快', tier: 'sarcastic' },
    { text: '鼠鼠我啊，又要撤离失败了', tier: 'classic' },
    { text: '这把纯纯撤离模拟器', tier: 'classic' },
  ],
  Apex英雄: [
    { text: '落地成盒', tier: 'classic' },
    { text: '又在坐牢排位', tier: 'mild' },
  ],
  舞萌DX: [
    { text: '机厅排队两小时打歌五分钟', tier: 'classic' },
    { text: '这谱面是给人打的？', tier: 'aggressive' },
  ],
  黑神话悟空: [
    { text: '广智救我', tier: 'classic' },
    { text: '大圣残躯教做人', tier: 'classic' },
  ],
  Steam大作: [
    { text: '先看评测再原价买', tier: 'mild' },
    { text: '4399小游戏', tier: 'sarcastic' },
  ],
  咒术回战: [
    { text: '会赢的', tier: 'sarcastic' },
    { text: '2.5条悟', tier: 'classic' },
    { text: '独眼猫出来挨打', tier: 'aggressive' },
  ],
  鬼灭之刃: [
    { text: '全靠飞碟社特效兜底', tier: 'sarcastic' },
    { text: '柱训练水一季', tier: 'classic' },
  ],
  电锯人: [
    { text: '藤本树又发癫了', tier: 'classic' },
    { text: '快把蕾塞放出来', tier: 'mild' },
  ],
  葬送的芙莉莲: [
    { text: '辛美尔也会这么做的', tier: 'classic' },
    { text: '这才是真正的慢节奏', tier: 'mild' },
  ],
  迷宫饭: [
    { text: '先吃魔物再救妹妹', tier: 'classic' },
  ],
  AI大模型: [
    { text: '已读乱回', tier: 'sarcastic' },
    { text: '算力都拿去写八股文了', tier: 'classic' },
    { text: '幻觉这块确实顶级', tier: 'sarcastic' },
  ],
  智驾车圈: [
    { text: '遥遥领先', tier: 'sarcastic' },
    { text: '建议严查小字说明', tier: 'classic' },
    { text: '纯视觉还是激光雷达？', tier: 'mild' },
  ],
  新能源车: [
    { text: '续航先打个七折', tier: 'classic' },
    { text: 'OTA升级负优化', tier: 'aggressive' },
  ],
  数码旗舰: [
    { text: '挤牙膏大赛', tier: 'sarcastic' },
    { text: '先看首发评测再说', tier: 'mild' },
  ],
  苹果生态: [
    { text: '库克刀法精准', tier: 'sarcastic' },
    { text: '128G起步太良心了', tier: 'sarcastic' },
  ],
  显卡硬件: [
    { text: '空气显卡买不到', tier: 'aggressive' },
    { text: '5090买来刷贴吧', tier: 'classic' },
  ],
  直播切片: [
    { text: '切片比正片好看', tier: 'classic' },
    { text: '空椅子直播中', tier: 'sarcastic' },
    { text: '十年前的录像', tier: 'sarcastic' },
  ],
  职场打工人: [
    { text: '不如回家卖烤肠', tier: 'classic' },
    { text: '调休连上七天班', tier: 'aggressive' },
    { text: '已老实，求放过', tier: 'mild' },
  ],
  考研考公: [
    { text: '宇宙的尽头是编制', tier: 'classic' },
    { text: '不如直接进厂', tier: 'sarcastic' },
  ],
  网红餐饮: [
    { text: '预制菜警告', tier: 'classic' },
    { text: '全靠滤镜兜底', tier: 'sarcastic' },
  ],
  甜咸美食: [
    { text: '多喝点丝瓜汤', tier: 'sarcastic' },
    { text: '拼好饭战神', tier: 'classic' },
  ],
  咖啡奶茶: [
    { text: '九块九还要什么自行车', tier: 'classic' },
    { text: '全糖去冰等于没喝', tier: 'mild' },
  ],
}

export function pickContextualShortBystander(
  story: Story,
  tier: NpcTier,
  heat: number,
  chaos: number,
  draw: () => number,
): string | null {
  const tagPool = (story.tags ?? []).flatMap((tag) => TAG_SHORT_MEMES[tag] ?? [])
  if (tagPool.length && draw() < 0.38) {
    const tierPool = tagPool.filter((item) => item.tier === tier)
    const pool = tierPool.length ? tierPool : tagPool
    return pool[Math.floor(draw() * pool.length)].text
  }
  const matched = SHORT_BYSTANDER_RULES.filter(
    (r) => r.tier === tier && r.matchScene(story, heat, chaos),
  )
  if (!matched.length) return null
  const picked = matched[Math.floor(draw() * matched.length)]
  if (draw() > picked.weight) return null
  const custom = picked.render?.(story, draw)
  if (picked.render && !custom) return null
  const raw = custom ?? picked.lines[Math.floor(draw() * picked.lines.length)]
  return raw.replaceAll('[slot]', pickSlot(story, draw))
}
