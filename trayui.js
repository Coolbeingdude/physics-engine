// trayUI.js

/**
 * SIDE TRAY UI RENDERER (Updated with Dynamic Friction Controls & Live Position Sync)
 */

function renderObjectListPanel(objects = {}) {
  const container = document.getElementById('object-list-content');
  if (!container) return;

  // Preserve active input focus/cursor if the user is currently typing inside the tray
  const activeElement = document.activeElement;
  let activeProp = null;
  let activeCardId = null;

  if (activeElement && activeElement.classList.contains('inline-input')) {
    activeProp = activeElement.dataset.prop;
    const cardNode = activeElement.closest('.object-card');
    if (cardNode) {
      activeCardId = cardNode.dataset.cardId;
    }
  }

  container.innerHTML = '';

  // Extract arrays safely with default fallbacks
  const particles = Array.isArray(objects.particles) ? objects.particles : [];
  const boxes     = Array.isArray(objects.boxes)     ? objects.boxes     : [];
  const pulleys   = Array.isArray(objects.pulleys)   ? objects.pulleys   : [];
  const springs   = Array.isArray(objects.springs)   ? objects.springs   : [];
  const strings   = Array.isArray(objects.strings)   ? objects.strings   : [];

  // 1. Particles
  particles
    .filter(p => p && typeof p.mass === 'number' && p.mass > 0 && p.radius !== undefined)
    .forEach((p, index) => {
      if (p.friction === undefined) p.friction = 0.3; // Default fallback
      const cardId = `particle-${index}`;
      const card = createCard(`Particle #${index + 1}`, 'particle', p, [
        { label: 'Mass (kg)', prop: 'mass', step: 0.1, min: 0.1 },
        { label: 'Radius (m)', prop: 'radius', step: 0.05, min: 0.05 },
        { label: 'Friction', prop: 'friction', step: 0.05, min: 0, max: 1 },
        { label: 'Pos X (m)', prop: 'pos.x', step: 0.1 },
        { label: 'Pos Y (m)', prop: 'pos.y', step: 0.1 }
      ], null, () => {
        const idx = particles.indexOf(p);
        if (idx !== -1) particles.splice(idx, 1);
        updateTrayUI();
      }, true, cardId); // Enable Anchor Toggle & Card ID
      container.appendChild(card);
    });

  // 2. Boxes
  boxes
    .filter(b => b && typeof b.width === 'number' && typeof b.height === 'number')
    .forEach((b, index) => {
      if (b.friction === undefined) b.friction = 0.3; // Default fallback
      const cardId = `box-${index}`;
      const card = createCard(`Box #${index + 1}`, 'box', b, [
        { label: 'Mass (kg)', prop: 'mass', step: 0.1, min: 0.1 },
        { label: 'Width (m)', prop: 'width', step: 0.1, min: 0.1 },
        { label: 'Height (m)', prop: 'height', step: 0.1, min: 0.1 },
        { label: 'Friction', prop: 'friction', step: 0.05, min: 0, max: 1 },
        { label: 'Pos X (m)', prop: 'pos.x', step: 0.1 },
        { label: 'Pos Y (m)', prop: 'pos.y', step: 0.1 }
      ], null, () => {
        const idx = boxes.indexOf(b);
        if (idx !== -1) boxes.splice(idx, 1);
        updateTrayUI();
      }, true, cardId); // Enable Anchor Toggle & Card ID
      container.appendChild(card);
    });

  // 3. Pulleys
  pulleys
    .filter(p => p && p.pos !== undefined)
    .forEach((pul, index) => {
      const cardId = `pulley-${index}`;
      const card = createCard(`Pulley #${index + 1}`, 'pulley', pul, [
        { label: 'Radius (m)', prop: 'radius', step: 0.05, min: 0.05 },
        { label: 'Pos X (m)', prop: 'pos.x', step: 0.1 },
        { label: 'Pos Y (m)', prop: 'pos.y', step: 0.1 }
      ], null, () => {
        const idx = pulleys.indexOf(pul);
        if (idx !== -1) pulleys.splice(idx, 1);
        updateTrayUI();
      }, false, cardId);
      container.appendChild(card);
    });

  // 4. Springs
  springs
    .filter(s => s && s.k !== undefined)
    .forEach((sp, index) => {
      const cardId = `spring-${index}`;
      const card = createCard(`Spring #${index + 1}`, 'spring', sp, [
        { label: 'Stiffness (k)', prop: 'k', step: 5, min: 1 },
        { label: 'Damping', prop: 'damping', step: 0.1, min: 0 },
        { label: 'Rest Len (m)', prop: 'restLength', step: 0.1, min: 0.05 }
      ], null, () => {
        const idx = springs.indexOf(sp);
        if (idx !== -1) springs.splice(idx, 1);
        updateTrayUI();
      }, false, cardId);
      container.appendChild(card);
    });

  // 5. Strings
  strings
    .filter(s => s && s.length !== undefined)
    .forEach((str, index) => {
      const cardId = `string-${index}`;
      const card = createCard(`String #${index + 1}`, 'string', str, [
        { label: 'Length (m)', prop: 'length', step: 0.1, min: 0.05 }
      ], null, () => {
        const idx = strings.indexOf(str);
        if (idx !== -1) strings.splice(idx, 1);
        updateTrayUI();
      }, false, cardId);
      container.appendChild(card);
    });

  // Restore focus if the user was typing in an input field before the re-render
  if (activeCardId && activeProp) {
    const targetCard = container.querySelector(`[data-card-id="${activeCardId}"]`);
    if (targetCard) {
      const targetInput = targetCard.querySelector(`input[data-prop="${activeProp}"]`);
      if (targetInput) {
        targetInput.focus();
        // Keep cursor position at the end of input text
        targetInput.setSelectionRange(targetInput.value.length, targetInput.value.length);
      }
    }
  }
}

function createCard(title, type, item, fields, extraConfig = null, onDelete = null, canAnchor = false, cardId = '') {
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

  // --- ANCHOR TOGGLE BUTTON ---
  if (canAnchor) {
    const anchorBtn = document.createElement('button');
    anchorBtn.className = 'tray-anchor-btn';
    
    const isAnchored = !!item.isAnchored;
    anchorBtn.innerHTML = isAnchored ? '📌 Anchored' : '📌 Anchor';
    anchorBtn.style.cssText = `
      border: none;
      color: #fff;
      padding: 2px 6px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 11px;
      font-weight: bold;
      background: ${isAnchored ? '#e74c3c' : '#34495e'};
    `;

    anchorBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.isAnchored = !item.isAnchored;

      if (item.isAnchored && item.vel) {
        item.vel.x = 0;
        item.vel.y = 0;
      }

      anchorBtn.innerHTML = item.isAnchored ? '📌 Anchored' : '📌 Anchor';
      anchorBtn.style.background = item.isAnchored ? '#e74c3c' : '#34495e';
    });

    actionsDiv.appendChild(anchorBtn);
  }

  // --- DELETE BUTTON ---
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

  if (extraConfig && extraConfig.typeOptions) {
    const select = document.createElement('select');
    select.className = 'inline-input';
    select.style.marginLeft = 'auto';
    select.style.padding = '2px 4px';
    select.style.fontSize = '11px';
    
    extraConfig.typeOptions.forEach(opt => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      if (opt.value === extraConfig.currentType) option.selected = true;
      select.appendChild(option);
    });

    select.addEventListener('change', (e) => {
      extraConfig.onTypeChange(e.target.value);
    });
    header.appendChild(select);
  }

  card.appendChild(header);

  fields.forEach(f => {
    const propDiv = document.createElement('div');
    propDiv.className = 'object-prop';
    
    const rawVal = getNestedProperty(item, f.prop);
    const val = (typeof rawVal === 'number' && !isNaN(rawVal)) ? rawVal : 0;

    propDiv.innerHTML = `
      <span>${f.label}:</span>
      <input type="number" class="inline-input" data-prop="${f.prop}" step="${f.step || 0.1}" ${f.min !== undefined ? `min="${f.min}` : ''}" ${f.max !== undefined ? `max="${f.max}"` : ''} value="${val.toFixed(2)}">
    `;

    const input = propDiv.querySelector('input');
    
    // Track changes dynamically as user types or uses arrows
    input.addEventListener('input', () => {
      const parsed = parseFloat(input.value);
      if (!isNaN(parsed)) {
        let clamped = parsed;
        if (f.min !== undefined) clamped = Math.max(f.min, clamped);
        if (f.max !== undefined) clamped = Math.min(f.max, clamped);
        setNestedProperty(item, f.prop, clamped);
      }
    });

    input.addEventListener('change', () => {
      const parsed = parseFloat(input.value);
      if (!isNaN(parsed)) {
        let clamped = parsed;
        if (f.min !== undefined) clamped = Math.max(f.min, clamped);
        if (f.max !== undefined) clamped = Math.min(f.max, clamped);
        setNestedProperty(item, f.prop, clamped);
      }
    });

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