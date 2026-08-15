// controls.js

let activeTool = 'interact';
let isDragging = false;
let draggedParticle = null;
let dragOffset = { x: 0, y: 0 };
const keysPressed = {};

let connectionStep = 0; 
let pendingNodeA = null;
let pendingPulleys = []; 

function normalizeToolName(toolStr) {
  if (!toolStr) return 'interact';
  return toolStr.replace(/^btn-/, '').replace(/^add-/, '').replace(/^connect-/, '').replace(/-object$/, '');
}

window.setActiveTool = function(toolName) {
  activeTool = normalizeToolName(toolName);
  console.log(`[Controls] Active Tool Set To: "${activeTool}"`);

  connectionStep = 0;
  pendingNodeA = null;
  pendingPulleys = [];

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    const btnTool = normalizeToolName(btn.id);
    if (btnTool === activeTool) {
      btn.style.background = '#00adb5';
      btn.style.borderColor = '#00d2d3';
    } else {
      btn.style.background = '#2a2a2a';
      btn.style.borderColor = '#444';
    }
  });

  const canvas = document.getElementById('canvas');
  if (canvas) {
    if (activeTool === 'interact') canvas.style.cursor = 'grab';
    else if (activeTool === 'edit') canvas.style.cursor = 'help';
    else canvas.style.cursor = 'crosshair';
  }
};

// Alias / bridge function to catch calls from main.js gameLoop
// --- GLOBAL TRAY UI CONNECTOR ---
window.updateTrayUI = function() {
  if (typeof renderObjectListPanel === 'function') {
    const sceneObjects = {
      particles: window.particles || (typeof particles !== 'undefined' ? particles : []),
      boxes:     window.boxes     || (typeof boxes     !== 'undefined' ? boxes     : []),
      pulleys:   window.pulleys   || (typeof pulleys   !== 'undefined' ? pulleys   : []),
      springs:   window.springs   || (typeof springs   !== 'undefined' ? springs   : []),
      strings:   window.strings   || (typeof strings   !== 'undefined' ? strings   : [])
    };
    renderObjectListPanel(sceneObjects);
  }
};

function removeObjectAt(mouseMeters, particles, springs, strings, boxes = [], pulleys = []) {
  const groups = [
    { list: boxes, type: 'box', connects: true },
    { list: particles, type: 'particle', connects: true },
    { list: pulleys, type: 'pulley', connects: true },
    { list: springs, type: 'spring', connects: false },
    { list: strings, type: 'string', connects: false }
  ];

  for (const g of groups) {
    for (let i = g.list.length - 1; i >= 0; i--) {
      if (hitTest(mouseMeters, g.list[i], g.type)) {
        const [removed] = g.list.splice(i, 1);
        if (g.connects) filterConnections(removed, springs, strings);
        return;
      }
    }
  }
}

function filterConnections(target, springs, strings) {
  const isTarget = (node) => node === target;
  const isTargetInArray = (arr, item) => Array.isArray(arr) && arr.includes(item);

  for (let i = springs.length - 1; i >= 0; i--) {
    if (isTarget(springs[i].nodeA) || isTarget(springs[i].nodeB) || springs[i].pulley === target || isTargetInArray(springs[i].pulleys, target)) springs.splice(i, 1);
  }
  for (let i = strings.length - 1; i >= 0; i--) {
    if (isTarget(strings[i].nodeA) || isTarget(strings[i].nodeB) || strings[i].pulley === target || isTargetInArray(strings[i].pulleys, target)) strings.splice(i, 1);
  }
}

// --- MAIN SETUP ---
function setupControls(canvas, ground, particles = [], springs = [], strings = [], boxes = [], pulleys = []) {
  const PPM = 100;
  if (typeof setupInspectorUI === 'function') setupInspectorUI();

  window.physicsObjects = { particles, springs, strings, boxes, pulleys };

  // ---> UPDATED: CAMERA-AWARE MOUSE COORDINATES <---
  const getMouseMeters = (e) => {
    const rect = canvas.getBoundingClientRect();
    
    // 1. Get raw screen pixels
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    
    // 2. Convert to world space pixels using the camera helper from main.js
    let worldPos = { x: screenX, y: screenY };
    if (typeof window.getScreenToWorld === 'function') {
        worldPos = window.getScreenToWorld(screenX, screenY);
    }
    
    // 3. Convert world pixels to meters for the engine
    return typeof createVec === 'function' 
        ? createVec(worldPos.x / PPM, worldPos.y / PPM)
        : { x: worldPos.x / PPM, y: worldPos.y / PPM };
  };
  // -------------------------------------------------

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.setActiveTool(btn.id);
    });
  });

  window.setActiveTool('interact');

  canvas.addEventListener('mousedown', (e) => {
    // Ignore tool interactions if we are middle/right-clicking to pan
    if (e.button === 1 || e.button === 2) return;

    const mousePos = getMouseMeters(e);

    if (e.shiftKey || activeTool === 'remove') {
      removeObjectAt(mousePos, particles, springs, strings, boxes, pulleys);
      updateTrayUI();
      return;
    }

    if (activeTool === 'edit') {
      if (Math.abs(mousePos.y - ground.y) <= 0.3) return openInspectorForObject(ground, 'ground');
      for (let p of particles) if (getDistance(mousePos, p.pos) <= (p.radius || 0.2)) return openInspectorForObject(p, 'particle');
      for (let b of boxes) if (hitTest(mousePos, b, 'box')) return openInspectorForObject(b, 'box');
      for (let pul of pulleys) if (getDistance(mousePos, pul.pos) <= pul.radius) return openInspectorForObject(pul, 'pulley');
      for (let sp of springs) if (hitTest(mousePos, sp, 'spring')) return openInspectorForObject(sp, 'spring');
      for (let str of strings) if (hitTest(mousePos, str, 'string')) return openInspectorForObject(str, 'string');
      return;
    }

    if (activeTool === 'interact') {
      const checkDrag = (list, type) => {
        for (let item of list) {
          if (hitTest(mousePos, item, type)) {
            isDragging = true;
            draggedParticle = item;
            item.isDragging = true;
            dragOffset.x = item.pos.x - mousePos.x;
            dragOffset.y = item.pos.y - mousePos.y;
            if (canvas) canvas.style.cursor = 'grabbing';
            return true;
          }
        }
        return false;
      };
      if (checkDrag(particles, 'particle')) return;
      if (checkDrag(boxes, 'box')) return;
      if (checkDrag(pulleys, 'pulley')) return;
    }

    if (activeTool === 'particle') {
      const pMass = parseFloat(document.getElementById('mass-slider')?.value || 2.0);
      const newP = new Particle(mousePos.x, mousePos.y, 0.2, pMass);
      newP.friction = parseFloat(document.getElementById('friction-slider')?.value || 0.3);
      particles.push(newP);
      updateTrayUI();
      return;
    }

    if (activeTool === 'box') {
      const bMass = parseFloat(document.getElementById('mass-slider')?.value || 3.0);
      const newBox = new Box(mousePos.x, mousePos.y, 0.8, 0.5, bMass);
      newBox.friction = parseFloat(document.getElementById('friction-slider')?.value || 0.3);
      boxes.push(newBox);
      updateTrayUI();
      return;
    }

    if (activeTool === 'anchor') {
      const pin = new Particle(mousePos.x, mousePos.y, 0.15, 0);
      pin.isAnchored = true;
      pin.collides = true;
      pin.friction = parseFloat(document.getElementById('friction-slider')?.value || 0.3);
      particles.push(pin);
      updateTrayUI();
      return;
    }

    if (activeTool === 'pulley') {
      const newPulley = new Pulley(mousePos.x, mousePos.y, 0.25);
      newPulley.friction = parseFloat(document.getElementById('friction-slider')?.value || 0.3);
      pulleys.push(newPulley);
      updateTrayUI();
      return;
    }

    if (activeTool === 'spring' || activeTool === 'string') {
      let clickedNode = null, clickedPulley = null;
      for (let p of particles) if (getDistance(mousePos, p.pos) <= (p.radius || 0.2)) clickedNode = p;
      if (!clickedNode) for (let b of boxes) if (hitTest(mousePos, b, 'box')) clickedNode = b;
      for (let pul of pulleys) if (getDistance(mousePos, pul.pos) <= pul.radius) clickedPulley = pul;

      if (connectionStep === 0 && clickedNode) {
        pendingNodeA = clickedNode;
        pendingPulleys = [];
        connectionStep = 1;
      } else if (connectionStep === 1) {
        if (clickedPulley) {
          if (pendingPulleys[pendingPulleys.length - 1] !== clickedPulley) pendingPulleys.push(clickedPulley);
        } else if (clickedNode && clickedNode !== pendingNodeA) {
          const startPos = getControlNodePos(pendingNodeA);
          if (pendingPulleys.length > 1 && startPos) {
            const endPos = getControlNodePos(clickedNode);
            const dx = endPos.x - startPos.x, dy = endPos.y - startPos.y;
            const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
            pendingPulleys.sort((p1, p2) => {
              const proj1 = ((p1.pos || p1).x - startPos.x) * ux + ((p1.pos || p1).y - startPos.y) * uy;
              const proj2 = ((p2.pos || p2).x - startPos.x) * ux + ((p2.pos || p2).y - startPos.y) * uy;
              return proj1 - proj2;
            });
          }

          let totalLength = 0;
          const chain = [pendingNodeA, ...pendingPulleys, clickedNode];
          for (let i = 0; i < chain.length - 1; i++) {
            const pos1 = getControlNodePos(chain[i]), pos2 = getControlNodePos(chain[i + 1]);
            if (pos1 && pos2) totalLength += getDistance(pos1, pos2);
          }

          if (activeTool === 'spring') {
            springs.push({ nodeA: pendingNodeA, nodeB: clickedNode, pulleys: [...pendingPulleys], k: parseFloat(document.getElementById('stiffness-slider')?.value || 150), damping: 1.5, restLength: totalLength || 1.5 });
          } else {
            strings.push({ nodeA: pendingNodeA, nodeB: clickedNode, pulleys: [...pendingPulleys], pulley: pendingPulleys.length > 0 ? pendingPulleys[0] : null, length: totalLength || 2.0 });
          }
          connectionStep = 0;
          pendingNodeA = null;
          pendingPulleys = [];
          updateTrayUI();
        }
      }
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    if (isDragging && draggedParticle) {
      const mousePos = getMouseMeters(e);
      draggedParticle.pos.x = mousePos.x + dragOffset.x;
      draggedParticle.pos.y = mousePos.y + dragOffset.y;
      
      // Stop it from accumulating infinite momentum while held
      if (draggedParticle.vel) {
          draggedParticle.vel.x = 0;
          draggedParticle.vel.y = 0;
      }
    }
  });

  window.addEventListener('mouseup', () => {
    if (isDragging && draggedParticle) {
      draggedParticle.isDragging = false;
      draggedParticle = null;
      isDragging = false;
      if (canvas) canvas.style.cursor = activeTool === 'interact' ? 'grab' : (activeTool === 'edit' ? 'help' : 'crosshair');
    }
  });

  canvas.addEventListener('dblclick', (e) => {
    const mousePos = getMouseMeters(e);
    if (Math.abs(mousePos.y - ground.y) <= 0.3) return openInspectorForObject(ground, 'ground');
    for (let p of particles) if (getDistance(mousePos, p.pos) <= (p.radius || 0.2)) return openInspectorForObject(p, 'particle');
    for (let b of boxes) if (hitTest(mousePos, b, 'box')) return openInspectorForObject(b, 'box');
    for (let pul of pulleys) if (getDistance(mousePos, pul.pos) <= pul.radius) return openInspectorForObject(pul, 'pulley');
    for (let sp of springs) if (hitTest(mousePos, sp, 'spring')) return openInspectorForObject(sp, 'spring');
    for (let str of strings) if (hitTest(mousePos, str, 'string')) return openInspectorForObject(str, 'string');
  });

  document.getElementById('reset-btn')?.addEventListener('click', () => {
    particles.length = springs.length = strings.length = boxes.length = pulleys.length = 0;
    updateTrayUI();
  });

  updateTrayUI();
}