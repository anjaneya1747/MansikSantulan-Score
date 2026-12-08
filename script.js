/* =====================================================================
   MansikSantulan — front-end logic
   - UI effects: page loader, reveal-on-scroll, parallax, tilt, ripples
   - Multi-step assessment form with validation
   - FastAPI integration (POST /predict) and results dashboard
   ===================================================================== */

/* ---------- 1. Configuration ---------- */

// Address of the FastAPI backend.
// The page is normally served by FastAPI itself (on Render or at http://127.0.0.1:8000),
// so call the same server it came from. Only when it is opened from Live Server (port 5500)
// or as a file do we call the local uvicorn on 127.0.0.1:8000.
const API_BASE_URL =
  window.location.protocol === "file:" || window.location.port === "5500"
    ? "http://127.0.0.1:8000"
    : window.location.origin;
const PREDICT_URL = `${API_BASE_URL}/predict`;
const REQUEST_TIMEOUT_MS = 20000;

// Platforms accepted by the backend (must match the Literal[...] in main.py exactly).
const PLATFORMS = [
  { value: "Facebook", short: "f", color: "#1877f2" },
  { value: "LinkedIn", short: "in", color: "#0a66c2" },
  { value: "Instagram", short: "IG", color: "linear-gradient(45deg,#f9a825,#e1306c,#833ab4)" },
  { value: "Snapchat", short: "S", color: "#f7c500" },
  { value: "Twitter", short: "X", color: "#14171a" },
  { value: "YouTube", short: "▶", color: "#ff0000" },
  { value: "TikTok", short: "♪", color: "#111111" },
  { value: "LINE", short: "L", color: "#06c755" },
  { value: "KakaoTalk", short: "K", color: "#3c1e1e" },
  { value: "VKontakte", short: "vk", color: "#0077ff" },
  { value: "WhatsApp", short: "W", color: "#25d366" },
  { value: "WeChat", short: "微", color: "#09b83e" },
];

// The model groups countries: these are its top countries, everything else becomes "Other".
// Spelling must match the training data, so we normalise what the user types to these names.
const MODEL_COUNTRIES = ["India", "USA", "Canada", "Australia", "UK", "Germany", "Mexico", "Turkey", "France"];
const OTHER_COUNTRIES = [
  "Argentina", "Bangladesh", "Belgium", "Brazil", "Chile", "China", "Colombia", "Denmark", "Egypt",
  "Finland", "Greece", "Indonesia", "Ireland", "Israel", "Italy", "Japan", "Kenya", "Malaysia",
  "Nepal", "Netherlands", "New Zealand", "Nigeria", "Norway", "Pakistan", "Philippines", "Poland",
  "Portugal", "Russia", "Saudi Arabia", "Singapore", "South Africa", "South Korea", "Spain",
  "Sri Lanka", "Sweden", "Switzerland", "Thailand", "UAE", "Ukraine", "Vietnam",
];
// Common alternative spellings mapped to the names the model knows.
const COUNTRY_ALIASES = {
  "united states": "USA", "united states of america": "USA", "us": "USA", "america": "USA", "u.s.a": "USA", "u.s.": "USA",
  "united kingdom": "UK", "great britain": "UK", "britain": "UK", "england": "UK", "u.k.": "UK",
  "bharat": "India", "türkiye": "Turkey", "turkiye": "Turkey", "deutschland": "Germany",
};

const STEP_COUNT = 4;
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasFinePointer = window.matchMedia("(pointer: fine)").matches;

/* ---------- 2. Small helpers ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Show a short message at the bottom of the screen. */
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
}

/** Read the selected value of a radio group (or "" if nothing is chosen). */
function getRadio(name) {
  const checked = $(`input[name="${name}"]:checked`);
  return checked ? checked.value : "";
}

/** Convert a text box value to a number, or NaN if it is empty / not a number. */
function toNumber(value) {
  if (value === null || String(value).trim() === "") return NaN;
  return Number(value);
}

/** Format hours nicely: 7 -> "7 hrs", 1 -> "1 hr", 5.5 -> "5.5 hrs". */
function formatHours(h) {
  const n = Math.round(h * 10) / 10;
  return `${n} ${n === 1 ? "hr" : "hrs"}`;
}

/* ---------- 3. Page loader ---------- */

/** Hide the full-screen loader once the page (fonts, styles) has loaded. */
function initPageLoader() {
  const loader = $("#pageLoader");
  const started = performance.now();
  document.body.classList.add("is-loading");

  const hide = () => {
    // keep the breathing animation on screen for at least ~900ms so it doesn't flash
    const wait = Math.max(0, 900 - (performance.now() - started));
    setTimeout(() => {
      loader.classList.add("is-done");
      document.body.classList.remove("is-loading");
      // reveal hero elements that are already in view
      $$(".hero .reveal").forEach((el) => el.classList.add("is-visible"));
      animateCounters();
    }, wait);
  };

  if (document.readyState === "complete") hide();
  else window.addEventListener("load", hide, { once: true });
  // safety net: never block the page for more than 4 seconds
  setTimeout(hide, 4000);
}

/* ---------- 4. Navigation ---------- */

/** Sticky navbar style, mobile menu, active link highlighting and scroll progress. */
function initNavigation() {
  const navbar = $("#navbar");
  const toggle = $("#navToggle");
  const links = $("#navLinks");
  const progress = $("#scrollProgress");

  const closeMenu = () => {
    links.classList.remove("open");
    navbar.classList.remove("menu-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open menu");
  };

  toggle.addEventListener("click", () => {
    const open = !links.classList.contains("open");
    links.classList.toggle("open", open);
    navbar.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });

  // Every in-page link: smooth scroll (CSS handles it) + close the mobile menu
  $$("[data-nav]").forEach((link) => link.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
  document.addEventListener("click", (e) => {
    if (links.classList.contains("open") && !navbar.contains(e.target)) closeMenu();
  });

  // Navbar background + scroll progress bar
  const onScroll = () => {
    const y = window.scrollY;
    navbar.classList.toggle("is-scrolled", y > 20);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Highlight the nav link of the section currently on screen
  const navLinks = $$(".nav-link");
  const sections = ["home", "about", "assessment"].map((id) => document.getElementById(id));
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === `#${entry.target.id}`));
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  sections.forEach((s) => observer.observe(s));
}

/* ---------- 5. Visual effects ---------- */

/** Fade/slide elements in when they scroll into view. */
function initReveal() {
  const items = $$(".reveal:not(.hero .reveal)");
  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
  );
  items.forEach((el) => observer.observe(el));
}

/** Count up the hero statistics (0 -> 5000 etc.). */
function animateCounters() {
  $$("[data-count]").forEach((el) => {
    const target = Number(el.dataset.count);
    const duration = prefersReducedMotion ? 0 : 1600;
    const start = performance.now();
    const tick = (now) => {
      const p = duration ? Math.min(1, (now - start) / duration) : 1;
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString();
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * Parallax:
 *  - background blobs move at different speeds while scrolling (data-parallax)
 *  - hero illustration layers follow the mouse at different depths (data-depth)
 *  - the whole hero illustration drifts slightly on scroll
 */
function initParallax() {
  if (prefersReducedMotion) return;

  const blobs = $$("[data-parallax]");
  const visual = $("#heroVisual");
  const layers = visual ? $$("[data-depth]", visual) : [];
  let mouseX = 0, mouseY = 0;   // -0.5 .. 0.5 relative to the hero visual
  let ticking = false;

  const render = () => {
    const y = window.scrollY;
    blobs.forEach((b) => {
      b.style.transform = `translate3d(0, ${y * Number(b.dataset.parallax)}px, 0)`;
    });
    // hero layers: mouse offset + scroll offset (deeper layers move more)
    if (y < window.innerHeight * 1.2) {
      layers.forEach((layer) => {
        const depth = Number(layer.dataset.depth);
        const tx = mouseX * depth;
        const ty = mouseY * depth - y * depth * 0.004;
        layer.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      });
    }
    ticking = false;
  };

  const requestRender = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(render); }
  };

  window.addEventListener("scroll", requestRender, { passive: true });

  if (hasFinePointer && visual) {
    const hero = $("#home");
    hero.addEventListener("mousemove", (e) => {
      const rect = visual.getBoundingClientRect();
      mouseX = (e.clientX - (rect.left + rect.width / 2)) / rect.width;
      mouseY = (e.clientY - (rect.top + rect.height / 2)) / rect.height;
      mouseX = Math.max(-0.6, Math.min(0.6, mouseX));
      mouseY = Math.max(-0.6, Math.min(0.6, mouseY));
      requestRender();
    });
    hero.addEventListener("mouseleave", () => { mouseX = 0; mouseY = 0; requestRender(); });
  }
  render();
}

/** 3D tilt + cursor-following glow on cards with the .tilt class. */
function initTilt() {
  if (prefersReducedMotion || !hasFinePointer) return;
  $$(".tilt").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${px * 100}%`);
      card.style.setProperty("--my", `${py * 100}%`);
      card.style.transform = `perspective(900px) rotateX(${(0.5 - py) * 8}deg) rotateY(${(px - 0.5) * 8}deg) translateY(-6px)`;
    });
    card.addEventListener("mouseleave", () => { card.style.transform = ""; });
  });
}

/** Material-style ripple when any button is clicked. */
function initRipples() {
  document.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest(".btn");
    if (!btn || btn.disabled) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(ripple);
    ripple.addEventListener("animationend", () => ripple.remove());
  });
}

/* ---------- 6. Assessment form ---------- */

const form = $("#assessmentForm");
const steps = $$(".step", form);
const prevBtn = $("#prevBtn");
const nextBtn = $("#nextBtn");
const submitBtn = $("#submitBtn");
let currentStep = 0;

/** Build platform chips and country suggestions from the lists above. */
function buildDynamicFields() {
  const platformWrap = $("#platformChips");
  PLATFORMS.forEach((p) => {
    const label = document.createElement("label");
    label.className = "chip";
    label.innerHTML = `
      <input type="radio" name="Most_Used_Platform" value="${p.value}" />
      <span><i class="platform-icon" style="background:${p.color}">${p.short}</i>${p.value}</span>`;
    platformWrap.appendChild(label);
  });

  initCountryCombo();
}

/**
 * Custom country dropdown.
 * - Click the field or the arrow to open the list
 * - Type to filter; ↑ / ↓ to move, Enter to pick, Esc to close
 * - Any country not in the list can still be typed (the model treats it as "Other")
 */
function initCountryCombo() {
  const combo = $("#countryCombo");
  const input = $("#country");
  const list = $("#countryList");
  const toggle = $("#countryToggle");
  let options = [];        // option <li> elements currently shown
  let highlighted = -1;    // index in `options` selected with the keyboard

  const addGroup = (title) => {
    const li = document.createElement("li");
    li.className = "combo__group";
    li.setAttribute("role", "presentation");
    li.textContent = title;
    list.appendChild(li);
  };

  const addOption = (name, note) => {
    const li = document.createElement("li");
    li.className = "combo__option";
    li.setAttribute("role", "option");
    li.dataset.value = name;
    li.setAttribute("aria-selected", String(input.value.trim().toLowerCase() === name.toLowerCase()));
    li.textContent = name;
    if (note) {
      const small = document.createElement("small");
      small.textContent = note;
      li.appendChild(small);
    }
    // mousedown (not click) so the input doesn't lose focus and close the list first
    li.addEventListener("mousedown", (e) => {
      e.preventDefault();
      choose(name);
    });
    list.appendChild(li);
    options.push(li);
  };

  /** Rebuild the list for the current search text. */
  const render = () => {
    const query = input.value.trim().toLowerCase();
    // when the box already holds an exact country, show the full list instead of one item
    const exact = [...MODEL_COUNTRIES, ...OTHER_COUNTRIES].some((c) => c.toLowerCase() === query);
    const match = (c) => !query || exact || c.toLowerCase().includes(query);
    list.innerHTML = "";
    options = [];
    highlighted = -1;

    const top = MODEL_COUNTRIES.filter(match);
    const others = OTHER_COUNTRIES.filter(match);
    if (top.length) { addGroup("Popular"); top.forEach((c) => addOption(c)); }
    if (others.length) { addGroup("More countries"); others.forEach((c) => addOption(c)); }
    if (!top.length && !others.length) {
      if (query) addOption(normaliseCountry(input.value), "use this");
      else {
        const li = document.createElement("li");
        li.className = "combo__empty";
        li.textContent = "No countries found";
        list.appendChild(li);
      }
    }
  };

  const open = () => {
    render();
    combo.classList.add("open");
    input.setAttribute("aria-expanded", "true");
    const selected = options.find((o) => o.getAttribute("aria-selected") === "true");
    if (selected) selected.scrollIntoView({ block: "nearest" });
  };

  const close = () => {
    combo.classList.remove("open");
    input.setAttribute("aria-expanded", "false");
  };

  const choose = (name) => {
    input.value = name;
    clearError(input);
    close();
  };

  const moveHighlight = (step) => {
    if (!options.length) return;
    if (highlighted >= 0) options[highlighted].classList.remove("highlight");
    highlighted = (highlighted + step + options.length) % options.length;
    options[highlighted].classList.add("highlight");
    options[highlighted].scrollIntoView({ block: "nearest" });
  };

  input.addEventListener("focus", open);
  input.addEventListener("click", () => { if (!combo.classList.contains("open")) open(); });
  input.addEventListener("input", open);
  input.addEventListener("blur", () => setTimeout(close, 120));

  toggle.addEventListener("mousedown", (e) => {
    e.preventDefault(); // keep focus in the input
    if (combo.classList.contains("open")) close();
    else { input.focus(); open(); }
  });

  input.addEventListener("keydown", (e) => {
    const isOpen = combo.classList.contains("open");
    if (e.key === "ArrowDown") { e.preventDefault(); if (!isOpen) open(); moveHighlight(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (!isOpen) open(); moveHighlight(-1); }
    else if (e.key === "Enter" && isOpen && highlighted >= 0) {
      e.preventDefault();
      e.stopPropagation(); // don't trigger "Next step"
      choose(options[highlighted].dataset.value);
    } else if (e.key === "Escape" && isOpen) { e.stopPropagation(); close(); }
    else if (e.key === "Tab") close();
  });
}

/**
 * Normalise the typed country so it matches the model's spelling.
 * "india" -> "India", "united states" -> "USA". Unknown countries are kept as typed (title-cased).
 */
function normaliseCountry(raw) {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return "";
  const lower = text.toLowerCase();
  if (COUNTRY_ALIASES[lower]) return COUNTRY_ALIASES[lower];
  const known = [...MODEL_COUNTRIES, ...OTHER_COUNTRIES].find((c) => c.toLowerCase() === lower);
  if (known) return known;
  return text.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
}

/** Keep each range slider and its number box in sync, and paint the slider fill. */
function initRangeSync() {
  $$(".range").forEach((range) => {
    const number = document.getElementById(range.dataset.sync);
    const paint = () => {
      const pct = ((range.value - range.min) / (range.max - range.min)) * 100;
      range.style.setProperty("--fill", `${pct}%`);
    };
    range.addEventListener("input", () => {
      number.value = range.value;
      paint();
      clearError(number);
      updateDayBar();
    });
    number.addEventListener("input", () => {
      const n = toNumber(number.value);
      if (!Number.isNaN(n)) range.value = Math.min(24, Math.max(0, n));
      paint();
      updateDayBar();
    });
    paint();
  });

  // +/- buttons for daily unlocks
  $$("[data-step-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.stepTarget);
      const current = toNumber(input.value);
      const next = Math.max(0, (Number.isNaN(current) ? 0 : current) + Number(btn.dataset.stepBy));
      input.value = Math.round(next);
      clearError(input);
    });
  });
}

/** Update the coloured 24-hour bar in step 3. */
function updateDayBar() {
  const sleep = Math.max(0, toNumber($("#sleep").value) || 0);
  const study = Math.max(0, toNumber($("#study").value) || 0);
  const move = Math.max(0, toNumber($("#activity").value) || 0);
  const screen = Math.max(0, toNumber($("#usage").value) || 0);
  const total = sleep + study + move + screen;
  const scale = Math.max(24, total);

  $("#segSleep").style.width = `${(sleep / scale) * 100}%`;
  $("#segStudy").style.width = `${(study / scale) * 100}%`;
  $("#segMove").style.width = `${(move / scale) * 100}%`;
  $("#segScreen").style.width = `${(screen / scale) * 100}%`;

  const free = 24 - total;
  const bar = $(".daybar");
  const core = sleep + study + move;
  bar.classList.toggle("over", core > 24);
  $("#freeHours").textContent =
    core > 24 ? "Sleep + study + activity exceed 24 hrs"
    : free >= 0 ? `≈ ${formatHours(free)} for everything else`
    : "Some activities overlap with screen time — that's okay";
}

/* ----- Validation ----- */

/** Show an error message under a field and highlight it. */
function setError(key, message) {
  const errorEl = $(`[data-error-for="${key}"]`);
  if (!errorEl) return;
  errorEl.textContent = message;
  errorEl.classList.add("show");
  const field = errorEl.closest(".field");
  if (field) {
    field.classList.add("has-error");
    field.classList.remove("shake");
    void field.offsetWidth; // restart the shake animation
    field.classList.add("shake");
  }
}

/** Remove the error message of the field that contains `input`. */
function clearError(input) {
  const field = input.closest(".field");
  if (!field) return;
  field.classList.remove("has-error", "shake");
  const errorEl = $(".field__error", field);
  if (errorEl) errorEl.classList.remove("show");
}

/** Validate a number box. Returns true when valid. */
function checkNumber(id, { min, max, integer = false, label }) {
  const raw = $(`#${id}`).value;
  const n = toNumber(raw);
  if (Number.isNaN(n)) { setError(id, `Please enter ${label}.`); return false; }
  if (integer && !Number.isInteger(n)) { setError(id, `${label[0].toUpperCase() + label.slice(1)} must be a whole number.`); return false; }
  if (n < min || n > max) { setError(id, `Please enter a value between ${min} and ${max}.`); return false; }
  return true;
}

/** Validate a radio group. Returns true when something is selected. */
function checkRadio(name, message) {
  if (getRadio(name)) return true;
  setError(name, message);
  return false;
}

/**
 * Validate all fields of one step.
 * Returns true if the user may continue to the next step.
 */
function validateStep(index) {
  // clear old errors in this step first
  $$(".field__error", steps[index]).forEach((e) => e.classList.remove("show"));
  $$(".field", steps[index]).forEach((f) => f.classList.remove("has-error"));

  let ok = true;
  if (index === 0) {
    ok = checkNumber("age", { min: 10, max: 100, integer: true, label: "your age" }) && ok;
    const country = $("#country").value.trim();
    if (!country) { setError("country", "Please enter your country."); ok = false; }
    else if (!/^[\p{L} .'\-()]{2,60}$/u.test(country)) { setError("country", "Please use letters only (e.g. India)."); ok = false; }
    ok = checkRadio("Gender", "Please select a gender.") && ok;
    ok = checkRadio("Academic_Level", "Please select your academic level.") && ok;
  }
  if (index === 1) {
    ok = checkRadio("Most_Used_Platform", "Please choose the platform you use most.") && ok;
    ok = checkRadio("Purpose_Of_Use", "Please choose your main purpose.") && ok;
    ok = checkNumber("usage", { min: 0, max: 24, label: "your daily usage hours" }) && ok;
    ok = checkNumber("unlocks", { min: 0, max: 2000, integer: true, label: "the number of daily unlocks" }) && ok;
  }
  if (index === 2) {
    const a = checkNumber("study", { min: 0, max: 24, label: "your study hours" });
    const b = checkNumber("activity", { min: 0, max: 24, label: "your activity hours" });
    const c = checkNumber("sleep", { min: 0, max: 24, label: "your sleep hours" });
    ok = a && b && c;
    if (ok) {
      const total = Number($("#study").value) + Number($("#activity").value) + Number($("#sleep").value);
      if (total > 24) {
        setError("lifestyleTotal", `Sleep, study and activity add up to ${formatHours(total)} — a day only has 24.`);
        ok = false;
      }
    }
  }
  if (index === 3) {
    ok = checkRadio("Stress_Level", "Please select your stress level.");
  }

  if (!ok) {
    const firstError = $(".field.has-error input:not([type=radio]), .field.has-error", steps[index]);
    if (firstError && firstError.focus) firstError.focus({ preventScroll: true });
    showToast("Please check the highlighted fields");
  }
  return ok;
}

/* ----- Step navigation ----- */

/** Show the step with the given index and update the progress indicator. */
function goToStep(index, { scroll = true } = {}) {
  const direction = index < currentStep ? "back" : "forward";
  steps[currentStep].classList.remove("active", "from-left");
  currentStep = index;
  const step = steps[currentStep];
  step.classList.toggle("from-left", direction === "back");
  step.classList.add("active");

  // progress indicator
  $$(".stepper__item").forEach((item, i) => {
    item.classList.toggle("active", i === currentStep);
    item.classList.toggle("done", i < currentStep);
  });
  $("#stepperFill").style.width = `${(currentStep / (STEP_COUNT - 1)) * 100}%`;
  $("#stepCounter").textContent = `Step ${currentStep + 1} of ${STEP_COUNT}`;
  $("#stepPercent").textContent = `${Math.round((currentStep / STEP_COUNT) * 100)}% complete`;

  // buttons
  prevBtn.disabled = currentStep === 0;
  const isLast = currentStep === STEP_COUNT - 1;
  nextBtn.hidden = isLast;
  submitBtn.hidden = !isLast;

  if (currentStep === 2) updateDayBar();
  if (isLast) buildReview();
  hideApiError();

  // keep the top of the form card visible on small screens
  const card = $("#assessCard");
  const top = card.getBoundingClientRect().top;
  if (scroll && (top < 0 || top > window.innerHeight * 0.5)) {
    card.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
  }
}

/** Collect the form values into the exact JSON shape the FastAPI model expects. */
function collectPayload() {
  return {
    Age: parseInt($("#age").value, 10),
    Gender: getRadio("Gender"),
    Country: normaliseCountry($("#country").value),
    Academic_Level: getRadio("Academic_Level"),
    Most_Used_Platform: getRadio("Most_Used_Platform"),
    Purpose_Of_Use: getRadio("Purpose_Of_Use"),
    Avg_Daily_Usage_Hours: parseFloat($("#usage").value),
    Daily_Unlocks: parseInt($("#unlocks").value, 10),
    Study_Hours: parseFloat($("#study").value),
    Physical_Activity_Hours: parseFloat($("#activity").value),
    Sleep_Hours_Per_Night: parseFloat($("#sleep").value),
    Stress_Level: getRadio("Stress_Level"),
  };
}

/** Fill the "Review your answers" grid on step 4. Clicking a card jumps to its step. */
function buildReview() {
  const d = collectPayload();
  const rows = [
    ["Age", Number.isNaN(d.Age) ? "" : `${d.Age} years`, 0],
    ["Gender", d.Gender, 0],
    ["Country", d.Country, 0],
    ["Academic level", d.Academic_Level, 0],
    ["Platform", d.Most_Used_Platform, 1],
    ["Purpose", d.Purpose_Of_Use, 1],
    ["Daily usage", Number.isNaN(d.Avg_Daily_Usage_Hours) ? "" : formatHours(d.Avg_Daily_Usage_Hours), 1],
    ["Phone unlocks", Number.isNaN(d.Daily_Unlocks) ? "" : `${d.Daily_Unlocks} / day`, 1],
    ["Study", Number.isNaN(d.Study_Hours) ? "" : formatHours(d.Study_Hours), 2],
    ["Activity", Number.isNaN(d.Physical_Activity_Hours) ? "" : formatHours(d.Physical_Activity_Hours), 2],
    ["Sleep", Number.isNaN(d.Sleep_Hours_Per_Night) ? "" : formatHours(d.Sleep_Hours_Per_Night), 2],
  ];
  const grid = $("#reviewGrid");
  grid.innerHTML = "";
  rows.forEach(([label, value, step], i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "review-item" + (value ? "" : " missing");
    btn.style.animationDelay = `${i * 40}ms`;
    btn.title = `Edit ${label.toLowerCase()}`;
    const small = document.createElement("small");
    small.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value || "Missing";   // textContent keeps user text safe
    btn.append(small, strong);
    btn.addEventListener("click", () => goToStep(step));
    grid.appendChild(btn);
  });
}

/** Wire up Next / Previous / Submit and live error clearing. */
function initForm() {
  nextBtn.addEventListener("click", () => {
    if (validateStep(currentStep)) goToStep(currentStep + 1);
  });
  prevBtn.addEventListener("click", () => {
    if (currentStep > 0) goToStep(currentStep - 1);
  });

  // pressing Enter inside a field moves to the next step instead of submitting early
  form.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT" && currentStep < STEP_COUNT - 1) {
      e.preventDefault();
      nextBtn.click();
    }
  });

  // clear a field's error as soon as the user changes it
  form.addEventListener("input", (e) => clearError(e.target));
  form.addEventListener("change", (e) => {
    clearError(e.target);
    if (currentStep === STEP_COUNT - 1) buildReview();
  });

  // tidy up the country spelling when leaving the field
  $("#country").addEventListener("blur", (e) => {
    if (e.target.value.trim()) e.target.value = normaliseCountry(e.target.value);
  });

  form.addEventListener("submit", handleSubmit);
  goToStep(0, { scroll: false });
}

/* ---------- 7. Backend integration ---------- */

/** Show the API error box on step 4. */
function showApiError(title, message) {
  $("#apiErrorTitle").textContent = title;
  $("#apiErrorMsg").innerHTML = message;  // only our own fixed strings / escaped text are passed here
  $("#apiError").hidden = false;
  $("#apiError").scrollIntoView({ behavior: "smooth", block: "center" });
}
function hideApiError() { $("#apiError").hidden = true; }

/** Escape text before inserting it as HTML. */
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text);
  return div.innerHTML;
}

/** Turn FastAPI's 422 validation response into readable text. */
function describeValidationError(body) {
  if (body && Array.isArray(body.detail)) {
    return body.detail
      .map((d) => `${escapeHtml((d.loc || []).slice(1).join(" → ") || "field")}: ${escapeHtml(d.msg)}`)
      .join("<br>");
  }
  if (body && body.detail) return escapeHtml(typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail));
  return "The server rejected the data.";
}

/** Rotate friendly status messages in the loader while waiting. */
function startLoaderMessages() {
  const messages = [
    "Sending your answers to the model…",
    "Encoding your lifestyle signals…",
    "Running the Random Forest model…",
    "Preparing your results…",
  ];
  const el = $("#loaderMsg");
  let i = 0;
  el.textContent = messages[0];
  return setInterval(() => {
    i = (i + 1) % messages.length;
    el.style.opacity = 0;
    setTimeout(() => { el.textContent = messages[i]; el.style.opacity = 1; }, 250);
  }, 1100);
}

/**
 * Send the assessment to FastAPI and show the result.
 * POST http://127.0.0.1:8000/predict  with  Content-Type: application/json
 */
async function handleSubmit(event) {
  event.preventDefault();
  if (currentStep !== STEP_COUNT - 1) return;

  // validate every step again before sending (in case a value was edited)
  for (let i = 0; i < STEP_COUNT; i++) {
    if (!validateStep(i)) { goToStep(i); validateStep(i); return; }
  }

  const payload = collectPayload();
  hideApiError();

  // loading state
  submitBtn.disabled = true;
  prevBtn.disabled = true;
  submitBtn.classList.add("is-loading");
  $(".btn__label", submitBtn).textContent = "Analysing…";
  const loader = $("#predictLoader");
  loader.hidden = false;
  const msgTimer = startLoaderMessages();
  const shownAt = performance.now();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(PREDICT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    let body = null;
    try { body = await response.json(); } catch { /* response was not JSON */ }

    if (!response.ok) {
      if (response.status === 422) throw { title: "Some answers were not accepted", message: describeValidationError(body) };
      throw {
        title: `The server returned an error (${response.status})`,
        message: body && body.detail ? escapeHtml(JSON.stringify(body.detail)) : "Check the terminal running uvicorn for details.",
      };
    }

    const score = Number(body && body.predicted_Mental_Health_Score);
    if (!Number.isFinite(score)) {
      throw { title: "Unexpected response", message: "The server did not return <code>predicted_Mental_Health_Score</code>." };
    }

    // keep the loader visible for a moment so the transition feels smooth (the score itself is real)
    const elapsed = performance.now() - shownAt;
    if (elapsed < 1200) await new Promise((r) => setTimeout(r, 1200 - elapsed));

    showResults(score, payload);
  } catch (err) {
    let title = err && err.title ? err.title : "Couldn't reach the prediction server";
    let message = err && err.message && err.title ? err.message : "";
    if (err && err.name === "AbortError") {
      title = "The request timed out";
      message = `The backend took longer than ${REQUEST_TIMEOUT_MS / 1000} seconds to respond. Please try again.`;
    } else if (!err || !err.title) {
      // fetch() throws a TypeError when the server is offline or CORS blocks the request
      message = `Make sure the FastAPI backend is running at <code>${API_BASE_URL}</code> (run <code>uvicorn main:app --reload</code>), then press Submit again.`;
    }
    console.error("Prediction failed:", err);
    showApiError(title, message);
  } finally {
    clearTimeout(timeout);
    clearInterval(msgTimer);
    loader.hidden = true;
    submitBtn.disabled = false;
    prevBtn.disabled = false;
    submitBtn.classList.remove("is-loading");
    $(".btn__label", submitBtn).textContent = "Submit Assessment";
  }
}

/* ---------- 8. Results dashboard ---------- */

/**
 * Display the prediction returned by the backend.
 * The model was trained on scores roughly between 1 and 10, so a value ≤ 10 is shown "/ 10".
 * If the backend ever returns a 0–100 score, it is shown "/ 100" automatically.
 */
function showResults(score, data) {
  const section = $("#results");
  section.hidden = false;

  const max = score <= 10 ? 10 : 100;
  const pct = Math.max(0, Math.min(1, score / max));
  const decimals = Number.isInteger(score) ? 0 : 1;

  // band: visual grouping only — not a medical category
  let band, cls, explainBand;
  if (pct < 0.5) { band = "Lower range"; cls = "band--low"; explainBand = "in the lower part of the scale"; }
  else if (pct < 0.7) { band = "Mid range"; cls = "band--mid"; explainBand = "around the middle of the scale"; }
  else { band = "Higher range"; cls = "band--high"; explainBand = "in the upper part of the scale"; }

  const card = $("#scoreCard");
  card.classList.remove("band--low", "band--mid", "band--high");
  card.classList.add(cls);
  $("#scoreBand").textContent = band;
  $("#scoreMax").textContent = `/ ${max}`;
  $("#scoreCaption").textContent = "Estimated mental health score";

  const gradColors = { "band--low": ["#fdba8c", "#f59e6b"], "band--mid": ["#a78bfa", "#7dd3fc"], "band--high": ["#7dd3fc", "#34c48a"] }[cls];
  $("#scoreGradA").setAttribute("stop-color", gradColors[0]);
  $("#scoreGradB").setAttribute("stop-color", gradColors[1]);

  const datasetNote = max === 10
    ? " In the dataset the model learned from, scores ranged from about 3.6 to 9.4, with an average of about 6.2."
    : "";
  $("#scoreExplain").textContent =
    `The model estimates your score at ${score.toFixed(decimals)} out of ${max}, which sits ${explainBand}. ` +
    `Higher scores mean the model associates your answers with better self-reported mental health among the students in its training data.` +
    datasetNote +
    ` The colour bands are only a visual guide and are not medically validated categories.`;

  buildSnapshot(data);

  // scroll to results, then animate ring, counter and marker
  section.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });

  const bar = $("#scoreBar");
  const circumference = 2 * Math.PI * 94;
  bar.style.transition = "none";
  bar.style.strokeDashoffset = circumference;
  $("#scaleMarker").style.transition = "none";
  $("#scaleMarker").style.left = "0%";
  void bar.getBoundingClientRect(); // force reflow so the animation restarts

  setTimeout(() => {
    bar.style.transition = "";
    $("#scaleMarker").style.transition = "";
    bar.style.strokeDashoffset = circumference * (1 - pct);
    $("#scaleMarker").style.left = `${pct * 100}%`;
    $$(".snap__bar span").forEach((s) => { s.style.width = s.dataset.width; });
    countUp($("#scoreValue"), score, decimals);
  }, prefersReducedMotion ? 0 : 450);

  showToast("Your prediction is ready ✨");
}

/** Animate a number from 0 to `target`. */
function countUp(el, target, decimals) {
  const duration = prefersReducedMotion ? 0 : 1800;
  const start = performance.now();
  const tick = (now) => {
    const p = duration ? Math.min(1, (now - start) / duration) : 1;
    const eased = 1 - Math.pow(1 - p, 4);
    el.textContent = (target * eased).toFixed(decimals);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Small "your day at a glance" tiles built from the user's own answers. */
function buildSnapshot(d) {
  const tiles = [
    { label: "📱 Social media", value: d.Avg_Daily_Usage_Hours, max: 12, color: "var(--peach-300)", text: formatHours(d.Avg_Daily_Usage_Hours) },
    { label: "😴 Sleep", value: d.Sleep_Hours_Per_Night, max: 12, color: "var(--lav-400)", text: formatHours(d.Sleep_Hours_Per_Night) },
    { label: "📚 Study", value: d.Study_Hours, max: 12, color: "var(--blue-300)", text: formatHours(d.Study_Hours) },
    { label: "🏃 Activity", value: d.Physical_Activity_Hours, max: 6, color: "var(--mint-300)", text: formatHours(d.Physical_Activity_Hours) },
    { label: "🔓 Unlocks", value: d.Daily_Unlocks, max: 300, color: "var(--lav-300)", text: `${d.Daily_Unlocks}/day` },
    { label: "💭 Stress", value: ["Low", "Medium", "High", "Very High"].indexOf(d.Stress_Level) + 1, max: 4, color: "var(--rose-300)", text: d.Stress_Level },
  ];
  const wrap = $("#snapshot");
  wrap.innerHTML = "";
  tiles.forEach((t) => {
    const tile = document.createElement("div");
    tile.className = "snap";
    const top = document.createElement("div");
    top.className = "snap__top";
    const label = document.createElement("span");
    label.textContent = t.label;
    const val = document.createElement("strong");
    val.textContent = t.text;
    top.append(label, val);
    const barWrap = document.createElement("div");
    barWrap.className = "snap__bar";
    const fill = document.createElement("span");
    fill.style.background = t.color;
    fill.dataset.width = `${Math.min(100, (t.value / t.max) * 100)}%`;
    barWrap.appendChild(fill);
    tile.append(top, barWrap);
    wrap.appendChild(tile);
  });
}

/** Reset everything and start a new assessment. */
function retakeAssessment() {
  form.reset();
  // restore default slider values after reset and repaint them
  $$(".range").forEach((r) => r.dispatchEvent(new Event("input")));
  $$(".field", form).forEach((f) => f.classList.remove("has-error"));
  $$(".field__error", form).forEach((e) => e.classList.remove("show"));
  $("#results").hidden = true;
  $("#scoreValue").textContent = "0";
  goToStep(0, { scroll: false });
  $("#assessment").scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
}

/* ---------- 9. Start everything ---------- */

document.addEventListener("DOMContentLoaded", () => {
  $("#year").textContent = new Date().getFullYear();
  initPageLoader();
  initNavigation();
  initReveal();
  initParallax();
  initTilt();
  initRipples();
  buildDynamicFields();
  initRangeSync();
  initForm();
  updateDayBar();

  $("#retakeBtn").addEventListener("click", retakeAssessment);
  $("#homeBtn").addEventListener("click", () => {
    $("#home").scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
  });
});
