// trayUI.js - Unified Input Controls Matching Inspector Modal

let lastObjectCounts = {};

function renderObjectListPanel(objects = {}) {
  const container = document.getElementById('object-list-content');
  if (!container) return;

  const particles = Array.isArray(objects.particles) ? objects.particles : [];
  const boxes     = Array.isArray(objects.boxes)     ? objects.boxes     : [];
  const pulleys   = Array.isArray(objects.pulleys)   ? objects.pulleys   : [];
  const springs   = Array.isArray(objects.springs)   ? objects.springs   : [];
  const strings   = Array.isArray(objects.strings)   ? objects.strings   : [];

  const currentCountsKey = `${particles.length}-${boxes.length}-${pulleys.length}-${springs.length}-${strings.length}`;
  const needsFullRebuild = lastObjectCounts.key !== currentCountsKey;

  if (needsFullRebuild) {
    lastObjectCounts.key = currentCountsKey;
    rebuildTrayDOM(container, particles, boxes, pulleys, springs, strings);
  } else {
    syncTrayValuesInPlace(container, particles, boxes, pulleys, springs, strings);
  }
}

function rebuildTrayDOM(container, particles, boxes, pulleys, springs, strings) {
  container.innerHTML = '';

  // 1. Particles
  particles.forEach((p, index) => {
    if (p.friction === undefined) p.friction = 0.3;
    if (p.restitution === undefined) p.restitution = 0.5; // Default bounciness
    if (p.collides === undefined) p.collides = true;

    const card = createCard(`Particle #${index + 1}`, 'particle', p, [
      { label: 'Mass (kg)', prop: 'mass', step: 0.1, min: 0.1 },
      { label: 'Radius (m)', prop: 'radius', step: 0.05, min: 0.05 },
      { label: 'Friction', prop: 'friction', step: 0.05, min: 0, max: 1 },
      { label: 'Bounciness', prop: 'restitution', step: 0.05, min: 0, max: 1 },
      { label: 'Pos X (m)', prop: 'pos.x', step: 0.1 },
      { label: 'Pos Y (m)', prop: 'pos.y', step: 0.1 }
    ], () => removeAndRefresh(particles, p), true, true, `particle-${index}`);
    container.appendChild(card);
  });

  // 2. Boxes
  boxes.forEach((b, index) => {
    if (b.friction === undefined) b.friction = 0.3;
    if (b.restitution === undefined) b.restitution = 0.5; // Default bounciness
    if (b.collides === undefined) b.collides = true;

    const card = createCard(`Box #${index + 1}`, 'box', b, [
      { label: 'Mass (kg)', prop: 'mass', step: 0.1, min: 0.1 },
      { label: 'Width (m)', prop: 'width', step: 0.1, min: 0.1 },
      { label: 'Height (m)', prop: 'height', step: 0.1, min: 0.1 },
      { label: 'Friction', prop: 'friction', step: 0.05, min: 0, max: 1 },
      { label: 'Bounciness', prop: 'restitution', step: 0.05, min: 0, max: 1 },
      { label: 'Pos X (m)', prop: 'pos.x', step: 0.1 },
      { label: 'Pos Y (m)', prop: 'pos.y', step: 0.1 }
    ], () => removeAndRefresh(boxes, b), true, true, `box-${index}`);
    container.appendChild(card);
  });

  // 3. Pulleys
  pulleys.forEach((pul, index) => {
    const card = createCard(`Pulley #${index + 1}`, 'pulley', pul, [
      { label: 'Radius (m)', prop: 'radius', step: 0.05, min: 0.05 },
      { label: 'Pos X (m)', prop: 'pos.x', step: 0.1 },
      { label: 'Pos Y (m)', prop: 'pos.y', step: 0.1 }
    ], () => removeAndRefresh(pulleys, pul), false, false, `pulley-${index}`);
    container.appendChild(card);
  });

  // 4. Springs
  springs.forEach((sp, index) => {
    const card = createCard(`Spring #${index + 1}`, 'spring', sp, [
      { label: 'Stiffness (k)', prop: 'k', step: 5, min: 1 },
      { label: 'Damping', prop: 'damping', step: 0.1, min: 0 },
      { label: 'Rest Len (m)', prop: 'restLength', step: 0.1, min: 0.05 }
    ], () => removeAndRefresh(springs, sp), false, false, `spring-${index}`);
    container.appendChild(card);
  });

  // 5. Strings
  strings.forEach((str, index) => {
    const card = createCard(`String #${index + 1}`, 'string', str, [
      { label: 'Length (m)', prop: 'length', step: 0.1, min: 0.05 }
    ], () => removeAndRefresh(strings, str), false, false, `string-${index}`);
    container.appendChild(card);
  });
}

function removeAndRefresh(list, item) {
  const idx = list.indexOf(item);
  if (idx !== -1) list.splice(idx, 1);
  lastObjectCounts.key = '';
  if (typeof updateTrayUI === 'function') updateTrayUI();
}

function syncTrayValuesInPlace(container, particles, boxes, pulleys, springs, strings) {
  const syncGroup = (list, prefix) => {
    list.forEach((item, index) => {
      const card = container.querySelector(`[data-card-id="${prefix}-${index}"]`);
      if (!card) return;

      // Sync Checkboxes
      const collideCheck = card.querySelector('input[data-toggle="collides"]');
      if (collideCheck && document.activeElement !== collideCheck) {
        collideCheck.checked = item.collides !== false;
      }

      const anchorCheck = card.querySelector('input[data-toggle="isAnchored"]');
      if (anchorCheck && document.activeElement !== anchorCheck) {
        anchorCheck.checked = !!item.isAnchored;
      }

      // Sync Inputs
      const inputs = card.querySelectorAll('input.inline-input');
      inputs.forEach(input => {
        if (document.activeElement === input) return;

        const prop = input.dataset.prop;
        const val = getNestedProperty(item, prop);
        if (typeof val === 'number' && !isNaN(val)) {
          const formatted = val.toFixed(2);
          if (input.value !== formatted) {
            input.value = formatted;
          }
        }
      });
    });
  };

  syncGroup(particles, 'particle');
  syncGroup(boxes, 'box');
  syncGroup(pulleys, 'pulley');
  syncGroup(springs, 'spring');
  syncGroup(strings, 'string');
}

function createCard(title, type, item, fields, onDelete = null, canAnchor = false, canCollideToggle = false, cardId = '') {
  const card = document.createElement('div');
  card.className = `object-card ${type}`;
  if (cardId) card.dataset.cardId = cardId;

  const header = document.createElement('div');
  header.className = 'object-card-header';
  
  const titleSpan = document.createElement('span');
  titleSpan.textContent = title;
  header.appendChild(titleSpan);

  const actionsDiv = document.createElement('div');
  actionsDiv.style.cssText = 'margin-left:auto; display:flex; align-items:center; gap:6px;';

  // Open Inspector Modal on header click
  header.style.cursor = 'pointer';
  header.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT' || e.target.closest('label')) return;
    if (typeof window.openInspectorForObject === 'function') {
      window.openInspectorForObject(item, type);
    }
  });

  if (onDelete) {
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'tray-delete-btn';
    deleteBtn.innerHTML = '✕';
    deleteBtn.title = 'Delete Object';
    deleteBtn.style.cssText = 'background:#e74c3c; border:none; color:#fff; padding:2px 6px; border-radius:4px; cursor:pointer; font-size:11px; font-weight:bold;';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete();
    });
    actionsDiv.appendChild(deleteBtn);
  }

  header.appendChild(actionsDiv);
  card.appendChild(header);

  // Checkboxes section
  if (canCollideToggle || canAnchor) {
    const toggleRow = document.createElement('div');
    toggleRow.style.cssText = 'display:flex; justify-content:space-between; margin-bottom:8px; font-size:12px; color:#ccc;';

    if (canCollideToggle) {
      const label = document.createElement('label');
      label.style.cssText = 'display:flex; align-items:center; gap:4px; cursor:pointer;';
      label.innerHTML = `<input type="checkbox" data-toggle="collides" ${item.collides !== false ? 'checked' : ''} style="accent-color:#00adb5;"> Collisions`;
      
      const cb = label.querySelector('input');
      cb.addEventListener('change', (e) => {
        item.collides = e.target.checked;
      });
      toggleRow.appendChild(label);
    }

    if (canAnchor) {
      const label = document.createElement('label');
      label.style.cssText = 'display:flex; align-items:center; gap:4px; cursor:pointer;';
      label.innerHTML = `<input type="checkbox" data-toggle="isAnchored" ${item.isAnchored ? 'checked' : ''} style="accent-color:#e74c3c;"> Anchor Pin`;
      
      const cb = label.querySelector('input');
      cb.addEventListener('change', (e) => {
        item.isAnchored = e.target.checked;
        if (item.isAnchored && item.vel) {
          item.vel.x = 0;
          item.vel.y = 0;
        }
      });
      toggleRow.appendChild(label);
    }

    card.appendChild(toggleRow);
  }

  // Numeric fields
  fields.forEach(f => {
    const propDiv = document.createElement('div');
    propDiv.className = 'object-prop';
    
    const rawVal = getNestedProperty(item, f.prop);
    const val = (typeof rawVal === 'number' && !isNaN(rawVal)) ? rawVal : 0;

    propDiv.innerHTML = `
      <span>${f.label}:</span>
      <input type="number" class="inline-input" data-prop="${f.prop}" step="${f.step || 0.1}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} value="${val.toFixed(2)}">
    `;

    const input = propDiv.querySelector('input');
    const handleUpdate = () => {
      const parsed = parseFloat(input.value);
      if (!isNaN(parsed)) {
        let clamped = parsed;
        if (f.min !== undefined) clamped = Math.max(f.min, clamped);
        if (f.max !== undefined) clamped = Math.min(f.max, clamped);
        setNestedProperty(item, f.prop, clamped);
      }
    };

    input.addEventListener('input', handleUpdate);
    input.addEventListener('change', handleUpdate);

    card.appendChild(propDiv);
  });

  return card;
}

function getNestedProperty(obj, path) {
  if (!obj) return 0;
  if (path.includes('.')) {
    const parts = path.split('.');
    let curr = obj;
    for (const p of parts) { 
      curr = curr?.[p]; 
      if (curr === undefined) return 0;
    }
    return curr;
  }
  return obj[path] !== undefined ? obj[path] : 0;
}

function setNestedProperty(obj, path, value) {
  if (!obj) return;
  if (path.includes('.')) {
    const parts = path.split('.');
    let curr = obj;
    for (let i = 0; i < parts.length - 1; i++) { 
      if (!curr[parts[i]]) curr[parts[i]] = {};
      curr = curr[parts[i]]; 
    }
    if (curr) curr[parts[parts.length - 1]] = value;
  } else {
    obj[path] = value;
  }
}