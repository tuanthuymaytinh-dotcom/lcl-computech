/* ==================== 13b-ai-fab-drag.js ==================== */
/* Draggable floating AI FAB button handler */
(function () {
  const FAB_POS_KEY = 'lcl_ai_fab_pos_v37';
  const fab = document.getElementById('lcl-ai-fab');
  if (!fab) return;

  function applySavedPos() {
    try {
      const raw = localStorage.getItem(FAB_POS_KEY);
      if (!raw) return;
      const pos = JSON.parse(raw);
      if (typeof pos.left === 'number' && typeof pos.top === 'number') {
        const maxL = Math.max(8, window.innerWidth - fab.offsetWidth - 8);
        const maxT = Math.max(8, window.innerHeight - fab.offsetHeight - 8);
        fab.style.left = Math.min(Math.max(8, pos.left), maxL) + 'px';
        fab.style.top = Math.min(Math.max(8, pos.top), maxT) + 'px';
        fab.style.right = 'auto';
        fab.style.bottom = 'auto';
      }
    } catch (e) {}
  }

  let isDragging = false;
  let hasMoved = false;
  let startX = 0, startY = 0, origLeft = 0, origTop = 0;

  function onPointerDown(e) {
    const pt = e.touches ? e.touches[0] : e;
    if (!pt) return;
    const rect = fab.getBoundingClientRect();
    isDragging = true;
    hasMoved = false;
    startX = pt.clientX;
    startY = pt.clientY;
    origLeft = rect.left;
    origTop = rect.top;
  }

  function onPointerMove(e) {
    if (!isDragging) return;
    const pt = e.touches ? e.touches[0] : e;
    if (!pt) return;
    const dx = pt.clientX - startX;
    const dy = pt.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      hasMoved = true;
    }
    if (!hasMoved) return;
    if (e.cancelable) e.preventDefault();
    const maxL = Math.max(8, window.innerWidth - fab.offsetWidth - 8);
    const maxT = Math.max(8, window.innerHeight - fab.offsetHeight - 8);
    const nextL = Math.min(Math.max(8, origLeft + dx), maxL);
    const nextT = Math.min(Math.max(8, origTop + dy), maxT);
    fab.style.left = nextL + 'px';
    fab.style.top = nextT + 'px';
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
  }

  function onPointerUp() {
    if (!isDragging) return;
    isDragging = false;
    if (hasMoved) {
      const rect = fab.getBoundingClientRect();
      try {
        localStorage.setItem(FAB_POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch (e) {}
    } else if (window.LCLInternalAI && typeof window.LCLInternalAI.toggle === 'function') {
      window.LCLInternalAI.toggle();
    }
  }

  fab.addEventListener('mousedown', onPointerDown);
  document.addEventListener('mousemove', onPointerMove);
  document.addEventListener('mouseup', onPointerUp);

  fab.addEventListener('touchstart', onPointerDown, { passive: true });
  document.addEventListener('touchmove', onPointerMove, { passive: false });
  document.addEventListener('touchend', onPointerUp);

  window.addEventListener('resize', applySavedPos);
  setTimeout(applySavedPos, 150);
})();
