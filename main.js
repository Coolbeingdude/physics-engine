// main.js - Engine Core Controller & Blueprint Renderer

let canvas, ctx;
const PPM = 100; // 100 pixels = 1 meter

// Scene Data Collections
let ground;
const particles = [];
const springs = [];
const strings = [];
const boxes = [];
const pulleys = [];

let lastTime = performance.now();
let isSimulationPaused = false;
let timeScale = 1;
let simulationTime = 0;
const stateHistory = [];
const MAX_HISTORY_STATES = 3600; // Keep about 60 seconds at 60 snapshots per second
let historyCursor = -1;
let timeOperationRunning = false;
let timeOperationToken = 0;
let timelineDebugEnabled = true;

function logTimeline(event, details = {}) {
  if (!timelineDebugEnabled) return;
  console.debug('[Timeline]', event, {
    simulationTime: Number(simulationTime.toFixed(3)),
    timeScale,
    paused: isSimulationPaused,
    historyLength: stateHistory.length,
    historyCursor,
    historyWindowSeconds: MAX_HISTORY_STATES / 60,
    oldestAvailableTime: stateHistory[0]?.time ?? null,
    newestAvailableTime: stateHistory[stateHistory.length - 1]?.time ?? null,
    ...details
  });
}

// Camera State & Helpers
const camera = {
  x: 0,
  y: 0,
  zoom: 1
};
let isPanning = false;

// Global helper: Automatically adjusts raw viewport coordinates (e.clientX/Y) 
// relative to the canvas and converts them into world meters.
window.getScreenToWorld = function(clientX, clientY) {
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  const canvasX = clientX - rect.left;
  const canvasY = clientY - rect.top;
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return {
    x: (((canvasX * scaleX - canvas.width / 2) / camera.zoom) + camera.x) / PPM,
    y: (camera.y - ((canvasY * scaleY - canvas.height / 2) / camera.zoom)) / PPM
  };
};

// --- 1. INITIALIZATION ---
function initApp() {
  canvas = document.getElementById('canvas');
  if (!canvas) return console.error("Canvas element not found!");
  
  ctx = canvas.getContext('2d');

  ground = {
    y: 0,
    restitution: 0.4,
    friction: 0.3,
    rollingFriction: 0.1,
    color: '#38bdf8'
  };

  // Set camera to look at the center of the canvas by default
  camera.x = canvas.width / 2;
  camera.y = canvas.height / 2 - 50;
  setupCameraControls();

  // Attach control UI and mouse handlers
  if (typeof setupControls === 'function') {
    setupControls(canvas, ground, particles, springs, strings, boxes, pulleys);
  } else {
    console.warn("setupControls function missing. Check script loading order.");
  }

  // Setup wind force controls
  if (typeof setupWindControls === 'function') {
    setupWindControls();
  }
  if (typeof setupEnvironmentControls === 'function') {
    setupEnvironmentControls();
  }

  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

// --- Camera Event Listeners ---
function setupCameraControls() {
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault(); 
    const zoomSensitivity = 0.1;
    if (e.deltaY < 0) {
        camera.zoom *= (1 + zoomSensitivity); // Zoom in
    } else {
        camera.zoom /= (1 + zoomSensitivity); // Zoom out
    }
    camera.zoom = Math.max(0.1, Math.min(camera.zoom, 5)); // Clamp zoom
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 1 || e.button === 2) isPanning = true; // Middle or Right click
  });

  canvas.addEventListener("mouseup", (e) => {
    if (e.button === 1 || e.button === 2) isPanning = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    if (isPanning) {
        camera.x -= e.movementX / camera.zoom;
        camera.y += e.movementY / camera.zoom;
    }
  });

  window.addEventListener('blur', () => {
    isPanning = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
}

// --- 2. POSITION RESOLVER HELPER ---
function getNodePos(node) {
  if (!node) return null;
  if (node.pos instanceof Vector2D) return node.pos; 
  if (node.body && node.body.pos instanceof Vector2D) return node.body.pos;
  if (node.pos && typeof node.pos.x === 'number') return node.pos;
  if (typeof node.x === 'number' && typeof node.y === 'number') return node;
  return null;
}

// --- 3. MAIN ANIMATION & PHYSICS LOOP ---
function gameLoop(currentTime) {
  let dt = (currentTime - lastTime) / 1000;
  lastTime = currentTime;
  dt = Math.min(dt, 0.05);
  const simulationDt = dt * timeScale;

  // Step physics simulation
  if (!isSimulationPaused && typeof stepPhysics === 'function') {
    captureSimulationState();
    stepPhysics(simulationDt, ground, particles, springs, strings, boxes, pulleys);
    simulationTime += simulationDt;
  }
  updateTimelineControls();

  logStringConnectedObjects(strings, 30); // Logs every 30 frames (~0.5s)

  // Draw scene
  render();

  // Update UI side panel & active modal readouts in real-time
  if (typeof window.updateTrayUI === 'function') {
    window.updateTrayUI();
  } else if (typeof updateTrayValues === 'function') {
    updateTrayValues(particles, boxes, pulleys, springs, strings);
  }

  if (typeof window.updateInspectorUI === 'function') {
    window.updateInspectorUI();
  }

  requestAnimationFrame(gameLoop);
}

// --- 4. RENDER ROUTINE ---
function render() {
  // A. Dark Canvas
  ctx.fillStyle = '#121417';
  ctx.fillRect(0, 0, canvas.width, canvas.height); // Fill physical screen

  // Apply Transformations
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(camera.zoom, -camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Calculate visible world boundaries for infinite grid/ground rendering
  const left = camera.x - (canvas.width / 2) / camera.zoom;
  const right = camera.x + (canvas.width / 2) / camera.zoom;
  const top = camera.y + (canvas.height / 2) / camera.zoom;
  const bottom = camera.y - (canvas.height / 2) / camera.zoom;

  // Blueprint Grid
  ctx.strokeStyle = '#1e242c';
  ctx.lineWidth = 1;
  const gridSize = 0.5 * PPM; 
  const startX = Math.floor(left / gridSize) * gridSize;
  const startY = Math.floor(bottom / gridSize) * gridSize;

  for (let x = startX; x < right; x += gridSize) {
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
  }
  for (let y = startY; y < top; y += gridSize) {
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
  }

  // B. Ground Plane
  const groundYPx = ground.y * PPM;
  ctx.fillStyle = '#1a202c';
  ctx.fillRect(left, bottom, right - left, groundYPx - bottom);

  ctx.strokeStyle = ground.color || '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(left, groundYPx);
  ctx.lineTo(right, groundYPx);
  ctx.stroke();

  const isSelected = (object) => typeof window.isPhysicsObjectSelected === 'function' && window.isPhysicsObjectSelected(object);
  const drawSelectionOutline = (object, x, y, width, height) => {
    if (!isSelected(object)) return;
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(x - width / 2, y - height / 2, width, height);
    ctx.restore();
  };

  // Anchor Marker Helper
  const drawAnchorPin = (x, y) => {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };

  // C. Render Strings
  for (let str of strings) {
    if (!str) continue;
    const posA = getNodePos(str.nodeA);
    const posB = getNodePos(str.nodeB);
    if (!posA || !posB) continue;

    const pulleyList = Array.isArray(str.pulleys)
      ? str.pulleys.filter(p => p && (p.pos || typeof p.x === 'number'))
      : (str.pulley ? [str.pulley] : []);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(posA.x * PPM, posA.y * PPM);

    for (let pul of pulleyList) {
      const pPos = pul.pos || pul;
      ctx.lineTo(pPos.x * PPM, pPos.y * PPM);
    }

    ctx.lineTo(posB.x * PPM, posB.y * PPM);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // D. Render Springs
  for (let sp of springs) {
    if (!sp) continue;
    const posA = getNodePos(sp.nodeA);
    const posB = getNodePos(sp.nodeB);
    if (!posA || !posB) continue;

    const p1Pixel = new Vector2D(posA.x * PPM, posA.y * PPM);
    const p2Pixel = new Vector2D(posB.x * PPM, posB.y * PPM);

    const pulleyList = Array.isArray(sp.pulleys)
      ? sp.pulleys.filter(p => p && (p.pos || typeof p.x === 'number'))
      : (sp.pulley ? [sp.pulley] : []);

    if (pulleyList.length > 0) {
      let prevPixel = p1Pixel;
      for (let pul of pulleyList) {
        const pPos = pul.pos || pul;
        const pulPixel = new Vector2D(pPos.x * PPM, pPos.y * PPM);
        drawSpring(ctx, prevPixel, pulPixel, 6, 10);
        prevPixel = pulPixel;
      }
      drawSpring(ctx, prevPixel, p2Pixel, 6, 10);
    } else {
      drawSpring(ctx, p1Pixel, p2Pixel, 12, 10);
    }
  }

  // E. Render Pulleys
  for (let pul of pulleys) {
    if (!pul || !pul.pos) continue;
    if (typeof pul.draw === 'function') {
      pul.draw(ctx, PPM);
      if (isSelected(pul)) drawSelectionOutline(pul, pul.pos.x * PPM, pul.pos.y * PPM, pul.radius * PPM * 2.5, pul.radius * PPM * 2.5);
    } else {
      const px = pul.pos.x * PPM;
      const py = pul.pos.y * PPM;
      const r = (pul.radius || 0.25) * PPM;

      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      drawSelectionOutline(pul, px, py, r * 2.5, r * 2.5);
    }
  }

  // F. Render Particles
  for (let p of particles) {
    if (!p || !p.pos) continue;

    if (typeof p.draw === 'function') {
      p.draw(ctx, PPM);
      if (isSelected(p)) drawSelectionOutline(p, p.pos.x * PPM, p.pos.y * PPM, p.radius * PPM * 2.5, p.radius * PPM * 2.5);
    } else {
      const px = p.pos.x * PPM;
      const py = p.pos.y * PPM;
      const r = (p.radius || 0.2) * PPM;
      const angle = p.angle || 0;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);

      if (p.isDragging) ctx.fillStyle = '#f97316';
      else if (p.isAnchored) ctx.fillStyle = '#334155';
      else ctx.fillStyle = '#0284c7';

      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = p.isAnchored ? 3 : 2;
      ctx.stroke();

      // Rotation Spoke Indicator
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.restore();

      if (p.isAnchored) drawAnchorPin(px, py);
      drawSelectionOutline(p, px, py, r * 2.5, r * 2.5);
    }

  }

  // G. Render Boxes
  for (let b of boxes) {
    if (!b || !b.pos) continue;

    if (typeof b.draw === 'function') {
      b.draw(ctx, PPM);
      if (isSelected(b)) drawSelectionOutline(b, b.pos.x * PPM, b.pos.y * PPM, b.width * PPM * 1.2, b.height * PPM * 1.2);
    } else {
      const px = b.pos.x * PPM;
      const py = b.pos.y * PPM;
      const w = (b.width || 0.8) * PPM;
      const h = (b.height || 0.5) * PPM;
      const angle = b.angle || 0;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);

      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(-w / 2, -h / 2, w, h, 6);
      } else {
        ctx.rect(-w / 2, -h / 2, w, h);
      }

      if (b.isDragging) ctx.fillStyle = '#f97316';
      else if (b.isAnchored) ctx.fillStyle = '#334155';
      else ctx.fillStyle = '#7c3aed';

      ctx.fill();
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = b.isAnchored ? 3 : 2;
      ctx.stroke();

      // Box Axis Alignment Indicator
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w / 2, 0);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();

      if (b.isAnchored) drawAnchorPin(px, py);
      drawSelectionOutline(b, px, py, w * 1.2, h * 1.2);
    }

  }

  const selectionRectangle = typeof window.getSelectionRectangle === 'function' && window.getSelectionRectangle();
  if (selectionRectangle) {
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.fillRect(selectionRectangle.left * PPM, (selectionRectangle.top - selectionRectangle.height) * PPM, selectionRectangle.width * PPM, selectionRectangle.height * PPM);
    ctx.strokeRect(selectionRectangle.left * PPM, (selectionRectangle.top - selectionRectangle.height) * PPM, selectionRectangle.width * PPM, selectionRectangle.height * PPM);
    ctx.restore();
  }

  const centerOfMass = typeof window.getCenterOfMass === 'function' && window.isCenterOfMassVisible() ? window.getCenterOfMass() : null;
  if (centerOfMass) {
    const comX = centerOfMass.x * PPM;
    const comY = centerOfMass.y * PPM;
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.fillStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(comX - 10, comY);
    ctx.lineTo(comX + 10, comY);
    ctx.moveTo(comX, comY - 10);
    ctx.lineTo(comX, comY + 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(comX, comY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); 
}

// --- 5. DRAWING HELPERS ---
function drawSpring(ctx, p1, p2, coils = 10, width = 10) {
  if (!p1 || !p2) return;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);

  if (dist <= 0 || isNaN(dist)) return;

  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(p1.x, p1.y);
  ctx.rotate(angle);

  ctx.beginPath();
  ctx.moveTo(0, 0);

  const step = dist / coils;
  for (let i = 1; i <= coils; i++) {
    const x = i * step - step / 2;
    const y = (i % 2 === 0 ? 1 : -1) * width;
    if (i === coils) {
      ctx.lineTo(dist, 0);
    } else {
      ctx.lineTo(x, y);
    }
  }

  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// --- 6. BOOTSTRAPPER ---
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

let frameCounter = 0;

function logStringConnectedObjects(strings, interval = 30) {
  frameCounter++;
  if (frameCounter % interval !== 0) return;

  const loggedData = [];
  const processedBodies = new Set();

  for (let str of strings) {
    if (!str) continue;

    const nodeA = str.nodeA?.body || str.nodeA;
    const nodeB = str.nodeB?.body || str.nodeB;

    [nodeA, nodeB].forEach((node, index) => {
      if (!node || processedBodies.has(node)) return;
      processedBodies.add(node);

      const pos = node.pos || { x: 0, y: 0 };
      const vel = node.vel || { x: 0, y: 0 };
      const force = node.force || { x: 0, y: 0 };
      const mass = node.mass || 1;

      const accel = {
        x: force.x / mass,
        y: force.y / mass
      };
      const momentum = {
        x: mass * vel.x,
        y: mass * vel.y
      };

      loggedData.push({
        id: node.type || `Body_${index}`,
        'pos.x': Number(pos.x.toFixed(3)),
        'pos.y': Number(pos.y.toFixed(3)),
        'vel.x': Number(vel.x.toFixed(3)),
        'vel.y': Number(vel.y.toFixed(3)),
        'force.x': Number(force.x.toFixed(2)),
        'force.y': Number(force.y.toFixed(2)),
        'accel.x': Number(accel.x.toFixed(2)),
        'accel.y': Number(accel.y.toFixed(2)),
        'mom.x': Number(momentum.x.toFixed(2)),
        'mom.y': Number(momentum.y.toFixed(2)),
        'anchored': !!node.isAnchored
      });
    });
  }

  if (loggedData.length > 0) {
    console.table(loggedData);
  }
}

window.toggleSimulationPause = function() {
  isSimulationPaused = !isSimulationPaused;
  const button = document.getElementById('pause-btn');
  if (button) button.textContent = isSimulationPaused ? 'Resume' : 'Pause';
  logTimeline(isSimulationPaused ? 'paused' : 'resumed');
};

function captureSimulationState() {
  if (historyCursor < stateHistory.length - 1) {
    logTimeline('branch-created', { discardedStates: stateHistory.length - historyCursor - 1 });
    stateHistory.splice(historyCursor + 1);
  }
  stateHistory.push({
    time: simulationTime,
    particles: particles.map(captureBodyState),
    boxes: boxes.map(captureBodyState)
  });
  if (stateHistory.length > MAX_HISTORY_STATES) stateHistory.shift();
  historyCursor = stateHistory.length - 1;
  if (historyCursor % 30 === 0) logTimeline('snapshot-captured', { snapshotTime: stateHistory[historyCursor].time });
}

function captureBodyState(body) {
  return {
    x: body.pos.x,
    y: body.pos.y,
    vx: body.vel?.x || 0,
    vy: body.vel?.y || 0,
    angle: body.angle || 0,
    omega: body.omega || 0
  };
}

function restoreBodyState(body, state) {
  body.pos.x = state.x;
  body.pos.y = state.y;
  if (body.vel) {
    body.vel.x = state.vx;
    body.vel.y = state.vy;
  }
  if (typeof body.angle === 'number') body.angle = state.angle;
  if (typeof body.omega === 'number') body.omega = state.omega;
}

function restoreSimulationState(state) {
  particles.forEach((body, index) => state.particles[index] && restoreBodyState(body, state.particles[index]));
  boxes.forEach((body, index) => state.boxes[index] && restoreBodyState(body, state.boxes[index]));
  simulationTime = state.time;
}

window.setTimeScale = function(value) {
  const previousScale = timeScale;
  timeScale = Math.max(0.1, Math.min(Number(value) || 1, 4));
  const output = document.getElementById('time-scale-val');
  if (output) output.textContent = `${timeScale.toFixed(1)}x`;
  logTimeline('time-scale-changed', { previousScale, newScale: timeScale });
};

window.rewindSimulation = function(seconds = 1) {
  timeOperationToken++;
  timeOperationRunning = false;
  isSimulationPaused = true;
  const previousTime = simulationTime;
  const targetTime = simulationTime - Math.max(0, seconds);
  let targetIndex = historyCursor;
  while (targetIndex > 0 && stateHistory[targetIndex].time >= targetTime) {
    targetIndex--;
  }
  if (stateHistory[targetIndex] && targetIndex < historyCursor) {
    historyCursor = targetIndex;
    restoreSimulationState(stateHistory[targetIndex]);
    const clampedToOldest = targetIndex === 0 && targetTime < stateHistory[0].time;
    logTimeline(clampedToOldest ? 'rewound-clamped-to-oldest' : 'rewound', {
      requestedSeconds: seconds,
      previousTime,
      requestedTime: targetTime,
      restoredTime: simulationTime,
      restoredIndex: targetIndex
    });
  } else if (stateHistory[0] && historyCursor === 0) {
    logTimeline('rewind-at-oldest-state', { requestedSeconds: seconds, oldestAvailableTime: stateHistory[0].time });
  } else {
    logTimeline('rewind-unavailable', { requestedSeconds: seconds, targetTime });
  }
  const button = document.getElementById('pause-btn');
  if (button) button.textContent = 'Resume';
};

window.stepSimulation = function(seconds = 1) {
  isSimulationPaused = true;
  const previousTime = simulationTime;
  const steps = Math.max(1, Math.round(Math.min(seconds, 10) * 60));
  if (timeOperationRunning) return;
  timeOperationRunning = true;
  const operationToken = ++timeOperationToken;
  let completedSteps = 0;
  const runChunk = () => {
    if (operationToken !== timeOperationToken) return;
    const chunkSize = Math.min(10, steps - completedSteps);
    for (let step = 0; step < chunkSize; step++) {
      captureSimulationState();
      stepPhysics(1 / 60, ground, particles, springs, strings, boxes, pulleys);
      simulationTime += 1 / 60;
    }
    completedSteps += chunkSize;
    render();
    if (completedSteps < steps) {
      requestAnimationFrame(runChunk);
      return;
    }
    timeOperationRunning = false;
    logTimeline('stepped-forward', { requestedSeconds: seconds, steps, previousTime, newTime: simulationTime });
  };
  runChunk();
};

window.stepSimulationTick = function(direction) {
  if (direction < 0) window.rewindSimulation(1 / 60);
  else window.stepSimulation(1 / 60);
};

window.seekTimeline = function(index) {
  timeOperationToken++;
  timeOperationRunning = false;
  const targetIndex = Math.max(0, Math.min(Math.round(Number(index) || 0), stateHistory.length - 1));
  if (!stateHistory[targetIndex]) return;
  isSimulationPaused = true;
  historyCursor = targetIndex;
  restoreSimulationState(stateHistory[targetIndex]);
  logTimeline('scrubbed', { restoredIndex: targetIndex, restoredTime: simulationTime });
  render();
};

window.seekTimelineTime = function(seconds) {
  const requestedTime = Math.max(0, Number(seconds) || 0);
  let targetIndex = 0;
  for (let index = 0; index < stateHistory.length; index++) {
    if (stateHistory[index].time > requestedTime) break;
    targetIndex = index;
  }
  window.seekTimeline(targetIndex);
};

function updateTimelineControls() {
  const slider = document.getElementById('timeline-slider');
  const value = document.getElementById('timeline-time-val');
  if (!slider) return;
  slider.max = Math.max(0, stateHistory.length - 1);
  slider.value = Math.max(0, historyCursor);
  if (value) value.textContent = `${simulationTime.toFixed(2)}s`;
  const secondsEditor = document.getElementById('timeline-seconds-editor');
  if (secondsEditor && document.activeElement !== secondsEditor) secondsEditor.value = simulationTime.toFixed(2);
}

window.clearSimulationHistory = function() {
  timeOperationToken++;
  timeOperationRunning = false;
  stateHistory.length = 0;
  historyCursor = -1;
  simulationTime = 0;
  logTimeline('history-cleared');
};

window.setTimelineDebug = function(enabled) {
  timelineDebugEnabled = Boolean(enabled);
  console.info('[Timeline] debug logging', timelineDebugEnabled ? 'enabled' : 'disabled');
};

window.getTimelineDebugState = function() {
  return {
    simulationTime,
    timeScale,
    paused: isSimulationPaused,
    historyLength: stateHistory.length,
    historyCursor,
    historyWindowSeconds: MAX_HISTORY_STATES / 60,
    oldestSnapshotTime: stateHistory[0]?.time ?? null,
    newestSnapshotTime: stateHistory[stateHistory.length - 1]?.time ?? null
  };
};