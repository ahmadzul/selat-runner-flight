// Keyboard + mouse. Mouse position steers (bank/pitch toward the pointer),
// keys override while held; discrete keys fire callbacks for menu actions.
export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, active: false };
  const input = { pitch: 0, roll: 0, throttleDelta: 0, brake: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    hooks.onKey(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / r.width;
    mouse.y = (e.clientY - r.top) / r.height;
    mouse.active = true;
    hooks.onHover(mouse.x, mouse.y);
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    hooks.onClick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  });

  return {
    poll() {
      let roll = 0, pitch = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (keys.has('ArrowUp')) pitch += 1;    // pull back = climb, like a stick
      if (keys.has('ArrowDown')) pitch -= 1;
      if (roll === 0 && pitch === 0 && mouse.active) {
        roll = Math.max(-1, Math.min(1, (mouse.x - 0.5) * 2.6));
        pitch = Math.max(-1, Math.min(1, (0.5 - mouse.y) * 2.2));
        if (Math.abs(roll) < 0.07) roll = 0;
        if (Math.abs(pitch) < 0.07) pitch = 0;
      }
      input.roll = roll; input.pitch = pitch;
      input.throttleDelta = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      input.brake = keys.has('Space');
      return input;
    },
  };
}
