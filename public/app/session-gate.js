/* Strict portal gate and safe dashboard bootstrap. */
(function () {
  "use strict";

  const get = (id) => document.getElementById(id);
  const signedIn = () => typeof currentUser !== "undefined" && Boolean(currentUser && currentUser.username);

  function lockPortal() {
    const app = get("app-container");
    if (app) {
      app.inert = true;
      app.setAttribute("inert", "");
      app.setAttribute("aria-hidden", "true");
      app.classList.add("d-none");
    }
    get("mobile-bottom-nav")?.classList.add("d-none");
    get("ai-chat-panel")?.classList.add("d-none");
    const fab = get("ai-chat-fab");
    if (fab) {
      fab.classList.add("d-none");
      fab.style.display = "none";
    }
    document.documentElement.classList.remove("vss-authenticated");
    document.body.classList.remove("modal-open");
    document.querySelectorAll(".modal.active, .overlay.active").forEach((el) => el.classList.remove("active"));
    get("auth-container")?.classList.remove("d-none");
  }

  function unlockPortal() {
    const app = get("app-container");
    if (app) {
      app.inert = false;
      app.removeAttribute("inert");
      app.removeAttribute("aria-hidden");
    }
    document.documentElement.classList.add("vss-authenticated");
  }

  function normaliseStudent(student) {
    if (!student || typeof student !== "object") return null;
    student.fees = student.fees && typeof student.fees === "object" ? student.fees : {};
    student.fees.total = Number(student.fees.total || 0);
    student.fees.paid = Number(student.fees.paid || 0);
    student.fees.ledger = Array.isArray(student.fees.ledger) ? student.fees.ledger : [];
    student.complaints = Array.isArray(student.complaints) ? student.complaints : [];
    student.subjects = student.subjects && typeof student.subjects === "object" ? student.subjects : {};
    return student;
  }

  function protectDashboard() {
    const original = window.renderDashboardMetrics;
    if (typeof original !== "function" || original.__vssSafeDashboard) return;
    const safe = function () {
      try {
        const list = Array.isArray(window.studentsDatabase)
          ? window.studentsDatabase
          : typeof studentsDatabase !== "undefined" && Array.isArray(studentsDatabase)
            ? studentsDatabase
            : [];
        list.forEach(normaliseStudent);
        return original.apply(this, arguments);
      } catch (error) {
        console.error("Dashboard render skipped safely:", error);
        const total = get("stat-total-students");
        if (total) total.textContent = "0";
      }
    };
    safe.__vssSafeDashboard = true;
    window.renderDashboardMetrics = safe;
  }

  function wrapLoginFunctions() {
    if (typeof window.showLoginScreen === "function" && !window.showLoginScreen.__vssGate) {
      const showLogin = window.showLoginScreen;
      const wrappedShow = function () {
        const result = showLogin.apply(this, arguments);
        lockPortal();
        return result;
      };
      wrappedShow.__vssGate = true;
      window.showLoginScreen = wrappedShow;
    }

    if (typeof window.hideLoginScreen === "function" && !window.hideLoginScreen.__vssGate) {
      const hideLogin = window.hideLoginScreen;
      const wrappedHide = function () {
        if (!signedIn()) {
          lockPortal();
          return;
        }
        unlockPortal();
        return hideLogin.apply(this, arguments);
      };
      wrappedHide.__vssGate = true;
      window.hideLoginScreen = wrappedHide;
    }

    if (typeof window.launchApp === "function" && !window.launchApp.__vssGate) {
      const launch = window.launchApp;
      const wrappedLaunch = function () {
        if (!signedIn()) {
          lockPortal();
          return;
        }
        protectDashboard();
        const result = launch.apply(this, arguments);
        unlockPortal();
        if (typeof window.vssUxRefresh === "function") window.vssUxRefresh();
        return result;
      };
      wrappedLaunch.__vssGate = true;
      window.launchApp = wrappedLaunch;
    }
  }

  wrapLoginFunctions();
  protectDashboard();
  if (!signedIn()) lockPortal();
  else unlockPortal();

  const app = get("app-container");
  if (app) {
    new MutationObserver(() => {
      if (!signedIn() && !app.classList.contains("d-none")) lockPortal();
    }).observe(app, { attributes: true, attributeFilter: ["class"] });
  }

  window.vssSessionGate = { enforce: lockPortal, protectDashboard };
})();
