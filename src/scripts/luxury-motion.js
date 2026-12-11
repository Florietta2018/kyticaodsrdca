// Súbor: src/scripts/luxury-motion.js
// Desktop-only modul (načítaný dynamicky iba na počítači s myšou >= 901 px):
// Lenis smooth scroll zosynchronizovaný s GSAP ScrollTrigger a Motion Vault efektmi.
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function mountDesktopLuxury({ prefersReducedMotion, registerHooks }) {
    let lenis = null;
    let rebuildGalleryParallax = null;
    let hideCursorPill = null;

    const ensureLenis = () => {
        if (lenis || prefersReducedMotion()) return;
        lenis = new Lenis({
            lerp: 0.088,
            prevent: (node) => Boolean(node.closest && node.closest('#lightbox, #site-nav')),
        });
        lenis.on('scroll', ScrollTrigger.update);
    };

    const destroyLenis = () => {
        if (!lenis) return;
        lenis.destroy();
        lenis = null;
    };

    gsap.ticker.add((time) => {
        if (lenis) lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);

    registerHooks({
        hasLenis: () => Boolean(lenis),
        lock: (locked) => {
            if (!lenis) return;
            if (locked) lenis.stop();
            else lenis.start();
        },
        scrollTo: (target) => {
            if (!lenis) return false;
            lenis.scrollTo(target, { duration: 1.25 });
            return true;
        },
        refresh: () => {
            requestAnimationFrame(() => {
                if (rebuildGalleryParallax) rebuildGalleryParallax();
                ScrollTrigger.refresh();
            });
        },
        hidePill: () => {
            if (hideCursorPill) hideCursorPill();
        },
    });

    const mm = gsap.matchMedia();

    mm.add(
        '(hover: hover) and (pointer: fine) and (min-width: 901px) and (prefers-reduced-motion: no-preference)',
        () => {
            const root = document.documentElement;
            const cleanups = [];
            root.classList.add('has-luxury-motion');
            ensureLenis();

            // 1. Ústup Hero sekcie do hĺbky čisto cez GPU transform + opacity a pozastavenie videa po zakrytí
            const hero = document.getElementById('home');
            const atelier = document.getElementById('atelier');
            if (hero && atelier) {
                const heroVideo = hero.querySelector('.hero-video');
                const heroInner = hero.querySelector('.hero-inner');
                const heroChrome = [hero.querySelector('.hero-status'), hero.querySelector('.hero-scroll')].filter(Boolean);

                const suspendHero = (hidden) => {
                    hero.style.visibility = hidden ? 'hidden' : '';
                    if (!heroVideo) return;
                    if (hidden) {
                        heroVideo.pause();
                    } else if (!prefersReducedMotion()) {
                        heroVideo.play()?.catch(() => {});
                    }
                };

                if (heroVideo) {
                    gsap.to(heroVideo, {
                        scale: 0.93,
                        opacity: 0.36,
                        ease: 'none',
                        immediateRender: false,
                        scrollTrigger: {
                            trigger: atelier,
                            start: 'top bottom',
                            end: 'top top',
                            scrub: true,
                            onLeave: () => suspendHero(true),
                            onEnterBack: () => suspendHero(false),
                        },
                    });
                }

                if (heroInner) {
                    gsap.to(heroInner, {
                        y: -52,
                        opacity: 0.12,
                        ease: 'none',
                        immediateRender: false,
                        scrollTrigger: {
                            trigger: atelier,
                            start: 'top bottom',
                            end: 'top 15%',
                            scrub: true,
                        },
                    });
                }

                if (heroChrome.length) {
                    gsap.to(heroChrome, {
                        y: -24,
                        opacity: 0,
                        ease: 'none',
                        immediateRender: false,
                        scrollTrigger: {
                            trigger: atelier,
                            start: 'top bottom',
                            end: 'top 48%',
                            scrub: true,
                            onEnter: () => hero.classList.add('is-receding'),
                            onLeaveBack: () => hero.classList.remove('is-receding'),
                        },
                    });
                }

                cleanups.push(() => suspendHero(false));
            }

            // 2. Plávajúci náhľad služieb v susednom stlmenom stĺpci (nikdy neprekrýva čítaný text)
            const serviceList = document.querySelector('[data-service-list]');
            const floatBox = document.querySelector('[data-service-float]');
            const floatReel = document.querySelector('[data-service-reel]');
            if (serviceList && floatBox && floatReel) {
                const rows = Array.from(serviceList.querySelectorAll('[data-service-index]'));
                const xTo = gsap.quickTo(floatBox, 'x', { duration: 0.45, ease: 'power3.out' });
                const yTo = gsap.quickTo(floatBox, 'y', { duration: 0.42, ease: 'power3.out' });
                const rotTo = gsap.quickTo(floatBox, 'rotation', { duration: 0.5, ease: 'power3.out' });

                let isOpen = false;
                let activeRow = null;
                let activeIdx = 0;
                let lastX = 0;
                let lastY = 0;
                let rotTimer = null;

                const calcPos = (row, idx, cx, cy) => {
                    const pad = 20;
                    const topSafe = 96;
                    const safeGap = 18;
                    const rect = row.getBoundingClientRect();
                    const listRect = serviceList.getBoundingClientRect();
                    const boxW = floatBox.offsetWidth || 200;
                    const boxH = floatBox.offsetHeight || 250;

                    const relX = rect.width ? gsap.utils.clamp(-1, 1, ((cx - rect.left) / rect.width) * 2 - 1) : 0;
                    const relY = rect.height ? gsap.utils.clamp(-1, 1, ((cy - rect.top) / rect.height) * 2 - 1) : 0;
                    const isLeftCol = idx % 2 === 0;

                    let x;
                    if (isLeftCol) {
                        const oppositeCenter = (rect.right + listRect.right) / 2;
                        const minX = rect.right + safeGap;
                        const maxX = Math.max(minX, window.innerWidth - boxW - pad);
                        x = gsap.utils.clamp(minX, maxX, oppositeCenter - boxW / 2 + relX * 8);
                    } else {
                        const oppositeCenter = (listRect.left + rect.left) / 2;
                        const maxX = rect.left - safeGap - boxW;
                        const minX = Math.min(pad, maxX);
                        x = gsap.utils.clamp(minX, maxX, oppositeCenter - boxW / 2 + relX * 8);
                    }

                    const centerY = rect.top + rect.height / 2 - boxH / 2 + relY * 14;
                    const maxY = Math.max(topSafe, window.innerHeight - boxH - pad);
                    const y = gsap.utils.clamp(topSafe, maxY, centerY);
                    return { x, y };
                };

                const closePreview = () => {
                    if (!isOpen) return;
                    isOpen = false;
                    activeRow = null;
                    clearTimeout(rotTimer);
                    serviceList.classList.remove('has-hover');
                    rows.forEach((r) => r.classList.remove('is-hovered'));
                    gsap.to(floatBox, {
                        autoAlpha: 0,
                        scale: 0.86,
                        rotation: 0,
                        duration: 0.24,
                        ease: 'power2.inOut',
                        overwrite: 'auto',
                    });
                };

                const onMoveList = (e) => {
                    const dx = e.clientX - lastX;
                    lastX = e.clientX;
                    lastY = e.clientY;
                    if (!isOpen || !activeRow) return;
                    const pos = calcPos(activeRow, activeIdx, lastX, lastY);
                    xTo(pos.x);
                    yTo(pos.y);
                    rotTo(gsap.utils.clamp(-3.5, 3.5, dx * 0.16));
                    clearTimeout(rotTimer);
                    rotTimer = setTimeout(() => rotTo(0), 120);
                };

                let scrollTick = false;
                const onScrollCheck = () => {
                    if (!isOpen || !activeRow || scrollTick) return;
                    scrollTick = true;
                    requestAnimationFrame(() => {
                        scrollTick = false;
                        if (!isOpen || !activeRow) return;
                        const el = document.elementFromPoint(lastX, lastY);
                        if (!el || !serviceList.contains(el)) {
                            closePreview();
                            return;
                        }
                        const pos = calcPos(activeRow, activeIdx, lastX, lastY);
                        xTo(pos.x);
                        yTo(pos.y);
                    });
                };

                serviceList.addEventListener('pointermove', onMoveList, { passive: true });
                serviceList.addEventListener('pointerleave', closePreview);
                window.addEventListener('scroll', onScrollCheck, { passive: true });

                const rowHandlers = rows.map((row) => {
                    const idx = Number(row.dataset.serviceIndex || 0);
                    const onEnterRow = (e) => {
                        const wasClosed = !isOpen;
                        lastX = e.clientX;
                        lastY = e.clientY;
                        activeRow = row;
                        activeIdx = idx;
                        isOpen = true;
                        serviceList.classList.add('has-hover');
                        rows.forEach((r) => r.classList.toggle('is-hovered', r === row));
                        const pos = calcPos(row, idx, lastX, lastY);
                        if (wasClosed) {
                            gsap.set(floatReel, { yPercent: -idx * 100 });
                            gsap.set(floatBox, { x: pos.x, y: pos.y, scale: 0.88, rotation: 0 });
                            gsap.to(floatBox, {
                                autoAlpha: 1,
                                scale: 1,
                                duration: 0.32,
                                ease: 'power3.out',
                                overwrite: 'auto',
                            });
                        } else {
                            xTo(pos.x);
                            yTo(pos.y);
                            gsap.to(floatReel, {
                                yPercent: -idx * 100,
                                duration: 0.54,
                                ease: 'power3.out',
                                overwrite: 'auto',
                            });
                        }
                    };
                    row.addEventListener('pointerenter', onEnterRow);
                    return () => row.removeEventListener('pointerenter', onEnterRow);
                });

                cleanups.push(() => {
                    closePreview();
                    clearTimeout(rotTimer);
                    serviceList.removeEventListener('pointermove', onMoveList);
                    serviceList.removeEventListener('pointerleave', closePreview);
                    window.removeEventListener('scroll', onScrollCheck);
                    rowHandlers.forEach((off) => off());
                });
            }

            // 3. Hĺbkový paralax vnútri pevných rámov (pst-inner-window-parallax) s priamym scrubom bez oneskorenia
            const bindInnerParallax = (trigger, target, fromY, toY, scale = 1.13) => {
                if (!trigger || !target) return;
                gsap.fromTo(
                    target,
                    { yPercent: fromY, scale },
                    {
                        yPercent: toY,
                        scale,
                        ease: 'none',
                        force3D: true,
                        scrollTrigger: {
                            trigger,
                            start: 'top bottom',
                            end: 'bottom top',
                            scrub: true,
                        },
                    }
                );
            };

            const atelierFrame = document.querySelector('.atelier-frame');
            bindInnerParallax(atelierFrame, atelierFrame?.querySelector('img'), -5.5, 5.5, 1.12);

            const weddingMain = document.querySelector('.weddings-photo-main');
            bindInnerParallax(weddingMain, weddingMain?.querySelector('img'), -5, 5, 1.11);

            const weddingInset = document.querySelector('.weddings-photo-inset');
            if (weddingInset) {
                gsap.fromTo(
                    weddingInset,
                    { yPercent: 7.5 },
                    {
                        yPercent: -7.5,
                        ease: 'none',
                        force3D: true,
                        scrollTrigger: {
                            trigger: weddingInset.parentElement,
                            start: 'top bottom',
                            end: 'bottom top',
                            scrub: true,
                        },
                    }
                );
            }

            const quoteSection = document.querySelector('.quote');
            bindInnerParallax(quoteSection, quoteSection?.querySelector('.quote-img'), -8.5, 8.5, 1.18);

            const onlineMain = document.querySelector('.online-photo-main-wrap');
            bindInnerParallax(onlineMain, onlineMain?.querySelector('img'), -5, 5, 1.11);

            const onlineSecond = document.querySelector('.online-photo-second');
            if (onlineSecond) {
                gsap.fromTo(
                    onlineSecond,
                    { yPercent: 7.5 },
                    {
                        yPercent: -7.5,
                        ease: 'none',
                        force3D: true,
                        scrollTrigger: {
                            trigger: onlineSecond.parentElement,
                            start: 'top bottom',
                            end: 'bottom top',
                            scrub: true,
                        },
                    }
                );
            }

            let galleryTriggers = [];
            const mountGalleryParallax = () => {
                galleryTriggers.forEach((t) => t.kill());
                galleryTriggers = [];
                document.querySelectorAll('.gallery-item').forEach((item) => {
                    const inner = item.querySelector('.gallery-photo-inner');
                    const frame = item.querySelector('.gallery-photo');
                    if (!inner || !frame) return;
                    if (item.getClientRects().length === 0) {
                        gsap.set(inner, { clearProps: 'transform' });
                        return;
                    }
                    const tween = gsap.fromTo(
                        inner,
                        { yPercent: -6, scale: 1.13 },
                        {
                            yPercent: 6,
                            scale: 1.13,
                            ease: 'none',
                            force3D: true,
                            scrollTrigger: {
                                trigger: frame,
                                start: 'top bottom',
                                end: 'bottom top',
                                scrub: true,
                            },
                        }
                    );
                    if (tween.scrollTrigger) galleryTriggers.push(tween.scrollTrigger);
                });
            };
            mountGalleryParallax();
            rebuildGalleryParallax = mountGalleryParallax;
            cleanups.push(() => {
                rebuildGalleryParallax = null;
                galleryTriggers.forEach((t) => t.kill());
                galleryTriggers = [];
            });

            // 4. Inteligentný kontextový kurzor nad fotkami (lux-cursor-context-pill)
            const pill = document.getElementById('cursor-pill');
            const pillText = pill?.querySelector('.cursor-pill-text');
            if (pill && pillText) {
                gsap.set(pill, { xPercent: -50, yPercent: -50, scale: 0.6, opacity: 0 });
                const pxTo = gsap.quickTo(pill, 'x', { duration: 0.2, ease: 'power3.out' });
                const pyTo = gsap.quickTo(pill, 'y', { duration: 0.2, ease: 'power3.out' });
                let activeZone = null;

                const hidePill = () => {
                    if (!activeZone) return;
                    activeZone = null;
                    gsap.to(pill, {
                        opacity: 0,
                        scale: 0.6,
                        duration: 0.18,
                        ease: 'power2.out',
                        overwrite: 'auto',
                    });
                };

                const showPill = (zone, e) => {
                    const lightbox = document.getElementById('lightbox');
                    if (lightbox && !lightbox.hidden) return;
                    const wasHidden = !activeZone;
                    activeZone = zone;
                    pillText.textContent = zone.dataset.cursor || 'Detail';
                    if (wasHidden) {
                        gsap.set(pill, { x: e.clientX, y: e.clientY });
                    }
                    gsap.to(pill, {
                        opacity: 1,
                        scale: 1,
                        duration: 0.26,
                        ease: 'power3.out',
                        overwrite: 'auto',
                    });
                };

                const onDocMove = (e) => {
                    if (activeZone) {
                        pxTo(e.clientX);
                        pyTo(e.clientY);
                    }
                };

                const onDocOver = (e) => {
                    const zone = e.target.closest && e.target.closest('[data-cursor]');
                    if (zone && zone !== activeZone) showPill(zone, e);
                };

                const onDocOut = (e) => {
                    if (!activeZone) return;
                    const nextZone = e.relatedTarget?.closest && e.relatedTarget.closest('[data-cursor]');
                    if (!nextZone) hidePill();
                };

                hideCursorPill = hidePill;
                document.addEventListener('pointermove', onDocMove, { passive: true });
                document.addEventListener('pointerover', onDocOver);
                document.addEventListener('pointerout', onDocOut);
                document.documentElement.addEventListener('mouseleave', hidePill);

                cleanups.push(() => {
                    hidePill();
                    hideCursorPill = null;
                    document.removeEventListener('pointermove', onDocMove);
                    document.removeEventListener('pointerover', onDocOver);
                    document.removeEventListener('pointerout', onDocOut);
                    document.documentElement.removeEventListener('mouseleave', hidePill);
                });
            }

            // 5. Plynulé napúšťanie riadkov citátu pri scrollovaní (lux-scroll-editorial-quote-mask)
            if (quoteSection) {
                const ornament = quoteSection.querySelector('.quote-ornament');
                const lines = Array.from(quoteSection.querySelectorAll('.quote-line'));

                if (ornament) {
                    gsap.fromTo(
                        ornament,
                        { scaleX: 0, opacity: 0.2 },
                        {
                            scaleX: 1,
                            opacity: 0.78,
                            ease: 'none',
                            scrollTrigger: {
                                trigger: quoteSection,
                                start: 'top 80%',
                                end: 'top 42%',
                                scrub: true,
                            },
                        }
                    );
                }

                lines.forEach((line, i) => {
                    gsap.to(line, {
                        backgroundSize: '100% 100%',
                        ease: 'none',
                        scrollTrigger: {
                            trigger: quoteSection,
                            start: i === 0 ? 'top 76%' : 'top 62%',
                            end: i === 0 ? 'top 38%' : 'top 24%',
                            scrub: true,
                        },
                    });
                });
            }

            // 6. Odkrývaná sticky pätička spod dvíhajúcej sa stránky (pst-footer-curtain-uncover)
            const footer = document.getElementById('footer');
            const footerInner = footer?.querySelector('.footer-inner');
            const visit = document.getElementById('contact');
            if (footer && footerInner && visit) {
                let footerTween = null;
                let lastFits = null;
                let lastHeight = 0;

                const syncFooter = () => {
                    const h = footer.offsetHeight;
                    const fits = h > 0 && h < window.innerHeight * 0.9;
                    if (fits === lastFits && h === lastHeight) return;
                    lastFits = fits;
                    lastHeight = h;
                    if (footerTween) {
                        footerTween.scrollTrigger?.kill();
                        footerTween.kill();
                        footerTween = null;
                    }
                    if (!fits) {
                        root.classList.remove('has-footer-uncover');
                        gsap.set(footerInner, { clearProps: 'transform,opacity' });
                        return;
                    }
                    root.classList.add('has-footer-uncover');
                    footerTween = gsap.fromTo(
                        footerInner,
                        { yPercent: -24, opacity: 0.48 },
                        {
                            yPercent: 0,
                            opacity: 1,
                            ease: 'none',
                            force3D: true,
                            scrollTrigger: {
                                trigger: visit,
                                start: 'bottom bottom',
                                end: () => `+=${footer.offsetHeight}`,
                                scrub: true,
                                invalidateOnRefresh: true,
                            },
                        }
                    );
                };

                const onFooterFocus = () => {
                    if (root.classList.contains('has-footer-uncover')) {
                        const bottom = document.documentElement.scrollHeight - window.innerHeight;
                        if (window.scrollY < bottom - 40) window.scrollTo({ top: bottom, behavior: 'smooth' });
                    }
                };

                const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncFooter) : null;
                ro?.observe(footer);
                footer.addEventListener('focusin', onFooterFocus);
                window.addEventListener('resize', syncFooter);
                syncFooter();

                cleanups.push(() => {
                    ro?.disconnect();
                    footer.removeEventListener('focusin', onFooterFocus);
                    window.removeEventListener('resize', syncFooter);
                    if (footerTween) {
                        footerTween.scrollTrigger?.kill();
                        footerTween.kill();
                    }
                    root.classList.remove('has-footer-uncover');
                    gsap.set(footerInner, { clearProps: 'transform,opacity' });
                });
            }

            if (document.fonts && document.fonts.ready) {
                document.fonts.ready.then(() => ScrollTrigger.refresh());
            }

            return () => {
                cleanups.forEach((fn) => fn());
                destroyLenis();
                hero?.classList.remove('is-receding');
                root.classList.remove('has-luxury-motion', 'has-footer-uncover');
            };
        }
    );
}
