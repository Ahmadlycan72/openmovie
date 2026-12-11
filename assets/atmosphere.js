/* ============================================================
   openmovie — مه و دود زندهٔ کوچه (WebGL)
   دو منبع نور: چراغ دیواری (بالا راست) و نور انتهای کوچه
   ============================================================ */

(function () {
  "use strict";

  var canvas = document.querySelector(".scene__fog");
  if (!canvas) return;

  var forceMotion = /(?:^|[?&])motion=1(?:&|$)/.test(window.location.search);
  var reduceMotion =
    window.matchMedia("(prefers-reduced-motion: reduce)").matches && !forceMotion;
  var liteMode =
    !forceMotion &&
    (window.matchMedia("(max-width: 900px)").matches ||
      /Telegram|Android.*Mobile|iPhone|iPad/i.test(navigator.userAgent) ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));

  /* روی گوشی و تلگرام، مه WebGL خاموش می‌شود تا اسکرول روان بماند. */
  if (liteMode) {
    canvas.style.display = "none";
    document.documentElement.classList.remove("has-atmosphere");
    return;
  }

  var gl =
    canvas.getContext("webgl", { antialias: false, alpha: true, depth: false, premultipliedAlpha: false }) ||
    canvas.getContext("experimental-webgl", { antialias: false, alpha: true, depth: false });

  if (!gl) return;

  var VERT = [
    "attribute vec2 aPos;",
    "void main() { gl_Position = vec4(aPos, 0.0, 1.0); }",
  ].join("\n");

  var FRAG = [
    "precision highp float;",
    "uniform vec2 uRes;",
    "uniform float uTime;",
    "uniform float uFlicker;",
    "uniform vec2 uLamp;",
    "uniform vec2 uEnd;",
    "",
    "float hash(vec2 p) {",
    "  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);",
    "}",
    "",
    "float noise(vec2 p) {",
    "  vec2 i = floor(p);",
    "  vec2 f = fract(p);",
    "  vec2 u = f * f * (3.0 - 2.0 * f);",
    "  float a = hash(i);",
    "  float b = hash(i + vec2(1.0, 0.0));",
    "  float c = hash(i + vec2(0.0, 1.0));",
    "  float d = hash(i + vec2(1.0, 1.0));",
    "  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);",
    "}",
    "",
    "float fbm(vec2 p) {",
    "  float v = 0.0;",
    "  float a = 0.5;",
    "  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);",
    "  for (int i = 0; i < 5; i++) {",
    "    v += a * noise(p);",
    "    p = rot * p * 2.02 + 9.7;",
    "    a *= 0.5;",
    "  }",
    "  return v;",
    "}",
    "",
    "void main() {",
    "  vec2 uv = gl_FragCoord.xy / uRes;",
    "  uv.y = 1.0 - uv.y;",
    "  float aspect = uRes.x / uRes.y;",
    "  vec2 p = vec2(uv.x * aspect, uv.y);",
    "  float t = uTime;",
    "",
    "  /* دود: دو لایه با چرخش آرام و حرکت رو به بالا */",
    "  vec2 q = vec2(",
    "    fbm(p * 1.5 + vec2(0.0, -t * 0.05)),",
    "    fbm(p * 1.5 + vec2(3.9, -t * 0.04))",
    "  );",
    "  float fog = fbm(p * 2.1 + q * 2.0 + vec2(0.0, -t * 0.035));",
    "  float detail = fbm(p * 4.8 + q * 2.6 + vec2(t * 0.02, -t * 0.06));",
    "  fog = fog * 0.7 + detail * 0.4;",
    "  fog = smoothstep(0.12, 0.86, fog);",
    "  fog *= mix(1.35, 0.65, clamp(uv.y, 0.0, 1.0));",
    "",
    "  /* رشته‌های مه نزدیک چراغ */",
    "  float wisp = fbm(p * 3.6 + vec2(-t * 0.07, -t * 0.11));",
    "  wisp = smoothstep(0.35, 0.9, wisp);",
    "",
    "  /* نور چراغ دیواری */",
    "  vec2 dl = (uv - uLamp) * vec2(aspect, 1.0);",
    "  float lamp = exp(-length(dl) * 4.2) * uFlicker;",
    "",
    "  /* نور انتهای کوچه */",
    "  vec2 de = (uv - uEnd) * vec2(aspect, 1.0);",
    "  float end = exp(-length(de) * 2.1);",
    "",
    "  vec3 cool = vec3(0.34, 0.42, 0.56);",
    "  vec3 warm = vec3(1.0, 0.72, 0.42);",
    "  float lit = clamp(lamp * 1.0 + end * 1.0, 0.0, 1.0);",
    "  vec3 fogCol = mix(cool, warm, clamp(lit * 0.85, 0.0, 1.0));",
    "",
    "  float density = (fog + wisp * lamp * 0.8) * (0.2 + 0.85 * lit);",
    "  vec3 col = fogCol * density;",
    "",
    "  /* غبار ریز داخل نور چراغ */",
    "  vec2 gp = uv * vec2(320.0, 520.0) + vec2(0.0, -t * 6.0);",
    "  vec2 cell = fract(gp) - 0.5;",
    "  float h = hash(floor(gp));",
    "  float mote = smoothstep(0.14, 0.0, length(cell)) * step(0.985, h);",
    "  col += vec3(1.0, 0.82, 0.58) * mote * lamp * 0.5;",
    "",
    "  /* دانهٔ فیلم */",
    "  float grain = hash(gl_FragCoord.xy + fract(t) * 100.0) - 0.5;",
    "  col += grain * 0.012;",
    "",
    "  gl_FragColor = vec4(max(col, 0.0), 1.0);",
    "}",
  ].join("\n");

  function compile(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  var vs = compile(gl.VERTEX_SHADER, VERT);
  var fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;

  var program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

  gl.useProgram(program);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  var buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  var aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(program, "uRes");
  var uTime = gl.getUniformLocation(program, "uTime");
  var uFlicker = gl.getUniformLocation(program, "uFlicker");
  var uLamp = gl.getUniformLocation(program, "uLamp");
  var uEnd = gl.getUniformLocation(program, "uEnd");

  var scale = 0.7;
  var dpr = Math.min(window.devicePixelRatio || 1, 1.3);


  var glowEl = document.querySelector('.scene__lampglow');
  var coreEl = document.querySelector('.scene__lampcore');
  var IMG_W = 741;
  var IMG_H = 759;
  var LAMP_X = 640;
  var LAMP_Y = 190;

  function layoutLamp() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var scale, ox;
    if (vw <= 900) {
      scale = Math.max(vw / IMG_W, vh / IMG_H);
      ox = (vw - IMG_W * scale) * 0.82;
    } else {
      scale = vh / IMG_H;
      ox = vw - IMG_W * scale;
    }
    var x = ox + LAMP_X * scale;
    var y = (vw <= 900 ? -120 : 0) + LAMP_Y * scale;
    if (glowEl) {
      glowEl.style.left = x + 'px';
      glowEl.style.top = y + 'px';
      glowEl.style.width = 300 * scale + 'px';
      glowEl.style.height = 300 * scale + 'px';
    }
    if (coreEl) {
      coreEl.style.left = x + 'px';
      coreEl.style.top = y + 'px';
      coreEl.style.width = 58 * scale + 'px';
      coreEl.style.height = 76 * scale + 'px';
    }
  }

  function resize() {
    var w = Math.max(320, Math.floor(window.innerWidth * scale * dpr));
    var h = Math.max(240, Math.floor(window.innerHeight * scale * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  resize();
  layoutLamp();
  window.addEventListener("resize", function () { resize(); layoutLamp(); }, { passive: true });

  var flicker = 1;
  var nextChange = 0;
  var burst = 0;
  var root = document.documentElement;

  function setFlicker(value) {
    flicker = value;
    root.style.setProperty("--lamp-flicker", String(value));
  }

  function stepFlicker(now) {
    if (reduceMotion) {
      setFlicker(0.9);
      return;
    }
    if (now >= nextChange) {
      if (burst > 0) {
        setFlicker(0.08 + Math.random() * 0.3);
        burst -= 1;
        nextChange = now + 50 + Math.random() * 120;
      } else {
        setFlicker(0.82 + Math.random() * 0.18);
        nextChange = now + 1200 + Math.random() * 3400;
        if (Math.random() < 0.6) burst = 1 + Math.floor(Math.random() * 3);
      }
    }
  }

  var raf = 0;
  var running = false;
  var elapsed = 12;
  var last = performance.now();

  function render() {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, elapsed);
    gl.uniform1f(uFlicker, flicker);
    var lampX = 0.84;
    var lampY = 0.2;
    if (glowEl && getComputedStyle(glowEl).display !== "none") {
      var rect = glowEl.getBoundingClientRect();
      lampX = (rect.left + rect.width / 2) / Math.max(1, window.innerWidth);
      lampY = (rect.top + rect.height / 2) / Math.max(1, window.innerHeight);
    } else {
      lampX = -1;
      lampY = -1;
    }
    gl.uniform2f(uLamp, lampX, lampY);
    gl.uniform2f(uEnd, 0.5, 0.62);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function frame(now) {
    if (!running) return;
    var dt = (now - last) / 1000;
    last = now;
    if (dt > 0 && dt < 0.2) elapsed += dt;
    stepFlicker(now);
    render();
    raf = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (running || reduceMotion) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stopLoop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stopLoop();
    else startLoop();
  });

  canvas.addEventListener("webglcontextlost", function (event) {
    event.preventDefault();
    stopLoop();
    root.classList.remove("has-atmosphere");
  });

  root.classList.add("has-atmosphere");

  if (reduceMotion) {
    setFlicker(0.9);
    render();
  } else {
    startLoop();
  }

  window.addEventListener(
    "resize",
    function () {
      if (reduceMotion) render();
    },
    { passive: true },
  );
})();
