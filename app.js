const SVG_NS = "http://www.w3.org/2000/svg";

const TYPE_META = {
  edit: { name: "编辑", shape: "none" },
  land: { name: "大陆", shape: "polygon", layerId: "land", color: "#8dd357" },
  mountain: { name: "山体", shape: "polygon", layerId: "mountain", color: "#8a6a4c" },
  river: { name: "河流", shape: "polyline", layerId: "water", color: "#2496f2" },
  lake: { name: "湖泊", shape: "polygon", layerId: "water", color: "#42b7ff" },
  route: { name: "路线", shape: "polyline", layerId: "route", color: "#ffae00" },
};

const TRANSFORM_META = {
  move: { name: "移动", hotkey: "W" },
  rotate: { name: "旋转", hotkey: "E" },
  scale: { name: "缩放", hotkey: "R" },
};

const LAYERS = [
  { id: "land", name: "大陆层" },
  { id: "mountain", name: "山体层" },
  { id: "water", name: "水域层" },
  { id: "route", name: "路线层" },
];

const inputs = {
  mapWidth: document.getElementById("mapWidth"),
  mapHeight: document.getElementById("mapHeight"),
  gridSize: document.getElementById("gridSize"),
  gridLineWidth: document.getElementById("gridLineWidth"),
};


const editorSvg = document.getElementById("editorSvg");
const canvasScroll = document.getElementById("canvasScroll");
const refImageLayer = document.getElementById("refImageLayer");
const gridLayer = document.getElementById("gridLayer");
const objectLayer = document.getElementById("objectLayer");
const overlayLayer = document.getElementById("overlayLayer");
const canvasMeta = document.getElementById("canvasMeta");
const statusPill = document.getElementById("statusPill");
const propertyPanel = document.getElementById("propertyPanel");
const layerPanel = document.getElementById("layerPanel");
const undoBtn = document.getElementById("undoBtn");
const exportBtn = document.getElementById("exportBtn");
const importRefBtn = document.getElementById("importRefBtn");
const refImageInput = document.getElementById("refImageInput");
const finishDrawBtn = document.getElementById("finishDrawBtn");
const applySettingsBtn = document.getElementById("applySettingsBtn");
const toolButtons = Array.from(document.querySelectorAll(".tool-btn"));
const transformButtons = Array.from(document.querySelectorAll(".transform-btn"));

// 右键菜单 & 优化面板 DOM
const contextMenu = document.getElementById("contextMenu");
const optimizePanel = document.getElementById("optimizePanel");
const optimizeTolerance = document.getElementById("optimizeTolerance");
const optimizeCurrentCount = document.getElementById("optimizeCurrentCount");
const optimizeTargetCount = document.getElementById("optimizeTargetCount");
const optimizeApplyBtn = document.getElementById("optimizeApplyBtn");
const optimizeCancelBtn = document.getElementById("optimizeCancelBtn");
const closeOptimizeBtn = document.getElementById("closeOptimizeBtn");

let contextMenuTarget = null; // 右键目标对象
let contextMenuPoint = null;  // 右键位置

// 元素库面板 DOM
const artLibPanel = document.getElementById("artLibPanel");
const toggleArtPanelBtn = document.getElementById("toggleArtPanelBtn");
const closeArtPanelBtn = document.getElementById("closeArtPanelBtn");
const mainArtLibGrid = document.getElementById("mainArtLibGrid");
const mainArtLibEmpty = document.getElementById("mainArtLibEmpty");
const mainImportLibBtn = document.getElementById("mainImportLibBtn");
const mainImportLibInput = document.getElementById("mainImportLibInput");
const ART_STORAGE_KEY = "art-library-elements";

let objectSeed = 1;
let pointerState = null;
let suppressNextCanvasClick = false;

const state = {
  config: {
    mapWidth: 1500,
    mapHeight: 1500,
    gridSize: 75,
    pixelsPerUnit: 0.56,
    gridLineWidth: 1.2,
  },
  activeTool: "edit",
  transformMode: "move",
  selectedObjectIds: [],
  selectedPointKeys: [],
  draft: {
    points: [],
    cursor: null,
  },
  draftDefaults: {
    height: 120,
  },
  modifiers: {
    shift: false,
    alt: false,
    q: false,
  },
  marquee: null,
  view: {
    zoom: 1,
  },
  layers: Object.fromEntries(LAYERS.map((layer, index) => [layer.id, { ...layer, visible: true, order: index }])),
  refImage: {
    dataUrl: null,
    opacity: 0.3,
  },
  objects: [],
  history: [],
};

function createSvgElement(tag, attrs = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      element.setAttribute(key, String(value));
    }
  });
  return element;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function deepClone(data) {
  return JSON.parse(JSON.stringify(data));
}

function rgba(hex, alpha) {
  const pure = hex.replace("#", "");
  const fullHex = pure.length === 3 ? pure.split("").map((char) => char + char).join("") : pure;
  const intValue = Number.parseInt(fullHex, 16);
  const r = (intValue >> 16) & 255;
  const g = (intValue >> 8) & 255;
  const b = intValue & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function shiftColor(hex, amount) {
  const pure = hex.replace("#", "");
  const fullHex = pure.length === 3 ? pure.split("").map((char) => char + char).join("") : pure;
  const intValue = Number.parseInt(fullHex, 16);
  const adjust = (channel) => clamp(Math.round(channel + amount), 0, 255);
  const r = adjust((intValue >> 16) & 255);
  const g = adjust((intValue >> 8) & 255);
  const b = adjust(intValue & 255);
  return {
    r,
    g,
    b,
    css: `rgb(${r}, ${g}, ${b})`,
  };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getGridMetrics(config = state.config) {
  const mapWidth = Math.max(100, Number(config.mapWidth) || 1500);
  const mapHeight = Math.max(100, Number(config.mapHeight) || 1500);
  const gridSize = clamp(Number(config.gridSize) || 75, 10, Math.max(mapWidth, mapHeight));
  const pixelsPerUnit = clamp(Number(config.pixelsPerUnit) || 0.56, 0.1, 4);
  const cols = Math.max(1, Math.ceil(mapWidth / gridSize));
  const rows = Math.max(1, Math.ceil(mapHeight / gridSize));

  return { mapWidth, mapHeight, gridSize, pixelsPerUnit, cols, rows };
}

function getCanvasPixelSize(config = state.config) {
  const metrics = getGridMetrics(config);
  return {
    width: Math.round(metrics.mapWidth * metrics.pixelsPerUnit),
    height: Math.round(metrics.mapHeight * metrics.pixelsPerUnit),
  };
}

function clampPoint(point) {
  const { width, height } = getCanvasPixelSize();
  return {
    x: clamp(Number(point.x) || 0, 0, width),
    y: clamp(Number(point.y) || 0, 0, height),
  };
}

function roundPoint(point) {
  return {
    x: Number(point.x.toFixed(2)),
    y: Number(point.y.toFixed(2)),
  };
}

function getSvgPoint(event) {
  const ctm = editorSvg.getScreenCTM();
  if (!ctm) {
    return { x: 0, y: 0 };
  }

  const svgPoint = editorSvg.createSVGPoint();
  svgPoint.x = event.clientX;
  svgPoint.y = event.clientY;
  const point = svgPoint.matrixTransform(ctm.inverse());
  return clampPoint(point);
}

function pointDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getRectFromPoints(a, b) {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    right: Math.max(a.x, b.x),
    bottom: Math.max(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

function rectContainsPoint(rect, point) {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}

function computeBoundingBox(points) {
  if (!points.length) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }

  let minX = points[0].x;
  let maxX = points[0].x;
  let minY = points[0].y;
  let maxY = points[0].y;

  points.forEach((point) => {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  });

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function bboxIntersectsRect(bbox, rect) {
  return !(bbox.maxX < rect.left || bbox.minX > rect.right || bbox.maxY < rect.top || bbox.minY > rect.bottom);
}

function computeCenter(points) {
  if (!points.length) {
    return { x: 0, y: 0 };
  }

  const total = points.reduce(
    (accumulator, point) => {
      accumulator.x += point.x;
      accumulator.y += point.y;
      return accumulator;
    },
    { x: 0, y: 0 }
  );

  return {
    x: total.x / points.length,
    y: total.y / points.length,
  };
}

function rotatePoint(point, center, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return roundPoint(
    clampPoint({
      x: center.x + dx * cos - dy * sin,
      y: center.y + dx * sin + dy * cos,
    })
  );
}

function scalePoint(point, center, scale) {
  return roundPoint(
    clampPoint({
      x: center.x + (point.x - center.x) * scale,
      y: center.y + (point.y - center.y) * scale,
    })
  );
}

function pointsToAttribute(points) {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
}

function projectPointToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;

  if (!lengthSquared) {
    return { distance: pointDistance(point, start), projection: start, t: 0 };
  }

  const rawT = ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared;
  const t = clamp(rawT, 0, 1);
  const projection = {
    x: start.x + dx * t,
    y: start.y + dy * t,
  };

  return {
    distance: pointDistance(point, projection),
    projection,
    t,
  };
}

function makeObjectName(type) {
  const index = state.objects.filter((item) => item.type === type).length + 1;
  return `${TYPE_META[type].name} ${index}`;
}

function makePointKey(objectId, pointIndex) {
  return `${objectId}:${pointIndex}`;
}

function parsePointKey(key) {
  const dividerIndex = key.lastIndexOf(":");
  if (dividerIndex <= 0) {
    return null;
  }

  return {
    objectId: key.slice(0, dividerIndex),
    pointIndex: Number(key.slice(dividerIndex + 1)),
  };
}

function getObjectById(id) {
  return state.objects.find((item) => item.id === id) || null;
}

function getSelectedObjects() {
  return state.selectedObjectIds.map((id) => getObjectById(id)).filter(Boolean);
}

function isSelected(id) {
  return state.selectedObjectIds.includes(id);
}

function isPointSelected(key) {
  return state.selectedPointKeys.includes(key);
}

function setSelectedIds(ids) {
  const next = Array.from(new Set(ids.filter((id) => getObjectById(id))));
  state.selectedObjectIds = next;
  state.selectedPointKeys = state.selectedPointKeys.filter((key) => {
    const parsed = parsePointKey(key);
    if (!parsed || !next.includes(parsed.objectId)) {
      return false;
    }
    const object = getObjectById(parsed.objectId);
    return object && parsed.pointIndex >= 0 && parsed.pointIndex < object.points.length;
  });
}

function setSelectedPointKeys(keys) {
  const validKeys = [];
  const objectIds = new Set(state.selectedObjectIds);

  keys.forEach((key) => {
    const parsed = parsePointKey(key);
    if (!parsed) {
      return;
    }
    const object = getObjectById(parsed.objectId);
    if (!object || parsed.pointIndex < 0 || parsed.pointIndex >= object.points.length) {
      return;
    }
    const normalizedKey = makePointKey(parsed.objectId, parsed.pointIndex);
    validKeys.push(normalizedKey);
    objectIds.add(parsed.objectId);
  });

  state.selectedObjectIds = Array.from(objectIds).filter((id) => getObjectById(id));
  state.selectedPointKeys = Array.from(new Set(validKeys));
}

function clearPointSelection() {
  state.selectedPointKeys = [];
}

function clearSelection() {
  state.selectedObjectIds = [];
  clearPointSelection();
}

function snapshotState() {
  return deepClone({
    config: state.config,
    activeTool: state.activeTool,
    transformMode: state.transformMode,
    view: state.view,
    layers: state.layers,
    objects: state.objects,
    draftDefaults: state.draftDefaults,
    selectedObjectIds: state.selectedObjectIds,
    selectedPointKeys: state.selectedPointKeys,
    objectSeed,
  });
}

function pushHistory() {
  const snapshot = snapshotState();
  const serialized = JSON.stringify(snapshot);
  const previous = state.history.length ? JSON.stringify(state.history[state.history.length - 1]) : "";

  if (serialized !== previous) {
    state.history.push(snapshot);
  }

  if (state.history.length > 80) {
    state.history.shift();
  }

  undoBtn.disabled = state.history.length <= 1;
}

function restoreSnapshot(snapshot) {
  state.config = deepClone(snapshot.config);
  state.activeTool = snapshot.activeTool || "edit";
  state.transformMode = snapshot.transformMode || "move";
  state.view = deepClone(snapshot.view || { zoom: 1 });
  state.layers = deepClone(snapshot.layers);
  state.objects = deepClone(snapshot.objects);
  state.draftDefaults = deepClone(snapshot.draftDefaults);
  setSelectedIds(snapshot.selectedObjectIds || []);
  setSelectedPointKeys(snapshot.selectedPointKeys || []);
  objectSeed = snapshot.objectSeed;
  state.draft.points = [];
  state.draft.cursor = null;
  state.marquee = null;
  pointerState = null;
  syncInputsFromState();
  renderAll();
}


function syncInputsFromState() {
  const metrics = getGridMetrics(state.config);
  inputs.mapWidth.value = metrics.mapWidth;
  inputs.mapHeight.value = metrics.mapHeight;
  inputs.gridSize.value = metrics.gridSize;
  inputs.gridLineWidth.value = state.config.gridLineWidth;
}


function getLayerName(layerId) {
  return state.layers[layerId]?.name || layerId;
}

function getSelectionSummary() {
  if (state.draft.points.length && state.activeTool !== "edit") {
    return `正在绘制：${TYPE_META[state.activeTool].name}（${state.draft.points.length} 个点）`;
  }

  if (pointerState?.type === "pan-canvas") {
    return "正在平移画布";
  }

  if (state.modifiers.alt && state.activeTool === "edit") {
    return `编辑模式 · ${TRANSFORM_META[state.transformMode].name} · Alt 锁定点编辑`;
  }

  if (state.activeTool === "edit") {
    if (state.selectedPointKeys.length > 1) {
      return `编辑模式 · 已选 ${state.selectedPointKeys.length} 个点 · ${TRANSFORM_META[state.transformMode].name}`;
    }

    if (state.selectedPointKeys.length === 1) {
      return `编辑模式 · 已选 1 个点 · ${TRANSFORM_META[state.transformMode].name}`;
    }

    if (state.selectedObjectIds.length > 1) {
      return `编辑模式 · 已选 ${state.selectedObjectIds.length} 个对象 · ${TRANSFORM_META[state.transformMode].name}`;
    }

    if (state.selectedObjectIds.length === 1) {
      const selected = getSelectedObjects()[0];
      return selected ? `编辑模式 · ${selected.name} · ${TRANSFORM_META[state.transformMode].name}` : "当前工具：编辑";
    }

    return `编辑模式 · ${TRANSFORM_META[state.transformMode].name}`;
  }

  return `当前工具：${TYPE_META[state.activeTool].name}`;
}

function setStatus(message, temporary = false) {
  statusPill.textContent = message;

  if (temporary) {
    clearTimeout(setStatus.timer);
    setStatus.timer = setTimeout(() => {
      statusPill.textContent = getSelectionSummary();
    }, 1800);
  }
}

function getShapeStyle(object) {
  const heightValue = Math.max(Number(object.height) || 0, 0);
  const emphasis = clamp(heightValue / 240, 0, 0.9);
  const dark42 = shiftColor(object.color, -42).css;
  const dark44 = shiftColor(object.color, -44).css;
  const dark70 = shiftColor(object.color, -70).css;
  const mountainShade = shiftColor(object.color, -45 - emphasis * 24);

  if (object.type === "land") {
    return {
      fill: rgba(object.color, 0.9),
      stroke: dark42,
      strokeWidth: 2 + emphasis,
      dasharray: "",
    };
  }

  if (object.type === "mountain") {
    return {
      fill: `rgba(${mountainShade.r}, ${mountainShade.g}, ${mountainShade.b}, 0.94)`,
      stroke: dark70,
      strokeWidth: 2.2 + emphasis,
      dasharray: "",
    };
  }

  if (object.type === "lake") {
    return {
      fill: rgba(object.color, 0.72),
      stroke: dark44,
      strokeWidth: 2 + emphasis * 0.8,
      dasharray: "",
    };
  }

  if (object.type === "river") {
    return {
      fill: "none",
      stroke: object.color,
      strokeWidth: 3 + heightValue / 120,
      dasharray: "",
    };
  }

  return {
    fill: "none",
    stroke: object.color,
    strokeWidth: 2.6 + heightValue / 160,
    dasharray: "10 8",
  };
}

function renderCanvasMeta() {
  const { width, height } = getCanvasPixelSize();
  const metrics = getGridMetrics(state.config);
  const zoomPercent = Math.round(state.view.zoom * 100);
  editorSvg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  editorSvg.setAttribute("width", width);
  editorSvg.setAttribute("height", height);
  editorSvg.style.width = `${Math.round(width * state.view.zoom)}px`;
  editorSvg.style.height = `${Math.round(height * state.view.zoom)}px`;
  canvasMeta.textContent = `${metrics.mapWidth} × ${metrics.mapHeight} 地图单位 · 格子大小 ${metrics.gridSize} · 视图缩放 ${zoomPercent}%`;
}

function renderRefImage() {
  refImageLayer.innerHTML = "";
  const { width, height } = getCanvasPixelSize();

  // 最底层始终是黑灰色背景
  refImageLayer.appendChild(
    createSvgElement("rect", {
      x: 0,
      y: 0,
      width,
      height,
      fill: "#2a2a2e",
      rx: 18,
      ry: 18,
    })
  );

  if (!state.refImage.dataUrl) {
    return;
  }

  // 有参考图时，在底色上面叠加参考图
  const image = createSvgElement("image", {
    x: 0,
    y: 0,
    width,
    height,
    opacity: state.refImage.opacity,
    preserveAspectRatio: "xMidYMid meet",
    "pointer-events": "none",
  });
  // 同时设置 href 和 xlink:href 以确保所有浏览器兼容
  image.setAttribute("href", state.refImage.dataUrl);
  image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", state.refImage.dataUrl);
  refImageLayer.appendChild(image);
}

function buildGrid() {
  gridLayer.innerHTML = "";
  const { width, height } = getCanvasPixelSize();
  const metrics = getGridMetrics(state.config);
  const { cols, rows, mapWidth, mapHeight, gridSize, pixelsPerUnit } = metrics;
  const gridLineWidth = state.config.gridLineWidth;
  const cellPx = gridSize * pixelsPerUnit;

  const labelStepX = cols > 40 ? 5 : cols > 24 ? 2 : 1;
  const labelStepY = rows > 40 ? 5 : rows > 24 ? 2 : 1;

  // 网格层只画线条，不画任何背景矩形，以免遮挡底层的参考图
  for (let col = 0; col <= cols; col += 1) {
    const x = col * cellPx;
    const major = col % 5 === 0;
    gridLayer.appendChild(
      createSvgElement("line", {
        x1: x,
        y1: 0,
        x2: x,
        y2: height,
        stroke: major ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.15)",
        "stroke-width": major ? gridLineWidth * 1.35 : gridLineWidth,
      })
    );

    if (col < cols && col % labelStepX === 0) {
      const text = createSvgElement("text", {
        x: x + cellPx / 2,
        y: 22,
        fill: "rgba(255,255,255,0.6)",
        "text-anchor": "middle",
        "font-size": 10,
        "font-weight": 700,
      });
      text.textContent = Math.min(col * gridSize, mapWidth).toFixed(0);
      gridLayer.appendChild(text);
    }
  }

  for (let row = 0; row <= rows; row += 1) {
    const y = row * cellPx;
    const major = row % 5 === 0;
    gridLayer.appendChild(
      createSvgElement("line", {
        x1: 0,
        y1: y,
        x2: width,
        y2: y,
        stroke: major ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.15)",
        "stroke-width": major ? gridLineWidth * 1.35 : gridLineWidth,
      })
    );

    if (row < rows && row % labelStepY === 0) {
      const text = createSvgElement("text", {
        x: 10,
        y: y + 16,
        fill: "rgba(255,255,255,0.6)",
        "font-size": 10,
        "font-weight": 700,
      });
      text.textContent = Math.min(row * gridSize, mapHeight).toFixed(0);
      gridLayer.appendChild(text);
    }
  }

  gridLayer.appendChild(
    createSvgElement("rect", {
      x: 1.5,
      y: 1.5,
      width: Math.max(width - 3, 0),
      height: Math.max(height - 3, 0),
      fill: "none",
      stroke: "rgba(255,255,255,0.25)",
      "stroke-width": 3,
      rx: 18,
      ry: 18,
    })
  );
}

function enterEditMode(targetIds = state.selectedObjectIds, statusMessage) {
  state.activeTool = "edit";
  state.draft.points = [];
  state.draft.cursor = null;
  setSelectedIds(targetIds);
  clearPointSelection();
  renderAll();
  if (statusMessage) {
    setStatus(statusMessage, true);
  }
}

function applySelectionFromClick(id, additive) {
  if (!id) {
    return;
  }

  if (additive) {
    if (isSelected(id)) {
      setSelectedIds(state.selectedObjectIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...state.selectedObjectIds, id]);
    }
  } else {
    setSelectedIds([id]);
  }
}

function renderObjects() {
  objectLayer.innerHTML = "";
  const singleSelectedId = state.selectedObjectIds.length === 1 ? state.selectedObjectIds[0] : null;

  LAYERS.forEach((layer) => {
    const layerState = state.layers[layer.id];
    const group = createSvgElement("g", { "data-layer": layer.id });

    if (!layerState.visible) {
      group.setAttribute("display", "none");
    }

    state.objects
      .filter((object) => object.layerId === layer.id)
      .forEach((object) => {
        const style = getShapeStyle(object);
        const selected = isSelected(object.id);
        const shapeGroup = createSvgElement("g", { "data-object-id": object.id });

        // 有 subPaths 的对象使用 <path> 渲染多子路径（compound path），避免连接线
        let element;
        if (object.subPaths && object.subPaths.length) {
          const isClosed = TYPE_META[object.type].shape === "polygon";
          element = createSvgElement("path", {
            d: subPathsToPathD(object.subPaths, isClosed),
            fill: style.fill,
            stroke: style.stroke,
            "stroke-width": selected ? style.strokeWidth + 0.8 : style.strokeWidth,
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
            "vector-effect": "non-scaling-stroke",
            "fill-rule": "evenodd",
            opacity: selected ? 1 : 0.98,
          });
        } else {
          element = createSvgElement(TYPE_META[object.type].shape, {
            points: pointsToAttribute(object.points),
            fill: style.fill,
            stroke: style.stroke,
            "stroke-width": selected ? style.strokeWidth + 0.8 : style.strokeWidth,
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
            "vector-effect": "non-scaling-stroke",
            opacity: selected ? 1 : 0.98,
          });
        }

        if (style.dasharray) {
          element.setAttribute("stroke-dasharray", style.dasharray);
        }

        if (selected) {
          element.style.filter = "drop-shadow(0 0 8px rgba(37,99,235,0.32))";
        }

        element.style.cursor = state.activeTool === "edit" ? (state.modifiers.q ? "crosshair" : "pointer") : "crosshair";

        element.addEventListener("click", (event) => {
          event.stopPropagation();
        });

        element.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) {
            return;
          }

          if (state.modifiers.q) {
            return;
          }

          event.stopPropagation();

          if (state.activeTool !== "edit") {
            return;
          }

          const additive = event.shiftKey || state.modifiers.shift;
          if (additive) {
            applySelectionFromClick(object.id, true);
            clearPointSelection();
            renderAll();
            setStatus(getSelectionSummary(), true);
            return;
          }

          if (!isSelected(object.id) || state.selectedObjectIds.length !== 1) {
            setSelectedIds([object.id]);
            clearPointSelection();
            renderAll();
          }

          startObjectTransform(event);
        });

        element.addEventListener("dblclick", (event) => {
          event.preventDefault();
          event.stopPropagation();
          enterEditMode([object.id], `已进入编辑模式：${object.name}`);
        });

        element.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          event.stopPropagation();

          if (state.activeTool !== "edit") {
            setStatus("请先双击对象进入编辑模式，再右键使用菜单", true);
            return;
          }

          if (!isSelected(object.id)) {
            setSelectedIds([object.id]);
            clearPointSelection();
            renderAll();
          }

          // 显示自定义右键菜单
          const canvasRect = canvasScroll.closest(".canvas-panel").getBoundingClientRect();
          const menuX = event.clientX - canvasRect.left;
          const menuY = event.clientY - canvasRect.top;
          showContextMenu(menuX, menuY, object.id, getSvgPoint(event));
        });

        shapeGroup.appendChild(element);

        if (singleSelectedId === object.id && layerState.visible) {
          const center = computeCenter(object.points);
          const badgeText = `${object.name} · 高度 ${object.height}`;
          const badgeWidth = Math.max(120, badgeText.length * 9.4);
          const labelGroup = createSvgElement("g", { "pointer-events": "none" });
          labelGroup.appendChild(
            createSvgElement("rect", {
              x: center.x - badgeWidth / 2,
              y: center.y - 36,
              width: badgeWidth,
              height: 24,
              rx: 12,
              ry: 12,
              fill: "rgba(15,23,42,0.72)",
            })
          );
          const labelText = createSvgElement("text", {
            x: center.x,
            y: center.y - 20,
            fill: "white",
            "text-anchor": "middle",
            "font-size": 12,
            "font-weight": 700,
          });
          labelText.textContent = badgeText;
          labelGroup.appendChild(labelText);
          shapeGroup.appendChild(labelGroup);
        }

        group.appendChild(shapeGroup);
      });

    objectLayer.appendChild(group);
  });
}

function renderDraftOverlay() {
  if (!state.draft.points.length || state.activeTool === "edit") {
    return;
  }

  const toolMeta = TYPE_META[state.activeTool];
  const previewPoints = state.draft.cursor ? [...state.draft.points, state.draft.cursor] : state.draft.points;
  const isPolygon = toolMeta.shape === "polygon";
  overlayLayer.appendChild(
    createSvgElement(isPolygon && previewPoints.length > 2 ? "polygon" : "polyline", {
      points: pointsToAttribute(previewPoints),
      fill: isPolygon && previewPoints.length > 2 ? rgba(toolMeta.color, 0.22) : "none",
      stroke: toolMeta.color,
      "stroke-width": 2.2,
      "stroke-dasharray": "8 6",
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      opacity: 0.95,
    })
  );

  state.draft.points.forEach((point, index) => {
    overlayLayer.appendChild(
      createSvgElement("circle", {
        cx: point.x,
        cy: point.y,
        r: 4.8,
        fill: "white",
        stroke: toolMeta.color,
        "stroke-width": 2,
      })
    );

    const label = createSvgElement("text", {
      x: point.x + 8,
      y: point.y - 8,
      fill: shiftColor(toolMeta.color, -38).css,
      "font-size": 11,
      "font-weight": 700,
    });
    label.textContent = index + 1;
    overlayLayer.appendChild(label);
  });
}

function renderSelectionFrame(selectedObjects) {
  if (!selectedObjects.length) {
    return;
  }

  const allPoints = selectedObjects.flatMap((object) => object.points);
  const bbox = computeBoundingBox(allPoints);
  const center = computeCenter(allPoints);
  const label = `编辑 · ${TRANSFORM_META[state.transformMode].hotkey} ${TRANSFORM_META[state.transformMode].name}`;

  overlayLayer.appendChild(
    createSvgElement("rect", {
      x: bbox.minX - 10,
      y: bbox.minY - 10,
      width: bbox.width + 20,
      height: bbox.height + 20,
      rx: 12,
      ry: 12,
      fill: "none",
      stroke: "rgba(37,99,235,0.72)",
      "stroke-width": 1.8,
      "stroke-dasharray": "8 6",
      "pointer-events": "none",
    })
  );

  overlayLayer.appendChild(
    createSvgElement("circle", {
      cx: center.x,
      cy: center.y,
      r: 5,
      fill: "#2563eb",
      stroke: "white",
      "stroke-width": 2,
      "pointer-events": "none",
    })
  );

  const badgeWidth = Math.max(118, label.length * 8.4);
  overlayLayer.appendChild(
    createSvgElement("rect", {
      x: center.x - badgeWidth / 2,
      y: bbox.minY - 44,
      width: badgeWidth,
      height: 24,
      rx: 12,
      ry: 12,
      fill: "rgba(37,99,235,0.86)",
      "pointer-events": "none",
    })
  );

  const labelText = createSvgElement("text", {
    x: center.x,
    y: bbox.minY - 28,
    fill: "white",
    "text-anchor": "middle",
    "font-size": 12,
    "font-weight": 700,
    "pointer-events": "none",
  });
  labelText.textContent = label;
  overlayLayer.appendChild(labelText);
}

function renderPointHandles(selectedObjects) {
  if (state.activeTool !== "edit" || state.modifiers.alt || !selectedObjects.length) {
    return;
  }

  selectedObjects.forEach((object) => {
    if (!state.layers[object.layerId]?.visible) {
      return;
    }

    object.points.forEach((point, pointIndex) => {
      const key = makePointKey(object.id, pointIndex);
      const selected = isPointSelected(key);
      const handle = createSvgElement("circle", {
        cx: point.x,
        cy: point.y,
        r: selected ? 6.6 : 5.6,
        fill: selected ? "#ef4444" : "white",
        stroke: selected ? "#991b1b" : "#2563eb",
        "stroke-width": 2.2,
        class: `handle-point${selected ? " selected" : ""}`,
      });

      handle.addEventListener("click", (event) => {
        event.stopPropagation();
      });

      handle.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) {
          return;
        }

        if (state.modifiers.q) {
          return;
        }

        event.stopPropagation();

        if (state.modifiers.alt || event.altKey) {
          setStatus("按住 Alt 时已禁止顶点编辑", true);
          return;
        }

        const additive = event.shiftKey || state.modifiers.shift;
        if (additive) {
          if (!isPointSelected(key)) {
            setSelectedPointKeys([...state.selectedPointKeys, key]);
          }
        } else {
          setSelectedIds([object.id]);
          setSelectedPointKeys([key]);
        }

        renderAll();
        startPointMove(event);
      });

      overlayLayer.appendChild(handle);
    });
  });
}

function renderMarquee() {
  if (!state.marquee) {
    return;
  }

  const rect = getRectFromPoints(state.marquee.start, state.marquee.current);
  overlayLayer.appendChild(
    createSvgElement("rect", {
      x: rect.left,
      y: rect.top,
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
      fill: "rgba(37,99,235,0.12)",
      stroke: state.marquee.mode === "points" ? "rgba(239,68,68,0.85)" : "rgba(37,99,235,0.85)",
      "stroke-width": 1.8,
      "stroke-dasharray": "8 6",
      "pointer-events": "none",
    })
  );
}

function renderOverlay() {
  overlayLayer.innerHTML = "";
  renderDraftOverlay();

  if (state.activeTool === "edit") {
    const selectedObjects = getSelectedObjects().filter((object) => state.layers[object.layerId]?.visible);
    renderSelectionFrame(selectedObjects);
    renderPointHandles(selectedObjects);
  }

  renderMarquee();
}

function getSelectedTypeSummary(objects) {
  const names = Array.from(new Set(objects.map((item) => TYPE_META[item.type].name)));
  return names.join("、");
}

function renderPropertyPanel() {
  const selectedObjects = getSelectedObjects();
  const selectedPointCount = state.selectedPointKeys.length;
  const transformMeta = TRANSFORM_META[state.transformMode];

  if (!selectedObjects.length) {
    propertyPanel.innerHTML = `
      <div class="property-empty">
        <strong>当前没有选中对象。</strong><br />
        当前工具：<strong>${TYPE_META[state.activeTool].name}</strong><br />
        编辑模式当前变换：<strong>${transformMeta.hotkey} ${transformMeta.name}</strong><br />
        新对象默认高度：<strong>${state.draftDefaults.height}</strong>
      </div>
      <div class="property-field" style="margin-top: 14px;">
        <label for="defaultHeightInput">新对象默认高度</label>
        <input id="defaultHeightInput" type="number" min="0" step="1" value="${state.draftDefaults.height}" />
      </div>
      <div class="badge-line">提示：Alt + 鼠标中键平移画布；Q 框选对象或点。</div>
      <div class="badge-line" style="margin-top: 10px;">提示：按住 Alt 时绝对不会编辑顶点。</div>
      <div class="badge-line" style="margin-top: 10px;">提示：Alt + E 合并多选的同类型对象。</div>
      <div class="badge-line" style="margin-top: 10px;">提示：选择绘制工具后，按住鼠标左键拖拽持续绘制。</div>
      ${state.refImage.dataUrl ? `
      <div style="margin-top: 14px; border-top: 1px solid rgba(0,0,0,0.08); padding-top: 12px;">
        <div class="property-field">
          <label for="refOpacityInput">参考图透明度</label>
          <input id="refOpacityInput" type="range" min="0" max="1" step="0.05" value="${state.refImage.opacity}" style="width: 100%;" />
          <div class="badge-line" style="margin-top: 4px;">${Math.round(state.refImage.opacity * 100)}%</div>
        </div>
        <button id="removeRefBtn" class="ghost-btn" style="margin-top: 8px; color: #ef4444;">移除参考图</button>
      </div>
      ` : ""}
    `;

    document.getElementById("defaultHeightInput")?.addEventListener("change", (event) => {
      state.draftDefaults.height = Math.max(0, Number(event.target.value) || 0);
      renderPropertyPanel();
    });

    document.getElementById("refOpacityInput")?.addEventListener("input", (event) => {
      state.refImage.opacity = Number(event.target.value);
      renderRefImage();
      // 更新百分比显示
      const badge = event.target.parentElement?.querySelector(".badge-line");
      if (badge) {
        badge.textContent = `${Math.round(state.refImage.opacity * 100)}%`;
      }
    });

    document.getElementById("removeRefBtn")?.addEventListener("click", () => {
      state.refImage.dataUrl = null;
      state.refImage.opacity = 0.3;
      renderRefImage();
      renderPropertyPanel();
      setStatus("已移除参考图", true);
    });

    return;
  }

  if (selectedObjects.length > 1) {
    const previewColor = selectedObjects[0].color;
    const previewHeight = selectedObjects[0].height;
    propertyPanel.innerHTML = `
      <div class="property-empty">
        <strong>当前已选中 ${selectedObjects.length} 个对象。</strong><br />
        类型：<strong>${getSelectedTypeSummary(selectedObjects)}</strong><br />
        当前变换模式：<strong>${transformMeta.hotkey} ${transformMeta.name}</strong><br />
        ${selectedPointCount ? `当前还选中了 <strong>${selectedPointCount}</strong> 个点。<br />` : ""}
        可批量调整颜色和高度，或直接拖拽执行移动 / 旋转 / 缩放。
      </div>
      <div class="property-grid" style="margin-top: 14px;">
        <div class="property-field">
          <label for="bulkHeightInput">批量高度</label>
          <input id="bulkHeightInput" type="number" min="0" step="1" value="${previewHeight}" />
        </div>
        <div class="property-field">
          <label for="bulkColorInput">批量颜色</label>
          <input id="bulkColorInput" type="color" value="${previewColor}" />
        </div>
      </div>
      <button id="mergeSelectionBtn" class="ghost-btn" ${selectedObjects.every((o) => o.type === selectedObjects[0].type) ? "" : "disabled"}>合并选中对象 (Alt+E)</button>
      <button id="deleteSelectionBtn" class="danger-btn">删除选中对象</button>
    `;

    document.getElementById("bulkHeightInput")?.addEventListener("change", (event) => {
      const nextValue = Math.max(0, Number(event.target.value) || 0);
      selectedObjects.forEach((object) => {
        object.height = nextValue;
      });
      pushHistory();
      renderAll();
      setStatus(`已批量更新 ${selectedObjects.length} 个对象的高度`, true);
    });

    document.getElementById("bulkColorInput")?.addEventListener("input", (event) => {
      selectedObjects.forEach((object) => {
        object.color = event.target.value;
      });
      renderObjects();
      renderOverlay();
    });

    document.getElementById("bulkColorInput")?.addEventListener("change", () => {
      pushHistory();
      renderAll();
      setStatus(`已批量更新 ${selectedObjects.length} 个对象的颜色`, true);
    });

    document.getElementById("mergeSelectionBtn")?.addEventListener("click", mergeSelectedObjects);
    document.getElementById("deleteSelectionBtn")?.addEventListener("click", deleteSelectedObjects);
    return;
  }

  const selected = selectedObjects[0];
  propertyPanel.innerHTML = `
    <div class="property-field">
      <label for="propName">对象名称</label>
      <input id="propName" type="text" value="${escapeHtml(selected.name)}" />
    </div>
    <div class="property-grid">
      <div class="property-field">
        <label>类型</label>
        <div class="badge-line">${TYPE_META[selected.type].name}</div>
      </div>
      <div class="property-field">
        <label>所在图层</label>
        <div class="badge-line">${getLayerName(selected.layerId)}</div>
      </div>
    </div>
    <div class="property-grid">
      <div class="property-field">
        <label for="propHeight">高度</label>
        <input id="propHeight" type="number" min="0" step="1" value="${selected.height}" />
      </div>
      <div class="property-field">
        <label for="propColor">颜色</label>
        <input id="propColor" type="color" value="${selected.color}" />
      </div>
    </div>
    <div class="property-grid">
      <div class="property-field">
        <label>顶点数量</label>
        <div class="badge-line">${selected.points.length} 个</div>
      </div>
      <div class="property-field">
        <label>当前变换</label>
        <div class="badge-line">${transformMeta.hotkey} ${transformMeta.name}</div>
      </div>
    </div>
    <div class="property-grid">
      <div class="property-field">
        <label>对象编号</label>
        <div class="badge-line">${selected.id}</div>
      </div>
      <div class="property-field">
        <label>当前选中点</label>
        <div class="badge-line">${selectedPointCount} 个</div>
      </div>
    </div>
    <button id="deletePointBtn" class="ghost-btn" ${selectedPointCount ? "" : "disabled"}>删除选中点</button>
    <button id="deleteObjectBtn" class="danger-btn" style="margin-top: 10px;">删除选中对象</button>
  `;

  document.getElementById("propName")?.addEventListener("change", (event) => {
    selected.name = event.target.value.trim() || selected.name;
    pushHistory();
    renderAll();
  });

  document.getElementById("propHeight")?.addEventListener("change", (event) => {
    selected.height = Math.max(0, Number(event.target.value) || 0);
    pushHistory();
    renderAll();
  });

  document.getElementById("propColor")?.addEventListener("input", (event) => {
    selected.color = event.target.value;
    renderObjects();
    renderOverlay();
  });

  document.getElementById("propColor")?.addEventListener("change", () => {
    pushHistory();
    renderAll();
  });

  document.getElementById("deletePointBtn")?.addEventListener("click", deleteSelectedPoints);
  document.getElementById("deleteObjectBtn")?.addEventListener("click", deleteSelectedObjects);
}

function renderLayerPanel() {
  layerPanel.innerHTML = "";

  LAYERS.forEach((layer) => {
    const layerState = state.layers[layer.id];
    const objects = state.objects.filter((object) => object.layerId === layer.id);
    const wrapper = document.createElement("div");
    wrapper.className = "layer-card";

    const row = document.createElement("div");
    row.className = "layer-row";

    const title = document.createElement("label");
    title.className = "layer-title";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = layerState.visible;
    checkbox.addEventListener("change", (event) => {
      layerState.visible = event.target.checked;
      pushHistory();
      renderAll();
    });

    const titleText = document.createElement("span");
    titleText.textContent = layerState.name;
    title.append(checkbox, titleText);

    const count = document.createElement("span");
    count.className = "layer-count";
    count.textContent = `${objects.length} 个对象`;

    row.append(title, count);
    wrapper.appendChild(row);

    const list = document.createElement("div");
    list.className = "object-list";

    if (!objects.length) {
      const empty = document.createElement("div");
      empty.className = "empty-text";
      empty.textContent = "当前图层还没有对象。";
      list.appendChild(empty);
    }

    objects.forEach((object) => {
      const item = document.createElement("button");
      item.className = `object-item${isSelected(object.id) ? " active" : ""}`;
      item.type = "button";
      item.textContent = object.name;

      const meta = document.createElement("small");
      meta.textContent = `${TYPE_META[object.type].name} · 高度 ${object.height}`;
      item.appendChild(meta);

      item.addEventListener("click", (event) => {
        const additive = event.shiftKey || state.modifiers.shift;
        state.activeTool = "edit";
        applySelectionFromClick(object.id, additive);
        clearPointSelection();
        renderAll();
        setStatus(additive ? getSelectionSummary() : `已进入编辑模式：${object.name}`, true);
      });

      list.appendChild(item);
    });

    wrapper.appendChild(list);
    layerPanel.appendChild(wrapper);
  });
}

function renderPanels() {
  renderPropertyPanel();
  renderLayerPanel();
}

function updateToolButtons() {
  toolButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.tool === state.activeTool);
  });

  transformButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.transform === state.transformMode);
  });

  finishDrawBtn.disabled = state.activeTool === "edit" || !state.draft.points.length;
  setStatus(getSelectionSummary());
}

function renderAll() {
  syncInputsFromState();
  renderCanvasMeta();
  renderRefImage();
  buildGrid();
  renderObjects();
  renderOverlay();
  renderPanels();
  updateToolButtons();
  undoBtn.disabled = state.history.length <= 1;
  // 刷新元素库面板（仅在可见时）
  if (artLibPanel && artLibPanel.style.display !== "none") {
    renderArtLibPanel();
  }
}

function setActiveTool(tool, clearDraft = true) {
  if (clearDraft) {
    state.draft.points = [];
    state.draft.cursor = null;
  }

  state.activeTool = tool;
  if (tool !== "edit") {
    clearSelection();
  }
  renderAll();
}

function setTransformMode(mode) {
  state.transformMode = mode;
  renderAll();
  setStatus(`编辑模式已切换为：${TRANSFORM_META[mode].name}`, true);
}

function finalizeDrawing() {
  if (!state.draft.points.length || state.activeTool === "edit") {
    return;
  }

  const toolMeta = TYPE_META[state.activeTool];
  const requiredPoints = toolMeta.shape === "polygon" ? 3 : 2;

  if (state.draft.points.length < requiredPoints) {
    setStatus(`至少需要 ${requiredPoints} 个点才能生成${toolMeta.name}`, true);
    return;
  }

  const object = {
    id: `obj-${objectSeed++}`,
    name: makeObjectName(state.activeTool),
    type: state.activeTool,
    layerId: toolMeta.layerId,
    color: toolMeta.color,
    height: state.draftDefaults.height,
    points: deepClone(state.draft.points),
  };

  const currentTool = state.activeTool;
  state.layers[object.layerId].visible = true;
  state.objects.push(object);
  // 保持当前绘制工具不变，方便用户继续绘制新的图形
  state.draft.points = [];
  state.draft.cursor = null;
  clearSelection();
  pushHistory();
  renderAll();
  setStatus(`已创建${object.name}，可继续绘制`, true);
}

function cancelDraft() {
  if (!state.draft.points.length) {
    return;
  }
  state.draft.points = [];
  state.draft.cursor = null;
  renderOverlay();
  updateToolButtons();
  setStatus("已取消当前绘制", true);
}

function deleteSelectedObjects() {
  const selectedObjects = getSelectedObjects();
  if (!selectedObjects.length) {
    return;
  }

  const selectedIds = new Set(state.selectedObjectIds);
  state.objects = state.objects.filter((item) => !selectedIds.has(item.id));
  clearSelection();
  pushHistory();
  renderAll();
  setStatus(`已删除 ${selectedObjects.length} 个对象`, true);
}

function mergeSelectedObjects() {
  const selectedObjects = getSelectedObjects();
  if (selectedObjects.length < 2) {
    setStatus("至少需要选中 2 个对象才能合并", true);
    return;
  }

  // 检查是否同一类型
  const primaryType = selectedObjects[0].type;
  const allSameType = selectedObjects.every((obj) => obj.type === primaryType);
  if (!allSameType) {
    setStatus("只能合并相同类型的对象", true);
    return;
  }

  const shapeMeta = TYPE_META[primaryType];
  const isPolygon = shapeMeta.shape === "polygon";
  const baseObject = selectedObjects[0];

  if (isPolygon) {
    // polygon 合并：使用多子路径方式，每个原始形状作为独立子路径
    // 这样不会产生连接线
    const allSubPaths = [];

    selectedObjects.forEach((obj) => {
      if (obj.subPaths && obj.subPaths.length) {
        // 如果对象已经有子路径，展开它
        obj.subPaths.forEach((sp) => {
          allSubPaths.push(deepClone(sp));
        });
      } else {
        // 普通对象的 points 作为一个子路径
        allSubPaths.push(deepClone(obj.points));
      }
    });

    // subPaths 存储各独立子路径
    baseObject.subPaths = allSubPaths;
    // points 扁平化存储所有点（用于 BBox 计算、点编辑等）
    baseObject.points = allSubPaths.flat();
  } else {
    // polyline 合并：找到最佳端点连接方式拼接
    let currentPoints = deepClone(baseObject.points);

    for (let i = 1; i < selectedObjects.length; i++) {
      const otherPoints = deepClone(selectedObjects[i].points);
      currentPoints = mergePolylinePoints(currentPoints, otherPoints);
    }

    baseObject.points = currentPoints;
  }

  baseObject.name = `${TYPE_META[primaryType].name}（合并）`;

  // 删除其余被合并的对象
  const removeIds = new Set(selectedObjects.slice(1).map((obj) => obj.id));
  state.objects = state.objects.filter((item) => !removeIds.has(item.id));

  setSelectedIds([baseObject.id]);
  clearPointSelection();
  pushHistory();
  renderAll();
  setStatus(`已合并 ${selectedObjects.length} 个${TYPE_META[primaryType].name}为一个对象（${baseObject.points.length} 个顶点）`, true);
}

// 将子路径的点索引映射：给定扁平 points 数组中的 index，找到对应的 subPath 和局部 index
function getSubPathMapping(subPaths) {
  const mapping = [];
  let offset = 0;
  subPaths.forEach((sp, spIndex) => {
    sp.forEach((pt, ptIndex) => {
      mapping.push({ subPathIndex: spIndex, localIndex: ptIndex, globalIndex: offset + ptIndex });
    });
    offset += sp.length;
  });
  return mapping;
}

// 从 subPaths 重建扁平 points 数组
function flattenSubPaths(subPaths) {
  return subPaths.flat();
}

// 将扁平 points 同步回 subPaths（当顶点被编辑后）
function syncSubPathsFromPoints(object) {
  if (!object.subPaths || !object.subPaths.length) {
    return;
  }
  let offset = 0;
  object.subPaths.forEach((sp) => {
    for (let i = 0; i < sp.length; i++) {
      if (offset + i < object.points.length) {
        sp[i] = object.points[offset + i];
      }
    }
    offset += sp.length;
  });
}

// 生成 SVG path d 属性：多个子路径
function subPathsToPathD(subPaths, closed) {
  return subPaths.map((sp) => {
    if (!sp.length) return "";
    const move = `M ${sp[0].x.toFixed(1)},${sp[0].y.toFixed(1)}`;
    const lines = sp.slice(1).map((pt) => `L ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
    return `${move} ${lines}${closed ? " Z" : ""}`;
  }).join(" ");
}

// 合并两条折线的点序列：找最佳端点连接
function mergePolylinePoints(pointsA, pointsB) {
  // 4 种连接方式：A尾-B头, A尾-B尾, A头-B头, A头-B尾
  const aHead = pointsA[0];
  const aTail = pointsA[pointsA.length - 1];
  const bHead = pointsB[0];
  const bTail = pointsB[pointsB.length - 1];

  const options = [
    { dist: pointDistance(aTail, bHead), mode: "tail-head" },
    { dist: pointDistance(aTail, bTail), mode: "tail-tail" },
    { dist: pointDistance(aHead, bHead), mode: "head-head" },
    { dist: pointDistance(aHead, bTail), mode: "head-tail" },
  ];

  options.sort((a, b) => a.dist - b.dist);
  const best = options[0].mode;

  const cloneA = deepClone(pointsA);
  const cloneB = deepClone(pointsB);

  if (best === "tail-head") {
    return [...cloneA, ...cloneB];
  }
  if (best === "tail-tail") {
    return [...cloneA, ...cloneB.reverse()];
  }
  if (best === "head-head") {
    return [...cloneA.reverse(), ...cloneB];
  }
  // head-tail
  return [...cloneB, ...cloneA];
}

function deleteSelectedPoints() {
  if (!state.selectedPointKeys.length) {
    return;
  }

  const grouped = new Map();
  state.selectedPointKeys.forEach((key) => {
    const parsed = parsePointKey(key);
    if (!parsed) {
      return;
    }
    if (!grouped.has(parsed.objectId)) {
      grouped.set(parsed.objectId, new Set());
    }
    grouped.get(parsed.objectId).add(parsed.pointIndex);
  });

  let deletedCount = 0;
  const blockedNames = [];

  grouped.forEach((pointIndexes, objectId) => {
    const object = getObjectById(objectId);
    if (!object) {
      return;
    }

    const minPoints = TYPE_META[object.type].shape === "polygon" ? 3 : 2;

    if (object.subPaths && object.subPaths.length) {
      // 有子路径的对象：需要在各子路径中删除对应点
      let globalOffset = 0;
      const newSubPaths = [];

      object.subPaths.forEach((sp) => {
        const newSp = sp.filter((_, localIdx) => !pointIndexes.has(globalOffset + localIdx));
        globalOffset += sp.length;
        // 只保留至少有 minPoints 个点的子路径
        if (newSp.length >= minPoints) {
          newSubPaths.push(newSp);
        }
      });

      if (!newSubPaths.length) {
        blockedNames.push(object.name);
        return;
      }

      object.subPaths = newSubPaths;
      object.points = flattenSubPaths(newSubPaths);
      deletedCount += pointIndexes.size;
    } else {
      if (object.points.length - pointIndexes.size < minPoints) {
        blockedNames.push(object.name);
        return;
      }

      object.points = object.points.filter((_, index) => !pointIndexes.has(index));
      deletedCount += pointIndexes.size;
    }
  });

  clearPointSelection();

  if (deletedCount) {
    pushHistory();
    renderAll();
    setStatus(
      blockedNames.length
        ? `已删除 ${deletedCount} 个点；${blockedNames.join("、")} 因最少点数限制未删除`
        : `已删除 ${deletedCount} 个点`,
      true
    );
    return;
  }

  renderAll();
  if (blockedNames.length) {
    setStatus(`${blockedNames.join("、")} 因最少点数限制无法删除点`, true);
  }
}

function undo() {
  if (state.history.length <= 1) {
    return;
  }

  state.history.pop();
  restoreSnapshot(state.history[state.history.length - 1]);
  setStatus("已撤销上一步操作", true);
}

function applySettings() {
  const nextConfig = {
    mapWidth: Math.max(100, Number(inputs.mapWidth.value) || 1500),
    mapHeight: Math.max(100, Number(inputs.mapHeight.value) || 1500),
    gridSize: Math.max(10, Number(inputs.gridSize.value) || 75),
    pixelsPerUnit: state.config.pixelsPerUnit,
    gridLineWidth: clamp(Number(inputs.gridLineWidth.value) || 1.2, 0.5, 8),
  };

  const oldSize = getCanvasPixelSize(state.config);
  const newSize = getCanvasPixelSize(nextConfig);
  const scaleX = newSize.width / oldSize.width;
  const scaleY = newSize.height / oldSize.height;

  state.objects.forEach((object) => {
    object.points = object.points.map((point) =>
      roundPoint({
        x: point.x * scaleX,
        y: point.y * scaleY,
      })
    );
    // 同步 subPaths
    if (object.subPaths) {
      object.subPaths = object.subPaths.map((sp) =>
        sp.map((point) =>
          roundPoint({
            x: point.x * scaleX,
            y: point.y * scaleY,
          })
        )
      );
    }
  });

  state.draft.points = state.draft.points.map((point) =>
    roundPoint({
      x: point.x * scaleX,
      y: point.y * scaleY,
    })
  );

  state.config = nextConfig;
  state.draft.cursor = null;
  pushHistory();
  renderAll();
  setStatus("地图参数已更新，网格数量已按格子大小自动重算", true);
}

function setCanvasZoom(nextZoom, focusClientX, focusClientY) {
  const previousZoom = state.view.zoom;
  const clampedZoom = clamp(nextZoom, 0.35, 4);

  if (Math.abs(clampedZoom - previousZoom) < 0.001) {
    return;
  }

  const previousRect = editorSvg.getBoundingClientRect();
  const hasFocusPoint = Number.isFinite(focusClientX) && Number.isFinite(focusClientY);
  const ratioX = hasFocusPoint && previousRect.width ? clamp((focusClientX - previousRect.left) / previousRect.width, 0, 1) : 0.5;
  const ratioY = hasFocusPoint && previousRect.height ? clamp((focusClientY - previousRect.top) / previousRect.height, 0, 1) : 0.5;

  state.view.zoom = clampedZoom;
  renderCanvasMeta();

  const nextRect = editorSvg.getBoundingClientRect();
  canvasScroll.scrollLeft += (nextRect.width - previousRect.width) * ratioX;
  canvasScroll.scrollTop += (nextRect.height - previousRect.height) * ratioY;
  setStatus(`画布缩放：${Math.round(clampedZoom * 100)}%`, true);
}

function handleCanvasWheel(event) {
  event.preventDefault();
  const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
  setCanvasZoom(state.view.zoom * factor, event.clientX, event.clientY);
}

function exportScene() {

  const metrics = getGridMetrics(state.config);
  const payload = {
    app: "game-level-topview-editor",
    version: "1.3.0",
    exportedAt: new Date().toISOString(),
    config: {
      ...state.config,
      cols: metrics.cols,
      rows: metrics.rows,
    },
    editor: {
      activeTool: state.activeTool,
      transformMode: state.transformMode,
    },
    layers: LAYERS.map((layer) => ({
      id: layer.id,
      name: state.layers[layer.id].name,
      visible: state.layers[layer.id].visible,
    })),
    objects: state.objects,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `地图关卡-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  link.click();
  URL.revokeObjectURL(url);
  setStatus("JSON 已导出", true);
}

function collectSelectedObjectPoints() {
  return getSelectedObjects().flatMap((object) => object.points);
}

function startObjectTransform(event) {
  const selectedObjects = getSelectedObjects();
  if (!selectedObjects.length) {
    return;
  }

  clearPointSelection();
  const startPoint = getSvgPoint(event);
  const center = computeCenter(collectSelectedObjectPoints());
  const initialObjects = Object.fromEntries(selectedObjects.map((object) => [object.id, deepClone(object.points)]));
  pointerState = {
    type: `${state.transformMode}-objects`,
    startPoint,
    center,
    initialObjects,
    initialAngle: Math.atan2(startPoint.y - center.y, startPoint.x - center.x),
    initialDistance: Math.max(pointDistance(startPoint, center), 1),
    moved: false,
  };
}

function startPointMove(event) {
  if (!state.selectedPointKeys.length) {
    return;
  }

  const relatedObjectIds = Array.from(new Set(state.selectedPointKeys.map((key) => parsePointKey(key)?.objectId).filter(Boolean)));
  pointerState = {
    type: "move-points",
    startPoint: getSvgPoint(event),
    pointKeys: [...state.selectedPointKeys],
    initialObjects: Object.fromEntries(relatedObjectIds.map((id) => [id, deepClone(getObjectById(id)?.points || [])])),
    moved: false,
  };
}

function startCanvasPan(event) {
  pointerState = {
    type: "pan-canvas",
    startClientX: event.clientX,
    startClientY: event.clientY,
    startScrollLeft: canvasScroll.scrollLeft,
    startScrollTop: canvasScroll.scrollTop,
    moved: false,
  };
  canvasScroll.classList.add("panning");
  event.preventDefault();
}

function startMarquee(event) {
  const start = getSvgPoint(event);
  const mode = state.selectedObjectIds.length ? "points" : "objects";
  state.marquee = {
    start,
    current: start,
    mode,
  };
  pointerState = {
    type: "marquee",
    mode,
    start,
    moved: false,
  };
  renderOverlay();
}

function insertPointOnNearestEdge(objectId, cursorPoint) {
  const object = getObjectById(objectId);
  if (!object || object.points.length < 2) {
    return null;
  }

  const isClosed = TYPE_META[object.type].shape === "polygon";

  if (object.subPaths && object.subPaths.length) {
    // 有子路径的对象：在每个子路径中找最近的边
    let best = null;
    let bestSpIndex = -1;
    let bestLocalInsertIndex = -1;

    let globalOffset = 0;
    object.subPaths.forEach((sp, spIndex) => {
      const segCount = isClosed ? sp.length : sp.length - 1;
      for (let i = 0; i < segCount; i++) {
        const start = sp[i];
        const end = sp[(i + 1) % sp.length];
        const projected = projectPointToSegment(cursorPoint, start, end);
        if (!best || projected.distance < best.distance) {
          best = {
            distance: projected.distance,
            projection: projected.projection,
          };
          bestSpIndex = spIndex;
          bestLocalInsertIndex = i + 1;
        }
      }
      globalOffset += sp.length;
    });

    if (!best || best.distance > 16) {
      return null;
    }

    // 在对应子路径中插入点
    const newPoint = roundPoint(clampPoint(best.projection));
    object.subPaths[bestSpIndex].splice(bestLocalInsertIndex, 0, newPoint);
    // 重建 points
    object.points = flattenSubPaths(object.subPaths);
    // 计算全局索引
    let globalInsertIndex = 0;
    for (let s = 0; s < bestSpIndex; s++) {
      globalInsertIndex += object.subPaths[s].length;
    }
    // 注意：因为已经插入了，所以 bestLocalInsertIndex 现在就是正确的局部索引
    globalInsertIndex += bestLocalInsertIndex;
    return globalInsertIndex;
  }

  let best = null;
  const segmentCount = isClosed ? object.points.length : object.points.length - 1;

  for (let index = 0; index < segmentCount; index += 1) {
    const start = object.points[index];
    const end = object.points[(index + 1) % object.points.length];
    const projected = projectPointToSegment(cursorPoint, start, end);

    if (!best || projected.distance < best.distance) {
      best = {
        distance: projected.distance,
        insertIndex: index + 1,
        projection: projected.projection,
      };
    }
  }

  if (!best || best.distance > 16) {
    return null;
  }

  object.points.splice(best.insertIndex, 0, roundPoint(clampPoint(best.projection)));
  return best.insertIndex;
}

function applyObjectTransform(currentPoint) {
  if (!pointerState) {
    return;
  }

  const selectedObjects = getSelectedObjects();
  if (!selectedObjects.length) {
    return;
  }

  if (pointerState.type === "move-objects") {
    const dx = currentPoint.x - pointerState.startPoint.x;
    const dy = currentPoint.y - pointerState.startPoint.y;
    selectedObjects.forEach((object) => {
      const originalPoints = pointerState.initialObjects[object.id] || object.points;
      object.points = originalPoints.map((point) => roundPoint(clampPoint({ x: point.x + dx, y: point.y + dy })));
      syncSubPathsFromPoints(object);
    });
    pointerState.moved = pointerState.moved || Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2;
    return;
  }

  if (pointerState.type === "rotate-objects") {
    const currentAngle = Math.atan2(currentPoint.y - pointerState.center.y, currentPoint.x - pointerState.center.x);
    const delta = currentAngle - pointerState.initialAngle;
    selectedObjects.forEach((object) => {
      const originalPoints = pointerState.initialObjects[object.id] || object.points;
      object.points = originalPoints.map((point) => rotatePoint(point, pointerState.center, delta));
      syncSubPathsFromPoints(object);
    });
    pointerState.moved = pointerState.moved || Math.abs(delta) > 0.002;
    return;
  }

  if (pointerState.type === "scale-objects") {
    const currentDistance = Math.max(pointDistance(currentPoint, pointerState.center), 1);
    const scale = clamp(currentDistance / pointerState.initialDistance, 0.15, 8);
    selectedObjects.forEach((object) => {
      const originalPoints = pointerState.initialObjects[object.id] || object.points;
      object.points = originalPoints.map((point) => scalePoint(point, pointerState.center, scale));
      syncSubPathsFromPoints(object);
    });
    pointerState.moved = pointerState.moved || Math.abs(scale - 1) > 0.002;
  }
}

function applyPointMove(currentPoint) {
  if (!pointerState || pointerState.type !== "move-points") {
    return;
  }

  const dx = currentPoint.x - pointerState.startPoint.x;
  const dy = currentPoint.y - pointerState.startPoint.y;

  pointerState.pointKeys.forEach((key) => {
    const parsed = parsePointKey(key);
    if (!parsed) {
      return;
    }

    const object = getObjectById(parsed.objectId);
    const originalPoints = pointerState.initialObjects[parsed.objectId];
    if (!object || !originalPoints || !originalPoints[parsed.pointIndex]) {
      return;
    }

    const originalPoint = originalPoints[parsed.pointIndex];
    object.points[parsed.pointIndex] = roundPoint(
      clampPoint({
        x: originalPoint.x + dx,
        y: originalPoint.y + dy,
      })
    );
    syncSubPathsFromPoints(object);
  });

  pointerState.moved = pointerState.moved || Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2;
}

function cancelPointEditByAlt(showMessage = true) {
  if (!pointerState || pointerState.type !== "move-points") {
    renderOverlay();
    if (showMessage) {
      setStatus("按住 Alt 时已禁止顶点编辑", true);
    }
    return;
  }

  Object.entries(pointerState.initialObjects).forEach(([objectId, points]) => {
    const object = getObjectById(objectId);
    if (object) {
      object.points = deepClone(points);
      syncSubPathsFromPoints(object);
    }
  });

  pointerState = null;
  renderAll();

  if (showMessage) {
    setStatus("按住 Alt 时已禁止顶点编辑", true);
  }
}

function finishPointerInteraction() {
  if (!pointerState) {
    return;
  }

  const { type, moved } = pointerState;

  if (type === "pan-canvas") {
    canvasScroll.classList.remove("panning");
    if (moved) {
      suppressNextCanvasClick = true;
    }
    pointerState = null;
    return;
  }

  if (type === "continuous-draw") {
    pointerState = null;
    suppressNextCanvasClick = true;
    // 松开鼠标后自动完成绘制
    finalizeDrawing();
    return;
  }

  if (type === "marquee") {
    finalizeMarqueeSelection();
    suppressNextCanvasClick = true;
    pointerState = null;
    return;
  }

  if (moved) {
    // 同步 subPaths 以保持数据一致
    getSelectedObjects().forEach((obj) => syncSubPathsFromPoints(obj));
    pushHistory();
    renderPanels();
    const messageMap = {
      "move-objects": "对象已移动",
      "rotate-objects": "对象已旋转",
      "scale-objects": "对象已缩放",
      "move-points": "对象顶点已更新",
    };
    setStatus(messageMap[type] || "编辑已更新", true);
  }

  pointerState = null;
  renderAll();
}

function finalizeMarqueeSelection() {
  if (!state.marquee) {
    return;
  }

  const rect = getRectFromPoints(state.marquee.start, state.marquee.current);
  const additive = state.modifiers.shift;

  if (rect.width < 3 && rect.height < 3) {
    state.marquee = null;
    renderOverlay();
    return;
  }

  if (state.marquee.mode === "points") {
    const pointKeys = [];
    getSelectedObjects().forEach((object) => {
      object.points.forEach((point, index) => {
        if (rectContainsPoint(rect, point)) {
          pointKeys.push(makePointKey(object.id, index));
        }
      });
    });

    setSelectedPointKeys(additive ? [...state.selectedPointKeys, ...pointKeys] : pointKeys);
    state.marquee = null;
    renderAll();
    setStatus(
      pointKeys.length ? `已框选 ${pointKeys.length} 个点` : additive ? getSelectionSummary() : "框选范围内没有点",
      true
    );
    return;
  }

  const hitObjects = state.objects
    .filter((object) => state.layers[object.layerId]?.visible)
    .filter((object) => bboxIntersectsRect(computeBoundingBox(object.points), rect));

  if (!hitObjects.length) {
    if (!additive) {
      clearSelection();
    }
    state.marquee = null;
    renderAll();
    setStatus(additive ? getSelectionSummary() : "框选范围内没有对象", true);
    return;
  }

  // 框选只允许同一类型：以框中第一个对象的类型为准，过滤掉其他类型
  const primaryType = hitObjects[0].type;
  const sameTypeObjects = hitObjects.filter((object) => object.type === primaryType);
  const filteredCount = hitObjects.length - sameTypeObjects.length;
  const ids = sameTypeObjects.map((object) => object.id);

  setSelectedIds(additive ? [...state.selectedObjectIds, ...ids] : ids);
  clearPointSelection();
  state.marquee = null;
  renderAll();

  let msg = `已框选 ${ids.length} 个${TYPE_META[primaryType].name}`;
  if (filteredCount > 0) {
    msg += `（已过滤 ${filteredCount} 个不同类型对象）`;
  }
  setStatus(msg, true);
}

function handleCanvasClick(event) {
  if (suppressNextCanvasClick) {
    suppressNextCanvasClick = false;
    return;
  }

  // 绘制模式现在通过按住左键拖拽完成，点击不再添加点
  if (state.activeTool === "edit") {
    return;
  }
}

function handleEditorPointerDown(event) {
  if (event.button === 1) {
    event.preventDefault();
    if (state.modifiers.alt || event.altKey) {
      startCanvasPan(event);
    }
    return;
  }

  if (event.button !== 0) {
    return;
  }

  if (state.activeTool === "edit" && state.modifiers.q) {
    event.preventDefault();
    startMarquee(event);
    return;
  }

  if (state.activeTool === "edit") {
    if (!(event.shiftKey || state.modifiers.shift)) {
      clearSelection();
      renderAll();
    }
    return;
  }

  // 绘制工具模式：按住左键开始持续绘制
  if (state.activeTool !== "edit") {
    event.preventDefault();
    const point = getSvgPoint(event);
    state.draft.points = [point];
    state.draft.cursor = point;
    pointerState = {
      type: "continuous-draw",
      lastPoint: point,
      moved: false,
    };
    renderOverlay();
    updateToolButtons();
    return;
  }
}

function handleEditorPointerMove(event) {
  // 持续绘制和其他交互由 handleGlobalPointerMove 处理
  // 此处不再需要额外逻辑
}

function handleGlobalPointerMove(event) {
  if (!pointerState) {
    return;
  }

  if (pointerState.type === "pan-canvas") {
    const dx = event.clientX - pointerState.startClientX;
    const dy = event.clientY - pointerState.startClientY;
    canvasScroll.scrollLeft = pointerState.startScrollLeft - dx;
    canvasScroll.scrollTop = pointerState.startScrollTop - dy;
    pointerState.moved = pointerState.moved || Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2;
    return;
  }

  if (pointerState.type === "continuous-draw") {
    const currentPoint = getSvgPoint(event);
    const minDistance = 8;
    if (pointDistance(currentPoint, pointerState.lastPoint) >= minDistance) {
      state.draft.points.push(currentPoint);
      pointerState.lastPoint = currentPoint;
      pointerState.moved = true;
    }
    state.draft.cursor = currentPoint;
    renderOverlay();
    return;
  }

  if (pointerState.type === "marquee") {
    state.marquee.current = getSvgPoint(event);
    pointerState.moved = true;
    renderOverlay();
    return;
  }

  if (pointerState.type === "move-points") {
    if (state.modifiers.alt || event.altKey) {
      cancelPointEditByAlt(true);
      return;
    }

    applyPointMove(getSvgPoint(event));
    renderObjects();
    renderOverlay();
    return;
  }

  applyObjectTransform(getSvgPoint(event));
  renderObjects();
  renderOverlay();
}

function isTextInputLike(target) {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;
}

function handleKeyState(event, pressed) {
  const key = event.key.toLowerCase();
  const typingInField = isTextInputLike(event.target);

  if (key === "shift") {
    state.modifiers.shift = pressed;
    return;
  }

  if (key === "alt") {
    state.modifiers.alt = pressed;
    if (pressed) {
      cancelPointEditByAlt(true);
    } else {
      renderOverlay();
      updateToolButtons();
    }
    return;
  }

  if (key === "q") {
    if (typingInField) {
      return;
    }
    state.modifiers.q = pressed;
    if (!pressed && state.marquee) {
      finalizeMarqueeSelection();
      pointerState = null;
    }
    renderOverlay();
  }
}


function attachEvents() {
  toolButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setActiveTool(button.dataset.tool, true);
    });
  });

  transformButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setTransformMode(button.dataset.transform);
    });
  });

  canvasScroll.addEventListener("mousedown", (event) => {

    if (event.button === 1) {
      event.preventDefault();
    }
  });

  canvasScroll.addEventListener("auxclick", (event) => {
    if (event.button === 1) {
      event.preventDefault();
    }
  });

  canvasScroll.addEventListener("wheel", handleCanvasWheel, { passive: false });

  editorSvg.addEventListener("pointerdown", handleEditorPointerDown);
  editorSvg.addEventListener("click", handleCanvasClick);
  editorSvg.addEventListener("pointermove", handleEditorPointerMove);
  window.addEventListener("pointermove", handleGlobalPointerMove);
  window.addEventListener("pointerup", finishPointerInteraction);
  window.addEventListener("pointercancel", finishPointerInteraction);

  editorSvg.addEventListener("dblclick", (event) => {
    if (state.activeTool === "edit") {
      return;
    }
    event.preventDefault();
    finalizeDrawing();
  });

  editorSvg.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    hideContextMenu();
    hideOptimizePanel();
    if (state.activeTool !== "edit") {
      finalizeDrawing();
    }
  });

  document.addEventListener("keydown", (event) => {
    handleKeyState(event, true);

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
      return;
    }

    if (isTextInputLike(event.target)) {
      return;
    }

    const lowerKey = event.key.toLowerCase();

    if (state.activeTool === "edit" && lowerKey === "e" && (event.altKey || state.modifiers.alt)) {
      event.preventDefault();
      mergeSelectedObjects();
      return;
    }

    if (state.activeTool === "edit" && ["w", "e", "r"].includes(lowerKey)) {
      event.preventDefault();
      const modeMap = { w: "move", e: "rotate", r: "scale" };
      setTransformMode(modeMap[lowerKey]);
      return;
    }

    if (event.key === "Enter" && state.activeTool !== "edit") {
      finalizeDrawing();
      return;
    }

    if (event.key === "Escape") {
      if (state.activeTool !== "edit") {
        cancelDraft();
        return;
      }

      if (state.selectedPointKeys.length) {
        clearPointSelection();
        renderAll();
        setStatus("已取消点选择", true);
        return;
      }
    }

    if (event.key === "Delete") {
      event.preventDefault();
      if (state.selectedPointKeys.length) {
        deleteSelectedPoints();
      } else {
        deleteSelectedObjects();
      }
    }
  });

  document.addEventListener("keyup", (event) => {
    handleKeyState(event, false);
  });

  undoBtn.addEventListener("click", undo);
  exportBtn.addEventListener("click", exportScene);
  finishDrawBtn.addEventListener("click", finalizeDrawing);
  applySettingsBtn.addEventListener("click", applySettings);

  importRefBtn.addEventListener("click", () => {
    refImageInput.click();
  });

  refImageInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      state.refImage.dataUrl = loadEvent.target.result;
      renderRefImage();
      renderPanels();
      setStatus(`已导入参考图：${file.name}`, true);
    };
    reader.readAsDataURL(file);
    // 重置 input 以便可以重复选择相同文件
    refImageInput.value = "";
  });
}

function seedDemoObjects() {
  state.objects = [
    {
      id: `obj-${objectSeed++}`,
      name: "大陆 1",
      type: "land",
      layerId: "land",
      color: "#8dd357",
      height: 60,
      points: [
        { x: 210, y: 210 },
        { x: 340, y: 150 },
        { x: 470, y: 210 },
        { x: 430, y: 340 },
        { x: 300, y: 390 },
        { x: 190, y: 320 },
      ],
    },
    {
      id: `obj-${objectSeed++}`,
      name: "山体 1",
      type: "mountain",
      layerId: "mountain",
      color: "#8a6a4c",
      height: 220,
      points: [
        { x: 680, y: 160 },
        { x: 800, y: 110 },
        { x: 920, y: 170 },
        { x: 860, y: 310 },
        { x: 720, y: 300 },
      ],
    },
    {
      id: `obj-${objectSeed++}`,
      name: "湖泊 1",
      type: "lake",
      layerId: "water",
      color: "#42b7ff",
      height: 25,
      points: [
        { x: 500, y: 470 },
        { x: 600, y: 440 },
        { x: 690, y: 500 },
        { x: 650, y: 590 },
        { x: 540, y: 585 },
      ],
    },
    {
      id: `obj-${objectSeed++}`,
      name: "河流 1",
      type: "river",
      layerId: "water",
      color: "#2496f2",
      height: 40,
      points: [
        { x: 930, y: 60 },
        { x: 1010, y: 140 },
        { x: 980, y: 240 },
        { x: 1070, y: 340 },
        { x: 1000, y: 470 },
      ],
    },
    {
      id: `obj-${objectSeed++}`,
      name: "路线 1",
      type: "route",
      layerId: "route",
      color: "#ffae00",
      height: 20,
      points: [
        { x: 250, y: 520 },
        { x: 400, y: 560 },
        { x: 540, y: 610 },
        { x: 750, y: 590 },
      ],
    },
  ];

  setSelectedIds([state.objects[0].id]);
}

// ==================== 元素库 (Art Library) ====================

function getArtLibrary() {
  try {
    const raw = localStorage.getItem(ART_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveArtLibrary(lib) {
  localStorage.setItem(ART_STORAGE_KEY, JSON.stringify(lib));
}

function renderArtLibPanel() {
  const lib = getArtLibrary();
  mainArtLibGrid.innerHTML = "";
  mainArtLibEmpty.style.display = lib.length ? "none" : "block";

  lib.forEach((item) => {
    const thumb = document.createElement("div");
    thumb.className = "main-art-thumb";
    thumb.draggable = true;
    thumb.title = `拖拽"${item.name || "元素"}"到画布\n当前工具类型决定元素所属图层`;

    // 缩略图 SVG
    const bb = computeArtBBox(item.points);
    const pad = 6;
    const vbW = Math.max(bb.w + pad * 2, 16);
    const vbH = Math.max(bb.h + pad * 2, 16);
    const vbX = bb.x - pad;
    const vbY = bb.y - pad;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `${vbX} ${vbY} ${vbW} ${vbH}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    const isClosed = item.shape === "polygon";
    if (item.subPaths && item.subPaths.length) {
      const d = item.subPaths.map((sp) => {
        if (!sp.length) return "";
        const m = `M ${sp[0].x.toFixed(1)},${sp[0].y.toFixed(1)}`;
        const l = sp.slice(1).map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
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
      shape.setAttribute("points", item.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "));
      shape.setAttribute("fill", isClosed ? (item.color || "#8dd357") : "none");
      shape.setAttribute("stroke", item.strokeColor || "#ffffff");
      shape.setAttribute("stroke-width", "1.5");
      shape.setAttribute("stroke-linejoin", "round");
      shape.setAttribute("vector-effect", "non-scaling-stroke");
      svg.appendChild(shape);
    }
    thumb.appendChild(svg);

    const label = document.createElement("div");
    label.className = "main-art-thumb-label";
    label.textContent = item.name || "元素";
    thumb.appendChild(label);

    // 拖拽事件
    thumb.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("application/art-element", JSON.stringify(item));
      e.dataTransfer.effectAllowed = "copy";
    });

    mainArtLibGrid.appendChild(thumb);
  });
}

function computeArtBBox(pts) {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  pts.forEach((p) => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  });
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function placeArtElement(artItem, dropX, dropY) {
  // 确定类型：当前工具如果是绘制工具则使用该类型，否则根据元素形状猜测
  let targetType = state.activeTool;
  if (targetType === "edit" || !TYPE_META[targetType] || TYPE_META[targetType].shape === "none") {
    // 默认根据形状选择类型
    if (artItem.shape === "polygon") {
      targetType = "land";
    } else {
      targetType = "river";
    }
  }

  // 验证形状兼容性
  const targetShape = TYPE_META[targetType].shape;
  if (targetShape !== artItem.shape) {
    // 形状不兼容，找一个匹配的类型
    const compatible = Object.entries(TYPE_META).find(([key, meta]) =>
      meta.shape === artItem.shape && key !== "edit"
    );
    if (compatible) {
      targetType = compatible[0];
    } else {
      setStatus("元素形状与当前工具不兼容", true);
      return;
    }
  }

  const toolMeta = TYPE_META[targetType];
  const artBB = computeArtBBox(artItem.points);

  // 以放置点为中心放置元素
  const centerOffsetX = dropX - (artBB.x + artBB.w / 2);
  const centerOffsetY = dropY - (artBB.y + artBB.h / 2);

  const newPoints = artItem.points.map((p) => roundPoint(clampPoint({
    x: p.x + centerOffsetX,
    y: p.y + centerOffsetY,
  })));

  const object = {
    id: `obj-${objectSeed++}`,
    name: `${toolMeta.name}（${artItem.name || "元素"}）`,
    type: targetType,
    layerId: toolMeta.layerId,
    color: toolMeta.color,
    height: state.draftDefaults.height,
    points: newPoints,
  };

  // 处理 subPaths
  if (artItem.subPaths && artItem.subPaths.length) {
    object.subPaths = artItem.subPaths.map((sp) =>
      sp.map((p) => roundPoint(clampPoint({
        x: p.x + centerOffsetX,
        y: p.y + centerOffsetY,
      })))
    );
  }

  state.layers[object.layerId].visible = true;
  state.objects.push(object);
  setSelectedIds([object.id]);
  state.activeTool = "edit";
  clearPointSelection();
  pushHistory();
  renderAll();
  setStatus(`已放置元素"${artItem.name || "元素"}"为${toolMeta.name}`, true);
}

function attachArtLibEvents() {
  // 切换面板显示
  toggleArtPanelBtn.addEventListener("click", () => {
    const visible = artLibPanel.style.display !== "none";
    artLibPanel.style.display = visible ? "none" : "block";
    toggleArtPanelBtn.classList.toggle("active", !visible);
    if (!visible) renderArtLibPanel();
  });

  closeArtPanelBtn.addEventListener("click", () => {
    artLibPanel.style.display = "none";
    toggleArtPanelBtn.classList.remove("active");
  });

  // 导入元素库
  mainImportLibBtn.addEventListener("click", () => mainImportLibInput.click());
  mainImportLibInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.elements && Array.isArray(data.elements)) {
          const lib = getArtLibrary();
          const existingIds = new Set(lib.map((i) => i.id));
          let added = 0;
          data.elements.forEach((el) => {
            if (existingIds.has(el.id)) {
              el.id = `elem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            }
            lib.push(el);
            added++;
          });
          saveArtLibrary(lib);
          renderArtLibPanel();
          setStatus(`已导入 ${added} 个元素到元素库`, true);
        }
      } catch {
        setStatus("导入元素库失败：文件格式不正确", true);
      }
    };
    reader.readAsText(file);
    mainImportLibInput.value = "";
  });

  // 画布接受拖拽
  canvasScroll.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("application/art-element")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  });

  canvasScroll.addEventListener("drop", (e) => {
    e.preventDefault();
    const jsonStr = e.dataTransfer.getData("application/art-element");
    if (!jsonStr) return;

    try {
      const artItem = JSON.parse(jsonStr);
      // 计算放置点的 SVG 坐标
      const rect = editorSvg.getBoundingClientRect();
      const vb = editorSvg.viewBox.baseVal;
      const scaleX = vb.width / rect.width;
      const scaleY = vb.height / rect.height;
      const dropX = (e.clientX - rect.left) * scaleX;
      const dropY = (e.clientY - rect.top) * scaleY;

      placeArtElement(artItem, dropX, dropY);
    } catch {
      setStatus("放置元素失败", true);
    }
  });
}

// ==================== Ramer-Douglas-Peucker 点优化 ====================

function perpendicularDistance(point, lineStart, lineEnd) {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return pointDistance(point, lineStart);
  const t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lenSq;
  const proj = { x: lineStart.x + t * dx, y: lineStart.y + t * dy };
  return pointDistance(point, proj);
}

function rdpSimplify(points, tolerance) {
  if (points.length <= 2) return points.slice();
  
  let maxDist = 0;
  let maxIdx = 0;
  const first = points[0];
  const last = points[points.length - 1];
  
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  
  if (maxDist > tolerance) {
    const left = rdpSimplify(points.slice(0, maxIdx + 1), tolerance);
    const right = rdpSimplify(points.slice(maxIdx), tolerance);
    return left.slice(0, -1).concat(right);
  }
  
  return [first, last];
}

function optimizeObjectPoints(object, tolerance) {
  if (object.subPaths && object.subPaths.length) {
    object.subPaths = object.subPaths.map(sp => {
      if (sp.length <= 3) return sp;
      const simplified = rdpSimplify(sp, tolerance);
      return simplified.length >= 2 ? simplified : sp;
    });
    object.points = flattenSubPaths(object.subPaths);
  } else {
    if (object.points.length <= 3) return;
    const simplified = rdpSimplify(object.points, tolerance);
    if (simplified.length >= 2) {
      object.points = simplified;
    }
  }
}

function previewOptimizedCount(object, tolerance) {
  if (object.subPaths && object.subPaths.length) {
    return object.subPaths.reduce((sum, sp) => {
      if (sp.length <= 3) return sum + sp.length;
      return sum + rdpSimplify(sp, tolerance).length;
    }, 0);
  }
  if (object.points.length <= 3) return object.points.length;
  return rdpSimplify(object.points, tolerance).length;
}

// ==================== 右键菜单 (Context Menu) ====================

function showContextMenu(x, y, objectId, svgPoint) {
  contextMenuTarget = objectId;
  contextMenuPoint = svgPoint;
  
  const obj = getObjectById(objectId);
  if (!obj) return;
  
  // 定位在鼠标位置
  contextMenu.style.display = "block";
  contextMenu.style.left = `${x}px`;
  contextMenu.style.top = `${y}px`;
  
  // 调整菜单项
  const items = contextMenu.querySelectorAll(".context-menu-item");
  items.forEach(item => {
    const action = item.dataset.action;
    if (action === "add-point") {
      item.style.display = "block";
    } else if (action === "optimize-points") {
      item.style.display = obj.points.length > 3 ? "block" : "none";
    }
  });
}

function hideContextMenu() {
  contextMenu.style.display = "none";
  contextMenuTarget = null;
  contextMenuPoint = null;
}

function showOptimizePanel(objectId) {
  const obj = getObjectById(objectId);
  if (!obj) return;
  
  hideContextMenu();
  
  // 定位在画布面板的中心
  const canvasRect = canvasScroll.getBoundingClientRect();
  optimizePanel.style.display = "block";
  optimizePanel.style.left = `${canvasRect.width / 2 - 130}px`;
  optimizePanel.style.top = `${100}px`;
  
  const currentCount = obj.points.length;
  optimizeCurrentCount.textContent = currentCount;
  optimizeTolerance.value = "3";
  
  const targetCount = previewOptimizedCount(obj, 3);
  optimizeTargetCount.textContent = targetCount;
  
  // 存储目标对象 ID
  optimizePanel.dataset.objectId = objectId;
  
  // 实时预览滑杆
  optimizeTolerance.oninput = () => {
    const tol = Number(optimizeTolerance.value);
    const count = previewOptimizedCount(obj, tol);
    optimizeTargetCount.textContent = count;
  };
}

function hideOptimizePanel() {
  optimizePanel.style.display = "none";
  optimizePanel.dataset.objectId = "";
}

function attachContextMenuEvents() {
  // 右键菜单项点击
  contextMenu.addEventListener("click", (e) => {
    const item = e.target.closest(".context-menu-item");
    if (!item) return;
    
    const action = item.dataset.action;
    const objId = contextMenuTarget;
    const point = contextMenuPoint;
    
    hideContextMenu();
    
    if (!objId) return;
    const obj = getObjectById(objId);
    if (!obj) return;
    
    if (action === "optimize-points") {
      showOptimizePanel(objId);
    } else if (action === "add-point") {
      if (state.modifiers.alt) {
        setStatus("按住 Alt 时已禁止顶点编辑", true);
        return;
      }
      if (!isSelected(obj.id)) {
        setSelectedIds([obj.id]);
        clearPointSelection();
      }
      const insertedIndex = insertPointOnNearestEdge(obj.id, point);
      if (insertedIndex === null) {
        setStatus("请在物体边缘附近右键加点", true);
        renderAll();
        return;
      }
      setSelectedPointKeys([makePointKey(obj.id, insertedIndex)]);
      pushHistory();
      renderAll();
      setStatus(`已在 ${obj.name} 边缘新增 1 个点`, true);
    } else if (action === "delete-object") {
      state.objects = state.objects.filter(o => o.id !== objId);
      clearSelection();
      pushHistory();
      renderAll();
      setStatus(`已删除 ${obj.name}`, true);
    }
  });
  
  // 优化面板按钮
  optimizeApplyBtn.addEventListener("click", () => {
    const objId = optimizePanel.dataset.objectId;
    const obj = getObjectById(objId);
    if (!obj) { hideOptimizePanel(); return; }
    
    const tolerance = Number(optimizeTolerance.value);
    const before = obj.points.length;
    optimizeObjectPoints(obj, tolerance);
    const after = obj.points.length;
    
    pushHistory();
    renderAll();
    hideOptimizePanel();
    setStatus(`已优化 ${obj.name} 的点数：${before} → ${after}`, true);
  });
  
  optimizeCancelBtn.addEventListener("click", hideOptimizePanel);
  closeOptimizeBtn.addEventListener("click", hideOptimizePanel);
  
  // 点击其他地方关闭菜单
  document.addEventListener("click", (e) => {
    if (!contextMenu.contains(e.target)) {
      hideContextMenu();
    }
    if (!optimizePanel.contains(e.target) && optimizePanel.style.display !== "none") {
      // 如果点击的不是优化面板内部，不自动关闭
    }
  });
}

function init() {
  syncInputsFromState();
  pushHistory();
  attachEvents();
  attachArtLibEvents();
  attachContextMenuEvents();
  renderAll();
}

init();
