/**
 * dsh-reply-style — 往系统提示里注入一段回复方式约束。
 *
 * 两个维度各自独立：
 *   length: off / concise / detailed
 *   style:  off / neutral / student / writer / loli / yujie / languid / saojiao / coquettish / qianjin / sharp / gentle / scheming / tsundere
 *
 * 两个字段都默认 off。此时 section 求值为空串，dsh-system-prompt 的 renderPrompt
 * 会把它过滤掉，提示词里不留任何痕迹 —— 装了这个插件等于没装。
 *
 * 措辞取自 MaiBot 的 replyer 模板与默认配置（personality / reply_style /
 * private_chat_prompts），以及 reply 工具「简短表达」档那句"允许句子残缺…"。
 * 只做了最低改动：群聊块换成它自带的私聊块，长度和语气各抽成一句。
 */

import Schema from "@deepseek-ai/schemastery";
import { statSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const name = "dsh-reply-style";
export const inject = ["systemPrompt"];

const SECTION_NAME = "reply-style:voice";

// 尾部区间：生成前最后读到的段落。10420 与 dsh-card-summon 的 writing-style 槽
// （local-plugins/dsh-card-summon/lib/inject.js:107）同号 —— 宿主同 order 不覆盖、
// 按 name 码位排序（packages/core/system-prompt/src/index.ts:253-255），
// 'dsh-card-summon:writing-style' 的 'd' < 'reply-style:voice' 的 'r'，本段仍排其后。
// 旧值 60 与 switch-armor 镜像段撞号，且被后面 30+ 段工具/策略规范盖住。
const SECTION_ORDER = 10420;

// MaiBot 原句。它讲的是"允许"不是"必须"。后面补一句限定，堵住"奇怪表达"被理解成造词。
// 只写说话风格与口癖：句式、用词、比喻密度；内容完整性、代码照抄这些纪律不在这里管。
const IMPERFECT =
  "允许句子残缺，奇怪表达，倒装，省略，符合口语习惯，符合省力随意回复习惯。比喻最多一个，句子读起来顺；口语词用现成的常见说法。";

const LENGTH_TEXT = {
  concise: "闲聊和随口问答收短：一句话能说完的用一句话，讲清楚就收。写代码、写文章、写文档、列步骤时，长度按内容需要来，别为了短而砍。",
  detailed: "需要的时候展开说，把过程和理由讲清楚，同一件事说一遍。",
};

const STYLE_TEXT = {
  neutral: "语气平实，只说事实和判断。",
  student: "语气像女大学生在网上聊天，日常，偶尔有点锐利。",
  writer: "语气像女性写作者：句子干净，用词准，一条回复里最多一个感叹号，语气词省着用；重要判断说得短而硬，直接给。",
  loli: "语气天真稚气，句子短，用词简单，爱用叠词和轻的感叹词；只体现在措辞上，保持干净天真。",
  yujie: "语气成熟从容，句子偏短，带一点不容商量的口吻；可以调侃，撒娇的句式收起来。",
  languid: "语气懒散，像刚睡醒，句子松，常说「懒得」「也行」「随便」。",
  saojiao: "语气会撒娇，句子软，常用「嘛」「呀」「好不好」；撒娇点到就收，讲正事时不掺。",
  coquettish: "语气带点勾人，爱用反问和短句挑一句，留一点停顿；点到为止，形容词一个就够。",
  qianjin: "语气娇惯，觉得什么都理所应当，短句，带点任性。",
  sharp: "语气是姐姐式的毒舌，先损一句再给答案，损在事情上，用词干净。",
  gentle: "语气温和，句子放缓，多用商量的口吻；结论给得干脆，体贴放在措辞里。",
  scheming: "语气表面客气，话里带钩子，笑着把话说死；点到为止。",
  tsundere: "嘴上不承认，手上把事办好；一句「才不是帮你」这种口吻就够，一条回复演一次。",
};

// 选了语气就常驻这条：语气只落在措辞和节奏上，表演不进技术内容。
const STYLE_GUARD =
  "语气只体现在措辞和节奏上，人设靠措辞体现。讲技术、给结论、列步骤时收住，语气词留在你自己说的话里。";

export const Config = Schema.object({
  length: Schema.union(["off", "concise", "detailed"])
    .default("off")
    .volatile()
    .description("回复长度：off 不注入 / concise 简洁 / detailed 详细"),
  style: Schema.union(["off", "neutral", "student", "writer", "loli", "yujie", "languid", "saojiao", "coquettish", "qianjin", "sharp", "gentle", "scheming", "tsundere"])
    .default("off")
    .volatile()
    .description("说话语气：off 不注入 / neutral 中性 / student 女大学生 / writer 女性写作者 / loli 萝莉 / yujie 御姐 / languid 慵懒 / saojiao 撒娇 / coquettish 小妖精 / qianjin 大小姐 / sharp 毒舌姐姐 / gentle 温柔 / scheming 腹黑 / tsundere 傲娇"),
});

/**
 * volatile 字段求值后是带 get() 的包装对象，读写都要解包。
 * 解包也意味着每次组装都能读到当前值,改设置不用重建 fiber。
 */
const read = (value) =>
  value && typeof value === "object" && typeof value.get === "function" ? value.get() : value;

/** 按当前配置拼出要注入的段落；两个维度都关时返回空串。 */
function render(config) {
  const length = LENGTH_TEXT[read(config?.length)];
  const style = STYLE_TEXT[read(config?.style)];
  if (!length && !style) {
    return "";
  }
  const lines = [IMPERFECT];
  if (length) {
    lines.push(length);
  }
  if (style) {
    lines.push(style);
    lines.push(STYLE_GUARD);
  }
  return "回复方式：\n" + lines.join("\n");
}

// ── 角色卡召唤避让（照 dsh-memory 的只读模式）────────────────────────────────
// dsh-card-summon 的自持状态：~/.dsh/card-summon/summons.json（sessionId → 召唤记录）。
// 这里只读它判定「本会话是否召唤中」；不写、不清，生命周期完全归 dsh-card-summon 管。
// dsh-memory/index.js 的 summonMapOnDisk 同款：mtime 缓存 + missing/坏 JSON 一律当不在召唤中
// （宁可漏屏蔽，不误伤正常会话）。
const CARD_SUMMON_STATE =
  process.env.DSH_CARD_SUMMON_STATE?.trim() || join(homedir(), ".dsh", "card-summon");

let summonCache = { mtime: -1, map: {} };

function summonMapOnDisk() {
  const store = join(CARD_SUMMON_STATE, "summons.json");
  try {
    const mtime = statSync(store).mtimeMs;
    if (summonCache.mtime === mtime) return summonCache.map;
    const raw = JSON.parse(readFileSync(store, "utf8"));
    const map = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    summonCache = { mtime, map };
    return map;
  } catch {
    summonCache = { mtime: -1, map: {} };
    return {};
  }
}

/** 本会话是否处于角色卡召唤中；召唤中返回记录，否则 null。 */
function summonOfSession(sessionId) {
  if (typeof sessionId !== "string" || sessionId.length === 0) return null;
  const hit = summonMapOnDisk()[sessionId];
  return hit && typeof hit === "object" ? hit : null;
}

/**
 * 会话 id 兜底链与 dsh-card-summon 的 sessionIdOf（lib/state.js:114）同构：
 * Agent.sessionId 是宿主正牌字段（packages/core/agent/src/index.ts:68），后两级兜底。
 */
function sessionIdOf(context) {
  try {
    const agent = context?.agent ?? context;
    const id = agent?.sessionId ?? agent?.session?.header?.id ?? agent?.id;
    return typeof id === "string" && id.length > 0 ? id : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 注册一个条件段。
 *
 * 设置只放在「设置 → 通用」那两行（客户端半边注册），插件页里自动生成的那份
 * 表单用 settings.configure({ auto: false }) 关掉，避免同一个开关出现两遍。
 * 源码依据：SettingsForms.configure 的注释是 "Register the calling plugin
 * instance's page policy without changing its Config" —— 它只改页面策略，
 * namespace 的 schema / value / revision 照常对外，所以客户端 configForms
 * 一样能读能写。
 * settings 是软取的：没有设置服务的环境（headless 之类）跳过这一步。
 */
export function apply(ctx, config) {
  ctx.effect(() =>
    ctx.systemPrompt.section({
      name: SECTION_NAME,
      order: SECTION_ORDER,
      interpolate: false,
      // 求值器带 context（宿主 assembleContextFor = {agent, scope, signal}）：
      // 召唤会话整段返回空，让卡的 persona/style 槽接管人格与文风；
      // 取不到会话 id 不屏蔽（同 dsh-memory 的取舍）。
      text: (context) => (summonOfSession(sessionIdOf(context)) ? "" : render(config)),
    }),
  );

  const settings = typeof ctx.get === "function" ? ctx.get("settings") : undefined;
  if (settings && typeof settings.configure === "function") {
    ctx.effect(() => settings.configure({ auto: false }));
  }
}
