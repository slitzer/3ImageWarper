(() => {
  'use strict';

  const THREE = window.THREE;

  const DOM = {
    viewport: document.querySelector('#viewport'),
    canvas: document.querySelector('#warpCanvas'),
    emptyState: document.querySelector('#emptyState'),
    imageInput: document.querySelector('#imageInput'),
    bgInput: document.querySelector('#bgInput'),
    imageInfo: document.querySelector('#imageInfo'),
    bgInfo: document.querySelector('#bgInfo'),
    statusText: document.querySelector('#statusText'),
    resetWarp: document.querySelector('#resetWarp'),
    centerImage: document.querySelector('#centerImage'),
    resetTransform: document.querySelector('#resetTransform'),
    exportPng: document.querySelector('#exportPng'),
    fitBackground: document.querySelector('#fitBackground'),
    centerBackground: document.querySelector('#centerBackground'),
    clearBackground: document.querySelector('#clearBackground'),
    addPointMode: document.querySelector('#addPointMode'),
    removePoint: document.querySelector('#removePoint'),
    clearPoints: document.querySelector('#clearPoints'),
    pointInfo: document.querySelector('#pointInfo'),
    stretchX: document.querySelector('#stretchX'),
    stretchY: document.querySelector('#stretchY'),
    rotate: document.querySelector('#rotate'),
    zoom: document.querySelector('#zoom'),
    brightness: document.querySelector('#brightness'),
    bgOpacity: document.querySelector('#bgOpacity'),
    bgScale: document.querySelector('#bgScale'),
    stretchXValue: document.querySelector('#stretchXValue'),
    stretchYValue: document.querySelector('#stretchYValue'),
    rotateValue: document.querySelector('#rotateValue'),
    zoomValue: document.querySelector('#zoomValue'),
    brightnessValue: document.querySelector('#brightnessValue'),
    bgOpacityValue: document.querySelector('#bgOpacityValue'),
    bgScaleValue: document.querySelector('#bgScaleValue'),
    showGrid: document.querySelector('#showGrid'),
    showOutline: document.querySelector('#showOutline'),
    showHandles: document.querySelector('#showHandles'),
    showBackground: document.querySelector('#showBackground')
  };

  if (!THREE) {
    DOM.statusText.textContent = 'Three.js did not load. Check internet access, or run through the included local server instructions.';
    DOM.emptyState.innerHTML = '<strong>Three.js failed to load</strong><span>Check internet access, then refresh.</span>';
    return;
  }

  const renderer = new THREE.WebGLRenderer({
    canvas: DOM.canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, -100, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);

  const backgroundGroup = new THREE.Group();
  scene.add(backgroundGroup);

  const group = new THREE.Group();
  scene.add(group);

  const state = {
    imageLoaded: false,
    backgroundLoaded: false,
    imageName: 'warped-image',
    imageWidth: 0,
    imageHeight: 0,
    baseWidth: 2.8,
    baseHeight: 1.8,
    segmentsX: 36,
    segmentsY: 36,
    corners: [], // TL, TR, BR, BL in local group space
    dragging: null,
    dragStartLocal: new THREE.Vector3(),
    dragStartWorld: new THREE.Vector3(),
    dragStartGroupPosition: new THREE.Vector3(),
    lockAxis: null,
    hoverHandle: null,
    viewSize: 4,
    previewZoom: 1,
    addPointMode: false,
    manualPoints: [],
    nextPointId: 1,
    selectedPointId: null,
    pointFalloff: 0.14,
    bgWidth: 0,
    bgHeight: 0,
    bgBaseWidth: 0,
    bgBaseHeight: 0
  };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const workPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const worldPlane = new THREE.Plane();
  const tempVec = new THREE.Vector3();
  const tempVec2 = new THREE.Vector3();

  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    toneMapped: false,
    color: 0xffffff
  });
  const geometry = createGridGeometry(state.segmentsX, state.segmentsY);
  const imageMesh = new THREE.Mesh(geometry, material);
  imageMesh.visible = false;
  group.add(imageMesh);

  const backgroundMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    toneMapped: false,
    opacity: Number(DOM.bgOpacity.value) / 100,
    color: 0xffffff
  });
  const backgroundMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backgroundMaterial);
  backgroundMesh.position.z = -0.02;
  backgroundMesh.visible = false;
  backgroundGroup.add(backgroundMesh);

  const gridGroup = new THREE.Group();
  const outlineGroup = new THREE.Group();
  const handleGroup = new THREE.Group();
  const manualPointGroup = new THREE.Group();
  group.add(gridGroup, outlineGroup, handleGroup, manualPointGroup);
  gridGroup.visible = false;
  outlineGroup.visible = false;
  handleGroup.visible = false;
  manualPointGroup.visible = false;

  const gridMaterial = new THREE.LineBasicMaterial({
    color: 0x76d7ff,
    transparent: true,
    opacity: 0.24
  });
  const outlineMaterial = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9
  });
  const handleMaterial = new THREE.MeshBasicMaterial({ color: 0xffcf4a });
  const handleHoverMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const manualPointMaterial = new THREE.MeshBasicMaterial({ color: 0x76d7ff });
  const manualPointSelectedMaterial = new THREE.MeshBasicMaterial({ color: 0xff6f91 });
  const handleGeometry = new THREE.CircleGeometry(0.055, 32);
  const pointGeometry = new THREE.CircleGeometry(0.045, 24);

  const cornerHandles = ['TL', 'TR', 'BR', 'BL'].map((name, index) => {
    const mesh = new THREE.Mesh(handleGeometry, handleMaterial.clone());
    mesh.name = name;
    mesh.userData.cornerIndex = index;
    mesh.userData.kind = 'corner';
    handleGroup.add(mesh);
    return mesh;
  });

  let gridLines = [];
  let outlineLine = null;

  resetCorners();
  updateGeometryAndGuides();
  resizeRenderer();
  render();
  updateOutputLabels();
  DOM.statusText.textContent = 'Ready. Upload or drop a JPG/PNG image.';
  updatePointInfo();
  syncAddPointButton();

  DOM.imageInput.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    loadImageFile(file, false);
    event.target.value = '';
  });

  DOM.bgInput.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    loadImageFile(file, true);
    event.target.value = '';
  });

  DOM.viewport.addEventListener('dragover', (event) => {
    event.preventDefault();
    DOM.statusText.textContent = 'Release to load the image.';
  });

  DOM.viewport.addEventListener('dragleave', () => {
    DOM.statusText.textContent = state.imageLoaded ? 'Drag corners, points, or the image body.' : 'Drop an image in, then drag the corners.';
  });

  DOM.viewport.addEventListener('drop', (event) => {
    event.preventDefault();
    const files = Array.from(event.dataTransfer.files || []);
    const file = files.find((item) => item.type.startsWith('image/') || /\.(png|jpe?g)$/i.test(item.name));
    if (file) {
      if (!state.imageLoaded) {
        loadImageFile(file, false);
      } else {
        loadImageFile(file, true);
      }
    } else {
      DOM.statusText.textContent = 'That file does not look like a JPG or PNG.';
    }
  });

  DOM.resetWarp.addEventListener('click', () => {
    resetCorners();
    updateGeometryAndGuides();
    render();
  });

  DOM.centerImage.addEventListener('click', () => {
    group.position.set(0, 0, 0);
    render();
  });

  DOM.resetTransform.addEventListener('click', () => {
    DOM.stretchX.value = 100;
    DOM.stretchY.value = 100;
    DOM.rotate.value = 0;
    DOM.zoom.value = 100;
    DOM.brightness.value = 100;
    group.scale.set(1, 1, 1);
    group.rotation.set(0, 0, 0);
    state.previewZoom = 1;
    applyMaterialControls();
    updateOutputLabels();
    resizeRenderer();
    render();
  });

  DOM.fitBackground.addEventListener('click', () => {
    if (!state.backgroundLoaded) return;
    fitBackgroundToView();
    applyBackgroundControls();
    render();
  });

  DOM.centerBackground.addEventListener('click', () => {
    backgroundGroup.position.set(0, 0, 0);
    render();
  });

  DOM.clearBackground.addEventListener('click', () => { clearBackground(); render(); });

  DOM.exportPng.addEventListener('click', exportPng);

  DOM.addPointMode.addEventListener('click', () => {
    state.addPointMode = !state.addPointMode;
    syncAddPointButton();
    DOM.statusText.textContent = state.addPointMode
      ? 'Add point mode: click on the image to place a manual warp point.'
      : 'Add point mode off.';
  });

  DOM.removePoint.addEventListener('click', () => {
    removeSelectedManualPoint();
    render();
  });

  DOM.clearPoints.addEventListener('click', () => {
    clearManualPoints();
    updateGeometryAndGuides();
    render();
  });

  [DOM.stretchX, DOM.stretchY, DOM.rotate, DOM.zoom].forEach((control) => {
    control.addEventListener('input', () => {
      applyTransformControls();
      render();
    });
  });

  DOM.brightness.addEventListener('input', () => {
    applyMaterialControls();
    updateOutputLabels();
    render();
  });

  [DOM.bgOpacity, DOM.bgScale].forEach((control) => {
    control.addEventListener('input', () => {
      applyBackgroundControls();
      updateOutputLabels();
      render();
    });
  });

  DOM.showGrid.addEventListener('change', () => { gridGroup.visible = state.imageLoaded && DOM.showGrid.checked; render(); });
  DOM.showOutline.addEventListener('change', () => { outlineGroup.visible = state.imageLoaded && DOM.showOutline.checked; render(); });
  DOM.showHandles.addEventListener('change', () => {
    handleGroup.visible = state.imageLoaded && DOM.showHandles.checked;
    manualPointGroup.visible = state.imageLoaded && DOM.showHandles.checked;
    render();
  });
  DOM.showBackground.addEventListener('change', () => {
    backgroundMesh.visible = state.backgroundLoaded && DOM.showBackground.checked;
    render();
  });

  DOM.canvas.addEventListener('pointerdown', onPointerDown);
  DOM.canvas.addEventListener('pointermove', onPointerMove);
  DOM.canvas.addEventListener('pointerup', onPointerUp);
  DOM.canvas.addEventListener('pointercancel', onPointerUp);
  DOM.canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('resize', () => { resizeRenderer(); render(); });

  function createGridGeometry(cols, rows) {
    const vertices = [];
    const uvs = [];
    const indices = [];

    for (let y = 0; y <= rows; y += 1) {
      const v = y / rows;
      for (let x = 0; x <= cols; x += 1) {
        const u = x / cols;
        vertices.push(0, 0, 0);
        uvs.push(u, 1 - v);
      }
    }

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const a = y * (cols + 1) + x;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const bufferGeometry = new THREE.BufferGeometry();
    bufferGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    bufferGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    bufferGeometry.setIndex(indices);
    return bufferGeometry;
  }

  function resetCorners() {
    const w = state.baseWidth / 2;
    const h = state.baseHeight / 2;
    state.corners = [
      new THREE.Vector3(-w, h, 0),
      new THREE.Vector3(w, h, 0),
      new THREE.Vector3(w, -h, 0),
      new THREE.Vector3(-w, -h, 0)
    ];
  }

  function clearManualPoints() {
    state.manualPoints.forEach((point) => {
      manualPointGroup.remove(point.mesh);
    });
    state.manualPoints = [];
    state.selectedPointId = null;
    updatePointInfo();
  }

  function removeSelectedManualPoint() {
    if (state.selectedPointId == null) {
      DOM.statusText.textContent = 'No manual point selected.';
      return;
    }
    const index = state.manualPoints.findIndex((point) => point.id === state.selectedPointId);
    if (index === -1) return;
    const [point] = state.manualPoints.splice(index, 1);
    manualPointGroup.remove(point.mesh);
    state.selectedPointId = null;
    updatePointInfo();
    updateGeometryAndGuides();
    DOM.statusText.textContent = 'Selected manual point removed.';
  }

  function createManualPoint(u, v) {
    const mesh = new THREE.Mesh(pointGeometry, manualPointMaterial.clone());
    const point = {
      id: state.nextPointId++,
      u,
      v,
      offset: new THREE.Vector2(0, 0),
      mesh
    };
    mesh.userData.kind = 'manual';
    mesh.userData.pointId = point.id;
    manualPointGroup.add(mesh);
    state.manualPoints.push(point);
    state.selectedPointId = point.id;
    updatePointInfo();
    updateGeometryAndGuides();
    DOM.statusText.textContent = 'Manual point added. Drag it to locally warp the image.';
  }

  function updatePointInfo() {
    DOM.pointInfo.textContent = `${state.manualPoints.length} manual point${state.manualPoints.length === 1 ? '' : 's'}`;
  }

  function syncAddPointButton() {
    DOM.addPointMode.classList.toggle('active', state.addPointMode);
    DOM.canvas.classList.toggle('add-point', state.addPointMode);
  }

  function getManualPointBase(point) {
    return bilerp(state.corners[0], state.corners[1], state.corners[2], state.corners[3], point.u, point.v);
  }

  function getManualPointPosition(point) {
    return getManualPointBase(point).add(new THREE.Vector3(point.offset.x, point.offset.y, 0));
  }

  function updateGeometryAndGuides() {
    const positions = geometry.getAttribute('position');
    let i = 0;
    for (let y = 0; y <= state.segmentsY; y += 1) {
      const v = y / state.segmentsY;
      for (let x = 0; x <= state.segmentsX; x += 1) {
        const u = x / state.segmentsX;
        const p = bilerp(state.corners[0], state.corners[1], state.corners[2], state.corners[3], u, v);
        const manualOffset = sampleManualOffset(u, v);
        positions.setXYZ(i, p.x + manualOffset.x, p.y + manualOffset.y, 0);
        i += 1;
      }
    }
    positions.needsUpdate = true;
    geometry.computeBoundingSphere();

    updateGridLines();
    updateOutline();
    updateHandles();
    updateManualPointMeshes();
  }

  function sampleManualOffset(u, v) {
    let dx = 0;
    let dy = 0;
    for (const point of state.manualPoints) {
      const du = u - point.u;
      const dv = v - point.v;
      const d2 = du * du + dv * dv;
      const sigma = state.pointFalloff;
      const weight = Math.exp(-d2 / (2 * sigma * sigma));
      if (weight < 0.0005) continue;
      dx += point.offset.x * weight;
      dy += point.offset.y * weight;
    }
    return new THREE.Vector2(dx, dy);
  }

  function bilerp(tl, tr, br, bl, u, v) {
    const top = tempVec.copy(tl).lerp(tr, u);
    const bottom = tempVec2.copy(bl).lerp(br, u);
    return top.lerp(bottom, v).clone();
  }

  function updateGridLines() {
    gridLines.forEach((line) => {
      gridGroup.remove(line);
      if (line.geometry) line.geometry.dispose();
    });
    gridLines = [];

    const makeLine = (points) => {
      const lineGeom = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(lineGeom, gridMaterial);
      gridGroup.add(line);
      gridLines.push(line);
    };

    for (let x = 0; x <= state.segmentsX; x += 4) {
      const u = x / state.segmentsX;
      const points = [];
      for (let y = 0; y <= state.segmentsY; y += 2) {
        const v = y / state.segmentsY;
        const p = bilerp(state.corners[0], state.corners[1], state.corners[2], state.corners[3], u, v);
        const o = sampleManualOffset(u, v);
        points.push(new THREE.Vector3(p.x + o.x, p.y + o.y, 0));
      }
      makeLine(points);
    }

    for (let y = 0; y <= state.segmentsY; y += 4) {
      const v = y / state.segmentsY;
      const points = [];
      for (let x = 0; x <= state.segmentsX; x += 2) {
        const u = x / state.segmentsX;
        const p = bilerp(state.corners[0], state.corners[1], state.corners[2], state.corners[3], u, v);
        const o = sampleManualOffset(u, v);
        points.push(new THREE.Vector3(p.x + o.x, p.y + o.y, 0));
      }
      makeLine(points);
    }
  }

  function updateOutline() {
    if (outlineLine) {
      outlineGroup.remove(outlineLine);
      if (outlineLine.geometry) outlineLine.geometry.dispose();
    }
    const points = [
      state.corners[0].clone(),
      state.corners[1].clone(),
      state.corners[2].clone(),
      state.corners[3].clone(),
      state.corners[0].clone()
    ];
    outlineLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), outlineMaterial);
    outlineGroup.add(outlineLine);
  }

  function updateHandles() {
    cornerHandles.forEach((handle, index) => {
      handle.position.copy(state.corners[index]);
      const hover = state.hoverHandle === handle;
      handle.material = hover ? handleHoverMaterial : handleMaterial;
      handle.scale.setScalar(hover ? 1.25 : 1);
    });
  }

  function updateManualPointMeshes() {
    for (const point of state.manualPoints) {
      point.mesh.position.copy(getManualPointPosition(point));
      const selected = state.selectedPointId === point.id;
      const hover = state.hoverHandle === point.mesh;
      point.mesh.material = selected ? manualPointSelectedMaterial : manualPointMaterial;
      point.mesh.scale.setScalar(hover ? 1.35 : selected ? 1.2 : 1);
    }
  }

  function loadImageFile(file, isBackground) {
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g)$/i.test(file.name)) {
      DOM.statusText.textContent = 'Please choose a JPG or PNG image.';
      return;
    }

    DOM.statusText.textContent = `Loading ${file.name}...`;

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      try {
        const texture = new THREE.Texture(image);
        if ('colorSpace' in texture && THREE.SRGBColorSpace) {
          texture.colorSpace = THREE.SRGBColorSpace;
        } else if (THREE.sRGBEncoding) {
          texture.encoding = THREE.sRGBEncoding;
        }
        texture.needsUpdate = true;

        if (isBackground) {
          if (backgroundMaterial.map) backgroundMaterial.map.dispose();
          backgroundMaterial.map = texture;
          backgroundMaterial.needsUpdate = true;
          state.backgroundLoaded = true;
          state.bgWidth = image.naturalWidth || image.width;
          state.bgHeight = image.naturalHeight || image.height;
          fitBackgroundToView();
          applyBackgroundControls();
          backgroundMesh.visible = DOM.showBackground.checked;
          DOM.bgInfo.textContent = `${file.name} • ${state.bgWidth} × ${state.bgHeight} • preview only`;
          DOM.statusText.textContent = 'Background/reference image loaded. It will not be included in export.';
          render();
          return;
        }

        state.imageLoaded = true;
        state.imageName = file.name.replace(/\.[^.]+$/, '') || 'warped-image';
        state.imageWidth = image.naturalWidth || image.width;
        state.imageHeight = image.naturalHeight || image.height;

        const aspect = state.imageWidth / state.imageHeight;
        if (aspect >= 1) {
          state.baseWidth = 2.8;
          state.baseHeight = 2.8 / aspect;
        } else {
          state.baseHeight = 2.8;
          state.baseWidth = 2.8 * aspect;
        }

        if (material.map) material.map.dispose();
        material.map = texture;
        material.needsUpdate = true;

        resetCorners();
        clearManualPoints();
        group.position.set(0, 0, 0);
        imageMesh.visible = true;
        gridGroup.visible = DOM.showGrid.checked;
        outlineGroup.visible = DOM.showOutline.checked;
        handleGroup.visible = DOM.showHandles.checked;
        manualPointGroup.visible = DOM.showHandles.checked;
        updateGeometryAndGuides();
        applyMaterialControls();

        DOM.emptyState.classList.add('hidden');
        DOM.imageInfo.textContent = `${file.name} • ${state.imageWidth} × ${state.imageHeight}`;
        DOM.statusText.textContent = 'Image loaded. Drag corners, points, or the image body.';
        resizeRenderer();
        render();
      } catch (error) {
        console.error(error);
        DOM.statusText.textContent = `Could not load image: ${error.message}`;
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      DOM.statusText.textContent = 'Could not read that image. Try a standard JPG or PNG.';
    };

    image.src = objectUrl;
  }

  function clearBackground() {
    if (backgroundMaterial.map) {
      backgroundMaterial.map.dispose();
      backgroundMaterial.map = null;
    }
    backgroundMaterial.needsUpdate = true;
    state.backgroundLoaded = false;
    state.bgWidth = 0;
    state.bgHeight = 0;
    state.bgBaseWidth = 0;
    state.bgBaseHeight = 0;
    backgroundMesh.visible = false;
    backgroundGroup.position.set(0, 0, 0);
    backgroundGroup.scale.set(1, 1, 1);
    DOM.bgInfo.textContent = 'Not loaded • preview only • not exported';
    DOM.statusText.textContent = 'Background cleared.';
  }

  function applyTransformControls() {
    const sx = Number(DOM.stretchX.value) / 100;
    const sy = Number(DOM.stretchY.value) / 100;
    const rz = THREE.MathUtils.degToRad(Number(DOM.rotate.value));
    state.previewZoom = Number(DOM.zoom.value) / 100;

    group.scale.set(sx, sy, 1);
    group.rotation.z = rz;
    updateOutputLabels();
    resizeRenderer(false, false);
  }

  function applyMaterialControls() {
    const brightness = Number(DOM.brightness.value) / 100;
    material.color.setRGB(brightness, brightness, brightness);
    material.needsUpdate = true;
  }

  function applyBackgroundControls() {
    const opacity = Number(DOM.bgOpacity.value) / 100;
    const scale = Number(DOM.bgScale.value) / 100;
    backgroundMaterial.opacity = opacity;
    backgroundMesh.scale.set(state.bgBaseWidth * scale, state.bgBaseHeight * scale, 1);
    backgroundMesh.visible = state.backgroundLoaded && DOM.showBackground.checked;
  }

  function fitBackgroundToView() {
    if (!state.backgroundLoaded || !state.bgWidth || !state.bgHeight) return;
    const rect = DOM.viewport.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const worldAspect = width / height;
    const view = state.viewSize / state.previewZoom;
    const worldWidth = view * worldAspect;
    const worldHeight = view;
    const imageAspect = state.bgWidth / state.bgHeight;
    let fitWidth;
    let fitHeight;
    const pad = 0.94;
    if (imageAspect > worldAspect) {
      fitWidth = worldWidth * pad;
      fitHeight = fitWidth / imageAspect;
    } else {
      fitHeight = worldHeight * pad;
      fitWidth = fitHeight * imageAspect;
    }
    state.bgBaseWidth = fitWidth;
    state.bgBaseHeight = fitHeight;
    backgroundMesh.scale.set(state.bgBaseWidth, state.bgBaseHeight, 1);
    backgroundGroup.position.set(0, 0, 0);
  }

  function updateOutputLabels() {
    DOM.stretchXValue.textContent = `${DOM.stretchX.value}%`;
    DOM.stretchYValue.textContent = `${DOM.stretchY.value}%`;
    DOM.rotateValue.textContent = `${DOM.rotate.value}°`;
    DOM.zoomValue.textContent = `${DOM.zoom.value}%`;
    DOM.brightnessValue.textContent = `${DOM.brightness.value}%`;
    DOM.bgOpacityValue.textContent = `${DOM.bgOpacity.value}%`;
    DOM.bgScaleValue.textContent = `${DOM.bgScale.value}%`;
  }

  function resizeRenderer(updateCanvasSize = true, refitBackground = updateCanvasSize) {
    const rect = DOM.viewport.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));

    if (updateCanvasSize) renderer.setSize(width, height, false);

    const aspect = width / height;
    const view = state.viewSize / state.previewZoom;
    camera.left = -view * aspect / 2;
    camera.right = view * aspect / 2;
    camera.top = view / 2;
    camera.bottom = -view / 2;
    camera.updateProjectionMatrix();

    if (state.backgroundLoaded && refitBackground) {
      fitBackgroundToView();
      applyBackgroundControls();
    }
  }

  function getPointerNdc(event) {
    const rect = DOM.canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    return pointer;
  }

  function raycastInteractiveHandles(event) {
    getPointerNdc(event);
    raycaster.setFromCamera(pointer, camera);
    const objects = [...cornerHandles, ...state.manualPoints.map((point) => point.mesh)];
    return raycaster.intersectObjects(objects, false);
  }

  function raycastImage(event) {
    getPointerNdc(event);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(imageMesh, false);
  }

  function localPlanePointFromEvent(event) {
    getPointerNdc(event);
    raycaster.setFromCamera(pointer, camera);
    worldPlane.copy(workPlane).applyMatrix4(group.matrixWorld);
    const worldPoint = new THREE.Vector3();
    raycaster.ray.intersectPlane(worldPlane, worldPoint);
    return group.worldToLocal(worldPoint);
  }

  function worldPointFromEvent(event) {
    getPointerNdc(event);
    raycaster.setFromCamera(pointer, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const worldPoint = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, worldPoint);
    return worldPoint;
  }

  function onPointerDown(event) {
    if (!state.imageLoaded) return;
    DOM.canvas.setPointerCapture(event.pointerId);
    DOM.canvas.classList.add('dragging');

    const imageHit = raycastImage(event)[0];

    if (state.addPointMode && imageHit) {
      const u = imageHit.uv.x;
      const v = 1 - imageHit.uv.y;
      createManualPoint(u, v);
      state.addPointMode = false;
      syncAddPointButton();
      render();
      DOM.canvas.classList.remove('dragging');
      if (DOM.canvas.hasPointerCapture && DOM.canvas.hasPointerCapture(event.pointerId)) DOM.canvas.releasePointerCapture(event.pointerId);
      return;
    }

    const handleHit = raycastInteractiveHandles(event)[0];
    if (handleHit && DOM.showHandles.checked) {
      if (handleHit.object.userData.kind === 'corner') {
        const index = handleHit.object.userData.cornerIndex;
        state.dragging = { type: 'corner', index };
        state.dragStartLocal.copy(state.corners[index]);
        state.lockAxis = null;
        DOM.statusText.textContent = `Dragging ${handleHit.object.name} corner.`;
        return;
      }
      if (handleHit.object.userData.kind === 'manual') {
        const pointId = handleHit.object.userData.pointId;
        const point = state.manualPoints.find((entry) => entry.id === pointId);
        if (!point) return;
        state.selectedPointId = pointId;
        state.dragging = { type: 'manual', pointId };
        state.dragStartLocal.copy(getManualPointPosition(point));
        state.lockAxis = null;
        updateManualPointMeshes();
        render();
        DOM.statusText.textContent = 'Dragging manual warp point.';
        return;
      }
    }

    if (imageHit) {
      state.dragging = { type: 'move' };
      state.dragStartWorld.copy(worldPointFromEvent(event));
      state.dragStartGroupPosition.copy(group.position);
      DOM.statusText.textContent = 'Moving image.';
    }
  }

  function onPointerMove(event) {
    if (!state.imageLoaded) return;

    if (!state.dragging) {
      const hit = raycastInteractiveHandles(event)[0];
      const nextHover = hit && DOM.showHandles.checked ? hit.object : null;
      if (nextHover !== state.hoverHandle) {
        state.hoverHandle = nextHover;
        DOM.canvas.classList.toggle('handle-hover', !!nextHover);
        updateHandles();
        updateManualPointMeshes();
        render();
      }
      return;
    }

    if (state.dragging.type === 'corner') {
      const localPoint = localPlanePointFromEvent(event);
      if (event.shiftKey) {
        if (!state.lockAxis) {
          const deltaX = Math.abs(localPoint.x - state.dragStartLocal.x);
          const deltaY = Math.abs(localPoint.y - state.dragStartLocal.y);
          state.lockAxis = deltaX > deltaY ? 'x' : 'y';
        }
        if (state.lockAxis === 'x') localPoint.y = state.dragStartLocal.y;
        if (state.lockAxis === 'y') localPoint.x = state.dragStartLocal.x;
      } else {
        state.lockAxis = null;
      }
      state.corners[state.dragging.index].copy(localPoint);
      updateGeometryAndGuides();
      render();
    }

    if (state.dragging.type === 'manual') {
      const point = state.manualPoints.find((entry) => entry.id === state.dragging.pointId);
      if (!point) return;
      const localPoint = localPlanePointFromEvent(event);
      const basePoint = getManualPointBase(point);
      if (event.shiftKey) {
        if (!state.lockAxis) {
          const deltaX = Math.abs(localPoint.x - state.dragStartLocal.x);
          const deltaY = Math.abs(localPoint.y - state.dragStartLocal.y);
          state.lockAxis = deltaX > deltaY ? 'x' : 'y';
        }
        if (state.lockAxis === 'x') localPoint.y = state.dragStartLocal.y;
        if (state.lockAxis === 'y') localPoint.x = state.dragStartLocal.x;
      } else {
        state.lockAxis = null;
      }
      point.offset.set(localPoint.x - basePoint.x, localPoint.y - basePoint.y);
      updateGeometryAndGuides();
      render();
    }

    if (state.dragging.type === 'move') {
      const nextWorld = worldPointFromEvent(event);
      const delta = nextWorld.sub(state.dragStartWorld);
      group.position.copy(state.dragStartGroupPosition).add(delta);
      render();
    }
  }

  function onPointerUp(event) {
    if (DOM.canvas.hasPointerCapture && DOM.canvas.hasPointerCapture(event.pointerId)) DOM.canvas.releasePointerCapture(event.pointerId);
    DOM.canvas.classList.remove('dragging');
    if (state.dragging) DOM.statusText.textContent = 'Drag corners, points, or the image body.';
    state.dragging = null;
    state.lockAxis = null;
  }

  function onWheel(event) {
    event.preventDefault();
    const next = THREE.MathUtils.clamp(Number(DOM.zoom.value) + (event.deltaY < 0 ? 8 : -8), 50, 250);
    DOM.zoom.value = String(next);
    applyTransformControls();
    render();
  }

  function render() {
    renderer.render(scene, camera);
  }

  function exportPng() {
    if (!state.imageLoaded) {
      DOM.statusText.textContent = 'Upload an image before exporting.';
      return;
    }

    const oldGrid = gridGroup.visible;
    const oldOutline = outlineGroup.visible;
    const oldHandles = handleGroup.visible;
    const oldManual = manualPointGroup.visible;
    const oldBackground = backgroundMesh.visible;

    state.hoverHandle = null;
    gridGroup.visible = false;
    outlineGroup.visible = false;
    handleGroup.visible = false;
    manualPointGroup.visible = false;
    backgroundMesh.visible = false;
    updateHandles();
    updateManualPointMeshes();
    render();

    const dataUrl = renderer.domElement.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${state.imageName}-warped.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    gridGroup.visible = oldGrid;
    outlineGroup.visible = oldOutline;
    handleGroup.visible = oldHandles;
    manualPointGroup.visible = oldManual;
    backgroundMesh.visible = oldBackground;
    updateHandles();
    updateManualPointMeshes();
    render();
    DOM.statusText.textContent = 'Exported clean PNG.';
  }
})();
