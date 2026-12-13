document.addEventListener("DOMContentLoaded", () => {
  const header = document.querySelector("header");
  const footer = document.querySelector("footer");
  if (!header || !footer) return;

  const canvas = document.createElement("canvas");
  canvas.id = "snow-canvas";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "fixed";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "50";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const BIN_WIDTH = 2;
  const MAX_PILE_HEIGHT = 96;
  const MAX_SLOPE = 1.8;
  const FLAKE_COUNT = 160;

  let viewportW = 0;
  let viewportH = 0;
  let dpr = 1;
  let pile = new Float32Array(0);
  let pileLeft = 0;
  let pileWidth = 0;

  function getBounds() {
    const headerRect = header.getBoundingClientRect();
    const footerRect = footer.getBoundingClientRect();
    const scrollY = window.scrollY || window.pageYOffset;
    const scrollX = window.scrollX || window.pageXOffset;

    const topY = headerRect.bottom + scrollY;
    const bottomY = Math.max(topY + 40, footerRect.top + scrollY);
    const leftX = footerRect.left + scrollX;
    const width = Math.max(100, footerRect.width);

    return { topY, bottomY, leftX, width, scrollX, scrollY };
  }

  function resizePile(newWidth) {
    const nextBins = Math.max(1, Math.ceil(newWidth / BIN_WIDTH));
    if (pile.length === 0) {
      pile = new Float32Array(nextBins);
      return;
    }
    if (pile.length === nextBins) return;

    const nextPile = new Float32Array(nextBins);
    const ratio = pile.length / nextBins;
    for (let i = 0; i < nextBins; i++) {
      const srcIdx = Math.min(pile.length - 1, Math.floor(i * ratio));
      nextPile[i] = pile[srcIdx];
    }
    pile = nextPile;
  }

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewportW = document.documentElement.clientWidth || window.innerWidth;
    viewportH = document.documentElement.clientHeight || window.innerHeight;

    canvas.width = Math.floor(viewportW * dpr);
    canvas.height = Math.floor(viewportH * dpr);
    canvas.style.width = `${viewportW}px`;
    canvas.style.height = `${viewportH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bounds = getBounds();
    pileLeft = bounds.leftX;
    pileWidth = bounds.width;
    resizePile(pileWidth);
  }

  function createFlake(bounds, randomY = false) {
    const size = 1.8 + Math.random() * 2.8;
    const spanY = Math.max(20, bounds.bottomY - bounds.topY);
    return {
      x: bounds.leftX + Math.random() * bounds.width,
      y: randomY ? bounds.topY + Math.random() * spanY : bounds.topY + Math.random() * 4,
      size,
      vy: 48 + size * 18 + Math.random() * 26,
      vxBase: (Math.random() - 0.5) * 16,
      swayAmp: 8 + Math.random() * 14,
      swayFreq: 0.8 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.55 + Math.random() * 0.45,
      mass: 1.6 + size * 0.65
    };
  }

  function addSnowToPile(docX, mass) {
    if (pile.length === 0) return;
    const relX = docX - pileLeft;
    const bin = Math.max(0, Math.min(pile.length - 1, Math.floor(relX / BIN_WIDTH)));

    const centerShare = mass * 0.6;
    const sideShare = mass * 0.2;

    pile[bin] = Math.min(MAX_PILE_HEIGHT, pile[bin] + centerShare);
    if (bin > 0) pile[bin - 1] = Math.min(MAX_PILE_HEIGHT, pile[bin - 1] + sideShare);
    if (bin < pile.length - 1) pile[bin + 1] = Math.min(MAX_PILE_HEIGHT, pile[bin + 1] + sideShare);
  }

  // Выравниваем острые пики, чтобы снег оседал естественными сугробами
  function relaxPile() {
    const len = pile.length;
    if (len < 2) return;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < len - 1; i++) {
        const diff = pile[i] - pile[i + 1];
        if (diff > MAX_SLOPE) {
          const shift = (diff - MAX_SLOPE) * 0.45;
          pile[i] -= shift;
          pile[i + 1] += shift;
        } else if (-diff > MAX_SLOPE) {
          const shift = (-diff - MAX_SLOPE) * 0.45;
          pile[i + 1] -= shift;
          pile[i] += shift;
        }
      }
    }
  }

  function getPileHeightAt(docX) {
    if (pile.length === 0) return 0;
    const bin = Math.max(0, Math.min(pile.length - 1, Math.floor((docX - pileLeft) / BIN_WIDTH)));
    return pile[bin];
  }

  function drawPile(bounds) {
    if (pile.length === 0) return;
    const footerViewY = bounds.bottomY - bounds.scrollY;
    if (footerViewY < -10 || footerViewY - MAX_PILE_HEIGHT > viewportH + 10) return;

    let hasSnow = false;
    for (let i = 0; i < pile.length; i++) {
      if (pile[i] > 0.1) {
        hasSnow = true;
        break;
      }
    }
    if (!hasSnow) return;

    const leftViewX = bounds.leftX - bounds.scrollX;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftViewX, footerViewY);

    for (let i = 0; i < pile.length; i++) {
      const x = leftViewX + i * BIN_WIDTH + BIN_WIDTH * 0.5;
      const y = footerViewY - pile[i];
      ctx.lineTo(x, y);
    }

    ctx.lineTo(leftViewX + bounds.width, footerViewY);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, footerViewY - MAX_PILE_HEIGHT, 0, footerViewY);
    grad.addColorStop(0, "rgba(245, 250, 255, 0.96)");
    grad.addColorStop(1, "rgba(195, 220, 240, 0.88)");
    ctx.fillStyle = grad;
    ctx.fill();

    // Тонкая светлая кромка только там, где реально накопился снег
    ctx.beginPath();
    let drawingSegment = false;
    for (let i = 0; i < pile.length; i++) {
      const active = pile[i] > 0.15 || (i > 0 && pile[i - 1] > 0.15);
      const x = leftViewX + i * BIN_WIDTH + BIN_WIDTH * 0.5;
      const y = footerViewY - pile[i];
      if (active) {
        if (!drawingSegment) {
          ctx.moveTo(x, y);
          drawingSegment = true;
        } else {
          ctx.lineTo(x, y);
        }
      } else {
        drawingSegment = false;
      }
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  resizeCanvas();
  const initialBounds = getBounds();
  const flakes = Array.from({ length: FLAKE_COUNT }, () => createFlake(initialBounds, true));

  window.addEventListener("resize", resizeCanvas);

  let lastTime = performance.now();
  let elapsed = 0;

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    const bounds = getBounds();
    if (Math.abs(bounds.width - pileWidth) > 1 || Math.abs(bounds.leftX - pileLeft) > 1) {
      pileLeft = bounds.leftX;
      pileWidth = bounds.width;
      resizePile(pileWidth);
    }

    ctx.clearRect(0, 0, viewportW, viewportH);

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const sway = Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp;
      f.x += (f.vxBase + sway) * dt;
      f.y += f.vy * dt;

      if (f.x < bounds.leftX) f.x = bounds.leftX + bounds.width - 1;
      else if (f.x > bounds.leftX + bounds.width) f.x = bounds.leftX + 1;

      const surfaceY = bounds.bottomY - getPileHeightAt(f.x);
      if (f.y >= surfaceY) {
        addSnowToPile(f.x, f.mass);
        flakes[i] = createFlake(bounds, false);
        continue;
      }

      const viewX = f.x - bounds.scrollX;
      const viewY = f.y - bounds.scrollY;
      if (viewY >= -6 && viewY <= viewportH + 6 && viewX >= -6 && viewX <= viewportW + 6) {
        ctx.fillStyle = `rgba(235, 245, 255, ${f.alpha})`;
        ctx.fillRect(Math.round(viewX), Math.round(viewY), f.size, f.size);
      }
    }

    relaxPile();
    drawPile(bounds);

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
});
