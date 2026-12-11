const openers = new WeakMap<HTMLDialogElement, HTMLElement | null>();
let locked: { y: number; paddingRight: string } | null = null;

function lockPageScroll() {
  if (locked) return;
  const body = document.body;
  const gap = window.innerWidth - document.documentElement.clientWidth;
  locked = { y: window.scrollY, paddingRight: body.style.paddingRight };
  document.documentElement.classList.add('detail-modal-open');
  if (gap > 0) body.style.paddingRight = `${gap}px`;
}

function unlockPageScroll() {
  if (!locked) return;
  const { y, paddingRight } = locked;
  locked = null;
  document.documentElement.classList.remove('detail-modal-open');
  document.body.style.paddingRight = paddingRight;
  window.scrollTo({ top: y, left: 0, behavior: 'instant' });
}

export function openDetailModal(dialog: HTMLDialogElement, opener?: HTMLElement | null) {
  if (dialog.open) return;
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  openers.set(dialog, opener ?? active);
  lockPageScroll();
  dialog.showModal();
  const body = dialog.querySelector<HTMLElement>('[data-detail-modal-body]');
  if (body) {
    body.scrollTop = 0;
    const syncFade = () => dialog.classList.toggle('has-more', body.scrollHeight - body.scrollTop - body.clientHeight > 8);
    body.addEventListener('scroll', syncFade, { passive: true });
    dialog.addEventListener('close', () => {
      body.removeEventListener('scroll', syncFade);
      dialog.classList.remove('has-more');
    }, { once: true });
    requestAnimationFrame(syncFade);
  }
  dialog.addEventListener('close', () => {
    unlockPageScroll();
    const trigger = openers.get(dialog);
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    openers.delete(dialog);
  }, { once: true });
}

export function closeDetailModal(dialog: HTMLDialogElement) {
  if (dialog.open) dialog.close();
}

function dialogFor(id: string | undefined) {
  if (!id) return null;
  const element = document.getElementById(id);
  return element instanceof HTMLDialogElement ? element : null;
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const trigger = event.target.closest<HTMLElement>('[data-modal-open]');
  if (trigger) {
    const dialog = dialogFor(trigger.dataset.modalOpen);
    if (!dialog) return;
    event.preventDefault();
    openDetailModal(dialog, trigger);
    return;
  }
  // A click on the dimmed backdrop targets the dialog element itself.
  const backdrop = event.target.closest<HTMLDialogElement>('dialog.detail-modal');
  if (backdrop && event.target === backdrop) backdrop.close();
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const open = [...document.querySelectorAll<HTMLDialogElement>('dialog.detail-modal[open]')].at(-1);
  open?.close();
});
