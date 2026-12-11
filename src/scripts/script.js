// Súbor: src/scripts/script.js
// Ultra-ľahké jadro webu (~7 KB): okamžité ovládanie hlavičky, menu, hodín, galérie a Lightboxu.
// Desktopová choreografia (Lenis + GSAP ScrollTrigger) sa načíta dynamicky iba na počítači s myšou.

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const luxuryHooks = {
    hasLenis: () => false,
    lock: () => {},
    scrollTo: () => false,
    refresh: () => {},
    hidePill: () => {},
};
let refreshMobileLayout = () => {};

function lockScroll(locked) {
    document.body.classList.toggle('no-scroll', locked);
    luxuryHooks.lock(locked);
}

function scrollToTarget(target) {
    if (luxuryHooks.scrollTo(target)) return;
    const isNumber = typeof target === 'number';
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (isNumber) window.scrollTo({ top: target, behavior });
    else target.scrollIntoView({ behavior });
}

document.addEventListener('click', (e) => {
    if (!luxuryHooks.hasLenis() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = e.target.closest && e.target.closest('a[href*="#"]');
    if (!link || link.target === '_blank') return;
    const url = new URL(link.href, location.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    const section = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!section) return;
    e.preventDefault();
    if (document.body.classList.contains('no-scroll')) lockScroll(false);
    scrollToTarget(section);
    history.replaceState(history.state, '', url.hash);
});

/* ------------------------------------------------------------------
   Odhaľovanie fotografií cez IntersectionObserver (nulová záťaž počas scrollu)
------------------------------------------------------------------ */
function revealElement(el, delayMs = 0) {
    if (delayMs > 0) el.style.setProperty('--reveal-delay', `${delayMs}ms`);
    el.classList.add('is-revealed');
    setTimeout(() => {
        el.classList.add('reveal-done');
        el.style.removeProperty('--reveal-delay');
    }, delayMs + 1350);
}

function initReveal() {
    window.__revealInit = true;
    if (!document.documentElement.classList.contains('reveal-ready')) return;

    const pending = new Set(document.querySelectorAll('[data-reveal]:not(.is-revealed)'));
    if (!pending.size) return;

    let ticking = false;
    const check = () => {
        ticking = false;
        const vh = window.innerHeight;
        let visibleInFrame = 0;
        pending.forEach((el) => {
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) return;
            if (rect.top < vh * 0.94 && rect.bottom > 0) {
                pending.delete(el);
                const stagger = (visibleInFrame++ % 4) * 60;
                revealElement(el, stagger);
            }
        });
        if (!pending.size) {
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
        }
    };

    const schedule = () => {
        if (ticking || !pending.size) return;
        ticking = true;
        requestAnimationFrame(check);
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    check();
}

/* ------------------------------------------------------------------
   Hlavička (so stavovou poistkou bez zbytočných DOM zápisov) a úvodné video
------------------------------------------------------------------ */
function initHeader() {
    const header = document.getElementById('site-header');
    if (!header || header.classList.contains('is-static-solid')) return;
    let scrolledState = null;
    const update = () => {
        const next = window.scrollY > 40;
        if (next === scrolledState) return;
        scrolledState = next;
        header.classList.toggle('is-scrolled', next);
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
}

function initHeroVideo() {
    const video = document.getElementById('hero-video');
    if (!video) return;
    if (prefersReducedMotion()) {
        video.removeAttribute('autoplay');
        video.pause();
    }
}

/* ------------------------------------------------------------------
   Mobilné menu s plným zachytením klávesového fokusu (Focus Trap)
------------------------------------------------------------------ */
function initMenu() {
    const toggle = document.getElementById('menu-toggle');
    const nav = document.getElementById('site-nav');
    if (!toggle || !nav) return;

    const setOpen = (open) => {
        document.body.classList.toggle('menu-open', open);
        lockScroll(open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Zavrieť menu' : 'Otvoriť menu');
        toggle.querySelector('.menu-toggle-label').textContent = open ? 'Zavrieť' : 'Menu';
    };

    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setOpen(false)));

    document.addEventListener('keydown', (e) => {
        if (!document.body.classList.contains('menu-open')) return;
        if (e.key === 'Escape') {
            setOpen(false);
            toggle.focus();
            return;
        }
        if (e.key === 'Tab') {
            const focusables = [
                toggle,
                ...Array.from(nav.querySelectorAll('a[href]')).filter((el) => el.getClientRects().length > 0),
            ];
            if (!focusables.length) return;
            const pos = focusables.indexOf(document.activeElement);
            if (e.shiftKey && pos <= 0) {
                e.preventDefault();
                focusables[focusables.length - 1].focus();
            } else if (!e.shiftKey && pos === focusables.length - 1) {
                e.preventDefault();
                focusables[0].focus();
            }
        }
    });

    window.matchMedia('(min-width: 1041px)').addEventListener('change', (e) => {
        if (e.matches) setOpen(false);
    });
}

/* ------------------------------------------------------------------
   „Teraz otvorené / zatvorené“ podľa času v Bratislave a sviatkov SR
------------------------------------------------------------------ */
const DAY_PHRASE = ['v nedeľu', 'v pondelok', 'v utorok', 'v stredu', 'vo štvrtok', 'v piatok', 'v sobotu'];

function bratislavaNow() {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Bratislava',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hourCycle: 'h23',
    }).formatToParts(new Date());
    const get = (type) => Number(parts.find((p) => p.type === type).value);
    const date = new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
    return { date, minutes: get('hour') * 60 + get('minute') };
}

function easterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return Date.UTC(year, month - 1, day);
}

function isHoliday(date) {
    const md = `${date.getUTCDate()}.${date.getUTCMonth() + 1}`;
    const fixed = ['1.1', '6.1', '1.5', '8.5', '5.7', '29.8', '1.9', '15.9', '1.11', '17.11', '24.12', '25.12', '26.12'];
    if (fixed.includes(md)) return true;
    const easter = easterSunday(date.getUTCFullYear());
    const day = 86400000;
    return date.getTime() === easter - 2 * day || date.getTime() === easter + day;
}

const toMinutes = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
};
const prettyTime = (t) => t.replace(/^0/, '');

function hoursFor(hours, weekday) {
    const row = hours.find((h) => h.days.includes(weekday));
    return row && row.open && row.close ? row : null;
}

function nextOpeningText(hours, nowDate, nowMin) {
    const dayMs = 86400000;
    for (let offset = 0; offset <= 7; offset++) {
        const d = new Date(nowDate.getTime() + offset * dayMs);
        if (isHoliday(d)) continue;
        const slot = hoursFor(hours, d.getUTCDay());
        if (!slot) continue;
        if (offset === 0 && nowMin >= toMinutes(slot.open)) continue;
        const when = offset === 0 ? 'dnes' : offset === 1 ? 'zajtra' : DAY_PHRASE[d.getUTCDay()];
        return `otvárame ${when} o ${prettyTime(slot.open)}`;
    }
    return null;
}

function computeStatus(hours) {
    const { date, minutes } = bratislavaNow();
    const weekday = date.getUTCDay();
    const holiday = isHoliday(date);
    const today = holiday ? null : hoursFor(hours, weekday);

    if (today) {
        const openAt = toMinutes(today.open);
        const closeAt = toMinutes(today.close);
        if (minutes >= openAt && minutes < closeAt) {
            return { open: true, weekday, text: `Dnes otvorené do ${prettyTime(today.close)}` };
        }
    }

    const next = nextOpeningText(hours, date, minutes);
    const prefix = holiday ? 'Dnes je sviatok' : 'Teraz zatvorené';
    return { open: false, weekday, text: next ? `${prefix} · ${next}` : prefix };
}

function initOpenStatus() {
    const badges = document.querySelectorAll('[data-open-status]');
    if (!badges.length) return;
    const hours = JSON.parse(badges[0].dataset.hours);

    const render = () => {
        const status = computeStatus(hours);
        badges.forEach((el) => {
            el.textContent = status.text;
            el.classList.toggle('is-open', status.open);
            el.hidden = false;
        });

        document.querySelectorAll('.hours tr[data-days]').forEach((row) => {
            const days = row.dataset.days.split(',').map(Number);
            const isToday = days.includes(status.weekday);
            row.classList.toggle('is-today', isToday);
            const th = row.querySelector('th');
            const existing = th?.querySelector('.today-tag');
            if (isToday && th && !existing) {
                const tag = document.createElement('span');
                tag.className = 'today-tag';
                tag.textContent = 'Dnes';
                th.appendChild(tag);
            } else if (!isToday && existing) {
                existing.remove();
            }
        });
    };

    render();
    setInterval(render, 60000);
}

/* ------------------------------------------------------------------
   Galéria: Filtrovanie s GPU CSS indikátorom, dávky fotiek, posuvník, Lightbox
------------------------------------------------------------------ */
function initGallery() {
    const gallery = document.getElementById('gallery');
    if (!gallery) return;
    const items = Array.from(gallery.querySelectorAll('.gallery-item'));
    const filterBtns = Array.from(document.querySelectorAll('.filter-btn'));
    const filtersWrap = document.querySelector('.gallery-filters');
    const filterIndicator = filtersWrap?.querySelector('.filter-indicator');
    const moreWrap = document.getElementById('gallery-more-wrap');
    const moreBtn = document.getElementById('gallery-more');
    const lessBtn = document.getElementById('gallery-less');
    const maxBatch = Number(gallery.dataset.maxBatch || 0);

    let shownBatch = 0;
    let activeFilter = 'all';
    let activeBtn = filterBtns.find((b) => b.classList.contains('is-active')) || filterBtns[0] || null;

    // Plynulo kĺzavý indikátor filtrov galérie cez čistú GPU CSS transformáciu (0 KB JS knižníc na mobile)
    const moveIndicator = (btn, instant = false) => {
        if (!filtersWrap || !filterIndicator || !btn) return;
        filtersWrap.classList.add('has-indicator');
        if (instant || prefersReducedMotion()) {
            filterIndicator.classList.remove('is-animated');
        } else {
            filterIndicator.classList.add('is-animated');
        }
        filterIndicator.style.width = `${btn.offsetWidth}px`;
        filterIndicator.style.height = `${btn.offsetHeight}px`;
        filterIndicator.style.transform = `translate3d(${btn.offsetLeft}px, ${btn.offsetTop}px, 0)`;
        filterIndicator.style.opacity = '1';
    };

    if (filtersWrap && filterIndicator) {
        const fineHover = window.matchMedia('(hover: hover) and (pointer: fine)');
        filterBtns.forEach((btn) => {
            btn.addEventListener('pointerenter', () => {
                if (fineHover.matches) moveIndicator(btn);
            });
        });
        filtersWrap.addEventListener('pointerleave', () => {
            if (fineHover.matches && activeBtn) moveIndicator(activeBtn);
        });
        moveIndicator(activeBtn, true);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => moveIndicator(activeBtn, true));
        }
    }

    gallery.classList.add('is-js-stagger');

    const updateStagger = () => {
        const visible = items.filter((el) => el.getClientRects().length > 0);
        items.forEach((el) => el.classList.remove('is-stagger', 'is-stagger-2'));
        visible.forEach((el, idx) => {
            if (idx % 4 === 1 || idx % 4 === 3) el.classList.add('is-stagger');
            if (idx % 2 === 1) el.classList.add('is-stagger-2');
        });
    };

    let thumbTick = false;
    const updateThumb = () => {
        if (thumbTick) return;
        thumbTick = true;
        requestAnimationFrame(() => {
            thumbTick = false;
            const thumb = document.getElementById('gallery-thumb');
            if (!thumb) return;
            const max = gallery.scrollWidth - gallery.clientWidth;
            const ratio = max > 0 ? Math.min(1, Math.max(0, gallery.scrollLeft / max)) : 0;
            thumb.style.setProperty('--gallery-progress', ratio.toFixed(4));
        });
    };

    const renderGallery = (animateFresh = []) => {
        const isFiltered = activeFilter !== 'all';
        gallery.classList.toggle('is-filtered', isFiltered);

        items.forEach((item) => {
            const matchCat = !isFiltered || item.dataset.category === activeFilter;
            item.classList.toggle('is-filtered-out', !matchCat);
            item.classList.toggle('is-shown', Number(item.dataset.batch) <= shownBatch);
        });

        if (moreWrap) moreWrap.hidden = isFiltered;
        if (moreBtn) moreBtn.hidden = isFiltered || shownBatch >= maxBatch;
        if (lessBtn) lessBtn.hidden = isFiltered || shownBatch === 0;

        updateStagger();
        updateThumb();
        luxuryHooks.refresh();
        refreshMobileLayout();

        if (animateFresh.length && !prefersReducedMotion()) {
            animateFresh.forEach((item) => {
                item.dataset.reveal = 'image';
                item.classList.remove('is-revealed', 'reveal-done');
            });
            void gallery.offsetHeight;
            requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                    animateFresh.forEach((item, i) => revealElement(item, i * 65));
                })
            );
        }
    };

    filterBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const nextFilter = btn.dataset.filter || 'all';
            if (nextFilter === activeFilter) return;
            activeFilter = nextFilter;
            activeBtn = btn;
            filterBtns.forEach((b) => {
                const active = b === btn;
                b.classList.toggle('is-active', active);
                b.setAttribute('aria-selected', String(active));
            });
            moveIndicator(btn);
            gallery.scrollLeft = 0;
            const matching = items.filter((item) =>
                activeFilter === 'all'
                    ? Number(item.dataset.batch) <= shownBatch
                    : item.dataset.category === activeFilter
            );
            renderGallery(matching);
        });
    });

    moreBtn?.addEventListener('click', () => {
        shownBatch = Math.min(shownBatch + 1, maxBatch);
        const fresh = items.filter((item) => Number(item.dataset.batch) === shownBatch);
        renderGallery(fresh);
        fresh[0]?.focus({ preventScroll: true });
    });

    lessBtn?.addEventListener('click', () => {
        shownBatch = 0;
        renderGallery();
        const creations = document.getElementById('creations');
        if (creations) scrollToTarget(creations);
    });

    gallery.addEventListener('scroll', updateThumb, { passive: true });
    window.addEventListener('resize', () => {
        updateStagger();
        updateThumb();
        moveIndicator(activeBtn, true);
    });

    renderGallery();
    initLightbox(items);
}

function initLightbox(items) {
    const box = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-img');
    const caption = document.getElementById('lightbox-caption');
    const count = document.getElementById('lightbox-count');
    const closeBtn = document.getElementById('lightbox-close');
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');
    if (!box || !img || !closeBtn) return;
    const controls = [prevBtn, nextBtn, closeBtn].filter(Boolean);

    let list = [];
    let index = 0;
    let lastFocus = null;
    let swapTimer = null;

    const render = (item) => {
        img.src = item.dataset.full;
        img.alt = item.dataset.caption;
        caption.textContent = item.dataset.tag
            ? `${item.dataset.caption} · ${item.dataset.tag}`
            : item.dataset.caption;
        count.textContent = `${index + 1} / ${list.length}`;
    };

    const show = (i, fade = false) => {
        index = (i + list.length) % list.length;
        const item = list[index];
        clearTimeout(swapTimer);
        if (!fade) {
            img.classList.remove('is-switching');
            render(item);
            return;
        }
        img.classList.add('is-switching');
        const preload = new Image();
        preload.src = item.dataset.full;
        swapTimer = setTimeout(() => {
            const reveal = () => {
                if (list[index] !== item) return;
                render(item);
                requestAnimationFrame(() => img.classList.remove('is-switching'));
            };
            if (preload.complete) reveal();
            else preload.addEventListener('load', reveal, { once: true });
        }, 170);
    };

    const open = (item) => {
        luxuryHooks.hidePill();
        list = items.filter((el) => el.getClientRects().length > 0);
        if (!list.length) list = [item];
        lastFocus = item;
        show(Math.max(0, list.indexOf(item)));
        box.hidden = false;
        requestAnimationFrame(() => box.classList.add('is-active'));
        lockScroll(true);
        closeBtn.focus();
    };

    const close = () => {
        box.classList.remove('is-active');
        box.hidden = true;
        lockScroll(false);
        lastFocus?.focus();
    };

    items.forEach((item) => item.addEventListener('click', () => open(item)));
    closeBtn.addEventListener('click', close);
    prevBtn?.addEventListener('click', () => show(index - 1, true));
    nextBtn?.addEventListener('click', () => show(index + 1, true));
    box.addEventListener('click', (e) => {
        if (e.target === box || e.target.classList.contains('lightbox-figure')) close();
    });

    document.addEventListener('keydown', (e) => {
        if (box.hidden) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowRight') show(index + 1, true);
        if (e.key === 'ArrowLeft') show(index - 1, true);
        if (e.key === 'Tab') {
            e.preventDefault();
            const pos = controls.indexOf(document.activeElement);
            const step = e.shiftKey ? -1 : 1;
            controls[(pos + step + controls.length) % controls.length].focus();
        }
    });

    let startX = 0;
    box.addEventListener(
        'touchstart',
        (e) => {
            startX = e.changedTouches[0].screenX;
        },
        { passive: true }
    );
    box.addEventListener(
        'touchend',
        (e) => {
            const dx = e.changedTouches[0].screenX - startX;
            if (dx < -50) show(index + 1, true);
            if (dx > 50) show(index - 1, true);
        },
        { passive: true }
    );
}

/* ------------------------------------------------------------------
   Tlačidlo „Návrat hore“ so stavovou poistkou
------------------------------------------------------------------ */
function initScrollTop() {
    const btn = document.getElementById('scroll-top');
    if (!btn) return;
    btn.addEventListener('click', () => scrollToTarget(0));
    let visibleState = null;
    const update = () => {
        const next = window.scrollY > 1400;
        if (next === visibleState) return;
        visibleState = next;
        btn.classList.toggle('is-visible', next);
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
}

/* ------------------------------------------------------------------
   Stabilný mobilný & tabletový paralax + lookbook pohyb galérie + napúšťanie citátu
   - Nulové skákanie: referenčná výška (stableVh) ignoruje zasúvanie URL lišty prehliadača,
     pozície v dokumente sú nacachované mimo scrollu (0 layout reads počas scrollovania).
------------------------------------------------------------------ */
function initMobileMotion() {
    const desktopMq = window.matchMedia(
        '(hover: hover) and (pointer: fine) and (min-width: 901px) and (prefers-reduced-motion: no-preference)'
    );
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;

    let active = false;
    let rafId = 0;
    let galleryRafId = 0;
    let stableVw = window.innerWidth;
    let stableVh = window.innerHeight;

    let heroEl = null;
    let heroInner = null;
    let heroHeight = 0;

    let vItems = [];
    let quoteMeta = null;
    let galleryEl = null;
    let galleryTop = 0;
    let galleryHeight = 0;
    let galleryCards = [];
    let galleryShiftY = 0;
    let ro = null;

    const clamp = (min, max, v) => (v < min ? min : v > max ? max : v);

    const docMetrics = (el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top + window.scrollY, height: r.height };
    };

    const measureAll = () => {
        if (!active) return;

        heroEl = document.getElementById('home');
        heroInner = heroEl?.querySelector('.hero-inner') || null;
        heroHeight = heroEl ? heroEl.offsetHeight : 0;

        const defs = [
            { anchor: '.atelier-frame', target: '.atelier-frame img', amp: 15, scale: 1.09 },
            { anchor: '.weddings-photo-main', target: '.weddings-photo-main img', amp: 16, scale: 1.09 },
            { anchor: '.weddings-visuals', target: '.weddings-photo-inset', amp: -18, scale: 1 },
            { anchor: '.quote', target: '.quote-img', amp: 24, scale: 1.13 },
            { anchor: '.online-photo-main-wrap', target: '.online-photo-main', amp: 16, scale: 1.09 },
            { anchor: '.online-photos', target: '.online-photo-second', amp: -18, scale: 1 },
        ];

        vItems = defs
            .map((d) => {
                const anchor = document.querySelector(d.anchor);
                const target = document.querySelector(d.target);
                if (!anchor || !target) return null;
                const m = docMetrics(anchor);
                if (!m.height) return null;
                return { anchor, target, top: m.top, height: m.height, amp: d.amp, scale: d.scale };
            })
            .filter(Boolean);

        const quoteEl = document.querySelector('.quote');
        if (quoteEl) {
            const m = docMetrics(quoteEl);
            quoteMeta = {
                top: m.top,
                height: m.height,
                ornament: quoteEl.querySelector('.quote-ornament'),
                lines: Array.from(quoteEl.querySelectorAll('.quote-line')),
            };
        } else {
            quoteMeta = null;
        }

        galleryEl = document.getElementById('gallery');
        if (galleryEl) {
            const gm = docMetrics(galleryEl);
            galleryTop = gm.top;
            galleryHeight = gm.height;
            galleryCards = Array.from(galleryEl.querySelectorAll('.gallery-item'))
                .filter((item) => !item.classList.contains('is-filtered-out') && item.getClientRects().length > 0)
                .map((item) => ({
                    inner: item.querySelector('.gallery-photo-inner'),
                    left: item.offsetLeft,
                    width: item.offsetWidth,
                    top: docMetrics(item).top,
                    height: item.offsetHeight,
                }))
                .filter((c) => c.inner && c.width > 0);
        } else {
            galleryCards = [];
        }
    };

    const renderHorizontalGallery = () => {
        galleryRafId = 0;
        if (!active || !galleryEl || !galleryCards.length) return;
        const isCarousel = window.innerWidth <= 767;
        if (!isCarousel) {
            const sy = window.scrollY;
            const halfVh = stableVh * 0.5;
            galleryCards.forEach((c) => {
                const viewTop = c.top - sy;
                if (viewTop > stableVh + 160 || viewTop + c.height < -160) return;
                const prog = clamp(-1, 1, (halfVh - (viewTop + c.height * 0.5)) / (halfVh + c.height * 0.5));
                const y = (prog * 12).toFixed(1);
                c.inner.style.transform = `translate3d(0, ${y}px, 0) scale(1.09)`;
            });
            return;
        }

        const sl = galleryEl.scrollLeft;
        const gw = galleryEl.clientWidth || stableVw;
        const center = sl + gw * 0.5;
        const span = gw * 0.65;
        const yStr = galleryShiftY.toFixed(1);

        for (let i = 0; i < galleryCards.length; i++) {
            const c = galleryCards[i];
            if (c.left + c.width < sl - 120 || c.left > sl + gw + 120) continue;
            const cardCenter = c.left + c.width * 0.5;
            const norm = clamp(-1, 1, (cardCenter - center) / span);
            const xStr = (-norm * 14).toFixed(1);
            c.inner.style.transform = `translate3d(${xStr}px, ${yStr}px, 0) scale(1.1)`;
        }
    };

    const renderScroll = () => {
        rafId = 0;
        if (!active) return;
        const sy = window.scrollY;
        const halfVh = stableVh * 0.5;

        // 1. Jemný ústup Hero textu na začiatku scrollu
        if (heroInner && heroHeight > 0 && sy <= heroHeight + 120) {
            if (sy <= 2) {
                heroInner.style.transform = '';
                heroInner.style.opacity = '';
            } else {
                const p = clamp(0, 1, sy / (heroHeight * 0.85));
                heroInner.style.transform = `translate3d(0, ${(sy * 0.18).toFixed(1)}px, 0)`;
                heroInner.style.opacity = (1 - p * 0.72).toFixed(3);
            }
        }

        // 2. Hĺbkový oknový paralax na hlavných fotkách a dvojvrstvových kolážach
        for (let i = 0; i < vItems.length; i++) {
            const it = vItems[i];
            const viewTop = it.top - sy;
            if (viewTop > stableVh + 200 || viewTop + it.height < -200) continue;
            const prog = clamp(-1, 1, (halfVh - (viewTop + it.height * 0.5)) / (halfVh + it.height * 0.5));
            const y = (prog * it.amp).toFixed(1);
            it.target.style.transform =
                it.scale > 1
                    ? `translate3d(0, ${y}px, 0) scale(${it.scale})`
                    : `translate3d(0, ${y}px, 0)`;
        }

        // 3. Plynulé napúšťanie riadkov citátu a roztiahnutie ornamentu
        if (quoteMeta) {
            const qViewTop = quoteMeta.top - sy;
            if (qViewTop < stableVh + 120 && qViewTop + quoteMeta.height > -120) {
                if (quoteMeta.ornament) {
                    const op = clamp(0, 1, (stableVh * 0.84 - qViewTop) / (stableVh * 0.36));
                    quoteMeta.ornament.style.transform = `scaleX(${op.toFixed(3)})`;
                    quoteMeta.ornament.style.opacity = (0.2 + op * 0.58).toFixed(3);
                }
                quoteMeta.lines.forEach((line, idx) => {
                    const start = stableVh * (idx === 0 ? 0.8 : 0.68);
                    const range = stableVh * 0.36;
                    const lp = clamp(0, 1, (start - qViewTop) / range);
                    line.style.backgroundSize = `${(lp * 100).toFixed(1)}% 100%`;
                });
            }
        }

        // 4. Vertikálna a horizontálna zložka paralaxu galérie
        if (galleryEl && galleryHeight > 0) {
            const gViewTop = galleryTop - sy;
            if (gViewTop < stableVh + 180 && gViewTop + galleryHeight > -180) {
                const gProg = clamp(-1, 1, (halfVh - (gViewTop + galleryHeight * 0.5)) / (halfVh + galleryHeight * 0.5));
                galleryShiftY = gProg * 11;
                renderHorizontalGallery();
            }
        }
    };

    const onScroll = () => {
        if (!rafId) rafId = requestAnimationFrame(renderScroll);
    };

    const onGalleryScroll = () => {
        if (!galleryRafId) galleryRafId = requestAnimationFrame(renderHorizontalGallery);
    };

    const onResize = () => {
        const nw = window.innerWidth;
        // Ignorujeme zmenu iba výšky (zasunutie/vysunutie adresného riadku na mobile!)
        if (Math.abs(nw - stableVw) < 2) return;
        stableVw = nw;
        stableVh = window.innerHeight;
        measureAll();
        onScroll();
    };

    const clearInlineStyles = () => {
        if (heroInner) {
            heroInner.style.transform = '';
            heroInner.style.opacity = '';
        }
        vItems.forEach((it) => {
            it.target.style.transform = '';
        });
        if (quoteMeta) {
            if (quoteMeta.ornament) {
                quoteMeta.ornament.style.transform = '';
                quoteMeta.ornament.style.opacity = '';
            }
            quoteMeta.lines.forEach((l) => {
                l.style.backgroundSize = '';
            });
        }
        document.querySelectorAll('.gallery-photo-inner').forEach((el) => {
            el.style.transform = '';
        });
    };

    const stopMobile = () => {
        if (!active) return;
        active = false;
        if (rafId) cancelAnimationFrame(rafId);
        if (galleryRafId) cancelAnimationFrame(galleryRafId);
        rafId = 0;
        galleryRafId = 0;
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        galleryEl?.removeEventListener('scroll', onGalleryScroll);
        ro?.disconnect();
        ro = null;
        root.classList.remove('has-mobile-motion');
        clearInlineStyles();
    };

    const startMobile = () => {
        if (active) return;
        active = true;
        stableVw = window.innerWidth;
        stableVh = window.innerHeight;
        root.classList.add('has-mobile-motion');
        measureAll();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onResize, { passive: true });
        galleryEl?.addEventListener('scroll', onGalleryScroll, { passive: true });

        const main = document.getElementById('obsah');
        if (main && typeof ResizeObserver !== 'undefined') {
            let lastMainH = main.offsetHeight;
            ro = new ResizeObserver(() => {
                const h = main.offsetHeight;
                if (Math.abs(h - lastMainH) < 4) return;
                lastMainH = h;
                measureAll();
                onScroll();
            });
            ro.observe(main);
        }

        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                if (!active) return;
                measureAll();
                onScroll();
            });
        }
        renderScroll();
    };

    const evaluateMode = () => {
        if (reducedMq.matches || desktopMq.matches) {
            stopMobile();
        } else {
            startMobile();
        }
    };

    refreshMobileLayout = () => {
        if (!active) return;
        requestAnimationFrame(() => {
            measureAll();
            onScroll();
        });
    };

    desktopMq.addEventListener('change', evaluateMode);
    reducedMq.addEventListener('change', evaluateMode);
    evaluateMode();
}

/* ------------------------------------------------------------------
   Podmienené načítanie desktopovej GSAP + Lenis choreografie (iba PC >= 901 px)
------------------------------------------------------------------ */
function maybeLoadDesktopLuxury() {
    let loaded = false;
    const mq = window.matchMedia(
        '(hover: hover) and (pointer: fine) and (min-width: 901px) and (prefers-reduced-motion: no-preference)'
    );
    const check = () => {
        if (!mq.matches || loaded) return;
        loaded = true;
        import('./luxury-motion.js').then(({ mountDesktopLuxury }) => {
            mountDesktopLuxury({
                prefersReducedMotion,
                registerHooks: (hooks) => Object.assign(luxuryHooks, hooks),
            });
        });
    };
    check();
    mq.addEventListener('change', check);
}

/* ------------------------------------------------------------------
   Inicializácia
------------------------------------------------------------------ */
initHeader();
initHeroVideo();
initMenu();
initOpenStatus();
initGallery();
initReveal();
initScrollTop();
initMobileMotion();
maybeLoadDesktopLuxury();
