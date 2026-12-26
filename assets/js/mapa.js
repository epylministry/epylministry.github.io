// Mapa 3D en WebGL puro, sin librerías. La luz ya viene pintada en la imagen; aquí solo se levanta el relieve.
const Mapa = (() => {
  const $ = (i) => document.getElementById(i), caja = $("escena"), cv = $("gl"), c2 = $("rutas"), ctx = c2.getContext("2d");
  const quieto = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const ZONAS = {
    sur: { w: -73.6, e: -68.4, n: -12.3, s: -17.2, alto: 0.105, ini: { x: 0.1, y: -0.2, d: 2.5, a: -0.5, p: 0.82 } },
    pais: { w: -82.2, e: -62, n: -3.4, s: -23, alto: 0.085, ini: { x: 0, y: -0.14, d: 3.2, a: -0.35, p: 0.84 } },
  };
  const my = (lat) => Math.asinh(Math.tan((lat * Math.PI) / 180));
  const gl = cv.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  let zona = null, cam = null, W = 1, H = 1, M = null, dirty = true, anim = null, prog, loc, listo = () => {}, dibuja = () => {};
  const arcos = new Map();
  if (gl) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec3 p;uniform mat4 m;uniform float r;varying vec2 u;varying float z;void main(){u=vec2(p.x*.5+.5,.5-p.y/r*.5);gl_Position=m*vec4(p,1.);z=gl_Position.w;}"));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D t;uniform vec2 f;varying vec2 u;varying float z;void main(){vec3 c=texture2D(t,u).rgb;vec2 b=min(u,1.-u);float a=smoothstep(0.,.13,b.x)*smoothstep(0.,.13,b.y);c=mix(c,vec3(1.,1.,1.),smoothstep(f.x,f.y,z)*.75);gl_FragColor=vec4(c*a,a);}"));
    gl.linkProgram(prog); gl.useProgram(prog);
    loc = { p: gl.getAttribLocation(prog, "p"), m: gl.getUniformLocation(prog, "m"), r: gl.getUniformLocation(prog, "r"), f: gl.getUniformLocation(prog, "f") };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  const img = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = s; });
  async function carga(n) {
    const Z = ZONAS[n]; if (Z.ok) return Z;
    const [tex, al] = await Promise.all([img(`/assets/img/inicio/mapa/${n}.webp`), img(`/assets/img/inicio/mapa/${n}-alturas.webp`)]);
    const w = al.width, h = al.height, t = document.createElement("canvas"); t.width = w; t.height = h;
    const g = t.getContext("2d", { willReadFrequently: true }); g.drawImage(al, 0, 0); const px = g.getImageData(0, 0, w, h).data;
    Z.gw = w; Z.gh = h; Z.r = h / w; Z.z = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) Z.z[i] = ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * Z.alto;
    if (gl) {
      const v = new Float32Array(w * h * 3), ix = new Uint16Array((w - 1) * (h - 1) * 6);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) { v[i++] = (x / (w - 1)) * 2 - 1; v[i++] = Z.r * (1 - (2 * y) / (h - 1)); v[i++] = Z.z[y * w + x]; }
      for (let y = 0, i = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const q = y * w + x; ix[i++] = q; ix[i++] = q + w; ix[i++] = q + 1; ix[i++] = q + 1; ix[i++] = q + w; ix[i++] = q + w + 1; }
      Z.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, Z.vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      Z.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, Z.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); Z.c = ix.length;
      Z.tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, Z.tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, tex);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    Z.ok = true; return Z;
  }
  const dentro = (p, n) => { const Z = ZONAS[n]; return p.lon > Z.w + .2 && p.lon < Z.e - .2 && p.lat < Z.n - .2 && p.lat > Z.s + .2; };
  function pos(p) {
    const Z = ZONAS[zona], x = ((p.lon - Z.w) / (Z.e - Z.w)) * 2 - 1, k = (my(Z.n) - my(p.lat)) / (my(Z.n) - my(Z.s)), y = Z.r * (1 - 2 * k);
    const i = Math.max(0, Math.min(Z.gw - 1, Math.round(((x + 1) / 2) * (Z.gw - 1)))), j = Math.max(0, Math.min(Z.gh - 1, Math.round(k * (Z.gh - 1))));
    return [x, y, Z.z[j * Z.gw + i]];
  }
  function matriz() {
    const c = cam, asp = W / H, f = 1 / Math.tan(0.3), d = c.d * Math.max(1, 1.18 / Math.sqrt(asp) * .92);
    const cp = Math.cos(c.p), sp = Math.sin(c.p), e = [c.x + d * cp * Math.sin(-c.a), c.y - d * cp * Math.cos(c.a), (c.z || 0) + d * sp];
    let z = [e[0] - c.x, e[1] - c.y, e[2] - (c.z || 0)]; const L = Math.hypot(...z); z = z.map((v) => v / L);
    let x = [-z[1], z[0], 0]; const l = Math.hypot(...x) || 1; x = x.map((v) => v / l);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const n = .05, F = 12, V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
    const P = [f / asp, 0, 0, 0, 0, f, 0, 0, c.sx || 0, c.sy || 0, (F + n) / (n - F), -1, 0, 0, (2 * F * n) / (n - F), 0], R = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + j] * V[i * 4 + k]; R[i * 4 + j] = s; }
    M = R; return d;
  }
  const llano = () => { const Z = ZONAS[zona], l = W > 900 ? Math.min(W * .44, H * 1.1) : W; return [W > 900 ? W - l - 70 : 0, (H - l * Z.r) / 2, l, l * Z.r]; }; // sin WebGL: el mapa plano
  const proy = (q) => { if (!gl) { const [x, y, l, a] = llano(); return [x + (q[0] + 1) / 2 * l, y + (1 - q[1] / ZONAS[zona].r) / 2 * a, 1]; } const w = M[3] * q[0] + M[7] * q[1] + M[11] * q[2] + M[15]; return [((M[0] * q[0] + M[4] * q[1] + M[8] * q[2] + M[12]) / w + 1) * W / 2, (1 - (M[1] * q[0] + M[5] * q[1] + M[9] * q[2] + M[13]) / w) * H / 2, w]; };
  function cuadro() {
    if (!zona) return; const Z = ZONAS[zona], d = matriz(), dpr = cv.width / W;
    if (gl) {
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, Z.vb); gl.enableVertexAttribArray(loc.p); gl.vertexAttribPointer(loc.p, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, Z.ib); gl.bindTexture(gl.TEXTURE_2D, Z.tx);
      gl.uniformMatrix4fv(loc.m, false, M); gl.uniform1f(loc.r, Z.r); gl.uniform2f(loc.f, d * 1.02, d * 1.75); gl.drawElements(gl.TRIANGLES, Z.c, gl.UNSIGNED_SHORT, 0);
    }
    else { const [x, y, l, a] = llano(); $("plano").style.cssText += `;left:${x}px;top:${y}px;width:${l}px;height:${a}px`; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineCap = "round"; dibuja();
  }
  function arco(a, b, t, color, grueso) {
    if (t <= 0) return; let corta = true; const D = Math.hypot(b[0] - a[0], b[1] - a[1]), alto = .05 + D * .3; ctx.beginPath();
    for (let i = 0; i <= 28 * t; i++) { const k = i / 28, q = proy([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k + Math.sin(k * Math.PI) * alto]); if (q[2] < .16) { corta = true; continue; } corta ? ctx.moveTo(q[0], q[1]) : ctx.lineTo(q[0], q[1]); corta = false; }
    ctx.strokeStyle = "#fff"; ctx.lineWidth = grueso + 1.6; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = grueso; ctx.stroke();
  }
  const suave = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function volar(a, ms = 1700, salto = .35) {
    const de = { ...cam }, z = a.z ?? 0; if (quieto || document.hidden) { Object.assign(cam, a, { z }); dirty = true; return; }
    anim = { t0: performance.now(), ms, f: (t) => { const k = suave(t); for (const q of ["x", "y", "d", "a", "p", "sx", "sy"]) if (a[q] != null) cam[q] = de[q] + (a[q] - de[q]) * k; cam.z = (de.z || 0) + (z - (de.z || 0)) * k; cam.d += Math.sin(t * Math.PI) * salto * Math.min(1, Math.hypot((a.x ?? de.x) - de.x, (a.y ?? de.y) - de.y)); } };
    dirty = true;
  }
  let vivos = new Set();
  function bucle(t) {
    if (anim) { const k = Math.min(1, Math.max(0, (t - anim.t0) / anim.ms)); anim.f(k); dirty = true; if (k >= 1) anim = null; }
    for (const f of vivos) { dirty = true; if (f(t)) vivos.delete(f); }
    if (dirty) { dirty = false; cuadro(); }
    requestAnimationFrame(bucle);
  }
  function medir() { W = caja.clientWidth; H = caja.clientHeight; if (!W) return; const d = Math.min(devicePixelRatio || 1, W < 700 ? 2 : 1.75); for (const c of [cv, c2]) { c.width = W * d; c.height = H * d; } dirty = true; }
  const marco = () => ({ sx: W > 860 ? -.3 : 0, sy: W > 860 ? .04 : -.07 });
  function desplaza() { Object.assign(cam, marco()); }
  new ResizeObserver(medir).observe(caja);
  let ag = null;
  caja.addEventListener("pointerdown", (e) => { if (e.target.closest("button") || !cam) return; ag = { x: e.clientX, y: e.clientY, a: cam.a, p: cam.p }; caja.classList.add("agarra"); caja.setPointerCapture(e.pointerId); anim = null; });
  caja.addEventListener("pointermove", (e) => { if (!ag) return; cam.a = ag.a - (e.clientX - ag.x) / W * 2.4; if (e.pointerType === "mouse") cam.p = Math.max(.28, Math.min(1.4, ag.p + (e.clientY - ag.y) / H * 1.4)); dirty = true; });
  for (const ev of ["pointerup", "pointercancel"]) caja.addEventListener(ev, () => { ag = null; caja.classList.remove("agarra"); });
  async function ir(n, intro) {
    await carga(n); const Z = ZONAS[n]; zona = n; cam = { ...Z.ini, z: 0 }; desplaza();
    if (!gl) { $("plano").hidden = false; $("plano").style.backgroundImage = `url(/assets/img/inicio/mapa/${n}.webp)`; }
    if (intro && !quieto) { Object.assign(cam, { p: 1.42, d: Z.ini.d * 1.28, a: 0 }); volar(Z.ini, 2600, 0); }
    dirty = true;
  }
  requestAnimationFrame(bucle);
  return { ir, marco, pos: (p) => pos(p), proy, arco, volar, dentro, quieto, get zona() { return zona; }, get cam() { return cam; }, get ancho() { return W; }, get alto() { return H; }, ZONAS, set dibuja(f) { dibuja = f; }, vivo: (f) => vivos.add(f), pinta: () => { dirty = true; } };
})();
