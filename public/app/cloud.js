/* =========================================================
   CLOUD STORE — सर्व डेटा आता database मध्ये जतन होतो
   (ब्राउझर फक्त कॅशे म्हणून वापरला जातो)
   ========================================================= */
(function () {
    'use strict';

    /* Backend API — always relative on web to avoid CORS/redirects */
    var API = (function () {
        if (typeof window !== 'undefined' && window.location) {
            var proto = window.location.protocol;
            if (proto === 'http:' || proto === 'https:') {
                return '/api/public/app/state';
            }
        }
        return 'https://admin.shantibrahmagurukulam.com/api/public/app/state';
    })();

    var CKEY = 'vss_tg_code';
    var DEFAULT_CODE = '444A1C6D';
    /* जे डेटा क्लाऊडवर ठेवायचे */
    var KEYS = [
        'vss_students', 'vss_exams', 'vss_adarsh_week', 'vss_cleared_alerts',
        'vss_data_version', 'vss_admin_profile', 'vss_lang', 'vss_users',
        'vss_default_subjects', 'vss_holidays', 'vss_special_lists_seeded_v1'
    ];
    var SCRIPTS = [
        'index.js?v=29', 'enhance.js?v=29', 'ai-chat.js?v=22', 'ai-actions.js?v=3', 'security.js?v=1',
        'records.js?v=2', 'manage.js?v=6',
        'manage2.js?v=5', 'manage3.js?v=2', 'pwa.js?v=1',
        'state-seed.js?v=2', 'students-data.js?v=2', 'students-seed.js?v=2', 'reset-demo-updates.js?v=2',
        'weekly-marks-data.js?v=3', 'weekly-marks.js?v=7', 'workspace-redesign.js?v=2',
        'star-blacklist.js?v=10', 'menu-bot.js?v=22', 'school-status.js?v=6', 'backup.js?v=6',
        'ux-upgrade.js?v=7', 'session-gate.js?v=1'
    ];


    var code = function () {
        return String(localStorage.getItem(CKEY) || DEFAULT_CODE).trim().toUpperCase();
    };

    var remoteStamp = null;   // शेवटचा server updated_at
    var saveTimer = null;
    var saving = false;
    var booted = false;
    var authPromise = null;
    var pendingSave = false;
    var saveAfterAuth = false;
    var TOKEN_KEY = 'vss_write_token';

    function collect() {
        var out = {};
        KEYS.forEach(function (k) {
            var v = localStorage.getItem(k);
            if (v !== null) out[k] = v;
        });
        return out;
    }

    var LIST_KEYS = ['vss_students', 'vss_exams'];
    function listLen(v) {
        try { var a = JSON.parse(v || 'null'); return Array.isArray(a) ? a.length : -1; } catch (_) { return -1; }
    }

    /* ---------- Security: stored-XSS filter for all synced/restored records ----------
       Student/exam text may come from the cloud, Telegram or a backup file. Neutralise HTML
       brackets in every string, and force record ids to a safe character set. */
    var CLEAN_KEYS = ['vss_students', 'vss_exams', 'vss_users', 'vss_holidays', 'vss_adarsh_week', 'vss_admin_profile'];
    function cleanDeep(v, key) {
        if (typeof v === 'string') {
            if (key === 'id') return v.replace(/[^\w.:\-]/g, '_').slice(0, 80);
            return v.replace(/</g, '\u2039').replace(/>/g, '\u203a');
        }
        if (Array.isArray(v)) return v.map(function (x) { return cleanDeep(x, key); });
        if (v && typeof v === 'object') {
            var out = {};
            Object.keys(v).forEach(function (k) {
                var nk = String(k).replace(/</g, '\u2039').replace(/>/g, '\u203a');
                out[nk] = cleanDeep(v[k], nk);
            });
            return out;
        }
        return v;
    }
    function cleanValue(k, raw) {
        if (typeof raw !== 'string' || CLEAN_KEYS.indexOf(String(k)) < 0) return raw;
        try { return JSON.stringify(cleanDeep(JSON.parse(raw), '')); } catch (_) { return raw; }
    }
    window.vssCleanValue = cleanValue;

    var needPush = false;

    function apply(data) {
        var changed = false;
        KEYS.forEach(function (k) {
            if (!Object.prototype.hasOwnProperty.call(data, k)) return;
            data[k] = cleanValue(k, data[k]);
            if (localStorage.getItem(k) === data[k]) return;
            /* रिकाम्या क्लाऊड यादीने स्थानिक डेटा कधीही पुसू नये */
            if (LIST_KEYS.indexOf(k) >= 0) {
                var remote = listLen(data[k]);
                var local = listLen(localStorage.getItem(k));
                if (remote === 0 && local > 0) { needPush = true; return; }
            }
            rawSet.call(localStorage, k, data[k]);
            changed = true;
        });
        /* क्लाऊडवर विद्यार्थी असतील तर ॲपचे "पहिल्यांदा seed/reset" थांबवा व मेमरीत लोड करा */
        if (listLen(data['vss_students']) > 0) {
            rawSet.call(localStorage, 'vss_directory_reset_v3', '1');
            try {
                if (typeof window.vssReloadFromStorage === 'function') {
                    window.vssReloadFromStorage();
                } else {
                    var parsedList = JSON.parse(data['vss_students']);
                    if (typeof studentsDatabase !== 'undefined') studentsDatabase = parsedList;
                    if (typeof window.studentsDatabase !== 'undefined') window.studentsDatabase = parsedList;
                    if (typeof renderStudentTable === 'function') renderStudentTable();
                    if (typeof renderDashboardMetrics === 'function') renderDashboardMetrics();
                }
            } catch (_) { }
        }
        return changed;
    }



    function post(payload) {
        return fetch(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        }).then(function (r) { return r.json().catch(function () { return {}; }); })
            .catch(function () { return {}; });
    }

    function status(msg) {
        if (!msg || msg.indexOf('जतन') >= 0 || msg.indexOf('त्रुटी') >= 0 || msg.indexOf('पुन्हा') >= 0) {
            return;
        }
        var el = document.getElementById('vss-cloud-status');
        if (!el) {
            el = document.createElement('div');
            el.id = 'vss-cloud-status';
            el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:99999;background:#1B3A6B;color:#fff;' +
                'padding:6px 12px;border-radius:20px;font-size:.78rem;box-shadow:0 4px 14px rgba(27,58,107,.25);' +
                'opacity:0;transition:opacity .25s;pointer-events:none';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.style.opacity = '1';
        clearTimeout(el._t);
        el._t = setTimeout(function () { el.style.opacity = '0'; }, 2200);
    }

    function isLoginOpen() {
        var el = document.getElementById('auth-container');
        return !!(el && !el.classList.contains('d-none'));
    }

    function writeToken() {
        return localStorage.getItem(TOKEN_KEY) || '';
    }

    /* लॉगिनच्या एकाच credential submission मधून cloud-write token मिळवा. */
    function authenticate(username, password) {
        if (authPromise) return authPromise;
        var u = String(username || '').trim().toLowerCase();
        var p = String(password || '').trim();
        if (!u || !p) return Promise.resolve(false);

        authPromise = post({ code: code(), action: 'auth', username: u, password: p })
            .then(function (out) {
                if (!out || !out.ok || !out.token) return false;
                localStorage.setItem(TOKEN_KEY, out.token);
                if (pendingSave) saveAfterAuth = true;
                if (saveAfterAuth) {
                    setTimeout(function () {
                        if (!isLoginOpen() && saveAfterAuth) save();
                    }, 0);
                }
                return true;
            })
            .catch(function (err) {
                console.warn('Cloud auth error:', err);
                return false;
            })
            .then(function (result) {
                authPromise = null;
                return result;
            });
        return authPromise;
    }

    /* ---------- जतन (debounced, silent background) ---------- */
    function save() {
        saveTimer = null;
        if (isLoginOpen()) { pendingSave = true; return; }
        if (authPromise) { saveAfterAuth = true; return; }
        if (saving) { pendingSave = true; return; }

        var token = writeToken();
        if (!token) {
            pendingSave = true;
            status('क्लाऊडवर जतनासाठी कृपया पुन्हा लॉगिन करा');
            return;
        }

        saving = true;
        pendingSave = false;
        saveAfterAuth = false;
        post({
            code: code(), action: 'save', data: collect(),
            token: token, base: remoteStamp
        }).then(function (out) {
            saving = false;
            if (out && out.ok) {
                remoteStamp = out.updated_at || remoteStamp;
                if (pendingSave) save();
            } else if (out && out.error === 'unauthorized') {
                localStorage.removeItem(TOKEN_KEY);
                pendingSave = true;
                status('क्लाऊडवर जतनासाठी कृपया पुन्हा लॉगिन करा');
            } else if (out && out.error === 'conflict') {
                pendingSave = true;
                status('दुसऱ्या डिव्हाइसवरून बदल आले आहेत — कृपया पान रिफ्रेश करा');
                console.warn('Cloud state conflict; local changes kept on this device.');
            } else {
                pendingSave = true;
                status('क्लाऊडवर जतन झाले नाही — पुन्हा प्रयत्न होईल');
                console.warn('Cloud state save skipped or unconfirmed:', out);
            }
        }).catch(function (err) {
            saving = false;
            pendingSave = true;
            console.warn('Cloud state save error:', err);
        });
    }

    function schedule() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 1200);
    }

    /* ---------- localStorage वर लक्ष (Storage.prototype वर patch) ---------- */
    var rawSet = Storage.prototype.setItem;
    var rawRemove = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (k, v) {
        rawSet.call(this, k, this === window.localStorage ? cleanValue(k, v) : v);
        if (booted && this === window.localStorage && KEYS.indexOf(String(k)) >= 0) schedule();
    };
    Storage.prototype.removeItem = function (k) {
        rawRemove.call(this, k);
        if (booted && this === window.localStorage && KEYS.indexOf(String(k)) >= 0) schedule();
    };

    /* ---------- क्लाऊडवरील बदल (उदा. Telegram) ---------- */
    function refresh() {
        if (saving || saveTimer || authPromise || isLoginOpen()) return Promise.resolve();
        if (pendingSave && writeToken()) { save(); return Promise.resolve(); }
        return post({ code: code(), action: 'load' }).then(function (out) {
            if (!out || !out.ok || !out.data) return;
            if (out.updated_at && out.updated_at === remoteStamp) return;
            remoteStamp = out.updated_at || remoteStamp;
            if (!apply(out.data)) return;
            status('📥 नवीन अपडेट आले — पान रिफ्रेश होत आहे');
            setTimeout(function () { location.reload(); }, 900);
        });
    }


    /* ---------- सुरुवात: आधी क्लाऊडवरून डेटा, मग ॲप सुरू ---------- */
    function loadScripts() {
        /* स्क्रिप्ट उशिरा लोड होत असल्याने DOMContentLoaded आधीच झालेला असतो —
           म्हणून तो listener लगेच चालवा. */
        var rawAdd = document.addEventListener.bind(document);
        document.addEventListener = function (type, fn, opts) {
            if (type === 'DOMContentLoaded' && document.readyState !== 'loading') {
                setTimeout(function () { try { fn.call(document, new Event('DOMContentLoaded')); } catch (e) { console.error(e); } }, 0);
                return;
            }
            return rawAdd(type, fn, opts);
        };

        function finish() {
            booted = true;
            if (localStorage.getItem('vss_demo_updates_pending_sync') === '1') {
                localStorage.removeItem('vss_demo_updates_pending_sync');
                save();
            }
            try {
                if (typeof window.vssReloadFromStorage === 'function') {
                    window.vssReloadFromStorage();
                } else {
                    var raw = localStorage.getItem('vss_students');
                    if (raw) {
                        var list = JSON.parse(raw);
                        if (Array.isArray(list) && list.length > 0) {
                            if (typeof studentsDatabase !== 'undefined') studentsDatabase = list;
                            if (typeof window.studentsDatabase !== 'undefined') window.studentsDatabase = list;
                            if (typeof renderStudentTable === 'function') renderStudentTable();
                            if (typeof renderDashboardMetrics === 'function') renderDashboardMetrics();
                        }
                    }
                }
            } catch (_) { }
            setInterval(refresh, 15000);
        }

        /* Existing cloud/local records make the 1.2 MB first-run seed files unnecessary. */
        var hasStudents = listLen(localStorage.getItem('vss_students')) > 0;
        var sources = SCRIPTS.filter(function (src) {
            return !hasStudents || !/^(state-seed|students-data|students-seed)\.js/.test(src);
        });
        var remaining = sources.length;
        if (!remaining) { finish(); return; }

        /* Download in parallel; async=false preserves the original execution order. */
        sources.forEach(function (src) {
            var s = document.createElement('script');
            var settled = false;
            s.src = src;
            s.async = false;
            function done() {
                if (settled) return;
                settled = true;
                remaining--;
                if (!remaining) finish();
            }
            s.onload = done;
            s.onerror = done;
            document.body.appendChild(s);
        });
    }


    post({ code: code(), action: 'load' })
        .then(function (out) {
            if (out && out.ok && out.data && Object.keys(out.data).length) {
                remoteStamp = out.updated_at || null;
                apply(out.data);
                if (needPush) setTimeout(function () { save(); }, 3000);
            } else {
                /* पहिल्यांदा — सध्याचा ब्राउझर डेटा क्लाऊडवर पाठवा */
                return post({ code: code(), action: 'save', data: collect() }).then(function (o) {
                    if (o && o.ok) remoteStamp = o.updated_at || null;
                });
            }
        })
        .catch(function () { })
        .then(loadScripts, loadScripts);

    window.vssCloud = { save: save, refresh: refresh, authenticate: authenticate };
})();
