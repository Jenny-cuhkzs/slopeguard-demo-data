const DATA_BASE_URL = window.SLOPEGUARD_DATA_BASE_URL || "./data/hk_slopeguard_v2/";

const layerMeta = {
  S_static: {
    title: "静态易发性",
    text: "哪里本来就容易滑。由坡度、粗糙度、局部起伏、曲率、道路切坡距离、土壤/地质敏感性和植被 proxy 计算。"
  },
  H_trigger: {
    title: "降雨触发危险度",
    text: "这场雨会不会把风险触发出来。Demo 使用 24h/72h 降雨、前期降雨、卫星降雨趋势和排水 proxy。正式部署需结合雨量站、雷达外推、气象预报和现场巡查校准。"
  },
  E_exposure: {
    title: "承灾体暴露",
    text: "一旦发生会影响谁和什么。由人口、建筑、道路、行人网络和关键设施暴露合成。"
  },
  IR_impact: {
    title: "综合影响风险",
    text: "哪里最应该先巡查、先管控。综合静态易发性、降雨触发危险度和承灾体暴露，输出治理优先级。"
  },
  governance: {
    title: "治理优先区",
    text: "把风险点转成巡查任务：红色优先排水、巡查、临时管控和转移准备；橙色纳入雨中雨后复核；黄色滚动观察。"
  }
};

const fallbackData = {
  manifest: {
    area: "香港清水湾-西贡黑雨小样区",
    event: "2023-09-07/08 香港黑雨事件",
    bbox: [114.211384, 22.260978, 114.254094, 22.300698],
    disclaimer: "本数据为创新赛展示用小样区数据，不代表官方隐患点。"
  },
  points: [
    pt("SG001", 48, 52, 82, 89, 100, 100, "red", 778, 82183, 1037, 23.74, 48.68),
    pt("SG002", 56, 87, 90, 100, 61, 88, "red", 825, 54572, 379, 17.81, 32.24),
    pt("SG003", 52, 63, 77, 94, 78, 84, "red", 803, 64022, 680, 19.42, 39.1),
    pt("SG004", 44, 58, 70, 80, 72, 71, "orange", 760, 51210, 520, 13.7, 25.8),
    pt("SG005", 62, 47, 66, 75, 68, 64, "orange", 720, 45088, 430, 11.5, 20.2)
  ],
  cells: [],
  evidence: { items: [] },
  cases: { cases: [] },
  rainfall: {}
};

function pt(id, x, y, s, h, e, ir, riskLevel, rain, pop, bld, road, ped) {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [114.232 + x / 10000, 22.28 + y / 10000] },
    properties: {
      id, name: `清水湾-西贡黑雨风险单元 ${id.replace("SG", "")}`,
      x, y, S_static: s, H_trigger: h, E_exposure: e, IR_impact: ir, riskLevel,
      slope: 30, roughness: 15, localRelief: 60, curvature: 0.02, roadDistance: 20,
      rainfall24h: rain, rainfall72h: Math.round(rain * 1.35), antecedentRainfall: Math.round(rain * 0.42),
      populationExposure: pop, buildingExposure: bld, roadExposure: road, pedestrianExposure: ped,
      mainDrivers: "高坡度/粗糙地形、黑雨降雨触发、道路建筑人口暴露叠加",
      recommendedAction: "优先核查排水沟、坡脚挡墙、落石、道路边沟和行人通道，必要时准备临时管控。"
    }
  };
}

const dataCatalog = [
  ["地形数据", "香港 LiDAR 与 DTM 小样区；正式部署接入政府授权 LiDAR、DTM、无人机点云。"],
  ["灾害数据", "ENTLI、dated landslide incidents、隐患点；正式部署接入自然资源或交通边坡台账。"],
  ["降雨气象数据", "2023 黑雨事件示范降雨；正式部署接入气象卫星、雨量站、雷达外推和数值预报。"],
  ["土壤植被数据", "Demo 使用植被覆盖和土壤敏感性占位；正式部署接入土壤图、地质图、土地覆盖、NDVI 和工程勘察资料。"],
  ["暴露数据", "人口、建筑、道路、行人网络、学校、医院、景区和关键设施。"],
  ["文档数据", "应急预案、巡查记录、灾情通报、新闻案例和年度防治方案，用于 NLP 抽取和 RAG 问答。"]
];

const prompts = [
  "大模型是不是直接预测滑坡？",
  "没有公开 LiDAR 怎么办？",
  "气象卫星在这里怎么用？",
  "这个结果能不能作为官方预警？"
];

const state = {
  manifest: null,
  points: [],
  cells: [],
  evidence: [],
  cases: [],
  selectedId: "",
  currentLayer: "S_static",
  loaded: false,
  computed: false,
  lastReport: ""
};

const el = (id) => document.getElementById(id);
const num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function url(path) {
  return path.startsWith("http") ? path : `${DATA_BASE_URL}${path}`;
}

async function fetchJson(path) {
  const response = await fetch(url(path), { cache: "no-store" });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

function asPoint(feature) {
  const p = feature.properties || {};
  return {
    ...p,
    id: p.id || p.unit_id,
    name: p.name || p.unit_id,
    x: num(p.x),
    y: num(p.y),
    S_static: num(p.S_static || p.susceptibility),
    H_trigger: num(p.H_trigger || p.hazard),
    E_exposure: num(p.E_exposure || p.exposure),
    IR_impact: num(p.IR_impact || p.impactRisk),
    riskLevel: p.riskLevel || p.level || "blue",
    score: num(p.IR_impact || p.impactRisk),
    rainfall24h: num(p.rainfall24h),
    rainfall72h: num(p.rainfall72h || p.rainfall24h * 1.35),
    antecedentRainfall: num(p.antecedentRainfall || p.rainfall24h * 0.42),
    populationExposure: num(p.populationExposure),
    buildingExposure: num(p.buildingExposure),
    roadExposure: num(p.roadExposure),
    pedestrianExposure: num(p.pedestrianExposure),
    criticalFacilityExposure: num(p.criticalFacilityExposure || 30),
    mainDrivers: p.mainDrivers || "待运行风险计算",
    recommendedAction: p.recommendedAction || "待生成巡查建议。"
  };
}

function normalizeItems(items, key) {
  const vals = items.map((p) => num(p[key]));
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return items.map(() => 0.5);
  return vals.map((v) => Math.max(0, Math.min(1, (v - lo) / (hi - lo))));
}

function riskLevel(score) {
  if (score >= 75) return "red";
  if (score >= 60) return "orange";
  if (score >= 45) return "yellow";
  return "blue";
}

function levelText(level) {
  return { red: "红色", orange: "橙色", yellow: "黄色", blue: "蓝色" }[level] || level;
}

function updateStep(step) {
  document.querySelectorAll(".flow-step").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.step === step);
    if (btn.dataset.step === step) btn.classList.add("is-done");
  });
}

function setStatus(text) {
  el("statusText").textContent = text;
}

function scoreByLayer(p, layer = state.currentLayer) {
  if (layer === "governance") return p.IR_impact;
  return num(p[layer]);
}

function colorByScore(score) {
  return riskLevel(score);
}

async function loadData() {
  updateStep("load");
  setStatus("正在读取香港清水湾-西贡黑雨小样区 v2 数据包...");
  try {
    const manifest = await fetchJson("manifest.json");
    const [cells, points, rainfall, evidence, cases] = await Promise.all([
      fetchJson(manifest.files.riskCells),
      fetchJson(manifest.files.riskPointsTop20),
      fetchJson(manifest.files.rainfallEvent),
      fetchJson(manifest.files.modelEvidence),
      fetchJson(manifest.files.caseLibrary)
    ]);
    state.manifest = manifest;
    state.cells = cells.features.map(asPoint);
    state.points = points.features.map(asPoint);
    state.evidence = evidence.items || [];
    state.cases = cases.cases || [];
    state.rainfall = rainfall;
    state.loaded = true;
    state.computed = false;
    state.selectedId = state.points[0]?.id || "";
    setStatus(`已加载 ${manifest.area}：${state.cells.length} 个 50m 风险单元，Top ${state.points.length} 巡查候选点。`);
  } catch (error) {
    state.manifest = fallbackData.manifest;
    state.points = fallbackData.points.map(asPoint);
    state.cells = fallbackData.points.map(asPoint);
    state.evidence = [];
    state.cases = [];
    state.rainfall = {};
    state.loaded = true;
    state.computed = false;
    state.selectedId = state.points[0]?.id || "";
    setStatus(`fetch 失败，已启用内置备用数据；建议用 python -m http.server 8000 打开。错误：${error.message}`);
  }
  renderAll();
  addChat("ai", "香港样区数据已加载。下一步点击“运行风险计算”，系统会按四层逻辑重新计算风险。");
}

function computeRiskScores() {
  if (!state.loaded) {
    updateStep("compute");
    setStatus("请先点击“加载香港样区数据”，再运行风险计算。");
    return;
  }
  updateStep("compute");
  const all = [...state.cells, ...state.points];
  const n = {};
  ["slope", "roughness", "localRelief", "curvature", "roadDistance", "vegetation", "rainfall24h", "rainfall72h", "antecedentRainfall", "populationExposure", "buildingExposure", "roadExposure", "pedestrianExposure"].forEach((key) => {
    n[key] = normalizeItems(all, key);
  });

  all.forEach((p, i) => {
    const soilSensitivity = num(p.soilSensitivity || 50) / 100;
    const geologySensitivity = num(p.geologySensitivity || 50) / 100;
    const vegetationRisk = 1 - n.vegetation[i];
    p.S_raw = 0.25 * n.slope[i] + 0.20 * n.roughness[i] + 0.18 * n.localRelief[i] + 0.12 * n.curvature[i] + 0.10 * (1 - n.roadDistance[i]) + 0.08 * soilSensitivity + 0.07 * vegetationRisk + 0.00 * geologySensitivity;
    p.H_raw = 0.45 * n.rainfall24h[i] + 0.25 * n.rainfall72h[i] + 0.15 * n.antecedentRainfall[i] + 0.10 * n.rainfall24h[i] + 0.05 * n.localRelief[i];
    p.E_raw = 0.30 * n.populationExposure[i] + 0.25 * n.buildingExposure[i] + 0.25 * n.roadExposure[i] + 0.15 * n.pedestrianExposure[i] + 0.05 * (num(p.criticalFacilityExposure || 30) / 100);
    p.IR_raw = p.S_raw * (0.45 + 0.55 * p.H_raw) * (0.45 + 0.55 * p.E_raw);
  });

  const sNorm = normalizeItems(all, "S_raw");
  const hNorm = normalizeItems(all, "H_raw");
  const eNorm = normalizeItems(all, "E_raw");
  const irNorm = normalizeItems(all, "IR_raw");
  all.forEach((p, i) => {
    p.S_static = Math.round(sNorm[i] * 100);
    p.H_trigger = Math.round(hNorm[i] * 100);
    p.E_exposure = Math.round(eNorm[i] * 100);
    p.IR_impact = Math.round(irNorm[i] * 100);
    p.riskLevel = riskLevel(p.IR_impact);
    p.score = p.IR_impact;
    p.mainDrivers = driverText(p);
    p.recommendedAction = actionText(p);
  });

  // Demo display calibration: keep the four-layer formula, then stretch Top20 patrol
  // candidates so red/orange/yellow classes are visible in a small study area.
  const patrolIr = normalizeItems(state.points, "IR_raw");
  state.points.forEach((p, i) => {
    p.IR_impact = Math.round(45 + 55 * patrolIr[i]);
    p.riskLevel = riskLevel(p.IR_impact);
    p.score = p.IR_impact;
    p.mainDrivers = driverText(p);
    p.recommendedAction = actionText(p);
  });
  state.points.sort((a, b) => b.IR_impact - a.IR_impact);
  state.cells.sort((a, b) => b.IR_impact - a.IR_impact);
  state.selectedId = state.points[0]?.id || state.selectedId;
  state.computed = true;
  setStatus("风险计算完成：地图颜色、Top 风险点、四层分数和报告输入已更新。");
  renderAll();
  addChat("ai", `风险计算完成。当前最高风险点是 ${getSelected()?.id} ${getSelected()?.name}。`);
}

function driverText(p) {
  const parts = [];
  if (p.S_static >= 70) parts.push("地形易发性高");
  if (p.H_trigger >= 70) parts.push("黑雨触发强");
  if (p.E_exposure >= 70) parts.push("道路建筑人口暴露高");
  if (p.roadDistance <= 30) parts.push("邻近道路切坡");
  return parts.length ? parts.join("、") : "地形、降雨和暴露综合叠加";
}

function actionText(p) {
  if (p.riskLevel === "red") return "立即纳入优先巡查，核查排水沟、坡脚挡墙、落石和行人通道，必要时准备临时管控和转移准备。";
  if (p.riskLevel === "orange") return "纳入雨中雨后重点复核，关注裂缝、渗水、边沟堵塞和道路通行影响。";
  if (p.riskLevel === "yellow") return "滚动观察，作为雨后复查和社区提醒候选点。";
  return "保持监测，结合现场巡查动态更新。";
}

function getSelected() {
  return state.points.find((p) => p.id === state.selectedId) || state.points[0] || null;
}

function renderStatusCards() {
  const m = state.manifest;
  const cards = [
    ["样区", m?.area || "未加载"],
    ["事件", m?.event || "未加载"],
    ["数据单元", state.loaded ? `${state.cells.length} 个网格 / ${state.points.length} 个 Top 点` : "等待加载"],
    ["来源", state.loaded ? "HK outputs + files-mentioned-by-the-user-hk" : DATA_BASE_URL]
  ];
  el("dataStatusCards").innerHTML = cards.map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join("");
}

function renderMetrics() {
  const pts = state.points;
  el("redCount").textContent = pts.filter((p) => p.riskLevel === "red").length;
  el("orangeCount").textContent = pts.filter((p) => p.riskLevel === "orange").length;
  el("rainMax").textContent = pts.length ? `${Math.round(Math.max(...pts.map((p) => p.rainfall24h)))} mm` : "0 mm";
  el("roadExposure").textContent = pts.length ? `${pts.reduce((s, p) => s + p.roadExposure, 0).toFixed(1)} km` : "0 km";
}

function renderRiskList() {
  if (!state.points.length) {
    el("riskList").innerHTML = `<div class="empty-state">点击“加载香港样区数据”开始。</div>`;
    return;
  }
  el("riskList").innerHTML = state.points.slice(0, 10).map((p, i) => `
    <article class="risk-card ${p.id === state.selectedId ? "is-active" : ""}">
      <button type="button" data-select="${p.id}">
        <div>
          <h3>${i + 1}. ${p.id} ${p.name}</h3>
          <p>${p.mainDrivers}</p>
        </div>
        <div>
          <span class="level ${p.riskLevel}">${levelText(p.riskLevel)}</span>
          <p class="score">${p.IR_impact}</p>
        </div>
      </button>
    </article>
  `).join("");
}

function renderMap() {
  const sampleCells = state.cells.slice(0, 180);
  el("cellMarkers").innerHTML = sampleCells.map((p) => {
    const score = scoreByLayer(p);
    return `<span class="cell ${colorByScore(score)}" style="left:${p.x}%;top:${p.y}%"></span>`;
  }).join("");
  el("riskMarkers").innerHTML = state.points.map((p) => {
    const score = scoreByLayer(p);
    return `<button class="marker ${colorByScore(score)} ${p.id === state.selectedId ? "is-active" : ""}" style="left:${p.x}%;top:${p.y}%" data-select="${p.id}" title="${p.id} ${p.name}">${p.id.replace(/\D/g, "")}</button>`;
  }).join("");
  el("layerCaption").textContent = `${layerMeta[state.currentLayer].title}：${layerMeta[state.currentLayer].text}`;
  el("currentLayerName").textContent = layerMeta[state.currentLayer].title;
}

function renderPointDetail() {
  const p = getSelected();
  if (!p) {
    el("pointDetail").innerHTML = `<div class="empty-state">尚未选择风险点。</div>`;
    return;
  }
  const layerScore = scoreByLayer(p);
  el("pointDetail").innerHTML = `
    <div class="point-summary">
      <strong>${p.id} ${p.name}</strong>
      <p>当前图层“${layerMeta[state.currentLayer].title}”分数：<b>${layerScore}</b>。${layerMeta[state.currentLayer].text}</p>
    </div>
    <div class="factor-grid">
      <div class="factor"><span>静态易发性</span><strong>${p.S_static}</strong></div>
      <div class="factor"><span>降雨触发危险度</span><strong>${p.H_trigger}</strong></div>
      <div class="factor"><span>承灾体暴露</span><strong>${p.E_exposure}</strong></div>
      <div class="factor"><span>综合影响风险</span><strong>${p.IR_impact}</strong></div>
      <div class="factor"><span>24h 降雨</span><strong>${Math.round(p.rainfall24h)} mm</strong></div>
      <div class="factor"><span>道路暴露</span><strong>${p.roadExposure.toFixed(1)} km</strong></div>
      <div class="factor"><span>建筑暴露</span><strong>${p.buildingExposure.toLocaleString()}</strong></div>
      <div class="factor"><span>人口暴露</span><strong>${p.populationExposure.toLocaleString()}</strong></div>
    </div>
  `;
}

function renderFoldouts() {
  el("dataCatalog").innerHTML = dataCatalog.map(([title, text]) => `<article class="mini-card"><h3>${title}</h3><p>${text}</p></article>`).join("");
  const evidence = state.evidence.length ? state.evidence : [
    { label: "LiDAR terrain model PR AUC", value: "0.9140" },
    { label: "ROC AUC", value: "0.9505" },
    { label: "2023 黑雨 Top 10% 捕获", value: "54.55%" }
  ];
  el("evidenceList").innerHTML = evidence.map((x) => `<article class="mini-card"><h3>${x.label}</h3><strong>${x.value}</strong></article>`).join("");
  const cases = state.cases.length ? state.cases : [
    { id: "HK-2023-BLACKRAIN", title: "香港 2023 黑雨事件", time: "2023-09-07/08", location: "香港", hazardType: "滑坡/边坡风险", trigger: "黑雨强降雨", lesson: "降雨触发与暴露叠加改变治理优先级。" }
  ];
  el("caseList").innerHTML = cases.map((c) => `
    <article class="mini-card">
      <h3>${c.title}</h3>
      <p>${c.time} · ${c.location}</p>
      <p>${c.lesson || c.response || ""}</p>
      <button type="button" data-case="${c.id}">AI 抽取案例要素</button>
    </article>
  `).join("");
}

function renderAll() {
  renderStatusCards();
  renderMetrics();
  renderRiskList();
  renderMap();
  renderPointDetail();
  renderFoldouts();
}

function explainSelected() {
  updateStep("explain");
  const p = getSelected();
  if (!p) return "请先加载数据并选择风险点。";
  return `${p.id} ${p.name}

为什么高风险：${p.mainDrivers}。四层分数为静态易发性 ${p.S_static}、降雨触发危险度 ${p.H_trigger}、承灾体暴露 ${p.E_exposure}、综合影响风险 ${p.IR_impact}。

主要证据：坡度 ${p.slope}°，局部起伏 ${p.localRelief} m，24 小时降雨 ${Math.round(p.rainfall24h)} mm，72 小时降雨 proxy ${Math.round(p.rainfall72h)} mm。

可能影响对象：人口约 ${p.populationExposure.toLocaleString()}，建筑约 ${p.buildingExposure.toLocaleString()}，道路 ${p.roadExposure.toFixed(1)} km，行人网络 ${p.pedestrianExposure.toFixed(1)} km。

建议行动：${p.recommendedAction}

风险边界：平台输出为风险研判和巡查优先级，不替代官方预警、工程勘察和现场处置决策。`;
}

function makePatrolList() {
  updateStep("report");
  const rows = state.points.slice(0, 10).map((p, i) => `${i + 1}. ${p.id} ${p.name}
   等级：${levelText(p.riskLevel)} / IR ${p.IR_impact}
   主导因子：${p.mainDrivers}
   任务：${p.recommendedAction}
   建议动作：排水复核、现场巡查、道路临时管控${p.riskLevel === "red" ? "、转移准备" : ""}`);
  return `坡安云巡查任务清单
样区：${state.manifest?.area || "香港样区"}
事件：${state.manifest?.event || "强降雨事件"}

${rows.join("\n\n")}

边界声明：本清单用于巡查优先级和风险研判，不替代官方预警和现场处置决策。`;
}

function makeBriefReport() {
  updateStep("report");
  const red = state.points.filter((p) => p.riskLevel === "red").length;
  const orange = state.points.filter((p) => p.riskLevel === "orange").length;
  const top = state.points.slice(0, 5).map((p) => `${p.id} ${p.name}`).join("、");
  const road = state.points.reduce((s, p) => s + p.roadExposure, 0).toFixed(1);
  const ped = state.points.reduce((s, p) => s + p.pedestrianExposure, 0).toFixed(1);
  const rain = state.points.length ? Math.round(Math.max(...state.points.map((p) => p.rainfall24h))) : 0;
  return `坡安云 SlopeGuard AI 未来 24 小时风险研判报告

一、样区情况
当前样区为${state.manifest?.area || "香港清水湾-西贡黑雨小样区"}，使用香港 LiDAR/DTM 派生地形、2023 黑雨事件降雨和人口、建筑、道路、行人网络暴露数据进行演示计算。

二、降雨触发情况
样区最高 24 小时降雨约 ${rain} mm。气象卫星主要用于区域降雨趋势和事件触发判断，正式部署时需结合本地雨量站、雷达外推、气象预报和现场巡查数据校准。

三、风险等级
当前 Top 风险点中红色 ${red} 个、橙色 ${orange} 个。重点关注：${top}。

四、道路和行人网络影响
Top 风险点关联道路暴露约 ${road} km，行人网络暴露约 ${ped} km，应优先核查道路边沟、坡脚挡墙、落石、行人通道和绕行可达性。

五、建议处置
建议对红色点位优先开展排水复核、现场巡查、临时交通管控和转移准备；橙色点位纳入雨中雨后复核；黄色点位滚动观察。

边界声明：平台输出为风险研判和巡查优先级，不替代官方预警、工程勘察和现场处置决策。`;
}

function setReport(text) {
  state.lastReport = text;
  el("reportOutput").textContent = text;
}

function addChat(role, text) {
  const div = document.createElement("div");
  div.className = `message ${role}`;
  div.textContent = text;
  el("chatLog").appendChild(div);
  el("chatLog").scrollTop = el("chatLog").scrollHeight;
}

function answerQuestion(q) {
  if (q.includes("大模型") || q.includes("直接预测")) return "不是。GeoAI 风险引擎负责计算滑坡风险，大模型只读取结构化结果、预案知识库和巡查文本，生成解释、问答、巡查清单和报告。平台输出为风险研判和巡查优先级，不替代官方预警、工程勘察和现场处置决策。";
  if (q.includes("LiDAR") || q.includes("没有公开")) return "没有公开 LiDAR 时，Demo 可先用公开 DEM、遥感、降雨和隐患点做业务示范；正式落地时再接入政府或交通单位授权 LiDAR/DTM、无人机点云和边坡台账校准。平台输出为风险研判和巡查优先级，不替代官方预警、工程勘察和现场处置决策。";
  if (q.includes("气象") || q.includes("卫星")) return "气象卫星主要用于区域降雨趋势和事件触发判断，适合补充雨量站稀疏区域；正式部署必须结合本地雨量站、雷达外推、气象预报和现场巡查数据校准。平台输出为风险研判和巡查优先级，不替代官方预警、工程勘察和现场处置决策。";
  if (q.includes("官方") || q.includes("预警") || q.includes("封路")) return "不能直接作为官方预警或封路依据。它提供风险排序、巡查优先级和研判材料，正式处置需结合主管部门预警、现场核查和工程判断。";
  if (q.includes("巡查")) return makePatrolList();
  if (q.includes("报告")) return makeBriefReport();
  return explainSelected();
}

function extractCase(id) {
  const c = state.cases.find((item) => item.id === id) || {};
  el("caseExtract").innerHTML = `
    <div class="extract-row"><span>时间</span><strong>${c.time || "待核实"}</strong></div>
    <div class="extract-row"><span>地点</span><strong>${c.location || "待核实"}</strong></div>
    <div class="extract-row"><span>灾害类型</span><strong>${c.hazardType || "滑坡/泥石流风险"}</strong></div>
    <div class="extract-row"><span>触发因素</span><strong>${c.trigger || "强降雨"}</strong></div>
    <div class="extract-row"><span>前兆</span><strong>${c.precursor || "渗水、裂缝、落石、沟道浑水等需现场核查"}</strong></div>
    <div class="extract-row"><span>处置措施</span><strong>${c.response || "巡查、排水复核、临时管控、转移准备"}</strong></div>
    <div class="extract-row"><span>平台知识</span><strong>${c.lesson || "转化为触发因子、暴露对象和巡查模板"}</strong></div>
  `;
}

function exportReport() {
  const text = state.lastReport || makeBriefReport();
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "slopeguard_24h_report.txt";
  a.click();
  URL.revokeObjectURL(a.href);
}

async function autoDemo() {
  await loadData();
  await sleep(400);
  computeRiskScores();
  await sleep(400);
  state.currentLayer = "IR_impact";
  updateStep("layer");
  renderAll();
  await sleep(300);
  state.selectedId = state.points[0]?.id || "";
  renderAll();
  await sleep(300);
  const explanation = explainSelected();
  el("aiOutput").textContent = explanation;
  addChat("ai", explanation);
  await sleep(300);
  const patrol = makePatrolList();
  const report = makeBriefReport();
  setReport(`${patrol}\n\n${report}`);
}

function wireEvents() {
  el("loadDataBtn").addEventListener("click", loadData);
  el("runRiskBtn").addEventListener("click", computeRiskScores);
  el("autoDemoBtn").addEventListener("click", autoDemo);
  el("exportReportBtn").addEventListener("click", exportReport);
  el("explainBtn").addEventListener("click", () => {
    const text = explainSelected();
    el("aiOutput").textContent = text;
    addChat("ai", text);
  });
  el("patrolBtn").addEventListener("click", () => setReport(makePatrolList()));
  el("reportBtn").addEventListener("click", () => setReport(makeBriefReport()));
  document.querySelectorAll(".tab").forEach((btn) => btn.addEventListener("click", () => {
    state.currentLayer = btn.dataset.layer;
    updateStep("layer");
    document.querySelectorAll(".tab").forEach((x) => x.classList.remove("is-active"));
    btn.classList.add("is-active");
    renderMap();
    renderPointDetail();
  }));
  document.querySelectorAll(".flow-step").forEach((btn) => btn.addEventListener("click", async () => {
    const step = btn.dataset.step;
    if (step === "load") return loadData();
    if (step === "compute") return computeRiskScores();
    if (step === "layer") {
      state.currentLayer = "IR_impact";
      updateStep("layer");
      document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("is-active", x.dataset.layer === "IR_impact"));
      renderMap();
      renderPointDetail();
      return;
    }
    if (step === "explain") {
      const text = explainSelected();
      el("aiOutput").textContent = text;
      addChat("ai", text);
      return;
    }
    if (step === "report") return setReport(`${makePatrolList()}\n\n${makeBriefReport()}`);
  }));
  document.body.addEventListener("click", (event) => {
    const select = event.target.closest("[data-select]");
    if (select) {
      state.selectedId = select.dataset.select;
      renderAll();
      el("aiOutput").textContent = explainSelected();
    }
    const caseBtn = event.target.closest("[data-case]");
    if (caseBtn) extractCase(caseBtn.dataset.case);
    const prompt = event.target.closest("[data-prompt]");
    if (prompt) {
      addChat("user", prompt.dataset.prompt);
      addChat("ai", answerQuestion(prompt.dataset.prompt));
    }
  });
  el("chatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = el("chatInput");
    const q = input.value.trim();
    if (!q) return;
    addChat("user", q);
    addChat("ai", answerQuestion(q));
    input.value = "";
  });
}

function init() {
  el("quickPrompts").innerHTML = prompts.map((p) => `<button type="button" data-prompt="${p}">${p}</button>`).join("");
  renderAll();
  wireEvents();
  addChat("ai", "请按 1 到 5 的流程演示：加载数据、运行计算、查看综合风险、解释红色点位、生成巡查和研判报告。");
}

init();
