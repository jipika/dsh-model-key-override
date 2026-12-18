/**
 * 冒烟：用最小 DOM 替身加载 client.js，验证
 *   ① bundle 能加载、inject 含 remote（否则会重现 cannot get property "remote" without inject）
 *   ② apply 不抛，且打出带 rev 的加载日志（用户靠它判断浏览器拿到的是不是新 bundle）
 *   ③ 注入到模型展开区的节点结构 = 标题 / 输入框（独占一行）/ 备注行，且带 data-mko-rev
 *   ④ 重复扫描（模拟 React 重渲染）不会叠出第二套控件
 * 运行：node test/client-smoke.mjs
 */
import { readFileSync } from "node:fs";

/** 极简元素替身：够跑 client.js 用到的 API。 */
function makeEl(tag = "div", className = "") {
  const node = {
    tagName: tag.toUpperCase(),
    className,
    children: [],
    listeners: {},
    attrs: {},
    textContent: "",
    value: "",
    placeholder: "",
    type: "",
    autocomplete: "",
    disabled: false,
    id: "",
    style: {},
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
    append(...kids) { for (const k of kids) this.appendChild(k); },
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    },
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === "class") this.className = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    dispatch(type, event = {}) { for (const fn of this.listeners[type] ?? []) fn(event); },
    querySelector(selector) { return search(this, selector)[0] ?? null; },
    querySelectorAll(selector) { return search(this, selector); },
    closest(selector) { return matches(node, selector) ? node : (node.parentNode?.closest?.(selector) ?? null); },
    focus() {},
  };
  return node;
}
function allDescendants(root) {
  const out = [];
  const walk = (n) => { for (const c of n.children) { out.push(c); walk(c); } };
  walk(root);
  return out;
}
function matches(node, selector) {
  const attr = selector.match(/^\[([a-zA-Z-]+)\*="([^"]+)"\]$/);
  if (attr) return String(node.attrs[attr[1]] ?? node.className ?? "").includes(attr[2]);
  const tagAttr = selector.match(/^([a-zA-Z]+)\[([a-zA-Z-]+)="([^"]+)"\]$/);
  if (tagAttr) return node.tagName === tagAttr[1].toUpperCase() && String(node.attrs[tagAttr[2]] ?? node[tagAttr[2]] ?? "") === tagAttr[3];
  if (selector === "input") return node.tagName === "INPUT";
  if (selector === "select") return node.tagName === "SELECT";
  if (selector.startsWith('[') && selector.endsWith(']') && selector.includes('*=') === false) {
    const name = selector.slice(1, -1);
    return Object.prototype.hasOwnProperty.call(node.attrs, name);
  }
  return false;
}
function search(root, selector) {
  return allDescendants(root).filter(node => matches(node, selector));
}

// ── 造四套「官方模型卡片」结构 ─────────────────────────────────────────────
// ① DSH 0.3.0 编辑已有供应商（hideTitle=true，provider === displayName，无 _editorRoute）
function makeRowCard({ displayName, route, modelId }) {
  const rowCard = makeEl("li", "abc123_rowCard abc123_rowCardOpen");
  const rowHead = makeEl("div", "abc123_rowHead");
  const identity = makeEl("span", "abc123_rowIdentity");
  const rowName = makeEl("span", "abc123_rowName");
  rowName.textContent = displayName;
  identity.appendChild(rowName);
  if (route !== undefined && route !== displayName) {
    const editorRoute = makeEl("span", "abc123_editorRoute");
    editorRoute.textContent = route;
    identity.appendChild(editorRoute);
  }
  rowHead.appendChild(identity);
  rowCard.appendChild(rowHead);

  const editor = makeEl("div", "abc123_editor");
  const entry = makeEl("div", "abc123_modelEntry");
  const row = makeEl("div", "abc123_modelRow");
  const idInput = makeEl("input");
  idInput.value = modelId;
  row.appendChild(idInput);
  const advanced = makeEl("div", "abc123_modelAdvanced");
  row.appendChild(advanced);
  entry.appendChild(row);
  editor.appendChild(entry);
  rowCard.appendChild(editor);
  return { root: rowCard, entry, advanced, idInput };
}

// ② 旧版 / setupCard（_editor 内部有 _editorRoute）
const legacyCard = makeEl("div", "abc123_editor");
const legacyRoute = makeEl("span", "abc123_editorRoute");
legacyRoute.textContent = "company";
legacyCard.appendChild(legacyRoute);
const legacyEntry = makeEl("div", "abc123_modelEntry");
const legacyRow = makeEl("div", "abc123_modelRow");
const legacyIdInput = makeEl("input");
legacyIdInput.value = "glm-5.3-flash";
legacyRow.appendChild(legacyIdInput);
const legacyAdvanced = makeEl("div", "abc123_modelAdvanced");
legacyRow.appendChild(legacyAdvanced);
legacyEntry.appendChild(legacyRow);
legacyCard.appendChild(legacyEntry);

// ③ DSH 0.3.0 添加目录供应商（_addPanel > select + _editor(hideTitle=true)）
const addPanel = makeEl("div", "abc123_addPanel");
const providerSelect = makeEl("select", "abc123_input abc123_selectInput");
providerSelect.value = "openai";
addPanel.appendChild(providerSelect);
const catalogEditor = makeEl("div", "abc123_editor");
const catalogEntry = makeEl("div", "abc123_modelEntry");
const catalogRow = makeEl("div", "abc123_modelRow");
const catalogIdInput = makeEl("input");
catalogIdInput.value = "gpt-5";
catalogRow.appendChild(catalogIdInput);
const catalogAdvanced = makeEl("div", "abc123_modelAdvanced");
catalogRow.appendChild(catalogAdvanced);
catalogEntry.appendChild(catalogRow);
catalogEditor.appendChild(catalogEntry);
addPanel.appendChild(catalogEditor);

// ④ DSH 0.3.0 添加自定义供应商（CustomProviderCard：_editor 内 placeholder="acme-gateway"）
const customPanel = makeEl("div", "abc123_addPanel");
const customEditor = makeEl("div", "abc123_editor");
const customRouteInput = makeEl("input", "abc123_input");
customRouteInput.placeholder = "acme-gateway";
customRouteInput.value = "my-gw";
const customProtoSelect = makeEl("select", "abc123_input abc123_selectInput");
customProtoSelect.value = "openai-completions";
customEditor.append(customRouteInput, customProtoSelect);
const customEntry = makeEl("div", "abc123_modelEntry");
const customRow = makeEl("div", "abc123_modelRow");
const customIdInput = makeEl("input");
customIdInput.value = "claude-opus";
customRow.appendChild(customIdInput);
const customAdvanced = makeEl("div", "abc123_modelAdvanced");
customRow.appendChild(customAdvanced);
customEntry.appendChild(customRow);
customEditor.appendChild(customEntry);
customPanel.appendChild(customEditor);

const sameNameRow = makeRowCard({ displayName: "heihei", route: "heihei", modelId: "gpt-6.3-astra" });
const aliasedRow = makeRowCard({ displayName: "juzi", route: "gemai", modelId: "grok-4.6" });
const blankRow = makeRowCard({ displayName: "heihei", route: "heihei", modelId: "" });

const allEntries = [sameNameRow.entry, aliasedRow.entry, blankRow.entry, legacyEntry, catalogEntry, customEntry];

// ── 环境替身 ────────────────────────────────────────────────────────────────
let spec;
const logs = [];
const originalInfo = console.info;
console.info = (...args) => { logs.push(args.join(" ")); };
const head = makeEl("head");
globalThis.window = { __ModuleLoader__: { load: (s) => { spec = s; } } };
globalThis.document = {
  head,
  documentElement: makeEl("html"),
  addEventListener() {},
  createElement: (tag) => makeEl(tag),
  getElementById: () => null,
  querySelectorAll: (selector) => allEntries.filter(e => matches(e, selector)),
};
globalThis.MutationObserver = class { observe() {} };
globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };
globalThis.Headers = class {};

const src = readFileSync(new URL("../client.js", import.meta.url), "utf8");
eval(src);

let failures = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : ` — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`);
};

check("模块 id", spec.id, "dsh-model-key-override");

const mod = spec.factory(() => { throw new Error("不该 require 任何模块"); });
check("inject 含 remote（修掉 cannot get property remote）", mod.inject, ["remote", "remote.credentials"]);

const calls = [];
mod.apply({
  remote: {
    credentials: {
      describe: async (refs) => { calls.push(["describe", refs]); return { ok: true, value: { [refs[0]]: { configured: false, writable: true } } }; },
      set: async (ref, value) => { calls.push(["set", ref, value]); return { ok: true }; },
      unset: async (ref) => { calls.push(["unset", ref]); return { ok: true }; },
    },
  },
});
await new Promise(resolve => setTimeout(resolve, 0));

check("加载日志带 rev（用户判断 bundle 新旧用）", logs.some(line => /client rev 0\.4\.0/.test(line)), true);
check("CSS 含 grid-column:1 / -1（适配 subgrid 占满整行）", /grid-column:\s*1\s*\/\s*-1/.test(head.children[0]?.textContent ?? ""), true);

// ① 0.3.0 编辑已有供应商（同名：heihei / gpt-6.3-astra）
const sameField = sameNameRow.advanced.children.find(c => c.attrs["data-mko-field"] !== undefined);
check("0.3.0 rowCard（provider===displayName）注入成功", sameField?.attrs["data-mko-ref"], "MK_HEIHEI_GPT_6_3_ASTRA");
check("字段块带新 rev 标记 0.4.0", sameField?.attrs["data-mko-rev"], "0.4.0");

// ② 0.3.0 编辑已有供应商（别名：displayName=juzi, route=gemai）
const aliasField = aliasedRow.advanced.children.find(c => c.attrs["data-mko-field"] !== undefined);
check("0.3.0 rowCard（别名优先取 _editorRoute）注入成功", aliasField?.attrs["data-mko-ref"], "MK_GEMAI_GROK_4_6");

// ③ 旧版 / setupCard（company / glm-5.3-flash）
const legacyInjected = legacyAdvanced.children.filter(child => child.attrs["data-mko-field"] !== undefined);
check("旧版 / setupCard 注入了一个字段块", legacyInjected.length, 1);
const field = legacyInjected[0];
check("旧版字段块声明了引用名", field.attrs["data-mko-ref"], "MK_COMPANY_GLM_5_3_FLASH");
check("结构顺序 = 标题 / 输入框 / 备注行", field.children.map(c => c.attrs["data-mko-label"] !== undefined ? "label"
  : c.attrs["data-mko-input"] !== undefined ? "input"
    : c.attrs["data-mko-foot"] !== undefined ? "foot" : "?"), ["label", "input", "foot"]);
check("标题文案含 provider 与模型", field.children[0].textContent, "模型专属 key（company / glm-5.3-flash）");
check("备注行里是 状态 + 清除 两个元素", field.children[2].children.length, 2);

// ④ 0.3.0 添加目录供应商（_addPanel select）
const catalogField = catalogAdvanced.children.find(c => c.attrs["data-mko-field"] !== undefined);
check("0.3.0 添加目录供应商卡片注入成功", catalogField?.attrs["data-mko-ref"], "MK_OPENAI_GPT_5");

// ⑤ 0.3.0 添加自定义供应商（CustomProviderCard）
const customField = customAdvanced.children.find(c => c.attrs["data-mko-field"] !== undefined);
check("0.3.0 添加自定义供应商卡片注入成功（忽略协议 select）", customField?.attrs["data-mko-ref"], "MK_MY_GW_CLAUDE_OPUS");

// ⑥ 新增空白模型行：初始不注入，填完模型 id 触发 change 后自动注入
check("空白模型行初始不注入", blankRow.advanced.children.filter(c => c.attrs["data-mko-field"] !== undefined).length, 0);
blankRow.idInput.value = "new-model-1";
blankRow.idInput.dispatch("change");
await new Promise(resolve => setTimeout(resolve, 0));
check("空白行填入模型 id 后自动注入", blankRow.advanced.children.find(c => c.attrs["data-mko-field"] !== undefined)?.attrs["data-mko-ref"], "MK_HEIHEI_NEW_MODEL_1");

// ⑦ 修改已有行模型 id 后，字段自动切换 ref（不叠第二套）
blankRow.idInput.value = "new-model-2";
blankRow.idInput.dispatch("change");
await new Promise(resolve => setTimeout(resolve, 0));
check("模型 id 改动后更新 ref 且仍为 1 套控件", blankRow.advanced.children.filter(c => c.attrs["data-mko-field"] !== undefined).map(c => c.attrs["data-mko-ref"]), ["MK_HEIHEI_NEW_MODEL_2"]);

// ⑧ 按 Enter 直接保存 key
const keyInput = sameField.children[1];
keyInput.value = "sk-test-enter";
keyInput.dispatch("keydown", { key: "Enter", preventDefault() {} });
await new Promise(resolve => setTimeout(resolve, 0));
check("按 Enter 保存专属 key", calls.some(c => c[0] === "set" && c[1] === "MK_HEIHEI_GPT_6_3_ASTRA" && c[2] === "sk-test-enter"), true);

// ⑨ 模拟 React 重渲染：同一个展开区再扫一次
mod.apply({ remote: { credentials: { describe: async () => ({ ok: true, value: {} }), set: async () => ({ ok: true }), unset: async () => ({ ok: true }) } } });
await new Promise(resolve => setTimeout(resolve, 0));
check("重复扫描不叠第二套控件", sameNameRow.advanced.children.filter(c => c.attrs["data-mko-field"] !== undefined).length, 1);

console.info = originalInfo;
console.log(`\n${failures === 0 ? "全部通过" : `${failures} 项失败`}`);
process.exit(failures === 0 ? 0 : 1);
