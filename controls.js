// controls.js - Tool & Input Management

let activeTool = 'interact';
let isDragging = false;
let draggedParticle = null;
let dragOffset = { x: 0, y: 0 };
const keysPressed = {};
const selectedObjects = [];
let selectionStart = null;
let selectionEnd = null;
let isSelecting = false;
let showCenterOfMass = true;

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
    else if (activeTool === 'select') canvas.style.cursor = 'crosshair';
    else canvas.style.cursor = 'crosshair';
  }
};

// --- GLOBAL TRAY UI CONNECTOR ---
window.updateTrayUI = function() {
  if (typeof renderObjectListPanel === 'function') {
    const sceneObjects = {
      particles: window.physicsObjects?.particles || [],
      boxes:     window.physicsObjects?.boxes     || [],
      pulleys:   window.physicsObjects?.pulleys   || [],
      springs:   window.physicsObjects?.springs   || [],
      strings:   window.physicsObjects?.strings   || []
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

function getSelectedPhysicsObject() {
  return selectedObjects;
}
window.getSelectedPhysicsObject = getSelectedPhysicsObject;

function isPhysicsObjectSelected(object) {
  return selectedObjects.includes(object);
}
window.isPhysicsObjectSelected = isPhysicsObjectSelected;

function getSelectionRectangle() {
  if (!selectionStart || !selectionEnd) return null;
  return {
    left: Math.min(selectionStart.x, selectionEnd.x),
    top: Math.max(selectionStart.y, selectionEnd.y),
    width: Math.abs(selectionEnd.x - selectionStart.x),
    height: Math.abs(selectionEnd.y - selectionStart.y)
  };
}
window.getSelectionRectangle = getSelectionRectangle;

function getCenterOfMass(objects = selectedObjects) {
  const bodies = (Array.isArray(objects) ? objects : []).filter(body => body?.pos && Number(body.mass) > 0);
  if (bodies.length === 0) return null;
  const result = { x: 0, y: 0, velocityX: 0, velocityY: 0, accelerationX: 0, accelerationY: 0, mass: 0 };
  for (const body of bodies) {
    const mass = Number(body.mass);
    const acceleration = getFbdAcceleration(body);
    result.x += body.pos.x * mass;
    result.y += body.pos.y * mass;
    result.velocityX += (body.vel?.x || 0) * mass;
    result.velocityY += (body.vel?.y || 0) * mass;
    result.accelerationX += acceleration.x * mass;
    result.accelerationY += acceleration.y * mass;
    result.mass += mass;
  }
  result.x /= result.mass;
  result.y /= result.mass;
  result.velocityX /= result.mass;
  result.velocityY /= result.mass;
  result.accelerationX /= result.mass;
  result.accelerationY /= result.mass;
  return result;
}

window.getCenterOfMass = getCenterOfMass;
window.isCenterOfMassVisible = () => showCenterOfMass;

function updateAppliedForceFromKeys() {
  const magnitude = parseFloat(document.getElementById('force-slider')?.value || 0);
  let x = 0;
  let y = 0;

  if (keysPressed.a) x -= magnitude;
  if (keysPressed.d) x += magnitude;
  if (keysPressed.w) y += magnitude;
  if (keysPressed.s) y -= magnitude;

  if (typeof setAppliedForce === 'function') setAppliedForce(x, y);
}

function setupControls(canvas, ground, particles = [], springs = [], strings = [], boxes = [], pulleys = []) {
  if (typeof setupInspectorUI === 'function') setupInspectorUI();

  window.physicsObjects = { particles, springs, strings, boxes, pulleys, ground };

  const getControlNodePos = (node) => {
    if (typeof getNodePos === 'function') return getNodePos(node);
    if (!node) return null;
    if (node.pos) return node.pos;
    if (node.body && node.body.pos) return node.body.pos;
    return node;
  };

  const getMouseMeters = (e) => {
    let worldPos = { x: 0, y: 0 };
    if (typeof window.getScreenToWorld === 'function') {
        worldPos = window.getScreenToWorld(e.clientX, e.clientY);
    }
    return typeof createVec === 'function' 
        ? createVec(worldPos.x, worldPos.y)
        : { x: worldPos.x, y: worldPos.y };
  };

  const allSelectableObjects = () => [...particles, ...boxes, ...pulleys].filter(Boolean);
  const selectionMode = () => document.getElementById('selection-mode')?.value || 'single';
  const addSelection = (object) => {
    if (object && !selectedObjects.includes(object)) selectedObjects.push(object);
  };
  const clearSelection = () => selectedObjects.splice(0, selectedObjects.length);
  const findObjectAt = (mousePos) => {
    const objects = allSelectableObjects();
    for (let i = objects.length - 1; i >= 0; i--) {
      const type = boxes.includes(objects[i]) ? 'box' : pulleys.includes(objects[i]) ? 'pulley' : 'particle';
      if (hitTest(mousePos, objects[i], type)) return objects[i];
    }
    return null;
  };

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.setActiveTool(btn.id);
    });
  });

  window.setActiveTool('interact');
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Reuse the existing mouse interaction path for touch screens.
  const touchPoint = (event) => event.touches[0] || event.changedTouches[0];
  canvas.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) return;
    event.preventDefault();
    const point = touchPoint(event);
    canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: point.clientX, clientY: point.clientY, button: 0 }));
  }, { passive: false });
  canvas.addEventListener('touchmove', (event) => {
    if (event.touches.length !== 1) return;
    event.preventDefault();
    const point = touchPoint(event);
    canvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: point.clientX, clientY: point.clientY, button: 0 }));
  }, { passive: false });
  canvas.addEventListener('touchend', (event) => {
    event.preventDefault();
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (!['w', 'a', 's', 'd'].includes(key)) return;
    e.preventDefault();
    keysPressed[key] = true;
    updateAppliedForceFromKeys();
  });

  window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (!['w', 'a', 's', 'd'].includes(key)) return;
    keysPressed[key] = false;
    updateAppliedForceFromKeys();
  });

  window.addEventListener('blur', () => {
    for (const key of ['w', 'a', 's', 'd']) keysPressed[key] = false;
    updateAppliedForceFromKeys();
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 1 || e.button === 2) return; 

    const mousePos = getMouseMeters(e);

    if (activeTool === 'select') {
      if (selectionMode() === 'all') {
        if (!e.shiftKey) clearSelection();
        allSelectableObjects().forEach(addSelection);
      } else if (selectionMode() === 'rectangle') {
        selectionStart = mousePos;
        selectionEnd = mousePos;
        isSelecting = true;
        if (!e.shiftKey) clearSelection();
      } else {
        const object = findObjectAt(mousePos);
        if (!e.shiftKey) clearSelection();
        if (object) addSelection(object);
      }
      return;
    }

    if (activeTool === 'interact') {
      selectedObjects.splice(0, selectedObjects.length);
    }

    if (e.shiftKey || activeTool === 'remove') {
      removeObjectAt(mousePos, particles, springs, strings, boxes, pulleys);
      updateTrayUI();
      return;
    }

    if (activeTool === 'edit') {
      for (let p of particles) if (getDistance(mousePos, p.pos) <= (p.radius || 0.2)) return openInspectorForObject(p, 'particle');
      for (let b of boxes) if (hitTest(mousePos, b, 'box')) return openInspectorForObject(b, 'box');
      for (let pul of pulleys) if (getDistance(mousePos, pul.pos) <= pul.radius) return openInspectorForObject(pul, 'pulley');
      for (let sp of springs) if (hitTest(mousePos, sp, 'spring')) return openInspectorForObject(sp, 'spring');
      for (let str of strings) if (hitTest(mousePos, str, 'string')) return openInspectorForObject(str, 'string');
      
      if (Math.abs(mousePos.y - ground.y) <= 0.3) return openInspectorForObject(ground, 'ground');
      return;
    }

    if (activeTool === 'interact') {
      const checkDrag = (list, type) => {
        for (let item of list) {
          if (hitTest(mousePos, item, type)) {
            addSelection(item);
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
    if (isSelecting) {
      selectionEnd = getMouseMeters(e);
      return;
    }
    if (isDragging && draggedParticle) {
      const mousePos = getMouseMeters(e);
      draggedParticle.pos.x = mousePos.x + dragOffset.x;
      draggedParticle.pos.y = mousePos.y + dragOffset.y;
      
      if (draggedParticle.vel) {
          draggedParticle.vel.x = 0;
          draggedParticle.vel.y = 0;
      }
    }
  });

  window.addEventListener('mouseup', () => {
    if (isSelecting) {
      const rectangle = getSelectionRectangle();
      if (rectangle) {
        for (const object of allSelectableObjects()) {
          const pos = getControlNodePos(object);
          if (pos && pos.x >= rectangle.left && pos.x <= rectangle.left + rectangle.width && pos.y <= rectangle.top && pos.y >= rectangle.top - rectangle.height) {
            addSelection(object);
          }
        }
      }
      isSelecting = false;
      selectionStart = null;
      selectionEnd = null;
    }
    if (isDragging && draggedParticle) {
      draggedParticle.isDragging = false;
      draggedParticle = null;
      isDragging = false;
      if (canvas) canvas.style.cursor = activeTool === 'interact' ? 'grab' : (activeTool === 'edit' ? 'help' : 'crosshair');
    }
  });

  canvas.addEventListener('dblclick', (e) => {
    const mousePos = getMouseMeters(e);
    
    for (let p of particles) if (getDistance(mousePos, p.pos) <= (p.radius || 0.2)) return openInspectorForObject(p, 'particle');
    for (let b of boxes) if (hitTest(mousePos, b, 'box')) return openInspectorForObject(b, 'box');
    for (let pul of pulleys) if (getDistance(mousePos, pul.pos) <= pul.radius) return openInspectorForObject(pul, 'pulley');
    for (let sp of springs) if (hitTest(mousePos, sp, 'spring')) return openInspectorForObject(sp, 'spring');
    for (let str of strings) if (hitTest(mousePos, str, 'string')) return openInspectorForObject(str, 'string');
    
    if (Math.abs(mousePos.y - ground.y) <= 0.3) return openInspectorForObject(ground, 'ground');
  });

  document.getElementById('reset-btn')?.addEventListener('click', () => {
    particles.length = springs.length = strings.length = boxes.length = pulleys.length = 0;
    selectedObjects.splice(0, selectedObjects.length);
    if (typeof window.clearSimulationHistory === 'function') window.clearSimulationHistory();
    updateTrayUI();
  });

  updateTrayUI();
}

// --- WIND FORCE CONTROLS ---
function setupWindControls() {
  const windXSlider = document.getElementById('wind-x-slider');
  const windYSlider = document.getElementById('wind-y-slider');
  const windXVal = document.getElementById('wind-x-val');
  const windYVal = document.getElementById('wind-y-val');
  const windToggle = document.getElementById('wind-toggle');
  const airResistanceSlider = document.getElementById('air-resistance-slider');
  const viscositySlider = document.getElementById('viscosity-slider');
  const airResistanceVal = document.getElementById('air-resistance-val');
  const viscosityVal = document.getElementById('viscosity-val');

  if (windXSlider && typeof setWindForce === 'function') {
    windXSlider.addEventListener('input', () => {
      const x = parseFloat(windXSlider.value);
      const y = parseFloat(windYSlider?.value ?? 0);
      windXVal.textContent = x.toFixed(1);
      setWindForce(x, y);
    });
  }

  if (windYSlider && typeof setWindForce === 'function') {
    windYSlider.addEventListener('input', () => {
      const x = parseFloat(windXSlider?.value ?? 0);
      const y = parseFloat(windYSlider.value);
      windYVal.textContent = y.toFixed(1);
      setWindForce(x, y);
    });
  }

  if (windToggle && typeof setWindEnabled === 'function') {
    windToggle.addEventListener('change', () => {
      setWindEnabled(windToggle.checked);
    });
  }

  if (airResistanceSlider && typeof setAirResistance === 'function') {
    airResistanceSlider.addEventListener('input', () => {
      const value = parseFloat(airResistanceSlider.value);
      airResistanceVal.textContent = value.toFixed(2);
      setAirResistance(value);
    });
  }

  if (viscositySlider && typeof setFluidViscosity === 'function') {
    viscositySlider.addEventListener('input', () => {
      const value = parseFloat(viscositySlider.value);
      viscosityVal.textContent = value.toFixed(1);
      setFluidViscosity(value);
    });
  }
}

function setupEnvironmentControls() {
  const forceSlider = document.getElementById('force-slider');
  const forceValue = document.getElementById('force-val');
  const gravitySlider = document.getElementById('gravity-slider');
  const gravityValue = document.getElementById('gravity-val');
  const massSlider = document.getElementById('mass-slider');
  const massValue = document.getElementById('mass-val');
  const stiffnessSlider = document.getElementById('stiffness-slider');
  const stiffnessValue = document.getElementById('stiffness-val');
  const frictionSlider = document.getElementById('friction-slider');
  const frictionValue = document.getElementById('friction-val');

  const updateForceMagnitude = () => {
    forceValue.textContent = Number(forceSlider?.value ?? 0).toFixed(0);
    updateAppliedForceFromKeys();
  };

  forceSlider?.addEventListener('input', updateForceMagnitude);
  gravitySlider?.addEventListener('input', () => { gravityValue.textContent = Number(gravitySlider.value).toFixed(1); });
  massSlider?.addEventListener('input', () => { massValue.textContent = Number(massSlider.value).toFixed(1); });
  stiffnessSlider?.addEventListener('input', () => { stiffnessValue.textContent = Number(stiffnessSlider.value).toFixed(0); });
  frictionSlider?.addEventListener('input', () => { frictionValue.textContent = Number(frictionSlider.value).toFixed(2); });

  updateForceMagnitude();
  setupNumericSliderEditors();
}

function setupNumericSliderEditors() {
  const sliderIds = [
    'force-slider', 'gravity-slider', 'wind-x-slider', 'wind-y-slider',
    'air-resistance-slider', 'viscosity-slider', 'mass-slider',
    'stiffness-slider', 'friction-slider', 'time-scale-slider'
  ];

  for (const sliderId of sliderIds) {
    const slider = document.getElementById(sliderId);
    if (!slider || slider.nextElementSibling?.classList.contains('numeric-slider-editor')) continue;
    const editor = document.createElement('input');
    editor.type = 'number';
    editor.className = 'numeric-slider-editor';
    editor.min = slider.min;
    editor.max = slider.max;
    editor.step = slider.step;
    editor.value = slider.value;
    editor.setAttribute('aria-label', `${sliderId} numeric value`);
    slider.insertAdjacentElement('afterend', editor);
    slider.addEventListener('input', () => { editor.value = slider.value; });
    editor.addEventListener('change', () => {
      const value = Math.max(Number(editor.min), Math.min(Number(editor.max), Number(editor.value)));
      editor.value = Number.isFinite(value) ? value : slider.value;
      slider.value = editor.value;
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  const timelineSlider = document.getElementById('timeline-slider');
  if (timelineSlider && !document.getElementById('timeline-seconds-editor')) {
    const editor = document.createElement('input');
    editor.type = 'number';
    editor.id = 'timeline-seconds-editor';
    editor.className = 'numeric-slider-editor';
    editor.min = '0';
    editor.step = '0.01';
    editor.value = '0';
    editor.setAttribute('aria-label', 'Timeline seconds');
    timelineSlider.insertAdjacentElement('afterend', editor);
    editor.addEventListener('change', () => {
      if (typeof window.seekTimelineTime === 'function') window.seekTimelineTime(editor.value);
    });
  }
}

function drawFbdArrow(context, centerX, centerY, vector, color, label, scale, labelOffset = 0) {
  const length = Math.hypot(vector.x, vector.y);
  if (length < 0.001) return;
  const endX = centerX + vector.x * scale;
  const endY = centerY - vector.y * scale;
  const angle = Math.atan2(endY - centerY, endX - centerX);
  const head = 8;
  const labelX = Math.max(8, Math.min(context.canvas.width - 190, endX + 10));
  const labelY = Math.max(24, Math.min(context.canvas.height - 12, endY + labelOffset));

  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(centerX, centerY);
  context.lineTo(endX, endY);
  context.stroke();
  context.beginPath();
  context.moveTo(endX, endY);
  context.lineTo(endX - head * Math.cos(angle - Math.PI / 6), endY - head * Math.sin(angle - Math.PI / 6));
  context.lineTo(endX - head * Math.cos(angle + Math.PI / 6), endY - head * Math.sin(angle + Math.PI / 6));
  context.closePath();
  context.fill();
  context.font = 'bold 13px sans-serif';
  context.fillText(`${label} (${length.toFixed(2)} N)`, labelX, labelY);
}

function addForce(target, source) {
  target.x += source?.x || 0;
  target.y += source?.y || 0;
}

function getSpringForceVector(spring, body) {
  const nodeA = spring.nodeA?.body || spring.nodeA;
  const nodeB = spring.nodeB?.body || spring.nodeB;
  if (!nodeA?.pos || !nodeB?.pos) return { x: 0, y: 0 };
  const dx = nodeB.pos.x - nodeA.pos.x;
  const dy = nodeB.pos.y - nodeA.pos.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return { x: 0, y: 0 };
  const nx = dx / distance;
  const ny = dy / distance;
  const velocityA = nodeA.vel || { x: 0, y: 0 };
  const velocityB = nodeB.vel || { x: 0, y: 0 };
  const relativeVelocity = (velocityB.x - velocityA.x) * nx + (velocityB.y - velocityA.y) * ny;
  const extension = Math.max(-2, Math.min(distance - (spring.restLength || 1.5), 2));
  const magnitude = Math.max(-5000, Math.min((spring.k || 50) * extension + relativeVelocity * (spring.damping || 0.2), 5000));
  const sign = body === nodeA ? 1 : -1;
  return { x: nx * magnitude * sign, y: ny * magnitude * sign };
}

function getFbdContactNormal(body, excludedObjects = []) {
  const candidates = [...(window.physicsObjects?.particles || []), ...(window.physicsObjects?.boxes || [])]
    .filter(candidate => candidate && candidate !== body && !excludedObjects.includes(candidate));
  const bodyHalfWidth = body.width ? body.width / 2 : body.radius || 0.2;
  const bodyHalfHeight = body.width ? body.height / 2 : body.radius || 0.2;
  const contacts = [];

  for (const other of candidates) {
    const otherHalfWidth = other.width ? other.width / 2 : other.radius || 0.2;
    const otherHalfHeight = other.width ? other.height / 2 : other.radius || 0.2;
    const dx = body.pos.x - other.pos.x;
    const dy = body.pos.y - other.pos.y;
    const gapX = Math.abs(dx) - bodyHalfWidth - otherHalfWidth;
    const gapY = Math.abs(dy) - bodyHalfHeight - otherHalfHeight;
    const tolerance = 0.08;

    if (gapX > tolerance || gapY > tolerance) continue;

    let normal;
    if (gapX > gapY) {
      normal = { x: Math.sign(dx) || 1, y: 0 };
    } else {
      normal = { x: 0, y: Math.sign(dy) || 1 };
    }
    contacts.push(normal);
  }

  const ground = window.physicsObjects?.ground;
  if (ground && body.pos.y - bodyHalfHeight <= ground.y + 0.08) {
    contacts.push({ x: 0, y: 1 });
  }
  if (contacts.length === 0) return { x: 0, y: 0 };

  const external = {
    x: getGravityForce(body)?.x || 0,
    y: getGravityForce(body)?.y || 0
  };
  addForce(external, typeof getAppliedForce === 'function' ? getAppliedForce() : null);
  addForce(external, typeof applyWindToBody === 'function' ? applyWindToBody(body) : null);
  addForce(external, typeof getResistanceForce === 'function' ? getResistanceForce(body) : null);
  if (excludedObjects.length === 0) {
    addForce(external, body._stringTensionForce);
    for (const spring of window.physicsObjects?.springs || []) {
      if ((spring.nodeA?.body || spring.nodeA) === body || (spring.nodeB?.body || spring.nodeB) === body) {
        addForce(external, getSpringForceVector(spring, body));
      }
    }
  }

  return contacts.reduce((reaction, normal) => {
    const load = Math.max(0, -(external.x * normal.x + external.y * normal.y));
    reaction.x += normal.x * load;
    reaction.y += normal.y * load;
    return reaction;
  }, { x: 0, y: 0 });
}

function getFbdAcceleration(body) {
  if (body.physicsMetrics?.acceleration) return body.physicsMetrics.acceleration;
  if (body.acc) return body.acc;
  return {
    x: (body.force?.x || 0) / (body.mass || 1),
    y: (body.force?.y || 0) / (body.mass || 1)
  };
}

function getOriginalObjectName(object) {
  const objects = window.physicsObjects || {};
  const particleIndex = (objects.particles || []).indexOf(object);
  if (particleIndex >= 0) return `Particle #${particleIndex + 1}`;
  const boxIndex = (objects.boxes || []).indexOf(object);
  if (boxIndex >= 0) return `Box #${boxIndex + 1}`;
  const pulleyIndex = (objects.pulleys || []).indexOf(object);
  if (pulleyIndex >= 0) return `Pulley #${pulleyIndex + 1}`;
  return object.width ? 'Box' : 'Particle';
}

function haveSameAcceleration(objects, tolerance = 0.05) {
  if (objects.length < 2) return false;
  const reference = getFbdAcceleration(objects[0]);
  return objects.slice(1).every(object => {
    const acceleration = getFbdAcceleration(object);
    return Math.hypot(acceleration.x - reference.x, acceleration.y - reference.y) <= tolerance;
  });
}

function createFreeBodyDiagram(objects, index, combined = false, titleLabel = null) {
  const object = objects[0];
  const card = document.createElement('section');
  card.style.cssText = 'background:#111923; border:1px solid #405064; border-radius:8px; padding:12px;';
  const title = document.createElement('h3');
  title.textContent = titleLabel || (combined ? `Combined System ${index + 1}` : `${object.width ? 'Box' : 'Particle'} ${index + 1}`);
  title.style.margin = '0 0 8px';
  card.appendChild(title);

  const diagram = document.createElement('canvas');
  diagram.width = 520;
  diagram.height = 320;
  diagram.style.cssText = 'width:100%; height:auto; background:#0d131a; border:1px solid #2d3a49;';
  card.appendChild(diagram);

  const context = diagram.getContext('2d');
  const centerX = diagram.width / 2;
  const centerY = diagram.height / 2;
  context.fillStyle = '#64748b';
  context.fillRect(centerX - 26, centerY - 26, 52, 52);

  const gravity = { x: 0, y: 0 };
  const normal = { x: 0, y: 0 };
  const applied = { x: 0, y: 0 };
  const wind = { x: 0, y: 0 };
  const resistance = { x: 0, y: 0 };
  const stringTension = { x: 0, y: 0 };
  const springForce = { x: 0, y: 0 };
  const ground = window.physicsObjects?.ground;

  for (const body of objects) {
    const bodyGravity = typeof getGravityForce === 'function' ? getGravityForce(body) : { x: 0, y: 0 };
    const bodyNormal = getFbdContactNormal(body, combined ? objects : []);
    const bodyWind = typeof applyWindToBody === 'function' ? applyWindToBody(body) : { x: 0, y: 0 };
    const bodyResistance = typeof getResistanceForce === 'function' ? getResistanceForce(body) : { x: 0, y: 0 };
    addForce(gravity, bodyGravity);
    addForce(normal, bodyNormal);
    addForce(wind, bodyWind);
    addForce(resistance, bodyResistance);
    addForce(stringTension, body._stringTensionForce);
    for (const spring of window.physicsObjects?.springs || []) {
      if ((spring.nodeA?.body || spring.nodeA) === body || (spring.nodeB?.body || spring.nodeB) === body) {
        addForce(springForce, getSpringForceVector(spring, body));
      }
    }
  }
  if (typeof getAppliedForce === 'function') {
    const bodyApplied = getAppliedForce();
    bodyApplied.x *= objects.length;
    bodyApplied.y *= objects.length;
    addForce(applied, bodyApplied);
  }
  const vectors = [
    [gravity, '#f87171', 'Gravity'],
    [normal, '#34d399', 'Normal'],
    [applied, '#facc15', 'Applied'],
    [wind, '#60a5fa', 'Wind'],
    [resistance, '#c084fc', 'Air/Fluid Drag'],
    [springForce, '#fb923c', 'Spring Force'],
    [stringTension, '#f97316', 'String Tension']
  ];
  const maxArrowLength = 105;
  const arrowScale = (vector) => Math.min(3, maxArrowLength / Math.max(Math.hypot(vector.x, vector.y), 0.001));
  vectors.forEach(([vector, color, label], vectorIndex) => {
    drawFbdArrow(context, centerX, centerY, vector, color, label, arrowScale(vector), (vectorIndex % 2) * 18);
  });
  return card;
}

function generateFreeBodyDiagrams() {
  const content = document.getElementById('fbd-content');
  const modal = document.getElementById('fbd-modal');
  if (!content || !modal) return;
  content.replaceChildren();
  const centerOfMass = getCenterOfMass();
  if (centerOfMass) {
    const summary = document.createElement('p');
    summary.style.cssText = 'grid-column:1/-1; margin:0; color:#fde68a; font-family:monospace;';
    summary.textContent = `Center of mass: (${centerOfMass.x.toFixed(3)}, ${centerOfMass.y.toFixed(3)}) m | Mass: ${centerOfMass.mass.toFixed(2)} kg | Velocity: (${centerOfMass.velocityX.toFixed(3)}, ${centerOfMass.velocityY.toFixed(3)}) m/s | Acceleration: (${centerOfMass.accelerationX.toFixed(3)}, ${centerOfMass.accelerationY.toFixed(3)}) m/s²`;
    content.appendChild(summary);
  }
  if (selectedObjects.length === 0) {
    content.textContent = 'Select one or more particles or boxes first.';
  } else {
    const bodies = selectedObjects.filter(object => !object.isAnchored && (object.pos || object.body?.pos));
    const objectTypeCounts = { Particle: 0, Box: 0 };
    bodies.forEach(body => {
          const type = body.width ? 'Box' : 'Particle';
          const typeIndex = objectTypeCounts[type]++;
          content.appendChild(createFreeBodyDiagram([body], typeIndex, false, getOriginalObjectName(body)));
    });

    const accelerationGroups = [];
    for (const body of bodies) {
      const matchingGroup = accelerationGroups.find(group => haveSameAcceleration([...group, body]));
      if (matchingGroup) {
        matchingGroup.push(body);
      } else {
        accelerationGroups.push([body]);
      }
    }

    let combinedIndex = 0;
    accelerationGroups.forEach(group => {
      if (haveSameAcceleration(group)) {
        content.appendChild(createFreeBodyDiagram(group, combinedIndex++, true));
      }
    });
  }
  modal.style.display = 'block';
}

window.generateFreeBodyDiagrams = generateFreeBodyDiagrams;

document.getElementById('generate-fbd-btn')?.addEventListener('click', generateFreeBodyDiagrams);
document.getElementById('close-fbd-btn')?.addEventListener('click', () => {
  document.getElementById('fbd-modal').style.display = 'none';
});

document.getElementById('toggle-com-btn')?.addEventListener('click', (event) => {
  showCenterOfMass = !showCenterOfMass;
  event.currentTarget.textContent = showCenterOfMass ? 'Hide COM' : 'Show COM';
});

document.getElementById('pause-btn')?.addEventListener('click', () => {
  if (typeof window.toggleSimulationPause === 'function') window.toggleSimulationPause();
});

document.getElementById('time-scale-slider')?.addEventListener('input', (event) => {
  if (typeof window.setTimeScale === 'function') window.setTimeScale(event.target.value);
});

function bindHeldTimeButton(id, action) {
  const button = document.getElementById(id);
  if (!button) return;
  let timeoutId = null;
  let intervalId = null;
  let repeated = false;
  const stop = () => {
    clearTimeout(timeoutId);
    clearInterval(intervalId);
    timeoutId = null;
    intervalId = null;
  };
  button.addEventListener('pointerdown', () => {
    repeated = false;
    timeoutId = setTimeout(() => {
      repeated = true;
      action();
      intervalId = setInterval(action, 120);
    }, 350);
  });
  button.addEventListener('pointerup', stop);
  button.addEventListener('pointerleave', stop);
  button.addEventListener('pointercancel', stop);
  button.addEventListener('click', (event) => {
    if (repeated) {
      repeated = false;
      event.preventDefault();
      return;
    }
    action();
  });
}

bindHeldTimeButton('rewind-5-btn', () => window.rewindSimulation(5));
bindHeldTimeButton('rewind-1-btn', () => window.rewindSimulation(1));
bindHeldTimeButton('forward-1-btn', () => window.stepSimulation(1));
bindHeldTimeButton('forward-5-btn', () => window.stepSimulation(5));
bindHeldTimeButton('rewind-tick-btn', () => window.stepSimulationTick(-1));
bindHeldTimeButton('forward-tick-btn', () => window.stepSimulationTick(1));
document.getElementById('timeline-slider')?.addEventListener('input', (event) => window.seekTimeline(event.target.value));