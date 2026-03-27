// ==================== Art Element Editor ====================
const SVG_NS = "http://www.w3.org/2000/svg";
const ART_STORAGE_KEY = "art-library-elements";

// DOM
const artSvg = document.getElementById("artSvg");
const artCanvasScroll = document.getElementById("artCanvasScroll");
const artGridLayer = document.getElementById("artGridLayer");
const artObjLayer = document.getElementById("artObjLayer");
const artOverlayLayer = document.getElementById("artOverlayLayer");
const artCanvasMeta = document.getElementById("artCanvasMeta");
const artLibGrid = document.getElementById("artLibGrid");
const artLibEmpty = document.getElementById("artLibEmpty");
const artPropPanel = document.getElementById("artPropPanel");
const finishArtBtn = document.getElementById("finishArtBtn");
const undoArtBtn = document.getElementById("undoArtBtn");
const saveArtBtn = document.getElementById("saveArtBtn");
const deleteArtBtn = document.getElementById("deleteArtBtn");
const exportLibBtn = document.getElementById("exportLibBtn");
const importLibBtn = document.getElementById("importLibBtn");
const importLibInput = document.getElementById("importLibInput");
const shapeButtons = Array.from(document.querySelectorAll(".art-tool-btn[data-shape]"));

// State
const CANVAS_SIZE = 400;
const GRID_CELL = 20;

let artSeed = Date.now();
let artPointerState = null; // 用于持续绘制的指针状态

const artState = {
  activeShape: "polygon", // polygon | polyline
  draft: { points: [], cursor: null },
  // 当前画布上已完成的临时对象（还未保存为元素）
  objects: [],
  selectedObjectId: null,
  history: [],
  // 元素库（持久化到 localStorage）
  library: [],
  selectedLibId: null,
};

// ==================== Helpers ====================

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  });
  return el;
}

function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }
function deepClone(d) { return JSON.parse(JSON.stringify(d)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function getSvgPt(e) {
  const rect = artSvg.getBoundingClientRect();
  const vb = artSvg.viewBox.baseVal;
  const sx = vb.width / rect.width;
  const sy = vb.height / rect.height;
  return {
    x: Math.round((e.clientX - rect.left) * sx * 10) / 10,
    y: Math.round((e.clientY - rect.top) * sy * 10) / 10,
  };
}

function roundPt(p) { return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }; }

function pointsToAttr(pts) { return pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "); }

function computeBBox(pts) {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  pts.forEach(p => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

// 将点归一化到 0,0 起始（去除位移偏移）
function normalizePoints(pts) {
  const bb = computeBBox(pts);
  return pts.map(p => ({ x: Math.round((p.x - bb.x) * 10) / 10, y: Math.round((p.y - bb.y) * 10) / 10 }));
}

// ==================== Persistence ====================

function loadLibrary() {
  try {
    const raw = localStorage.getItem(ART_STORAGE_KEY);
    if (raw) artState.library = JSON.parse(raw);
  } catch { artState.library = []; }
}

function saveLibrary() {
  localStorage.setItem(ART_STORAGE_KEY, JSON.stringify(artState.library));
}

// ==================== History ====================

function snapshot() {
  return deepClone({ objects: artState.objects });
}

function pushHistory() {
  artState.history.push(snapshot());
  if (artState.history.length > 60) artState.history.shift();
}

function undo() {
  if (artState.history.length <= 1) return;
  artState.history.pop();
  const prev = artState.history[artState.history.length - 1];
  artState.objects = deepClone(prev.objects);
  artState.selectedObjectId = null;
  renderAll();
}

// ==================== Rendering ====================

function renderCanvasMeta() {
  artSvg.setAttribute("viewBox", `0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`);
  artSvg.setAttribute("width", CANVAS_SIZE);
  artSvg.setAttribute("height", CANVAS_SIZE);
  artCanvasMeta.textContent = `${CANVAS_SIZE} × ${CANVAS_SIZE} 像素`;
}

function buildGrid() {
  artGridLayer.innerHTML = "";

  // 底色
  artGridLayer.appendChild(svgEl("rect", {
    x: 0, y: 0, width: CANVAS_SIZE, height: CANVAS_SIZE,
    fill: "#2a2a2e", rx: 10, ry: 10,
  }));

  for (let i = 0; i <= CANVAS_SIZE / GRID_CELL; i++) {
    const v = i * GRID_CELL;
    const major = i % 5 === 0;
    artGridLayer.appendChild(svgEl("line", {
      x1: v, y1: 0, x2: v, y2: CANVAS_SIZE,
      stroke: major ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)",
      "stroke-width": major ? 0.8 : 0.4,
    }));
    artGridLayer.appendChild(svgEl("line", {
      x1: 0, y1: v, x2: CANVAS_SIZE, y2: v,
      stroke: major ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)",
      "stroke-width": major ? 0.8 : 0.4,
    }));
  }

  // 十字中心线
  artGridLayer.appendChild(svgEl("line", {
    x1: CANVAS_SIZE / 2, y1: 0, x2: CANVAS_SIZE / 2, y2: CANVAS_SIZE,
    stroke: "rgba(255,100,100,0.2)", "stroke-width": 0.6, "stroke-dasharray": "4 4",
  }));
  artGridLayer.appendChild(svgEl("line", {
    x1: 0, y1: CANVAS_SIZE / 2, x2: CANVAS_SIZE, y2: CANVAS_SIZE / 2,
    stroke: "rgba(255,100,100,0.2)", "stroke-width": 0.6, "stroke-dasharray": "4 4",
  }));
}

function renderObjects() {
  artObjLayer.innerHTML = "";
  artState.objects.forEach(obj => {
    const sel = obj.id === artState.selectedObjectId;
    const g = svgEl("g", { "data-id": obj.id });
    const isClosed = obj.shape === "polygon";

    let el;
    if (obj.subPaths && obj.subPaths.length) {
      const d = obj.subPaths.map(sp => {
        if (!sp.length) return "";
        const m = `M ${sp[0].x.toFixed(1)},${sp[0].y.toFixed(1)}`;
        const l = sp.slice(1).map(p => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
        return `${m} ${l}${isClosed ? " Z" : ""}`;
      }).join(" ");
      el = svgEl("path", {
        d,
        fill: isClosed ? obj.color : "none",
        stroke: obj.strokeColor || "#ffffff",
        "stroke-width": sel ? 2.5 : 1.5,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
        "vector-effect": "non-scaling-stroke",
        opacity: sel ? 1 : 0.85,
      });
    } else {
      el = svgEl(isClosed ? "polygon" : "polyline", {
        points: pointsToAttr(obj.points),
        fill: isClosed ? obj.color : "none",
        stroke: obj.strokeColor || "#ffffff",
        "stroke-width": sel ? 2.5 : 1.5,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
        "vector-effect": "non-scaling-stroke",
        opacity: sel ? 1 : 0.85,
      });
    }
    g.appendChild(el);

    // 选中时画顶点
    if (sel) {
      obj.points.forEach((pt, i) => {
        g.appendChild(svgEl("circle", {
          cx: pt.x, cy: pt.y, r: 3.5,
          fill: "#fff", stroke: "#2563eb", "stroke-width": 1.5,
          "vector-effect": "non-scaling-stroke",
        }));
      });
    }

    g.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      artState.selectedObjectId = obj.id;
      renderAll();
    });

    artObjLayer.appendChild(g);
  });
}

function renderOverlay() {
  artOverlayLayer.innerHTML = "";
  const pts = artState.draft.points;
  if (!pts.length && !artState.draft.cursor) return;

  const allPts = [...pts];
  if (artState.draft.cursor) allPts.push(artState.draft.cursor);

  if (allPts.length >= 2) {
    const el = svgEl("polyline", {
      points: pointsToAttr(allPts),
      fill: "none",
      stroke: "rgba(255,255,255,0.7)",
      "stroke-width": 1.5,
      "stroke-dasharray": "6 4",
      "vector-effect": "non-scaling-stroke",
    });
    artOverlayLayer.appendChild(el);

    // 闭合预览
    if (artState.activeShape === "polygon" && allPts.length >= 3) {
      artOverlayLayer.appendChild(svgEl("line", {
        x1: allPts[allPts.length - 1].x, y1: allPts[allPts.length - 1].y,
        x2: allPts[0].x, y2: allPts[0].y,
        stroke: "rgba(255,255,255,0.3)", "stroke-width": 1,
        "stroke-dasharray": "4 4", "vector-effect": "non-scaling-stroke",
      }));
    }
  }

  allPts.forEach((pt, i) => {
    const isLast = (i === allPts.length - 1 && artState.draft.cursor);
    artOverlayLayer.appendChild(svgEl("circle", {
      cx: pt.x, cy: pt.y, r: isLast ? 3 : 4,
      fill: isLast ? "rgba(255,255,255,0.5)" : "#fff",
      stroke: "#2563eb", "stroke-width": 1.5,
      "vector-effect": "non-scaling-stroke",
    }));
  });
}

function renderLibrary() {
  artLibGrid.innerHTML = "";
  artLibEmpty.style.display = artState.library.length ? "none" : "block";
  deleteArtBtn.disabled = !artState.selectedLibId;

  artState.library.forEach(item => {
    const thumb = document.createElement("div");
    thumb.className = `art-thumb${item.id === artState.selectedLibId ? " selected" : ""}`;
    thumb.draggable = true;
    thumb.dataset.artId = item.id;

    // 创建缩略图 SVG
    const bb = computeBBox(item.points);
    const pad = 8;
    const vbW = Math.max(bb.w + pad * 2, 20);
    const vbH = Math.max(bb.h + pad * 2, 20);
    const vbX = bb.x - pad;
    const vbY = bb.y - pad;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `${vbX} ${vbY} ${vbW} ${vbH}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    const isClosed = item.shape === "polygon";
    if (item.subPaths && item.subPaths.length) {
      const d = item.subPaths.map(sp => {
        if (!sp.length) return "";
        const m = `M ${sp[0].x.toFixed(1)},${sp[0].y.toFixed(1)}`;
        const l = sp.slice(1).map(p => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
        return `${m} ${l}${isClosed ? " Z" : ""}`;
      }).join(" ");
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill", isClosed ? (item.color || "#8dd357") : "none");
      path.setAttribute("stroke", item.strokeColor || "#ffffff");
      path.setAttribute("stroke-width", "1.5");
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("vector-effect", "non-scaling-stroke");
      svg.appendChild(path);
    } else {
      const shape = document.createElementNS(SVG_NS, isClosed ? "polygon" : "polyline");
      shape.setAttribute("points", pointsToAttr(item.points));
      shape.setAttribute("fill", isClosed ? (item.color || "#8dd357") : "none");
      shape.setAttribute("stroke", item.strokeColor || "#ffffff");
      shape.setAttribute("stroke-width", "1.5");
      shape.setAttribute("stroke-linejoin", "round");
      shape.setAttribute("vector-effect", "non-scaling-stroke");
      svg.appendChild(shape);
    }

    thumb.appendChild(svg);

    const label = document.createElement("div");
    label.className = "art-thumb-label";
    label.textContent = item.name || "未命名";
    thumb.appendChild(label);

    thumb.addEventListener("click", () => {
      artState.selectedLibId = artState.selectedLibId === item.id ? null : item.id;
      renderLibrary();
      renderPropPanel();
    });

    // 拖拽支持
    thumb.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("application/art-element", JSON.stringify(item));
      e.dataTransfer.effectAllowed = "copy";
    });

    artLibGrid.appendChild(thumb);
  });
}

function renderPropPanel() {
  // 如果有正在编辑的画布对象
  const selObj = artState.objects.find(o => o.id === artState.selectedObjectId);
  if (selObj) {
    artPropPanel.innerHTML = `
      <div class="property-field">
        <label>形状</label>
        <div class="badge-line">${selObj.shape === "polygon" ? "多边形" : "折线"}</div>
      </div>
      <div class="property-field">
        <label>顶点</label>
        <div class="badge-line">${selObj.points.length} 个</div>
      </div>
      <div class="property-field">
        <label for="artObjColor">填充色</label>
        <input id="artObjColor" type="color" value="${selObj.color || "#8dd357"}" />
      </div>
      <div class="property-field">
        <label for="artObjStroke">边框色</label>
        <input id="artObjStroke" type="color" value="${selObj.strokeColor || "#ffffff"}" />
      </div>
      <button id="artDelObjBtn" class="danger-btn" style="margin-top:10px;">删除此对象</button>
    `;
    document.getElementById("artObjColor")?.addEventListener("input", (e) => {
      selObj.color = e.target.value;
      renderObjects();
    });
    document.getElementById("artObjStroke")?.addEventListener("input", (e) => {
      selObj.strokeColor = e.target.value;
      renderObjects();
    });
    document.getElementById("artDelObjBtn")?.addEventListener("click", () => {
      artState.objects = artState.objects.filter(o => o.id !== selObj.id);
      artState.selectedObjectId = null;
      pushHistory();
      renderAll();
    });
    return;
  }

  // 如果选中了库中元素
  const selLib = artState.library.find(o => o.id === artState.selectedLibId);
  if (selLib) {
    artPropPanel.innerHTML = `
      <div class="property-field">
        <label for="artLibName">元素名称</label>
        <input id="artLibName" type="text" value="${selLib.name || ""}" />
      </div>
      <div class="property-field">
        <label>形状</label>
        <div class="badge-line">${selLib.shape === "polygon" ? "多边形" : "折线"}</div>
      </div>
      <div class="property-field">
        <label>顶点</label>
        <div class="badge-line">${selLib.points.length} 个</div>
      </div>
      <div class="property-field">
        <label for="artLibColor">填充色</label>
        <input id="artLibColor" type="color" value="${selLib.color || "#8dd357"}" />
      </div>
      <div class="property-field">
        <label for="artLibStroke">边框色</label>
        <input id="artLibStroke" type="color" value="${selLib.strokeColor || "#ffffff"}" />
      </div>
    `;
    document.getElementById("artLibName")?.addEventListener("change", (e) => {
      selLib.name = e.target.value.trim() || selLib.name;
      saveLibrary();
      renderLibrary();
    });
    document.getElementById("artLibColor")?.addEventListener("input", (e) => {
      selLib.color = e.target.value;
      saveLibrary();
      renderLibrary();
    });
    document.getElementById("artLibStroke")?.addEventListener("input", (e) => {
      selLib.strokeColor = e.target.value;
      saveLibrary();
      renderLibrary();
    });
    return;
  }

  artPropPanel.innerHTML = `<div class="art-empty">在画布上绘制或点击元素库中的元素来查看属性。</div>`;
}

function renderAll() {
  renderCanvasMeta();
  buildGrid();
  renderObjects();
  renderOverlay();
  renderLibrary();
  renderPropPanel();
  updateButtons();
}

function updateButtons() {
  shapeButtons.forEach(b => b.classList.toggle("active", b.dataset.shape === artState.activeShape));
  finishArtBtn.disabled = !artState.draft.points.length;
  saveArtBtn.disabled = !artState.objects.length;
  undoArtBtn.disabled = artState.history.length <= 1;
}

// ==================== Drawing ====================

function finalizeDraft() {
  const pts = artState.draft.points;
  const minPts = artState.activeShape === "polygon" ? 3 : 2;
  if (pts.length < minPts) return;

  const obj = {
    id: `art-${artSeed++}`,
    shape: artState.activeShape,
    color: "#8dd357",
    strokeColor: "#ffffff",
    points: deepClone(pts),
  };
  artState.objects.push(obj);
  artState.draft.points = [];
  artState.draft.cursor = null;
  artState.selectedObjectId = obj.id;
  pushHistory();
  renderAll();
}

function saveCurrentAsElement() {
  if (!artState.objects.length) return;

  // 将所有画布对象合成一个元素
  // 如果只有一个就直接用，多个则组合为子路径
  let element;
  if (artState.objects.length === 1) {
    const obj = artState.objects[0];
    element = {
      id: `elem-${artSeed++}`,
      name: `元素 ${artState.library.length + 1}`,
      shape: obj.shape,
      color: obj.color,
      strokeColor: obj.strokeColor,
      points: normalizePoints(deepClone(obj.points)),
    };
    if (obj.subPaths) {
      const bb = computeBBox(obj.points);
      element.subPaths = obj.subPaths.map(sp =>
        sp.map(p => ({ x: Math.round((p.x - bb.x) * 10) / 10, y: Math.round((p.y - bb.y) * 10) / 10 }))
      );
    }
  } else {
    // 多个对象合并为一个复合元素
    const allPoints = artState.objects.flatMap(o => o.points);
    const bb = computeBBox(allPoints);
    const subPaths = artState.objects.map(o =>
      o.points.map(p => ({ x: Math.round((p.x - bb.x) * 10) / 10, y: Math.round((p.y - bb.y) * 10) / 10 }))
    );
    element = {
      id: `elem-${artSeed++}`,
      name: `元素 ${artState.library.length + 1}`,
      shape: artState.objects[0].shape,
      color: artState.objects[0].color,
      strokeColor: artState.objects[0].strokeColor,
      points: subPaths.flat(),
      subPaths,
    };
  }

  artState.library.push(element);
  saveLibrary();

  // 清空画布
  artState.objects = [];
  artState.selectedObjectId = null;
  artState.selectedLibId = element.id;
  pushHistory();
  renderAll();
}

// ==================== Export / Import ====================

function exportLibrary() {
  if (!artState.library.length) return;
  const payload = {
    app: "game-level-topview-editor-art-library",
    version: "1.0.0",
    exportedAt: new Date().toISOString(),
    elements: artState.library,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `art-library-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function importLibrary(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.elements && Array.isArray(data.elements)) {
        // 合并导入（避免重复 id）
        const existingIds = new Set(artState.library.map(i => i.id));
        data.elements.forEach(el => {
          if (existingIds.has(el.id)) {
            el.id = `elem-${artSeed++}`;
          }
          artState.library.push(el);
        });
        saveLibrary();
        renderAll();
      }
    } catch { }
  };
  reader.readAsText(file);
}

// ==================== Events ====================

function attach() {
  shapeButtons.forEach(b => {
    b.addEventListener("click", () => {
      artState.activeShape = b.dataset.shape;
      artState.draft.points = [];
      artState.draft.cursor = null;
      renderAll();
    });
  });

  finishArtBtn.addEventListener("click", finalizeDraft);
  undoArtBtn.addEventListener("click", undo);
  saveArtBtn.addEventListener("click", saveCurrentAsElement);
  exportLibBtn.addEventListener("click", exportLibrary);

  importLibBtn.addEventListener("click", () => importLibInput.click());
  importLibInput.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (f) importLibrary(f);
    importLibInput.value = "";
  });

  deleteArtBtn.addEventListener("click", () => {
    if (!artState.selectedLibId) return;
    artState.library = artState.library.filter(i => i.id !== artState.selectedLibId);
    artState.selectedLibId = null;
    saveLibrary();
    renderAll();
  });

  // 画布绘制 — 按住鼠标左键持续绘制
  artCanvasScroll.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    // 检查是否点击了已有对象
    const target = e.target.closest("[data-id]");
    if (target) return;

    e.preventDefault();
    const pt = getSvgPt(e);
    artState.selectedObjectId = null;
    artState.draft.points = [roundPt(pt)];
    artState.draft.cursor = pt;
    artPointerState = { lastPoint: pt, moved: false };
    renderAll();
  });

  window.addEventListener("pointermove", (e) => {
    if (!artPointerState) return;
    const currentPt = getSvgPt(e);
    const minDist = 6;
    if (dist(currentPt, artPointerState.lastPoint) >= minDist) {
      artState.draft.points.push(roundPt(currentPt));
      artPointerState.lastPoint = currentPt;
      artPointerState.moved = true;
    }
    artState.draft.cursor = currentPt;
    renderOverlay();
  });

  window.addEventListener("pointerup", () => {
    if (!artPointerState) return;
    artPointerState = null;
    // 松开鼠标自动完成绘制
    finalizeDraft();
  });

  window.addEventListener("pointercancel", () => {
    if (!artPointerState) return;
    artPointerState = null;
    finalizeDraft();
  });

  artCanvasScroll.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      artState.draft.points = [];
      artState.draft.cursor = null;
      artState.selectedObjectId = null;
      renderAll();
    }
    if (e.key === "z" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      undo();
    }
    if (e.key === "Delete") {
      if (artState.selectedObjectId) {
        artState.objects = artState.objects.filter(o => o.id !== artState.selectedObjectId);
        artState.selectedObjectId = null;
        pushHistory();
        renderAll();
      }
    }
  });
}

// ==================== Init ====================

function init() {
  loadLibrary();
  pushHistory();
  attach();
  renderAll();
}

init();
