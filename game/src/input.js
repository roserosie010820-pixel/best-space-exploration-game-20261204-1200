// input.js — 键盘 + 鼠标输入，聚成一帧的输入对象。
// 扫描是“按下瞬间”才触发的边沿事件，这里把它记成 scanPressed，由主循环每帧消费一次。

export function createInput(canvas) {
  const keys = new Set();
  let scanPressed = false;
  let clickScan = false;
  let startPressed = false;
  let restartPressed = false;

  function keyOf(e) {
    return e.code;
  }

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(keyOf(e));
    if (e.code === 'Space') scanPressed = true;
    if (e.code === 'Enter') startPressed = true;
    if (e.code === 'KeyR') restartPressed = true;
  }

  function onKeyUp(e) {
    keys.delete(keyOf(e));
  }

  function onMouseDown(e) {
    e.preventDefault();
    clickScan = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);

  // 读一帧输入；scan 只在按下的那一帧为真。
  function read() {
    const input = {
      left: keys.has('ArrowLeft') || keys.has('KeyA'),
      right: keys.has('ArrowRight') || keys.has('KeyD'),
      thrust: keys.has('ArrowUp') || keys.has('KeyW'),
      scan: scanPressed || clickScan,
      start: startPressed || keys.has('Enter'),
      restart: restartPressed || keys.has('KeyR'),
      anyKey: keys.size > 0,
    };
    scanPressed = false;
    clickScan = false;
    startPressed = false;
    restartPressed = false;
    return input;
  }

  function detach() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('mousedown', onMouseDown);
  }

  return { read, detach, keys };
}
