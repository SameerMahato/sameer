/**
 * Small, dependency-free interactions: floating navigation, mobile menu, scroll reveals,
 * active-section hints, magnetic buttons and a soft cursor ring.
 * Everything is optional: with scripts off or reduced motion on, the page is fully usable.
 */
const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

function setupNavbar() {
	const wrap = document.querySelector<HTMLElement>('[data-navbar]');
	const nav = wrap?.querySelector<HTMLElement>('.site-header__bar');
	const toggle = wrap?.querySelector<HTMLButtonElement>('.site-menu-toggle');
	const menu = wrap?.querySelector<HTMLElement>('.site-menu');
	if (!wrap || !nav) return;

	// The wrapper keeps the nav's space when the nav floats, so nothing jumps.
	const lockHeight = () => {
		if (!nav.classList.contains('is-stuck')) wrap.style.height = `${nav.getBoundingClientRect().height}px`;
	};
	lockHeight();
	window.addEventListener('resize', lockHeight, { passive: true });

	let open = false;
	let last = window.scrollY;
	let queued = false;

	const update = () => {
		queued = false;
		const y = window.scrollY;
		const stuck = nav.classList.contains('is-stuck');
		if (!stuck && y > 160) nav.classList.add('is-stuck');
		else if (stuck && y < 40) {
			nav.classList.remove('is-stuck', 'is-hidden');
			lockHeight();
		}
		if (nav.classList.contains('is-stuck') && !open) {
			if (y > last + 6) nav.classList.add('is-hidden');
			else if (y < last - 6) nav.classList.remove('is-hidden');
		}
		if (Math.abs(y - last) > 6) last = y;
	};
	window.addEventListener(
		'scroll',
		() => {
			if (!queued) {
				queued = true;
				requestAnimationFrame(update);
			}
		},
		{ passive: true },
	);
	update();

	if (!toggle || !menu) return;
	toggle.hidden = false;

	const focusable = () => [toggle, ...menu.querySelectorAll<HTMLElement>('a[href]')];
	const setMenu = (value: boolean) => {
		open = value;
		toggle.setAttribute('aria-expanded', String(value));
		toggle.setAttribute('aria-label', value ? 'Close menu' : 'Open menu');
		menu.toggleAttribute('inert', !value);
		menu.dataset.open = String(value);
		root.classList.toggle('menu-open', value);
		nav.classList.remove('is-hidden');
		if (value) menu.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true });
	};
	toggle.addEventListener('click', () => {
		setMenu(!open);
		if (!open) toggle.focus();
	});
	menu.addEventListener('click', (event) => {
		if ((event.target as Element).closest('a[href]')) setMenu(false);
	});
	document.addEventListener('keydown', (event) => {
		if (!open) return;
		if (event.key === 'Escape') {
			setMenu(false);
			toggle.focus();
		} else if (event.key === 'Tab') {
			const items = focusable();
			const first = items[0];
			const final = items[items.length - 1];
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				final.focus();
			} else if (!event.shiftKey && document.activeElement === final) {
				event.preventDefault();
				first.focus();
			}
		}
	});
	window.matchMedia('(min-width: 701px)').addEventListener('change', (event) => {
		if (event.matches && open) setMenu(false);
	});
}

function setupReveal() {
	const items = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
	if (!items.length) return;
	if (reduceMotion.matches || !('IntersectionObserver' in window)) {
		for (const item of items) item.classList.add('is-in');
		return;
	}
	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				// Also reveal anything already scrolled past (for example after a jump), so nothing stays hidden.
				if (!entry.isIntersecting && entry.boundingClientRect.top > 0) continue;
				entry.target.classList.add('is-in');
				observer.unobserve(entry.target);
			}
		},
		{ rootMargin: '0px 0px -8% 0px', threshold: 0.06 },
	);
	for (const item of items) {
		const delay = item.dataset.revealDelay;
		if (delay) item.style.transitionDelay = `${delay}ms`;
		observer.observe(item);
	}
}

function setupSpy() {
	const sections = [...document.querySelectorAll<HTMLElement>('[data-spy]')];
	if (!sections.length || !('IntersectionObserver' in window)) return;
	const links = [...document.querySelectorAll<HTMLElement>('[data-spy-link]')];
	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				const id = (entry.target as HTMLElement).dataset.spy;
				for (const link of links) {
					if (link.dataset.spyLink === id) link.toggleAttribute('data-active', entry.isIntersecting);
				}
			}
		},
		{ rootMargin: '-45% 0px -50% 0px' },
	);
	for (const section of sections) observer.observe(section);
}

function setupMagnetic() {
	if (!finePointer.matches || reduceMotion.matches) return;
	const targets = [...document.querySelectorAll<HTMLElement>('[data-magnetic]')];
	if (!targets.length) return;
	let queued = false;
	let x = 0;
	let y = 0;
	const apply = () => {
		queued = false;
		for (const target of targets) {
			const rect = target.getBoundingClientRect();
			const dx = x - (rect.left + rect.width / 2);
			const dy = y - (rect.top + rect.height / 2);
			if (Math.hypot(dx, dy) < rect.width * 0.75 + 36) {
				target.style.setProperty('--mx', `${(dx * 0.22).toFixed(1)}px`);
				target.style.setProperty('--my', `${(dy * 0.3).toFixed(1)}px`);
			} else {
				target.style.removeProperty('--mx');
				target.style.removeProperty('--my');
			}
		}
	};
	window.addEventListener(
		'pointermove',
		(event) => {
			x = event.clientX;
			y = event.clientY;
			if (!queued) {
				queued = true;
				requestAnimationFrame(apply);
			}
		},
		{ passive: true },
	);
}

function setupCursor() {
	if (!finePointer.matches || reduceMotion.matches) return;
	const ring = document.createElement('div');
	ring.className = 'cursor';
	ring.setAttribute('aria-hidden', 'true');
	document.body.append(ring);
	let x = -100;
	let y = -100;
	let rx = x;
	let ry = y;
	let frame = 0;
	let placed = false;
	const loop = () => {
		rx += (x - rx) * 0.2;
		ry += (y - ry) * 0.2;
		ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) translate(-50%, -50%)`;
		// Rest once the ring has caught up, instead of redrawing every frame for as long as the page is open.
		frame = Math.abs(x - rx) < 0.1 && Math.abs(y - ry) < 0.1 ? 0 : requestAnimationFrame(loop);
	};
	window.addEventListener(
		'pointermove',
		(event) => {
			x = event.clientX;
			y = event.clientY;
			if (!placed) {
				rx = x;
				ry = y;
				placed = true;
			}
			if (!frame) frame = requestAnimationFrame(loop);
			ring.classList.add('is-visible');
			const target = event.target as Element | null;
			ring.classList.toggle('is-link', !!target?.closest('a, button, summary, [role="button"]'));
			// The project gallery draws its own pointer button, so the ring steps aside there.
			ring.classList.toggle('is-text', !!target?.closest('input, textarea, select, [data-gallery]'));
		},
		{ passive: true },
	);
	document.documentElement.addEventListener('pointerleave', () => ring.classList.remove('is-visible'));
}

setupNavbar();
setupReveal();
setupSpy();
setupMagnetic();
setupCursor();
(window as unknown as { __experience?: boolean }).__experience = true;
