const { db, estimateReadingMinutes } = require('./database');

function seedIfEmpty() {
  const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM posts').get().cnt;
  if (existingCount > 0) return;

  const settings = [
    ['site_name_en', 'JerryWonder'],
    ['site_name_zh', '杰蕊想知道 · 心理学影像与手记'],
    ['tagline_en', 'Wonder Shapes the Mind'],
    ['tagline_zh', '杰蕊想知道 · 在神经科学与自我觉察的交界处，看见内心的秩序'],
    ['announcement_text', '杰蕊想知道 ·《心智调节与注意力重塑》实践手册 Digest Vol. 1 已开放免费订阅解锁'],
    ['announcement_target', '/protocols'],
    ['creator_name', '杰蕊 · Jerry'],
    ['creator_role', '「杰蕊想知道 · JerryWonder」主理人 / 心理学视频创作者'],
    ['creator_email', 'jerrywonderyou@gmail.com'],
    ['company_name_zh', '成都杰蕊知奇文化科技有限公司'],
    ['company_name_en', 'Chengdu JerryWonder Cultural Technology Co., Ltd.'],
    ['bilibili_url', 'https://space.bilibili.com/'],
    ['xiaohongshu_url', 'https://www.xiaohongshu.com/'],
    ['douyin_url', 'https://www.douyin.com/'],
    ['twitter_url', 'https://x.com/'],
    ['wechat_url', '#wechat'],
    ['wechat_account', '杰蕊想知道'],
    ['admin_key', 'jerry2027']
  ];

  const insertSetting = db.prepare('INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of settings) insertSetting.run(k, v);

  const topics = [
    ['attention', '认知与注意力', 'Attention & Focus', '工作记忆、多巴胺基线、心流机制与数字时代的注意力夺回。', '#ffffff', 1],
    ['emotion', '情绪与神经调节', 'Emotion & Regulation', '自主神经系统、焦虑生理信号、情绪粒度与压力恢复练习。', '#e5e5e5', 2],
    ['attachment', '亲密关系与依恋', 'Attachment & Intimacy', '依恋激活、防御机制、课题分离与关系中的镜像投射。', '#d4d4d4', 3],
    ['unconscious', '潜意识与自我觉察', 'Unconscious & Self', '格式塔未完成事件、内在家庭系统（IFS）、阴影整合与个人手记。', '#c4c4c4', 4],
    ['circadian', '睡眠与身心节律', 'Sleep & Circadian', '昼夜节律光照、NSDR 非睡眠深度休息与低能量日修复协议。', '#b0b0b0', 5]
  ];

  const insertTopic = db.prepare(`
    INSERT OR REPLACE INTO topics (slug, name_zh, name_en, description, accent, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const t of topics) insertTopic.run(...t);

  const posts = [
    // ==================== NEWSLETTERS (心理通讯 + 个人感悟) ====================
    {
      slug: 'working-memory-and-unfinished-loops',
      type: 'newsletter',
      issueCode: 'VOL.014',
      titleZh: '重塑工作记忆与注意力：为什么“未完成的情绪”正在偷走你的专注',
      titleEn: 'Working Memory & The Zeigarnik Loop',
      summary: '从前额叶工作记忆容量到格式塔心理学的“蔡格尼克效应”——真正耗尽我们的往往不是正在做的事，而是后台悬而未决的内心拉扯。',
      personalNote: '剪完上一期视频的凌晨，我盯着时间轴发了二十分钟呆。我发现自己并不是累，而是白天一段没有说出口的拒绝还在脑海后台反复重播。',
      takeaways: [
        '人类前额叶的工作记忆槽位通常只能同时稳定持有 3–4 个信息块，未闭合的情绪冲突会长期霸占其中一个后台槽位。',
        '格式塔心理学中的“蔡格尼克效应”指出：心智天生渴望闭合（Closure），写下具体的“下一步微行动”即可向大脑发送挂起信号。',
        '每天前 90 分钟避免高多巴胺碎片切换，用“视觉窄聚焦 60 秒”启动乙酰胆碱注意回路。'
      ],
      topicSlug: 'attention',
      publishedAt: '2027-01-01',
      featured: 1,
      artMotif: 'acoustic',
      artSeed: 4102,
      relatedSlug: 'ep-zeigarnik-effect-in-daily-life',
      bodyHtml: `
        <h2>一、深夜剪辑台前的一次“注意力卡死”</h2>
        <p>上周四凌晨一点，我在剪辑软件的时间线上反复拖动同一段三秒钟的镜头，却怎么也听不进自己录的旁白。按照以往的习惯，我会责备自己“自律不够”或者“注意力涣散”。</p>
        <p>但当我合上电脑，拿出一张白纸做<strong>自由书写（Free Writing）</strong>时，纸上冒出来的第一句话居然是白天和朋友通话时，那句因为怕对方失望而咽回去的“这周末我其实想一个人待着”。</p>
        <blockquote>个人感悟：我们常以为走神是因为外界诱惑太多，后来才慢慢看清——走神往往是内心某个还没被妥善安放的角落，在轻轻敲你的窗户。</blockquote>

        <h2>二、格式塔“未完成事件”与前额叶带宽</h2>
        <p>1927 年，格式塔心理学家布鲁玛·蔡格尼克（Bluma Zeigarnik）在维也纳一家咖啡馆注意到：服务员能精准记住所有<strong>尚未结账</strong>桌位的复杂点单，但只要顾客一买单，记忆就会迅速消退。</p>
        <p>在现代认知神经科学中，这种现象与<strong>背外侧前额叶（dlPFC）</strong>的工作记忆维持机制密切相关。当一件事——尤其是带有情绪张力的人际边界或自我怀疑——没有得到认知闭合（Cognitive Closure）时，神经网络会持续保持低频激活，像手机后台关不掉的定位程序一样消耗带宽。</p>

        <h2>三、三步夺回注意力的“心智闭合协议”</h2>
        <h3>1. 外部化卸载（2 分钟纸面挂起）</h3>
        <p>不要在脑海里反复排练。用一句精确的话写下：<strong>“此刻干扰我的是 X，我决定在明天下午 16:00 用 Y 行动处理它。”</strong> 大脑并不要求事情立刻解决，它只需要一个可信的“托管凭证”。</p>
        <h3>2. 视觉聚光灯预热（60 秒窄聚焦）</h3>
        <p>正式进入深度创作或阅读前，将视线固定在屏幕或纸面某一个点上保持 60 秒（允许自然眨眼）。眼球的汇聚运动会协同激活脑干蓝斑核释放去甲肾上腺素与乙酰胆碱，把散漫的思绪拉回当下。</p>
        <h3>3. 90 分钟单通道节律 + 10 分钟全景远眺</h3>
        <p>高强度专注后，走到窗边切换到<strong>全景视野（Panoramic Vision）</strong>远眺地平线，不要刷短视频。全景视觉能迅速解除交感神经的紧绷状态，为下一轮思考恢复基线。</p>

        <h2>四、延伸阅读与文献参考</h2>
        <ul>
          <li>Zeigarnik, B. (1927). <em>On finished and unfinished tasks.</em> Psychologische Forschung.</li>
          <li>Cowan, N. (2010). <em>The Magical Mystery Four: How is Working Memory Capacity Limited, and Why?</em> Current Directions in Psychological Science.</li>
          <li>配套影像专栏：点击左侧边栏即可跳转观看《为什么你总对“没说完的话”念念不忘》。</li>
        </ul>
      `
    },
    {
      slug: 'physiological-sigh-and-emotional-granularity',
      type: 'newsletter',
      issueCode: 'VOL.013',
      titleZh: '当焦虑像潮水涌来：生理性叹息与“情绪颗粒度”自救指南',
      titleEn: 'Physiological Sigh & Emotional Granularity',
      summary: '为什么越对自己说“别紧张”越焦虑？先用自下而上的呼吸反射降低心率，再用精确的情绪命名接管杏仁核警报。',
      personalNote: '以前我总把所有不舒服统称为“状态不好”。直到我学会区分“疲惫”“委屈”和“对失控的恐惧”，情绪才第一次不再像一团黑雾。',
      takeaways: [
        '情绪高峰期前额叶理性说服几乎失效，优先使用“自下而上”（身体→大脑）的迷走神经制动。',
        '双重吸气 + 长呼气（生理性叹息）是目前已知最快实时降低交感神经唤醒的呼吸动作，仅需 1–3 次循环。',
        '情绪颗粒度（Emotional Granularity）越高的人，在压力事件后的皮质醇回落速度越快。'
      ],
      topicSlug: 'emotion',
      publishedAt: '2026-12-10',
      featured: 1,
      artMotif: 'tractography',
      artSeed: 7321,
      relatedSlug: 'ep-nervous-system-reset',
      bodyHtml: `
        <h2>一、“别想太多”为什么从来不管用？</h2>
        <p>任何经历过急性焦虑或深夜胸闷的人都知道，“放轻松”“别想太多”是世界上最无力的安慰。原因很简单：当杏仁核拉响警报时，交感神经系统已经率先加快了心率、收窄了视野，此时试图用语言逻辑去“讲道理”，就像在火警铃声大作的房间里轻声朗读说明书。</p>

        <h2>二、自下而上的制动器：生理性叹息（Physiological Sigh）</h2>
        <p>1930 年代生理学家就发现，人类在哭泣即将平息或进入深睡前，都会自发做出一种呼吸动作：<strong>连续两次鼻吸气，紧接着一次缓慢彻底的口呼气</strong>。</p>
        <ul>
          <li><strong>第一次深吸气</strong>：充盈大部分肺泡；</li>
          <li><strong>第二次短促补吸</strong>：撑开因压力而塌陷的微小肺泡，最大化二氧化碳排出面积；</li>
          <li><strong>缓慢长呼气（6–8 秒）</strong>：膈肌上升挤压心脏，通过压力感受器向脑干发送副交感信号，实时放慢心率。</li>
        </ul>

        <h2>三、自上而下的微光：提高你的“情绪颗粒度”</h2>
        <p>神经科学家 Lisa Feldman Barrett 的研究表明，能够把模糊的“我很难受”精确拆解为<strong>“我有三成是因为赶不上进度而心虚，七成是因为渴望被认可却怕搞砸”</strong>的人，其岛叶与杏仁核的过度激活会显著下降。</p>
        <blockquote>个人感悟：给感受找到那个恰如其分的词，不是矫情，而是替内心那个说不出话的小孩点亮一盏小夜灯。当名字出现的时候，怪兽就缩小成了具体的课题。</blockquote>

        <h2>四、今晚就可以试的 3 分钟练习</h2>
        <p>当你感到胸口发紧时：先做 3 次生理性叹息 → 然后拿出一张便签，禁止使用“烦、累、不好、焦虑”这四个笼统词，试着写出 3 个更具体的形容词。你会惊讶地看到身体的紧绷度在第三行字落下时悄然松动。</p>
      `
    },
    {
      slug: 'attachment-defense-and-intimacy-mirror',
      type: 'newsletter',
      issueCode: 'VOL.012',
      titleZh: '亲密关系里的“先撤退综合症”：我们如何把防御误认成独立',
      titleEn: 'Defensive Detachment in Close Relationships',
      summary: '在对方靠近之前先一步降温、在期待落空之前先说“无所谓”——拆解回避型防御背后的依恋记忆与安全感重建。',
      personalNote: '很长一段时间里，我都为自己的“情绪稳定、从不麻烦别人”感到骄傲。后来才明白，有些体面只是害怕被拒绝的提前演习。',
      takeaways: [
        '回避型防御并不是没有依恋需求，而是神经系统过早习得了“表达脆弱 = 招致失望”的预测模型。',
        '区分“成熟的独立”与“防御性疏离”：前者在独处与连接间自由切换，后者在亲密升温时出现生理性逃离冲动。',
        '安全感不是等想通了才建立，而是通过微小、可承受的“高风险真诚表达”一次次重塑预测误差。'
      ],
      topicSlug: 'attachment',
      publishedAt: '2026-11-26',
      featured: 0,
      artMotif: 'gestalt_ring',
      artSeed: 2988,
      relatedSlug: 'ep-mirror-of-intimacy',
      bodyHtml: `
        <h2>一、那种名叫“不麻烦别人”的铠甲</h2>
        <p>在咨询故事和读者来信里，我经常遇到这样一类人：他们在工作上极其可靠，情绪极少失控，朋友遇到困难时总是第一个伸出援手；可唯独当一段关系真正开始靠近、对方试图关心他们的脆弱时，他们会突然感到一阵莫名的窒息，本能地想要退回自己的壳里。</p>
        <blockquote>个人感悟：接纳脆弱不是放弃铠甲，而是终于看清——当年那副保护过幼年自己的盔甲，如今已经小得勒进了肉里。</blockquote>

        <h2>二、大脑的“预测编码”如何劫持当下的关系</h2>
        <p>从预测加工（Predictive Processing）的视角看，大脑不是被动接收现实的相机，而是一台根据过往经验不断预判下一秒的预测机器。如果早年经验让你记住了“求助会换来冷漠或指责”，大脑就会在亲密感上升时提前关闭依恋通道，用<strong>去激活策略（Deactivating Strategies）</strong>——挑剔对方的小缺点、突然忙于工作、合理化“一个人更好”——来规避潜在痛感。</p>

        <h2>三、练习：5% 的脆弱暴露实验</h2>
        <p>重塑依恋模式不需要一次性敞开全部伤疤。试着在下一次想说“没事，我自己可以”的时候，往后退半步，改成一句<strong>5% 浓度的真实表达</strong>：</p>
        <ul>
          <li>把“随便你，我都行”换成：“我其实有点希望今晚能一起吃顿安静的晚饭。”</li>
          <li>把消失两天不回消息换成：“我这两天能量有点低，不是针对你，充好电来找你。”</li>
        </ul>
        <p>每一次对方温和接住你的时刻，都是一次珍贵的<strong>预测误差（Prediction Error）</strong>——它正在用新的神经连接改写旧地图。</p>
      `
    },
    {
      slug: 'inner-voices-and-shadow-dialogue',
      type: 'newsletter',
      issueCode: 'VOL.011',
      titleZh: '与内心的“严苛批评者”谈判：荣格阴影与内在家庭系统手记',
      titleEn: 'Negotiating with the Inner Critic (IFS & Shadow)',
      summary: '脑海里那个总骂你“还不够好”的声音，其实是一个用错了方式的笨拙保护者。学会从“认同它”转向“看见它”。',
      personalNote: '每次视频发布后的前两个小时，我脑海里都会坐着一个拿着红笔的考官。直到有一天我问它：你这么紧张，是在帮我防备什么？',
      takeaways: [
        '内在家庭系统（IFS）认为心智并非铁板一块，而是由多个承担保护或承伤角色的子人格部分（Parts）加上核心自我（Self）组成。',
        '内在批评者往往试图通过“先骂醒自己”来防止被外界羞辱——敌意对抗只会让它更大声。',
        '语言转换练习：把“我很糟糕”改写为“我注意到我心里有一个部分正在担心我搞砸”。'
      ],
      topicSlug: 'unconscious',
      publishedAt: '2026-11-12',
      featured: 0,
      artMotif: 'synapse',
      artSeed: 8842,
      relatedSlug: 'ep-shadow-and-persona',
      bodyHtml: `
        <h2>一、发布按钮按下后的那位“内心考官”</h2>
        <p>做心理学自媒体的第三年，我依然会在每次点击“发布”之后经历微妙的心理震荡：标题是不是不够好？刚才那段表述会不会太浅？别人会不会觉得我在自说自话？</p>
        <p>过去我会拼命压制这个声音，结果越压制越内耗。后来借由荣格的<strong>人格阴影（Shadow）</strong>与 Richard Schwartz 的<strong>内在家庭系统（IFS）</strong>，我换了一种姿势——给这位考官倒了一杯茶，问它：“如果你今天不提醒我这些，你最害怕发生什么？”</p>

        <h2>二、解离一步：从“我是”到“我看见有一个部分”</h2>
        <p>心理学里最温柔也最有力量的一步叫做<strong>去融合（Defusion）</strong>。当你说“我很懦弱”时，你百分之百浸泡在情绪里；但当你说<strong>“我觉察到心里有一个部分此刻很害怕冲突”</strong>时，那个能够“觉察”的<strong>核心自我（Self）</strong>就已经浮出了水面。</p>
        <blockquote>个人感悟：内心没有真正需要被消灭的敌人，只有还停留在过去战争里、没收到停战通知的哨兵。</blockquote>
      `
    },
    {
      slug: 'morning-light-and-nsdr-recovery',
      type: 'newsletter',
      issueCode: 'VOL.010',
      titleZh: '低能量日的神经修复：晨间自然光锚点与 15 分钟 NSDR 协议',
      titleEn: 'Circadian Light Anchors & NSDR Recovery',
      summary: '当心理内耗伴随长期睡眠浅、晨起脑雾时，先从视交叉上核的光照节律与非睡眠深度休息（NSDR）重建生理底座。',
      personalNote: '很多时候我们以为人生出了大问题，其实只是连续五天睡眠债加上室内昏暗灯光，把情绪阈值压到了最低点。',
      takeaways: [
        '醒来后 30–60 分钟内接触户外自然光 10 分钟（阴天 15–20 分钟），可校准皮质醇晨峰与 16 小时后的褪黑素分泌定时器。',
        '午后精力滑坡或昨晚没睡好时，15 分钟 NSDR / Yoga Nidra 能显著恢复纹状体多巴胺储备。',
        '夜晚 22:00 后降低顶光色温与屏幕蓝光亮度，保护前额叶次日的情绪制动能力。'
      ],
      topicSlug: 'circadian',
      publishedAt: '2026-10-29',
      featured: 0,
      artMotif: 'phase',
      artSeed: 5510,
      relatedSlug: 'protocol-nsdr-15min',
      bodyHtml: `
        <h2>一、先修好生理底座，再谈人生意义</h2>
        <p>我有一个屡试不爽的个人原则：<strong>晚上十一点半之后，绝不思考“我这一生到底有没有价值”这类宏大命题。</strong>因为在睡眠剥夺与昼夜节律紊乱的状态下，前额叶与杏仁核之间的功能连接会削弱近 60%——你的大脑会自动给一切记忆套上灰暗滤镜。</p>

        <h2>二、早晚两次光照锚点</h2>
        <ul>
          <li><strong>晨间光子脉冲</strong>：隔着玻璃窗效果会衰减数十倍。哪怕只有 8 分钟，走到阳台或楼下不戴墨镜感受自然天光（切勿直视太阳），视网膜内自感光神经节细胞（ipRGCs）会直接唤醒下丘脑生物钟。</li>
          <li><strong>夜间暗光降落</strong>：入睡前 90 分钟关掉刺眼的吸顶白光，改用低于视线高度的暖色台灯。</li>
        </ul>

        <h2>三、15 分钟 NSDR（非睡眠深度休息）</h2>
        <p>如果你下午两点脑雾严重、但睡午觉又容易晚上失眠，平躺闭眼跟随一段身体扫描（Body Scan）与慢呼吸引导 15 分钟。PET 脑成像研究显示，深度放松状态可使纹状体多巴胺基线回升最高达 65%。</p>
      `
    },

    // ==================== VIDEO EPISODES (心理学影像专栏) ====================
    {
      slug: 'ep-zeigarnik-effect-in-daily-life',
      type: 'episode',
      issueCode: 'EP.018',
      titleZh: '为什么你总对“没说完的话”念念不忘？格式塔心理学与精神内耗',
      titleEn: 'The Unfinished Mind: Gestalt Closure & Mental Drain',
      summary: '结合神经影像与日常生活的三个真实切片，拆解“未完成情结”如何制造精神内耗，以及如何给遗憾和焦虑画上阶段性句号。',
      personalNote: '这是我今年最喜欢的一期视频，结尾录了一段在江边散步时的独白，送给所有容易反复回想对话细节的朋友。',
      takeaways: [
        '识别生活中三类隐形“未闭合窗口”：未表达的边界、无标准的完美主义目标、悬置的告别。',
        '用“仪式感闭合”代替强迫性反刍（Rumination）。',
        '配套文字协议已收录于《心智通讯 VOL.014》。'
      ],
      topicSlug: 'attention',
      publishedAt: '2027-01-01',
      featured: 1,
      artMotif: 'acoustic',
      artSeed: 9012,
      videoPlatform: 'demo',
      videoUrl: '',
      videoDuration: '16:24',
      relatedSlug: 'working-memory-and-unfinished-loops',
      chapters: [
        { time: '00:00', sec: 0, label: '序幕：为什么凌晨一点脑海还在重播白天的对话' },
        { time: '03:18', sec: 198, label: '维也纳咖啡馆实验：格式塔与蔡格尼克效应' },
        { time: '07:45', sec: 465, label: '前额叶带宽：内耗的本质是“后台进程过多”' },
        { time: '11:30', sec: 690, label: '个人感悟：与“不完美的闭合”和解' },
        { time: '14:10', sec: 850, label: '每日练习：2 分钟纸面挂起协议' }
      ],
      bodyHtml: `
        <h2>本期影像导览</h2>
        <p>在这期 16 分钟的视频里，我们从格式塔心理学最迷人的一条定律出发：<strong>人的知觉系统天生抗拒残缺，总会自动补全未闭合的圆环。</strong>这个机制帮我们在模糊光影中认出面孔，却也让我们在一段无疾而终的关系、一句没发挥好的发言后反复受困。</p>
        <h2>时间轴与核心段落</h2>
        <p>点击上方播放器下方的章节胶囊，可直接跳转到对应时间节点；想要保存文字版操作步骤与参考文献，请阅读配套的《心智通讯 VOL.014》。</p>
        <blockquote>创作者手记：做完这期片子后，我在书桌旁放了一本专门的“挂起笔记”，每天睡前把没想通的事写进去合上本子，入睡时间平均提前了半小时。</blockquote>
      `
    },
    {
      slug: 'ep-nervous-system-reset',
      type: 'episode',
      issueCode: 'EP.017',
      titleZh: '90 秒让神经系统慢下来：焦虑发作时的身体底层逻辑',
      titleEn: '90-Second Autonomic Reset Under Stress',
      summary: '不灌鸡汤，带你直观看到迷走神经、膈肌与视觉视野如何在 90 秒内改写大脑的危险评估。',
      personalNote: '很多观众私信说在地铁或上台汇报前跟着这期视频做完两次呼吸，手心出汗真的缓下来了。',
      takeaways: [
        '生理性叹息的实时心率减速机制演示。',
        '隧道视野（Tunnel Vision）与全景视野（Panoramic Vision）的神经开关。',
        '如何为自己建立一张“急救感官清单”。'
      ],
      topicSlug: 'emotion',
      publishedAt: '2026-12-08',
      featured: 1,
      artMotif: 'tractography',
      artSeed: 6120,
      videoPlatform: 'demo',
      videoUrl: '',
      videoDuration: '13:48',
      relatedSlug: 'physiological-sigh-and-emotional-granularity',
      chapters: [
        { time: '00:00', sec: 0, label: '为什么大脑在焦虑时听不进道理' },
        { time: '02:50', sec: 170, label: '跟练：3 次生理性叹息实时测验' },
        { time: '06:40', sec: 400, label: '眼球与自主神经：打开全景视觉' },
        { time: '10:15', sec: 615, label: '情绪颗粒度：把“我不好”拆解成具体词汇' }
      ],
      bodyHtml: `
        <h2>本期影像导览</h2>
        <p>当情绪风暴袭来时，身体不是累赘，而是最快通往平静的快捷键。本期视频结合动态神经示意图与实时跟练，拆解两套随时随地可用的自主神经调节工具。</p>
      `
    },
    {
      slug: 'ep-mirror-of-intimacy',
      type: 'episode',
      issueCode: 'EP.016',
      titleZh: '关系是一面高精度镜子：为什么你越渴望靠近，越本能推开',
      titleEn: 'The Intimacy Paradox: Attachment & Projection',
      summary: '深入依恋理论与心理投射：那些在亲密关系里反复踩中的同一个坑，其实是你早年安全感策略的回声。',
      personalNote: '拍这期的时候删改了四版稿子，因为写到一半发现每一段都在写三年前的自己。',
      takeaways: [
        '焦虑-回避追逃循环（Pursuer-Distancer Dynamic）是如何互相印证恐惧的。',
        '觉察“情绪触发点”与“当下事实”之间的 3 秒缝隙。',
        '用低剂量真诚表达打破猜测循环。'
      ],
      topicSlug: 'attachment',
      publishedAt: '2026-11-24',
      featured: 1,
      artMotif: 'gestalt_ring',
      artSeed: 3349,
      videoPlatform: 'demo',
      videoUrl: '',
      videoDuration: '18:15',
      relatedSlug: 'attachment-defense-and-intimacy-mirror',
      chapters: [
        { time: '00:00', sec: 0, label: '“追”与“逃”：同一枚硬币的两面' },
        { time: '05:10', sec: 310, label: '预测编码：大脑为何拿旧伤预判新人' },
        { time: '11:20', sec: 680, label: '个人独白：从假装独立到允许被看见' },
        { time: '15:05', sec: 905, label: '关系修复的“5% 脆弱实验”' }
      ],
      bodyHtml: `
        <h2>本期影像导览</h2>
        <p>没有哪一种场合比亲密关系更容易唤醒我们最深层的防御，也没有哪一种体验比安全的连接更具疗愈力。这期视频陪你一起看懂关系里的推拉密码。</p>
      `
    },
    {
      slug: 'ep-shadow-and-persona',
      type: 'episode',
      issueCode: 'EP.015',
      titleZh: '你特别看不惯的那类人，藏着你未曾认领的自己：荣格阴影导读',
      titleEn: 'Jungian Shadow: What Irritates You Reveals You',
      summary: '为什么某些人的某种特质会瞬间点燃你不成比例的厌恶或羡慕？荣格分析心理学中最锋利也最诚实的一课。',
      personalNote: '承认自己的嫉妒、攻击性和野心之后，人反而变得比以前温和多了。',
      takeaways: [
        '人格面具（Persona）越完美，被压进阴影（Shadow）的生命力就越汹涌。',
        '区分“正常边界反感”与“不成比例的情绪投射（金色阴影与暗色阴影）”。',
        '阴影整合不是放纵缺点，而是收回被压抑的完整能量。'
      ],
      topicSlug: 'unconscious',
      publishedAt: '2026-11-09',
      featured: 1,
      artMotif: 'synapse',
      artSeed: 7715,
      videoPlatform: 'demo',
      videoUrl: '',
      videoDuration: '15:36',
      relatedSlug: 'inner-voices-and-shadow-dialogue',
      chapters: [
        { time: '00:00', sec: 0, label: '情绪过载信号：为什么你会对某个人反应过度' },
        { time: '04:30', sec: 270, label: '人格面具与阴影袋子的形成' },
        { time: '09:40', sec: 580, label: '“金色阴影”：你崇拜的人身上有你不敢认领的潜能' },
        { time: '13:00', sec: 780, label: '阴影日记三问练习' }
      ],
      bodyHtml: `
        <h2>本期影像导览</h2>
        <p>荣格曾说：“一个人不是通过想象光明而开悟的，而是通过看见黑暗。”这期视频用最通俗的现代生活案例拆解阴影投射与金色阴影。</p>
      `
    },

    // ==================== PROTOCOLS (核心实践工具箱 Digest) ====================
    {
      slug: 'protocol-nsdr-15min',
      type: 'protocol',
      issueCode: 'TOOL.01',
      titleZh: '15 分钟 NSDR 非睡眠深度休息：多巴胺与精力基线恢复清单',
      titleEn: '15-Min NSDR & Dopamine Baseline Protocol',
      summary: '适用于睡眠不足次日、高强度脑力消耗后或入睡困难夜晚的标准化身心恢复流程。',
      personalNote: '这是我使用频率最高的一份工具卡，下午三点做完一遍相当于给大脑清除了所有缓存碎片。',
      takeaways: [
        '平躺并遮光，依次放松下颌、眼周、肩颈、掌心与足底肌肉张力。',
        '采用 4 秒鼻吸 — 8 秒微口长呼，让呼气时长保持吸气的两倍。',
        '将注意力从“思考概念”切换至“纯感官接触面（背部与床垫的重力感）”。'
      ],
      topicSlug: 'circadian',
      publishedAt: '2027-01-01',
      featured: 1,
      artMotif: 'phase',
      artSeed: 1904,
      relatedSlug: 'morning-light-and-nsdr-recovery',
      bodyHtml: `
        <h2>适用场景</h2>
        <p>当你前一晚睡眠少于 6 小时、午后出现明显脑雾或情绪易怒，又或者深夜躺下后大脑高速运转无法关机时，执行以下 15 分钟标准化步骤。</p>
        <h2>标准执行步骤</h2>
        <ul>
          <li><strong>Step 1 · 环境降噪（1 分钟）</strong>：平躺（避免坐姿低头压迫气道），戴上眼罩或调暗光线，手机开启勿扰并定时 15 分钟。</li>
          <li><strong>Step 2 · 长呼气降速（3 分钟）</strong>：进行 6 轮缓慢呼吸，吸气 4 秒，呼气拉长至 7–8 秒，感受每次呼气时身体向床面下沉一厘米。</li>
          <li><strong>Step 3 · 聚光灯身体扫描（8 分钟）</strong>：把注意力想象成一束温和的青色光束，依次停留在眉心、舌根、双肩、双手十指指尖、胸腔、腹部、小腿与脚掌，只感知温度与重量，不做评判。</li>
          <li><strong>Step 4 · 渐进唤醒（3 分钟）</strong>：轻轻活动手指与脚趾，侧身停留数秒后再睁眼起身。</li>
        </ul>
      `
    },
    {
      slug: 'protocol-cognitive-reappraisal',
      type: 'protocol',
      issueCode: 'TOOL.02',
      titleZh: '认知重评四步卡：打破“灾难化思维”与反刍内耗的结构化记录表',
      titleEn: '4-Step Cognitive Reappraisal Worksheet',
      summary: '结合 CBT 认知行为疗法与格式塔觉察，在陷入自责或人际揣测时用 5 分钟把“脑补剧本”还原为“客观证据”。',
      personalNote: '不要在脑子里跟自己辩论——脑子里的辩论永远是焦虑赢，一旦落到纸上，荒谬的假设自己就会站不住脚。',
      takeaways: [
        '第一步：区分“摄像机拍到的事实”与“我脑补的解释”。',
        '第二步：列出支持与反对该灾难化想法的客观证据。',
        '第三步：如果我最在乎的朋友遇到同样处境，我会对 TA 说哪句诚实而温和的话？'
      ],
      topicSlug: 'attention',
      publishedAt: '2026-11-18',
      featured: 1,
      artMotif: 'acoustic',
      artSeed: 6401,
      relatedSlug: 'working-memory-and-unfinished-loops',
      bodyHtml: `
        <h2>为什么必须写在纸上？</h2>
        <p>当我们在脑海里反刍时，默认模式网络（DMN）会不断循环同一条情绪回路；书写动作会强制调动背外侧前额叶与语言中枢介入，形成物理级别的“认知观察距离”。</p>
        <h2>四栏记录法</h2>
        <ul>
          <li><strong>01 触发事件（纯摄像机视角）</strong>：只写任何旁观者都能看到的事实（例如：“发消息过去 4 小时未回”，而不是“他开始厌烦我了”）。</li>
          <li><strong>02 自动冒出的念头 + 情绪强度（0–100%）</strong>：如实写下最坏的猜测。</li>
          <li><strong>03 替代性解释（至少写出 3 种其他可能）</strong>：强迫视野从单一隧道扩展为多维概率。</li>
          <li><strong>04 此刻我能掌控的最小行动</strong>：把能量从“猜测他人”收回到“照顾当下的自己”。</li>
        </ul>
      `
    }
  ];

  const insertPost = db.prepare(`
    INSERT INTO posts (
      slug, type, issue_code, title_zh, title_en, summary, personal_note,
      body_html, takeaways_json, topic_slug, reading_minutes, published_at,
      featured, art_motif, art_seed, video_platform, video_url, video_duration,
      chapters_json, related_slug, views
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  posts.forEach((p, idx) => {
    const mins = estimateReadingMinutes(p.bodyHtml + ' ' + p.personalNote);
    insertPost.run(
      p.slug,
      p.type,
      p.issueCode,
      p.titleZh,
      p.titleEn,
      p.summary,
      p.personalNote,
      p.bodyHtml,
      JSON.stringify(p.takeaways || []),
      p.topicSlug,
      mins,
      p.publishedAt,
      p.featured ? 1 : 0,
      p.artMotif,
      p.artSeed,
      p.videoPlatform || 'demo',
      p.videoUrl || '',
      p.videoDuration || '',
      JSON.stringify(p.chapters || []),
      p.relatedSlug || '',
      320 + (posts.length - idx) * 145
    );
  });

  const seedComments = [
    ['working-memory-and-unfinished-loops', '苏航 · 产品设计师', '“大脑并不要求事情立刻解决，只需要一个可信的托管凭证”这句话直接治好了我今晚的睡前焦虑，刚刚把悬着的三件事写进便签合上了。'],
    ['working-memory-and-unfinished-loops', '小满', '很喜欢这种既有硬核神经机制、又有深夜真实个人手记的文风，不会像纯科普那样冷冰冰，也不会像纯鸡汤那样悬空。'],
    ['ep-zeigarnik-effect-in-daily-life', '陈默 · 心理学研二', '从格式塔的闭合律讲到前额叶工作记忆带宽，串联得非常自然！章节时间戳也很方便回看。'],
    ['physiological-sigh-and-emotional-granularity', '阿梨', '刚在工位上跟着做了三次生理性叹息，肩膀真的松下来一大截。']
  ];
  const insertComment = db.prepare('INSERT INTO comments (post_slug, author_name, content) VALUES (?, ?, ?)');
  for (const c of seedComments) insertComment.run(...c);
}

module.exports = { seedIfEmpty };
