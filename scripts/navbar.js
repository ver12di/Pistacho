const NAVBAR_URL = new URL('../partials/navbar.html', import.meta.url);
let cachedNavbarHtml = null;

function readSessionStorage(key) {
    try {
        return sessionStorage.getItem(key);
    } catch (error) {
        console.warn('[navbar] Unable to read sessionStorage key', key, error);
        return null;
    }
}

function writeSessionStorage(key, value) {
    try {
        sessionStorage.setItem(key, value);
    } catch (error) {
        console.warn('[navbar] Unable to write sessionStorage key', key, error);
    }
}

function removeSessionStorage(key) {
    try {
        sessionStorage.removeItem(key);
    } catch (error) {
        console.warn('[navbar] Unable to remove sessionStorage key', key, error);
    }
}

function dispatchUnreadStatus(hasUnread) {
    document.dispatchEvent(new CustomEvent('comments:unread-changed', {
        detail: { hasUnread: !!hasUnread }
    }));
}

function parseHtml(html) {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild;
}

function applyLinkState(link, isActive) {
    const activeClasses = (link.dataset.activeClasses || '').split(/\s+/).filter(Boolean);
    const inactiveClasses = (link.dataset.inactiveClasses || '').split(/\s+/).filter(Boolean);
    const toggleClasses = [...new Set([...activeClasses, ...inactiveClasses])];
    if (toggleClasses.length) {
        link.classList.remove(...toggleClasses);
    }
    const targetClasses = isActive ? activeClasses : inactiveClasses;
    if (targetClasses.length) {
        link.classList.add(...targetClasses);
    }
}

function getStoredUserRole() {
    const rawUserInfo = readSessionStorage('userInfo');
    if (!rawUserInfo) {
        return null;
    }
    try {
        const userInfo = JSON.parse(rawUserInfo);
        return userInfo?.db_role || null;
    } catch (error) {
        console.warn('[navbar] Unable to parse stored user info:', error);
        return null;
    }
}

function applyAdminLinks(nav, userRole) {
    const configLink = nav.querySelector('#config-admin-link');
    const userManagementLink = nav.querySelector('#user-management-link');
    const mobileConfigLink = nav.querySelector('[data-mobile-admin="config"]');
    const mobileRolesLink = nav.querySelector('[data-mobile-admin="roles"]');

    [configLink, userManagementLink, mobileConfigLink, mobileRolesLink].forEach(el => {
        if (el) el.classList.add('hidden');
    });

    if (!userRole) return;

    const isAdmin = userRole === 'admin' || userRole === 'super_admin';
    const isSuperAdmin = userRole === 'super_admin';

    if (isAdmin) {
        if (configLink) configLink.classList.remove('hidden');
        if (mobileConfigLink) mobileConfigLink.classList.remove('hidden');
    }
    if (isSuperAdmin) {
        if (userManagementLink) userManagementLink.classList.remove('hidden');
        if (mobileRolesLink) mobileRolesLink.classList.remove('hidden');
    }
}

function setActiveLink(nav, activeTarget) {
    const links = nav.querySelectorAll('[data-nav-target]');
    links.forEach(link => {
        const target = link.dataset.navTarget;
        const isActive = activeTarget === target;
        applyLinkState(link, isActive);
        if (isActive) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    });
}

function configureLanguageControls(nav, mode) {
    const flagContainer = nav.querySelector('#language-flags');
    const switcher = nav.querySelector('#language-switcher');
    const desktopSlot = nav.querySelector('#desktop-lang-slot');
    const mobileSlot = nav.querySelector('#mobile-lang-slot');

    if (flagContainer) flagContainer.classList.remove('hidden');
    if (switcher) switcher.classList.remove('hidden');

    switch (mode) {
        case 'switcher':
            if (flagContainer) flagContainer.classList.add('hidden');
            break;
        case 'both':
            break;
        case 'flags':
        default:
            if (switcher) switcher.classList.add('hidden');
            break;
    }

    // Relocate language controls into mobile drawer on <768px so the mobile header stays clean
    const syncLangSlot = () => {
        if (!desktopSlot || !mobileSlot) return;
        const isMobile = window.innerWidth < 768;
        const targetSlot = isMobile ? mobileSlot : desktopSlot;
        if (flagContainer && flagContainer.parentElement !== targetSlot) {
            targetSlot.appendChild(flagContainer);
        }
        if (switcher && switcher.parentElement !== targetSlot) {
            targetSlot.appendChild(switcher);
        }
    };
    syncLangSlot();
    window.addEventListener('resize', syncLangSlot);
}

function setupMobileToggle(nav) {
    const toggle = nav.querySelector('#menu-toggle');
    const drawer = nav.querySelector('#mobile-nav-drawer');
    if (!toggle || !drawer) return;

    toggle.addEventListener('click', () => {
        const isHidden = drawer.classList.toggle('hidden');
        drawer.classList.toggle('flex', !isHidden);
        toggle.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
    });
}

function injectMobileTabBar(activeTarget) {
    if (document.getElementById('pistacho-mobile-tabbar')) return;

    const tabbar = document.createElement('nav');
    tabbar.id = 'pistacho-mobile-tabbar';
    tabbar.className = 'lux-mobile-tabbar';
    tabbar.setAttribute('aria-label', 'Mobile Navigation');

    const tabs = [
        {
            target: 'index',
            href: '/index.html',
            i18n: 'nav.community',
            label: '画廊',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>'
        },
        {
            target: 'certified',
            href: '/certified.html',
            i18n: 'nav.certified',
            label: '认证',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 2l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 16.8l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2z"/></svg>'
        },
        {
            target: 'rate',
            href: '/rate.html',
            i18n: 'nav.rate',
            label: '品鉴',
            isRate: true,
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>'
        },
        {
            target: 'history',
            href: '/history.html',
            i18n: 'nav.myRatings',
            label: '我的',
            hasDot: true,
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
        }
    ];

    tabbar.innerHTML = tabs.map(t => {
        const cls = [
            'lux-tab-item',
            activeTarget === t.target ? 'active' : '',
            t.isRate ? 'lux-tab-item-rate' : ''
        ].filter(Boolean).join(' ');
        const dot = t.hasDot ? '<span data-tab-unread-dot class="lux-tab-dot hidden" aria-hidden="true"></span>' : '';
        return `<a href="${t.href}" class="${cls}" ${activeTarget === t.target ? 'aria-current="page"' : ''}>${t.icon}<span data-i18n="${t.i18n}">${t.label}</span>${dot}</a>`;
    }).join('');

    document.body.appendChild(tabbar);
}

function initializeUnreadCommentsIndicator(nav) {
    const indicator = nav.querySelector('[data-nav-unread-indicator]');
    const updateIndicator = (hasUnread) => {
        if (indicator) {
            if (hasUnread) {
                indicator.classList.remove('hidden');
                indicator.classList.add('inline-flex');
                indicator.setAttribute('aria-hidden', 'false');
            } else {
                indicator.classList.add('hidden');
                indicator.classList.remove('inline-flex');
                indicator.setAttribute('aria-hidden', 'true');
            }
        }
        const mobileDot = document.querySelector('[data-tab-unread-dot]');
        if (mobileDot) {
            mobileDot.classList.toggle('hidden', !hasUnread);
        }
    };

    const stored = readSessionStorage('hasUnreadComments');
    if (stored !== null) {
        updateIndicator(stored === 'true');
    } else if (indicator) {
        indicator.setAttribute('aria-hidden', 'true');
    }

    document.addEventListener('comments:unread-changed', event => {
        const hasUnread = !!(event?.detail && event.detail.hasUnread);
        writeSessionStorage('hasUnreadComments', hasUnread ? 'true' : 'false');
        updateIndicator(hasUnread);
    });

    checkUnreadComments(updateIndicator).catch(error => {
        console.warn('[navbar] Failed to check unread comments:', error);
    });
}

async function checkUnreadComments(updateIndicator) {
    let token;
    const previousRaw = readSessionStorage('hasUnreadComments');
    const previousStatus = previousRaw === 'true';
    try {
        token = sessionStorage.getItem('accessToken');
    } catch (error) {
        token = null;
    }

    if (!token) {
        writeSessionStorage('hasUnreadComments', 'false');
        updateIndicator(false);
        if (previousStatus) dispatchUnreadStatus(false);
        return;
    }

    try {
        const response = await fetch('/api/comments?owned=true', {
            headers: { 'Authorization': `Bearer ${token}` },
            cache: 'no-store'
        });

        if (!response.ok) {
            if (response.status === 401) {
                removeSessionStorage('accessToken');
                removeSessionStorage('userInfo');
                writeSessionStorage('hasUnreadComments', 'false');
                updateIndicator(false);
                if (previousStatus) dispatchUnreadStatus(false);
                return;
            }
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        const hasUnread = !!data.hasUnread;
        writeSessionStorage('hasUnreadComments', hasUnread ? 'true' : 'false');
        updateIndicator(hasUnread);
        if (previousStatus !== hasUnread) {
            dispatchUnreadStatus(hasUnread);
        }
    } catch (error) {
        console.warn('[navbar] Unable to check unread comments:', error);
    }
}

async function fetchNavbarHtml() {
    if (cachedNavbarHtml) return cachedNavbarHtml;
    const response = await fetch(NAVBAR_URL, { cache: 'no-cache' });
    if (!response.ok) {
        throw new Error(`Failed to load navbar: ${response.status} ${response.statusText}`);
    }
    cachedNavbarHtml = await response.text();
    return cachedNavbarHtml;
}

async function insertNavbars() {
    const placeholders = document.querySelectorAll('[data-include-nav]');
    if (!placeholders.length) return;

    let html;
    try {
        html = await fetchNavbarHtml();
    } catch (error) {
        console.error('[navbar] Unable to load shared navigation:', error);
        return;
    }

    let firstActive = '';
    placeholders.forEach(placeholder => {
        const activeTarget = placeholder.dataset.active || '';
        if (!firstActive) firstActive = activeTarget;
        const languageMode = placeholder.dataset.language || 'flags';
        const nav = parseHtml(html);

        setActiveLink(nav, activeTarget);
        configureLanguageControls(nav, languageMode);
        applyAdminLinks(nav, getStoredUserRole());
        setupMobileToggle(nav);
        placeholder.replaceWith(nav);
        injectMobileTabBar(activeTarget);
        initializeUnreadCommentsIndicator(nav);
    });

    document.dispatchEvent(new CustomEvent('navbar:loaded'));
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', insertNavbars);
} else {
    insertNavbars();
}
