/* =========================================================
   RECORDS LAYER (loads after exam.js)
   - Edit + delete buttons on fee ledger rows and complaint logs
   ========================================================= */
(function () {
    'use strict';

    const EN = () => (typeof currentLanguage !== 'undefined' ? currentLanguage : 'mr') === 'en';
    const esc = (s) => (typeof escapeHTML === 'function' ? escapeHTML(String(s ?? '')) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    const students = () => (typeof studentsDatabase !== 'undefined' && Array.isArray(studentsDatabase)) ? studentsDatabase : [];
    const nameOf = (s) => (typeof getStudentName === 'function' ? getStudentName(s) : (typeof s.name === 'object' ? (s.name.mr || s.name.en) : s.name));
    const toast = (m, t) => (typeof createToast === 'function' ? createToast(m, t || 'success') : console.log(m));
    const save = () => { try { if (typeof saveDatabase === 'function') saveDatabase(); else localStorage.setItem('vss_students', JSON.stringify(students())); } catch (_) { } };
    const ask = (msg, ok) => { if (typeof window.vssConfirm === 'function') window.vssConfirm(msg, ok); else if (confirm(msg)) ok(); };

    /* ---------------- 3. fee ledger: edit + delete ---------------- */
    window.vssDeletePayment = function (idx) {
        if (!window.selectedStudent) return;
        const l = selectedStudent.fees.ledger[idx];
        if (!l) return;
        ask(EN() ? `Delete payment of ₹${l.amount}?` : `₹${l.amount} चे पेमेंट हटवायचे का?`, () => {
            selectedStudent.fees.ledger.splice(idx, 1);
            selectedStudent.fees.paid = Math.max(0, Number(selectedStudent.fees.paid || 0) - Number(l.amount || 0));
            save();
            if (typeof resolveProfileData === 'function') resolveProfileData();
            if (typeof renderFeesTab === 'function') renderFeesTab();
            if (typeof renderDashboardMetrics === 'function') renderDashboardMetrics();
            toast(EN() ? 'Payment deleted' : 'पेमेंट हटवले', 'danger');
        });
    };

    function patchFees() {
        if (typeof window.renderFeesTab !== 'function' || window.renderFeesTab.__vss) return;
        const orig = window.renderFeesTab;
        const wrapped = function () {
            orig.apply(this, arguments);
            const tbody = document.getElementById('payment-ledger-body');
            if (!tbody) return;
            [...tbody.querySelectorAll('tr')].forEach((tr, idx) => {
                const cell = tr.lastElementChild;
                if (!cell || cell.querySelector('[data-vss-del]')) return;
                if (tr.querySelector('.text-muted') && !tr.querySelector('code')) return;
                const b = document.createElement('button');
                b.className = 'btn-table-action delete';
                b.style.marginLeft = '6px';
                b.setAttribute('data-vss-del', '1');
                b.title = EN() ? 'Delete' : 'हटवा';
                b.innerHTML = '<i class="fa-solid fa-trash"></i>';
                b.onclick = () => window.vssDeletePayment(idx);
                cell.appendChild(b);
            });
        };
        wrapped.__vss = 1;
        window.renderFeesTab = wrapped;
    }

    /* ---------------- 4. complaints: edit + delete ---------------- */
    window.vssEditComplaint = function (idx) {
        if (!window.selectedStudent) return;
        const c = selectedStudent.complaints[idx];
        if (!c) return;
        const en = EN();
        const d = prompt(en ? 'Date (YYYY-MM-DD):' : 'दिनांक (YYYY-MM-DD):', c.date || '');
        if (d === null) return;
        const a = prompt(en ? 'Details / action taken:' : 'तपशील / केलेली कारवाई:', c.action || '');
        if (a === null) return;
        c.date = d.trim(); c.action = a.trim();
        save();
        if (typeof resolveProfileData === 'function') resolveProfileData();
        if (typeof renderIncidentLogs === 'function') renderIncidentLogs();
        toast(en ? 'Updated' : 'अद्ययावत झाले');
    };
    window.vssDeleteComplaint = function (idx) {
        if (!window.selectedStudent) return;
        ask(EN() ? 'Delete this record?' : 'ही नोंद हटवायची का?', () => {
            selectedStudent.complaints.splice(idx, 1);
            save();
            if (typeof resolveProfileData === 'function') resolveProfileData();
            if (typeof renderIncidentLogs === 'function') renderIncidentLogs();
            if (typeof renderDashboardMetrics === 'function') renderDashboardMetrics();
            toast(EN() ? 'Deleted' : 'नोंद हटवली', 'danger');
        });
    };

    function patchIncidents() {
        if (typeof window.renderIncidentLogs !== 'function' || window.renderIncidentLogs.__vss) return;
        const orig = window.renderIncidentLogs;
        const wrapped = function () {
            orig.apply(this, arguments);
            const list = document.getElementById('prof-complaints-list');
            const items = list ? [...list.children] : [];
            items.forEach((el, idx) => {
                if (!el.classList.contains('timeline-item') || el.querySelector('.vss-row-acts')) return;
                const bar = document.createElement('div');
                bar.className = 'vss-row-acts';
                bar.innerHTML = `
                    <button type="button" class="vss-mini-btn" title="${EN() ? 'Edit' : 'संपादित करा'}"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" class="vss-mini-btn danger" title="${EN() ? 'Delete' : 'हटवा'}"><i class="fa-solid fa-trash"></i></button>`;
                bar.children[0].onclick = () => window.vssEditComplaint(idx);
                bar.children[1].onclick = () => window.vssDeleteComplaint(idx);
                el.appendChild(bar);
            });
        };
        wrapped.__vss = 1;
        window.renderIncidentLogs = wrapped;
    }

    /* ---------------- boot ---------------- */
    function boot() {
        try {
            patchFees();
            patchIncidents();
        } catch (e) { console.error('records boot', e); }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 500));
    else setTimeout(boot, 500);
})();
