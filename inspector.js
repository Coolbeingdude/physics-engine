// inspector.js

let currentInspectedObject = null;

function setupInspectorUI() {
  document.getElementById('inspector-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('inspector-save-btn')?.addEventListener('click', () => {
    if (!currentInspectedObject) return;
    const { type, item } = currentInspectedObject;
    const getVal = (id) => parseFloat(document.getElementById(id)?.value);

    if (type === 'particle' || type === 'box' || type === 'pulley') {
      if (type !== 'pulley' && !isNaN(getVal('prop-mass'))) item.mass = Math.max(0.1, getVal('prop-mass'));
      if (!isNaN(getVal('prop-posx'))) item.pos.x = getVal('prop-posx');
      if (!isNaN(getVal('prop-posy'))) item.pos.y = getVal('prop-posy');
      
      if ((type === 'particle' || type === 'pulley') && !isNaN(getVal('prop-radius'))) {
        item.radius = Math.max(0.05, getVal('prop-radius'));
      }
      if (type === 'box') {
        if (!isNaN(getVal('prop-width'))) item.width = Math.max(0.1, getVal('prop-width'));
        if (!isNaN(getVal('prop-height'))) item.height = Math.max(0.1, getVal('prop-height'));
      }

      const frictionVal = getVal('prop-friction');
      if (!isNaN(frictionVal)) item.friction = Math.max(0, Math.min(1, frictionVal));

      const restitutionVal = getVal('prop-restitution');
      if (!isNaN(restitutionVal)) item.restitution = Math.max(0, Math.min(1, restitutionVal));

      if (type === 'particle' || type === 'box') {
        const isAnchored = document.getElementById('prop-anchored')?.checked;
        if (isAnchored !== undefined) {
          item.isAnchored = isAnchored;
          if (item.isAnchored && item.vel) item.vel.x = item.vel.y = 0;
        }
      }

      const collidesActive = document.getElementById('prop-collides')?.checked;
      if (collidesActive !== undefined) item.collides = collidesActive;

    } else if (type === 'spring') {
      if (!isNaN(getVal('prop-k'))) item.k = Math.max(1, getVal('prop-k'));
      if (!isNaN(getVal('prop-damping'))) item.damping = Math.max(0, getVal('prop-damping'));
      if (!isNaN(getVal('prop-restlen'))) item.restLength = Math.max(0.05, getVal('prop-restlen'));
    } else if (type === 'string') {
      if (!isNaN(getVal('prop-length'))) item.length = Math.max(0.05, getVal('prop-length'));
    } else if (type === 'ground') {
      if (!isNaN(getVal('prop-ground-y'))) item.y = getVal('prop-ground-y');
      if (!isNaN(getVal('prop-restitution'))) item.restitution = Math.max(0, getVal('prop-restitution'));
      if (!isNaN(getVal('prop-friction'))) item.friction = Math.max(0, getVal('prop-friction'));
      if (!isNaN(getVal('prop-rolling'))) item.rollingFriction = Math.max(0, getVal('prop-rolling'));
    }

    closeModal();
    if (typeof updateTrayUI === 'function') updateTrayUI();
  });
}

function closeModal() {
  const modal = document.getElementById('inspector-modal');
  if (modal) modal.style.display = 'none';
  currentInspectedObject = null;
}

function openInspectorForObject(obj, type) {
  currentInspectedObject = { type, item: obj };
  const modal = document.getElementById('inspector-modal');
  const title = document.getElementById('inspector-title');
  const fields = document.getElementById('inspector-fields');
  if (!modal || !fields) return;

  modal.style.display = 'block';
  if (title) title.textContent = `Edit ${type.charAt(0).toUpperCase() + type.slice(1)}`;

  const inputStyle = `width:100%; padding:6px; background:#111; color:#fff; border:1px solid #555; border-radius:4px; font-size:13px;`;
  const makeField = (lbl, id, val, step = 0.1, min = '') => `
    <label style="display:flex; flex-direction:column; gap:4px; font-size:12px;">${lbl}
      <input type="number" id="${id}" step="${step}" ${min !== '' ? `min="${min}"` : ''} value="${typeof val === 'number' && !isNaN(val) ? val.toFixed(2) : '0.00'}" style="${inputStyle}">
    </label>`;

  let html = '';
  const objFriction = obj.friction !== undefined ? obj.friction : 0.3;
  const objRestitution = obj.restitution !== undefined ? obj.restitution : 0.5;

  if (type === 'particle' || type === 'box') {
    html += makeField('Mass (kg):', 'prop-mass', obj.mass, 0.1, 0.1);
    if (type === 'particle') html += makeField('Radius (m):', 'prop-radius', obj.radius, 0.05, 0.05);
    if (type === 'box') html += makeField('Width (m):', 'prop-width', obj.width, 0.1, 0.1) + makeField('Height (m):', 'prop-height', obj.height, 0.1, 0.1);
    html += makeField('Pos X (m):', 'prop-posx', obj.pos?.x) + makeField('Pos Y (m):', 'prop-posy', obj.pos?.y);
    html += makeField('Friction (0-1):', 'prop-friction', objFriction, 0.05, 0);
    html += makeField('Bounciness (0-1):', 'prop-restitution', objRestitution, 0.05, 0);
    
    html += `<label style="display:flex; align-items:center; gap:8px; margin-top:6px; cursor:pointer;" onclick="event.stopPropagation();">
        <input type="checkbox" id="prop-anchored" ${obj.isAnchored ? 'checked' : ''} style="accent-color:#e74c3c; width:16px; height:16px;">
        <span style="color:#e74c3c; font-weight:bold;">📌 Anchor Pin</span>
      </label>`;

    const isColliding = obj.collides !== false;
    html += `<label style="display:flex; align-items:center; gap:8px; margin-top:4px; cursor:pointer;" onclick="event.stopPropagation();">
        <input type="checkbox" id="prop-collides" ${isColliding ? 'checked' : ''} style="accent-color:#00adb5; width:16px; height:16px;">
        <span style="color:#00adb5; font-weight:bold;">⚙️ Enable Collisions</span>
      </label>`;

  } else if (type === 'pulley') {
    html += makeField('Pos X (m):', 'prop-posx', obj.pos?.x) + makeField('Pos Y (m):', 'prop-posy', obj.pos?.y) + makeField('Radius (m):', 'prop-radius', obj.radius, 0.05, 0.05);
    html += makeField('Friction (0-1):', 'prop-friction', objFriction, 0.05, 0);
    
    const isColliding = obj.collides !== false;
    html += `<label style="display:flex; align-items:center; gap:8px; margin-top:6px; cursor:pointer;" onclick="event.stopPropagation();">
        <input type="checkbox" id="prop-collides" ${isColliding ? 'checked' : ''} style="accent-color:#00adb5; width:16px; height:16px;">
        <span style="color:#00adb5; font-weight:bold;">⚙️ Enable Collisions</span>
      </label>`;

  } else if (type === 'spring') {
    html += makeField('Stiffness (k):', 'prop-k', obj.k, 5, 1) + makeField('Damping:', 'prop-damping', obj.damping ?? 0.5, 0.1, 0) + makeField('Rest Length (m):', 'prop-restlen', obj.restLength, 0.1, 0.05);
  } else if (type === 'string') {
    html += makeField('Length (m):', 'prop-length', obj.length, 0.1, 0.05);
  } else if (type === 'ground') {
    html += makeField('Height Y (m):', 'prop-ground-y', obj.y, 0.1);
    html += makeField('Bounciness:', 'prop-restitution', obj.restitution, 0.05, 0);
    html += makeField('Sliding Friction:', 'prop-friction', obj.friction, 0.05, 0);
    html += makeField('Rolling Friction:', 'prop-rolling', obj.rollingFriction, 0.05, 0);
  }

  fields.innerHTML = html;
}