const SVG_NS = "http://www.w3.org/2000/svg";
const SCENE_PADDING = 420;
const EXTERNAL_REF_MAX_SIZE = 680;
const EXTERNAL_REF_MIN_SIZE = 36;
const HEIGHT_SLIDER_MAX = 700;
const DEFAULT_RIVER_WIDTH = 8;
const MIN_RIVER_WIDTH = 1;
const MAX_RIVER_WIDTH = 200;
const MIN_CANVAS_ZOOM = 0.35;
const MAX_CANVAS_ZOOM = 8;
const MIN_TRANSFORM_SCALE = 0.15;
const MAX_TRANSFORM_SCALE = 8;
const MIN_EXTERNAL_RESIZE_SCALE = 0.08;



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
  "height-scale": { name: "高度调整", hotkey: "T" },
};


const TOOL_HOTKEY_MAP = {
  Digit1: "land",
  Numpad1: "land",
  Digit2: "mountain",
  Numpad2: "mountain",
  Digit3: "river",
  Numpad3: "river",
  Digit4: "lake",
  Numpad4: "lake",
  Digit5: "route",
  Numpad5: "route",
};

const LAYERS = [
  { id: "land", name: "大陆层", color: "#2b1b12" },
  { id: "mountain", name: "山体层", color: "#6e6750" },
  { id: "water", name: "水域层", color: "#4e8eb7" },
  { id: "route", name: "路线层", color: "#b1aaa5" },
];



const inputs = {
  mapWidth: document.getElementById("mapWidth"),
  mapHeight: document.getElementById("mapHeight"),
  gridSize: document.getElementById("gridSize"),
  gridLineWidth: document.getElementById("gridLineWidth"),
};

const editorSvg = document.getElementById("editorSvg");
const sceneRoot = document.getElementById("sceneRoot");
const externalRefLayer = document.getElementById("externalRefLayer");
const mapRoot = document.getElementById("mapRoot");
const mapBackgroundLayer = document.getElementById("mapBackgroundLayer");
const gridLayer = document.getElementById("gridLayer");
const objectLayer = document.getElementById("objectLayer");
const overlayLayer = document.getElementById("overlayLayer");
const sceneOverlayLayer = document.getElementById("sceneOverlayLayer");
const canvasScroll = document.getElementById("canvasScroll");
const canvasMeta = document.getElementById("canvasMeta");
const statusPill = document.getElementById("statusPill");
const propertyPanel = document.getElementById("propertyPanel");
const layerPanel = document.getElementById("layerPanel");
const undoBtn = document.getElementById("undoBtn");
const exportBtn = document.getElementById("exportBtn");
const saveProjectBtn = document.getElementById("saveProjectBtn");
const openProjectBtn = document.getElementById("openProjectBtn");
const exportSceneMenuBtn = document.getElementById("exportSceneMenuBtn");
const projectFileInput = document.getElementById("projectFileInput");
const fileMenuToggle = document.getElementById("fileMenuToggle");
const importMapBackgroundBtn = document.getElementById("importMapBackgroundBtn");
const mapBackgroundInput = document.getElementById("mapBackgroundInput");

const importExternalRefBtn = document.getElementById("importExternalRefBtn");
const externalRefInput = document.getElementById("externalRefInput");
const finishDrawBtn = document.getElementById("finishDrawBtn");
const applySettingsBtn = document.getElementById("applySettingsBtn");
const viewMode2dBtn = document.getElementById("viewMode2dBtn");
const viewMode3dBtn = document.getElementById("viewMode3dBtn");
const threeViewportEl = document.getElementById("threeViewport");
const transformBarEl = document.getElementById("transformBar");
const toolButtons = Array.from(document.querySelectorAll(".tool-btn"));
const transformButtons = Array.from(document.querySelectorAll(".transform-btn"));


const contextMenu = document.getElementById("contextMenu");
const optimizePanel = document.getElementById("optimizePanel");
const optimizeTolerance = document.getElementById("optimizeTolerance");
const optimizeCurrentCount = document.getElementById("optimizeCurrentCount");
const optimizeTargetCount = document.getElementById("optimizeTargetCount");
const optimizeApplyBtn = document.getElementById("optimizeApplyBtn");
const optimizeCancelBtn = document.getElementById("optimizeCancelBtn");
const closeOptimizeBtn = document.getElementById("closeOptimizeBtn");

const artLibPanel = document.getElementById("artLibPanel");
const toggleArtPanelBtn = document.getElementById("toggleArtPanelBtn");
const closeArtPanelBtn = document.getElementById("closeArtPanelBtn");
const mainArtLibGrid = document.getElementById("mainArtLibGrid");
const mainArtLibEmpty = document.getElementById("mainArtLibEmpty");
const mainImportLibBtn = document.getElementById("mainImportLibBtn");
const mainImportLibInput = document.getElementById("mainImportLibInput");
const ART_STORAGE_KEY = "art-library-elements";
const LEVEL_EDITOR_SYNC_EVENT = "level-editor:scene-updated";
const PROJECT_FILE_KIND = "editor-project";


let contextMenuTarget = null;
let contextMenuPoint = null;
let objectSeed = 1;
let externalRefSeed = 1;
let externalGroupSeed = 1;
let pointerState = null;
let suppressNextCanvasClick = false;
const propertyPanelFoldState = {
  summary: false,
  tips: false,
};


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
  selectedExternalRefIds: [],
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
  externalMarquee: null,
  view: {
    zoom: 1,
    initialized: false,
  },
  scene: {
    padding: SCENE_PADDING,
    mapOrigin: { x: 0, y: 0 },
    offset: { x: 0, y: 0 },
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  },


  layers: Object.fromEntries(LAYERS.map((layer, index) => [layer.id, { ...layer, visible: true, locked: false, order: index, color: layer.color }])),


  mapBackground: {
    dataUrl: null,
    opacity: 0.3,
    name: "绘制区域底图",
  },
  objects: [],
  externalRefs: [],
  externalRefGroups: [],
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

function normalizePositiveScale(value, fallback = 1) {
  const numeric = Math.abs(Number(value));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;
}

function clampTransformScale(value, min = MIN_TRANSFORM_SCALE, max = MAX_TRANSFORM_SCALE) {
  return clamp(normalizePositiveScale(value, min), min, max);
}

function deepClone(data) {
  return JSON.parse(JSON.stringify(data));
}


function roundPoint(point) {
  return {
    x: Number(point.x.toFixed(2)),
    y: Number(point.y.toFixed(2)),
  };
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
  return { r, g, b, css: `rgb(${r}, ${g}, ${b})` };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function makeId(prefix, seed) {
  return `${prefix}-${seed}`;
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

function build3DPreviewSnapshot() {
  const metrics = getGridMetrics(state.config);
  return {
    config: {
      mapWidth: metrics.mapWidth,
      mapHeight: metrics.mapHeight,
      gridSize: metrics.gridSize,
      pixelsPerUnit: metrics.pixelsPerUnit,
    },
    layers: deepClone(state.layers),
    objects: deepClone(state.objects),
    selectedObjectIds: [...state.selectedObjectIds],
    transformMode: state.transformMode,
  };
}

function notify3DPreview() {
  try {
    const snapshot = build3DPreviewSnapshot();
    window.dispatchEvent(new CustomEvent(LEVEL_EDITOR_SYNC_EVENT, { detail: snapshot }));
  } catch (error) {
    console.warn("3D 预览同步失败：", error);
  }
}

function selectObjectsFrom3D(ids) {
  state.activeTool = "edit";
  state.draft.points = [];
  state.draft.cursor = null;
  clearExternalSelection();
  setSelectedIds(Array.isArray(ids) ? ids : []);
  clearPointSelection();
  renderAll({ preserveView: true });
}

function apply3DObjectPatches(patches, { refreshUi = false } = {}) {
  let updatedCount = 0;

  (Array.isArray(patches) ? patches : []).forEach((patch) => {
    if (!patch?.id) {
      return;
    }
    const object = getObjectById(patch.id);
    if (!object) {
      return;
    }

    let changed = false;

    if (Array.isArray(patch.points) && patch.points.length) {
      const minPoints = TYPE_META[object.type].shape === "polygon" ? 3 : 2;
      if (patch.points.length >= minPoints) {
        object.points = patch.points.map((point) => roundPoint(clampPoint({
          x: Number(point?.x) || 0,
          y: Number(point?.y) || 0,
        })));
        syncSubPathsFromPoints(object);
        changed = true;
      }
    }

    if (patch.height !== undefined) {
      object.height = Math.max(0, Number(patch.height) || 0);
      changed = true;
    }

    if (changed) {
      updatedCount += 1;
    }
  });

  if (refreshUi && updatedCount) {
    renderPanels();
    updateToolButtons();
  }

  return updatedCount;
}

function commit3DChanges(statusMessage) {
  pushHistory();
  renderAll({ preserveView: true });
  if (statusMessage) {
    setStatus(statusMessage, true);
  }
}

function setTransformModeFrom3D(mode, { announce = false } = {}) {
  if (!TRANSFORM_META[mode]) {
    return;
  }
  state.activeTool = "edit";
  state.transformMode = mode;
  renderPanels();
  updateToolButtons();
  if (announce) {
    setStatus(`编辑模式已切换为：${TRANSFORM_META[mode].name}`, true);
  }
}

window.levelEditorBridge = {
  eventName: LEVEL_EDITOR_SYNC_EVENT,
  getSnapshot: build3DPreviewSnapshot,
  selectObjects: selectObjectsFrom3D,
  applyObjectPatches: apply3DObjectPatches,
  commitChanges: commit3DChanges,
  setTransformMode: setTransformModeFrom3D,
  duplicateSelection: duplicateSelectedObjects,
};




function getOrderedLayers() {
  return LAYERS.map((layer) => state.layers[layer.id])
    .filter(Boolean)
    .sort((a, b) => a.order - b.order);
}


function clampPoint(point) {
  const { width, height } = getCanvasPixelSize();
  return {
    x: clamp(Number(point.x) || 0, 0, width),
    y: clamp(Number(point.y) || 0, 0, height),
  };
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

  const total = points.reduce((accumulator, point) => {
    accumulator.x += point.x;
    accumulator.y += point.y;
    return accumulator;
  }, { x: 0, y: 0 });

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
  return roundPoint(clampPoint({
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  }));
}

function scalePoint(point, center, scale) {
  return roundPoint(clampPoint({
    x: center.x + (point.x - center.x) * scale,
    y: center.y + (point.y - center.y) * scale,
  }));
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
  const projection = { x: start.x + dx * t, y: start.y + dy * t };
  return { distance: pointDistance(point, projection), projection, t };
}

function sceneToViewPoint(scenePoint) {
  return {
    x: scenePoint.x + state.scene.offset.x,
    y: scenePoint.y + state.scene.offset.y,
  };
}

function viewToScenePoint(point) {
  return {
    x: point.x - state.scene.offset.x,
    y: point.y - state.scene.offset.y,
  };
}

function mapToScenePoint(mapPoint) {
  return {
    x: state.scene.mapOrigin.x + mapPoint.x,
    y: state.scene.mapOrigin.y + mapPoint.y,
  };
}

function sceneToMapPoint(scenePoint) {
  return {
    x: scenePoint.x - state.scene.mapOrigin.x,
    y: scenePoint.y - state.scene.mapOrigin.y,
  };
}

function getScenePoint(event) {
  const ctm = editorSvg.getScreenCTM();
  if (!ctm) {
    return { x: 0, y: 0 };
  }
  const svgPoint = editorSvg.createSVGPoint();
  svgPoint.x = event.clientX;
  svgPoint.y = event.clientY;
  const point = svgPoint.matrixTransform(ctm.inverse());
  return viewToScenePoint(point);
}

function getSvgPoint(event) {
  return clampPoint(sceneToMapPoint(getScenePoint(event)));
}

function getMapRectInScene() {
  const { width, height } = getCanvasPixelSize();
  return { x: state.scene.mapOrigin.x, y: state.scene.mapOrigin.y, width, height };
}

function isScenePointInsideMap(scenePoint) {
  const mapRect = getMapRectInScene();
  return scenePoint.x >= mapRect.x && scenePoint.x <= mapRect.x + mapRect.width && scenePoint.y >= mapRect.y && scenePoint.y <= mapRect.y + mapRect.height;
}

function formatObjectName(type, index) {
  return `${type}_${String(index).padStart(2, "0")}`;
}

function makeObjectName(type, collection = state.objects) {
  const normalizedType = TYPE_META[type] ? type : "land";
  const index = (Array.isArray(collection) ? collection : []).filter((item) => item?.type === normalizedType).length + 1;
  return formatObjectName(normalizedType, index);
}

function isLayerLocked(layerId) {
  return !!state.layers[layerId]?.locked;
}

function getLockedObjectNames(objects) {
  return (Array.isArray(objects) ? objects : []).filter((object) => object && isLayerLocked(object.layerId)).map((object) => object.name);
}

function renameObjectFromLayerPanel(objectId) {
  const object = getObjectById(objectId);
  if (!object) {
    return;
  }
  if (isLayerLocked(object.layerId)) {
    setStatus(`${getLayerName(object.layerId)} 已锁定，不能重命名 ${object.name}`, true);
    return;
  }

  const nextName = window.prompt("请输入对象名称", object.name);
  if (nextName === null) {
    return;
  }

  const trimmedName = nextName.trim();
  if (!trimmedName) {
    setStatus("对象名称不能为空", true);
    return;
  }
  if (trimmedName === object.name) {
    return;
  }

  object.name = trimmedName;
  pushHistory();
  renderAll({ preserveView: true });
  setStatus(`已重命名为：${object.name}`, true);
}

function toggleLayerLock(layerId) {
  const layerState = state.layers[layerId];
  if (!layerState) {
    return;
  }

  layerState.locked = !layerState.locked;

  if (layerState.locked) {
    const lockedObjectIds = new Set(state.objects.filter((object) => object.layerId === layerId).map((object) => object.id));
    if (TYPE_META[state.activeTool]?.layerId === layerId) {
      state.activeTool = "edit";
      state.draft.points = [];
      state.draft.cursor = null;
    }
    if (state.selectedObjectIds.some((id) => lockedObjectIds.has(id))) {
      setSelectedIds(state.selectedObjectIds.filter((id) => !lockedObjectIds.has(id)));
    }
    if (state.selectedPointKeys.length) {
      setSelectedPointKeys(state.selectedPointKeys.filter((key) => !lockedObjectIds.has(parsePointKey(key)?.objectId)));
    }
    if (pointerState && ["move-objects", "rotate-objects", "scale-objects", "height-scale-objects", "move-points", "continuous-draw"].includes(pointerState.type)) {
      pointerState = null;
    }

  }

  pushHistory();
  renderAll({ preserveView: true });
  setStatus(layerState.locked ? `${layerState.name} 已锁定` : `${layerState.name} 已解锁`, true);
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

function getExternalRefById(id) {
  return state.externalRefs.find((item) => item.id === id) || null;
}

function getExternalGroupById(id) {
  return state.externalRefGroups.find((item) => item.id === id) || null;
}

function getExternalGroupMembers(groupId) {
  return state.externalRefs.filter((ref) => ref.groupId === groupId);
}

function getSelectedObjects() {
  return state.selectedObjectIds.map((id) => getObjectById(id)).filter(Boolean);
}

function getSelectedExternalRefs() {
  return state.selectedExternalRefIds.map((id) => getExternalRefById(id)).filter(Boolean);
}

function isSelected(id) {
  return state.selectedObjectIds.includes(id);
}

function isExternalSelected(id) {
  return state.selectedExternalRefIds.includes(id);
}

function isPointSelected(key) {
  return state.selectedPointKeys.includes(key);
}

function clearMapSelection() {
  state.selectedObjectIds = [];
  state.selectedPointKeys = [];
}

function clearExternalSelection() {
  state.selectedExternalRefIds = [];
}

function clearSelection() {
  clearMapSelection();
  clearExternalSelection();
}

function setSelectedIds(ids) {
  clearExternalSelection();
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
  clearExternalSelection();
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

function setSelectedExternalRefIds(ids) {
  clearMapSelection();
  const expanded = new Set();
  ids.forEach((id) => {
    const ref = getExternalRefById(id);
    if (!ref) {
      return;
    }
    if (ref.groupId) {
      getExternalGroupMembers(ref.groupId).forEach((member) => expanded.add(member.id));
    } else {
      expanded.add(ref.id);
    }
  });
  state.selectedExternalRefIds = Array.from(expanded).filter((id) => getExternalRefById(id));
}

function getSelectedExternalGroupIds() {
  const groupIds = getSelectedExternalRefs().map((ref) => ref.groupId).filter(Boolean);
  return Array.from(new Set(groupIds));
}

function getSingleSelectedExternalGroup() {
  const groupIds = getSelectedExternalGroupIds();
  if (groupIds.length !== 1) {
    return null;
  }
  const members = getExternalGroupMembers(groupIds[0]);
  if (members.length !== state.selectedExternalRefIds.length) {
    return null;
  }
  return getExternalGroupById(groupIds[0]);
}

function isWholeGroupSelected(groupId) {
  const members = getExternalGroupMembers(groupId);
  return members.length > 0 && members.every((member) => isExternalSelected(member.id));
}

function cleanupExternalGroups() {
  const validGroupIds = new Set(state.externalRefs.map((ref) => ref.groupId).filter(Boolean));
  state.externalRefGroups = state.externalRefGroups.filter((group) => validGroupIds.has(group.id));
}

function snapshotState() {
  return deepClone({
    config: state.config,
    activeTool: state.activeTool,
    transformMode: state.transformMode,
    view: state.view,
    scene: state.scene,
    layers: state.layers,
    objects: state.objects,
    externalRefs: state.externalRefs,
    externalRefGroups: state.externalRefGroups,
    mapBackground: state.mapBackground,
    draftDefaults: state.draftDefaults,
    selectedObjectIds: state.selectedObjectIds,
    selectedPointKeys: state.selectedPointKeys,
    selectedExternalRefIds: state.selectedExternalRefIds,
    objectSeed,
    externalRefSeed,
    externalGroupSeed,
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
  state.view = deepClone(snapshot.view || { zoom: 1, initialized: false });
  state.scene = deepClone(snapshot.scene || { padding: { x: SCENE_PADDING, y: SCENE_PADDING }, mapOrigin: { x: 0, y: 0 }, offset: { x: 0, y: 0 }, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } });
  state.scene.padding = normalizeScenePadding(state.scene.padding);

  state.layers = deepClone(snapshot.layers);
  state.objects = deepClone(snapshot.objects).map((object) => ({
    ...object,
    height: clampHeightValue(object.height),
    width: object.type === "river" ? getRiverWidthValue(object) : object.width,
  }));

  state.externalRefs = deepClone(snapshot.externalRefs || []);
  state.externalRefGroups = deepClone(snapshot.externalRefGroups || []);
  state.mapBackground = deepClone(snapshot.mapBackground || { dataUrl: null, opacity: 0.3, name: "绘制区域底图" });
  state.draftDefaults = {
    ...deepClone(snapshot.draftDefaults || { height: 120 }),
    height: clampHeightValue(snapshot.draftDefaults?.height ?? 120),
  };

  setSelectedIds(snapshot.selectedObjectIds || []);
  setSelectedPointKeys(snapshot.selectedPointKeys || []);
  setSelectedExternalRefIds(snapshot.selectedExternalRefIds || []);
  objectSeed = snapshot.objectSeed || 1;
  externalRefSeed = snapshot.externalRefSeed || 1;
  externalGroupSeed = snapshot.externalGroupSeed || 1;
  state.draft.points = [];
  state.draft.cursor = null;
  state.marquee = null;
  state.externalMarquee = null;
  pointerState = null;
  syncInputsFromState();
  renderAll();
}

function closeFileMenu() {
  fileMenuToggle?.removeAttribute("open");
}

function switchViewMode(mode, { focusTarget = true } = {}) {
  if (!viewMode2dBtn || !viewMode3dBtn || !threeViewportEl) {
    return;
  }

  const nextMode = mode === "3d" ? "3d" : "2d";
  const activeElement = document.activeElement;
  if (activeElement instanceof HTMLElement) {
    activeElement.blur();
  }

  if (nextMode === "3d") {
    canvasScroll.style.display = "none";
    threeViewportEl.style.display = "flex";
    viewMode2dBtn.classList.remove("active");
    viewMode3dBtn.classList.add("active");
    if (transformBarEl) {
      transformBarEl.style.display = "none";
    }
    window.dispatchEvent(new CustomEvent("view-mode-changed", { detail: "3d" }));
    notify3DPreview();
    if (focusTarget) {
      threeViewportEl.focus();
    }
    return;
  }

  canvasScroll.style.display = "";
  threeViewportEl.style.display = "none";
  viewMode2dBtn.classList.add("active");
  viewMode3dBtn.classList.remove("active");
  if (transformBarEl) {
    transformBarEl.style.display = "";
  }
  window.dispatchEvent(new CustomEvent("view-mode-changed", { detail: "2d" }));
}

function toggleViewModeByTab() {
  const is3DActive = !!viewMode3dBtn?.classList.contains("active");
  switchViewMode(is3DActive ? "2d" : "3d");
}

function getFileTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}


function triggerJsonDownload(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function getDefaultLayerStateMap() {
  return Object.fromEntries(LAYERS.map((layer, index) => [layer.id, {
    ...layer,
    visible: true,
    order: index,
    color: layer.color,
  }]));
}

function getNextSeedFromItems(items, prefix) {
  return (Array.isArray(items) ? items : []).reduce((nextSeed, item) => {
    const id = String(item?.id || "");
    const marker = `${prefix}-`;
    if (!id.startsWith(marker)) {
      return nextSeed;
    }
    const numericPart = Number(id.slice(marker.length));
    if (!Number.isFinite(numericPart)) {
      return nextSeed;
    }
    return Math.max(nextSeed, numericPart + 1);
  }, 1);
}

function normalizeProjectSnapshot(source) {
  if (!source || typeof source !== "object") {
    throw new Error("invalid-project");
  }

  const metrics = getGridMetrics({
    ...state.config,
    ...(source.config || {}),
  });

  const incomingLayers = Array.isArray(source.layers)
    ? Object.fromEntries(source.layers.map((layer, index) => [layer.id, {
      ...layer,
      order: Number.isFinite(Number(layer?.order)) ? Number(layer.order) : index,
    }]))
    : (source.layers && typeof source.layers === "object" ? source.layers : {});

  const layers = Object.fromEntries(LAYERS.map((layer, index) => {
    const incoming = incomingLayers[layer.id] || {};
    return [layer.id, {
      ...layer,
      ...(incoming && typeof incoming === "object" ? incoming : {}),
      id: layer.id,
      name: incoming.name || layer.name,
      visible: incoming.visible !== undefined ? !!incoming.visible : true,
      order: Number.isFinite(Number(incoming.order)) ? Number(incoming.order) : index,
      color: incoming.color || layer.color,
    }];
  }));

  const objectNameCounters = {};
  const objects = (Array.isArray(source.objects) ? source.objects : []).map((object, index) => {
    const normalizedType = TYPE_META[object?.type] ? object.type : "land";
    objectNameCounters[normalizedType] = (objectNameCounters[normalizedType] || 0) + 1;
    return {
      ...deepClone(object || {}),
      id: object?.id || makeId("obj", index + 1),
      name: object?.name || formatObjectName(normalizedType, objectNameCounters[normalizedType]),
      type: normalizedType,
      layerId: LAYERS.some((layer) => layer.id === object?.layerId) ? object.layerId : TYPE_META[normalizedType].layerId,
      color: object?.color || TYPE_META[normalizedType].color,
      height: clampHeightValue(object?.height),
      width: normalizedType === "river" ? getRiverWidthValue(object) : object?.width,
      points: Array.isArray(object?.points)


        ? object.points.map((point) => roundPoint(clampPoint({
          x: Number(point?.x) || 0,
          y: Number(point?.y) || 0,
        })))
        : [],
    };
  }).filter((object) => object.points.length >= 2);

  const externalRefs = (Array.isArray(source.externalRefs) ? source.externalRefs : []).map((ref, index) => ({
    ...deepClone(ref || {}),
    id: ref?.id || makeId("ext-ref", index + 1),
    name: ref?.name || `外图 ${index + 1}`,
    x: Number(ref?.x) || 0,
    y: Number(ref?.y) || 0,
    width: Math.max(EXTERNAL_REF_MIN_SIZE, Number(ref?.width) || EXTERNAL_REF_MIN_SIZE),
    height: Math.max(EXTERNAL_REF_MIN_SIZE, Number(ref?.height) || EXTERNAL_REF_MIN_SIZE),
    opacity: clamp(Number(ref?.opacity) || 1, 0.05, 1),
    rotation: Number(ref?.rotation) || 0,
    groupId: ref?.groupId || null,
  }));

  const externalRefGroups = (Array.isArray(source.externalRefGroups) ? source.externalRefGroups : []).map((group, index) => ({
    ...deepClone(group || {}),
    id: group?.id || makeId("ext-group", index + 1),
    name: group?.name || `外图组 ${index + 1}`,
  }));

  const validObjectIds = new Set(objects.map((object) => object.id));
  const validExternalRefIds = new Set(externalRefs.map((ref) => ref.id));
  const defaultLayerState = getDefaultLayerStateMap();

  return {
    config: {
      ...state.config,
      ...(source.config || {}),
      mapWidth: metrics.mapWidth,
      mapHeight: metrics.mapHeight,
      gridSize: metrics.gridSize,
      pixelsPerUnit: Math.max(0.01, Number(source.config?.pixelsPerUnit) || state.config.pixelsPerUnit),
      gridLineWidth: clamp(Number(source.config?.gridLineWidth) || state.config.gridLineWidth, 0.5, 8),
    },
    activeTool: TYPE_META[source.activeTool] ? source.activeTool : "edit",
    transformMode: TRANSFORM_META[source.transformMode] ? source.transformMode : "move",
    view: source.view && typeof source.view === "object"
      ? {
        zoom: clamp(Number(source.view.zoom) || 1, MIN_CANVAS_ZOOM, MAX_CANVAS_ZOOM),
        initialized: !!source.view.initialized,
      }

      : { zoom: 1, initialized: false },
    scene: source.scene && typeof source.scene === "object"
      ? deepClone(source.scene)
      : { padding: SCENE_PADDING, mapOrigin: { x: 0, y: 0 }, offset: { x: 0, y: 0 }, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } },
    layers: {
      ...defaultLayerState,
      ...layers,
    },
    objects,
    externalRefs,
    externalRefGroups,
    mapBackground: {
      dataUrl: null,
      opacity: 0.3,
      name: "绘制区域底图",
      ...(source.mapBackground && typeof source.mapBackground === "object" ? deepClone(source.mapBackground) : {}),
    },
    draftDefaults: {
      height: clampHeightValue(source.draftDefaults?.height ?? 120),
    },
    selectedObjectIds: (Array.isArray(source.selectedObjectIds) ? source.selectedObjectIds : []).filter((id) => validObjectIds.has(id)),
    selectedPointKeys: Array.isArray(source.selectedPointKeys) ? source.selectedPointKeys : [],
    selectedExternalRefIds: (Array.isArray(source.selectedExternalRefIds) ? source.selectedExternalRefIds : []).filter((id) => validExternalRefIds.has(id)),
    objectSeed: Math.max(Number(source.objectSeed) || 1, getNextSeedFromItems(objects, "obj")),
    externalRefSeed: Math.max(Number(source.externalRefSeed) || 1, getNextSeedFromItems(externalRefs, "ext-ref")),
    externalGroupSeed: Math.max(Number(source.externalGroupSeed) || 1, getNextSeedFromItems(externalRefGroups, "ext-group")),
  };
}

function parseProjectFileData(data) {
  if (!data || typeof data !== "object") {
    throw new Error("invalid-project-file");
  }

  if (data.kind === PROJECT_FILE_KIND && data.snapshot) {
    return normalizeProjectSnapshot(data.snapshot);
  }

  if (data.snapshot && typeof data.snapshot === "object") {
    return normalizeProjectSnapshot(data.snapshot);
  }

  if (data.config && Array.isArray(data.objects)) {
    return normalizeProjectSnapshot({
      config: data.config,
      activeTool: data.editor?.activeTool ?? data.activeTool,
      transformMode: data.editor?.transformMode ?? data.transformMode,
      view: data.view,
      scene: data.scene,
      layers: data.layers,
      objects: data.objects,
      externalRefs: data.externalRefs,
      externalRefGroups: data.externalRefGroups,
      mapBackground: data.mapBackground,
      draftDefaults: data.draftDefaults,
      selectedObjectIds: data.selectedObjectIds,
      selectedPointKeys: data.selectedPointKeys,
      selectedExternalRefIds: data.selectedExternalRefIds,
      objectSeed: data.objectSeed,
      externalRefSeed: data.externalRefSeed,
      externalGroupSeed: data.externalGroupSeed,
    });
  }

  throw new Error("invalid-project-file");
}

function saveProjectFile() {
  const payload = {
    app: "game-level-topview-editor",
    kind: PROJECT_FILE_KIND,
    version: "1.0.0",
    savedAt: new Date().toISOString(),
    snapshot: snapshotState(),
  };
  triggerJsonDownload(payload, `地图工程-${getFileTimestamp()}.json`);
  closeFileMenu();
  setStatus("工程文件已保存", true);
}

async function openProjectFile(file) {
  if (!file) {
    return;
  }

  const text = await file.text();
  const data = JSON.parse(text);
  const snapshot = parseProjectFileData(data);
  restoreSnapshot(snapshot);
  state.history = [snapshotState()];
  undoBtn.disabled = true;
  closeFileMenu();
  setStatus(`已打开工程：${file.name}`, true);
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
    return "正在平移场景";
  }

  const selectedExternalRefs = getSelectedExternalRefs();
  if (selectedExternalRefs.length) {
    const singleGroup = getSingleSelectedExternalGroup();
    if (singleGroup) {
      return `外图组 · ${singleGroup.name} · ${selectedExternalRefs.length} 张图 · W移动 / R缩放`;
    }
    if (selectedExternalRefs.length === 1) {
      return `外部参考图 · ${selectedExternalRefs[0].name} · W移动 / R缩放`;
    }
    return `外部参考图 · 已选 ${selectedExternalRefs.length} 张 · Alt+G 打组或解组`;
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

function isObjectTransformInteraction(type = pointerState?.type) {
  return ["move-objects", "rotate-objects", "scale-objects", "height-scale-objects"].includes(type);
}

function getInteractionCursor() {
  if (!pointerState) {
    return "";
  }
  switch (pointerState.type) {
    case "move-objects":
    case "rotate-objects":
    case "move-points":
    case "move-external":
      return "grabbing";
    case "scale-objects":
    case "scale-external":
      return "nwse-resize";
    case "height-scale-objects":
      return "ns-resize";
    default:
      return "";
  }
}

function syncInteractionUiState() {
  objectLayer.style.pointerEvents = isObjectTransformInteraction() ? "none" : "auto";
  editorSvg.style.cursor = getInteractionCursor();
}

function getShapeStyle(object) {

  const heightValue = Math.max(Number(object.height) || 0, 0);
  const emphasis = clamp(heightValue / 240, 0, 0.9);
  const heightLighten = emphasis * 28;
  const dark42 = shiftColor(object.color, -42).css;
  const dark44 = shiftColor(object.color, -44).css;
  const dark70 = shiftColor(object.color, -70).css;
  const landShade = shiftColor(object.color, heightLighten * 0.35);
  const mountainShade = shiftColor(object.color, -45 + heightLighten);
  const lakeShade = shiftColor(object.color, heightLighten * 0.45);
  const riverShade = shiftColor(object.color, heightLighten * 0.3).css;
  const routeShade = shiftColor(object.color, heightLighten * 0.55).css;

  if (object.type === "land") {
    return {
      fill: `rgba(${landShade.r}, ${landShade.g}, ${landShade.b}, 0.9)`,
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
      fill: `rgba(${lakeShade.r}, ${lakeShade.g}, ${lakeShade.b}, 0.72)`,
      stroke: dark44,
      strokeWidth: 2 + emphasis * 0.8,
      dasharray: "",
    };
  }
  if (object.type === "river") {
    const riverWidthPx = Math.max(getRiverWidthValue(object) * state.config.pixelsPerUnit, 2.4);
    return { fill: "none", stroke: riverShade, strokeWidth: riverWidthPx, dasharray: "" };
  }

  return { fill: "none", stroke: routeShade, strokeWidth: 2.6 + heightValue / 160, dasharray: "10 8" };
}


function normalizeScenePadding(padding = state.scene.padding) {
  if (typeof padding === "number") {
    return { x: padding, y: padding };
  }
  return {
    x: Math.max(0, Number(padding?.x) || SCENE_PADDING),
    y: Math.max(0, Number(padding?.y) || SCENE_PADDING),
  };
}

function getMapCenterInScene() {
  const mapRect = getMapRectInScene();
  return {
    x: mapRect.x + mapRect.width / 2,
    y: mapRect.y + mapRect.height / 2,
  };
}

function computeSceneBounds(scenePadding = state.scene.padding) {
  const { x: paddingX, y: paddingY } = normalizeScenePadding(scenePadding);
  const mapRect = getMapRectInScene();
  const mapCenter = getMapCenterInScene();
  let halfWidth = mapRect.width / 2 + paddingX;
  let halfHeight = mapRect.height / 2 + paddingY;

  state.externalRefs.forEach((ref) => {
    halfWidth = Math.max(
      halfWidth,
      Math.abs(ref.x - paddingX - mapCenter.x),
      Math.abs(ref.x + ref.width + paddingX - mapCenter.x),
    );
    halfHeight = Math.max(
      halfHeight,
      Math.abs(ref.y - paddingY - mapCenter.y),
      Math.abs(ref.y + ref.height + paddingY - mapCenter.y),
    );
  });

  return {
    minX: Math.floor(mapCenter.x - halfWidth),
    minY: Math.floor(mapCenter.y - halfHeight),
    maxX: Math.ceil(mapCenter.x + halfWidth),
    maxY: Math.ceil(mapCenter.y + halfHeight),
  };
}

function centerViewportOnScenePoint(scenePoint) {
  const viewPoint = sceneToViewPoint(scenePoint);
  canvasScroll.scrollLeft = Math.max(0, Math.round(viewPoint.x * state.view.zoom - canvasScroll.clientWidth / 2));
  canvasScroll.scrollTop = Math.max(0, Math.round(viewPoint.y * state.view.zoom - canvasScroll.clientHeight / 2));
}

function centerViewportOnMap() {
  requestAnimationFrame(() => {
    centerViewportOnScenePoint(getMapCenterInScene());
  });
}

function renderCanvasMeta({ preserveView = false } = {}) {
  const previousOffset = { ...state.scene.offset };
  const bounds = computeSceneBounds();
  const sceneWidth = Math.max(1, bounds.maxX - bounds.minX);
  const sceneHeight = Math.max(1, bounds.maxY - bounds.minY);
  const nextOffset = { x: -bounds.minX, y: -bounds.minY };
  const zoomPercent = Math.round(state.view.zoom * 100);
  const metrics = getGridMetrics(state.config);

  state.scene.bounds = bounds;
  state.scene.offset = nextOffset;


  sceneRoot.setAttribute("transform", `translate(${nextOffset.x} ${nextOffset.y})`);

  mapRoot.setAttribute("transform", `translate(${state.scene.mapOrigin.x} ${state.scene.mapOrigin.y})`);
  editorSvg.setAttribute("viewBox", `0 0 ${sceneWidth} ${sceneHeight}`);
  editorSvg.setAttribute("width", sceneWidth);
  editorSvg.setAttribute("height", sceneHeight);
  editorSvg.style.width = `${Math.round(sceneWidth * state.view.zoom)}px`;
  editorSvg.style.height = `${Math.round(sceneHeight * state.view.zoom)}px`;

  if (preserveView) {
    canvasScroll.scrollLeft += (nextOffset.x - previousOffset.x) * state.view.zoom;
    canvasScroll.scrollTop += (nextOffset.y - previousOffset.y) * state.view.zoom;
  }

  canvasMeta.textContent = `${metrics.mapWidth} × ${metrics.mapHeight} 地图单位 · 格子大小 ${metrics.gridSize} · 场景 ${sceneWidth} × ${sceneHeight} px · 视图缩放 ${zoomPercent}%`;
}

function ensureInitialViewport() {
  if (state.view.initialized) {
    return;
  }
  state.view.initialized = true;
  centerViewportOnMap();
}


function renderMapBackground() {
  mapBackgroundLayer.innerHTML = "";
  const { width, height } = getCanvasPixelSize();

  mapBackgroundLayer.appendChild(createSvgElement("rect", {
    x: 0,
    y: 0,
    width,
    height,
    fill: "#2a2a2e",
    rx: 18,
    ry: 18,
  }));

  if (!state.mapBackground.dataUrl) {
    return;
  }

  const image = createSvgElement("image", {
    x: 0,
    y: 0,
    width,
    height,
    opacity: state.mapBackground.opacity,
    preserveAspectRatio: "xMidYMid meet",
    "pointer-events": "none",
  });
  image.setAttribute("href", state.mapBackground.dataUrl);
  image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", state.mapBackground.dataUrl);
  mapBackgroundLayer.appendChild(image);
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

  for (let col = 0; col <= cols; col += 1) {
    const x = col * cellPx;
    const major = col % 5 === 0;
    gridLayer.appendChild(createSvgElement("line", {
      x1: x,
      y1: 0,
      x2: x,
      y2: height,
      stroke: major ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.15)",
      "stroke-width": major ? gridLineWidth * 1.35 : gridLineWidth,
    }));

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
    gridLayer.appendChild(createSvgElement("line", {
      x1: 0,
      y1: y,
      x2: width,
      y2: y,
      stroke: major ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.15)",
      "stroke-width": major ? gridLineWidth * 1.35 : gridLineWidth,
    }));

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

  gridLayer.appendChild(createSvgElement("rect", {
    x: 1.5,
    y: 1.5,
    width: Math.max(width - 3, 0),
    height: Math.max(height - 3, 0),
    fill: "none",
    stroke: "rgba(255,255,255,0.25)",
    "stroke-width": 3,
    rx: 18,
    ry: 18,
  }));
}

function getExternalRefRect(ref) {
  return {
    minX: ref.x,
    minY: ref.y,
    maxX: ref.x + ref.width,
    maxY: ref.y + ref.height,
    width: ref.width,
    height: ref.height,
  };
}

function computeExternalSelectionBBox(refs = getSelectedExternalRefs()) {
  if (!refs.length) {
    return null;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  refs.forEach((ref) => {
    minX = Math.min(minX, ref.x);
    minY = Math.min(minY, ref.y);
    maxX = Math.max(maxX, ref.x + ref.width);
    maxY = Math.max(maxY, ref.y + ref.height);
  });
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
  };
}

function renderExternalRefs() {
  externalRefLayer.innerHTML = "";

  state.externalRefs.forEach((ref) => {
    const group = createSvgElement("g", { "data-external-ref-id": ref.id });
    const draggingSelectedRef = pointerState?.type === "move-external" && isExternalSelected(ref.id);
    const externalCursor = state.activeTool === "edit" ? (draggingSelectedRef ? "grabbing" : "grab") : "default";
    const shadow = createSvgElement("rect", {
      x: ref.x - 8,
      y: ref.y - 8,
      width: ref.width + 16,
      height: ref.height + 16,
      rx: 18,
      ry: 18,
      fill: "rgba(15,23,42,0.28)",
      opacity: isExternalSelected(ref.id) ? 0.22 : 0.14,
      filter: "drop-shadow(0 16px 24px rgba(0,0,0,0.28))",
      "pointer-events": "none",
    });

    const image = createSvgElement("image", {
      x: ref.x,
      y: ref.y,
      width: ref.width,
      height: ref.height,
      opacity: ref.opacity,
      rx: 16,
      ry: 16,
      preserveAspectRatio: "none",
      cursor: externalCursor,
      "pointer-events": "none",
      "data-external-ref-id": ref.id,
    });
    image.setAttribute("href", ref.dataUrl);
    image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", ref.dataUrl);

    const moveHit = createSvgElement("rect", {
      x: ref.x,
      y: ref.y,
      width: ref.width,
      height: ref.height,
      rx: 16,
      ry: 16,
      fill: "rgba(255,255,255,0.001)",
      cursor: externalCursor,
      "data-external-ref-id": ref.id,
    });

    const frame = createSvgElement("rect", {

      x: ref.x,
      y: ref.y,
      width: ref.width,
      height: ref.height,
      rx: 16,
      ry: 16,
      fill: "none",
      stroke: isExternalSelected(ref.id) ? "rgba(96,165,250,0.98)" : "rgba(255,255,255,0.12)",
      "stroke-width": isExternalSelected(ref.id) ? 2.4 : 1.2,
      "pointer-events": "none",
    });
    if (isExternalSelected(ref.id)) {
      frame.style.filter = "drop-shadow(0 0 8px rgba(96,165,250,0.92)) drop-shadow(0 0 16px rgba(96,165,250,0.4))";
    }


    const nameBg = createSvgElement("rect", {
      x: ref.x + 10,
      y: ref.y + 10,
      width: Math.max(88, ref.name.length * 8 + 20),
      height: 24,
      rx: 12,
      ry: 12,
      fill: "rgba(15,23,42,0.72)",
      "pointer-events": "none",
    });
    const label = createSvgElement("text", {
      x: ref.x + 18,
      y: ref.y + 26,
      fill: "white",
      "font-size": 12,
      "font-weight": 700,
      "pointer-events": "none",
    });
    const groupName = ref.groupId ? ` · ${getExternalGroupById(ref.groupId)?.name || "分组"}` : "";
    label.textContent = `${ref.name}${groupName}`;

    group.append(shadow, image, moveHit, frame, nameBg, label);

    group.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }
      if (state.activeTool !== "edit") {
        setStatus("请先切换到编辑模式，再调整外部参考图", true);
        return;
      }
      if (state.modifiers.q) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      startExternalSelectionAndTransform(event, ref.id);
    });


    group.addEventListener("click", (event) => {
      event.stopPropagation();
    });

    externalRefLayer.appendChild(group);
  });
}

function renderDraftOverlay() {
  if (!state.draft.points.length || state.activeTool === "edit") {
    return;
  }

  const toolMeta = TYPE_META[state.activeTool];
  const previewPoints = state.draft.cursor ? [...state.draft.points, state.draft.cursor] : state.draft.points;
  const isPolygon = toolMeta.shape === "polygon";
  const zoom = Math.max(state.view.zoom, MIN_CANVAS_ZOOM);
  const draftStrokeWidth = 2.2 / zoom;
  const draftDashX = 8 / zoom;
  const draftDashY = 6 / zoom;
  const draftPointRadius = 4 / zoom;
  const draftPointStroke = 1.8 / zoom;
  const draftLabelOffsetX = 8 / zoom;
  const draftLabelOffsetY = 8 / zoom;
  const draftLabelFontSize = 11 / zoom;
  overlayLayer.appendChild(createSvgElement(isPolygon && previewPoints.length > 2 ? "polygon" : "polyline", {
    points: pointsToAttribute(previewPoints),
    fill: isPolygon && previewPoints.length > 2 ? rgba(toolMeta.color, 0.22) : "none",
    stroke: toolMeta.color,
    "stroke-width": draftStrokeWidth,
    "stroke-dasharray": `${draftDashX} ${draftDashY}`,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
    opacity: 0.95,
  }));

  state.draft.points.forEach((point, index) => {
    overlayLayer.appendChild(createSvgElement("circle", {
      cx: point.x,
      cy: point.y,
      r: draftPointRadius,
      fill: "white",
      stroke: toolMeta.color,
      "stroke-width": draftPointStroke,
    }));

    const label = createSvgElement("text", {
      x: point.x + draftLabelOffsetX,
      y: point.y - draftLabelOffsetY,
      fill: shiftColor(toolMeta.color, -38).css,
      "font-size": draftLabelFontSize,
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

  overlayLayer.appendChild(createSvgElement("rect", {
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
  }));

  overlayLayer.appendChild(createSvgElement("circle", {
    cx: center.x,
    cy: center.y,
    r: 5,
    fill: "#2563eb",
    stroke: "white",
    "stroke-width": 2,
    "pointer-events": "none",
  }));

  const badgeWidth = Math.max(118, label.length * 8.4);
  overlayLayer.appendChild(createSvgElement("rect", {
    x: center.x - badgeWidth / 2,
    y: bbox.minY - 44,
    width: badgeWidth,
    height: 24,
    rx: 12,
    ry: 12,
    fill: "rgba(37,99,235,0.86)",
    "pointer-events": "none",
  }));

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
  if (state.activeTool !== "edit" || state.modifiers.alt || !selectedObjects.length || state.selectedExternalRefIds.length) {
    return;
  }
  if (pointerState && ["move-objects", "rotate-objects", "scale-objects", "height-scale-objects"].includes(pointerState.type)) {
    return;
  }


  const zoom = Math.max(state.view.zoom, 0.35);

  selectedObjects.forEach((object) => {
    if (!state.layers[object.layerId]?.visible) {
      return;
    }

    // 根据物体包围盒和点数量计算自适应缩放因子
    const bbox = computeBoundingBox(object.points);
    const bboxSize = Math.max(bbox.width, bbox.height, 1);
    const pointCount = object.points.length;
    // 物体在屏幕上的像素大小
    const screenSize = bboxSize * zoom;
    // 理想情况下每个点占的屏幕空间（直径）
    const spacePerPoint = screenSize / Math.max(pointCount, 1);
    // 基准直径（未选中时 5.6*2=11.2 像素）
    const baseDiameter = 11.2;
    // 如果每个点的空间不够放下基准直径，就按比例缩小
    const densityScale = spacePerPoint < baseDiameter ? clamp(spacePerPoint / baseDiameter, 0.25, 1) : 1;

    object.points.forEach((point, pointIndex) => {
      const key = makePointKey(object.id, pointIndex);
      const selected = isPointSelected(key);
      const baseR = selected ? 6.6 : 5.6;
      const r = baseR * densityScale / zoom;
      const sw = 2.2 * densityScale / zoom;
      const handle = createSvgElement("circle", {
        cx: point.x,
        cy: point.y,
        r: r,
        fill: selected ? "#ef4444" : "white",
        stroke: selected ? "#991b1b" : "#2563eb",
        "stroke-width": sw,
        class: `handle-point${selected ? " selected" : ""}`,
      });

      handle.addEventListener("click", (event) => {
        event.stopPropagation();
      });

      handle.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || state.modifiers.q) {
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
  overlayLayer.appendChild(createSvgElement("rect", {
    x: rect.left,
    y: rect.top,
    width: Math.max(rect.width, 1),
    height: Math.max(rect.height, 1),
    fill: "rgba(37,99,235,0.12)",
    stroke: state.marquee.mode === "points" ? "rgba(239,68,68,0.85)" : "rgba(37,99,235,0.85)",
    "stroke-width": 1.8,
    "stroke-dasharray": "8 6",
    "pointer-events": "none",
  }));
}

function renderSceneOverlay() {
  sceneOverlayLayer.innerHTML = "";
  sceneOverlayLayer.setAttribute("pointer-events", "none");

  const selectedExternalRefs = getSelectedExternalRefs();
  if (selectedExternalRefs.length && state.activeTool === "edit") {
    const bbox = computeExternalSelectionBBox(selectedExternalRefs);
    const zoom = Math.max(state.view.zoom, 0.35);
    const visibleRadius = 6.2 / zoom;
    const glowRadius = 12 / zoom;
    const hitRadius = 24 / zoom;

    const selectionFrame = createSvgElement("rect", {
      x: bbox.minX,
      y: bbox.minY,
      width: Math.max(bbox.width, 1),
      height: Math.max(bbox.height, 1),
      rx: 16 / zoom,
      ry: 16 / zoom,
      fill: "none",
      stroke: "rgba(96,165,250,0.94)",
      "stroke-width": 2 / zoom,
      "pointer-events": "none",
    });
    selectionFrame.style.filter = "drop-shadow(0 0 8px rgba(96,165,250,0.5))";
    sceneOverlayLayer.appendChild(selectionFrame);

    getExternalResizeHandles(bbox).forEach((handleMeta) => {
      const hitArea = createSvgElement("circle", {
        cx: handleMeta.x,
        cy: handleMeta.y,
        r: hitRadius,
        fill: "rgba(255,255,255,0.001)",
        cursor: handleMeta.cursor,
        "pointer-events": "all",
      });
      hitArea.addEventListener("click", (event) => {
        event.stopPropagation();
      });
      hitArea.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        startExternalResizeFromHandle(event, handleMeta.id);
      });
      sceneOverlayLayer.appendChild(hitArea);

      const handleGlow = createSvgElement("circle", {
        cx: handleMeta.x,
        cy: handleMeta.y,
        r: glowRadius,
        fill: "rgba(255,255,255,0.28)",
        "pointer-events": "none",
      });
      handleGlow.style.filter = "drop-shadow(0 0 10px rgba(255,255,255,0.68))";
      sceneOverlayLayer.appendChild(handleGlow);

      const handle = createSvgElement("circle", {
        cx: handleMeta.x,
        cy: handleMeta.y,
        r: visibleRadius,
        fill: "#ffffff",
        stroke: "rgba(37,99,235,0.9)",
        "stroke-width": 2 / zoom,
        "pointer-events": "none",
      });
      handle.style.filter = "drop-shadow(0 0 6px rgba(255,255,255,0.96))";
      sceneOverlayLayer.appendChild(handle);
    });
  }

  if (state.externalMarquee) {



    const rect = getRectFromPoints(state.externalMarquee.start, state.externalMarquee.current);
    sceneOverlayLayer.appendChild(createSvgElement("rect", {
      x: rect.left,
      y: rect.top,
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
      fill: "rgba(96,165,250,0.12)",
      stroke: "rgba(96,165,250,0.95)",
      "stroke-width": 1.8,
      "stroke-dasharray": "10 6",
      "pointer-events": "none",
    }));
  }
}

function renderOverlay() {
  overlayLayer.innerHTML = "";
  renderDraftOverlay();
  if (state.activeTool === "edit" && !state.selectedExternalRefIds.length) {
    const selectedObjects = getSelectedObjects().filter((object) => state.layers[object.layerId]?.visible && !isLayerLocked(object.layerId));
    renderSelectionFrame(selectedObjects);
    renderPointHandles(selectedObjects);
  }
  renderMarquee();
}

function applySelectionFromClick(id, additive) {
  if (!id) {
    return;
  }
  const object = getObjectById(id);
  if (object && isLayerLocked(object.layerId)) {
    setStatus(`${getLayerName(object.layerId)} 已锁定，不能选中 ${object.name}`, true);
    return;
  }
  clearExternalSelection();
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

  getOrderedLayers().forEach((layerState) => {
    const layer = layerState;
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
            "fill-rule": "nonzero",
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
        element.style.cursor = state.activeTool === "edit"
          ? (isLayerLocked(object.layerId) ? "not-allowed" : (state.modifiers.q ? "crosshair" : "pointer"))
          : "crosshair";

        element.addEventListener("click", (event) => {
          event.stopPropagation();
        });

        element.addEventListener("pointerdown", (event) => {
          if (event.button !== 0 || state.modifiers.q) {
            return;
          }
          if (state.activeTool !== "edit") {
            return;
          }
          event.stopPropagation();
          if (isLayerLocked(object.layerId)) {
            setStatus(`${getLayerName(object.layerId)} 已锁定，不能编辑 ${object.name}`, true);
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
          if (isLayerLocked(object.layerId)) {
            setStatus(`${getLayerName(object.layerId)} 已锁定，不能进入 ${object.name} 的编辑模式`, true);
            return;
          }
          enterEditMode([object.id], `已进入编辑模式：${object.name}`);
        });

        element.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (isLayerLocked(object.layerId)) {
            setStatus(`${getLayerName(object.layerId)} 已锁定，不能打开 ${object.name} 的编辑菜单`, true);
            return;
          }
          if (state.activeTool !== "edit") {
            setStatus("请先双击对象进入编辑模式，再右键使用菜单", true);
            return;
          }
          if (!isSelected(object.id)) {
            setSelectedIds([object.id]);
            clearPointSelection();
            renderAll();
          }
          const canvasRect = canvasScroll.closest(".canvas-panel").getBoundingClientRect();
          const menuX = event.clientX - canvasRect.left;
          const menuY = event.clientY - canvasRect.top;
          showContextMenu(menuX, menuY, object.id, getSvgPoint(event));
        });


        shapeGroup.appendChild(element);

        if (singleSelectedId === object.id && layerState.visible) {
          const center = computeCenter(object.points);
          const badgeText = object.type === "river"
            ? `${object.name} · 宽度 ${formatRiverWidthValue(getRiverWidthValue(object))} · 高度 ${formatHeightValue(object.height)}`
            : `${object.name} · 高度 ${formatHeightValue(object.height)}`;

          const badgeWidth = Math.max(120, badgeText.length * 9.4);
          const labelGroup = createSvgElement("g", { "pointer-events": "none" });
          labelGroup.appendChild(createSvgElement("rect", {
            x: center.x - badgeWidth / 2,
            y: center.y - 36,
            width: badgeWidth,
            height: 24,
            rx: 12,
            ry: 12,
            fill: "rgba(15,23,42,0.72)",
          }));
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

function getSelectedTypeSummary(objects) {
  return Array.from(new Set(objects.map((item) => TYPE_META[item.type].name))).join("、");
}

function clampHeightValue(value) {
  return clamp(Math.round(Number(value) || 0), 0, HEIGHT_SLIDER_MAX);
}

function clampRiverWidthValue(value) {
  const numeric = Number(value);
  const normalized = Number.isFinite(numeric) ? Math.round(numeric * 10) / 10 : DEFAULT_RIVER_WIDTH;
  return clamp(normalized, MIN_RIVER_WIDTH, MAX_RIVER_WIDTH);
}

function getRiverWidthValue(object) {
  return clampRiverWidthValue(object?.width ?? DEFAULT_RIVER_WIDTH);
}

function formatHeightValue(value) {
  return `${clampHeightValue(value).toLocaleString("en-US")}m`;
}

function formatRiverWidthValue(value) {
  const width = clampRiverWidthValue(value);
  return `${Number.isInteger(width) ? width.toFixed(0) : width.toFixed(1).replace(/\.0$/, "")}m`;
}

function getObjectMetricText(object) {
  if (!object) {
    return "";
  }
  const parts = [TYPE_META[object.type].name];
  if (object.type === "river") {
    parts.push(`宽度 ${formatRiverWidthValue(getRiverWidthValue(object))}`);
  }
  parts.push(`高度 ${formatHeightValue(object.height)}`);
  return parts.join(" · ");
}

function getRiverWidthFieldMarkup({ id, label, value, displayText = null, extraClass = "" }) {
  return `
    <div class="property-field${extraClass ? ` ${extraClass}` : ""}">
      <label for="${id}">${label}</label>
      <input id="${id}" type="number" min="${MIN_RIVER_WIDTH}" max="${MAX_RIVER_WIDTH}" step="0.5" value="${clampRiverWidthValue(value)}" />
      <div class="badge-line" data-river-width-value-for="${id}">${displayText || formatRiverWidthValue(value)}</div>
    </div>
  `;
}

function syncRiverWidthFieldPresentation(inputEl, customText = null) {
  if (!inputEl) {
    return;
  }
  const valueEl = document.querySelector(`[data-river-width-value-for="${inputEl.id}"]`);
  if (valueEl) {
    valueEl.textContent = customText || formatRiverWidthValue(inputEl.value);
  }
}

function applyRiverWidthToObjects(targetObjects, nextValue) {
  const width = clampRiverWidthValue(nextValue);
  targetObjects.filter((object) => object?.type === "river").forEach((object) => {
    object.width = width;
  });
  return width;
}

function getHeightSliderFieldMarkup({ id, label, value, displayText = null, extraClass = "" }) {

  return `
    <div class="property-field height-slider-field${extraClass ? ` ${extraClass}` : ""}">
      <div class="height-slider-head">
        <label for="${id}">${label}</label>
        <span class="height-slider-value" data-height-value-for="${id}">${displayText || formatHeightValue(value)}</span>
      </div>
      <input id="${id}" class="design-slider height-slider-input" type="range" min="0" max="${HEIGHT_SLIDER_MAX}" step="1" value="${clampHeightValue(value)}" />
    </div>
  `;
}

function syncHeightSliderPresentation(inputEl, customText = null) {
  if (!inputEl) {
    return;
  }
  const min = Number(inputEl.min) || 0;
  const max = Number(inputEl.max) || 100;
  const value = Number(inputEl.value) || min;
  const percent = max <= min ? 0 : clamp(((value - min) / (max - min)) * 100, 0, 100);
  inputEl.style.setProperty("--slider-fill", `${percent}%`);
  const valueEl = document.querySelector(`[data-height-value-for="${inputEl.id}"]`);
  if (valueEl) {
    valueEl.textContent = customText || formatHeightValue(value);
  }
}

function applyHeightValueToObjects(targetObjects, nextValue) {
  const height = clampHeightValue(nextValue);
  targetObjects.forEach((object) => {
    object.height = height;
  });
  return height;
}

function renderDefaultPropertyPanel() {

  propertyPanel.innerHTML = `
    <details id="propertySummaryFold" class="property-fold" ${propertyPanelFoldState.summary ? "open" : ""}>
      <summary>当前状态</summary>
      <div class="property-fold-content">
        <div class="property-empty property-empty-compact">
          <strong>当前没有选中对象。</strong><br />
          当前工具：<strong>${TYPE_META[state.activeTool].name}</strong><br />
          新对象默认高度：<strong id="defaultHeightPreview">${formatHeightValue(state.draftDefaults.height)}</strong>

        </div>
      </div>
    </details>
    ${getHeightSliderFieldMarkup({ id: "defaultHeightInput", label: "新对象默认高度", value: state.draftDefaults.height, extraClass: "property-field-spacious" })}

    <details id="propertyTipsFold" class="property-fold" ${propertyPanelFoldState.tips ? "open" : ""}>
      <summary>操作提示</summary>
      <div class="property-fold-content property-tip-list">
        <div class="badge-line">提示：Alt + 鼠标中键平移场景；Q 框选地图对象或外部参考图。</div>
        <div class="badge-line">提示：按住 Alt 时绝对不会编辑顶点。</div>
        <div class="badge-line">提示：Alt + E 合并多选的同类型地图对象；Alt + G 处理外部参考图分组。</div>
      </div>
    </details>
    ${state.mapBackground.dataUrl ? `
    <div style="margin-top: 14px; border-top: 1px solid rgba(0,0,0,0.08); padding-top: 12px;">
      <div class="property-field">
        <label for="mapBackgroundOpacityInput">绘制区域底图透明度</label>
        <input id="mapBackgroundOpacityInput" type="range" min="0" max="1" step="0.05" value="${state.mapBackground.opacity}" style="width: 100%;" />
        <div class="badge-line" style="margin-top: 4px;">${Math.round(state.mapBackground.opacity * 100)}%</div>
      </div>
      <button id="removeMapBackgroundBtn" class="ghost-btn" style="margin-top: 8px; color: #ef4444;">移除绘制区域底图</button>
    </div>
    ` : ""}
  `;

  document.getElementById("propertySummaryFold")?.addEventListener("toggle", (event) => {
    propertyPanelFoldState.summary = event.currentTarget.open;
  });
  document.getElementById("propertyTipsFold")?.addEventListener("toggle", (event) => {
    propertyPanelFoldState.tips = event.currentTarget.open;
  });

  const defaultHeightInput = document.getElementById("defaultHeightInput");
  const defaultHeightPreview = document.getElementById("defaultHeightPreview");
  syncHeightSliderPresentation(defaultHeightInput);

  defaultHeightInput?.addEventListener("input", (event) => {
    const nextValue = clampHeightValue(event.target.value);
    state.draftDefaults.height = nextValue;
    event.target.value = String(nextValue);
    syncHeightSliderPresentation(event.target);
    if (defaultHeightPreview) {
      defaultHeightPreview.textContent = formatHeightValue(nextValue);
    }
  });

  defaultHeightInput?.addEventListener("change", (event) => {
    const nextValue = clampHeightValue(event.target.value);
    state.draftDefaults.height = nextValue;
    event.target.value = String(nextValue);
    syncHeightSliderPresentation(event.target);
    if (defaultHeightPreview) {
      defaultHeightPreview.textContent = formatHeightValue(nextValue);
    }
  });

  const opacityInput = document.getElementById("mapBackgroundOpacityInput");

  opacityInput?.addEventListener("input", (event) => {
    state.mapBackground.opacity = Number(event.target.value);
    renderMapBackground();
    const badge = event.target.parentElement?.querySelector(".badge-line");
    if (badge) {
      badge.textContent = `${Math.round(state.mapBackground.opacity * 100)}%`;
    }
  });
  opacityInput?.addEventListener("change", () => {
    pushHistory();
    renderAll();
  });

  document.getElementById("removeMapBackgroundBtn")?.addEventListener("click", () => {
    state.mapBackground.dataUrl = null;
    state.mapBackground.opacity = 0.3;
    pushHistory();
    renderAll();
    setStatus("已移除绘制区域底图", true);
  });
}

function renderSingleExternalRefProperty(selectedRef) {
  propertyPanel.innerHTML = `
    <div class="property-field">
      <label for="externalRefName">图片名称</label>
      <input id="externalRefName" type="text" value="${escapeHtml(selectedRef.name)}" />
    </div>
    <div class="property-grid">
      <div class="property-field">
        <label>所属分组</label>
        <div class="badge-line">${selectedRef.groupId ? escapeHtml(getExternalGroupById(selectedRef.groupId)?.name || "未命名分组") : "未分组"}</div>
      </div>
      <div class="property-field">
        <label>当前模式</label>
        <div class="badge-line">拖动图片移动 / 角点等比缩放</div>

      </div>

    </div>
    <div class="property-grid">
      <div class="property-field">
        <label>位置</label>
        <div class="badge-line">${Math.round(selectedRef.x)}, ${Math.round(selectedRef.y)}</div>
      </div>
      <div class="property-field">
        <label>尺寸</label>
        <div class="badge-line">${Math.round(selectedRef.width)} × ${Math.round(selectedRef.height)}</div>
      </div>
    </div>
    <div class="property-field">
      <label for="externalRefOpacity">图片透明度</label>
      <input id="externalRefOpacity" type="range" min="0.1" max="1" step="0.05" value="${selectedRef.opacity}" />
      <div class="badge-line">${Math.round(selectedRef.opacity * 100)}%</div>
    </div>
    <button id="deleteExternalRefBtn" class="danger-btn">删除这张外部参考图</button>
    <div class="ref-panel-note">提示：外部参考图不参与地图顶点编辑；按 <strong>Alt + G</strong> 可打组 / 解组。</div>
  `;

  document.getElementById("externalRefName")?.addEventListener("change", (event) => {
    selectedRef.name = event.target.value.trim() || selectedRef.name;
    pushHistory();
    renderAll();
  });

  const opacityInput = document.getElementById("externalRefOpacity");
  opacityInput?.addEventListener("input", (event) => {
    selectedRef.opacity = Number(event.target.value);
    renderExternalRefs();
    renderSceneOverlay();
    const badge = event.target.parentElement?.querySelector(".badge-line");
    if (badge) {
      badge.textContent = `${Math.round(selectedRef.opacity * 100)}%`;
    }
  });
  opacityInput?.addEventListener("change", () => {
    pushHistory();
    renderAll();
  });

  document.getElementById("deleteExternalRefBtn")?.addEventListener("click", deleteSelectedExternalRefs);
}

function renderGroupProperty(group, refs) {
  propertyPanel.innerHTML = `
    <div class="property-field">
      <label for="externalGroupName">分组名称</label>
      <input id="externalGroupName" type="text" value="${escapeHtml(group.name)}" />
    </div>
    <div class="property-grid">
      <div class="property-field">
        <label>成员数量</label>
        <div class="badge-line">${refs.length} 张图片</div>
      </div>
      <div class="property-field">
        <label>当前模式</label>
        <div class="badge-line">拖动整组移动 / 角点等比缩放</div>
      </div>

    </div>
    <div class="property-field">
      <label for="externalGroupOpacity">组内统一透明度</label>

      <input id="externalGroupOpacity" type="range" min="0.1" max="1" step="0.05" value="${refs[0]?.opacity ?? 0.7}" />
      <div class="badge-line">${Math.round((refs[0]?.opacity ?? 0.7) * 100)}%</div>
    </div>
    <button id="ungroupExternalBtn" class="ghost-btn">解组 (Alt+G)</button>
    <button id="deleteExternalGroupBtn" class="danger-btn" style="margin-top: 10px;">删除整组外部参考图</button>
    <div class="ref-panel-note">当前点击组内任意一张图会默认选中整组，便于整体管理与变换。</div>
  `;

  document.getElementById("externalGroupName")?.addEventListener("change", (event) => {
    group.name = event.target.value.trim() || group.name;
    pushHistory();
    renderAll();
  });

  const opacityInput = document.getElementById("externalGroupOpacity");
  opacityInput?.addEventListener("input", (event) => {
    const value = Number(event.target.value);
    refs.forEach((ref) => {
      ref.opacity = value;
    });
    renderExternalRefs();
    renderSceneOverlay();
    const badge = event.target.parentElement?.querySelector(".badge-line");
    if (badge) {
      badge.textContent = `${Math.round(value * 100)}%`;
    }
  });
  opacityInput?.addEventListener("change", () => {
    pushHistory();
    renderAll();
  });

  document.getElementById("ungroupExternalBtn")?.addEventListener("click", ungroupSelectedExternalRefs);
  document.getElementById("deleteExternalGroupBtn")?.addEventListener("click", deleteSelectedExternalRefs);
}

function renderMultipleExternalRefProperty(refs) {
  propertyPanel.innerHTML = `
    <div class="property-empty">
      <strong>当前已选中 ${refs.length} 张外部参考图。</strong><br />
      可拖动整体移动，并通过四角手柄整体等比缩放，也可以按 <strong>Alt + G</strong> 打组 / 解组。<br />

      当前涉及分组：<strong>${getSelectedExternalGroupIds().length}</strong>
    </div>
    <div class="property-field" style="margin-top: 14px;">
      <label for="bulkExternalOpacity">批量透明度</label>
      <input id="bulkExternalOpacity" type="range" min="0.1" max="1" step="0.05" value="${refs[0]?.opacity ?? 0.7}" />
      <div class="badge-line">${Math.round((refs[0]?.opacity ?? 0.7) * 100)}%</div>
    </div>
    <button id="groupExternalBtn" class="ghost-btn">Alt+G 打组 / 解组</button>
    <button id="deleteExternalBulkBtn" class="danger-btn" style="margin-top: 10px;">删除选中的外部参考图</button>
  `;

  const opacityInput = document.getElementById("bulkExternalOpacity");
  opacityInput?.addEventListener("input", (event) => {
    const value = Number(event.target.value);
    refs.forEach((ref) => {
      ref.opacity = value;
    });
    renderExternalRefs();
    renderSceneOverlay();
    const badge = event.target.parentElement?.querySelector(".badge-line");
    if (badge) {
      badge.textContent = `${Math.round(value * 100)}%`;
    }
  });
  opacityInput?.addEventListener("change", () => {
    pushHistory();
    renderAll();
  });

  document.getElementById("groupExternalBtn")?.addEventListener("click", toggleExternalGrouping);
  document.getElementById("deleteExternalBulkBtn")?.addEventListener("click", deleteSelectedExternalRefs);
}

function renderPropertyPanel() {
  const selectedExternalRefs = getSelectedExternalRefs();
  if (selectedExternalRefs.length) {
    const singleGroup = getSingleSelectedExternalGroup();
    if (singleGroup) {
      renderGroupProperty(singleGroup, selectedExternalRefs);
      return;
    }
    if (selectedExternalRefs.length === 1) {
      renderSingleExternalRefProperty(selectedExternalRefs[0]);
      return;
    }
    renderMultipleExternalRefProperty(selectedExternalRefs);
    return;
  }

  const selectedObjects = getSelectedObjects();
  const selectedPointCount = state.selectedPointKeys.length;

  if (!selectedObjects.length) {

    renderDefaultPropertyPanel();
    return;
  }

  if (selectedObjects.length > 1) {
    const previewHeight = selectedObjects[0].height;
    const sameHeight = selectedObjects.every((object) => Math.abs((Number(object.height) || 0) - (Number(previewHeight) || 0)) < 0.001);
    const allRivers = selectedObjects.every((object) => object.type === "river");
    const previewRiverWidth = allRivers ? getRiverWidthValue(selectedObjects[0]) : DEFAULT_RIVER_WIDTH;
    const sameRiverWidth = allRivers ? selectedObjects.every((object) => Math.abs(getRiverWidthValue(object) - previewRiverWidth) < 0.001) : false;
    propertyPanel.innerHTML = `
      <div class="property-empty">
        <strong>当前已选中 ${selectedObjects.length} 个对象。</strong><br />
        类型：<strong>${getSelectedTypeSummary(selectedObjects)}</strong><br />
        ${selectedPointCount ? `当前还选中了 <strong>${selectedPointCount}</strong> 个点。<br />` : ""}

        可批量调整${allRivers ? "宽度和" : ""}高度，或直接拖拽执行移动 / 旋转 / 缩放。
      </div>
      ${allRivers ? getRiverWidthFieldMarkup({ id: "bulkRiverWidthInput", label: "批量河流宽度", value: previewRiverWidth, displayText: sameRiverWidth ? formatRiverWidthValue(previewRiverWidth) : "多值", extraClass: "property-field-spacious" }) : ""}
      ${getHeightSliderFieldMarkup({ id: "bulkHeightInput", label: "批量高度", value: previewHeight, displayText: sameHeight ? formatHeightValue(previewHeight) : "多值", extraClass: allRivers ? "" : "property-field-spacious" })}
      <button id="mergeSelectionBtn" class="ghost-btn" ${selectedObjects.every((o) => o.type === selectedObjects[0].type) ? "" : "disabled"}>合并选中对象 (Alt+E)</button>
      <button id="deleteSelectionBtn" class="danger-btn">删除选中对象</button>
    `;

    const bulkRiverWidthInput = document.getElementById("bulkRiverWidthInput");
    syncRiverWidthFieldPresentation(bulkRiverWidthInput, allRivers ? (sameRiverWidth ? formatRiverWidthValue(previewRiverWidth) : "多值") : null);
    bulkRiverWidthInput?.addEventListener("input", (event) => {
      const nextValue = applyRiverWidthToObjects(selectedObjects, event.target.value);
      event.target.value = String(nextValue);
      syncRiverWidthFieldPresentation(event.target);
      renderObjects();
      renderOverlay();
      notify3DPreview();
    });
    bulkRiverWidthInput?.addEventListener("change", (event) => {
      const nextValue = applyRiverWidthToObjects(selectedObjects, event.target.value);
      event.target.value = String(nextValue);
      syncRiverWidthFieldPresentation(event.target);
      pushHistory();
      renderAll();
      setStatus(`已批量更新 ${selectedObjects.length} 条河流的宽度`, true);
    });

    const bulkHeightInput = document.getElementById("bulkHeightInput");
    syncHeightSliderPresentation(bulkHeightInput, sameHeight ? formatHeightValue(previewHeight) : "多值");

    bulkHeightInput?.addEventListener("input", (event) => {
      const nextValue = applyHeightValueToObjects(selectedObjects, event.target.value);
      event.target.value = String(nextValue);
      syncHeightSliderPresentation(event.target);
      renderObjects();
      renderOverlay();
      notify3DPreview();
    });

    bulkHeightInput?.addEventListener("change", (event) => {
      const nextValue = applyHeightValueToObjects(selectedObjects, event.target.value);
      event.target.value = String(nextValue);
      syncHeightSliderPresentation(event.target);
      pushHistory();
      renderAll();
      setStatus(`已批量更新 ${selectedObjects.length} 个对象的高度`, true);
    });

    document.getElementById("mergeSelectionBtn")?.addEventListener("click", mergeSelectedObjects);
    document.getElementById("deleteSelectionBtn")?.addEventListener("click", deleteSelectedObjects);
    return;
  }



  const selected = selectedObjects[0];
  propertyPanel.innerHTML = `
    <div class="property-grid">
      <div class="property-field">
        <label>类型</label>
        <div class="badge-line">${TYPE_META[selected.type].name}</div>
      </div>
      <div class="property-field">
        <label>对象编号</label>
        <div class="badge-line">${selected.id}</div>
      </div>
    </div>
    ${selected.type === "river" ? getRiverWidthFieldMarkup({ id: "propRiverWidth", label: "河流宽度", value: getRiverWidthValue(selected), extraClass: "property-field-spacious" }) : ""}
    ${getHeightSliderFieldMarkup({ id: "propHeight", label: "高度", value: selected.height, extraClass: selected.type === "river" ? "" : "property-field-spacious" })}
    <div class="property-field">
      <label>当前选中点</label>
      <div class="badge-line">${selectedPointCount} 个</div>
    </div>
    <button id="deletePointBtn" class="ghost-btn" ${selectedPointCount ? "" : "disabled"}>删除选中点</button>
    <button id="deleteObjectBtn" class="danger-btn" style="margin-top: 10px;">删除选中对象</button>
  `;

  const propRiverWidth = document.getElementById("propRiverWidth");
  syncRiverWidthFieldPresentation(propRiverWidth);
  propRiverWidth?.addEventListener("input", (event) => {
    selected.width = clampRiverWidthValue(event.target.value);
    event.target.value = String(selected.width);
    syncRiverWidthFieldPresentation(event.target);
    renderObjects();
    renderOverlay();
    notify3DPreview();
  });
  propRiverWidth?.addEventListener("change", (event) => {
    selected.width = clampRiverWidthValue(event.target.value);
    event.target.value = String(selected.width);
    syncRiverWidthFieldPresentation(event.target);
    pushHistory();
    renderAll();
    setStatus(`已更新 ${selected.name} 的宽度`, true);
  });

  const propHeightInput = document.getElementById("propHeight");

  syncHeightSliderPresentation(propHeightInput);

  propHeightInput?.addEventListener("input", (event) => {
    selected.height = clampHeightValue(event.target.value);
    event.target.value = String(selected.height);
    syncHeightSliderPresentation(event.target);
    renderObjects();
    renderOverlay();
    notify3DPreview();
  });

  propHeightInput?.addEventListener("change", (event) => {
    selected.height = clampHeightValue(event.target.value);
    event.target.value = String(selected.height);
    syncHeightSliderPresentation(event.target);
    pushHistory();
    renderAll();
  });


  document.getElementById("deletePointBtn")?.addEventListener("click", deleteSelectedPoints);

  document.getElementById("deleteObjectBtn")?.addEventListener("click", deleteSelectedObjects);
}

function createLayerObjectButton(label, metaText, active, onClick, extraClass = "", options = {}) {
  const { locked = false, title = label, onDoubleClick = null } = options;
  const item = document.createElement("button");
  item.className = `object-item${active ? " active" : ""}${extraClass ? ` ${extraClass}` : ""}${locked ? " locked" : ""}`;
  item.type = "button";
  item.title = title || label;
  item.textContent = label;
  const meta = document.createElement("small");
  meta.textContent = metaText;
  item.appendChild(meta);
  item.addEventListener("click", onClick);
  if (onDoubleClick) {
    item.addEventListener("dblclick", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onDoubleClick(event);
    });
  }
  return item;
}


function renderExternalLayerSection() {
  const wrapper = document.createElement("div");
  wrapper.className = "layer-card";

  const row = document.createElement("div");
  row.className = "layer-row";
  const title = document.createElement("div");
  title.className = "layer-title";
  title.textContent = "外部参考图";
  const count = document.createElement("span");
  count.className = "layer-count";
  count.textContent = `${state.externalRefs.length} 张图片 / ${state.externalRefGroups.length} 个组`;
  row.append(title, count);
  wrapper.appendChild(row);

  const list = document.createElement("div");
  list.className = "ref-tree";

  if (!state.externalRefs.length) {
    const empty = document.createElement("div");
    empty.className = "empty-text";
    empty.textContent = "当前还没有外部参考图。";
    list.appendChild(empty);
  }

  state.externalRefGroups.forEach((group) => {
    const members = getExternalGroupMembers(group.id);
    const groupButton = createLayerObjectButton(
      group.name,
      `${members.length} 张图片 · Alt+G 解组`,
      isWholeGroupSelected(group.id),
      () => {
        setSelectedExternalRefIds(members.map((item) => item.id));
        state.activeTool = "edit";
        renderAll();
        setStatus(`已选中外图组：${group.name}`, true);
      },
      "group-item"
    );
    list.appendChild(groupButton);

    const subList = document.createElement("div");
    subList.className = "ref-sub-list";
    members.forEach((ref) => {
      subList.appendChild(createLayerObjectButton(
        ref.name,
        `${Math.round(ref.width)} × ${Math.round(ref.height)}`,
        isExternalSelected(ref.id),
        () => {
          setSelectedExternalRefIds([ref.id]);
          state.activeTool = "edit";
          renderAll();
          setStatus(`已选中外部参考图：${ref.name}`, true);
        },
        "sub-item"
      ));
    });
    list.appendChild(subList);
  });

  state.externalRefs.filter((ref) => !ref.groupId).forEach((ref) => {
    list.appendChild(createLayerObjectButton(
      ref.name,
      `${Math.round(ref.width)} × ${Math.round(ref.height)} · 未分组`,
      isExternalSelected(ref.id),
      () => {
        setSelectedExternalRefIds([ref.id]);
        state.activeTool = "edit";
        renderAll();
        setStatus(`已选中外部参考图：${ref.name}`, true);
      }
    ));
  });

  wrapper.appendChild(list);
  return wrapper;
}

function renderLayerPanel() {
  layerPanel.innerHTML = "";

  const orderedLayers = getOrderedLayers().reverse();


  orderedLayers.forEach((layerState) => {
    const objects = state.objects.filter((object) => object.layerId === layerState.id);
    const wrapper = document.createElement("div");
    wrapper.className = "layer-card";
    wrapper.setAttribute("draggable", "true");
    wrapper.dataset.layerId = layerState.id;

    wrapper.addEventListener("dragstart", (event) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", layerState.id);
      wrapper.classList.add("layer-dragging");
      requestAnimationFrame(() => wrapper.style.opacity = "0.5");
    });
    wrapper.addEventListener("dragend", () => {
      wrapper.classList.remove("layer-dragging");
      wrapper.style.opacity = "";
      layerPanel.querySelectorAll(".layer-card").forEach((el) => el.classList.remove("layer-drop-above", "layer-drop-below"));
    });
    wrapper.addEventListener("dragover", (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const rect = wrapper.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      wrapper.classList.toggle("layer-drop-above", event.clientY < midY);
      wrapper.classList.toggle("layer-drop-below", event.clientY >= midY);
    });
    wrapper.addEventListener("dragleave", () => {
      wrapper.classList.remove("layer-drop-above", "layer-drop-below");
    });
    wrapper.addEventListener("drop", (event) => {
      event.preventDefault();
      wrapper.classList.remove("layer-drop-above", "layer-drop-below");
      const draggedId = event.dataTransfer.getData("text/plain");
      if (!draggedId || draggedId === layerState.id) {
        return;
      }
      const rect = wrapper.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      const insertBefore = event.clientY < midY;

      const currentOrder = orderedLayers.map((l) => l.id);
      const filtered = currentOrder.filter((id) => id !== draggedId);
      const targetIndex = filtered.indexOf(layerState.id);
      const insertIndex = insertBefore ? targetIndex : targetIndex + 1;
      filtered.splice(insertIndex, 0, draggedId);

      const total = filtered.length;
      filtered.forEach((id, index) => {
        state.layers[id].order = total - 1 - index;
      });

      pushHistory();
      renderAll();
      setStatus("图层顺序已更新（上方图层显示在最前面）", true);

    });

    const row = document.createElement("div");
    row.className = "layer-row";

    const leftGroup = document.createElement("div");
    leftGroup.style.cssText = "display:flex;align-items:center;gap:10px;";

    const dragHandle = document.createElement("span");
    dragHandle.className = "layer-drag-handle";
    dragHandle.textContent = "⠿";
    dragHandle.title = "拖拽排序";

    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.value = layerState.color || "#888888";
    colorInput.className = "layer-color-input";
    colorInput.title = "设置图层颜色";
    colorInput.addEventListener("input", (event) => {
      layerState.color = event.target.value;
      state.objects.filter((obj) => obj.layerId === layerState.id).forEach((obj) => {
        obj.color = event.target.value;
      });
      renderObjects();
      renderOverlay();
    });
    colorInput.addEventListener("change", (event) => {
      layerState.color = event.target.value;
      state.objects.filter((obj) => obj.layerId === layerState.id).forEach((obj) => {
        obj.color = event.target.value;
      });
      pushHistory();
      renderAll();
    });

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

    leftGroup.append(dragHandle, colorInput, title);

    const count = document.createElement("span");
    count.className = "layer-count";
    count.textContent = `${objects.length} 个对象`;

    const rightGroup = document.createElement("div");
    rightGroup.className = "layer-side-actions";

    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.className = `layer-lock-btn${layerState.locked ? " locked" : ""}`;
    lockBtn.textContent = layerState.locked ? "🔒" : "🔓";
    lockBtn.title = layerState.locked ? `解锁${layerState.name}` : `锁定${layerState.name}`;
    lockBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleLayerLock(layerState.id);
    });

    rightGroup.append(count, lockBtn);
    row.append(leftGroup, rightGroup);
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
      list.appendChild(createLayerObjectButton(
        object.name,
        `${TYPE_META[object.type].name} · 高度 ${object.height}`,
        isSelected(object.id),
        (event) => {
          if (isLayerLocked(object.layerId)) {
            setStatus(`${getLayerName(object.layerId)} 已锁定，不能选中 ${object.name}`, true);
            return;
          }
          const additive = event.shiftKey || state.modifiers.shift;
          state.activeTool = "edit";
          applySelectionFromClick(object.id, additive);
          clearPointSelection();
          renderAll();
          setStatus(additive ? getSelectionSummary() : `已进入编辑模式：${object.name}`, true);
        },
        "",
        {
          locked: layerState.locked,
          title: layerState.locked ? `${layerState.name} 已锁定` : object.name,
          onDoubleClick: () => renameObjectFromLayerPanel(object.id),
        }
      ));
    });


    wrapper.appendChild(list);
    layerPanel.appendChild(wrapper);
  });

  layerPanel.appendChild(renderExternalLayerSection());
}


function renderPanels() {
  renderPropertyPanel();
  renderLayerPanel();
}

function updateToolButtons() {
  toolButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.tool === state.activeTool || (button.id === "toggleArtPanelBtn" && artLibPanel.style.display !== "none"));
  });
  transformButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.transform === state.transformMode);
  });
  finishDrawBtn.disabled = state.activeTool === "edit" || !state.draft.points.length;
  setStatus(getSelectionSummary());
}

function renderAll({ preserveView = false } = {}) {
  syncInputsFromState();
  renderCanvasMeta({ preserveView });
  renderMapBackground();
  buildGrid();
  renderExternalRefs();
  renderObjects();
  renderOverlay();
  renderSceneOverlay();
  renderPanels();
  updateToolButtons();
  syncInteractionUiState();
  undoBtn.disabled = state.history.length <= 1;

  if (artLibPanel && artLibPanel.style.display !== "none") {
    renderArtLibPanel();
  }
  ensureInitialViewport();
  notify3DPreview();
}


function enterEditMode(targetIds = state.selectedObjectIds, statusMessage) {
  state.activeTool = "edit";
  state.draft.points = [];
  state.draft.cursor = null;
  clearExternalSelection();
  setSelectedIds(targetIds);
  clearPointSelection();
  renderAll();
  if (statusMessage) {
    setStatus(statusMessage, true);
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
  if (!TRANSFORM_META[mode]) {
    return;
  }
  if (state.activeTool !== "edit") {
    state.activeTool = "edit";
    state.draft.points = [];
    state.draft.cursor = null;
    clearExternalSelection();
    clearPointSelection();
  }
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
    id: makeId("obj", objectSeed++),
    name: makeObjectName(state.activeTool),
    type: state.activeTool,
    layerId: toolMeta.layerId,
    color: state.layers[toolMeta.layerId]?.color || toolMeta.color,
    height: state.draftDefaults.height,
    ...(state.activeTool === "river" ? { width: DEFAULT_RIVER_WIDTH } : {}),
    points: deepClone(state.draft.points),
  };


  state.layers[object.layerId].visible = true;
  state.objects.push(object);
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

function duplicateSelectedObjects() {
  const selectedObjects = getSelectedObjects();
  if (!selectedObjects.length) {
    return;
  }

  const offsetStep = 24;
  const duplicates = selectedObjects.map((source) => {
    const clone = deepClone(source);
    clone.id = makeId("obj", objectSeed++);
    clone.name = `${source.name} 副本`;
    clone.points = source.points.map((point) => roundPoint(clampPoint({
      x: point.x + offsetStep,
      y: point.y + offsetStep,
    })));
    syncSubPathsFromPoints(clone);
    if (state.layers[clone.layerId]) {
      state.layers[clone.layerId].visible = true;
    }
    return clone;
  });

  state.objects.push(...duplicates);
  setSelectedIds(duplicates.map((item) => item.id));
  clearPointSelection();
  pushHistory();
  renderAll();
  setStatus(selectedObjects.length > 1 ? `已复制 ${selectedObjects.length} 个对象` : `已复制 ${duplicates[0].name}`, true);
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

function deleteSelectedExternalRefs() {

  const selectedRefs = getSelectedExternalRefs();
  if (!selectedRefs.length) {
    return;
  }
  const removeIds = new Set(selectedRefs.map((ref) => ref.id));
  state.externalRefs = state.externalRefs.filter((ref) => !removeIds.has(ref.id));
  cleanupExternalGroups();
  clearExternalSelection();
  pushHistory();
  renderAll({ preserveView: true });
  setStatus(`已删除 ${selectedRefs.length} 张外部参考图`, true);
}

function canUngroupSelectedExternalRefs() {
  const selectedRefs = getSelectedExternalRefs();
  if (!selectedRefs.length) {
    return false;
  }
  const groupIds = getSelectedExternalGroupIds();
  if (groupIds.length !== 1) {
    return false;
  }
  const members = getExternalGroupMembers(groupIds[0]);
  return members.length === selectedRefs.length;
}

function ungroupSelectedExternalRefs() {
  if (!canUngroupSelectedExternalRefs()) {
    setStatus("当前选择无法直接解组，请先选中完整的一组外图", true);
    return;
  }
  const groupId = getSelectedExternalGroupIds()[0];
  const group = getExternalGroupById(groupId);
  getSelectedExternalRefs().forEach((ref) => {
    ref.groupId = null;
  });
  cleanupExternalGroups();
  pushHistory();
  renderAll({ preserveView: true });
  setStatus(`已解组：${group?.name || "外图组"}`, true);
}

function groupSelectedExternalRefs() {
  const selectedRefs = getSelectedExternalRefs();
  if (selectedRefs.length < 2) {
    setStatus("至少需要选择 2 张外部参考图才能打组", true);
    return;
  }

  const groupId = makeId("ext-group", externalGroupSeed++);
  const group = {
    id: groupId,
    name: `外图组 ${state.externalRefGroups.length + 1}`,
  };

  selectedRefs.forEach((ref) => {
    ref.groupId = groupId;
  });
  state.externalRefGroups.push(group);
  cleanupExternalGroups();
  setSelectedExternalRefIds(selectedRefs.map((ref) => ref.id));
  pushHistory();
  renderAll({ preserveView: true });
  setStatus(`已将 ${selectedRefs.length} 张外部参考图编为一组`, true);
}

function toggleExternalGrouping() {
  if (!state.selectedExternalRefIds.length) {
    return;
  }
  if (canUngroupSelectedExternalRefs()) {
    ungroupSelectedExternalRefs();
    return;
  }
  groupSelectedExternalRefs();
}

function removeDuplicatePoints(points, threshold = 0.5) {
  if (points.length < 2) {
    return points;
  }
  const result = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    if (pointDistance(points[i], result[result.length - 1]) > threshold) {
      result.push(points[i]);
    }
  }
  return result;
}

function mergeSelectedObjects() {
  const selectedObjects = getSelectedObjects();
  if (selectedObjects.length < 2) {
    setStatus("至少需要选中 2 个对象才能合并", true);
    return;
  }
  const lockedNames = getLockedObjectNames(selectedObjects);
  if (lockedNames.length) {
    setStatus(`${lockedNames.join("、")} 所在图层已锁定，不能合并`, true);
    return;
  }

  const primaryType = selectedObjects[0].type;
  if (!selectedObjects.every((obj) => obj.type === primaryType)) {
    setStatus("只能合并相同类型的对象", true);
    return;
  }

  const shapeMeta = TYPE_META[primaryType];
  const isPolygon = shapeMeta.shape === "polygon";
  const baseObject = selectedObjects[0];

  if (isPolygon) {
    const allSubPaths = [];
    selectedObjects.forEach((obj) => {
      if (obj.subPaths && obj.subPaths.length) {
        obj.subPaths.forEach((sp) => allSubPaths.push(removeDuplicatePoints(deepClone(sp))));
      } else {
        allSubPaths.push(removeDuplicatePoints(deepClone(obj.points)));
      }
    });
    baseObject.subPaths = allSubPaths;
    baseObject.points = allSubPaths.flat();
  } else {
    let currentPoints = deepClone(baseObject.points);
    for (let i = 1; i < selectedObjects.length; i += 1) {
      currentPoints = mergePolylinePoints(currentPoints, deepClone(selectedObjects[i].points));
    }
    baseObject.points = removeDuplicatePoints(currentPoints);
  }

  baseObject.name = `${TYPE_META[primaryType].name}（合并）`;
  const removeIds = new Set(selectedObjects.slice(1).map((obj) => obj.id));
  state.objects = state.objects.filter((item) => !removeIds.has(item.id));
  setSelectedIds([baseObject.id]);
  clearPointSelection();
  pushHistory();
  renderAll();
  const removedCount = selectedObjects.reduce((sum, obj) => sum + obj.points.length, 0) - baseObject.points.length;
  const msg = `已合并 ${selectedObjects.length} 个${TYPE_META[primaryType].name}` + (removedCount > 0 ? `，优化掉 ${removedCount} 个重叠点` : "");
  setStatus(msg, true);
}


function flattenSubPaths(subPaths) {
  return subPaths.flat();
}

function syncSubPathsFromPoints(object) {
  if (!object.subPaths || !object.subPaths.length) {
    return;
  }
  let offset = 0;
  object.subPaths.forEach((sp) => {
    for (let index = 0; index < sp.length; index += 1) {
      if (offset + index < object.points.length) {
        sp[index] = object.points[offset + index];
      }
    }
    offset += sp.length;
  });
}

function subPathsToPathD(subPaths, closed) {
  return subPaths.map((sp) => {
    if (!sp.length) return "";
    const move = `M ${sp[0].x.toFixed(1)},${sp[0].y.toFixed(1)}`;
    const lines = sp.slice(1).map((pt) => `L ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
    return `${move} ${lines}${closed ? " Z" : ""}`;
  }).join(" ");
}

function mergePolylinePoints(pointsA, pointsB) {
  const aHead = pointsA[0];
  const aTail = pointsA[pointsA.length - 1];
  const bHead = pointsB[0];
  const bTail = pointsB[pointsB.length - 1];
  const threshold = 0.5;
  const options = [
    { dist: pointDistance(aTail, bHead), mode: "tail-head" },
    { dist: pointDistance(aTail, bTail), mode: "tail-tail" },
    { dist: pointDistance(aHead, bHead), mode: "head-head" },
    { dist: pointDistance(aHead, bTail), mode: "head-tail" },
  ];
  options.sort((a, b) => a.dist - b.dist);
  const best = options[0];
  const cloneA = deepClone(pointsA);
  const cloneB = deepClone(pointsB);
  const overlap = best.dist <= threshold;
  if (best.mode === "tail-head") return [...cloneA, ...(overlap ? cloneB.slice(1) : cloneB)];
  if (best.mode === "tail-tail") {
    const reversed = cloneB.reverse();
    return [...cloneA, ...(overlap ? reversed.slice(1) : reversed)];
  }
  if (best.mode === "head-head") {
    const reversed = cloneA.reverse();
    return [...reversed, ...(overlap ? cloneB.slice(1) : cloneB)];
  }
  return [...cloneB, ...(overlap ? cloneA.slice(1) : cloneA)];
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
      let globalOffset = 0;
      const newSubPaths = [];
      object.subPaths.forEach((sp) => {
        const newSp = sp.filter((_, localIdx) => !pointIndexes.has(globalOffset + localIdx));
        globalOffset += sp.length;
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
    setStatus(blockedNames.length ? `已删除 ${deletedCount} 个点；${blockedNames.join("、")} 因最少点数限制未删除` : `已删除 ${deletedCount} 个点`, true);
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
    object.points = object.points.map((point) => roundPoint({ x: point.x * scaleX, y: point.y * scaleY }));
    if (object.subPaths) {
      object.subPaths = object.subPaths.map((sp) => sp.map((point) => roundPoint({ x: point.x * scaleX, y: point.y * scaleY })));
    }
  });

  state.draft.points = state.draft.points.map((point) => roundPoint({ x: point.x * scaleX, y: point.y * scaleY }));
  state.config = nextConfig;
  state.draft.cursor = null;
  pushHistory();
  renderAll({ preserveView: true });
  setStatus("地图参数已更新，网格数量已按格子大小自动重算", true);
}

function setCanvasZoom(nextZoom, focusClientX, focusClientY) {
  const previousZoom = state.view.zoom;
  const clampedZoom = clamp(nextZoom, MIN_CANVAS_ZOOM, MAX_CANVAS_ZOOM);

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
  const factor = event.deltaY < 0 ? 1.06 : 1 / 1.06;
  setCanvasZoom(state.view.zoom * factor, event.clientX, event.clientY);
}


function exportScene() {
  const metrics = getGridMetrics(state.config);
  const payload = {
    app: "game-level-topview-editor",
    version: "2.0.0",
    exportedAt: new Date().toISOString(),
    config: {
      ...state.config,
      cols: metrics.cols,
      rows: metrics.rows,
    },
    scene: state.scene,
    editor: {
      activeTool: state.activeTool,
      transformMode: state.transformMode,
    },
    layers: LAYERS.map((layer) => ({
      id: layer.id,
      name: state.layers[layer.id].name,
      visible: state.layers[layer.id].visible,
    })),
    mapBackground: state.mapBackground,
    externalRefGroups: state.externalRefGroups,
    externalRefs: state.externalRefs,
    objects: state.objects,
  };

  triggerJsonDownload(payload, `地图关卡-${getFileTimestamp()}.json`);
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
  const initialHeights = Object.fromEntries(selectedObjects.map((object) => [object.id, clampHeightValue(object.height)]));
  pointerState = {
    type: `${state.transformMode}-objects`,
    startPoint,
    center,
    initialObjects,
    initialHeights,
    initialAngle: Math.atan2(startPoint.y - center.y, startPoint.x - center.x),
    initialDistance: Math.max(pointDistance(startPoint, center), 1),
    moved: false,
  };
  syncInteractionUiState();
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
  state.marquee = { start, current: start, mode };
  pointerState = { type: "marquee", mode, start, moved: false };
  renderOverlay();
}

function startExternalMarquee(event) {
  const start = getScenePoint(event);
  state.externalMarquee = { start, current: start };
  pointerState = { type: "external-marquee", start, moved: false };
  renderSceneOverlay();
}

function startExternalSelectionAndTransform(event, refId) {
  const ref = getExternalRefById(refId);
  if (!ref) {
    return;
  }

  const additive = event.shiftKey || state.modifiers.shift;
  if (additive) {
    const ids = new Set(state.selectedExternalRefIds);
    const targetIds = ref.groupId ? getExternalGroupMembers(ref.groupId).map((item) => item.id) : [ref.id];
    const alreadySelected = targetIds.every((id) => ids.has(id));
    if (alreadySelected) {
      targetIds.forEach((id) => ids.delete(id));
    } else {
      targetIds.forEach((id) => ids.add(id));
    }
    setSelectedExternalRefIds([...ids]);
  } else if (!isExternalSelected(ref.id) || (ref.groupId && !isWholeGroupSelected(ref.groupId)) || (!ref.groupId && state.selectedExternalRefIds.length !== 1)) {
    setSelectedExternalRefIds([ref.id]);
  }

  const selectedRefs = getSelectedExternalRefs();
  if (!selectedRefs.length) {
    renderAll();
    return;
  }

  pointerState = {
    type: "move-external",
    startPoint: getScenePoint(event),
    initialRefs: Object.fromEntries(selectedRefs.map((item) => [item.id, deepClone({ x: item.x, y: item.y, width: item.width, height: item.height })])),
    moved: false,
  };

  renderSceneOverlay();
  renderPanels();
  updateToolButtons();
}


function startExternalResizeFromHandle(event, handleId) {
  const selectedRefs = getSelectedExternalRefs();
  if (!selectedRefs.length) {
    return;
  }
  const bbox = computeExternalSelectionBBox(selectedRefs);
  const handle = getExternalResizeHandles(bbox).find((item) => item.id === handleId);
  if (!handle) {
    return;
  }
  const minScale = selectedRefs.reduce((currentMin, ref) => {
    const widthRatio = EXTERNAL_REF_MIN_SIZE / Math.max(ref.width, 1);
    const heightRatio = EXTERNAL_REF_MIN_SIZE / Math.max(ref.height, 1);
    return Math.max(currentMin, widthRatio, heightRatio);
  }, 0.08);
  const startPoint = getScenePoint(event);
  pointerState = {
    type: "scale-external",
    anchor: handle.anchor,
    startPoint,
    initialRefs: Object.fromEntries(selectedRefs.map((item) => [item.id, deepClone({ x: item.x, y: item.y, width: item.width, height: item.height })])),
    initialDistance: Math.max(pointDistance(startPoint, handle.anchor), 1),
    minScale,
    moved: false,
  };
}



function insertPointOnNearestEdge(objectId, cursorPoint) {
  const object = getObjectById(objectId);
  if (!object || object.points.length < 2) {
    return null;
  }
  const isClosed = TYPE_META[object.type].shape === "polygon";

  if (object.subPaths && object.subPaths.length) {
    let best = null;
    let bestSpIndex = -1;
    let bestLocalInsertIndex = -1;

    object.subPaths.forEach((sp, spIndex) => {
      const segCount = isClosed ? sp.length : sp.length - 1;
      for (let index = 0; index < segCount; index += 1) {
        const start = sp[index];
        const end = sp[(index + 1) % sp.length];
        const projected = projectPointToSegment(cursorPoint, start, end);
        if (!best || projected.distance < best.distance) {
          best = { distance: projected.distance, projection: projected.projection };
          bestSpIndex = spIndex;
          bestLocalInsertIndex = index + 1;
        }
      }
    });

    if (!best || best.distance > 16) {
      return null;
    }

    const newPoint = roundPoint(clampPoint(best.projection));
    object.subPaths[bestSpIndex].splice(bestLocalInsertIndex, 0, newPoint);
    object.points = flattenSubPaths(object.subPaths);
    let globalInsertIndex = 0;
    for (let index = 0; index < bestSpIndex; index += 1) {
      globalInsertIndex += object.subPaths[index].length;
    }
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
      best = { distance: projected.distance, insertIndex: index + 1, projection: projected.projection };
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

  if (pointerState.type === "height-scale-objects") {
    const deltaY = pointerState.startPoint.y - currentPoint.y;
    const heightScale = clampTransformScale(1 + deltaY / 180);
    selectedObjects.forEach((object) => {
      const originalHeight = pointerState.initialHeights?.[object.id] ?? clampHeightValue(object.height);
      object.height = clampHeightValue(originalHeight * heightScale);
    });
    pointerState.moved = pointerState.moved || Math.abs(heightScale - 1) > 0.002;
    return;
  }

  if (pointerState.type === "scale-objects") {
    const currentDistance = Math.max(pointDistance(currentPoint, pointerState.center), 1);
    const scale = clampTransformScale(currentDistance / pointerState.initialDistance);
    selectedObjects.forEach((object) => {

      const originalPoints = pointerState.initialObjects[object.id] || object.points;
      object.points = originalPoints.map((point) => scalePoint(point, pointerState.center, scale));
      syncSubPathsFromPoints(object);
    });
    pointerState.moved = pointerState.moved || Math.abs(scale - 1) > 0.002;
  }
}


function applyExternalTransform(currentPoint) {
  if (!pointerState) {
    return;
  }
  const selectedRefs = getSelectedExternalRefs();
  if (!selectedRefs.length) {
    return;
  }

  if (pointerState.type === "move-external") {
    const dx = currentPoint.x - pointerState.startPoint.x;
    const dy = currentPoint.y - pointerState.startPoint.y;
    selectedRefs.forEach((ref) => {
      const initial = pointerState.initialRefs[ref.id];
      ref.x = Number((initial.x + dx).toFixed(2));
      ref.y = Number((initial.y + dy).toFixed(2));
    });
    pointerState.moved = pointerState.moved || Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2;
    return;
  }

  if (pointerState.type === "scale-external") {
    const currentDistance = Math.max(pointDistance(currentPoint, pointerState.anchor), 1);
    const scale = clampTransformScale(currentDistance / pointerState.initialDistance, pointerState.minScale || MIN_EXTERNAL_RESIZE_SCALE, MAX_TRANSFORM_SCALE);
    selectedRefs.forEach((ref) => {
      const initial = pointerState.initialRefs[ref.id];
      ref.width = Number((Math.max(initial.width, EXTERNAL_REF_MIN_SIZE) * scale).toFixed(2));
      ref.height = Number((Math.max(initial.height, EXTERNAL_REF_MIN_SIZE) * scale).toFixed(2));
      ref.x = Number((pointerState.anchor.x + (initial.x - pointerState.anchor.x) * scale).toFixed(2));
      ref.y = Number((pointerState.anchor.y + (initial.y - pointerState.anchor.y) * scale).toFixed(2));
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
    object.points[parsed.pointIndex] = roundPoint(clampPoint({ x: originalPoint.x + dx, y: originalPoint.y + dy }));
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
    finalizeDrawing();
    return;
  }

  if (type === "marquee") {
    finalizeMarqueeSelection();
    suppressNextCanvasClick = true;
    pointerState = null;
    return;
  }

  if (type === "external-marquee") {
    finalizeExternalMarqueeSelection();
    suppressNextCanvasClick = true;
    pointerState = null;
    return;
  }

  if (moved) {
    getSelectedObjects().forEach((obj) => syncSubPathsFromPoints(obj));
    pushHistory();
    renderPanels();
    const messageMap = {
      "move-objects": "对象已移动",
      "rotate-objects": "对象已旋转",
      "scale-objects": "对象已缩放",
      "height-scale-objects": "对象高度已调整",
      "move-points": "对象顶点已更新",
      "move-external": "外部参考图已移动",
      "scale-external": "外部参考图已缩放",
    };

    setStatus(messageMap[type] || "编辑已更新", true);
  }

  const preserveView = type === "move-external" || type === "scale-external";
  pointerState = null;
  renderAll({ preserveView });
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
    setStatus(pointKeys.length ? `已框选 ${pointKeys.length} 个点` : additive ? getSelectionSummary() : "框选范围内没有点", true);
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

function finalizeExternalMarqueeSelection() {
  if (!state.externalMarquee) {
    return;
  }
  const rect = getRectFromPoints(state.externalMarquee.start, state.externalMarquee.current);
  const additive = state.modifiers.shift;

  if (rect.width < 3 && rect.height < 3) {
    state.externalMarquee = null;
    renderSceneOverlay();
    return;
  }

  const hitIds = state.externalRefs
    .filter((ref) => bboxIntersectsRect(getExternalRefRect(ref), rect))
    .flatMap((ref) => (ref.groupId ? getExternalGroupMembers(ref.groupId).map((item) => item.id) : [ref.id]));

  state.externalMarquee = null;

  if (!hitIds.length) {
    if (!additive) {
      clearExternalSelection();
    }
    renderAll();
    setStatus(additive ? getSelectionSummary() : "框选范围内没有外部参考图", true);
    return;
  }

  setSelectedExternalRefIds(additive ? [...state.selectedExternalRefIds, ...hitIds] : hitIds);
  renderAll();
  setStatus(`已框选 ${getSelectedExternalRefs().length} 张外部参考图`, true);
}

function handleCanvasClick() {
  if (suppressNextCanvasClick) {
    suppressNextCanvasClick = false;
  }
}

function findExternalRefIdFromTarget(target) {
  return target?.closest?.("[data-external-ref-id]")?.dataset?.externalRefId || null;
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


  const scenePoint = getScenePoint(event);

  const insideMap = isScenePointInsideMap(scenePoint);
  const externalRefId = findExternalRefIdFromTarget(event.target);

  if (state.activeTool === "edit" && state.modifiers.q) {
    event.preventDefault();
    if (externalRefId || !insideMap || state.selectedExternalRefIds.length) {
      startExternalMarquee(event);
    } else {
      startMarquee(event);
    }
    return;
  }

  if (externalRefId) {
    event.preventDefault();
    startExternalSelectionAndTransform(event, externalRefId);
    return;
  }

  if (state.activeTool === "edit") {
    clearExternalSelection();
    if (!(event.shiftKey || state.modifiers.shift)) {
      clearMapSelection();
      renderAll();
    } else if (state.selectedExternalRefIds.length) {
      renderAll();
    }
    return;
  }

  const drawingLayerId = TYPE_META[state.activeTool]?.layerId;
  if (drawingLayerId && isLayerLocked(drawingLayerId)) {
    setStatus(`${getLayerName(drawingLayerId)} 已锁定，不能开始绘制`, true);
    return;
  }

  if (!insideMap) {
    setStatus("请在绘制区域内开始绘制", true);
    return;
  }

  event.preventDefault();

  const point = clampPoint(sceneToMapPoint(scenePoint));
  state.draft.points = [point];
  state.draft.cursor = point;
  pointerState = {
    type: "continuous-draw",
    lastPoint: point,
    moved: false,
  };
  renderOverlay();
  updateToolButtons();
}

function handleEditorPointerMove() {
  // 保留占位，实际逻辑走全局 pointermove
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
    const currentScenePoint = getScenePoint(event);
    const currentPoint = clampPoint(sceneToMapPoint(currentScenePoint));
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

  if (pointerState.type === "external-marquee") {
    state.externalMarquee.current = getScenePoint(event);
    pointerState.moved = true;
    renderSceneOverlay();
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

  if (pointerState.type === "move-external" || pointerState.type === "scale-external") {
    applyExternalTransform(getScenePoint(event));
    renderCanvasMeta({ preserveView: true });
    renderExternalRefs();
    renderSceneOverlay();
    return;
  }

  applyObjectTransform(getSvgPoint(event));
  renderObjects();
  renderOverlay();
  if (pointerState.type === "height-scale-objects") {
    renderPanels();
    notify3DPreview();
  }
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
    if (!pressed) {
      if (state.marquee) {
        finalizeMarqueeSelection();
        pointerState = null;
      }
      if (state.externalMarquee) {
        finalizeExternalMarqueeSelection();
        pointerState = null;
      }
    }
    renderOverlay();
    renderSceneOverlay();
  }
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });
}

function getNextExternalRefPlacement(index, width, height) {
  const mapRect = getMapRectInScene();
  return {
    x: mapRect.x - width - 140 - index * 36,
    y: mapRect.y + 40 + index * 36,
    width,
    height,
  };
}

async function importExternalRefFiles(files) {
  if (!files.length) {
    return;
  }

  const importedIds = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => resolve(event.target.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const image = await loadImageFromDataUrl(dataUrl);
    const scale = Math.min(1, EXTERNAL_REF_MAX_SIZE / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
    const width = Math.max(EXTERNAL_REF_MIN_SIZE, Math.round((image.naturalWidth || EXTERNAL_REF_MAX_SIZE) * scale));
    const height = Math.max(EXTERNAL_REF_MIN_SIZE, Math.round((image.naturalHeight || EXTERNAL_REF_MAX_SIZE) * scale));
    const placement = getNextExternalRefPlacement(index, width, height);

    const ref = {
      id: makeId("ext-ref", externalRefSeed++),
      name: file.name.replace(/\.[^.]+$/, "") || `外图 ${state.externalRefs.length + 1}`,
      dataUrl,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      opacity: 0.78,
      naturalWidth: image.naturalWidth || width,
      naturalHeight: image.naturalHeight || height,
      groupId: null,
    };

    state.externalRefs.push(ref);
    importedIds.push(ref.id);
  }

  setSelectedExternalRefIds(importedIds);
  pushHistory();
  renderAll({ preserveView: true });
  setStatus(`已导入 ${files.length} 张外部参考图`, true);
}

function attachEvents() {
  toolButtons.forEach((button) => {
    if (button.dataset.tool) {
      button.addEventListener("click", () => {
        setActiveTool(button.dataset.tool, true);
      });
    }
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
    if (!isScenePointInsideMap(getScenePoint(event))) {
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

    if (event.key === "Tab") {
      event.preventDefault();
      toggleViewModeByTab();
      return;
    }

    if (isTextInputLike(event.target)) {
      return;
    }


    const lowerKey = event.key.toLowerCase();
    const toolHotkey = TOOL_HOTKEY_MAP[event.code];

    if (!event.ctrlKey && !event.metaKey && !event.altKey && toolHotkey) {
      event.preventDefault();
      setActiveTool(toolHotkey, true);
      return;
    }

    if (state.activeTool === "edit" && lowerKey === "g" && (event.altKey || state.modifiers.alt) && state.selectedExternalRefIds.length) {
      event.preventDefault();
      toggleExternalGrouping();
      return;
    }

    if (state.activeTool === "edit" && lowerKey === "e" && (event.altKey || state.modifiers.alt) && state.selectedObjectIds.length) {
      event.preventDefault();
      mergeSelectedObjects();
      return;
    }

    if (state.activeTool === "edit" && lowerKey === "d" && !event.ctrlKey && !event.metaKey && !event.altKey && state.selectedObjectIds.length) {
      event.preventDefault();
      duplicateSelectedObjects();
      return;
    }

    if (!event.ctrlKey && !event.metaKey && !event.altKey && ["w", "e", "r", "t"].includes(lowerKey)) {
      event.preventDefault();
      const modeMap = { w: "move", e: "rotate", r: "scale", t: "height-scale" };
      setTransformMode(modeMap[lowerKey]);
      return;
    }




    if (lowerKey === "f") {
      event.preventDefault();
      centerViewportOnMap();
      setStatus("已回到绘制区域中心", true);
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
      if (state.selectedExternalRefIds.length) {
        clearExternalSelection();
        renderAll();
        setStatus("已取消外部参考图选择", true);
        return;
      }
    }

    if (event.key === "Delete") {
      event.preventDefault();
      if (state.selectedExternalRefIds.length) {
        deleteSelectedExternalRefs();
      } else if (state.selectedPointKeys.length) {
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
  saveProjectBtn?.addEventListener("click", saveProjectFile);
  openProjectBtn?.addEventListener("click", () => {
    projectFileInput?.click();
    closeFileMenu();
  });
  exportSceneMenuBtn?.addEventListener("click", () => {
    exportScene();
    closeFileMenu();
  });
  projectFileInput?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      await openProjectFile(file);
    } catch (error) {
      console.error(error);
      closeFileMenu();
      setStatus("打开工程失败：文件格式不正确", true);
    }
    projectFileInput.value = "";
  });
  document.addEventListener("click", (event) => {
    if (fileMenuToggle?.open && !fileMenuToggle.contains(event.target)) {
      closeFileMenu();
    }
  });
  finishDrawBtn.addEventListener("click", finalizeDrawing);
  applySettingsBtn.addEventListener("click", applySettings);


  importMapBackgroundBtn.addEventListener("click", () => {
    mapBackgroundInput.click();
  });
  mapBackgroundInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      state.mapBackground.dataUrl = loadEvent.target.result;
      state.mapBackground.name = file.name;
      pushHistory();
      renderAll();
      setStatus(`已导入绘制区域底图：${file.name}`, true);
    };
    reader.readAsDataURL(file);
    mapBackgroundInput.value = "";
  });

  importExternalRefBtn.addEventListener("click", () => {
    externalRefInput.click();
  });
  externalRefInput.addEventListener("change", async (event) => {
    const files = Array.from(event.target.files || []);
    try {
      await importExternalRefFiles(files);
    } catch {
      setStatus("导入外部参考图失败，请重试", true);
    }
    externalRefInput.value = "";
  });
}

function seedDemoObjects() {
  state.objects = [
    {
      id: makeId("obj", objectSeed++),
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
      id: makeId("obj", objectSeed++),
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
      id: makeId("obj", objectSeed++),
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
      id: makeId("obj", objectSeed++),
      name: "河流 1",
      type: "river",
      layerId: "water",
      color: "#2496f2",
      height: 40,
      width: DEFAULT_RIVER_WIDTH,
      points: [

        { x: 930, y: 60 },
        { x: 1010, y: 140 },
        { x: 980, y: 240 },
        { x: 1070, y: 340 },
        { x: 1000, y: 470 },
      ],
    },
    {
      id: makeId("obj", objectSeed++),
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

function getArtLibrary() {
  try {
    const raw = localStorage.getItem(ART_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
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
    thumb.title = `拖拽“${item.name || "元素"}”到绘制区域`;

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

    thumb.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("application/art-element", JSON.stringify(item));
      event.dataTransfer.effectAllowed = "copy";
    });

    mainArtLibGrid.appendChild(thumb);
  });
}

function computeArtBBox(pts) {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  pts.forEach((p) => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  });
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function placeArtElement(artItem, dropX, dropY) {
  let targetType = state.activeTool;
  if (targetType === "edit" || !TYPE_META[targetType] || TYPE_META[targetType].shape === "none") {
    targetType = artItem.shape === "polygon" ? "land" : "river";
  }

  const targetShape = TYPE_META[targetType].shape;
  if (targetShape !== artItem.shape) {
    const compatible = Object.entries(TYPE_META).find(([key, meta]) => meta.shape === artItem.shape && key !== "edit");
    if (!compatible) {
      setStatus("元素形状与当前工具不兼容", true);
      return;
    }
    targetType = compatible[0];
  }

  const toolMeta = TYPE_META[targetType];
  const artBB = computeArtBBox(artItem.points);
  const centerOffsetX = dropX - (artBB.x + artBB.w / 2);
  const centerOffsetY = dropY - (artBB.y + artBB.h / 2);
  const newPoints = artItem.points.map((p) => roundPoint(clampPoint({ x: p.x + centerOffsetX, y: p.y + centerOffsetY })));

  const object = {
    id: makeId("obj", objectSeed++),
    name: `${toolMeta.name}（${artItem.name || "元素"}）`,
    type: targetType,
    layerId: toolMeta.layerId,
    color: state.layers[toolMeta.layerId]?.color || toolMeta.color,
    height: state.draftDefaults.height,
    ...(targetType === "river" ? { width: DEFAULT_RIVER_WIDTH } : {}),
    points: newPoints,

  };


  if (artItem.subPaths && artItem.subPaths.length) {
    object.subPaths = artItem.subPaths.map((sp) => sp.map((p) => roundPoint(clampPoint({ x: p.x + centerOffsetX, y: p.y + centerOffsetY }))));
  }

  state.layers[object.layerId].visible = true;
  state.objects.push(object);
  setSelectedIds([object.id]);
  state.activeTool = "edit";
  clearPointSelection();
  pushHistory();
  renderAll();
  setStatus(`已放置元素“${artItem.name || "元素"}”为${toolMeta.name}`, true);
}

function attachArtLibEvents() {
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

  mainImportLibBtn.addEventListener("click", () => mainImportLibInput.click());
  mainImportLibInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      try {
        const data = JSON.parse(loadEvent.target.result);
        if (data.elements && Array.isArray(data.elements)) {
          const lib = getArtLibrary();
          const existingIds = new Set(lib.map((item) => item.id));
          let added = 0;
          data.elements.forEach((element) => {
            if (existingIds.has(element.id)) {
              element.id = `elem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            }
            lib.push(element);
            added += 1;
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

  canvasScroll.addEventListener("dragover", (event) => {
    if (event.dataTransfer.types.includes("application/art-element")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  });

  canvasScroll.addEventListener("drop", (event) => {
    event.preventDefault();
    const jsonStr = event.dataTransfer.getData("application/art-element");
    if (!jsonStr) return;
    try {
      const artItem = JSON.parse(jsonStr);
      const dropPoint = clampPoint(sceneToMapPoint(getScenePoint(event)));
      placeArtElement(artItem, dropPoint.x, dropPoint.y);
    } catch {
      setStatus("放置元素失败", true);
    }
  });
}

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
  for (let i = 1; i < points.length - 1; i += 1) {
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
    object.subPaths = object.subPaths.map((sp) => {
      if (sp.length <= 3) return sp;
      const simplified = rdpSimplify(sp, tolerance);
      return simplified.length >= 2 ? simplified : sp;
    });
    object.points = flattenSubPaths(object.subPaths);
  } else if (object.points.length > 3) {
    const simplified = rdpSimplify(object.points, tolerance);
    if (simplified.length >= 2) {
      object.points = simplified;
    }
  }
}

function previewOptimizedCount(object, tolerance) {
  if (object.subPaths && object.subPaths.length) {
    return object.subPaths.reduce((sum, sp) => sum + (sp.length <= 3 ? sp.length : rdpSimplify(sp, tolerance).length), 0);
  }
  return object.points.length <= 3 ? object.points.length : rdpSimplify(object.points, tolerance).length;
}

function showContextMenu(x, y, objectId, svgPoint) {
  contextMenuTarget = objectId;
  contextMenuPoint = svgPoint;
  const obj = getObjectById(objectId);
  if (!obj) return;
  contextMenu.style.display = "block";
  contextMenu.style.left = `${x}px`;
  contextMenu.style.top = `${y}px`;
  const items = contextMenu.querySelectorAll(".context-menu-item");
  items.forEach((item) => {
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
  const canvasRect = canvasScroll.getBoundingClientRect();
  optimizePanel.style.display = "block";
  optimizePanel.style.left = `${canvasRect.width / 2 - 130}px`;
  optimizePanel.style.top = `${100}px`;
  optimizeCurrentCount.textContent = obj.points.length;
  optimizeTolerance.value = "3";
  optimizeTargetCount.textContent = previewOptimizedCount(obj, 3);
  optimizePanel.dataset.objectId = objectId;
  optimizeTolerance.oninput = () => {
    const tol = Number(optimizeTolerance.value);
    optimizeTargetCount.textContent = previewOptimizedCount(obj, tol);
  };
}

function hideOptimizePanel() {
  optimizePanel.style.display = "none";
  optimizePanel.dataset.objectId = "";
}

function attachContextMenuEvents() {
  contextMenu.addEventListener("click", (event) => {
    const item = event.target.closest(".context-menu-item");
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
      state.objects = state.objects.filter((target) => target.id !== objId);
      clearSelection();
      pushHistory();
      renderAll();
      setStatus(`已删除 ${obj.name}`, true);
    }
  });

  optimizeApplyBtn.addEventListener("click", () => {
    const objId = optimizePanel.dataset.objectId;
    const obj = getObjectById(objId);
    if (!obj) {
      hideOptimizePanel();
      return;
    }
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

  document.addEventListener("click", (event) => {
    if (!contextMenu.contains(event.target)) {
      hideContextMenu();
    }
  });
}

function init() {
  syncInputsFromState();
  pushHistory();
  attachEvents();
  attachArtLibEvents();
  attachContextMenuEvents();

  // 2D/3D 视图切换优先绑定，避免后续渲染异常导致按钮失效
  if (viewMode2dBtn && viewMode3dBtn && threeViewportEl) {
    viewMode2dBtn.addEventListener("click", () => switchViewMode("2d", { focusTarget: false }));
    viewMode3dBtn.addEventListener("click", () => switchViewMode("3d", { focusTarget: false }));
  }


  renderAll();
}



init();
