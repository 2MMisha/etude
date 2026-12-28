// Phones: while the on-screen keyboard is open, <html> has the class "kb" and
//   --vvh  the height still visible above the keyboard,
//   --vvt  how far iOS has pushed the page up under the screen's top edge,
//   --kb   how much of the page's bottom the keyboard covers.
// The rules that use them (no bottom bar, windows and messages above the
// keyboard) are at the end of global.css. Android also shrinks the page itself
// (interactive-widget=resizes-content in the viewport tag); iOS only tells
// visualViewport, so both are read from there.
const NO_KEYBOARD = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'range', 'date', 'time', 'datetime-local', 'month', 'week', 'hidden']);
const typing = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !el.readOnly && !NO_KEYBOARD.has(el.type));

function watchKeyboard() {
  const vv = window.visualViewport;
  if (!vv || !matchMedia('(pointer: coarse)').matches) return;
  const root = document.documentElement;
  let width = 0;
  let tallest = 0; // the visible height with no keyboard, at this width (a turned phone starts over)
  let open = false;

  /** The field being typed in stays in sight; the browser does it by itself only sometimes (never inside a window on iOS). */
  const reveal = () => {
    const el = document.activeElement;
    if (!open || !typing(el)) return;
    const r = el.getBoundingClientRect();
    // A student picker opens its list below the field: the field goes to the top (scroll-margin in global.css).
    if (el.closest('.picker')) el.scrollIntoView({ block: 'start' });
    else if (r.top < vv.offsetTop + 60 || r.bottom > vv.offsetTop + vv.height - 60) el.scrollIntoView({ block: 'center' });
  };
  const update = () => {
    if (innerWidth !== width) { width = innerWidth; tallest = 0; }
    tallest = Math.max(tallest, vv.height);
    const was = open;
    // 120 px: more than a browser's own bars take, less than any keyboard. A pinch-zoomed page is not a keyboard.
    open = vv.scale < 1.1 && typing(document.activeElement) && tallest - vv.height > 120;
    root.classList.toggle('kb', open);
    root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    root.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
    root.style.setProperty('--kb', open ? `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px` : '0px');
    if (open && !was) requestAnimationFrame(reveal);
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  document.addEventListener('focusin', () => { update(); requestAnimationFrame(reveal); });
  document.addEventListener('focusout', () => requestAnimationFrame(update));
  update();
}

watchKeyboard(); // importing this file is enough
