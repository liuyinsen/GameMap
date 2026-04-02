/* ============================================================
   three-preview.js  —  独立 3D 预览模块
   ============================================================
   视图切换由 app.js 控制。本文件只负责：
   1. 监听 view-mode-changed 事件
   2. 懒加载 Three.js / polygon-clipping
   3. 渲染 3D 场景
   4. 处理 3D 对象级选择与变换回写
   ============================================================ */
(function () {
  "use strict";

  var THREE_CDNS = [
    "./vendor/three.min.js",
    "https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js",
    "https://unpkg.com/three@0.147.0/build/three.min.js"
  ];
  var ORBIT_CDNS = [
    "./vendor/OrbitControls.js",
    "https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/controls/OrbitControls.js",
    "https://unpkg.com/three@0.147.0/examples/js/controls/OrbitControls.js"
  ];
  var GLTF_CDNS = [
    "./vendor/GLTFExporter.js",
    "https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/exporters/GLTFExporter.js",
    "https://unpkg.com/three@0.147.0/examples/js/exporters/GLTFExporter.js"
  ];
  var POLY_CLIP_CDNS = [
    "./vendor/polygon-clipping.umd.min.js",
    "https://cdn.jsdelivr.net/npm/polygon-clipping@0.15.7/dist/polygon-clipping.umd.min.js",
    "https://unpkg.com/polygon-clipping@0.15.7/dist/polygon-clipping.umd.min.js"
  ];

  var MIN_EXTRUDE = 0.2;
  var DRAG_EPSILON = 0.0008;
  var MAX_HEIGHT_VALUE = 700;
  var MIN_TRANSFORM_SCALE = 0.15;
  var MAX_TRANSFORM_SCALE = 8;


  var ps = {


    snapshot: null,
    context: null,
    bridge: null,
    activePreset: "perspective",
    transformMode: "move",
    keyState: {},
    initFocus: false,
    loading: false,
    loaded: false,
    drag: null,
    marquee: null,
  };


  var vpEl = document.getElementById("threeViewport");
  var canvasEl = document.getElementById("threeCanvas");
  var msgEl = document.getElementById("threeMessage");
  var metaEl = document.getElementById("threeMeta");
  var heightInputEl = document.getElementById("threeHeightInput");
  var heightValueEl = document.getElementById("threeHeightValue");


  function cl(v, lo, hi) {
    return Math.min(Math.max(v, lo), hi);
  }

  function normalizePositiveScale(value, fallback) {
    var numeric = Math.abs(Number(value));
    return isFinite(numeric) && numeric > 0 ? numeric : (fallback || 1);
  }

  function clampTransformScale(value, min, max) {
    var lower = min == null ? MIN_TRANSFORM_SCALE : min;
    var upper = max == null ? MAX_TRANSFORM_SCALE : max;
    return cl(normalizePositiveScale(value, lower), lower, upper);
  }

  function isPolyType(type) {

    return type === "land" || type === "mountain" || type === "lake";
  }

  function isLayerVisible(snap, obj) {
    return !snap.layers[obj.layerId] || snap.layers[obj.layerId].visible !== false;
  }

  function setMsg(text, isError) {
    if (!msgEl) return;
    msgEl.textContent = text || "";
    msgEl.className = text ? ("three-viewport-message" + (isError ? " error" : "")) : "three-viewport-message hidden";
  }

  function setMeta(text) {
    if (metaEl) metaEl.textContent = text;
  }

  function formatMeters(value) {
    var n = Math.max(Number(value) || 0, 0);
    if (n >= 100) return Math.round(n) + "m";
    var rounded = Math.round(n * 10) / 10;
    return (Math.abs(rounded - Math.round(rounded)) < 0.001
      ? String(Math.round(rounded))
      : rounded.toFixed(1).replace(/\.0$/, "")) + "m";
  }

  function formatHeightControlValue(value) {
    return Math.round(Math.max(Number(value) || 0, 0)).toLocaleString("en-US") + "m";
  }

  function syncHeightSliderUi(customText) {
    if (!heightInputEl) return;
    var min = Number(heightInputEl.min) || 0;
    var max = Number(heightInputEl.max) || 100;
    var current = Number(heightInputEl.value) || min;
    var percent = max <= min ? 0 : cl(((current - min) / (max - min)) * 100, 0, 100);
    heightInputEl.style.setProperty("--slider-fill", percent + "%");
    if (heightValueEl) {
      heightValueEl.textContent = customText || formatHeightControlValue(current);
    }
  }

  function clonePoints(points) {

    return (points || []).map(function (point) {
      return {
        x: Number(point && point.x) || 0,
        y: Number(point && point.y) || 0,
      };
    });
  }

  function getSnapshotObject(id, snap) {
    var source = snap || ps.snapshot;
    if (!source || !source.objects) return null;
    for (var i = 0; i < source.objects.length; i++) {
      if (source.objects[i].id === id) return source.objects[i];
    }
    return null;
  }

  function applyPatchesToSnapshot(patches) {
    if (!ps.snapshot || !Array.isArray(ps.snapshot.objects)) return;
    (Array.isArray(patches) ? patches : []).forEach(function (patch) {
      if (!patch || !patch.id) return;
      var target = getSnapshotObject(patch.id, ps.snapshot);
      if (!target) return;
      if (Array.isArray(patch.points) && patch.points.length) {
        target.points = clonePoints(patch.points);
        if (target.subPaths && target.subPaths.length) {
          var nextSubPaths = [];
          var offset = 0;
          target.subPaths.forEach(function (sp) {
            var size = sp.length;
            nextSubPaths.push(target.points.slice(offset, offset + size));
            offset += size;
          });
          target.subPaths = nextSubPaths;
        }
      }
      if (patch.height !== undefined) {
        target.height = cl(Number(patch.height) || 0, 0, MAX_HEIGHT_VALUE);
      }

    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function makeTextSprite(text, options) {
    options = options || {};
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");
    var fontSize = options.fontSize || 44;
    var padX = options.paddingX || 18;
    var padY = options.paddingY || 12;
    var fontFamily = options.fontFamily || "'Segoe UI', 'PingFang SC', sans-serif";
    ctx.font = "700 " + fontSize + "px " + fontFamily;
    var metrics = ctx.measureText(text);
    canvas.width = Math.ceil(metrics.width + padX * 2);
    canvas.height = Math.ceil(fontSize + padY * 2);

    ctx = canvas.getContext("2d");
    ctx.font = "700 " + fontSize + "px " + fontFamily;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (options.fillStyle !== "transparent") {
      ctx.fillStyle = options.fillStyle || "rgba(15, 23, 42, 0.82)";
      roundRect(ctx, 0, 0, canvas.width, canvas.height, options.radius || 16);
      ctx.fill();
    }
    if (options.strokeStyle) {
      ctx.strokeStyle = options.strokeStyle;
      ctx.lineWidth = options.lineWidth || 2;
      roundRect(ctx, 1, 1, canvas.width - 2, canvas.height - 2, options.radius || 16);
      ctx.stroke();
    }

    ctx.fillStyle = options.textColor || "#f8fafc";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

    var texture = new THREE.CanvasTexture(canvas);
    if (texture.colorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    var material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: options.depthTest === true,
      depthWrite: false,
    });
    var sprite = new THREE.Sprite(material);
    var worldHeight = options.worldHeight || 22;
    var aspect = canvas.width / Math.max(canvas.height, 1);
    sprite.scale.set(worldHeight * aspect, worldHeight, 1);
    if (options.position) sprite.position.copy(options.position);
    sprite.renderOrder = options.renderOrder || 30;
    return sprite;
  }

  function makeLine(points, color, opacity, depthTest) {
    var geo = new THREE.BufferGeometry().setFromPoints(points);
    var mat = new THREE.LineBasicMaterial({
      color: color,
      transparent: opacity !== undefined && opacity < 1,
      opacity: opacity === undefined ? 1 : opacity,
      depthTest: depthTest !== false,
      depthWrite: false,
    });
    var line = new THREE.Line(geo, mat);
    if (depthTest === false) line.renderOrder = 20;
    return line;
  }

  function applyOrbitControlScheme(controls, altMode) {
    if (!controls || typeof THREE === "undefined") return;
    controls.mouseButtons = altMode
      ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
  }

  /* ---------- 加载脚本 ---------- */

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + url + '"]');
      if (existing) {
        if (existing.dataset.loaded === "true") {
          resolve();
          return;
        }
        existing.addEventListener("load", function () { resolve(); }, { once: true });
        existing.addEventListener("error", function () { reject(new Error("加载失败: " + url)); }, { once: true });
        return;
      }

      var script = document.createElement("script");
      script.src = url;
      script.onload = function () {
        script.dataset.loaded = "true";
        resolve();
      };
      script.onerror = function () {
        reject(new Error("加载失败: " + url));
      };
      document.head.appendChild(script);
    });
  }

  async function loadFromCandidates(urls) {
    var lastError = null;
    for (var i = 0; i < urls.length; i++) {
      try {
        await loadScript(urls[i]);
        return;
      } catch (error) {
        lastError = error;
        console.warn("[3D] 资源加载失败，尝试备用源：", urls[i], error);
      }
    }
    throw lastError || new Error("资源加载失败");
  }

  async function loadDeps() {
    if (typeof polygonClipping === "undefined" || !polygonClipping.union) {
      await loadFromCandidates(POLY_CLIP_CDNS);
    }
    if (typeof THREE === "undefined" || !THREE.WebGLRenderer) {
      await loadFromCandidates(THREE_CDNS);
    }
    if (!THREE.OrbitControls) {
      await loadFromCandidates(ORBIT_CDNS);
    }
    if (!THREE.GLTFExporter) {
      await loadFromCandidates(GLTF_CDNS);
    }
  }

  /* ---------- 初始化场景 ---------- */
  function initScene() {
    var renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x050a14, 1);
    if (renderer.outputColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvasEl.innerHTML = "";
    canvasEl.appendChild(renderer.domElement);
    var marqueeEl = document.createElement("div");
    marqueeEl.className = "three-selection-box hidden";
    canvasEl.appendChild(marqueeEl);

    var scene = new THREE.Scene();

    scene.fog = new THREE.Fog(0x050a14, 1600, 6500);

    var camera = new THREE.PerspectiveCamera(52, 1, 0.1, 50000);
    camera.up.set(0, 0, 1);
    camera.position.set(820, -980, 720);

    var controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(420, -420, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.zoomSpeed = 0.92;
    controls.panSpeed = 0.82;
    applyOrbitControlScheme(controls, false);

    renderer.domElement.addEventListener("pointerdown", function (event) {
      applyOrbitControlScheme(controls, !!event.altKey);
    }, true);
    renderer.domElement.addEventListener("pointercancel", function () {
      applyOrbitControlScheme(controls, false);
    }, true);
    window.addEventListener("pointerup", function () {
      applyOrbitControlScheme(controls, false);
    }, true);
    window.addEventListener("blur", function () {
      applyOrbitControlScheme(controls, false);
    });

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.18));
    var fill = new THREE.DirectionalLight(0xffffff, 0.92);
    fill.position.set(900, -1200, 1300);
    scene.add(fill);
    var rim = new THREE.DirectionalLight(0x93c5fd, 0.38);
    rim.position.set(-800, 600, 900);
    scene.add(rim);

    var helpers = new THREE.Group();
    var objects = new THREE.Group();
    var exportG = new THREE.Group();
    scene.add(helpers);
    scene.add(objects);

    var raycaster = new THREE.Raycaster();
    raycaster.params.Line.threshold = 6;

    function resize() {
      var w = Math.max(1, canvasEl.clientWidth);
      var h = Math.max(1, canvasEl.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(resize).observe(canvasEl);
    } else {
      window.addEventListener("resize", resize);
    }
    resize();


    return {
      renderer: renderer,
      scene: scene,
      camera: camera,
      controls: controls,
      helpers: helpers,
      objects: objects,
      exportG: exportG,
      raycaster: raycaster,
      groundPlane: new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
      objectNodes: Object.create(null),
      marqueeEl: marqueeEl,
    };
  }


  /* ---------- 坐标 ---------- */
  function toM(v, ppu) {
    return Number(v || 0) / Math.max(Number(ppu) || 1, 0.0001);
  }

  function fromM(v, ppu) {
    return Number(v || 0) * Math.max(Number(ppu) || 1, 0.0001);
  }

  function toW(p, ppu) {
    return new THREE.Vector2(toM(p.x, ppu), -toM(p.y, ppu));
  }

  function toPixelPoint(point, ppu) {
    return {
      x: fromM(point.x, ppu),
      y: -fromM(point.y, ppu),
    };
  }

  function sanitize(points) {
    var out = [];
    points.forEach(function (p) {
      var prev = out[out.length - 1];
      if (!prev || Math.hypot(prev.x - p.x, prev.y - p.y) > 0.0001) out.push(p);
    });
    if (out.length > 2 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) < 0.0001) out.pop();
    return out;
  }

  function ringEquals(a, b) {
    return !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.0001;
  }

  function ringToClip(points, ppu) {
    var worldPoints = sanitize(points.map(function (p) { return toW(p, ppu); }));
    if (worldPoints.length < 3) return null;
    var ring = worldPoints.map(function (p) { return [p.x, p.y]; });
    if (!ringEquals(ring[0], ring[ring.length - 1])) {
      ring.push([ring[0][0], ring[0][1]]);
    }
    return ring;
  }

  function ringToThreePoints(ring) {
    var pts = [];
    ring.forEach(function (pair) {
      var x = Number(pair[0]) || 0;
      var y = Number(pair[1]) || 0;
      var prev = pts[pts.length - 1];
      if (!prev || Math.hypot(prev.x - x, prev.y - y) > 0.0001) {
        pts.push(new THREE.Vector2(x, y));
      }
    });
    if (pts.length > 2) {
      var first = pts[0];
      var last = pts[pts.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 0.0001) pts.pop();
    }
    return pts;
  }

  function objectToMultiPolygon(obj, snap) {
    var ppu = snap.config.pixelsPerUnit;
    var subs = obj.subPaths && obj.subPaths.length ? obj.subPaths : [obj.points];
    var multi = [];
    subs.forEach(function (subPath) {
      var ring = ringToClip(subPath, ppu);
      if (ring) multi.push([ring]);
    });
    return multi;
  }

  function buildShapeFromPolygon(polygon) {
    if (!polygon || !polygon.length) return null;
    var outer = ringToThreePoints(polygon[0]);
    if (outer.length < 3) return null;
    var shape = new THREE.Shape(outer);
    for (var i = 1; i < polygon.length; i++) {
      var holePts = ringToThreePoints(polygon[i]);
      if (holePts.length >= 3) {
        shape.holes.push(new THREE.Path(holePts));
      }
    }
    return shape;
  }

  function riverWidth(o) {
    var width = Number(o && o.width);
    var normalized = isFinite(width) ? Math.round(width * 10) / 10 : 8;
    return cl(normalized, 1, 200);
  }

  function pR(o) {
    var h = Math.max(Number(o.height) || 0, 0);
    if (o.type === "river") return cl(riverWidth(o) * 0.5, 0.5, 100);
    if (o.type === "route") return cl(h * 0.035, 0.8, 4);
    return cl(h * 0.05, 1, 6);
  }


  /* ---------- 网格 ---------- */
  function addDimTick(group, center, dir, size, color) {
    group.add(makeLine([
      center.clone().addScaledVector(dir, -size * 0.5),
      center.clone().addScaledVector(dir, size * 0.5)
    ], color, 0.96, false));
  }

  function buildAxisGuide(snap) {
    var g = new THREE.Group();
    var axisLen = Math.max(Math.min(snap.config.mapWidth, snap.config.mapHeight) * 0.12, 70);
    var headLen = axisLen * 0.14;
    var headWidth = axisLen * 0.065;
    var labelH = Math.max(axisLen * 0.18, 18);
    var origin = new THREE.Vector3(0, 0, 0);

    g.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, axisLen, 0xf87171, headLen, headWidth));
    g.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, axisLen, 0x34d399, headLen, headWidth));
    g.add(new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), origin, axisLen * 0.92, 0x60a5fa, headLen, headWidth));

    g.add(makeTextSprite("X", {
      position: new THREE.Vector3(axisLen * 1.18, 0, 0),
      worldHeight: labelH,
      fillStyle: "rgba(127, 29, 29, 0.84)",
      strokeStyle: "rgba(254, 202, 202, 0.5)",
      textColor: "#fee2e2",
    }));
    g.add(makeTextSprite("Y", {
      position: new THREE.Vector3(0, axisLen * 1.18, 0),
      worldHeight: labelH,
      fillStyle: "rgba(6, 78, 59, 0.84)",
      strokeStyle: "rgba(167, 243, 208, 0.48)",
      textColor: "#d1fae5",
    }));
    g.add(makeTextSprite("Z", {
      position: new THREE.Vector3(0, 0, axisLen * 1.08),
      worldHeight: labelH,
      fillStyle: "rgba(30, 64, 175, 0.84)",
      strokeStyle: "rgba(191, 219, 254, 0.48)",
      textColor: "#dbeafe",
    }));
    g.add(makeTextSprite("O", {
      position: new THREE.Vector3(axisLen * 0.08, axisLen * 0.08, axisLen * 0.04),
      worldHeight: Math.max(labelH * 0.78, 14),
      fillStyle: "rgba(15, 23, 42, 0.84)",
      strokeStyle: "rgba(148, 163, 184, 0.44)",
      textColor: "#f8fafc",
    }));
    return g;
  }

  function getPrimaryDimensionObject(snap) {
    if (!snap || !Array.isArray(snap.selectedObjectIds) || !snap.selectedObjectIds.length) return null;
    for (var i = 0; i < snap.selectedObjectIds.length; i++) {
      var obj = getSnapshotObject(snap.selectedObjectIds[i], snap);
      if (obj && isLayerVisible(snap, obj) && obj.points && obj.points.length) {
        return obj;
      }
    }
    return null;
  }

  function buildDimensionMarkers(snap) {
    var visibleObjects = snap.objects.filter(function (obj) {
      return isLayerVisible(snap, obj) && obj.points && obj.points.length;
    });
    if (!visibleObjects.length) return null;

    var focusObject = getPrimaryDimensionObject(snap);
    var b = focusObject ? getBoundsFromObjects(snap, [focusObject], false) : getBounds(snap, false);
    if (!b) return null;

    var g = new THREE.Group();
    var span = Math.max(b.sx, b.sy, b.sz, 24);
    var offset = Math.max(span * 0.06, 18);
    var tick = Math.max(span * 0.026, 8);
    var labelH = Math.max(span * 0.05, 18);

    var xColor = 0xf59e0b;
    var yColor = 0xa78bfa;
    var zColor = 0x38bdf8;

    var xStart = new THREE.Vector3(b.minX, b.maxY + offset, b.minZ);
    var xEnd = new THREE.Vector3(b.maxX, b.maxY + offset, b.minZ);
    g.add(makeLine([new THREE.Vector3(b.minX, b.maxY, b.minZ), xStart], xColor, 0.72, false));
    g.add(makeLine([new THREE.Vector3(b.maxX, b.maxY, b.minZ), xEnd], xColor, 0.72, false));
    g.add(makeLine([xStart, xEnd], xColor, 0.96, false));
    addDimTick(g, xStart, new THREE.Vector3(0, 1, 0), tick, xColor);
    addDimTick(g, xEnd, new THREE.Vector3(0, 1, 0), tick, xColor);
    g.add(makeTextSprite("X  " + formatMeters(b.sx), {
      position: new THREE.Vector3((b.minX + b.maxX) * 0.5, b.maxY + offset + tick * 1.25, b.minZ),
      worldHeight: labelH,
      fillStyle: "rgba(120, 53, 15, 0.86)",
      strokeStyle: "rgba(253, 230, 138, 0.4)",
      textColor: "#fef3c7",
    }));

    var yStart = new THREE.Vector3(b.maxX + offset, b.minY, b.minZ);
    var yEnd = new THREE.Vector3(b.maxX + offset, b.maxY, b.minZ);
    g.add(makeLine([new THREE.Vector3(b.maxX, b.minY, b.minZ), yStart], yColor, 0.72, false));
    g.add(makeLine([new THREE.Vector3(b.maxX, b.maxY, b.minZ), yEnd], yColor, 0.72, false));
    g.add(makeLine([yStart, yEnd], yColor, 0.96, false));
    addDimTick(g, yStart, new THREE.Vector3(1, 0, 0), tick, yColor);
    addDimTick(g, yEnd, new THREE.Vector3(1, 0, 0), tick, yColor);
    g.add(makeTextSprite("Y  " + formatMeters(b.sy), {
      position: new THREE.Vector3(b.maxX + offset + tick * 1.5, (b.minY + b.maxY) * 0.5, b.minZ),
      worldHeight: labelH,
      fillStyle: "rgba(76, 29, 149, 0.86)",
      strokeStyle: "rgba(221, 214, 254, 0.38)",
      textColor: "#ede9fe",
    }));

    var zStart = new THREE.Vector3(b.maxX + offset * 0.72, b.maxY + offset * 0.72, b.minZ);
    var zEnd = new THREE.Vector3(b.maxX + offset * 0.72, b.maxY + offset * 0.72, b.maxZ);
    g.add(makeLine([new THREE.Vector3(b.maxX, b.maxY, b.minZ), zStart], zColor, 0.72, false));
    g.add(makeLine([new THREE.Vector3(b.maxX, b.maxY, b.maxZ), zEnd], zColor, 0.72, false));
    g.add(makeLine([zStart, zEnd], zColor, 0.96, false));
    addDimTick(g, zStart, new THREE.Vector3(1, 0, 0), tick, zColor);
    addDimTick(g, zEnd, new THREE.Vector3(1, 0, 0), tick, zColor);
    g.add(makeTextSprite("Z  " + formatMeters(b.sz), {
      position: new THREE.Vector3(zEnd.x + tick * 1.4, zEnd.y, (b.minZ + b.maxZ) * 0.5),
      worldHeight: labelH,
      fillStyle: "rgba(8, 47, 73, 0.86)",
      strokeStyle: "rgba(186, 230, 253, 0.4)",
      textColor: "#e0f2fe",
    }));

    return g;
  }


  function buildGrid(snap) {
    var g = new THREE.Group();
    var mw = snap.config.mapWidth;
    var mh = snap.config.mapHeight;
    var gs = snap.config.gridSize;
    var cols = Math.max(1, Math.round(mw / gs));
    var rows = Math.max(1, Math.round(mh / gs));
    var minor = [];
    var major = [];

    for (var c = 0; c <= cols; c++) {
      var x = Math.min(c * gs, mw);
      (c % 5 === 0 ? major : minor).push(x, 0, 0, x, -mh, 0);
    }
    for (var r = 0; r <= rows; r++) {
      var y = -Math.min(r * gs, mh);
      (r % 5 === 0 ? major : minor).push(0, y, 0, mw, y, 0);
    }

    if (minor.length) {
      var g1 = new THREE.BufferGeometry();
      g1.setAttribute("position", new THREE.Float32BufferAttribute(minor, 3));
      g.add(new THREE.LineSegments(g1, new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.58 })));
    }
    if (major.length) {
      var g2 = new THREE.BufferGeometry();
      g2.setAttribute("position", new THREE.Float32BufferAttribute(major, 3));
      g.add(new THREE.LineSegments(g2, new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.88 })));
    }

    var borderPoints = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(mw, 0, 0),
      new THREE.Vector3(mw, -mh, 0),
      new THREE.Vector3(0, -mh, 0),
    ];
    g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(borderPoints), new THREE.LineBasicMaterial({ color: 0x93c5fd })));
    g.add(buildAxisGuide(snap));
    var dims = buildDimensionMarkers(snap);
    if (dims) g.add(dims);
    return g;
  }

  /* ---------- 几何 ---------- */
  function markObjectNode(node, obj) {
    if (!node || !obj) return node;
    node.name = obj.name || obj.id;
    node.userData = node.userData || {};
    node.userData.objectId = obj.id;
    node.userData.objectType = obj.type;
    node.traverse(function (child) {
      child.userData = child.userData || {};
      child.userData.objectId = obj.id;
      child.userData.objectType = obj.type;
    });
    return node;
  }

  function buildTubeNode(obj, snap, opts) {
    var ppu = snap.config.pixelsPerUnit;
    var pts = sanitize(obj.points.map(function (p) { return toW(p, ppu); }));
    if (pts.length < 2) return null;

    var radius = pR(obj);
    var selected = !!opts.selected;
    var curve = new THREE.CatmullRomCurve3(
      pts.map(function (p) { return new THREE.Vector3(p.x, p.y, radius * 0.6); }),
      false,
      "centripetal"
    );
    var geo = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 12), radius, 12, false);
    var clr = new THREE.Color(obj.color || "#ffffff");
    var mat = new THREE.MeshStandardMaterial({
      color: clr,
      roughness: obj.type === "river" ? 0.28 : 0.62,
      emissive: selected ? new THREE.Color(0x60a5fa) : new THREE.Color(0),
      emissiveIntensity: selected ? 0.16 : 0,
    });

    var node = new THREE.Group();
    node.add(new THREE.Mesh(geo, mat));
    if (opts.outline) {
      node.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: clr.clone().multiplyScalar(0.6) })));
    }
    return markObjectNode(node, obj);
  }

  function buildPolyNode(obj, snap, opts) {
    var polygons = objectToMultiPolygon(obj, snap);
    if (!polygons.length) return null;

    var selected = !!opts.selected;
    var node = new THREE.Group();
    var depth = Math.max(Number(obj.height) || 0, MIN_EXTRUDE);
    var clr = new THREE.Color(obj.color || "#8dd357");

    polygons.forEach(function (polygon) {
      var shape = buildShapeFromPolygon(polygon);
      if (!shape) return;
      try {
        var geo = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false });
        geo.computeVertexNormals();
        var mat = new THREE.MeshStandardMaterial({
          color: clr,
          roughness: obj.type === "lake" ? 0.18 : 0.72,
          metalness: obj.type === "lake" ? 0.12 : 0.04,
          transparent: obj.type === "lake",
          opacity: obj.type === "lake" ? 0.86 : 1,
          side: THREE.DoubleSide,
          emissive: selected ? new THREE.Color(0x60a5fa) : new THREE.Color(0),
          emissiveIntensity: selected ? 0.18 : 0,
        });
        var mesh = new THREE.Mesh(geo, mat);
        node.add(mesh);
        if (opts.outline) {
          node.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: clr.clone().multiplyScalar(0.6) })));
        }
      } catch (err) {
        console.warn("[3D] poly extrusion failed", obj.name || obj.id, err);
      }
    });

    return node.children.length ? markObjectNode(node, obj) : null;
  }

  /* ---------- 清理 ---------- */
  function disposeMaterial(material) {
    if (!material) return;
    if (material.map) material.map.dispose();
    material.dispose();
  }

  function clearG(group) {
    while (group.children.length) {
      var child = group.children[0];
      child.traverse(function (node) {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          if (Array.isArray(node.material)) {
            node.material.forEach(disposeMaterial);
          } else {
            disposeMaterial(node.material);
          }
        }
      });
      group.remove(child);
    }
  }

  /* ---------- 包围盒 & 相机 ---------- */
  function getBoundsFromObjects(snap, objects, fallbackToMap) {
    var ppu = snap.config.pixelsPerUnit;
    var source = (Array.isArray(objects) ? objects : []).filter(function (obj) {
      return obj && obj.points && obj.points.length;
    });

    var minX = 0;
    var maxX = snap.config.mapWidth;
    var minY = -snap.config.mapHeight;
    var maxY = 0;
    var minZ = 0;
    var maxZ = 10;

    if (!source.length) {
      if (!fallbackToMap) return null;
    } else {
      minX = Infinity;
      maxX = -Infinity;
      minY = Infinity;
      maxY = -Infinity;
      maxZ = -Infinity;

      source.forEach(function (obj) {
        var radius = pR(obj);
        obj.points.forEach(function (p) {
          var x = toM(p.x, ppu);
          var y = -toM(p.y, ppu);
          minX = Math.min(minX, x - radius);
          maxX = Math.max(maxX, x + radius);
          minY = Math.min(minY, y - radius);
          maxY = Math.max(maxY, y + radius);
        });
        if (obj.type === "river" || obj.type === "route") {
          maxZ = Math.max(maxZ, radius * 1.3);
        } else {
          maxZ = Math.max(maxZ, Math.max(Number(obj.height) || 0, MIN_EXTRUDE));
        }
      });
    }

    return {
      minX: minX,
      maxX: maxX,
      minY: minY,
      maxY: maxY,
      minZ: minZ,
      maxZ: maxZ,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      cz: (minZ + maxZ) / 2,
      sx: Math.max(maxX - minX, 1),
      sy: Math.max(maxY - minY, 1),
      sz: Math.max(maxZ - minZ, 1),
    };
  }

  function getBounds(snap, selectedOnly) {
    var visible = snap.objects.filter(function (obj) {
      var vis = isLayerVisible(snap, obj);
      var selected = snap.selectedObjectIds.indexOf(obj.id) >= 0;
      return vis && (!selectedOnly || selected);
    });
    return getBoundsFromObjects(snap, visible, true);
  }


  function fitCam(preset, selectedOnly) {
    var ctx = ps.context;
    var snap = ps.snapshot;
    if (!ctx || !snap) return;

    var bounds = getBounds(snap, selectedOnly && snap.selectedObjectIds.length);
    var span = Math.max(bounds.sx, bounds.sy, bounds.sz, 12);
    var dist = span * (preset === "top" ? 1.65 : 1.85);
    var center = new THREE.Vector3(bounds.cx, bounds.cy, bounds.cz);
    var offset = preset === "top"
      ? new THREE.Vector3(dist * 0.02, -dist * 0.14, dist * 1.08)
      : new THREE.Vector3(dist * 0.9, -dist * 1.02, dist * 0.72);

    ctx.camera.near = Math.max(span / 5000, 0.1);
    ctx.camera.far = Math.max(span * 40, 8000);
    ctx.camera.updateProjectionMatrix();
    ctx.camera.position.copy(center.clone().add(offset));
    ctx.controls.target.copy(center);
    ctx.controls.update();
  }

  /* ---------- 3D 编辑 ---------- */
  function syncTransformButtons() {
    if (!vpEl) return;
    vpEl.querySelectorAll("[data-3d-transform]").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.threeTransform === ps.transformMode);
    });
  }

  function syncHeightInput() {
    if (!heightInputEl) return;
    var snap = ps.snapshot;
    var selected = snap && snap.selectedObjectIds ? snap.selectedObjectIds.map(function (id) {
      return getSnapshotObject(id, snap);
    }).filter(Boolean) : [];

    if (!selected.length) {
      heightInputEl.disabled = true;
      heightInputEl.value = "0";
      syncHeightSliderUi("未选中");
      return;
    }

    var firstHeight = cl(Math.max(0, Number(selected[0].height) || 0), 0, MAX_HEIGHT_VALUE);
    var sameHeight = selected.every(function (obj) {
      return Math.abs((Number(obj.height) || 0) - firstHeight) < 0.001;
    });

    heightInputEl.disabled = false;
    heightInputEl.value = String(firstHeight);
    syncHeightSliderUi(sameHeight ? formatHeightControlValue(firstHeight) : "多值");
  }


  function syncEditUi() {
    syncTransformButtons();
    syncHeightInput();
  }

  function setTransformMode(mode, announce) {
    if (!["move", "rotate", "scale", "height-scale"].includes(mode)) return;
    ps.transformMode = mode;
    syncTransformButtons();
    if (ps.bridge && typeof ps.bridge.setTransformMode === "function") {
      ps.bridge.setTransformMode(mode, { announce: !!announce });
    }
    if (ps.snapshot) {
      ps.snapshot.transformMode = mode;
    }
  }



  function setSelection(ids) {
    if (!ps.bridge || typeof ps.bridge.selectObjects !== "function") return;
    ps.bridge.selectObjects(ids);
  }

  function getSelectedSnapshotObjects() {
    var snap = ps.snapshot;
    if (!snap || !snap.selectedObjectIds) return [];
    return snap.selectedObjectIds.map(function (id) {
      return getSnapshotObject(id, snap);
    }).filter(Boolean);
  }

  function applyHeightToSelection(nextHeight, options) {
    options = options || {};
    var shouldCommit = options.commit !== false;
    var selected = getSelectedSnapshotObjects();
    if (!selected.length || !ps.bridge || typeof ps.bridge.applyObjectPatches !== "function") return;

    var height = cl(Math.max(0, Number(nextHeight) || 0), 0, MAX_HEIGHT_VALUE);
    var patches = selected.map(function (obj) {
      return { id: obj.id, height: height };
    });

    ps.bridge.applyObjectPatches(patches, { refreshUi: false });
    applyPatchesToSnapshot(patches);
    if (ps.context && ps.snapshot) {
      rebuild(ps.snapshot);
    }
    syncHeightInput();
    if (shouldCommit && ps.bridge && typeof ps.bridge.commitChanges === "function") {
      ps.bridge.commitChanges(selected.length > 1 ? "对象高度已批量更新" : "对象高度已更新");
    }
  }


  function getPointerNdc(event) {
    var ctx = ps.context;
    var rect = ctx.renderer.domElement.getBoundingClientRect();
    var x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    var y = -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
    return new THREE.Vector2(x, y);
  }

  function getPointerWorldOnGround(event) {
    var ctx = ps.context;
    if (!ctx) return null;
    ctx.raycaster.setFromCamera(getPointerNdc(event), ctx.camera);
    var hit = new THREE.Vector3();
    return ctx.raycaster.ray.intersectPlane(ctx.groundPlane, hit) ? hit : null;
  }

  function getHitObjectId(event) {
    var ctx = ps.context;
    if (!ctx) return null;
    ctx.raycaster.setFromCamera(getPointerNdc(event), ctx.camera);
    var hits = ctx.raycaster.intersectObjects(ctx.objects.children, true);
    for (var i = 0; i < hits.length; i++) {
      var current = hits[i].object;
      while (current) {
        if (current.userData && current.userData.objectId) {
          return current.userData.objectId;
        }
        current = current.parent;
      }
    }
    return null;
  }

  function getPointerCanvasPoint(event) {
    var ctx = ps.context;
    if (!ctx) return null;
    var rect = ctx.renderer.domElement.getBoundingClientRect();
    return {
      x: cl(event.clientX - rect.left, 0, Math.max(rect.width, 1)),
      y: cl(event.clientY - rect.top, 0, Math.max(rect.height, 1)),
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
    };
  }

  function normalizeScreenRect(start, current) {
    return {
      left: Math.min(start.x, current.x),
      top: Math.min(start.y, current.y),
      right: Math.max(start.x, current.x),
      bottom: Math.max(start.y, current.y),
      width: Math.abs(current.x - start.x),
      height: Math.abs(current.y - start.y),
    };
  }

  function updateMarqueeVisual() {
    var ctx = ps.context;
    if (!ctx || !ctx.marqueeEl) return;
    if (!ps.marquee || !ps.marquee.moved) {
      ctx.marqueeEl.className = "three-selection-box hidden";
      return;
    }
    var rect = normalizeScreenRect(ps.marquee.start, ps.marquee.current);
    ctx.marqueeEl.className = "three-selection-box";
    ctx.marqueeEl.style.left = rect.left + "px";
    ctx.marqueeEl.style.top = rect.top + "px";
    ctx.marqueeEl.style.width = Math.max(rect.width, 1) + "px";
    ctx.marqueeEl.style.height = Math.max(rect.height, 1) + "px";
  }

  function clearMarqueeVisual() {
    var ctx = ps.context;
    if (!ctx || !ctx.marqueeEl) return;
    ctx.marqueeEl.className = "three-selection-box hidden";
  }

  function startMarquee(event) {
    var point = getPointerCanvasPoint(event);
    if (!point) return;
    ps.marquee = {
      start: point,
      current: point,
      moved: false,
      additive: !!event.shiftKey,
    };
    clearMarqueeVisual();
  }

  function updateMarquee(event) {
    if (!ps.marquee) return;
    var point = getPointerCanvasPoint(event);
    if (!point) return;
    ps.marquee.current = point;
    var rect = normalizeScreenRect(ps.marquee.start, point);
    ps.marquee.moved = rect.width > 3 || rect.height > 3;
    updateMarqueeVisual();
  }

  function rectIntersects(a, b) {
    return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
  }

  function getObjectScreenRect(id) {
    var ctx = ps.context;
    if (!ctx) return null;
    var node = ctx.objectNodes[id];
    if (!node) return null;

    ctx.camera.updateMatrixWorld();
    node.updateWorldMatrix(true, true);

    var box = new THREE.Box3().setFromObject(node);
    if (box.isEmpty()) return null;

    var projScreenMatrix = new THREE.Matrix4().multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
    var frustum = new THREE.Frustum();
    frustum.setFromProjectionMatrix(projScreenMatrix);
    if (!frustum.intersectsBox(box)) return null;

    var domRect = ctx.renderer.domElement.getBoundingClientRect();
    var canvasWidth = Math.max(domRect.width, 1);
    var canvasHeight = Math.max(domRect.height, 1);

    var corners = [

      new THREE.Vector3(box.min.x, box.min.y, box.min.z),
      new THREE.Vector3(box.min.x, box.min.y, box.max.z),
      new THREE.Vector3(box.min.x, box.max.y, box.min.z),
      new THREE.Vector3(box.min.x, box.max.y, box.max.z),
      new THREE.Vector3(box.max.x, box.min.y, box.min.z),
      new THREE.Vector3(box.max.x, box.min.y, box.max.z),
      new THREE.Vector3(box.max.x, box.max.y, box.min.z),
      new THREE.Vector3(box.max.x, box.max.y, box.max.z),
    ];

    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    var visible = false;

    corners.forEach(function (corner) {
      var projected = corner.clone().project(ctx.camera);
      if (!isFinite(projected.x) || !isFinite(projected.y)) return;
      visible = visible || (projected.z >= -1.2 && projected.z <= 1.2);
      var screenX = (projected.x * 0.5 + 0.5) * canvasWidth;
      var screenY = (-projected.y * 0.5 + 0.5) * canvasHeight;

      minX = Math.min(minX, screenX);
      minY = Math.min(minY, screenY);
      maxX = Math.max(maxX, screenX);
      maxY = Math.max(maxY, screenY);
    });

    if (!visible || !isFinite(minX) || !isFinite(minY) || !isFinite(maxX) || !isFinite(maxY)) return null;

    return {
      left: minX,
      top: minY,
      right: maxX,
      bottom: maxY,
    };
  }

  function getMarqueeSelectionIds(marquee) {
    var snap = ps.snapshot;
    var targetMarquee = marquee || ps.marquee;
    if (!targetMarquee || !targetMarquee.moved || !snap || !snap.objects) return [];
    var rect = normalizeScreenRect(targetMarquee.start, targetMarquee.current);
    return snap.objects.filter(function (obj) {
      return isLayerVisible(snap, obj);
    }).map(function (obj) {
      return obj.id;
    }).filter(function (id) {
      var screenRect = getObjectScreenRect(id);
      return screenRect && rectIntersects(rect, screenRect);
    });
  }

  function finishMarquee(cancelled) {
    if (!ps.marquee) return;
    var marquee = ps.marquee;
    var hitIds = cancelled ? [] : getMarqueeSelectionIds(marquee);
    ps.marquee = null;
    clearMarqueeVisual();
    if (cancelled) return;

    if (!marquee.moved) {
      if (!marquee.additive) setSelection([]);
      return;
    }

    if (!hitIds.length) {
      if (!marquee.additive) setSelection([]);
      return;
    }

    if (marquee.additive) {
      var currentSelection = ps.snapshot && ps.snapshot.selectedObjectIds ? ps.snapshot.selectedObjectIds.slice() : [];
      setSelection(Array.from(new Set(currentSelection.concat(hitIds))));
      return;
    }

    setSelection(hitIds);
  }


  function computeSelectionCenterWorld(selectedIds, snap) {

    var ppu = snap.config.pixelsPerUnit;
    var totalX = 0;
    var totalY = 0;
    var count = 0;

    selectedIds.forEach(function (id) {
      var obj = getSnapshotObject(id, snap);
      if (!obj || !obj.points) return;
      obj.points.forEach(function (point) {
        totalX += toM(point.x, ppu);
        totalY += -toM(point.y, ppu);
        count += 1;
      });
    });

    if (!count) return new THREE.Vector3(0, 0, 0);
    return new THREE.Vector3(totalX / count, totalY / count, 0);
  }

  function buildTransformMatrix(mode, drag, currentWorld, currentScreen) {
    if (mode === "move") {
      var dx = currentWorld.x - drag.startWorld.x;
      var dy = currentWorld.y - drag.startWorld.y;
      return {
        changed: Math.abs(dx) > DRAG_EPSILON || Math.abs(dy) > DRAG_EPSILON,
        value: { dx: dx, dy: dy },
        matrix: new THREE.Matrix4().makeTranslation(dx, dy, 0),
      };
    }

    if (mode === "rotate") {
      var currentAngle = Math.atan2(currentWorld.y - drag.centerWorld.y, currentWorld.x - drag.centerWorld.x);
      var delta = currentAngle - drag.initialAngle;
      var rotateMatrix = new THREE.Matrix4().makeTranslation(drag.centerWorld.x, drag.centerWorld.y, 0);
      rotateMatrix.multiply(new THREE.Matrix4().makeRotationZ(delta));
      rotateMatrix.multiply(new THREE.Matrix4().makeTranslation(-drag.centerWorld.x, -drag.centerWorld.y, 0));
      return {
        changed: Math.abs(delta) > DRAG_EPSILON,
        value: { delta: delta },
        matrix: rotateMatrix,
      };
    }

    if (mode === "height-scale") {
      var deltaY = drag.startScreen.y - currentScreen.y;
      var heightScale = clampTransformScale(1 + deltaY / 180);
      return {
        changed: Math.abs(heightScale - 1) > DRAG_EPSILON,
        value: { scale: heightScale },
        matrix: null,
      };
    }

    var currentDistance = Math.max(currentWorld.distanceTo(drag.centerWorld), 0.001);
    var scale = clampTransformScale(currentDistance / drag.initialDistance);
    var scaleMatrix = new THREE.Matrix4().makeTranslation(drag.centerWorld.x, drag.centerWorld.y, 0);

    scaleMatrix.multiply(new THREE.Matrix4().makeScale(scale, scale, 1));
    scaleMatrix.multiply(new THREE.Matrix4().makeTranslation(-drag.centerWorld.x, -drag.centerWorld.y, 0));
    return {
      changed: Math.abs(scale - 1) > DRAG_EPSILON,
      value: { scale: scale },
      matrix: scaleMatrix,
    };
  }

  function buildPatchesFromTransform(drag, result, snap) {
    if (drag.mode === "height-scale") {
      return drag.selectedIds.map(function (id) {
        var source = drag.originalObjects[id];
        if (!source) return null;
        return {
          id: id,
          height: cl(source.height * result.value.scale, 0, MAX_HEIGHT_VALUE),
        };
      }).filter(Boolean);
    }

    var ppu = snap.config.pixelsPerUnit;
    return drag.selectedIds.map(function (id) {
      var source = drag.originalObjects[id];
      if (!source || !result.matrix) return null;
      var points = source.points.map(function (point) {
        var transformed = new THREE.Vector3(toM(point.x, ppu), -toM(point.y, ppu), 0).applyMatrix4(result.matrix);
        return toPixelPoint(transformed, ppu);
      });
      return { id: id, points: points };
    }).filter(Boolean);
  }


  function applyPreviewMatrix(selectedIds, matrix) {
    var ctx = ps.context;
    if (!ctx) return;
    selectedIds.forEach(function (id) {
      var node = ctx.objectNodes[id];
      if (!node) return;
      node.matrixAutoUpdate = false;
      node.matrix.copy(matrix);
      node.matrixWorldNeedsUpdate = true;
    });
  }

  function startDrag(event, hitId) {
    var snap = ps.snapshot;
    if (!snap || !snap.selectedObjectIds || !snap.selectedObjectIds.length) return;
    if (snap.selectedObjectIds.indexOf(hitId) < 0) return;

    var startScreen = getPointerCanvasPoint(event);
    if (!startScreen) return;
    var startWorld = getPointerWorldOnGround(event);
    if (ps.transformMode !== "height-scale" && !startWorld) return;

    var selectedIds = snap.selectedObjectIds.slice();
    var centerWorld = computeSelectionCenterWorld(selectedIds, snap);
    var initialDistance = startWorld ? Math.max(startWorld.distanceTo(centerWorld), 0.001) : 1;
    var originalObjects = Object.create(null);
    selectedIds.forEach(function (id) {
      var obj = getSnapshotObject(id, snap);
      if (!obj) return;
      originalObjects[id] = {
        points: clonePoints(obj.points),
        height: Math.max(0, Number(obj.height) || 0),
      };
    });

    ps.drag = {
      mode: ps.transformMode,
      selectedIds: selectedIds,
      originalObjects: originalObjects,
      startScreen: startScreen,
      startWorld: startWorld,
      centerWorld: centerWorld,
      initialAngle: startWorld ? Math.atan2(startWorld.y - centerWorld.y, startWorld.x - centerWorld.x) : 0,
      initialDistance: initialDistance,
      moved: false,
    };
  }

  function updateDrag(event) {
    if (!ps.drag || !ps.context || !ps.bridge || typeof ps.bridge.applyObjectPatches !== "function") return;
    var currentScreen = getPointerCanvasPoint(event);
    if (!currentScreen) return;
    var currentWorld = ps.drag.mode === "height-scale" ? null : getPointerWorldOnGround(event);
    if (ps.drag.mode !== "height-scale" && !currentWorld) return;

    var result = buildTransformMatrix(ps.drag.mode, ps.drag, currentWorld, currentScreen);
    if (!result) return;

    if (result.matrix) {
      applyPreviewMatrix(ps.drag.selectedIds, result.matrix);
    }
    if (!result.changed) {
      return;
    }

    var patches = buildPatchesFromTransform(ps.drag, result, ps.snapshot);
    if (!patches.length) return;
    ps.bridge.applyObjectPatches(patches, { refreshUi: false });
    applyPatchesToSnapshot(patches);
    if (ps.drag.mode === "height-scale") {
      rebuild(ps.snapshot);
    }
    ps.drag.moved = true;
  }


  function finishDrag() {
    if (!ps.drag) return;
    var drag = ps.drag;
    ps.drag = null;
    if (!drag.moved || !ps.bridge || typeof ps.bridge.commitChanges !== "function") return;

    var messageMap = {
      move: drag.selectedIds.length > 1 ? "对象已移动" : "对象已移动",
      rotate: drag.selectedIds.length > 1 ? "对象已旋转" : "对象已旋转",
      scale: drag.selectedIds.length > 1 ? "对象已平面缩放" : "对象已平面缩放",
      "height-scale": drag.selectedIds.length > 1 ? "对象高度已缩放" : "对象高度已缩放",
    };

    ps.bridge.commitChanges(messageMap[drag.mode] || "对象已更新");
  }

  /* ---------- 重建 ---------- */
  function rebuild(snap) {
    var ctx = ps.context;
    if (!ctx) return;

    clearG(ctx.helpers);
    clearG(ctx.objects);
    clearG(ctx.exportG);
    ctx.objectNodes = Object.create(null);
    ctx.helpers.add(buildGrid(snap));

    snap.objects.forEach(function (obj) {
      if (!isLayerVisible(snap, obj) || !obj.points || !obj.points.length) return;
      var selected = snap.selectedObjectIds.indexOf(obj.id) >= 0;
      var previewNode = isPolyType(obj.type)
        ? buildPolyNode(obj, snap, { outline: true, selected: selected })
        : buildTubeNode(obj, snap, { outline: true, selected: selected });
      var exportNode = isPolyType(obj.type)
        ? buildPolyNode(obj, snap, { outline: false, selected: false })
        : buildTubeNode(obj, snap, { outline: false, selected: false });

      if (previewNode) {
        ctx.objects.add(previewNode);
        ctx.objectNodes[obj.id] = previewNode;
      }
      if (exportNode) {
        ctx.exportG.add(exportNode);
      }
    });
  }

  /* ---------- WASD ---------- */
  function flight(dt) {
    var ctx = ps.context;
    if (!ctx || document.activeElement !== vpEl) return;
    var k = ps.keyState;
    if (!k.w && !k.s && !k.a && !k.d && !k.q && !k.e) return;

    var fwd = new THREE.Vector3();
    ctx.camera.getWorldDirection(fwd);
    fwd.z = 0;
    if (fwd.lengthSq() < 0.0001) fwd.set(1, 0, 0);
    fwd.normalize();

    var right = new THREE.Vector3().crossVectors(ctx.camera.up, fwd).normalize();
    var mv = new THREE.Vector3();
    if (k.w) mv.add(fwd);
    if (k.s) mv.addScaledVector(fwd, -1);
    if (k.d) mv.add(right);
    if (k.a) mv.addScaledVector(right, -1);
    if (k.e) mv.z += 1;
    if (k.q) mv.z -= 1;
    if (mv.lengthSq() < 0.0001) return;

    mv.normalize();
    var spd = Math.max(12, Math.max(ctx.camera.position.distanceTo(ctx.controls.target), 30) * 1.15) * dt;
    ctx.camera.position.addScaledVector(mv, spd);
    ctx.controls.target.addScaledVector(mv, spd);
  }

  /* ---------- 动画 ---------- */
  var lastT = 0;
  function animate(now) {
    var ctx = ps.context;
    if (!ctx) return;
    if (!now) now = performance.now();
    var dt = Math.min((now - (lastT || now)) / 1000, 0.05);
    lastT = now;
    flight(dt);
    ctx.controls.update();
    ctx.renderer.render(ctx.scene, ctx.camera);
    requestAnimationFrame(animate);
  }

  /* ---------- GLB 导出 ---------- */
  function exportGlb() {
    var ctx = ps.context;
    var snap = ps.snapshot;
    if (!ctx || !snap || !ctx.exportG.children.length) {
      setMsg("当前没有可导出的 3D 模型", true);
      return;
    }

    setMsg("正在导出 GLB…");
    var exporter = new THREE.GLTFExporter();
    var root = ctx.exportG.clone(true);
    root.name = "UE_Level_Export";
    root.updateMatrixWorld(true);

    exporter.parse(
      root,
      function (buf) {
        var blob = new Blob([buf], { type: "model/gltf-binary" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "地图关卡-UE-" + new Date().toISOString().replace(/[:.]/g, "-") + ".glb";
        a.click();
        URL.revokeObjectURL(url);
        setMsg("GLB 导出完成");
        setTimeout(function () { setMsg(""); }, 1400);
      },
      function (err) {
        console.error(err);
        setMsg("导出失败", true);
      },
      { binary: true }
    );
  }

  /* ---------- 快照同步 ---------- */
  function sync(snap) {
    ps.snapshot = snap;
    ps.transformMode = snap && snap.transformMode ? snap.transformMode : ps.transformMode;
    syncEditUi();
    if (!ps.context) return;
    rebuild(snap);

    var visibleCount = snap.objects.filter(function (obj) {
      return isLayerVisible(snap, obj);
    }).length;
    setMeta("对象 " + visibleCount + " · 选中 " + snap.selectedObjectIds.length + " · " + snap.config.mapWidth + "m × " + snap.config.mapHeight + "m");

    if (!ps.initFocus) {
      fitCam(ps.activePreset, false);
      ps.initFocus = true;
    }

    if (!visibleCount) {
      setMsg("当前没有地图对象，先在 2D 里绘制后切到 3D 即可预览");
    } else {
      setMsg("");
    }
  }

  /* ---------- 确保就绪 ---------- */
  async function ensureReady() {
    if (ps.loaded && ps.context) {
      if (ps.bridge) sync(ps.bridge.getSnapshot());
      return;
    }
    if (ps.loading) return;

    ps.loading = true;
    setMsg("正在加载 3D 预览引擎…");
    try {
      await loadDeps();
      ps.context = initScene();
      bindCanvasInteraction();
      ps.loaded = true;
      ps.loading = false;
      if (ps.bridge) sync(ps.bridge.getSnapshot());

      requestAnimationFrame(animate);
      setMsg("");
    } catch (err) {
      ps.loading = false;
      console.error("[3D]", err);
      setMsg("3D 加载失败，请检查网络", true);
    }
  }

  /* ---------- 视口交互 ---------- */
  function bindViewport() {
    if (!vpEl) return;

    vpEl.addEventListener("click", function (e) {
      var presetBtn = e.target.closest("[data-preset]");
      if (presetBtn) {
        ps.activePreset = presetBtn.dataset.preset;
        vpEl.querySelectorAll("[data-preset]").forEach(function (btn) {
          btn.className = (btn.dataset.preset === ps.activePreset ? "secondary-btn" : "ghost-btn") + " three-vp-btn";
        });
        fitCam(ps.activePreset, false);
        return;
      }

      var transformBtn = e.target.closest("[data-3d-transform]");
      if (transformBtn) {
        setTransformMode(transformBtn.dataset.threeTransform, true);
        return;
      }

      var actionBtn = e.target.closest("[data-action]");

      if (actionBtn && actionBtn.dataset.action === "focus") fitCam(ps.activePreset, true);
      if (actionBtn && actionBtn.dataset.action === "export") exportGlb();
    });

    heightInputEl && heightInputEl.addEventListener("input", function () {
      if (heightInputEl.disabled) return;
      syncHeightSliderUi();
      applyHeightToSelection(heightInputEl.value, { commit: false });
    });

    heightInputEl && heightInputEl.addEventListener("change", function () {
      if (heightInputEl.disabled) return;
      syncHeightSliderUi();
      applyHeightToSelection(heightInputEl.value, { commit: true });
    });


    vpEl.addEventListener("keydown", function (e) {
      var key = e.key.toLowerCase();
      if ("wasdeqrtf".indexOf(key) >= 0) {
        e.preventDefault();
        e.stopPropagation();
      }

      if (e.shiftKey && "wasdeq".indexOf(key) >= 0) {
        ps.keyState[key] = true;
        return;
      }

      if (key === "d" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var selected = getSelectedSnapshotObjects();
        if (selected.length && ps.bridge && typeof ps.bridge.duplicateSelection === "function") {
          ps.bridge.duplicateSelection();
          return;
        }
      }

      if (key === "w") {
        setTransformMode("move", true);
        return;
      }
      if (key === "e") {
        setTransformMode("rotate", true);
        return;
      }
      if (key === "r") {
        setTransformMode("scale", true);
        return;
      }
      if (key === "t") {
        setTransformMode("height-scale", true);
        return;
      }
      if (key === "f") fitCam(ps.activePreset, true);
    });


    vpEl.addEventListener("keyup", function (e) {
      var key = e.key.toLowerCase();
      if ("wasdeq".indexOf(key) >= 0) {
        e.preventDefault();
        e.stopPropagation();
        ps.keyState[key] = false;
      }
    });

    vpEl.addEventListener("blur", function () {
      ps.keyState = {};
    });
    vpEl.addEventListener("contextmenu", function (e) {
      e.preventDefault();
    });
    vpEl.addEventListener("pointerdown", function () {
      vpEl.focus();
    });
  }

  function bindCanvasInteraction() {
    if (!ps.context) return;
    var dom = ps.context.renderer.domElement;

    dom.addEventListener("pointerdown", function (event) {
      if (event.button !== 0 || event.altKey) return;
      if (vpEl) vpEl.focus();

      var hitId = getHitObjectId(event);
      if (!hitId) {
        event.preventDefault();
        startMarquee(event);
        return;
      }

      var currentSelection = ps.snapshot && ps.snapshot.selectedObjectIds ? ps.snapshot.selectedObjectIds.slice() : [];
      if (event.shiftKey) {
        var nextSelection = currentSelection.slice();
        var existingIndex = nextSelection.indexOf(hitId);
        if (existingIndex >= 0) {
          nextSelection.splice(existingIndex, 1);
        } else {
          nextSelection.push(hitId);
        }
        setSelection(nextSelection);
        return;
      }

      if (currentSelection.indexOf(hitId) < 0) {
        setSelection([hitId]);
        return;
      }

      event.preventDefault();
      startDrag(event, hitId);
    });

    window.addEventListener("pointermove", function (event) {
      if (ps.drag) {
        updateDrag(event);
        return;
      }
      if (ps.marquee) {
        updateMarquee(event);
      }
    });

    window.addEventListener("pointerup", function () {
      finishDrag();
      finishMarquee(false);
    });
    window.addEventListener("pointercancel", function () {
      finishDrag();
      finishMarquee(true);
    });
  }


  /* ---------- 入口 ---------- */
  function boot() {
    var bridge = window.levelEditorBridge;
    if (!bridge || !bridge.getSnapshot) {
      setTimeout(boot, 100);
      return;
    }
    ps.bridge = bridge;

    bindViewport();

    window.addEventListener("view-mode-changed", function (e) {
      if (e.detail === "3d") {
        requestAnimationFrame(function () {
          ensureReady();
          if (vpEl) vpEl.focus();
        });
      }
    });

    window.addEventListener(bridge.eventName, function (e) {
      ps.snapshot = e.detail;
      ps.transformMode = e.detail && e.detail.transformMode ? e.detail.transformMode : ps.transformMode;
      if (ps.context && vpEl && vpEl.style.display !== "none") sync(e.detail);
      else syncEditUi();
    });


    ps.snapshot = bridge.getSnapshot();
    syncEditUi();
  }

  boot();
})();
