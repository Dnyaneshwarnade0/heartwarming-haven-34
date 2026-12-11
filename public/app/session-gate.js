/* Strict portal entry gate. The application stays unavailable until a login flow sets currentUser. */
(function () {
    'use strict';

    const get = (id) => document.getElementById(id);
    const signedIn = () => typeof currentUser !== 'undefined' && Boolean(currentUser && currentUser.username);

    function setAppLocked(locked) {
        const app = get('app-container');
        if (app) {
            app.inert = locked;
            if (locked) {
                app.setAttribute('inert', '');
                app.setAttribute('aria-hidden', 'true');
            } else {
                app.removeAttribute('inert');
                app.removeAttribute('aria-hidden');
            }
        }
        document.documentElement.classList.toggle('vss-authenticated', !locked);
    }

    function enforce() {
        if (signedIn()) return;
        setAppLocked(true);
        get('app-container')?.classList.add('d-none');
        get('mobile-bottom-nav')?.classList.add('d-none');
        get('ai-chat-panel')?.classList.add('d-none');
        const fab = get('ai-chat-fab');
        if (fab) {
            fab.classList.add('d-none');
            fab.style.display = 'none';
        }
        get('auth-container')?.classList.remove('d-none');
    }

    function wrapLoginFunctions() {
        if (typeof window.showLoginScreen === 'function' && !window.showLoginScreen.__sessionGate) {
            const showLogin = window.showLoginScreen;
            const wrappedShow = function () {
                const result = showLogin.apply(this, arguments);
                enforce();
                return result;
            };
            wrappedShow.__sessionGate = true;
            window.showLoginScreen = wrappedShow;
        }

        if (typeof window.hideLoginScreen === 'function' && !window.hideLoginScreen.__sessionGate) {
            const hideLogin = window.hideLoginScreen;
            const wrappedHide = function () {
                if (!signedIn()) {
                    enforce();
                    return;
                }
                setAppLocked(false);
                return hideLogin.apply(this, arguments);
            };
            wrappedHide.__sessionGate = true;
            window.hideLoginScreen = wrappedHide;
        }

        if (typeof window.launchApp === 'function' && !window.launchApp.__sessionGate) {
            const launch = window.launchApp;
            const wrappedLaunch = function () {
                if (!signedIn()) {
                    enforce();
                    return;
                }
                const result = launch.apply(this, arguments);
                setAppLocked(false);
                if (typeof window.vssUxRefresh === 'function') window.vssUxRefresh();
                return result;
            };
            wrappedLaunch.__sessionGate = true;
            window.launchApp = wrappedLaunch;
        }
    }

    wrapLoginFunctions();
    enforce();

    const app = get('app-container');
    if (app) {
        new MutationObserver(() => {
            /* Only react to an attempted unlock; do not repeatedly write the same class. */
            if (!signedIn() && !app.classList.contains('d-none')) enforce();
        }).observe(app, { attributes: true, attributeFilter: ['class'] });
    }

    window.vssSessionGate = { enforce: enforce };
})();
