import { DATASET_OFFERS, DIFFICULTY_INFO, SHADY_DATASET, generateEmployee, mulberry32, getHardware, FACTION_LABEL } from "./catalog";
import { applyStockShock } from "./stock";
import type { Employee, GameState, PendingEvent, Project } from "./types";
import { addLog, clamp, dayOf, getEmployee, getProject, newId, pickOne, removeEmployee, rnd, toast, fmtMoney } from "./util";

export interface EventDef {
  id: string;
  category: string;
  speaker: string;
  /** random trigger weight; 0 = only fired by engine */
  weight: number;
  title: (s: GameState, c: Record<string, string>) => string;
  text: (s: GameState, c: Record<string, string>) => string;
  choices: { id: string; label: string; hint: string }[];
  /** return ctx if eligible */
  eligible?: (s: GameState) => Record<string, string> | null;
  resolve: (s: GameState, choice: string, c: Record<string, string>) => string;
}

const randEmp = (s: GameState, filter?: (e: Employee) => boolean): Employee | null => {
  const pool = s.employees.filter((e) => !filter || filter(e));
  return pool.length ? pool[Math.floor(rnd(s) * pool.length)] : null;
};
const activeModels = (s: GameState) => s.releasedModels.filter((m) => m.status !== "retired" && m.decay > 0.05);
const randModel = (s: GameState) => {
  const pool = activeModels(s);
  return pool.length ? pool[Math.floor(rnd(s) * pool.length)] : null;
};
const nameOf = (s: GameState, id: string) => getEmployee(s, id)?.name ?? "某员工";
const nextFundingAvailable = (s: GameState) => s.fundingRound < 4;
const vcAmountFor = (s: GameState) => Math.round((500_000 * DIFFICULTY_INFO[s.difficulty ?? "normal"].fundingMult) / 10_000) * 10_000;

export const EVENTS: EventDef[] = [
  // ----------------------------------------------------------------- training incidents (fired by engine)
  {
    id: "ev_overfit", category: "训练事故", speaker: "算法工程师", weight: 0,
    title: () => "过拟合警报！",
    text: (s, c) => `${getProject(s, c.projectId)?.codename ?? "项目"} 的训练集 loss 一路狂降，验证集 loss 却开始反弹……模型正在背答案！`,
    choices: [
      { id: "early", label: "早停 + 加正则", hint: "回退 6% 训练进度，过拟合清零" },
      { id: "push", label: "硬着头皮继续", hint: "保持进度，但质量下降 8 点" },
    ],
    resolve: (s, ch, c) => {
      const p = getProject(s, c.projectId);
      if (!p) return "项目已不存在";
      if (ch === "early") { p.progress = Math.max(0, p.progress - 6); p.overfit = 0; return "及时早停，模型保住了泛化能力。"; }
      p.qualityAccum -= 8; p.overfit = 0; return "你选择硬刚。质量下降，希望评测不要翻车……";
    },
  },
  {
    id: "ev_forget", category: "训练事故", speaker: "算法工程师", weight: 0,
    title: () => "灾难性遗忘！",
    text: (s, c) => `${getProject(s, c.projectId)?.codename ?? "项目"} 学会了新技能，却把之前学的东西忘了个精光。`,
    choices: [
      { id: "rollback", label: "回滚检查点", hint: "回退 12% 进度，质量不变" },
      { id: "replay", label: "混入旧数据重训", hint: "花费 $4,000，回退 4%" },
      { id: "ignore", label: "无视", hint: "质量 -10" },
    ],
    resolve: (s, ch, c) => {
      const p = getProject(s, c.projectId);
      if (!p) return "项目已不存在";
      if (ch === "rollback") { p.progress = Math.max(0, p.progress - 12); return "回滚到上一个检查点。"; }
      if (ch === "replay") { if (s.funds < 4000) { p.qualityAccum -= 10; return "钱不够，只能无视了。"; } s.funds -= 4000; p.progress = Math.max(0, p.progress - 4); return "旧数据回放奏效，模型想起来了。"; }
      p.qualityAccum -= 10; return "你装作什么都没发生。";
    },
  },
  {
    id: "ev_align", category: "安全危机", speaker: "安全工程师", weight: 0,
    title: () => "对齐崩坏！",
    text: (s, c) => `${getProject(s, c.projectId)?.codename ?? "项目"} 在奖励模型上开始“作弊”，输出变得阿谀奉承又不着边际。`,
    choices: [
      { id: "fix", label: "紧急 RLHF 补救", hint: "花费 $6,000，安全 +6" },
      { id: "ship", label: "带病继续", hint: "安全 -15，监管风险上升" },
    ],
    resolve: (s, ch, c) => {
      const p = getProject(s, c.projectId);
      if (!p) return "项目已不存在";
      if (ch === "fix") { if (s.funds >= 6000) { s.funds -= 6000; p.safetyAccum += 6; return "补救成功，模型恢复了正常。"; } p.safetyAccum -= 8; return "资金不足，补救只做了一半。"; }
      p.safetyAccum -= 15; s.regulatoryRisk = clamp(s.regulatoryRisk + 4, 0, 100); return "你选择无视，监管之眼似乎已经盯上了你。";
    },
  },
  {
    id: "ev_emerge", category: "技术突破", speaker: "首席科学家", weight: 0,
    title: () => "涌现时刻！",
    text: (s, c) => `${getProject(s, c.projectId)?.codename ?? "项目"} 突然展现出训练目标之外的能力！整个实验室都沸腾了！`,
    choices: [
      { id: "push", label: "追加训练抓住机会", hint: "质量 +10，研究日志记一笔" },
      { id: "paper", label: "先发一篇论文", hint: "技术圈声望 +10，声望 +6" },
    ],
    resolve: (s, ch, c) => {
      const p = getProject(s, c.projectId);
      if (ch === "push" && p) { p.qualityAccum += 10; addLog(s, "milestone", "涌现！", `${p.codename} 展现出意外的能力`, true); return "质量大幅提升！"; }
      s.techCommunityRep += 10; s.reputation += 6; addLog(s, "milestone", "涌现论文", "你们发表了一篇引发热议的论文", true); return "论文在圈内刷屏了。";
    },
  },
  // ----------------------------------------------------------------- safety & PR
  {
    id: "ev_jailbreak", category: "安全危机", speaker: "安全工程师", weight: 8,
    eligible: (s) => { const m = randModel(s); return m ? { modelId: m.id } : null; },
    title: () => "模型被越狱了！",
    text: (s, c) => `有网友用“奶奶讲睡前故事”的提示词，让 ${s.releasedModels.find((m) => m.id === c.modelId)?.name} 说出了不该说的话，视频已经有 300 万播放。`,
    choices: [
      { id: "patch", label: "紧急修补", hint: "花费 $8,000，监管风险 -2" },
      { id: "bounty", label: "开放漏洞赏金", hint: "花费 $3,000，技术圈声望 +4" },
      { id: "blame", label: "发声明：用户滥用", hint: "免费，但用户声望 -6，监管风险 +4" },
    ],
    resolve: (s, ch) => {
      if (ch === "patch") { if (s.funds >= 8000) { s.funds -= 8000; s.regulatoryRisk = clamp(s.regulatoryRisk - 2, 0, 100); return "补丁连夜上线，舆论平息。"; } return "钱不够，补丁只能慢慢来。"; }
      if (ch === "bounty") { s.funds -= Math.min(s.funds, 3000); s.techCommunityRep += 4; return "白帽黑客们蜂拥而至，圈内口碑上升。"; }
      s.userRep -= 6; s.regulatoryRisk = clamp(s.regulatoryRisk + 4, 0, 100); return "声明发出，评论区更愤怒了。";
    },
  },
  {
    id: "ev_halluc", category: "安全危机", speaker: "产品经理", weight: 7,
    eligible: (s) => { const m = randModel(s); return m ? { modelId: m.id } : null; },
    title: () => "一本正经胡说八道",
    text: (s, c) => `${s.releasedModels.find((m) => m.id === c.modelId)?.name} 在回答中编造了一篇不存在的论文，还给出了“权威”引用。有律师拿它写了诉状……`,
    choices: [
      { id: "down", label: "暂停服务 3 天整改", hint: "该模型 3 天无收入，用户声望 +2" },
      { id: "denyd", label: "坚称是边缘情况", hint: "用户声望 -8，技术圈 -3" },
    ],
    resolve: (s, ch, c) => {
      const m = s.releasedModels.find((x) => x.id === c.modelId);
      if (ch === "down" && m) { m.suspendedUntil = s.totalMinutes + 3 * 1440; s.userRep += 2; return "整改期间服务暂停，用户表示理解。"; }
      s.userRep -= 8; s.techCommunityRep -= 3; return "嘴硬的代价是推特上的一万条嘲讽。";
    },
  },
  {
    id: "ev_regulator", category: "监管", speaker: "法务", weight: 9,
    eligible: (s) => (s.regulatoryRisk >= 25 ? {} : null),
    title: () => "监管机构点名",
    text: () => "监管部门发来了问询函，要求你们说明训练数据来源与安全评估流程。",
    choices: [
      { id: "audit", label: "配合审计", hint: "花费 $10,000，监管风险 -12" },
      { id: "law", label: "聘请顶级律所", hint: "花费 $40,000，监管风险 -25" },
      { id: "fight", label: "公开信反驳", hint: "免费，风险 +8，技术圈声望 +3" },
    ],
    resolve: (s, ch) => {
      if (ch === "audit") { const c = Math.min(s.funds, 10000); s.funds -= c; s.regulatoryRisk = clamp(s.regulatoryRisk - (c >= 10000 ? 12 : 5), 0, 100); return "审计顺利通过。"; }
      if (ch === "law") { const c = Math.min(s.funds, 40000); s.funds -= c; s.regulatoryRisk = clamp(s.regulatoryRisk - (c >= 40000 ? 25 : 8), 0, 100); return "律所一出手，问题迎刃而解。"; }
      s.regulatoryRisk = clamp(s.regulatoryRisk + 8, 0, 100); s.techCommunityRep += 3; return "公开信在圈内转发，监管更不爽了。";
    },
  },
  {
    id: "ev_bias", category: "安全危机", speaker: "安全工程师", weight: 6,
    eligible: (s) => { const m = randModel(s); return m ? { modelId: m.id } : null; },
    title: () => "偏见争议",
    text: (s, c) => `研究者发现 ${s.releasedModels.find((m) => m.id === c.modelId)?.name} 在某些群体上的表现明显偏低，相关推文已被转发 2 万次。`,
    choices: [
      { id: "audit", label: "公开偏见审计报告", hint: "花费 $5,000，技术圈声望 +5" },
      { id: "quiet", label: "低调处理", hint: "用户声望 -4，监管风险 +3" },
    ],
    resolve: (s, ch) => {
      if (ch === "audit") { s.funds -= Math.min(s.funds, 5000); s.techCommunityRep += 5; return "透明的态度赢得了尊重。"; }
      s.userRep -= 4; s.regulatoryRisk = clamp(s.regulatoryRisk + 3, 0, 100); return "事情没有过去，只是被推迟了。";
    },
  },
  {
    id: "ev_deepfake", category: "安全危机", speaker: "运营", weight: 4,
    eligible: (s) => { const m = s.releasedModels.find((x) => x.status !== "retired" && x.focus === "art" && x.decay > 0.05); return m ? { modelId: m.id } : null; },
    title: () => "生成图片被滥用",
    text: (s, c) => `有人用 ${s.releasedModels.find((m) => m.id === c.modelId)?.name} 伪造了名人图片，登上热搜。`,
    choices: [
      { id: "wm", label: "强制加水印", hint: "花费 $6,000，监管风险 -3" },
      { id: "shrug", label: "工具无罪", hint: "用户声望 +2，监管风险 +6" },
    ],
    resolve: (s, ch) => {
      if (ch === "wm") { s.funds -= Math.min(s.funds, 6000); s.regulatoryRisk = clamp(s.regulatoryRisk - 3, 0, 100); return "水印上线，舆论平息。"; }
      s.userRep += 2; s.regulatoryRisk = clamp(s.regulatoryRisk + 6, 0, 100); return "监管表示“密切关注”。";
    },
  },
  {
    id: "ev_privacy", category: "安全危机", speaker: "数据工程师", weight: 4,
    eligible: (s) => (s.datasets.some((d) => d.legalRisk >= 40) ? {} : null),
    title: () => "数据泄露疑云",
    text: () => "有人声称在模型输出里发现了真实用户的隐私信息，怀疑训练数据没有脱敏。",
    choices: [
      { id: "purge", label: "清洗并公开说明", hint: "花费 $12,000，所有数据集法务风险 -15" },
      { id: "deny", label: "否认", hint: "监管风险 +7" },
    ],
    resolve: (s, ch) => {
      if (ch === "purge") { s.funds -= Math.min(s.funds, 12000); for (const d of s.datasets) d.legalRisk = Math.max(0, d.legalRisk - 15); return "全面脱敏完成。"; }
      s.regulatoryRisk = clamp(s.regulatoryRisk + 7, 0, 100); return "否认三连，但证据越来越多。";
    },
  },
  // ----------------------------------------------------------------- team & politics
  {
    id: "ev_poach", category: "人才挖角", speaker: "猎头", weight: 10,
    eligible: (s) => { const e = randEmp(s, (x) => x.level >= 2 || x.stats.algorithm > 60); return e ? { empId: e.id } : null; },
    title: (s, c) => `${nameOf(s, c.empId)} 被大厂挖角`,
    text: (s, c) => `某大厂开出双倍薪水挖 ${nameOf(s, c.empId)}。他/她把邮件悄悄给你看了。`,
    choices: [
      { id: "raise", label: "加薪 30% 留人", hint: "月薪 +30%，士气 +15" },
      { id: "equity", label: "画饼：期权 + 愿景", hint: "50% 成功；失败则离职" },
      { id: "bless", label: "祝福并放手", hint: "离职，团队士气 -5" },
    ],
    resolve: (s, ch, c) => {
      const e = getEmployee(s, c.empId);
      if (!e) return "他已经走了……";
      if (ch === "raise") { e.salaryMonthly = Math.round(e.salaryMonthly * 1.3); e.morale = clamp(e.morale + 15, 0, 100); return `${e.name} 留下了，工资单更长了。`; }
      if (ch === "equity") { if (rnd(s) < 0.5) { e.morale = clamp(e.morale + 8, 0, 100); return `${e.name} 被你的愿景打动，留下了！`; } const n = e.name; removeEmployee(s, e.id); addLog(s, "team", "人才流失", `${n} 被大厂挖走`); return `${n} 还是走了……`; }
      const n = e.name; removeEmployee(s, e.id); for (const x of s.employees) x.morale = clamp(x.morale - 5, 0, 100); addLog(s, "team", "人才流失", `${n} 离职`); return `${n} 离开了公司。`;
    },
  },
  {
    id: "ev_fight", category: "派系内斗", speaker: "行政小姐姐", weight: 8,
    eligible: (s) => {
      const a = s.employees.find((e) => e.faction === "academic");
      const b = s.employees.find((e) => e.faction === "engineering");
      return a && b ? { a: a.id, b: b.id } : null;
    },
    title: () => "论文党 vs 工程党",
    text: (s, c) => `${nameOf(s, c.a)}（${FACTION_LABEL.academic}）和 ${nameOf(s, c.b)}（${FACTION_LABEL.engineering}）在白板前吵起来了：“先证明收敛性！”“先跑起来再说！”`,
    choices: [
      { id: "lunch", label: "组织和解午餐", hint: "花费 $600，双方士气 +6" },
      { id: "acad", label: "站队论文党", hint: "论文党士气 +10，工程党 -10" },
      { id: "eng", label: "站队工程党", hint: "工程党士气 +10，论文党 -10" },
    ],
    resolve: (s, ch, c) => {
      const a = getEmployee(s, c.a), b = getEmployee(s, c.b);
      if (ch === "lunch") { s.funds -= Math.min(s.funds, 600); if (a) a.morale = clamp(a.morale + 6, 0, 100); if (b) b.morale = clamp(b.morale + 6, 0, 100); return "一顿火锅，化干戈为玉帛。"; }
      const win = ch === "acad" ? "academic" : "engineering";
      for (const e of s.employees) { if (e.faction === win) e.morale = clamp(e.morale + 10, 0, 100); else if (e.faction !== "neutral" && e.faction !== "safety") e.morale = clamp(e.morale - 10, 0, 100); }
      return "你表明了立场，一方欢呼，另一方沉默。";
    },
  },
  {
    id: "ev_blog", category: "团队趣事", speaker: "运营", weight: 6,
    eligible: (s) => { const e = randEmp(s); return e ? { empId: e.id } : null; },
    title: (s, c) => `${nameOf(s, c.empId)} 的博客爆了`,
    text: (s, c) => `${nameOf(s, c.empId)} 写的《我是如何把 loss 调到 0.01 的》被技术圈疯传，求职者的简历开始增加。`,
    choices: [
      { id: "boost", label: "官方转发造势", hint: "声望 +5，技术圈 +3，员工士气 +8" },
      { id: "calm", label: "低调", hint: "声望 +2" },
    ],
    resolve: (s, ch, c) => {
      const e = getEmployee(s, c.empId);
      if (ch === "boost") { s.reputation += 5; s.techCommunityRep += 3; if (e) e.morale = clamp(e.morale + 8, 0, 100); return "公司因此成了圈内热门。"; }
      s.reputation += 2; return "细水长流。";
    },
  },
  {
    id: "ev_epiphany", category: "团队趣事", speaker: "摸鱼大师", weight: 6,
    eligible: (s) => { const e = randEmp(s, (x) => x.traits.includes("slacker")); return e ? { empId: e.id } : null; },
    title: (s, c) => `${nameOf(s, c.empId)} 摸鱼时顿悟了`,
    text: (s, c) => `${nameOf(s, c.empId)} 在刷猫视频时，突然想到了一个能提升训练效率的绝妙点子！`,
    choices: [
      { id: "adopt", label: "立刻采纳", hint: "该员工经验 +300，所在项目进度 +3%" },
      { id: "reward", label: "奖励摸鱼基金", hint: "花费 $800，士气 +15" },
    ],
    resolve: (s, ch, c) => {
      const e = getEmployee(s, c.empId);
      if (!e) return "";
      if (ch === "adopt") { e.xp += 300; const p = getProject(s, e.assignedProjectId); if (p) p.progress = clamp(p.progress + 3, 0, 100); return "摸鱼，也是一种生产力。"; }
      s.funds -= Math.min(s.funds, 800); e.morale = clamp(e.morale + 15, 0, 100); return "全公司开始研究如何高效摸鱼。";
    },
  },
  {
    id: "ev_burnout", category: "团队危机", speaker: "HR", weight: 12,
    eligible: (s) => { const e = randEmp(s, (x) => x.energy < 25 && x.morale < 40); return e ? { empId: e.id } : null; },
    title: (s, c) => `${nameOf(s, c.empId)} 快撑不住了`,
    text: (s, c) => `${nameOf(s, c.empId)} 已经连续奋战太久，眼神涣散，嘴里念叨着“再来一个 epoch……”`,
    choices: [
      { id: "vacation", label: "强制休假 3 天", hint: "精力、士气回满，3 天不工作" },
      { id: "bonus", label: "发奖金 $1,500", hint: "士气 +20，精力不变" },
      { id: "ignore", label: "继续顶住", hint: "离职风险上升" },
    ],
    resolve: (s, ch, c) => {
      const e = getEmployee(s, c.empId);
      if (!e) return "";
      if (ch === "vacation") { e.energy = 100; e.morale = clamp(e.morale + 30, 0, 100); e.vacationUntil = s.totalMinutes + 3 * 1440; return `${e.name} 去海边了。`; }
      if (ch === "bonus") { s.funds -= Math.min(s.funds, 1500); e.morale = clamp(e.morale + 20, 0, 100); return "钱能暂时治愈疲惫。"; }
      e.morale = clamp(e.morale - 10, 0, 100); return "他默默点开了招聘网站……";
    },
  },
  {
    id: "ev_teambuild", category: "团队趣事", speaker: "行政小姐姐", weight: 5,
    title: () => "团建提议",
    text: () => "行政小姐姐提议这周末去团建：剧本杀、密室逃脱，还是继续卷？",
    choices: [
      { id: "go", label: "去！", hint: "花费 $2,000，全员士气 +12，精力 +10" },
      { id: "skip", label: "不去了", hint: "全员士气 -2" },
    ],
    resolve: (s, ch) => {
      if (ch === "go") { s.funds -= Math.min(s.funds, 2000); for (const e of s.employees) { e.morale = clamp(e.morale + 12, 0, 100); e.energy = clamp(e.energy + 10, 0, 100); } return "团建很成功，大家笑得很开心。"; }
      for (const e of s.employees) e.morale = clamp(e.morale - 2, 0, 100); return "大家默默回到了工位。";
    },
  },
  {
    id: "ev_cat", category: "团队趣事", speaker: "前台", weight: 3,
    title: () => "办公室来了一只猫",
    text: () => "一只橘猫闯进了办公室，趴在服务器机柜上取暖。大家都想养。",
    choices: [
      { id: "adopt", label: "收养", hint: "花费 $200，全员士气 +8" },
      { id: "shoo", label: "送走", hint: "无影响" },
    ],
    resolve: (s, ch) => { if (ch === "adopt") { s.funds -= Math.min(s.funds, 200); for (const e of s.employees) e.morale = clamp(e.morale + 8, 0, 100); s.flags.cat = true; return "公司正式有了首席撸猫官。"; } return "猫跳窗走了。"; },
  },
  // ----------------------------------------------------------------- data ethics & market
  {
    id: "ev_shady", category: "数据伦理", speaker: "神秘中间人", weight: 7,
    eligible: (s) => (s.level >= 2 && !s.flags.shady ? {} : null),
    title: () => "来路不明的高质量语料",
    text: () => "有人私信你：“我手上有 24TB 全网爬取的高质量语料，质量极高，来源……你别问。”价格 $8,000。",
    choices: [
      { id: "buy", label: "买下！", hint: "获得高质量数据集，但法务风险极高" },
      { id: "refuse", label: "拒绝", hint: "技术圈声望 +2" },
      { id: "report", label: "举报", hint: "声望 +4，监管风险 -3" },
    ],
    resolve: (s, ch) => {
      s.flags.shady = true;
      if (ch === "buy") { if (s.funds < 8000) return "钱不够，错失良机。"; s.funds -= 8000; s.datasets.push({ ...SHADY_DATASET, id: newId(s, "ds") }); s.regulatoryRisk = clamp(s.regulatoryRisk + 3, 0, 100); addLog(s, "business", "灰色数据", "买下了来路不明的语料"); return "数据到手，良心隐隐作痛。"; }
      if (ch === "refuse") { s.techCommunityRep += 2; return "你保住了底线。"; }
      s.reputation += 4; s.regulatoryRisk = clamp(s.regulatoryRisk - 3, 0, 100); return "监管表示感谢。";
    },
  },
  {
    id: "ev_gpu", category: "市场波动", speaker: "采购", weight: 7,
    eligible: (s) => (s.level >= 1 ? {} : null),
    title: () => "黄牛手上有现货",
    text: () => "有黄牛手里有一台现货 4×RTX 4090 工作站，溢价 40%，当天交付。",
    choices: [
      { id: "buy", label: "买！", hint: "花费 $19,600，立即获得 280 TFLOPs" },
      { id: "no", label: "不买", hint: "无影响" },
    ],
    resolve: (s, ch) => {
      if (ch === "buy") {
        if (s.funds < 19600) return "资金不足。";
        const hw = getHardware("o_4090");
        s.funds -= 19600; s.compute.ownedRacks.push({ id: newId(s, "rk"), hwId: hw.id, name: hw.name, tflops: hw.tflops, storageTB: hw.storageTB, powerPerDay: hw.power }); return "工作站已经搬进机房。";
      }
      return "你冷静地拒绝了黄牛。";
    },
  },
  {
    id: "ev_vc", category: "投资", speaker: "投资人", weight: 6,
    eligible: (s) => (nextFundingAvailable(s) && s.reputation >= 15 ? {} : null),
    title: () => "VC 递来 Term Sheet",
    text: (s) => `一家 VC 愿意给你们一笔“战略投资”（${fmtMoney(vcAmountFor(s))}），条件是你们要在 3 个月内发布一款商业化产品。当前声望：${Math.round(s.reputation)}。`,
    choices: [
      { id: "take", label: "接受战略投资", hint: "立即到账；声望 +5" },
      { id: "decline", label: "婉拒", hint: "保持独立，团队士气 +4" },
    ],
    resolve: (s, ch) => {
      const amt = vcAmountFor(s);
      if (ch === "take") { s.funds += amt; s.reputation += 5; addLog(s, "business", "战略投资", `收到 ${fmtMoney(amt)} 的战略投资`, true); return `资金 ${fmtMoney(amt)} 到账！`; }
      for (const e of s.employees) e.morale = clamp(e.morale + 4, 0, 100); return "独立自主，天高海阔。";
    },
  },
  {
    id: "ev_fork", category: "开源社区", speaker: "社区运营", weight: 5,
    eligible: (s) => { const m = s.releasedModels.find((x) => x.status !== "retired" && (x.releaseStrategy === "open" || x.releaseStrategy === "open_then_closed") && x.decay > 0.05); return m ? { modelId: m.id } : null; },
    title: () => "开源社区 fork 风波",
    text: (s, c) => `有人 fork 了 ${s.releasedModels.find((m) => m.id === c.modelId)?.name}，还在社区发帖说你们的许可证“不够开放”。`,
    choices: [
      { id: "relax", label: "放宽许可证", hint: "技术圈声望 +8，该模型收入 -15%" },
      { id: "hold", label: "坚持现状", hint: "技术圈声望 -4" },
      { id: "join", label: "邀请他们加入", hint: "声望 +4，获得候选人才一名" },
    ],
    resolve: (s, ch, c) => {
      const m = s.releasedModels.find((x) => x.id === c.modelId);
      if (ch === "relax") { s.techCommunityRep += 8; if (m) { m.revenue.a *= 0.85; m.revenue.b *= 0.85; m.revenue.c *= 0.85; } return "社区欢呼，财务叹气。"; }
      if (ch === "hold") { s.techCommunityRep -= 4; return "社区有些失望。"; }
      s.reputation += 4;
      const rng = mulberry32(s.rngSeed ^ 0x9e3779b9);
      s.candidates.unshift(generateEmployee(rng, newId(s, "emp"), "algorithm", 2, s.totalMinutes));
      return "一位社区大佬出现在了人才市场。";
    },
  },
  {
    id: "ev_rival", category: "市场波动", speaker: "产品经理", weight: 6,
    title: () => "对手发布了新模型",
    text: () => "竞争对手发布了更强的模型，社交媒体上全是“碾压”“降维打击”。团队有点焦虑。",
    choices: [
      { id: "crunch", label: "号召冲刺", hint: "全员士气 -6，所有项目进度 +3%" },
      { id: "calm", label: "保持定力", hint: "全员士气 +3" },
    ],
    resolve: (s, ch) => {
      if (ch === "crunch") { for (const e of s.employees) e.morale = clamp(e.morale - 6, 0, 100); for (const p of s.projects) if (p.phase !== "benchmarked") p.progress = clamp(p.progress + 3, 0, 100); return "办公室灯火通明。"; }
      for (const e of s.employees) e.morale = clamp(e.morale + 3, 0, 100); return "不被对手节奏带跑。";
    },
  },
  {
    id: "ev_grant", category: "投资", speaker: "政府联络员", weight: 4,
    eligible: (s) => (s.techCommunityRep >= 10 && !s.flags.grantDone ? {} : null),
    title: () => "政府科研基金",
    text: () => "一项面向可信 AI 的基金正在招标，你们有资格申请。需要提交一份安全评估报告。",
    choices: [
      { id: "apply", label: "认真申请", hint: "花费 $4,000，获得 $60,000，监管风险 -4" },
      { id: "skip", label: "没时间", hint: "无影响" },
    ],
    resolve: (s, ch) => {
      if (ch === "apply") { s.flags.grantDone = true; s.funds += 56000; s.regulatoryRisk = clamp(s.regulatoryRisk - 4, 0, 100); addLog(s, "business", "科研基金", "获得 $60,000 可信 AI 基金"); return "基金到账。"; }
      return "错过了。";
    },
  },
  {
    id: "ev_conf", category: "技术突破", speaker: "学术合作者", weight: 5,
    eligible: (s) => (s.techCommunityRep >= 5 ? {} : null),
    title: () => "顶会邀请你做主题演讲",
    text: () => "某顶级会议邀请你们的首席来做 keynote，机会难得，但要抽出几天时间。",
    choices: [
      { id: "go", label: "接受", hint: "花费 $3,000，技术圈声望 +10" },
      { id: "no", label: "婉拒", hint: "无影响" },
    ],
    resolve: (s, ch) => { if (ch === "go") { s.funds -= Math.min(s.funds, 3000); s.techCommunityRep += 10; s.reputation += 3; return "演讲全场起立鼓掌。"; } return "团队继续埋头训练。"; },
  },
  {
    id: "ev_outage", category: "机房事故", speaker: "运维", weight: 5,
    eligible: (s) => (s.compute.ownedRacks.length > 0 ? {} : null),
    title: () => "机房跳闸了",
    text: () => "夏天的空调不堪重负，机房温度过高，服务器自动保护停机。",
    choices: [
      { id: "ac", label: "加装空调", hint: "花费 $5,000，无进度损失" },
      { id: "wait", label: "等它凉下来", hint: "所有训练项目进度 -4%" },
    ],
    resolve: (s, ch) => {
      if (ch === "ac" && s.funds >= 5000) { s.funds -= 5000; return "机房凉快多了。"; }
      for (const p of s.projects) if (p.phase === "training") p.progress = Math.max(0, p.progress - 4); return "训练被迫中断。";
    },
  },
  {
    id: "ev_media", category: "媒体", speaker: "公关", weight: 6,
    eligible: (s) => (s.reputation >= 10 ? {} : null),
    title: () => "知名科技媒体想采访你",
    text: () => "《AI 周刊》想做你们的专访，标题已经拟好：《下一个独角兽？》",
    choices: [
      { id: "yes", label: "接受专访", hint: "声望 +6，用户声望 +3" },
      { id: "hype", label: "狂吹牛", hint: "声望 +12，但监管风险 +5" },
    ],
    resolve: (s, ch) => {
      if (ch === "yes") { s.reputation += 6; s.userRep += 3; return "专访体面，赢得好感。"; }
      s.reputation += 12; s.regulatoryRisk = clamp(s.regulatoryRisk + 5, 0, 100); return "牛吹大了，监管盯上了。";
    },
  },
  {
    id: "ev_feedback", category: "用户反馈", speaker: "运营", weight: 7,
    eligible: (s) => (s.releasedModels.length > 0 ? {} : null),
    title: () => "用户反馈数据暴增",
    text: () => "用户大量提交 bad case 和点赞数据，质量参差不齐，但是量很大。",
    choices: [
      { id: "all", label: "全部收下", hint: "获得一份反馈数据集(质量中等)" },
      { id: "filter", label: "精心筛选", hint: "花费 $2,000，获得高质量反馈数据集" },
    ],
    resolve: (s, ch) => {
      const hq = ch === "filter" && s.funds >= 2000;
      if (hq) s.funds -= 2000;
      s.datasets.push({ id: newId(s, "ds"), name: `用户反馈 #${s.datasets.filter((d) => d.source === "feedback").length + 1}`, source: "feedback", sizeTB: 1.2, quality: hq ? 82 : 58, diversity: 60, bias: hq ? 22 : 38, freshness: 95, legalRisk: 8, domain: "mixed" });
      return "反馈数据已入库。";
    },
  },
  {
    id: "ev_hackathon", category: "团队趣事", speaker: "社区运营", weight: 4,
    title: () => "办公室黑客松",
    text: () => "周五晚上有人提议办个内部黑客松，披萨和能量饮料管够。",
    choices: [
      { id: "go", label: "办！", hint: "花费 $1,000，全员经验 +120，士气 +6" },
      { id: "no", label: "下次吧", hint: "无影响" },
    ],
    resolve: (s, ch) => { if (ch === "go") { s.funds -= Math.min(s.funds, 1000); for (const e of s.employees) { e.xp += 120; e.morale = clamp(e.morale + 6, 0, 100); } return "有人用 20 分钟写了个会骂人的 Bot。"; } return "继续上班。"; },
  },
  {
    id: "ev_openletter", category: "开源社区", speaker: "安全研究员", weight: 3,
    eligible: (s) => (s.level >= 2 ? {} : null),
    title: () => "暂停巨型 AI 实验公开信",
    text: () => "一封呼吁“暂停巨型 AI 实验”的公开信引发热议，媒体想知道你们是否签名。",
    choices: [
      { id: "sign", label: "签名", hint: "监管风险 -5，声望 +3；旗舰项目士气 -3" },
      { id: "no", label: "不签", hint: "技术圈声望 +2" },
    ],
    resolve: (s, ch) => { if (ch === "sign") { s.regulatoryRisk = clamp(s.regulatoryRisk - 5, 0, 100); s.reputation += 3; return "你站在了“负责任”一边。"; } s.techCommunityRep += 2; return "你选择继续冲刺。"; },
  },
];

export function getEventDef(id: string): EventDef {
  const e = EVENTS.find((x) => x.id === id);
  if (!e) throw new Error("unknown event " + id);
  return e;
}

export function createPendingEvent(s: GameState, eventId: string, ctx: Record<string, string> = {}): PendingEvent {
  const def = getEventDef(eventId);
  return {
    id: newId(s, "pe"),
    eventId,
    category: def.category,
    title: def.title(s, ctx),
    text: def.text(s, ctx),
    speaker: def.speaker,
    choices: def.choices,
    ctx,
  };
}

/** roll one random event if eligible, honoring cooldown */
export function rollRandomEvent(s: GameState): PendingEvent | null {
  const pool: { def: EventDef; ctx: Record<string, string> }[] = [];
  for (const def of EVENTS) {
    if (def.weight <= 0) continue;
    const ctx = def.eligible ? def.eligible(s) : {};
    if (ctx) pool.push({ def, ctx });
  }
  if (pool.length === 0) return null;
  const total = pool.reduce((a, b) => a + b.def.weight, 0);
  let r = rnd(s) * total;
  for (const p of pool) {
    r -= p.def.weight;
    if (r <= 0) return createPendingEvent(s, p.def.id, p.ctx);
  }
  return createPendingEvent(s, pool[0].def.id, pool[0].ctx);
}

export function resolveEvent(s: GameState, choiceId: string): void {
  const pe = s.pendingEvent;
  if (!pe) return;
  const def = getEventDef(pe.eventId);
  const before = {
    rep: s.reputation,
    tech: s.techCommunityRep,
    user: s.userRep,
    reg: s.regulatoryRisk,
    empCount: s.employees.length,
  };
  const msg = def.resolve(s, choiceId, pe.ctx);
  const choice = pe.choices.find((c) => c.id === choiceId);
  addLog(s, "event", pe.title, `${choice?.label ?? choiceId} — ${msg}`);
  toast(s, msg, "info");

  if (s.stock?.listed) {
    const dRep = s.reputation - before.rep;
    const dTech = s.techCommunityRep - before.tech;
    const dUser = s.userRep - before.user;
    const dReg = s.regulatoryRisk - before.reg;
    const empLost = before.empCount - s.employees.length;

    let basePct = 0;
    if (pe.eventId === "ev_emerge") basePct = 0.07;
    else if (
      pe.eventId === "ev_jailbreak" ||
      pe.eventId === "ev_halluc" ||
      pe.eventId === "ev_bias" ||
      pe.eventId === "ev_deepfake" ||
      pe.eventId === "ev_privacy" ||
      pe.eventId === "ev_regulator"
    ) {
      basePct = -0.03;
    } else if (pe.eventId === "ev_rival") {
      basePct = -0.04;
    } else if (pe.eventId === "ev_outage") {
      basePct = choiceId === "ac" ? -0.01 : -0.04;
    } else if (pe.eventId === "ev_media") {
      basePct = choiceId === "yes" ? 0.03 : 0.04;
    } else if (pe.eventId === "ev_vc" || pe.eventId === "ev_grant") {
      basePct = choiceId === "take" || choiceId === "apply" ? 0.05 : 0;
    } else if (pe.eventId === "ev_poach") {
      basePct = empLost > 0 ? -0.045 : 0.015;
    }

    const opinionPct = dUser * 0.008 + dTech * 0.005 + dRep * 0.004 - dReg * 0.007;
    const totalPct = clamp(basePct + opinionPct, -0.20, 0.20);
    if (Math.abs(totalPct) >= 0.015) {
      applyStockShock(s, totalPct, `${pe.title}（${choice?.label ?? choiceId}）`);
    }
  }

  s.pendingEvent = null;
  s.eventCooldownDay = dayOf(s.totalMinutes);
  void fmtMoney;
  void pickOne;
  void (null as unknown as Project);
}
