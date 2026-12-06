/* =========================================================
   PHANTOM PORTFOLIO — interaksi
   ========================================================= */
(function () {
  "use strict";

  /* ---------- LOADER ---------- */
  window.addEventListener("load", function () {
    setTimeout(function () {
      document.getElementById("loader").classList.add("done");
    }, 1500);
  });

  /* ---------- HERO CARD 3D: photocard (CSS 3D, tilt mengikuti cursor) ---------- */

  /* klik kartu -> flip maju/mundur (front <-> info) */
  window.flipCard = function (wrap) {
    wrap.classList.toggle("flipped");
    if (wrap.classList.contains("flipped")) {
      wrap.style.transform = "";
      wrap.classList.remove("is-tilting");
    }
  };

  /* aksesibilitas keyboard untuk flip kartu */
  var cardWrapEl = document.querySelector(".card-wrap");
  if (cardWrapEl) {
    cardWrapEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        window.flipCard(cardWrapEl);
      }
    });
  }

  /* tilt 3D mengikuti cursor + shine mengikuti posisi pointer */
  (function () {
    var stage = document.getElementById("cardStage");
    if (!stage) return;
    var wrap = stage.querySelector(".card-wrap");
    var card = stage.querySelector(".card");
    if (!wrap || !card) return;

    function update(e) {
      /* kartu yang sedang terflip: jangan di-tilt, biar flip utuh */
      if (wrap.classList.contains("flipped")) return;
      var r = stage.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width;   // 0..1
      var y = (e.clientY - r.top) / r.height;   // 0..1
      var cx = x - 0.5, cy = y - 0.5;
      /* makin dekat pointer ke kartu, makin kuat kemiringannya */
      /* tilt pada .card-wrap supaya transform flip (.card) tidak terganggu */
      wrap.style.transform =
        "rotateX(" + (-cy * 18).toFixed(2) + "deg) rotateY(" +
        (cx * 22).toFixed(2) + "deg)";
      /* glow/shine mengikuti pointer */
      wrap.style.setProperty("--px", (x * 100).toFixed(1) + "%");
      wrap.style.setProperty("--py", (y * 100).toFixed(1) + "%");
      wrap.classList.add("is-tilting");
    }

    function reset() {
      /* jangan hilangkan tilt kalau sedang terflip */
      if (!wrap.classList.contains("flipped")) {
        wrap.style.transform = "";
      }
      wrap.classList.remove("is-tilting");
    }

    stage.addEventListener("pointermove", update);
    stage.addEventListener("pointerenter", update);
    stage.addEventListener("pointerleave", reset);
  })();

  /* ---------- REVEAL on scroll ---------- */
  var reveal = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      reveal.unobserve(e.target);
    });
  }, { threshold: 0.05, rootMargin: "0px 0px -20px 0px" });

  document.querySelectorAll("[data-rev], .timeline-item").forEach(function (el, i) {
    el.style.transitionDelay = (i % 6) * 0.05 + "s";
    reveal.observe(el);
  });

  /* ---------- ACTIVE TAB + SECTION REVEAL + PARALLAX ---------- */
  var tabs = document.querySelectorAll(".tab");
  var tabByHref = {};
  tabs.forEach(function (t) { tabByHref[t.getAttribute("href")] = t; });
  var panels = document.querySelectorAll(".panel");
  var progress = document.getElementById("progress");
  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var panelReveal = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("in-view");
      panelReveal.unobserve(e.target);
    });
  }, { threshold: 0.02, rootMargin: "0px 0px -30px 0px" });
  panels.forEach(function (p) { panelReveal.observe(p); });

  var spy = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        tabs.forEach(function (t) { t.classList.remove("active"); });
        var t = tabByHref["#" + e.target.id];
        if (t) t.classList.add("active");
      }
    });
  }, { rootMargin: "-35% 0px -50% 0px", threshold: 0 });
  panels.forEach(function (p) { spy.observe(p); });

  function updateParallax() {
    if (reducedMotion) return;
    var vh = window.innerHeight || 800;
    panels.forEach(function (p) {
      var r = p.getBoundingClientRect();
      if (r.bottom < -120 || r.top > vh + 120) return;
      var offset = ((r.top + r.height * 0.5) - vh * 0.5) / vh;
      if (offset < -1) offset = -1;
      if (offset > 1) offset = 1;
      p.style.setProperty("--scroll-y", offset.toFixed(3));
    });
  }
  updateParallax();

  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var h = document.documentElement;
      var pct = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100;
      progress.style.width = pct + "%";
      updateParallax();
      ticking = false;
    });
  }, { passive: true });

  /* ---------- SMOOTH TAB CLICK + MOBILE DRAWER ---------- */
  var topbar = document.getElementById("topbar");
  var navToggle = document.getElementById("navToggle");
  function setNavOpen(open) {
    if (!topbar || !navToggle) return;
    topbar.classList.toggle("nav-open", open);
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (navToggle) {
    navToggle.addEventListener("click", function () {
      setNavOpen(!topbar.classList.contains("nav-open"));
    });
  }

  var wipe = document.getElementById("wipe");
  tabs.forEach(function (t) {
    t.addEventListener("click", function (ev) {
      ev.preventDefault();
      setNavOpen(false);
      var target = document.querySelector(t.getAttribute("href"));
      if (!target) return;
      /* transisi slash P5X: sapuan merah saat pindah section */
      wipe.classList.remove("go");
      void wipe.offsetWidth;
      wipe.classList.add("go");
      setTimeout(function () { target.scrollIntoView({ behavior: "smooth" }); }, 250);
    });
  });

  /* ---------- ABILITIES animate on view ---------- */
  var abilityObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        abilityObserver.unobserve(e.target);
      }
    });
  }, { threshold: 0.35 });
  document.querySelectorAll(".ability").forEach(function (s) { abilityObserver.observe(s); });

  /* ---------- POSTER DETAIL (lightbox) ---------- */
  (function () {
    var pv = document.getElementById("posterView");
    var grid = document.getElementById("posterGrid");
    if (!pv || !grid) return;
    var img = document.getElementById("pvImg");
    var t = document.getElementById("pvTitle");
    var tg = document.getElementById("pvTag");
    var d = document.getElementById("pvDesc");
    var y = document.getElementById("pvYear");
    var c = document.getElementById("pvCat");
    var open = document.getElementById("pvOpen");
    var lastFocus = null;

    function show(btn) {
      var src = btn.getAttribute("data-poster");
      img.src = src; img.alt = btn.getAttribute("data-title") || "";
      t.textContent = btn.getAttribute("data-title") || "";
      tg.textContent = btn.getAttribute("data-tag") || "POSTER";
      d.textContent = btn.getAttribute("data-desc") || "";
      y.textContent = btn.getAttribute("data-year") || "";
      c.textContent = ((btn.getAttribute("data-tag") || "").split("·")[1] || "VISUAL").trim();
      open.href = src;
      lastFocus = btn;
      pv.hidden = false;
      document.body.style.overflow = "hidden";
      pv.querySelector(".pv-x").focus();
    }
    function hide() {
      pv.hidden = true;
      document.body.style.overflow = "";
      if (lastFocus) lastFocus.focus();
    }

    grid.addEventListener("click", function (e) {
      var btn = e.target.closest(".poster-card");
      if (btn) show(btn);
    });
    var expGal = document.getElementById("expGallery");
    if (expGal) {
      expGal.addEventListener("click", function (e) {
        var btn = e.target.closest(".exp-shot");
        if (btn) show(btn);
      });
    }
    pv.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) hide();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !pv.hidden) hide();
    });
  })();

  /* ---------- CONTACT FORM (demo only) ---------- */
  window.fake = function (ev) {
    ev.preventDefault();
    var msg = document.getElementById("formMsg");
    msg.textContent = "// PESAN TERKIRIM. NOTHING MORE TO SAY.";
    ev.target.reset();
    setTimeout(function () { msg.textContent = ""; }, 4000);
    return false;
  };

  /* ---------- KEYBOARD NAV (arrow up/down antar section) ---------- */
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && topbar && topbar.classList.contains("nav-open")) {
      setNavOpen(false);
      return;
    }
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    if (ev.target && ev.target.closest("input, textarea, select")) return;
    var pvEl = document.getElementById("posterView");
    if (pvEl && !pvEl.hidden) return;
    var ids = ["home", "about", "skills", "works", "visual", "experience", "contact"];
    var cur = 0;
    ids.forEach(function (id, i) {
      var r = document.getElementById(id).getBoundingClientRect();
      if (r.top <= 80) cur = i;
    });
    var next = cur + (ev.key === "ArrowDown" ? 1 : -1);
    if (ids[next]) {
      document.getElementById(ids[next]).scrollIntoView({ behavior: "smooth" });
      ev.preventDefault();
    }
  });
})();
